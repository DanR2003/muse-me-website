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

export function mergeCards(existing: CueCard[], fresh: CueCard[]): CueCard[] {
  const byId = new Map(existing.map((c) => [c.id, c]));
  for (const card of fresh) byId.set(card.id, card);
  return [...byId.values()].slice(-48);
}

export function formatCueCards(cards: CueCard[], artworkId: string): string {
  return JSON.stringify(
    cards
      .filter((c) => c.artworkId === artworkId)
      .slice(-8)
      .map((c) => ({
        id: c.id,
        topic: c.topic,
        facts: c.facts,
        lookAt: c.visualAnchor,
        possibleNextQuestion: c.followUp,
        sources: c.sources,
        origin: c.origin,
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
