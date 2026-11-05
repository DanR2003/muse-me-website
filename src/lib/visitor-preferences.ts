// Quiz questions and visitor preferences for the onboarding flow.
//
// The quiz captures who is listening, how much detail they want, time budget, and preferred voice
// tone. An optional AI profile (pasted text from an external AI) lets visitors describe their
// learning style in their own words. Everything is stored in sessionStorage so it survives
// navigation but not a new tab.

export type QuizAnswer = {
  questionId: string;
  optionIndex: number;
  optionLabel: string;
};

export type VisitorPreferences = {
  quizAnswers: QuizAnswer[];
  aiProfile: string | null; // pasted AI response, or null if skipped
};

export type QuizQuestion = {
  id: string;
  title: string;
  options: string[];
};

export const QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    id: "audience",
    title: "Who is listening?",
    options: ["A child, 6 to 9", "A teenager", "An adult", "A family, together"],
  },
  {
    id: "detail",
    title: "How much detail?",
    options: ["Just the highlights", "A good overview", "The full story", "Surprise me"],
  },
  {
    id: "duration",
    title: "How long at each work?",
    options: ["Under a minute", "A couple of minutes", "As long as it takes", "I'll decide as I go"],
  },
  {
    id: "voice",
    title: "Which voice?",
    options: ["Warm and friendly", "Calm and clear", "Energetic and curious", "No preference"],
  },
];

export const AI_PROFILE_PROMPT =
  "Describe how I like things explained: how much detail, how long, how formal, and what I am curious about. Answer with a short list only. Do not include anything personal about me.";

const STORAGE_KEY = "whisper-preferences";

/** Persist preferences for the current visit. */
export function savePreferences(prefs: VisitorPreferences): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Storage full or unavailable — the guide will work without saved preferences.
  }
}

/** Retrieve previously saved preferences, or null if none exist. */
export function loadPreferences(): VisitorPreferences | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as VisitorPreferences;
  } catch {
    return null;
  }
}

/**
 * Convert preferences into a natural-language summary that can be prepended to guide prompts.
 *
 * Example output:
 * "The visitor is an adult who wants a good overview, spending a couple of minutes at each work,
 *  with a warm and friendly voice."
 */
export function preferenceSummary(prefs: VisitorPreferences): string {
  const answer = (id: string): string | undefined =>
    prefs.quizAnswers.find((a) => a.questionId === id)?.optionLabel;

  const audience = answer("audience");
  const detail = answer("detail");
  const duration = answer("duration");
  const voice = answer("voice");

  const parts: string[] = [];

  if (audience) {
    const lower = audience.toLowerCase();
    parts.push(`The visitor is ${lower}`);
  }

  if (detail) {
    const connector = parts.length ? " who wants" : "The visitor wants";
    parts.push(`${connector} ${detail.toLowerCase()}`);
  }

  if (duration) {
    parts.push(`spending ${duration.toLowerCase()} at each work`);
  }

  if (voice && voice.toLowerCase() !== "no preference") {
    parts.push(`with a ${voice.toLowerCase()} voice`);
  }

  let summary = parts.join(", ");
  if (summary) summary += ".";

  if (prefs.aiProfile) {
    const profile = prefs.aiProfile.trim();
    if (profile) {
      summary += summary ? " " : "";
      summary += `Their own AI describes their preferences: ${profile}`;
    }
  }

  return summary;
}
