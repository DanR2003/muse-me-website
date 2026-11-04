import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUpRight,
  BookOpen,
  Check,
  CircleAlert,
  LoaderCircle,
  MessageCircle,
  Search,
  Sparkles,
  UserRound,
} from "lucide-react";
import type { MonitorEvent } from "@/lib/guide-monitor";
import {
  buildMonitorTimeline,
  monitorProfile,
  monitorVisits,
  type MonitorProfile,
  type ChatMessage,
  type ResearchRun,
  type TimelineCard,
} from "@/lib/monitor-timeline";

export const Route = createFileRoute("/monitor")({
  head: () => ({ meta: [{ title: "Conversation and research — Whisper" }] }),
  component: Monitor,
});

const time = (at: string) =>
  at ? new Date(at).toLocaleTimeString("en-GB", { hour12: false }) : "";
const phaseText: Record<string, string> = {
  thinking: "Preparing a search",
  searching: "Searching museum sources",
  reading: "Reading sources",
  writing: "Writing cue cards",
};

function Monitor() {
  const [events, setEvents] = useState<MonitorEvent[]>([]);
  const [visit, setVisit] = useState("");
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState("");
  const [follow, setFollow] = useState(true);
  const [now, setNow] = useState(Date.now());
  const cursor = useRef("");
  const bottom = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const stream = new EventSource(
      `/api/monitor?stream=1&after=${encodeURIComponent(cursor.current)}`,
    );
    stream.onopen = () => {
      setConnected(true);
      setError("");
    };
    stream.onmessage = (event) => {
      const batch = JSON.parse(event.data) as { events: MonitorEvent[] };
      if (batch.events.length) {
        cursor.current = event.lastEventId || batch.events.at(-1)!.id;
        setEvents((old) =>
          [...new Map([...old, ...batch.events].map((e) => [e.id, e])).values()].slice(-1000),
        );
      }
      setConnected(true);
      setError("");
    };
    stream.onerror = () => {
      setConnected(false);
      setError("The local monitor connection was lost. Reconnecting…");
    };
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      stream.close();
      clearInterval(timer);
    };
  }, []);
  const visits = useMemo(() => monitorVisits(events), [events]);
  const selectedVisit = visit || visits[0]?.id || "";
  const timeline = useMemo(
    () => buildMonitorTimeline(events, selectedVisit),
    [events, selectedVisit],
  );
  const profile = useMemo(() => monitorProfile(events, selectedVisit), [events, selectedVisit]);
  const signature =
    timeline.messages.map((m) => `${m.id}:${m.text.length}`).join("|") +
    timeline.research
      .map((r) => `${r.id}:${r.phase}:${r.cards.length}:${r.drafts.length}:${r.status}`)
      .join("|");
  useEffect(() => {
    if (follow) bottom.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [signature, follow]);
  const active = timeline.research.filter(
    (r) => r.status === "working" && now - Date.parse(r.time) < 65000,
  );
  return (
    <main className="flex h-dvh flex-col overflow-hidden bg-[#f4f2ed] text-[#242823]">
      <header className="shrink-0 border-b border-[#dddfd6] bg-[#fafbf7] px-5 py-4 sm:px-8">
        <div className="mx-auto flex max-w-[1440px] items-start justify-between gap-4">
          <div>
            <a href="/" className="text-xs text-[#737b70] hover:text-[#263d2c]">
              ← Gallery
            </a>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl">
              Conversation and research
              <span className="ml-3 inline-flex align-middle text-[#678269]">
                <Sparkles size={18} />
              </span>
            </h1>
            <p className="mt-1 text-xs text-[#737b70]">
              What the guide says. What the researcher finds. Together, in real time.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2 rounded-full border border-[#d7e1d4] bg-white px-3 py-2 text-xs text-[#50614d]">
            <span
              className={`size-2 rounded-full ${connected ? "animate-pulse bg-[#5d8c5c]" : "bg-amber-500"}`}
            />
            {connected ? "Live" : "Connecting…"}
          </div>
        </div>
        <div className="mx-auto mt-4 flex max-w-[1440px] flex-wrap items-center justify-between gap-2 text-xs">
          <select
            aria-label="Select a conversation"
            value={selectedVisit}
            onChange={(e) => setVisit(e.target.value)}
            className="max-w-[260px] rounded-lg border border-[#dcded5] bg-white px-3 py-2 text-[#586153]"
          >
            {!visits.length && <option value="">Waiting for the first conversation…</option>}
            {visits.map((v) => (
              <option key={v.id} value={v.id}>
                Conversation from {time(v.first)} · {v.messages} messages
              </option>
            ))}
          </select>
          <button
            onClick={() => setFollow((v) => !v)}
            aria-pressed={follow}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-2 ${follow ? "bg-[#e6eddf] text-[#42613c]" : "text-[#737b70]"}`}
          >
            <ArrowDown size={13} /> Follow new messages
          </button>
        </div>
      </header>
      <VisitorProfilePanel profile={profile} />
      {error && (
        <p role="alert" className="shrink-0 bg-amber-50 px-5 py-2 text-xs text-amber-800">
          {error}
        </p>
      )}
      <div className="shrink-0 overflow-x-auto border-b border-[#dddfd6] bg-[#fafbf7]">
        <div className="mx-auto grid min-w-[580px] max-w-[1440px] grid-cols-[1fr_1fr]">
          <div className="flex items-center justify-between gap-2 px-5 py-3 sm:px-8">
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#53624e]">
              <MessageCircle size={15} /> Conversation
            </h2>
            <span className="text-[11px] text-[#88917f]">You ↔ Musi</span>
          </div>
          <div className="flex items-center justify-between gap-2 border-l border-[#dddfd6] px-5 py-3 sm:px-6">
            <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#53624e]">
              <BookOpen size={15} /> Cue cards
            </h2>
            <span className="text-[11px] text-[#88917f]">
              {active.length ? "Researcher is working" : "Context for the guide"}
            </span>
          </div>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto" data-testid="conversation-timeline">
        <div className="mx-auto min-w-[580px] max-w-[1440px]">
          {!timeline.rows.length && (
            <div className="grid grid-cols-2">
              <div className="px-8 py-16">
                <MessageCircle size={28} className="mb-5 text-[#a0ae96]" />
                <h3 className="font-display text-2xl">Your conversation appears here.</h3>
                <p className="mt-3 max-w-sm text-sm leading-relaxed text-[#7a8175]">
                  Keep this tab open and ask your guide a question in the gallery. Your messages and
                  the guide’s spoken replies will appear here.
                </p>
              </div>
              <div className="border-l border-[#dddfd6] bg-[#eef1e8]/60 px-6 py-16">
                <BookOpen size={28} className="mb-5 text-[#a0ae96]" />
                <h3 className="font-display text-2xl">Knowledge behind the answer.</h3>
                <p className="mt-3 max-w-sm text-sm leading-relaxed text-[#7a8175]">
                  When new evidence is needed, follow the search, sources and cards alongside the
                  question.
                </p>
              </div>
            </div>
          )}
          {timeline.rows.map((row, rowIndex) => (
            <section
              key={row.id}
              className="grid grid-cols-2 border-b border-[#e0e3d9]"
              data-testid="aligned-turn"
            >
              <div className="min-w-0 px-5 py-6 sm:px-8">
                {!row.messages.length && (
                  <div className="flex items-center gap-2 py-3 text-xs text-[#929b89]">
                    <span className="h-px w-5 bg-[#cdd5c5]" /> Context before the conversation{" "}
                    <time>{time(row.time)}</time>
                  </div>
                )}
                <div className="space-y-5">
                  {row.messages.map((message) => (
                    <ChatBubble key={message.id} message={message} />
                  ))}
                </div>
                {rowIndex === timeline.rows.length - 1 &&
                  (timeline.listening || timeline.thinking) && (
                    <div className="mt-5 flex items-center gap-2 text-xs text-[#7e8974]">
                      <ThinkingDots />
                      {timeline.listening ? "Listening…" : "Musi is preparing an answer…"}
                    </div>
                  )}
              </div>
              <aside
                aria-label={`Research for ${row.messages.find((m) => m.role === "user")?.text || "introduction"}`}
                className="min-w-0 border-l border-[#dddfd6] bg-[#edf0e6]/65 px-4 py-6 sm:px-6"
              >
                <div className="space-y-4">
                  {row.research.map((run) => (
                    <ResearchPanel
                      key={run.id}
                      run={run}
                      now={now}
                      artwork={
                        timeline.artworks[run.artworkId] || run.artworkId.replaceAll("-", " ")
                      }
                    />
                  ))}
                  {row.cards.length > 0 && (
                    <div className="space-y-3">
                      <p className="flex items-center gap-2 text-[11px] text-[#6e7f64]">
                        <Check size={13} /> The guide received this context ·{" "}
                        {time(row.cards[0]!.time)}
                      </p>
                      {row.cards.map(({ card }) => (
                        <KnowledgeCard key={card.id} card={card} />
                      ))}
                    </div>
                  )}
                  {!row.research.length && !row.cards.length && (
                    <p className="flex items-center gap-2 pt-3 text-xs leading-relaxed text-[#98a08e]">
                      <span className="size-1.5 shrink-0 rounded-full bg-[#b6c2a9]" />
                      {row.messages.some((m) => m.role === "user")
                        ? "No research activity recorded for this turn."
                        : "Waiting for a question that needs more context."}
                    </p>
                  )}
                </div>
              </aside>
            </section>
          ))}
          <div ref={bottom} />
        </div>
      </div>
      <footer className="shrink-0 border-t border-[#dddfd6] bg-[#fafbf7] px-5 py-2 text-[10px] text-[#8d9585] sm:px-8">
        Cards follow the question they relate to. Timestamps show when information was found and
        delivered to the guide. Local view; audio is not recorded.
      </footer>
    </main>
  );
}

// What this visitor has shown they care about: the profile every AI receives.
function VisitorProfilePanel({ profile }: { profile: MonitorProfile }) {
  const groups = [
    { label: "Interested in", entries: profile.interests, tone: "bg-[#e3ecdb] text-[#3f5c37]" },
    { label: "Standing requests", entries: profile.requests, tone: "bg-[#e6e9f2] text-[#3f4c6b]" },
    { label: "Less interested in", entries: profile.avoid, tone: "bg-[#f1e9e1] text-[#7a5a3f]" },
  ].filter((g) => g.entries.length);
  return (
    <section
      aria-label="Visitor profile"
      data-testid="visitor-profile"
      className="shrink-0 border-b border-[#dddfd6] bg-[#f7f8f3] px-5 py-3 sm:px-8"
    >
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-start gap-x-6 gap-y-2">
        <h2 className="flex shrink-0 items-center gap-2 pt-1 text-xs font-semibold uppercase tracking-widest text-[#53624e]">
          <UserRound size={15} /> Visitor profile
        </h2>
        {!groups.length ? (
          <p className="pt-1 text-xs text-[#8d9585]">
            Nothing yet. Interests appear here as soon as the visitor mentions them.
          </p>
        ) : (
          groups.map((group) => (
            <div key={group.label} className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-[#7a8175]">{group.label}:</span>
              {group.entries.map((entry) => (
                <span
                  key={entry.topic}
                  title={`"${entry.evidence}"${profile.firstSeen[entry.topic] ? ` · since ${time(profile.firstSeen[entry.topic]!)}` : ""}`}
                  className={`rounded-full px-2.5 py-1 text-[11px] ${group.tone}`}
                >
                  {entry.topic}
                </span>
              ))}
            </div>
          ))
        )}
        {profile.updatedAt && (
          <span className="ml-auto pt-1 text-[10px] text-[#909a83]">
            Updated {time(profile.updatedAt)} · relayed to the guide and researcher
          </span>
        )}
      </div>
    </section>
  );
}

function ChatBubble({ message }: { message: ChatMessage }) {
  const user = message.role === "user";
  return (
    <article className={`monitor-message max-w-[95%] ${user ? "ml-auto" : "mr-auto"}`}>
      <div
        className={`mb-1.5 flex items-center gap-2 text-[10px] text-[#88917e] ${user ? "justify-end" : ""}`}
      >
        <span className="font-semibold uppercase tracking-wider">{user ? "You" : "Musi"}</span>
        <time>{time(message.time)}</time>
        {message.streaming && <span className="animate-pulse text-[#648452]">speaking…</span>}
      </div>
      <p
        className={`whitespace-pre-wrap rounded-2xl px-4 py-3 text-[13px] leading-relaxed sm:text-sm ${user ? "rounded-tr-sm bg-[#dce6d3] text-[#32482a]" : "rounded-tl-sm border border-[#e0e1d8] bg-[#fffefa] text-[#3d4438]"}`}
      >
        {message.text}
        {message.streaming && (
          <span className="ml-0.5 inline-block h-3 w-0.5 animate-pulse bg-[#7f9b65]" />
        )}
      </p>
      {!user && (
        <p className="mt-1.5 pl-1 text-[9px] text-[#a0a793]">
          {message.model}
          {message.interrupted ? " · interrupted reply" : ""}
        </p>
      )}
    </article>
  );
}

function ResearchPanel({ run, now, artwork }: { run: ResearchRun; now: number; artwork: string }) {
  const active = run.status === "working" && now - Date.parse(run.time) < 65000;
  const completed = run.status === "complete";
  const error = run.status === "error";
  const elapsed = Math.max(
    0,
    Math.round(((run.finishedAt ? Date.parse(run.finishedAt) : now) - Date.parse(run.time)) / 1000),
  );
  const step = ["thinking", "searching", "reading", "writing", "complete"].indexOf(run.phase);
  const label = active
    ? phaseText[run.phase] || "Researcher is working"
    : completed
      ? run.outcome === "not_found"
        ? "No verified answer found"
        : "Context found"
      : error
        ? "Verification failed"
        : "Research stopped";
  const visibleCards = completed ? run.cards : run.drafts;
  return (
    <div
      className="monitor-research max-h-[max(240px,calc(100dvh-300px))] overflow-y-auto rounded-2xl border border-[#d6dfcc] bg-[#f9fbf5]"
      data-testid="research-panel"
      data-state={active ? "working" : run.status}
    >
      <div className="px-4 pb-3 pt-4">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`flex items-center gap-2 text-[11px] font-semibold ${error ? "text-[#a36c42]" : "text-[#5d7b4a]"}`}
          >
            {active ? (
              <LoaderCircle size={14} className="animate-spin" />
            ) : completed ? (
              <Check size={14} />
            ) : (
              <CircleAlert size={14} />
            )}
            {label}
          </span>
          <time className="shrink-0 text-[10px] text-[#909a83]">
            {active ? `${elapsed} s` : time(run.finishedAt || run.time)}
          </time>
        </div>
        <p className="mt-2 text-[10px] text-[#8c9780]">
          {run.question ? "QUESTION RESEARCH" : "CONTEXT PREPARATION"}
          {run.model ? ` · ${run.model}` : ""}
        </p>
        <p className="mt-1 text-xs font-medium leading-relaxed text-[#637258]">
          {artwork || "Artwork in the gallery"}
        </p>
        {run.missingQuestion && (
          <div className="mt-3 rounded-xl bg-[#edf2e5] px-3 py-2 text-xs leading-relaxed text-[#637258]">
            <p className="font-medium">
              {run.answerCoverage === "partial"
                ? "Known part first · researching the rest"
                : "Checking the requested detail"}
            </p>
            <p className="mt-1">{run.missingQuestion}</p>
            {!!run.introduction?.length && (
              <details className="mt-2 text-[11px] text-[#7a8b69]">
                <summary className="cursor-pointer">Spoken introduction</summary>
                {run.introduction.map((intro, i) => (
                  <p key={i} className="mt-1">
                    {intro.text}{" "}
                    <span className="text-[10px]">· {intro.heard ? "played" : "generated"}</span>
                  </p>
                ))}
              </details>
            )}
          </div>
        )}
        {active && (
          <div className="mt-4 grid grid-cols-3 gap-2" aria-label="Research progress">
            {["Search", "Sources", "Cards"].map((name, i) => (
              <div key={name}>
                <div
                  className={`h-1 rounded-full ${step > i + 1 ? "bg-[#7a9b61]" : step === i + 1 || (step === 0 && i === 0) ? "monitor-progress bg-[#b6cc9f]" : "bg-[#e1e8d9]"}`}
                />
                <p className="mt-1.5 text-[9px] text-[#9aa58e]">{name}</p>
              </div>
            ))}
          </div>
        )}
        {run.queries.length > 0 && (
          <details className="mt-3 text-[10px] text-[#8b977d]">
            <summary className="cursor-pointer">
              {run.queries.length} {run.queries.length === 1 ? "search query" : "search queries"}
            </summary>
            <ul className="mt-2 space-y-1.5">
              {run.queries.map((query) => (
                <li key={query} className="flex gap-1.5 leading-relaxed">
                  <Search size={11} className="mt-0.5 shrink-0" />
                  <span>{query}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
        {active && !visibleCards.length && (
          <div className="mt-4 space-y-2" aria-label="Research in progress">
            <div className="monitor-shimmer h-2 w-4/5 rounded-full" />
            <div className="monitor-shimmer h-2 w-full rounded-full" />
            <div className="monitor-shimmer h-2 w-3/5 rounded-full" />
          </div>
        )}
        {error && (
          <p
            role="status"
            className="mt-3 rounded-xl bg-[#f7eee2] px-3 py-2 text-xs leading-relaxed text-[#9b7049]"
          >
            {run.error.includes("Illegal invocation")
              ? "The browser could not send the research request. This is not a museum source response."
              : run.error}
          </p>
        )}
        {run.outcome === "not_found" && (
          <p className="mt-3 text-xs leading-relaxed text-[#637258]">
            The search finished, but the checked sources did not establish the requested detail.
          </p>
        )}
        {run.status === "cancelled" && (
          <p className="mt-2 text-xs text-[#939b86]">
            The visitor changed the question or artwork.
          </p>
        )}
      </div>
      {visibleCards.length > 0 && (
        <div className="space-y-3 border-t border-[#e0e7d8] bg-[#f0f5e9] p-3">
          {!completed && (
            <p className="flex items-center gap-1.5 px-1 text-[10px] text-[#849775]">
              <ThinkingDots /> Draft cards · not yet verified or delivered
            </p>
          )}
          {visibleCards.map((card) => (
            <KnowledgeCard key={card.id} card={card} draft={!completed} />
          ))}
        </div>
      )}
      {completed && (
        <div className="flex items-center gap-1.5 border-t border-[#e0e7d8] px-4 py-2.5 text-[10px] text-[#7a8b69]">
          {run.deliveredAt ? (
            <>
              <Check size={12} /> Delivered to the guide · {time(run.deliveredAt)}
            </>
          ) : (
            <>
              <BookOpen size={12} />{" "}
              {run.outcome === "not_found" ? "Result awaiting delivery" : "Cards saved"}
              {run.cached ? " · from cache" : ""}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function KnowledgeCard({ card, draft = false }: { card: TimelineCard; draft?: boolean }) {
  return (
    <article
      className={`monitor-card rounded-xl border px-3.5 py-3 ${draft ? "border-dashed border-[#c6d3b8] bg-white/65" : "border-[#dce5d2] bg-[#fffefa]"}`}
      data-testid="cue-card"
    >
      <p className="flex items-start gap-2 text-xs font-semibold leading-relaxed text-[#4e6841]">
        <BookOpen size={13} className="mt-0.5 shrink-0" />
        {card.topic}
      </p>
      <div className="mt-2 space-y-2 text-[12px] leading-relaxed text-[#69745f]">
        {card.facts.slice(0, 2).map((fact) => (
          <p key={fact}>{fact}</p>
        ))}
      </div>
      {card.facts.length > 2 && (
        <details className="mt-2 text-[11px] text-[#81916f]">
          <summary className="cursor-pointer">
            {card.facts.length - 2} more {card.facts.length === 3 ? "fact" : "facts"}
          </summary>
          <div className="mt-2 space-y-2 leading-relaxed">
            {card.facts.slice(2).map((fact) => (
              <p key={fact}>{fact}</p>
            ))}
          </div>
        </details>
      )}
      {card.sources.length > 0 && (
        <div className="mt-3 space-y-1 border-t border-[#edf0e7] pt-2">
          {card.sources.map((source) => (
            <a
              key={source.url}
              href={source.url}
              target="_blank"
              rel="noreferrer"
              className="flex items-start justify-between gap-2 text-[10px] leading-relaxed text-[#8c9b7c] hover:text-[#4b6a37]"
            >
              {source.title || new URL(source.url).hostname}
              <ArrowUpRight size={12} className="mt-0.5 shrink-0" />
            </a>
          ))}
        </div>
      )}
    </article>
  );
}

function ThinkingDots() {
  return (
    <span aria-hidden="true" className="inline-flex items-center gap-0.5">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="monitor-dot size-1 rounded-full bg-[#8aab6a]"
          style={{ animationDelay: `${i * 160}ms` }}
        />
      ))}
    </span>
  );
}
