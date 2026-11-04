// Step 4: "Walk in. It starts, and it picks."
// Exactly matching Sheet 2, Phone 4.
import type { Hanging } from "@/lib/museum";

type RoomEntryViewProps = {
  roomNumber?: number;
  roomName: string;
  hangings: Hanging[];
  caption: string;
  speaking: boolean;
  onSelectArtwork: (hanging: Hanging) => void;
  onWrongRoom?: () => void;
  onSeeAllWorks?: () => void;
  onPocketMode?: () => void;
  pickedDescriptions?: Map<string, { label: string; hook: string }>;
};

export function RoomEntryView({
  roomNumber = 3,
  roomName = "GOLDEN AGE",
  hangings,
  caption,
  speaking,
  onSelectArtwork,
  onWrongRoom,
  onSeeAllWorks,
  onPocketMode,
  pickedDescriptions,
}: RoomEntryViewProps) {
  return (
    <div className="fixed inset-0 flex flex-col bg-white text-gray-900 select-none overflow-y-auto">
      <div className="mx-auto flex min-h-full w-full max-w-md flex-col justify-between px-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="settle space-y-5">
          {/* ── Top Header ── */}
          <header className="flex items-start justify-between pt-1">
            <div className="flex items-start gap-2">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#1e295d"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="mt-0.5 shrink-0"
                aria-hidden="true"
              >
                <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                <circle cx="12" cy="10" r="3" />
              </svg>

              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#1e295d]">
                  ROOM {roomNumber} ·
                </p>
                <h1 className="text-lg font-extrabold uppercase tracking-wide text-[#1e295d] leading-none mt-0.5">
                  {roomName}
                </h1>
              </div>
            </div>

            {onWrongRoom && (
              <button
                type="button"
                onClick={onWrongRoom}
                className="rounded-2xl border-2 border-gray-200 px-4 py-2 text-xs font-semibold text-gray-700 hover:border-gray-300 hover:bg-gray-50 active:scale-95 transition"
              >
                Wrong room?
              </button>
            )}
          </header>

          {/* ── TALKING NOW Card ── */}
          <section className="rounded-2xl bg-[#1e295d] p-5 text-white shadow-sm">
            <div className="flex items-center gap-2">
              {/* Mini Waveform */}
              <div className="flex h-3.5 items-center gap-1" aria-hidden="true">
                {[12, 16, 20, 14, 10].map((h, i) => (
                  <span
                    key={i}
                    className="w-[2.5px] rounded-full bg-white transition-all"
                    style={{
                      height: `${h}px`,
                      animation: speaking
                        ? `wave 1s ease-in-out ${(i * 0.12).toFixed(2)}s infinite alternate`
                        : "none",
                    }}
                  />
                ))}
              </div>
              <span className="text-xs font-bold uppercase tracking-widest text-white/90">
                TALKING NOW
              </span>
            </div>

            <p className="mt-3 text-[17px] font-medium leading-snug text-white">
              {caption ||
                "Twenty-six works in here. Three are worth your time. Start on your left."}
            </p>
          </section>

          {/* ── Natural Pocket Mode Prompt ── */}
          {onPocketMode && (
            <button
              type="button"
              onClick={onPocketMode}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-gray-200 bg-gray-50/80 py-3 px-4 text-xs font-semibold text-gray-700 hover:border-gray-300 hover:bg-gray-100 transition active:scale-[0.98]"
            >
              <span>🎧</span>
              <span>Earbuds in? Turn screen dark (pocket mode)</span>
            </button>
          )}

          {/* ── PICKED FOR YOU Section ── */}
          <section className="space-y-3 pt-1">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-gray-800">
                PICKED FOR YOU
              </h2>
              <p className="text-xs text-gray-500 font-normal mt-0.5">
                from your answers, and what you have asked so far
              </p>
            </div>

            {/* 3 Artwork Cards */}
            <div className="flex flex-col gap-3">
              {hangings.map((hanging, idx) => {
                const isFirst = idx === 0;
                const pick = pickedDescriptions?.get(hanging.art.id);
                const title = pick?.label ?? hanging.art.title;
                const hook = pick?.hook ?? `${hanging.art.artist}, ${hanging.art.year}`;

                return (
                  <button
                    key={hanging.art.id}
                    type="button"
                    onClick={() => onSelectArtwork(hanging)}
                    className={`flex items-center gap-4 rounded-2xl p-4 text-left transition-all ${
                      isFirst
                        ? "border-2 border-[#1e295d] bg-white shadow-sm hover:border-[#1e295d]/80"
                        : "border-2 border-gray-200 bg-white hover:border-gray-300"
                    } active:scale-[0.99]`}
                  >
                    {/* Thumbnail */}
                    <img
                      src={hanging.art.image}
                      alt={hanging.art.title}
                      className="size-16 shrink-0 rounded-xl object-cover bg-gray-100"
                    />

                    {/* Content */}
                    <div className="min-w-0 flex-1">
                      <p className="text-base font-bold text-gray-950 leading-tight">
                        {title}
                      </p>
                      <p className="mt-1 text-sm font-normal text-gray-600 leading-snug line-clamp-2">
                        {hook}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* See all 26 works */}
            {onSeeAllWorks && (
              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={onSeeAllWorks}
                  className="text-sm font-semibold text-[#1e295d] hover:underline"
                >
                  See all 26 works
                </button>
              </div>
            )}
          </section>
        </div>

        <div className="pb-1 pt-6" />
      </div>
    </div>
  );
}
