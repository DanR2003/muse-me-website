// Records how long each visitor spends on each page (landing, questionnaire, each artwork…).
// Sent with fetch keepalive so the last page still saves when the tab closes.
let sessionId = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : "";
let current: { page: string; details: Record<string, unknown>; key: string; start: number } | null = null;

export function getSessionId() { return sessionId; }

function send(row: { page: string; details: Record<string, unknown>; start: number; end: number }) {
  const url = import.meta.env["VITE_SUPABASE_URL"] as string | undefined;
  const key = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string | undefined;
  if (!url || !key || !sessionId) return;
  void fetch(`${url}/rest/v1/visit_timings`, {
    method: "POST",
    keepalive: true,
    headers: { "Content-Type": "application/json", apikey: key, Prefer: "return=minimal" },
    body: JSON.stringify({
      session_id: sessionId,
      page: row.page,
      details: row.details,
      started_at: new Date(row.start).toISOString(),
      seconds: Math.round((row.end - row.start) / 100) / 10,
    }),
  }).catch(() => {});
}

function flush() {
  if (!current) return;
  send({ ...current, end: Date.now() });
  current = null;
}

export function enterPage(page: string, details: Record<string, unknown> = {}) {
  if (typeof window === "undefined") return;
  const key = page + JSON.stringify(details);
  if (current?.key === key) return;
  flush();
  current = { page, details, key, start: Date.now() };
}

export function newVisit() {
  flush();
  sessionId = crypto.randomUUID();
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", flush);
}

// Adds/overwrites details on the page currently being timed (e.g. speak button used).
export function markPage(details: Record<string, unknown>) {
  if (current) current.details = { ...current.details, ...details };
}
