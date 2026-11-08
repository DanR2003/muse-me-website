// Step 1: Onboarding preferences quiz
// Natural, friendly, human English copy matching museum visitor expectations.
import { useState, useCallback } from "react";
import { QUIZ_QUESTIONS, type QuizAnswer } from "@/lib/visitor-preferences";

type OnboardingQuizProps = {
  onComplete: (answers: QuizAnswer[]) => void;
};

const TOPIC_PREVIEWS = ["visitors", "depth of detail", "time budget", "guide tone"];

function hintForStep(step: number): string | null {
  const remaining = TOPIC_PREVIEWS.slice(step + 1);
  if (remaining.length === 0) return null;
  return `Up next: ${remaining.join(", ")}.`;
}

export function OnboardingQuiz({ onComplete }: OnboardingQuizProps) {
  // -1: Welcome Intro, 0..3: Questions
  const [step, setStep] = useState<number>(-1);
  const [answers, setAnswers] = useState<(QuizAnswer | null)[]>(() =>
    new Array(QUIZ_QUESTIONS.length).fill(null),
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
    <div className="fixed inset-0 flex flex-col bg-background text-foreground select-none overflow-y-auto">
      <div className="mx-auto flex min-h-full w-full max-w-md flex-col px-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.75rem,env(safe-area-inset-bottom))]">
        {/* ── Screen 0: Welcome Intro ── */}
        {isIntro ? (
          <div className="settle flex flex-1 flex-col justify-between">
            {/* Brand Header */}
            <div className="flex items-center gap-2.5 pt-2">
              <span className="size-3.5 rounded-full bg-primary" aria-hidden="true" />
              <span className="font-display font-bold tracking-widest text-primary text-base">
                WHISPER
              </span>
            </div>

            {/* Main Headline & Context */}
            <div className="my-auto">
              <h1 className="font-display text-4xl leading-[1.15] text-foreground text-balance">
                Your personal <br />
                museum guide.
              </h1>
              <p className="mt-5 text-base leading-relaxed text-muted-foreground font-normal">
                Tell us what you're interested in, and your guide will adapt explanations to your
                pace and interests.
              </p>
              <p className="mt-3 text-sm text-muted-foreground/80 font-normal">
                Four quick questions · Takes 30 seconds · Change anytime
              </p>
            </div>

            {/* Start Button */}
            <div className="pb-2">
              <button
                type="button"
                onClick={handleNext}
                className="w-full rounded-full bg-primary py-4 text-center text-lg font-medium text-primary-foreground shadow-sm transition hover:bg-primary/90 active:scale-[0.98]"
              >
                Get Started
              </button>
            </div>
          </div>
        ) : (
          /* ── Screen 1..4: Preference Questions ── */
          <div key={step} className="settle flex flex-1 flex-col justify-between">
            <div>
              {/* Progress Header */}
              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={handleBack}
                  aria-label="Previous question"
                  className="grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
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

                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    {QUIZ_QUESTIONS.map((_, i) => (
                      <span
                        key={i}
                        className={`transition-all duration-200 ${
                          i === step
                            ? "h-2 w-7 rounded-full bg-primary"
                            : i < step
                              ? "size-2 rounded-full bg-primary/60"
                              : "size-2 rounded-full bg-muted"
                        }`}
                      />
                    ))}
                  </div>
                  <span className="text-sm font-medium text-muted-foreground tabular-nums">
                    Step {step + 1} of {QUIZ_QUESTIONS.length}
                  </span>
                </div>
              </div>

              {/* Question Title */}
              <h2 className="mt-8 font-display text-3xl font-semibold tracking-tight text-foreground">
                {question?.title}
              </h2>

              {/* Options */}
              <div className="mt-8 flex flex-col gap-3.5">
                {question?.options.map((opt, i) => {
                  const isSelected = selected?.optionIndex === i;
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => selectOption(i)}
                      className={`w-full rounded-2xl p-4 text-left text-base sm:text-lg font-medium transition-all duration-150 ${
                        isSelected
                          ? "bg-primary text-primary-foreground shadow-sm ring-2 ring-primary border-transparent"
                          : "border border-border bg-card text-foreground hover:border-primary/50 hover:bg-card/90"
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>

              {/* Helper hint */}
              {hint && <p className="mt-6 text-sm text-muted-foreground font-normal">{hint}</p>}
            </div>

            {/* Next / Finish Button */}
            <div className="pb-2 pt-6">
              <button
                type="button"
                disabled={!selected}
                onClick={handleNext}
                className={`w-full rounded-full py-4 text-center text-lg font-medium transition-all duration-150 ${
                  selected
                    ? "bg-primary text-primary-foreground shadow-sm hover:bg-primary/90 active:scale-[0.98]"
                    : "cursor-not-allowed bg-muted text-muted-foreground"
                }`}
              >
                {isLast ? "Finish Setup" : "Continue"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
