// Step 5: "Then it is just the talking"
// Exactly matching Sheet 2, Phone 5.
import { useState } from "react";
import type { Artwork } from "@/lib/artworks";
import { useVoiceInput } from "@/hooks/use-voice-input";
import { markPage } from "@/lib/visit-timing";

export type ArtworkDetailViewProps = {
  artwork: Artwork;
  caption: string;
  speaking: boolean;
  thinking: boolean;
  suggestions: string[];
  onBack?: () => void; // no back button without it
  onSend: (text: string) => void;
  onStop: () => void;
  voiceEnabled: boolean;
  onInspectImage?: () => void;
  onPocketMode?: () => void;
  live?: {
    micOn: boolean;
    userSpeaking: boolean;
    toggleMic: () => void;
  };
};

export function ArtworkDetailView({
  artwork,
  caption,
  speaking,
  thinking,
  suggestions,
  onBack,
  onSend,
  onStop,
  voiceEnabled,
  onInspectImage,
  onPocketMode,
  live,
}: ArtworkDetailViewProps) {
  const [draft, setDraft] = useState("");
  const [hint, setHint] = useState("");

  const voice = useVoiceInput(
    (text) => {
      markPage({ used_mic: true });
      onSend(text);
    },
    (message) => setHint(message),
  );

  const handleSend = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setDraft("");
    markPage({ used_text: true });
    onSend(trimmed);
  };

  const handleMicClick = () => {
    setHint("");
    if (live) {
      if (speaking) {
        onStop();
        return;
      }
      live.toggleMic();
      return;
    }
    if (voice.listening) {
      voice.stop();
      return;
    }
    onStop();
    void voice.start();
  };

  const defaultQuestions = [
    "Why was it painted at all?",
    "What did that colour cost then?",
    "What else happened that year?",
  ];
  const activeQuestions = suggestions.length > 0 ? suggestions.slice(0, 3) : defaultQuestions;

  // One opening line about the work
  const displayLine =
    caption.trim() ||
    artwork.description.split("\n")[0] ||
    "A young woman turns over her shoulder and meets your gaze. Notice how the light on the lips and eyes echoes the earring's gleam.";

  return (
    // Fills its container exactly: the speech card takes the space left over (and scrolls inside),
    // so the questions and the input bar always stay on screen.
    <div className="flex h-full flex-col bg-white text-gray-900 select-none">
      <div className="mx-auto flex h-full w-full max-w-md flex-col gap-4 px-6 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="settle flex min-h-0 flex-1 flex-col gap-5">
          {/* ── Top Header ── */}
          <header className="flex shrink-0 items-center gap-3.5 pt-1">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                aria-label="Back to room"
                className="grid size-10 shrink-0 place-items-center rounded-full bg-gray-100 text-gray-700 transition hover:bg-gray-200 active:scale-95"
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
            )}

            {/* Thumbnail */}
            <button
              type="button"
              onClick={onInspectImage}
              title="Inspect artwork image"
              className="group relative size-11 shrink-0 overflow-hidden rounded-xl bg-gray-100 border border-gray-200 hover:ring-2 hover:ring-[#1e295d]"
            >
              <img
                src={artwork.image}
                alt={artwork.title}
                className="h-full w-full object-cover transition group-hover:scale-105"
              />
            </button>

            {/* Title & Artist */}
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-lg font-bold text-gray-950 leading-tight">
                {artwork.title}
              </h1>
              <p className="truncate text-sm text-gray-500 font-medium">
                {artwork.artist} · {artwork.year}
              </p>
            </div>
          </header>

          {/* ── Speech Card ── */}
          <section className="flex min-h-24 flex-col rounded-2xl bg-[#f4f2ec] p-5 shadow-xs">
            {/* Dark Navy Mini-Waveform */}
            <div className="flex h-4 shrink-0 items-center gap-1" aria-hidden="true">
              {[12, 18, 22, 16, 10].map((h, i) => (
                <span
                  key={i}
                  className="w-[2.5px] rounded-full bg-[#1e295d] transition-all"
                  style={{
                    height: `${h}px`,
                    animation: speaking
                      ? `wave 1s ease-in-out ${(i * 0.12).toFixed(2)}s infinite alternate`
                      : "none",
                  }}
                />
              ))}
            </div>

            <p className="mt-3 min-h-0 overflow-y-auto overscroll-contain text-[17px] font-medium leading-relaxed text-gray-900">
              {displayLine}
            </p>
          </section>

          {/* ── Natural Pocket Mode Action ── */}
          {onPocketMode && (
            <button
              type="button"
              onClick={onPocketMode}
              className="flex w-full shrink-0 items-center justify-center gap-2 rounded-2xl border-2 border-gray-200 bg-gray-50/80 py-3 px-4 text-xs font-semibold text-gray-700 hover:border-gray-300 hover:bg-gray-100 transition active:scale-[0.98]"
            >
              <span>🎧</span>
              <span>Earbuds in? Turn screen dark (pocket mode)</span>
            </button>
          )}

          {/* ── WANT TO GO FURTHER? ── */}
          <section className="shrink-0 space-y-3 pt-1">
            <h2 className="text-xs font-bold uppercase tracking-wider text-gray-700">
              WANT TO GO FURTHER?
            </h2>

            <div className="flex flex-col gap-3">
              {activeQuestions.map((q, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSend(q)}
                  className="w-full rounded-full border-2 border-[#1e295d] bg-white py-3.5 px-6 text-left text-[15px] font-semibold text-[#1e295d] transition hover:bg-blue-50/30 active:scale-[0.98]"
                >
                  {q}
                </button>
              ))}
            </div>
          </section>
        </div>

        {/* ── Bottom Input Bar ── */}
        <footer className="settle shrink-0 border-t border-gray-100 pt-3 pb-1">
          {hint && <p className="mb-2 text-center text-xs text-gray-500">{hint}</p>}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend(draft);
            }}
            className="flex items-center gap-2.5"
          >
            {/* Stop button (circle with small square inside) */}
            <button
              type="button"
              onClick={onStop}
              aria-label="Stop speaking"
              title="Stop speaking"
              className="grid size-12 shrink-0 place-items-center rounded-full border-2 border-gray-300 bg-white text-gray-900 transition hover:bg-gray-50 active:scale-95"
            >
              <span className="size-3.5 rounded-xs bg-gray-900" aria-hidden="true" />
            </button>

            {/* Mic button (circle with mic icon inside) */}
            {voiceEnabled && (
              <button
                type="button"
                onClick={handleMicClick}
                aria-label={
                  live?.micOn ? "Mute microphone" : voice.listening ? "Stop listening" : "Speak"
                }
                title={live?.micOn ? "Mute mic" : "Unmute mic"}
                className={`relative grid size-12 shrink-0 place-items-center rounded-full border-2 transition active:scale-95 ${
                  (live?.userSpeaking && live?.micOn) || voice.listening
                    ? "border-[#1e295d] bg-[#1e295d] text-white"
                    : live?.micOn
                      ? "border-[#1e295d] bg-white text-[#1e295d]"
                      : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
                }`}
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="9" y="2" width="6" height="12" rx="3" />
                  <path d="M5 10a7 7 0 0 0 14 0" />
                  <path d="M12 19v3" />
                  {live && !live.micOn && <path d="M3 3l18 18" />}
                </svg>
              </button>
            )}

            {/* Type instead... input */}
            <div className="relative min-w-0 flex-1">
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Type instead…"
                aria-label="Type your question"
                className="w-full rounded-full border-2 border-gray-200 bg-white py-3 px-5 text-base sm:text-sm text-gray-900 placeholder:text-gray-400 focus:border-[#1e295d] focus:outline-none"
              />
              {draft.trim() && (
                <button
                  type="submit"
                  aria-label="Send question"
                  className="absolute right-2 top-1.5 grid size-8 place-items-center rounded-full bg-[#1e295d] text-white hover:bg-[#151c42]"
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M5 12h14M13 6l6 6-6 6" />
                  </svg>
                </button>
              )}
            </div>
          </form>
        </footer>
      </div>
    </div>
  );
}
