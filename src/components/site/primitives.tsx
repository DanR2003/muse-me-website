// Small building blocks shared by the website's sections.
import { useEffect, useRef, useState, type ReactNode } from "react";

// The live app, where visitors try Whisper for real.
export const APP_URL = "https://muse-me-audio.lovable.app/";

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

// A real screenshot of the app, in a plain phone outline.
export function Phone({
  src,
  alt,
  className = "",
  priority = false,
}: {
  src: string;
  alt: string;
  className?: string;
  priority?: boolean;
}) {
  return (
    <div
      className={`rounded-[2.4rem] bg-[#0b0a09] p-[7px] shadow-[0_50px_90px_-40px_rgb(0_0_0/0.75),0_0_0_1px_rgb(255_255_255/0.08)] ${className}`}
    >
      <img
        src={src}
        alt={alt}
        width={780}
        height={1688}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        className="block h-auto w-full rounded-[2rem] bg-bone"
      />
    </div>
  );
}

type ButtonProps = {
  href: string;
  children: ReactNode;
  variant?: "ember" | "outline-light" | "dark" | "outline-dark";
  className?: string;
};

export function SiteButton({ href, children, variant = "ember", className = "" }: ButtonProps) {
  const styles = {
    ember: "bg-ember text-white hover:bg-ember-soft",
    "outline-light": "border border-bone/25 text-bone hover:border-bone/70",
    dark: "bg-ink text-bone hover:bg-ember",
    "outline-dark": "border border-ink/20 text-ink hover:border-ink/60",
  }[variant];
  return (
    <a
      href={href}
      className={`group inline-flex h-12 items-center justify-center gap-2.5 rounded-full px-6 text-[15px] font-semibold transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ember ${styles} ${className}`}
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

// The wordmark, as the app shows it.
export function Wordmark({ dark = false }: { dark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className="size-2.5 rounded-full bg-ember" aria-hidden="true" />
      <span
        className={`font-display text-[15px] font-semibold tracking-[0.22em] ${dark ? "text-ink" : "text-bone"}`}
      >
        WHISPER
      </span>
    </span>
  );
}
