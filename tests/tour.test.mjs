import test from "node:test";
import assert from "node:assert/strict";
import { DeadReckoning } from "../src/lib/navigation/pdr.ts";
import { Tour } from "../src/lib/navigation/tour.ts";
import { DEFAULT_ROOM } from "../src/lib/navigation/room.ts";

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
  assert.deepEqual(types(tour.update(0, tracker)), ["approaching:girl"]);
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

test("walking past an artwork without stopping is only approaching", () => {
  const { tracker, tour } = setup();
  const events = [];
  for (let i = 0; i <= 10; i++) {
    const t = i * 500;
    at(tracker, t, 1.45 + 0.3, 2.6 + i * 0.3, true); // passes 0.3 m from Girl
    events.push(...tour.update(t, tracker));
  }
  assert.ok(types(events).includes("approaching:girl"));
  assert.ok(!events.some((e) => e.type === "arrived"));
});

test("a wobbling estimate at the edge of a zone doesn't flicker", () => {
  const { tracker, tour } = setup();
  tour.imHere(0, tracker, "jatte");
  // The estimate wobbles between 0.6 and 0.8 m from the artwork: inside arriveExit (0.9).
  const events = [];
  for (let i = 1; i <= 20; i++) {
    at(tracker, i * 200, 4.3 - (i % 2 ? 0.6 : 0.8), 3.4, true);
    events.push(...tour.update(i * 200, tracker));
  }
  assert.deepEqual(events, []);
  assert.equal(tour.status.kind, "arrived");
  // Approaching: wobbling around 1.2 m (the entry radius) but within 1.5 m (the exit).
  const { tracker: t2, tour: tour2 } = setup();
  const ev2 = [];
  for (let i = 0; i < 20; i++) {
    at(t2, i * 200, 4.3, 3.4 - (i % 2 ? 1.1 : 1.35), true);
    ev2.push(...tour2.update(i * 200, t2));
  }
  assert.deepEqual(types(ev2), ["approaching:jatte"]);
});

test("walking away ends arrived, then approaching", () => {
  const { tracker, tour } = setup();
  tour.imHere(0, tracker, "jatte");
  at(tracker, 100, 4.3, 2.4, true); // 1.0 m away
  assert.deepEqual(types(tour.update(100, tracker)), ["left:jatte"]);
  assert.deepEqual(tour.status, { kind: "approaching", id: "jatte" });
  at(tracker, 600, 4.3, 1.7, true); // 1.7 m away
  assert.deepEqual(types(tour.update(600, tracker)), ["left:jatte"]);
  assert.equal(tour.status.kind, "free");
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
