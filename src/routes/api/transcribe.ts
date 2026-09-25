import { createFileRoute } from "@tanstack/react-router";

const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/audio/transcriptions";
const MODEL = "openai/gpt-4o-mini-transcribe";

export const Route = createFileRoute("/api/transcribe")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const apiKey = process.env["LOVABLE_API_KEY"];
        if (!apiKey) return new Response("AI is not configured", { status: 500 });

        let form: FormData;
        try {
          form = await request.formData();
        } catch {
          return new Response("Invalid request", { status: 400 });
        }
        const audio = form.get("audio");
        if (!(audio instanceof File) || audio.size === 0) {
          return new Response(JSON.stringify({ text: "" }), {
            headers: { "Content-Type": "application/json" },
          });
        }
        if (audio.size > 10 * 1024 * 1024) {
          return new Response(JSON.stringify({ text: "" }), {
            headers: { "Content-Type": "application/json" },
          });
        }

        const upstream = new FormData();
        upstream.append("file", audio, audio.name || "question.webm");
        upstream.append("model", MODEL);
        upstream.append("prompt", "A museum visitor talking to their audio guide, which is called Musi. They may say \"Musi\" before a question.");

        let res: Response;
        try {
          res = await fetch(GATEWAY_URL, {
            method: "POST",
            headers: { Authorization: `Bearer ${apiKey}` },
            body: upstream,
          });
        } catch {
          return new Response(JSON.stringify({ text: "" }), {
            headers: { "Content-Type": "application/json" },
          });
        }
        if (!res.ok) {
          const detail = await res.text().catch(() => "");
          console.error("transcribe upstream error", res.status, detail.slice(0, 300));
          // Never fail the request: an unusable recording just means "didn't catch that".
          return new Response(JSON.stringify({ text: "" }), {
            headers: { "Content-Type": "application/json" },
          });
        }

        const data = (await res.json()) as { text?: string };
        return new Response(JSON.stringify({ text: (data.text ?? "").trim() }), {
          headers: { "Content-Type": "application/json" },
        });
      },
    },
  },
});
