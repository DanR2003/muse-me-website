// "Earbuds in. Screen dark." The tour's default hands-free pocket screen.
// Minimalist, warm gallery dark aesthetic designed to not look at the phone.
// Displays the active artwork, waveform, spoken caption, a list of paintings to view in this room,
// and an explicit button to switch into the interactive light mode with text.
import { useEffect, useState } from "react";
import type { Hanging } from "@/lib/museum";

export type EarbudsScreenProps = {
  caption: string;
  speaking: boolean;
  onStop: () => void;
  roomNumber: number;
  roomName: string;
  hangings: Hanging[];
  activeHanging: Hanging | null; // the work the visitor is standing at
  active?: boolean; // the screen is showing (it stays mounted next to the other tabs)
  onViewLightMode?: () => void; // Explicit action to view light mode
  onSelectArtwork?: (hanging: Hanging) => void;
};

// 9 symmetrical waveform bars
const BAR_HEIGHTS = [14, 22, 32, 44, 52, 44, 32, 22, 14];

export function EarbudsScreen({
  caption,
  speaking,
  onStop,
  roomNumber,
  roomName,
  hangings,
  activeHanging,
  active = true,
  onViewLightMode,
  onSelectArtwork,
}: EarbudsScreenProps) {
  const [showPaintingsList, setShowPaintingsList] = useState(false);

  // Warm dark gallery browser theme color while active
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
    meta.content = "#1d1916";
    return () => {
      meta.content = prev;
    };
  }, [active]);

  const activeIndex = activeHanging
    ? hangings.findIndex((h) => h.art.id === activeHanging.art.id)
    : -1;

  return (
    <div
      className="flex h-full select-none flex-col justify-between overflow-y-auto overscroll-y-contain bg-[#1d1916] text-[#f5f2eb]"
      style={{ touchAction: "manipulation" }}
    >
      {/* ── Top Bar with Light Mode Switch ── */}
      <div className="flex shrink-0 items-center justify-between px-5 pt-3">
        <div className="flex items-center gap-2">
          <span className="size-2 rounded-full bg-[#e27d52] animate-pulse" />
          <span className="text-[11px] font-bold uppercase tracking-widest text-[#a89f91]">
            {activeIndex >= 0
              ? `Work ${activeIndex + 1} of ${hangings.length} · Room ${roomNumber}`
              : `Room ${roomNumber} · ${roomName}`}
          </span>
        </div>

        {/* Click somewhere to see the light mode */}
        {onViewLightMode && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onViewLightMode();
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium text-white transition hover:bg-white/20 active:scale-95"
          >
            <span>💡</span>
            <span>View text (Light mode)</span>
          </button>
        )}
      </div>

      {/* ── Center Content: Hands-Free Focus ── */}
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-6 py-4">
        <div className="mb-3 text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#e27d52]">
            {activeHanging
              ? `${activeHanging.art.artist} · ${activeHanging.art.year}`
              : "Hands-Free Walking Mode"}
          </p>
          {activeHanging ? (
            <h3 className="mt-1 max-w-xs font-display text-xl font-semibold text-[#f5f2eb] truncate">
              {activeHanging.art.title}
            </h3>
          ) : (
            <h3 className="mt-1 font-display text-lg font-medium text-[#f5f2eb]/90">
              Walk towards any artwork
            </h3>
          )}
        </div>

        {/* 9-bar Warm Terracotta Waveform */}
        <div
          className="flex h-14 items-center justify-center gap-1 sm:h-16 sm:gap-1.5"
          aria-hidden="true"
        >
          {BAR_HEIGHTS.map((baseHeight, i) => (
            <span
              key={i}
              className="w-1 rounded-full bg-[#e27d52] transition-all sm:w-1.5"
              style={{
                height: `${baseHeight}px`,
                animation: speaking
                  ? `earbuds-dance 1.1s ease-in-out ${(i * 0.11).toFixed(2)}s infinite alternate`
                  : "none",
                transformOrigin: "center",
              }}
            />
          ))}
        </div>

        {/* Spoken Caption */}
        <p className="mt-4 max-w-sm text-center text-sm font-normal leading-relaxed text-[#f5f2eb]/90 sm:text-base line-clamp-3">
          {caption || "Your guide speaks automatically when you stop in front of an artwork."}
        </p>

        {/* Pause/Hush Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onStop();
          }}
          aria-label={speaking ? "Pause guide" : "Guide ready"}
          className="mt-5 grid size-14 place-items-center rounded-full border-2 border-white/60 bg-white/5 text-white transition hover:scale-105 hover:border-white active:scale-95"
        >
          <div className="flex gap-1.5">
            <span className="h-4.5 w-1 rounded-xs bg-white" />
            <span className="h-4.5 w-1 rounded-xs bg-white" />
          </div>
        </button>

        {/* Hands-free reminder ("Design more to not look at phone") */}
        <div className="mt-4 text-center">
          <p className="text-[12px] font-medium text-[#c4bbb0]">🎧 Phone in pocket · Hands-free</p>
          <p className="text-[11px] text-[#8e8579] mt-0.5">
            You do not need to look at your phone. Just walk and listen.
          </p>
        </div>
      </div>

      {/* ── Lower Section: List of Paintings to View ── */}
      <div className="shrink-0 border-t border-white/10 bg-[#161311] px-5 pb-5 pt-3">
        <div className="flex items-center justify-between pb-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[#a89f91]">
            Paintings in this room ({hangings.length})
          </span>
          <button
            type="button"
            onClick={() => setShowPaintingsList((prev) => !prev)}
            className="text-xs font-medium text-[#e27d52] underline underline-offset-4"
          >
            {showPaintingsList ? "Collapse" : "Show list"}
          </button>
        </div>

        {/* Compact Paintings List for quick glancing */}
        <div
          className={`flex flex-col gap-2 transition-all ${
            showPaintingsList ? "max-h-56 overflow-y-auto" : "max-h-24 overflow-hidden"
          }`}
        >
          {hangings.map((hanging) => {
            const isCurrent = activeHanging?.art.id === hanging.art.id;
            return (
              <button
                key={hanging.art.id}
                type="button"
                onClick={() => {
                  if (onSelectArtwork) onSelectArtwork(hanging);
                  else if (onViewLightMode) onViewLightMode();
                }}
                className={`flex items-center gap-3 rounded-xl p-2 text-left transition ${
                  isCurrent
                    ? "border border-[#e27d52] bg-white/10"
                    : "border border-white/5 bg-white/5 hover:bg-white/10"
                }`}
              >
                <img
                  src={hanging.art.image}
                  alt={hanging.art.title}
                  className="size-9 shrink-0 rounded-lg object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-[#f5f2eb]">
                    {hanging.art.title}
                  </p>
                  <p className="truncate text-[11px] text-[#a89f91]">{hanging.art.artist}</p>
                </div>
                {isCurrent && (
                  <span className="shrink-0 rounded-full bg-[#e27d52]/20 px-2 py-0.5 text-[10px] font-semibold text-[#e27d52]">
                    Near you
                  </span>
                )}
              </button>
            );
          })}
        </div>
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
