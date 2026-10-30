import test from "node:test";
import assert from "node:assert/strict";
import { startSpeech, isSpeaking, waitForSpeechEnd, stopSpeaking } from "../src/lib/voice.ts";
import { systemPrompt } from "../src/lib/guide-prompts.ts";

test("classic navigation waits for spoken playback without cancelling the current thought", async () => {
  let utterance;
  let cancellations = 0;
  globalThis.speechSynthesis = {
    getVoices: () => [],
    cancel() {
      cancellations++;
    },
    speak(value) {
      utterance = value;
      value.onstart?.();
    },
  };
  globalThis.SpeechSynthesisUtterance = class {
    constructor(text) {
      this.text = text;
    }
  };
  try {
    startSpeech().finish("I will finish this thought before introducing the artwork.");
    // The production speech queue allows a brief gap after cancel() for Chrome.
    await new Promise((r) => setTimeout(r, 180));
    assert.equal(isSpeaking(), true);
    const before = cancellations;
    let finished = false;
    const wait = waitForSpeechEnd().then(() => {
      finished = true;
    });
    await Promise.resolve();
    assert.equal(finished, false);
    assert.equal(cancellations, before);
    utterance.onend();
    await wait;
    assert.equal(finished, true);
    assert.equal(isSpeaking(), false);
  } finally {
    stopSpeaking();
    delete globalThis.speechSynthesis;
    delete globalThis.SpeechSynthesisUtterance;
  }
});

test("English and non-interrupting navigation remain explicit even with older foreign-language history", () => {
  const prompt = systemPrompt({ mode: "chat", notes: ["Pričaj hrvatski."] });
  assert.match(prompt, /Always speak English/);
  assert.match(prompt, /Navigation updates.*location updates/);
  assert.match(prompt, /Finish the current sentence/);
  assert.doesNotMatch(prompt, /Follow the visitor's language/);
});
