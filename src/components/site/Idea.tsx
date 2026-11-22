// The problem and the answer to it: why a visit can leave stories undiscovered, and how the
// companion works, in four steps.
import jatte from "@/assets/site-grande-jatte-1920.jpg.asset.json";
import { JATTE, PEARL, TEMERAIRE } from "@/lib/site/demo-content";
import { Caption, Label, Pin, Reveal } from "./primitives";

const PROBLEMS = [
  {
    n: "01",
    title: "Information is passive",
    body: "Traditional audio guides offer predefined commentary, but rarely let you follow your own questions.",
    artifact: (
      <p className="font-mono text-[12px] leading-relaxed tracking-wide text-stone">
        ▸ Track 14 of 52 · 3:42
        <br />
        <span className="text-stone-light">Press 15 for the next work</span>
      </p>
    ),
  },
  {
    n: "02",
    title: "Everyone sees something different",
    body: "One fixed explanation can’t account for each visitor’s interests, background or curiosity.",
    artifact: (
      <ul className="space-y-1.5 text-[14px] leading-snug text-night/80">
        <li>
          <span className="site-label mr-2 text-[9px] text-stone">A child</span>
          <em className="font-display">“Is that a monkey?”</em>
        </li>
        <li>
          <span className="site-label mr-2 text-[9px] text-stone">A painter</span>
          <em className="font-display">“Why is it all dots?”</em>
        </li>
        <li>
          <span className="site-label mr-2 text-[9px] text-stone">A historian</span>
          <em className="font-display">“Who came here on Sundays?”</em>
        </li>
      </ul>
    ),
  },
  {
    n: "03",
    title: "It’s hard to know where to look",
    body: "Without context, it’s easy to walk past important works, small details and the connections between them.",
    artifact: (
      <p className="flex items-center gap-3 text-[14px] text-night/80">
        <span className="grid size-6 shrink-0 place-items-center rounded-full border border-night/30 text-[11px] font-semibold">
          A
        </span>
        A monkey on a leash, in a painting three metres wide.
      </p>
    ),
  },
];

const STEPS = [
  {
    title: "Say how you like to visit",
    body: "Four quick questions: who’s listening, how much detail, how long at each work, which voice.",
    ui: (
      <div className="space-y-2">
        <div className="rounded-xl border border-border bg-card px-3.5 py-2.5 text-[13px] font-medium text-foreground">
          A good overview
        </div>
        <div className="rounded-xl bg-primary px-3.5 py-2.5 text-[13px] font-medium text-primary-foreground ring-2 ring-primary">
          Just the highlights
        </div>
      </div>
    ),
  },
  {
    title: "Find the works worth seeing",
    body: "Each room is introduced with the works in it, so you know where to start.",
    ui: (
      <div className="space-y-2">
        {[TEMERAIRE, PEARL].map((a, i) => (
          <div
            key={a.id}
            className={`flex items-center gap-3 rounded-xl bg-card p-2 ${i === 0 ? "border-2 border-primary/60" : "border border-border"}`}
          >
            <img src={a.image} alt="" loading="lazy" className="size-9 rounded-lg object-cover" />
            <div className="min-w-0">
              <p className="truncate font-display text-[13px] font-semibold text-foreground">
                {a.title}
              </p>
              <p className="truncate text-[11px] text-muted-foreground">{a.artist}</p>
            </div>
          </div>
        ))}
      </div>
    ),
  },
  {
    title: "Hear their stories",
    body: "Stop in front of a work and the guide introduces it: short, spoken, with something to look for.",
    ui: (
      <div className="rounded-xl border border-border bg-card p-3.5">
        <div className="flex h-3 items-center gap-[3px]" aria-hidden="true">
          {[8, 12, 14, 10, 7].map((h, i) => (
            <span key={i} className="w-[2px] rounded-full bg-primary" style={{ height: h }} />
          ))}
        </div>
        <p className="mt-2 text-[13px] font-medium leading-snug text-foreground">
          Look at the woman with the parasol, then find the small monkey by her feet…
        </p>
      </div>
    ),
  },
  {
    title: "Ask, and follow your curiosity",
    body: "Speak, type, or tap a suggested question. What you ask shapes what it suggests next.",
    ui: (
      <div className="space-y-2">
        {["Who was Seurat?", "How was it painted?"].map((q) => (
          <div
            key={q}
            className="rounded-full border border-border bg-card px-3.5 py-2 text-[13px] font-medium text-foreground"
          >
            {q}
          </div>
        ))}
      </div>
    ),
  },
];

export function Idea() {
  return (
    <div id="idea">
      {/* ── The problem ── */}
      <section aria-labelledby="problem-title" className="bg-paper-deep/60 py-24 sm:py-32">
        <div className="mx-auto max-w-[1320px] px-5 sm:px-8">
          <Reveal className="grid gap-8 lg:grid-cols-12">
            <h2
              id="problem-title"
              className="site-display text-[clamp(2.5rem,5.4vw,4.75rem)] leading-[0.98] text-night text-balance lg:col-span-7"
            >
              Beautiful art. <em>Stories left undiscovered.</em>
            </h2>
            <p className="max-w-md self-end text-[17px] leading-relaxed text-night/70 lg:col-span-4 lg:col-start-9">
              A visit to a gallery can be surprisingly passive. Not for everyone: some visitors are
              happy finding things out on their own. But often enough that it matters.
            </p>
          </Reveal>

          <Reveal as="figure" className="mt-14 sm:mt-20">
            <div className="relative -mx-5 sm:mx-0">
              <img
                src={jatte.url}
                alt="A Sunday on La Grande Jatte by Georges Seurat: Parisians relaxing on a riverbank, painted in small dots of colour."
                width={1920}
                height={1278}
                loading="lazy"
                className="block h-auto w-full bg-paper-deep"
              />
              <Pin n="A" x={73.6} y={76} label="A: a small monkey on a leash" />
            </div>
            <Caption
              className="mt-3"
              artist="Georges Seurat"
              title="A Sunday on La Grande Jatte"
              year="1884–86"
              where="Art Institute of Chicago"
            />
          </Reveal>

          <ol className="mt-16 grid gap-12 sm:mt-20 md:grid-cols-3 md:gap-0">
            {PROBLEMS.map((p, i) => (
              <Reveal
                as="li"
                key={p.n}
                delay={i * 120}
                className={`flex flex-col md:px-8 ${i === 0 ? "md:pl-0" : "md:border-l md:border-rule"} ${i === 2 ? "md:pr-0" : ""}`}
              >
                <span className="site-figure text-[56px] leading-none text-clay">{p.n}</span>
                <h3 className="site-display mt-5 text-[26px] leading-tight text-night">
                  {p.title}
                </h3>
                <p className="mt-3 text-[16px] leading-relaxed text-night/70">{p.body}</p>
                <div className="mt-6 border-t border-rule pt-5 md:mt-auto">{p.artifact}</div>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      {/* ── The answer ── */}
      <section aria-labelledby="solution-title" className="bg-paper py-24 sm:py-32">
        <div className="mx-auto max-w-[1320px] px-5 sm:px-8">
          <Reveal className="max-w-4xl">
            <Label>The companion</Label>
            <h2
              id="solution-title"
              className="site-display mt-5 text-[clamp(2.5rem,5.4vw,4.75rem)] leading-[0.98] text-night text-balance"
            >
              A museum experience that moves with <em>your curiosity.</em>
            </h2>
            <p className="mt-7 max-w-2xl text-[17px] leading-relaxed text-night/70 sm:text-lg">
              Tell the guide how you like to visit. It introduces the works in the room, tells their
              stories as you stop in front of them, and answers whatever you want to know. Then you
              put the phone away and look.
            </p>
          </Reveal>

          <ol className="relative mt-16 grid gap-10 sm:grid-cols-2 lg:mt-24 lg:grid-cols-4 lg:gap-8">
            {/* The thread through the four steps */}
            <span
              aria-hidden="true"
              className="absolute left-0 right-0 top-[15px] hidden h-px bg-rule lg:block"
            />
            {STEPS.map((s, i) => (
              <Reveal as="li" key={s.title} delay={i * 110} className="relative flex flex-col">
                <span className="relative z-10 grid size-[31px] place-items-center rounded-full border border-night bg-paper text-[12px] font-semibold text-night">
                  {i + 1}
                </span>
                <h3 className="site-display mt-6 text-[24px] leading-tight text-night">
                  {s.title}
                </h3>
                <p className="mt-2.5 text-[15px] leading-relaxed text-night/70">{s.body}</p>
                {/* A fragment of the app's own interface for this step */}
                <div
                  className="mt-6 rounded-2xl bg-background p-4 ring-1 ring-rule"
                  aria-hidden="true"
                >
                  {s.ui}
                </div>
              </Reveal>
            ))}
          </ol>

          <Reveal className="mt-14 flex max-w-3xl gap-4 border-l-2 border-clay/70 pl-5 text-[15px] leading-relaxed text-night/75">
            <p>
              <span className="site-label mr-2 text-clay">In development</span>
              Planning a whole visit around the time you have, say 30 or 60 minutes, is the next
              step we’re building. Today, the guide adapts how long it spends at each work.
            </p>
          </Reveal>
        </div>
      </section>
    </div>
  );
}
