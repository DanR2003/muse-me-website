import type { ContextResult } from "./guide-context";
import type { GuideMemory } from "./guide-memory";
import { monitorHeaders, monitorClient } from "./guide-monitor-browser.ts";
import type { ResearchPurpose } from "./research-policy.ts";
import {
  emptyProfile,
  interestKey,
  profileIsEmpty,
  type ProfileEntry,
} from "./visitor-profile.ts";

// This is the background loop. It prepares artwork dossiers and handles explicit knowledge-gap lookups;
// there is no idle polling or repeated search while the visitor is silent.
export class ContextLoop {
  private active: string | null = null;
  private revision = 0;
  private request: AbortController | undefined;
  private dossiers = new Map<string, Promise<ContextResult>>();
  private questions = new Map<string, Promise<ContextResult>>();
  private interestJobs = new Map<string, Promise<ContextResult | null>>(); // per work and interest

  constructor(
    private memory: GuideMemory,
    private onUpdate: () => void,
    // Native browser fetch needs its Window receiver; calling a stored reference as
    // this.fetcher() otherwise throws "Illegal invocation" before any request is sent.
    private fetcher: typeof fetch = (...args) => globalThis.fetch(...args),
  ) {}

  select(artworkId: string | null) {
    this.active = artworkId;
    this.beginTurn();
  }

  // Called at speech onset (not at the later ASR transcript), or when a typed question arrives.
  // This avoids mistaking a late transcript of the same question for a new correction.
  beginTurn() {
    this.revision++;
    this.request?.abort();
    this.questions.clear();
  }

  prefetch(artworkId: string): Promise<ContextResult> {
    const existing = this.dossiers.get(artworkId);
    if (existing) return existing;
    const traceId = crypto.randomUUID();
    const job = this.fetcher("/api/context", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...monitorHeaders(traceId) },
      body: JSON.stringify({ artworkId }),
      signal: AbortSignal.timeout(55000),
    })
      .then(async (res) => {
        if (!res.ok) throw new Error("Context unavailable");
        const result = (await res.json()) as ContextResult;
        if (result.artworkId !== artworkId) throw new Error("Wrong artwork context");
        this.memory.addCards(result.cards);
        monitorClient("context", "prefetch_received", result, { traceId });
        if (result.status !== "researched") this.dossiers.delete(artworkId);
        if (this.active === artworkId) this.onUpdate();
        return result;
      })
      .catch((error: unknown) => {
        this.dossiers.delete(artworkId);
        throw error;
      });
    this.dossiers.set(artworkId, job);
    return job;
  }

  // What in this work relates to the visitor's interests. Each interest is researched on its own
  // and kept, so a new interest costs one lookup and earlier findings don't change. Unlike a
  // question lookup it is not cancelled by a new turn. Resolves once every interest is done.
  async interests(artworkId: string): Promise<ContextResult[] | null> {
    const profile = this.memory.profile;
    const key = interestKey(profile);
    if (!key) return null;
    const results = await Promise.all(
      profile.interests.map((interest) => this.interest(artworkId, interest)),
    );
    // Interests changed while this was running: the newer call owns this work's cards.
    if (interestKey(this.memory.profile) !== key) return null;
    const done = results.filter((r): r is ContextResult => r?.status === "researched");
    this.memory.setInterestCards(
      artworkId,
      done.flatMap((r) => r.cards),
    );
    if (this.active === artworkId) this.onUpdate();
    return done;
  }

  private interest(artworkId: string, interest: ProfileEntry): Promise<ContextResult | null> {
    const id = JSON.stringify([artworkId, interest.topic, interest.explore]);
    const existing = this.interestJobs.get(id);
    if (existing) return existing;
    const traceId = crypto.randomUUID();
    const job = this.fetcher("/api/context", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...monitorHeaders(traceId) },
      body: JSON.stringify({
        artworkId,
        purpose: "interests",
        question:
          `What in this artwork, its making, its subject or its artist's life genuinely relates to the visitor's interest in ${interest.topic}${interest.explore ? ` (${interest.explore})` : ""}?`.slice(
            0,
            1200,
          ),
        knownFacts: this.memory.cards
          .filter((c) => c.artworkId === artworkId && !c.interest)
          .flatMap((c) => c.facts)
          .slice(-24)
          .map((f) => f.slice(0, 500)),
        profile: { ...emptyProfile(), interests: [interest] },
      }),
      signal: AbortSignal.timeout(55000),
    })
      .then(async (res) => {
        if (!res.ok) throw new Error("Context unavailable");
        const result = (await res.json()) as ContextResult;
        if (result.artworkId !== artworkId) throw new Error("Wrong artwork context");
        if (result.status !== "researched") this.interestJobs.delete(id); // try again next time
        monitorClient("context", "interests_received", result, { traceId });
        return result;
      })
      .catch((error: unknown) => {
        this.interestJobs.delete(id);
        monitorClient(
          "context",
          "interests_error",
          { artworkId, message: error instanceof Error ? error.message : String(error) },
          { traceId, level: "error" },
        );
        return null;
      });
    this.interestJobs.set(id, job);
    if (this.interestJobs.size > 48)
      this.interestJobs.delete(this.interestJobs.keys().next().value!);
    return job;
  }

  async lookup(
    artworkId: string,
    question: string,
    traceId: string = crypto.randomUUID(),
    signal?: AbortSignal,
    purpose: ResearchPurpose = "fill_gap",
  ): Promise<ContextResult | null> {
    if (artworkId !== this.active) return null;
    const revision = this.revision;
    const key = `${artworkId}:${revision}:${purpose}`;
    let job = this.questions.get(key);
    if (!job) {
      this.request?.abort();
      const controller = new AbortController();
      this.request = controller;
      job = this.fetcher("/api/context", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...monitorHeaders(traceId) },
        body: JSON.stringify({
          artworkId,
          question: question.slice(0, 1200),
          purpose,
          knownSourceUrls: [
            ...new Set(
              this.memory.cards
                .filter((c) => c.artworkId === artworkId)
                .flatMap((c) => c.sources.map((s) => s.url)),
            ),
          ].slice(-24),
          knownFacts: this.memory.cards
            .filter((c) => c.artworkId === artworkId)
            .flatMap((c) => c.facts)
            .slice(-24)
            .map((f) => f.slice(0, 500)),
          history: this.memory.messages.slice(-16),
          // Only question lookups are personalized; prefetched dossiers stay shared and generic.
          ...(profileIsEmpty(this.memory.profile) ? {} : { profile: this.memory.profile }),
        }),
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(55000),
          ...(signal ? [signal] : []),
        ]),
      }).then(async (res) => {
        if (!res.ok) throw new Error("Context unavailable");
        return (await res.json()) as ContextResult;
      });
      this.questions.set(key, job);
      if (this.questions.size > 12) this.questions.delete(this.questions.keys().next().value!);
      job.catch(() => this.questions.delete(key));
    }
    let result: ContextResult;
    try {
      result = await job;
    } catch (error) {
      if (revision !== this.revision || this.active !== artworkId) {
        monitorClient(
          "context",
          "lookup_discarded",
          { artworkId, reason: "New turn or artwork; request cancelled" },
          { traceId },
        );
        return null;
      }
      monitorClient(
        "context",
        "lookup_error",
        { message: error instanceof Error ? error.message : String(error) },
        { traceId, level: "error" },
      );
      throw error;
    }
    // A late answer must not change the topic after the visitor has moved or corrected a question.
    if (
      revision !== this.revision ||
      this.active !== artworkId ||
      result.artworkId !== artworkId ||
      this.questions.get(key) !== job
    ) {
      monitorClient(
        "context",
        "lookup_discarded",
        { artworkId, reason: "Stale result" },
        { traceId },
      );
      return null;
    }
    this.memory.addCards(result.cards);
    monitorClient("context", "lookup_received", result, { traceId });
    this.onUpdate();
    return result;
  }

  dispose() {
    this.select(null);
  }
}
