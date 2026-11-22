// The product website: what the companion is, why, and the app itself to try.
// The app's visitor flow lives at /navigation; the original start page is at /gallery.
import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { SiteHeader } from "@/components/site/SiteHeader";
import { Hero } from "@/components/site/Hero";
import { Idea } from "@/components/site/Idea";
import { ExperienceDemo } from "@/components/site/ExperienceDemo";
import { Difference } from "@/components/site/Difference";
import { Research } from "@/components/site/Research";
import { FinalCta, Museums, SiteFooter } from "@/components/site/Closing";
import temeraire from "@/assets/site-fighting-temeraire-1920.jpg.asset.json";

const TITLE = "Muse Me — There’s more to every artwork";
const DESCRIPTION =
  "A museum companion that introduces the works worth seeing, tells their stories and answers your questions, by voice or text, at your own pace.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      // The website, unlike the app, lets visitors zoom.
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "theme-color", content: "#f3eee5" },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:image", content: temeraire.url },
    ],
    links: [{ rel: "preload", as: "image", href: temeraire.url }],
  }),
  component: Website,
});

function Website() {
  // Smooth scrolling to the sections, for the website only (the app's screens scroll their own way).
  useEffect(() => {
    document.documentElement.classList.add("site");
    return () => document.documentElement.classList.remove("site");
  }, []);

  return (
    <div className="min-h-screen bg-paper text-night antialiased">
      <a
        href="#experience"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-night focus:px-4 focus:py-2 focus:text-paper"
      >
        Skip to the interactive demo
      </a>
      <SiteHeader />
      <main>
        <Hero />
        <Idea />
        <ExperienceDemo />
        <Difference />
        <Research />
        <Museums />
        <FinalCta />
      </main>
      <SiteFooter />
    </div>
  );
}
