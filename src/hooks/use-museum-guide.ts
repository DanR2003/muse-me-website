// The guide's side of a visit: the welcome, the conversation in the room, and the description and
// questions for each artwork. Everything the visitor says is kept as "notes" so later descriptions
// lean towards what they told the guide they enjoy. The guide only talks; it never moves the visitor.
//
// Two ways of talking: the realtime voice (OpenAI realtime model over a live connection: the
// visitor just speaks, and can interrupt) when it connects, otherwise the classic chain (text
// model, then the device voice; the visitor taps the mic to speak).
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { Artwork } from "@/lib/artworks";
import type { Hanging } from "@/lib/museum";
import { systemPrompt } from "@/lib/guide-prompts";
import {
  RealtimeVoice,
  requestRealtimeMicrophone,
  unlockRealtimeAudio,
  type RealtimeHandlers,
} from "@/lib/realtime";
import {
  realtimeErrorMessage,
  type RealtimeStatus,
  type RealtimeConnectionPhase,
} from "@/lib/realtime-status";
import { GuideMemory } from "@/lib/guide-memory";
import { ContextLoop } from "@/lib/context-loop";
import { contextToolResult } from "@/lib/context-tool";
import { curatorCards, formatCueCards, formatVisit, interestFit } from "@/lib/guide-context";
import { markPage } from "@/lib/visit-timing";
import { monitorHeaders, monitorClient, startNewVisit } from "@/lib/guide-monitor-browser";
import {
  learnVisitorProfile,
  resetVisitorProfile,
  seedVisitorProfile,
} from "@/lib/visitor-profile-browser";
import {
  interestKey,
  profileIsEmpty,
  sanitizeProfile,
  type VisitorProfile,
} from "@/lib/visitor-profile";
import { artworkPosition } from "@/lib/artwork-position";
import {
  preferredVoiceTransport,
  rememberVoiceTransport,
  prepareRealtimeStart,
  RealtimeStartupError,
  type RealtimeCredentials,
} from "@/lib/realtime-startup";
import {
  fetchVoice,
  isSpeaking,
  playClip,
  startSpeech,
  stopSpeaking,
  streamGuide,
  subscribeSpeaking,
  waitForSpeechEnd,
} from "@/lib/voice";
import {
  aiProfileStatement,
  quizRequests,
  type VisitorPreferences,
} from "@/lib/visitor-preferences";

type Msg = { role: "user" | "assistant"; content: string };

// A reply that is still being written: its text so far, listeners for more, and the final text.
type Live = { text: string; listeners: Set<(t: string) => void>; done: Promise<string> };
// The body may still be in preparation (e.g. waiting for interest research).
function live(
  body: Record<string, unknown> | Promise<Record<string, unknown>>,
  signal: AbortSignal,
): Live {
  const l: Live = { text: "", listeners: new Set(), done: Promise.resolve("") };
  l.done = Promise.resolve(body).then((b) =>
    streamGuide(
      b,
      (t) => {
        l.text = t;
        l.listeners.forEach((f) => f(t));
      },
      signal,
    ),
  );
  return l;
}

// Waits for a promise, but no longer than ms; the visitor is never kept waiting on research.
function within<T>(promise: Promise<T> | undefined, ms: number): Promise<T | null> {
  return Promise.race([
    (promise ?? Promise.resolve(null)).catch(() => null),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
  ]);
}
const INTEREST_WAIT_MS = 20000;

const WHERE = { left: "on your left", center: "straight ahead", right: "on your right" } as const;

// Used when the AI can't be reached, so the visit is never silent.
// The welcome is always the same: this text, pre-recorded in the guide's voice as public/welcome.mp3
// (re-record it if you change the text).
export const WELCOME_TEXT =
  "Welcome to the museum. Tap any work to see it more closely and hear about it, and feel free to ask me a question at any time, or tell me your preferences, I will tell you what could be most interesting for you.";
const WELCOME_CLIP = "/welcome.mp3";
// The welcome in a real room (/navigation), where visitors walk up to the works: this text,
// recorded as public/welcome-room.wav with the app's TTS voice (re-record it if you change it).
export const WELCOME_ROOM_TEXT =
  "Welcome to the museum. Follow the map to a work and stop in front of it, and I will tell you about it. Feel free to ask me a question at any time, or tell me your preferences, I will tell you what could be most interesting for you.";
export const WELCOME_ROOM_CLIP = "/welcome-room.wav";
function fallbackReturn(hangings: Hanging[], seen: string[], realRoom: boolean) {
  const next = hangings.find((h) => !seen.includes(h.art.title));
  return next
    ? `If you like, ${next.art.title} by ${next.art.artist} is ${WHERE[next.wall]}. ${realRoom ? "Walk over to it" : "Tap it"} whenever you're ready.`
    : `You've seen all three works now. ${realRoom ? "Walk back to" : "Tap"} any of them to take another look.`;
}
function fallbackDescription(art: Artwork) {
  const sentences = art.description.replace(/\s+/g, " ").match(/[^.!?]+[.!?]+/g) ?? [
    art.description,
  ];
  let out = "";
  for (const s of sentences) {
    if ((out + s).length > 650) break;
    out += s;
  }
  return out.trim() || art.description.slice(0, 650);
}

// realRoom: the visitor walks through a real room (/navigation) instead of tapping works in the
// 3D gallery; only the wording about how they get to a work changes.
export function useMuseumGuide(hangings: Hanging[], { realRoom = false } = {}) {
  const place = useMemo(() => (realRoom ? { realRoom: true } : {}), [realRoom]);
  const notes = useRef<string[]>([]); // everything the visitor has said
  const roomTalk = useRef<Msg[]>([]); // the conversation in the room
  const threads = useRef(new Map<string, Msg[]>()); // questions per artwork
  const descriptions = useRef(new Map<string, Live>());
  const welcome = useRef<Live | null>(null);
  const seen = useRef<string[]>([]); // titles of works the visitor has looked at, in order
  const comingBack = useRef<Live | null>(null); // what to say when they reach the middle of the room
  const current = useRef<AbortController | null>(null);
  const [thinking, setThinking] = useState(false);
  const voiceMode = useRef(false);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [caption, setCaption] = useState("");
  const navigationSpeech = useRef<{
    artworkId: string;
    revision: number;
    job: Promise<boolean>;
  } | null>(null);
  const [researching, setResearching] = useState(false);
  const [researchError, setResearchError] = useState("");
  const researchJobs = useRef(new Set<symbol>());
  const memory = useRef(new GuideMemory());
  const contextLoop = useRef<ContextLoop | null>(null);
  const sceneRevision = useRef(0);
  const answerRequest = useRef(0);
  const replyArtwork = useRef<string | null>(null);
  const mounted = useRef(true);
  const visitRevision = useRef(0);
  const deviceSpeaking = useSyncExternalStore(subscribeSpeaking, isSpeaking, () => false);

  // Realtime voice state.
  const rt = useRef<RealtimeVoice | null>(null);
  const rtStart = useRef<Promise<RealtimeVoice | null> | null>(null);
  const connectionAttempt = useRef(0);
  const connectionAbort = useRef<AbortController | null>(null);
  const preferSocket = useRef<boolean | null>(null);
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeStatus>("off");
  const [realtimeError, setRealtimeError] = useState("");
  const [connectionDetail, setConnectionDetail] = useState("");
  const [realtime, setRealtime] = useState(false);
  const [rtSpeaking, setRtSpeaking] = useState(false);
  const [userSpeaking, setUserSpeaking] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const wantsListening = useRef(false); // the guide is ready for the visitor to talk
  const userMuted = useRef(true); // the explicit Realtime button enables the microphone
  const here = useRef<Artwork | null>(null); // the work the visitor is in front of (null: the room)
  const approaching = useRef(false);
  const visitorAction = useRef<{ type: string; artworkId: string | null; at: string } | null>(null);
  const leftWork = useRef<Artwork | null>(null); // the work they just stepped away from
  const speaking = rtSpeaking || deviceSpeaking; // the welcome clip plays outside the realtime voice

  const room = useMemo(
    () =>
      hangings.map((h) => ({
        id: h.art.id,
        ...artworkPosition(h.wall),
        title: h.art.title,
        artist: h.art.artist,
        year: h.art.year,
        description: h.art.description,
      })),
    [hangings],
  );
  const work = useCallback(
    (a: Artwork) => ({
      id: a.id,
      ...artworkPosition(
        hangings.find((h) => h.art.id === a.id)?.wall ?? "center",
        here.current?.id === a.id && !approaching.current,
      ),
      title: a.title,
      artist: a.artist,
      year: a.year,
      description: a.description,
    }),
    [hangings],
  );

  const syncContext = useCallback(async () => {
    const v = rt.current;
    if (!v) return;
    const a = here.current;
    await Promise.all([
      v.setContext(
        "scene",
        JSON.stringify({
          activeArtworkId: a?.id ?? null,
          location: a
            ? approaching.current
              ? "approaching artwork"
              : "viewing artwork"
            : "gallery room",
          visitorAction: visitorAction.current,
          artwork: a ? work(a) : null,
          room,
          cueCards: a
            ? JSON.parse(formatCueCards(memory.current.cards, a.id))
            : hangings.flatMap((h) => JSON.parse(formatCueCards(memory.current.cards, h.art.id))),
        }),
      ),
      v.setContext("visit", formatVisit(memory.current.messages, memory.current.seen)),
    ]);
  }, [hangings, room, work]);

  useEffect(() => {
    mounted.current = true;
    memory.current.restore();
    notes.current = memory.current.notes();
    seen.current = hangings
      .filter((h) => memory.current.seen.includes(h.art.id))
      .map((h) => h.art.title);
    for (const h of hangings) memory.current.addCards(curatorCards(h.art));
    const loop = new ContextLoop(memory.current, () => {
      void syncContext().catch(() => {});
    });
    contextLoop.current = loop;
    const cancelConnection = () => {
      connectionAttempt.current++;
      connectionAbort.current?.abort();
      rtStart.current = null;
    };
    return () => {
      mounted.current = false;
      cancelConnection();
      loop.dispose();
      current.current?.abort();
      rt.current?.close();
      rt.current = null;
      stopSpeaking();
    };
  }, [hangings, syncContext]);

  // Silence the guide right away and drop any answer that is still on its way. `forget` (when the
  // visitor walks away) also removes the cut-off reply from the realtime conversation.
  const stop = useCallback((forget = false) => {
    if (researchJobs.current.size) {
      sceneRevision.current++;
      contextLoop.current?.beginTurn();
    }
    researchJobs.current.clear();
    setResearching(false);
    current.current?.abort();
    current.current = null;
    stopSpeaking();
    rt.current?.interrupt(forget);
    setRtSpeaking(false);
    setThinking(false);
  }, []);

  // ---- Realtime voice ----

  const applyMic = useCallback(() => {
    const on = voiceMode.current && !!rt.current && wantsListening.current && !userMuted.current;
    rt.current?.setMic(on);
    setMicOn(on);
  }, []);
  const listen = useCallback(
    (on: boolean) => {
      wantsListening.current = on;
      applyMic();
    },
    [applyMic],
  );
  const toggleMic = useCallback(() => {
    userMuted.current = !userMuted.current;
    applyMic();
  }, [applyMic]);

  // The standing instructions for the realtime voice: about the work in front of the visitor, or
  // about the room, always with what they have said so far.
  const standing = useCallback(() => {
    const a = here.current;
    return a
      ? systemPrompt({
          mode: "ask",
          artwork: work(a),
          notes: notes.current,
          profile: memory.current.profile,
          interestFit: interestFit(memory.current.cards, a.id),
        })
      : systemPrompt({
          mode: "chat",
          room,
          notes: notes.current,
          profile: memory.current.profile,
          ...place,
        });
  }, [room, work, place]);

  // Sort what the visitor said into their profile, in the background: the reply doesn't wait.
  // The live voice gets the new profile as soon as it is ready, and every later prompt includes it.
  // A new profile for this visit (`visit` = the visit it was made for): every later prompt uses
  // it, the live voice gets it at once, and new interests are researched.
  const adopt = useCallback(
    (profile: VisitorProfile, visit: number) => {
      if (visit !== visitRevision.current || !mounted.current) return;
      const before = interestKey(memory.current.profile);
      if (!memory.current.setProfile(profile)) return;
      monitorClient("profile", "applied", {
        profile,
        relayedTo: rt.current ? "realtime" : "classic",
      });
      rt.current?.setInstructions(standing());
      // New interests: find what each work offers for them, one at a time, starting with the
      // work in front of the visitor, so it's ready before they get there.
      if (interestKey(profile) === before) return;
      const order = [...hangings].sort(
        (a, b) => Number(b.art.id === here.current?.id) - Number(a.art.id === here.current?.id),
      );
      void (async () => {
        for (const h of order) {
          if (visit !== visitRevision.current || !mounted.current) break;
          await contextLoop.current?.interests(h.art.id);
        }
      })();
    },
    [standing, hangings],
  );

  const learn = useCallback(
    (utterance: string) => {
      const visit = visitRevision.current;
      return learnVisitorProfile({
        utterance,
        artworkId: here.current?.id ?? null,
        recent: memory.current.messages.slice(-7, -1),
        profile: memory.current.profile,
      }).then((result) => {
        if (result?.changed) adopt(result.profile, visit);
      });
    },
    [adopt],
  );

  // Start pressed: a new visit, also on the same device. Nothing from the previous visit carries
  // over, and its visitor profile is flushed from the cache.
  const beginVisit = useCallback(() => {
    visitRevision.current++;
    const previous = startNewVisit();
    memory.current.reset();
    for (const h of hangings) memory.current.addCards(curatorCards(h.art));
    notes.current = [];
    seen.current = [];
    roomTalk.current = [];
    threads.current.clear();
    descriptions.current.clear();
    void resetVisitorProfile(previous);
  }, [hangings]);

  // Called only from an explicit Realtime button. A successful click also unmutes the mic.
  const connectRealtime = useCallback(() => {
    voiceMode.current = true;
    setVoiceEnabled(true);
    if (rt.current) {
      userMuted.current = false;
      wantsListening.current = true;
      applyMic();
      return Promise.resolve(rt.current);
    }
    if (rtStart.current) return rtStart.current;
    unlockRealtimeAudio();
    current.current?.abort();
    stopSpeaking();
    setThinking(false);
    setRealtimeStatus("connecting");
    setRealtimeError("");
    setResearchError("");
    userMuted.current = false;
    wantsListening.current = true;
    const attempt = ++connectionAttempt.current;
    const controller = new AbortController();
    connectionAbort.current = controller;
    const connectTrace = crypto.randomUUID();
    const connectStarted = performance.now();
    const stage = (phase: string, start: number, data: Record<string, unknown> = {}) =>
      monitorClient(
        "connection",
        "stage",
        { phase, ...data },
        {
          traceId: connectTrace,
          durationMs: Math.round(performance.now() - start),
        },
      );
    const session = async (signal: AbortSignal): Promise<RealtimeCredentials> => {
      const start = performance.now();
      const res = await fetch("/api/realtime-session", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...monitorHeaders(connectTrace) },
        body: JSON.stringify({ instructions: standing() }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
      });
      if (!res.ok) throw new Error(res.status === 503 ? "not_configured" : "session_unavailable");
      const credentials = (await res.json()) as RealtimeCredentials;
      stage("session", start);
      return credentials;
    };
    setConnectionDetail("Allow microphone access if your browser asks.");
    // Prepare public dossiers sequentially while the welcome and live connection start.
    void (async () => {
      for (const h of hangings) {
        if (!mounted.current) break;
        try {
          await contextLoop.current?.prefetch(h.art.id);
        } catch {
          /* The curator description remains usable. */
        }
      }
    })();
    rtStart.current = (async () => {
      let mic: MediaStream | undefined;
      let phase: RealtimeConnectionPhase = "microphone";
      try {
        const prepared = await prepareRealtimeStart(
          async (signal) => {
            const stream = await requestRealtimeMicrophone(signal);
            stage("microphone", connectStarted);
            if (!controller.signal.aborted && attempt === connectionAttempt.current)
              setConnectionDetail("Preparing the voice connection…");
            return stream;
          },
          session,
          controller.signal,
        );
        mic = prepared.mic;
        if (controller.signal.aborted || attempt !== connectionAttempt.current) {
          mic.getTracks().forEach((track) => track.stop());
          return null;
        }
        let connected = false;
        const handlers: RealtimeHandlers = {
          onSpeaking: (on) => {
            if (voiceMode.current) setRtSpeaking(on);
          },
          onThinking: setThinking,
          onUserSpeaking: (on) => {
            if (!voiceMode.current || userMuted.current) return;
            setUserSpeaking(on);
            if (on) {
              researchJobs.current.clear();
              setResearching(false);
              sceneRevision.current++;
              contextLoop.current?.beginTurn();
            }
          },
          onUserText: (t) => {
            if (!voiceMode.current || userMuted.current) return;
            const request = ++answerRequest.current;
            notes.current.push(t);
            memory.current.addMessage({
              role: "user",
              content: t,
              artworkId: here.current?.id ?? null,
            });
            void learn(t);
            markPage({ used_mic: true });
            const voice = rt.current;
            const revision = sceneRevision.current;
            if (!voice) return;
            setThinking(true);
            voice.setInstructions(standing());
            void syncContext()
              .then(() => {
                if (
                  rt.current !== voice ||
                  revision !== sceneRevision.current ||
                  request !== answerRequest.current
                )
                  return;
                voice.respond(standing());
              })
              .catch(() => {
                if (rt.current === voice && revision === sceneRevision.current) setThinking(false);
              });
          },
          onResponseStart: () => {
            replyArtwork.current = here.current?.id ?? null;
          },
          onAssistantText: (text, interrupted, artworkId) => {
            if (!voiceMode.current) return;
            setCaption(text);
            memory.current.addMessage({
              role: "assistant",
              content: text,
              artworkId: artworkId === undefined ? replyArtwork.current : artworkId,
              interrupted,
            });
          },
          onInterrupted: () => memory.current.interruptLastReply(),
          onLookup: async (artworkId, question, callId, signal, purpose) => {
            if (here.current?.id !== artworkId) return null;
            const revision = sceneRevision.current;
            const job = Symbol();
            researchJobs.current.add(job);
            setResearching(true);
            setResearchError("");
            try {
              const result = await contextLoop.current?.lookup(
                artworkId,
                question,
                callId,
                signal,
                purpose,
              );
              if (!result || revision !== sceneRevision.current || here.current?.id !== artworkId)
                return null;
              if (result.diagnostics) setResearchError(result.diagnostics.message);
              return JSON.stringify(contextToolResult(result));
            } catch (error) {
              if (mounted.current && revision === sceneRevision.current)
                setResearchError(
                  "Source verification was interrupted. Details are available in the monitor; you can ask to check again.",
                );
              throw error;
            } finally {
              researchJobs.current.delete(job);
              if (mounted.current && revision === sceneRevision.current)
                setResearching(researchJobs.current.size > 0);
            }
          },
          onFailed: (reason) => {
            if (!connected || attempt !== connectionAttempt.current || !mounted.current) return;
            connectionAttempt.current++;
            controller.abort();
            rt.current = null;
            voiceMode.current = false;
            setVoiceEnabled(false);
            rtStart.current = null;
            setRealtime(false);
            setRealtimeStatus("error");
            setRealtimeError(reason || "The Realtime connection was lost. Try connecting again.");
            setRtSpeaking(false);
            setThinking(false);
            researchJobs.current.clear();
            setResearching(false);
            setUserSpeaking(false);
            setMicOn(false);
          },
        };
        let v: RealtimeVoice | null = null;
        preferSocket.current ??= preferredVoiceTransport() === "websocket";
        const transports = preferSocket.current
          ? (["websocket", "webrtc"] as const)
          : (["webrtc", "websocket"] as const);
        for (const transport of transports) {
          const transportStarted = performance.now();
          try {
            phase = "session";
            const { key, model } = prepared.credentials;
            phase = "transport";
            setConnectionDetail("Connecting live conversation…");
            v =
              transport === "webrtc"
                ? await RealtimeVoice.connect(
                    key,
                    handlers,
                    mic,
                    AbortSignal.any([controller.signal, AbortSignal.timeout(6000)]),
                  )
                : await RealtimeVoice.connectSocket(key, model, handlers, mic, controller.signal);
            stage("transport", transportStarted, { transport });
            rt.current = v;
            phase = "context";
            setConnectionDetail("Loading conversation context…");
            const contextStarted = performance.now();
            v.setInstructions(standing());
            await syncContext();
            stage("context", contextStarted, { transport });
            preferSocket.current = transport === "websocket";
            rememberVoiceTransport(transport);
            connected = true;
            break;
          } catch (error) {
            monitorClient(
              "connection",
              "transport_failed",
              {
                transport,
                phase,
                message: error instanceof Error ? error.message : String(error),
              },
              {
                traceId: connectTrace,
                durationMs: Math.round(performance.now() - transportStarted),
                level: "error",
              },
            );
            v?.close();
            if (rt.current === v) rt.current = null;
            v = null;
            if (
              transport === transports.at(-1) ||
              controller.signal.aborted ||
              attempt !== connectionAttempt.current ||
              phase === "session"
            )
              throw error;
            setConnectionDetail("Trying another connection method…");
            // Never reuse a token that may already be attached to a half-open session.
            mic.getTracks().forEach((track) => track.stop());
            const retry = await prepareRealtimeStart(
              requestRealtimeMicrophone,
              session,
              controller.signal,
            );
            mic = retry.mic;
            prepared.credentials = retry.credentials;
          }
        }
        if (!v) throw new Error("connection_unavailable");
        if (
          !mounted.current ||
          attempt !== connectionAttempt.current ||
          controller.signal.aborted
        ) {
          v.close();
          return null;
        }
        setRealtime(true);
        setRealtimeStatus("connected");
        setConnectionDetail("");
        stage("ready", connectStarted, {
          transport: preferSocket.current ? "websocket" : "webrtc",
        });
        applyMic();
        if (wantsListening.current)
          v.speakText(
            here.current
              ? "Voice is connected. You can ask me about this painting."
              : realRoom
                ? "Voice is connected. Walk up to a work and stop in front of it, or ask me anything."
                : "Voice is connected. You can ask me about the gallery.",
          );
        return v;
      } catch (e) {
        if (e instanceof RealtimeStartupError) phase = e.phase;
        const error = e instanceof RealtimeStartupError ? e.cause : e;
        monitorClient(
          "connection",
          "error",
          { phase, message: error instanceof Error ? error.message : String(error) },
          {
            traceId: connectTrace,
            durationMs: Math.round(performance.now() - connectStarted),
            level: "error",
          },
        );
        mic?.getTracks().forEach((track) => track.stop());
        if (!mounted.current || attempt !== connectionAttempt.current || controller.signal.aborted)
          return null;
        rt.current?.close();
        rt.current = null;
        setRealtime(false);
        setRealtimeStatus("error");
        console.warn(
          `Realtime connection failed (${phase}): ${e instanceof Error ? e.name : "unknown"}`,
        );
        setRealtimeError(realtimeErrorMessage(error, phase));
        voiceMode.current = false;
        setVoiceEnabled(false);
        setMicOn(false);
        return null;
      } finally {
        // Failure must not leave a cached null Promise that blocks the next click.
        if (attempt === connectionAttempt.current) rtStart.current = null;
      }
    })();
    return rtStart.current;
  }, [applyMic, hangings, learn, standing, syncContext, realRoom]);

  const disconnectRealtime = useCallback(() => {
    voiceMode.current = false;
    setVoiceEnabled(false);
    sceneRevision.current++;
    contextLoop.current?.beginTurn();
    navigationSpeech.current = null;
    connectionAttempt.current++;
    connectionAbort.current?.abort();
    connectionAbort.current = null;
    rtStart.current = null;
    stop();
    rt.current?.close();
    rt.current = null;
    userMuted.current = true;
    wantsListening.current = false;
    setRealtime(false);
    setRealtimeStatus("off");
    setRealtimeError("");
    setMicOn(false);
    setUserSpeaking(false);
  }, [stop]);

  // Speak a reply sentence by sentence while it is still being written, unless something else
  // happens in the meantime. Resolves with the full text ("" if it was interrupted).
  const sayLive = useCallback(
    (getLive: (signal: AbortSignal) => Live, fallback: string) => {
      stop();
      const ac = new AbortController();
      current.current = ac;
      setThinking(true);
      const speech = voiceMode.current ? startSpeech() : { push() {}, finish() {} };
      const l = getLive(ac.signal);
      const feed = (t: string) => {
        if (ac.signal.aborted) return;
        if (t.trim()) setThinking(false);
        setCaption(t);
        if (voiceMode.current) speech.push(t);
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
          setCaption(text);
          if (voiceMode.current) speech.finish(text);
          return text;
        });
    },
    [stop],
  );

  // Started on the landing page so the welcome is written by the time the visitor enters.
  // Call from the Start tap: plays the recorded welcome at once (phones only allow audio to start
  // from a tap). The visitor can talk to the guide once it has finished.
  const playWelcome = useCallback(() => {
    here.current = null;
    const text = realRoom ? WELCOME_ROOM_TEXT : WELCOME_TEXT;
    roomTalk.current = [{ role: "assistant", content: text }];
    memory.current.addMessage({ role: "assistant", content: text, artworkId: null });
    setCaption(text);
    if (!voiceMode.current) return;
    // The real-room tour plays its welcome while the live voice connects: the microphone stays
    // closed until the clip has finished, so the guide doesn't hear its own welcome.
    if (realRoom) listen(false);
    playClip(realRoom ? WELCOME_ROOM_CLIP : WELCOME_CLIP, text, () => listen(true));
  }, [listen, realRoom]);

  // The description depends on what the visitor has said, so it's cached per (artwork, notes).
  const description = useCallback(
    (art: Artwork) => {
      const key = `${art.id}|${notes.current.join("\u0001")}|${memory.current.profile.updatedAt}`;
      let d = descriptions.current.get(key);
      if (!d) {
        // With interests in the profile, the description waits for what research found for them.
        const body = (async () => {
          if (!profileIsEmpty(memory.current.profile))
            await within(contextLoop.current?.interests(art.id), INTEREST_WAIT_MS);
          const cards = memory.current.cards.filter((c) => c.artworkId === art.id);
          return {
            mode: "describe",
            artwork: work(art),
            notes: notes.current,
            profile: memory.current.profile,
            cueCards: [
              ...cards.filter((c) => !c.interest).slice(-8),
              ...cards.filter((c) => c.interest),
            ],
          };
        })();
        d = live(body, new AbortController().signal);
        // A failed attempt (e.g. the AI is busy) isn't cached, so the next visit to this work tries again.
        const forget = () => {
          if (descriptions.current.get(key) === d) descriptions.current.delete(key);
        };
        d.done.then((t) => {
          if (!t.trim()) forget();
        }, forget);
        descriptions.current.set(key, d);
      }
      return d;
    },
    [work],
  );

  // Update the live scene at selection time without cancelling speech or muting the microphone.
  const approach = useCallback(
    (art: Artwork) => {
      if (here.current?.id === art.id && navigationSpeech.current?.artworkId === art.id) return;
      here.current = art;
      approaching.current = true;
      visitorAction.current = {
        type: "approaching_artwork",
        artworkId: art.id,
        at: new Date().toISOString(),
      };
      sceneRevision.current++;
      contextLoop.current?.select(art.id);
      researchJobs.current.clear();
      setResearching(false);
      setResearchError("");
      rt.current?.clearPendingResponse();
      rt.current?.setInstructions(standing());
      monitorClient("navigation", "approaching_artwork", visitorAction.current);
      const revision = sceneRevision.current;
      const v = rt.current;
      const job = syncContext()
        .then(() => {
          if (!v || !voiceMode.current || rt.current !== v || revision !== sceneRevision.current)
            return false;
          v.transitionNarration(
            systemPrompt({
              mode: "transition",
              artwork: work(art),
              notes: notes.current,
              profile: memory.current.profile,
            }),
            1,
          );
          return true;
        })
        .catch(() => false);
      navigationSpeech.current = { artworkId: art.id, revision, job };
    },
    [standing, syncContext, work],
  );

  // A tapped work: start writing its description while the visitor walks over.
  const warmUp = useCallback(
    (art: Artwork) => {
      void contextLoop.current?.prefetch(art.id).catch(() => {});
      void contextLoop.current?.interests(art.id);
      if (rt.current || rtStart.current) return; // the live voice introduces the work itself
      // Without voice the description is still written, so it's on screen when they arrive.
      void description(art)
        .done.then((t) => (voiceMode.current ? fetchVoice(t) : undefined))
        .catch(() => {});
    },
    [description],
  );

  // Back from a work: start writing a short "what next" line while they walk back to the middle
  // of the room, so it's ready when they arrive.
  const prepareReturn = useCallback(
    (art: Artwork) => {
      leftWork.current = art;
      here.current = null;
      approaching.current = false;
      visitorAction.current = {
        type: "returned_to_gallery",
        artworkId: art.id,
        at: new Date().toISOString(),
      };
      sceneRevision.current++;
      contextLoop.current?.select(null);
      researchJobs.current.clear();
      setResearching(false);
      navigationSpeech.current = null;
      if (rt.current) {
        rt.current.clearPendingResponse();
        rt.current.setInstructions(standing());
        void syncContext().catch(() => {});
        return;
      }
      comingBack.current = live(
        {
          mode: "return",
          room,
          notes: notes.current,
          profile: memory.current.profile,
          seen: seen.current,
          justLeft: art.title,
          history: roomTalk.current,
          ...place,
        },
        new AbortController().signal,
      );
      comingBack.current.done.catch(() => {});
    },
    [room, standing, syncContext, place],
  );

  // They're back in the middle of the room: say the prepared line.
  const speakReturn = useCallback(async () => {
    const revision = sceneRevision.current;
    const v = rt.current ?? (rtStart.current ? await rtStart.current : null);
    if (revision !== sceneRevision.current || here.current !== null) return;
    if (v) {
      const left = leftWork.current;
      leftWork.current = null;
      v.setInstructions(standing());
      try {
        await syncContext();
      } catch {
        return;
      }
      if (revision !== sceneRevision.current || here.current !== null) return;
      if (left)
        v.transitionNarration(
          systemPrompt({
            mode: "return",
            room,
            notes: notes.current,
            profile: memory.current.profile,
            seen: seen.current,
            justLeft: left.title,
            ...place,
          }),
          1,
        );
      listen(true);
      return;
    }
    const l = comingBack.current;
    comingBack.current = null;
    if (!l) return;
    await waitForSpeechEnd();
    if (revision !== sceneRevision.current || here.current !== null) return;
    const text = await sayLive(() => l, fallbackReturn(hangings, seen.current, realRoom));
    if (text) {
      roomTalk.current = [
        ...roomTalk.current,
        { role: "user", content: "(I step back into the middle of the room.)" },
        { role: "assistant", content: text },
      ];
    }
  }, [sayLive, hangings, standing, room, listen, syncContext, place, realRoom]);

  const describe = useCallback(
    async (art: Artwork) => {
      setResearchError("");
      if (!seen.current.includes(art.title)) seen.current = [...seen.current, art.title];
      const changedArtwork = here.current?.id !== art.id;
      here.current = art;
      approaching.current = false;
      visitorAction.current = {
        type: "arrived_at_artwork",
        artworkId: art.id,
        at: new Date().toISOString(),
      };
      monitorClient("navigation", "arrived_at_artwork", visitorAction.current);
      if (changedArtwork) {
        sceneRevision.current++;
        contextLoop.current?.select(art.id);
      }
      const revision = sceneRevision.current;
      memory.current.visit(art.id);
      memory.current.addCards(curatorCards(art));
      void contextLoop.current?.prefetch(art.id).catch(() => {});
      // Without voice the same AI description is written, only shown instead of spoken (sayLive).
      const v = rt.current ?? (rtStart.current ? await rtStart.current : null);
      if (revision !== sceneRevision.current || here.current?.id !== art.id) return;
      if (v) {
        v.setInstructions(standing());
        try {
          await syncContext();
        } catch {
          return;
        }
        if (revision !== sceneRevision.current || here.current?.id !== art.id) return;
        const scheduled = navigationSpeech.current;
        let bridged = false;
        if (scheduled?.artworkId === art.id) {
          // A question during the walk supersedes the planned introduction. Arrival
          // must not restart it over the answer, even if its generation was cancelled.
          if (scheduled.revision !== revision) return;
          bridged = await scheduled.job;
        }
        if (!voiceMode.current || revision !== sceneRevision.current) return;
        if (!bridged) {
          v.transitionNarration(
            systemPrompt({
              mode: "transition",
              artwork: work(art),
              notes: notes.current,
              profile: memory.current.profile,
            }),
            1,
          );
          navigationSpeech.current = { artworkId: art.id, revision, job: Promise.resolve(true) };
        }
        listen(true);
        // With a profile, the bridge is followed by what this work offers for it, and an offer
        // to go deeper. A question from the visitor in the meantime takes precedence.
        if (profileIsEmpty(memory.current.profile)) return;
        await within(contextLoop.current?.interests(art.id), INTEREST_WAIT_MS);
        const stillHere = () =>
          rt.current === v &&
          voiceMode.current &&
          revision === sceneRevision.current &&
          here.current?.id === art.id;
        if (!stillHere()) return;
        try {
          await syncContext();
        } catch {
          return;
        }
        if (!stillHere()) return;
        v.arrivalNarration(
          systemPrompt({
            mode: "arrival",
            artwork: work(art),
            notes: notes.current,
            profile: memory.current.profile,
            interestFit: interestFit(memory.current.cards, art.id),
          }),
          3,
        );
        return;
      }
      await waitForSpeechEnd();
      if (revision !== sceneRevision.current || here.current?.id !== art.id) return;
      const text = await sayLive(() => description(art), fallbackDescription(art));
      if (text) {
        threads.current.set(art.id, [{ role: "assistant", content: text }]);
        memory.current.addMessage({ role: "assistant", content: text, artworkId: art.id });
      }
    },
    [sayLive, description, standing, listen, syncContext, work],
  );

  // The visitor said or typed something, either in the room or in front of an artwork.
  const say = useCallback(
    async (question: string, art: Artwork | null) => {
      const q = question.trim();
      if (!q) return;
      stop();
      sceneRevision.current++;
      contextLoop.current?.beginTurn();
      notes.current.push(q);
      memory.current.addMessage({ role: "user", content: q, artworkId: art?.id ?? null });
      void learn(q);
      const v = rt.current;
      if (!v) monitorClient("conversation", "user", { text: q, artworkId: art?.id ?? null });
      if (v) {
        here.current = art;
        v.setInstructions(standing());
        const revision = sceneRevision.current;
        try {
          await syncContext();
        } catch {
          return;
        }
        if (revision !== sceneRevision.current) return;
        v.userText(q);
        listen(true);
        return;
      }
      if (art) {
        const revision = sceneRevision.current;
        try {
          await contextLoop.current?.lookup(art.id, q);
        } catch {
          /* Use existing cards if research fails. */
        }
        if (revision !== sceneRevision.current || here.current?.id !== art.id) return;
        const history = memory.current.messages
          .filter((m) => m.artworkId === art.id)
          .slice(-12, -1)
          .map(({ role, content }) => ({ role, content }));
        const reply = await sayLive(
          (signal) =>
            live(
              {
                mode: "ask",
                artwork: work(art),
                notes: notes.current,
                profile: memory.current.profile,
                history,
                question: q,
                cueCards: memory.current.cards.filter((c) => c.artworkId === art.id),
              },
              signal,
            ),
          "Sorry, I couldn't think of an answer just now. Could you ask me again?",
        );
        if (reply)
          threads.current.set(art.id, [
            ...history,
            { role: "user", content: q },
            { role: "assistant", content: reply },
          ]);
        if (reply)
          memory.current.addMessage({ role: "assistant", content: reply, artworkId: art.id });
      } else {
        const history = memory.current.messages
          .filter((m) => m.artworkId === null)
          .slice(-12, -1)
          .map(({ role, content }) => ({ role, content }));
        const reply = await sayLive(
          (signal) =>
            live(
              {
                mode: "chat",
                room,
                notes: notes.current,
                profile: memory.current.profile,
                history,
                question: q,
                cueCards: memory.current.cards.filter((c) => c.origin === "research").slice(-6),
                ...place,
              },
              signal,
            ),
          `Thank you, I'll keep that in mind. ${realRoom ? "Walk up to" : "Tap"} any painting whenever you're ready.`,
        );
        if (reply)
          roomTalk.current = [
            ...history,
            { role: "user", content: q },
            { role: "assistant", content: reply },
          ];
        if (reply)
          memory.current.addMessage({ role: "assistant", content: reply, artworkId: null });
      }
    },
    [sayLive, room, stop, standing, syncContext, listen, work, learn, place, realRoom],
  );

  // The onboarding, after beginVisit: the quiz answers go into the visitor profile as they are
  // (right away here, so the first description already follows them, and on the server, so the
  // profile AI builds on them). Then the visitor's own AI's description is sorted into the profile
  // like anything the visitor says.
  const applyPreferences = useCallback(
    (prefs: VisitorPreferences) => {
      const visit = visitRevision.current;
      const requests = quizRequests(prefs.quizAnswers);
      const current = memory.current.profile;
      adopt(
        sanitizeProfile({
          ...current,
          requests: [...current.requests, ...requests],
          // No time from this device's clock: the server's profiles, which replace this one, are
          // only accepted when newer.
          updatedAt: current.updatedAt,
        }),
        visit,
      );
      void seedVisitorProfile({ interests: [], requests }, "onboarding quiz").then((server) => {
        if (server) adopt(server, visit);
        const own = prefs.aiProfile?.trim();
        if (own && visit === visitRevision.current) void learn(aiProfileStatement(own));
      });
    },
    [adopt, learn],
  );

  // Questions the visitor might ask next about a work: the research AI's suggestions (those for
  // their interests first), topped up with general ones.
  const followUps = useCallback((art: Artwork, count = 3): string[] => {
    const cards = memory.current.cards
      .filter((c) => c.artworkId === art.id && c.followUp.trim())
      .reverse(); // newest first
    const ranked = [...cards.filter((c) => c.interest), ...cards.filter((c) => !c.interest)];
    const out: string[] = [];
    for (const q of [
      ...ranked.map((c) => c.followUp.trim()),
      `Who was ${art.artist}?`,
      "What's the story behind this?",
      "How was this made?",
    ])
      if (out.length < count && !out.includes(q)) out.push(q);
    return out;
  }, []);

  return {
    thinking,
    voiceEnabled,
    caption,
    researching,
    researchError,
    speaking,
    stop,
    beginVisit,
    approach,
    playWelcome,
    warmUp,
    describe,
    prepareReturn,
    speakReturn,
    say,
    applyPreferences,
    followUps,
    // realtime voice
    connectRealtime,
    disconnectRealtime,
    realtimeStatus,
    realtimeError,
    connectionDetail,
    realtime,
    micOn,
    userSpeaking,
    toggleMic,
  };
}

export type MuseumGuide = ReturnType<typeof useMuseumGuide>;
