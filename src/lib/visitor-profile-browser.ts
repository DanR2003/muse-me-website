// The browser's side of the visitor profile: flush it when a visit starts, and send every visitor
// statement to be sorted into the profile. Failures never interrupt the conversation.
import { monitorHeaders } from "./guide-monitor-browser.ts";
import { sanitizeProfile, type VisitorProfile } from "./visitor-profile.ts";
import type { VisitMessage } from "./guide-context.ts";

export async function resetVisitorProfile(previousVisitId: string): Promise<void> {
  await fetch("/api/profile", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...monitorHeaders() },
    body: JSON.stringify({ action: "reset", ...(previousVisitId ? { previousVisitId } : {}) }),
  }).catch(() => {});
}

// Add entries to the profile as they are (the onboarding quiz). Returns the server's profile.
export async function seedVisitorProfile(
  seed: Pick<VisitorProfile, "interests" | "requests">,
  source: string,
): Promise<VisitorProfile | null> {
  try {
    const res = await fetch("/api/profile", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...monitorHeaders() },
      body: JSON.stringify({ action: "seed", source, ...seed }),
      signal: AbortSignal.timeout(15000),
    });
    return res.ok ? sanitizeProfile(await res.json()) : null;
  } catch {
    return null;
  }
}

export async function learnVisitorProfile(request: {
  utterance: string;
  artworkId: string | null;
  recent: VisitMessage[];
  profile: VisitorProfile;
}): Promise<{ profile: VisitorProfile; changed: boolean } | null> {
  try {
    const res = await fetch("/api/profile", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...monitorHeaders() },
      body: JSON.stringify({
        action: "learn",
        utterance: request.utterance.slice(0, 1200),
        artworkId: request.artworkId,
        recent: request.recent.slice(-6).map(({ role, content }) => ({
          role,
          content: content.slice(0, 2400),
        })),
        profile: request.profile,
      }),
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { profile?: unknown; changed?: boolean };
    return { profile: sanitizeProfile(data.profile), changed: data.changed === true };
  } catch {
    return null;
  }
}
