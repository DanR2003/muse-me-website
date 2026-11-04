// Pedestrian dead reckoning: known start, then each detected step moves the visitor one step
// length in the direction the phone points (it's held in the hand, pointing forward).
// Pure logic, no browser APIs, so it runs the same with real sensors, the simulator and tests.
import { angleDiff, bearing, distance, type RoomPlan, type Vec } from "./room.ts";

export type PdrSettings = {
  stepLength: number; // metres per step
  stepThreshold: number; // filtered acceleration (m/s²) that counts as a step's peak
  stepReset: number; // it must fall below this before the next step can count
  minStepInterval: number; // ms; faster "steps" are shaking, not walking
  headingSmoothing: number; // ms time constant of the heading filter
  walkingTimeout: number; // ms without a step after which the visitor is standing still
  maxTurnRate: number; // °/s; while the phone rotates faster, bumps are turning, not steps
  turnHold: number; // ms after such a turn during which steps are still ignored
};

export const DEFAULT_SETTINGS: PdrSettings = {
  stepLength: 0.7,
  stepThreshold: 1.2,
  stepReset: 0.6,
  minStepInterval: 300,
  headingSmoothing: 800,
  walkingTimeout: 1000,
  maxTurnRate: 90,
  turnHold: 400,
};

// Steps from the size of the phone's acceleration without gravity. The signal is low-pass
// filtered, and a step is counted when it rises above stepThreshold; it must then fall below
// stepReset before the next one counts (so one bump is never counted twice).
export class StepDetector {
  private filtered = 0;
  private armed = true;
  private lastStep = -Infinity;
  private lastSample: number | null = null;
  private peak = 0; // highest signal since the last step
  private trough = Infinity; // lowest signal since it fell below stepReset
  // For tuning: the previous step's peak and the lowest point before the latest step.
  stats: { previousPeak: number; trough: number } | null = null;
  constructor(private settings: PdrSettings) {}

  // A sample: time in ms and acceleration magnitude in m/s². True when it completes a step.
  push(time: number, magnitude: number): boolean {
    const dt = this.lastSample === null ? 16 : Math.min(100, Math.max(1, time - this.lastSample));
    this.lastSample = time;
    // ~4 Hz low-pass: keeps the walking rhythm (1.5–2.5 steps/s), removes hand jitter.
    const k = 1 - Math.exp(-dt / 40);
    this.filtered += k * (magnitude - this.filtered);
    this.peak = Math.max(this.peak, this.filtered);
    if (!this.armed) {
      if (this.filtered < this.settings.stepReset) this.armed = true;
      return false;
    }
    this.trough = Math.min(this.trough, this.filtered);
    if (
      this.filtered > this.settings.stepThreshold &&
      time - this.lastStep >= this.settings.minStepInterval
    ) {
      this.stats = { previousPeak: this.peak, trough: this.trough };
      this.peak = this.filtered;
      this.trough = Infinity;
      this.armed = false;
      this.lastStep = time;
      return true;
    }
    return false;
  }

  get level() {
    return this.filtered;
  }
}

// Compass heading smoothed over time. Averages directions as unit vectors, so 359° and 1° give
// 0°, not 180°.
export class HeadingFilter {
  private sx = 0;
  private sy = 0;
  private last: number | null = null;
  constructor(private settings: PdrSettings) {}

  push(time: number, degrees: number) {
    const r = (degrees * Math.PI) / 180;
    if (this.last === null) {
      this.sx = Math.sin(r);
      this.sy = Math.cos(r);
    } else {
      const k = 1 - Math.exp(-Math.max(0, time - this.last) / this.settings.headingSmoothing);
      this.sx += k * (Math.sin(r) - this.sx);
      this.sy += k * (Math.cos(r) - this.sy);
    }
    this.last = time;
  }

  get value(): number | null {
    if (this.last === null) return null;
    return ((((Math.atan2(this.sx, this.sy) * 180) / Math.PI) % 360) + 360) % 360;
  }
}

export type TrackState = "waiting" | "walking" | "standing";

export type TargetInfo = {
  id: string;
  name: string;
  distance: number; // metres from the estimated position
  bearing: number; // room direction to it, degrees clockwise from +y
  off: number; // how far the current walking direction is from it, -180..180
};

// The visitor's estimated position in the room. It stays on the start spot until the first step;
// from then on every step moves it. The compass heading at start defines the room's +y axis
// (the visitor stands on the start spot facing the far wall).
export class DeadReckoning {
  position: Vec;
  path: Vec[];
  steps = 0;
  lastStepAt: number | null = null;
  private reference: number | null = null; // compass heading that points along +y
  private detector: StepDetector;
  private headingFilter: HeadingFilter;
  private settings: PdrSettings;

  constructor(
    private room: RoomPlan,
    settings: PdrSettings = DEFAULT_SETTINGS,
  ) {
    // One shared copy, so configure() reaches the detector and the filter too.
    this.settings = { ...settings };
    this.detector = new StepDetector(this.settings);
    this.headingFilter = new HeadingFilter(this.settings);
    this.position = { ...room.start };
    this.path = [{ ...room.start }];
  }

  // Change thresholds or step length while tracking, without losing the position.
  configure(settings: Partial<PdrSettings>) {
    Object.assign(this.settings, settings);
  }

  // Back on the start spot, waiting for the first step. The current compass heading becomes
  // "forward", unless a known reference is given (the simulator's compass reads 0° forward).
  start(reference: number | null = this.headingFilter.value) {
    this.position = { ...this.room.start };
    this.path = [{ ...this.room.start }];
    this.steps = 0;
    this.ignoredSteps = 0;
    this.lastStepAt = null;
    this.reference = reference;
  }

  // Back on the start spot without re-defining "forward": they needn't face the far wall again.
  returnToStart() {
    this.position = { ...this.room.start };
    this.path.push({ ...this.room.start });
    this.lastStepAt = null;
  }

  // The visitor is known to be at this point (e.g. in front of an artwork): the position jumps
  // there, so errors from earlier steps don't carry over. The heading reference is kept.
  arriveAt(point: Vec) {
    this.position = { ...point };
    this.path.push({ ...point });
  }

  compassAccuracy: number | null = null; // degrees, when the phone reports it

  compass(time: number, degrees: number, accuracy: number | null = null) {
    this.headingFilter.push(time, degrees);
    this.reference ??= this.headingFilter.value;
    this.compassAccuracy = accuracy;
  }

  // The step signal around the latest step, for tuning the thresholds.
  get stepStats() {
    return this.detector.stats;
  }

  get forwardReference(): number | null {
    return this.reference;
  }

  get currentSettings(): PdrSettings {
    return { ...this.settings };
  }

  ignoredSteps = 0; // bumps that looked like steps but came while turning
  turnRate = 0; // latest rotation speed, °/s
  private lastTurnAt = -Infinity;

  // A sample from the sensors: the up-and-down acceleration (m/s²) and how fast the phone turns
  // (°/s). True when it was a step (and the position moved).
  motion(time: number, vertical: number, turnRate = 0): boolean {
    this.turnRate = turnRate;
    if (turnRate > this.settings.maxTurnRate) this.lastTurnAt = time;
    if (!this.detector.push(time, vertical)) return false;
    if (time - this.lastTurnAt <= this.settings.turnHold) {
      this.ignoredSteps++;
      return false;
    }
    this.step(time);
    return true;
  }

  get turning(): boolean {
    return this.turnRate > this.settings.maxTurnRate;
  }

  // One step in the current walking direction (also used by the simulator).
  step(time: number) {
    const h = this.heading ?? 0;
    const r = (h * Math.PI) / 180;
    this.position = {
      x: this.position.x + this.settings.stepLength * Math.sin(r),
      y: this.position.y + this.settings.stepLength * Math.cos(r),
    };
    this.path.push({ ...this.position });
    if (this.path.length > 2000) this.path.shift();
    this.steps++;
    this.lastStepAt = time;
  }

  // Walking direction in room coordinates, degrees clockwise from +y.
  get heading(): number | null {
    const h = this.headingFilter.value;
    if (h === null) return null;
    return (((h - (this.reference ?? h)) % 360) + 360) % 360;
  }

  get compassHeading(): number | null {
    return this.headingFilter.value;
  }

  get stepLevel(): number {
    return this.detector.level;
  }

  state(time: number): TrackState {
    if (this.lastStepAt === null) return "waiting";
    return time - this.lastStepAt <= this.settings.walkingTimeout ? "walking" : "standing";
  }

  targets(): TargetInfo[] {
    const h = this.heading ?? 0;
    return this.room.artworks.map((a) => {
      const b = bearing(this.position, a);
      return {
        id: a.id,
        name: a.name,
        distance: distance(this.position, a),
        bearing: b,
        off: angleDiff(b, h),
      };
    });
  }
}
