import test from "node:test";
import assert from "node:assert/strict";
import { quizRequests, QUIZ_QUESTIONS } from "../src/lib/visitor-preferences.ts";
import { getProfile, resetProfile, seedProfile } from "../src/lib/visitor-profile.server.ts";
import { monitorProfile } from "../src/lib/monitor-timeline.ts";
process.env.NODE_ENV = "test";

const trace = (visitId) => ({ visitId, traceId: "t" });
const answer = (questionId, optionIndex) => ({
  questionId,
  optionIndex,
  optionLabel: QUIZ_QUESTIONS.find((q) => q.id === questionId).options[optionIndex],
});

test("the quiz answers become the visitor profile's standing requests", () => {
  const requests = quizRequests([
    answer("audience", 0),
    answer("detail", 0),
    answer("duration", 3), // "I'll decide as I go": nothing to ask of the guide
    answer("voice", 1),
  ]);
  assert.deepEqual(
    requests.map((r) => r.topic),
    ["talk to a child aged 6 to 9", "just the highlights", "a calm and clear tone"],
  );
  assert.equal(requests[0].evidence, "Who is listening? A child, 6 to 9 (quiz)");
  assert.match(requests[0].explore, /simple words/i);
  assert.deepEqual(quizRequests([answer("voice", 3)]), [], "no preference adds nothing");
});

test("seeding adds the quiz to the new visit's profile on the server, next to what was learned", async () => {
  await resetProfile(trace("visit-quiz"));
  const requests = quizRequests([answer("audience", 1), answer("detail", 2)]);
  const seeded = await seedProfile(trace("visit-quiz"), { requests }, "onboarding quiz");
  assert.deepEqual(
    seeded.requests.map((r) => r.topic),
    ["talk to a teenager", "the full story"],
  );
  assert.ok(seeded.updatedAt);
  // Seeding twice (e.g. a retry) doesn't duplicate entries.
  await seedProfile(trace("visit-quiz"), { requests }, "onboarding quiz");
  assert.equal((await getProfile(trace("visit-quiz").visitId)).requests.length, 2);
  // Malformed seeds are dropped, not stored.
  const bad = await seedProfile(
    trace("visit-quiz"),
    { requests: [{ nope: 1 }], interests: "x" },
    "x",
  );
  assert.equal(bad.requests.length, 2);
  assert.equal(bad.interests.length, 0);
});

test("the monitor shows a seeded profile", () => {
  const profile = {
    interests: [],
    requests: [{ topic: "just the highlights", evidence: "How much detail? (quiz)", explore: "" }],
    avoid: [],
    updatedAt: "2026-11-05T10:00:00.000Z",
  };
  const events = [
    {
      visitId: "v",
      actor: "profile",
      kind: "reset",
      time: "1",
      data: { profile: { ...profile, requests: [] } },
    },
    {
      visitId: "v",
      actor: "profile",
      kind: "seeded",
      time: "2",
      data: { source: "onboarding quiz", profile },
    },
  ];
  const shown = monitorProfile(events, "v");
  assert.deepEqual(
    shown.requests.map((r) => r.topic),
    ["just the highlights"],
  );
  assert.equal(shown.lastStatement, "(onboarding quiz)");
});
