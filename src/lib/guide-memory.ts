import type { CueCard, VisitMessage } from "./guide-context";
import { mergeCards } from "./guide-context.ts";
import { emptyProfile, sanitizeProfile, type VisitorProfile } from "./visitor-profile.ts";

const STORAGE_KEY = "musi:visit:v1";
type SavedVisit = {
  version: 1;
  messages: VisitMessage[];
  seen: string[];
  cards: CueCard[];
  profile?: VisitorProfile;
};

export class GuideMemory {
  messages: VisitMessage[] = [];
  seen: string[] = [];
  cards: CueCard[] = [];
  profile: VisitorProfile = emptyProfile();

  // A new visit forgets everything from the previous one, including the visitor profile.
  reset() {
    this.messages = [];
    this.seen = [];
    this.cards = [];
    this.profile = emptyProfile();
    this.save();
  }

  restore() {
    try {
      const data = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "null") as SavedVisit | null;
      if (
        data?.version !== 1 ||
        !Array.isArray(data.messages) ||
        !Array.isArray(data.seen) ||
        !Array.isArray(data.cards)
      )
        return;
      this.messages = data.messages
        .filter(
          (m) =>
            (m.role === "user" || m.role === "assistant") &&
            typeof m.content === "string" &&
            (m.artworkId === null || typeof m.artworkId === "string"),
        )
        .slice(-80);
      this.seen = data.seen.filter((id) => typeof id === "string").slice(-24);
      // Stored cards are a convenience cache, not a source of trusted instructions.
      this.cards = data.cards
        .filter(
          (c) =>
            typeof c.id === "string" &&
            typeof c.artworkId === "string" &&
            Array.isArray(c.facts) &&
            c.facts.every((f) => typeof f === "string") &&
            Array.isArray(c.sources),
        )
        .slice(-48);
      this.profile = sanitizeProfile(data.profile);
    } catch {
      /* Private browsing / corrupt storage: keep the visit in memory. */
    }
  }

  save() {
    try {
      sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          version: 1,
          messages: this.messages,
          seen: this.seen,
          cards: this.cards,
          profile: this.profile,
        }),
      );
    } catch {
      /* Storage is optional. */
    }
  }

  addMessage(message: VisitMessage) {
    const entry = { ...message, content: message.content.trim().slice(0, 2400) };
    if (!entry.content) return;
    // Preserve the first few preference statements even during a long visit.
    const next = [...this.messages, entry];
    this.messages = next.length > 80 ? [...next.slice(0, 6), ...next.slice(-74)] : next;
    this.save();
  }

  visit(artworkId: string) {
    if (!this.seen.includes(artworkId)) this.seen.push(artworkId);
    this.save();
  }

  // Only a newer profile replaces the current one (answers can arrive out of order).
  setProfile(profile: VisitorProfile) {
    if (this.profile.updatedAt && profile.updatedAt && profile.updatedAt < this.profile.updatedAt)
      return false;
    this.profile = profile;
    this.save();
    return true;
  }

  addCards(cards: CueCard[]) {
    this.cards = mergeCards(this.cards, cards);
    this.save();
  }

  // Interest research for a work replaces the earlier one: the interests may have changed.
  setInterestCards(artworkId: string, cards: CueCard[]) {
    this.cards = mergeCards(
      this.cards.filter((c) => !(c.artworkId === artworkId && c.interest)),
      cards,
    );
    this.save();
  }

  interruptLastReply() {
    const last = this.messages.at(-1);
    if (last?.role === "assistant") {
      last.interrupted = true;
      this.save();
    }
  }

  notes() {
    return this.messages.filter((m) => m.role === "user").map((m) => m.content);
  }
}
