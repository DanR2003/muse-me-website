// Quiz questions and visitor preferences for the onboarding flow.
//
// The quiz captures who is listening, how much detail they want, time budget, and preferred voice
// tone. An optional AI profile (pasted text from an external AI) lets visitors describe their
// learning style in their own words. Both go into the visitor profile of the visit (see
// visitor-profile.ts), which every AI of the guide reads.
import type { ProfileEntry } from "./visitor-profile.ts";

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
    options: [
      "Under a minute",
      "A couple of minutes",
      "As long as it takes",
      "I'll decide as I go",
    ],
  },
  {
    id: "voice",
    title: "Which voice?",
    options: ["Warm and friendly", "Calm and clear", "Energetic and curious", "No preference"],
  },
];

export const AI_PROFILE_PROMPT =
  "Describe how I like things explained: how much detail, how long, how formal, and what I am curious about. Answer with a short list only. Do not include anything personal about me.";

// What each quiz answer asks of the guide, as a standing request in the visitor profile (the
// profile's "requests": how the guide talks to them; its "interests" are topics, which the
// research AI searches for). Indexed like QUIZ_QUESTIONS' options; null adds nothing.
const REQUESTS: Record<string, ([string, string] | null)[]> = {
  audience: [
    ["talk to a child aged 6 to 9", "Simple words, short sentences, things to spot and imagine."],
    ["talk to a teenager", "Direct and lively, no talking down, links to today."],
    ["talk to an adult", ""],
    ["talk to a family together", "So that children and adults can both follow and join in."],
  ],
  detail: [
    ["just the highlights", "The one or two things that matter most at each work."],
    ["a good overview", "The main story of each work, without going deep."],
    ["the full story", "Background, technique and context in depth."],
    ["surprise me", "Vary the depth and the angle from work to work."],
  ],
  duration: [
    ["under a minute at each work", "Keep each description short."],
    ["a couple of minutes at each work", ""],
    ["as long as a work needs", "No need to cut descriptions short."],
    null,
  ],
  voice: [
    ["a warm and friendly tone", ""],
    ["a calm and clear tone", ""],
    ["an energetic and curious tone", ""],
    null,
  ],
};

// The quiz answers as visitor profile entries.
export function quizRequests(answers: QuizAnswer[]): ProfileEntry[] {
  const out: ProfileEntry[] = [];
  for (const a of answers) {
    const request = REQUESTS[a.questionId]?.[a.optionIndex];
    const question = QUIZ_QUESTIONS.find((q) => q.id === a.questionId);
    if (!request || !question) continue;
    out.push({
      topic: request[0],
      evidence: `${question.title} ${a.optionLabel} (quiz)`,
      explore: request[1],
    });
  }
  return out;
}

// The pasted answer from the visitor's own AI, as a statement for the profile AI to sort.
export function aiProfileStatement(aiProfile: string): string {
  return `This is how my own AI assistant describes how I like things explained and what I am curious about: ${aiProfile}`;
}
