import test from "node:test";
import assert from "node:assert/strict";
import { DeadReckoning } from "../src/lib/navigation/pdr.ts";
import { Tour } from "../src/lib/navigation/tour.ts";
import { DEFAULT_ROOM } from "../src/lib/navigation/room.ts";
import { roomHangings } from "../src/lib/navigation/guide-room.ts";

test("the room's artworks become the guide's left, centre and right works", () => {
  const art = (id) => ({
    id,
    title: id,
    artist: "",
    year: "",
    medium: "",
    image: "",
    description: "",
  });
  const catalogue = [
    art("girl-with-a-pearl-earring"),
    art("the-fighting-temeraire"),
    art("a-sunday-on-la-grande-jatte"),
  ];
  const { hangings, unknown } = roomHangings(DEFAULT_ROOM, catalogue);
  assert.deepEqual(Object.fromEntries(hangings.map((h) => [h.art.id, h.wall])), {
    "girl-with-a-pearl-earring": "left",
    "the-fighting-temeraire": "center",
    "a-sunday-on-la-grande-jatte": "right",
  });
  assert.deepEqual(unknown, []);
  const extra = {
    ...DEFAULT_ROOM,
    artworks: [...DEFAULT_ROOM.artworks, { id: "x", name: "My poster", x: 1, y: 1 }],
  };
  assert.deepEqual(roomHangings(extra, catalogue).unknown, ["My poster"]);
});

test("the room in src/config/room.ts loads, with ids made from the names", () => {
  assert.ok(DEFAULT_ROOM.width > 0 && DEFAULT_ROOM.length > 0);
  for (const a of DEFAULT_ROOM.artworks) {
    assert.match(a.id, /^[a-z0-9-]+$/);
    assert.ok(a.x >= 0 && a.x <= DEFAULT_ROOM.width && a.y >= 0 && a.y <= DEFAULT_ROOM.length);
  }
  assert.ok(DEFAULT_ROOM.artworks.some((a) => a.id === "girl-with-a-pearl-earring"));
});

// The measured 6 m room; viewingDistance 0, so each artwork's spot is the artwork itself.
const ROOM = {
  width: 4.8,
  length: 6,
  start: { x: 2.4, y: 0 },
  viewingDistance: 0,
  artworks: [
    { id: "girl", name: "Girl", x: 1.45, y: 3.8 },
    { id: "temeraire", name: "Temeraire", x: 2.4, y: 5.6 },
    { id: "jatte", name: "Jatte", x: 4.3, y: 3.4 },
  ],
};

function setup() {
  const tracker = new DeadReckoning(ROOM);
  tracker.start(0);
  return { tracker, tour: new Tour(ROOM) };
}
// Put the estimate somewhere; `walking` = a step was just taken.
function at(tracker, time, x, y, walking) {
  tracker.position = { x, y };
  if (walking) tracker.lastStepAt = time;
}
const types = (events) => events.map((e) => `${e.type}:${e.id}`);

test("the guide's target is the first artwork not visited yet", () => {
  const { tracker, tour } = setup();
  assert.equal(tour.target.id, "girl");
  tour.imHere(0, tracker, "girl");
  assert.equal(tour.target.id, "temeraire");
  tour.imHere(0, tracker, "temeraire");
  tour.imHere(0, tracker, "jatte");
  assert.equal(tour.target, null);
});

test("standing still near an artwork for a second counts as arrived and snaps the position", () => {
  const { tracker, tour } = setup();
  at(tracker, 0, 1.6, 2.8, true);
  assert.deepEqual(tour.update(0, tracker), []);
  at(tracker, 500, 1.7, 3.4, true); // 0.47 m away, still walking
  assert.deepEqual(tour.update(500, tracker), []);
  // Stopped (no step for longer than walkingTimeout): the second starts.
  let events = [];
  for (let t = 1600; t <= 2700; t += 100) events.push(...tour.update(t, tracker));
  assert.deepEqual(types(events), ["arrived:girl"]);
  assert.ok(Math.abs(events[0].offBy - 0.47) < 0.01);
  assert.deepEqual(tracker.position, { x: 1.45, y: 3.8 }, "snapped onto the artwork");
  assert.equal(tour.status.kind, "arrived");
  assert.ok(tour.visited.has("girl"));
});

test("walking past an artwork without stopping doesn't count", () => {
  const { tracker, tour } = setup();
  const events = [];
  for (let i = 0; i <= 10; i++) {
    const t = i * 500;
    at(tracker, t, 1.45 + 0.3, 2.6 + i * 0.3, true); // passes 0.3 m from Girl
    events.push(...tour.update(t, tracker));
  }
  assert.deepEqual(events, []);
  assert.equal(tour.status.kind, "free");
});

test("a wobbling estimate at the edge of the zone doesn't flicker", () => {
  const { tracker, tour } = setup();
  tour.imHere(0, tracker, "jatte");
  // The estimate wobbles between 0.7 and 1.0 m from the artwork: inside arriveExit (1.1).
  const events = [];
  for (let i = 1; i <= 20; i++) {
    at(tracker, i * 200, 4.3 - (i % 2 ? 0.7 : 1.0), 3.4, true);
    events.push(...tour.update(i * 200, tracker));
  }
  assert.deepEqual(events, []);
  assert.equal(tour.status.kind, "arrived");
});

test("walking away from an artwork ends 'arrived'", () => {
  const { tracker, tour } = setup();
  tour.imHere(0, tracker, "jatte");
  at(tracker, 100, 4.3, 2.2, true); // 1.2 m away
  assert.deepEqual(types(tour.update(100, tracker)), ["left:jatte"]);
  assert.equal(tour.status.kind, "free");
  assert.equal(tour.target.id, "girl", "the guide moves on");
});

test("'I'm here' on the start spot or an artwork corrects the position", () => {
  const { tracker, tour } = setup();
  at(tracker, 0, 3, 2, true);
  const e = tour.imHere(100, tracker, "girl");
  assert.equal(e.manual, true);
  assert.ok(Math.abs(e.offBy - Math.hypot(1.55, 1.8)) < 1e-9);
  assert.deepEqual(tracker.position, { x: 1.45, y: 3.8 });
  assert.deepEqual(tour.status, { kind: "arrived", id: "girl" });

  at(tracker, 200, 2.0, 0.5, true);
  const s = tour.imHere(300, tracker, "start");
  assert.equal(s.type, "at_start");
  assert.deepEqual(tracker.position, ROOM.start);
  assert.equal(tour.status.kind, "free");
  assert.ok(tour.visited.has("girl"), "the tour goes on");
  assert.equal(tour.history.length, 2);
});

test("the distance and direction to the target come from the estimated position", () => {
  const { tracker, tour } = setup();
  for (let ms = 0; ms < 3000; ms += 50) tracker.compass(ms, 0);
  const to = tour.toward(tracker, ROOM.artworks[1]);
  assert.ok(Math.abs(to.distance - 5.6) < 1e-9);
  assert.ok(Math.abs(to.off) < 1);
  assert.ok(tour.toward(tracker, ROOM.artworks[0]).off < -10, "Girl is to the left");
});
