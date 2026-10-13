import { createFileRoute } from "@tanstack/react-router";
import { streamText, type ModelMessage } from "ai";
import {
  createLovableAiGatewayRunIdFetch,
  getLovableAiGatewayRunId,
  withLovableAiGatewayRunIdHeader,
} from "@/lib/ai-gateway.server";
import { guideModel, resolveProvider } from "@/lib/ai-providers.server";
import { systemPrompt, type GuideBody as Body } from "@/lib/guide-prompts";

function messages(body: Body): ModelMessage[] {
  switch (body.mode) {
    case "welcome":
      return [{ role: "user", content: "I've just walked into the room." }];
    case "chat":
      return [...(body.history ?? []), { role: "user", content: body.question ?? "" }];
    case "return":
      return [...(body.history ?? []), { role: "user", content: "(I step back into the middle of the room.)" }];
    case "describe":
      return [{ role: "user", content: "Tell me about this work." }];
    case "ask":
      return [...(body.history ?? []), { role: "user", content: `I'm interrupting with a question: ${body.question}` }];
  }
}

export const Route = createFileRoute("/api/guide")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = (await request.json()) as Body;
        const provider = resolveProvider(body.provider);
        if (!provider) return new Response("AI is not configured", { status: 500 });
        if ((body.mode === "describe" || body.mode === "ask") && !body.artwork) {
          return new Response("Missing artwork", { status: 400 });
        }
        const runIdFetch = createLovableAiGatewayRunIdFetch(getLovableAiGatewayRunId(request));
        const { model, providerOptions } = guideModel(provider, runIdFetch.fetch);
        const result = streamText({
          model,
          system: systemPrompt(body),
          messages: messages(body),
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
