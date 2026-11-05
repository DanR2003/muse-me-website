// Step 6: Room Summary / Gallery Transition
// Natural, clear, museum-friendly copy.
import type { Hanging } from "@/lib/museum";

export type RoomSummaryViewProps = {
  currentRoomNumber?: number;
  nextRoomNumber?: number;
  nextRoomName?: string;
  heardHangings: Hanging[];
  onPause: () => void;
  onContinue: () => void;
  pickedDescriptions?: Map<string, { label: string; hook: string }>;
};

export function RoomSummaryView({
  currentRoomNumber = 3,
  nextRoomNumber = 4,
  nextRoomName = "FRENCH IMPRESSIONISM",
  heardHangings,
  onPause,
  onContinue,
  pickedDescriptions,
}: RoomSummaryViewProps) {
  return (
    <div className="fixed inset-0 flex flex-col bg-white text-gray-900 select-none overflow-y-auto">
      <div className="mx-auto flex min-h-full w-full max-w-md flex-col justify-between px-6 pt-[max(1.75rem,env(safe-area-inset-top))] pb-[max(1.75rem,env(safe-area-inset-bottom))]">
        <div className="settle space-y-6">
          {/* Top Header */}
          <header className="flex items-center gap-2 pt-1">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#1e295d"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="shrink-0"
              aria-hidden="true"
            >
              <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
              <circle cx="12" cy="10" r="3" />
            </svg>
            <p className="text-xs font-bold uppercase tracking-wider text-[#1e295d]">
              GALLERY PROGRESS · ROOM {currentRoomNumber}
            </p>
          </header>

          {/* Progress Card */}
          <section className="rounded-2xl bg-[#f4f2ec] p-6 shadow-xs">
            <span className="inline-block rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
              Gallery Completed
            </span>
            <h1 className="mt-3 text-2xl font-extrabold text-gray-950 leading-tight">
              Ready for Room {nextRoomNumber}?
            </h1>
            <p className="mt-3 text-base font-normal leading-relaxed text-gray-800">
              You've explored all featured artworks in Room {currentRoomNumber}. Walk through the
              archway into <strong className="font-semibold text-gray-950">{nextRoomName}</strong>{" "}
              when you're ready — your guide will introduce the new collection automatically.
            </p>
          </section>

          {/* Checklist */}
          <section className="space-y-3.5 pt-2">
            <p className="text-xs font-bold uppercase tracking-wider text-gray-500">
              Artworks explored:
            </p>

            <div className="flex flex-col gap-3">
              {heardHangings.map((h) => {
                const pick = pickedDescriptions?.get(h.art.id);
                const title = h.art.title;
                const artist = h.art.artist;

                return (
                  <div
                    key={h.art.id}
                    className="flex items-center gap-3.5 rounded-2xl border border-gray-100 bg-gray-50/60 p-3.5"
                  >
                    {/* Dark Navy Checked Circle */}
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#1e295d] text-white shadow-xs">
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                    </span>

                    {/* Text */}
                    <div className="min-w-0 flex-1">
                      <p className="text-base font-bold text-gray-950 leading-snug truncate">
                        {title}
                      </p>
                      <p className="text-xs text-gray-500 truncate">{artist}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Bottom Actions */}
        <div className="settle flex flex-col gap-3 pt-8 pb-1">
          <button
            type="button"
            onClick={onContinue}
            className="w-full rounded-full bg-[#1e295d] py-4 text-center text-base font-semibold text-white shadow-sm hover:bg-[#151c42] active:scale-[0.98] transition"
          >
            Enter Room {nextRoomNumber}: {nextRoomName}
          </button>

          <button
            type="button"
            onClick={onPause}
            className="w-full rounded-full border-2 border-gray-200 py-3.5 text-center text-base font-semibold text-gray-700 hover:border-gray-300 hover:bg-gray-50 active:scale-[0.98] transition"
          >
            Take a Break (Screen Dark)
          </button>
        </div>
      </div>
    </div>
  );
}
