// The real room for position tracking: a floor plan in metres. Shared data only.
// Axes: x runs across the room (0 = left wall), y runs along it (0 = the start end), so a visitor
// on the start spot facing the far wall looks along +y. Bearings are clockwise from +y.

export type Vec = { x: number; y: number };
export type RoomArtwork = { id: string; name: string; x: number; y: number; audio?: string };
export type RoomPlan = { width: number; length: number; start: Vec; artworks: RoomArtwork[] };

// A 3 x 5 m room. The start spot is in the middle of one short end; the side works hang far
// enough forward to be at least ~40° apart as seen from the start spot.
export const DEFAULT_ROOM: RoomPlan = {
  width: 3,
  length: 5,
  start: { x: 1.5, y: 0 },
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
  if (!Array.isArray(raw.artworks) || !raw.artworks.length)
    throw new Error("artworks must be a non-empty list");
  const artworks = raw.artworks.map((a, i) => {
    if (!a || typeof a.name !== "string" || !num(a.x) || !num(a.y))
      throw new Error(`artwork ${i + 1} needs a name, x and y`);
    return {
      id: typeof a.id === "string" && a.id ? a.id : `artwork-${i + 1}`,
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
    artworks,
  };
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
