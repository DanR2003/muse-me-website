// Curated hooks and suggested follow-up questions for artworks in the room.
// Exactly matching Sheet 2, Step 4 & 5.

export type CuratedPick = {
  label: string; // e.g. "The small one, by the window"
  hook: string; // e.g. "Almost everyone walks straight past it."
  questions: string[]; // 3 contextual questions
};

export const ARTWORK_PICKS: Record<string, CuratedPick> = {
  "girl-with-a-pearl-earring": {
    label: "The small one, by the window",
    hook: "Almost everyone walks straight past it.",
    questions: [
      "Why was it painted at all?",
      "What did that colour cost then?",
      "What else happened that year?",
    ],
  },
  "the-fighting-temeraire": {
    label: "The big one, far wall",
    hook: "There is something painted underneath it.",
    questions: [
      "Why was it painted at all?",
      "What did that colour cost then?",
      "What else happened that year?",
    ],
  },
  "a-sunday-on-la-grande-jatte": {
    label: "The one by the door",
    hook: "The only one in here he never sold.",
    questions: [
      "Why was it painted at all?",
      "What did that colour cost then?",
      "What else happened that year?",
    ],
  },
  "the-childs-bath": {
    label: "The small one, by the window",
    hook: "Almost everyone walks straight past it.",
    questions: [
      "Why was it painted at all?",
      "What did that colour cost then?",
      "What else happened that year?",
    ],
  },
  "two-sisters-on-the-terrace": {
    label: "The big one, far wall",
    hook: "There is something painted underneath it.",
    questions: [
      "Why was it painted at all?",
      "What did that colour cost then?",
      "What else happened that year?",
    ],
  },
  "the-dream": {
    label: "The one by the door",
    hook: "The only one in here he never sold.",
    questions: [
      "Why was it painted at all?",
      "What did that colour cost then?",
      "What else happened that year?",
    ],
  },
};

export function getArtworkPick(id: string): CuratedPick {
  return (
    ARTWORK_PICKS[id] ?? {
      label: "The small one, by the window",
      hook: "Almost everyone walks straight past it.",
      questions: [
        "Why was it painted at all?",
        "What did that colour cost then?",
        "What else happened that year?",
      ],
    }
  );
}
