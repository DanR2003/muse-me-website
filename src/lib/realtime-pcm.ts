// WebSocket fallback for networks/browsers where the WebRTC data channel stalls.
let context: AudioContext | null = null;
let workletReady: Promise<void> | null = null;
function prepareWorklet() {
  if (!context) return Promise.reject(new Error("audio_unsupported"));
  workletReady ??= context.audioWorklet
    .addModule("/realtime-microphone.js")
    .catch((error: unknown) => {
      workletReady = null;
      throw error;
    });
  return workletReady;
}
export function unlockPcmAudio() {
  try {
    context ??= new AudioContext({ sampleRate: 24000 });
    void context.resume().catch(() => {});
    // Load while permission and credentials are obtained, without opening a session.
    void prepareWorklet().catch(() => {});
  } catch {
    /* Report an unsupported audio device when connecting. */
  }
}

export class RealtimePcm {
  private input: MediaStreamAudioSourceNode | null = null;
  private recorder: AudioWorkletNode | null = null;
  private silent: GainNode | null = null;
  private sources = new Set<AudioBufferSourceNode>();
  private items = new Map<
    string,
    { start: number; end: number; complete: boolean; sources: Set<AudioBufferSourceNode> }
  >();
  private nextTime = 0;
  private constructor(
    private ctx: AudioContext,
    private playing: (on: boolean) => void,
    private ended: (id: string) => void,
  ) {}

  static async create(
    mic: MediaStream,
    send: (audio: string) => void,
    playing: (on: boolean) => void,
    ended: (id: string) => void = () => {},
  ) {
    unlockPcmAudio();
    if (!context || context.sampleRate !== 24000) throw new Error("audio_unsupported");
    await context.resume();
    if (context.state !== "running") throw new Error("audio_blocked");
    const pcm = new RealtimePcm(context, playing, ended);
    try {
      await prepareWorklet();
      pcm.input = context.createMediaStreamSource(mic);
      pcm.recorder = new AudioWorkletNode(context, "realtime-microphone");
      pcm.silent = context.createGain();
      pcm.silent.gain.value = 0;
      pcm.recorder.port.onmessage = (event: MessageEvent<ArrayBuffer>) => {
        if (!mic.getAudioTracks().some((track) => track.enabled)) return;
        const bytes = new Uint8Array(event.data);
        let binary = "";
        for (const byte of bytes) binary += String.fromCharCode(byte);
        send(btoa(binary));
      };
      pcm.input.connect(pcm.recorder).connect(pcm.silent).connect(context.destination);
      return pcm;
    } catch (error) {
      pcm.close();
      throw error;
    }
  }

  play(audio: string, itemId: string) {
    const binary = atob(audio);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const data = new DataView(bytes.buffer);
    const buffer = this.ctx.createBuffer(1, Math.floor(bytes.length / 2), 24000);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = data.getInt16(i * 2, true) / 32768;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.ctx.destination);
    const start = Math.max(this.ctx.currentTime + 0.02, this.nextTime);
    let item = this.items.get(itemId);
    if (!item) {
      item = { start, end: start, complete: false, sources: new Set() };
      this.items.set(itemId, item);
    }
    item.end = start + buffer.duration;
    item.sources.add(source);
    this.nextTime = start + buffer.duration;
    this.sources.add(source);
    this.playing(true);
    source.onended = () => {
      this.sources.delete(source);
      source.disconnect();
      item.sources.delete(source);
      if (item.complete && !item.sources.size) {
        this.items.delete(itemId);
        this.ended(itemId);
      }
      if (!this.sources.size) this.playing(false);
    };
    source.start(start);
  }

  finishItem(id: string) {
    const item = this.items.get(id);
    if (!item) return;
    item.complete = true;
    if (!item.sources.size) {
      this.items.delete(id);
      this.ended(id);
    }
  }

  get itemCount() {
    return this.items.size;
  }

  get itemIds() {
    return [...this.items.keys()];
  }

  // Audio can be generated ahead of playback. Retain the audible sentence and remove only
  // future sentences, so a location change never cuts through a word.
  retainCurrent() {
    const item = [...this.items].find(([, value]) => value.end > this.ctx.currentTime);
    const keep = item?.[0] ?? null;
    const discarded: string[] = [];
    for (const [id, value] of this.items) {
      if (id === keep) continue;
      discarded.push(id);
      for (const source of value.sources) {
        source.onended = null;
        source.stop();
        source.disconnect();
        this.sources.delete(source);
      }
      this.items.delete(id);
    }
    this.nextTime = item?.[1].end ?? this.ctx.currentTime;
    if (!this.sources.size) this.playing(false);
    return { keep, discarded };
  }

  clear() {
    const current = [...this.items].find(([, value]) => value.end > this.ctx.currentTime);
    const heard =
      current && this.sources.size
        ? {
            id: current[0],
            ms: Math.floor(
              Math.max(
                0,
                Math.min(
                  current[1].end - current[1].start,
                  this.ctx.currentTime - current[1].start,
                ),
              ) * 1000,
            ),
          }
        : null;
    for (const source of this.sources) {
      source.onended = null;
      source.stop();
      source.disconnect();
    }
    this.sources.clear();
    this.items.clear();
    this.nextTime = 0;
    this.playing(false);
    return heard;
  }

  close() {
    this.clear();
    if (this.recorder) {
      this.recorder.port.onmessage = null;
      this.recorder.port.close();
      this.recorder.disconnect();
    }
    this.input?.disconnect();
    this.silent?.disconnect();
  }
}

export class RealtimeSocketChannel extends EventTarget {
  constructor(private socket: WebSocket) {
    super();
    socket.addEventListener("message", (event) =>
      this.dispatchEvent(new MessageEvent("message", { data: event.data })),
    );
    socket.addEventListener("close", () => this.dispatchEvent(new Event("close")));
    socket.addEventListener("error", () => this.dispatchEvent(new Event("close")));
  }
  get readyState() {
    return ["connecting", "open", "closing", "closed"][this.socket.readyState] ?? "closed";
  }
  send(data: string) {
    this.socket.send(data);
  }
  close() {
    this.socket.close();
  }
}
