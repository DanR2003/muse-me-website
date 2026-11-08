// Step 2: Optional AI Profile Import
// Clean, natural, professional English copy.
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
    <div className="fixed inset-0 flex flex-col bg-background text-foreground select-none overflow-y-auto">
      <div className="mx-auto flex min-h-full w-full max-w-md flex-col justify-between px-6 pt-[max(1.75rem,env(safe-area-inset-top))] pb-[max(1.75rem,env(safe-area-inset-bottom))]">
        <div className="settle space-y-6">
          {/* Header */}
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-primary">
              Optional Step
            </span>
            <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-foreground leading-tight">
              Already have an AI that knows your style?
            </h1>
            <p className="mt-2 text-sm text-muted-foreground font-normal">
              You can import explanation preferences from ChatGPT, Claude, or Gemini.
            </p>
          </div>

          {/* COPY PROMPT Card */}
          <div className="relative rounded-2xl bg-card border border-border p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                PROMPT TO COPY
              </span>
              <button
                type="button"
                onClick={copyPrompt}
                aria-label={copied ? "Copied" : "Copy prompt"}
                className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm transition hover:bg-primary/90 active:scale-95"
              >
                {copied ? (
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                ) : (
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <rect x="9" y="9" width="13" height="13" rx="2" />
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                  </svg>
                )}
              </button>
            </div>

            <p className="mt-3 text-base leading-relaxed text-foreground font-normal">
              {AI_PROFILE_PROMPT}
            </p>

            {copied && (
              <span className="settle mt-2 inline-block text-xs font-semibold text-emerald-700">
                Copied to clipboard!
              </span>
            )}
          </div>

          <p className="text-xs leading-relaxed text-muted-foreground font-normal">
            This asks only about how you like topics explained. No personal data leaves your device.
          </p>

          {/* Paste Input Area */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={readDroppedFile}
            className={`rounded-2xl border-2 border-dashed p-4 transition-colors ${
              dragOver ? "border-primary bg-primary/5" : "border-border bg-card"
            }`}
          >
            <label className="block text-base font-bold text-foreground" htmlFor="ai-answer-input">
              Paste AI response here
            </label>
            <p className="mt-0.5 text-xs text-muted-foreground">or drop a text file</p>
            <textarea
              id="ai-answer-input"
              ref={textareaRef}
              value={profile}
              onChange={(e) => setProfile(e.target.value)}
              rows={4}
              placeholder="e.g. Prefers storytelling, clear historical milestones, no jargon..."
              className="mt-3 w-full resize-none rounded-xl border border-border bg-background p-3 text-base sm:text-sm text-foreground placeholder:text-muted-foreground/60 focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        {/* Bottom Actions */}
        <div className="settle flex flex-col items-center gap-4 pt-6 pb-2">
          <button
            type="button"
            disabled={!hasContent}
            onClick={() => onSubmit(profile.trim())}
            className={`w-full rounded-full py-4 text-center text-lg font-medium transition-all duration-150 ${
              hasContent
                ? "bg-primary text-primary-foreground shadow-sm hover:bg-primary/90 active:scale-[0.98]"
                : "cursor-not-allowed bg-muted text-muted-foreground"
            }`}
          >
            Apply Profile
          </button>

          <button
            type="button"
            onClick={onSkip}
            className="text-base font-medium text-muted-foreground hover:text-foreground transition underline underline-offset-4"
          >
            Skip for now
          </button>
        </div>
      </div>
    </div>
  );
}
