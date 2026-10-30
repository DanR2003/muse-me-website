import test from "node:test";
import assert from "node:assert/strict";
import {
  contextToolResult,
  awaitContextLookup,
  contextContinuation,
} from "../src/lib/context-tool.ts";
import { prepareContext } from "../src/lib/context-research.server.ts";

test("a lookup deadline cancels research instead of holding the answer indefinitely", async () => {
  let signal;
  await assert.rejects(
    awaitContextLookup((s) => {
      signal = s;
      return new Promise(() => {});
    }, 15),
    { name: "TimeoutError" },
  );
  assert.equal(signal.aborted, true);
});

test("only a completed search can establish not_found, and ready needs sourced research", () => {
  const base = { artworkId: "a", cards: [], status: "curator-only" };
  assert.equal(contextToolResult(base).status, "unavailable");
  assert.equal(contextToolResult({ ...base, outcome: "not_found" }).status, "unavailable");
  assert.equal(
    contextToolResult({ ...base, outcome: "not_found", sourcesChecked: true }).status,
    "not_found",
  );
  assert.equal(contextToolResult({ ...base, status: "researched" }).status, "unavailable");
});

test("research distinguishes no relevant evidence, invalid evidence, and rate limits", async () => {
  const oldFetch = globalThis.fetch;
  const oldKey = process.env.OPENAI_API_KEY;
  const oldEnabled = process.env.GUIDE_WEB_RESEARCH;
  process.env.OPENAI_API_KEY = "sk-fake-test-credential";
  process.env.GUIDE_WEB_RESEARCH = "true";
  const art = {
    id: "outcomes-test",
    title: "Work",
    artist: "Artist",
    year: "1900",
    description: "Curator background.",
  };
  const url = "https://www.artic.edu/test";
  const card = {
    topic: "Family",
    facts: ["A sourced fact"],
    visualAnchor: "",
    followUp: "",
    sourceUrls: [url],
  };
  const response = (answerStatus, cards, includeEvidence = true) => ({
    status: "completed",
    output: [
      {
        type: "web_search_call",
        status: "completed",
        action: { sources: includeEvidence ? [{ url, title: "Museum" }] : [] },
      },
      {
        type: "message",
        content: [
          { type: "output_text", text: JSON.stringify({ answerStatus, cards, sourceTitles: [] }) },
        ],
      },
    ],
  });
  try {
    globalThis.fetch = async () => Response.json(response("not_found", [card]));
    let result = await prepareContext(art, "Unverified personal detail?");
    assert.equal(
      result.outcome,
      "not_found",
      "Generic cards cannot override an explicit lack of relevant evidence",
    );
    assert.equal(result.sourcesChecked, true);
    assert.ok(result.cards.every((c) => c.origin === "curator"));
    globalThis.fetch = async () => Response.json(response("answered", [card], false));
    result = await prepareContext(art, "Unverified personal detail?");
    assert.equal(
      result.outcome,
      "unavailable",
      "Unverifiable generated URLs do not establish not_found",
    );
    globalThis.fetch = async () => Response.json(response("partial", [card]));
    result = await prepareContext(art, "Family and romantic influence?");
    assert.equal(contextToolResult(result).status, "ready");
    assert.equal(result.cards.length, 1);
    const trace = { visitId: "novel-source-test", traceId: crypto.randomUUID() };
    result = await prepareContext(art, "Find additional evidence", [], trace, {
      purpose: "new_sources",
      knownSourceUrls: [`${url}/?utm_source=tracking#section`],
    });
    assert.equal(
      result.outcome,
      "not_found",
      "URL tracking and fragment variants are not new evidence",
    );
    assert.equal(result.purpose, "new_sources");
    result = await prepareContext(art, "Find additional evidence", [], trace, {
      purpose: "new_sources",
      knownSourceUrls: ["https://www.artic.edu/another-publication"],
    });
    assert.equal(result.outcome, "ready", "A genuinely additional supporting page is accepted");
    globalThis.fetch = async () =>
      Response.json({ error: { code: "rate_limit_exceeded" } }, { status: 429 });
    result = await prepareContext(art, "Family?");
    assert.equal(contextToolResult(result).status, "busy");
    assert.equal(result.sourcesChecked, false);
  } finally {
    globalThis.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = oldKey;
    if (oldEnabled === undefined) delete process.env.GUIDE_WEB_RESEARCH;
    else process.env.GUIDE_WEB_RESEARCH = oldEnabled;
  }
});

test("continuations describe the actual terminal outcome", () => {
  assert.match(
    contextContinuation("Guide", '{"status":"not_found"}'),
    /search completed but found no verified information/,
  );
  assert.match(contextContinuation("Guide", '{"status":"busy"}'), /service is busy/);
  assert.match(contextContinuation("Guide", '{"status":"timeout"}'), /did not finish in time/);
  assert.match(contextContinuation("Guide", '{"status":"unavailable"}'), /cannot verify/);
  assert.match(
    contextContinuation("Guide", '{"status":"not_found","purpose":"new_sources"}'),
    /without finding additional verified sources/,
  );
});
