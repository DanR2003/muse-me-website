// Talking to the AI guide (streamed text) and voicing its words (Gemini TTS, with the device's
// own voice as a fallback). Moved out of the old exhibition page so the museum can reuse it.
import { getProvider } from "@/lib/ai-provider";

export async function streamGuide(body: Record<string, unknown>, onText: (t: string) => void, signal: AbortSignal) {
  const provider = await getProvider();
  const res = await fetch("/api/guide", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, provider }), signal });
  if (!res.ok || !res.body) throw new Error((await res.text()) || "The guide couldn't respond.");
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let full = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    full += dec.decode(value, { stream: true });
    onText(full);
  }
  return full;
}

// Gemini TTS playback. Audio is cached per text so replays don't re-bill.
const audioCache = new Map<string, Promise<string>>();
let playbackToken = 0;

// The voice service gets very slow (or hangs) on long passages, so text is split into chunks
// that are voiced in parallel and played back one after another. The first chunk is short so the
// guide starts talking quickly; the rest are longer because every chunk counts against the
// voice service's request quota.
function splitChunks(text: string, first = 200, rest = 600): string[] {
  const sentences = text.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [text];
  const out: string[] = [];
  let cur = "";
  for (const s of sentences) {
    if (cur && (cur + s).length > (out.length ? rest : first)) { out.push(cur.trim()); cur = ""; }
    cur += s;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function fetchChunk(text: string): Promise<string> {
  let p = audioCache.get(text);
  if (!p) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 30000);
    p = fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      signal: ctrl.signal,
    }).then(async (res) => {
      if (!res.ok || res.status === 204) throw new Error("The voice couldn't respond.");
      return URL.createObjectURL(await res.blob());
    }).finally(() => clearTimeout(timer));
    p.catch(() => audioCache.delete(text));
    audioCache.set(text, p);
  }
  return p;
}

export function fetchVoice(text: string): Promise<string[]> {
  return Promise.all(splitChunks(text).map(fetchChunk));
}

// One shared player. Phones (iOS especially) only let audio start from a tap, so the player is
// "unlocked" once on the Start tap and then reused for everything the guide says.
let player: HTMLAudioElement | null = null;
function getPlayer() {
  player ??= new Audio();
  return player;
}

function silentWavUrl() {
  const samples = 800; // 0.1 s at 8 kHz
  const buf = new ArrayBuffer(44 + samples * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, "RIFF"); v.setUint32(4, 36 + samples * 2, true); str(8, "WAVE"); str(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 16000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, "data"); v.setUint32(40, samples * 2, true);
  return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
}

// Call from inside a tap handler (the Start button).
export function unlockAudio() {
  const p = getPlayer();
  p.src = silentWavUrl();
  p.play().catch(() => {});
  if (typeof speechSynthesis !== "undefined") speechSynthesis.speak(new SpeechSynthesisUtterance(""));
}

// Whether the guide is talking (or about to), for the UI.
let speaking = false;
const listeners = new Set<() => void>();
function setSpeaking(v: boolean) {
  if (speaking === v) return;
  speaking = v;
  listeners.forEach((l) => l());
}
export function subscribeSpeaking(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; }
export function isSpeaking() { return speaking; }

// Fallback: the device's own voice, so a failed chunk is never silent.
function speakWithDevice(text: string, token: number, onDone: () => void) {
  if (typeof speechSynthesis === "undefined") return onDone();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 0.97;
  u.onend = u.onerror = () => { if (token === playbackToken) onDone(); };
  speechSynthesis.speak(u);
}

export function speak(text: string, onEnd: () => void = () => {}) {
  stopSpeaking();
  if (!text.trim()) return onEnd();
  const token = playbackToken;
  setSpeaking(true);
  const chunks = splitChunks(text);
  const pending = chunks.map((c) => { const p = fetchChunk(c); p.catch(() => {}); return p; });
  const playAt = (i: number) => {
    if (token !== playbackToken) return;
    if (i >= chunks.length) { setSpeaking(false); return onEnd(); }
    const next = () => playAt(i + 1);
    const fallback = () => { if (token === playbackToken) speakWithDevice(chunks[i]!, token, next); };
    pending[i]!
      .then((url) => {
        if (token !== playbackToken) return;
        const a = getPlayer();
        a.onended = () => { if (token === playbackToken) next(); };
        a.onerror = fallback;
        a.src = url;
        a.play().catch(fallback);
      })
      .catch(fallback);
  };
  playAt(0);
}

// Stops the guide immediately, including audio that is still being prepared.
export function stopSpeaking() {
  playbackToken++;
  setSpeaking(false);
  if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
  if (player) {
    player.onended = null;
    player.onerror = null;
    player.pause();
  }
}
