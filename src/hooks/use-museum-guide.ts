// The guide's side of a visit: the welcome, the conversation in the room, and the description and
// questions for each artwork. Everything the visitor says is kept as "notes" so later descriptions
// lean towards what they told the guide they enjoy. The guide only talks; it never moves the visitor.
import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { Artwork } from "@/lib/artworks";
import type { Hanging } from "@/lib/museum";
import { fetchVoice, isSpeaking, speak, stopSpeaking, streamGuide, subscribeSpeaking } from "@/lib/voice";

type Msg = { role: "user" | "assistant"; content: string };

const WHERE = { left: "on your left", center: "straight ahead", right: "on your right" } as const;

// Used when the AI can't be reached, so the visit is never silent.
function fallbackWelcome(hangings: Hanging[]) {
  const list = hangings.map((h) => `${WHERE[h.wall]}, ${h.art.title} by ${h.art.artist}`).join("; ");
  return `Welcome to the gallery. ${list}. Before you choose, what draws you to art — the stories behind a work, colour and light, how it was made, or the artist's life? Tap any painting whenever you're ready.`;
}
function fallbackDescription(art: Artwork) {
  const sentences = art.description.replace(/\s+/g, " ").match(/[^.!?]+[.!?]+/g) ?? [art.description];
  let out = "";
  for (const s of sentences) { if ((out + s).length > 650) break; out += s; }
  return out.trim() || art.description.slice(0, 650);
}

export function useMuseumGuide(hangings: Hanging[]) {
  const notes = useRef<string[]>([]); // everything the visitor has said
  const roomTalk = useRef<Msg[]>([]); // the conversation in the room
  const threads = useRef(new Map<string, Msg[]>()); // questions per artwork
  const descriptions = useRef(new Map<string, Promise<string>>());
  const welcome = useRef<Promise<string> | null>(null);
  const current = useRef<AbortController | null>(null);
  const [thinking, setThinking] = useState(false);
  const speaking = useSyncExternalStore(subscribeSpeaking, isSpeaking, () => false);

  const room = useMemo(
    () => hangings.map((h) => ({ wall: h.wall, title: h.art.title, artist: h.art.artist, year: h.art.year })),
    [hangings],
  );
  const work = (a: Artwork) => ({ title: a.title, artist: a.artist, year: a.year, description: a.description });

  // Silence the guide right away and drop any answer that is still on its way.
  const stop = useCallback(() => {
    current.current?.abort();
    current.current = null;
    stopSpeaking();
    setThinking(false);
  }, []);

  // Get some text (possibly slow), then say it, unless something else happened in the meantime.
  const sayAfter = useCallback(async (getText: (signal: AbortSignal) => Promise<string>, fallback: string) => {
    stop();
    const ac = new AbortController();
    current.current = ac;
    setThinking(true);
    let text: string;
    try { text = (await getText(ac.signal)).trim() || fallback; } catch { text = fallback; }
    if (ac.signal.aborted) return "";
    current.current = null;
    setThinking(false);
    speak(text);
    return text;
  }, [stop]);

  // Started on the landing page so the welcome is ready (text and voice) when the visitor enters.
  const prepareWelcome = useCallback(() => {
    welcome.current ??= streamGuide({ mode: "welcome", room, notes: [] }, () => {}, new AbortController().signal)
      .then((t) => t.trim() || fallbackWelcome(hangings))
      .catch(() => fallbackWelcome(hangings))
      .then((t) => { void fetchVoice(t).catch(() => {}); return t; });
  }, [room, hangings]);

  const playWelcome = useCallback(async () => {
    prepareWelcome();
    const text = await sayAfter(() => welcome.current!, fallbackWelcome(hangings));
    if (text) roomTalk.current = [{ role: "assistant", content: text }];
  }, [prepareWelcome, sayAfter, hangings]);

  // The description depends on what the visitor has said, so it's cached per (artwork, notes).
  const description = useCallback((art: Artwork) => {
    const key = `${art.id}|${notes.current.join("\u0001")}`;
    let p = descriptions.current.get(key);
    if (!p) {
      // A failed attempt (e.g. the AI is busy) falls back to the curator text and isn't cached,
      // so the next visit to this work tries the AI again.
      const failed = () => { descriptions.current.delete(key); return fallbackDescription(art); };
      p = streamGuide({ mode: "describe", artwork: work(art), notes: notes.current }, () => {}, new AbortController().signal)
        .then((t) => t.trim() || failed())
        .catch(failed);
      descriptions.current.set(key, p);
    }
    return p;
  }, []);

  // A tapped work: start writing and voicing its description while the visitor walks over.
  const warmUp = useCallback((art: Artwork) => {
    void description(art).then((t) => fetchVoice(t)).catch(() => {});
  }, [description]);

  const describe = useCallback(async (art: Artwork) => {
    const text = await sayAfter(() => description(art), fallbackDescription(art));
    if (text) threads.current.set(art.id, [{ role: "assistant", content: text }]);
  }, [sayAfter, description]);

  // The visitor said or typed something, either in the room or in front of an artwork.
  const say = useCallback(async (question: string, art: Artwork | null) => {
    const q = question.trim();
    if (!q) return;
    notes.current.push(q);
    if (art) {
      const history = threads.current.get(art.id) ?? [];
      const reply = await sayAfter(
        (signal) => streamGuide({ mode: "ask", artwork: work(art), notes: notes.current, history, question: q }, () => {}, signal),
        "Sorry, I couldn't think of an answer just now. Could you ask me again?",
      );
      if (reply) threads.current.set(art.id, [...history, { role: "user", content: q }, { role: "assistant", content: reply }]);
    } else {
      const history = roomTalk.current;
      const reply = await sayAfter(
        (signal) => streamGuide({ mode: "chat", room, notes: notes.current, history, question: q }, () => {}, signal),
        "Thank you, I'll keep that in mind. Tap any painting whenever you're ready.",
      );
      if (reply) roomTalk.current = [...history, { role: "user", content: q }, { role: "assistant", content: reply }];
    }
  }, [sayAfter, room]);

  return { thinking, speaking, stop, prepareWelcome, playWelcome, warmUp, describe, say };
}

export type MuseumGuide = ReturnType<typeof useMuseumGuide>;
