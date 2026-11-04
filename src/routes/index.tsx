// @refresh reset — remount on hot reload so changed hook lists never reuse stale hook state.
import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { enterPage } from "@/lib/visit-timing";
import { chooseProvider } from "@/lib/ai-provider";
import { hangRoom, type Hanging, type Wall } from "@/lib/museum";
import { unlockAudio } from "@/lib/voice";
import { useMuseumGuide, type MuseumGuide } from "@/hooks/use-museum-guide";
import { RealtimeControls } from "@/components/museum/RealtimeControls";
import { ChatBar } from "@/components/museum/ChatBar";
import { ZoomableImage } from "@/components/museum/ZoomableImage";

import { OnboardingQuiz } from "@/components/onboarding/OnboardingQuiz";
import { AiProfileImport } from "@/components/onboarding/AiProfileImport";
import { EarbudsScreen } from "@/components/museum/EarbudsScreen";
import { RoomEntryView } from "@/components/museum/RoomEntryView";
import { ArtworkDetailView } from "@/components/museum/ArtworkDetailView";
import { RoomSummaryView } from "@/components/museum/RoomSummaryView";

import {
  savePreferences,
  loadPreferences,
  preferenceSummary,
  type QuizAnswer,
  type VisitorPreferences,
} from "@/lib/visitor-preferences";
import { getArtworkPick } from "@/lib/room-picks";

// 3D room lazy-loaded for 3D view mode
const MuseumScene = lazy(() => import("@/components/museum/MuseumScene"));
type Destination = Wall | "start";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Whisper — Personal Museum Audio Guide" },
      {
        name: "description",
        content: "Walk through the gallery with an AI guide that speaks to you the way you like.",
      },
      { property: "og:title", content: "Whisper — Personal Museum Audio Guide" },
      { property: "og:description", content: "An immersive, conversational museum audio guide." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

type AppStage =
  | "quiz"          // Step 1: Preference quiz ("Say how you want to be talked to")
  | "ai-profile"    // Step 2: External AI profile import ("Or let the AI you already use answer for you")
  | "room"          // Step 4: Room entry with 3 curated picks ("Walk in. It starts, and it picks.")
  | "earbuds"       // Step 3: Minimal dark pocket screen ("Earbuds in. Screen dark.")
  | "artwork"       // Step 5: Conversational artwork view ("Then it is just the talking")
  | "artwork-image" // Full zoomable image inspect view
  | "summary"       // Step 6: Next room transition ("Next room. Enjoy it.")
  | "3d-gallery";   // Full 3D virtual museum canvas

function Index() {
  const [hangings, setHangings] = useState(hangRoom);
  const guide = useMuseumGuide(hangings);

  // Stored preferences state
  const [savedQuizAnswers, setSavedQuizAnswers] = useState<QuizAnswer[]>([]);
  const [stage, setStage] = useState<AppStage>(() => {
    // If preferences were already saved in this session, start at room
    const existing = loadPreferences();
    return existing && existing.quizAnswers.length > 0 ? "room" : "quiz";
  });

  const [activeHanging, setActiveHanging] = useState<Hanging | null>(null);
  const [heardHangings, setHeardHangings] = useState<Hanging[]>([]);
  const [paused, setPaused] = useState(false);
  const [roomNumber, setRoomNumber] = useState(3);
  const [roomName, setRoomName] = useState("GOLDEN AGE");

  // Pre-warm AI backend & audio cache
  useEffect(() => {
    void chooseProvider();
    void fetch("/welcome.mp3").catch(() => {});
  }, []);

  useEffect(() => {
    enterPage(stage);
  }, [stage]);

  // Construct picked descriptions from curated hooks
  const pickedDescriptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const h of hangings) {
      const pick = getArtworkPick(h.art.id);
      map.set(h.art.id, `${pick.label} — ${pick.hook}`);
    }
    return map;
  }, [hangings]);

  // ── Step 1: Quiz completion ──
  const handleQuizComplete = (answers: QuizAnswer[]) => {
    setSavedQuizAnswers(answers);
    const prefs: VisitorPreferences = {
      quizAnswers: answers,
      aiProfile: null,
    };
    savePreferences(prefs);
    const summary = preferenceSummary(prefs);
    guide.applyPreferences(summary);
    setStage("ai-profile");
  };

  // ── Step 2: AI Profile completion or skip ──
  const finishOnboarding = (profileText: string | null) => {
    const prefs: VisitorPreferences = {
      quizAnswers: savedQuizAnswers.length > 0 ? savedQuizAnswers : loadPreferences()?.quizAnswers ?? [],
      aiProfile: profileText,
    };
    savePreferences(prefs);
    const summary = preferenceSummary(prefs);
    guide.applyPreferences(summary);

    // Default to voice connection
    unlockAudio();
    void guide.connectRealtime();
    setStage("room");
  };

  // ── Step 4: Artwork Selection ──
  const handleSelectArtwork = (hanging: Hanging) => {
    setActiveHanging(hanging);
    guide.approach(hanging.art);
    guide.warmUp(hanging.art);
    void guide.describe(hanging.art);

    setHeardHangings((prev) =>
      prev.some((h) => h.art.id === hanging.art.id) ? prev : [...prev, hanging],
    );

    setStage("artwork");
  };

  // ── Step 5: Back to Room from Artwork ──
  const handleBackToRoom = () => {
    if (activeHanging) {
      guide.prepareReturn(activeHanging.art);
    }
    setActiveHanging(null);

    // If user has heard all 3 works, offer room summary
    if (heardHangings.length >= hangings.length) {
      setStage("summary");
    } else {
      setStage("room");
    }
  };

  // ── Step 6: Room Summary actions ──
  const handleNextRoom = () => {
    const nextNum = roomNumber + 1;
    setRoomNumber(nextNum);
    setRoomName(nextNum === 4 ? "IMPRESSIONISM" : "MODERN MASTERS");
    setHeardHangings([]);
    setHangings(hangRoom());
    setStage("room");
  };

  // ── Step 1 View: Onboarding Quiz ──
  if (stage === "quiz") {
    return <OnboardingQuiz onComplete={handleQuizComplete} />;
  }

  // ── Step 2 View: AI Profile Import ──
  if (stage === "ai-profile") {
    return (
      <AiProfileImport
        onSubmit={(text) => finishOnboarding(text)}
        onSkip={() => finishOnboarding(null)}
      />
    );
  }

  // ── Step 3 View: Earbuds Pocket Mode ──
  if (stage === "earbuds") {
    return (
      <div className="relative">
        <EarbudsScreen
          caption={guide.caption || "Guide listening in your ear…"}
          speaking={guide.speaking}
          paused={paused}
          onPause={() => {
            if (guide.speaking) {
              guide.stop();
              setPaused(true);
            } else {
              setPaused(false);
            }
          }}
          onTap={() => {
            if (guide.speaking) {
              guide.stop();
              setPaused(true);
            } else {
              setPaused(false);
            }
          }}
        />
        {/* Quick button to leave pocket mode */}
        <button
          type="button"
          onClick={() => setStage(activeHanging ? "artwork" : "room")}
          className="fixed bottom-6 right-6 z-50 rounded-full border border-white/20 bg-black/60 px-4 py-2 text-xs font-semibold text-white/80 backdrop-blur-md transition hover:bg-black/90"
        >
          Exit pocket mode
        </button>
      </div>
    );
  }

  // ── Step 5 View: Artwork Detail (Conversational) ──
  if (stage === "artwork" && activeHanging) {
    const pick = getArtworkPick(activeHanging.art.id);
    return (
      <div className="relative">
        <ArtworkDetailView
          artwork={activeHanging.art}
          caption={guide.caption}
          speaking={guide.speaking}
          thinking={guide.thinking}
          suggestions={pick.questions}
          onBack={handleBackToRoom}
          onSend={(text) => void guide.say(text, activeHanging.art)}
          onStop={guide.stop}
          voiceEnabled={guide.voiceEnabled}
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

        {/* Top utility buttons: Pocket mode & Inspect image */}
        <div className="fixed top-4 right-4 z-40 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setStage("artwork-image")}
            className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-white/80 backdrop-blur-md transition hover:bg-white/20"
          >
            Inspect painting
          </button>
          <button
            type="button"
            onClick={() => setStage("earbuds")}
            title="Pocket mode"
            className="grid size-8 place-items-center rounded-full border border-white/15 bg-white/10 text-white/80 backdrop-blur-md transition hover:bg-white/20"
          >
            🎧
          </button>
        </div>
      </div>
    );
  }

  // ── Artwork Image Zoom Inspection View ──
  if (stage === "artwork-image" && activeHanging) {
    return (
      <section className="settle fixed inset-0 z-40 flex flex-col bg-black">
        <div className="relative min-h-0 flex-1">
          <ZoomableImage src={activeHanging.art.image} alt={activeHanging.art.title} />
          <button
            onClick={() => setStage("artwork")}
            aria-label="Back to conversation"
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
      </section>
    );
  }

  // ── Step 6 View: Room Summary ──
  if (stage === "summary") {
    return (
      <RoomSummaryView
        currentRoomNumber={roomNumber}
        nextRoomNumber={roomNumber + 1}
        nextRoomName="IMPRESSIONISM"
        heardHangings={heardHangings.length > 0 ? heardHangings : hangings}
        onPause={() => setStage("earbuds")}
        onContinue={handleNextRoom}
      />
    );
  }

  // ── 3D Gallery View ──
  if (stage === "3d-gallery") {
    return (
      <div className="relative">
        <Classic3DMuseum
          hangings={hangings}
          guide={guide}
          onSwitchToPicks={() => setStage("room")}
        />
      </div>
    );
  }

  // ── Step 4 View: Room Entry ("Walk in. It starts, and it picks.") ──
  return (
    <div className="relative min-h-screen">
      <RoomEntryView
        roomName={`ROOM ${roomNumber} · ${roomName}`}
        hangings={hangings}
        caption={guide.caption || "Twenty-six works in here. Three are worth your time. Start on your left."}
        speaking={guide.speaking}
        onSelectArtwork={handleSelectArtwork}
        onWrongRoom={() => setStage("summary")}
        pickedDescriptions={pickedDescriptions}
      />

      {/* Floating navigation bar at bottom */}
      <div className="fixed bottom-4 inset-x-0 z-30 flex items-center justify-center gap-3 px-5">
        <button
          type="button"
          onClick={() => setStage("earbuds")}
          className="flex items-center gap-2 rounded-full border border-white/20 bg-black/70 px-4 py-2.5 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-black/90 active:scale-95"
        >
          <span>🎧</span>
          <span>Pocket mode</span>
        </button>

        <button
          type="button"
          onClick={() => setStage("3d-gallery")}
          className="flex items-center gap-2 rounded-full border border-white/20 bg-black/70 px-4 py-2.5 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-black/90 active:scale-95"
        >
          <span>🏛️</span>
          <span>3D Room</span>
        </button>

        <button
          type="button"
          onClick={() => setStage("quiz")}
          className="rounded-full border border-white/20 bg-black/70 px-4 py-2.5 text-xs font-semibold text-white/80 backdrop-blur-md transition hover:bg-black/90 active:scale-95"
        >
          Preferences
        </button>
      </div>

      {/* Audio controls indicator */}
      <div className="fixed top-4 right-4 z-30">
        <RealtimeMiniIndicator guide={guide} />
      </div>
    </div>
  );
}

/** Subtle indicator for voice connection in the corner */
function RealtimeMiniIndicator({ guide }: { guide: MuseumGuide }) {
  if (!guide.voiceEnabled) {
    return (
      <button
        type="button"
        onClick={() => {
          unlockAudio();
          void guide.connectRealtime();
        }}
        className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-white/80 backdrop-blur-md transition hover:bg-white/20"
      >
        Enable voice
      </button>
    );
  }

  return (
    <div className="flex items-center gap-2 rounded-full border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white/70 backdrop-blur-md">
      <span
        className={`size-2 rounded-full ${
          guide.realtimeStatus === "ready"
            ? "bg-emerald-400"
            : guide.realtimeStatus === "connecting"
              ? "animate-pulse bg-amber-400"
              : "bg-white/40"
        }`}
      />
      <span className="font-mono text-[11px]">{guide.realtimeStatus}</span>
    </div>
  );
}

/** Preserved 3D virtual room gallery */
function Classic3DMuseum({
  hangings,
  guide,
  onSwitchToPicks,
}: {
  hangings: Hanging[];
  guide: MuseumGuide;
  onSwitchToPicks: () => void;
}) {
  const [destination, setDestination] = useState<Destination | null>(null);
  const [viewing, setViewing] = useState<Hanging | null>(null);
  const walking = destination !== null && viewing === null;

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
    if (viewing) guide.prepareReturn(viewing.art);
    setViewing(null);
    setDestination("start");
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

      {/* Mode switcher back to curated picks */}
      <div className="fixed top-4 left-4 z-30">
        <button
          type="button"
          onClick={onSwitchToPicks}
          className="rounded-full border border-white/20 bg-black/60 px-4 py-2 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-black/90"
        >
          ← Curated picks
        </button>
      </div>

      {!viewing && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-10">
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
          {!walking && (
            <ChatBar
              suggestions={[
                "Which painting should I see first?",
                "Tell me about this gallery",
                "How long does a visit take?",
              ]}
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

      {viewing && (
        <section className="settle fixed inset-0 z-20 flex flex-col bg-black">
          <div className="relative min-h-0 flex-1">
            <ZoomableImage src={viewing.art.image} alt={viewing.art.title} />
            <button
              onClick={back}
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
        </section>
      )}
    </div>
  );
}
