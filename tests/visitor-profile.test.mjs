import test from "node:test";
import assert from "node:assert/strict";
import { emptyProfile, profileText, sanitizeProfile } from "../src/lib/visitor-profile.ts";
import { getProfile, learnFromStatement, resetProfile } from "../src/lib/visitor-profile.server.ts";
import { systemPrompt } from "../src/lib/guide-prompts.ts";
import { GuideMemory } from "../src/lib/guide-memory.ts";
import { ContextLoop } from "../src/lib/context-loop.ts";
import { monitorProfile } from "../src/lib/monitor-timeline.ts";
import { prepareContext } from "../src/lib/context-research.server.ts";
import { formatCueCards, interestFit } from "../src/lib/guide-context.ts";
process.env.NODE_ENV = "test";

const art = {
  title: "The Fighting Temeraire",
  artist: "J. M. W. Turner",
  year: "1839",
  description: "A ship.",
};
const drama = {
  interests: [
    {
      topic: "drama",
      evidence: "i like drama",
      explore: "the human conflicts and struggles behind a work and its artist",
    },
  ],
  requests: [
    {
      topic: "always give background on the painter",
      evidence: "could you always give me a bit of background",
      explore: "",
    },
  ],
  avoid: [],
  updatedAt: "2026-11-03T14:20:00.000Z",
};
const trace = (visitId) => ({ visitId, traceId: "t" });
const modelReply = (doc) =>
  Response.json({
    output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(doc) }] }],
  });

test("profiles from the model or the browser are bounded and deduplicated", () => {
  const p = sanitizeProfile({
    interests: [
      { topic: " drama " },
      { topic: "Drama" },
      { topic: "" },
      ...Array.from({ length: 12 }, (_, i) => ({ topic: `t${i}`, evidence: "x" })),
    ],
    requests: "not a list",
  });
  assert.equal(p.interests.length, 8);
  assert.equal(
    p.interests.filter((e) => e.topic.toLowerCase() === "drama").length,
    0,
    "oldest entries drop first",
  );
  assert.deepEqual(p.requests, []);
  assert.equal(profileText(emptyProfile()), "(nothing yet)");
  assert.match(
    profileText(drama),
    /Interested in: drama \(explore: the human conflicts.*\)\nStanding requests: always give background on the painter/,
  );
});

test("every guide prompt relays the profile and asks the guide to go deeper with real links", () => {
  for (const body of [
    { mode: "ask", artwork: art, profile: drama },
    { mode: "describe", artwork: art, profile: drama },
    { mode: "transition", artwork: art, profile: drama },
    { mode: "arrival", artwork: art, profile: drama },
    { mode: "chat", room: [], profile: drama },
    { mode: "return", room: [], justLeft: "X", profile: drama },
  ]) {
    const prompt = systemPrompt(body);
    assert.match(prompt, /Interested in: drama \(explore: the human conflicts/, body.mode);
    assert.match(prompt, /always give background on the painter/, body.mode);
    assert.match(prompt, /Go deeper, don't just name it/, body.mode);
    assert.match(prompt, /Only real links/, body.mode);
    assert.match(prompt, /fits none of their interests/, body.mode);
  }
  assert.match(systemPrompt({ mode: "ask", artwork: art }), /Visitor profile: \(nothing yet\)/);
});

test("the arrival and the description dive into an interest and offer to go deeper", () => {
  const arrival = systemPrompt({ mode: "arrival", artwork: art, profile: drama });
  assert.match(arrival, /exactly three spoken sentences/);
  assert.match(arrival, /offering to go deeper/);
  assert.match(arrival, /do not repeat it/);
  const describe = systemPrompt({ mode: "describe", artwork: art, profile: drama });
  assert.match(describe, /offering to go deeper/);
  assert.doesNotMatch(systemPrompt({ mode: "describe", artwork: art }), /offering to go deeper/);
  // The walking bridge stays one sentence and must not glue an interest onto any detail.
  assert.match(
    systemPrompt({ mode: "transition", artwork: art, profile: drama }),
    /Never attach an interest's word to an unrelated detail/,
  );
  // No "As you move closer…": every navigation narration starts with the content itself.
  for (const mode of ["transition", "arrival"])
    assert.match(
      systemPrompt({ mode, artwork: art, profile: drama }),
      /never (with|open with) a movement phrase/,
    );
  assert.doesNotMatch(
    systemPrompt({ mode: "transition", artwork: art }),
    /"As you move closer, notice/,
  );
  // The researched fit is stated outright, so the guide only says "not about…" when nothing fits.
  const fits = systemPrompt({
    mode: "arrival",
    artwork: art,
    profile: drama,
    interestFit: { fits: ["drama"] },
  });
  assert.match(
    fits,
    /genuinely fits these interests: drama.*do not say what the work is not about/,
  );
  assert.match(
    systemPrompt({ mode: "describe", artwork: art, profile: drama, interestFit: { fits: [] } }),
    /fits none of their interests\. Say so in a few honest words/,
  );
  assert.doesNotMatch(
    systemPrompt({ mode: "describe", artwork: art, profile: drama }),
    /Research found/,
  );
  // Interest cards are marked for the guide.
  const card = {
    id: "c",
    artworkId: "a",
    topic: "t",
    facts: ["f"],
    visualAnchor: "",
    followUp: "",
  };
  assert.match(
    systemPrompt({
      mode: "ask",
      artwork: art,
      cueCards: [{ ...card, sources: [], origin: "research", interest: "drama" }],
    }),
    /"forVisitorInterest":"drama"/,
  );
});

test("a new visit flushes the previous visit's profile", async () => {
  process.env.OPENAI_API_KEY = "";
  await resetProfile(trace("visit-old"));
  const learned = await learnFromStatement(trace("visit-old"), {
    utterance: "i like drama",
    artwork: null,
    recent: [],
    profile: drama,
  });
  assert.equal(learned.status, "not_configured");
  assert.equal(
    (await getProfile("visit-old")).interests.length,
    0,
    "the server copy wins over the browser's",
  );
  await resetProfile(trace("visit-new"), "visit-old");
  assert.deepEqual((await getProfile("visit-old")).interests, []);
  assert.deepEqual((await getProfile("visit-new")).interests, []);
});

test("a statement is split into the profile and the artwork-specific request", async () => {
  const fetch = globalThis.fetch;
  process.env.OPENAI_API_KEY = "test";
  const sent = [];
  globalThis.fetch = async (_url, init) => {
    const body = JSON.parse(init.body);
    sent.push(JSON.parse(body.input));
    return modelReply(
      sent.length === 1
        ? {
            changed: true,
            interests: drama.interests,
            requests: [],
            avoid: [],
            artworkSpecific: "",
          }
        : {
            changed: true,
            interests: drama.interests,
            requests: drama.requests,
            avoid: [],
            artworkSpecific: "why did he paint this?",
          },
    );
  };
  try {
    await resetProfile(trace("visit-split"));
    const [first, second] = await Promise.all([
      learnFromStatement(trace("visit-split"), {
        utterance: "i like drama",
        artwork: null,
        recent: [],
      }),
      learnFromStatement(trace("visit-split"), {
        utterance:
          "could you always give me a bit of background on the painter? why did he paint this?",
        artwork: { id: "the-fighting-temeraire", title: art.title },
        recent: [],
      }),
    ]);
    assert.equal(first.status, "updated");
    assert.deepEqual(
      sent[1].currentProfile.interests,
      drama.interests,
      "statements are handled in order",
    );
    assert.equal(sent[1].currentArtwork, art.title);
    assert.equal(second.artworkSpecific, "why did he paint this?");
    const stored = await getProfile("visit-split");
    assert.deepEqual(stored.requests, drama.requests);
    assert.ok(stored.updatedAt);
  } finally {
    globalThis.fetch = fetch;
  }
});

test("an unchanged answer keeps the profile as it was", async () => {
  const fetch = globalThis.fetch;
  process.env.OPENAI_API_KEY = "test";
  globalThis.fetch = async () =>
    modelReply({
      changed: false,
      interests: [],
      requests: [],
      avoid: [],
      artworkSpecific: "what is the earring made of?",
    });
  try {
    await resetProfile(trace("visit-same"));
    await learnFromStatement(trace("visit-same"), {
      utterance: "x",
      artwork: null,
      recent: [],
      profile: drama,
    });
    const result = await learnFromStatement(trace("visit-same"), {
      utterance: "what is the earring made of?",
      artwork: null,
      recent: [],
    });
    assert.equal(result.status, "unchanged");
    assert.equal(result.changed, false);
  } finally {
    globalThis.fetch = fetch;
  }
});

test("the monitor shows the latest profile of the selected visit, from its last reset", () => {
  const ev = (visitId, kind, profile, time) => ({
    id: `${visitId}${time}`,
    time,
    visitId,
    traceId: "t",
    actor: "profile",
    kind,
    data: { profile, statement: "i like drama" },
  });
  const events = [
    ev("a", "updated", { ...drama, requests: [] }, "2026-11-03T10:00:00.000Z"),
    ev("a", "reset", emptyProfile(), "2026-11-03T11:00:00.000Z"),
    ev("a", "updated", drama, "2026-11-03T11:05:00.000Z"),
    ev(
      "b",
      "updated",
      { ...drama, interests: [{ topic: "sea", evidence: "" }] },
      "2026-11-03T11:06:00.000Z",
    ),
  ];
  const p = monitorProfile(events, "a");
  assert.deepEqual(
    p.interests.map((e) => e.topic),
    ["drama"],
  );
  assert.equal(p.firstSeen["drama"], "2026-11-03T11:05:00.000Z");
  assert.equal(p.updates, 1);
  assert.deepEqual(monitorProfile(events, "none").interests, []);
});

test("visit memory forgets the profile on a new visit and ignores out-of-order answers", () => {
  const memory = new GuideMemory();
  assert.equal(memory.setProfile(drama), true);
  assert.equal(
    memory.setProfile({ ...emptyProfile(), updatedAt: "2026-11-03T14:00:00.000Z" }),
    false,
  );
  assert.deepEqual(memory.profile, drama);
  memory.addMessage({ role: "user", content: "i like drama", artworkId: null });
  memory.reset();
  assert.deepEqual(memory.profile, emptyProfile());
  assert.deepEqual(memory.messages, []);
});

const colour = {
  topic: "background colours",
  evidence: "i love background colors",
  explore: "how the artist builds the background and what its colours do to the mood",
};
const work = { ...art, id: "grande-jatte", title: "A Sunday on La Grande Jatte" };
const researchReply = (doc) =>
  Response.json({
    status: "completed",
    output: [
      {
        type: "web_search_call",
        status: "completed",
        action: { sources: [{ url: "https://www.artic.edu/artworks/27992", title: "AIC" }] },
      },
      { type: "message", content: [{ type: "output_text", text: JSON.stringify(doc) }] },
    ],
  });

test("interest research tags each card with its interest and reports when none fits", async () => {
  const fetch = globalThis.fetch;
  process.env.OPENAI_API_KEY = "test";
  const sent = [];
  let reply;
  globalThis.fetch = async (_url, init) => {
    sent.push(JSON.parse(JSON.parse(init.body).input));
    return researchReply(reply);
  };
  const profile = { ...drama, interests: [...drama.interests, colour] };
  try {
    reply = {
      answerStatus: "answered",
      unmatchedInterests: ["drama"],
      sourceTitles: [],
      cards: [
        {
          topic: "A border of contrasting dots",
          facts: ["Seurat later painted a border of dots around the scene."],
          visualAnchor: "the painted border",
          followUp: "",
          sourceUrls: ["https://www.artic.edu/artworks/27992"],
          servesInterest: "background colours",
        },
      ],
    };
    const found = await prepareContext(work, "What relates to their interests?", [], trace("v"), {
      purpose: "interests",
      profile,
    });
    assert.equal(sent[0].researchGoal, "interests");
    assert.match(sent[0].visitorProfile, /explore: how the artist builds the background/);
    assert.deepEqual(
      found.cards.map((c) => [c.interest, c.sources.length > 0]),
      [["background colours", true]],
      "one interest fits: the one that doesn't is simply left out",
    );

    reply = { answerStatus: "not_found", unmatchedInterests: [], sourceTitles: [], cards: [] };
    const none = await prepareContext(work, "What relates to their interests?", [], trace("v"), {
      purpose: "interests",
      profile,
    });
    assert.equal(none.outcome, "not_found");
    assert.deepEqual(
      none.cards.map((c) => c.interest),
      ["drama", "background colours"],
      "nothing fits: the guide hears that for every interest",
    );
    assert.match(none.cards[0].topic, /No genuine link to the visitor's interest: drama/);
    assert.equal(none.cards[0].sources.length, 0);
    // Ordinary research never tags cards with an interest.
    reply = {
      ...reply,
      answerStatus: "answered",
      cards: [
        {
          ...found.cards[0],
          servesInterest: "x",
          sourceUrls: ["https://www.artic.edu/artworks/27992"],
        },
      ],
    };
    const plain = await prepareContext(work, "Who painted it?", [], trace("v"), { profile });
    assert.equal(plain.cards[0].interest, undefined);
  } finally {
    globalThis.fetch = fetch;
  }
});

test("each interest is researched once per work; a new interest adds one lookup", async () => {
  const bodies = [];
  const memory = new GuideMemory();
  memory.setProfile(drama);
  const card = (id, interest, sourced = true) => ({
    id,
    artworkId: "a",
    topic: id,
    facts: ["f"],
    visualAnchor: "",
    followUp: "",
    sources: sourced ? [{ title: "t", url: "https://www.tate.org.uk/x" }] : [],
    origin: "research",
    interest,
  });
  const loop = new ContextLoop(
    memory,
    () => {},
    async (_url, init) => {
      const body = JSON.parse(init.body);
      bodies.push(body);
      const interest = body.profile.interests[0].topic;
      // Drama fits this work; colour doesn't.
      const cards =
        interest === "drama" ? [card("drama-card", "drama")] : [card("no-colour", interest, false)];
      return Response.json({ artworkId: "a", cards, status: "researched" });
    },
  );
  loop.select("a");
  await Promise.all([loop.interests("a"), loop.interests("a")]);
  assert.equal(bodies.length, 1, "the same work and interest are researched once");
  assert.equal(bodies[0].purpose, "interests");
  assert.match(bodies[0].question, /interest in drama \(the human conflicts/);
  assert.deepEqual(
    bodies[0].profile.interests.map((e) => e.topic),
    ["drama"],
    "one interest per lookup",
  );
  loop.beginTurn(); // a visitor question does not cancel it or force it again
  await loop.interests("a");
  assert.equal(bodies.length, 1);

  memory.setProfile({
    ...drama,
    interests: [...drama.interests, colour],
    updatedAt: "2026-11-04T10:00:00.000Z",
  });
  await loop.interests("a");
  assert.equal(bodies.length, 2, "only the new interest is researched");
  assert.deepEqual(
    memory.cards.filter((c) => c.interest).map((c) => c.id),
    ["drama-card", "no-colour"],
  );
  assert.deepEqual(interestFit(memory.cards, "a"), { fits: ["drama"] });

  memory.setProfile({ ...drama, interests: [colour], updatedAt: "2026-11-04T11:00:00.000Z" });
  await loop.interests("a");
  assert.equal(bodies.length, 2);
  assert.deepEqual(
    memory.cards.filter((c) => c.interest).map((c) => c.id),
    ["no-colour"],
    "a withdrawn interest's cards are dropped",
  );
  assert.deepEqual(interestFit(memory.cards, "a"), { fits: [] });
  // Interest cards are always among those handed to the live voice.
  for (let i = 0; i < 12; i++) memory.addCards([{ ...card(`plain${i}`), interest: undefined }]);
  assert.ok(JSON.parse(formatCueCards(memory.cards, "a")).some((c) => c.forVisitorInterest));
});

test("question lookups carry the profile; shared prefetched dossiers never do", async () => {
  const bodies = [];
  const memory = new GuideMemory();
  memory.setProfile(drama);
  const loop = new ContextLoop(
    memory,
    () => {},
    async (_url, init) => {
      bodies.push(JSON.parse(init.body));
      return Response.json({ artworkId: "a", cards: [], status: "curator-only" });
    },
  );
  loop.select("a");
  await loop.prefetch("a");
  await loop.lookup("a", "Why did Turner paint it?");
  assert.equal(bodies[0].profile, undefined);
  assert.deepEqual(bodies[1].profile.interests, drama.interests);
});
