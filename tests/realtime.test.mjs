import test from "node:test";
import assert from "node:assert/strict";
import { RealtimeVoice, requestRealtimeMicrophone } from "../src/lib/realtime.ts";
import { realtimeErrorMessage } from "../src/lib/realtime-status.ts";
import { RealtimePcm } from "../src/lib/realtime-pcm.ts";

class Channel extends EventTarget {
  readyState = "open";
  sent = [];
  autoAcknowledgeTools = true;
  send(value) {
    const event = JSON.parse(value);
    this.sent.push(event);
    if (this.autoAcknowledgeTools && event.item?.type === "function_call_output")
      queueMicrotask(() => this.emit({ type: "conversation.item.added", item: event.item }));
  }
  close() {
    this.readyState = "closed";
  }
  emit(data) {
    this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(data) }));
  }
}

async function setup(overrides = {}, preacquire = false, beforeSessionCreated, signal) {
  const channel = new Channel();
  let stopped = false;
  let permissionRequests = 0;
  const track = {
    enabled: false,
    stop() {
      stopped = true;
    },
  };
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      mediaDevices: {
        getUserMedia: async () => {
          permissionRequests++;
          track.enabled = true;
          return { getTracks: () => [track], getAudioTracks: () => [track] };
        },
      },
    },
  });
  globalThis.RTCPeerConnection = class extends EventTarget {
    addTrack() {}
    createDataChannel() {
      return channel;
    }
    async createOffer() {
      return { sdp: "offer" };
    }
    async setLocalDescription() {}
    async setRemoteDescription() {
      if (beforeSessionCreated) beforeSessionCreated(channel);
      else channel.emit({ type: "session.created" });
    }
    close() {}
  };
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response("answer");
  try {
    const mic = preacquire ? await requestRealtimeMicrophone() : undefined;
    const voice = await RealtimeVoice.connect(
      "ephemeral-test-key",
      {
        onSpeaking() {},
        onThinking() {},
        onUserSpeaking() {},
        onUserText() {},
        onFailed() {},
        onAssistantText() {},
        onInterrupted() {},
        onResponseStart() {},
        onLookup: async () => "facts",
        ...overrides,
      },
      mic,
      signal,
    );
    return { voice, channel, track, permissionRequests, stopped: () => stopped };
  } finally {
    globalThis.fetch = oldFetch;
  }
}

test("an open data channel cannot expose the voice until the model session is ready", async () => {
  let channel;
  let connected = false;
  const pending = setup({}, false, (value) => {
    channel = value;
  }).then((result) => {
    connected = true;
    return result;
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(channel.readyState, "open");
  assert.equal(connected, false);
  channel.emit({ type: "session.created" });
  const { voice } = await pending;
  assert.equal(connected, true);
  voice.close();
});

test("a shorter startup deadline closes a stalled WebRTC session without waiting for its default timeout", async () => {
  let channel;
  const controller = new AbortController();
  const started = Date.now();
  await assert.rejects(
    setup(
      {},
      true,
      (value) => {
        channel = value;
        setTimeout(() => controller.abort(), 25);
      },
      controller.signal,
    ),
    /closed|cancelled/i,
  );
  assert.equal(channel.readyState, "closed");
  assert.ok(Date.now() - started < 1000);
});

test("automatic tool selection waits for a chosen lookup and handles response.done calls", async () => {
  let complete;
  let calls = 0;
  const { voice, channel } = await setup({
    onLookup: () => {
      calls++;
      return new Promise((resolve) => {
        complete = resolve;
      });
    },
  });
  voice.userText("Što je istraživanje otkrilo?");
  assert.equal(channel.sent.at(-1).response.tool_choice, "required");
  channel.emit({ type: "response.created" });
  const call = {
    type: "function_call",
    name: "lookup_artwork_context",
    call_id: "research",
    arguments: '{"artworkId":"a","question":"Findings and methods"}',
  };
  channel.emit({ type: "response.done", response: { status: "completed", output: [call] } });
  assert.equal(channel.sent.filter((e) => e.type === "response.create").length, 1);
  channel.emit({
    type: "response.function_call_arguments.done",
    ...call,
    type: "response.function_call_arguments.done",
  });
  assert.equal(calls, 1, "alternate completion events must not duplicate research");
  complete(
    '{"status":"researched","cards":[{"facts":["A verified finding"],"sources":[{"title":"Museum","url":"https://www.mauritshuis.nl/test"}]}]}',
  );
  await new Promise((resolve) => setImmediate(resolve));
  const messages = channel.sent;
  assert.equal(messages.at(-2).item.type, "function_call_output");
  assert.equal(messages.at(-1).type, "response.create");
  assert.deepEqual(
    messages.at(-1).response?.tool_choice,
    { type: "function", name: "narrate_answer" },
    "the grounded answer must use the same sentence playback as other answers",
  );
  assert.deepEqual(
    messages.at(-1).response.tools.map((tool) => tool.name),
    ["narrate_answer"],
    "A long answer is allowed without reopening research",
  );
  voice.close();
});

test("the result must be acknowledged before the tool resumes the guide", async () => {
  const { voice, channel } = await setup({
    onLookup: async () => '{"status":"not_found","sourcesChecked":true}',
  });
  channel.autoAcknowledgeTools = false;
  channel.emit({
    type: "response.function_call_arguments.done",
    name: "lookup_artwork_context",
    call_id: "receipt",
    arguments: '{"artworkId":"a","question":"Unknown detail?"}',
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(
    channel.sent.some((e) => e.type === "response.create"),
    false,
  );
  const output = channel.sent.find((e) => e.item?.type === "function_call_output");
  channel.emit({ type: "conversation.item.added", item: output.item });
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(channel.sent.at(-1).response.tool_choice, {
    type: "function",
    name: "narrate_answer",
  });
  assert.deepEqual(
    channel.sent.at(-1).response.tools.map((tool) => tool.name),
    ["narrate_answer"],
  );
  assert.match(
    channel.sent.at(-1).response.instructions,
    /search completed but found no verified information/,
  );
  voice.close();
});

test("a rejected result cannot trigger an answer as if the evidence arrived", async () => {
  let failure;
  const { voice, channel } = await setup({
    onLookup: async () => '{"status":"ready"}',
    onFailed: (message) => {
      failure = message;
    },
  });
  channel.autoAcknowledgeTools = false;
  channel.emit({
    type: "response.function_call_arguments.done",
    name: "lookup_artwork_context",
    call_id: "rejected",
    arguments: '{"artworkId":"a","question":"Unknown detail?"}',
  });
  await new Promise((resolve) => setImmediate(resolve));
  const output = channel.sent.find((e) => e.item?.type === "function_call_output");
  channel.emit({ type: "error", error: { event_id: output.event_id, code: "invalid_value" } });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(
    channel.sent.some((e) => e.type === "response.create"),
    false,
  );
  assert.match(failure, /could not be delivered/);
  assert.equal(channel.readyState, "closed");
});

test("research purpose reaches the application independently of the question wording", async () => {
  let received;
  const { voice, channel } = await setup({
    onLookup: async (...args) => {
      received = args;
      return '{"status":"not_found","purpose":"new_sources","sourcesChecked":true}';
    },
  });
  channel.emit({
    type: "response.function_call_arguments.done",
    name: "lookup_artwork_context",
    call_id: "additional",
    arguments: '{"artworkId":"a","question":"A self-contained topic","purpose":"new_sources"}',
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(received[4], "new_sources");
  assert.ok(received[3] instanceof AbortSignal);
  assert.match(
    channel.sent.at(-1).response.instructions,
    /without finding additional verified sources/,
  );
  voice.close();
});

test("research runs during the verified introduction and continuation waits for playback", async () => {
  let finish;
  let started = false;
  const { voice, channel } = await setup({
    onLookup: () => {
      started = true;
      return new Promise((resolve) => {
        finish = resolve;
      });
    },
  });
  const context = voice.setContext(
    "scene",
    JSON.stringify({
      activeArtworkId: "a",
      cueCards: [{ id: "known", origin: "curator", facts: ["A verified detail."] }],
    }),
  );
  channel.emit({ type: "conversation.item.added", item: channel.sent.at(-1).item });
  await context;
  voice.userText("Tell me this detail and another one.");
  channel.emit({ type: "response.created" });
  channel.emit({
    type: "response.output_audio_transcript.done",
    item_id: "intro",
    transcript: "A verified detail; I will check the remaining part.",
  });
  channel.emit({ type: "output_audio_buffer.started" });
  channel.emit({
    type: "response.function_call_arguments.done",
    name: "lookup_artwork_context",
    call_id: "two-phase",
    arguments: JSON.stringify({
      artworkId: "a",
      question: "The remaining part?",
      purpose: "fill_gap",
      answerPlan: {
        coverage: "partial",
        knownFacts: [{ cardId: "known", factIndex: 0 }],
        visualCardId: null,
      },
    }),
  });
  assert.equal(started, true, "Research starts before the introduction finishes");
  channel.emit({ type: "response.done", response: { status: "completed", output: [] } });
  finish('{"status":"ready","cards":[]}');
  await new Promise((resolve) => setImmediate(resolve));
  const output = channel.sent.find((e) => e.item?.call_id === "two-phase");
  const progress = JSON.parse(output.item.output).answerProgress;
  assert.equal(progress.plan.knownFacts[0].text, "A verified detail.");
  assert.equal(progress.introduction[0].heard, false);
  assert.equal(channel.sent.filter((e) => e.type === "response.create").length, 1);
  channel.emit({ type: "output_audio_buffer.stopped" });
  assert.equal(channel.sent.filter((e) => e.type === "response.create").length, 2);
  assert.equal(channel.sent.at(-1).response.metadata.research_turn_id, "two-phase");
  assert.match(channel.sent.at(-1).response.instructions, /"heard":true/);
  assert.match(channel.sent.at(-1).response.instructions, /do not repeat its facts/);
  voice.close();
});

test("an immediate result still captures an introduction generated after the tool call", async () => {
  const { voice, channel } = await setup({
    onLookup: async () => '{"status":"not_found","sourcesChecked":true}',
  });
  channel.emit({ type: "response.created" });
  channel.emit({
    type: "response.function_call_arguments.done",
    name: "lookup_artwork_context",
    call_id: "fast",
    arguments: '{"artworkId":"a","question":"Unknown detail?"}',
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(
    channel.sent.some((e) => e.item?.type === "function_call_output"),
    false,
  );
  channel.emit({
    type: "response.output_audio_transcript.done",
    item_id: "intro",
    transcript: "I will check that detail.",
  });
  channel.emit({ type: "response.done", response: { status: "completed", output: [] } });
  await new Promise((resolve) => setImmediate(resolve));
  const output = channel.sent.find((e) => e.item?.call_id === "fast");
  assert.equal(
    JSON.parse(output.item.output).answerProgress.introduction[0].text,
    "I will check that detail.",
  );
  voice.close();
});

test("an interruption while the result is being acknowledged releases only the new question", async () => {
  const { voice, channel } = await setup({ onLookup: async () => '{"status":"ready"}' });
  channel.autoAcknowledgeTools = false;
  channel.emit({
    type: "response.function_call_arguments.done",
    name: "lookup_artwork_context",
    call_id: "old",
    arguments: '{"artworkId":"a","question":"Previous topic?"}',
  });
  await new Promise((resolve) => setImmediate(resolve));
  const output = channel.sent.find((e) => e.item?.call_id === "old");
  channel.emit({ type: "input_audio_buffer.speech_started" });
  channel.emit({ type: "input_audio_buffer.speech_stopped" });
  channel.emit({
    type: "conversation.item.input_audio_transcription.completed",
    transcript: "The new question.",
  });
  voice.respond("Answer the new question.");
  channel.emit({ type: "conversation.item.added", item: output.item });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(channel.sent.at(-1).response.instructions, "Answer the new question.");
  assert.equal(channel.sent.filter((e) => e.type === "response.create").length, 1);
  voice.close();
});

test("a second speech onset before the first transcript prevents an answer until both parts arrive", async () => {
  let voice;
  const fragments = [];
  const result = await setup({
    onUserText: (text) => {
      fragments.push(text);
      voice.respond(fragments.join(" "));
    },
  });
  voice = result.voice;
  const { channel } = result;
  channel.emit({ type: "input_audio_buffer.speech_started", item_id: "first" });
  channel.emit({ type: "input_audio_buffer.speech_stopped", item_id: "first" });
  channel.emit({ type: "input_audio_buffer.speech_started", item_id: "clarification" });
  channel.emit({
    type: "conversation.item.input_audio_transcription.completed",
    item_id: "first",
    transcript: "Tell me about his last house.",
  });
  assert.equal(
    channel.sent.filter((event) => event.type === "response.create").length,
    0,
    "Do not start answering while the visitor adds the clarification",
  );
  channel.emit({ type: "input_audio_buffer.speech_stopped", item_id: "clarification" });
  assert.equal(
    channel.sent.filter((event) => event.type === "response.create").length,
    0,
    "VAD end alone is not enough; the clarification transcript is still missing",
  );
  channel.emit({
    type: "conversation.item.input_audio_transcription.completed",
    item_id: "clarification",
    transcript: "Near the harbour.",
  });
  assert.equal(channel.sent.filter((event) => event.type === "response.create").length, 1);
  assert.equal(
    channel.sent.at(-1).response.instructions,
    "Tell me about his last house. Near the harbour.",
  );
  voice.close();
});

test("a transcript arriving before semantic VAD end is released once speech stops", async () => {
  let voice;
  const result = await setup({ onUserText: (text) => voice.respond(text) });
  voice = result.voice;
  const { channel } = result;
  channel.emit({ type: "input_audio_buffer.speech_started", item_id: "early-asr" });
  channel.emit({
    type: "conversation.item.input_audio_transcription.completed",
    item_id: "early-asr",
    transcript: "Near the harbour.",
  });
  assert.equal(channel.sent.filter((event) => event.type === "response.create").length, 0);
  channel.emit({ type: "input_audio_buffer.speech_stopped", item_id: "early-asr" });
  assert.equal(channel.sent.filter((event) => event.type === "response.create").length, 1);
  assert.equal(channel.sent.at(-1).response.instructions, "Near the harbour.");
  voice.close();
});

test("speech onset stops buffered audio immediately and ignores its late audio and transcript", async () => {
  let interrupted = 0,
    stopped = false;
  const played = [],
    heard = [];
  const { voice, channel } = await setup({
    onInterrupted: () => interrupted++,
    onAssistantText: (text) => heard.push(text),
  });
  voice.pcm = {
    itemIds: ["old", "queued"],
    play: (_audio, id) => played.push(id),
    finishItem() {},
    clear() {
      stopped = true;
      voice.playing = false;
      return { id: "old", ms: 450 };
    },
    close() {},
  };
  voice.respond("A long answer.");
  channel.emit({ type: "response.created" });
  channel.emit({ type: "response.output_item.added", item: { id: "old" } });
  channel.emit({ type: "output_audio_buffer.started" });
  channel.emit({
    type: "response.done",
    response: { status: "completed", output: [{ id: "old", type: "message" }] },
  });
  channel.emit({ type: "input_audio_buffer.speech_started", item_id: "question" });
  assert.equal(stopped, true, "Playback stops on speech onset, before any transcript arrives");
  assert.equal(interrupted, 1, "Playing state is captured before clearing the audio queue");
  assert.ok(channel.sent.some((event) => event.type === "response.cancel"));
  assert.ok(
    channel.sent.some(
      (event) =>
        event.type === "conversation.item.truncate" &&
        event.item_id === "old" &&
        event.audio_end_ms === 450,
    ),
  );
  channel.emit({ type: "response.output_audio.delta", item_id: "old", delta: "AAAA" });
  channel.emit({ type: "response.output_audio.delta", item_id: "queued", delta: "AAAA" });
  channel.emit({
    type: "response.output_audio_transcript.done",
    item_id: "old",
    transcript: "The unheard old ending.",
  });
  assert.deepEqual(played, []);
  assert.deepEqual(heard, []);
  voice.close();
});

test("a cancelled generation cannot restart playback from late chunks while the visitor speaks", async () => {
  const { voice, channel } = await setup();
  const played = [];
  voice.pcm = { play: (_audio, id) => played.push(id), clear: () => null, close() {} };
  voice.respond("Old response.");
  channel.emit({ type: "response.created" });
  channel.emit({ type: "input_audio_buffer.speech_started", item_id: "correction" });
  channel.emit({ type: "response.output_audio.delta", item_id: "late-new-item", delta: "AAAA" });
  assert.deepEqual(played, []);
  channel.emit({
    type: "response.done",
    response: { status: "cancelled", output: [{ id: "late-new-item", type: "message" }] },
  });
  channel.emit({ type: "response.output_audio.delta", item_id: "late-new-item", delta: "AAAA" });
  assert.deepEqual(played, []);
  voice.close();
});

test("missing knowledge uses a real visual anchor and a failed lookup preserves that boundary", async () => {
  const { voice, channel } = await setup({
    onLookup: async () => {
      throw new Error("Research unavailable");
    },
  });
  const scene = voice.setContext(
    "scene",
    JSON.stringify({
      activeArtworkId: "a",
      cueCards: [
        {
          id: "visual",
          origin: "curator",
          facts: ["A visible feature."],
          lookAt: "Look at the foreground.",
        },
      ],
    }),
  );
  channel.emit({ type: "conversation.item.added", item: channel.sent.at(-1).item });
  await scene;
  voice.userText("An unknown historical detail?");
  channel.emit({ type: "response.created" });
  channel.emit({
    type: "response.output_audio_transcript.done",
    item_id: "intro",
    transcript: "I'll check that detail; look at the foreground while I do.",
  });
  channel.emit({ type: "output_audio_buffer.started" });
  channel.emit({
    type: "response.function_call_arguments.done",
    name: "lookup_artwork_context",
    call_id: "missing",
    arguments: JSON.stringify({
      artworkId: "a",
      question: "An unknown historical detail?",
      answerPlan: { coverage: "missing", knownFacts: [], visualCardId: "visual" },
    }),
  });
  channel.emit({ type: "response.done", response: { status: "completed", output: [] } });
  await new Promise((resolve) => setImmediate(resolve));
  const output = JSON.parse(channel.sent.find((e) => e.item?.call_id === "missing").item.output);
  assert.equal(output.status, "unavailable");
  assert.equal(output.answerProgress.plan.coverage, "missing");
  assert.equal(output.answerProgress.plan.visualAnchor, "Look at the foreground.");
  assert.deepEqual(output.answerProgress.plan.knownFacts, []);
  assert.equal(channel.sent.filter((e) => e.type === "response.create").length, 1);
  channel.emit({ type: "output_audio_buffer.stopped" });
  assert.match(channel.sent.at(-1).response.instructions, /cannot verify/);
  assert.match(channel.sent.at(-1).response.instructions, /ONLY to the still-unanswered part/);
  voice.close();
});

test("a result arriving after introduction playback records it as heard", async () => {
  let finish;
  const { voice, channel } = await setup({
    onLookup: () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  });
  channel.emit({ type: "response.created" });
  channel.emit({
    type: "response.output_audio_transcript.done",
    item_id: "intro",
    transcript: "I'll check that detail.",
  });
  channel.emit({ type: "output_audio_buffer.started" });
  channel.emit({
    type: "response.function_call_arguments.done",
    name: "lookup_artwork_context",
    call_id: "slow",
    arguments: '{"artworkId":"a","question":"Detail?"}',
  });
  channel.emit({ type: "response.done", response: { status: "completed", output: [] } });
  channel.emit({ type: "output_audio_buffer.stopped" });
  assert.equal(
    channel.sent.some((e) => e.type === "response.create"),
    false,
  );
  finish('{"status":"ready"}');
  await new Promise((resolve) => setImmediate(resolve));
  const output = JSON.parse(channel.sent.find((e) => e.item?.call_id === "slow").item.output);
  assert.equal(output.answerProgress.introduction[0].heard, true);
  assert.equal(channel.sent.at(-1).response.metadata.research_turn_id, "slow");
  voice.close();
});

test("a direct answer does not run a lookup or announce research", async () => {
  let lookups = 0;
  const replies = [];
  const { voice, channel } = await setup({
    onLookup: async () => {
      lookups++;
      return "facts";
    },
    onAssistantText: (text) => replies.push(text),
  });
  voice.userText("Tko je naslikao ovu sliku?");
  assert.equal(channel.sent.at(-1).response.tool_choice, "required");
  channel.emit({ type: "response.created" });
  channel.emit({
    type: "response.done",
    response: {
      status: "completed",
      output: [
        {
          type: "function_call",
          name: "narrate_answer",
          call_id: "brief-known-answer",
          arguments: JSON.stringify({
            artworkId: null,
            sentences: ["Naslikao ju je Johannes Vermeer."],
          }),
        },
      ],
    },
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(channel.sent.at(-1).response.tool_choice, "none");
  channel.emit({ type: "response.created" });
  channel.emit({
    type: "response.output_audio_transcript.done",
    transcript: "Naslikao ju je Johannes Vermeer.",
  });
  channel.emit({
    type: "response.done",
    response: { status: "completed", output: [{ type: "message" }] },
  });
  assert.equal(lookups, 0);
  assert.deepEqual(replies, ["Naslikao ju je Johannes Vermeer."]);
  assert.equal(channel.sent.filter((event) => event.type === "response.create").length, 2);
  voice.close();
});

test("a late question segment waits for research and produces one grounded continuation", async () => {
  let finish;
  const { voice, channel } = await setup({
    onLookup: () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  });
  voice.setInstructions("Answer in English using the active artwork's references.");
  voice.userText("Tell me about Seurat's personal life.");
  channel.emit({ type: "response.created" });
  const call = {
    type: "function_call",
    name: "lookup_artwork_context",
    call_id: "seurat-life",
    arguments: '{"artworkId":"seurat","question":"Documented family life?"}',
  };
  channel.emit({ type: "response.done", response: { status: "completed", output: [call] } });
  // ASR delivers this segment after the lookup started, without a new speech onset.
  voice.respond("The visitor added: Some details.");
  assert.equal(channel.sent.filter((e) => e.type === "response.create").length, 1);
  finish(
    JSON.stringify({
      status: "researched",
      cards: [
        {
          facts: ["Seurat's family supported him financially."],
          sources: [
            {
              title: "Art Institute of Chicago",
              url: "https://archive.artic.edu/seurat/seurat_themes.html",
            },
          ],
        },
      ],
    }),
  );
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(channel.sent.filter((e) => e.type === "response.create").length, 2);
  assert.equal(channel.sent.at(-2).item.call_id, "seurat-life");
  assert.match(channel.sent.at(-1).response.instructions, /New verified facts supersede/);
  assert.match(channel.sent.at(-1).response.instructions, /supporting institution/);
  voice.close();
});

test("cancelled research releases the queued new question without a stale continuation", async () => {
  let finish;
  const { voice, channel } = await setup({
    onLookup: () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  });
  channel.emit({
    type: "response.function_call_arguments.done",
    name: "lookup_artwork_context",
    call_id: "obsolete",
    arguments: '{"artworkId":"seurat","question":"Family?"}',
  });
  voice.respond("Answer the new question about colour.");
  assert.equal(
    channel.sent.some((e) => e.type === "response.create"),
    false,
  );
  finish(null);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(JSON.parse(channel.sent.at(-2).item.output).status, "outdated");
  assert.match(channel.sent.at(-1).response.instructions, /^Answer the new question about colour/);
  assert.equal(channel.sent.filter((e) => e.type === "response.create").length, 1);
  voice.close();
});

test("a microphone acquired by the enable click is reused and stays muted until ready", async () => {
  const { voice, track, permissionRequests, stopped } = await setup({}, true);
  assert.equal(permissionRequests, 1);
  assert.equal(track.enabled, false);
  voice.setMic(true);
  assert.equal(track.enabled, true);
  voice.close();
  assert.equal(stopped(), true);
});

test("cancelling before connection releases the supplied microphone and allows a fresh connection", async () => {
  let stopped = false;
  const mic = {
    getTracks: () => [
      {
        stop() {
          stopped = true;
        },
      },
    ],
  };
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(RealtimeVoice.connect("unused", {}, mic, controller.signal), {
    name: "AbortError",
  });
  assert.equal(stopped, true);
  const { voice } = await setup();
  voice.close();
});

test("microphone failures give actionable English feedback", () => {
  assert.match(
    realtimeErrorMessage(new DOMException("denied", "NotAllowedError")),
    /Allow microphone access/,
  );
  assert.match(realtimeErrorMessage(new Error("microphone_unsupported")), /Chrome or Edge/);
  assert.match(realtimeErrorMessage(new Error("not_configured")), /server API key/);
});

test("artwork context updates do not interrupt speech; the next introduction waits for playback to end", async () => {
  const { voice, channel } = await setup();
  voice.respond("Finish the current gallery thought.");
  channel.emit({ type: "response.created" });
  channel.emit({ type: "output_audio_buffer.started" });
  const before = channel.sent.length;
  const context = voice.setContext(
    "scene",
    JSON.stringify({
      activeArtworkId: "vermeer",
      location: "viewing artwork",
      visitorAction: { type: "arrived_at_artwork", artworkId: "vermeer" },
    }),
  );
  const item = channel.sent.at(-1).item;
  channel.emit({ type: "conversation.item.added", item: { id: item.id } });
  await context;
  voice.respondAfterSpeech("Introduce Vermeer after finishing your thought.");
  channel.emit({ type: "response.done", response: { status: "completed" } });
  assert.equal(
    channel.sent.filter((e) => e.type === "response.create").length,
    1,
    "generation finishing is not proof the visitor heard all the audio",
  );
  assert.ok(
    !channel.sent
      .slice(before)
      .some((e) =>
        ["response.cancel", "output_audio_buffer.clear", "conversation.item.truncate"].includes(
          e.type,
        ),
      ),
  );
  channel.emit({ type: "output_audio_buffer.stopped" });
  assert.equal(channel.sent.at(-1).type, "response.create");
  assert.match(channel.sent.at(-1).response.instructions, /Introduce Vermeer/);
  voice.close();
});

test("a new destination replaces a queued introduction while explicit questions still interrupt", async () => {
  const { voice, channel } = await setup();
  voice.respond("A thought already in progress.");
  channel.emit({ type: "response.created" });
  channel.emit({ type: "output_audio_buffer.started" });
  voice.respondAfterSpeech("Old destination");
  voice.clearPendingResponse();
  voice.respondAfterSpeech("Latest destination");
  channel.emit({ type: "response.done", response: { status: "completed" } });
  channel.emit({ type: "output_audio_buffer.stopped" });
  assert.match(channel.sent.at(-1).response.instructions, /Latest destination/);
  assert.ok(!channel.sent.some((e) => e.response?.instructions === "Old destination"));
  channel.emit({ type: "response.created" });
  channel.emit({ type: "output_audio_buffer.started" });
  voice.respondAfterSpeech("Another navigation introduction");
  voice.interrupt();
  voice.userText("What does this painting depict?");
  channel.emit({ type: "response.done", response: { status: "cancelled" } });
  assert.equal(channel.sent.at(-1).type, "response.create");
  assert.ok(
    !channel.sent.some((e) => e.response?.instructions === "Another navigation introduction"),
  );
  voice.close();
});

test("buffered navigation retains the audible sentence and generates a transition before it ends", async () => {
  const heard = [];
  const { voice, channel } = await setup({ onAssistantText: (text) => heard.push(text) });
  const queue = [];
  let clears = 0;
  voice.pcm = {
    play(_audio, id) {
      if (!queue.includes(id)) queue.push(id);
    },
    get itemCount() {
      return queue.length;
    },
    finishItem() {},
    retainCurrent() {
      return { keep: queue[0] || null, discarded: queue.splice(1) };
    },
    clear() {
      clears++;
      queue.length = 0;
      return null;
    },
    close() {},
  };
  voice.userText("Give me a detailed story about the gallery.");
  channel.emit({ type: "response.created" });
  channel.emit({
    type: "response.done",
    response: {
      status: "completed",
      output: [
        {
          type: "function_call",
          name: "narrate_answer",
          call_id: "buffered-story",
          arguments: JSON.stringify({
            artworkId: null,
            sentences: [
              "The old audible sentence.",
              "The old queued continuation.",
              "The old final detail.",
            ],
          }),
        },
      ],
    },
  });
  await new Promise((resolve) => setImmediate(resolve));
  channel.emit({ type: "response.created" });
  channel.emit({ type: "response.output_item.added", item: { id: "audible" } });
  channel.emit({ type: "response.output_audio.delta", item_id: "audible", delta: "AAAA" });
  channel.emit({ type: "output_audio_buffer.started" });
  channel.emit({
    type: "response.done",
    response: { status: "completed", output: [{ id: "audible", type: "message" }] },
  });
  assert.match(channel.sent.at(-1).response.instructions, /sentence 2/);
  channel.emit({ type: "response.created" });
  channel.emit({ type: "response.output_item.added", item: { id: "unheard" } });
  channel.emit({ type: "response.output_audio.delta", item_id: "unheard", delta: "AAAA" });
  channel.emit({
    type: "response.output_audio_transcript.done",
    item_id: "unheard",
    transcript: "An obsolete next sentence.",
  });
  voice.transitionNarration("As you move toward this new painting, notice its light.", 3);
  assert.deepEqual(queue, ["audible"]);
  assert.equal(clears, 0, "navigation must not clear the sentence being heard");
  assert.ok(channel.sent.some((event) => event.type === "response.cancel"));
  assert.ok(
    channel.sent.some(
      (event) => event.type === "conversation.item.delete" && event.item_id === "unheard",
    ),
  );
  channel.emit({
    type: "response.done",
    response: { status: "cancelled", output: [{ type: "message", id: "unheard" }] },
  });
  assert.match(channel.sent.at(-1).response.instructions, /As you move toward this new painting/);
  assert.equal(
    channel.sent.at(-1).type,
    "response.create",
    "the next sentence is generated while audible remains playing",
  );
  channel.emit({ type: "response.output_audio.delta", item_id: "unheard", delta: "AAAA" });
  assert.deepEqual(queue, ["audible"], "late old audio cannot reappear in playback");
  assert.deepEqual(heard, [], "unplayed text must not enter the visit's heard history");
  voice.close();
});

test("buffered planning speaks a preamble only for real research, never before a prepared recommendation", async () => {
  for (const name of ["narrate_answer", "lookup_artwork_context"]) {
    const { voice, channel } = await setup();
    const played = [],
      completed = [];
    voice.pcm = {
      play: (_audio, id) => played.push(id),
      finishItem: (id) => completed.push(id),
      get itemCount() {
        return 0;
      },
      close() {},
    };
    voice.userText("Recommend a painting.");
    channel.emit({ type: "response.created" });
    channel.emit({ type: "response.output_audio.delta", item_id: "preamble", delta: "AAAA" });
    channel.emit({ type: "response.output_audio.done", item_id: "preamble" });
    assert.deepEqual(played, [], "Do not speak before knowing which tool the model chose");
    channel.emit({
      type: "response.function_call_arguments.done",
      name,
      call_id: name,
      arguments: JSON.stringify(
        name === "narrate_answer"
          ? { artworkId: null, sentences: ["I recommend Vermeer's portrait."] }
          : { artworkId: "a", question: "A missing fact?" },
      ),
    });
    assert.deepEqual(played, name === "lookup_artwork_context" ? ["preamble"] : []);
    assert.deepEqual(completed, name === "lookup_artwork_context" ? ["preamble"] : []);
    channel.emit({ type: "response.done", response: { status: "completed" } });
    await new Promise((resolve) => setImmediate(resolve));
    voice.close();
  }
});

test("a requested long story reads its prepared sentences once in order, then stops", async () => {
  const { voice, channel } = await setup();
  voice.setInstructions("Explain the requested painting in detail.");
  voice.userText("Describe this painting and tell its story.");
  channel.emit({ type: "response.created" });
  const sentences = [
    "Notice the woman's steady gaze.",
    "Her head turns towards you.",
    "Blue and yellow fabric catches the light.",
    "The dark background isolates her face.",
    "Two touches of white suggest the earring.",
    "The open lips make the encounter feel unfinished.",
  ];
  const call = {
    id: "story-call",
    type: "function_call",
    name: "narrate_answer",
    call_id: "story",
    arguments: JSON.stringify({ artworkId: null, sentences }),
  };
  channel.emit({ type: "response.done", response: { status: "completed", output: [call] } });
  await new Promise((resolve) => setImmediate(resolve));
  for (const sentence of sentences) {
    assert.ok(channel.sent.at(-1).response.instructions.endsWith(JSON.stringify(sentence)));
    assert.equal(channel.sent.at(-1).response.tool_choice, "none");
    assert.deepEqual(
      channel.sent.at(-1).response.input,
      [],
      "Playback cannot reinterpret the old question or repeat preceding audio",
    );
    channel.emit({ type: "response.created" });
    channel.emit({ type: "output_audio_buffer.started" });
    channel.emit({
      type: "response.done",
      response: { status: "completed", output: [{ type: "message" }] },
    });
    channel.emit({ type: "output_audio_buffer.stopped" });
  }
  assert.equal(
    channel.sent.filter((event) => event.type === "response.create").length,
    sentences.length + 1,
  );
  voice.userText("Who painted it?");
  assert.ok(
    channel.sent.some(
      (event) => event.type === "conversation.item.delete" && event.item_id === "story-call",
    ),
    "The unspoken draft is removed; heard audio remains in history",
  );
  voice.close();
});

test("a story acknowledged after navigation cannot replace the new painting bridge", async () => {
  const { voice, channel } = await setup();
  channel.autoAcknowledgeTools = false;
  channel.emit({
    type: "response.function_call_arguments.done",
    name: "narrate_answer",
    call_id: "late-story",
    item_id: "old-draft",
    arguments: JSON.stringify({
      artworkId: null,
      sentences: ["Old first sentence.", "Old second sentence.", "Old third sentence."],
    }),
  });
  const receipt = channel.sent.at(-1).item;
  voice.transitionNarration("As you move closer, notice the sunset.");
  channel.emit({ type: "conversation.item.added", item: receipt });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(channel.sent.filter((event) => event.type === "response.create").length, 1);
  assert.match(channel.sent.at(-1).response.instructions, /notice the sunset/);
  assert.doesNotMatch(channel.sent.at(-1).response.instructions, /Old first sentence/);
  voice.close();
});

test("a room recommendation does not select that painting, and its late plan cannot cross a selection", async () => {
  const { voice, channel } = await setup();
  const room = voice.setContext(
    "scene",
    JSON.stringify({ activeArtworkId: null, room: [{ id: "vermeer" }, { id: "seurat" }] }),
  );
  channel.emit({ type: "conversation.item.added", item: channel.sent.at(-1).item });
  await room;
  channel.autoAcknowledgeTools = false;
  channel.emit({
    type: "response.function_call_arguments.done",
    name: "narrate_answer",
    call_id: "room-recommendation",
    arguments: JSON.stringify({
      artworkId: "vermeer",
      sentences: ["I recommend Vermeer's portrait."],
    }),
  });
  const first = channel.sent.at(-1).item;
  assert.equal(JSON.parse(first.output).status, "scheduled");
  channel.emit({ type: "conversation.item.added", item: first });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(
    channel.sent.at(-1).response.metadata.artwork_id,
    "",
    "Recommending a work leaves the visitor in the room",
  );
  channel.emit({ type: "response.created" });
  channel.emit({ type: "response.done", response: { status: "completed" } });
  channel.emit({
    type: "response.function_call_arguments.done",
    name: "narrate_answer",
    call_id: "late-room-recommendation",
    arguments: JSON.stringify({
      artworkId: "vermeer",
      sentences: ["The old portrait continuation must not play."],
    }),
  });
  const late = channel.sent.at(-1).item;
  const selected = voice.setContext(
    "scene",
    JSON.stringify({ activeArtworkId: "seurat", room: [{ id: "vermeer" }, { id: "seurat" }] }),
  );
  channel.emit({ type: "conversation.item.added", item: channel.sent.at(-1).item });
  await selected;
  channel.emit({ type: "conversation.item.added", item: late });
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(
    !channel.sent.some((event) =>
      event.response?.instructions?.includes("old portrait continuation"),
    ),
  );
  voice.close();
});

test("closing voice ignores later ambient speech, transcripts and pending narration", async () => {
  let speech = 0,
    transcripts = 0;
  const { voice, channel, stopped } = await setup({
    onUserSpeaking: () => speech++,
    onUserText: () => transcripts++,
  });
  voice.transitionNarration("Some narration", 3);
  voice.close();
  const count = channel.sent.length;
  channel.emit({ type: "input_audio_buffer.speech_started" });
  channel.emit({
    type: "conversation.item.input_audio_transcription.completed",
    transcript: "People nearby are speaking.",
  });
  channel.emit({ type: "response.done", response: { status: "completed" } });
  assert.equal(stopped(), true);
  assert.equal(speech, 0);
  assert.equal(transcripts, 0);
  assert.equal(channel.sent.length, count);
});

test("navigation prepares text without old audio, reads one bridge, and stays silent at arrival", async () => {
  const { voice, channel } = await setup();
  voice.respond("What is in the middle of the gallery right in front?");
  channel.emit({ type: "response.created" });
  channel.emit({ type: "response.done", response: { status: "completed" } });
  voice.transitionNarration("As you move closer, notice the contrasting dots of colour.");
  assert.deepEqual(channel.sent.at(-1).response.input, []);
  assert.deepEqual(channel.sent.at(-1).response.output_modalities, ["text"]);
  assert.deepEqual(channel.sent.at(-1).response.tool_choice, {
    type: "function",
    name: "narrate_answer",
  });
  channel.emit({ type: "response.created" });
  const draft = {
    type: "function_call",
    name: "narrate_answer",
    call_id: "bridge-draft",
    arguments: JSON.stringify({
      artworkId: null,
      sentences: [
        "As you move closer, notice the contrasting dots of colour.",
        "This extra introduction must never play.",
      ],
    }),
  };
  channel.emit({ type: "response.done", response: { status: "completed", output: [draft] } });
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(channel.sent.at(-1).response.input, []);
  assert.deepEqual(channel.sent.at(-1).response.output_modalities, ["audio"]);
  assert.ok(
    channel.sent
      .at(-1)
      .response.instructions.endsWith(
        JSON.stringify("As you move closer, notice the contrasting dots of colour."),
      ),
  );
  channel.emit({ type: "response.created" });
  channel.emit({ type: "output_audio_buffer.started" });
  channel.emit({
    type: "response.done",
    response: {
      status: "completed",
      output: [
        { id: "commentary", type: "message" },
        { id: "bridge", type: "message" },
      ],
    },
  });
  const arrival = voice.setContext(
    "scene",
    '{"activeArtworkId":"seurat","location":"viewing artwork"}',
  );
  channel.emit({ type: "conversation.item.added", item: channel.sent.at(-1).item });
  await arrival;
  for (let i = 0; i < 3; i++) channel.emit({ type: "output_audio_buffer.stopped" });
  assert.equal(
    channel.sent.filter((event) => event.type === "response.create").length,
    3,
    "One question, silent bridge preparation and one spoken bridge; no forced continuation after arrival or playback",
  );
  voice.userText("Tell me more about his technique.");
  assert.equal(
    channel.sent.filter((event) => event.type === "response.create").length,
    4,
    "A real new question can still trigger a response",
  );
  voice.close();
});

test("reconnecting reads only its acknowledgement without answering restored questions", async () => {
  const { voice, channel } = await setup();
  voice.setInstructions("The visitor earlier asked about Turner. Answer the question in detail.");
  voice.speakText("Voice is connected. You can ask me about the gallery.");
  const response = channel.sent.at(-1).response;
  assert.deepEqual(response.input, []);
  assert.equal(response.tool_choice, "none");
  assert.doesNotMatch(response.instructions, /Turner/);
  assert.ok(
    response.instructions.endsWith(
      JSON.stringify("Voice is connected. You can ask me about the gallery."),
    ),
  );
  voice.close();
});

test("cancelling a pending permission request releases a microphone granted later", async () => {
  let grant;
  let stopped = false;
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      mediaDevices: {
        getUserMedia: () =>
          new Promise((resolve) => {
            grant = resolve;
          }),
      },
    },
  });
  const controller = new AbortController();
  const pending = requestRealtimeMicrophone(controller.signal);
  const rejected = assert.rejects(pending, { name: "AbortError" });
  controller.abort();
  await rejected;
  grant({
    getTracks: () => [
      {
        stop() {
          stopped = true;
        },
      },
    ],
  });
  await Promise.resolve();
  assert.equal(stopped, true);
});

test("quiet cue injection waits for acknowledgement and never creates a spoken response", async () => {
  const { voice, channel, stopped } = await setup();
  let accepted = false;
  const pending = voice.setContext("scene", '{"activeArtworkId":"a"}').then(() => {
    accepted = true;
  });
  await Promise.resolve();
  assert.equal(accepted, false);
  const message = channel.sent[0];
  assert.equal(message.type, "conversation.item.create");
  assert.equal(message.item.role, "system");
  assert.equal(message.item.content[0].type, "input_text");
  assert.equal(
    channel.sent.some((e) => e.type === "response.create"),
    false,
  );
  channel.emit({ type: "conversation.item.added", item: { id: message.item.id } });
  await pending;
  assert.equal(accepted, true);
  const replacement = voice.setContext("scene", '{"activeArtworkId":"b"}');
  const updated = channel.sent.at(-1);
  assert.equal(
    channel.sent.some((e) => e.type === "conversation.item.delete"),
    false,
  );
  channel.emit({ type: "conversation.item.created", item: { id: updated.item.id } });
  await replacement;
  assert.ok(
    channel.sent.some(
      (e) => e.type === "conversation.item.delete" && e.item_id === message.item.id,
    ),
  );
  voice.close();
  assert.equal(stopped(), true);
});

test("next artwork response waits for the cancelled response to finish", async () => {
  const { voice, channel } = await setup();
  voice.respond("Describe A");
  channel.emit({ type: "response.created" });
  voice.interrupt(true);
  voice.respond("Describe B");
  assert.equal(channel.sent.filter((e) => e.type === "response.create").length, 1);
  channel.emit({
    type: "response.done",
    response: { status: "cancelled", status_details: { reason: "client_cancelled" }, output: [] },
  });
  assert.equal(channel.sent.filter((e) => e.type === "response.create").length, 2);
  assert.equal(channel.sent.at(-1).response.instructions, "Describe B");
  voice.close();
});

test("both speakers reach application memory, and lookup returns the correct function call ID", async () => {
  const transcripts = [];
  const { voice, channel } = await setup({
    onUserText: (text) => transcripts.push(["user", text]),
    onAssistantText: (text) => transcripts.push(["assistant", text]),
    onLookup: async (id, q) => JSON.stringify({ artworkId: id, question: q }),
  });
  channel.emit({
    type: "conversation.item.input_audio_transcription.completed",
    transcript: "Kako je naslikano?",
  });
  channel.emit({
    type: "response.output_audio_transcript.done",
    transcript: "Provjerit ću tehniku.",
  });
  assert.deepEqual(
    transcripts.map(([role]) => role),
    ["user", "assistant"],
  );
  channel.emit({
    type: "response.function_call_arguments.done",
    name: "lookup_artwork_context",
    call_id: "call_123",
    arguments: '{"artworkId":"a","question":"Technique?"}',
  });
  await new Promise((r) => setImmediate(r));
  const output = channel.sent.find((e) => e.item?.type === "function_call_output");
  assert.equal(output.item.call_id, "call_123");
  assert.equal(JSON.parse(output.item.output).artworkId, "a");
  voice.close();
});

test("an outdated lookup does not restart speech, and disconnect rejects pending injection", async () => {
  const { voice, channel } = await setup({ onLookup: async () => null });
  channel.emit({
    type: "response.function_call_arguments.done",
    name: "lookup_artwork_context",
    call_id: "old_call",
    arguments: '{"artworkId":"a","question":"Old question"}',
  });
  await new Promise((r) => setImmediate(r));
  assert.equal(
    channel.sent.some((e) => e.type === "response.create"),
    false,
  );
  const pending = voice.setContext("scene", "{}");
  voice.close();
  await assert.rejects(pending, /closed/);
});

test("a late cancellation error cannot release a newer active response", async () => {
  const { voice, channel } = await setup();
  voice.userText("Who painted this?");
  assert.equal(
    channel.sent.at(-1).response.instructions,
    undefined,
    "Preserve server instructions when no local override exists",
  );
  channel.emit({ type: "response.created" });
  channel.emit({ type: "error", error: { code: "response_cancel_not_active" } });
  voice.respond("The next question");
  assert.equal(channel.sent.filter((event) => event.type === "response.create").length, 1);
  channel.emit({ type: "response.done", response: { status: "completed" } });
  assert.equal(channel.sent.filter((event) => event.type === "response.create").length, 2);
  voice.close();
});

test("socket fallback accepts cue cards, speaks and truncates interrupted audio", async () => {
  let socket;
  let stopped = false;
  let played = null;
  let audioClosed = false;
  const track = {
    enabled: false,
    stop() {
      stopped = true;
    },
  };
  globalThis.WebSocket = class extends EventTarget {
    readyState = 1;
    sent = [];
    constructor() {
      super();
      socket = this;
      queueMicrotask(() => this.emit({ type: "session.created" }));
    }
    send(data) {
      this.sent.push(JSON.parse(data));
    }
    emit(data) {
      this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(data) }));
    }
    close() {
      this.readyState = 3;
      this.dispatchEvent(new Event("close"));
    }
  };
  const createPcm = RealtimePcm.create;
  RealtimePcm.create = async () => ({
    play(audio, id) {
      played = { audio, id };
    },
    clear() {
      return played ? { id: played.id, ms: 240 } : null;
    },
    close() {
      audioClosed = true;
    },
  });
  try {
    const voice = await RealtimeVoice.connectSocket(
      "ephemeral-test",
      "test-model",
      {
        onSpeaking() {},
        onThinking() {},
        onUserSpeaking() {},
        onUserText() {},
        onAssistantText() {},
        onInterrupted() {},
        onResponseStart() {},
        onFailed() {},
        onLookup: async () => null,
      },
      { getTracks: () => [track], getAudioTracks: () => [track] },
    );
    const pending = voice.setContext("scene", '{"activeArtworkId":"turner"}');
    const card = socket.sent.at(-1);
    socket.emit({ type: "conversation.item.added", item: { id: card.item.id } });
    await pending;
    voice.userText("Koju sliku gledam?");
    assert.equal(socket.sent.at(-1).type, "response.create");
    socket.emit({ type: "response.created" });
    socket.emit({
      type: "response.function_call_arguments.done",
      name: "narrate_answer",
      call_id: "socket-answer",
      arguments: JSON.stringify({
        artworkId: "turner",
        sentences: ["You are looking at The Fighting Temeraire."],
      }),
    });
    const planReceipt = socket.sent.at(-1).item;
    socket.emit({ type: "conversation.item.added", item: planReceipt });
    socket.emit({ type: "response.done", response: { status: "completed" } });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(socket.sent.at(-1).response.tool_choice, "none");
    socket.emit({ type: "response.output_audio.delta", delta: "AAAA", item_id: "reply" });
    assert.equal(played.id, "reply");
    voice.interrupt();
    assert.ok(
      socket.sent.some(
        (event) => event.type === "conversation.item.truncate" && event.audio_end_ms === 240,
      ),
    );
    assert.equal(
      socket.sent.some((event) => event.type === "output_audio_buffer.clear"),
      false,
    );
    voice.close();
    assert.equal(stopped, true);
    assert.equal(audioClosed, true);
    assert.equal(socket.readyState, 3);
  } finally {
    RealtimePcm.create = createPcm;
  }
});
