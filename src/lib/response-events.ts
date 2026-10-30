// Decode SSE across arbitrary TCP/UTF-8 boundaries, including CRLF and a final frame
// without a trailing blank line. This reads public API events, never private reasoning.
export async function readResponseEvents(
  response: Response,
  onEvent: (event: Record<string, unknown>) => void,
) {
  if (!response.body) throw new Error("Research response has no stream");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const frame = (text: string) => {
    const data = text
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart())
      .join("\n");
    if (!data || data === "[DONE]") return;
    onEvent(JSON.parse(data) as Record<string, unknown>);
  };
  try {
    for (;;) {
      const { value, done } = await reader.read();
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
      let boundary: RegExpExecArray | null;
      while ((boundary = /\r?\n\r?\n/.exec(buffer))) {
        frame(buffer.slice(0, boundary.index));
        buffer = buffer.slice(boundary.index + boundary[0].length);
      }
      if (done) break;
    }
    if (buffer.trim()) frame(buffer);
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

// A complete card can be previewed while the surrounding structured response is
// still being written. Previews are not evidence and are never sent to the guide.
export function completedDraftCards(text: string): Record<string, unknown>[] {
  const array = /"cards"\s*:\s*\[/.exec(text);
  if (!array) return [];
  const cards: Record<string, unknown>[] = [];
  let depth = 0,
    start = -1,
    quoted = false,
    escaped = false;
  for (let i = array.index + array[0].length; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') quoted = false;
      continue;
    }
    if (char === '"') quoted = true;
    else if (char === "{") {
      if (depth++ === 0) start = i;
    } else if (char === "}" && --depth === 0 && start >= 0) {
      try {
        cards.push(JSON.parse(text.slice(start, i + 1)) as Record<string, unknown>);
      } catch {
        /* unfinished */
      }
    } else if (char === "]" && depth === 0) break;
  }
  return cards;
}
