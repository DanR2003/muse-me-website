import { createFileRoute } from "@tanstack/react-router";
import { streamText, type ModelMessage } from "ai";
import {
  createLovableAiGatewayRunIdFetch,
  getLovableAiGatewayRunId,
  withLovableAiGatewayRunIdHeader,
} from "@/lib/ai-gateway.server";
import { guideModel, resolveProvider } from "@/lib/ai-providers.server";

type Body = {
  mode: "describe" | "ask";
  prefs: { length: string; era: string; focus: string; tone: string };
  artwork: { title: string; artist: string; year: string; description: string };
  history?: { role: "user" | "assistant"; content: string }[];
  question?: string;
  provider?: string;
};

export const Route = createFileRoute("/api/guide")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = (await request.json()) as Body;
        const provider = resolveProvider(body.provider);
        if (!provider) return new Response("AI is not configured", { status: 500 });
        const p = body.prefs;
        const a = body.artwork;
        const system = `You are a museum audio guide speaking directly to one visitor. Your words will be read aloud, so write natural spoken prose: no lists, no markdown, no headings.
Visitor profile:
- Listening time per artwork: ${p.length}
- Interest: ${p.era}
- Focus: ${p.focus}
- Tone: ${p.tone}
Artwork: "${a.title}" by ${a.artist} (${a.year}).
Curator's generic description (source of truth, do not invent facts beyond it except widely known context): ${a.description}

Your job is to make this clearly DIFFERENT from the generic description, shaped by every item in the profile. Do not paraphrase the curator text in order; select, reorder and reframe it.
- Focus drives the content: open with and spend most of the words on the visitor's focus (e.g. technique → brushwork, materials, composition; story → the artist's life, the moment, the people; color → palette and light). Drop details unrelated to the focus.
- Interest: if it matches this artwork's era or style, use richer terms; if not, build a bridge from what they like to this work.
- Tone sets the voice: playful → light, witty, a surprising fact; scholarly → precise vocabulary; warm → like a friend talking.
- Keep it simple and jargon-free; one striking idea beats many facts.
- Include one concrete thing to look at in the painting right now, tied to their focus.
- Speak to "you". Never mention the profile or that it's personalized.
Length is strict: "About 30 seconds" ≈ 70 words, "About a minute" ≈ 140 words, "A little longer" ≈ 200 words. Never exceed it. Answers to questions: 1–3 short spoken sentences, in the same tone and focus.`;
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
        const { model, providerOptions } = guideModel(provider, runIdFetch.fetch);
        const result = streamText({
          model,
          system,
          messages,
          abortSignal: request.signal,
          maxRetries: 0,
          providerOptions,
        });
        const response = result.toTextStreamResponse();
        return provider === "lovable" ? withLovableAiGatewayRunIdHeader(response, runIdFetch) : response;
      },
    },
  },
});
