// A calibration walk that measures the room: from the start spot to an artwork, tap it, walk
// back to the start spot, tap "back", and repeat for every work. Each outward leg records where
// the work is (from the steps and the walking direction); each return leg shows how far the
// tracking drifted, since it should end exactly on the start spot again.
// Positions are in metres at the current step length: without a known distance they're really
// "your steps", which is consistent as long as the same person walks.
import { angleDiff, bearing, distance, type RoomPlan, type Vec } from "./room.ts";
import type { DeadReckoning, PdrSettings } from "./pdr.ts";

type StepRecord = {
  t: number; // seconds since the leg started
  heading: number | null; // walking direction, degrees clockwise from forward
  x: number; // position relative to the start spot, metres
  y: number;
  peak: number | null; // the step signal's previous peak (m/s²)
  trough: number | null; // its lowest point before this step (m/s²)
};

export type CalibrationLeg = {
  artwork: { id: string; name: string };
  durationS: number;
  steps: number;
  end: Vec; // where the work is, relative to the start spot (x right, y forward), metres
  distanceM: number; // straight-line distance from the start spot
  directionDeg: number | null; // from forward; + is to the right
  pathLengthM: number; // steps × step length
  straightness: number | null; // distance / path length; 1 = a straight walk
  medianStepIntervalMs: number | null;
  compassAccuracyDeg: number | null; // the iPhone's own estimate, mean over the leg
  stepTrace: StepRecord[];
  // The walk back: it should end on the start spot, so its end shows the drift.
  return: { steps: number; durationS: number; closureErrorM: number; end: Vec } | null;
};

const round = (v: number, digits = 2) => Math.round(v * 10 ** digits) / 10 ** digits;
const median = (values: number[]) => {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};
const signedDeg = (d: number) => round(angleDiff(d, 0), 1);

type Phase = "idle" | "outward" | "returning";

export class CalibrationRecorder {
  legs: CalibrationLeg[] = [];
  phase: Phase = "idle";
  private start: Vec = { x: 0, y: 0 };
  private startedAt = 0;
  private steps: StepRecord[] = [];
  private accuracy: number[] = [];

  // Tracking (re)started on the start spot: a new calibration.
  begin(time: number, room: RoomPlan) {
    this.legs = [];
    this.start = { ...room.start };
    this.open(time);
  }

  get active() {
    return this.phase !== "idle";
  }

  private open(time: number) {
    this.phase = "outward";
    this.startedAt = time;
    this.steps = [];
    this.accuracy = [];
  }

  step(time: number, tracker: DeadReckoning) {
    if (this.phase === "idle") return;
    const stats = tracker.stepStats;
    this.steps.push({
      t: round((time - this.startedAt) / 1000, 2),
      heading: tracker.heading === null ? null : signedDeg(tracker.heading),
      x: round(tracker.position.x - this.start.x, 3),
      y: round(tracker.position.y - this.start.y, 3),
      // The first step's "previous peak" is just noise before walking started.
      peak: stats && this.steps.length ? round(stats.previousPeak, 3) : null,
      trough: stats && Number.isFinite(stats.trough) ? round(stats.trough, 3) : null,
    });
  }

  // Regular samples while walking: only the compass accuracy is kept.
  sample(tracker: DeadReckoning) {
    if (this.phase === "outward" && tracker.compassAccuracy !== null)
      this.accuracy.push(tracker.compassAccuracy);
  }

  // The visitor tapped the work they're standing at: record where it is.
  arrive(time: number, artwork: { id: string; name: string }, tracker: DeadReckoning) {
    if (this.phase !== "outward") return null;
    const end = { x: tracker.position.x - this.start.x, y: tracker.position.y - this.start.y };
    const d = distance({ x: 0, y: 0 }, end);
    const pathLength = this.steps.length * tracker.currentSettings.stepLength;
    const intervals = this.steps.slice(1).map((s, i) => (s.t - this.steps[i]!.t) * 1000);
    const leg: CalibrationLeg = {
      artwork: { id: artwork.id, name: artwork.name },
      durationS: round((time - this.startedAt) / 1000, 1),
      steps: this.steps.length,
      end: { x: round(end.x), y: round(end.y) },
      distanceM: round(d),
      directionDeg: d > 0.05 ? signedDeg(bearing({ x: 0, y: 0 }, end)) : null,
      pathLengthM: round(pathLength),
      straightness: pathLength ? round(d / pathLength) : null,
      medianStepIntervalMs: intervals.length ? Math.round(median(intervals)!) : null,
      compassAccuracyDeg: this.accuracy.length
        ? round(this.accuracy.reduce((a, b) => a + b, 0) / this.accuracy.length, 1)
        : null,
      stepTrace: this.steps,
      return: null,
    };
    this.legs.push(leg);
    this.phase = "returning";
    this.startedAt = time;
    this.steps = [];
    return leg;
  }

  // Back on the start spot: note the drift, put the position back on the start spot (keeping
  // "forward" from the beginning), and start the next leg.
  backAtStart(time: number, tracker: DeadReckoning) {
    const leg = this.legs.at(-1);
    if (this.phase !== "returning" || !leg) return;
    const end = { x: tracker.position.x - this.start.x, y: tracker.position.y - this.start.y };
    leg.return = {
      steps: this.steps.length,
      durationS: round((time - this.startedAt) / 1000, 1),
      closureErrorM: round(distance({ x: 0, y: 0 }, end)),
      end: { x: round(end.x), y: round(end.y) },
    };
    tracker.returnToStart();
    this.open(time);
  }

  // Where each work is, averaged over its legs, relative to the start spot.
  measured() {
    const byId = new Map<string, CalibrationLeg[]>();
    for (const l of this.legs) byId.set(l.artwork.id, [...(byId.get(l.artwork.id) ?? []), l]);
    return [...byId.values()].map((legs) => {
      const x = legs.reduce((s, l) => s + l.end.x, 0) / legs.length;
      const y = legs.reduce((s, l) => s + l.end.y, 0) / legs.length;
      const d = Math.hypot(x, y);
      return {
        id: legs[0]!.artwork.id,
        name: legs[0]!.artwork.name,
        legs: legs.length,
        x: round(x),
        y: round(y),
        distanceM: round(d),
        directionDeg: d > 0.05 ? signedDeg(bearing({ x: 0, y: 0 }, { x, y })) : null,
        steps: round(legs.reduce((s, l) => s + l.steps, 0) / legs.length, 1),
      };
    });
  }

  // A room plan from the measurements: the start spot in the middle of the near end, each work
  // where the visitor stood to look at it (so no extra viewing distance).
  measuredRoom(room: RoomPlan): RoomPlan {
    const works = this.measured();
    const reach = Math.max(1, ...works.map((w) => Math.abs(w.x)));
    const width = round(2 * (reach + 0.5));
    const start = { x: round(width / 2), y: 0 };
    const known = new Map(works.map((w) => [w.id, w]));
    return {
      width,
      length: round(Math.max(1, ...works.map((w) => w.y)) + 0.5),
      start,
      viewingDistance: 0,
      artworks: room.artworks.flatMap((a) => {
        const w = known.get(a.id);
        return w ? [{ ...a, x: round(start.x + w.x), y: round(Math.max(0, w.y)) }] : [];
      }),
    };
  }

  report(room: RoomPlan, settings: PdrSettings, meta: Record<string, unknown> = {}) {
    const allSteps = this.legs.flatMap((l) => l.stepTrace);
    const peaks = allSteps.flatMap((s) => (s.peak === null ? [] : [s.peak]));
    const troughs = allSteps.flatMap((s) => (s.trough === null ? [] : [s.trough]));
    const closures = this.legs.flatMap((l) => (l.return ? [l.return.closureErrorM] : []));
    return {
      kind: "musi-navigation-room-calibration",
      version: 2,
      createdAt: new Date().toISOString(),
      ...meta,
      summary: {
        legs: this.legs.length,
        stepLengthUsedM: settings.stepLength,
        artworks: this.measured(),
        // How far from the start spot the tracking thought the visitor was after walking back.
        meanReturnErrorM: closures.length
          ? round(closures.reduce((a, b) => a + b, 0) / closures.length)
          : null,
        stepSignal: {
          lowestPeak: peaks.length ? Math.min(...peaks) : null,
          medianPeak: median(peaks),
          highestTrough: troughs.length ? Math.max(...troughs) : null,
          currentThreshold: settings.stepThreshold,
          currentReset: settings.stepReset,
        },
      },
      measuredRoom: this.legs.length ? this.measuredRoom(room) : null,
      settings,
      roomBefore: room,
      legs: this.legs,
    };
  }
}
