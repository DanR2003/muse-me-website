// The "Walk in. It starts, and it picks." view: shown when a visitor enters a room.
// Displays the room header, the guide's current speech, and a curated list of artwork
// picks the visitor can tap to start a conversation about that work.

import type { Artwork } from "@/lib/artworks";
import type { Hanging } from "@/lib/museum";

type RoomEntryViewProps = {
  roomName: string;
  hangings: Hanging[];
  caption: string;
  speaking: boolean;
  onSelectArtwork: (hanging: Hanging) => void;
  onWrongRoom?: () => void;
  pickedDescriptions?: Map<string, string>;
};

/** Animated audio bars reusing the `wave-bar` utility. */
function AudioBars() {
  return (
    <span className="flex h-3.5 items-center gap-[2.5px]" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => (
        <span
          key={i}
          className="wave-bar h-full w-[2.5px] rounded-full bg-white/80"
          style={{ animationDelay: `${i * 0.12}s` }}
        />
      ))}
    </span>
  );
}

/** A single artwork card in the "Picked for you" list. */
function ArtworkCard({
  hanging,
  hook,
  index,
  onSelect,
}: {
  hanging: Hanging;
  hook: string;
  index: number;
  onSelect: () => void;
}) {
  const { art } = hanging;

  return (
    <button
      type="button"
      onClick={onSelect}
      className="settle flex items-center gap-4 rounded-2xl border border-white/[0.08] bg-white/[0.04] p-3 text-left transition-colors duration-200 hover:bg-white/[0.08] active:scale-[0.98]"
      style={{ animationDelay: `${0.15 + index * 0.08}s` }}
    >
      {/* Thumbnail */}
      <img
        src={art.image}
        alt={art.title}
        className="size-16 shrink-0 rounded-lg object-cover"
      />

      {/* Text */}
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold leading-snug text-white">
          {art.title}
        </p>
        <p className="mt-0.5 line-clamp-2 text-sm leading-snug text-white/50">
          {hook}
        </p>
      </div>

      {/* Chevron */}
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="shrink-0 text-white/25"
        aria-hidden="true"
      >
        <path d="M9 6l6 6-6 6" />
      </svg>
    </button>
  );
}

export function RoomEntryView({
  roomName,
  hangings,
  caption,
  speaking,
  onSelectArtwork,
  onWrongRoom,
  pickedDescriptions,
}: RoomEntryViewProps) {
  return (
    <div className="fixed inset-0 flex flex-col overflow-y-auto bg-[#1a1a2e] text-white">
      {/* ─── Room header ─── */}
      <header className="settle flex items-center justify-between px-5 pt-[max(1.25rem,env(safe-area-inset-top))]">
        <div className="flex items-center gap-2">
          <span className="text-white/60" aria-hidden="true">
            ◇
          </span>
          <span className="eyebrow text-white/70">{roomName}</span>
        </div>
        {onWrongRoom && (
          <button
            type="button"
            onClick={onWrongRoom}
            className="rounded-full px-3 py-1.5 text-xs font-medium text-white/40 transition hover:bg-white/5 hover:text-white/60"
          >
            Wrong room?
          </button>
        )}
      </header>

      {/* ─── Content ─── */}
      <div className="flex flex-1 flex-col px-5 pb-[max(2rem,env(safe-area-inset-bottom))]">
        {/* ─── Talking now ─── */}
        <section className="settle mt-8" style={{ animationDelay: "0.05s" }}>
          <div className="flex items-center gap-2.5">
            {speaking && <AudioBars />}
            <span className="eyebrow text-white/50">
              {speaking ? "Talking now" : "Guide"}
            </span>
          </div>

          <div className="mt-3 rounded-2xl border border-white/[0.06] bg-white/[0.03] px-4 py-3.5">
            <p className="font-display text-lg leading-relaxed text-white/85">
              {caption || "…"}
            </p>
          </div>
        </section>

        {/* ─── Picked for you ─── */}
        <section className="mt-8">
          <div className="settle" style={{ animationDelay: "0.1s" }}>
            <span className="eyebrow text-white/50">Picked for you</span>
            <p className="mt-1 text-[13px] leading-snug text-white/30">
              From your answers, and what you have asked so far
            </p>
          </div>

          <div className="mt-4 flex flex-col gap-3">
            {hangings.map((hanging, i) => {
              const hook =
                pickedDescriptions?.get(hanging.art.id) ??
                fallbackHook(hanging.art);

              return (
                <ArtworkCard
                  key={hanging.art.id}
                  hanging={hanging}
                  hook={hook}
                  index={i}
                  onSelect={() => onSelectArtwork(hanging)}
                />
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}

/** Fallback description when the AI hasn't provided a hook for this artwork. */
function fallbackHook(art: Artwork): string {
  return `${art.artist}, ${art.year}`;
}
