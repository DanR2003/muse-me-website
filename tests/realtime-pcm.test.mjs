import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { RealtimePcm, unlockPcmAudio } from "../src/lib/realtime-pcm.ts";

test("microphone worklet batches 40ms of mono PCM16 and clamps samples", () => {
  let Processor;
  const chunks = [];
  vm.runInNewContext(
    fs.readFileSync(new URL("../public/realtime-microphone.js", import.meta.url), "utf8"),
    {
      AudioWorkletProcessor: class {
        port = { postMessage: (buffer) => chunks.push(new Int16Array(buffer)) };
      },
      registerProcessor: (_name, value) => {
        Processor = value;
      },
    },
  );
  const recorder = new Processor();
  const samples = new Float32Array(960).fill(0.5);
  samples[0] = -2;
  samples[1] = 2;
  recorder.process([[samples.subarray(0, 480)]]);
  assert.equal(chunks.length, 0);
  recorder.process([[samples.subarray(480)]]);
  assert.equal(chunks.length, 1);
  assert.deepEqual(Array.from(chunks[0].slice(0, 3)), [-32768, 32767, 16383]);
});

test("socket audio respects mute, decodes PCM and truncates playback to the part actually heard", async () => {
  let recorder;
  let ctx;
  let moduleLoads = 0;
  const played = [];
  const node = () => ({
    connect(target) {
      return target;
    },
    disconnect() {},
  });
  globalThis.AudioContext = class {
    sampleRate = 24000;
    state = "running";
    currentTime = 10;
    destination = {};
    audioWorklet = {
      addModule: async () => {
        moduleLoads++;
      },
    };
    constructor() {
      ctx = this;
    }
    async resume() {}
    createMediaStreamSource() {
      return node();
    }
    createGain() {
      return { ...node(), gain: { value: 1 } };
    }
    createBuffer(_channels, length, rate) {
      const samples = new Float32Array(length);
      return { duration: length / rate, getChannelData: () => samples };
    }
    createBufferSource() {
      const source = {
        ...node(),
        buffer: null,
        onended: null,
        start(time) {
          this.time = time;
        },
        stop() {
          this.stopped = true;
        },
      };
      played.push(source);
      return source;
    }
  };
  globalThis.AudioWorkletNode = class {
    port = { onmessage: null, close() {} };
    constructor() {
      recorder = this;
    }
    connect(target) {
      return target;
    }
    disconnect() {}
  };
  const track = { enabled: false };
  const input = [];
  const speaking = [];
  unlockPcmAudio();
  assert.equal(moduleLoads, 1, "worklet starts loading during the enable gesture");
  const pcm = await RealtimePcm.create(
    { getAudioTracks: () => [track] },
    (audio) => input.push(audio),
    (on) => speaking.push(on),
  );
  const bytes = new Int16Array(960).fill(16384);
  recorder.port.onmessage({ data: bytes.buffer });
  assert.equal(input.length, 0, "muted microphone cannot send audio");
  track.enabled = true;
  recorder.port.onmessage({ data: bytes.buffer });
  assert.equal(Buffer.from(input[0], "base64").length, 1920);
  pcm.play(Buffer.from(bytes.buffer).toString("base64"), "assistant_item");
  assert.equal(played[0].buffer.getChannelData(0)[0], 0.5);
  assert.equal(speaking.at(-1), true);
  ctx.currentTime = 10.04;
  const heard = pcm.clear();
  assert.equal(heard.id, "assistant_item");
  assert.ok(heard.ms >= 19 && heard.ms <= 20);
  assert.equal(played[0].stopped, true);
  assert.equal(speaking.at(-1), false);
  const sentence = Buffer.from(new Int16Array(24000).fill(1000).buffer).toString("base64");
  pcm.play(sentence, "current-sentence");
  const currentSource = played.at(-1);
  pcm.finishItem("current-sentence");
  pcm.play(sentence, "future-old-sentence");
  const futureSource = played.at(-1);
  ctx.currentTime = currentSource.time + 0.3;
  assert.deepEqual(pcm.retainCurrent(), {
    keep: "current-sentence",
    discarded: ["future-old-sentence"],
  });
  assert.notEqual(currentSource.stopped, true);
  assert.equal(futureSource.stopped, true);
  pcm.play(sentence, "new-transition");
  assert.equal(
    played.at(-1).time,
    currentSource.time + 1,
    "transition audio follows the current sentence without overlap",
  );
  const truncated = pcm.clear();
  assert.equal(
    truncated.id,
    "current-sentence",
    "truncation tracks heard audio, not the last generated future item",
  );
  assert.ok(truncated.ms >= 299 && truncated.ms <= 301);
  pcm.close();
  assert.equal(moduleLoads, 1, "connecting reuses the worklet load instead of fetching it again");
  assert.equal(recorder.port.onmessage, null);
});
