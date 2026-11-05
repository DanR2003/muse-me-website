// Step 3: "Earbuds in. Screen dark."
// Designed to fit 100% within the viewport height without scrolling or zooming out.
// Supports full hands-free track navigation across curated room artworks.
import { useCallback, useEffect } from "react";
import type { Hanging } from "@/lib/museum";
import { getArtworkPick } from "@/lib/room-picks";

export type EarbudsScreenProps = {
  caption: string;
  speaking: boolean;
  onPause: () => void;
  onTap: () => void;
  paused: boolean;
  onExit?: () => void;
  roomNumber?: number;
  roomName?: string;
  hangings?: Hanging[];
  activeHanging?: Hanging | null;
  onSelectHanging?: (hanging: Hanging) => void;
  onNextTrack?: () => void;
  onPrevTrack?: () => void;
  active?: boolean; // the screen is showing (it can stay mounted next to others, e.g. in tabs)
};

// 9 symmetrical waveform bars
const BAR_HEIGHTS = [14, 22, 30, 40, 50, 40, 30, 22, 14];

export function EarbudsScreen({
  caption,
  speaking,
  onPause,
  onTap,
  paused,
  onExit,
  roomNumber = 3,
  roomName = "GOLDEN AGE",
  hangings = [],
  activeHanging = null,
  onSelectHanging,
  onNextTrack,
  onPrevTrack,
  active = true,
}: EarbudsScreenProps) {
  // Dark navy browser bar while the screen is showing
  useEffect(() => {
    if (!active) return;
    const meta =
      document.querySelector<HTMLMetaElement>('meta[name="theme-color"]') ??
      (() => {
        const m = document.createElement("meta");
        m.name = "theme-color";
        document.head.appendChild(m);
        return m;
      })();
    const prev = meta.content;
    meta.content = "#121626";
    return () => {
      meta.content = prev;
    };
  }, [active]);

  const handleTap = useCallback(() => {
    onTap();
  }, [onTap]);

  // Determine current active pick index (-1 for room intro, 0, 1, 2 for artworks)
  const activeIndex = activeHanging
    ? hangings.findIndex((h) => h.art.id === activeHanging.art.id)
    : -1;

  const currentPick = activeHanging ? getArtworkPick(activeHanging.art.id) : null;

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={paused ? "Resume guide" : "Pause guide"}
      onClick={handleTap}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onTap();
        }
      }}
      className="flex h-full select-none flex-col justify-between overflow-hidden bg-[#121626] text-white"
      style={{ touchAction: "manipulation" }}
    >
      {/* ── Top Bar ── */}
      <div className="flex w-full items-center justify-between px-5 pt-3">
        <div className="flex items-center gap-2">
          <span className="size-2 rounded-full bg-[#8f9df0] animate-pulse" />
          <span className="text-[11px] font-bold uppercase tracking-widest text-white/50">
            {activeIndex >= 0
              ? `Work ${activeIndex + 1} of ${hangings.length || 3} · Room ${roomNumber}`
              : `Room ${roomNumber} · ${roomName}`}
          </span>
        </div>

        {onExit && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onExit();
            }}
            className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white/80 backdrop-blur-md transition hover:bg-white/20 active:scale-95"
          >
            ✕ Exit
          </button>
        )}
      </div>

      {/* ── Center Content: Artwork Title, Waveform, Caption, Controls ── */}
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-1">
        {/* Active Title Banner */}
        <div className="mb-3 text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#8f9df0]">
            {activeHanging ? currentPick?.label || "Selected Artwork" : "Room Introduction"}
          </p>
          {activeHanging && (
            <h3 className="mt-0.5 max-w-xs truncate text-sm font-bold text-white/90">
              {activeHanging.art.title}
            </h3>
          )}
        </div>

        {/* 9-bar Periwinkle Waveform */}
        <div
          className="flex h-12 items-center justify-center gap-1 sm:h-14 sm:gap-1.5"
          aria-hidden="true"
        >
          {BAR_HEIGHTS.map((baseHeight, i) => (
            <span
              key={i}
              className="w-1 rounded-full bg-[#8f9df0] transition-all sm:w-1.5"
              style={{
                height: `${baseHeight}px`,
                animation:
                  speaking && !paused
                    ? `earbuds-dance 1s ease-in-out ${(i * 0.11).toFixed(2)}s infinite alternate`
                    : "none",
                transformOrigin: "center",
                opacity: paused ? 0.35 : 1,
              }}
            />
          ))}
        </div>

        {/* Spoken Caption */}
        <p className="mt-4 max-w-xs text-center text-sm font-normal leading-relaxed text-white sm:mt-5 sm:text-base line-clamp-3">
          {caption || "Talking about the small one on your left."}
        </p>

        {/* ── Audio Playback & Track Controls ── */}
        <div className="mt-5 flex items-center justify-center gap-5 sm:mt-6">
          {/* Previous Track Button */}
          {onPrevTrack && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onPrevTrack();
              }}
              disabled={activeIndex < 0}
              aria-label="Previous artwork"
              title="Previous artwork"
              className="grid size-10 place-items-center rounded-full border border-white/20 bg-white/5 text-white/80 transition hover:bg-white/15 active:scale-95 disabled:opacity-30 disabled:pointer-events-none"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                <path d="M6 6h2v12H6zm3.5 6 8.5 6V6z" />
              </svg>
            </button>
          )}

          {/* Central Play/Pause Button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPause();
            }}
            aria-label={paused ? "Resume" : "Pause"}
            className="grid size-14 place-items-center rounded-full border-2 border-white bg-transparent text-white transition hover:scale-105 active:scale-95 sm:size-16"
          >
            {paused ? (
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="currentColor"
                className="translate-x-0.5"
              >
                <path d="M8 5.14v13.72a1 1 0 0 0 1.5.86l11.04-6.86a1 1 0 0 0 0-1.72L9.5 4.28a1 1 0 0 0-1.5.86Z" />
              </svg>
            ) : (
              <div className="flex gap-1.5">
                <span className="h-4.5 w-1 rounded-xs bg-white" />
                <span className="h-4.5 w-1 rounded-xs bg-white" />
              </div>
            )}
          </button>

          {/* Next Track Button */}
          {onNextTrack && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onNextTrack();
              }}
              aria-label="Next artwork"
              title="Next artwork"
              className="grid size-10 place-items-center rounded-full border border-white/20 bg-white/5 text-white/80 transition hover:bg-white/15 active:scale-95"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" />
              </svg>
            </button>
          )}
        </div>

        {/* ── Walk to Next Shortcut Action ── */}
        {onNextTrack && (
          <div className="mt-4">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onNextTrack();
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#8f9df0]/40 bg-[#8f9df0]/15 px-4 py-1.5 text-xs font-semibold text-[#8f9df0] backdrop-blur-md transition hover:bg-[#8f9df0]/25 active:scale-95"
            >
              <span>🚶</span>
              <span>
                {activeIndex < 0
                  ? "Start on your left →"
                  : activeIndex < hangings.length - 1
                    ? "Walk to next artwork →"
                    : "Finish room tour →"}
              </span>
            </button>
          </div>
        )}

        {/* ── Direct Artwork Location Chips ── */}
        {hangings.length > 0 && onSelectHanging && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
            {hangings.map((h, i) => {
              const isCurrent = activeHanging?.art.id === h.art.id;
              const labels = ["1. Left", "2. Far wall", "3. Door"];
              return (
                <button
                  key={h.art.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectHanging(h);
                  }}
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                    isCurrent
                      ? "bg-[#8f9df0] text-[#121626] shadow-xs"
                      : "bg-white/10 text-white/70 hover:bg-white/20"
                  }`}
                >
                  {labels[i] || `Work ${i + 1}`}
                </button>
              );
            })}
          </div>
        )}

        {/* Hands-free note */}
        <p className="mt-3 text-center text-[11px] font-normal text-[#858b9f]">
          You do not need to look at this.
        </p>
      </div>

      {/* ── Bottom Action: Take Phone Out ── */}
      <div className="flex flex-col items-center gap-2 pb-[max(1rem,env(safe-area-inset-bottom))] px-5">
        {onExit && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onExit();
            }}
            className="flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-5 py-2.5 text-xs font-semibold text-white/90 backdrop-blur-md transition hover:bg-white/20 active:scale-95"
          >
            <span>📱</span>
            <span>Take phone out (show screen)</span>
          </button>
        )}
      </div>

      {/* Waveform Keyframe */}
      <style>{`
        @keyframes earbuds-dance {
          0% { transform: scaleY(0.35); }
          100% { transform: scaleY(1.15); }
        }
      `}</style>
    </div>
  );
}
