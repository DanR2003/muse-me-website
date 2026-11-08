// "Walk in. It starts, and it picks." The room's overview: what the guide is saying, and the works
// of the room, styled in the cohesive warm museum palette.
import type { Hanging } from "@/lib/museum";

type RoomEntryViewProps = {
  roomNumber: number;
  roomName: string;
  hangings: Hanging[];
  caption: string;
  speaking: boolean;
  onSelectArtwork: (hanging: Hanging) => void;
  onPocketMode?: () => void;
  pickedDescriptions?: Map<string, { label: string; hook: string }>;
};

export function RoomEntryView({
  roomNumber,
  roomName,
  hangings,
  caption,
  speaking,
  onSelectArtwork,
  onPocketMode,
  pickedDescriptions,
}: RoomEntryViewProps) {
  return (
    <div className="flex min-h-full flex-col bg-background text-foreground select-none">
      <div className="mx-auto flex min-h-full w-full max-w-md flex-col justify-between px-6 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="settle space-y-5">
          {/* ── Top Header ── */}
          <header className="flex items-start pt-1">
            <div className="flex items-start gap-2">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="mt-0.5 shrink-0 text-primary"
                aria-hidden="true"
              >
                <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                <circle cx="12" cy="10" r="3" />
              </svg>

              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-primary">
                  ROOM {roomNumber} ·
                </p>
                <h1 className="font-display text-2xl font-semibold uppercase tracking-wide text-foreground leading-tight mt-0.5">
                  {roomName}
                </h1>
              </div>
            </div>
          </header>

          {/* ── TALKING NOW Card ── */}
          <section className="rounded-2xl bg-card border border-border p-5 shadow-xs">
            <div className="flex items-center gap-2">
              {/* Mini Waveform in warm terracotta */}
              <div className="flex h-3.5 items-center gap-1" aria-hidden="true">
                {[12, 16, 20, 14, 10].map((h, i) => (
                  <span
                    key={i}
                    className="w-[2.5px] rounded-full bg-primary transition-all"
                    style={{
                      height: `${h}px`,
                      animation: speaking
                        ? `wave 1s ease-in-out ${(i * 0.12).toFixed(2)}s infinite alternate`
                        : "none",
                    }}
                  />
                ))}
              </div>
              <span className="text-xs font-bold uppercase tracking-widest text-primary">
                NOW SPEAKING
              </span>
            </div>

            <p className="mt-3 text-[17px] font-medium leading-relaxed text-foreground">
              {caption || "Walk up to any painting and your guide will introduce it."}
            </p>
          </section>

          {/* ── Return to Hands-Free Dark Mode ── */}
          {onPocketMode && (
            <button
              type="button"
              onClick={onPocketMode}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-border bg-card/80 py-3 px-4 text-xs font-semibold text-foreground hover:border-primary/50 hover:bg-muted transition active:scale-[0.98]"
            >
              <span>🎧</span>
              <span>Back to Hands-Free Mode (Dark screen)</span>
            </button>
          )}

          {/* ── IN THIS ROOM Section ── */}
          <section className="space-y-3 pt-1">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                IN THIS ROOM
              </h2>
              <p className="text-xs text-muted-foreground font-normal mt-0.5">
                Stop in front of one and your guide starts automatically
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
                        ? "border-2 border-primary/60 bg-card shadow-xs hover:border-primary"
                        : "border border-border bg-card hover:border-primary/50"
                    } active:scale-[0.99]`}
                  >
                    {/* Thumbnail */}
                    <img
                      src={hanging.art.image}
                      alt={hanging.art.title}
                      className="size-16 shrink-0 rounded-xl object-cover bg-muted border border-border"
                    />

                    {/* Content */}
                    <div className="min-w-0 flex-1">
                      <p className="font-display text-base font-semibold text-foreground leading-tight">
                        {title}
                      </p>
                      <p className="mt-1 text-sm font-normal text-muted-foreground leading-snug line-clamp-2">
                        {hook}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        <div className="pb-1 pt-6" />
      </div>
    </div>
  );
}
