// RoomLocatorView: the step between setup and the tour. A short "locating" pause, then the room
// the visitor is in with the works of the room plan, and the start of the tour (with or without
// voice). Supports swiping horizontally between gallery rooms.
import { useEffect, useRef, useState } from "react";
import { GALLERY_ROOMS, type RoomDefinition } from "@/config/room";
import { artworks as activeArtworks, archivedArtworks, type Artwork } from "@/lib/artworks";

const CATALOGUE: Artwork[] = [...activeArtworks, ...archivedArtworks];

export type RoomInfo = {
  number: number;
  name: string;
  period: string;
};

type RoomLocatorProps = {
  room: RoomInfo;
  artworks: Artwork[];
  onStart: (voice: boolean) => void;
  onSelectRoom?: (room: RoomDefinition) => void;
};

export function RoomLocatorView({
  room: initialRoom,
  artworks: initialArtworks,
  onStart,
  onSelectRoom,
}: RoomLocatorProps) {
  const [locating, setLocating] = useState(true);
  const initialIndex = GALLERY_ROOMS.findIndex((r) => r.label.number === initialRoom.number);
  const [activeRoomIndex, setActiveRoomIndex] = useState(initialIndex >= 0 ? initialIndex : 0);
  const carouselRef = useRef<HTMLDivElement>(null);

  // A quick 1.2 s "locating" pause before the room is shown.
  useEffect(() => {
    const timer = setTimeout(() => setLocating(false), 1200);
    return () => clearTimeout(timer);
  }, []);

  // Scroll to active room when locator completes
  useEffect(() => {
    if (!locating && carouselRef.current) {
      const el = carouselRef.current;
      el.scrollTo({ left: activeRoomIndex * el.clientWidth, behavior: "instant" });
    }
  }, [locating, activeRoomIndex]);

  const handleScroll = () => {
    const el = carouselRef.current;
    if (!el || !el.clientWidth) return;
    const nextIndex = Math.round(el.scrollLeft / el.clientWidth);
    if (nextIndex !== activeRoomIndex && nextIndex >= 0 && nextIndex < GALLERY_ROOMS.length) {
      setActiveRoomIndex(nextIndex);
      const selected = GALLERY_ROOMS[nextIndex];
      if (selected && onSelectRoom) {
        onSelectRoom(selected);
      }
    }
  };

  const scrollToRoom = (index: number) => {
    const el = carouselRef.current;
    if (el) {
      el.scrollTo({ left: index * el.clientWidth, behavior: "smooth" });
      setActiveRoomIndex(index);
      const selected = GALLERY_ROOMS[index];
      if (selected && onSelectRoom) {
        onSelectRoom(selected);
      }
    }
  };

  return (
    <div className="fixed inset-0 flex flex-col bg-background text-foreground select-none overflow-y-auto">
      <div className="mx-auto flex min-h-full w-full max-w-md flex-col justify-between px-6 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
        {locating ? (
          /* ── Scanning Animation ── */
          <div className="settle my-auto flex flex-col items-center text-center">
            <div className="relative flex size-28 items-center justify-center">
              <span className="absolute size-28 animate-ping rounded-full bg-primary/20 duration-1000" />
              <span className="absolute size-20 rounded-full bg-primary/25" />
              <div className="relative grid size-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg">
                <svg
                  width="26"
                  height="26"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                  <circle cx="12" cy="10" r="3" />
                </svg>
              </div>
            </div>

            <h2 className="mt-8 font-display text-2xl font-semibold tracking-tight text-foreground">
              Locating your gallery…
            </h2>
            <p className="mt-2 text-sm text-muted-foreground font-normal">
              Connecting to museum beacons
            </p>
          </div>
        ) : (
          /* ── Detected Room & Swipeable Room Selector ── */
          <div className="settle my-auto flex flex-col justify-between py-4">
            <div className="text-center">
              <div className="mx-auto inline-flex items-center gap-2 rounded-full bg-emerald-500/10 px-3.5 py-1.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-500/20">
                <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>Gallery beacon detected</span>
              </div>

              {/* Room Swipe Navigation Dots */}
              <div
                className="mt-4 flex items-center justify-center gap-1.5"
                aria-label="Room selection dots"
              >
                {GALLERY_ROOMS.map((r, idx) => (
                  <button
                    key={r.label.number}
                    type="button"
                    onClick={() => scrollToRoom(idx)}
                    aria-label={`Switch to Room ${r.label.number}`}
                    className={`transition-all ${
                      idx === activeRoomIndex
                        ? "h-2 w-7 rounded-full bg-primary"
                        : "size-2 rounded-full bg-muted hover:bg-muted-foreground/40"
                    }`}
                  />
                ))}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">Swipe left/right to switch rooms</p>
            </div>

            {/* ── Swipeable Carousel of Rooms ── */}
            <div
              ref={carouselRef}
              onScroll={handleScroll}
              className="mt-4 flex snap-x snap-mandatory overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {GALLERY_ROOMS.map((roomDef) => {
                const roomArtworks = roomDef.room.artworks
                  .map((a) =>
                    CATALOGUE.find(
                      (c) =>
                        c.title.toLowerCase() === a.name.toLowerCase() ||
                        c.id === a.name.toLowerCase(),
                    ),
                  )
                  .filter((a): a is Artwork => Boolean(a));

                return (
                  <div
                    key={roomDef.label.number}
                    className="w-full shrink-0 snap-center snap-always px-1"
                  >
                    <div className="text-center">
                      <h2 className="mt-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        You are in Room {roomDef.label.number}
                      </h2>
                      <h1 className="mt-1 font-display text-3xl font-semibold uppercase tracking-tight text-foreground">
                        {roomDef.label.name}
                      </h1>
                      <p className="mt-1 text-sm text-muted-foreground font-normal">
                        {roomArtworks.length} artworks on display · {roomDef.label.period}
                      </p>
                    </div>

                    {/* Curated works card for this room */}
                    <div className="mt-5 rounded-2xl bg-card border border-border p-4 text-left shadow-xs">
                      <p className="text-xs font-bold uppercase tracking-wider text-primary">
                        Room {roomDef.label.number} Collection
                      </p>
                      <ul className="mt-3 flex flex-col gap-2.5">
                        {roomArtworks.map((art) => (
                          <li key={art.id} className="flex items-center gap-3">
                            <img
                              src={art.image}
                              alt=""
                              className="size-12 shrink-0 rounded-lg bg-muted object-cover border border-border"
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold leading-tight text-foreground truncate">
                                {art.title}
                              </p>
                              <p className="mt-0.5 text-xs text-muted-foreground truncate">
                                {art.artist}, {art.year}
                              </p>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-8 flex flex-col gap-3">
              <button
                type="button"
                onClick={() => onStart(true)}
                className="w-full rounded-full bg-primary py-4 text-center text-lg font-medium text-primary-foreground shadow-sm hover:bg-primary/90 active:scale-[0.98] transition"
              >
                Start Gallery Tour (Hands-Free)
              </button>
              <button
                type="button"
                onClick={() => onStart(false)}
                className="w-full rounded-full border border-border bg-card py-3.5 text-center text-base font-medium text-foreground hover:bg-muted active:scale-[0.98] transition"
              >
                Start without voice
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
