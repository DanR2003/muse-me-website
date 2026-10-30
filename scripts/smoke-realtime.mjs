// Opt-in live API smoke test. Requires the local dev server and spends a small amount of API usage.
// Never logs the project key or the short-lived session credential.
import WebSocket from "ws";
import assert from "node:assert/strict";

const base = process.env.MUSE_SMOKE_URL || "http://127.0.0.1:5187";
const setupStart = Date.now();
const timings = {};
const session = await fetch(`${base}/api/realtime-session`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Origin: base },
  body: JSON.stringify({
    instructions:
      "You are a test museum guide. Answer in English. Use the supplied reference card.",
  }),
  signal: AbortSignal.timeout(20000),
});
assert.equal(session.status, 200, "Session endpoint must issue an ephemeral credential");
const { key, model } = await session.json();
timings.tokenMs = Date.now() - setupStart;
assert.ok(key, "Missing ephemeral credential");
const start = Date.now();
const ws = new WebSocket(`wss://api.openai.com/v1/realtime?model=${encodeURIComponent(model)}`, {
  headers: { Authorization: `Bearer ${key}` },
});
let text = "";
let acknowledged = false;
let audioBytes = 0;
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => {
    ws.close();
    reject(new Error("Live smoke test timed out"));
  }, 25000);
  const fail = (error) => {
    clearTimeout(timer);
    ws.close();
    reject(error);
  };
  ws.on("error", () => fail(new Error("Realtime connection failed")));
  ws.on("message", (bytes) => {
    const event = JSON.parse(bytes.toString());
    if (event.type === "error")
      return fail(new Error(`Realtime command rejected: ${event.error?.code || "unknown"}`));
    if (event.type === "session.created") {
      timings.socketMs = Date.now() - start;
      ws.send(
        JSON.stringify({
          type: "conversation.item.create",
          item: {
            id: "ctx_smoke",
            type: "message",
            role: "system",
            content: [
              {
                type: "input_text",
                text: 'Fictional test fixture, not an artwork fact: the gallery test marker is "amber-seven".',
              },
            ],
          },
        }),
      );
    }
    if (
      (event.type === "conversation.item.added" || event.type === "conversation.item.created") &&
      event.item?.id === "ctx_smoke" &&
      !acknowledged
    ) {
      acknowledged = true;
      timings.readyMs = Date.now() - setupStart;
      ws.send(
        JSON.stringify({
          type: "conversation.item.create",
          item: {
            type: "message",
            role: "user",
            content: [
              {
                type: "input_text",
                text: "What is the gallery test marker? Answer in one short sentence.",
              },
            ],
          },
        }),
      );
      ws.send(
        JSON.stringify({ type: "response.create", response: { output_modalities: ["audio"] } }),
      );
    }
    if (event.type === "response.output_audio_transcript.delta") text += event.delta || "";
    if (event.type === "response.output_audio.delta") {
      timings.firstAudioMs ??= Date.now() - setupStart;
      audioBytes += Buffer.from(event.delta || "", "base64").length;
    }
    if (event.type === "response.done") {
      clearTimeout(timer);
      ws.close();
      try {
        assert.equal(event.response?.status, "completed");
        assert.match(
          text,
          /amber[- ]seven/i,
          "The answer must use the quietly injected reference card",
        );
        assert.ok(audioBytes > 0, "The live voice must generate audio as well as a transcript");
        console.log(
          JSON.stringify({
            sessionEndpoint: "passed",
            contextAcknowledged: acknowledged,
            textContextUsed: true,
            audioBytes,
            answer: text,
            elapsedMs: Date.now() - start,
            timings,
          }),
        );
        resolve();
      } catch (error) {
        reject(error);
      }
    }
  });
});
