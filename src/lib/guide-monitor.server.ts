import { appendFile, mkdir, readFile, rename, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { redactMonitorData, type MonitorEvent } from "./guide-monitor.ts";

const file = resolve(process.cwd(), ".cache/guide-monitor.jsonl");
// Survive Vite hot reload, with bounded memory and two bounded log files.
const root = globalThis as typeof globalThis & {
  __museumMonitor?: {
    events: MonitorEvent[];
    loaded: Promise<void>;
    writes: Promise<void>;
    listeners?: Set<(event: MonitorEvent) => void>;
  };
};
function state() {
  if (!root.__museumMonitor) {
    const events: MonitorEvent[] = [];
    root.__museumMonitor = {
      events,
      writes: Promise.resolve(),
      loaded: (process.env["NODE_ENV"] === "test" ? Promise.resolve("") : readFile(file, "utf8"))
        .then((text) => {
          const previous = text
            .split("\n")
            .filter(Boolean)
            .slice(-1000)
            .flatMap((line) => {
              try {
                return [JSON.parse(line) as MonitorEvent];
              } catch {
                return [];
              }
            });
          events.unshift(...previous);
          if (events.length > 1000) events.splice(0, events.length - 1000);
        })
        .catch(() => {}),
    };
  }
  return root.__museumMonitor;
}

export function monitorAllowed(request: Request): boolean {
  const url = new URL(request.url);
  const origin = request.headers.get("Origin");
  // Local developer diagnostics contain conversation text; never expose them on a deployed site.
  return (
    process.env["NODE_ENV"] !== "production" &&
    ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) &&
    (!origin || origin === url.origin)
  );
}

const safeId = (s: string | null) => (s && /^[\w.-]{1,100}$/.test(s) ? s : randomUUID());
export function requestTrace(request: Request) {
  return {
    visitId: safeId(request.headers.get("X-Guide-Visit-Id")),
    traceId: safeId(request.headers.get("X-Guide-Trace-Id")),
  };
}
export type Trace = ReturnType<typeof requestTrace>;

export function monitorServer(
  trace: Trace,
  actor: string,
  kind: string,
  data: unknown,
  options: Partial<Pick<MonitorEvent, "model" | "level" | "durationMs" | "time">> = {},
) {
  if (process.env["NODE_ENV"] === "production") return;
  const event: MonitorEvent = {
    id: randomUUID(),
    time: new Date().toISOString(),
    ...trace,
    actor,
    kind,
    ...options,
    data: redactMonitorData(data),
  };
  const store = state();
  store.events.push(event);
  if (store.events.length > 1000) store.events.shift();
  for (const listener of store.listeners ?? []) {
    try {
      listener(event);
    } catch {
      store.listeners?.delete(listener);
    }
  }
  if (process.env["NODE_ENV"] === "test") return;
  store.writes = store.writes
    .then(async () => {
      await mkdir(resolve(file, ".."), { recursive: true });
      const size = await stat(file)
        .then((s) => s.size)
        .catch(() => 0);
      if (size > 8 * 1024 * 1024) await rename(file, `${file}.previous`).catch(() => {});
      await appendFile(file, `${JSON.stringify(event)}\n`, "utf8");
    })
    .catch(() => {});
}

export async function monitorEvents() {
  const store = state();
  await store.loaded;
  return store.events;
}

export function subscribeMonitor(listener: (event: MonitorEvent) => void) {
  const store = state();
  store.listeners ??= new Set();
  store.listeners.add(listener);
  return () => {
    store.listeners?.delete(listener);
  };
}

export function errorDetails(error: unknown) {
  if (!(error instanceof Error)) return { message: String(error) };
  const cause = error.cause as { code?: string; message?: string } | undefined;
  return { name: error.name, message: error.message, cause };
}

// JSON APIs only. Capture the actual wire payload, excluding headers and credentials.
export async function monitoredFetch(
  trace: Trace,
  actor: string,
  url: string,
  init: RequestInit,
): Promise<Response> {
  if (process.env["NODE_ENV"] === "production") return fetch(url, init);
  let payload: unknown = init.body;
  if (typeof payload === "string") {
    try {
      payload = JSON.parse(payload);
    } catch {
      /* non-JSON body */
    }
  }
  if (payload instanceof FormData)
    payload = Object.fromEntries(
      [...payload.entries()].map(([k, v]) => [
        k,
        typeof v === "string" ? v : { name: v.name, bytes: v.size, type: v.type },
      ]),
    );
  const config = payload as { model?: string; session?: { model?: string } } | null;
  const model = config?.model || config?.session?.model || /\/models\/([^:]+)/.exec(url)?.[1];
  const options = model ? { model } : {};
  monitorServer(trace, actor, "request", { url, payload }, options);
  const start = Date.now();
  try {
    const res = await fetch(url, init);
    if (res.ok && res.headers.get("content-type")?.includes("text/event-stream")) {
      monitorServer(
        trace,
        actor,
        "response_headers",
        { httpStatus: res.status, requestId: res.headers.get("x-request-id") },
        { ...options, durationMs: Date.now() - start },
      );
      return res;
    }
    const data = await res
      .clone()
      .json()
      .catch(() => ({ message: "Non-JSON upstream response" }));
    monitorServer(
      trace,
      actor,
      res.ok ? "response" : "error",
      {
        httpStatus: res.status,
        requestId: res.headers.get("x-request-id"),
        body: data,
      },
      { ...options, durationMs: Date.now() - start, level: res.ok ? "info" : "error" },
    );
    return res;
  } catch (error) {
    monitorServer(trace, actor, "error", errorDetails(error), {
      ...options,
      durationMs: Date.now() - start,
      level: "error",
    });
    throw error;
  }
}
