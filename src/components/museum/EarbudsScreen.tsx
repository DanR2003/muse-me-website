// "Earbuds in. Screen dark." — the ambient view shown while the guide is talking.
// The phone stays in the visitor's pocket; earbuds do the work. A single tap anywhere
// pauses or resumes the guide, and a large waveform + subtitle give just enough feedback
// if the visitor does glance at the screen.

import { useCallback, useEffect, useRef } from "react";

type EarbudsScreenProps = {
  caption: string;
  speaking: boolean;
  onPause: () => void;
  onTap: () => void;
  paused: boolean;
};

const BAR_COUNT = 7;

/** Random-ish animation delay for each bar so the waveform looks organic. */
const BAR_DELAYS = Array.from({ length: BAR_COUNT }, (_, i) => `${(i * 0.15).toFixed(2)}s`);

export function EarbudsScreen({ caption, speaking, onPause, onTap, paused }: EarbudsScreenProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  // A single tap anywhere = pause/resume.
  const handleTap = useCallback(
    (e: React.PointerEvent) => {
      // Ignore drags: only handle quick, low-movement presses.
      if (e.type === "pointerup") return;
      onTap();
    },
    [onTap],
  );

  // Lock the screen to dark when this component mounts (meta theme-color).
  useEffect(() => {
    const meta =
      document.querySelector<HTMLMetaElement>('meta[name="theme-color"]') ??
      (() => {
        const m = document.createElement("meta");
        m.name = "theme-color";
        document.head.appendChild(m);
        return m;
      })();
    const prev = meta.content;
    meta.content = "#000000";
    return () => {
      meta.content = prev;
    };
  }, []);

  return (
    <div
      ref={containerRef}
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
      className="settle fixed inset-0 z-50 flex select-none flex-col items-center justify-center bg-black"
      style={{ touchAction: "manipulation" }}
    >
      {/* ── Waveform ── */}
      <div className="flex h-16 items-end justify-center gap-[6px]" aria-hidden="true">
        {BAR_DELAYS.map((delay, i) => (
          <span
            key={i}
            className="w-1 rounded-full"
            style={{
              backgroundColor: "rgba(255,255,255,0.35)",
              height: "100%",
              transformOrigin: "center bottom",
              animation: speaking && !paused ? `earbuds-wave 1.1s ease-in-out ${delay} infinite` : "none",
              transform: speaking && !paused ? undefined : "scaleY(0.18)",
              transition: "transform 0.3s ease",
            }}
          />
        ))}
      </div>

      {/* ── Caption ── */}
      <p className="mt-8 max-w-xs px-6 text-center font-sans text-base leading-relaxed text-white/70">
        {caption}
      </p>

      {/* ── Play / Pause button ── */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onPause();
        }}
        aria-label={paused ? "Play" : "Pause"}
        className="mt-10 grid size-16 place-items-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 active:scale-95"
      >
        {paused ? (
          /* ▶ Play */
          <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M8 5.14v13.72a1 1 0 0 0 1.5.86l11.04-6.86a1 1 0 0 0 0-1.72L9.5 4.28a1 1 0 0 0-1.5.86Z" />
          </svg>
        ) : (
          /* ⏸ Pause */
          <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <rect x="6" y="4" width="4" height="16" rx="1" />
            <rect x="14" y="4" width="4" height="16" rx="1" />
          </svg>
        )}
      </button>

      {/* ── Hint ── */}
      <p className="mt-6 text-center text-xs tracking-wide text-white/30">
        You do not need to look at this.
      </p>

      {/* ── Keyframe injected once ── */}
      <WaveKeyframes />
    </div>
  );
}

/**
 * Injects the `earbuds-wave` keyframes into the page exactly once.
 * Uses a larger scaleY range than the ChatBar `wave-bar` for visibility on a dark screen.
 */
function WaveKeyframes() {
  useEffect(() => {
    const id = "earbuds-wave-keyframes";
    if (document.getElementById(id)) return;
    const style = document.createElement("style");
    style.id = id;
    style.textContent = `
@keyframes earbuds-wave {
  0%, 100% { transform: scaleY(0.18); }
  50%      { transform: scaleY(1);    }
}
@media (prefers-reduced-motion: reduce) {
  .earbuds-wave { animation: none !important; }
}`;
    document.head.appendChild(style);
    return () => {
      style.remove();
    };
  }, []);

  return null;
}
