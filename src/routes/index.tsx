import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { enterPage } from "@/lib/visit-timing";
import { chooseProvider } from "@/lib/ai-provider";
import { hangRoom, type Hanging, type Wall } from "@/lib/museum";

// three.js is large, so the 3D room only loads once the visitor presses Start.
const MuseumScene = lazy(() => import("@/components/museum/MuseumScene"));

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Whisper — Personal Museum Audio Guide" },
      { name: "description", content: "Walk into a small gallery and let an AI guide talk you through the art." },
      { property: "og:title", content: "Whisper — Personal Museum Audio Guide" },
      { property: "og:description", content: "An immersive, conversational museum audio guide." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  const [started, setStarted] = useState(false);

  // Pick the AI backend while the visitor reads the landing page; it stays fixed for the visit.
  useEffect(() => { void chooseProvider(); }, []);
  useEffect(() => { if (!started) enterPage("landing"); }, [started]);

  return started ? <Museum /> : <Landing onStart={() => setStarted(true)} />;
}

function Landing({ onStart }: { onStart: () => void }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <section className="settle mx-auto flex min-h-screen max-w-md flex-col px-6 pb-10 pt-14">
        <span className="font-display text-xl">Whisper</span>
        <h1 className="mt-16 font-display text-5xl leading-none text-balance">Step inside the gallery.</h1>
        <p className="mt-5 text-base text-muted-foreground text-pretty">
          Three works are waiting for you. Walk up to one and your guide will tell you about it — interrupt any time with a question.
        </p>
        <p className="mt-8 text-sm text-muted-foreground">Turn your sound on. Headphones help.</p>
        <div className="mt-auto pt-10">
          <Button onClick={onStart} className="h-12 w-full rounded-full bg-primary text-primary-foreground hover:bg-primary/90">
            Start <span aria-hidden="true">→</span>
          </Button>
        </div>
      </section>
    </div>
  );
}

function Museum() {
  const [hangings] = useState(hangRoom);
  const [destination, setDestination] = useState<Wall | null>(null);
  const [viewing, setViewing] = useState<Hanging | null>(null);

  useEffect(() => {
    if (viewing) enterPage("artwork", { artwork: viewing.art.title, wall: viewing.wall });
    else enterPage("museum", { layout: hangings.map((h) => `${h.wall}:${h.art.id}`).join(",") });
  }, [viewing, hangings]);

  return (
    <div className="fixed inset-0 bg-[#1d1916]">
      <Suspense fallback={<div className="grid h-full place-items-center"><span className="size-2 animate-pulse rounded-full bg-primary" /></div>}>
        <MuseumScene
          hangings={hangings}
          destination={destination}
          onSelect={(wall) => { if (!viewing) setDestination(wall); }}
          onArrive={(wall) => setViewing(hangings.find((h) => h.wall === wall)!)}
          paused={viewing !== null}
          intro
        />
      </Suspense>
      {viewing && (
        <ArtworkView
          hanging={viewing}
          onBack={() => { setViewing(null); setDestination(null); }}
        />
      )}
    </div>
  );
}

function ArtworkView({ hanging, onBack }: { hanging: Hanging; onBack: () => void }) {
  const { art } = hanging;
  const scroller = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; left: number } | null>(null);
  // The painting always fills the screen height; anything wider than the screen scrolls sideways
  // (swipe, or drag with the mouse), starting from the middle.
  return (
    <section className="settle fixed inset-0 z-10 bg-black">
      <div
        ref={scroller}
        className="flex h-full w-full cursor-grab overflow-x-auto overflow-y-hidden [scrollbar-width:none] active:cursor-grabbing [&::-webkit-scrollbar]:hidden"
        onPointerDown={(e) => { if (e.pointerType === "mouse") drag.current = { x: e.clientX, left: e.currentTarget.scrollLeft }; }}
        onPointerMove={(e) => { if (drag.current) e.currentTarget.scrollLeft = drag.current.left - (e.clientX - drag.current.x); }}
        onPointerUp={() => { drag.current = null; }}
        onPointerLeave={() => { drag.current = null; }}
      >
        <img
          src={art.image}
          alt={art.title}
          draggable={false}
          onLoad={() => { const s = scroller.current; if (s) s.scrollLeft = (s.scrollWidth - s.clientWidth) / 2; }}
          className="m-auto h-full w-auto max-w-none select-none"
        />
      </div>
      <button
        onClick={onBack}
        aria-label="Back to the gallery"
        className="absolute left-4 top-4 grid size-11 place-items-center rounded-full bg-black/45 text-white backdrop-blur-md ring-1 ring-white/20 transition hover:bg-black/60"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M15 18l-6-6 6-6" />
        </svg>
      </button>
    </section>
  );
}
