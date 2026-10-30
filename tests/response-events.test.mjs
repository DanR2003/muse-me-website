import test from "node:test";
import assert from "node:assert/strict";
import { readResponseEvents, completedDraftCards } from "../src/lib/response-events.ts";
import { readResearchStream, parseResearch } from "../src/lib/context-research.server.ts";
import { monitorEvents } from "../src/lib/guide-monitor.server.ts";
process.env.NODE_ENV = "test";

function sse(events, fragment = 7) {
  const bytes = new TextEncoder().encode(events.map((e) => `event: ${e.type}\r\ndata: ${JSON.stringify(e)}\r\n\r\n`).join("").trimEnd());
  return new Response(new ReadableStream({ start(c) {
    for (let i = 0; i < bytes.length; i += fragment) c.enqueue(bytes.slice(i, i + fragment));
    c.close();
  } }), { headers: { "Content-Type": "text/event-stream" } });
}

test("SSE preserves Croatian UTF-8 and fragmented CRLF events including a final frame", async () => {
  const events = [];
  await readResponseEvents(sse([{ type: "a", text: "Čitam izvore." }, { type: "b", text: "Naušnica" }], 1), (e) => events.push(e));
  assert.deepEqual(events.map((e) => e.text), ["Čitam izvore.", "Naušnica"]);
});

test("partial card previews require a complete JSON object, including escaped quotes and braces", () => {
  const c = { topic: 'Zavjesa { i "boja" }', facts: ["Nalaz"] };
  const text = '{"cards":[' + JSON.stringify(c) + ',{"topic":"Nedovršeno';
  assert.deepEqual(completedDraftCards(text), [c]);
  assert.deepEqual(completedDraftCards('{"cards":[{"topic":"unfinished'), []);
});

test("research emits actual searching and writing progress while only final cited cards become evidence", async () => {
  const url = "https://www.mauritshuis.nl/test";
  const card = { topic: "Pozadina", facts: ["Zelena zavjesa."], visualAnchor: "", followUp: "", sourceUrls: [url] };
  const result = { status: "completed", output: [
    { type: "web_search_call", action: { query: "museum curtain", sources: [{ url, title: "Muzej" }] } },
    { type: "message", content: [{ type: "output_text", text: JSON.stringify({ cards: [card] }) }] },
  ] };
  const trace = { visitId: "test", traceId: crypto.randomUUID() };
  const data = await readResearchStream(sse([
    { type: "response.in_progress" },
    { type: "response.web_search_call.searching" },
    { type: "response.output_item.done", item: result.output[0] },
    { type: "response.output_text.delta", delta: JSON.stringify({ cards: [card] }) },
    { type: "response.completed", response: result },
  ]), trace);
  const events = (await monitorEvents()).filter((e) => e.traceId === trace.traceId);
  assert.ok(events.some((e) => e.data.phase === "searching"));
  assert.ok(events.some((e) => e.data.draftCards?.length === 1));
  assert.ok(!events.some((e) => e.kind === "cue_cards"), "previews do not deliver evidence to the guide");
  assert.equal(parseResearch(data, { id: "girl" }).length, 1);
  await assert.rejects(readResearchStream(sse([{ type: "response.in_progress" }]), trace), /ended before completion/);
});
