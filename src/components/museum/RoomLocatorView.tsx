// RoomLocatorView: Natural transition between setup and the gallery room.
// Simulates Bluetooth/Beacon indoor positioning with manual room selection.
import { useState, useEffect } from "react";

export type RoomInfo = {
  num: number;
  name: string;
  period: string;
  worksCount: number;
};

export const GALLERY_ROOMS: RoomInfo[] = [
  { num: 1, name: "RENAISSANCE MASTERS", period: "15th–16th Century", worksCount: 18 },
  { num: 2, name: "BAROQUE & ROCOCO", period: "17th–18th Century", worksCount: 22 },
  { num: 3, name: "DUTCH GOLDEN AGE", period: "17th Century", worksCount: 26 },
  { num: 4, name: "FRENCH IMPRESSIONISM", period: "Late 19th Century", worksCount: 24 },
  { num: 5, name: "MODERN MASTERS", period: "20th Century", worksCount: 30 },
];

type RoomLocatorProps = {
  onConfirmRoom: (room: RoomInfo) => void;
};

export function RoomLocatorView({ onConfirmRoom }: RoomLocatorProps) {
  const [locating, setLocating] = useState(true);
  const [selectedRoom, setSelectedRoom] = useState<RoomInfo>(GALLERY_ROOMS[2]!); // Default to Room 3
  const [isManualPicker, setIsManualPicker] = useState(false);

  // Simulate quick 1.4s indoor beacon location scan
  useEffect(() => {
    const timer = setTimeout(() => {
      setLocating(false);
    }, 1400);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="fixed inset-0 flex flex-col bg-white text-gray-900 select-none overflow-y-auto">
      <div className="mx-auto flex min-h-full w-full max-w-md flex-col justify-between px-6 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
        {locating ? (
          /* ── Scanning Animation ── */
          <div className="settle my-auto flex flex-col items-center text-center">
            {/* Animated Radar Pulse */}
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
            <p className="mt-2 text-sm text-gray-500 font-normal">
              Connecting to museum beacons
            </p>
          </div>
        ) : isManualPicker ? (
          /* ── Manual Room Picker ── */
          <div className="settle flex flex-1 flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pt-1">
                <h2 className="text-2xl font-bold text-gray-950">Choose Your Gallery</h2>
                <button
                  type="button"
                  onClick={() => setIsManualPicker(false)}
                  className="text-xs font-semibold text-gray-500 hover:text-gray-800"
                >
                  Cancel
                </button>
              </div>
              <p className="mt-1 text-sm text-gray-500">
                Select the room you are currently standing in:
              </p>

              <div className="mt-6 flex flex-col gap-3">
                {GALLERY_ROOMS.map((r) => {
                  const isSelected = selectedRoom.num === r.num;
                  return (
                    <button
                      key={r.num}
                      type="button"
                      onClick={() => setSelectedRoom(r)}
                      className={`flex items-center justify-between rounded-2xl p-4 text-left transition-all ${
                        isSelected
                          ? "border-2 border-[#1e295d] bg-blue-50/20 shadow-xs"
                          : "border-2 border-gray-200 bg-white hover:border-gray-300"
                      }`}
                    >
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-[#1e295d]">
                          Room {r.num}
                        </p>
                        <p className="text-base font-bold text-gray-950 mt-0.5">
                          {r.name}
                        </p>
                        <p className="text-xs text-gray-500">{r.period} · {r.worksCount} works</p>
                      </div>
                      {isSelected && (
                        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[#1e295d] text-white">
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="3"
                          >
                            <path d="M20 6 9 17l-5-5" />
                          </svg>
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-6">
              <button
                type="button"
                onClick={() => onConfirmRoom(selectedRoom)}
                className="w-full rounded-full bg-[#1e295d] py-4 text-center text-lg font-semibold text-white shadow-sm hover:bg-[#151c42] active:scale-[0.98] transition"
              >
                Enter Room {selectedRoom.num}
              </button>
            </div>
          </div>
        ) : (
          /* ── Detected Room Confirmation ── */
          <div className="settle my-auto flex flex-col justify-between py-6">
            <div className="text-center">
              {/* Location Badge */}
              <div className="mx-auto inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3.5 py-1.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>Gallery beacon detected</span>
              </div>

              <h2 className="mt-6 text-sm font-bold uppercase tracking-wider text-gray-500">
                You are in Room {selectedRoom.num}
              </h2>
              <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-gray-950">
                {selectedRoom.name}
              </h1>
              <p className="mt-3 text-base text-gray-600 font-normal">
                {selectedRoom.worksCount} artworks on display · {selectedRoom.period}
              </p>
            </div>

            {/* Room Card Preview */}
            <div className="mt-8 rounded-2xl bg-[#f4f2ec] p-5 text-left">
              <p className="text-xs font-bold uppercase tracking-wider text-[#1e295d]">
                Today's Curated Tour
              </p>
              <p className="mt-1.5 text-sm font-medium leading-relaxed text-gray-800">
                Your guide has selected 3 standout paintings in this room tailored to your preferences.
              </p>
            </div>

            {/* Bottom Actions */}
            <div className="mt-10 flex flex-col gap-3">
              <button
                type="button"
                onClick={() => onConfirmRoom(selectedRoom)}
                className="w-full rounded-full bg-[#1e295d] py-4 text-center text-lg font-semibold text-white shadow-sm hover:bg-[#151c42] active:scale-[0.98] transition"
              >
                Start Gallery Tour
              </button>

              <button
                type="button"
                onClick={() => setIsManualPicker(true)}
                className="py-2 text-center text-sm font-medium text-gray-500 hover:text-gray-800 transition"
              >
                Not in this room? Select manually
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

