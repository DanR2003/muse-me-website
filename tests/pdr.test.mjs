import test from "node:test";
import assert from "node:assert/strict";
import {
  DeadReckoning,
  DEFAULT_SETTINGS,
  HeadingFilter,
  StepDetector,
} from "../src/lib/navigation/pdr.ts";
import {
  angleDiff,
  bearing,
  SAMPLE_ROOM as DEFAULT_ROOM,
  parseRoom,
} from "../src/lib/navigation/room.ts";
import { MotionReader } from "../src/lib/navigation/sensors.ts";

// Acceleration (without gravity) at 60 Hz: walking is a ~2 Hz bounce, plus hand jitter.
function signal(seconds, { stepsPerSecond = 2, amplitude = 2.5, jitter = 0.3, start = 0 } = {}) {
  const samples = [];
  let seed = 7;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2 * jitter;
  for (let i = 0; i < seconds * 60; i++) {
    const t = start + (i * 1000) / 60;
    const bounce = amplitude * Math.max(0, Math.sin((2 * Math.PI * stepsPerSecond * t) / 1000));
    samples.push([t, Math.abs(bounce + noise())]);
  }
  return samples;
}

test("steps are counted from the walking bounce, and standing still counts none", () => {
  const walk = new StepDetector(DEFAULT_SETTINGS);
  const steps = signal(5).filter(([t, a]) => walk.push(t, a)).length;
  assert.ok(steps >= 9 && steps <= 11, `5 s at 2 steps/s gave ${steps}`);

  const still = new StepDetector(DEFAULT_SETTINGS);
  assert.equal(signal(5, { amplitude: 0 }).filter(([t, a]) => still.push(t, a)).length, 0);

  // Shaking far faster than walking is limited by the minimum time between steps.
  const shake = new StepDetector(DEFAULT_SETTINGS);
  const shaken = signal(3, { stepsPerSecond: 8, amplitude: 4 }).filter(([t, a]) =>
    shake.push(t, a),
  );
  assert.ok(shaken.length <= 3 * (1000 / DEFAULT_SETTINGS.minStepInterval) + 1);
});

test("bumps while turning the phone are not counted as steps", () => {
  const t = new DeadReckoning(DEFAULT_ROOM);
  t.start(0);
  // Turning on the spot at 150Â°/s for 1 s, with jolts as large as steps.
  for (const [ms, a] of signal(1, { start: 0 })) t.motion(ms, a, 150);
  assert.equal(t.steps, 0);
  assert.ok(t.ignoredSteps >= 1, "the bumps are counted as ignored");
  assert.deepEqual(t.position, DEFAULT_ROOM.start);
  // Right after the turn (within turnHold) bumps are still ignored; then walking counts again.
  for (const [ms, a] of signal(3, { start: 1000 })) t.motion(ms, a, 20);
  assert.ok(t.steps >= 4 && t.steps <= 6, `3 s of walking after the turn gave ${t.steps}`);
});

test("only the up-and-down part of the movement counts: a sideways swing is not a step", () => {
  const reader = new MotionReader();
  const g = { x: 0, y: 9.81, z: 0 }; // phone upright: gravity along its y axis
  const plus = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
  const sideways = { x: 3, y: 0, z: 2 };
  const bounce = { x: 0, y: 2.5, z: 0 };
  assert.ok(reader.read(0, sideways, plus(g, sideways)).vertical < 1e-9);
  assert.ok(Math.abs(reader.read(16, bounce, plus(g, bounce)).vertical - 2.5) < 1e-9);
  // Phones that only report the total: gravity is learned from the average.
  const totalOnly = new MotionReader();
  for (let ms = 0; ms < 3000; ms += 16) totalOnly.read(ms, null, g);
  const swing = totalOnly.read(3016, null, plus(g, sideways));
  assert.ok(swing.vertical < 0.3, `sideways swing read as ${swing.vertical}`);
  assert.equal(
    Math.round(
      reader.read(32, bounce, plus(g, bounce), { alpha: 120, beta: 0, gamma: 50 }).turnRate,
    ),
    130,
  );
});

test("the heading filter averages directions across north and settles over time", () => {
  const f = new HeadingFilter(DEFAULT_SETTINGS);
  for (let t = 0; t < 3000; t += 50) f.push(t, t % 100 ? 358 : 2);
  assert.ok(Math.abs(angleDiff(f.value, 0)) < 3, `got ${f.value}`);
  f.push(3050, 90); // one sudden reading barely moves it
  assert.ok(Math.abs(angleDiff(f.value, 0)) < 10);
  for (let t = 3100; t < 8000; t += 50) f.push(t, 90);
  assert.ok(Math.abs(angleDiff(f.value, 90)) < 2);
});

test("the position stays on the start spot until the first step, then follows the steps", () => {
  const t = new DeadReckoning(DEFAULT_ROOM);
  // Facing the far wall on the start spot: the compass reads 200Â°, which becomes "forward".
  for (let ms = 0; ms < 2000; ms += 50) t.compass(ms, 200);
  t.start();
  assert.equal(t.state(2000), "waiting");
  for (const [ms, a] of signal(2, { amplitude: 0, start: 2000 })) t.motion(ms, a);
  assert.deepEqual(t.position, DEFAULT_ROOM.start, "standing still never moves the position");

  // Four steps forward (compass 200Â°): 2.8 m towards the far wall.
  for (let i = 0; i < 4; i++) t.step(4000 + i * 500);
  assert.equal(t.steps, 4);
  assert.ok(Math.abs(t.position.x - 1.5) < 1e-9 && Math.abs(t.position.y - 2.8) < 1e-9);
  assert.equal(t.state(5600), "walking");
  assert.equal(t.state(7000), "standing");

  // Turn right (compass 290Â° = +90Â° in the room) and walk 2 steps: x grows by 1.4 m.
  for (let ms = 7000; ms < 12000; ms += 50) t.compass(ms, 290);
  t.step(12000);
  t.step(12500);
  assert.ok(Math.abs(t.position.x - 2.9) < 0.01, `x ${t.position.x}`);
  assert.equal(t.path.length, 7);

  // Back on the start spot, waiting again.
  t.start();
  assert.deepEqual(t.position, DEFAULT_ROOM.start);
  assert.equal(t.steps, 0);
});

test("artwork directions are relative to the walking direction", () => {
  const t = new DeadReckoning(DEFAULT_ROOM);
  t.start(0);
  for (let ms = 0; ms < 3000; ms += 50) t.compass(ms, 0);
  const byId = Object.fromEntries(t.targets().map((a) => [a.id, a]));
  assert.ok(Math.abs(byId["the-fighting-temeraire"].off) < 1, "the far wall is straight ahead");
  assert.ok(Math.abs(byId["the-fighting-temeraire"].distance - 5) < 1e-9);
  assert.ok(byId["girl-with-a-pearl-earring"].off < -40, "the left work is to the left");
  assert.ok(byId["a-sunday-on-la-grande-jatte"].off > 40, "the right work is to the right");
});

test("the default room is 3 x 5 m with works at least 40Â° apart from the start spot", () => {
  assert.equal(DEFAULT_ROOM.width, 3);
  assert.equal(DEFAULT_ROOM.length, 5);
  const b = DEFAULT_ROOM.artworks
    .map((a) => bearing(DEFAULT_ROOM.start, a))
    .sort((x, y) => angleDiff(x, y));
  for (let i = 1; i < b.length; i++) assert.ok(Math.abs(angleDiff(b[i], b[i - 1])) >= 40);
});

test("room plans are validated when loaded from JSON", () => {
  assert.deepEqual(parseRoom(JSON.stringify(DEFAULT_ROOM)), DEFAULT_ROOM);
  assert.throws(() => parseRoom('{"width": 3, "length": 5}'), /start/);
  assert.throws(
    () => parseRoom('{"width": 3, "length": 5, "start": {"x": 1, "y": 0}, "artworks": [{"x": 1}]}'),
    /artwork 1/,
  );
  const r = parseRoom(
    '{"width": 4, "length": 6, "start": {"x": 2, "y": 0}, "artworks": [{"name": "A", "x": 0, "y": 3, "audio": "/a.mp3"}]}',
  );
  assert.deepEqual(r.artworks[0], { id: "a", name: "A", x: 0, y: 3, audio: "/a.mp3" });
});
