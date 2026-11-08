// Real-life navigation: track where the visitor is in a real room from the phone's motion sensors
// (pedestrian dead reckoning). Tour mode is the AI-guided visit: the same guide as the 3D gallery
// (welcome, research, visitor profile), but it starts on a work when the visitor stops in front of
// it (or taps "I'm here" on the map) instead of when they tap it. "Measure the room" sets up the
// room and the tracking.
import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ChatBar } from "@/components/museum/ChatBar";
import { RealtimeControls } from "@/components/museum/RealtimeControls";
import { ArtworkDetailView } from "@/components/museum/ArtworkDetailView";
import { EarbudsScreen } from "@/components/museum/EarbudsScreen";
import { RoomEntryView } from "@/components/museum/RoomEntryView";
import { RoomLocatorView } from "@/components/museum/RoomLocatorView";
import { AiProfileImport } from "@/components/onboarding/AiProfileImport";
import { OnboardingQuiz } from "@/components/onboarding/OnboardingQuiz";
import { useMuseumGuide } from "@/hooks/use-museum-guide";
import type { QuizAnswer } from "@/lib/visitor-preferences";
import { archivedArtworks, artworks, type Artwork } from "@/lib/artworks";
import { chooseProvider } from "@/lib/ai-provider";
import { ROOM_LABEL } from "@/config/room";
import { unlockAudio } from "@/lib/voice";
import { roomHangings } from "@/lib/navigation/guide-room";
import {
  DEFAULT_ROOM,
  parseRoom,
  viewingSpot,
  type RoomPlan,
  type Vec,
} from "@/lib/navigation/room";
import { CalibrationRecorder } from "@/lib/navigation/calibration";
import {
  DeadReckoning,
  DEFAULT_SETTINGS as DEFAULT_PDR_SETTINGS,
  type PdrSettings,
  type TrackState,
} from "@/lib/navigation/pdr";
import {
  DEFAULT_TOUR_SETTINGS,
  Tour,
  type TourEvent,
  type TourSettings,
} from "@/lib/navigation/tour";
import { requestSensors, subscribeSensors, type SensorStatus } from "@/lib/navigation/sensors";
import { downloadFile, NavigationLog, stamp } from "@/lib/navigation/log";

type Settings = PdrSettings & TourSettings;
const DEFAULT_SETTINGS: Settings = { ...DEFAULT_PDR_SETTINGS, ...DEFAULT_TOUR_SETTINGS };
type Mode = "tour" | "calibrate";
// Before the tour: welcome and preferences, the visitor's own AI's profile, then the room.
// "measure" is the room set-up and tracking tools, off the map tab.
type Stage = "quiz" | "ai-profile" | "room" | "tour" | "measure";
// The tour's tabs, swiped through left to right. Earbuds (hands-free dark mode) is default.
const TABS = ["Earbuds", "Artworks", "Map"] as const;
const EARBUDS = 0;
const ARTWORKS = 1;
const MAP = 2;
const CATALOGUE = [...artworks, ...archivedArtworks]; // the works the guide knows

export const Route = createFileRoute("/navigation")({
  head: () => ({ meta: [{ title: "Real-life navigation — Whisper" }] }),
  component: Navigation,
});

const ROOM_KEY = "musi:room:v1";
const SETTINGS_KEY = "musi:pdr-settings:v1";

function loadRoom(): RoomPlan {
  try {
    const saved = localStorage.getItem(ROOM_KEY);
    return saved ? parseRoom(saved) : DEFAULT_ROOM;
  } catch {
    return DEFAULT_ROOM;
  }
}
function loadSettings(): Settings {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}") };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

const STATUS_TEXT: Record<SensorStatus, string> = {
  idle: "",
  granted: "",
  denied: "Motion access was declined. Allow it in Safari's settings for this site, then reload.",
  unsupported: "This device has no motion sensors. Use the simulator below.",
  insecure: "Motion sensors need HTTPS. Open the deployed site, or use the simulator.",
};
const STATE_TEXT: Record<TrackState, string> = {
  waiting: "On the start spot: waiting for your first step",
  walking: "Walking",
  standing: "Standing still",
};

function Navigation() {
  const [room, setRoom] = useState<RoomPlan>(DEFAULT_ROOM);
  const [roomLabel, setRoomLabel] = useState(ROOM_LABEL);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const tracker = useRef<DeadReckoning | null>(null);
  const log = useRef(new NavigationLog());
  const calibration = useRef(new CalibrationRecorder());
  const tour = useRef(new Tour(DEFAULT_ROOM));
  const [mode, setMode] = useState<Mode>("tour");
  const modeRef = useRef<Mode>("tour");
  modeRef.current = mode;
  const [status, setStatus] = useState<SensorStatus>("idle");
  const [motionSeen, setMotionSeen] = useState(false); // real motion samples have arrived
  const [simulating, setSimulating] = useState(false);
  const [, setFrame] = useState(0); // redraws the readouts ~10 times a second

  // The AI guide, for the works in the room plan it knows.
  const { hangings, unknown } = useMemo(() => roomHangings(room, CATALOGUE), [room]);
  const guide = useMuseumGuide(hangings, { realRoom: true });
  const [visit, setVisit] = useState<"off" | "voice" | "text">("off");
  // Read from the 10-per-second loop, which outlives renders.
  const live = useRef({ guide, hangings, visit });
  live.current = { guide, hangings, visit };
  const guideAt = useRef<string | null>(null); // the work the guide is talking about
  const warmed = useRef<string | null>(null); // the next work, prepared in advance
  const [stage, setStage] = useState<Stage>("quiz");
  const quizAnswers = useRef<QuizAnswer[]>([]);
  const visitBegun = useRef(false); // the onboarding already started this visit
  const [tab, setTab] = useState(0);
  const slider = useRef<HTMLDivElement>(null);

  // Load the saved room and settings once in the browser (not during server rendering).
  useEffect(() => {
    // For testing: /navigation?step=tour skips the welcome, preferences and room screens, and
    // ?step=measure opens the room set-up.
    const step = new URLSearchParams(window.location.search).get("step");
    if (step === "tour") setStage("tour");
    if (step === "measure") {
      setMode("calibrate");
      setStage("measure");
    }
    const r = loadRoom();
    const s = loadSettings();
    setRoom(r);
    setSettings(s);
    tracker.current = new DeadReckoning(r, s);
    tour.current = new Tour(r, s);
    // As on the landing page: pick the AI backend for the visit and warm the welcome clip.
    void chooseProvider();
    void fetch("/welcome-room.wav").catch(() => {});
  }, []);

  const record = useCallback((event: string, time = performance.now()) => {
    if (tracker.current) log.current.add(time, event, tracker.current);
  }, []);

  // Tell the guide where the visitor is. Arriving at a work (stopping, or "I'm here") is what
  // tapping a work is in the 3D gallery; walking away is going back into the room.
  const syncGuide = useCallback(() => {
    const { guide: g, hangings: works, visit: v } = live.current;
    if (v === "off") return;
    const art = (id: string) => works.find((h) => h.art.id === id)?.art;
    const s = tour.current.status;
    const at = s.kind === "arrived" ? s.id : null;
    if (at !== guideAt.current) {
      const left = guideAt.current;
      guideAt.current = at;
      const a = at ? art(at) : null;
      const before = left ? art(left) : null;
      if (a) void g.describe(a);
      else if (before) {
        g.prepareReturn(before);
        void g.speakReturn(); // the "where next" line
      }
    }
    // Start preparing the next work while they walk over.
    const next = tour.current.target;
    if (next && next.id !== warmed.current) {
      warmed.current = next.id;
      const a = art(next.id);
      if (a) g.warmUp(a);
    }
  }, []);

  // ~10 times a second: arrived / left (in tour mode), then redraw.
  useEffect(() => {
    const id = setInterval(() => {
      const t = tracker.current;
      if (t && modeRef.current === "tour") {
        const time = performance.now();
        for (const e of tour.current.update(time, t)) record(eventName(e), time);
        syncGuide();
      }
      setFrame((f) => f + 1);
    }, 100);
    return () => clearInterval(id);
  }, [record, syncGuide]);
  const onStep = useCallback(
    (time = performance.now()) => {
      record("step", time);
      if (tracker.current) calibration.current.step(time, tracker.current);
    },
    [record],
  );

  // Real sensors: every motion sample may be a step; the log keeps 5 rows a second plus every step.
  useEffect(() => {
    if (status !== "granted") return;
    let lastRow = 0;
    return subscribeSensors({
      onMotion: (time, sample) => {
        const t = tracker.current;
        if (!t) return;
        setMotionSeen(true);
        const ignored = t.ignoredSteps;
        if (t.motion(time, sample.vertical, sample.turnRate)) onStep(time);
        else if (t.ignoredSteps > ignored) record("step_ignored_turning", time);
        else if (time - lastRow >= 200) {
          lastRow = time;
          record("sample", time);
          calibration.current.sample(t);
        }
      },
      onHeading: (time, degrees, accuracy) => tracker.current?.compass(time, degrees, accuracy),
    });
  }, [status, record, onStep]);

  // Every (re)start on the start spot also begins a new calibration walk.
  const begin = (event: string, reference?: number) => {
    const t = tracker.current;
    if (!t) return;
    if (reference === undefined) t.start();
    else t.start(reference);
    calibration.current.begin(performance.now(), room);
    tour.current.reset();
    record(event);
  };

  // Tour mode's manual override: "I'm here right now" on the start spot or at an artwork.
  const imHere = (place: string) => {
    const t = tracker.current;
    if (!t) return;
    const time = performance.now();
    const e = tour.current.imHere(time, t, place);
    if (e) record(eventName(e), time);
    syncGuide(); // the guide reacts right away, not at the next tick
  };

  const start = async () => {
    const result = await requestSensors();
    setStatus(result);
    if (result !== "granted") return;
    setSimulating(false);
    begin("start");
  };

  // The guided tour starts like "Enter with/without voice" on the landing page: a new visit (the
  // previous visitor profile is flushed), then the live voice or the text guide. Everything that
  // needs the tap (audio, motion access) is asked for before anything is awaited.
  const startTour = (voice: boolean) => {
    if (voice) unlockAudio();
    const sensors = requestSensors();
    if (!visitBegun.current) guide.beginVisit();
    visitBegun.current = false;
    guideAt.current = null;
    warmed.current = null;
    if (voice) void guide.connectRealtime(); // first: it switches the guide to voice
    guide.playWelcome(); // with voice: the recorded welcome while the live voice connects
    setVisit(voice ? "voice" : "text");
    record(voice ? "guide_start_voice" : "guide_start_text");
    void sensors.then((result) => {
      setStatus(result);
      if (result === "granted") begin("start");
    });
  };

  // The onboarding. A new visit starts once it is done (the previous visitor profile is flushed),
  // and then the guide learns this visitor's preferences: starting the visit later, on "Start
  // Gallery Tour", would wipe them again.
  const finishQuiz = (answers: QuizAnswer[]) => {
    quizAnswers.current = answers;
    setStage("ai-profile");
  };
  const finishOnboarding = (aiProfile: string | null) => {
    guide.beginVisit();
    visitBegun.current = true;
    // Into the visitor profile (shown in the AI monitor), which every AI of the guide reads.
    guide.applyPreferences({ quizAnswers: quizAnswers.current, aiProfile });
    setStage("room");
  };

  const backToStart = () => begin("back_to_start");

  // Tapping an artwork: "I'm standing in front of it now."
  const arrive = (artworkId: string) => {
    const t = tracker.current;
    const art = room.artworks.find((a) => a.id === artworkId);
    if (!t || !art || calibration.current.phase !== "outward") return;
    const time = performance.now();
    calibration.current.arrive(time, art, t);
    record(`arrived:${artworkId}`, time);
  };

  const backAtStart = () => {
    const t = tracker.current;
    if (!t) return;
    const time = performance.now();
    record("back_at_start", time); // logged before the position snaps back, to keep the drift
    calibration.current.backAtStart(time, t);
  };

  // Use where the walk found the works as the room plan.
  const useMeasured = () => {
    applyRoom(calibration.current.measuredRoom(room));
  };

  const finish = () => {
    const report = calibration.current.report(room, settings, {
      sensors: simulating ? "simulator" : "phone",
      device: navigator.userAgent,
      forwardCompassDeg: tracker.current?.forwardReference ?? null,
    });
    downloadFile(
      `calibration-${stamp()}.json`,
      JSON.stringify(report, null, 2),
      "application/json",
    );
    record("calibration_finished");
  };

  const applySettings = (next: Settings) => {
    setSettings(next);
    tracker.current?.configure(next);
    tour.current.configure(next);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    record("settings");
  };

  const applyRoom = (next: RoomPlan) => {
    setRoom(next);
    localStorage.setItem(ROOM_KEY, JSON.stringify(next));
    tracker.current = new DeadReckoning(next, settings);
    calibration.current = new CalibrationRecorder(); // a walk in the old room no longer applies
    tour.current = new Tour(next, settings);
    record("room");
  };

  const t = tracker.current;
  const now = performance.now();
  const targets = t ? [...t.targets()].sort((a, b) => a.distance - b.distance) : [];
  const status_ = tour.current.status;
  const currentArt =
    status_.kind === "arrived"
      ? (hangings.find((h) => h.art.id === status_.id)?.art ?? null)
      : null;

  // The tabs are one row of full-width panels that scrolls sideways and snaps: swiping and the
  // tab bar both move it, and the tab shown is read back from where it stopped.
  const goTab = (i: number) => {
    const el = slider.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  };
  const onSlide = () => {
    const el = slider.current;
    if (!el || !el.clientWidth) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    if (i !== tab) setTab(i);
  };
  const openMeasure = () => {
    setMode("calibrate");
    setStage("measure");
  };
  const closeMeasure = () => {
    setMode("tour");
    setStage("tour");
    setTab(MAP); // the tabs come back on the map
    setTimeout(() => goTab(MAP), 50);
  };
  // Earbuds mode's tap (and its pause button): stop the guide mid-sentence. The guide carries on
  // by itself at the next artwork. The visitor leaves earbuds mode by swiping.
  const hush = () => {
    if (guide.speaking) guide.stop();
  };

  if (stage === "quiz") return <OnboardingQuiz onComplete={finishQuiz} />;
  if (stage === "ai-profile")
    return (
      <AiProfileImport
        onSubmit={(text) => finishOnboarding(text)}
        onSkip={() => finishOnboarding(null)}
      />
    );
  if (stage === "room")
    return (
      <RoomLocatorView
        room={roomLabel}
        artworks={hangings.map((h) => h.art)}
        onSelectRoom={(selected) => {
          applyRoom(parseRoom(JSON.stringify(selected.room)));
          setRoomLabel(selected.label);
        }}
        onStart={(voice) => {
          startTour(voice);
          setStage("tour");
          setTab(EARBUDS);
        }}
      />
    );

  if (stage === "tour") {
    const dark = tab === EARBUDS;
    const at = currentArt ? hangings.find((h) => h.art.id === currentArt.id) : undefined;
    const live = guide.realtime
      ? { micOn: guide.micOn, userSpeaking: guide.userSpeaking, toggleMic: guide.toggleMic }
      : undefined;
    return (
      <div
        className={`fixed inset-0 flex flex-col ${dark ? "bg-[#1d1916]" : "bg-background"} text-foreground`}
      >
        <nav
          className={`shrink-0 px-4 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] ${dark ? "bg-[#1d1916]" : "bg-background"}`}
        >
          <div
            className={`mx-auto grid max-w-md grid-cols-3 gap-1 rounded-full p-1 text-sm ${dark ? "bg-white/10" : "bg-muted"}`}
          >
            {TABS.map((name, i) => (
              <button
                key={name}
                type="button"
                onClick={() => goTab(i)}
                className={`relative rounded-full py-1.5 transition ${
                  tab === i
                    ? dark
                      ? "bg-white/20 font-medium text-white"
                      : "bg-card font-medium shadow-xs text-foreground"
                    : dark
                      ? "text-white/60 hover:text-white"
                      : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {name}
                {/* At an artwork, while looking at another tab: its details are waiting. */}
                {i === ARTWORKS && currentArt && tab !== ARTWORKS && (
                  <span className="absolute right-3 top-1.5 size-1.5 rounded-full bg-primary" />
                )}
              </button>
            ))}
          </div>
        </nav>

        <div
          ref={slider}
          onScroll={onSlide}
          className="flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {/* 1. Earbuds mode: default hands-free dark screen */}
          <section className="h-full w-full shrink-0 snap-start snap-always overflow-hidden">
            <EarbudsScreen
              active={dark}
              caption={guide.caption}
              speaking={guide.speaking}
              onStop={hush}
              roomNumber={roomLabel.number}
              roomName={roomLabel.name}
              hangings={hangings}
              activeHanging={at ?? null}
              onViewLightMode={() => goTab(ARTWORKS)}
              onSelectArtwork={(h) => {
                const wallH = hangings.find((x) => x.art.id === h.art.id);
                if (wallH) {
                  guide.approach(wallH.art);
                  guide.warmUp(wallH.art);
                  void guide.describe(wallH.art);
                }
                goTab(ARTWORKS);
              }}
            />
          </section>

          {/* 2. The artworks: the room's overview, or the work the visitor is standing at */}
          <section className="h-full w-full shrink-0 snap-start snap-always overflow-y-auto">
            {currentArt ? (
              <ArtworkDetailView
                key={currentArt.id}
                artwork={currentArt}
                caption={guide.caption}
                speaking={guide.speaking}
                thinking={guide.thinking}
                suggestions={guide.followUps(currentArt)}
                onSend={(text) => void guide.say(text, currentArt)}
                onStop={guide.stop}
                voiceEnabled={guide.voiceEnabled && guide.realtime}
                {...(live ? { live } : {})}
                onPocketMode={() => goTab(EARBUDS)}
              />
            ) : (
              <RoomEntryView
                roomNumber={roomLabel.number}
                roomName={roomLabel.name}
                hangings={hangings}
                caption={guide.caption}
                speaking={guide.speaking}
                onSelectArtwork={(h) => {
                  guide.approach(h.art);
                  guide.warmUp(h.art);
                  void guide.describe(h.art);
                  goTab(MAP);
                }}
                onPocketMode={() => goTab(EARBUDS)}
              />
            )}
          </section>

          {/* 3. The map */}
          <section className="h-full w-full shrink-0 snap-start snap-always overflow-y-auto">
            <div className="mx-auto max-w-md px-5 pb-16 pt-2">
              {visit === "off" ? (
                <div className="mt-2 space-y-2">
                  <Button onClick={() => startTour(true)} className="h-11 w-full rounded-full">
                    Start the tour with voice
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => startTour(false)}
                    className="h-11 w-full rounded-full"
                  >
                    Start the tour without voice
                  </Button>
                </div>
              ) : (
                <div className="mt-2 flex gap-2">
                  <Button onClick={() => void start()} className="h-11 flex-1 rounded-full">
                    {status === "granted" ? "Restart from the start spot" : "Start tracking"}
                  </Button>
                  {status === "granted" && (
                    <Button variant="outline" onClick={backToStart} className="h-11 rounded-full">
                      Reset
                    </Button>
                  )}
                </div>
              )}
              {STATUS_TEXT[status] && (
                <p className="mt-3 rounded-md bg-muted p-3 text-sm">{STATUS_TEXT[status]}</p>
              )}
              {t && (
                <>
                  <TourBanner tour={tour.current} tracker={t} now={now} />
                  <RoomMap
                    room={room}
                    tracker={t}
                    tour={tour.current}
                    onArtwork={imHere}
                    onStart={() => imHere("start")}
                  />
                  <p className="mt-2 text-xs text-muted-foreground text-pretty">
                    Is the dot in the wrong place? Tap where you are right now: the start ✕ or an
                    artwork.
                  </p>
                  {visit !== "off" && <GuidePanel guide={guide} artwork={currentArt} />}
                  {unknown.length > 0 && (
                    <p className="mt-2 text-xs text-muted-foreground text-pretty">
                      The guide has no information about {unknown.join(", ")}, so it stays quiet
                      there. It knows the works of the virtual gallery; use their names in the room
                      plan.
                    </p>
                  )}
                  {/* Laptop testing without a phone: until the phone's motion sensors deliver data. */}
                  {!motionSeen && (
                    <Simulator
                      tracker={t}
                      active={simulating}
                      onToggle={(on) => {
                        setSimulating(on);
                        if (on) begin("simulator_start", 0);
                      }}
                      onStep={onStep}
                    />
                  )}
                </>
              )}
              {/* The visitor profile, the conversation and the research AI's work, live. In a
                  new browser tab, so the tour keeps running. */}
              <Button asChild variant="outline" className="mt-6 h-11 w-full rounded-full">
                <a href="/monitor" target="_blank" rel="noreferrer">
                  Open AI monitor ↗
                </a>
              </Button>
              <div className="mt-6 flex justify-between text-sm text-muted-foreground">
                <Link to="/" className="underline underline-offset-4">
                  ← Start page
                </Link>
                <button
                  type="button"
                  onClick={openMeasure}
                  className="underline underline-offset-4"
                >
                  Measure the room
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>
    );
  }

  // "Measure the room": the room plan, calibration walks, tracking settings and the log.
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-md px-5 pb-16 pt-8">
        <button
          type="button"
          onClick={closeMeasure}
          className="text-sm text-muted-foreground underline underline-offset-4"
        >
          ← Back to the tour
        </button>
        <h1 className="mt-4 font-display text-4xl leading-none">Measure the room</h1>
        <p className="mt-3 text-sm text-muted-foreground text-pretty">
          Stand on the start spot at the near end of the room and face the far wall. Hold the phone
          in your hand, pointing forward. Tap Start, then walk: your position stays on the start
          spot until your first step.
        </p>

        <div className="mt-4 flex gap-2">
          <Button onClick={() => void start()} className="h-11 flex-1 rounded-full">
            {status === "granted" ? "Restart from the start spot" : "Start tracking"}
          </Button>
          {status === "granted" && (
            <Button variant="outline" onClick={backToStart} className="h-11 rounded-full">
              Reset
            </Button>
          )}
        </div>
        {STATUS_TEXT[status] && (
          <p className="mt-3 rounded-md bg-muted p-3 text-sm">{STATUS_TEXT[status]}</p>
        )}

        {t && (
          <>
            <RoomMap
              room={room}
              tracker={t}
              onArtwork={calibration.current.phase === "outward" ? arrive : undefined}
            />
            {!motionSeen && (
              <Simulator
                tracker={t}
                active={simulating}
                onToggle={(on) => {
                  setSimulating(on);
                  if (on) begin("simulator_start", 0);
                }}
                onStep={onStep}
              />
            )}
            <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <Readout label="State" value={STATE_TEXT[t.state(now)]} wide />
              <Readout
                label="Steps"
                value={`${t.steps}${t.ignoredSteps ? ` (${t.ignoredSteps} ignored while turning)` : ""}`}
              />
              <Readout
                label="Turning"
                value={`${Math.round(t.turnRate)}°/s${t.turning ? " · steps paused" : ""}`}
              />
              <Readout
                label="Position"
                value={`x ${t.position.x.toFixed(2)} m · y ${t.position.y.toFixed(2)} m`}
              />
              <Readout
                label="Walking direction"
                value={t.heading === null ? "no compass yet" : `${signed(t.heading)}° from forward`}
              />
              <Readout
                label="Compass"
                value={t.compassHeading === null ? "—" : `${Math.round(t.compassHeading)}°`}
              />
            </div>

            <RoomPanel room={room} onChange={applyRoom} open />
            <h2 className="mt-6 text-sm font-medium">Artworks</h2>
            {calibration.current.phase === "outward" && (
              <p className="mt-1 text-xs text-muted-foreground text-pretty">
                Calibration: walk to an artwork, stand in front of it, and tap "I'm here" next to
                it.
              </p>
            )}
            <ul className="mt-2 divide-y rounded-md border text-sm">
              {targets.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 px-3 py-2">
                  <span className="min-w-0">
                    <span className="block truncate">
                      {a.name} <span className="text-muted-foreground">({side(room, a.id)})</span>
                    </span>
                    <span className="block tabular-nums text-xs text-muted-foreground">
                      {a.distance.toFixed(1)} m · {direction(a.off)}
                    </span>
                  </span>
                  {calibration.current.phase === "outward" && (
                    <Button size="sm" variant="outline" onClick={() => arrive(a.id)}>
                      I'm here
                    </Button>
                  )}
                </li>
              ))}
            </ul>
            {calibration.current.phase === "returning" && (
              <div className="mt-3 rounded-md bg-muted p-3 text-sm">
                <p className="text-pretty">
                  Saved. Now walk back to the start spot (no need to face the far wall), then tap:
                </p>
                <Button className="mt-2 w-full" onClick={backAtStart}>
                  I'm back at the start
                </Button>
              </div>
            )}
            {calibration.current.active && (
              <CalibrationPanel
                recorder={calibration.current}
                onFinish={finish}
                onUseMeasured={useMeasured}
              />
            )}

            <StepMeter level={t.stepLevel} settings={settings} />

            <SettingsPanel settings={settings} onChange={applySettings} />

            {/* The log (of the tour too): to send back after a test walk. */}
            <div className="mt-6 flex items-center justify-between text-sm">
              <span className="text-muted-foreground">{log.current.size} log rows</span>
              <span className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => log.current.clear()}>
                  Clear
                </Button>
                <Button size="sm" onClick={() => log.current.download()}>
                  Download CSV
                </Button>
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const signed = (deg: number) => {
  const d = Math.round(deg > 180 ? deg - 360 : deg);
  return d > 0 ? `+${d}` : String(d);
};
// Where a work hangs as seen from the start spot.
function side(room: RoomPlan, id: string) {
  const a = room.artworks.find((w) => w.id === id);
  if (!a) return "";
  const dx = a.x - room.start.x;
  return Math.abs(dx) < 0.3 ? "centre" : dx < 0 ? "left" : "right";
}
function direction(off: number) {
  const d = Math.round(Math.abs(off));
  return d <= 10 ? "ahead" : `${d}° ${off > 0 ? "right" : "left"}`;
}

// The guide during the tour: its voice status and text (styled for the dark gallery, so on a dark
// panel), and the bar to type or speak a question about the work in front of you, or the room.
function GuidePanel({
  guide,
  artwork,
}: {
  guide: ReturnType<typeof useMuseumGuide>;
  artwork: Artwork | null;
}) {
  return (
    <div className="mt-4 rounded-2xl bg-[#1d1916] pt-3">
      <RealtimeControls
        status={guide.realtimeStatus}
        voiceEnabled={guide.voiceEnabled}
        caption={guide.caption}
        error={guide.realtimeError}
        connectionDetail={guide.connectionDetail}
        micOn={guide.micOn}
        researching={guide.researching}
        researchError={guide.researchError}
        onEnable={() => void guide.connectRealtime()}
        onDisable={guide.disconnectRealtime}
      />
      <ChatBar
        key={artwork?.id ?? "room"}
        onSend={(text) => void guide.say(text, artwork)}
        onInterrupt={guide.stop}
        thinking={guide.thinking}
        speaking={guide.speaking}
        voiceEnabled={guide.voiceEnabled && guide.realtime}
        live={
          guide.realtime
            ? { micOn: guide.micOn, userSpeaking: guide.userSpeaking, toggleMic: guide.toggleMic }
            : undefined
        }
      />
    </div>
  );
}

// A tour event as a CSV log entry, e.g. "manual_arrived:girl-with-a-pearl-earring off=0.82".
const eventName = (e: TourEvent) =>
  `${e.manual ? "manual_" : ""}${e.type}:${e.id} off=${e.offBy.toFixed(2)}`;

// Where the guide sends the visitor next, and how far it is.
function TourBanner({ tour, tracker, now }: { tour: Tour; tracker: DeadReckoning; now: number }) {
  const target = tour.target;
  const s = tour.status;
  const at = s.kind === "arrived" ? byId(tour, s.id) : null;
  const dwell = tour.dwellingAt ? tour.dwellProgress(now) : 0;
  let title: string;
  let detail = "";
  if (at) {
    title = `You're at ${at.name}`;
    detail = target ? `Next: ${target.name}` : "That was the last artwork.";
  } else if (!target) {
    title = "Tour complete";
    detail = "You have visited every artwork.";
  } else {
    const to = tour.toward(tracker, target);
    title = `Go to ${target.name}`;
    detail = `${to.distance.toFixed(1)} m${to.off === null ? "" : ` · ${direction(to.off)}`}`;
  }
  return (
    <div
      className={`mt-5 rounded-md p-3 ${at ? "bg-primary text-primary-foreground" : "bg-muted"}`}
    >
      <div className="font-medium">{title}</div>
      <div className="mt-0.5 text-sm tabular-nums opacity-80">{detail}</div>
      {dwell > 0 && (
        <div className="mt-2">
          <div className="text-xs opacity-80">Stand still…</div>
          <div className="mt-1 h-1.5 rounded bg-background/60">
            <div className="h-1.5 rounded bg-primary" style={{ width: `${dwell * 100}%` }} />
          </div>
        </div>
      )}
    </div>
  );
}

const byId = (tour: Tour, id: string) => {
  const a = tour.room.artworks.find((w) => w.id === id);
  if (!a) throw new Error(`unknown artwork ${id}`);
  return a;
};

function Readout({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={wide ? "col-span-2" : ""}>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="tabular-nums">{value}</div>
    </div>
  );
}

// The room from above: the start end at the bottom, the far wall at the top.
function RoomMap({
  room,
  tracker,
  tour,
  onArtwork,
  onStart,
}: {
  room: RoomPlan;
  tracker: DeadReckoning;
  tour?: Tour | undefined; // tour mode: zones, the next artwork, what's visited
  onArtwork?: ((id: string) => void) | undefined;
  onStart?: (() => void) | undefined;
}) {
  const zones = tour?.currentSettings;
  const status = tour?.status;
  const pad = 0.6;
  const w = room.width + pad * 2;
  const h = room.length + pad * 2;
  // Room y grows away from the start end; on screen it grows upwards.
  const sx = (x: number) => x + pad;
  const sy = (y: number) => room.length - y + pad;
  const pt = (p: Vec) => `${sx(p.x).toFixed(3)},${sy(p.y).toFixed(3)}`;
  const p = tracker.position;
  const heading = tracker.heading;
  const grid = [];
  for (let x = 1; x < room.width; x++)
    grid.push(<line key={`x${x}`} x1={sx(x)} x2={sx(x)} y1={sy(0)} y2={sy(room.length)} />);
  for (let y = 1; y < room.length; y++)
    grid.push(<line key={`y${y}`} x1={sx(0)} x2={sx(room.width)} y1={sy(y)} y2={sy(y)} />);
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="mt-5 w-full rounded-md border bg-muted/40"
      role="img"
      aria-label="Room map with the artworks and your estimated position"
    >
      <g stroke="currentColor" strokeWidth={0.01} opacity={0.15}>
        {grid}
      </g>
      <rect
        x={sx(0)}
        y={sy(room.length)}
        width={room.width}
        height={room.length}
        fill="none"
        stroke="currentColor"
        strokeWidth={0.04}
      />
      {/* The start spot, as taped on the floor. */}
      <g
        stroke="currentColor"
        strokeWidth={0.04}
        opacity={0.6}
        onClick={onStart}
        className={onStart ? "cursor-pointer" : undefined}
      >
        {onStart && (
          <circle
            cx={sx(room.start.x)}
            cy={sy(room.start.y)}
            r={0.4}
            fill="transparent"
            stroke="none"
          />
        )}
        <line
          x1={sx(room.start.x) - 0.15}
          x2={sx(room.start.x) + 0.15}
          y1={sy(room.start.y) - 0.15}
          y2={sy(room.start.y) + 0.15}
        />
        <line
          x1={sx(room.start.x) - 0.15}
          x2={sx(room.start.x) + 0.15}
          y1={sy(room.start.y) + 0.15}
          y2={sy(room.start.y) - 0.15}
        />
      </g>
      {room.artworks.map((a) => {
        const spot = viewingSpot(room, a);
        const left = a.x <= 0.05;
        const right = a.x >= room.width - 0.05;
        const isTarget = tour?.target?.id === a.id;
        const here = status && status.kind !== "free" && status.id === a.id ? status.kind : null;
        return (
          <g
            key={a.id}
            onClick={onArtwork ? () => onArtwork(a.id) : undefined}
            className={onArtwork ? "cursor-pointer" : undefined}
          >
            {onArtwork && <circle cx={sx(spot.x)} cy={sy(spot.y)} r={0.45} fill="transparent" />}
            {/* Tour: the arrival zone, filled while you're there. */}
            {zones && (
              <circle
                cx={sx(spot.x)}
                cy={sy(spot.y)}
                r={zones.arriveRadius}
                className={`${isTarget ? "stroke-primary" : "stroke-current"} ${here ? "fill-primary/25" : "fill-none"}`}
                strokeWidth={isTarget ? 0.04 : 0.02}
                opacity={isTarget || here ? 1 : 0.35}
              />
            )}
            {/* Where the visitor stands to look at it. */}
            <circle
              cx={sx(spot.x)}
              cy={sy(spot.y)}
              r={0.14}
              fill="none"
              stroke="currentColor"
              strokeWidth={0.025}
              strokeDasharray="0.05 0.04"
              opacity={0.6}
            />
            <rect
              x={sx(a.x) - 0.14}
              y={sy(a.y) - 0.14}
              width={0.28}
              height={0.28}
              className="fill-primary"
            />
            <text
              x={sx(a.x) + (left ? 0.05 : right ? -0.05 : 0)}
              y={sy(a.y) + (left || right ? 0.45 : 0.62)}
              textAnchor={left ? "start" : right ? "end" : "middle"}
              fontSize={0.2}
              fontWeight={isTarget ? 700 : 400}
              className={isTarget ? "fill-primary" : "fill-foreground"}
            >
              {tour?.visited.has(a.id) ? `✓ ${a.name}` : a.name}
            </text>
          </g>
        );
      })}
      <polyline
        points={tracker.path.map(pt).join(" ")}
        fill="none"
        stroke="currentColor"
        strokeWidth={0.04}
        strokeDasharray="0.1 0.08"
        opacity={0.5}
        pointerEvents="none"
      />
      {/* You: a dot with an arrow pointing in the walking direction. Taps go through the trail and
          the dot to the start spot or artwork underneath. */}
      <g
        transform={`translate(${sx(p.x)} ${sy(p.y)}) rotate(${heading ?? 0})`}
        pointerEvents="none"
      >
        {heading !== null && (
          <path d="M0,-0.42 L0.13,-0.16 L-0.13,-0.16 Z" className="fill-primary" />
        )}
        <circle r={0.16} className="fill-primary" stroke="white" strokeWidth={0.04} />
      </g>
      <text
        x={sx(room.start.x)}
        y={sy(room.start.y) + 0.42}
        textAnchor="middle"
        fontSize={0.18}
        className="fill-muted-foreground"
      >
        start
      </text>
    </svg>
  );
}

// The legs walked so far, and the file to send back for tuning.
function CalibrationPanel({
  recorder,
  onFinish,
  onUseMeasured,
}: {
  recorder: CalibrationRecorder;
  onFinish: () => void;
  onUseMeasured: () => void;
}) {
  const legs = recorder.legs;
  return (
    <div className="mt-4 rounded-md border p-3 text-sm">
      <div className="font-medium">Calibration walk</div>
      {legs.length ? (
        <table className="mt-2 w-full text-xs tabular-nums">
          <thead className="text-muted-foreground">
            <tr className="text-left">
              <th className="font-normal">Artwork</th>
              <th className="font-normal">Steps</th>
              <th className="font-normal">Found at</th>
              <th className="font-normal">Back off by</th>
            </tr>
          </thead>
          <tbody>
            {legs.map((l, i) => (
              <tr key={i}>
                <td className="max-w-28 truncate pr-2">{l.artwork.name}</td>
                <td>{l.steps}</td>
                <td>
                  {l.distanceM.toFixed(1)} m
                  {l.directionDeg !== null && `, ${direction(l.directionDeg)}`}
                </td>
                <td>{l.return ? `${l.return.closureErrorM.toFixed(1)} m` : "…"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="mt-1 text-xs text-muted-foreground">
          No artwork reached yet. Walk to the first one and tap "I'm here".
        </p>
      )}
      <Button size="sm" className="mt-3 w-full" disabled={!legs.length} onClick={onFinish}>
        Finish and download calibration file
      </Button>
      <Button
        size="sm"
        variant="outline"
        className="mt-2 w-full"
        disabled={!legs.length}
        onClick={onUseMeasured}
      >
        Use the measured positions as the room plan
      </Button>
    </div>
  );
}

// The filtered acceleration against the step thresholds, to help tune them on a real walk.
function StepMeter({ level, settings }: { level: number; settings: PdrSettings }) {
  const max = Math.max(4, settings.stepThreshold * 2);
  const pct = (v: number) => `${Math.min(100, (v / max) * 100)}%`;
  return (
    <div className="mt-6">
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>Step signal</span>
        <span className="tabular-nums">{level.toFixed(2)} m/s²</span>
      </div>
      <div className="relative mt-1 h-2 rounded bg-muted">
        <div className="h-2 rounded bg-primary" style={{ width: pct(level) }} />
        <div
          className="absolute top-[-3px] h-3.5 w-px bg-foreground"
          style={{ left: pct(settings.stepThreshold) }}
        />
        <div
          className="absolute top-[-3px] h-3.5 w-px bg-muted-foreground"
          style={{ left: pct(settings.stepReset) }}
        />
      </div>
    </div>
  );
}

// Desktop testing without walking: steps on demand, and a dial for the walking direction.
function Simulator({
  tracker,
  active,
  onToggle,
  onStep,
}: {
  tracker: DeadReckoning;
  active: boolean;
  onToggle: (on: boolean) => void;
  onStep: () => void;
}) {
  const [direction, setDirection] = useState(0);
  const [walking, setWalking] = useState(false);
  // The simulated compass reads 0° when facing the far wall, like a calibrated start.
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => tracker.compass(performance.now(), (direction + 360) % 360), 50);
    return () => clearInterval(id);
  }, [active, direction, tracker]);
  useEffect(() => {
    if (!active || !walking) return;
    const id = setInterval(() => {
      tracker.step(performance.now());
      onStep();
    }, 550);
    return () => clearInterval(id);
  }, [active, walking, tracker, onStep]);

  return (
    <details className="mt-6 rounded-md border p-3 text-sm" open={active}>
      <summary className="cursor-pointer font-medium">Simulator (no phone needed)</summary>
      <label className="mt-3 flex items-center gap-2">
        <input type="checkbox" checked={active} onChange={(e) => onToggle(e.target.checked)} />
        Simulate sensors (starts on the start spot)
      </label>
      {active && (
        <div className="mt-3 space-y-3">
          <label className="block">
            <span className="text-xs text-muted-foreground">
              Walking direction: {signed(direction)}° from forward
            </span>
            <input
              type="range"
              min={-180}
              max={180}
              value={direction}
              onChange={(e) => setDirection(Number(e.target.value))}
              className="w-full"
            />
          </label>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                tracker.step(performance.now());
                onStep();
              }}
            >
              One step
            </Button>
            <Button
              size="sm"
              variant={walking ? "default" : "outline"}
              onClick={() => setWalking((w) => !w)}
            >
              {walking ? "Stop walking" : "Walk"}
            </Button>
          </div>
        </div>
      )}
    </details>
  );
}

const SETTING_FIELDS: { key: keyof Settings; label: string; step: number }[] = [
  { key: "stepLength", label: "Step length (m)", step: 0.05 },
  { key: "stepThreshold", label: "Step peak (m/s²)", step: 0.1 },
  { key: "stepReset", label: "Step reset (m/s²)", step: 0.1 },
  { key: "minStepInterval", label: "Min. time between steps (ms)", step: 50 },
  { key: "headingSmoothing", label: "Direction smoothing (ms)", step: 100 },
  { key: "walkingTimeout", label: "Standing still after (ms)", step: 100 },
  { key: "maxTurnRate", label: "Turning above (°/s)", step: 10 },
  { key: "turnHold", label: "Ignore steps after a turn (ms)", step: 50 },
  { key: "arriveRadius", label: "Arrived within (m)", step: 0.1 },
  { key: "arriveExit", label: "…until further than (m)", step: 0.1 },
  { key: "arriveDwell", label: "Standing still to arrive (ms)", step: 100 },
];

function SettingsPanel({
  settings,
  onChange,
}: {
  settings: Settings;
  onChange: (s: Settings) => void;
}) {
  return (
    <details className="mt-4 rounded-md border p-3 text-sm">
      <summary className="cursor-pointer font-medium">Tracking settings</summary>
      <div className="mt-3 grid grid-cols-2 gap-3">
        {SETTING_FIELDS.map((f) => (
          <label key={f.key} className="block">
            <span className="text-xs text-muted-foreground">{f.label}</span>
            <input
              type="number"
              step={f.step}
              value={settings[f.key]}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v) && v > 0) onChange({ ...settings, [f.key]: v });
              }}
              className="mt-1 w-full rounded border bg-background px-2 py-1 tabular-nums"
            />
          </label>
        ))}
      </div>
      <Button
        variant="outline"
        size="sm"
        className="mt-3"
        onClick={() => onChange(DEFAULT_SETTINGS)}
      >
        Restore defaults
      </Button>
    </details>
  );
}

// The room as a form: what's typed stays text until Apply, so half-typed numbers are fine.
type DraftArtwork = { id: string; name: string; x: string; y: string; audio?: string };
type Draft = {
  width: string;
  length: string;
  startX: string;
  startY: string;
  viewingDistance: string;
  artworks: DraftArtwork[];
};
const toDraft = (r: RoomPlan): Draft => ({
  width: String(r.width),
  length: String(r.length),
  startX: String(r.start.x),
  startY: String(r.start.y),
  viewingDistance: String(r.viewingDistance),
  artworks: r.artworks.map((a) => ({ ...a, x: String(a.x), y: String(a.y) })),
});
function fromDraft(d: Draft): RoomPlan {
  const n = (v: string, what: string) => {
    const x = Number(v.replace(",", "."));
    if (v.trim() === "" || !Number.isFinite(x)) throw new Error(`${what}: enter a number`);
    return x;
  };
  const width = n(d.width, "Width");
  const length = n(d.length, "Length");
  const inside = (x: number, y: number, what: string) => {
    if (x < 0 || x > width || y < 0 || y > length)
      throw new Error(`${what} is outside the room (x 0–${width}, y 0–${length})`);
  };
  const start = { x: n(d.startX, "Start x"), y: n(d.startY, "Start y") };
  inside(start.x, start.y, "The start spot");
  const artworks = d.artworks.map((a, i) => {
    const label = a.name.trim() || `Artwork ${i + 1}`;
    if (!a.name.trim()) throw new Error(`${label} needs a name`);
    const x = n(a.x, `${label} x`);
    const y = n(a.y, `${label} y`);
    inside(x, y, label);
    return { ...(a.id ? { id: a.id } : {}), name: a.name.trim(), x, y, audio: a.audio };
  });
  const plan = {
    width,
    length,
    start,
    viewingDistance: n(d.viewingDistance, "Viewing distance"),
    artworks,
  };
  return parseRoom(JSON.stringify(plan)); // the same checks as everywhere else, and the ids
}

function RoomPanel({
  room,
  onChange,
  open,
}: {
  room: RoomPlan;
  onChange: (r: RoomPlan) => void;
  open?: boolean;
}) {
  const [draft, setDraft] = useState(() => toDraft(room));
  const [text, setText] = useState(() => JSON.stringify(room, null, 2));
  const [error, setError] = useState("");
  useEffect(() => {
    setDraft(toDraft(room));
    setText(JSON.stringify(room, null, 2));
  }, [room]);
  const apply = (make: () => RoomPlan) => {
    try {
      onChange(make());
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const setArt = (i: number, patch: Partial<DraftArtwork>) =>
    setDraft((d) => ({
      ...d,
      artworks: d.artworks.map((a, j) => (j === i ? { ...a, ...patch } : a)),
    }));
  const changed = JSON.stringify(draft) !== JSON.stringify(toDraft(room));

  return (
    <details className="mt-4 rounded-md border p-3 text-sm" open={open}>
      <summary className="cursor-pointer font-medium">Room plan</summary>
      <p className="mt-2 text-xs text-muted-foreground text-pretty">
        In metres, seen from the start spot looking at the far wall: <b>x</b> is the distance from
        the left wall, <b>y</b> the distance from the wall behind you at the start. For an artwork,
        enter where you stand to look at it.
      </p>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <Field
          label="Width (left to right wall)"
          value={draft.width}
          onChange={(v) => set({ width: v })}
        />
        <Field
          label="Length (start to far wall)"
          value={draft.length}
          onChange={(v) => set({ length: v })}
        />
        <Field label="Start spot x" value={draft.startX} onChange={(v) => set({ startX: v })} />
        <Field label="Start spot y" value={draft.startY} onChange={(v) => set({ startY: v })} />
      </div>

      <div className="mt-4 text-xs font-medium">Artworks</div>
      <div className="mt-1 space-y-2">
        {draft.artworks.map((a, i) => (
          <div key={i} className="rounded border p-2">
            <div className="flex items-center gap-2">
              <input
                value={a.name}
                placeholder="Name"
                onChange={(e) => setArt(i, { name: e.target.value, id: "" })}
                className="min-w-0 flex-1 rounded border bg-background px-2 py-1"
              />
              <button
                type="button"
                aria-label={`Remove ${a.name || "artwork"}`}
                onClick={() => set({ artworks: draft.artworks.filter((_, j) => j !== i) })}
                className="px-2 text-muted-foreground hover:text-foreground"
              >
                ✕
              </button>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Field label="x" value={a.x} onChange={(v) => setArt(i, { x: v })} />
              <Field label="y" value={a.y} onChange={(v) => setArt(i, { y: v })} />
            </div>
          </div>
        ))}
      </div>
      <Button
        variant="outline"
        size="sm"
        className="mt-2"
        onClick={() =>
          set({
            artworks: [
              ...draft.artworks,
              { id: "", name: "", x: draft.startX, y: String(Number(draft.length) / 2 || 1) },
            ],
          })
        }
      >
        + Add artwork
      </Button>

      <details className="mt-3">
        <summary className="cursor-pointer text-xs text-muted-foreground">More</summary>
        <div className="mt-2 grid grid-cols-2 gap-3">
          <Field
            label="Viewing distance from the wall (0 = positions are where you stand)"
            value={draft.viewingDistance}
            onChange={(v) => set({ viewingDistance: v })}
          />
        </div>
        <p className="mt-3 text-xs text-muted-foreground">The same room as JSON:</p>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={12}
          spellCheck={false}
          className="mt-1 w-full rounded border bg-background p-2 font-mono text-xs"
        />
        <Button size="sm" variant="outline" onClick={() => apply(() => parseRoom(text))}>
          Apply the JSON
        </Button>
      </details>

      {error && <p className="mt-2 text-xs text-destructive">{error}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" disabled={!changed} onClick={() => apply(() => fromDraft(draft))}>
          Apply
        </Button>
        {changed && (
          <Button variant="outline" size="sm" onClick={() => setDraft(toDraft(room))}>
            Undo changes
          </Button>
        )}
        <Button variant="outline" size="sm" onClick={() => apply(() => DEFAULT_ROOM)}>
          Use the room from the config file
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Applying restarts tracking on the start spot. The room is saved in this browser.
      </p>
    </details>
  );
}

function Field({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="block">
      <span className="text-xs text-muted-foreground">{label}</span>
      <input
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full rounded border bg-background px-2 py-1 tabular-nums"
      />
    </label>
  );
}
