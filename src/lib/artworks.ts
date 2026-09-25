import starryNight from "@/assets/art-starry-night.jpg";
import waterLilies from "@/assets/art-water-lilies.jpg";
import littleDancer from "@/assets/art-little-dancer.jpg";
import ginevra from "@/assets/art-ginevra.jpg";
import austin from "@/assets/art-austin.jpg";

export type Artwork = {
  id: string;
  title: string;
  artist: string;
  year: string;
  medium: string;
  image: string;
  description: string;
};

// Real artworks, grouped by museum where possible (MoMA x2, National Gallery of Art x2)
// so image/fact sourcing is simpler. Descriptions below are written in our own words based
// on public museum information — not copied from any museum's audio guide script. If you
// want the literal museum wording for the test, copy it yourselves from the source pages:
//   Starry Night:    https://www.moma.org/audio/playlist/3/4289
//   Water Lilies:    https://www.moma.org/collection (search "Water Lilies" Monet)
//   Little Dancer:   https://chiaro.ai/museums/national-gallery-of-art/
//   Ginevra de'Benci: https://chiaro.ai/museums/national-gallery-of-art/
//   Austin:          https://blantonmuseum.org (Ellsworth Kelly's "Austin")
//
// IMAGE LICENSING NOTE:
// - Starry Night, Water Lilies, Little Dancer, and Ginevra de' Benci are all public domain
//   (all four artists died more than 70+ years ago) — pull official open-access images from
//   MoMA / the National Gallery of Art or Wikimedia Commons and save them under the filenames below.
// - Austin (2015) is NOT public domain — Ellsworth Kelly died in 2015. Use your own photo if
//   someone visits, request a press image from the Blanton Museum, or swap this one out if you
//   can't clear rights before Sunday.
export const artworks: Artwork[] = [
  {
    id: "starry-night",
    title: "The Starry Night",
    artist: "Vincent van Gogh",
    year: "1889",
    medium: "Oil on canvas",
    image: starryNight,
    description:
      "Painted from memory during van Gogh's stay at the Saint-Rémy asylum, this view looks out from his room before sunrise, with the village added from imagination rather than direct observation. The swirling sky and radiant crescent moon are rendered in thick, energetic brushstrokes typical of his late style. It has been in MoMA's collection since 1941 and is one of the most recognized paintings in the world.",
  },
  {
    id: "water-lilies",
    title: "Water Lilies",
    artist: "Claude Monet",
    year: "1914–1926",
    medium: "Oil on canvas (triptych)",
    image: waterLilies,
    description:
      "Painted in the final decade of Monet's life at his garden in Giverny, this panoramic triptych removes any horizon or sky, immersing the viewer directly in the surface of the pond. Monet worked on the Water Lilies series obsessively as his eyesight declined from cataracts, producing looser, almost abstract brushwork in his later panels. MoMA's version is one of several large-scale Water Lilies works Monet created for public display, intended to surround the viewer rather than be viewed from a distance.",
  },
  {
    id: "little-dancer",
    title: "Little Dancer Aged Fourteen",
    artist: "Edgar Degas",
    year: "modeled c. 1878–1881, cast c. 1922",
    medium: "Bronze with cotton skirt and satin ribbon (original in wax)",
    image: littleDancer,
    description:
      "Degas modeled this dancer in wax and dressed her in a real fabric tutu and hair ribbon, breaking from the tradition of painted bronze sculpture. The model was Marie van Goethem, a young student at the Paris Opéra ballet school. Unlike most sculpture of the period, the piece was cast in bronze only after Degas's death, from the fragile wax original found in his studio.",
  },
  {
    id: "ginevra-de-benci",
    title: "Ginevra de' Benci",
    artist: "Leonardo da Vinci",
    year: "c. 1474–1478",
    medium: "Oil on panel",
    image: ginevra,
    description:
      "This portrait of a young Florentine noblewoman is the only painting by Leonardo da Vinci on public view in the Americas. The juniper bush behind her is a pun on her name (ginepro means juniper in Italian) and a traditional symbol of virtue. The panel has been cut down from its original size — early accounts describe Ginevra's hands, which are now missing from the composition.",
  },
  {
    id: "austin",
    title: "Austin",
    artist: "Ellsworth Kelly",
    year: "2015",
    medium: "Stone building with colored glass windows and a redwood totem",
    image: austin,
    description:
      "Kelly's only building, designed at the end of his life and completed after his death, combines his lifelong interest in geometric abstraction with the form of a small stone chapel. Colored glass panels cast shifting light across the interior through the day, and a redwood sculpture and black-and-white marble panels complete the space. Kelly intended it purely as a place for looking at light and color, with no religious content despite the chapel-like form.",
  },
];
