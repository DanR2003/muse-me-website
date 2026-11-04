// Step 3: where the visitor is relative to the artworks. The guide names the next artwork to go
// to; this decides when the visitor is approaching an artwork and when they have arrived, and on
// arrival snaps the estimated position onto the artwork, so drift never adds up over more than one
// walk. Every zone is left further out than it is entered (hysteresis), so a wobbling estimate at
// the edge doesn't flicker. Pure logic, like pdr.ts.
import type { DeadReckoning } from "./pdr.ts";
import {
  angleDiff,
  bearing,
  distance,
  viewingSpot,
  type RoomArtwork,
  type RoomPlan,
  type Vec,
} from "./room.ts";

export type TourSettings = {
  approachRadius: number; // m from an artwork's spot: closer is "approaching"
  approachExit: number; // m: approaching ends only further out than this
  arriveRadius: number; // m: standing still closer than this (for arriveDwell) is "arrived"
  arriveExit: number; // m: arrived ends only further out than this
  arriveDwell: number; // ms of standing still inside arriveRadius before it counts
};

// Small, because the room is small and the artworks are close together.
export const DEFAULT_TOUR_SETTINGS: TourSettings = {
  approachRadius: 1.2,
  approachExit: 1.5,
  arriveRadius: 0.6,
  arriveExit: 0.9,
  arriveDwell: 1000,
};

export type TourStatus =
  { kind: "free" } | { kind: "approaching"; id: string } | { kind: "arrived"; id: string };

export type TourEvent = {
  time: number;
  type: "approaching" | "arrived" | "left" | "at_start";
  id: string; // artwork id, or "start"
  manual: boolean; // the visitor tapped "I'm here"
  offBy: number; // m between the estimated position and the spot, before snapping
};

// A switch to another artwork while approaching needs it this much closer (m).
const SWITCH_MARGIN = 0.2;

export class Tour {
  status: TourStatus = { kind: "free" };
  visited = new Set<string>();
  history: TourEvent[] = [];
  private dwell: { id: string; since: number } | null = null;
  private settings: TourSettings;

  constructor(
    readonly room: RoomPlan,
    settings: TourSettings = DEFAULT_TOUR_SETTINGS,
  ) {
    this.settings = { ...DEFAULT_TOUR_SETTINGS, ...pick(settings) };
  }

  configure(settings: Partial<TourSettings>) {
    Object.assign(this.settings, pick(settings));
  }

  get currentSettings(): TourSettings {
    return { ...this.settings };
  }

  // A new tour from the start spot.
  reset() {
    this.status = { kind: "free" };
    this.visited.clear();
    this.history = [];
    this.dwell = null;
  }

  // Where the guide sends the visitor next: the first artwork not visited yet, in room order.
  get target(): RoomArtwork | null {
    return this.room.artworks.find((a) => !this.visited.has(a.id)) ?? null;
  }

  spot(a: RoomArtwork): Vec {
    return viewingSpot(this.room, a);
  }

  // Distance and direction from the estimated position to an artwork's spot. `off` is how far
  // the walking direction is from it (-180..180, negative = to the left).
  toward(tracker: DeadReckoning, a: RoomArtwork) {
    const s = this.spot(a);
    const b = bearing(tracker.position, s);
    return {
      distance: distance(tracker.position, s),
      off: tracker.heading === null ? null : angleDiff(b, tracker.heading),
    };
  }

  // How far the current stand-still counts towards arriving, 0..1 (for a progress hint).
  dwellProgress(time: number): number {
    return this.dwell ? Math.min(1, (time - this.dwell.since) / this.settings.arriveDwell) : 0;
  }

  get dwellingAt(): string | null {
    return this.dwell?.id ?? null;
  }

  // Call regularly (a few times a second). Returns what changed.
  update(time: number, tracker: DeadReckoning): TourEvent[] {
    const s = this.settings;
    const events: TourEvent[] = [];
    const here = tracker.position;
    const near = this.room.artworks
      .map((a) => ({ a, d: distance(here, this.spot(a)) }))
      .sort((x, y) => x.d - y.d);
    const nearest = near[0];
    const dist = (id: string) => near.find((n) => n.a.id === id)?.d ?? Infinity;
    const emit = (type: TourEvent["type"], id: string, offBy: number) => {
      const e = { time, type, id, manual: false, offBy };
      events.push(e);
      this.remember(e);
    };

    // Leaving: only beyond the exit distance.
    if (this.status.kind === "arrived") {
      const { id } = this.status;
      const d = dist(id);
      if (d > s.arriveExit) {
        emit("left", id, d);
        this.status = d <= s.approachExit ? { kind: "approaching", id } : { kind: "free" };
      }
    } else if (this.status.kind === "approaching") {
      const d = dist(this.status.id);
      if (d > s.approachExit) {
        emit("left", this.status.id, d);
        this.status = { kind: "free" };
      }
    }

    // Approaching the nearest artwork (or switching to one that is clearly nearer).
    if (nearest && nearest.d <= s.approachRadius && this.status.kind !== "arrived") {
      const current = this.status.kind === "approaching" ? this.status.id : null;
      if (current !== nearest.a.id && (!current || nearest.d < dist(current) - SWITCH_MARGIN)) {
        this.status = { kind: "approaching", id: nearest.a.id };
        emit("approaching", nearest.a.id, nearest.d);
      }
    }

    // Arriving: standing still close to an artwork for arriveDwell.
    const still = tracker.state(time) !== "walking";
    const candidate =
      nearest && nearest.d <= s.arriveRadius && still && this.status.kind !== "arrived"
        ? nearest
        : null;
    if (!candidate) this.dwell = null;
    else if (this.dwell?.id !== candidate.a.id) this.dwell = { id: candidate.a.id, since: time };
    else if (time - this.dwell.since >= s.arriveDwell)
      events.push(this.arrive(time, tracker, candidate.a, false));

    return events;
  }

  // Manual override: "I'm here right now", on the start spot or at an artwork.
  imHere(time: number, tracker: DeadReckoning, place: string): TourEvent | null {
    if (place === "start") {
      const e: TourEvent = {
        time,
        type: "at_start",
        id: "start",
        manual: true,
        offBy: distance(tracker.position, this.room.start),
      };
      tracker.returnToStart();
      this.status = { kind: "free" };
      this.dwell = null;
      this.remember(e);
      return e;
    }
    const a = this.room.artworks.find((w) => w.id === place);
    return a ? this.arrive(time, tracker, a, true) : null;
  }

  private arrive(time: number, tracker: DeadReckoning, a: RoomArtwork, manual: boolean) {
    const spot = this.spot(a);
    const e: TourEvent = {
      time,
      type: "arrived",
      id: a.id,
      manual,
      offBy: distance(tracker.position, spot),
    };
    tracker.arriveAt(spot);
    this.status = { kind: "arrived", id: a.id };
    this.visited.add(a.id);
    this.dwell = null;
    this.remember(e);
    return e;
  }

  private remember(e: TourEvent) {
    this.history.push(e);
    if (this.history.length > 50) this.history.shift();
  }
}

// Only the tour's own keys (the page keeps all settings in one object).
function pick(s: Partial<TourSettings>): Partial<TourSettings> {
  const out: Partial<TourSettings> = {};
  for (const k of Object.keys(DEFAULT_TOUR_SETTINGS) as (keyof TourSettings)[])
    if (typeof s[k] === "number") out[k] = s[k];
  return out;
}
