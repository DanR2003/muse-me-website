// The only controls on screen: type to the guide, or speak. The mic button also shows what the guide
// is doing: listening (pulse), thinking (spinner), speaking (bars; tap to interrupt).
//
// With the classic voice, tapping the mic records one question. With the realtime voice the mic is
// open anyway (the visitor just talks), so the button mutes/unmutes it, or interrupts the guide.
import { useEffect, useState } from "react";
import { useVoiceInput } from "@/hooks/use-voice-input";
import { markPage } from "@/lib/visit-timing";

type Props = {
  onSend: (text: string) => void;
  onInterrupt: () => void; // the visitor wants to talk: silence the guide
  thinking: boolean;
  speaking: boolean;
  voiceEnabled?: boolean;
  live?: { micOn: boolean; userSpeaking: boolean; toggleMic: () => void } | undefined; // realtime voice
  suggestions?: string[]; // tappable question starters above the field
};

export function ChatBar({
  onSend,
  onInterrupt,
  thinking,
  speaking,
  live,
  suggestions,
  voiceEnabled = true,
}: Props) {
  const [draft, setDraft] = useState("");
  const [hint, setHint] = useState("");
  const voice = useVoiceInput(
    (text) => {
      markPage({ used_mic: true });
      onSend(text);
    },
    (message) => setHint(message),
  );

  useEffect(() => {
    if (!hint) return;
    const t = setTimeout(() => setHint(""), 3500);
    return () => clearTimeout(t);
  }, [hint]);

  const send = () => {
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    markPage({ used_text: true });
    onSend(text);
  };

  // Question starters: tappable chips above the field, hidden once the visitor types.
  const chips = suggestions && suggestions.length > 0 && !draft.trim() && (
    <div
      className="settle -mx-1 mb-2 flex gap-2 overflow-x-auto px-1 pb-1"
      style={{ scrollbarWidth: "none" }}
    >
      {suggestions.map((s) => (
        <button
          key={s}
          type="button"
          onClick={() => {
            markPage({ used_text: true });
            onSend(s);
          }}
          className="shrink-0 rounded-full bg-black/55 px-3.5 py-2 text-xs font-medium text-white ring-1 ring-white/15 backdrop-blur-md transition hover:bg-white/15 active:scale-95"
        >
          {s}
        </button>
      ))}
    </div>
  );

  const micPressed = () => {
    setHint("");
    if (live) {
      if (speaking) return onInterrupt(); // the mic stays open: just talk
      return live.toggleMic();
    }
    if (voice.listening) return voice.stop();
    onInterrupt();
    void voice.start();
  };

  const busy = thinking || voice.transcribing;
  const label = live
    ? speaking
      ? "Interrupt the guide"
      : live.micOn
        ? "Mute microphone"
        : "Unmute microphone"
    : voice.listening
      ? "Stop listening"
      : speaking
        ? "Interrupt and speak"
        : "Speak to your guide";

  if (live) {
    return (
      <div className="pointer-events-auto mx-auto w-full max-w-xl px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {chips}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="settle flex items-center gap-2 rounded-full bg-black/55 p-1.5 pl-4 ring-1 ring-white/15 backdrop-blur-md"
        >
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={live.micOn ? "Just talk, or type…" : "Ask your guide…"}
            aria-label="Message to your guide"
            enterKeyHint="send"
            className="min-w-0 flex-1 bg-transparent py-2 text-base text-white placeholder:text-white/55 outline-none"
          />
          {draft.trim() && (
            <button
              type="submit"
              aria-label="Send"
              className="grid size-10 shrink-0 place-items-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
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
          {voiceEnabled && (
            <button
              type="button"
              onClick={micPressed}
              aria-label={label}
              className={`relative grid size-11 shrink-0 place-items-center rounded-full transition ${live.userSpeaking && live.micOn ? "bg-primary text-primary-foreground" : live.micOn ? "bg-white text-black hover:bg-white/90" : "bg-white/15 text-white/70 ring-1 ring-white/20"}`}
            >
              {live.userSpeaking && live.micOn && (
                <span
                  className="absolute inset-0 animate-ping rounded-full bg-primary/50"
                  aria-hidden="true"
                />
              )}
              {speaking ? (
                <span className="flex h-5 items-center gap-[3px]" aria-hidden="true">
                  {[0, 1, 2, 3].map((i) => (
                    <span
                      key={i}
                      className="wave-bar h-full w-[3px] rounded-full bg-current"
                      style={{ animationDelay: `${i * 0.12}s` }}
                    />
                  ))}
                </span>
              ) : thinking ? (
                <span
                  className="block size-5 animate-spin rounded-full border-2 border-current border-t-transparent"
                  aria-hidden="true"
                />
              ) : (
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
                  className="relative"
                >
                  <rect x="9" y="2" width="6" height="12" rx="3" />
                  <path d="M5 10a7 7 0 0 0 14 0" />
                  <path d="M12 19v3" />
                  {!live.micOn && <path d="M3 3l18 18" />}
                </svg>
              )}
            </button>
          )}
        </form>
      </div>
    );
  }

  return (
    <div className="pointer-events-auto mx-auto w-full max-w-xl px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      {hint && <p className="settle mb-2 text-center text-xs text-white/80 drop-shadow">{hint}</p>}
      {chips}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
        className="settle flex items-center gap-2 rounded-full bg-black/55 p-1.5 pl-4 ring-1 ring-white/15 backdrop-blur-md"
      >
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={voice.listening ? "Listening…" : "Ask your guide…"}
          aria-label="Message to your guide"
          enterKeyHint="send"
          className="min-w-0 flex-1 bg-transparent py-2 text-base text-white placeholder:text-white/55 outline-none"
        />
        {draft.trim() && (
          <button
            type="submit"
            aria-label="Send"
            className="grid size-10 shrink-0 place-items-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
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
        {voiceEnabled && (
          <button
            type="button"
            onClick={micPressed}
            aria-label={label}
            disabled={voice.transcribing}
            className={`relative grid size-11 shrink-0 place-items-center rounded-full transition ${voice.listening ? "bg-primary text-primary-foreground" : "bg-white text-black hover:bg-white/90"}`}
          >
            {voice.listening && (
              <span
                className="absolute inset-0 animate-ping rounded-full bg-primary/50"
                aria-hidden="true"
              />
            )}
            {voice.listening ? (
              <span
                className="relative block size-3.5 rounded-[3px] bg-current"
                aria-hidden="true"
              />
            ) : busy ? (
              <span
                className="block size-5 animate-spin rounded-full border-2 border-current border-t-transparent"
                aria-hidden="true"
              />
            ) : speaking ? (
              <span className="flex h-5 items-center gap-[3px]" aria-hidden="true">
                {[0, 1, 2, 3].map((i) => (
                  <span
                    key={i}
                    className="wave-bar h-full w-[3px] rounded-full bg-current"
                    style={{ animationDelay: `${i * 0.12}s` }}
                  />
                ))}
              </span>
            ) : (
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
              </svg>
            )}
          </button>
        )}
      </form>
    </div>
  );
}
