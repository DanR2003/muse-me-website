// Step 3: "Earbuds in. Screen dark."
// Exactly matching Sheet 2, Phone 3.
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
const BAR_HEIGHTS = [24, 36, 48, 64, 80, 64, 48, 36, 24];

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
      className="settle fixed inset-0 z-50 flex select-none flex-col justify-between bg-[#121626] text-white"
      style={{ touchAction: "manipulation" }}
    >
      {/* Top bar with subtle back/exit button */}
      <div className="flex items-center justify-end px-6 pt-[max(1.5rem,env(safe-area-inset-top))]">
        {onExit && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onExit();
            }}
            className="rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white/70 backdrop-blur-md hover:bg-white/20 transition"
          >
            Leave dark screen
          </button>
        )}
      </div>

      {/* Main Content: Waveform, Caption, Pause button */}
      <div className="flex flex-col items-center justify-center px-8">
        {/* 9-bar Periwinkle Waveform */}
        <div className="flex h-24 items-center justify-center gap-2" aria-hidden="true">
          {BAR_HEIGHTS.map((baseHeight, i) => (
            <span
              key={i}
              className="w-1.5 rounded-full bg-[#8f9df0] transition-all"
              style={{
                height: `${baseHeight}px`,
                animation:
                  speaking && !paused
                    ? `earbuds-dance 1s ease-in-out ${(i * 0.11).toFixed(2)}s infinite alternate`
                    : "none",
                transformOrigin: "center",
                opacity: paused ? 0.4 : 1,
              }}
            />
          ))}
        </div>

        {/* Caption */}
        <p className="mt-10 max-w-sm text-center text-xl font-normal leading-relaxed text-white">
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
          className="mt-12 grid size-20 place-items-center rounded-full border-2 border-white bg-transparent text-white transition hover:scale-105 active:scale-95"
        >
          {paused ? (
            /* Play Icon */
            <svg
              width="28"
              height="28"
              viewBox="0 0 24 24"
              fill="currentColor"
              className="translate-x-0.5"
            >
              <path d="M8 5.14v13.72a1 1 0 0 0 1.5.86l11.04-6.86a1 1 0 0 0 0-1.72L9.5 4.28a1 1 0 0 0-1.5.86Z" />
            </svg>
          ) : (
            /* Pause Icon */
            <div className="flex gap-2">
              <span className="h-6 w-1.5 rounded-xs bg-white" />
              <span className="h-6 w-1.5 rounded-xs bg-white" />
            </div>
          )}
        </button>

        {/* Note below */}
        <p className="mt-8 text-center text-sm font-normal text-[#858b9f]">
          You do not need to look at this.
        </p>
      </div>

      {/* Bottom spacer */}
      <div className="pb-[max(2rem,env(safe-area-inset-bottom))]" />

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
