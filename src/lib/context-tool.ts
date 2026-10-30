import type { ContextResult, CueCard } from "./guide-context.ts";
import type { ResearchPurpose } from "./research-policy.ts";

export type ContextToolResult = {
  status: "ready" | "not_found" | "unavailable" | "busy" | "timeout";
  artworkId: string;
  cards: CueCard[];
  sourcesChecked: boolean;
  purpose?: ResearchPurpose;
  reason?: string;
};

// A failed service cannot establish that no relevant evidence exists.
export function contextToolResult(result: ContextResult): ContextToolResult {
  const verified = result.cards.filter((c) => c.origin === "research" && c.sources.length);
  let status = result.outcome ?? (result.status === "researched" ? "ready" : "unavailable");
  if (status === "ready" && !verified.length) status = "unavailable";
  if (status === "not_found" && result.sourcesChecked !== true) status = "unavailable";
  return {
    status,
    artworkId: result.artworkId,
    cards: status === "ready" ? verified : result.cards.filter((c) => c.origin === "curator"),
    sourcesChecked: status === "ready" || result.sourcesChecked === true,
    ...(result.purpose ? { purpose: result.purpose } : {}),
    ...(result.diagnostics ? { reason: result.diagnostics.reason } : {}),
  };
}

export async function awaitContextLookup<T>(
  lookup: (signal: AbortSignal) => Promise<T>,
  timeoutMs = 45000,
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout>;
  try {
    return await Promise.race([
      lookup(controller.signal),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          const error = new DOMException("Research deadline exceeded", "TimeoutError");
          reject(error);
          controller.abort(error);
        }, timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer!);
  }
}

export function contextContinuation(instructions: string, output: string): string {
  let status = "unavailable";
  let purpose: string | undefined;
  try {
    const result = JSON.parse(output) as { status: string; purpose?: string };
    status = result.status;
    purpose = result.purpose;
  } catch {
    /* Malformed results cannot establish missing evidence. */
  }
  let action: string;
  switch (status) {
    case "ready":
    case "researched": // Older cached/replayed tool results.
      action =
        "Research has finished. Answer using the new function result. New verified facts supersede earlier assistant claims that information was missing. Lead with concrete findings and name the supporting institution or publication. Limit uncertainty to the specific unsupported detail. Cite supplied titles without adding dates, authors or metadata absent from the evidence.";
      break;
    case "not_found":
      if (purpose === "new_sources") {
        action =
          "The search finished without finding additional verified sources beyond those already supplied. State that limited outcome; existing verified facts remain valid. Do not present a previously supplied source as a new discovery or claim that no other sources exist.";
        break;
      }
      action =
        "The search completed but found no verified information relevant to the requested detail. Say narrowly that the sources checked did not establish that detail. Do not claim that nobody knows, that no information exists, or that the service was unavailable. You may distinguish already verified background facts.";
      break;
    case "busy":
      action =
        "The research service is busy. Tell the visitor source verification is temporarily busy and the requested detail has not been checked. Do not say the search found nothing.";
      break;
    case "timeout":
      action =
        "Research exceeded its deadline. Tell the visitor the check did not finish in time, so the requested detail is still unverified. Do not say the search found nothing.";
      break;
    default:
      action =
        "Source verification is currently unavailable. Plainly tell the visitor you cannot verify the requested detail right now because the lookup is unavailable. Do not imply that you checked sources and found nothing.";
  }
  return `${instructions}\n${action}\nThis lookup is complete. Do not start another lookup or announce another search for the same question. If a longer description was requested, narrate_answer may deliver it using this evidence; otherwise answer directly. Answer in English.`;
}
