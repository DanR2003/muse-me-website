// The AI backend for this visit, picked once when the visit starts (see /api/provider) so the
// guide's voice and quality never change mid-visit.
import { monitorHeaders } from "./guide-monitor-browser.ts";
let chosen: Promise<string | null> | null = null;

export function chooseProvider(): Promise<string | null> {
  chosen = fetch("/api/provider", { headers: monitorHeaders() })
    .then((res) => (res.ok ? (res.json() as Promise<{ provider?: string | null }>) : { provider: null }))
    .then((data) => data.provider ?? null)
    .catch(() => null);
  return chosen;
}

export function getProvider(): Promise<string | null> {
  return chosen ?? chooseProvider();
}
