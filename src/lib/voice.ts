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
let currentAudio: HTMLAudioElement | null = null;
let playbackToken = 0;

// The voice service gets very slow (or hangs) on long passages, so text is split
// into short chunks that are voiced in parallel and played back one after another.
function splitChunks(text: string, max = 220): string[] {
  const sentences = text.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [text];
  const out: string[] = [];
  let cur = "";
  for (const s of sentences) {
    if (cur && (cur + s).length > max) { out.push(cur.trim()); cur = ""; }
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

// Fallback: the device's own voice, so a failed chunk is never silent.
function speakWithDevice(text: string, token: number, onDone: () => void) {
  if (typeof speechSynthesis === "undefined") return onDone();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 0.97;
  u.onend = u.onerror = () => { if (token === playbackToken) onDone(); };
  speechSynthesis.speak(u);
}

export function speak(text: string, onEnd: () => void) {
  stopSpeaking();
  const token = playbackToken;
  const chunks = splitChunks(text);
  const pending = chunks.map((c) => { const p = fetchChunk(c); p.catch(() => {}); return p; });
  const playAt = (i: number) => {
    if (token !== playbackToken) return;
    if (i >= chunks.length) return onEnd();
    const next = () => playAt(i + 1);
    pending[i]!
      .then((url) => {
        if (token !== playbackToken) return;
        const a = new Audio(url);
        currentAudio = a;
        a.onended = () => { if (currentAudio === a) currentAudio = null; next(); };
        a.onerror = () => { if (currentAudio === a) currentAudio = null; speakWithDevice(chunks[i]!, token, next); };
        a.play().catch(() => { if (currentAudio === a) currentAudio = null; speakWithDevice(chunks[i]!, token, next); });
      })
      .catch(() => { if (token === playbackToken) speakWithDevice(chunks[i]!, token, next); });
  };
  playAt(0);
}

export function stopSpeaking() {
  playbackToken++;
  if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
  if (currentAudio) {
    const a = currentAudio;
    currentAudio = null;
    a.onended = null;
    a.onerror = null;
    a.pause();
  }
}
