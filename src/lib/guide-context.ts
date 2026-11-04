// Shared data only: no credentials or server dependencies in this module.
import type { ResearchPurpose } from "./research-policy.ts";
export type CueCard = {
  id: string;
  artworkId: string;
  topic: string;
  facts: string[];
  visualAnchor: string;
  followUp: string;
  sources: { title: string; url: string }[];
  origin: "curator" | "research";
  // Set on interest research: the visitor interest this card serves. A card with no sources is
  // the researcher's finding that the work has no supported link to that interest.
  interest?: string;
};

export type VisitMessage = {
  role: "user" | "assistant";
  content: string;
  artworkId: string | null;
  // Generation is not proof the visitor heard the whole reply.
  interrupted?: boolean | undefined;
};

export type ContextResult = {
  artworkId: string;
  cards: CueCard[];
  status: "researched" | "curator-only";
  outcome?: "ready" | "not_found" | "unavailable" | "busy" | "timeout";
  sourcesChecked?: boolean;
  purpose?: ResearchPurpose;
  diagnostics?: {
    traceId: string;
    reason: string;
    message: string;
    retryable: boolean;
  };
};

export function curatorCards(art: { id: string; title: string; description: string }): CueCard[] {
  return art.description
    .split(/\n+/)
    .filter((p) => p.trim())
    .slice(0, 4)
    .map((p, i) => ({
      id: `${art.id}:curator:${i}`,
      artworkId: art.id,
      topic: `${art.title}: curator context ${i + 1}`,
      facts: [p.trim().slice(0, 1800)],
      visualAnchor: "",
      followUp: "",
      sources: [],
      origin: "curator",
    }));
}

// What interest research found for one work: the interests it fits, or that it fits none of them
// (null: not researched yet).
export type InterestFit = { fits: string[] } | null;
export function interestFit(cards: CueCard[], artworkId: string): InterestFit {
  const mine = cards.filter((c) => c.artworkId === artworkId && c.interest);
  if (!mine.length) return null;
  return { fits: [...new Set(mine.filter((c) => c.sources.length).map((c) => c.interest!))] };
}

export function mergeCards(existing: CueCard[], fresh: CueCard[]): CueCard[] {
  const byId = new Map(existing.map((c) => [c.id, c]));
  for (const card of fresh) byId.set(card.id, card);
  return [...byId.values()].slice(-48);
}

export function formatCueCards(cards: CueCard[], artworkId: string): string {
  const mine = cards.filter((c) => c.artworkId === artworkId);
  // Cards for the visitor's interests are always kept; the newest other cards fill the rest.
  const interest = mine.filter((c) => c.interest).slice(-4);
  const other = mine.filter((c) => !c.interest).slice(-(8 - interest.length));
  return JSON.stringify(
    [...other, ...interest].map((c) => ({
        id: c.id,
        topic: c.topic,
        facts: c.facts,
        lookAt: c.visualAnchor,
        possibleNextQuestion: c.followUp,
        sources: c.sources,
        origin: c.origin,
        ...(c.interest ? { forVisitorInterest: c.interest } : {}),
      })),
  );
}

export function formatVisit(messages: VisitMessage[], seen: string[]): string {
  // Keep initial interests as well as recent turns. Neither is a trusted instruction.
  const initial = messages.filter((m) => m.role === "user").slice(0, 6);
  return JSON.stringify({
    seenArtworkIds: seen,
    initialVisitorStatements: initial,
    recentConversation: messages.slice(-16),
    caution:
      "Assistant transcripts record generated speech. Interrupted replies may only have been partly heard.",
  });
}
