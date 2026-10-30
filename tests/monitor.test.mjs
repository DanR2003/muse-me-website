import test from "node:test";
import assert from "node:assert/strict";
import { redactMonitorData } from "../src/lib/guide-monitor.ts";
import { monitorAllowed, monitorEvents } from "../src/lib/guide-monitor.server.ts";
import { prepareContext } from "../src/lib/context-research.server.ts";
import { monitorClient, monitorHeaders } from "../src/lib/guide-monitor-browser.ts";
process.env.NODE_ENV = "test";

test("monitor retains prompts and tool evidence but removes credentials, audio and reasoning", () => {
  const result = redactMonitorData({
    input: "What does the museum say?",
    Authorization: "Bearer secret",
    value: "ephemeral-secret",
    error: "Key sk-test-credential rejected",
    session: { client_secret: { value: "secret" }, instructions: "Speak Croatian" },
    output: [
      { type: "reasoning", encrypted_content: "private" },
      { type: "web_search_call", action: { query: "museum findings" } },
    ],
    audio: "abc",
    usage: { input_tokens: 42 },
  });
  assert.equal(result.input, "What does the museum say?");
  assert.equal(result.session.instructions, "Speak Croatian");
  assert.equal(result.output[1].action.query, "museum findings");
  assert.equal(result.usage.input_tokens, 42);
  const text = JSON.stringify(result);
  for (const secret of [
    "ephemeral-secret",
    "sk-test-credential",
    "Bearer secret",
    "private",
    '"abc"',
  ])
    assert.ok(!text.includes(secret));
});

test("monitor rejects remote hosts, cross-origin requests and production", () => {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = "test";
  try {
    assert.equal(monitorAllowed(new Request("http://127.0.0.1:5187/api/monitor")), true);
    assert.equal(monitorAllowed(new Request("https://museum.example/api/monitor")), false);
    assert.equal(
      monitorAllowed(
        new Request("http://localhost:5187/api/monitor", {
          headers: { Origin: "https://other.example" },
        }),
      ),
      false,
    );
    process.env.NODE_ENV = "production";
    assert.equal(monitorAllowed(new Request("http://localhost:5187/api/monitor")), false);
  } finally {
    if (previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
  }
});

test("browser trace batches preserve model inputs, timestamps and the visit/call correlation", async () => {
  const previousFetch = globalThis.fetch;
  const previousWindow = globalThis.window;
  const previousStorage = globalThis.sessionStorage;
  const storage = new Map();
  const batches = [];
  globalThis.window = {};
  globalThis.sessionStorage = { getItem: (k) => storage.get(k) || null, setItem: (k, v) => storage.set(k, v) };
  globalThis.fetch = async (url, options) => {
    assert.equal(url, "/api/monitor");
    batches.push(JSON.parse(options.body));
    return new Response(null, { status: 204 });
  };
  try {
    const headers = monitorHeaders("call-test");
    monitorClient("realtime", "send", { type: "conversation.item.create", item: { content: [{ type: "input_text", text: "Museum question" }] }, key: "never-record-this" }, { traceId: "call-test", model: "test-voice" });
    await new Promise((resolve) => setTimeout(resolve, 350));
    const event = batches[0].events[0];
    assert.equal(event.visitId, headers["X-Guide-Visit-Id"]);
    assert.equal(event.traceId, "call-test");
    assert.equal(event.model, "test-voice");
    assert.equal(event.data.item.content[0].text, "Museum question");
    assert.ok(Number.isFinite(Date.parse(event.time)));
    assert.ok(!JSON.stringify(batches).includes("never-record-this"));
  } finally {
    globalThis.fetch = previousFetch;
    if (previousWindow === undefined) delete globalThis.window; else globalThis.window = previousWindow;
    if (previousStorage === undefined) delete globalThis.sessionStorage; else globalThis.sessionStorage = previousStorage;
  }
});

test("failed research exposes a correlated cause and safe upstream diagnostic instead of silent fallback", async () => {
  const oldFetch = globalThis.fetch;
  const previousKey = process.env.OPENAI_API_KEY;
  const previousResearch = process.env.GUIDE_WEB_RESEARCH;
  process.env.OPENAI_API_KEY = "sk-fake-test-credential";
  process.env.GUIDE_WEB_RESEARCH = "true";
  const trace = { visitId: "monitor-test", traceId: crypto.randomUUID() };
  globalThis.fetch = async () =>
    Response.json(
      { error: { code: "rate_limit_exceeded", message: "Retry later. sk-fake-test-credential" } },
      { status: 429, headers: { "x-request-id": "req-test" } },
    );
  try {
    const result = await prepareContext(
      {
        id: "monitor-art",
        title: "Work",
        artist: "Artist",
        year: "1665",
        description: "Curator fact.",
      },
      "Missing fact?",
      [],
      trace,
    );
    assert.equal(result.status, "curator-only");
    assert.equal(result.diagnostics.reason, "rate_limit_exceeded");
    assert.equal(result.diagnostics.retryable, true);
    assert.equal(result.diagnostics.traceId, trace.traceId);
    const events = (await monitorEvents()).filter((e) => e.traceId === trace.traceId);
    assert.ok(
      events.some((e) => e.kind === "request" && e.data.payload.input.includes("Missing fact?")),
    );
    assert.ok(
      events.some(
        (e) => e.kind === "error" && e.data.httpStatus === 429 && e.data.requestId === "req-test",
      ),
    );
    assert.ok(!JSON.stringify(events).includes("sk-fake-test-credential"));
  } finally {
    globalThis.fetch = oldFetch;
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousKey;
    if (previousResearch === undefined) delete process.env.GUIDE_WEB_RESEARCH;
    else process.env.GUIDE_WEB_RESEARCH = previousResearch;
  }
});
