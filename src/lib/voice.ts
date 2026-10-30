// Talking to the AI guide (streamed text) and voicing its words.
//
// The guide speaks with the device's own voice by default: it starts instantly, costs nothing and
// can begin with the first sentence while the rest is still being written. The Gemini cloud voice
// (/api/tts) is kept behind VOICE below for when one consistent voice matters more than speed.
import { getProvider } from "./ai-provider.ts";
import { monitorHeaders } from "./guide-monitor-browser.ts";

const VOICE: "device" | "cloud" = "device";

export async function streamGuide(
  body: Record<string, unknown>,
  onText: (t: string) => void,
  signal: AbortSignal,
) {
  const provider = await getProvider();
  const res = await fetch("/api/guide", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...monitorHeaders() },
    body: JSON.stringify({ ...body, provider }),
    signal,
  });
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

// ---- Whether the guide is talking (or about to), for the UI ----

let speaking = false;
const listeners = new Set<() => void>();
function setSpeaking(v: boolean) {
  if (speaking === v) return;
  speaking = v;
  listeners.forEach((l) => l());
}
export function subscribeSpeaking(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
export function isSpeaking() {
  return speaking;
}

// Navigation waits for actual playback, rather than just the text stream's completion.
export function waitForSpeechEnd(): Promise<void> {
  if (!speaking) return Promise.resolve();
  return new Promise((resolve) => {
    const unsubscribe = subscribeSpeaking(() => {
      if (!speaking) {
        unsubscribe();
        resolve();
      }
    });
  });
}

// Bumped on every stop, so callbacks from silenced speech know to do nothing.
let playbackToken = 0;

const hasSynth = () => typeof speechSynthesis !== "undefined";

// When speech was last cancelled; new speech waits CANCEL_GAP_MS after that (see next() below).
let lastCancel = 0;
const CANCEL_GAP_MS = 150;

// ---- Device voice ----

// The best English voice this device offers: the natural/neural/premium voices sound far better
// than the defaults, and some built-in voices are novelty or very robotic.
let chosenVoice: SpeechSynthesisVoice | null = null;
function bestVoice(): SpeechSynthesisVoice | null {
  if (chosenVoice || !hasSynth()) return chosenVoice;
  const score = (v: SpeechSynthesisVoice) =>
    (/natural|neural/i.test(v.name) ? 10 : 0) +
    (/premium|enhanced/i.test(v.name) ? 8 : 0) +
    (/google/i.test(v.name) ? 5 : 0) +
    (/samantha|daniel|karen|serena|moira|tessa|ava|zoe|allison|aria|jenny|sonia|libby/i.test(v.name)
      ? 4
      : 0) +
    (/^en[-_](gb|us)/i.test(v.lang) ? 1 : 0) +
    (v.default ? 0.5 : 0) -
    (/compact|espeak|eloquence|fred|albert|zarvox|bad news|bells|boing|bubbles|cellos|jester|organ|trinoids|whisper|wobble|superstar|junior|ralph|kathy|grandma|grandpa|rocko|shelley|flo|reed|sandy|eddy/i.test(
      v.name,
    )
      ? 20
      : 0);
  const english = speechSynthesis.getVoices().filter((v) => /^en([-_]|$)/i.test(v.lang));
  chosenVoice = english.sort((a, b) => score(b) - score(a))[0] ?? null;
  return chosenVoice;
}
if (hasSynth())
  speechSynthesis.addEventListener?.("voiceschanged", () => {
    chosenVoice = null;
  });

// Splits text into sentences, merged into pieces of at most ~200 characters (Chrome sometimes
// cuts off a single utterance that runs longer than about 15 seconds).
function pieces(text: string, max = 200): string[] {
  const sentences = text.match(/[^.!?…]+[.!?…]+["'’”)\]]*\s*|[^.!?…]+$/g) ?? [text];
  const out: string[] = [];
  let cur = "";
  for (const s of sentences) {
    if (cur && (cur + s).length > max) {
      out.push(cur.trim());
      cur = "";
    }
    cur += s;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

export type Speech = {
  push: (textSoFar: string) => void; // the text written so far; complete sentences are spoken
  finish: (fullText: string) => void; // the final text; the rest is spoken, then onEnd runs
};

// Starts a new utterance that can be fed text while it is still being written.
export function startSpeech(onEnd: () => void = () => {}): Speech {
  stopSpeaking();
  const token = playbackToken;
  setSpeaking(true);
  if (VOICE === "cloud") {
    return { push: () => {}, finish: (text) => speakCloud(text, token, onEnd) };
  }
  if (!hasSynth()) {
    setSpeaking(false);
    return { push: () => {}, finish: () => onEnd() };
  }

  const queue: string[] = [];
  const keep: SpeechSynthesisUtterance[] = []; // Chrome drops callbacks of garbage-collected utterances
  let queued = 0; // characters of the text already queued
  let done = false;
  let busy = false;

  const next = () => {
    if (token !== playbackToken) return;
    // Chrome silently drops speech that starts right after a cancel(), so give it a moment.
    const wait = lastCancel + CANCEL_GAP_MS - Date.now();
    if (wait > 0) {
      busy = true;
      setTimeout(next, wait);
      return;
    }
    const piece = queue.shift();
    if (piece === undefined) {
      busy = false;
      if (done) {
        setSpeaking(false);
        onEnd();
      }
      return;
    }
    busy = true;
    const u = new SpeechSynthesisUtterance(piece);
    const voice = bestVoice();
    if (voice) {
      u.voice = voice;
      u.lang = voice.lang;
    } else u.lang = "en-GB";
    u.rate = 1;
    let started = false;
    u.onstart = () => {
      started = true;
    };
    u.onend = u.onerror = () => {
      if (token === playbackToken) next();
    };
    keep.push(u);
    try {
      if (speechSynthesis.paused) speechSynthesis.resume();
      speechSynthesis.speak(u);
    } catch {
      setTimeout(() => {
        if (token === playbackToken) next();
      }, 0);
      return;
    }
    // Watchdog: if the browser dropped it anyway (nothing playing or queued), try once more.
    setTimeout(() => {
      if (token !== playbackToken || started || speechSynthesis.speaking || speechSynthesis.pending)
        return;
      try {
        speechSynthesis.speak(u);
      } catch {
        next();
      }
    }, 1200);
  };
  const enqueue = (text: string) => {
    queue.push(...pieces(text));
    if (!busy) next();
  };

  return {
    push(textSoFar) {
      if (token !== playbackToken || done) return;
      // Everything up to the last sentence end that is followed by more text is complete.
      const rest = textSoFar.slice(queued);
      const m = rest.match(/^[\s\S]*[.!?…]["'’”)\]]*(?=\s)/);
      if (!m || !m[0].trim()) return;
      queued += m[0].length;
      enqueue(m[0]);
    },
    finish(fullText) {
      if (token !== playbackToken || done) return;
      done = true;
      const rest = fullText.length > queued ? fullText.slice(queued) : "";
      if (rest.trim()) enqueue(rest);
      else if (!busy) next();
    },
  };
}

export function speak(text: string, onEnd: () => void = () => {}) {
  startSpeech(onEnd).finish(text);
}

// Plays a pre-recorded clip (e.g. the welcome). If it can't play, the device voice reads the text.
export function playClip(url: string, fallbackText: string, onEnd: () => void = () => {}) {
  stopSpeaking();
  const token = playbackToken;
  setSpeaking(true);
  const p = getPlayer();
  const fallback = () => {
    if (token === playbackToken) speak(fallbackText, onEnd);
  };
  p.onended = () => {
    if (token !== playbackToken) return;
    setSpeaking(false);
    onEnd();
  };
  p.onerror = fallback;
  p.src = url;
  p.play().catch(fallback);
}

// Silences the guide immediately, including anything still queued or being prepared.
export function stopSpeaking() {
  playbackToken++;
  setSpeaking(false);
  if (hasSynth()) {
    speechSynthesis.cancel();
    lastCancel = Date.now();
  }
  if (player) {
    player.onended = null;
    player.onerror = null;
    player.pause();
  }
}

// Call from inside a tap handler (the Start button): phones only allow speech and audio to start
// from a tap, and this first silent attempt unlocks them for the rest of the visit.
export function unlockAudio() {
  // Never let a speech quirk stop the visit from starting.
  try {
    if (hasSynth()) {
      const u = new SpeechSynthesisUtterance(" ");
      u.volume = 0;
      speechSynthesis.speak(u);
      bestVoice();
    }
    if (VOICE === "cloud") {
      const p = getPlayer();
      p.src = silentWavUrl();
      p.play().catch(() => {});
    }
  } catch {
    /* the guide will fall back to silence rather than block the visit */
  }
}

// ---- Cloud voice (Gemini TTS via /api/tts), used when VOICE = "cloud" ----

const audioCache = new Map<string, Promise<string>>();
let player: HTMLAudioElement | null = null;
function getPlayer() {
  player ??= new Audio();
  return player;
}

function fetchChunk(text: string): Promise<string> {
  let p = audioCache.get(text);
  if (!p) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 30000);
    p = fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...monitorHeaders() },
      body: JSON.stringify({ text }),
      signal: ctrl.signal,
    })
      .then(async (res) => {
        if (!res.ok || res.status === 204) throw new Error("The voice couldn't respond.");
        return URL.createObjectURL(await res.blob());
      })
      .finally(() => clearTimeout(timer));
    p.catch(() => audioCache.delete(text));
    audioCache.set(text, p);
  }
  return p;
}

// Voices a passage ahead of time (cloud voice only; the device voice needs no preparation).
export function fetchVoice(text: string): Promise<unknown> {
  return VOICE === "cloud" ? Promise.all(pieces(text, 600).map(fetchChunk)) : Promise.resolve();
}

// Fallback for the cloud voice: the device's own voice, so a failed chunk is never silent.
function speakWithDevice(text: string, token: number, onDone: () => void) {
  if (!hasSynth()) return onDone();
  const u = new SpeechSynthesisUtterance(text);
  const voice = bestVoice();
  if (voice) u.voice = voice;
  u.onend = u.onerror = () => {
    if (token === playbackToken) onDone();
  };
  speechSynthesis.speak(u);
}

function speakCloud(text: string, token: number, onEnd: () => void) {
  const chunks = pieces(text, 600);
  const pending = chunks.map((c) => {
    const p = fetchChunk(c);
    p.catch(() => {});
    return p;
  });
  const playAt = (i: number) => {
    if (token !== playbackToken) return;
    if (i >= chunks.length) {
      setSpeaking(false);
      return onEnd();
    }
    const next = () => playAt(i + 1);
    const fallback = () => {
      if (token === playbackToken) speakWithDevice(chunks[i]!, token, next);
    };
    pending[i]!.then((url) => {
      if (token !== playbackToken) return;
      const a = getPlayer();
      a.onended = () => {
        if (token === playbackToken) next();
      };
      a.onerror = fallback;
      a.src = url;
      a.play().catch(fallback);
    }).catch(fallback);
  };
  playAt(0);
}

function silentWavUrl() {
  const samples = 800; // 0.1 s at 8 kHz
  const buf = new ArrayBuffer(44 + samples * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };
  str(0, "RIFF");
  v.setUint32(4, 36 + samples * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true);
  v.setUint32(28, 16000, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, samples * 2, true);
  return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
}
