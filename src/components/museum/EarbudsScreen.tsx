// Step 3: "Earbuds in. Screen dark."
// Exactly matching Sheet 2, Phone 3.
// Designed to fit 100% within the viewport height without scrolling or zooming out.
import { useCallback, useEffect } from "react";

type EarbudsScreenProps = {
  caption: string;
  speaking: boolean;
  onPause: () => void;
  onTap: () => void;
  paused: boolean;
  onExit?: () => void;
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
}: EarbudsScreenProps) {
  // Lock theme color to dark navy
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
    meta.content = "#121626";
    return () => {
      meta.content = prev;
    };
  }, []);

  const handleTap = useCallback(() => {
    onTap();
  }, [onTap]);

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
      className="settle fixed inset-0 z-50 flex h-dvh max-h-dvh select-none flex-col justify-between overflow-hidden bg-[#121626] text-white"
      style={{ touchAction: "manipulation" }}
    >
      {/* ── Top Bar ── */}
      <div className="flex w-full items-center justify-between px-5 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <span className="text-[11px] font-bold uppercase tracking-widest text-white/40">
          Earbuds in · Screen dark
        </span>
        {onExit && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onExit();
            }}
            className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white/70 backdrop-blur-md transition hover:bg-white/20 active:scale-95"
          >
            ✕ Exit
          </button>
        )}
      </div>

      {/* ── Center Content: Waveform, Caption, Pause Button ── */}
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-2">
        {/* 9-bar Periwinkle Waveform */}
        <div className="flex h-14 items-center justify-center gap-1 sm:h-16 sm:gap-1.5" aria-hidden="true">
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

        {/* Caption */}
        <p className="mt-5 max-w-xs text-center text-base font-normal leading-relaxed text-white sm:mt-6 sm:text-lg">
          {caption || "Talking about the small one on your left."}
        </p>

        {/* Circular Pause / Play Outline Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onPause();
          }}
          aria-label={paused ? "Resume" : "Pause"}
          className="mt-5 grid size-14 place-items-center rounded-full border-2 border-white bg-transparent text-white transition hover:scale-105 active:scale-95 sm:mt-6 sm:size-16"
        >
          {paused ? (
            /* Play Icon */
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
            /* Pause Icon */
            <div className="flex gap-1.5">
              <span className="h-4.5 w-1 rounded-xs bg-white" />
              <span className="h-4.5 w-1 rounded-xs bg-white" />
            </div>
          )}
        </button>

        {/* Note below */}
        <p className="mt-3 text-center text-xs font-normal text-[#858b9f] sm:mt-5 sm:text-sm">
          You do not need to look at this.
        </p>
      </div>

      {/* ── Bottom Action: Take Phone Out ── */}
      <div className="flex justify-center pb-[max(1rem,env(safe-area-inset-bottom))]">
        {onExit && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onExit();
            }}
            className="flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs font-semibold text-white/90 backdrop-blur-md transition hover:bg-white/20 active:scale-95"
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
