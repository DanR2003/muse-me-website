import { useState, useCallback } from "react";
import { QUIZ_QUESTIONS, type QuizAnswer } from "@/lib/visitor-preferences";

type OnboardingQuizProps = {
  onComplete: (answers: QuizAnswer[]) => void;
};

/** Hint text shown below the button: previews remaining topic labels. */
const TOPIC_LABELS = ["who's listening", "how deep", "how long", "which voice"];

function hintForStep(step: number): string | null {
  const remaining = TOPIC_LABELS.slice(step + 1);
  if (remaining.length === 0) return null;
  return `Next: ${remaining.join(", ")}.`;
}

export function OnboardingQuiz({ onComplete }: OnboardingQuizProps) {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<(QuizAnswer | null)[]>(
    () => new Array(QUIZ_QUESTIONS.length).fill(null),
  );
  const [direction, setDirection] = useState<"forward" | "backward">("forward");

  const question = QUIZ_QUESTIONS[step]!;
  const selected = answers[step];
  const isFirst = step === 0;
  const isLast = step === QUIZ_QUESTIONS.length - 1;
  const hint = hintForStep(step);

  const selectOption = useCallback(
    (optionIndex: number) => {
      setAnswers((prev) => {
        const next = [...prev];
        next[step] = {
          questionId: question.id,
          optionIndex,
          optionLabel: question.options[optionIndex]!,
        };
        return next;
      });
    },
    [step, question],
  );

  const advance = useCallback(() => {
    if (!selected) return;
    if (isLast) {
      onComplete(answers.filter((a): a is QuizAnswer => a !== null));
      return;
    }
    setDirection("forward");
    setStep((s) => s + 1);
  }, [selected, isLast, answers, onComplete]);

  const goBack = useCallback(() => {
    if (step === 0) return;
    setDirection("backward");
    setStep((s) => s - 1);
  }, [step]);

  return (
    <div className="fixed inset-0 flex flex-col bg-[#1a1a2e] text-white">
      {/* Header */}
      <header className="flex items-center justify-between px-5 pt-[max(1.25rem,env(safe-area-inset-top))]">
        <div className="flex items-center gap-2">
          <span className="font-display text-lg tracking-wide">WHISPER</span>
          <span className="size-1.5 rounded-full bg-emerald-400" />
        </div>
        <div className="flex items-center gap-2 text-sm text-white/50">
          {QUIZ_QUESTIONS.map((_, i) => (
            <span
              key={i}
              className={`size-1.5 rounded-full transition-colors duration-300 ${
                i <= step ? "bg-white" : "bg-white/25"
              }`}
            />
          ))}
          <span className="ml-1 tabular-nums">
            {step + 1} of {QUIZ_QUESTIONS.length}
          </span>
        </div>
      </header>

      {/* Body */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <div
          key={step}
          className={`flex flex-1 flex-col px-5 ${
            direction === "forward" ? "settle" : "settle"
          }`}
          style={{
            animationDirection: direction === "backward" ? "normal" : "normal",
          }}
        >
          {/* Intro context (first screen only) */}
          {isFirst && (
            <div className="mt-10 mb-2 max-w-xs">
              <p className="font-display text-xl leading-snug text-white/90">
                So it talks to you the way you like.
              </p>
              <p className="mt-3 text-sm leading-relaxed text-white/45">
                Four questions. About thirty seconds.
                <br />
                Change any of them whenever you want.
              </p>
            </div>
          )}

          {/* Question */}
          <h2
            className={`font-display text-3xl leading-tight ${
              isFirst ? "mt-8" : "mt-12"
            }`}
          >
            {question.title}
          </h2>

          {/* Options */}
          <fieldset className="mt-6 flex flex-col gap-3">
            <legend className="sr-only">{question.title}</legend>
            {question.options.map((label, i) => {
              const isSelected = selected?.optionIndex === i;
              return (
                <button
                  key={`${question.id}-${i}`}
                  type="button"
                  onClick={() => selectOption(i)}
                  className={`rounded-xl border px-5 py-3.5 text-left text-[15px] font-medium transition-all duration-200 ${
                    isSelected
                      ? "border-white/60 bg-white/12 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.1)]"
                      : "border-white/10 bg-white/[0.03] text-white/70 hover:border-white/25 hover:bg-white/[0.06]"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </fieldset>
        </div>

        {/* Footer */}
        <div className="mt-auto px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <div className="flex gap-3">
            {!isFirst && (
              <button
                type="button"
                onClick={goBack}
                className="grid size-12 shrink-0 place-items-center rounded-full border border-white/10 text-white/50 transition hover:bg-white/5"
                aria-label="Previous question"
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
            )}
            <button
              type="button"
              disabled={!selected}
              onClick={advance}
              className={`h-12 flex-1 rounded-full text-sm font-semibold transition-all duration-200 ${
                selected
                  ? "bg-white/90 text-[#1a1a2e] hover:bg-white"
                  : "cursor-not-allowed bg-white/10 text-white/30"
              }`}
            >
              {isFirst ? "Start" : isLast ? "Done" : "Next"}
            </button>
          </div>
          {hint && (
            <p className="mt-3 text-center text-xs text-white/30">{hint}</p>
          )}
        </div>
      </div>
    </div>
  );
}
