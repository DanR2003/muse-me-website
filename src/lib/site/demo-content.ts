// Content for the website's interactive demo. The demo uses the app's own screens and artworks;
// when the live guide is not configured it answers from these prepared texts, which are written
// from the same curator notes the guide works from (src/lib/artworks.ts, artwork-sources.md).
import { artworks, type Artwork } from "@/lib/artworks";
import type { Hanging, Wall } from "@/lib/museum";

// What a question is about. The demo's simplified visitor profile counts these to reorder the
// suggestions, as the app's profile does with the interests it hears in the visitor's questions.
export type Theme = "story" | "technique" | "looking";

export const THEME_INTEREST: Record<Theme, string> = {
  story: "the stories behind the works",
  technique: "how paintings are made",
  looking: "details worth looking for",
};

export type PreparedQuestion = { q: string; theme: Theme; a: string; keywords: string[] };

const byId = (id: string) => artworks.find((a) => a.id === id)!;

export const TEMERAIRE = byId("the-fighting-temeraire");
export const PEARL = byId("girl-with-a-pearl-earring");
export const JATTE = byId("a-sunday-on-la-grande-jatte");

// The demo room: the three works of the app's real-room tour, on fixed walls so that "on your
// left" stays true in the prepared answers. (The app shuffles the walls for every visit.)
export const DEMO_HANGINGS: Hanging[] = [
  { wall: "center", art: TEMERAIRE },
  { wall: "left", art: PEARL },
  { wall: "right", art: JATTE },
];

export const WHERE: Record<Wall, string> = {
  left: "on your left",
  center: "straight ahead",
  right: "on your right",
};

export const PREPARED: Record<string, PreparedQuestion[]> = {
  [TEMERAIRE.id]: [
    {
      q: "Why does this painting feel like a goodbye?",
      theme: "story",
      keywords: ["goodbye", "farewell", "sad", "feel"],
      a: "Because it shows one. In 1838 the Temeraire, a warship that had fought at Trafalgar, was towed up the Thames to be broken up for scrap. Turner painted that last journey a year later. The old ship is pale, almost ghostly, while the sun goes down in a blaze on the right. Many people read that sunset as the end of the age of sail. It's an interpretation, but Turner makes it very easy to feel.",
    },
    {
      q: "Who was Turner?",
      theme: "story",
      keywords: ["turner", "artist", "painter", "who painted"],
      a: "Joseph Mallord William Turner, born in London in 1775, the son of a barber. He was studying at the Royal Academy schools as a teenager and became one of the most celebrated British painters, known above all for light, weather and atmosphere. When he painted this in 1839 he was in his sixties, and his style had grown looser and more daring.",
    },
    {
      q: "What is the small dark boat doing?",
      theme: "looking",
      keywords: ["boat", "tug", "dark", "small", "steam"],
      a: "That's a steam tug, and it's doing the real work: towing the Temeraire to the breaker's yard. Turner makes it compact and dark, its funnel pouring smoke into the sky, the opposite of the tall, pale warship behind it. Steam pulling sail to its end. That contrast between the two vessels is the heart of the painting.",
    },
    {
      q: "How did he paint the sunset?",
      theme: "technique",
      keywords: ["sunset", "sun", "paint", "colour", "color", "technique", "how"],
      a: "Warm against cool. The sky on the right is built from thick, loose strokes of orange, red and yellow, while the old ship is painted in thin, cool, pale tones. Follow the reflections across the water and you'll see the same split. Much of the painting's emotion is carried by colour rather than by anything that happens.",
    },
    {
      q: "Was it really like that?",
      theme: "story",
      keywords: ["real", "true", "accurate", "really", "change"],
      a: "Not quite. By the time of the real journey the Temeraire's masts had already been removed. Turner gives them back, so the ship still looks like the proud warship people remembered. It's a memory turned into a picture, not a record of the day.",
    },
    {
      q: "What details should I look for?",
      theme: "looking",
      keywords: ["detail", "look", "notice", "spot"],
      a: "Start with the two ships, then look up and to the left: there's a thin crescent moon, small and cool, answering the blazing sun on the right. Then find the flag on the tug's mast and the smoke trailing back over the warship. Everything leans toward that sunset.",
    },
    {
      q: "How does it connect to the other works here?",
      theme: "technique",
      keywords: ["connect", "other", "room", "together", "compare"],
      a: "All three works in this room are, in different ways, about light. Turner dissolves it into atmosphere. Seurat, on your right, builds it from small separate marks of colour. Vermeer, on your left, lets a single light pick a face out of the dark. Seeing them side by side shows how differently painters solved the same problem.",
    },
  ],
  [PEARL.id]: [
    {
      q: "Who was the girl?",
      theme: "story",
      keywords: ["girl", "who was she", "sitter", "model"],
      a: "Nobody knows, and it may not matter. The painting is a tronie, a Dutch kind of picture that studies a face, an expression or a costume rather than portraying a named person. The turban and the light were probably more important to Vermeer than who sat for him. The stories you may have heard about her are fiction.",
    },
    {
      q: "Is the pearl real?",
      theme: "looking",
      keywords: ["pearl", "earring", "real"],
      a: "Look closely and there is hardly a pearl there at all: a bright white touch at the top and a soft reflection below. Your eye fills in the rest. Its unusual size has also made people wonder whether it shows a real pearl or an imitation. Either way, it's an illusion made from very little paint.",
    },
    {
      q: "How does the light work?",
      theme: "technique",
      keywords: ["light", "paint", "how", "technique", "dark"],
      a: "Light falls from the left and catches her forehead, the whites of her eyes, the corner of her lips and the pearl, while the background sinks into darkness. Those small highlights echo one another, which is part of why such a still figure feels so present.",
    },
    {
      q: "Who was Vermeer?",
      theme: "story",
      keywords: ["vermeer", "artist", "painter"],
      a: "Johannes Vermeer worked in Delft, in the Dutch Republic, in the mid-1600s. He painted slowly: only around thirty-five paintings are attributed to him, mostly quiet interiors with soft daylight. After his death he was largely forgotten, until critics rediscovered him in the nineteenth century.",
    },
  ],
  [JATTE.id]: [
    {
      q: "What should I look for?",
      theme: "looking",
      keywords: ["look", "detail", "notice", "spot", "monkey"],
      a: "Find the woman with the parasol on the right, then look down by her feet: there's a small monkey on a leash. Then compare the warm, sunlit grass in the middle with the cool shade in the foreground. The crowd rewards a slow look.",
    },
    {
      q: "How was it painted?",
      theme: "technique",
      keywords: ["paint", "dots", "how", "technique", "pointillism"],
      a: "With small dots and dashes of contrasting colour placed side by side, a technique often called pointillism. From a distance they blend into figures and light; up close the scene breaks into separate marks. Try it: step in, then step back. Seurat worked on it from 1884 to 1886 and added the painted border later.",
    },
    {
      q: "Why does everyone look so still?",
      theme: "story",
      keywords: ["still", "stiff", "frozen", "pose"],
      a: "Because it isn't a snapshot. Seurat planned the composition through many studies and arranged it carefully. Many figures stand in profile, repeating across the lawn like a carved frieze. A lively Sunday outing becomes something monumental and strangely calm.",
    },
    {
      q: "Who was Seurat?",
      theme: "story",
      keywords: ["seurat", "artist", "painter"],
      a: "Georges Seurat, a Parisian painter born in 1859. He was in his mid-twenties when he began this picture, and he died young, at thirty-one. He studied the science of colour closely, and this painting made his method famous.",
    },
  ],
};

// The opening line when the visitor stops in front of a work: the curator notes' first paragraph,
// which is also what the app shows before the guide starts speaking.
export function openingLine(art: Artwork): string {
  return art.description.split("\n")[0]!.trim();
}

// The first three suggestions: one of each kind, so the visitor's choices say something.
export function initialSuggestions(art: Artwork): string[] {
  const qs = PREPARED[art.id] ?? [];
  const out: PreparedQuestion[] = [];
  for (const theme of ["story", "looking", "technique"] as Theme[]) {
    const q = qs.find((x) => x.theme === theme && !out.includes(x));
    if (q) out.push(q);
  }
  return out.map((x) => x.q);
}

// The next suggestions: not yet asked, the visitor's most frequent kind of question first.
export function rankedSuggestions(art: Artwork, asked: string[], counts: Record<Theme, number>) {
  const qs = (PREPARED[art.id] ?? []).filter((x) => !asked.includes(x.q));
  const order = qs
    .map((x, i) => ({ x, i }))
    .sort((a, b) => counts[b.x.theme] - counts[a.x.theme] || a.i - b.i)
    .map(({ x }) => x.q);
  return order.slice(0, 3);
}

export function findPrepared(art: Artwork, text: string): PreparedQuestion | null {
  const qs = PREPARED[art.id] ?? [];
  const exact = qs.find((x) => x.q === text);
  if (exact) return exact;
  const t = text.toLowerCase();
  let best: { x: PreparedQuestion; score: number } | null = null;
  for (const x of qs) {
    const score = x.keywords.filter((k) => t.includes(k)).length;
    if (score > 0 && (!best || score > best.score)) best = { x, score };
  }
  return best?.x ?? null;
}

export function dominantTheme(counts: Record<Theme, number>): Theme | null {
  const entries = (Object.entries(counts) as [Theme, number][]).filter(([, n]) => n > 0);
  if (!entries.length) return null;
  return entries.sort((a, b) => b[1] - a[1])[0]![0];
}

// "Where next", by what the visitor has been curious about: how each work answers each interest.
const PITCH: Record<string, Record<Theme, string>> = {
  [TEMERAIRE.id]: {
    story:
      "a warship's last journey up the Thames, painted by Turner as a farewell to the age of sail",
    technique:
      "Turner's blazing sunset, built from thick warm paint against a pale, cool ghost of a ship",
    looking: "a small dark tug doing all the work, and a thin moon most people never notice",
  },
  [PEARL.id]: {
    story: "a famous face whose name nobody knows, and Vermeer probably never meant us to",
    technique: "a whole face built from one light falling out of the dark",
    looking: "a pearl that, up close, is little more than two touches of paint",
  },
  [JATTE.id]: {
    story: "a Paris Sunday turned strangely still and monumental",
    technique: "thousands of small dots of colour that blend as you step back",
    looking: "a crowded riverbank with a small monkey on a leash hidden in plain sight",
  },
};

export function nextRecommendation(current: Artwork, seen: string[], theme: Theme | null) {
  const next =
    DEMO_HANGINGS.find((h) => h.art.id !== current.id && !seen.includes(h.art.id)) ??
    DEMO_HANGINGS.find((h) => h.art.id !== current.id)!;
  const pitch = PITCH[next.art.id]![theme ?? "story"];
  const lead = theme
    ? {
        story: "You seem to enjoy the stories behind the pictures.",
        technique: "You've been asking how things are painted.",
        looking: "You've enjoyed finding details.",
      }[theme]
    : "When you're ready, there's more to see.";
  return {
    hanging: next,
    text: `${lead} ${next.art.title}, ${WHERE[next.wall]}, is a good next stop: ${pitch}. Walk over whenever you like.`,
  };
}
