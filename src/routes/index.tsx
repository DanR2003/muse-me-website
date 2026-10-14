import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { artworks } from "@/lib/artworks";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { enterPage, getSessionId, markPage, newVisit } from "@/lib/visit-timing";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Whisper — Personal Museum Audio Guide" },
      { name: "description", content: "An audio guide that adapts every artwork description to you, and lets you interrupt with questions." },
      { property: "og:title", content: "Whisper — Personal Museum Audio Guide" },
      { property: "og:description", content: "Personalized, interactive audio descriptions for museum visitors." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

type Prefs = Record<string, string>;
const QUESTIONS = [
  { key: "length", q: "How long should each artwork take?", hint: "We'll size every story to fit.", options: ["About 30 seconds", "About a minute", "A little longer"] },
  { key: "era", q: "Are you drawn to modern or traditional art?", hint: "It shapes the context we bring in.", options: ["Traditional & old masters", "Modern & contemporary", "Both, surprise me"] },
  { key: "focus", q: "What pulls you in first?", hint: "Pick the lens for every description.", options: ["Color & light", "The story & history", "Technique & materials", "The artist's life"] },
  { key: "tone", q: "How should your guide sound?", hint: "", options: ["Warm & conversational", "Scholarly & precise", "Playful & surprising"] },
];

type Msg = { role: "user" | "assistant"; content: string };

async function streamGuide(body: unknown, onText: (t: string) => void, signal: AbortSignal) {
  const res = await fetch("/api/guide", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });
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

function fetchVoice(text: string): Promise<string[]> {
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

function speak(text: string, onEnd: () => void) {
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

function stopSpeaking() {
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

type Stop = { art: (typeof artworks)[number]; kind: "static" | "generated" };
function shuffle<T>(a: T[]): T[] { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j]!, b[i]!]; } return b; }
// 3 curator (static) + 3 personalized (generated) stops, drawn at random; exhibition order also random.
function buildTour(): Stop[] {
  const pool = shuffle(artworks);
  const statics = pool.slice(0, 3);
  let gens = pool.slice(3, 6);
  if (gens.length < 3) gens = [...gens, ...shuffle(statics).slice(0, 3 - gens.length)];
  const a = statics.map((art) => ({ art, kind: "static" as const }));
  const b = gens.map((art) => ({ art, kind: "generated" as const }));
  return Math.random() < 0.5 ? [...a, ...b] : [...b, ...a];
}

function Index() {
  const [started, setStarted] = useState(false);
  const [prefs, setPrefs] = useState<Prefs>({});
  const [step, setStep] = useState(0);
  const [ready, setReady] = useState(false);
  const [finished, setFinished] = useState<Stop[] | null>(null);
  const done = step >= QUESTIONS.length;
  const onRetune = () => { stopSpeaking(); setReady(false); setStep(0); };

  useEffect(() => {
    if (finished) enterPage("survey");
    else if (!started) enterPage("landing");
    else if (!done) enterPage("questionnaire");
    else if (!ready) enterPage("loading");
  }, [finished, started, done, ready]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-md">
        {finished ? (
          <Survey tour={finished} prefs={prefs} onRestart={() => { newVisit(); setFinished(null); setReady(false); setStep(0); setStarted(false); }} />
        ) : !started ? (
          <Landing onStart={() => setStarted(true)} />
        ) : !done ? (
          <Onboarding
            step={step}
            prefs={prefs}
            onPick={(k, v) => {
              setPrefs((p) => ({ ...p, [k]: v }));
              setTimeout(() => setStep((s) => s + 1), 220);
            }}
            onBack={() => (step === 0 ? setStarted(false) : setStep((s) => s - 1))}
          />
        ) : (
          <>
            <Guide prefs={prefs} onRetune={onRetune} onFinish={(t) => { stopSpeaking(); setFinished(t); }} onReady={() => setReady(true)} hidden={!ready} />
            {!ready && <Preparing prefs={prefs} />}
          </>
        )}
      </div>
    </div>
  );
}

function Landing({ onStart }: { onStart: () => void }) {
  return (
    <section className="settle flex min-h-screen flex-col px-6 pb-10 pt-14">
      <span className="font-display text-xl">Whisper</span>
      <p className="eyebrow mt-14 text-primary">A short audio-guide test</p>
      <h1 className="mt-4 font-display text-5xl leading-none text-balance">Hear six artworks. Tell us which guide you liked.</h1>
      <p className="mt-5 text-base text-muted-foreground text-pretty">
        We're building an audio guide for museums. Today you'll try two versions of it, side by side.
      </p>
      <ol className="mt-8 space-y-4">
        {[
          ["1", "Answer 4 quick questions", "So we know what you enjoy."],
          ["2", "Visit two small exhibitions", "Three artworks each, told by two different guides. Turn your sound on — one of the guides lets you interrupt any story with your own questions."],
          ["3", "Compare them", "A short survey — which one worked better for you?"],
        ].map(([n, t, d]) => (
          <li key={n} className="flex gap-4">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">{n}</span>
            <div><p className="font-semibold">{t}</p><p className="text-sm text-muted-foreground">{d}</p></div>
          </li>
        ))}
      </ol>
      <p className="mt-8 text-sm text-muted-foreground">Takes about 5–10 minutes. Headphones help.</p>
      <div className="mt-auto pt-10">
        <Button onClick={onStart} className="h-12 w-full rounded-full bg-primary text-primary-foreground hover:bg-primary/90">
          Start <span aria-hidden="true">→</span>
        </Button>
      </div>
    </section>
  );
}

const SURVEY = [
  { id: "better", q: "Which exhibition was better overall?" },
  { id: "recommend", q: "Which would you recommend to a friend?" },
  { id: "remembered", q: "Which one do you remember more?" },
  { id: "interesting", q: "Which one felt more interesting?" },
  { id: "again", q: "Which format would you visit again if you could?" },
];

function Survey({ tour, prefs, onRestart }: { tour: Stop[]; prefs: Prefs; onRestart: () => void }) {
  const [answers, setAnswers] = useState<Record<string, "first" | "second">>({});
  const [sent, setSent] = useState(false);
  const firstKind = tour[0]!.kind;
  const all = SURVEY.every((s) => answers[s.id]);
  const [saving, setSaving] = useState(false);
  const [saveErr, setSaveErr] = useState("");
  const submit = async () => {
    const kindOf = (v: "first" | "second") => (v === "first" ? firstKind : firstKind === "static" ? "generated" : "static");
    const result = { firstExhibition: firstKind, artworks: tour.map((s) => ({ title: s.art.title, kind: s.kind })), answers: Object.fromEntries(Object.entries(answers).map(([k, v]) => [k, { choice: v, format: kindOf(v) }])) };
    console.log("Whisper survey result", result);
    try { const prev = JSON.parse(localStorage.getItem("whisper-survey") ?? "[]"); localStorage.setItem("whisper-survey", JSON.stringify([...prev, { at: new Date().toISOString(), ...result }])); } catch { /* ignore */ }
    setSaving(true); setSaveErr("");
    const { error } = await supabase.from("survey_responses").insert({ first_exhibition: firstKind, artworks: result.artworks, answers: result.answers, preferences: prefs, session_id: getSessionId() || null });
    setSaving(false);
    if (error) { setSaveErr("Couldn't send your answers — please try again."); return; }
    setSent(true);
  };
  if (sent) return (
    <section className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <h1 className="font-display text-3xl">Thank you!</h1>
      <p className="mt-3 max-w-[32ch] text-muted-foreground">Your answers help us shape the guide.</p>
      <button onClick={onRestart} className="mt-8 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground">Start a new visit</button>
    </section>
  );
  return (
    <section className="px-6 py-10">
      <p className="eyebrow text-primary">Quick survey</p>
      <h1 className="mt-2 font-display text-3xl leading-tight">You visited two exhibitions</h1>
      <p className="mt-2 text-sm text-muted-foreground">Exhibition 1: {tour.slice(0, 3).map((s) => s.art.title).join(", ")}.<br />Exhibition 2: {tour.slice(3).map((s) => s.art.title).join(", ")}.</p>
      <div className="mt-8 space-y-6">
        {SURVEY.map((s) => (
          <div key={s.id}>
            <p className="font-semibold">{s.q}</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {(["first", "second"] as const).map((v) => (
                <button key={v} onClick={() => setAnswers((a) => ({ ...a, [s.id]: v }))} className={`rounded-full py-3 text-sm font-semibold ring-1 transition ${answers[s.id] === v ? "bg-primary text-primary-foreground ring-primary" : "bg-card ring-border"}`}>
                  {v === "first" ? "Exhibition 1" : "Exhibition 2"}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <button disabled={!all || saving} onClick={() => void submit()} className="mt-10 w-full rounded-full bg-primary py-3.5 text-sm font-semibold text-primary-foreground disabled:opacity-40">{saving ? "Sending…" : "Send answers"}</button>
      {saveErr && <p className="mt-3 text-center text-sm text-destructive">{saveErr}</p>}
    </section>
  );
}

function Preparing({ prefs }: { prefs: Prefs }) {
  // Warm the first image from the browser cache while the story is written.
  useEffect(() => {
    const img = new Image();
    img.src = artworks[0]!.image;
  }, []);

  return (
    <section className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <div className="flex h-14 items-end gap-1.5" aria-hidden="true">
        {Array.from({ length: 7 }).map((_, i) => (
          <span
            key={i}
            className="wave-bar h-full w-2 rounded-full bg-primary"
            style={{ animationDelay: `${i * 0.12}s` }}
          />
        ))}
      </div>
      <h1 className="mt-10 font-display text-3xl text-balance">Tuning your guide…</h1>
      <p className="mt-3 max-w-[30ch] text-base text-muted-foreground text-pretty">
        {prefs["focus"] ? `Writing your first story — ${prefs["focus"].toLowerCase()} first.` : "Writing your first story."}
      </p>
      <span className="sr-only" aria-live="polite">Preparing your personal guide.</span>
    </section>
  );
}

function ExhibitionIntro({ number, stops, onEnter }: { number: 1 | 2; stops: Stop[]; onEnter: () => void }) {
  const interactive = stops[0]!.kind === "generated";
  return (
    <section className={`fixed inset-0 z-20 overflow-y-auto ${number === 2 ? "bg-ink text-ink-foreground" : "bg-background text-foreground"}`}>
      <div className="settle mx-auto flex min-h-screen max-w-md flex-col px-6 pb-10 pt-8">
      <span className="font-display text-xl">Whisper</span>
      <div className="mt-12 flex items-center gap-3">
        <span className={`eyebrow ${number === 2 ? "text-primary" : "text-muted-foreground"}`}>Your visit</span>
        <span className={`h-px flex-1 ${number === 2 ? "bg-ink-foreground/30" : "bg-border"}`} />
        <span className="eyebrow">{number} / 2</span>
      </div>
      <h1 className="mt-7 font-display text-5xl leading-none">Exhibition {number}</h1>
      <p className={`mt-4 text-sm ${number === 2 ? "text-ink-foreground/70" : "text-muted-foreground"}`}>
        {interactive
          ? number === 1
            ? "Your first three artworks await. Tap the button under each picture to interrupt the guide and ask your own questions."
            : "Three more artworks to explore — interrupt the guide whenever something sparks a question."
          : number === 1
            ? "Your first three artworks await, told by the museum's standard guide. Just listen and enjoy."
            : "Three more artworks, told by the museum's standard guide. Just listen and enjoy."}
      </p>
      <div className="mt-10 grid grid-cols-3 gap-2" aria-label={`Artworks in Exhibition ${number}`}>
        {stops.map(({ art }, i) => (
          <div key={`${art.id}-${i}`} className="min-w-0">
            <img src={art.image} alt={art.title} className="aspect-[3/4] w-full bg-ink object-contain" />
            <p className="mt-2 text-xs font-semibold leading-snug">{art.title}</p>
          </div>
        ))}
      </div>
      <div className="mt-auto pt-12">
        <Button onClick={onEnter} className="h-12 w-full rounded-full bg-primary text-primary-foreground hover:bg-primary/90">
          {number === 1 ? "Enter Exhibition 1" : "Enter Exhibition 2"} <span aria-hidden="true">→</span>
        </Button>
      </div>
      </div>
    </section>
  );
}

function Onboarding({ step, prefs, onPick, onBack }: { step: number; prefs: Prefs; onPick: (k: string, v: string) => void; onBack: () => void }) {
  const q = QUESTIONS[step]!;
  return (
    <section key={step} className="settle flex min-h-screen flex-col px-6 pt-14 pb-10">
      <div className="flex items-center justify-between">
        <span className="font-display text-xl">Whisper</span>
        {step > 0 && <button onClick={onBack} className="text-sm text-muted-foreground">← Back</button>}
      </div>
      <div className="mt-10 flex gap-1.5">
        {QUESTIONS.map((_, i) => (
          <span key={i} className={`h-1 flex-1 rounded-full ${i <= step ? "bg-primary" : "bg-border"}`} />
        ))}
      </div>
      <p className="eyebrow mt-8 text-primary">Question {step + 1} of {QUESTIONS.length}</p>
      <h1 className="mt-4 max-w-[16ch] font-display text-4xl leading-none text-balance">{q.q}</h1>
      {q.hint && <p className="mt-4 max-w-[34ch] text-base text-muted-foreground text-pretty">{q.hint}</p>}
      <div className="mt-8 space-y-3">
        {q.options.map((o) => {
          const active = prefs[q.key] === o;
          return (
            <button
              key={o}
              onClick={() => onPick(q.key, o)}
              className={`flex w-full items-center justify-between rounded-[22px] p-5 text-left ring-1 transition ${active ? "bg-primary text-primary-foreground ring-primary" : "bg-card ring-border hover:ring-primary"}`}
            >
              <span className="text-base font-semibold">{o}</span>
              <span className={active ? "" : "text-primary"}>→</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

// Matches "Musi" and common mis-hearings (Moosey, Musy, Muzi…), but not "music".
// On-device recogniser only knows real words, so listen for the closest-sounding ones.
const WAKE_WORDS = ["music", "museum", "musing", "moosey"];
let wakeModelPromise: Promise<any> | null = null;
function loadWakeModel() {
  wakeModelPromise ??= import("vosk-browser").then((v) =>
    ((v as any).createModel ?? (v as any).default.createModel)("https://ccoreilly.github.io/vosk-browser/models/vosk-model-small-en-us-0.15.tar.gz"),
  ).catch((e) => { wakeModelPromise = null; throw e; });
  return wakeModelPromise;
}

function artworkSuggestions(art: (typeof artworks)[number]): string[] {
  return [
    `Who was ${art.artist}?`,
    `What's the story behind this?`,
    `How was this made?`,
    `What does it symbolize?`,
    `What makes this special?`,
  ];
}

function Guide({ prefs, onRetune, onReady, hidden, onFinish }: { prefs: Prefs; onRetune: () => void; onReady: () => void; hidden: boolean; onFinish: (t: Stop[]) => void }) {
  const [idx, setIdx] = useState(0);
  const [tour] = useState(buildTour);
  const [intro, setIntro] = useState<0 | 1 | 2>(1);
  const stop = tour[idx]!;
  const art = stop.art;
  const [desc, setDesc] = useState("");
  const [loading, setLoading] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState("");
  const [thread, setThread] = useState<Msg[]>([]);
  const [asking, setAsking] = useState(false);
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [micHint, setMicHint] = useState("");
  const [draft, setDraft] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const silenceRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);
  const finishRef = useRef(false);
  const [wakeOn, setWakeOn] = useState(false);
  const [wakeState, setWakeState] = useState<"off" | "loading" | "on" | "blocked" | "unsupported">("off");

  const artPayload = { title: art.title, artist: art.artist, year: art.year, description: art.description };

  // Descriptions are cached per artwork so the rest can be prepared while one plays.
  const descCacheRef = useRef(new Map<number, Promise<string>>());
  const cacheKeyRef = useRef("");
  const fetchDesc = (i: number) => {
    const key = JSON.stringify(prefs);
    if (cacheKeyRef.current !== key) { descCacheRef.current.clear(); cacheKeyRef.current = key; }
    let p = descCacheRef.current.get(i);
    if (!p) {
      const { art: a, kind } = tour[i]!;
      p = kind === "static" ? Promise.resolve(a.description) : streamGuide(
        { mode: "describe", prefs, artwork: { title: a.title, artist: a.artist, year: a.year, description: a.description } },
        () => {}, new AbortController().signal,
      ).catch((e) => { descCacheRef.current.delete(i); throw e; });
      descCacheRef.current.set(i, p);
    }
    return p;
  };

  useEffect(() => {
    abortRef.current?.abort();
    stopSpeaking();
    const ac = new AbortController();
    abortRef.current = ac;
    setDesc(""); setThread([]); setError(""); setLoading(true); setAsking(false);
    fetchDesc(idx)
      .then(async (full) => {
        if (ac.signal.aborted) return;
         setDesc(full); setLoading(false); onReady();
         if (idx !== 0) { setSpeaking(true); speak(full, () => setSpeaking(false)); }
        // Prepare the other artworks one at a time in the background, voice included.
        for (let k = idx + 1; k < tour.length; k++) {
          try { const t = await fetchDesc(k); void fetchVoice(t).catch(() => {}); } catch { /* retried when opened */ }
        }
      })
      .catch((e) => { if (!ac.signal.aborted) { setLoading(false); setError(e.message); onReady(); } });
    return () => { ac.abort(); stopListening(); stopSpeaking(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx]);

  useEffect(() => {
    if (hidden) return;
    if (intro) enterPage(`exhibition-${intro}-intro`);
    else enterPage("artwork", { position: idx + 1, exhibition: idx < 3 ? 1 : 2, artwork: art.title, kind: stop.kind, speak_used: false });
  }, [hidden, intro, idx, art.title, stop.kind]);



  const togglePlay = () => {
    if (speaking) { stopSpeaking(); setSpeaking(false); }
    else if (desc) { setSpeaking(true); speak(thread.at(-1)?.content ?? desc, () => setSpeaking(false)); }
  };

  const stopListening = () => {
    if (silenceRef.current) { window.clearInterval(silenceRef.current); silenceRef.current = null; }
    finishRef.current = false;
    const rec = recRef.current;
    recRef.current = null;
    if (rec && rec.state !== "inactive") { try { rec.stop(); } catch { /* already stopped */ } }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    void ctxRef.current?.close().catch(() => {});
    ctxRef.current = null;
    setListening(false);
  };

  const finishListening = () => {
    finishRef.current = true;
    const rec = recRef.current;
    if (rec && rec.state !== "inactive") { try { rec.stop(); return; } catch { /* fall through */ } }
    finishRef.current = false;
    stopListening();
  };

  const transcribeText = async (blob: Blob): Promise<string> => {
    const fd = new FormData();
    const ext = blob.type.includes("mp4") ? "m4a" : blob.type.includes("ogg") ? "ogg" : "webm";
    fd.append("audio", blob, `question.${ext}`);
    const res = await fetch("/api/transcribe", { method: "POST", body: fd });
    const data = (await res.json()) as { text?: string };
    return res.ok ? (data?.text ?? "").trim() : "";
  };

  const transcribe = async (blob: Blob) => {
    setTranscribing(true);
    try {
      const text = await transcribeText(blob);
      if (!text) {
        setMicHint("Didn't catch that — tap the mic and try again, or type.");
        return;
      }
      await ask(text);
    } catch {
      setMicHint("Couldn't send the audio — type your question instead.");
    } finally {
      setTranscribing(false);
    }
  };

  // ---- Always-on wake word ("Musi"), recognised on-device: no AI credits ----
  const askRef = useRef<(q: string) => void>(() => {});
  const wakeRef = useRef<() => void>(() => {});

  useEffect(() => {
     if (hidden || intro !== 0 || !wakeOn || stop.kind !== "generated") { setWakeState("off"); return; }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") { setWakeState("unsupported"); return; }
    let cancelled = false;
    let stream: MediaStream | null = null;
    let ctx: AudioContext | null = null;
    let node: ScriptProcessorNode | null = null;
    let recognizer: { remove: () => void; acceptWaveform: (b: AudioBuffer) => void } | null = null;
    let lastFire = 0;
    // Grace period: ignore wake words for the first 2 s after the mic stream
    // is established.  This prevents the permission-grant speech ("Allow") or
    // ambient words from immediately triggering the wake word listener.
    let readyAt = Infinity;
    setWakeState("loading");
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
      } catch { if (!cancelled) setWakeState("blocked"); return; }
      if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
      // Mark when the mic was acquired so we can ignore the first 2 s.
      readyAt = Date.now() + 2000;
      let model;
      try { model = await loadWakeModel(); } catch { if (!cancelled) setWakeState("unsupported"); return; }
      if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
      ctx = new AudioContext();
      void ctx.resume().catch(() => {});
      const rec = new model.KaldiRecognizer(ctx.sampleRate, JSON.stringify([...WAKE_WORDS, "[unk]"]));
      recognizer = rec;
      const fire = (text: string) => {
        const words = text.toLowerCase().split(/\s+/);
        if (!words.some((w) => WAKE_WORDS.includes(w))) return;
        const now = Date.now();
        // Skip wake words during the grace period after mic init
        if (now < readyAt) return;
        if (now - lastFire < 2000 || recRef.current) return;
        lastFire = now;
        wakeRef.current();
      };
      rec.on("result", (m: any) => fire(m?.result?.text ?? ""));
      rec.on("partialresult", (m: any) => fire(m?.result?.partial ?? ""));
      const src = ctx.createMediaStreamSource(stream);
      node = ctx.createScriptProcessor(4096, 1, 1);
      node.onaudioprocess = (e) => {
        if (recRef.current) return; // question mic in use
        try { rec.acceptWaveform(e.inputBuffer); } catch { /* ignore */ }
      };
      src.connect(node);
      node.connect(ctx.destination);
      setWakeState("on");
    })();
    return () => {
      cancelled = true;
      if (node) node.onaudioprocess = null;
      try { recognizer?.remove(); } catch { /* ignore */ }
      stream?.getTracks().forEach((t) => t.stop());
      void ctx?.close().catch(() => {});
    };
   }, [hidden, intro, wakeOn, stop.kind]);

  const startListening = async () => {
    stopSpeaking(); setSpeaking(false);
    stopListening();
    setMicHint("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setMicHint("This browser can't record audio — please type your question instead.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((m) => MediaRecorder.isTypeSupported(m));
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
      rec.onstop = () => {
        const wasFinish = finishRef.current;
        finishRef.current = false;
        stopListening();
        const recorded = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
        if (!wasFinish || recorded.size < 2000) return;
        void transcribe(recorded);
      };
      rec.onerror = () => {
        stopListening();
        setMicHint("Something went wrong with the mic — tap and try again, or type.");
      };
      recRef.current = rec;
      startedAtRef.current = Date.now();
      setListening(true);
      rec.start();

      // Auto-stop: end recording after a pause in speech (or 20 s cap).
      const ctx = new AudioContext();
      ctxRef.current = ctx;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const buf = new Uint8Array(analyser.fftSize);
      let quietSince = 0;
      silenceRef.current = window.setInterval(() => {
        analyser.getByteTimeDomainData(buf);
        let peak = 0;
        for (let i = 0; i < buf.length; i++) peak = Math.max(peak, Math.abs(buf[i]! - 128));
        const now = Date.now();
        if (peak > 6) quietSince = 0;
        else if (!quietSince) quietSince = now;
        const elapsed = now - startedAtRef.current;
        if (elapsed > 20000 || (quietSince && now - quietSince > 1400 && elapsed > 1000)) finishListening();
      }, 200);
    } catch {
      setMicHint("Microphone is blocked — allow it in your browser, or type your question instead.");
      setListening(false);
    }
  };

  const interrupt = () => {
    markPage({ speak_used: true });
    stopSpeaking(); setSpeaking(false); setAsking(true);
    void startListening();
  };

  const ask = async (question: string) => {
    if (!question.trim()) return;
    stopListening();
    setDraft(""); setAsking(false); setMicHint("");
    const history: Msg[] = [{ role: "assistant", content: desc }, ...thread];
    const next: Msg[] = [...thread, { role: "user", content: question }, { role: "assistant", content: "" }];
    setThread(next);
    const ac = new AbortController();
    abortRef.current = ac;
    try {
      const full = await streamGuide({ mode: "ask", prefs, artwork: artPayload, history, question }, (t) =>
        setThread((th) => [...th.slice(0, -1), { role: "assistant", content: t }]), ac.signal);
      setSpeaking(true);
      speak(full, () => setSpeaking(false));
    } catch (e: any) { if (!ac.signal.aborted) setError(e.message); }
  };

  askRef.current = (q: string) => { void ask(q); };
  wakeRef.current = () => interrupt();

  const upNext = tour[idx + 1]?.art;
  const advance = () => {
    if (idx === 2) {
      stopSpeaking(); setSpeaking(false); stopListening(); setIntro(2);
      window.scrollTo(0, 0);
    } else {
      setIdx((i) => i + 1);
      window.scrollTo(0, 0);
    }
  };

  if (hidden) return null;

  if (intro !== 0) return (
    <ExhibitionIntro
      number={intro}
      stops={tour.slice(intro === 1 ? 0 : 3, intro === 1 ? 3 : 6)}
      onEnter={() => {
        if (intro === 1) {
          setIntro(0);
          if (desc) { setSpeaking(true); speak(desc, () => setSpeaking(false)); }
        } else {
          // Entering Exhibition 2: do NOT re-enable the wake-word mic if the
          // user explicitly turned it off during Exhibition 1.
          setIntro(0);
          setIdx(3);
        }
        window.scrollTo(0, 0);
      }}
    />
  );

  return (
    <div className="pb-48">
      <header className="flex items-center justify-between px-6 pt-8">
        <span className="font-display text-xl">Whisper</span>
        <button onClick={onRetune} className="text-sm font-semibold text-primary">Retune guide</button>
      </header>

      <section key={art.id} className="settle px-6 pt-6">
        <div className="flex items-center justify-between">
          <p className="eyebrow text-muted-foreground">Exhibition {idx < 3 ? 1 : 2} · {(idx % 3) + 1}/3</p>
          {stop.kind === "generated" && <span className="eyebrow text-primary">Adapted to you</span>}
        </div>
        <div className="mt-4 rounded-[28px] bg-ink p-3">
          <img src={art.image} alt={art.title} width={1024} height={1280} className="aspect-[4/5] w-full rounded-[20px] object-contain" />
        </div>
        {stop.kind === "generated" && (
          <button onClick={() => (listening ? finishListening() : interrupt())} className="mt-5 w-full rounded-full bg-primary py-3.5 text-sm font-semibold text-primary-foreground">
            {listening ? "Listening… tap to stop" : "Tap to interrupt & speak"}
          </button>
        )}
        {stop.kind === "generated" && <div className="mt-3 flex items-center justify-between gap-3 rounded-full bg-card px-4 py-2.5 ring-1 ring-border">
          <span className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className={`size-2 rounded-full ${wakeState === "loading" ? "bg-primary animate-pulse" : wakeState === "on" ? "bg-primary" : "bg-muted-foreground/40"}`} />
            {wakeState === "loading" ? "Setting up hands-free listening…"
              : wakeState === "on" ? "Mic on — say “Musi”, then your question"
              : wakeState === "blocked" ? "Mic blocked — allow it to use “Musi”"
              : wakeState === "unsupported" ? "Hands-free not available in this browser"
              : "Hands-free is off"}
          </span>
          <button onClick={() => setWakeOn((v) => !v)} className="shrink-0 text-xs font-semibold text-primary">
            {wakeOn ? "Turn off" : "Turn on"}
          </button>
        </div>}
        <h2 className="mt-6 max-w-[18ch] font-display text-3xl leading-tight text-balance">{art.title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{art.artist}, {art.year} · {art.medium}</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {stop.kind === "generated" && Object.values(prefs).map((v) => (
            <span key={v} className="rounded-full bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground">{v}</span>
          ))}
        </div>
        <p className="mt-5 min-h-24 max-w-[40ch] text-base leading-relaxed text-pretty">
          {desc || (loading && <span className="text-muted-foreground">Tuning this story to you…</span>)}
        </p>
        {error && <p className="mt-3 text-sm text-destructive">{error}</p>}

        {(thread.length > 0 || asking) && (
          <div className="mt-6 rounded-[24px] bg-card p-5 ring-1 ring-border">
            <p className="eyebrow text-primary">Your conversation</p>
            <div className="mt-4 space-y-3">
              {thread.map((m, i) => (
                <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                  <p className={`max-w-[30ch] rounded-[16px] px-4 py-2.5 text-sm text-pretty ${m.role === "user" ? "rounded-br-sm bg-accent" : "rounded-bl-sm bg-background ring-1 ring-border"}`}>
                    {m.content || "…"}
                  </p>
                </div>
              ))}
            </div>
            {asking && (
              <>
                {thread.length === 0 && (
                  <div className="-mx-1 mt-4 flex gap-2 overflow-x-auto pb-1 px-1" style={{ scrollbarWidth: "none" }}>
                    {artworkSuggestions(art).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => { void ask(s); }}
                        className="shrink-0 rounded-full bg-background px-3.5 py-2 text-xs font-medium text-foreground ring-1 ring-border transition hover:ring-primary hover:text-primary active:scale-95"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                )}
                <form onSubmit={(e) => { e.preventDefault(); ask(draft); }} className="mt-3 flex gap-2">
                  <input
                    autoFocus
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={listening ? "Listening… speak your question" : transcribing ? "Transcribing…" : "Ask anything about this work"}
                    className="min-w-0 flex-1 rounded-full bg-background px-4 py-3 text-base ring-1 ring-border outline-none focus:ring-primary"
                  />
                  {transcribing ? (
                    <span className="grid size-11 shrink-0 place-items-center self-center rounded-full bg-background text-xs text-muted-foreground ring-1 ring-border" aria-label="Transcribing">…</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => (listening ? finishListening() : void startListening())}
                      aria-label={listening ? "Stop listening" : "Speak your question"}
                      className={`grid size-11 shrink-0 place-items-center self-center rounded-full ring-1 transition ${listening ? "bg-primary text-primary-foreground ring-primary" : "bg-background text-foreground ring-border hover:ring-primary"}`}
                    >
                      {listening ? (
                        <span className="text-xs font-bold tracking-tight">■</span>
                      ) : (
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <rect x="9" y="2" width="6" height="12" rx="3" />
                          <path d="M5 10a7 7 0 0 0 14 0" />
                          <path d="M12 19v3" />
                        </svg>
                      )}
                    </button>
                  )}
                  <button className="rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground">Ask</button>
                </form>
                {micHint && <p className="mt-2 text-xs text-muted-foreground">{micHint}</p>}
              </>
            )}
          </div>
        )}

        {stop.kind === "generated" && <div className="mt-3 flex items-center justify-between gap-3 rounded-full bg-card px-4 py-2.5 ring-1 ring-border">
          <span className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className={`size-2 rounded-full ${wakeState === "loading" ? "bg-primary animate-pulse" : wakeState === "on" ? "bg-primary" : "bg-muted-foreground/40"}`} />
            {wakeState === "loading" ? "Setting up hands-free listening…"
              : wakeState === "on" ? "Mic on — say “Musi”, then your question"
              : wakeState === "blocked" ? "Mic blocked — allow it to use “Musi”"
              : wakeState === "unsupported" ? "Hands-free not available in this browser"
              : "Hands-free is off"}
          </span>
          <button onClick={() => setWakeOn((v) => !v)} className="shrink-0 text-xs font-semibold text-primary">
            {wakeOn ? "Turn off" : "Turn on"}
          </button>
        </div>}
      </section>

      <section className="px-6 pt-10">
        {!upNext ? (
          <button onClick={() => onFinish(tour)} className="w-full rounded-full bg-ink py-3.5 text-sm font-semibold text-ink-foreground">Finish visit &amp; take quick survey</button>
        ) : (<>
         <p className="eyebrow text-muted-foreground">{idx === 2 ? "Coming up" : "Up next"}</p>
         {idx === 2 ? (
           <Button onClick={advance} className="mt-3 h-12 w-full rounded-full bg-ink text-ink-foreground hover:bg-ink/90">Continue to Exhibition 2 <span aria-hidden="true">→</span></Button>
         ) : <button onClick={advance} className="mt-3 flex w-full items-center gap-4 rounded-[20px] bg-card p-3 text-left ring-1 ring-border">
          <img src={upNext.image} alt="" loading="lazy" width={1024} height={1280} className="size-16 shrink-0 rounded-[14px] object-cover" />
          <div className="min-w-0">
            <p className="font-display text-lg leading-tight">{upNext.title}</p>
            <p className="text-sm text-muted-foreground">{upNext.artist}, {upNext.year}</p>
          </div>
          <span className="ml-auto text-lg font-semibold text-primary">→</span>
         </button>}
        </>)}
      </section>

      <div className="fixed inset-x-0 bottom-0 z-10">
        <div className="mx-auto max-w-md px-4 pb-4">
          <div className="flex items-center gap-4 rounded-[24px] bg-ink p-4 text-ink-foreground">
            <button onClick={togglePlay} aria-label={speaking ? "Pause" : "Play"} className="grid size-12 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
              {speaking ? "❙❙" : "▶"}
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{art.title}</p>
              <div className="mt-2 flex h-5 items-end gap-[3px]">
                {Array.from({ length: 14 }).map((_, i) => (
                  <span key={i} className={`h-full w-[3px] rounded-full bg-primary ${speaking ? "wave-bar" : "scale-y-30 opacity-50"}`} style={{ animationDelay: `${i * 0.08}s` }} />
                ))}
              </div>
            </div>
            <span className="shrink-0 text-xs opacity-60">{loading ? "Tuning…" : speaking ? "Speaking" : "Paused"}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
