// Which AI backend serves a visit. The client asks /api/provider once when a visit starts and
// sends the answer with every guide/transcribe request, so a visit never switches mid-way.
import { createOpenAI } from "@ai-sdk/openai";
import { streamText, type LanguageModel } from "ai";
import { monitorServer, errorDetails, type Trace } from "./guide-monitor.server";

export const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1";
// Our own OpenAI key: GPT-6 Luna is the cheapest current model that writes well (~$0.004 per visit).
const OPENAI_MODEL = "gpt-6-luna";
const LOVABLE_MODEL = "openai/gpt-6-astra";
const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/openai";

// In order of preference: our own OpenAI key (also used by the realtime voice), then the Lovable
// gateway, then Gemini. Lovable is only a fallback, even when deployed there.
export const PROVIDERS = ["openai", "lovable", "gemini-3.8-flash", "gemini-3.5-flash"] as const;
export type ProviderId = (typeof PROVIDERS)[number];

const PROBE_TIMEOUT_MS = 3000;

export function openaiKey() { return process.env["OPENAI_API_KEY"]; }
export function lovableKey() { return process.env["LOVABLE_API_KEY"]; }
export function geminiKey() { return process.env["GEMINI_API_KEY"]; }

function configured(id: ProviderId) {
  return id === "openai" ? !!openaiKey() : id === "lovable" ? !!lovableKey() : !!geminiKey();
}

// The provider a request asked for, or the first configured one if it named none (or an unusable one).
export function resolveProvider(requested: unknown): ProviderId | null {
  const id = PROVIDERS.find((p) => p === requested);
  if (id && configured(id)) return id;
  return PROVIDERS.find(configured) ?? null;
}

export function guideModel(id: ProviderId, fetch?: typeof globalThis.fetch): {
  model: LanguageModel;
  providerOptions: NonNullable<Parameters<typeof streamText>[0]["providerOptions"]>;
} {
  if (id === "openai") {
    const provider = createOpenAI({ apiKey: openaiKey()!, ...(fetch ? { fetch } : {}) });
    // As little reasoning as the model allows: these are short spoken texts. GPT-6 Luna has no
    // "none" (it is dropped with a warning, and the default effort then often ends without any text).
    // Standard processing tier only, never the pricier "fast"/"priority" tiers.
    return {
      model: provider.responses(OPENAI_MODEL),
      providerOptions: { openai: { store: false, reasoningEffort: "low", serviceTier: "default" } },
    };
  }
  if (id === "lovable") {
    const apiKey = lovableKey()!;
    const provider = createOpenAI({
      baseURL: GATEWAY_URL,
      apiKey,
      headers: { "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "vercel-ai-sdk" },
      ...(fetch ? { fetch } : {}),
    });
    return {
      model: provider.responses(LOVABLE_MODEL),
      providerOptions: {
        openai: {
          store: false,
          forceReasoning: true,
          reasoningEffort: "low",
          reasoningSummary: "auto",
          include: ["reasoning.encrypted_content"],
        },
      },
    };
  }
  const gemini = createOpenAI({ baseURL: GEMINI_URL, apiKey: geminiKey()! });
  return { model: gemini.chat(id), providerOptions: {} };
}

// True if the provider accepts a request within the time limit. The reply itself isn't awaited:
// the stream's first step only begins once the provider has answered the request successfully.
async function probe(id: ProviderId, trace: Trace): Promise<boolean> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), PROBE_TIMEOUT_MS);
  try {
    const { model, providerOptions } = guideModel(id);
    const modelId = typeof model === "string" ? model : model.modelId;
    monitorServer(trace, "provider-probe", "request", { prompt: "Reply with OK.", providerOptions }, { model: modelId });
    const result = streamText({ model, providerOptions, prompt: "Reply with OK.", maxRetries: 0, abortSignal: ctrl.signal });
    for await (const part of result.fullStream) {
      if (part.type === "error" || part.type === "abort") {
        monitorServer(trace, "provider-probe", "error", part, { model: modelId, level: "error" });
        return false;
      }
      if (part.type === "start-step" || part.type === "text-delta") {
        monitorServer(trace, "provider-probe", "available", { firstEvent: part, note: "Probe aborted after first successful event to avoid generating unused text." }, { model: modelId });
        return true;
      }
    }
    return false;
  } catch (error) {
    monitorServer(trace, "provider-probe", "error", errorDetails(error), { level: "error" });
    return false;
  } finally {
    clearTimeout(timer);
    ctrl.abort(); // don't pay for the rest of the reply
  }
}

// Probes every configured provider at once and returns the most preferred one that answered.
export async function chooseProvider(trace: Trace): Promise<ProviderId | null> {
  const ids = PROVIDERS.filter(configured);
  const ok = await Promise.all(ids.map((id) => probe(id, trace)));
  const chosen = ids.find((_, i) => ok[i]) ?? null;
  console.log("ai provider check:", ids.map((id, i) => `${id}=${ok[i] ? "ok" : "failed"}`).join(" "), "→", chosen);
  return chosen;
}
