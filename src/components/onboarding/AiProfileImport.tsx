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
    <div className="fixed inset-0 flex flex-col bg-white text-gray-900 select-none overflow-y-auto">
      <div className="mx-auto flex min-h-full w-full max-w-md flex-col justify-between px-6 pt-[max(1.75rem,env(safe-area-inset-top))] pb-[max(1.75rem,env(safe-area-inset-bottom))]">
        <div className="settle space-y-6">
          {/* Header */}
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#1e295d]">
              Optional Step
            </span>
            <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-gray-950 leading-tight">
              Already have an AI that knows your style?
            </h1>
            <p className="mt-2 text-sm text-gray-500 font-normal">
              You can import explanation preferences from ChatGPT, Claude, or Gemini.
            </p>
          </div>

          {/* COPY PROMPT Card */}
          <div className="relative rounded-2xl bg-[#f4f2ec] p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-600">
                PROMPT TO COPY
              </span>
              <button
                type="button"
                onClick={copyPrompt}
                aria-label={copied ? "Copied" : "Copy prompt"}
                className="grid size-9 place-items-center rounded-xl bg-[#1e295d] text-white shadow-sm transition hover:bg-[#151c42] active:scale-95"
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

            <p className="mt-3 text-base leading-relaxed text-gray-800 font-normal">
              {AI_PROFILE_PROMPT}
            </p>

            {copied && (
              <span className="settle mt-2 inline-block text-xs font-semibold text-emerald-700">
                Copied to clipboard!
              </span>
            )}
          </div>

          <p className="text-xs leading-relaxed text-gray-400 font-normal">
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
              dragOver ? "border-[#1e295d] bg-blue-50/40" : "border-gray-300 bg-white"
            }`}
          >
            <label className="block text-base font-bold text-gray-900" htmlFor="ai-answer-input">
              Paste AI response here
            </label>
            <p className="mt-0.5 text-xs text-gray-400">or drop a text file</p>
            <textarea
              id="ai-answer-input"
              ref={textareaRef}
              value={profile}
              onChange={(e) => setProfile(e.target.value)}
              rows={4}
              placeholder="e.g. Prefers storytelling, clear historical milestones, no jargon..."
              className="mt-3 w-full resize-none rounded-xl border border-gray-200 bg-gray-50/50 p-3 text-base sm:text-sm text-gray-900 placeholder:text-gray-400 focus:border-[#1e295d] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {/* Bottom Actions */}
        <div className="settle flex flex-col items-center gap-4 pt-6 pb-2">
          <button
            type="button"
            disabled={!hasContent}
            onClick={() => onSubmit(profile.trim())}
            className={`w-full rounded-full py-4 text-center text-lg font-semibold transition-all duration-150 ${
              hasContent
                ? "bg-[#1e295d] text-white shadow-sm hover:bg-[#151c42] active:scale-[0.98]"
                : "cursor-not-allowed bg-gray-200 text-gray-400"
            }`}
          >
            Apply Profile
          </button>

          <button
            type="button"
            onClick={onSkip}
            className="text-base font-medium text-gray-500 hover:text-gray-800 transition"
          >
            Skip for now
          </button>
        </div>
      </div>
    </div>
  );
}
