// Optional step shown after the quiz: let the visitor paste an AI-generated description of how they
// like things explained. The prompt is displayed for them to copy, then they paste the answer back.
import { useCallback, useRef, useState } from "react";
import { AI_PROFILE_PROMPT } from "@/lib/visitor-preferences";

type AiProfileImportProps = {
  onSubmit: (profile: string) => void;
  onSkip: () => void;
};

export function AiProfileImport({ onSubmit, onSkip }: AiProfileImportProps) {
  const [profile, setProfile] = useState("");
  const [copied, setCopied] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const copyPrompt = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(AI_PROFILE_PROMPT);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable — select the text so the visitor can copy manually.
      textareaRef.current?.focus();
    }
  }, []);

  const readDroppedFile = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);

    const file = e.dataTransfer.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setProfile(reader.result);
      }
    };
    reader.readAsText(file);
  }, []);

  const hasContent = profile.trim().length > 0;

  return (
    <div className="settle flex min-h-dvh flex-col items-center justify-center bg-[#1d1916] px-5 py-12 text-white">
      <div className="w-full max-w-md space-y-8">
        {/* Title */}
        <h1 className="text-center font-display text-2xl font-medium tracking-tight text-white/95 sm:text-3xl">
          Already have an AI that knows&nbsp;you?
        </h1>

        {/* Prompt box */}
        <div className="relative rounded-xl bg-white/[.07] p-5 ring-1 ring-white/10">
          <span className="eyebrow mb-3 block text-white/50">Send it this</span>

          <p className="pr-8 text-sm leading-relaxed text-white/80">
            {AI_PROFILE_PROMPT}
          </p>

          <button
            type="button"
            onClick={copyPrompt}
            aria-label={copied ? "Copied" : "Copy prompt to clipboard"}
            className="absolute right-3 top-3 grid size-9 place-items-center rounded-lg text-white/50 transition hover:bg-white/10 hover:text-white/80 active:scale-95"
          >
            {copied ? (
              /* check icon */
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M20 6 9 17l-5-5" />
              </svg>
            ) : (
              /* clipboard icon */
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
                <rect x="9" y="9" width="13" height="13" rx="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
            )}
          </button>

          {copied && (
            <span className="settle absolute right-12 top-4 text-xs font-medium text-white/70">
              Copied!
            </span>
          )}
        </div>

        {/* Privacy note */}
        <p className="text-center text-xs leading-relaxed text-white/45">
          That is the whole prompt. Nothing hidden, nothing about you leaves your
          chat.
        </p>

        {/* Drop zone / paste area */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={readDroppedFile}
          className={`rounded-xl border-2 border-dashed transition-colors ${
            dragOver
              ? "border-white/40 bg-white/[.06]"
              : "border-white/15 bg-transparent"
          }`}
        >
          <textarea
            ref={textareaRef}
            value={profile}
            onChange={(e) => setProfile(e.target.value)}
            placeholder="Paste its answer here"
            rows={5}
            className="w-full resize-none bg-transparent px-4 pt-4 pb-1 text-sm leading-relaxed text-white placeholder:text-white/40 outline-none"
          />
          <p className="px-4 pb-3 text-[11px] text-white/30">
            or drop the file it gave you
          </p>
        </div>

        {/* Actions */}
        <div className="flex flex-col items-center gap-4">
          <button
            type="button"
            disabled={!hasContent}
            onClick={() => onSubmit(profile.trim())}
            className="w-full rounded-full bg-[#1a2236] px-6 py-3.5 text-sm font-semibold text-white transition enabled:hover:bg-[#253050] enabled:active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-40"
          >
            Use this
          </button>

          <button
            type="button"
            onClick={onSkip}
            className="text-sm text-white/50 transition hover:text-white/70"
          >
            Skip, I'll just tap
          </button>
        </div>
      </div>
    </div>
  );
}
