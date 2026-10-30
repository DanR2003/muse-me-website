// Opt-in replay of the recorded Seurat lookup using the actual Realtime transport.
// Uses API credit, reuses the logged source cards, and never records or plays microphone audio.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import WebSocket from "ws";
import { RealtimeVoice } from "../src/lib/realtime.ts";
import { RealtimePcm } from "../src/lib/realtime-pcm.ts";
import { systemPrompt } from "../src/lib/guide-prompts.ts";
import { contextToolResult } from "../src/lib/context-tool.ts";
import { ContextLoop } from "../src/lib/context-loop.ts";
import { GuideMemory } from "../src/lib/guide-memory.ts";

const base = process.env.MUSE_SMOKE_URL || "http://127.0.0.1:5187";
const twoPhase = process.argv.find((arg) => arg.startsWith("--two-phase="))?.slice(12);
if (twoPhase) assert.ok(["partial", "missing"].includes(twoPhase));
const liveResearch = process.argv.includes("--new-sources") || !!twoPhase;
const recordedCall = process.env.MUSE_SMOKE_CALL_ID || "call_mUerhn37AiIwrzMj";
const { events } = await (await fetch(`${base}/api/monitor`)).json();
let result = events.find((e) => e.traceId === recordedCall && e.kind === "lookup_received")?.data;
if (!result) {
  for (const path of [".cache/guide-monitor.jsonl", ".cache/guide-monitor.jsonl.previous"]) {
    const lines = (await readFile(path, "utf8").catch(() => "")).split("\n");
    for (const line of lines.filter(
      (s) => s.includes(recordedCall) && s.includes("lookup_received"),
    )) {
      try {
        const event = JSON.parse(line);
        if (event.traceId === recordedCall && event.kind === "lookup_received") result = event.data;
      } catch {
        /* Incomplete log line. */
      }
    }
    if (result) break;
  }
}
assert.equal(
  result?.status,
  "researched",
  "The recorded research result must still be in the monitor",
);
assert.ok(result.cards.some((c) => c.facts.some((f) => /mother/i.test(f))));
let delivered = result;
const memory = new GuideMemory();
const availableCards =
  twoPhase === "partial"
    ? [{ ...result.cards[0], facts: [result.cards[0].facts[0]] }]
    : twoPhase === "missing"
      ? [
          {
            id: "visual",
            artworkId: result.artworkId,
            topic: "Visible detail",
            facts: ["A woman holding a parasol stands on the right."],
            visualAnchor: "Look at the woman holding a parasol on the right.",
            followUp: "",
            sources: [],
            origin: "curator",
          },
        ]
      : result.cards;
memory.addCards(availableCards);
const loop = new ContextLoop(
  memory,
  () => {},
  (url, options) => fetch(new URL(url, base), options),
);
loop.select(result.artworkId);
const instructions = systemPrompt({
  mode: "ask",
  artwork: {
    title: "A Sunday on La Grande Jatte",
    artist: "Georges Seurat",
    year: "1884–1886",
    description: "A carefully composed scene of modern leisure, made through many studies.",
  },
});
let socket;
let voice;
let creations = 0;
let toolAck = false;
let lookupCount = 0;
let followupWaited = false;
let audioBytes = 0;
let transcript = "";
let introText = "";
let introEnd = 0;
let continuationStart = 0;
let lookupStart = 0;
let progress;
let narrationSentences = 0;
let readResponses = 0;
let resolveAnswer;
let rejectAnswer;
const answer = new Promise((resolve, reject) => {
  resolveAnswer = resolve;
  rejectAnswer = reject;
});
// A failed run must not leave an unhandled rejection while connection is being established.
void answer.catch(() => {});
globalThis.WebSocket = class extends WebSocket {
  constructor(url, protocols) {
    super(url, protocols);
    socket = this;
    const send = this.send.bind(this);
    this.send = (data) => {
      if (JSON.parse(String(data)).type === "response.create") creations++;
      return send(data);
    };
    this.addEventListener("message", ({ data }) => {
      const e = JSON.parse(String(data));
      if (e.type === "error") rejectAnswer(new Error(e.error?.code || "Realtime error"));
      if (
        (e.type === "conversation.item.added" || e.type === "conversation.item.created") &&
        e.item?.type === "function_call_output"
      ) {
        toolAck = true;
        progress = JSON.parse(e.item.output).answerProgress ?? progress;
      }
      if (e.type === "response.created") {
        if (!twoPhase) transcript = "";
        if (creations > 1 && !continuationStart) continuationStart = Date.now();
      }
      if (e.type === "response.function_call_arguments.done" && e.name === "narrate_answer")
        narrationSentences = JSON.parse(e.arguments).sentences.length;
      if (twoPhase && e.type === "response.output_audio_transcript.done") {
        if (creations === 1) introText += e.transcript;
        else transcript += e.transcript;
      }
      if (
        e.type === "response.done" &&
        e.response?.status === "completed" &&
        e.response.output.some((o) => o.type === "message") &&
        !e.response.output.some((o) => o.type === "function_call")
      ) {
        if (narrationSentences) readResponses++;
        if (!narrationSentences || readResponses === narrationSentences) resolveAnswer(transcript);
      }
    });
  }
};
const originalPcm = RealtimePcm.create;
RealtimePcm.create = async (_mic, _send, playing, ended) => {
  const items = new Map();
  let endTime = 0;
  return {
    play(data) {
      audioBytes += Buffer.from(data, "base64").length;
    },
    clear() {
      return null;
    },
    close() {},
    ...(twoPhase
      ? {
          play(data, id) {
            const bytes = Buffer.from(data, "base64").length;
            audioBytes += bytes;
            const item = items.get(id) ?? { end: Math.max(Date.now(), endTime) };
            item.end += bytes / 48;
            endTime = item.end;
            items.set(id, item);
            playing(true);
          },
          finishItem(id) {
            const item = items.get(id);
            if (!item) return;
            item.timer = setTimeout(
              () => {
                items.delete(id);
                if (creations === 1) introEnd = Date.now();
                ended(id);
                if (!items.size) playing(false);
              },
              Math.max(0, item.end - Date.now()),
            );
          },
          get itemCount() {
            return items.size;
          },
          clear() {
            for (const item of items.values()) clearTimeout(item.timer);
            items.clear();
            playing(false);
            return null;
          },
          close() {
            this.clear();
          },
        }
      : {}),
  };
};
const timer = setTimeout(
  () => rejectAnswer(new Error("Context replay timed out")),
  twoPhase ? 60000 : 45000,
);
try {
  const session = await fetch(`${base}/api/realtime-session`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ instructions }),
    signal: AbortSignal.timeout(20000),
  });
  assert.equal(session.status, 200);
  const { key, model } = await session.json();
  const track = { enabled: false, stop() {} };
  voice = await RealtimeVoice.connectSocket(
    key,
    model,
    {
      onSpeaking() {},
      onThinking() {},
      onUserSpeaking() {},
      onUserText() {},
      onInterrupted() {},
      onResponseStart() {},
      onAssistantText(text) {
        if (!twoPhase) transcript += text;
      },
      onFailed() {
        rejectAnswer(new Error("Realtime disconnected"));
      },
      async onLookup(id, question, callId, signal, purpose) {
        lookupStart = Date.now();
        lookupCount++;
        assert.equal(id, result.artworkId);
        const before = creations;
        if (!twoPhase) voice.userText("Some details.");
        await new Promise((resolve) => setTimeout(resolve, 100));
        assert.equal(creations, before, "No reply may start before the pending evidence arrives");
        followupWaited = true;
        if (liveResearch) {
          if (!twoPhase) assert.equal(purpose, "new_sources");
          delivered = await loop.lookup(id, question, callId, signal, purpose);
          assert.equal(delivered?.outcome, "ready");
        }
        await voice.setContext(
          "scene",
          JSON.stringify({
            activeArtworkId: id,
            cueCards: liveResearch ? memory.cards : result.cards,
          }),
        );
        return JSON.stringify(contextToolResult(delivered));
      },
    },
    { getTracks: () => [track], getAudioTracks: () => [track] },
  );
  voice.setInstructions(instructions);
  await voice.setContext(
    "scene",
    JSON.stringify({
      activeArtworkId: result.artworkId,
      cueCards: liveResearch ? availableCards : [],
    }),
  );
  // Reproduce the previous unsupported refusal remaining in conversation history.
  for (const [role, text] of twoPhase
    ? []
    : [
        ["user", "Can you tell me about Seurat's personal life?"],
        [
          "assistant",
          liveResearch
            ? "His family supported him financially, and he ate dinner with his mother in Paris, according to the Art Institute of Chicago."
            : "I don't have verified personal-life details for Seurat, even a family story.",
        ],
      ])
    socket.send(
      JSON.stringify({
        type: "conversation.item.create",
        item: {
          type: "message",
          role,
          content: [{ type: role === "user" ? "input_text" : "output_text", text }],
        },
      }),
    );
  const question =
    twoPhase === "partial"
      ? "In two short sentences, tell me what is documented about his family's support and his close friendships. Check sources for the friendships."
      : twoPhase === "missing"
        ? "Give me a short sourced answer about his close friendships. Please check the sources."
        : liveResearch
          ? "Please find additional independent biographical sources beyond those already discussed, covering his personal life more broadly."
          : "Please check the museum sources for concrete facts about his family and personal life.";
  memory.addMessage({ role: "user", content: question, artworkId: result.artworkId });
  voice.userText(question);
  const text = await answer;
  if (twoPhase)
    console.log(
      JSON.stringify({ twoPhase, introduction: introText, progress, continuation: text }),
    );
  assert.equal(lookupCount, 1, "The continuation must reuse its research");
  assert.equal(followupWaited, true);
  assert.equal(toolAck, true, "The Realtime server must acknowledge receiving the tool result");
  assert.equal(
    creations,
    2 + narrationSentences,
    "Only the lookup, continuation and any planned speech sentences should run",
  );
  assert.ok(text.trim());
  if (!liveResearch) {
    assert.match(text, /family|mother/i);
    assert.match(text, /financial|support|dinner|meals|\bate\b|dined/i);
    assert.match(text, /Art Institute|Chicago|Grande Jatte at 100/i);
  }
  const known = new Set(result.cards.flatMap((c) => c.sources.map((s) => s.url)));
  const newSources = delivered.cards.flatMap((c) => c.sources).filter((s) => !known.has(s.url));
  if (liveResearch && !twoPhase)
    assert.ok(newSources.length, "Actual research must add a previously unsupplied source");
  if (twoPhase) {
    assert.equal(progress.plan.coverage, twoPhase);
    assert.equal(progress.plan.valid, true);
    assert.ok(introText.length, "The lookup must have a spoken introduction");
    assert.ok(
      introEnd > 0 && lookupStart < introEnd,
      "Research must run during introduction playback",
    );
    assert.ok(
      continuationStart >= introEnd,
      "The continuation must follow completed introduction playback",
    );
    if (twoPhase === "partial") {
      assert.ok(progress.plan.knownFacts.length);
      assert.match(introText, /family|support|financial/i);
      assert.doesNotMatch(
        text,
        /family.*support|middle.class/i,
        "Do not repeat the introduction's established fact",
      );
    } else {
      assert.equal(progress.plan.knownFacts.length, 0);
      assert.ok(progress.plan.visualAnchor);
      assert.match(introText, /look|notice|parasol|right/i);
    }
  }
  assert.doesNotMatch(
    text,
    /(?:no|don't have|do not have|don’t have) (?:a )?verified (?:list of )?personal.life/i,
  );
  const documentedYears = new Set(JSON.stringify(memory.cards).match(/\b(?:18|19|20)\d{2}\b/g));
  for (const year of text.match(/\b(?:18|19|20)\d{2}\b/g) ?? [])
    assert.ok(documentedYears.has(year), `The answer added an undocumented year: ${year}`);
  assert.ok(audioBytes > 0);
  console.log(
    JSON.stringify(
      {
        model,
        recordedCall,
        cardsReplayed: result.cards.length,
        liveResearch,
        twoPhase,
        introduction: introText,
        plan: progress?.plan,
        lookupDuringIntroduction: !!introEnd && lookupStart < introEnd,
        continuationAfterIntroduction: !!introEnd && continuationStart >= introEnd,
        newSources,
        toolAcknowledged: toolAck,
        followupWaited,
        lookupCount,
        responseCount: creations,
        answer: text,
      },
      null,
      2,
    ),
  );
} finally {
  clearTimeout(timer);
  loop.dispose();
  voice?.close();
  socket?.close();
  RealtimePcm.create = originalPcm;
}
