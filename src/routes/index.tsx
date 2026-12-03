// The product website. The app itself is published separately (see APP_URL).
import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import starry from "@/assets/art-starry-night.jpg";
import { SiteHeader } from "@/components/site/SiteHeader";
import { Story } from "@/components/site/Story";
import { FinalCta, HowItWorks, Museums, SiteFooter, Why } from "@/components/site/Sections";

const TITLE = "Whisper — There’s more to every artwork";
const DESCRIPTION =
  "A museum guide you can talk to. It tells you about the painting in front of you and answers whatever you ask, out loud or in writing.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      // The website, unlike the app, lets visitors zoom.
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "theme-color", content: "#11100e" },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:image", content: starry },
    ],
    links: [{ rel: "preload", as: "image", href: starry }],
  }),
  component: Website,
});

function Website() {
  // Smooth scrolling and the dark page colour, for the website only.
  useEffect(() => {
    document.documentElement.classList.add("site");
    return () => document.documentElement.classList.remove("site");
  }, []);

  return (
    <div className="min-h-screen bg-ink text-bone antialiased">
      <a
        href="#how"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-bone focus:px-4 focus:py-2 focus:text-ink"
      >
        Skip to how it works
      </a>
      <SiteHeader />
      <main>
        <Story />
        <HowItWorks />
        <Why />
        <Museums />
        <FinalCta />
      </main>
      <SiteFooter />
    </div>
  );
}
