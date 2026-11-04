import test from "node:test";
import assert from "node:assert/strict";
import { DeadReckoning, DEFAULT_SETTINGS } from "../src/lib/navigation/pdr.ts";
import { CalibrationRecorder } from "../src/lib/navigation/calibration.ts";
import { SAMPLE_ROOM as DEFAULT_ROOM, parseRoom, viewingSpot } from "../src/lib/navigation/room.ts";

// n simulated steps in a room direction (degrees from forward); the compass reads that direction.
function walk(tracker, recorder, clock, direction, n) {
  for (let i = 0; i < 40; i++) tracker.compass((clock.t += 50), (direction + 360) % 360);
  for (let i = 0; i < n; i++) {
    tracker.step((clock.t += 550));
    recorder.step(clock.t, tracker);
  }
}
const near = (a, b, tolerance = 0.05) =>
  assert.ok(Math.abs(a - b) <= tolerance, `${a} is not within ${tolerance} of ${b}`);

test("each artwork's viewing spot is in front of its wall", () => {
  const [girl, temeraire, jatte] = DEFAULT_ROOM.artworks;
  assert.deepEqual(viewingSpot(DEFAULT_ROOM, girl), { x: 0.5, y: 1.75 });
  assert.deepEqual(viewingSpot(DEFAULT_ROOM, temeraire), { x: 1.5, y: 4.5 });
  assert.deepEqual(viewingSpot(DEFAULT_ROOM, jatte), { x: 2.5, y: 1.75 });
  // Older saved rooms without a viewing distance still load.
  const { viewingDistance, ...old } = DEFAULT_ROOM;
  assert.equal(parseRoom(JSON.stringify(old)).viewingDistance, viewingDistance);
});

test("a calibration walk measures where each work is, from the start spot and back", () => {
  const room = DEFAULT_ROOM;
  const [girl, temeraire, jatte] = room.artworks;
  const tracker = new DeadReckoning(room, DEFAULT_SETTINGS);
  const recorder = new CalibrationRecorder();
  const clock = { t: 0 };
  tracker.start(0);
  recorder.begin(clock.t, room);
  assert.equal(recorder.phase, "outward");

  // Centre: 6 steps straight ahead (4.2 m), then back with a slight drift.
  walk(tracker, recorder, clock, 0, 6);
  const centre = recorder.arrive((clock.t += 500), temeraire, tracker);
  near(centre.end.x, 0);
  near(centre.end.y, 4.2);
  assert.equal(centre.directionDeg, 0);
  assert.equal(centre.straightness, 1);
  assert.equal(recorder.phase, "returning");
  assert.equal(recorder.arrive(clock.t, girl, tracker), null, "no second work before going back");
  walk(tracker, recorder, clock, 175, 6);
  recorder.backAtStart((clock.t += 500), tracker);
  assert.ok(centre.return.closureErrorM > 0.2, "the drift on the way back is recorded");
  assert.equal(centre.return.steps, 6);
  assert.deepEqual(tracker.position, room.start, "back on the start spot");
  near(tracker.heading, 175, 0.1); // forward from the beginning is kept, not re-taken

  // Left: 4 steps at -40Â°. Right: 4 steps at +40Â°.
  walk(tracker, recorder, clock, -40, 4);
  const left = recorder.arrive((clock.t += 500), girl, tracker);
  near(left.directionDeg, -40, 0.5);
  near(left.distanceM, 2.8);
  walk(tracker, recorder, clock, 140, 4);
  recorder.backAtStart((clock.t += 500), tracker);
  walk(tracker, recorder, clock, 40, 4);
  recorder.arrive((clock.t += 500), jatte, tracker);

  const measured = Object.fromEntries(recorder.measured().map((w) => [w.id, w]));
  near(measured[girl.id].x, -1.8);
  near(measured[jatte.id].x, 1.8);
  near(measured[temeraire.id].y, 4.2);

  // The measured room puts the start spot in the middle of the near end.
  const plan = recorder.measuredRoom(room);
  assert.equal(plan.start.x, plan.width / 2);
  assert.equal(plan.viewingDistance, 0);
  near(plan.artworks.find((a) => a.id === temeraire.id).x, plan.start.x);
  near(plan.artworks.find((a) => a.id === temeraire.id).y, 4.2);
  assert.ok(plan.width >= 2 * 1.8 && plan.length >= 4.2);
  assert.deepEqual(parseRoom(JSON.stringify(plan)), plan, "it loads as a room plan");

  const report = recorder.report(room, DEFAULT_SETTINGS, { sensors: "simulator" });
  assert.equal(report.kind, "musi-navigation-room-calibration");
  assert.equal(report.summary.legs, 3);
  assert.equal(report.summary.artworks.length, 3);
  assert.equal(report.summary.stepLengthUsedM, 0.7);
  assert.ok(report.summary.meanReturnErrorM > 0);
  assert.equal(report.legs[0].stepTrace[0].peak, null, "the first step has no previous peak");
  assert.ok(JSON.stringify(report).length < 30000, "the file stays small");
});

test("a work measured twice is averaged; nothing is recorded before tracking starts", () => {
  const room = DEFAULT_ROOM;
  const art = room.artworks[1];
  const tracker = new DeadReckoning(room);
  const recorder = new CalibrationRecorder();
  assert.equal(recorder.arrive(0, art, tracker), null);
  const clock = { t: 0 };
  tracker.start(0);
  recorder.begin(0, room);
  walk(tracker, recorder, clock, 0, 6);
  recorder.arrive((clock.t += 500), art, tracker);
  walk(tracker, recorder, clock, 180, 6);
  recorder.backAtStart((clock.t += 500), tracker);
  walk(tracker, recorder, clock, 0, 8);
  recorder.arrive((clock.t += 500), art, tracker);
  const [m] = recorder.measured();
  assert.equal(m.legs, 2);
  near(m.y, (4.2 + 5.6) / 2);
  assert.equal(m.steps, 7);
});
