import { redactMonitorData, type MonitorEvent } from "./guide-monitor.ts";
// Safe to import during SSR; all browser operations are guarded inside functions.

let visitId = "";
let queue: MonitorEvent[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;
let disabled = false;

export function monitorHeaders(traceId: string = crypto.randomUUID()): Record<string, string> {
  if (typeof window === "undefined") return {};
  if (!visitId) {
    try {
      visitId = sessionStorage.getItem("musi:monitor-visit") || crypto.randomUUID();
      sessionStorage.setItem("musi:monitor-visit", visitId);
    } catch {
      visitId = crypto.randomUUID();
    }
  }
  return { "X-Guide-Visit-Id": visitId, "X-Guide-Trace-Id": traceId };
}

// Every press of Start is a new visit, also on the same device. Returns the id it replaces.
export function startNewVisit(): string {
  const previous = typeof window === "undefined" ? "" : monitorHeaders()["X-Guide-Visit-Id"]!;
  visitId = crypto.randomUUID();
  try {
    sessionStorage.setItem("musi:monitor-visit", visitId);
  } catch {
    /* The id stays in memory. */
  }
  return previous;
}

export function monitorClient(
  actor: string,
  kind: string,
  data: unknown,
  options: Partial<Pick<MonitorEvent, "traceId" | "model" | "level" | "durationMs">> = {},
) {
  if (typeof window === "undefined" || disabled) return;
  const headers = monitorHeaders(options.traceId);
  queue.push({
    id: crypto.randomUUID(),
    time: new Date().toISOString(),
    visitId: headers["X-Guide-Visit-Id"]!,
    traceId: headers["X-Guide-Trace-Id"]!,
    actor,
    kind,
    ...options,
    data: redactMonitorData(data),
  });
  if (queue.length > 100) queue.shift();
  timer ??= setTimeout(() => void flush(), 250);
}

async function flush() {
  timer = undefined;
  const batch = queue.splice(0, 15);
  if (!batch.length) return;
  try {
    const res = await fetch("/api/monitor", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ events: batch }),
      keepalive: false,
    });
    if (res.status === 403 || res.status === 404) {
      disabled = true;
      queue = [];
    }
  } catch {
    // Monitoring must never break the conversation; network loss is not retried forever.
  }
  if (queue.length && !disabled) timer ??= setTimeout(() => void flush(), 250);
}
