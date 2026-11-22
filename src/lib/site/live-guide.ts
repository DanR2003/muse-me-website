// The website demo's connection to the real guide (/api/guide), used only when the server has an
// AI provider configured. Otherwise the demo says so and falls back to its prepared answers.
import { chooseProvider } from "@/lib/ai-provider";
import type { Artwork } from "@/lib/artworks";
import type { Msg } from "@/lib/guide-prompts";

let probe: Promise<string | null> | null = null;

// Which provider the live guide would use, or null when none is configured. Asked once per page.
export function liveProvider(): Promise<string | null> {
  probe ??= chooseProvider();
  return probe;
}

type Ask = {
  mode: "describe" | "ask";
  artwork: Artwork;
  provider: string;
  question?: string;
  history?: Msg[];
  notes?: string[];
  signal: AbortSignal;
  onText: (textSoFar: string) => void;
};

// Streams the guide's answer; resolves with the full text ("" when the guide gave none).
export async function askLiveGuide({
  mode,
  artwork,
  provider,
  question,
  history,
  notes,
  signal,
  onText,
}: Ask): Promise<string> {
  const res = await fetch("/api/guide", {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      mode,
      provider,
      question,
      history,
      notes,
      artwork: {
        title: artwork.title,
        artist: artwork.artist,
        year: artwork.year,
        description: artwork.description,
      },
      realRoom: true,
    }),
  });
  if (!res.ok || !res.body) throw new Error(`guide ${res.status}`);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let text = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    text += value;
    onText(text);
  }
  return text.trim();
}
