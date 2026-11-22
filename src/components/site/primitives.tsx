// Small building blocks shared by the website's sections.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

// Fades content in once it scrolls into view. Rendered visible on the server and for anything
// already on screen, so nothing flashes and the page reads fine without JavaScript.
export function Reveal({
  children,
  className = "",
  delay = 0,
  as: Tag = "div",
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  as?: "div" | "section" | "li" | "figure" | "header";
}) {
  const ref = useRef<HTMLElement>(null);
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    if (el.getBoundingClientRect().top < window.innerHeight * 0.92) return;
    setHidden(true);
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setHidden(false);
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <Tag
      ref={ref as never}
      data-hidden={hidden}
      className={`site-reveal ${className}`}
      style={delay ? { transitionDelay: `${delay}ms` } : undefined}
    >
      {children}
    </Tag>
  );
}

// A phone that holds the app's real screens. The screen is drawn at a phone's size (360 × 740)
// and scaled with --phone-scale, so the app's layout is exactly what visitors see on a phone.
export function PhoneFrame({
  children,
  className = "",
  label,
  scale = "0.86",
  inert = false,
  dark = false,
}: {
  children: ReactNode;
  className?: string;
  label?: string;
  scale?: string; // a CSS value, so it can come from a responsive custom property
  inert?: boolean; // a picture of the app rather than something to use
  dark?: boolean;
}) {
  const W = 360;
  const H = 740;
  const style = { "--s": scale } as CSSProperties;
  return (
    <div
      className={`relative shrink-0 ${className}`}
      style={{
        ...style,
        width: `calc(${W + 20}px * var(--s))`,
        height: `calc(${H + 20}px * var(--s))`,
      }}
      {...(label ? { role: "group", "aria-label": label } : {})}
      {...(inert ? { inert: true, "aria-hidden": true } : {})}
    >
      <div
        className="absolute left-0 top-0 origin-top-left rounded-[46px] bg-night-deep p-[10px] shadow-[0_40px_80px_-30px_rgb(29_25_22/0.55),0_0_0_1px_rgb(255_255_255/0.06)_inset]"
        style={{ width: W + 20, height: H + 20, transform: "scale(var(--s))" }}
      >
        <div
          className={`phone-screen relative h-full w-full overflow-hidden rounded-[36px] ${dark ? "bg-night" : "bg-background"}`}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

// A numbered marker on a painting, like the keyed details in an exhibition catalogue.
export function Pin({
  n,
  x,
  y,
  label,
  className = "",
}: {
  n: number | string;
  x: number; // percent from the left of the image
  y: number; // percent from the top
  label: string;
  className?: string;
}) {
  return (
    <span
      className={`site-pin absolute grid size-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-paper/80 bg-night/70 text-[11px] font-semibold text-paper backdrop-blur-[2px] ${className}`}
      style={{ left: `${x}%`, top: `${y}%` }}
      aria-label={label}
      title={label}
      role="img"
    >
      {n}
    </span>
  );
}

export function Label({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`site-label text-stone ${className}`}>{children}</p>;
}

type ButtonProps = {
  href: string;
  children: ReactNode;
  variant?: "solid" | "ghost" | "light";
  className?: string;
  external?: boolean;
};

// Links styled as buttons: every action on the site goes somewhere real.
export function SiteButton({ href, children, variant = "solid", className = "" }: ButtonProps) {
  const styles = {
    solid: "bg-night text-paper hover:bg-clay focus-visible:bg-clay",
    ghost: "border border-night/25 text-night hover:border-night hover:bg-night hover:text-paper",
    light: "bg-paper text-night hover:bg-white",
  }[variant];
  return (
    <a
      href={href}
      className={`group inline-flex h-12 items-center justify-center gap-2.5 rounded-full px-6 text-[15px] font-semibold transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-clay ${styles} ${className}`}
    >
      {children}
    </a>
  );
}

export function Arrow({ down = false }: { down?: boolean }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`transition-transform duration-300 ${down ? "group-hover:translate-y-0.5" : "group-hover:translate-x-0.5"}`}
    >
      {down ? <path d="M12 5v14M6 13l6 6 6-6" /> : <path d="M5 12h14M13 6l6 6-6 6" />}
    </svg>
  );
}

// The wordmark, as the app's onboarding shows it.
export function Wordmark({ light = false }: { light?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span
        className={`size-2.5 rounded-full ${light ? "bg-clay-light" : "bg-clay"}`}
        aria-hidden="true"
      />
      <span
        className={`font-display text-[15px] font-semibold tracking-[0.24em] ${light ? "text-paper" : "text-night"}`}
      >
        WHISPER
      </span>
    </span>
  );
}

// The catalogue line under a reproduction.
export function Caption({
  artist,
  title,
  year,
  where,
  light = false,
  className = "",
}: {
  artist: string;
  title: string;
  year: string;
  where?: string;
  light?: boolean;
  className?: string;
}) {
  return (
    <figcaption
      className={`text-[12px] leading-relaxed ${light ? "text-paper/70" : "text-stone"} ${className}`}
    >
      <span className={light ? "text-paper" : "text-night"}>{artist}</span>,{" "}
      <em className="font-display italic">{title}</em>, {year}
      {where ? <> · {where}</> : null}
    </figcaption>
  );
}
