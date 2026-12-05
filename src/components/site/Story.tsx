// The opening of the page: the promise, then three questions about The Starry Night that the
// painting itself answers by turning around, catching a raking light, and showing its village.
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import starry from "@/assets/art-starry-night.jpg";
import { APP_URL, Arrow, SiteButton } from "./primitives";

const PaintingScene = lazy(() => import("./PaintingScene"));

const QUESTIONS = [
  {
    q: "Where was Van Gogh when he painted this?",
    a: "In an asylum in Saint-Rémy, in the south of France, where he spent a year being treated for mental illness. The view comes from his window. The sky is mostly imagined.",
  },
  {
    q: "Why does the sky look like it’s moving?",
    a: "The paint is laid on thick, in hundreds of short, curving strokes. The surface has real relief, and the direction of the strokes carries your eye around the sky.",
  },
  {
    q: "Is that a real village?",
    a: "Not quite. It looks nothing like Saint-Rémy. The houses and the pointed church owe more to the Netherlands, where he grew up.",
  },
];

function canUseWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

// The picture shown before the 3D scene loads, and instead of it where WebGL is unavailable.
function FlatPainting() {
  return (
    <div className="absolute inset-0 flex items-center justify-center px-[10%] pb-4 pt-16 lg:left-1/2 lg:px-[6%] lg:py-0">
      <img
        src={starry}
        alt=""
        width={1600}
        height={1275}
        className="max-h-full w-auto max-w-full shadow-[0_40px_80px_-30px_rgb(0_0_0/0.8)] lg:max-h-none lg:w-full lg:max-w-[640px] lg:[transform:perspective(1600px)_rotateY(-16deg)]"
      />
    </div>
  );
}

// One step of the story. On wide screens it fills the window beside the painting; on phones it
// sits below the painting, which keeps its own area at the top of the screen.
function Block({
  children,
  id,
  labelledBy,
}: {
  children: ReactNode;
  id?: string | undefined;
  labelledBy?: string | undefined;
}) {
  return (
    <section
      id={id}
      aria-labelledby={labelledBy}
      data-step=""
      className="relative min-h-[62svh] pb-14 pt-7 lg:flex lg:min-h-svh lg:items-center lg:py-0"
    >
      <div className="mx-auto w-full max-w-[1320px] px-5 sm:px-8">
        <div className="max-w-[34rem]">{children}</div>
      </div>
    </section>
  );
}

// The app's "now speaking" mark, as it appears next to the guide's answers.
function Speaking() {
  return (
    <span className="flex h-4 items-center gap-[3px]" aria-hidden="true">
      {[7, 12, 16, 10, 6].map((h, i) => (
        <span key={i} className="w-[2.5px] rounded-full bg-ember" style={{ height: h }} />
      ))}
    </span>
  );
}

export function Story() {
  const wrap = useRef<HTMLDivElement>(null);
  const progress = useRef(0);
  const [three, setThree] = useState(false);
  const [active, setActive] = useState(true);
  const [still, setStill] = useState(false);

  useEffect(() => {
    setThree(canUseWebGL());
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    setStill(motion.matches);
    const onMotion = () => setStill(motion.matches);
    motion.addEventListener("change", onMotion);

    // How far through the steps the reader is: 0 at the top, 4 at the village. A step is
    // reached when its top meets the painting's lower edge on phones, or the window's top.
    const el = wrap.current;
    const onScroll = () => {
      if (!el) return;
      const stage = el.firstElementChild as HTMLElement | null;
      const anchor = window.innerWidth >= 1024 ? 0 : (stage?.offsetHeight ?? 0);
      const tops = [...el.querySelectorAll<HTMLElement>("[data-step]")].map(
        (b) => b.getBoundingClientRect().top - anchor,
      );
      let p = 0;
      for (let i = 0; i < tops.length - 1; i++) {
        const span = tops[i + 1]! - tops[i]!;
        p = i + Math.min(1, Math.max(0, -tops[i]! / span));
        if (tops[i + 1]! > 0) break;
      }
      progress.current = p;
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);

    // Only draw while the painting is on screen.
    const io = new IntersectionObserver(([e]) => setActive(!!e?.isIntersecting));
    if (el) io.observe(el);
    return () => {
      motion.removeEventListener("change", onMotion);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      io.disconnect();
    };
  }, []);

  return (
    <div id="top" ref={wrap} className="relative bg-ink text-bone">
      {/* The stage: stays in view while the blocks of text scroll past it. */}
      <div
        className="sticky top-0 z-10 h-[44svh] overflow-hidden bg-ink shadow-[0_14px_22px_6px_var(--color-ink)] lg:z-0 lg:h-svh lg:bg-transparent lg:shadow-none"
        aria-hidden="true"
      >
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_28%,rgb(255_236_205/0.09),transparent_58%)] lg:bg-[radial-gradient(ellipse_at_74%_48%,rgb(255_236_205/0.1),transparent_50%)]" />
        {three ? (
          <Suspense fallback={<FlatPainting />}>
            <PaintingScene progress={progress} active={active} still={still} />
          </Suspense>
        ) : (
          <FlatPainting />
        )}
        {/* Keeps the text readable when the painting comes close. */}
        <div className="absolute inset-y-0 left-0 hidden w-[52%] bg-gradient-to-r from-ink via-ink/80 to-transparent lg:block" />
      </div>

      {/* The text: below the painting on phones, pulled up beside it on wide screens. */}
      <div className="relative lg:-mt-[100svh]">
        <Block labelledBy="hero-title">
          <h1 id="hero-title" className="site-h text-[clamp(2.9rem,6.4vw,5.6rem)]">
            There’s more to every artwork.
          </h1>
          <p className="mt-6 max-w-[30rem] text-[17px] leading-relaxed text-bone/70 sm:text-lg">
            Whisper is a museum guide you can talk to. It tells you about the painting in front of
            you and answers whatever you ask, out loud or in writing.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <SiteButton href={APP_URL}>
              Try the app <Arrow />
            </SiteButton>
            <SiteButton href="#how" variant="outline-light">
              How it works <Arrow down />
            </SiteButton>
          </div>
          <p className="mt-5 text-[13px] text-bone/45">
            Runs in your phone’s browser. Nothing to install.
          </p>
        </Block>

        <Block id="behind" labelledBy="behind-title">
          <h2 id="behind-title" className="site-h text-[clamp(2.3rem,4.4vw,3.8rem)]">
            The best questions are about what you can’t see.
          </h2>
          <p className="mt-5 text-[17px] leading-relaxed text-bone/65">
            Who made it, and how they were living. What it’s made of. How it got here. The guide
            suggests questions like these for every work, and you can ask your own.
          </p>
        </Block>

        {QUESTIONS.map((item, i) => (
          <Block key={item.q}>
            <div className="lg:max-w-[27rem]">
              <p className="inline-block rounded-[1.4rem] border border-bone/20 px-5 py-3 text-[17px] font-medium leading-snug">
                {item.q}
              </p>
              <div className="mt-5 flex gap-4">
                <div className="pt-1.5">
                  <Speaking />
                </div>
                <p className="text-[17px] leading-relaxed text-bone/80">{item.a}</p>
              </div>
            </div>
            {i === QUESTIONS.length - 1 ? (
              <p className="mt-8 text-[12px] text-bone/40">
                Vincent van Gogh, <em className="font-display">The Starry Night</em>, 1889. Museum
                of Modern Art, New York.
              </p>
            ) : null}
          </Block>
        ))}
      </div>
    </div>
  );
}
