// A CSV log of the tracking, to debug walks and measure accuracy afterwards: every step and
// decision, plus regular samples in between.
import type { DeadReckoning } from "./pdr.ts";

const COLUMNS = [
  "time_ms",
  "event",
  "state",
  "compass_deg",
  "heading_deg",
  "step_signal",
  "turn_rate_dps",
  "steps",
  "ignored_steps",
  "x_m",
  "y_m",
  "nearest",
  "nearest_m",
] as const;
const MAX_ROWS = 50000;

export class NavigationLog {
  private rows: string[][] = [];
  private origin: number | null = null;

  add(time: number, event: string, t: DeadReckoning) {
    this.origin ??= time;
    const nearest = [...t.targets()].sort((a, b) => a.distance - b.distance)[0];
    const n = (v: number | null | undefined, digits: number) =>
      v === null || v === undefined ? "" : v.toFixed(digits);
    this.rows.push([
      String(Math.round(time - this.origin)),
      event,
      t.state(time),
      n(t.compassHeading, 1),
      n(t.heading, 1),
      n(t.stepLevel, 3),
      n(t.turnRate, 0),
      String(t.steps),
      String(t.ignoredSteps),
      n(t.position.x, 3),
      n(t.position.y, 3),
      nearest?.id ?? "",
      n(nearest?.distance, 2),
    ]);
    if (this.rows.length > MAX_ROWS) this.rows.shift();
  }

  get size() {
    return this.rows.length;
  }

  clear() {
    this.rows = [];
    this.origin = null;
  }

  csv(): string {
    const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
    return [COLUMNS.join(","), ...this.rows.map((r) => r.map(cell).join(","))].join("\n");
  }

  download() {
    downloadFile(`navigation-${stamp()}.csv`, this.csv(), "text/csv");
  }
}

export const stamp = () => new Date().toISOString().replace(/[:.]/g, "-");

// Saves text as a file (on iPhone: opens the share sheet / Files).
export function downloadFile(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
