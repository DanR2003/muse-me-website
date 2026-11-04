// The real room as the AI guide sees it: the guide was built for the 3D gallery, where each work
// hangs on the left, centre or right wall as seen from the entrance. Here "the entrance" is the
// start spot facing the far wall, and each artwork in the room plan is matched to the guide's
// artwork with the same id (its title, description and research).
import type { Artwork } from "../artworks.ts";
import type { Hanging, Wall } from "../museum.ts";
import type { RoomPlan } from "./room.ts";

export function roomHangings(
  room: RoomPlan,
  catalogue: Artwork[],
): { hangings: Hanging[]; unknown: string[] } {
  const known = room.artworks.filter((a) => catalogue.some((c) => c.id === a.id));
  const unknown = room.artworks.filter((a) => !known.includes(a)).map((a) => a.name);
  // Three works (like the gallery): left to right as seen from the start spot. Otherwise by how
  // far each is to the side of the start spot.
  const byX = [...known].sort((a, b) => a.x - b.x);
  const wall = (a: (typeof known)[number]): Wall => {
    if (byX.length === 3) return (["left", "center", "right"] as const)[byX.indexOf(a)]!;
    const dx = a.x - room.start.x;
    return Math.abs(dx) < room.width * 0.15 ? "center" : dx < 0 ? "left" : "right";
  };
  return {
    hangings: known.map((a) => ({ wall: wall(a), art: catalogue.find((c) => c.id === a.id)! })),
    unknown,
  };
}
