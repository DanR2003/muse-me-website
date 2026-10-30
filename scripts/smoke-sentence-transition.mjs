// Opt-in live model regression. Uses real API audio and a simulated playback clock,
// not a physical microphone or speakers. Unit tests separately cover the PCM scheduler.
import assert from "node:assert/strict";
import WebSocket from "ws";
import { RealtimeVoice } from "../src/lib/realtime.ts";
import { RealtimePcm } from "../src/lib/realtime-pcm.ts";
import { systemPrompt } from "../src/lib/guide-prompts.ts";
import { contextToolResult } from "../src/lib/context-tool.ts";
import { realtimeSpeechFixture } from "./smoke-speech-fixture.mjs";
import { parseNarration } from "../src/lib/narration.ts";
const recommendation = process.argv.includes("--recommendation");
const repetition = process.argv.includes("--repetition") || recommendation;
const turner = process.argv.includes("--turner");
const restored = process.argv.includes("--restored");
const story = process.argv.includes("--story");
const interruption = process.argv.includes("--interrupt");
let fixture,
  inputSent = false,
  speechStartedAt = 0,
  stoppedAt = 0,
  naturalEnd = 0,
  spokenText = "";
let plannedSentences = [];
let lookupAnnouncements = 0;
const selectedArtwork =
  repetition && !turner
    ? {
        id: "a-sunday-on-la-grande-jatte",
        title: "A Sunday on La Grande Jatte",
        artist: "Georges Seurat",
        year: "1884–1886",
        wall: "center",
        galleryPosition: "in front of you",
        description:
          "People relax under parasols on a grassy bank of the Seine. Seurat planned the crowd carefully and placed small dots of contrasting colours side by side, blending into luminous forms from a distance.",
      }
    : {
        id: "the-fighting-temeraire",
        title: "The Fighting Temeraire",
        artist: "J. M. W. Turner",
        year: "1839",
        wall: "right",
        galleryPosition: "on your right",
        description:
          "An old warship is towed by a steam tug across water beneath a glowing sunset.",
      };
const base = process.env.MUSE_SMOKE_URL || "http://127.0.0.1:5187";
const start = Date.now();
let voice,
  moved = false,
  transitionRequestedAt = 0,
  transitionAudioAt = 0,
  retainedEnd = 0;
let resolveTest, rejectTest;
let nextHeard;
const result = new Promise((resolve, reject) => {
  resolveTest = resolve;
  rejectTest = reject;
});
const queue = new Map();
const heard = [];
const trace = [];
let nextTime = Date.now();
function moveToSelectedArtwork() {
  moved = true;
  retainedEnd = [...queue.values()][0].end;
  void (async () => {
    await voice.setContext(
      "scene",
      JSON.stringify({
        activeArtworkId: selectedArtwork.id,
        location: "approaching artwork",
        artwork: selectedArtwork,
      }),
    );
    transitionRequestedAt = Date.now();
    voice.transitionNarration(systemPrompt({ mode: "transition", artwork: selectedArtwork }));
  })().catch(rejectTest);
}
const originalPcm = RealtimePcm.create;
RealtimePcm.create = async (_mic, send, playing, ended) => ({
  play(audio, id) {
    let item = queue.get(id);
    if (!item) {
      const start = Math.max(Date.now() + 20, nextTime);
      item = { start, end: start, timer: null, complete: false };
      queue.set(id, item);
      if (transitionRequestedAt && !transitionAudioAt) transitionAudioAt = Date.now();
      if (!story && !repetition && queue.size === 2 && !moved) moveToSelectedArtwork();
    }
    item.end += Buffer.from(audio, "base64").length / 48;
    nextTime = item.end;
    playing(true);
  },
  finishItem(id) {
    const item = queue.get(id);
    if (!item) return;
    item.complete = true;
    if (interruption && !inputSent) {
      inputSent = true;
      void (async () => {
        // A real microphone keeps sending silence. Semantic VAD can require up
        // to several seconds to close an uncertain turn; do not stop its clock at 2s.
        const speech = Buffer.concat([fixture, Buffer.alloc(384000)]);
        for (let offset = 0; offset < speech.length; offset += 1920) {
          send(speech.subarray(offset, offset + 1920).toString("base64"));
          await new Promise((resolve) => setTimeout(resolve, 40));
        }
      })().catch(rejectTest);
    }
    if (!story && repetition && !moved) moveToSelectedArtwork();
    item.timer = setTimeout(
      () => {
        queue.delete(id);
        ended(id);
        if (!queue.size) playing(false);
      },
      Math.max(0, item.end - Date.now()),
    );
  },
  get itemCount() {
    return queue.size;
  },
  get itemIds() {
    return [...queue.keys()];
  },
  retainCurrent() {
    const keep = queue.keys().next().value || null;
    trace.push({ event: "retain", keep, items: [...queue.keys()] });
    const discarded = [];
    for (const [id, item] of queue)
      if (id !== keep) {
        clearTimeout(item.timer);
        queue.delete(id);
        discarded.push(id);
      }
    nextTime = queue.get(keep)?.end || Date.now();
    return { keep, discarded };
  },
  clear() {
    const current = queue.entries().next().value;
    const heard = current
      ? { id: current[0], ms: Math.floor(Math.max(0, Date.now() - current[1].start)) }
      : null;
    if (interruption && speechStartedAt && current) {
      stoppedAt = Date.now();
      naturalEnd = current[1].end;
    }
    for (const item of queue.values()) clearTimeout(item.timer);
    queue.clear();
    nextTime = Date.now();
    playing(false);
    return heard;
  },
  close() {
    for (const item of queue.values()) clearTimeout(item.timer);
    queue.clear();
  },
});
globalThis.WebSocket = class extends WebSocket {
  send(data) {
    const event = JSON.parse(String(data));
    if (event.type === "response.create")
      trace.push({ event: "request", instructions: event.response?.instructions?.slice(0, 100) });
    super.send(data);
  }
  constructor(url, protocols) {
    super(url, protocols);
    this.addEventListener("message", ({ data }) => {
      const event = JSON.parse(String(data));
      if (event.type === "input_audio_buffer.speech_started" && interruption)
        speechStartedAt = Date.now();
      if (
        interruption &&
        (event.type?.startsWith("input_audio_buffer.speech_") ||
          event.type === "conversation.item.input_audio_transcription.completed")
      )
        trace.push({ event: event.type, item: event.item_id, text: event.transcript });
      if (event.type === "response.function_call_arguments.done" && event.name === "narrate_answer")
        plannedSentences = parseNarration(event.arguments).sentences;
      if (event.type === "response.output_audio_transcript.done")
        trace.push({ event: "generated", id: event.item_id, text: event.transcript });
      if (event.type === "error" && event.error?.code !== "response_cancel_not_active")
        rejectTest(new Error(event.error?.code || "Realtime error"));
    });
  }
};
const timeout = setTimeout(
  () => rejectTest(new Error("Narration test timed out")),
  story ? 150000 : recommendation ? 60000 : 40000,
);
try {
  if (interruption)
    fixture = await realtimeSpeechFixture(base, "Wait, I mean the house near the harbour.");
  const response = await fetch(`${base}/api/realtime-session`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      instructions:
        "You are an English museum guide. Speak exactly one concise sentence per response. Do not call tools.",
    }),
  });
  assert.equal(response.status, 200);
  const { key, model } = await response.json();
  const track = { enabled: false, stop() {} };
  voice = await RealtimeVoice.connectSocket(
    key,
    model,
    {
      onSpeaking() {},
      onThinking() {},
      onUserSpeaking() {},
      onUserText(text) {
        if (!interruption) return;
        spokenText = text;
        voice.respond(
          'Use narrate_answer for exactly one sentence: "Thanks for clarifying that you mean the house near the harbour."',
        );
      },
      onInterrupted() {},
      onResponseStart() {},
      onFailed() {
        rejectTest(new Error("Disconnected"));
      },
      onLookup: async (artworkId, question, _callId, signal, purpose) => {
        if (!story) return null;
        lookupAnnouncements++;
        const response = await fetch(`${base}/api/context`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ artworkId, question, purpose }),
          signal,
        });
        assert.equal(response.status, 200, "Research must return evidence or an explicit outcome");
        return JSON.stringify(contextToolResult(await response.json()));
      },
      onAssistantText(text) {
        heard.push(text);
        nextHeard?.();
        if (
          heard.length ===
            (interruption ? 1 : story ? plannedSentences.length + lookupAnnouncements : 2) &&
          (!story || plannedSentences.length > 0)
        )
          resolveTest();
      },
    },
    { getTracks: () => [track], getAudioTracks: () => [track] },
  );
  await voice.setContext(
    "scene",
    JSON.stringify({
      activeArtworkId: story ? selectedArtwork.id : null,
      location: story ? "viewing artwork" : "gallery room",
      artwork: story ? selectedArtwork : null,
      room: [
        selectedArtwork,
        ...(recommendation
          ? [
              {
                id: "girl-with-a-pearl-earring",
                title: "Girl with a Pearl Earring",
                artist: "Johannes Vermeer",
                year: "c. 1665",
                wall: "left",
                description:
                  "An intimate portrait-like tronie, with a young woman looking over her shoulder, a blue and yellow headscarf and a bright earring against a dark background.",
              },
            ]
          : []),
      ],
    }),
  );
  voice.setInstructions(
    systemPrompt(
      story
        ? { mode: "ask", artwork: selectedArtwork }
        : {
            mode: "chat",
            room: [selectedArtwork],
            ...(restored
              ? {
                  notes: [
                    "Can you tell me more?",
                    "Can you tell me more about his personal life?",
                    "When was Napoleon's time?",
                    "What are the two ships there?",
                    "What's the meaning behind it?",
                  ],
                }
              : {}),
          },
    ),
  );
  if (restored)
    await voice.setContext(
      "visit",
      JSON.stringify({
        messages: [
          { role: "user", content: "What's the meaning behind it?" },
          {
            role: "assistant",
            content:
              "Turner’s The Fighting Temeraire from 1839 shows the old warship being towed by steam power, a symbolic farewell to the age of sail. The sunset creates a calm but melancholic mood. If you would like, I can describe a small detail in the sky.",
          },
        ],
      }),
    );
  if (interruption)
    voice.speakText(
      "The old ship is crossing the water beneath a luminous sky, while its reflection breaks into gold across the river. Beyond it, the clouds spread in layers of orange and pink, giving the scene a calm and reflective atmosphere. The steam tug is moving steadily ahead, pulling the larger vessel toward a different future.",
    );
  else if (story)
    voice.userText(
      "Describe this painting in detail and tell me its story. Use the supplied description and visual interpretation to give a rich account, not a short summary.",
    );
  else if (repetition)
    voice.userText(
      recommendation
        ? "Can you recommend me a painting? I enjoy intimate portraits."
        : turner
          ? "Who's the painting on the right?"
          : "What is in the middle of the gallery right in front?",
    );
  else
    voice.transitionNarration(
      "Describe how to look at paintings. Give one complete sentence of roughly 25 words per response, with a distinct idea in each sentence.",
      3,
    );
  await result;
  if (interruption) {
    assert.match(spokenText, /house|harbo[u]?r/i);
    assert.ok(
      stoppedAt && stoppedAt - speechStartedAt < 100,
      "Playback must stop as soon as the real VAD event arrives",
    );
    assert.ok(
      naturalEnd - stoppedAt > 1000,
      "Speech must interrupt before the old answer naturally ends",
    );
    assert.equal(heard.length, 1, "The interrupted answer must not finish or resume");
    assert.match(heard[0], /clarifying|harbo[u]?r/i);
  } else if (story) {
    assert.ok(
      plannedSentences.length >= 5,
      "A requested detailed account needs a substantial story plan",
    );
    assert.ok(
      heard.join(" ").split(/\s+/).length >= 90,
      "The spoken account must be much richer than one or two sentences",
    );
    const normalize = (text) =>
      text
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim();
    assert.deepEqual(
      heard.slice(lookupAnnouncements).map(normalize),
      plannedSentences.map(normalize),
      "Read each prepared sentence once without rewriting the opening",
    );
  } else {
    assert.equal(moved, true);
    assert.ok(
      transitionRequestedAt < retainedEnd,
      "Transition must be requested while the first sentence is still playing",
    );
    assert.ok(
      transitionAudioAt < retainedEnd,
      "New artwork audio must be buffered before the old sentence ends",
    );
    if (!recommendation)
      assert.match(
        heard[1],
        repetition
          ? /dots|colou?r|marks|brushstrokes|closer|move|approach|light|sunset|water|sky/i
          : /Turner|Temeraire|sunset|warship|tug/i,
      );
    if (recommendation) {
      assert.match(heard[0], /Vermeer|Pearl Earring/i);
      assert.match(
        heard[1],
        /Seurat|Grande Jatte/i,
        "Changing away from the recommendation must identify the actual selected painting",
      );
      assert.doesNotMatch(heard[1], /Vermeer|Pearl Earring|Turner|Temeraire/i);
      assert.ok(
        heard[0].split(/\s+/).length <= 40,
        "Only one recommendation sentence may survive selection",
      );
    } else if (repetition) {
      assert.match(heard[0], turner ? /Turner|Temeraire/i : /Seurat|Grande Jatte/i);
      assert.doesNotMatch(
        heard[1],
        turner
          ? /Turner|Temeraire|1839|on your right|if you.d like|let me think/i
          : /Seurat|Grande Jatte|1884|let me think|right in front/i,
        "The bridge must add a detail, not re-identify the painting or answer the old question",
      );
    }
  }
  const requestCount = trace.filter((entry) => entry.event === "request").length;
  await voice.setContext(
    "scene",
    JSON.stringify({
      activeArtworkId: selectedArtwork.id,
      location: "viewing artwork",
      artwork: selectedArtwork,
    }),
  );
  await new Promise((resolve) => setTimeout(resolve, 1000));
  assert.equal(
    trace.filter((entry) => entry.event === "request").length,
    requestCount,
    "Arrival and playback completion must not start more responses",
  );
  assert.equal(
    heard.length,
    interruption ? 1 : story ? plannedSentences.length + lookupAnnouncements : 2,
    "The unheard old continuation must not be delivered to visit memory",
  );
  if (recommendation) {
    voice.setInstructions(systemPrompt({ mode: "ask", artwork: selectedArtwork }));
    const followup = new Promise((resolve) => {
      nextHeard = () => {
        if (heard.length === 3) resolve();
      };
    });
    voice.userText("So I am looking currently into some other painting.");
    await followup;
    nextHeard = null;
    assert.match(
      heard[2],
      /Seurat|Grande Jatte/i,
      "A correction must acknowledge the open painting, not offer another recommendation",
    );
    assert.doesNotMatch(heard[2], /Vermeer|Pearl Earring|Turner|Temeraire/i);
    assert.doesNotMatch(heard[2], /scene is|context says|activeArtworkId|reference data/i);
  }
  console.log(
    JSON.stringify({
      status: "passed",
      ...(interruption
        ? {
            vadToPlaybackStopMs: stoppedAt - speechStartedAt,
            oldAudioRemainingMs: Math.round(naturalEnd - stoppedAt),
            spokenText,
          }
        : {}),
      scenario: recommendation
        ? "Vermeer recommendation then Seurat selection and visual correction"
        : interruption
          ? "real VAD interruption and reply"
          : story
            ? "requested rich description, ordered sentences and silence"
            : repetition
              ? "question then selection, single bridge and silence"
              : "discard buffered continuation",
      transitionPreparedBeforeSentenceEndedMs: Math.round(retainedEnd - transitionRequestedAt),
      transitionAudioBufferedBeforeSentenceEndedMs: Math.round(retainedEnd - transitionAudioAt),
      heard,
      elapsedMs: Date.now() - start,
    }),
  );
} catch (error) {
  console.log(
    JSON.stringify({
      heard,
      trace,
      plannedSentences,
      lookupAnnouncements,
      transitionRequestedAt,
      retainedEnd,
    }),
  );
  throw error;
} finally {
  clearTimeout(timeout);
  voice?.close();
  RealtimePcm.create = originalPcm;
}
