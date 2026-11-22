// Why use this rather than a traditional audio guide or a general chatbot: four design choices,
// stated as choices, with the app's hands-free screen as the example of the last one.
import { EarbudsScreen } from "@/components/museum/EarbudsScreen";
import { DEMO_HANGINGS, TEMERAIRE } from "@/lib/site/demo-content";
import { Label, PhoneFrame, Reveal } from "./primitives";

const noop = () => {};

const POINTS = [
  {
    title: "Personalised exploration",
    body: "It adapts to your interests and pace. Tell it who’s listening and how much detail you want, and the questions you ask keep refining it.",
    vs: "A recorded tour is the same for everyone.",
  },
  {
    title: "Natural interaction",
    body: "Ask your own questions, by voice or text, or tap a suggestion. Interrupt whenever you like.",
    vs: "No fixed sequence of numbered tracks.",
  },
  {
    title: "Curated context",
    body: "Answers start from curator notes for each work, and background research draws on museum sources.",
    vs: "A general chatbot doesn’t know which room you’re in, or what hangs next to the work.",
  },
  {
    title: "Made for the gallery",
    body: "Headphones in, phone away. A dark, hands-free screen for walking; the guide speaks when you stop at a work.",
    vs: "Designed to send your attention back to the art.",
  },
];

export function Difference() {
  return (
    <section id="difference" aria-labelledby="difference-title" className="bg-paper py-24 sm:py-32">
      <div className="mx-auto grid max-w-[1320px] gap-16 px-5 sm:px-8 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-7">
          <Reveal>
            <Label>Why it’s different</Label>
            <h2
              id="difference-title"
              className="site-display mt-5 text-[clamp(2.5rem,5.4vw,4.75rem)] leading-[0.98] text-night"
            >
              More than an <em>audio guide.</em>
            </h2>
          </Reveal>

          <dl className="mt-14 grid gap-x-10 sm:grid-cols-2">
            {POINTS.map((p, i) => (
              <Reveal key={p.title} delay={(i % 2) * 100} className="border-t border-rule py-7">
                <dt className="site-display text-[24px] leading-tight text-night">{p.title}</dt>
                <dd className="mt-3 text-[15px] leading-relaxed text-night/70">{p.body}</dd>
                <dd className="mt-4 text-[13px] italic leading-relaxed text-stone">{p.vs}</dd>
              </Reveal>
            ))}
          </dl>

          <Reveal className="mt-6 max-w-xl text-[13px] leading-relaxed text-stone">
            <p>
              These are the choices we designed around. We haven’t shown that the companion is
              better than every audio guide or general-purpose assistant; our tests so far are early
              and small (see the research below).
            </p>
          </Reveal>
        </div>

        {/* The app's hands-free screen: what a visitor's phone shows while it's in their pocket. */}
        <Reveal className="flex flex-col items-center lg:col-span-4 lg:col-start-9 lg:pt-28">
          <div className="[--earbuds-s:0.82] sm:[--earbuds-s:0.86]">
            <PhoneFrame scale="var(--earbuds-s)" dark inert>
              <EarbudsScreen
                active={false}
                caption="That’s a steam tug, and it’s doing the real work: towing the Temeraire to the breaker’s yard."
                speaking
                onStop={noop}
                roomNumber={3}
                roomName="Light & Water"
                hangings={DEMO_HANGINGS}
                activeHanging={DEMO_HANGINGS.find((h) => h.art.id === TEMERAIRE.id) ?? null}
              />
            </PhoneFrame>
          </div>
          <p className="mt-5 max-w-[19rem] text-center text-[13px] leading-relaxed text-stone">
            Hands-free mode, the app’s default during a tour. You don’t need to look at it.
          </p>
        </Reveal>
      </div>
    </section>
  );
}
