// Step 1: "Say how you want to be talked to"
// Exactly matching Sheet 1, Phone 1 (Welcome) and Phone 2 (Quiz Question 1 of 4).
import { useState, useCallback } from "react";
import { QUIZ_QUESTIONS, type QuizAnswer } from "@/lib/visitor-preferences";

type OnboardingQuizProps = {
  onComplete: (answers: QuizAnswer[]) => void;
};

const TOPIC_LABELS = ["who's listening", "how deep", "how long", "which voice"];

function hintForStep(step: number): string | null {
  const remaining = TOPIC_LABELS.slice(step + 1);
  if (remaining.length === 0) return null;
  return `Next: ${remaining.join(", ")}.`;
}

export function OnboardingQuiz({ onComplete }: OnboardingQuizProps) {
  // -1 indicates Screen 0 (Welcome), 0..3 are the 4 quiz questions
  const [step, setStep] = useState<number>(-1);
  const [answers, setAnswers] = useState<(QuizAnswer | null)[]>(
    () => new Array(QUIZ_QUESTIONS.length).fill(null),
  );

  const isIntro = step === -1;
  const isLast = step === QUIZ_QUESTIONS.length - 1;
  const question = !isIntro ? QUIZ_QUESTIONS[step]! : null;
  const selected = !isIntro ? answers[step] : null;
  const hint = !isIntro ? hintForStep(step) : null;

  const selectOption = useCallback(
    (optionIndex: number) => {
      if (!question) return;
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

  const handleNext = useCallback(() => {
    if (isIntro) {
      setStep(0);
      return;
    }
    if (!selected) return;
    if (isLast) {
      onComplete(answers.filter((a): a is QuizAnswer => a !== null));
      return;
    }
    setStep((s) => s + 1);
  }, [isIntro, selected, isLast, answers, onComplete]);

  const handleBack = useCallback(() => {
    if (step > -1) {
      setStep((s) => s - 1);
    }
  }, [step]);

  return (
    <div className="fixed inset-0 flex flex-col bg-white text-gray-900 select-none">
      <div className="mx-auto flex h-full w-full max-w-md flex-col px-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.75rem,env(safe-area-inset-bottom))]">
        {/* ── Screen 0: Welcome / Intro ── */}
        {isIntro ? (
          <div className="settle flex flex-1 flex-col justify-between">
            {/* Top header: blue dot + WHISPER */}
            <div className="flex items-center gap-2.5 pt-2">
              <span className="size-3.5 rounded-full bg-[#1e295d]" aria-hidden="true" />
              <span className="font-bold tracking-widest text-[#1e295d] text-base">
                WHISPER
              </span>
            </div>

            {/* Center text */}
            <div className="my-auto">
              <h1 className="text-4xl font-extrabold tracking-tight text-gray-950 leading-[1.15]">
                So it talks to you <br />
                the way you like.
              </h1>
              <p className="mt-5 text-lg leading-relaxed text-gray-600 font-normal">
                Four questions. About thirty seconds. Change any of them whenever you want.
              </p>
            </div>

            {/* Bottom Button */}
            <div className="pb-2">
              <button
                type="button"
                onClick={handleNext}
                className="w-full rounded-full bg-[#1e295d] py-4 text-center text-lg font-semibold text-white shadow-sm transition hover:bg-[#151c42] active:scale-[0.98]"
              >
                Start
              </button>
            </div>
          </div>
        ) : (
          /* ── Screen 1..4: Quiz Question ── */
          <div key={step} className="settle flex flex-1 flex-col justify-between">
            <div>
              {/* Progress Bar + Step indicator */}
              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={handleBack}
                  aria-label="Previous step"
                  className="grid size-8 place-items-center rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                >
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
                    <path d="M15 18l-6-6 6-6" />
                  </svg>
                </button>

                {/* Dots indicator + N of 4 */}
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    {QUIZ_QUESTIONS.map((_, i) => (
                      <span
                        key={i}
                        className={`transition-all duration-200 ${
                          i === step
                            ? "h-2 w-7 rounded-full bg-[#1e295d]"
                            : i < step
                              ? "size-2 rounded-full bg-[#1e295d]/60"
                              : "size-2 rounded-full bg-gray-200"
                        }`}
                      />
                    ))}
                  </div>
                  <span className="text-sm font-medium text-gray-600 tabular-nums">
                    {step + 1} of {QUIZ_QUESTIONS.length}
                  </span>
                </div>
              </div>

              {/* Question title */}
              <h2 className="mt-8 text-3xl font-extrabold tracking-tight text-gray-950">
                {question?.title}
              </h2>

              {/* Options list */}
              <div className="mt-8 flex flex-col gap-3.5">
                {question?.options.map((opt, i) => {
                  const isSelected = selected?.optionIndex === i;
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => selectOption(i)}
                      className={`w-full rounded-2xl p-4 text-left text-lg font-medium transition-all duration-150 ${
                        isSelected
                          ? "bg-[#1e295d] text-white shadow-md ring-2 ring-[#1e295d]"
                          : "border-2 border-gray-200 bg-white text-gray-800 hover:border-gray-300 hover:bg-gray-50/50"
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>

              {/* Hint text */}
              {hint && (
                <p className="mt-6 text-sm text-gray-500 font-normal">
                  {hint}
                </p>
              )}
            </div>

            {/* Bottom Button */}
            <div className="pb-2 pt-6">
              <button
                type="button"
                disabled={!selected}
                onClick={handleNext}
                className={`w-full rounded-full py-4 text-center text-lg font-semibold transition-all duration-150 ${
                  selected
                    ? "bg-[#1e295d] text-white shadow-sm hover:bg-[#151c42] active:scale-[0.98]"
                    : "cursor-not-allowed bg-gray-200 text-gray-400"
                }`}
              >
                {isLast ? "Done" : "Next"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
