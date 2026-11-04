// "Then it is just the talking" — artwork view focusing on the conversation rather than a large picture.
// One opening line, three ways deeper ("WANT TO GO FURTHER?"), and stop/speak/type controls at the bottom.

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
  onBack: () => void;
  onSend: (text: string) => void;
  onStop: () => void;
  voiceEnabled: boolean;
  live?: {
    micOn: boolean;
    userSpeaking: boolean;
    toggleMic: () => void;
  };
};

function AudioWaveBars() {
  return (
    <span className="flex h-3.5 items-center gap-[3px]" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => (
        <span
          key={i}
          className="wave-bar h-full w-[2.5px] rounded-full bg-white/80"
          style={{ animationDelay: `${i * 0.12}s` }}
        />
      ))}
    </span>
  );
}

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

  // Provide contextual fallbacks if suggestions are empty
  const defaultQuestions = [
    "Why was it painted at all?",
    "What did that colour cost then?",
    "What else happened that year?",
  ];
  const activeQuestions = suggestions.length > 0 ? suggestions.slice(0, 3) : defaultQuestions;

  // Opening line display: caption if present, otherwise artwork summary
  const displayLine =
    caption.trim() ||
    artwork.description.split("\n")[0] ||
    ` Johannes Vermeer painted this work around 1665. Notice the play of light against shadow.`;

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-[#1a1a2e] text-white">
      {/* ── Top Bar ── */}
      <header className="settle flex items-start gap-4 px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-4">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to room"
          className="mt-1 grid size-9 shrink-0 place-items-center rounded-full border border-white/10 text-white/70 transition hover:bg-white/10 hover:text-white"
        >
          <svg
            width="18"
            height="18"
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

        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-2xl font-bold leading-tight text-white">
            {artwork.title}
          </h1>
          <p className="mt-0.5 text-sm font-medium text-white/50">
            {artwork.artist} · {artwork.year}
          </p>
        </div>
      </header>

      {/* ── Scrollable Content Area ── */}
      <div className="flex flex-1 flex-col overflow-y-auto px-5 pb-6">
        {/* Opening line with waveform */}
        <section className="settle mt-4 rounded-2xl border border-white/[0.08] bg-white/[0.04] p-5">
          <div className="mb-3 flex items-center gap-2">
            {speaking && <AudioWaveBars />}
            <span className="eyebrow text-white/50">
              {speaking ? "Talking now" : thinking ? "Thinking…" : "Guide"}
            </span>
          </div>
          <p className="font-display text-lg leading-relaxed text-white/90">{displayLine}</p>
        </section>

        {/* WANT TO GO FURTHER? */}
        <section className="settle mt-8 flex-1" style={{ animationDelay: "0.1s" }}>
          <span className="eyebrow block text-white/45">Want to go further?</span>
          <div className="mt-3 flex flex-col gap-2.5">
            {activeQuestions.map((q, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleSend(q)}
                className="rounded-full border border-white/15 bg-white/[0.03] px-5 py-3.5 text-left text-[15px] font-medium text-white/90 transition hover:border-white/30 hover:bg-white/10 active:scale-[0.98]"
              >
                {q}
              </button>
            ))}
          </div>
        </section>
      </div>

      {/* ── Bottom Input Bar ── */}
      <footer className="settle border-t border-white/10 bg-[#141424] px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {hint && <p className="mb-2 text-center text-xs text-white/70">{hint}</p>}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend(draft);
          }}
          className="flex items-center gap-2"
        >
          {/* Stop / Interrupt button */}
          {speaking && (
            <button
              type="button"
              onClick={onStop}
              aria-label="Stop guide speaking"
              className="grid size-11 shrink-0 place-items-center rounded-full bg-white/10 text-white transition hover:bg-white/20 active:scale-95"
            >
              <span className="size-3.5 rounded-xs bg-current" aria-hidden="true" />
            </button>
          )}

          {/* Mic button */}
          {voiceEnabled && (
            <button
              type="button"
              onClick={handleMicClick}
              aria-label={
                live?.micOn
                  ? "Mute microphone"
                  : voice.listening
                    ? "Stop listening"
                    : "Speak with guide"
              }
              className={`relative grid size-11 shrink-0 place-items-center rounded-full transition ${
                (live?.userSpeaking && live?.micOn) || voice.listening
                  ? "bg-primary text-primary-foreground"
                  : live?.micOn
                    ? "bg-white text-black"
                    : "bg-white/10 text-white/80 hover:bg-white/20"
              }`}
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
                <rect x="9" y="2" width="6" height="12" rx="3" />
                <path d="M5 10a7 7 0 0 0 14 0" />
                <path d="M12 19v3" />
                {live && !live.micOn && <path d="M3 3l18 18" />}
              </svg>
            </button>
          )}

          {/* Text Input */}
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Type instead…"
            aria-label="Ask your guide"
            className="h-11 min-w-0 flex-1 rounded-full border border-white/15 bg-white/5 px-4 text-sm text-white placeholder:text-white/40 focus:border-white/30 focus:outline-none"
          />

          {draft.trim() && (
            <button
              type="submit"
              aria-label="Send question"
              className="grid size-11 shrink-0 place-items-center rounded-full bg-white/15 text-white transition hover:bg-white/25 active:scale-95"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </button>
          )}
        </form>
      </footer>
    </div>
  );
}
