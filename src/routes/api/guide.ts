import { createFileRoute } from "@tanstack/react-router";
import { createOpenAI } from "@ai-sdk/openai";
import { streamText } from "ai";

type Body = {
  mode: "describe" | "ask";
  prefs: { depth: string; era: string; focus: string; tone: string; time: string };
  artwork: { title: string; artist: string; year: string; description: string };
  history?: { role: "user" | "assistant"; content: string }[];
  question?: string;
};

export const Route = createFileRoute("/api/guide")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const apiKey = process.env['LOVABLE_API_KEY'];
        if (!apiKey) return new Response("AI is not configured", { status: 500 });
        const body = (await request.json()) as Body;
        const p = body.prefs;
        const a = body.artwork;
        const system = `You are a warm, knowledgeable museum audio guide speaking directly to one visitor. Your words will be read aloud, so write natural spoken prose: no lists, no markdown, no headings.
Visitor profile:
- Desired depth: ${p.depth}
- Interest: ${p.era}
- Focus: ${p.focus}
- Tone: ${p.tone}
- Time available: ${p.time}
Artwork: "${a.title}" by ${a.artist} (${a.year}).
Curator's generic description (source of truth, do not invent facts beyond it except widely known context): ${a.description}
Length: "Quick glance" ≈ 50 words, "A good overview" ≈ 100 words, "Deep dive" ≈ 180 words. Answers to questions: 2–4 spoken sentences.`;
        const messages =
          body.mode === "describe"
            ? [{ role: "user" as const, content: "Give me the personalized audio description of this artwork." }]
            : [
                ...(body.history ?? []),
                { role: "user" as const, content: `I'm interrupting with a question: ${body.question}` },
              ];
        const provider = createOpenAI({
          baseURL: "https://ai.gateway.lovable.dev/v1",
          apiKey,
          headers: { "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "vercel-ai-sdk" },
        });
        try {
          const result = streamText({
            model: provider.responses("openai/gpt-6-astra"),
            system,
            messages,
            abortSignal: request.signal,
            providerOptions: {
              openai: {
                store: false,
                forceReasoning: true,
                reasoningEffort: "low",
                reasoningSummary: "auto",
                include: ["reasoning.encrypted_content"],
              },
            },
          });
          return result.toTextStreamResponse();
        } catch (e) {
          return new Response(e instanceof Error ? e.message : "AI error", { status: 500 });
        }
      },
    },
  },
});
