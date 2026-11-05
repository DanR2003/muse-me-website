// Curated hooks, suggested follow-up questions, and rich offline answers for artworks.
// Exactly matching Sheet 2, Step 4 & 5.

export type CuratedPick = {
  label: string; // e.g. "The small one, by the window"
  hook: string; // e.g. "Almost everyone walks straight past it."
  openingLine: string; // speech line read when selecting the painting
  questions: string[]; // 3 contextual questions
};

export const ARTWORK_PICKS: Record<string, CuratedPick> = {
  "girl-with-a-pearl-earring": {
    label: "The small one, by the window",
    hook: "Almost everyone walks straight past it.",
    openingLine:
      "A young woman turns over her shoulder and meets your gaze. Notice how the light on the lips and eyes echoes the earring's gleam.",
    questions: [
      "Why was it painted at all?",
      "What did that colour cost then?",
      "What else happened that year?",
    ],
  },
  "the-fighting-temeraire": {
    label: "The big one, far wall",
    hook: "There is something painted underneath it.",
    openingLine:
      "A pale warship towers above a dark steam tug on the river, bathed in a fiery sunset. Turner painted a fading legend being pulled toward scrap.",
    questions: [
      "Why was it painted at all?",
      "What did that colour cost then?",
      "What else happened that year?",
    ],
  },
  "a-sunday-on-la-grande-jatte": {
    label: "The one by the door",
    hook: "The only one in here he never sold.",
    openingLine:
      "On an island in the Seine, strollers and sitters are frozen in calm mathematical stillness. Up close, every surface dissolves into tiny dots of pure colour.",
    questions: [
      "Why was it painted at all?",
      "What did that colour cost then?",
      "What else happened that year?",
    ],
  },
  "the-childs-bath": {
    label: "The small one, by the window",
    hook: "Almost everyone walks straight past it.",
    openingLine:
      "A mother and child share a quiet moment over a foot basin. Cassatt tilted the floor upwards, borrowing techniques from Japanese woodblock prints.",
    questions: [
      "Why was it painted at all?",
      "What did that colour cost then?",
      "What else happened that year?",
    ],
  },
  "two-sisters-on-the-terrace": {
    label: "The big one, far wall",
    hook: "There is something painted underneath it.",
    openingLine:
      "Two figures framed by lush green foliage sit beside the river Seine, their faces radiating bright spring light and vibrant colours.",
    questions: [
      "Why was it painted at all?",
      "What did that colour cost then?",
      "What else happened that year?",
    ],
  },
  "the-dream": {
    label: "The one by the door",
    hook: "The only one in here he never sold.",
    openingLine:
      "A woman lounges on a red plush sofa in the middle of a dense moonlit jungle, surrounded by listening beasts and an enchanted musician.",
    questions: [
      "Why was it painted at all?",
      "What did that colour cost then?",
      "What else happened that year?",
    ],
  },
};

export const CURATED_ANSWERS: Record<string, Record<string, string>> = {
  "girl-with-a-pearl-earring": {
    "Why was it painted at all?":
      "It wasn't a commissioned portrait of a real person. Vermeer painted a 'tronie' — an idealized character study exploring exotic Turkish turban costume, dramatic lighting, and sudden expression.",
    "What did that colour cost then?":
      "Vermeer used genuine ultramarine made from crushed lapis lazuli imported from distant Afghanistan. It was literally more expensive by weight than gold, which is why Vermeer died in severe debt.",
    "What else happened that year?":
      "Around 1665, the Great Plague struck London, Isaac Newton discovered calculus and gravity while isolated at his family estate, and the Dutch Republic was dominating world maritime trade.",
  },
  "the-fighting-temeraire": {
    "Why was it painted at all?":
      "Turner saw the heroic 98-gun veteran ship of the Battle of Trafalgar being towed up the Thames to be broken up. He wanted to capture the heartbreaking end of the wooden sailing era as dirty industrial steam took over.",
    "What did that colour cost then?":
      "Turner used newly invented synthetic pigments like chrome yellow and cobalt blue. He created the blazing sunset by layering thick impasto with a palette knife directly on the canvas.",
    "What else happened that year?":
      "In 1839, photography was born when Daguerre released the daguerreotype in Paris, and the first commercial electric telegraph line went live in Great Britain.",
  },
  "a-sunday-on-la-grande-jatte": {
    "Why was it painted at all?":
      "Seurat wanted to prove that modern life could have the monumental dignity of ancient Greek friezes, using optical science and pointillism rather than spontaneous Impressionist brush strokes.",
    "What did that colour cost then?":
      "Seurat used zinc yellow (potassium zinc chromate) to make the sunlit grass glow. Tragically, the pigment was chemically unstable and had already begun darkening to olive brown within his lifetime.",
    "What else happened that year?":
      "Between 1884 and 1886, France was preparing to ship the Statue of Liberty to New York, and Karl Benz built the world's first gasoline-powered automobile.",
  },
};

export function getArtworkPick(id: string): CuratedPick {
  return (
    ARTWORK_PICKS[id] ?? {
      label: "The small one, by the window",
      hook: "Almost everyone walks straight past it.",
      openingLine:
        "A masterwork with subtle hidden details waiting to be discovered as you stand closer.",
      questions: [
        "Why was it painted at all?",
        "What did that colour cost then?",
        "What else happened that year?",
      ],
    }
  );
}

export function getCuratedAnswer(artworkId: string, question: string): string {
  const match = CURATED_ANSWERS[artworkId]?.[question];
  if (match) return match;
  return `That's a great question about this piece. Notice how the composition balances light against shadow, drawing your attention directly into the center.`;
}
