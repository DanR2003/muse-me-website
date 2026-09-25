import pears from "@/assets/art-pears.jpg";
import modern from "@/assets/art-modern.jpg";
import river from "@/assets/art-river.jpg";

export type Artwork = {
  id: string;
  title: string;
  artist: string;
  year: string;
  medium: string;
  image: string;
  description: string;
};

// Placeholder collection — replace with the real artworks and generic descriptions.
export const artworks: Artwork[] = [
  {
    id: "pears",
    title: "Pears in Morning Light",
    artist: "Élise Marchand",
    year: "1908",
    medium: "Oil on canvas",
    image: pears,
    description:
      "A still life of three pears, a porcelain bowl and a glass of white wine on a wooden table. Painted in the artist's Paris studio at dawn, it shows her late impressionist handling: thick, visible brushwork and warm light falling from the left. Marchand was one of few women exhibiting at the Salon d'Automne at the time.",
  },
  {
    id: "modern",
    title: "Composition in Three Suns",
    artist: "Karl Wendt",
    year: "1957",
    medium: "Oil on board",
    image: modern,
    description:
      "An abstract work of flat colour fields in red-orange, ochre and ultramarine divided by a cream band. Wendt belonged to the post-war abstraction movement that rejected figurative painting after 1945. The half-circles have been read as suns rising and setting, a reference to reconstruction and renewal.",
  },
  {
    id: "river",
    title: "River at Dusk",
    artist: "Johann Albrecht Weiss",
    year: "1864",
    medium: "Oil on canvas",
    image: river,
    description:
      "A Romantic landscape of a wide river at sunset with a ruined castle on a cliff and a small village church in the distance. A lone rowing boat rests on the shore. Weiss painted along the Rhine and was influenced by Caspar David Friedrich; the ruin symbolises the passing of time and nature outlasting human works.",
  },
];
