import { createFileRoute } from "@tanstack/react-router";
import { createOpenAI } from "@ai-sdk/openai";
import { streamText, type ModelMessage } from "ai";
import {
  createLovableAiGatewayRunIdFetch,
  getLovableAiGatewayRunId,
  withLovableAiGatewayRunIdHeader,
} from "@/lib/ai-gateway.server";

const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1";
const MODEL = "openai/gpt-6-astra";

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
        const apiKey = process.env["LOVABLE_API_KEY"];
        if (!apiKey) return new Response("AI is not configured", { status: 500 });
        const body = (await request.json()) as Body;
        const p = body.prefs;
        const a = body.artwork;
        const system = `You are a museum audio guide speaking directly to one visitor. Your words will be read aloud, so write natural spoken prose: no lists, no markdown, no headings.
Visitor profile:
- Desired depth: ${p.depth}
- Interest: ${p.era}
- Focus: ${p.focus}
- Tone: ${p.tone}
- Time available: ${p.time}
Artwork: "${a.title}" by ${a.artist} (${a.year}).
Curator's generic description (source of truth, do not invent facts beyond it except widely known context): ${a.description}

Your job is to make this clearly DIFFERENT from the generic description, shaped by every item in the profile. Do not paraphrase the curator text in order; select, reorder and reframe it.
- Focus drives the content: open with and spend most of the words on the visitor's focus (e.g. technique → brushwork, materials, composition; story → the artist's life, the moment, the people; emotion → mood, what it feels like to stand here; history/context → era, events, influence). Drop details unrelated to the focus.
- Interest: if it matches this artwork's era or style, go deeper and use richer terms; if not, build a bridge from what they like to this work.
- Tone sets the voice: playful → light, witty, a surprising fact; scholarly → precise vocabulary; calm/poetic → slow, sensory imagery; casual → like a friend talking.
- Depth sets vocabulary: beginners get no jargon (explain any term in a few words); experts get specifics.
- Time: short time → one striking idea; lots of time → layered, and end with one thing to look for.
- Always include one concrete thing to look at in the painting right now, tied to their focus.
- Speak to "you". Never mention the profile or that it's personalized.
Length: "Quick glance" ≈ 50 words, "A good overview" ≈ 100 words, "Deep dive" ≈ 180 words. Answers to questions: 2–4 spoken sentences, in the same tone and focus.`;
        const messages: ModelMessage[] =
          body.mode === "describe"
            ? [
                {
                  role: "user",
                  content: "Give me the personalized audio description of this artwork.",
                },
              ]
            : [
                ...(body.history ?? []),
                {
                  role: "user",
                  content: `I'm interrupting with a question: ${body.question}`,
                },
              ];
        const runIdFetch = createLovableAiGatewayRunIdFetch(getLovableAiGatewayRunId(request));
        const provider = createOpenAI({
          baseURL: GATEWAY_URL,
          apiKey,
          headers: { "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "vercel-ai-sdk" },
          fetch: runIdFetch.fetch,
        });
        const result = streamText({
          model: provider.responses(MODEL),
          system,
          messages,
          abortSignal: request.signal,
          maxRetries: 0,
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
        return withLovableAiGatewayRunIdHeader(result.toTextStreamResponse(), runIdFetch);
      },
    },
  },
});
