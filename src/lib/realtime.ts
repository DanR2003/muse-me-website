// A live voice connection to OpenAI's realtime model (WebRTC): the visitor's microphone streams
// in, the guide's voice streams back, and the model notices by itself when the visitor has
// finished talking. Control messages travel over the "oai-events" data channel.

export type RealtimeHandlers = {
  onSpeaking: (speaking: boolean) => void; // the guide's voice is playing
  onThinking: (thinking: boolean) => void; // an answer is being prepared
  onUserSpeaking: (speaking: boolean) => void; // the visitor is talking
  onUserText: (text: string) => void; // what the visitor said, transcribed
  onFailed: () => void; // the connection dropped
};

// The element that plays the guide's voice. Created and started from the Start tap, because
// phones only let audio begin from a tap; the live stream is attached to it later.
let player: HTMLAudioElement | null = null;
export function unlockRealtimeAudio() {
  try {
    player ??= new Audio();
    player.autoplay = true;
    player.setAttribute("playsinline", "");
    player.srcObject = new MediaStream();
    void player.play().catch(() => {});
  } catch { /* the classic voice still works */ }
}

export class RealtimeVoice {
  private output: string[] = []; // conversation items of the reply in progress
  private forgetNext = false; // drop the next reply we cancel from the conversation
  private forgotten = new Set<string>(); // items already removed
  private constructor(
    private pc: RTCPeerConnection,
    private dc: RTCDataChannel,
    private mic: MediaStream,
  ) {}

  // `key` is the short-lived key from /api/realtime-session.
  static async connect(key: string, h: RealtimeHandlers): Promise<RealtimeVoice> {
    const mic = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    const pc = new RTCPeerConnection();
    pc.ontrack = (e) => {
      player ??= new Audio();
      player.autoplay = true;
      player.srcObject = e.streams[0] ?? null;
      void player.play().catch(() => {});
    };
    mic.getTracks().forEach((t) => pc.addTrack(t, mic));
    const dc = pc.createDataChannel("oai-events");
    const voice = new RealtimeVoice(pc, dc, mic);
    voice.setMic(false); // only listen once the guide has something to talk about

    dc.addEventListener("message", (e) => {
      let ev: {
        type?: string;
        transcript?: string;
        item?: { id?: string };
        response?: { usage?: unknown; status?: string; status_details?: { reason?: string }; output?: { id?: string }[] };
        error?: { message?: string; code?: string };
      };
      try { ev = JSON.parse(e.data as string); } catch { return; }
      switch (ev.type) {
        case "response.created": voice.output = []; h.onThinking(true); break;
        case "response.output_item.added": if (ev.item?.id) voice.output.push(ev.item.id); break;
        case "response.done":
          // A reply we cut off on purpose: remove the rest of it too (items that arrived late).
          if (voice.forgetNext && ev.response?.status_details?.reason === "client_cancelled") {
            voice.forgetNext = false;
            voice.forget(ev.response.output?.map((o) => o.id ?? "") ?? []);
          }
          voice.output = [];
          h.onThinking(false);
          if (ev.response?.usage) console.log("realtime usage", ev.response.usage);
          break;
        case "output_audio_buffer.started": h.onThinking(false); h.onSpeaking(true); break;
        case "output_audio_buffer.stopped":
        case "output_audio_buffer.cleared": h.onSpeaking(false); break;
        case "input_audio_buffer.speech_started": h.onUserSpeaking(true); break;
        case "input_audio_buffer.speech_stopped": h.onUserSpeaking(false); h.onThinking(true); break;
        case "conversation.item.input_audio_transcription.completed":
          if (ev.transcript?.trim()) h.onUserText(ev.transcript.trim());
          break;
        case "error":
          // Cancelling when nothing is playing is harmless; anything else is worth seeing.
          if (ev.error?.code !== "response_cancel_not_active") console.error("realtime error", ev.error?.message ?? ev);
          break;
      }
    });
    pc.addEventListener("connectionstatechange", () => {
      if (pc.connectionState === "failed" || pc.connectionState === "closed") h.onFailed();
    });

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    const res = await fetch("https://api.openai.com/v1/realtime/calls", {
      method: "POST",
      body: offer.sdp ?? "",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/sdp" },
    });
    if (!res.ok) {
      voice.close();
      throw new Error(`Realtime connection refused (${res.status})`);
    }
    await pc.setRemoteDescription({ type: "answer", sdp: await res.text() });
    if (dc.readyState !== "open") {
      await new Promise<void>((resolve, reject) => {
        const t = setTimeout(() => reject(new Error("Realtime data channel timed out")), 10000);
        dc.addEventListener("open", () => { clearTimeout(t); resolve(); }, { once: true });
      });
    }
    return voice;
  }

  private send(event: Record<string, unknown>) {
    if (this.dc.readyState === "open") this.dc.send(JSON.stringify(event));
  }

  // Standing instructions for everything the guide says until changed (and for its replies to
  // whatever the visitor says).
  setInstructions(instructions: string) {
    this.send({ type: "session.update", session: { type: "realtime", instructions } });
  }

  // Make the guide speak now, following these instructions for this one reply.
  respond(instructions: string) {
    this.send({ type: "response.create", response: { instructions } });
  }

  // Something the visitor typed: add it to the conversation and let the guide answer.
  userText(text: string) {
    this.send({ type: "conversation.item.create", item: { type: "message", role: "user", content: [{ type: "input_text", text }] } });
    this.send({ type: "response.create" });
  }

  // Silence the guide immediately and drop the rest of what it was saying. Always cancel: the reply
  // may already be under way before we have heard that it started (cancelling nothing is harmless).
  // With `forget`, the cut-off reply is also removed from the conversation, so the next reply (e.g.
  // about another work) doesn't pick up where this one stopped.
  interrupt(forget = false) {
    this.send({ type: "response.cancel" });
    this.send({ type: "output_audio_buffer.clear" });
    this.forgetNext = forget;
    if (forget) this.forget(this.output);
  }

  private forget(ids: string[]) {
    for (const id of ids) {
      if (!id || this.forgotten.has(id)) continue;
      this.forgotten.add(id);
      this.send({ type: "conversation.item.delete", item_id: id });
    }
  }

  setMic(on: boolean) {
    this.mic.getAudioTracks().forEach((t) => { t.enabled = on; });
  }

  close() {
    try { this.dc.close(); } catch { /* already closed */ }
    this.mic.getTracks().forEach((t) => t.stop());
    this.pc.close();
  }
}
