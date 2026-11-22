// How the product changed with what visitors told us: four rounds of research, each with what we
// heard and what we changed. Small samples, stated as such.
import { Label, Reveal } from "./primitives";

type Figure = { value: string; label: string; share?: number };

const ROUNDS: {
  stage: string;
  title: string;
  figures: Figure[];
  dots?: { total: number; filled: number; caption: string };
  quote?: string;
  learned: string;
}[] = [
  {
    stage: "Interviews",
    title: "Is the problem real?",
    figures: [],
    dots: {
      total: 9,
      filled: 5,
      caption: "5 of the 9 people we interviewed described the problem",
    },
    learned:
      "The other four were comfortable looking things up themselves or using existing tools. The problem is real, but not universal.",
  },
  {
    stage: "First prototype",
    title: "A virtual gallery test",
    figures: [
      {
        value: "92%",
        label: "preferred it, among participants who completed the test",
        share: 0.92,
      },
      { value: "63%", label: "completed the test", share: 0.63 },
      { value: "23%", label: "interaction rate", share: 0.23 },
    ],
    learned:
      "People liked the guide, but few interacted with it. Interaction had to become easier.",
  },
  {
    stage: "Usability interviews",
    title: "How do people want to ask?",
    figures: [
      { value: "86%", label: "were interested in the product", share: 0.86 },
      { value: "50%", label: "were comfortable speaking in public", share: 0.5 },
      { value: "43%", label: "wanted to interact actively", share: 0.43 },
    ],
    learned: "Voice alone wasn’t enough. We added typed questions and suggested questions.",
  },
  {
    stage: "Later prototype",
    title: "Asking, made easier",
    figures: [],
    quote: "Positive signals around question interaction.",
    learned:
      "Early signals around question interaction were positive. The sample was small and some observations were qualitative, so we treat them as direction, not proof.",
  },
];

export function Research() {
  return (
    <section
      id="research"
      aria-labelledby="research-title"
      className="border-y border-rule bg-paper-deep/60 py-24 sm:py-32"
    >
      <div className="mx-auto max-w-[1320px] px-5 sm:px-8">
        <Reveal className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <Label>Research</Label>
            <h2
              id="research-title"
              className="site-display mt-5 text-[clamp(2.5rem,5.4vw,4.75rem)] leading-[0.98] text-night"
            >
              Designed with <em>visitors</em> in mind.
            </h2>
          </div>
          <p className="max-w-md self-end text-[17px] leading-relaxed text-night/70 lg:col-span-4 lg:col-start-9">
            The companion has changed with every round of interviews and prototype tests. Here is
            what we heard, and what we changed.
          </p>
        </Reveal>

        <ol className="mt-16 grid gap-px overflow-hidden bg-rule sm:mt-20 md:grid-cols-2 xl:grid-cols-4">
          {ROUNDS.map((r, i) => (
            <Reveal
              as="li"
              key={r.stage}
              delay={(i % 4) * 90}
              className="flex flex-col bg-paper p-7 sm:p-8"
            >
              <p className="site-label text-clay">
                <span className="tabular-nums">0{i + 1}</span> · {r.stage}
              </p>
              <h3 className="site-display mt-4 text-[24px] leading-tight text-night">{r.title}</h3>

              {r.dots && (
                <div className="mt-7">
                  <div className="flex gap-1.5" aria-hidden="true">
                    {Array.from({ length: r.dots.total }, (_, d) => (
                      <span
                        key={d}
                        className={`size-3.5 rounded-full ${d < r.dots!.filled ? "bg-night" : "border border-night/35"}`}
                      />
                    ))}
                  </div>
                  <p className="mt-3 text-[14px] leading-snug text-night/80">{r.dots.caption}</p>
                </div>
              )}

              {r.quote && (
                <p className="site-display mt-7 text-[22px] italic leading-snug text-night/80">
                  {r.quote}
                  <span className="mt-3 block font-sans text-[13px] not-italic leading-snug text-stone">
                    Small sample; partly qualitative
                  </span>
                </p>
              )}

              {r.figures.length > 0 && (
                <dl className="mt-6 space-y-4">
                  {r.figures.map((f) => (
                    <div key={f.label}>
                      <div className="flex items-baseline gap-3">
                        <dt className="order-2 text-[13px] leading-snug text-night/70">
                          {f.label}
                        </dt>
                        <dd className="site-figure order-1 w-[3.3ch] shrink-0 text-[34px] leading-none text-night">
                          {f.value}
                        </dd>
                      </div>
                      {f.share !== undefined && (
                        <div className="mt-2 h-[2px] bg-rule" aria-hidden="true">
                          <div
                            className="h-full bg-night/70"
                            style={{ width: `${f.share * 100}%` }}
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </dl>
              )}

              <div className="mt-7 border-t border-rule pt-5 md:mt-auto">
                <p className="site-label text-[10px] text-stone">What it told us</p>
                <p className="mt-2 text-[14px] leading-relaxed text-night/80">{r.learned}</p>
              </div>
            </Reveal>
          ))}
        </ol>

        <p className="mt-6 max-w-3xl text-[13px] leading-relaxed text-stone">
          All figures come from small samples collected during development. They shaped our design
          decisions; they are not evidence of wide adoption or commercial viability.
        </p>
      </div>
    </section>
  );
}
