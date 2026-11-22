// The website's header: wordmark, the sections, and the way into the app. It shows which section
// the visitor is reading, turns solid once the page scrolls, and folds into a menu on phones.
import { useEffect, useState } from "react";
import { Arrow, Wordmark } from "./primitives";

export const SECTIONS = [
  { id: "idea", label: "The idea" },
  { id: "experience", label: "Try it" },
  { id: "difference", label: "Why it's different" },
  { id: "research", label: "Research" },
  { id: "museums", label: "For museums" },
] as const;

export function SiteHeader() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState<string | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // The section being read: the last one whose top has passed 38% of the window's height.
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const line = window.innerHeight * 0.38;
      let found: string | null = null;
      for (const { id } of SECTIONS) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= line) found = id;
      }
      // Past the end of the last section (the closing invitation), nothing is current.
      const last = document.getElementById(SECTIONS[SECTIONS.length - 1]!.id);
      if (last && last.getBoundingClientRect().bottom < line) found = null;
      setCurrent(found);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const solid = scrolled || open;
  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-[background-color,box-shadow,backdrop-filter] duration-500 ${
        solid ? "bg-paper/92 shadow-[0_1px_0_var(--color-rule)] backdrop-blur-md" : "bg-transparent"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between px-5 sm:px-8 lg:h-[72px]">
        <a href="#top" aria-label="Muse Me, back to the top" className="rounded-sm">
          <Wordmark />
        </a>

        <nav aria-label="Sections" className="hidden lg:block">
          <ul className="flex items-center gap-8 text-[14px]">
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  aria-current={current === s.id ? "true" : undefined}
                  className={`site-link pb-0.5 transition-colors ${
                    current === s.id
                      ? "text-night [background-size:100%_1px]"
                      : "text-stone hover:text-night"
                  }`}
                >
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-2">
          <a
            href="/navigation"
            className="group hidden h-10 items-center gap-2 rounded-full bg-night px-5 text-[14px] font-semibold text-paper transition-colors hover:bg-clay sm:inline-flex"
          >
            Open the app <Arrow />
          </a>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-controls="site-menu"
            aria-label={open ? "Close menu" : "Open menu"}
            className="grid size-10 place-items-center rounded-full text-night transition hover:bg-night/5 lg:hidden"
          >
            <span className="relative block h-3 w-5" aria-hidden="true">
              <span
                className={`absolute left-0 h-[1.5px] w-5 bg-current transition-transform duration-300 ${open ? "top-[5px] rotate-45" : "top-0"}`}
              />
              <span
                className={`absolute left-0 h-[1.5px] w-5 bg-current transition-transform duration-300 ${open ? "top-[5px] -rotate-45" : "top-[10px]"}`}
              />
            </span>
          </button>
        </div>
      </div>

      {/* Phones and tablets: the sections as a large, easy-to-tap list. */}
      <div
        id="site-menu"
        hidden={!open}
        className="border-t border-rule bg-paper px-5 pb-8 pt-4 sm:px-8 lg:hidden"
      >
        <ul className="divide-y divide-rule">
          {SECTIONS.map((s, i) => (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                onClick={() => setOpen(false)}
                className="flex items-baseline gap-4 py-4"
              >
                <span className="site-figure w-6 text-sm text-stone">0{i + 1}</span>
                <span className="site-display text-[28px] leading-none text-night">{s.label}</span>
              </a>
            </li>
          ))}
        </ul>
        <a
          href="/navigation"
          className="group mt-6 flex h-12 items-center justify-center gap-2 rounded-full bg-night text-[15px] font-semibold text-paper"
        >
          Open the app <Arrow />
        </a>
      </div>
    </header>
  );
}
