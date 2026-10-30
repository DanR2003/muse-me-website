import test from "node:test";
import assert from "node:assert/strict";
import { GuideMemory } from "../src/lib/guide-memory.ts";
import { ContextLoop } from "../src/lib/context-loop.ts";
import { curatorCards, formatVisit, formatCueCards } from "../src/lib/guide-context.ts";
import {
  parseResearch,
  trustedSource,
  prepareContext,
} from "../src/lib/context-research.server.ts";
process.env.NODE_ENV = "test";

const art = {
  id: "a",
  title: "A",
  artist: "Artist",
  year: "1900",
  description: "Known fact.\nSecond fact.",
};
const result = (id) => ({
  artworkId: id,
  cards: curatorCards({ ...art, id }),
  status: "curator-only",
});

test("visit survives reload, preserves initial interests, and scopes cards to an artwork", () => {
  const storage = new Map();
  globalThis.sessionStorage = {
    getItem: (k) => storage.get(k) ?? null,
    setItem: (k, v) => storage.set(k, v),
  };
  const memory = new GuideMemory();
  memory.addMessage({ role: "user", content: "Zanima me tehnika.", artworkId: null });
  for (let i = 0; i < 90; i++)
    memory.addMessage({ role: "assistant", content: `Answer ${i}`, artworkId: "a" });
  memory.interruptLastReply();
  memory.visit("a");
  memory.addCards([...result("a").cards, ...result("b").cards]);
  const restored = new GuideMemory();
  restored.restore();
  assert.equal(restored.messages.length, 80);
  assert.equal(restored.messages[0].content, "Zanima me tehnika.");
  assert.equal(restored.messages.at(-1).interrupted, true);
  assert.deepEqual(restored.seen, ["a"]);
  assert.ok(JSON.parse(formatCueCards(restored.cards, "a")).every((c) => c.id.startsWith("a:")));
  assert.match(formatVisit(restored.messages, restored.seen), /Zanima me tehnika/);
});

test("late research cannot inject into another artwork even if a transport ignores abort", async () => {
  const memory = new GuideMemory();
  let resolve;
  let updates = 0;
  const loop = new ContextLoop(
    memory,
    () => updates++,
    () =>
      new Promise((r) => {
        resolve = r;
      }),
  );
  loop.select("a");
  const job = loop.lookup("a", "Tell me about technique");
  loop.select("b");
  resolve(Response.json(result("a")));
  assert.equal(await job, null);
  assert.equal(updates, 0);
  assert.equal(memory.cards.length, 0);
  loop.dispose();
});

test("a corrected question invalidates its earlier result on the same artwork", async () => {
  const memory = new GuideMemory();
  memory.addMessage({ role: "user", content: "Who is this person?", artworkId: "a" });
  let resolve;
  const loop = new ContextLoop(
    memory,
    () => assert.fail("Stale context delivered"),
    () =>
      new Promise((r) => {
        resolve = r;
      }),
  );
  loop.select("a");
  const job = loop.lookup("a", "Who is this person?");
  loop.beginTurn();
  memory.addMessage({ role: "user", content: "Actually tell me about the paint.", artworkId: "a" });
  resolve(Response.json(result("a")));
  assert.equal(await job, null);
  loop.dispose();
});

test("duplicate explicit lookups and public prefetch each share one request", async () => {
  const memory = new GuideMemory();
  let calls = 0;
  const loop = new ContextLoop(
    memory,
    () => {},
    async () => {
      calls++;
      return Response.json(result("a"));
    },
  );
  loop.select("a");
  memory.addMessage({ role: "user", content: "How was this painted?", artworkId: "a" });
  await Promise.all([
    loop.lookup("a", "How was this painted?"),
    loop.lookup("a", "Painting technique"),
  ]);
  assert.equal(calls, 1);
  await Promise.all([loop.prefetch("a"), loop.prefetch("a")]);
  assert.equal(calls, 2);
  loop.dispose();
});

test("research receives its purpose and existing evidence for novelty checks", async () => {
  const memory = new GuideMemory();
  memory.addCards([
    {
      ...curatorCards(art)[0],
      origin: "research",
      sources: [{ title: "Prior publication", url: "https://www.artic.edu/prior" }],
    },
  ]);
  let body;
  const loop = new ContextLoop(
    memory,
    () => {},
    async (_url, options) => {
      body = JSON.parse(options.body);
      return Response.json(result("a"));
    },
  );
  loop.select("a");
  await loop.lookup("a", "Additional evidence", "call", undefined, "new_sources");
  assert.equal(body.purpose, "new_sources");
  assert.deepEqual(body.knownSourceUrls, ["https://www.artic.edu/prior"]);
  assert.deepEqual(body.knownFacts, ["Known fact."]);
  loop.dispose();
});

test("the default fetch keeps its global receiver in a browser for prefetch and lookup", async () => {
  const oldFetch = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = function () {
    assert.equal(this, globalThis, "native Window.fetch rejects another receiver");
    requests++;
    return Promise.resolve(Response.json(result("a")));
  };
  try {
    const loop = new ContextLoop(new GuideMemory(), () => {});
    loop.select("a");
    await loop.prefetch("a");
    assert.equal((await loop.lookup("a", "Research?"))?.artworkId, "a");
    assert.equal(requests, 2);
    loop.dispose();
  } finally {
    globalThis.fetch = oldFetch;
  }
});

test("late ASR for the current spoken question does not invalidate an explicit lookup", async () => {
  const memory = new GuideMemory();
  let resolve;
  const loop = new ContextLoop(
    memory,
    () => {},
    () =>
      new Promise((r) => {
        resolve = r;
      }),
  );
  loop.select("a");
  loop.beginTurn();
  const job = loop.lookup("a", "How was this painted?");
  memory.addMessage({ role: "user", content: "How was this painted?", artworkId: "a" });
  resolve(Response.json(result("a")));
  assert.equal((await job)?.artworkId, "a");
  loop.dispose();
});

test("research needs a museum URL actually returned by search; incomplete results are rejected", () => {
  const url = "https://www.mauritshuis.nl/en/our-collection/test";
  const card = {
    topic: "Technique",
    facts: ["A supported fact."],
    visualAnchor: "Look at the earring.",
    followUp: "What is a tronie?",
    sourceUrls: [url],
  };
  const data = {
    status: "completed",
    output: [
      { type: "web_search_call", action: { sources: [{ url, title: "Museum" }] } },
      {
        type: "message",
        content: [{ type: "output_text", text: JSON.stringify({ cards: [card] }) }],
      },
    ],
  };
  assert.equal(parseResearch(data, art).length, 1);
  assert.equal(parseResearch({ ...data, output: data.output.slice(1) }, art).length, 0);
  assert.equal(parseResearch({ ...data, status: "incomplete" }, art).length, 0);
  assert.equal(trustedSource("https://mauritshuis.nl.attacker.example/foo"), false);
  assert.equal(trustedSource("javascript:alert(1)"), false);
});

test("research failure retains the supplied curator facts without inventing a source", async () => {
  const previous = process.env.GUIDE_WEB_RESEARCH;
  process.env.GUIDE_WEB_RESEARCH = "false";
  try {
    const fallback = await prepareContext(art, "An unknown question");
    assert.equal(fallback.status, "curator-only");
    assert.ok(fallback.cards.every((c) => c.origin === "curator" && c.sources.length === 0));
  } finally {
    if (previous === undefined) delete process.env.GUIDE_WEB_RESEARCH;
    else process.env.GUIDE_WEB_RESEARCH = previous;
  }
});

test("a failed prefetch can be retried instead of caching failure for the whole visit", async () => {
  let calls = 0;
  const loop = new ContextLoop(
    new GuideMemory(),
    () => {},
    async () => {
      calls++;
      return Response.json(result("a"));
    },
  );
  await loop.prefetch("a");
  await loop.prefetch("a");
  assert.equal(calls, 2);
  loop.dispose();
});

test("human-readable source titles never turn an unverified URL into evidence", () => {
  const url = "https://www.mauritshuis.nl/en/press-releases/closer-to-vermeer-and-the-girl";
  const title = "Mauritshuis — Closer to Vermeer and the Girl (28 April 2020)";
  const data = {
    status: "completed",
    output: [
      { type: "web_search_call", action: { sources: [{ url }] } },
      {
        type: "message",
        content: [
          {
            type: "output_text",
            text: JSON.stringify({
              sourceTitles: [{ url, title }],
              cards: [
                {
                  topic: "Background",
                  facts: ["A sourced finding"],
                  visualAnchor: "",
                  followUp: "",
                  sourceUrls: [url],
                },
              ],
            }),
          },
        ],
      },
    ],
  };
  assert.equal(parseResearch(data, art)[0].sources[0].title, title);
  assert.equal(parseResearch({ ...data, output: data.output.slice(1) }, art).length, 0);
});
