// Shared opt-in speech fixture for live voice regressions. Never prints credentials.
import assert from "node:assert/strict";
import WebSocket from "ws";

// Exercise Realtime itself when the separate TTS endpoint is unavailable.
export async function realtimeSpeechFixture(base, text) {
  const response = await fetch(`${base}/api/realtime-session`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ instructions: "Read the supplied English sentence verbatim." }),
  });
  assert.equal(response.status, 200, "Realtime speech fixture session must be available");
  const { key, model } = await response.json();
  const socket = new WebSocket(
    `wss://api.openai.com/v1/realtime?model=${encodeURIComponent(model)}`,
    ["realtime", `openai-insecure-api-key.${key}`],
  );
  const chunks = [];
  try {
    return await new Promise((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error("Realtime speech fixture timed out")),
        20000,
      );
      const finish = (error) => {
        clearTimeout(timeout);
        if (error) reject(error);
        else resolve(Buffer.concat(chunks));
      };
      socket.on("error", () => finish(new Error("Speech fixture connection failed")));
      socket.on("message", (data) => {
        const event = JSON.parse(String(data));
        if (event.type === "session.created")
          socket.send(
            JSON.stringify({
              type: "response.create",
              response: {
                input: [],
                tool_choice: "none",
                instructions: `Read ONLY this sentence verbatim in English: ${JSON.stringify(text)}`,
              },
            }),
          );
        if (event.type === "response.output_audio.delta")
          chunks.push(Buffer.from(event.delta, "base64"));
        if (event.type === "response.done")
          finish(chunks.length ? null : new Error("Speech fixture returned no audio"));
        if (event.type === "error")
          finish(new Error(`Speech fixture generation failed (${event.error?.code || "unknown"})`));
      });
    });
  } finally {
    socket.close();
  }
}
export async function speechFixture(question) {
  const { loadEnv } = await import("vite");
  const projectKey =
    process.env.OPENAI_API_KEY || loadEnv("development", process.cwd(), "").OPENAI_API_KEY;
  assert.ok(projectKey, "Spoken regression requires server-side credentials");
  const response = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: { Authorization: `Bearer ${projectKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "gpt-4o-mini-tts",
      voice: "coral",
      input: question,
      response_format: "pcm",
      instructions: "Read this English question clearly and naturally.",
    }),
    signal: AbortSignal.timeout(30000),
  });
  assert.equal(response.status, 200, "Speech fixture generation must succeed");
  return Buffer.from(await response.arrayBuffer());
}
