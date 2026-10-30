import { createFileRoute } from "@tanstack/react-router";
import { GATEWAY_URL, geminiKey, lovableKey, openaiKey, resolveProvider } from "@/lib/ai-providers.server";
import { monitoredFetch, requestTrace, type Trace } from "@/lib/guide-monitor.server";

// OpenAI-style transcription, either directly with our key or through the Lovable gateway.
const OPENAI_STT = { url: "https://api.openai.com/v1", model: "gpt-4o-mini-transcribe" };
const LOVABLE_STT = { url: GATEWAY_URL, model: "openai/gpt-4o-mini-transcribe" };

// Returns "" on any failure: an unusable recording just means "didn't catch that".
async function transcribeOpenAIStyle(audio: File, key: string, target: { url: string; model: string }, trace: Trace): Promise<string> {
  const upstream = new FormData();
  upstream.append("file", audio, audio.name || "question.webm");
  upstream.append("model", target.model);
  upstream.append("prompt", "A museum visitor talking to their audio guide, which is called Musi. They may say \"Musi\" before a question.");
  try {
    const res = await monitoredFetch(trace, "transcription", `${target.url}/audio/transcriptions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      body: upstream,
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      console.error("transcribe upstream error", res.status, detail.slice(0, 300));
      return "";
    }
    const data = (await res.json()) as { text?: string };
    return (data.text ?? "").trim();
  } catch (e) {
    console.error("transcribe upstream error", e);
    return "";
  }
}

async function transcribeWithGemini(audio: File, key: string, model: string, trace: Trace): Promise<string> {
  const bytes = new Uint8Array(await audio.arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  try {
    const res = await monitoredFetch(trace, "transcription",
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{
            parts: [
              { text: "Transcribe this recording of a museum visitor talking to their audio guide, which is called Musi. Reply with only the exact words spoken, nothing else. If nothing intelligible is said, reply with an empty string." },
              { inlineData: { mimeType: (audio.type || "audio/webm").split(";")[0], data: btoa(bin) } },
            ],
          }],
        }),
      },
    );
    if (!res.ok) { console.error(`transcribe ${model} error`, res.status, (await res.text()).slice(0, 300)); return ""; }
    const json = await res.json();
    const text: string = json?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
    return text.trim().replace(/^"+|"+$/g, "");
  } catch (e) {
    console.error(`transcribe ${model} error`, e);
    return "";
  }
}

export const Route = createFileRoute("/api/transcribe")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let form: FormData;
        try {
          form = await request.formData();
        } catch {
          return new Response("Invalid request", { status: 400 });
        }
        const provider = resolveProvider(form.get("provider"));
        if (!provider) return new Response("AI is not configured", { status: 500 });

        const audio = form.get("audio");
        if (!(audio instanceof File) || audio.size === 0 || audio.size > 10 * 1024 * 1024) {
          return new Response(JSON.stringify({ text: "" }), {
            headers: { "Content-Type": "application/json" },
          });
        }

        const trace = requestTrace(request);
        const text =
          provider === "openai" ? await transcribeOpenAIStyle(audio, openaiKey()!, OPENAI_STT, trace)
          : provider === "lovable" ? await transcribeOpenAIStyle(audio, lovableKey()!, LOVABLE_STT, trace)
          : await transcribeWithGemini(audio, geminiKey()!, provider, trace);
        return new Response(JSON.stringify({ text }), {
          headers: { "Content-Type": "application/json" },
        });
      },
    },
  },
});
