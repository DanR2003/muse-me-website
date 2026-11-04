import type { VisitorProfile } from "./visitor-profile.ts";

// What the live guide may ask the researcher for.
export const TOOL_PURPOSES = ["fill_gap", "expand", "verify", "new_sources"] as const;
// interests: the app's own lookup of what in a work relates to the visitor's interests.
export const RESEARCH_PURPOSES = [...TOOL_PURPOSES, "interests"] as const;
export type ResearchPurpose = (typeof RESEARCH_PURPOSES)[number];
export type ResearchOptions = {
  purpose?: ResearchPurpose;
  knownSourceUrls?: string[];
  knownFacts?: string[];
  profile?: VisitorProfile; // personalizes a question lookup; never part of shared dossiers
};

export const RESEARCH_POLICY = `Choose based on the visitor's current information need, resolving short follow-ups from the recent conversation. Your scope includes artworks, artists and their wider historical context.
Answer directly when the curator description or sourced cards fully cover the request. Requests to explain a known fact or identify its existing citation need no search. When asked to expand, provide relevant facts not already explained; if the available evidence adds nothing new, use lookup_artwork_context with purpose expand.
A first request such as "tell me about this painting" or "describe it" asks for an account from the supplied descriptions and cards, not expansion beyond them. In the gallery room, use the matching artwork's room description and cards even before it is selected. A longer answer does not itself require research. Do not invent an extra research goal about symbolism or biography that the visitor did not request. Announce research only for a specific missing fact you are actually about to look up; never add "I'll look into it" to an answer already covered by context.
Use the tool for missing facts (fill_gap), an explicit request to re-check evidence (verify), or additional or independent evidence (new_sources). An ordinary factual question is not an explicit request to re-check a fact already supplied. When verification requires a different source, use new_sources. These are separate research needs: a citation already supplied does not satisfy a request for new evidence. Carry out research yourself rather than directing the visitor to do it. A limitation in one source describes that source's coverage, not the limits of all knowledge about the subject.
Before a real lookup, give a brief introduction of at most two short sentences, then call immediately. If a relevant part is already verified and has not been explained, say that part first and announce only the missing part being checked. If the requested information is wholly missing, announce the check and invite the visitor to look at an actual supplied visual anchor when available; otherwise invite quiet observation without naming an unsupported feature. Use an invitation, not a question expecting a reply. Keep the introduction short so research starts while its audio is playing. Include an answerPlan identifying the existing fact references used and the remaining question. Wait for the explicit result before answering the unverified part. Reuse relevant evidence already supplied; do not repeat the same search without a new information need.
Answer from concrete findings and their attached sources. New verified evidence supersedes earlier assistant uncertainty. Distinguish a completed search without relevant evidence from busy, unavailable or timed-out research. Name the source actually supporting a claim; add citation metadata only when supplied. Preserve the specific limits of each finding and link research methods only to findings they establish. Background context updates alone are not requests to speak.`;

export const CONTEXT_LOOKUP_TOOL = {
  type: "function",
  name: "lookup_artwork_context",
  description:
    "Obtain evidence about the active artwork, its artist or historical context. Use for missing facts, expansion, fresh verification or independent evidence. Before calling, give a brief introduction: a relevant unspoken verified fact plus what remains to check when coverage is partial; otherwise a checking statement and invitation to observe a supplied visual anchor. Use at most two short sentences, then call immediately while they play. answerPlan records the actual references introduced. Wait for the result before answering the missing part.",
  parameters: {
    type: "object",
    additionalProperties: false,
    required: ["artworkId", "question", "purpose", "answerPlan"],
    properties: {
      artworkId: { type: "string" },
      question: {
        type: "string",
        description:
          "Self-contained research question resolving the visitor's latest request in conversation context.",
      },
      purpose: {
        type: "string",
        enum: [...TOOL_PURPOSES],
        description:
          "fill_gap: missing fact; expand: new information beyond what was already discussed; verify: explicit request to re-check evidence, not an ordinary factual question; new_sources: additional or independent evidence rather than repeating an existing citation.",
      },
      answerPlan: {
        type: "object",
        additionalProperties: false,
        required: ["coverage", "knownFacts", "visualCardId"],
        properties: {
          coverage: { type: "string", enum: ["partial", "missing"] },
          knownFacts: {
            type: "array",
            maxItems: 2,
            description:
              "References to relevant, previously unspoken facts used in the brief introduction. Empty when the requested knowledge is missing; the question field specifies only what still needs checking.",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["cardId", "factIndex"],
              properties: {
                cardId: { type: "string" },
                factIndex: { type: "integer", minimum: 0 },
              },
            },
          },
          visualCardId: {
            type: ["string", "null"],
            description:
              "Card supplying the visual anchor used in the introduction. For missing coverage, select an available current card with lookAt/visualAnchor; null when none is supplied or the partial answer needs no visual invitation. Never invent a visual feature.",
          },
        },
      },
    },
  },
} as const;
