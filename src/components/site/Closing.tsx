// For museums, the closing invitation, and the footer with image credits.
import pearl from "@/assets/site-pearl-earring-1920.jpg.asset.json";
import dream from "@/assets/site-the-dream-1920.jpg.asset.json";
import temeraire from "@/assets/art-fighting-temeraire.jpg.asset.json";
import jatte from "@/assets/art-grande-jatte.jpg.asset.json";
import { SECTIONS } from "./SiteHeader";
import { Arrow, Caption, Label, Reveal, SiteButton, Wordmark } from "./primitives";

const BENEFITS = [
  ["More engaging visits", "Visitors follow their own questions instead of a fixed script."],
  [
    "Curatorial knowledge, more accessible",
    "Your notes and research reach visitors in a form that suits each of them.",
  ],
  ["Flexible routes", "Visitors can choose their pace and what to see first."],
  [
    "Room for deeper exploration",
    "Context across works, periods and themes, for those who want it.",
  ],
  [
    "A complement, not a replacement",
    "It works alongside labels, guides and tours, on visitors’ own phones.",
  ],
] as const;

const WORKING = [
  "Preferences in four quick questions",
  "Room overview and spoken introductions from curator notes",
  "Questions by voice, text or suggestion",
  "A visitor profile that learns from questions",
  "Hands-free mode for walking",
];
const BUILDING = [
  "Visits planned around your available time",
  "Reliable indoor positioning (today: phone motion sensors, or tap “I’m here”)",
  "Working with museums on their own collections and curatorial content",
];

export function Museums() {
  return (
    <section id="museums" aria-labelledby="museums-title" className="bg-paper py-24 sm:py-32">
      <div className="mx-auto grid max-w-[1320px] gap-14 px-5 sm:px-8 lg:grid-cols-12 lg:gap-12">
        <Reveal as="figure" className="self-start lg:sticky lg:top-28 lg:col-span-5">
          <img
            src={pearl.url}
            alt="Girl with a Pearl Earring by Johannes Vermeer: a young woman in a blue and yellow turban looks over her shoulder."
            width={1920}
            height={2274}
            loading="lazy"
            className="block aspect-[4/5] w-full bg-paper-deep object-cover object-[50%_35%]"
          />
          <Caption
            className="mt-3"
            artist="Johannes Vermeer"
            title="Girl with a Pearl Earring"
            year="c. 1665"
            where="Mauritshuis, The Hague"
          />
        </Reveal>

        <div className="lg:col-span-6 lg:col-start-7">
          <Reveal>
            <Label>For museums and galleries</Label>
            <h2
              id="museums-title"
              className="site-display mt-5 text-[clamp(2.5rem,5vw,4.25rem)] leading-[0.98] text-night text-balance"
            >
              Your collection, <em>in conversation.</em>
            </h2>
            <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-night/70">
              We want visitors to get accessible, engaging and contextual information about the
              works in front of them. We’re building the companion with close attention to museum
              content and curatorial context, and we see institutions as its natural home.
            </p>
          </Reveal>

          <p className="site-label mt-10 text-stone">What it could offer</p>
          <ul className="mt-4 border-t border-rule">
            {BENEFITS.map(([title, body], i) => (
              <Reveal
                as="li"
                key={title}
                delay={i * 60}
                className="grid gap-1 border-b border-rule py-4 sm:grid-cols-[15rem_1fr] sm:gap-6"
              >
                <span className="font-semibold text-night">{title}</span>
                <span className="text-[15px] leading-relaxed text-night/70">{body}</span>
              </Reveal>
            ))}
          </ul>

          <Reveal className="mt-12 grid gap-8 sm:grid-cols-2">
            <div>
              <p className="site-label text-night">Working in the prototype</p>
              <ul className="mt-4 space-y-2 text-[14px] leading-snug text-night/75">
                {WORKING.map((w) => (
                  <li key={w} className="flex gap-2.5">
                    <span
                      className="mt-[7px] size-1.5 shrink-0 rounded-full bg-night"
                      aria-hidden="true"
                    />
                    {w}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="site-label text-clay">In development</p>
              <ul className="mt-4 space-y-2 text-[14px] leading-snug text-night/75">
                {BUILDING.map((w) => (
                  <li key={w} className="flex gap-2.5">
                    <span
                      className="mt-[7px] size-1.5 shrink-0 rounded-full border border-clay"
                      aria-hidden="true"
                    />
                    {w}
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

export function FinalCta() {
  return (
    <section aria-labelledby="final-title" className="relative overflow-clip bg-night text-paper">
      <div className="grid lg:grid-cols-2">
        <div className="relative order-2 px-5 py-20 sm:px-8 sm:py-28 lg:order-1 lg:flex lg:items-center lg:justify-end lg:py-36 lg:pl-8 lg:pr-16">
          <Reveal className="max-w-[34rem]">
            <p className="site-label text-clay-light">
              Don’t just look at the art. Discover its story.
            </p>
            <h2
              id="final-title"
              className="site-display mt-6 text-[clamp(2.75rem,5.6vw,5.25rem)] leading-[0.96] text-balance"
            >
              Your next museum visit could be <em>different.</em>
            </h2>
            <p className="mt-6 max-w-md text-[17px] leading-relaxed text-paper/70">
              There’s always more to discover. Start exploring the stories behind the art.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <SiteButton href="#experience" variant="light">
                Explore the experience <Arrow />
              </SiteButton>
              <a
                href="/navigation"
                className="group inline-flex h-12 items-center gap-2.5 rounded-full border border-paper/30 px-6 text-[15px] font-semibold text-paper transition-colors hover:border-paper"
              >
                Open the app <Arrow />
              </a>
            </div>
          </Reveal>
        </div>
        <figure className="relative order-1 min-h-[22rem] lg:order-2 lg:min-h-full">
          <img
            src={dream.url}
            alt="The Dream by Henri Rousseau: a dense moonlit jungle with lions and a musician half hidden among the leaves."
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover object-[78%_50%]"
          />
          <Caption
            light
            className="absolute bottom-4 left-5 right-5 sm:left-8"
            artist="Henri Rousseau"
            title="The Dream"
            year="1910"
            where="Museum of Modern Art, New York"
          />
        </figure>
      </div>
    </section>
  );
}

const CREDITS = [temeraire, jatte, pearl, dream].map((a) => ({
  credit: a.credit,
  source: a.source_url,
}));

export function SiteFooter() {
  return (
    <footer className="bg-night-deep text-paper/60">
      <div className="mx-auto max-w-[1320px] px-5 py-16 sm:px-8">
        <div className="grid gap-12 md:grid-cols-12">
          <div className="md:col-span-5">
            <Wordmark light />
            <p className="mt-5 max-w-sm text-[14px] leading-relaxed">
              An interactive museum companion. Whisper is a prototype in development and is not yet
              available in any museum.
            </p>
          </div>
          <nav aria-label="Footer" className="md:col-span-3">
            <ul className="space-y-2.5 text-[14px]">
              {SECTIONS.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="site-link text-paper/80 hover:text-paper">
                    {s.label}
                  </a>
                </li>
              ))}
              <li>
                <a href="/navigation" className="site-link text-paper hover:text-paper">
                  Open the app →
                </a>
              </li>
            </ul>
          </nav>
          <div className="md:col-span-4">
            <p className="site-label text-paper/40">Images</p>
            <ul className="mt-3 space-y-1.5 text-[12px] leading-relaxed">
              {CREDITS.map((c) => (
                <li key={c.source}>
                  <a
                    href={c.source}
                    target="_blank"
                    rel="noreferrer"
                    className="site-link hover:text-paper"
                  >
                    {c.credit}
                  </a>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[12px]">All reproductions are in the public domain.</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
