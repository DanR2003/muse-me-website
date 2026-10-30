import test from "node:test";
import assert from "node:assert/strict";
import {
  preferredVoiceTransport,
  rememberVoiceTransport,
  prepareRealtimeStart,
} from "../src/lib/realtime-startup.ts";

const credentials = { key: "ephemeral-fixture", model: "voice-fixture" };
const microphone = (stop = () => {}) => ({ getTracks: () => [{ stop }] });

test("microphone and credentials start together; neither waits for the other's completion", async () => {
  let releaseMic, releaseToken;
  const started = [];
  const job = prepareRealtimeStart(
    () => {
      started.push("mic");
      return new Promise((r) => {
        releaseMic = r;
      });
    },
    () => {
      started.push("token");
      return new Promise((r) => {
        releaseToken = r;
      });
    },
    new AbortController().signal,
  );
  assert.deepEqual(started, ["mic", "token"]);
  const mic = microphone();
  releaseToken(credentials);
  releaseMic(mic);
  assert.deepEqual(await job, { mic, credentials });
});

test("a session failure releases an already granted microphone and preserves the failing phase", async () => {
  let stops = 0;
  await assert.rejects(
    prepareRealtimeStart(
      async () => microphone(() => stops++),
      async () => {
        throw new Error("token unavailable");
      },
      new AbortController().signal,
    ),
    (error) => error.phase === "session" && error.cause.message === "token unavailable",
  );
  assert.equal(stops, 1);
});

test("late microphone permission after session failure cannot leave recording enabled", async () => {
  let releaseMic;
  let stops = 0;
  const job = prepareRealtimeStart(
    () =>
      new Promise((r) => {
        releaseMic = r;
      }),
    async () => {
      throw new Error("unavailable");
    },
    new AbortController().signal,
  );
  await assert.rejects(job, /unavailable/);
  releaseMic(microphone(() => stops++));
  await new Promise((r) => setImmediate(r));
  assert.equal(stops, 1);
});

test("denied microphone cancels the pending credential request without losing its error", async () => {
  let cancelled = false;
  await assert.rejects(
    prepareRealtimeStart(
      async () => {
        throw new DOMException("Denied", "NotAllowedError");
      },
      (signal) =>
        new Promise((_r, reject) =>
          signal.addEventListener("abort", () => {
            cancelled = true;
            reject(new DOMException("Cancelled", "AbortError"));
          }),
        ),
      new AbortController().signal,
    ),
    (error) => error.phase === "microphone" && error.cause.name === "NotAllowedError",
  );
  assert.equal(cancelled, true);
});

test("transport preference survives a reload, expires, and stores no credential", () => {
  const oldStorage = globalThis.localStorage;
  const store = new Map();
  globalThis.localStorage = {
    getItem: (key) => store.get(key) || null,
    setItem: (key, value) => store.set(key, value),
  };
  try {
    assert.equal(preferredVoiceTransport(), "websocket");
    rememberVoiceTransport("websocket");
    assert.equal(preferredVoiceTransport(), "websocket");
    assert.ok(![...store.values()].join("").includes("ephemeral"));
    const [key, value] = [...store][0];
    store.set(key, JSON.stringify({ ...JSON.parse(value), expires: Date.now() - 1 }));
    assert.equal(preferredVoiceTransport(), "websocket");
    store.set(key, "invalid json");
    assert.equal(preferredVoiceTransport(), "websocket");
  } finally {
    if (oldStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = oldStorage;
  }
});
