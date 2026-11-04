// Curated hooks and suggested follow-up questions for artworks in the room.
// Matches the "PICKED FOR YOU" style from Sheet 2 Step 4 & 5.

export type CuratedPick = {
  label: string; // e.g. "The small one, by the window"
  hook: string; // e.g. "Almost everyone walks straight past it."
  questions: string[]; // 3 contextual questions
};

export const ARTWORK_PICKS: Record<string, CuratedPick> = {
  "girl-with-a-pearl-earring": {
    label: "The small one, on your left",
    hook: "Almost everyone walks straight past its subtle reflection.",
    questions: [
      "Why was it painted at all?",
      "Is that really a pearl?",
      "Who was the young woman?",
    ],
  },
  "the-fighting-temeraire": {
    label: "The big one, far wall",
    hook: "There is an invisible steam tug pulling an empire's ghost.",
    questions: [
      "What did that sunset mean in 1839?",
      "Why did Turner alter the ship's masts?",
      "How did critics react back then?",
    ],
  },
  "a-sunday-on-la-grande-jatte": {
    label: "The one by the door",
    hook: "Every dot was placed with mathematical precision.",
    questions: [
      "What did that colour cost then?",
      "Why is there a monkey on a leash?",
      "How long did it take Seurat to finish?",
    ],
  },
  "the-childs-bath": {
    label: "The intimate one, center wall",
    hook: "Cassatt captured quiet domestic rituals no male artist saw.",
    questions: [
      "How did Japanese woodblocks influence this?",
      "Who were the mother and child?",
      "Why was Cassatt invited to join the Impressionists?",
    ],
  },
  "two-sisters-on-the-terrace": {
    label: "The bright portrait, right wall",
    hook: "Despite the title, the models were not related at all.",
    questions: [
      "Where was this terrace located?",
      "How did Renoir achieve that shimmering light?",
      "What makes Renoir's palette unique?",
    ],
  },
  "the-dream": {
    label: "The exotic one, far wall",
    hook: "Rousseau never left France to paint this lush jungle.",
    questions: [
      "Why is there a red sofa in the jungle?",
      "Where did Rousseau find these plants and animals?",
      "What did Picasso think of Rousseau's work?",
    ],
  },
};

export function getArtworkPick(id: string): CuratedPick {
  return (
    ARTWORK_PICKS[id] ?? {
      label: "Selected artwork",
      hook: "A masterwork with hidden details waiting to be discovered.",
      questions: [
        "Why was it painted at all?",
        "What did that colour cost then?",
        "What else happened that year?",
      ],
    }
  );
}
