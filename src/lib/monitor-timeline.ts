import type { MonitorEvent } from "./guide-monitor.ts";
import { emptyProfile, sanitizeProfile, type VisitorProfile } from "./visitor-profile.ts";

type Obj = Record<string, unknown>;
const obj = (value: unknown): Obj =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Obj) : {};
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const str = (value: unknown) => (typeof value === "string" ? value : "");
function json(value: unknown): Obj {
  try {
    return typeof value === "string" ? obj(JSON.parse(value)) : obj(value);
  } catch {
    return {};
  }
}
export type TimelineCard = {
  id: string;
  topic: string;
  facts: string[];
  sources: { title: string; url: string }[];
};
export type ChatMessage = {
  id: string;
  time: string;
  role: "user" | "assistant";
  text: string;
  model: string;
  streaming: boolean;
  interrupted: boolean;
};
export type ResearchRun = {
  id: string;
  time: string;
  artworkId: string;
  question: string;
  model: string;
  phase: string;
  outcome?: string;
  answerCoverage?: string;
  missingQuestion?: string;
  introduction?: { text: string; heard: boolean }[];
  status: "working" | "complete" | "error" | "cancelled";
  queries: string[];
  sources: { title: string; url: string }[];
  cards: TimelineCard[];
  drafts: TimelineCard[];
  error: string;
  cached: boolean;
  finishedAt: string;
  deliveredAt: string;
  connectionId: string;
};
export type TimelineRow = {
  id: string;
  time: string;
  messages: ChatMessage[];
  research: ResearchRun[];
  cards: { time: string; card: TimelineCard }[];
};
export type MonitorTimeline = {
  rows: TimelineRow[];
  messages: ChatMessage[];
  research: ResearchRun[];
  listening: boolean;
  thinking: boolean;
  artworks: Record<string, string>;
};

function cards(value: unknown): TimelineCard[] {
  return list(value).flatMap((raw, index) => {
    const c = obj(raw);
    const facts = list(c["facts"]).map(str).filter(Boolean);
    if (!facts.length) return [];
    const sources = list(c["sources"])
      .map((source) => {
        const s = obj(source);
        return { title: str(s["title"]), url: str(s["url"]) };
      })
      .filter((s) => /^https:\/\//.test(s.url));
    return [
      {
        id: str(c["id"]) || `draft-${index}`,
        topic: str(c["topic"]) || "Knowledge card",
        facts,
        sources,
      },
    ];
  });
}

export function buildMonitorTimeline(events: MonitorEvent[], visitId: string): MonitorTimeline {
  const ordered = events
    .filter((e) => e.visitId === visitId)
    .sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
  const messages = new Map<string, ChatMessage>();
  const runs = new Map<string, ResearchRun>();
  const artworks: Record<string, string> = {};
  const deliveries: { time: string; cards: TimelineCard[]; traceId: string }[] = [];
  const acknowledged = new Map<string, string>();
  let listening = false,
    thinking = false;
  const message = (
    id: string,
    event: MonitorEvent,
    role: "user" | "assistant",
    text: string,
    streaming = false,
    interrupted = false,
  ) => {
    if (!text.trim()) return;
    const old = messages.get(id);
    messages.set(id, {
      id,
      time: old?.time || event.time,
      role,
      text,
      model: event.model || old?.model || "",
      streaming,
      interrupted,
    });
  };
  const run = (event: MonitorEvent) => {
    let r = runs.get(event.traceId);
    if (!r) {
      r = {
        id: event.traceId,
        time: event.time,
        artworkId: "",
        question: "",
        model: "",
        phase: "thinking",
        status: "working",
        queries: [],
        sources: [],
        cards: [],
        drafts: [],
        error: "",
        cached: false,
        finishedAt: "",
        deliveredAt: "",
        connectionId: "",
      };
      runs.set(r.id, r);
    }
    if (event.model && event.actor === "research") r.model = event.model;
    return r;
  };

  // Acknowledgements are read first so delivery times remain correct even if batches arrive late.
  for (const e of ordered) {
    const d = obj(e.data);
    if (
      e.actor === "realtime" &&
      e.kind === "receive" &&
      ["conversation.item.added", "conversation.item.created"].includes(str(d["type"]))
    ) {
      const id = str(obj(d["item"])["id"]);
      if (id) acknowledged.set(id, e.time);
    }
  }
  for (const e of ordered) {
    const d = obj(e.data),
      type = str(d["type"]),
      item = obj(d["item"]);
    if (e.actor === "conversation" && e.kind === "user")
      message(`user:${e.id}`, e, "user", str(d["text"]));
    if (e.actor === "realtime") {
      if (e.kind === "send" && type === "conversation.item.create" && item["role"] === "user")
        message(
          `user:${str(item["id"]) || e.id}`,
          e,
          "user",
          list(item["content"])
            .map((c) => str(obj(c)["text"]))
            .join("\n"),
        );
      if (e.kind === "receive" && type === "conversation.item.input_audio_transcription.completed")
        message(`user:${str(d["item_id"]) || e.id}`, e, "user", str(d["transcript"]));
      if (e.kind === "transcript")
        message(
          `assistant:${str(d["item_id"]) || e.id}`,
          e,
          "assistant",
          str(d["text"]),
          d["streaming"] === true,
          d["interrupted"] === true,
        );
      if (e.kind === "receive" && type === "response.output_audio_transcript.done")
        message(`assistant:${str(d["item_id"]) || e.id}`, e, "assistant", str(d["transcript"]));
      if (type === "input_audio_buffer.speech_started") {
        listening = true;
        thinking = false;
      }
      if (type === "input_audio_buffer.speech_stopped") {
        listening = false;
        thinking = true;
      }
      if (type === "response.created") thinking = true;
      if (
        type === "response.output_audio_transcript.done" ||
        type === "response.done" ||
        e.kind === "closed"
      )
        thinking = false;
      if (e.kind === "closed") listening = false;
      if (e.kind === "lookup_start") {
        const r = run(e),
          args = json(d["arguments"]);
        r.artworkId = str(args["artworkId"]);
        r.question = str(args["question"]);
        r.connectionId = str(d["connectionTraceId"]);
      }
      if (["research_plan", "research_continuation"].includes(e.kind)) {
        const r = run(e);
        r.answerCoverage = str(obj(d["plan"])["coverage"]);
        r.missingQuestion = str(d["missingQuestion"]);
        r.introduction = list(d["introduction"]).map((value) => ({
          text: str(obj(value)["text"]),
          heard: obj(value)["heard"] === true,
        }));
      }
      if (
        e.kind === "receive" &&
        ["conversation.item.added", "conversation.item.created"].includes(type) &&
        item["type"] === "function_call_output"
      ) {
        const result = json(item["output"]),
          callId = str(item["call_id"]);
        const r = runs.get(callId);
        if (r && result["status"] !== "outdated") {
          r.deliveredAt = e.time;
          r.outcome = str(result["status"]);
          if (["unavailable", "busy", "timeout"].includes(r.outcome)) {
            r.status = "error";
            r.error ||=
              r.outcome === "busy"
                ? "Research is temporarily busy."
                : r.outcome === "timeout"
                  ? "Research did not finish before its deadline."
                  : "Source verification is currently unavailable.";
          }
        }
      }
      if (e.kind === "send" && type === "conversation.item.create" && item["role"] === "system") {
        for (const part of list(item["content"])) {
          const text = str(obj(part)["text"]),
            scene = json(text.slice(text.indexOf("{")));
          const artwork = obj(scene["artwork"]);
          if (artwork["id"] && artwork["title"])
            artworks[str(artwork["id"])] = str(artwork["title"]);
          const refs = cards(
            list(scene["cueCards"]).filter((c) => obj(c)["origin"] === "research"),
          );
          const at = acknowledged.get(str(item["id"]));
          if (at && refs.length) deliveries.push({ time: at, cards: refs, traceId: "" });
        }
      }
    }
    if (e.actor === "classic-guide") {
      if (e.kind === "request") {
        const supplied = cards(list(d["cueCards"]).filter((c) => obj(c)["origin"] === "research"));
        if (supplied.length) deliveries.push({ time: e.time, cards: supplied, traceId: e.traceId });
        const explicit = str(d["question"]);
        const last = obj(list(d["messages"]).at(-1));
        const text =
          explicit || str(last["content"]).replace(/^I'm interrupting with a question: /, "");
        if (
          ["ask", "chat"].includes(str(d["mode"])) ||
          (!d["mode"] &&
            ![
              "I've just walked into the room.",
              "Tell me about this work.",
              "(I step back into the middle of the room.)",
            ].includes(text))
        ) {
          const latestUser = [...messages.values()].reverse().find((m) => m.role === "user");
          // The visitor's input is emitted before retrieval begins; the later model
          // request repeats that input and must not create a second chat bubble.
          if (
            !latestUser ||
            latestUser.text !== text ||
            Date.parse(e.time) - Date.parse(latestUser.time) > 90000
          )
            message(`classic-user:${e.traceId}`, e, "user", text);
        }
        thinking = true;
      }
      if (e.kind === "response" || e.kind === "transcript") {
        message(`classic:${e.traceId}`, e, "assistant", str(d["text"]), e.kind === "transcript");
        thinking = false;
      }
    }
    if (e.actor === "context" && ["lookup", "prefetch"].includes(e.kind)) {
      const visitor = obj([...list(d["history"])].reverse().find((m) => obj(m)["role"] === "user"));
      const originalQuestion = str(visitor["content"]);
      const latestUser = [...messages.values()].reverse().find((m) => m.role === "user");
      if (e.kind === "lookup" && originalQuestion && latestUser?.text !== originalQuestion)
        message(`lookup-user:${e.traceId}`, e, "user", originalQuestion);
      const r = run(e);
      r.artworkId = str(d["artworkId"]);
      r.question = str(d["question"]);
    }
    if (e.actor === "research") {
      const r = run(e);
      if (e.kind === "request") {
        const payload = obj(d["payload"]),
          input = json(payload["input"]),
          artwork = obj(input["artwork"]);
        r.artworkId = str(artwork["id"]) || r.artworkId;
        if (artwork["title"]) artworks[r.artworkId] = str(artwork["title"]);
      }
      if (e.kind === "progress") {
        r.phase = str(d["phase"]);
        if (d["draftCards"]) r.drafts = cards(d["draftCards"]);
      }
      if (e.kind === "web_search") {
        const action = obj(d["action"]);
        r.queries = [
          ...new Set(
            [...r.queries, ...list(action["queries"]).map(str), str(action["query"])].filter(
              Boolean,
            ),
          ),
        ];
        r.sources = list(action["sources"])
          .map((source) => {
            const s = obj(source);
            return { title: str(s["title"]), url: str(s["url"]) };
          })
          .filter((s) => /^https:\/\//.test(s.url));
      }
      if (e.kind === "cue_cards") {
        r.cards = cards(d["cards"]);
        r.status = "complete";
        r.phase = "complete";
        r.finishedAt = e.time;
      }
      if (e.kind === "cache_hit" || e.kind === "shared_prefetch") r.cached = true;
    }
    if (
      e.actor === "context" &&
      ["result", "lookup_received", "prefetch_received", "interests_received"].includes(e.kind)
    ) {
      const r = run(e);
      r.artworkId ||= str(d["artworkId"]);
      if (str(d["outcome"])) r.outcome = str(d["outcome"]);
      if (d["outcome"] === "not_found") {
        // Interest research reports "no link to this interest" as cards.
        r.cards = d["purpose"] === "interests" ? cards(d["cards"]) : [];
        r.status = "complete";
        r.phase = "complete";
        r.finishedAt ||= e.time;
      } else if (d["status"] === "researched") {
        r.cards = cards(d["cards"]);
        r.status = "complete";
        r.phase = "complete";
        r.finishedAt ||= e.time;
      } else {
        r.status = "error";
        r.error = str(obj(d["diagnostics"])["message"]) || "Nisu dobivene provjerene kartice.";
        r.finishedAt = e.time;
      }
    }
    if (
      ["research", "context", "realtime"].includes(e.actor) &&
      [
        "fallback",
        "lookup_error",
        "lookup_discarded",
        "lookup_delivery_error",
        "research_cancelled",
      ].includes(e.kind)
    ) {
      const r = run(e);
      r.status = ["lookup_discarded", "research_cancelled"].includes(e.kind)
        ? "cancelled"
        : "error";
      r.error = str(d["message"]) || str(d["reason"]) || "Research was interrupted.";
      r.finishedAt = e.time;
    }
  }

  const chat = [...messages.values()].sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
  const rows: TimelineRow[] = [];
  for (const m of chat) {
    let row = rows.at(-1);
    if (!row || m.role === "user") {
      row = { id: m.id, time: m.time, messages: [], research: [], cards: [] };
      rows.push(row);
    }
    row.messages.push(m);
  }
  const rowAt = (time: string) => {
    const at = Date.parse(time);
    return [...rows].reverse().find((row) => Date.parse(row.time) <= at);
  };
  const preparation: TimelineRow = {
    id: "preparation",
    time: ordered[0]?.time || "",
    messages: [],
    research: [],
    cards: [],
  };
  for (const r of runs.values()) (rowAt(r.time) || preparation).research.push(r);
  const seen = new Set<string>();
  for (const delivery of deliveries) {
    for (const card of delivery.cards) {
      const source = [...runs.values()].find((r) => r.cards.some((c) => c.id === card.id));
      if (source) {
        source.deliveredAt ||= delivery.time;
        continue;
      }
      if (seen.has(card.id)) continue;
      seen.add(card.id);
      (rowAt(delivery.time) || preparation).cards.push({ time: delivery.time, card });
    }
  }
  if (preparation.research.length || preparation.cards.length) rows.unshift(preparation);
  return { rows, messages: chat, research: [...runs.values()], listening, thinking, artworks };
}

export function monitorVisits(events: MonitorEvent[]) {
  const ids = [...new Set(events.map((e) => e.visitId))];
  return ids
    .map((id) => {
      const timeline = buildMonitorTimeline(events, id);
      // A visit with a profile but no conversation yet (the onboarding quiz, before the first
      // artwork) is listed too, from when its profile was set.
      const profiled = events.filter(
        (e) =>
          e.visitId === id &&
          e.actor === "profile" &&
          (e.kind === "seeded" || e.kind === "updated"),
      );
      return {
        id,
        messages: timeline.messages.length,
        profiled: profiled.length > 0,
        last: timeline.messages.at(-1)?.time || profiled.at(-1)?.time || "",
        first: timeline.messages[0]?.time || profiled[0]?.time || "",
      };
    })
    .filter((v) => v.messages > 0 || v.profiled)
    .sort((a, b) => Date.parse(b.last) - Date.parse(a.last));
}

export type MonitorProfile = VisitorProfile & {
  // When each topic first appeared, for the panel's "since" labels.
  firstSeen: Record<string, string>;
  lastStatement: string;
  updates: number;
};

// The visitor profile of one visit, as last updated on the server. A reset starts it again.
export function monitorProfile(events: MonitorEvent[], visitId: string): MonitorProfile {
  let profile = emptyProfile();
  let firstSeen: Record<string, string> = {};
  let lastStatement = "";
  let updates = 0;
  for (const event of events) {
    if (event.visitId !== visitId || event.actor !== "profile") continue;
    const data = obj(event.data);
    if (event.kind === "reset") {
      profile = sanitizeProfile(data["profile"]);
      firstSeen = {};
      updates = 0;
    } else if (event.kind === "updated" || event.kind === "seeded") {
      profile = sanitizeProfile(data["profile"]);
      // Seeded: the onboarding quiz, added as it is.
      lastStatement = event.kind === "seeded" ? `(${str(data["source"])})` : str(data["statement"]);
      updates++;
      for (const entry of [...profile.interests, ...profile.requests, ...profile.avoid])
        firstSeen[entry.topic] ??= event.time;
    }
  }
  return { ...profile, firstSeen, lastStatement, updates };
}
