// The visitor profile: what this visitor has shown they care about, distilled from what they say.
// It lasts for one visit only and is relayed to every AI (live voice, classic guide, research).
// Shared data only: no credentials or server dependencies in this module.

export type ProfileEntry = {
  topic: string; // a short English phrase, e.g. "drama" or "the painter's life and motives"
  evidence: string; // the visitor's own words that showed it
  // What they actually mean and what to dig into at any artwork, e.g. for "drama": "the human
  // conflicts and struggles behind a work and its artist". Says so when the meaning is unclear.
  explore: string;
};

export type VisitorProfile = {
  interests: ProfileEntry[]; // themes, genres, subjects or aspects of art they enjoy
  requests: ProfileEntry[]; // standing wishes about how the guide talks to them from now on
  avoid: ProfileEntry[]; // what they said they don't care for
  updatedAt: string | null;
};

const LIMITS = { interests: 8, requests: 6, avoid: 6 } as const;

export function emptyProfile(): VisitorProfile {
  return { interests: [], requests: [], avoid: [], updatedAt: null };
}

export function profileIsEmpty(profile: VisitorProfile | null | undefined): boolean {
  return !profile || !(profile.interests.length || profile.requests.length || profile.avoid.length);
}

function entries(value: unknown, max: number): ProfileEntry[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: ProfileEntry[] = [];
  for (const item of value) {
    const e = item as Partial<ProfileEntry> | null;
    const topic =
      typeof e?.topic === "string" ? e.topic.replace(/\s+/g, " ").trim().slice(0, 160) : "";
    if (!topic || seen.has(topic.toLowerCase())) continue;
    seen.add(topic.toLowerCase());
    const evidence = typeof e?.evidence === "string" ? e.evidence.trim().slice(0, 240) : "";
    const explore = typeof e?.explore === "string" ? e.explore.trim().slice(0, 300) : "";
    out.push({ topic, evidence, explore });
  }
  return out.slice(-max);
}

// Profiles arrive from the model, the browser and the cache file: never trust their shape.
export function sanitizeProfile(raw: unknown): VisitorProfile {
  const p = (raw && typeof raw === "object" ? raw : {}) as Partial<VisitorProfile>;
  return {
    interests: entries(p.interests, LIMITS.interests),
    requests: entries(p.requests, LIMITS.requests),
    avoid: entries(p.avoid, LIMITS.avoid),
    updatedAt: typeof p.updatedAt === "string" ? p.updatedAt : null,
  };
}

// The profile as prompt text for the guide and the researcher.
export function profileText(profile: VisitorProfile | null | undefined): string {
  if (profileIsEmpty(profile)) return "(nothing yet)";
  const interests = profile!.interests.map(
    (e) => `- Interested in: ${e.topic}${e.explore ? ` (explore: ${e.explore})` : ""}`,
  );
  const line = (label: string, list: ProfileEntry[]) =>
    list.length ? `${label}: ${list.map((e) => e.topic).join("; ")}` : "";
  return [
    ...interests,
    line("Standing requests", profile!.requests),
    line("Less interested in", profile!.avoid),
  ]
    .filter(Boolean)
    .join("\n");
}

// Identifies what interest research depends on, so it's redone only when the interests change.
export function interestKey(profile: VisitorProfile | null | undefined): string {
  if (!profile?.interests.length) return "";
  return JSON.stringify([
    profile.interests.map((e) => [e.topic, e.explore]),
    profile.avoid.map((e) => e.topic),
  ]);
}
