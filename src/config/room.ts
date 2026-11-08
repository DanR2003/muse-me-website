// THE ROOM FOR REAL-LIFE NAVIGATION — edit this file to change the room the page starts with.
//
// All numbers are metres. Picture the room from above, standing on the start spot and looking at
// the far wall:
//
//                 far wall  (y = length)
//          ┌──────────────────────────────┐
//          │                              │
//   left   │                              │   right
//   wall   │                              │   wall
//  (x = 0) │                              │  (x = width)
//          │                              │
//          └──────────────✕───────────────┘
//            start wall (y = 0), ✕ = start spot
//
//   x = how far from the LEFT wall
//   y = how far from the START wall (the wall behind you at the start)
//
// An artwork's x/y is where you stand to look at it when viewingDistance is 0. If you'd rather
// enter where it hangs on the wall, set viewingDistance to how far from the wall visitors stand.
//
// The page can also edit the room (under "Measure the room"). A room saved there stays in that
// browser and wins over this file, until you tap "Use the room from the config file".

import type { RoomConfig } from "../lib/navigation/room.ts";

export type RoomDefinition = {
  room: RoomConfig;
  label: { number: number; name: string; period: string };
};

export const GALLERY_ROOMS: RoomDefinition[] = [
  {
    label: { number: 1, name: "Impressionism & Light", period: "Late 19th Century" },
    room: {
      width: 4.8,
      length: 6,
      start: { x: 2.4, y: 0 },
      viewingDistance: 0,
      artworks: [
        { name: "The Starry Night", x: 1.45, y: 3.8 },
        { name: "Water Lilies", x: 2.4, y: 5.6 },
        { name: "Little Dancer Aged Fourteen", x: 4.3, y: 3.4 },
      ],
    },
  },
  {
    label: { number: 2, name: "Modern & Avant-Garde", period: "20th Century" },
    room: {
      width: 4.8,
      length: 6,
      start: { x: 2.4, y: 0 },
      viewingDistance: 0,
      artworks: [
        { name: "Guernica", x: 1.45, y: 3.8 },
        { name: "The Son of Man", x: 2.4, y: 5.6 },
        { name: "Austin", x: 4.3, y: 3.4 },
      ],
    },
  },
  {
    label: { number: 3, name: "Dutch Golden Age", period: "17th Century" },
    room: {
      width: 4.8,
      length: 6,
      start: { x: 2.4, y: 0 },
      viewingDistance: 0,
      artworks: [
        { name: "Girl with a Pearl Earring", x: 1.45, y: 3.8 },
        { name: "The Fighting Temeraire", x: 2.4, y: 5.6 },
        { name: "A Sunday on La Grande Jatte", x: 4.3, y: 3.4 },
      ],
    },
  },
  {
    label: { number: 4, name: "Portraits & Intimate Scenes", period: "15th–19th Century" },
    room: {
      width: 4.8,
      length: 6,
      start: { x: 2.4, y: 0 },
      viewingDistance: 0,
      artworks: [
        { name: "Ginevra de' Benci", x: 1.45, y: 3.8 },
        { name: "The Child's Bath", x: 2.4, y: 5.6 },
        { name: "Two Sisters (On the Terrace)", x: 4.3, y: 3.4 },
      ],
    },
  },
];

export const ROOM: RoomConfig = GALLERY_ROOMS[2]!.room;

// How the tour's screens name the room ("You are in Room 3 · Dutch Golden Age").
export const ROOM_LABEL = GALLERY_ROOMS[2]!.label;
