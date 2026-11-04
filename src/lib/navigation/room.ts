// The real room for position tracking: a floor plan in metres. Shared data only.
// Axes: x runs across the room (0 = left wall), y runs along it (0 = the start end), so a visitor
// on the start spot facing the far wall looks along +y. Bearings are clockwise from +y.
// The room the page starts with is in src/config/room.ts.
import { ROOM } from "../../config/room.ts";

export type Vec = { x: number; y: number };
export type RoomArtwork = { id: string; name: string; x: number; y: number; audio?: string };
export type RoomPlan = {
  width: number;
  length: number;
  start: Vec;
  viewingDistance: number; // metres from the wall where a visitor stands to look at a work
  artworks: RoomArtwork[];
};
// What a person writes: ids come from the names, viewingDistance defaults to 0.5.
export type RoomConfig = Omit<RoomPlan, "artworks" | "viewingDistance"> & {
  viewingDistance?: number;
  artworks: (Omit<RoomArtwork, "id"> & { id?: string })[];
};

// An example 3 x 5 m room (used by the tests). The start spot is in the middle of one short end;
// the side works hang far enough forward to be at least ~40° apart as seen from the start spot.
export const SAMPLE_ROOM: RoomPlan = {
  width: 3,
  length: 5,
  start: { x: 1.5, y: 0 },
  viewingDistance: 0.5,
  artworks: [
    { id: "girl-with-a-pearl-earring", name: "Girl with a Pearl Earring", x: 0, y: 1.75 },
    { id: "the-fighting-temeraire", name: "The Fighting Temeraire", x: 1.5, y: 5 },
    { id: "a-sunday-on-la-grande-jatte", name: "A Sunday on La Grande Jatte", x: 3, y: 1.75 },
  ],
};

const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

// A room plan from JSON (pasted or stored); throws with a readable message when it isn't one.
export function parseRoom(text: string): RoomPlan {
  const raw = JSON.parse(text) as Partial<RoomPlan>;
  if (!num(raw.width) || !num(raw.length) || raw.width <= 0 || raw.length <= 0)
    throw new Error("width and length must be positive numbers (metres)");
  if (!raw.start || !num(raw.start.x) || !num(raw.start.y))
    throw new Error("start needs x and y in metres");
  if (raw.viewingDistance !== undefined && (!num(raw.viewingDistance) || raw.viewingDistance < 0))
    throw new Error("viewingDistance must be a number of metres (0 or more)");
  if (!Array.isArray(raw.artworks) || !raw.artworks.length)
    throw new Error("artworks must be a non-empty list");
  const artworks = raw.artworks.map((a, i) => {
    if (!a || typeof a.name !== "string" || !num(a.x) || !num(a.y))
      throw new Error(`artwork ${i + 1} needs a name, x and y`);
    return {
      id: typeof a.id === "string" && a.id ? a.id : slug(a.name) || `artwork-${i + 1}`,
      name: a.name,
      x: a.x,
      y: a.y,
      ...(typeof a.audio === "string" && a.audio ? { audio: a.audio } : {}),
    };
  });
  return {
    width: raw.width,
    length: raw.length,
    start: { x: raw.start.x, y: raw.start.y },
    viewingDistance: raw.viewingDistance ?? 0.5,
    artworks,
  };
}

// "Girl with a Pearl Earring" -> "girl-with-a-pearl-earring"
export const slug = (name: string) =>
  name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

// The room from src/config/room.ts, checked like any other room plan.
export const DEFAULT_ROOM: RoomPlan = parseRoom(JSON.stringify(ROOM));

// Where a visitor stands to look at a work: viewingDistance out from the wall it hangs on (or,
// for a work standing inside the room, the work itself).
export function viewingSpot(room: RoomPlan, a: Vec): Vec {
  const d = room.viewingDistance;
  const near = 0.05;
  if (a.x <= near) return { x: a.x + d, y: a.y };
  if (a.x >= room.width - near) return { x: a.x - d, y: a.y };
  if (a.y >= room.length - near) return { x: a.x, y: a.y - d };
  if (a.y <= near) return { x: a.x, y: a.y + d };
  return { x: a.x, y: a.y };
}

// Direction from one point to another, in degrees clockwise from +y (0..360).
export function bearing(from: Vec, to: Vec): number {
  return ((((Math.atan2(to.x - from.x, to.y - from.y) * 180) / Math.PI) % 360) + 360) % 360;
}

export function distance(a: Vec, b: Vec): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

// The signed smallest difference between two directions, in degrees (-180..180).
export function angleDiff(a: number, b: number): number {
  return ((((a - b) % 360) + 540) % 360) - 180;
}
