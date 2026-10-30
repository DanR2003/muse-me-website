import type { RealtimeStatus } from "@/lib/realtime-status";

type Props = {
  status: RealtimeStatus;
  voiceEnabled: boolean;
  caption: string;
  error: string;
  connectionDetail: string;
  micOn: boolean;
  researching: boolean;
  researchError: string;
  onEnable: () => void;
  onDisable: () => void;
};

export function RealtimeControls({
  status,
  voiceEnabled,
  caption,
  error,
  connectionDetail,
  micOn,
  researching,
  researchError,
  onEnable,
  onDisable,
}: Props) {
  const connecting = status === "connecting";
  const connected = status === "connected";
  return (
    <div
      className="pointer-events-auto mx-auto mb-3 w-full max-w-xl px-3"
      data-testid="realtime-controls"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-black/70 px-4 py-3 text-white ring-1 ring-white/20 backdrop-blur-md">
        <div className="min-w-0 flex-1 text-sm" role="status" aria-live="polite">
          <p className="flex items-center gap-2 font-semibold">
            <span
              aria-hidden="true"
              className={`size-2 shrink-0 rounded-full ${connected && researching ? "animate-pulse bg-amber-300" : connected ? "bg-emerald-400" : connecting ? "animate-pulse bg-amber-300" : "bg-white/40"}`}
            />
            {connected
              ? researching
                ? "Checking museum sources…"
                : "Realtime connected"
              : connecting
                ? "Connecting to Realtime…"
                : "Voice off"}
          </p>
          <p className="mt-1 text-xs text-white/70">
            {connected
              ? researching
                ? "One moment, I’m researching your question."
                : micOn
                  ? "Microphone is on. Speak or interrupt the guide with a question."
                  : "Microphone is muted. Use the microphone button below to unmute."
              : connecting
                ? connectionDetail || "Allow microphone access if your browser asks."
                : "Microphone disconnected. Voice stays off until you enable it."}
          </p>
        </div>
        <button
          type="button"
          onClick={voiceEnabled || connected || connecting ? onDisable : onEnable}
          className={`shrink-0 rounded-full px-4 py-2.5 text-sm font-semibold transition ${connected || connecting ? "bg-white/15 hover:bg-white/25" : "bg-white text-black hover:bg-white/90"}`}
        >
          {connected
            ? "Turn voice off"
            : connecting
              ? "Cancel"
              : status === "error"
                ? "Try again"
                : "Enable voice"}
        </button>
      </div>
      {!voiceEnabled && caption && (
        <p
          role="log"
          aria-live="polite"
          className="mt-3 max-h-40 overflow-y-auto rounded-xl bg-black/75 px-4 py-3 text-sm leading-relaxed text-white"
        >
          {caption}
        </p>
      )}
      <div className="mt-2 flex items-start justify-between gap-3 px-2 text-xs text-white/80">
        <span role="status">{!researching && researchError}</span>
        <a
          href="/monitor"
          target="_blank"
          rel="noreferrer"
          className="shrink-0 underline underline-offset-4"
        >
          AI monitor ↗
        </a>
      </div>
      {status === "error" && error && (
        <p
          role="alert"
          className="mt-2 rounded-xl bg-black/85 px-4 py-3 text-sm text-amber-100 ring-1 ring-amber-300/30"
        >
          {error}
        </p>
      )}
    </div>
  );
}
