// A short animation on the landing page asking phone users (held upright) to turn the phone
// sideways. Goes away after a few seconds, on tap, or as soon as the phone is rotated.
import { useEffect, useState } from "react";

const QUERY = "(pointer: coarse) and (orientation: portrait)";
const SHOW_MS = 4200;

export function RotateHint() {
  const [show, setShow] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia(QUERY);
    if (!mq.matches) return;
    setShow(true);
    const hide = () => setLeaving(true);
    const t = setTimeout(hide, SHOW_MS);
    const onChange = () => { if (!mq.matches) hide(); };
    mq.addEventListener("change", onChange);
    return () => { clearTimeout(t); mq.removeEventListener("change", onChange); };
  }, []);

  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => setShow(false), 450);
    return () => clearTimeout(t);
  }, [leaving]);

  if (!show) return null;
  return (
    <div
      role="status"
      onClick={() => setLeaving(true)}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-ink px-10 text-center text-ink-foreground transition-opacity duration-500 ${leaving ? "opacity-0" : "settle opacity-100"}`}
    >
      <svg width="132" height="132" viewBox="0 0 120 120" aria-hidden="true" className="overflow-visible">
        {/* the phone */}
        <g className="rotate-phone" style={{ transformOrigin: "60px 60px" }}>
          <rect x="40" y="18" width="40" height="84" rx="8" fill="none" stroke="currentColor" strokeWidth="3" />
          <rect x="45" y="26" width="30" height="62" rx="2" className="fill-primary/80" />
          <circle cx="60" cy="95" r="2.5" fill="currentColor" />
        </g>
        {/* the turning arrow */}
        <path d="M96 34 A44 44 0 0 1 104 62" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className="opacity-60" />
        <path d="M99 58 L104 63 L108 56" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="opacity-60" />
      </svg>
      <p className="mt-8 font-display text-3xl leading-tight text-balance">Turn your phone sideways</p>
      <p className="mt-3 max-w-[26ch] text-sm text-ink-foreground/70 text-pretty">The gallery is much more immersive in landscape.</p>
    </div>
  );
}
