// Plan content once; the existing voice queue reads its sentences without re-prompting
// the original question for every segment.
const sentenceSegments = new Intl.Segmenter("en", { granularity: "sentence" });
export const NARRATION_POLICY = `Match answer length to the visitor's request. A narrow factual question needs a direct, brief answer. A request to describe a painting, tell its story, explain it in depth or expand substantially deserves a connected account of roughly 120–180 words in 6–8 sentences, unless the visitor asks for a different length.
When narrate_answer is available, use it for EVERY answer, including recommendations, acknowledgements and brief factual answers. Compose the COMPLETE coherent answer once in its sentences array. Brief answers need only 1–3 sentences; a recommendation normally names one work and gives one reason. Longer accounts progress from visible details to technique, supported background and meaning. Each entry is ONE natural sentence, preferably 15–25 words and at most 40 words; never put a paragraph or several sentences in one entry. Do not repeat the title, opening or facts between entries. Do not speak the answer, a summary or a planning announcement before calling it. The application will read the sentences as one answer, then stop. Direct audio is reserved for the brief introduction immediately accompanying a real lookup_artwork_context call.
Resolve any needed missing evidence with lookup_artwork_context FIRST; once evidence arrives, narrate_answer can deliver a longer answer without another search. Its draft is not new evidence and does not mean the visitor has heard it. When the application explicitly requests a navigation bridge, use this same playback tool for just the one short bridge. If this tool is unavailable, write the requested full answer directly. Always follow an explicit request to be brief.`;

export const NARRATE_ANSWER_TOOL = {
  type: "function",
  name: "narrate_answer",
  description:
    "Prepare EVERY spoken answer, short or long, including recommendations and acknowledgements, or one navigation bridge requested by the application. Compose it once as ordered, non-repeating sentences, exactly one sentence per entry. This only schedules speech; it does not research.",
  parameters: {
    type: "object",
    additionalProperties: false,
    required: ["artworkId", "sentences"],
    properties: {
      artworkId: {
        type: ["string", "null"],
        description:
          "When viewing a painting, use current activeArtworkId. In the gallery room, use null or the ID of a room artwork being recommended; a recommendation does not select it.",
      },
      sentences: {
        type: "array",
        minItems: 1,
        maxItems: 10,
        items: { type: "string" },
        description:
          "The complete answer in order; exactly one sentence per entry, preferably 15–25 words and at most 40 words each, 300 words overall. Brief answers use 1–3 sentences; a requested story normally uses 6–8 sentences, around 120–180 words. A navigation bridge is exactly one sentence.",
      },
    },
  },
} as const;

export function navigationNarrationTool(sentences: number) {
  return {
    ...NARRATE_ANSWER_TOOL,
    parameters: {
      ...NARRATE_ANSWER_TOOL.parameters,
      properties: {
        ...NARRATE_ANSWER_TOOL.parameters.properties,
        sentences: {
          ...NARRATE_ANSWER_TOOL.parameters.properties.sentences,
          minItems: sentences,
          maxItems: sentences,
        },
      },
    },
  };
}

export function parseNarration(args: string): { artworkId: string | null; sentences: string[] } {
  const value = JSON.parse(args) as { artworkId?: unknown; sentences?: unknown };
  if (
    (value.artworkId !== null && typeof value.artworkId !== "string") ||
    !Array.isArray(value.sentences) ||
    value.sentences.length < 1 ||
    value.sentences.length > 10
  )
    throw new Error("Invalid narration plan");
  const sentences = value.sentences.map((sentence: unknown) => {
    if (
      typeof sentence !== "string" ||
      !sentence.trim() ||
      sentence.length > 600 ||
      sentence.trim().split(/\s+/).length > 50
    )
      throw new Error("Invalid narration sentence");
    return sentence.trim();
  });
  if (
    new Set(sentences.map((sentence) => sentence.toLowerCase())).size !== sentences.length ||
    sentences.join(" ").split(/\s+/).length > 300
  )
    throw new Error("Repetitive or oversized narration plan");
  // A model can place two sentences in one entry. Keep actual sentence boundaries
  // so selecting another work never retains that whole paragraph as one audio item.
  return {
    artworkId: value.artworkId as string | null,
    sentences: sentences.flatMap((text) => {
      const parts: string[] = [];
      let pending = "";
      for (const part of sentenceSegments.segment(text)) {
        pending += part.segment;
        // Intl can treat the initials in J. M. W. Turner as sentence ends.
        if (/\b[A-Z]\.\s*$/u.test(pending)) continue;
        parts.push(pending.trim());
        pending = "";
      }
      if (pending.trim()) parts.push(pending.trim());
      return parts;
    }),
  };
}
