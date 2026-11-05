// RoomLocatorView: the step between setup and the tour. A short "locating" pause, then the room
// the visitor is in with the works of the room plan, and the start of the tour (with or without
// voice). The tap on a start button is also what lets the phone play audio and read its sensors.
import { useEffect, useState } from "react";
import type { Artwork } from "@/lib/artworks";

export type RoomInfo = {
  num: number;
  name: string;
  period: string;
};

const GALLERY_ROOM: RoomInfo = { num: 3, name: "DUTCH GOLDEN AGE", period: "17th Century" };

type RoomLocatorProps = {
  room?: RoomInfo;
  artworks: Artwork[];
  onStart: (voice: boolean) => void;
};

export function RoomLocatorView({ room = GALLERY_ROOM, artworks, onStart }: RoomLocatorProps) {
  const [locating, setLocating] = useState(true);

  // A quick 1.4 s "locating" pause before the room is shown.
  useEffect(() => {
    const timer = setTimeout(() => setLocating(false), 1400);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="fixed inset-0 flex flex-col bg-white text-gray-900 select-none overflow-y-auto">
      <div className="mx-auto flex min-h-full w-full max-w-md flex-col justify-between px-6 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
        {locating ? (
          /* ── Scanning Animation ── */
          <div className="settle my-auto flex flex-col items-center text-center">
            <div className="relative flex size-28 items-center justify-center">
              <span className="absolute size-28 animate-ping rounded-full bg-[#1e295d]/10 duration-1000" />
              <span className="absolute size-20 rounded-full bg-[#1e295d]/15" />
              <div className="relative grid size-14 place-items-center rounded-full bg-[#1e295d] text-white shadow-lg">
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

            <h2 className="mt-8 text-2xl font-bold tracking-tight text-gray-950">
              Locating your gallery…
            </h2>
            <p className="mt-2 text-sm text-gray-500 font-normal">Connecting to museum beacons</p>
          </div>
        ) : (
          /* ── Detected Room ── */
          <div className="settle my-auto flex flex-col justify-between py-6">
            <div className="text-center">
              <div className="mx-auto inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3.5 py-1.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>Gallery beacon detected</span>
              </div>

              <h2 className="mt-6 text-sm font-bold uppercase tracking-wider text-gray-500">
                You are in Room {room.num}
              </h2>
              <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-gray-950">
                {room.name}
              </h1>
              <p className="mt-3 text-base text-gray-600 font-normal">
                {artworks.length} artworks on display · {room.period}
              </p>
            </div>

            {/* The works of the room plan */}
            <div className="mt-8 rounded-2xl bg-[#f4f2ec] p-5 text-left">
              <p className="text-xs font-bold uppercase tracking-wider text-[#1e295d]">
                Today's Curated Tour
              </p>
              <ul className="mt-3 flex flex-col gap-3">
                {artworks.map((art) => (
                  <li key={art.id} className="flex items-center gap-3">
                    <img
                      src={art.image}
                      alt=""
                      className="size-12 shrink-0 rounded-lg bg-gray-100 object-cover"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold leading-tight text-gray-950">{art.title}</p>
                      <p className="mt-0.5 text-xs text-gray-600">
                        {art.artist}, {art.year}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-10 flex flex-col gap-3">
              <button
                type="button"
                onClick={() => onStart(true)}
                className="w-full rounded-full bg-[#1e295d] py-4 text-center text-lg font-semibold text-white shadow-sm hover:bg-[#151c42] active:scale-[0.98] transition"
              >
                Start Gallery Tour
              </button>
              <button
                type="button"
                onClick={() => onStart(false)}
                className="w-full rounded-full border-2 border-gray-200 py-3.5 text-center text-base font-semibold text-gray-700 hover:border-gray-300 hover:bg-gray-50 active:scale-[0.98] transition"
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
