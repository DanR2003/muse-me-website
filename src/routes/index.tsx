// @refresh reset — remount on hot reload so changed hook lists never reuse stale hook state.
import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { enterPage } from "@/lib/visit-timing";
import { chooseProvider } from "@/lib/ai-provider";
import { hangRoom, type Hanging, type Wall } from "@/lib/museum";
import { artworks as activeArtworks, archivedArtworks, type Artwork } from "@/lib/artworks";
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

  // Modals
  const [showCatalog, setShowCatalog] = useState(false);
  const [showRoomPicker, setShowRoomPicker] = useState(false);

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
    const map = new Map<string, { label: string; hook: string }>();
    for (const h of hangings) {
      const pick = getArtworkPick(h.art.id);
      map.set(h.art.id, { label: pick.label, hook: pick.hook });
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

  const handleSelectSpecificRoom = (num: number, name: string) => {
    setRoomNumber(num);
    setRoomName(name);
    setHeardHangings([]);
    setHangings(hangRoom());
    setShowRoomPicker(false);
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
      <EarbudsScreen
        caption={guide.caption || "Talking about the small one on your left."}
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
        onExit={() => setStage(activeHanging ? "artwork" : "room")}
      />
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
          onInspectImage={() => setStage("artwork-image")}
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

        {/* Quick icon to switch to Pocket mode */}
        <div className="fixed top-4 right-4 z-40">
          <button
            type="button"
            onClick={() => setStage("earbuds")}
            title="Screen dark (pocket mode)"
            className="grid size-9 place-items-center rounded-full bg-gray-100 text-gray-700 hover:bg-gray-200 transition"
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
              strokeWidth="2.5"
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
        pickedDescriptions={pickedDescriptions}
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
        roomNumber={roomNumber}
        roomName={roomName}
        hangings={hangings}
        caption={guide.caption || "Twenty-six works in here. Three are worth your time. Start on your left."}
        speaking={guide.speaking}
        onSelectArtwork={handleSelectArtwork}
        onWrongRoom={() => setShowRoomPicker(true)}
        onSeeAllWorks={() => setShowCatalog(true)}
        onPocketMode={() => setStage("earbuds")}
        pickedDescriptions={pickedDescriptions}
      />

      {/* Floating control dock at bottom */}
      <div className="fixed bottom-3 inset-x-0 z-30 flex items-center justify-center gap-2 px-5">
        <button
          type="button"
          onClick={() => setStage("3d-gallery")}
          className="rounded-full border border-gray-200 bg-white/95 px-3.5 py-1.5 text-xs font-semibold text-gray-700 shadow-sm backdrop-blur-md hover:bg-white active:scale-95 transition"
        >
          🏛️ 3D Room
        </button>
        <button
          type="button"
          onClick={() => setStage("quiz")}
          className="rounded-full border border-gray-200 bg-white/95 px-3.5 py-1.5 text-xs font-semibold text-gray-700 shadow-sm backdrop-blur-md hover:bg-white active:scale-95 transition"
        >
          Preferences
        </button>
      </div>

      {/* ── Catalog Modal: "See all 26 works" ── */}
      {showCatalog && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4">
          <div className="settle flex max-h-[85vh] w-full max-w-lg flex-col rounded-t-3xl sm:rounded-3xl bg-white p-6 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between pb-4 border-b border-gray-100">
              <div>
                <h3 className="text-xl font-bold text-gray-950">Collection Works</h3>
                <p className="text-xs text-gray-500">All available exhibition artworks</p>
              </div>
              <button
                type="button"
                onClick={() => setShowCatalog(false)}
                className="grid size-8 place-items-center rounded-full bg-gray-100 text-gray-600 hover:bg-gray-200"
              >
                ✕
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-3 py-4 pr-1">
              {[...activeArtworks, ...archivedArtworks].map((art) => (
                <div
                  key={art.id}
                  className="flex items-center gap-3 rounded-2xl border border-gray-100 p-2.5 hover:bg-gray-50"
                >
                  <img
                    src={art.image}
                    alt={art.title}
                    className="size-14 rounded-xl object-cover bg-gray-100 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-sm text-gray-900 truncate">{art.title}</p>
                    <p className="text-xs text-gray-500">{art.artist} · {art.year}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Room Switcher Modal: "Wrong room?" ── */}
      {showRoomPicker && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="settle w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl">
            <h3 className="text-xl font-bold text-gray-950">Select Room</h3>
            <p className="mt-1 text-xs text-gray-500">Pick which gallery room you are currently standing in</p>
            <div className="mt-5 flex flex-col gap-2.5">
              {[
                { num: 1, name: "RENAISSANCE MASTERS" },
                { num: 2, name: "BAROQUE & ROCOCO" },
                { num: 3, name: "GOLDEN AGE" },
                { num: 4, name: "IMPRESSIONISM" },
                { num: 5, name: "MODERN MASTERS" },
              ].map((r) => (
                <button
                  key={r.num}
                  type="button"
                  onClick={() => handleSelectSpecificRoom(r.num, r.name)}
                  className={`w-full rounded-2xl p-3.5 text-left text-sm font-semibold transition ${
                    r.num === roomNumber
                      ? "bg-[#1e295d] text-white"
                      : "border border-gray-200 bg-white text-gray-800 hover:bg-gray-50"
                  }`}
                >
                  Room {r.num} · {r.name}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowRoomPicker(false)}
              className="mt-5 w-full rounded-full border border-gray-200 py-3 text-center text-sm font-semibold text-gray-600 hover:bg-gray-50"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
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
