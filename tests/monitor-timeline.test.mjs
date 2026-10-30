import test from "node:test";
import assert from "node:assert/strict";
import { buildMonitorTimeline, monitorVisits } from "../src/lib/monitor-timeline.ts";

const event = (second, actor, kind, data, traceId = "voice") => ({
  id: crypto.randomUUID(),
  time: `2026-10-28T20:00:${String(second).padStart(2, "0")}.000Z`,
  visitId: "visit",
  traceId,
  actor,
  kind,
  data,
});
const user = (second, text) =>
  event(second, "realtime", "send", {
    type: "conversation.item.create",
    item: { role: "user", content: [{ text }] },
  });
const card = {
  id: "card",
  topic: "Pozadina",
  facts: ["Zelena zavjesa."],
  sources: [{ title: "Muzej", url: "https://www.mauritshuis.nl/test" }],
};

test("chat and cue cards align by the originating question even when a later question precedes the result", () => {
  const events = [
    user(0, "Što su otkrili?"),
    event(
      1,
      "realtime",
      "lookup_start",
      { arguments: '{"artworkId":"girl","question":"Nalazi"}' },
      "call-a",
    ),
    event(2, "research", "progress", { phase: "searching" }, "call-a"),
    user(3, "Koje su boje?"),
    event(4, "research", "cue_cards", { cards: [card] }, "call-a"),
    event(5, "realtime", "send", {
      type: "conversation.item.create",
      item: { type: "function_call_output", call_id: "call-a", output: '{"status":"researched"}' },
    }),
    event(6, "realtime", "receive", {
      type: "conversation.item.added",
      item: { type: "function_call_output", call_id: "call-a", output: '{"status":"ready"}' },
    }),
  ];
  const t = buildMonitorTimeline(events.reverse(), "visit");
  assert.equal(t.rows.length, 2);
  assert.equal(t.rows[0].messages[0].text, "Što su otkrili?");
  assert.equal(t.rows[0].research[0].cards[0].facts[0], "Zelena zavjesa.");
  assert.equal(t.rows[0].research[0].deliveredAt, "2026-10-28T20:00:06.000Z");
  assert.equal(t.rows[1].research.length, 0);
});

test("no result is shown as delivered until acknowledged, and not_found is a completed search", () => {
  const events = [
    user(0, "Find a detail"),
    event(
      1,
      "realtime",
      "lookup_start",
      { arguments: '{"artworkId":"a","question":"Detail?"}' },
      "call-a",
    ),
    event(
      2,
      "context",
      "lookup_received",
      { artworkId: "a", status: "curator-only", outcome: "not_found", cards: [] },
      "call-a",
    ),
    event(3, "realtime", "send", {
      type: "conversation.item.create",
      item: { type: "function_call_output", call_id: "call-a", output: '{"status":"not_found"}' },
    }),
  ];
  const run = buildMonitorTimeline(events, "visit").research[0];
  assert.equal(run.status, "complete");
  assert.equal(run.outcome, "not_found");
  assert.equal(run.deliveredAt, "");
});

test("the research panel links the known introduction and remaining gap to the same question", () => {
  const timeline = buildMonitorTimeline(
    [
      user(0, "Tell me about two details"),
      event(
        1,
        "realtime",
        "lookup_start",
        { arguments: '{"artworkId":"a","question":"The missing part"}' },
        "call-a",
      ),
      event(
        2,
        "realtime",
        "research_plan",
        {
          plan: { coverage: "partial" },
          missingQuestion: "The missing part",
          introduction: [{ text: "A known fact; I am checking the rest.", heard: false }],
        },
        "call-a",
      ),
      event(
        3,
        "realtime",
        "research_continuation",
        {
          plan: { coverage: "partial" },
          missingQuestion: "The missing part",
          introduction: [{ text: "A known fact; I am checking the rest.", heard: true }],
        },
        "call-a",
      ),
    ],
    "visit",
  );
  assert.equal(timeline.rows[0].research[0].answerCoverage, "partial");
  assert.equal(timeline.rows[0].research[0].missingQuestion, "The missing part");
  assert.equal(timeline.rows[0].research[0].introduction[0].heard, true);
});

test("streamed transcripts replace the same chat bubble instead of appearing as duplicate messages", () => {
  const t = buildMonitorTimeline(
    [
      user(0, "Pitanje"),
      event(1, "realtime", "transcript", { item_id: "reply", text: "Od", streaming: true }),
      event(2, "realtime", "transcript", { item_id: "reply", text: "Odgovor", streaming: true }),
      event(3, "realtime", "receive", {
        type: "response.output_audio_transcript.done",
        item_id: "reply",
        transcript: "Odgovor.",
      }),
    ],
    "visit",
  );
  assert.equal(t.messages.length, 2);
  assert.equal(t.messages[1].text, "Odgovor.");
  assert.equal(t.messages[1].time, "2026-10-28T20:00:01.000Z");
  assert.equal(t.messages[1].streaming, false);
});

test("a browser lookup failure belongs to its question, and drafts never become delivered cards", () => {
  const t = buildMonitorTimeline(
    [
      user(0, "Provjeri"),
      event(
        1,
        "realtime",
        "lookup_start",
        { arguments: '{"artworkId":"girl","question":"Provjeri"}' },
        "call-a",
      ),
      event(2, "research", "progress", { phase: "writing", draftCards: [card] }, "call-a"),
      event(3, "context", "lookup_error", { message: "Illegal invocation" }, "call-a"),
      event(4, "realtime", "lookup_error", { message: "Illegal invocation" }, "call-a"),
    ],
    "visit",
  );
  assert.equal(t.rows[0].research.length, 1);
  assert.equal(t.research[0].status, "error");
  assert.equal(t.research[0].cards.length, 0);
  assert.equal(t.research[0].deliveredAt, "");
});

test("visitors stay isolated and classic guide messages remain readable", () => {
  const events = [
    event(
      0,
      "classic-guide",
      "request",
      {
        mode: "chat",
        question: "Što mogu vidjeti?",
        messages: [{ role: "user", content: "Što mogu vidjeti?" }],
      },
      "classic",
    ),
    event(1, "classic-guide", "response", { text: "Tri slike." }, "classic"),
    { ...user(2, "Private other visit"), visitId: "other" },
  ];
  assert.equal(buildMonitorTimeline(events, "visit").messages.length, 2);
  assert.equal(buildMonitorTimeline(events, "visit").messages[1].text, "Tri slike.");
  assert.equal(monitorVisits(events).length, 2);
});

test("classic input appears before research and the later model request does not duplicate it", () => {
  const events = [
    event(0, "conversation", "user", { text: "Provjeri zavjesu" }),
    event(1, "context", "lookup", { artworkId: "girl", question: "Provjeri zavjesu" }, "lookup"),
    event(2, "research", "progress", { phase: "searching" }, "lookup"),
    event(5, "research", "cue_cards", { cards: [card] }, "lookup"),
    event(6, "classic-guide", "request", { mode: "ask", question: "Provjeri zavjesu" }, "classic"),
    event(7, "classic-guide", "response", { text: "Zelena zavjesa." }, "classic"),
  ];
  const timeline = buildMonitorTimeline(events, "visit");
  assert.equal(timeline.rows.length, 1);
  assert.equal(timeline.messages.length, 2);
  assert.equal(timeline.rows[0].research[0].cards.length, 1);
});
