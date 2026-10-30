import type { ContextResult } from "./guide-context";
import type { GuideMemory } from "./guide-memory";
import { monitorHeaders, monitorClient } from "./guide-monitor-browser.ts";
import type { ResearchPurpose } from "./research-policy.ts";

// This is the background loop. It prepares artwork dossiers and handles explicit knowledge-gap lookups;
// there is no idle polling or repeated search while the visitor is silent.
export class ContextLoop {
  private active: string | null = null;
  private revision = 0;
  private request: AbortController | undefined;
  private dossiers = new Map<string, Promise<ContextResult>>();
  private questions = new Map<string, Promise<ContextResult>>();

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
