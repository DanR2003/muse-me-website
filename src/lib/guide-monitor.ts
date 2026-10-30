// Shared trace format. Audio bytes and credentials never belong in the trace.
export type MonitorEvent = {
  id: string;
  time: string;
  visitId: string;
  traceId: string;
  actor: string;
  kind: string;
  model?: string;
  level?: "info" | "error";
  durationMs?: number;
  data: unknown;
};

export function redactMonitorData(value: unknown, key = "", depth = 0): unknown {
  if (
    /^(authorization|.*api[_-]?key|key|value|client_secret|secret|token|cookie|encrypted_content)$/i.test(
      key,
    )
  )
    return "[REDACTED]";
  if (
    typeof value === "string" &&
    (key === "audio" || (/^(data|delta)$/i.test(key) && value.length > 400))
  )
    return { omitted: "binary/audio", characters: value.length };
  if (depth > 18) return "[depth limit]";
  if (typeof value === "string")
    return value
      .replace(/\b(?:sk-[\w-]+|ek_[\w-]+|Bearer\s+[^\s"']+)/gi, "[REDACTED]")
      .slice(0, 100000);
  if (Array.isArray(value))
    return value.slice(0, 150).map((v) => redactMonitorData(v, "", depth + 1));
  if (value && typeof value === "object") {
    if ((value as { type?: string }).type === "reasoning")
      return { type: "reasoning", omitted: true };
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, redactMonitorData(v, k, depth + 1)]),
    );
  }
  return value;
}
