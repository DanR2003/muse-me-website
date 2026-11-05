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

export const ROOM: RoomConfig = {
  width: 4.8,
  length: 6,
  start: { x: 2.4, y: 0 },
  viewingDistance: 0,
  artworks: [
    { name: "Girl with a Pearl Earring", x: 1.45, y: 3.8 },
    { name: "The Fighting Temeraire", x: 2.4, y: 5.6 },
    { name: "A Sunday on La Grande Jatte", x: 4.3, y: 3.4 },
  ],
};

// How the tour's screens name the room ("You are in Room 3 · Dutch Golden Age").
export const ROOM_LABEL = { number: 3, name: "Dutch Golden Age", period: "17th Century" };
