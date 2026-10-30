import { createFileRoute } from "@tanstack/react-router";
import { openaiKey } from "@/lib/ai-providers.server";
import { CONTEXT_LOOKUP_TOOL } from "@/lib/research-policy";
import { NARRATE_ANSWER_TOOL } from "@/lib/narration";
import { monitoredFetch, requestTrace, monitorServer } from "@/lib/guide-monitor.server";

// The voice guide talks to OpenAI's realtime model directly from the browser. This route hands the
// browser a short-lived key for one session, so our real API key never leaves the server.
const VOICE = "marin";
const realtimeModel = () => process.env["OPENAI_REALTIME_MODEL"] || "gpt-realtime-2.1-mini";

export const Route = createFileRoute("/api/realtime-session")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const origin = request.headers.get("Origin");
        if (origin && origin !== new URL(request.url).origin)
          return new Response("Forbidden", { status: 403 });
        const key = openaiKey();
        if (!key) return new Response("Realtime voice is not configured", { status: 503 });
        let instructions = "";
        try {
          instructions = String(
            ((await request.json()) as { instructions?: string }).instructions ?? "",
          );
        } catch {
          /* none */
        }

        const trace = requestTrace(request);
        const res = await monitoredFetch(
          trace,
          "realtime-session",
          "https://api.openai.com/v1/realtime/client_secrets",
          {
            method: "POST",
            headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
            body: JSON.stringify({
              session: {
                type: "realtime",
                model: realtimeModel(),
                instructions: instructions.slice(0, 20000),
                output_modalities: ["audio"],
                tools: [CONTEXT_LOOKUP_TOOL, NARRATE_ANSWER_TOOL],
                audio: {
                  input: {
                    // What the visitor says is also written down, so the guide can learn their interests.
                    transcription: { model: "gpt-4o-mini-transcribe" },
                    noise_reduction: { type: "near_field" },
                    // The model notices when the visitor has finished speaking and answers by itself;
                    // speaking over the guide interrupts it.
                    turn_detection: {
                      type: "semantic_vad",
                      // Wait for the transcript before generating the guide's next response.
                      create_response: false,
                      interrupt_response: true,
                    },
                  },
                  output: { voice: VOICE },
                },
              },
            }),
            signal: AbortSignal.timeout(15000),
          },
        ).catch(() => null);
        if (!res || !res.ok) {
          console.error("realtime session unavailable", res?.status);
          return new Response("Realtime voice is unavailable", { status: 502 });
        }
        const data = (await res.json()) as { value?: string };
        monitorServer(
          trace,
          "realtime-session",
          "configured",
          { model: realtimeModel(), transcriptionModel: "gpt-4o-mini-transcribe", instructions },
          { model: realtimeModel() },
        );
        if (!data.value) return new Response("Realtime voice is unavailable", { status: 502 });
        return new Response(JSON.stringify({ key: data.value, model: realtimeModel() }), {
          headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
        });
      },
    },
  },
});
