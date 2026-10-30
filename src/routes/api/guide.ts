import { createFileRoute } from "@tanstack/react-router";
import { streamText, type ModelMessage } from "ai";
import {
  createLovableAiGatewayRunIdFetch,
  getLovableAiGatewayRunId,
  withLovableAiGatewayRunIdHeader,
} from "@/lib/ai-gateway.server";
import { guideModel, resolveProvider } from "@/lib/ai-providers.server";
import { systemPrompt, type GuideBody as Body } from "@/lib/guide-prompts";
import { monitorServer, requestTrace, errorDetails } from "@/lib/guide-monitor.server";

function messages(body: Body): ModelMessage[] {
  switch (body.mode) {
    case "welcome":
      return [{ role: "user", content: "I've just walked into the room." }];
    case "chat":
      return [...(body.history ?? []), { role: "user", content: body.question ?? "" }];
    case "return":
      return [
        ...(body.history ?? []),
        { role: "user", content: "(I step back into the middle of the room.)" },
      ];
    case "describe":
      return [{ role: "user", content: "Tell me about this work." }];
    case "transition":
      return [
        ...(body.history ?? []),
        { role: "user", content: "(I move closer to this artwork.)" },
      ];
    case "ask":
      return [
        ...(body.history ?? []),
        { role: "user", content: `I'm interrupting with a question: ${body.question}` },
      ];
  }
}

export const Route = createFileRoute("/api/guide")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = (await request.json()) as Body;
        const provider = resolveProvider(body.provider);
        if (!provider) return new Response("AI is not configured", { status: 500 });
        if (
          (body.mode === "describe" || body.mode === "ask" || body.mode === "transition") &&
          !body.artwork
        ) {
          return new Response("Missing artwork", { status: 400 });
        }
        const runIdFetch = createLovableAiGatewayRunIdFetch(getLovableAiGatewayRunId(request));
        const { model, providerOptions } = guideModel(provider, runIdFetch.fetch);
        const modelId = typeof model === "string" ? model : model.modelId;
        const trace = requestTrace(request);
        const started = Date.now();
        let draftText = "";
        let lastDraft = 0;
        monitorServer(
          trace,
          "classic-guide",
          "request",
          {
            provider,
            mode: body.mode,
            question: body.question,
            cueCards: body.cueCards,
            system: systemPrompt(body),
            messages: messages(body),
            providerOptions,
          },
          { model: modelId },
        );
        const result = streamText({
          model,
          system: systemPrompt(body),
          messages: messages(body),
          abortSignal: request.signal,
          maxRetries: 0,
          providerOptions,
          onChunk: ({ chunk }) => {
            if (chunk.type !== "text-delta") return;
            draftText += chunk.text;
            if (Date.now() - lastDraft >= 120) {
              monitorServer(
                trace,
                "classic-guide",
                "transcript",
                { text: draftText, streaming: true },
                { model: modelId },
              );
              lastDraft = Date.now();
            }
          },
          onFinish: ({ text, totalUsage, finishReason }) => {
            monitorServer(
              trace,
              "classic-guide",
              "response",
              { text, usage: totalUsage, finishReason },
              { model: modelId, durationMs: Date.now() - started },
            );
          },
          onError: ({ error }) => {
            monitorServer(trace, "classic-guide", "error", errorDetails(error), {
              model: modelId,
              level: "error",
              durationMs: Date.now() - started,
            });
          },
        });
        const response = result.toTextStreamResponse();
        return provider === "lovable"
          ? withLovableAiGatewayRunIdHeader(response, runIdFetch)
          : response;
      },
    },
  },
});
