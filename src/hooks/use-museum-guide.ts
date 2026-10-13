// The guide's side of a visit: the welcome, the conversation in the room, and the description and
// questions for each artwork. Everything the visitor says is kept as "notes" so later descriptions
// lean towards what they told the guide they enjoy. The guide only talks; it never moves the visitor.
import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { Artwork } from "@/lib/artworks";
import type { Hanging } from "@/lib/museum";
import { fetchVoice, isSpeaking, startSpeech, stopSpeaking, streamGuide, subscribeSpeaking } from "@/lib/voice";

type Msg = { role: "user" | "assistant"; content: string };

// A reply that is still being written: its text so far, listeners for more, and the final text.
type Live = { text: string; listeners: Set<(t: string) => void>; done: Promise<string> };
function live(body: Record<string, unknown>, signal: AbortSignal): Live {
  const l: Live = { text: "", listeners: new Set(), done: Promise.resolve("") };
  l.done = streamGuide(body, (t) => { l.text = t; l.listeners.forEach((f) => f(t)); }, signal);
  return l;
}

const WHERE = { left: "on your left", center: "straight ahead", right: "on your right" } as const;

// Used when the AI can't be reached, so the visit is never silent.
function fallbackWelcome(hangings: Hanging[]) {
  const list = hangings.map((h) => `${WHERE[h.wall]}, ${h.art.title} by ${h.art.artist}`).join("; ");
  return `Welcome to the gallery. ${list}. Before you choose, what draws you to art — the stories behind a work, colour and light, how it was made, or the artist's life? Tap any painting whenever you're ready.`;
}
function fallbackReturn(hangings: Hanging[], seen: string[]) {
  const next = hangings.find((h) => !seen.includes(h.art.title));
  return next
    ? `If you like, ${next.art.title} by ${next.art.artist} is ${WHERE[next.wall]}. Tap it whenever you're ready.`
    : "You've seen all three works now. Tap any of them to take another look.";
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
  const descriptions = useRef(new Map<string, Live>());
  const welcome = useRef<Live | null>(null);
  const seen = useRef<string[]>([]); // titles of works the visitor has looked at, in order
  const comingBack = useRef<Live | null>(null); // what to say when they reach the middle of the room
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

  // Speak a reply sentence by sentence while it is still being written, unless something else
  // happens in the meantime. Resolves with the full text ("" if it was interrupted).
  const sayLive = useCallback((getLive: (signal: AbortSignal) => Live, fallback: string) => {
    stop();
    const ac = new AbortController();
    current.current = ac;
    setThinking(true);
    const speech = startSpeech();
    const l = getLive(ac.signal);
    const feed = (t: string) => {
      if (ac.signal.aborted) return;
      if (t.trim()) setThinking(false);
      speech.push(t);
    };
    feed(l.text);
    l.listeners.add(feed);
    return l.done
      .catch(() => "")
      .then((t) => {
        l.listeners.delete(feed);
        if (ac.signal.aborted) return "";
        // If the AI failed part-way, keep what was already said rather than starting over.
        const text = t.trim() || l.text.trim() || fallback;
        current.current = null;
        setThinking(false);
        speech.finish(text);
        return text;
      });
  }, [stop]);

  // Started on the landing page so the welcome is written by the time the visitor enters.
  const prepareWelcome = useCallback(() => {
    if (welcome.current) return;
    const w = live({ mode: "welcome", room, notes: [] }, new AbortController().signal);
    w.done.then((t) => fetchVoice(t)).catch(() => {}); // only does anything with the cloud voice
    welcome.current = w;
  }, [room]);

  const playWelcome = useCallback(async () => {
    prepareWelcome();
    const text = await sayLive(() => welcome.current!, fallbackWelcome(hangings));
    if (text) roomTalk.current = [{ role: "assistant", content: text }];
  }, [prepareWelcome, sayLive, hangings]);

  // The description depends on what the visitor has said, so it's cached per (artwork, notes).
  const description = useCallback((art: Artwork) => {
    const key = `${art.id}|${notes.current.join("\u0001")}`;
    let d = descriptions.current.get(key);
    if (!d) {
      d = live({ mode: "describe", artwork: work(art), notes: notes.current }, new AbortController().signal);
      // A failed attempt (e.g. the AI is busy) isn't cached, so the next visit to this work tries again.
      const forget = () => { if (descriptions.current.get(key) === d) descriptions.current.delete(key); };
      d.done.then((t) => { if (!t.trim()) forget(); }, forget);
      descriptions.current.set(key, d);
    }
    return d;
  }, []);

  // A tapped work: start writing its description while the visitor walks over.
  const warmUp = useCallback((art: Artwork) => {
    void description(art).done.then((t) => fetchVoice(t)).catch(() => {});
  }, [description]);

  // Back from a work: start writing a short "what next" line while they walk back to the middle
  // of the room, so it's ready when they arrive.
  const prepareReturn = useCallback((art: Artwork) => {
    comingBack.current = live(
      { mode: "return", room, notes: notes.current, seen: seen.current, justLeft: art.title, history: roomTalk.current },
      new AbortController().signal,
    );
    comingBack.current.done.catch(() => {});
  }, [room]);

  // They're back in the middle of the room: say the prepared line.
  const speakReturn = useCallback(async () => {
    const l = comingBack.current;
    comingBack.current = null;
    if (!l) return;
    const text = await sayLive(() => l, fallbackReturn(hangings, seen.current));
    if (text) {
      roomTalk.current = [
        ...roomTalk.current,
        { role: "user", content: "(I step back into the middle of the room.)" },
        { role: "assistant", content: text },
      ];
    }
  }, [sayLive, hangings]);

  const describe = useCallback(async (art: Artwork) => {
    if (!seen.current.includes(art.title)) seen.current = [...seen.current, art.title];
    const text = await sayLive(() => description(art), fallbackDescription(art));
    if (text) threads.current.set(art.id, [{ role: "assistant", content: text }]);
  }, [sayLive, description]);

  // The visitor said or typed something, either in the room or in front of an artwork.
  const say = useCallback(async (question: string, art: Artwork | null) => {
    const q = question.trim();
    if (!q) return;
    notes.current.push(q);
    if (art) {
      const history = threads.current.get(art.id) ?? [];
      const reply = await sayLive(
        (signal) => live({ mode: "ask", artwork: work(art), notes: notes.current, history, question: q }, signal),
        "Sorry, I couldn't think of an answer just now. Could you ask me again?",
      );
      if (reply) threads.current.set(art.id, [...history, { role: "user", content: q }, { role: "assistant", content: reply }]);
    } else {
      const history = roomTalk.current;
      const reply = await sayLive(
        (signal) => live({ mode: "chat", room, notes: notes.current, history, question: q }, signal),
        "Thank you, I'll keep that in mind. Tap any painting whenever you're ready.",
      );
      if (reply) roomTalk.current = [...history, { role: "user", content: q }, { role: "assistant", content: reply }];
    }
  }, [sayLive, room]);

  return { thinking, speaking, stop, prepareWelcome, playWelcome, warmUp, describe, prepareReturn, speakReturn, say };
}

export type MuseumGuide = ReturnType<typeof useMuseumGuide>;
