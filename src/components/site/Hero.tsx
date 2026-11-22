// First impression: a painting, the questions it raises, and the app answering them.
// The numbered pins on the Turner are the details the phone's suggested questions ask about.
import temeraire from "@/assets/site-fighting-temeraire-1920.jpg.asset.json";
import { ArtworkDetailView } from "@/components/museum/ArtworkDetailView";
import { TEMERAIRE, openingLine } from "@/lib/site/demo-content";
import { Arrow, Caption, PhoneFrame, Pin, SiteButton } from "./primitives";

const noop = () => {};

const KEYS = [
  { n: 1, x: 36.5, y: 73, text: "What is the small dark boat doing?" },
  { n: 2, x: 21, y: 64, text: "Why does this painting feel like a goodbye?" },
  { n: 3, x: 77.8, y: 68.5, text: "How did he paint the sunset?" },
];

export function Hero() {
  return (
    <section id="top" className="relative overflow-clip bg-paper pt-24 sm:pt-28 lg:pt-36">
      <div className="mx-auto grid max-w-[1320px] gap-y-14 px-5 sm:px-8 lg:grid-cols-12 lg:gap-x-12">
        {/* ── The words ── */}
        <div className="settle relative z-10 lg:col-span-5 lg:pt-6">
          <p className="site-label text-clay">A museum companion · in development</p>
          <h1 className="site-display mt-6 text-[clamp(3.1rem,7vw,6.4rem)] leading-[0.94] text-night text-balance">
            There’s more to <em>every</em> artwork.
          </h1>
          <p className="mt-7 max-w-[30rem] text-[17px] leading-[1.65] text-night/75 sm:text-lg">
            Discover the stories behind the art. Follow a visit that fits your pace, explore what
            interests you, and ask questions whenever curiosity strikes.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <SiteButton href="#experience">
              Explore the experience <Arrow />
            </SiteButton>
            <SiteButton href="#idea" variant="ghost">
              How it works <Arrow down />
            </SiteButton>
          </div>

          {/* The key to the pins: questions a visitor might bring to this painting. */}
          <div className="mt-12 max-w-[30rem] border-t border-rule pt-5 lg:mt-16">
            <p className="site-label text-stone">Questions this painting raises</p>
            <ol className="mt-4 space-y-2.5 text-[15px] text-night/80">
              {KEYS.map((k) => (
                <li key={k.n} className="flex gap-3.5">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full border border-night/30 text-[11px] font-semibold text-night">
                    {k.n}
                  </span>
                  <span className="text-pretty">{k.text}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>

        {/* ── The painting, and the app in front of it ── */}
        <div className="relative lg:col-span-7 lg:-mr-[max(2rem,calc((100vw_-_1320px)/2_+_2rem))]">
          <figure className="relative -mx-5 sm:mx-0 [--hero-s:0.5] sm:[--hero-s:0.62] lg:[--hero-s:0.7] xl:[--hero-s:0.76]">
            {/* The space under the painting is what the phone hangs below it: its height, less
                the 20% of the painting (14.9% of its width) that it overlaps. It hangs over the water at
                lower left, clear of the ships and the sunset. */}
            <div className="relative mb-[calc(var(--hero-s)_*_760px_-_14.9%_+_2.5rem)]">
              <img
                src={temeraire.url}
                alt="The Fighting Temeraire by J. M. W. Turner: a pale sailing warship towed by a small dark steam tug across a river at sunset."
                width={1920}
                height={1426}
                fetchPriority="high"
                className="block h-auto w-full bg-paper-deep"
              />
              {KEYS.map((k) => (
                <Pin key={k.n} n={k.n} x={k.x} y={k.y} label={`${k.n}: ${k.text}`} />
              ))}
              <Caption
                className="absolute right-5 top-full mt-3 max-w-[calc(100%_-_var(--hero-s)_*_380px_-_3rem)] text-right sm:right-0"
                artist="J. M. W. Turner"
                title="The Fighting Temeraire"
                year="1839"
                where="National Gallery, London"
              />

              {/* The app's own artwork screen, as a visitor standing at this painting sees it. */}
              <div className="pointer-events-none absolute left-4 top-[80%] sm:left-[4%] lg:-left-[5%]">
                <PhoneFrame scale="var(--hero-s)" inert>
                  <ArtworkDetailView
                    artwork={TEMERAIRE}
                    caption={openingLine(TEMERAIRE)}
                    speaking={false}
                    thinking={false}
                    suggestions={KEYS.map((k) => k.text)}
                    onSend={noop}
                    onStop={noop}
                    voiceEnabled
                  />
                </PhoneFrame>
              </div>
            </div>
          </figure>
        </div>
      </div>
    </section>
  );
}
