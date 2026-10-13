import { artworks as activeArtworks, archivedArtworks, type Artwork } from "@/lib/artworks";

// The room's works may come from either collection.
const artworks = [...activeArtworks, ...archivedArtworks];

// The three works hanging in the room. Every visitor sees the same three; only the walls change.
const ROOM_ARTWORK_IDS = ["girl-with-a-pearl-earring", "the-fighting-temeraire", "a-sunday-on-la-grande-jatte"];

export type Wall = "left" | "center" | "right";
export const WALLS: Wall[] = ["left", "center", "right"];

export type Hanging = { wall: Wall; art: Artwork };

function shuffle<T>(a: T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j]!, b[i]!];
  }
  return b;
}

// A new random arrangement of the three works on the three walls.
export function hangRoom(): Hanging[] {
  const works = shuffle(ROOM_ARTWORK_IDS.map((id) => artworks.find((a) => a.id === id)!));
  return WALLS.map((wall, i) => ({ wall, art: works[i]! }));
}
