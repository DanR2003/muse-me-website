// Which AI backend serves a visit. The client asks /api/provider once when a visit starts and
// sends the answer with every guide/transcribe request, so a visit never switches mid-way.
import { createOpenAI } from "@ai-sdk/openai";
import { streamText, type LanguageModel } from "ai";

export const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1";
const LOVABLE_MODEL = "openai/gpt-6-astra";
const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/openai";

// In order of preference.
export const PROVIDERS = ["lovable", "gemini-3.8-flash", "gemini-3.5-flash"] as const;
export type ProviderId = (typeof PROVIDERS)[number];

const PROBE_TIMEOUT_MS = 3000;

export function lovableKey() { return process.env["LOVABLE_API_KEY"]; }
export function geminiKey() { return process.env["GEMINI_API_KEY"]; }

function configured(id: ProviderId) {
  return id === "lovable" ? !!lovableKey() : !!geminiKey();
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
async function probe(id: ProviderId): Promise<boolean> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), PROBE_TIMEOUT_MS);
  try {
    const { model, providerOptions } = guideModel(id);
    const result = streamText({ model, providerOptions, prompt: "Reply with OK.", maxRetries: 0, abortSignal: ctrl.signal });
    for await (const part of result.fullStream) {
      if (part.type === "error" || part.type === "abort") return false;
      if (part.type === "start-step" || part.type === "text-delta") return true;
    }
    return false;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
    ctrl.abort(); // don't pay for the rest of the reply
  }
}

// Probes every configured provider at once and returns the most preferred one that answered.
export async function chooseProvider(): Promise<ProviderId | null> {
  const ids = PROVIDERS.filter(configured);
  const ok = await Promise.all(ids.map(probe));
  const chosen = ids.find((_, i) => ok[i]) ?? null;
  console.log("ai provider check:", ids.map((id, i) => `${id}=${ok[i] ? "ok" : "failed"}`).join(" "), "→", chosen);
  return chosen;
}
