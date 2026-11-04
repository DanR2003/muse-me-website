// @refresh reset — remount on hot reload so changed hook lists never reuse stale hook state.
import { createFileRoute, Link } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { enterPage } from "@/lib/visit-timing";
import { chooseProvider } from "@/lib/ai-provider";
import { hangRoom, type Hanging, type Wall } from "@/lib/museum";
import { unlockAudio } from "@/lib/voice";
import { useMuseumGuide, type MuseumGuide } from "@/hooks/use-museum-guide";
import { ChatBar } from "@/components/museum/ChatBar";
import { RealtimeControls } from "@/components/museum/RealtimeControls";
import { ZoomableImage } from "@/components/museum/ZoomableImage";

// three.js is large, so the 3D room only loads once the visitor presses Start.
const MuseumScene = lazy(() => import("@/components/museum/MuseumScene"));
type Destination = Wall | "start";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Whisper — Personal Museum Audio Guide" },
      {
        name: "description",
        content: "Walk into a small gallery and let an AI guide talk you through the art.",
      },
      { property: "og:title", content: "Whisper — Personal Museum Audio Guide" },
      { property: "og:description", content: "An immersive, conversational museum audio guide." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  const [started, setStarted] = useState(false);
  const [hangings] = useState(hangRoom);
  const guide = useMuseumGuide(hangings);

  // While the visitor reads the landing page: pick the AI backend (fixed for the visit) and
  // prepare the guide's welcome, so it can play the moment they enter.
  useEffect(() => {
    void chooseProvider();
    void fetch("/welcome.mp3").catch(() => {}); // warm the cache so the welcome starts instantly
  }, []);
  useEffect(() => {
    if (!started) enterPage("landing");
  }, [started]);

  const start = (withRealtime = false) => {
    guide.beginVisit(); // a new visit: the previous visitor profile is flushed
    if (withRealtime) unlockAudio(); // only an explicit voice choice unlocks audio
    if (withRealtime) void guide.connectRealtime();
    else guide.playWelcome();
    setStarted(true);
  };

  return started ? (
    <Museum hangings={hangings} guide={guide} />
  ) : (
    <Landing onStart={() => start()} onStartRealtime={() => start(true)} />
  );
}

function Landing({
  onStart,
  onStartRealtime,
}: {
  onStart: () => void;
  onStartRealtime: () => void;
}) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <section className="settle mx-auto flex min-h-screen max-w-md flex-col px-6 pb-10 pt-14">
        <h1 className="mt-16 font-display text-5xl leading-none text-balance">
          A visit into a virtual gallery.
        </h1>
        <p className="mt-5 text-base text-muted-foreground text-pretty">
          Imagine you are entering a small gallery when clicking on the button below. Explore
          artworks in a different way than usual.
        </p>
        <p className="mt-8 text-sm text-muted-foreground">
          Explore silently with text, or enable voice for a spoken tour. Headphones are recommended
          for voice.
        </p>
        <a
          href="/monitor"
          target="_blank"
          rel="noreferrer"
          className="mt-5 text-sm underline underline-offset-4"
        >
          Open AI monitor ↗
        </a>
        <div className="mt-auto pt-10">
          <Button
            onClick={onStartRealtime}
            className="mb-3 h-12 w-full rounded-full bg-primary text-primary-foreground hover:bg-primary/90"
          >
            Enter with voice
          </Button>
          <Button
            onClick={onStart}
            className="h-12 w-full rounded-full bg-primary text-primary-foreground hover:bg-primary/90"
          >
            Enter without voice<span aria-hidden="true">→</span>
          </Button>
          <Button asChild variant="outline" className="mt-3 h-12 w-full rounded-full">
            <Link to="/navigation">Real-life navigation</Link>
          </Button>
        </div>
      </section>
    </div>
  );
}

function Museum({ hangings, guide }: { hangings: Hanging[]; guide: MuseumGuide }) {
  const [destination, setDestination] = useState<Destination | null>(null);
  const [viewing, setViewing] = useState<Hanging | null>(null);
  const walking = destination !== null && viewing === null;

  useEffect(() => {
    if (viewing) enterPage("artwork", { artwork: viewing.art.title, wall: viewing.wall });
    else enterPage("museum", { layout: hangings.map((h) => `${h.wall}:${h.art.id}`).join(",") });
  }, [viewing, hangings]);

  const select = (wall: Wall) => {
    if (viewing) return;
    const art = hangings.find((h) => h.wall === wall)!.art;
    guide.approach(art);
    guide.warmUp(art);
    setDestination(wall);
  };

  const arrive = (wall: Wall) => {
    const h = hangings.find((x) => x.wall === wall)!;
    setViewing(h);
    void guide.describe(h.art);
  };

  const back = () => {
    if (viewing) guide.prepareReturn(viewing.art); // a "what next" line for when they reach the middle
    setViewing(null);
    setDestination("start"); // walk back to where they came in
  };

  return (
    <div className="fixed inset-0 bg-[#1d1916]">
      <Suspense
        fallback={
          <div className="grid h-full place-items-center">
            <span className="size-2 animate-pulse rounded-full bg-primary" />
          </div>
        }
      >
        <MuseumScene
          hangings={hangings}
          destination={destination}
          onSelect={select}
          onArrive={arrive}
          onHome={() => {
            setDestination(null);
            void guide.speakReturn();
          }}
          paused={viewing !== null}
          intro
        />
      </Suspense>
      {/* Keep the live voice controls visible while walking; navigation never pauses audio. */}
      {!viewing && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-10">
          <GuideRealtimeControls guide={guide} />
          {!walking && (
            <ChatBar
              suggestions={ROOM_SUGGESTIONS}
              onSend={(t) => void guide.say(t, null)}
              onInterrupt={guide.stop}
              thinking={guide.thinking}
              speaking={guide.speaking}
              voiceEnabled={guide.voiceEnabled && guide.realtime}
              live={
                guide.realtime
                  ? {
                      micOn: guide.micOn,
                      userSpeaking: guide.userSpeaking,
                      toggleMic: guide.toggleMic,
                    }
                  : undefined
              }
            />
          )}
        </div>
      )}
      {viewing && <ArtworkView hanging={viewing} guide={guide} onBack={back} />}
    </div>
  );
}

// Question starters: a few things a visitor might want to ask about the painting in front of them.
function artworkSuggestions(art: { artist: string }): string[] {
  return [
    `Who was ${art.artist}?`,
    "What's the story behind this?",
    "How was this made?",
    "What does it symbolize?",
    "What makes this special?",
  ];
}

const ROOM_SUGGESTIONS = [
  "Which painting should I see first?",
  "Tell me about this gallery",
  "How long does a visit take?",
];

function GuideRealtimeControls({ guide }: { guide: MuseumGuide }) {
  return (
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
  );
}

// Just the artwork: shown whole, zoomable, with a back button and the chat bar.
function ArtworkView({
  hanging,
  guide,
  onBack,
}: {
  hanging: Hanging;
  guide: MuseumGuide;
  onBack: () => void;
}) {
  const { art } = hanging;
  return (
    <section className="settle fixed inset-0 z-20 flex flex-col bg-black">
      <div className="relative min-h-0 flex-1">
        <ZoomableImage src={art.image} alt={art.title} />
        <button
          onClick={onBack}
          aria-label="Back to the gallery"
          className="absolute left-4 top-[max(1rem,env(safe-area-inset-top))] grid size-11 place-items-center rounded-full bg-black/45 text-white ring-1 ring-white/20 backdrop-blur-md transition hover:bg-black/60"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </button>
      </div>
      <GuideRealtimeControls guide={guide} />
      <ChatBar
        key={art.id}
        suggestions={artworkSuggestions(art)}
        onSend={(t) => void guide.say(t, art)}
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
    </section>
  );
}
