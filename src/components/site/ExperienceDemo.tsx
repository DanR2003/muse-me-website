// "What using it feels like": a visit in five steps, played on the app's real screens.
//
// The screens are the app's own components (onboarding quiz, room overview, artwork view). When the
// server has an AI provider configured, the guide's words come from the real guide (/api/guide);
// otherwise the demo says so and answers from prepared texts written from the same curator notes.
// The visitor profile is simplified here: it counts the kinds of question asked, where the app's
// profile AI distils interests from everything the visitor says.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { OnboardingQuiz } from "@/components/onboarding/OnboardingQuiz";
import { RoomEntryView } from "@/components/museum/RoomEntryView";
import { ArtworkDetailView } from "@/components/museum/ArtworkDetailView";
import type { Artwork } from "@/lib/artworks";
import type { Msg } from "@/lib/guide-prompts";
import { quizRequests, type QuizAnswer } from "@/lib/visitor-preferences";
import { WELCOME_ROOM_CLIP, WELCOME_ROOM_TEXT } from "@/lib/welcome";
import {
  DEMO_HANGINGS,
  TEMERAIRE,
  THEME_INTEREST,
  dominantTheme,
  findPrepared,
  initialSuggestions,
  nextRecommendation,
  openingLine,
  rankedSuggestions,
  type Theme,
} from "@/lib/site/demo-content";
import { askLiveGuide, liveProvider } from "@/lib/site/live-guide";
import { Arrow, PhoneFrame, Reveal } from "./primitives";

const STEPS = [
  {
    title: "Preparing the visit",
    short: "Prepare",
    body: "Four quick questions shape the guide: who is listening, how much detail, how long to spend at each work, and which voice. Tap through them on the phone.",
  },
  {
    title: "Entering the room",
    short: "Enter",
    body: "The guide welcomes you and shows what hangs in the room, so you know where to start. Tap a work to walk over to it.",
  },
  {
    title: "Discovering an artwork",
    short: "Discover",
    body: "Stop in front of a work and the guide begins with what makes it worth your time, and something to look for.",
  },
  {
    title: "Asking questions",
    short: "Ask",
    body: "Tap a suggested question or type your own. In the app you can also simply speak; headphones recommended.",
  },
  {
    title: "Exploring further",
    short: "Explore",
    body: "Your questions tell the guide what interests you. Its suggestions, and where it sends you next, follow from them.",
  },
] as const;

type Live = { state: "checking" } | { state: "live"; provider: string } | { state: "prepared" };
const ZERO: Record<Theme, number> = { story: 0, technique: 0, looking: 0 };

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function ExperienceDemo() {
  const [step, setStep] = useState(0);
  const [quizRun, setQuizRun] = useState(0);
  const [answers, setAnswers] = useState<QuizAnswer[]>([]);
  const [art, setArt] = useState<Artwork>(TEMERAIRE);
  const [caption, setCaption] = useState("");
  const [speaking, setSpeaking] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [asked, setAsked] = useState<string[]>([]);
  const [counts, setCounts] = useState<Record<Theme, number>>(ZERO);
  const [seen, setSeen] = useState<string[]>([]);
  const [live, setLive] = useState<Live>({ state: "checking" });
  const turn = useRef(0); // each new thing the guide says cancels the previous one
  const abort = useRef<AbortController | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const history = useRef(new Map<string, Msg[]>());

  useEffect(() => {
    let on = true;
    void liveProvider().then((provider) => {
      if (on) setLive(provider ? { state: "live", provider } : { state: "prepared" });
    });
    return () => {
      on = false;
    };
  }, []);

  // Silence everything the guide is doing.
  const hush = useCallback(() => {
    turn.current++;
    abort.current?.abort();
    abort.current = null;
    audio.current?.pause();
    setSpeaking(false);
    setThinking(false);
  }, []);
  useEffect(() => hush, [hush]);

  // A prepared answer, revealed at an easy reading pace, as the app's captions follow its voice.
  const reveal = useCallback(
    (text: string) => {
      hush();
      const id = turn.current;
      const words = text.split(" ");
      if (prefersReducedMotion()) {
        setCaption(text);
        return;
      }
      setThinking(true);
      setCaption("");
      let i = 0;
      const tick = () => {
        if (id !== turn.current) return;
        if (i === 0) {
          setThinking(false);
          setSpeaking(true);
        }
        i = Math.min(words.length, i + 2);
        setCaption(words.slice(0, i).join(" "));
        if (i < words.length) setTimeout(tick, 120);
        else setSpeaking(false);
      };
      setTimeout(tick, 550);
    },
    [hush],
  );

  // The real guide, streaming. Falls back to the prepared text if the request fails.
  const speakLive = useCallback(
    async (
      provider: string,
      work: Artwork,
      mode: "describe" | "ask",
      fallback: string,
      question?: string,
    ) => {
      hush();
      const id = turn.current;
      const controller = new AbortController();
      abort.current = controller;
      setThinking(true);
      setCaption("");
      const past = history.current.get(work.id) ?? [];
      try {
        const text = await askLiveGuide({
          mode,
          artwork: work,
          provider,
          ...(question ? { question } : {}),
          history: past,
          notes: quizRequests(answers).map((r) => `Please ${r.topic}.`),
          signal: controller.signal,
          onText: (t) => {
            if (id !== turn.current) return;
            setThinking(false);
            setSpeaking(true);
            setCaption(t);
          },
        });
        if (id !== turn.current) return;
        setSpeaking(false);
        if (!text) return reveal(fallback);
        history.current.set(work.id, [
          ...past,
          ...(question ? [{ role: "user" as const, content: question }] : []),
          { role: "assistant" as const, content: text },
        ]);
      } catch {
        if (id === turn.current) reveal(fallback);
      }
    },
    [answers, hush, reveal],
  );

  // Arriving at a work: the guide's opening.
  const arrive = useCallback(
    (work: Artwork) => {
      setArt(work);
      setSeen((s) => (s.includes(work.id) ? s : [...s, work.id]));
      setStep(2);
      if (live.state === "live") void speakLive(live.provider, work, "describe", openingLine(work));
      else reveal(openingLine(work));
    },
    [live, reveal, speakLive],
  );

  const ask = useCallback(
    (text: string) => {
      const prepared = findPrepared(art, text);
      if (prepared) {
        setAsked((a) => (a.includes(prepared.q) ? a : [...a, prepared.q]));
        setCounts((c) => ({ ...c, [prepared.theme]: c[prepared.theme] + 1 }));
      }
      setStep(3);
      if (live.state === "live") {
        void speakLive(live.provider, art, "ask", prepared?.a ?? "", text);
        return;
      }
      reveal(
        prepared?.a ??
          "In this preview I only have prepared answers, so I can’t answer that one. Try one of the suggested questions, or open the app, where the guide answers anything you ask.",
      );
    },
    [art, live, reveal, speakLive],
  );

  const playWelcome = () => {
    hush();
    const a = (audio.current ??= new Audio(WELCOME_ROOM_CLIP));
    a.currentTime = 0;
    a.onended = () => setSpeaking(false);
    void a
      .play()
      .then(() => setSpeaking(true))
      .catch(() => setSpeaking(false));
  };

  const go = (next: number) => {
    if (next === step) return;
    hush();
    if (next === 0) setQuizRun((r) => r + 1);
    if (next === 2 || next === 3) {
      if (next === 2 || !caption) arrive(art);
      setStep(next);
      return;
    }
    setStep(next);
  };

  const theme = dominantTheme(counts);
  const rec = useMemo(() => nextRecommendation(art, seen, theme), [art, seen, theme]);
  const suggestions = asked.length
    ? rankedSuggestions(art, asked, counts)
    : initialSuggestions(art);
  const requests = quizRequests(answers);
  const totalAsked = counts.story + counts.technique + counts.looking;

  // The room overview, with the suggested next work first and its reason under its title.
  const roomHangings =
    step === 4 ? [rec.hanging, ...DEMO_HANGINGS.filter((h) => h !== rec.hanging)] : DEMO_HANGINGS;
  const picks =
    step === 4 && theme
      ? new Map([
          [
            rec.hanging.art.id,
            { label: rec.hanging.art.title, hook: `Suggested next: ${THEME_INTEREST[theme]}` },
          ],
        ])
      : undefined;

  let screen;
  if (step === 0) {
    screen = (
      <OnboardingQuiz
        key={quizRun}
        onComplete={(a) => {
          setAnswers(a);
          setStep(1);
        }}
      />
    );
  } else if (step === 1 || step === 4) {
    screen = (
      <div className="absolute inset-0 overflow-y-auto overscroll-contain">
        <RoomEntryView
          roomNumber={3}
          roomName="Light & Water"
          hangings={roomHangings}
          caption={step === 4 ? rec.text : WELCOME_ROOM_TEXT}
          speaking={speaking}
          onSelectArtwork={(h) => arrive(h.art)}
          {...(picks ? { pickedDescriptions: picks } : {})}
        />
      </div>
    );
  } else {
    screen = (
      <ArtworkDetailView
        key={art.id}
        artwork={art}
        caption={caption}
        speaking={speaking}
        thinking={thinking}
        suggestions={suggestions}
        onSend={ask}
        onStop={hush}
        voiceEnabled={live.state === "live"}
      />
    );
  }

  const stageArt = step === 4 ? rec.hanging.art : art;

  return (
    <section
      id="experience"
      aria-labelledby="experience-title"
      className="relative overflow-clip bg-night py-24 text-paper sm:py-32"
    >
      <div className="mx-auto max-w-[1320px] px-5 sm:px-8">
        <Reveal className="grid gap-8 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <p className="site-label text-clay-light">Try it</p>
            <h2
              id="experience-title"
              className="site-display mt-5 text-[clamp(2.5rem,5.4vw,4.75rem)] leading-[0.98] text-balance"
            >
              A visit, <em>step by step.</em>
            </h2>
          </div>
          <p className="max-w-md text-[16px] leading-relaxed text-paper/70 lg:col-span-4 lg:col-start-9">
            These are the app’s own screens. Use them as you would in the gallery: answer the
            questions, pick a painting, ask about it.
          </p>
        </Reveal>

        <div className="mt-14 grid gap-10 lg:mt-20 lg:grid-cols-12 lg:gap-12">
          {/* ── The steps ── */}
          <div className="min-w-0 lg:col-span-4">
            {/* Phones: the steps as a row of tabs */}
            <ol className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-2 [scrollbar-width:none] lg:hidden">
              {STEPS.map((s, i) => (
                <li key={s.title} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => go(i)}
                    aria-current={step === i ? "step" : undefined}
                    className={`h-10 rounded-full px-4 text-[14px] font-medium transition ${
                      step === i
                        ? "bg-paper text-night"
                        : "border border-paper/20 text-paper/70 hover:text-paper"
                    }`}
                  >
                    <span className="mr-1.5 tabular-nums opacity-60">{i + 1}</span>
                    {s.short}
                  </button>
                </li>
              ))}
            </ol>

            {/* Larger screens: the steps as a list, the current one open */}
            <ol className="hidden border-t border-paper/15 lg:block">
              {STEPS.map((s, i) => (
                <li key={s.title} className="border-b border-paper/15">
                  <button
                    type="button"
                    onClick={() => go(i)}
                    aria-current={step === i ? "step" : undefined}
                    className="group flex w-full items-baseline gap-5 py-5 text-left"
                  >
                    <span
                      className={`w-6 text-[13px] font-semibold tabular-nums ${step === i ? "text-clay-light" : "text-paper/40"}`}
                    >
                      0{i + 1}
                    </span>
                    <span
                      className={`site-display text-[24px] leading-tight transition-colors ${step === i ? "text-paper" : "text-paper/50 group-hover:text-paper/80"}`}
                    >
                      {s.title}
                    </span>
                  </button>
                  {step === i && (
                    <div className="settle pb-6 pl-11 pr-2">
                      <p className="text-[15px] leading-relaxed text-paper/70">{s.body}</p>
                      <StepNotes
                        step={i}
                        requests={requests.map((r) => r.topic)}
                        theme={theme}
                        counts={counts}
                        totalAsked={totalAsked}
                        speaking={speaking}
                        onWelcome={playWelcome}
                      />
                    </div>
                  )}
                </li>
              ))}
            </ol>

            <ModeNote live={live} />
          </div>

          {/* ── The stage: the work you're standing at, and the phone ── */}
          <div className="min-w-0 lg:col-span-8">
            <div className="relative flex flex-col items-center gap-10 lg:flex-row lg:items-center lg:justify-end lg:gap-0">
              <Stage step={step} art={stageArt} />
              <div className="relative z-10 [--demo-s:0.8] min-[400px]:[--demo-s:0.88] sm:[--demo-s:0.92] lg:-ml-16 lg:[--demo-s:0.9]">
                <PhoneFrame scale="var(--demo-s)" label="The app, interactive demo">
                  {screen}
                </PhoneFrame>
              </div>
            </div>

            {/* Phones: what this step is, under the phone */}
            <div className="mt-8 lg:hidden" aria-live="polite">
              <p className="site-label text-clay-light">
                Step {step + 1} of {STEPS.length}
              </p>
              <h3 className="site-display mt-2 text-[28px] leading-tight">{STEPS[step]!.title}</h3>
              <p className="mt-3 text-[15px] leading-relaxed text-paper/70">{STEPS[step]!.body}</p>
              <StepNotes
                step={step}
                requests={requests.map((r) => r.topic)}
                theme={theme}
                counts={counts}
                totalAsked={totalAsked}
                speaking={speaking}
                onWelcome={playWelcome}
              />
            </div>

            <div className="mt-8 flex items-center justify-between gap-3 border-t border-paper/15 pt-6">
              <button
                type="button"
                onClick={() => go(step - 1)}
                disabled={step === 0}
                className="h-11 rounded-full px-4 text-[14px] font-medium text-paper/70 transition hover:text-paper disabled:pointer-events-none disabled:opacity-30"
              >
                ← Back
              </button>
              {step < STEPS.length - 1 ? (
                <button
                  type="button"
                  onClick={() => go(step + 1)}
                  className="group inline-flex h-11 items-center gap-2 rounded-full bg-paper px-5 text-[14px] font-semibold text-night transition hover:bg-white"
                >
                  Next: {STEPS[step + 1]!.short} <Arrow />
                </button>
              ) : (
                <a
                  href="/navigation"
                  className="group inline-flex h-11 items-center gap-2 rounded-full bg-clay-light px-5 text-[14px] font-semibold text-night transition hover:bg-paper"
                >
                  Open the full app <Arrow />
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// Behind the phone: the painting being looked at, or the room's wall of works.
function Stage({ step, art }: { step: number; art: Artwork }) {
  if (step === 0)
    return (
      <div className="hidden flex-1 self-stretch lg:flex lg:items-center">
        <p className="site-display max-w-sm text-[clamp(2rem,3.2vw,3rem)] leading-[1.05] text-paper/90">
          <em>Before the visit:</em> thirty seconds, four questions, no account.
        </p>
      </div>
    );
  if (step === 1)
    return (
      <div className="hidden flex-1 lg:block" aria-hidden="true">
        {/* The three works hanging on one wall */}
        <div className="flex items-center justify-center gap-5 border-b border-paper/10 pb-10 pr-20">
          {[DEMO_HANGINGS[1]!, DEMO_HANGINGS[0]!, DEMO_HANGINGS[2]!].map((h) => (
            <img
              key={h.art.id}
              src={h.art.image}
              alt=""
              loading="lazy"
              className={`h-auto object-contain shadow-[0_20px_40px_-20px_rgb(0_0_0/0.8)] ${h.wall === "center" ? "w-[42%]" : "w-[24%]"}`}
            />
          ))}
        </div>
        <p className="mt-4 pr-20 text-center text-[12px] text-paper/50">Room 3 · three works</p>
      </div>
    );
  return (
    <figure key={art.id} className="settle hidden flex-1 lg:block">
      <img
        src={art.image}
        alt={`${art.title} by ${art.artist}`}
        loading="lazy"
        className="max-h-[560px] w-full object-contain object-left shadow-[0_30px_60px_-30px_rgb(0_0_0/0.9)]"
      />
      <figcaption className="mt-3 text-[12px] text-paper/60">
        <span className="text-paper/90">{art.artist}</span>,{" "}
        <em className="font-display">{art.title}</em>, {art.year}
        {step === 4 && <span className="ml-2 text-clay-light">· suggested next</span>}
      </figcaption>
    </figure>
  );
}

function StepNotes({
  step,
  requests,
  theme,
  counts,
  totalAsked,
  speaking,
  onWelcome,
}: {
  step: number;
  requests: string[];
  theme: Theme | null;
  counts: Record<Theme, number>;
  totalAsked: number;
  speaking: boolean;
  onWelcome: () => void;
}) {
  if (step === 0)
    return (
      <p className="mt-4 text-[13px] leading-relaxed text-paper/50">
        Choosing how much time you have for the whole visit, and getting a route to match, is in
        development.
      </p>
    );
  if (step === 1)
    return (
      <div className="mt-5 space-y-4">
        <button
          type="button"
          onClick={onWelcome}
          className="inline-flex h-10 items-center gap-2.5 rounded-full border border-paper/25 px-4 text-[13px] font-medium text-paper transition hover:border-paper"
        >
          <span aria-hidden="true">{speaking ? "■" : "▶"}</span>
          {speaking ? "Playing the welcome" : "Hear the recorded welcome"}
        </button>
        {requests.length > 0 && (
          <div>
            <p className="site-label text-paper/45">From your answers, the guide will</p>
            <ul className="mt-2 space-y-1 text-[14px] text-paper/80">
              {requests.map((r) => (
                <li key={r}>— {r}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  if (step === 3 && totalAsked === 0)
    return (
      <p className="mt-4 text-[13px] leading-relaxed text-paper/50">
        Try a question, then another: watch the suggestions change.
      </p>
    );
  if (step === 4)
    return (
      <div className="mt-5">
        <p className="site-label text-paper/45">What the guide has noticed</p>
        {theme ? (
          <ul className="mt-3 space-y-2.5">
            {(Object.keys(counts) as Theme[]).map((t) => (
              <li key={t} className="text-[13px] text-paper/80">
                <div className="flex justify-between">
                  <span>{THEME_INTEREST[t]}</span>
                  <span className="tabular-nums text-paper/50">{counts[t]}</span>
                </div>
                <div className="mt-1 h-px bg-paper/15">
                  <div
                    className="h-px bg-clay-light transition-[width] duration-700"
                    style={{ width: `${(counts[t] / Math.max(1, totalAsked)) * 100}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-[13px] text-paper/60">
            Nothing yet: go back a step and ask a question or two.
          </p>
        )}
        <p className="mt-4 text-[12px] leading-relaxed text-paper/45">
          Simplified for this page. In the app, the guide picks up interests from everything you say
          and its background research favours them.
        </p>
      </div>
    );
  return null;
}

function ModeNote({ live }: { live: Live }) {
  const text =
    live.state === "checking"
      ? "Checking whether the live guide is available…"
      : live.state === "live"
        ? "Connected to the live guide: its words are generated as you go, from the curator notes for each work."
        : "The live guide isn’t connected on this page, so answers come from a prepared set written from the same curator notes. Open the app to ask anything.";
  return (
    <p className="mt-6 flex gap-3 text-[12px] leading-relaxed text-paper/50" aria-live="polite">
      <span
        className={`mt-1.5 size-1.5 shrink-0 rounded-full ${live.state === "live" ? "bg-clay-light" : "bg-paper/40"}`}
        aria-hidden="true"
      />
      {text}
    </p>
  );
}
