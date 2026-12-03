// How it works, what sets Whisper apart, the offer to museums, the closing line and the footer.
import { SECTIONS } from "./SiteHeader";
import { APP_URL, Arrow, Phone, Reveal, SiteButton, Wordmark } from "./primitives";

// Screens from the live app, captured on a phone.
const STEPS = [
  {
    src: "/site/screen-quiz.webp",
    alt: "The app asks: Who is listening? A child, a teenager, an adult, or a family.",
    title: "Say who’s listening",
    body: "Four quick questions: who it’s for, how much detail, how long at each work, and the tone.",
  },
  {
    src: "/site/screen-profile.webp",
    alt: "The app offers a prompt to copy into ChatGPT, Claude or Gemini, and a box to paste the answer.",
    title: "Or bring your own AI",
    body: "Ask ChatGPT, Claude or Gemini how you like things explained, and paste the answer in.",
  },
  {
    src: "/site/screen-voice.webp",
    alt: "Voice mode on a dark screen, speaking about The Starry Night by Vincent van Gogh.",
    title: "Put the phone away",
    body: "Pick the room and the painting. The guide talks in your earbuds while the screen stays dark.",
  },
  {
    src: "/site/screen-artwork.webp",
    alt: "The Starry Night in the app, with the guide's text and three suggested questions.",
    title: "Ask what you want",
    body: "Speak, type, or tap a suggestion. The next suggestions follow from what you asked.",
  },
];

export function HowItWorks() {
  return (
    <section id="how" aria-labelledby="how-title" className="bg-ink-soft py-24 text-bone sm:py-32">
      <div className="mx-auto max-w-[1320px] px-5 sm:px-8">
        <Reveal className="max-w-2xl">
          <h2 id="how-title" className="site-h text-[clamp(2.2rem,4.4vw,3.6rem)]">
            How it works
          </h2>
          <p className="mt-4 text-[17px] leading-relaxed text-bone/65">
            A minute of setup, then the guide does the talking. These are screens from the app as it
            is today.
          </p>
        </Reveal>

        <ol className="mt-14 grid gap-x-6 gap-y-14 sm:grid-cols-2 lg:mt-20 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <Reveal as="li" key={s.title} delay={i * 90} className="flex flex-col">
              <Phone src={s.src} alt={s.alt} className="mx-auto w-full max-w-[270px]" />
              <div className="mx-auto mt-7 w-full max-w-[270px]">
                <h3 className="text-[19px] font-semibold tracking-tight">
                  <span className="mr-2 text-bone/35">{i + 1}</span>
                  {s.title}
                </h3>
                <p className="mt-2 text-[15px] leading-relaxed text-bone/60">{s.body}</p>
              </div>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}

const DIFFERENT = [
  {
    title: "You can talk back",
    body: "An audio guide plays a recording. Whisper is a conversation: stop it, ask something, and it answers about the painting you’re standing at.",
  },
  {
    title: "It adjusts as you go",
    body: "Each question tells it a little more about what interests you, and the next painting is explained with that in mind. It isn’t set once at the start.",
  },
  {
    title: "It starts from what your AI knows",
    body: "If ChatGPT, Claude or Gemini already knows how you like things explained, one paste is enough to skip the setup.",
  },
  {
    title: "Your eyes stay on the painting",
    body: "It’s made to be used by voice, with the screen dark and the phone in your pocket.",
  },
  {
    title: "Nothing to install",
    body: "It runs in the phone’s browser. A link or a QR code at the entrance is all a visitor needs.",
  },
];

export function Why() {
  return (
    <section id="why" aria-labelledby="why-title" className="bg-bone py-24 text-ink sm:py-32">
      <div className="mx-auto max-w-[1320px] px-5 sm:px-8">
        <Reveal className="max-w-2xl">
          <h2 id="why-title" className="site-h text-[clamp(2.2rem,4.4vw,3.6rem)]">
            Why Whisper
          </h2>
          <p className="mt-4 text-[17px] leading-relaxed text-ink/65">
            Audio guides have been around for decades, and a few companies now make AI guides for
            museums. This is what we do differently.
          </p>
        </Reveal>
        <ul className="mt-14 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:mt-20 lg:grid-cols-3 xl:grid-cols-5">
          {DIFFERENT.map((d, i) => (
            <Reveal as="li" key={d.title} delay={i * 70} className="border-t border-ink/20 pt-5">
              <h3 className="text-[19px] font-semibold leading-snug tracking-tight">{d.title}</h3>
              <p className="mt-2.5 text-[15px] leading-relaxed text-ink/65">{d.body}</p>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function Museums() {
  return (
    <section
      id="museums"
      aria-labelledby="museums-title"
      className="border-t border-ink/10 bg-bone pb-24 pt-20 text-ink sm:pb-32"
    >
      <div className="mx-auto grid max-w-[1320px] gap-10 px-5 sm:px-8 lg:grid-cols-12">
        <Reveal className="lg:col-span-4">
          <h2 id="museums-title" className="site-h text-[clamp(2.2rem,4.4vw,3.6rem)]">
            For museums
          </h2>
        </Reveal>
        <Reveal className="max-w-2xl lg:col-span-7 lg:col-start-6">
          <p className="text-[clamp(1.3rem,2vw,1.6rem)] font-medium leading-snug tracking-tight">
            Whisper works from what a museum already has: curator notes, audio guide scripts and
            wall texts.
          </p>
          <p className="mt-5 text-[17px] leading-relaxed text-ink/65">
            The guide is given those texts for every work, so its answers start from what your
            curators wrote. To set up a room we need the works, their texts and a rough floor plan.
            We’re looking for museums that would like to try it with their visitors.
          </p>
        </Reveal>
      </div>
    </section>
  );
}

export function FinalCta() {
  return (
    <section aria-labelledby="final-title" className="bg-ink py-28 text-bone sm:py-40">
      <Reveal className="mx-auto max-w-[1320px] px-5 text-center sm:px-8">
        <h2 id="final-title" className="site-h mx-auto max-w-4xl text-[clamp(2.6rem,6vw,5.2rem)]">
          Your next museum visit could be different.
        </h2>
        <div className="mt-10 flex justify-center">
          <SiteButton href={APP_URL}>
            Try the app <Arrow />
          </SiteButton>
        </div>
        <p className="mt-5 text-[14px] text-bone/45">
          Opens in your browser. You can try it at home with the demo gallery.
        </p>
      </Reveal>
    </section>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-white/[0.07] bg-ink text-bone/55">
      <div className="mx-auto flex max-w-[1320px] flex-col gap-10 px-5 py-14 sm:px-8 md:flex-row md:items-start md:justify-between">
        <div>
          <Wordmark />
          <p className="mt-4 max-w-xs text-[14px] leading-relaxed">
            A museum guide you can talk to.
          </p>
        </div>
        <nav aria-label="Footer">
          <ul className="flex flex-wrap gap-x-7 gap-y-3 text-[14px]">
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="site-link hover:text-bone">
                  {s.label}
                </a>
              </li>
            ))}
            <li>
              <a href={APP_URL} className="site-link text-bone">
                Try the app
              </a>
            </li>
          </ul>
        </nav>
        <p className="max-w-xs text-[12px] leading-relaxed text-bone/40">
          The Starry Night, Vincent van Gogh, 1889, Museum of Modern Art, New York. Public domain.
        </p>
      </div>
    </footer>
  );
}
