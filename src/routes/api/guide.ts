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
    case "arrival":
      return [...(body.history ?? []), { role: "user", content: "(I arrive at this artwork.)" }];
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

// {"sentences": ["…", "…"]} → the sentences as one spoken text; "" if it isn't that shape.
function unwrapSentences(text: string): string {
  try {
    const value = JSON.parse(text) as { sentences?: unknown };
    return Array.isArray(value.sentences)
      ? value.sentences.filter((s): s is string => typeof s === "string").join(" ")
      : "";
  } catch {
    return "";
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
        const attempt = () =>
          streamText({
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
        // GPT-6 Luna sometimes finishes with an empty answer (in tests, a third to half of the
        // descriptions, whatever the reasoning effort). Nothing has been sent yet then, so ask again.
        const text = new ReadableStream<string>({
          async start(controller) {
            try {
              for (let tries = 0; tries < 3; tries++) {
                let wrote = false;
                // The model sometimes copies the voice guide's narrate_answer format
                // ({"sentences": [...]}); such an answer is held back and unwrapped.
                let held: string | null = null;
                for await (const delta of attempt().textStream) {
                  if (!delta) continue;
                  if (held === null && !wrote && delta.trimStart().startsWith("{")) held = "";
                  if (held !== null) {
                    held += delta;
                    continue;
                  }
                  wrote = true;
                  controller.enqueue(delta);
                }
                if (held !== null) {
                  const spoken = unwrapSentences(held);
                  if (spoken) {
                    wrote = true;
                    controller.enqueue(spoken);
                  }
                }
                if (wrote || request.signal.aborted) break;
                monitorServer(
                  trace,
                  "classic-guide",
                  "empty_retry",
                  { attempt: tries + 1 },
                  { model: modelId },
                );
              }
              controller.close();
            } catch (error) {
              controller.error(error);
            }
          },
        });
        const response = new Response(text.pipeThrough(new TextEncoderStream()), {
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
        return provider === "lovable"
          ? withLovableAiGatewayRunIdHeader(response, runIdFetch)
          : response;
      },
    },
  },
});
