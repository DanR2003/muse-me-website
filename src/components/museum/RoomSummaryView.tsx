// "Next room. Enjoy it." — room transition / summary view.
// Shows what was heard in the current room, a note that nothing will repeat,
// and gives the option to pause or continue walking.

import type { Hanging } from "@/lib/museum";

export type RoomSummaryViewProps = {
  currentRoomNumber?: number;
  nextRoomNumber?: number;
  nextRoomName?: string;
  heardHangings: Hanging[];
  onPause: () => void;
  onContinue: () => void;
};

export function RoomSummaryView({
  currentRoomNumber = 3,
  nextRoomNumber = 4,
  nextRoomName = "IMPRESSIONISM",
  heardHangings,
  onPause,
  onContinue,
}: RoomSummaryViewProps) {
  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-[#1a1a2e] text-white">
      {/* ── Top Bar ── */}
      <header className="settle flex items-center px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-4">
        <div className="flex items-center gap-2">
          <span className="text-white/60" aria-hidden="true">
            ◇
          </span>
          <span className="eyebrow text-white/70">
            Room {nextRoomNumber} · {nextRoomName}
          </span>
        </div>
      </header>

      {/* ── Content ── */}
      <div className="flex flex-1 flex-col px-5 pb-8">
        <div className="settle mt-6">
          <h1 className="font-display text-3xl font-bold leading-tight text-white">
            {heardHangings.length} heard in Room {currentRoomNumber}.
          </h1>
          <p className="mt-4 text-base leading-relaxed text-white/70">
            Walk on. I will start again when you are properly in the next room, and I will not repeat
            myself.
          </p>
        </div>

        {/* Heard items checklist */}
        <div className="settle mt-8 flex flex-col gap-3" style={{ animationDelay: "0.1s" }}>
          {heardHangings.map((h) => (
            <div
              key={h.art.id}
              className="flex items-center gap-3.5 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3"
            >
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-emerald-500/20 text-emerald-400">
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M20 6 9 17l-5-5" />
                </svg>
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-white/90">{h.art.title}</p>
                <p className="text-xs text-white/45">{h.art.artist}</p>
              </div>
            </div>
          ))}
        </div>

        {/* ── Footer Actions ── */}
        <div className="mt-auto flex flex-col gap-3 pt-8">
          <button
            type="button"
            onClick={onContinue}
            className="h-12 w-full rounded-full bg-white text-sm font-semibold text-[#1a1a2e] transition hover:bg-white/90 active:scale-[0.98]"
          >
            Walk into Room {nextRoomNumber}
          </button>
          <button
            type="button"
            onClick={onPause}
            className="h-12 w-full rounded-full border border-white/20 bg-transparent text-sm font-semibold text-white transition hover:bg-white/10 active:scale-[0.98]"
          >
            Pause for now
          </button>
        </div>
      </div>
    </div>
  );
}
