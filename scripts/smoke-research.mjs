// Opt-in live regression: actual RealtimeVoice + research endpoint + spoken English answers.
// Uses API credit. Audio is counted, not played; no key or token is printed.
import assert from "node:assert/strict";
import WebSocket from "ws";
import { RealtimeVoice } from "../src/lib/realtime.ts";
import { RealtimePcm } from "../src/lib/realtime-pcm.ts";
import { GuideMemory } from "../src/lib/guide-memory.ts";
import { ContextLoop } from "../src/lib/context-loop.ts";
import { formatCueCards } from "../src/lib/guide-context.ts";
import { systemPrompt } from "../src/lib/guide-prompts.ts";
import { speechFixture } from "./smoke-speech-fixture.mjs";

const base = process.env.MUSE_SMOKE_URL || "http://127.0.0.1:5187";
const artworkId = "girl-with-a-pearl-earring";
const spoken = process.argv.includes("--spoken");
let appendAudio;
let spokenTranscript = "";
const instructions = systemPrompt({
  mode: "ask",
  artwork: {
    title: "Girl with a Pearl Earring",
    artist: "Johannes Vermeer",
    year: "c. 1665",
    description:
      "A tronie painted by Johannes Vermeer around 1665, in the Mauritshuis collection in The Hague.",
  },
});
const memory = new GuideMemory();
let voice;
let socket;
let currentTurn;
let transcript = "";
let audioBytes = 0;
let lookups = 0;
let failResearch = false;
let autoResponse;
const announcements = [];
const sourceUrls = new Set();
const loop = new ContextLoop(
  memory,
  () => {
    if (voice) void voice.setContext("scene", scene()).catch(() => {});
  },
  (url, options) => fetch(new URL(url, base), options),
);
loop.select(artworkId);
function scene() {
  return JSON.stringify({
    activeArtworkId: artworkId,
    cueCards: JSON.parse(formatCueCards(memory.cards, artworkId)),
  });
}
globalThis.WebSocket = class extends WebSocket {
  constructor(url, protocols) {
    super(url, protocols);
    socket = this;
    this.addEventListener("message", ({ data }) => {
      const event = JSON.parse(String(data));
      if (event.type === "session.created")
        autoResponse = event.session?.audio?.input?.turn_detection?.create_response;
      if (event.type === "error")
        currentTurn?.reject(
          new Error(`Realtime command failed: ${event.error?.code || "unknown"}`),
        );
      if (event.type !== "response.done") return;
      const output = event.response?.output ?? [];
      if (
        event.response?.status === "completed" &&
        output.some((item) => item.type === "message") &&
        !output.some((item) => item.type === "function_call")
      ) {
        currentTurn?.resolve(transcript);
      }
    });
  }
};
const createPcm = RealtimePcm.create;
RealtimePcm.create = async (_mic, send) => {
  appendAudio = send;
  return {
    play(audio) {
      audioBytes += Buffer.from(audio, "base64").length;
    },
    clear() {
      return null;
    },
    close() {},
  };
};
async function ask(question, audio) {
  loop.beginTurn();
  if (!audio) memory.addMessage({ role: "user", content: question, artworkId });
  await voice.setContext("scene", scene());
  transcript = "";
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Research conversation timed out")), 45000);
    currentTurn = {
      resolve(text) {
        clearTimeout(timer);
        currentTurn = null;
        memory.addMessage({ role: "assistant", content: text, artworkId });
        resolve(text);
      },
      reject(error) {
        clearTimeout(timer);
        currentTurn = null;
        reject(error);
      },
    };
    if (audio) {
      appendAudio(audio.toString("base64"));
      socket.send(JSON.stringify({ type: "input_audio_buffer.commit" }));
    } else voice.userText(question);
  });
}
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
      onUserText(text) {
        spokenTranscript = text;
        memory.addMessage({ role: "user", content: text, artworkId });
        voice.respond(instructions);
      },
      onInterrupted() {},
      onResponseStart() {},
      onAssistantText(text) {
        transcript += `${text} `;
      },
      onFailed() {
        currentTurn?.reject(new Error("Realtime disconnected"));
      },
      async onLookup(id, question) {
        assert.equal(id, artworkId, "Tool must use the active artwork ID");
        lookups++;
        if (failResearch) throw new Error("Injected research outage");
        const result = await loop.lookup(id, question);
        assert.equal(result?.status, "researched", "The live research endpoint must find evidence");
        assert.ok(
          result.cards.some((card) => card.sources.some((source) => source.title.includes(" "))),
          "Research must retain readable page titles",
        );
        announcements.push(transcript);
        assert.match(
          transcript,
          /check|research|look|search|moment/i,
          "A real lookup needs a spoken acknowledgement before the final answer",
        );
        for (const card of result.cards)
          for (const source of card.sources) sourceUrls.add(source.url);
        return JSON.stringify(result);
      },
    },
    { getTracks: () => [track], getAudioTracks: () => [track] },
  );
  assert.equal(autoResponse, false, "VAD must wait for transcript routing before answering");
  const knownAnswer = await ask("Who painted this work?");
  assert.match(knownAnswer, /Vermeer/i);
  assert.equal(lookups, 0, "Known facts must not trigger research");
  assert.doesNotMatch(knownAnswer, /let me check|I will check|I’ll check|researching|one moment/i);
  const question =
    "What did Girl in the Spotlight discover about the background, and which methods established those findings?";
  const fixture = spoken ? await speechFixture(question) : undefined;
  const answer = await ask(question, fixture);
  if (spoken) assert.match(spokenTranscript, /background|Spotlight/i);
  assert.match(answer, /green/i);
  assert.match(answer, /curtain/i);
  assert.match(answer, /imag|scan|microscop|analy|infrared|X-ray|technique/i);
  const firstLookups = lookups;
  const reusedAnswer = await ask("What colour was the curtain? Briefly.");
  assert.match(reusedAnswer, /green/i);
  assert.equal(lookups, firstLookups, "Previously researched facts must be reused");
  assert.doesNotMatch(reusedAnswer, /let me check|I will check|I’ll check|researching|one moment/i);
  const citation = await ask("Which source supports that information?");
  assert.match(citation, /Mauritshuis/i);
  assert.equal(lookups, firstLookups, "Citations must refer to the evidence just used");
  failResearch = true;
  const unavailable = await ask(
    "What exact date did Vermeer finish this painting? Verify new sources before answering.",
  );
  assert.match(unavailable, /cannot|can.t|unable|unavailable|couldn.t|not able|not.*verif/i);
  assert.match(
    unavailable,
    /right now|currently|at the moment|unavailable|cannot.*verif|can.t.*check|couldn.t.*verif/i,
    "Technical failure must be acknowledged as inability to check now",
  );
  assert.ok(audioBytes > 0, "Realtime must generate speech, not only text");
  console.log(
    JSON.stringify(
      {
        status: "passed",
        input: spoken ? "synthesized English speech" : "text",
        ...(spoken ? { spokenTranscript } : {}),
        knownAnswer,
        answer,
        announcements,
        reusedAnswer,
        citation,
        unavailable,
        lookups,
        sources: [...sourceUrls],
        audioBytes,
      },
      null,
      2,
    ),
  );
} finally {
  loop.dispose();
  voice?.close();
  socket?.close();
  RealtimePcm.create = createPcm;
}
