import { createFileRoute } from "@tanstack/react-router";
import { openaiKey } from "@/lib/ai-providers.server";

// The voice guide talks to OpenAI's realtime model directly from the browser. This route hands the
// browser a short-lived key for one session, so our real API key never leaves the server.
const REALTIME_MODEL = "gpt-realtime-2.1-mini";
const VOICE = "marin";

export const Route = createFileRoute("/api/realtime-session")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const key = openaiKey();
        if (!key) return new Response("Realtime voice is not configured", { status: 503 });
        let instructions = "";
        try { instructions = String(((await request.json()) as { instructions?: string }).instructions ?? ""); } catch { /* none */ }

        const res = await fetch("https://api.openai.com/v1/realtime/client_secrets", {
          method: "POST",
          headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            session: {
              type: "realtime",
              model: REALTIME_MODEL,
              instructions: instructions.slice(0, 20000),
              output_modalities: ["audio"],
              audio: {
                input: {
                  // What the visitor says is also written down, so the guide can learn their interests.
                  transcription: { model: "gpt-4o-mini-transcribe" },
                  noise_reduction: { type: "near_field" },
                  // The model notices when the visitor has finished speaking and answers by itself;
                  // speaking over the guide interrupts it.
                  turn_detection: { type: "semantic_vad", create_response: true, interrupt_response: true },
                },
                output: { voice: VOICE },
              },
            },
          }),
        }).catch(() => null);
        if (!res || !res.ok) {
          console.error("realtime session error", res?.status, (await res?.text().catch(() => ""))?.slice(0, 300));
          return new Response("Realtime voice is unavailable", { status: 502 });
        }
        const data = (await res.json()) as { value?: string };
        if (!data.value) return new Response("Realtime voice is unavailable", { status: 502 });
        return new Response(JSON.stringify({ key: data.value }), {
          headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
        });
      },
    },
  },
});
