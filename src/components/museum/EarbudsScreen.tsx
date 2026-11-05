// "Earbuds in. Screen dark." The tour's pocket screen: what the guide is saying, about which work.
// Fits the screen without scrolling. Tapping anywhere (or the pause button) stops the guide; the
// visitor leaves it by swiping to another tab.
import { useEffect } from "react";
import type { Hanging } from "@/lib/museum";
import { getArtworkPick } from "@/lib/room-picks";

export type EarbudsScreenProps = {
  caption: string;
  speaking: boolean;
  onStop: () => void;
  roomNumber: number;
  roomName: string;
  hangings: Hanging[];
  activeHanging: Hanging | null; // the work the visitor is standing at
  active?: boolean; // the screen is showing (it stays mounted next to the other tabs)
};

// 9 symmetrical waveform bars
const BAR_HEIGHTS = [14, 22, 30, 40, 50, 40, 30, 22, 14];

export function EarbudsScreen({
  caption,
  speaking,
  onStop,
  roomNumber,
  roomName,
  hangings,
  activeHanging,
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

  const activeIndex = activeHanging
    ? hangings.findIndex((h) => h.art.id === activeHanging.art.id)
    : -1;
  const currentPick = activeHanging ? getArtworkPick(activeHanging.art.id) : null;

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="Stop the guide"
      onClick={onStop}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onStop();
        }
      }}
      className="flex h-full select-none flex-col justify-between overflow-hidden bg-[#121626] text-white"
      style={{ touchAction: "manipulation" }}
    >
      {/* ── Top Bar ── */}
      <div className="flex w-full items-center gap-2 px-5 pt-3">
        <span className="size-2 rounded-full bg-[#8f9df0] animate-pulse" />
        <span className="text-[11px] font-bold uppercase tracking-widest text-white/50">
          {activeIndex >= 0
            ? `Work ${activeIndex + 1} of ${hangings.length} · Room ${roomNumber}`
            : `Room ${roomNumber} · ${roomName}`}
        </span>
      </div>

      {/* ── Center Content: Artwork Title, Waveform, Caption, Stop ── */}
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-1">
        <div className="mb-3 text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#8f9df0]">
            {currentPick ? currentPick.label : "Room Introduction"}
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
                animation: speaking
                  ? `earbuds-dance 1s ease-in-out ${(i * 0.11).toFixed(2)}s infinite alternate`
                  : "none",
                transformOrigin: "center",
              }}
            />
          ))}
        </div>

        {/* Spoken Caption */}
        <p className="mt-4 max-w-xs text-center text-sm font-normal leading-relaxed text-white sm:mt-5 sm:text-base line-clamp-3">
          {caption}
        </p>

        {/* Stop button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onStop();
          }}
          aria-label="Stop the guide"
          className="mt-5 grid size-14 place-items-center rounded-full border-2 border-white bg-transparent text-white transition hover:scale-105 active:scale-95 sm:mt-6 sm:size-16"
        >
          <div className="flex gap-1.5">
            <span className="h-4.5 w-1 rounded-xs bg-white" />
            <span className="h-4.5 w-1 rounded-xs bg-white" />
          </div>
        </button>

        <p className="mt-3 text-center text-[11px] font-normal text-[#858b9f]">
          You do not need to look at this.
        </p>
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
