// The website's header: wordmark, the sections, and the way into the app. It shows which section
// the visitor is reading, gains a background once the page scrolls, and folds into a menu on phones.
import { useEffect, useState } from "react";
import { APP_URL, Arrow, Wordmark } from "./primitives";

export const SECTIONS = [
  { id: "behind", label: "Behind the artwork" },
  { id: "how", label: "How it works" },
  { id: "why", label: "Why Whisper" },
  { id: "museums", label: "For museums" },
] as const;

export function SiteHeader() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState<string | null>(null);

  // The section being read: the last one whose top has passed 38% of the window's height.
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      setScrolled(window.scrollY > 24);
      const line = window.innerHeight * 0.38;
      let found: string | null = null;
      for (const { id } of SECTIONS) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= line) found = id;
      }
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
      className={`fixed inset-x-0 top-0 z-50 transition-[background-color,box-shadow] duration-500 ${
        solid
          ? "bg-ink/88 shadow-[0_1px_0_rgb(255_255_255/0.07)] backdrop-blur-md"
          : "bg-transparent"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between px-5 sm:px-8">
        <a href="#top" aria-label="Whisper, back to the top" className="rounded-sm">
          <Wordmark />
        </a>

        <nav aria-label="Sections" className="hidden lg:block">
          <ul className="flex items-center gap-8 text-[14px]">
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  aria-current={current === s.id ? "true" : undefined}
                  className={`transition-colors ${
                    current === s.id ? "text-bone" : "text-bone/55 hover:text-bone"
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
            href={APP_URL}
            className="group hidden h-10 items-center gap-2 rounded-full bg-bone px-5 text-[14px] font-semibold text-ink transition-colors hover:bg-ember hover:text-white sm:inline-flex"
          >
            Try the app <Arrow />
          </a>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-controls="site-menu"
            aria-label={open ? "Close menu" : "Open menu"}
            className="grid size-10 place-items-center rounded-full text-bone transition hover:bg-white/10 lg:hidden"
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
      <div id="site-menu" hidden={!open} className="px-5 pb-8 pt-2 sm:px-8 lg:hidden">
        <ul className="divide-y divide-white/10">
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                onClick={() => setOpen(false)}
                className="site-h block py-4 text-[28px] text-bone"
              >
                {s.label}
              </a>
            </li>
          ))}
        </ul>
        <a
          href={APP_URL}
          className="group mt-6 flex h-12 items-center justify-center gap-2 rounded-full bg-ember text-[15px] font-semibold text-white"
        >
          Try the app <Arrow />
        </a>
      </div>
    </header>
  );
}
