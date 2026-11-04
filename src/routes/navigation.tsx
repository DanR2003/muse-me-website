// Real-life navigation, step 1: track where the visitor is in a real room from the phone's motion
// sensors (pedestrian dead reckoning). The AI guide is not involved yet.
import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { DEFAULT_ROOM, parseRoom, type RoomPlan, type Vec } from "@/lib/navigation/room";
import {
  DeadReckoning,
  DEFAULT_SETTINGS,
  type PdrSettings,
  type TrackState,
} from "@/lib/navigation/pdr";
import { requestSensors, subscribeSensors, type SensorStatus } from "@/lib/navigation/sensors";
import { NavigationLog } from "@/lib/navigation/log";

export const Route = createFileRoute("/navigation")({
  head: () => ({ meta: [{ title: "Real-life navigation — Whisper" }] }),
  component: Navigation,
});

const ROOM_KEY = "musi:room:v1";
const SETTINGS_KEY = "musi:pdr-settings:v1";

function loadRoom(): RoomPlan {
  try {
    const saved = localStorage.getItem(ROOM_KEY);
    return saved ? parseRoom(saved) : DEFAULT_ROOM;
  } catch {
    return DEFAULT_ROOM;
  }
}
function loadSettings(): PdrSettings {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}") };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

const STATUS_TEXT: Record<SensorStatus, string> = {
  idle: "",
  granted: "",
  denied: "Motion access was declined. Allow it in Safari's settings for this site, then reload.",
  unsupported: "This device has no motion sensors. Use the simulator below.",
  insecure: "Motion sensors need HTTPS. Open the deployed site, or use the simulator.",
};
const STATE_TEXT: Record<TrackState, string> = {
  waiting: "On the start spot: waiting for your first step",
  walking: "Walking",
  standing: "Standing still",
};

function Navigation() {
  const [room, setRoom] = useState<RoomPlan>(DEFAULT_ROOM);
  const [settings, setSettings] = useState<PdrSettings>(DEFAULT_SETTINGS);
  const tracker = useRef<DeadReckoning | null>(null);
  const log = useRef(new NavigationLog());
  const [status, setStatus] = useState<SensorStatus>("idle");
  const [simulating, setSimulating] = useState(false);
  const [, setFrame] = useState(0); // redraws the readouts ~10 times a second

  // Load the saved room and settings once in the browser (not during server rendering).
  useEffect(() => {
    const r = loadRoom();
    const s = loadSettings();
    setRoom(r);
    setSettings(s);
    tracker.current = new DeadReckoning(r, s);
  }, []);

  useEffect(() => {
    const id = setInterval(() => setFrame((f) => f + 1), 100);
    return () => clearInterval(id);
  }, []);

  const record = useCallback((event: string, time = performance.now()) => {
    if (tracker.current) log.current.add(time, event, tracker.current);
  }, []);
  const recordStep = useCallback(() => record("step"), [record]);

  // Real sensors: every motion sample may be a step; the log keeps 5 rows a second plus every step.
  useEffect(() => {
    if (status !== "granted") return;
    let lastRow = 0;
    return subscribeSensors({
      onMotion: (time, magnitude) => {
        const t = tracker.current;
        if (!t) return;
        if (t.motion(time, magnitude)) record("step", time);
        else if (time - lastRow >= 200) {
          lastRow = time;
          record("sample", time);
        }
      },
      onHeading: (time, degrees) => tracker.current?.compass(time, degrees),
    });
  }, [status, record]);

  const start = async () => {
    const result = await requestSensors();
    setStatus(result);
    if (result !== "granted") return;
    setSimulating(false);
    tracker.current?.start();
    record("start");
  };

  const backToStart = () => {
    tracker.current?.start();
    record("back_to_start");
  };

  const applySettings = (next: PdrSettings) => {
    setSettings(next);
    tracker.current?.configure(next);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    record("settings");
  };

  const applyRoom = (next: RoomPlan) => {
    setRoom(next);
    localStorage.setItem(ROOM_KEY, JSON.stringify(next));
    tracker.current = new DeadReckoning(next, settings);
    record("room");
  };

  const t = tracker.current;
  const now = performance.now();
  const targets = t ? [...t.targets()].sort((a, b) => a.distance - b.distance) : [];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-md px-5 pb-16 pt-8">
        <Link to="/" className="text-sm text-muted-foreground underline underline-offset-4">
          ← Back
        </Link>
        <h1 className="mt-4 font-display text-4xl leading-none">Real-life navigation</h1>
        <p className="mt-3 text-sm text-muted-foreground text-pretty">
          Stand on the start spot at the near end of the room and face the far wall. Hold the phone
          in your hand, pointing forward. Tap Start, then walk: your position stays on the start
          spot until your first step.
        </p>

        <div className="mt-5 flex gap-2">
          <Button onClick={() => void start()} className="h-11 flex-1 rounded-full">
            {status === "granted" ? "Restart from the start spot" : "Start tracking"}
          </Button>
          {status === "granted" && (
            <Button variant="outline" onClick={backToStart} className="h-11 rounded-full">
              Reset
            </Button>
          )}
        </div>
        {STATUS_TEXT[status] && (
          <p className="mt-3 rounded-md bg-muted p-3 text-sm">{STATUS_TEXT[status]}</p>
        )}

        {t && (
          <>
            <RoomMap room={room} tracker={t} />
            <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <Readout label="State" value={STATE_TEXT[t.state(now)]} wide />
              <Readout label="Steps" value={String(t.steps)} />
              <Readout
                label="Position"
                value={`x ${t.position.x.toFixed(2)} m · y ${t.position.y.toFixed(2)} m`}
              />
              <Readout
                label="Walking direction"
                value={t.heading === null ? "no compass yet" : `${signed(t.heading)}° from forward`}
              />
              <Readout
                label="Compass"
                value={t.compassHeading === null ? "—" : `${Math.round(t.compassHeading)}°`}
              />
            </div>

            <h2 className="mt-6 text-sm font-medium">Artworks</h2>
            <ul className="mt-2 divide-y rounded-md border text-sm">
              {targets.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 px-3 py-2">
                  <span className="truncate">{a.name}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    {a.distance.toFixed(1)} m · {direction(a.off)}
                  </span>
                </li>
              ))}
            </ul>

            <StepMeter level={t.stepLevel} settings={settings} />

            {status !== "granted" && (
              <Simulator
                tracker={t}
                active={simulating}
                onToggle={(on) => {
                  setSimulating(on);
                  if (on) {
                    t.start(0);
                    record("simulator_start");
                  }
                }}
                onStep={recordStep}
              />
            )}

            <SettingsPanel settings={settings} onChange={applySettings} />
            <RoomPanel room={room} onChange={applyRoom} />

            <div className="mt-6 flex items-center justify-between text-sm">
              <span className="text-muted-foreground">{log.current.size} log rows</span>
              <span className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => log.current.clear()}>
                  Clear
                </Button>
                <Button size="sm" onClick={() => log.current.download()}>
                  Download CSV
                </Button>
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const signed = (deg: number) => {
  const d = Math.round(deg > 180 ? deg - 360 : deg);
  return d > 0 ? `+${d}` : String(d);
};
function direction(off: number) {
  const d = Math.round(Math.abs(off));
  return d <= 10 ? "ahead" : `${d}° ${off > 0 ? "right" : "left"}`;
}

function Readout({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={wide ? "col-span-2" : ""}>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="tabular-nums">{value}</div>
    </div>
  );
}

// The room from above: the start end at the bottom, the far wall at the top.
function RoomMap({ room, tracker }: { room: RoomPlan; tracker: DeadReckoning }) {
  const pad = 0.6;
  const w = room.width + pad * 2;
  const h = room.length + pad * 2;
  // Room y grows away from the start end; on screen it grows upwards.
  const sx = (x: number) => x + pad;
  const sy = (y: number) => room.length - y + pad;
  const pt = (p: Vec) => `${sx(p.x).toFixed(3)},${sy(p.y).toFixed(3)}`;
  const p = tracker.position;
  const heading = tracker.heading;
  const grid = [];
  for (let x = 1; x < room.width; x++)
    grid.push(<line key={`x${x}`} x1={sx(x)} x2={sx(x)} y1={sy(0)} y2={sy(room.length)} />);
  for (let y = 1; y < room.length; y++)
    grid.push(<line key={`y${y}`} x1={sx(0)} x2={sx(room.width)} y1={sy(y)} y2={sy(y)} />);
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="mt-5 w-full rounded-md border bg-muted/40"
      role="img"
      aria-label="Room map with the artworks and your estimated position"
    >
      <g stroke="currentColor" strokeWidth={0.01} opacity={0.15}>
        {grid}
      </g>
      <rect
        x={sx(0)}
        y={sy(room.length)}
        width={room.width}
        height={room.length}
        fill="none"
        stroke="currentColor"
        strokeWidth={0.04}
      />
      {/* The start spot, as taped on the floor. */}
      <g stroke="currentColor" strokeWidth={0.04} opacity={0.6}>
        <line
          x1={sx(room.start.x) - 0.15}
          x2={sx(room.start.x) + 0.15}
          y1={sy(room.start.y) - 0.15}
          y2={sy(room.start.y) + 0.15}
        />
        <line
          x1={sx(room.start.x) - 0.15}
          x2={sx(room.start.x) + 0.15}
          y1={sy(room.start.y) + 0.15}
          y2={sy(room.start.y) - 0.15}
        />
      </g>
      {room.artworks.map((a) => (
        <g key={a.id}>
          <rect
            x={sx(a.x) - 0.14}
            y={sy(a.y) - 0.14}
            width={0.28}
            height={0.28}
            className="fill-primary"
          />
          <text
            x={sx(a.x) + (a.x <= 0.01 ? 0.22 : a.x >= room.width - 0.01 ? -0.22 : 0)}
            y={sy(a.y) + (a.y >= room.length - 0.01 ? 0.45 : 0.08)}
            textAnchor={a.x <= 0.01 ? "start" : a.x >= room.width - 0.01 ? "end" : "middle"}
            fontSize={0.2}
            className="fill-foreground"
          >
            {a.name}
          </text>
        </g>
      ))}
      <polyline
        points={tracker.path.map(pt).join(" ")}
        fill="none"
        stroke="currentColor"
        strokeWidth={0.04}
        strokeDasharray="0.1 0.08"
        opacity={0.5}
      />
      {/* You: a dot with an arrow pointing in the walking direction. */}
      <g transform={`translate(${sx(p.x)} ${sy(p.y)}) rotate(${heading ?? 0})`}>
        {heading !== null && (
          <path d="M0,-0.42 L0.13,-0.16 L-0.13,-0.16 Z" className="fill-primary" />
        )}
        <circle r={0.16} className="fill-primary" stroke="white" strokeWidth={0.04} />
      </g>
      <text
        x={sx(room.start.x)}
        y={sy(room.start.y) + 0.42}
        textAnchor="middle"
        fontSize={0.18}
        className="fill-muted-foreground"
      >
        start
      </text>
    </svg>
  );
}

// The filtered acceleration against the step thresholds, to help tune them on a real walk.
function StepMeter({ level, settings }: { level: number; settings: PdrSettings }) {
  const max = Math.max(4, settings.stepThreshold * 2);
  const pct = (v: number) => `${Math.min(100, (v / max) * 100)}%`;
  return (
    <div className="mt-6">
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>Step signal</span>
        <span className="tabular-nums">{level.toFixed(2)} m/s²</span>
      </div>
      <div className="relative mt-1 h-2 rounded bg-muted">
        <div className="h-2 rounded bg-primary" style={{ width: pct(level) }} />
        <div
          className="absolute top-[-3px] h-3.5 w-px bg-foreground"
          style={{ left: pct(settings.stepThreshold) }}
        />
        <div
          className="absolute top-[-3px] h-3.5 w-px bg-muted-foreground"
          style={{ left: pct(settings.stepReset) }}
        />
      </div>
    </div>
  );
}

// Desktop testing without walking: steps on demand, and a dial for the walking direction.
function Simulator({
  tracker,
  active,
  onToggle,
  onStep,
}: {
  tracker: DeadReckoning;
  active: boolean;
  onToggle: (on: boolean) => void;
  onStep: () => void;
}) {
  const [direction, setDirection] = useState(0);
  const [walking, setWalking] = useState(false);
  // The simulated compass reads 0° when facing the far wall, like a calibrated start.
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => tracker.compass(performance.now(), (direction + 360) % 360), 50);
    return () => clearInterval(id);
  }, [active, direction, tracker]);
  useEffect(() => {
    if (!active || !walking) return;
    const id = setInterval(() => {
      tracker.step(performance.now());
      onStep();
    }, 550);
    return () => clearInterval(id);
  }, [active, walking, tracker, onStep]);

  return (
    <details className="mt-6 rounded-md border p-3 text-sm" open={active}>
      <summary className="cursor-pointer font-medium">Simulator (no phone needed)</summary>
      <label className="mt-3 flex items-center gap-2">
        <input type="checkbox" checked={active} onChange={(e) => onToggle(e.target.checked)} />
        Simulate sensors (starts on the start spot)
      </label>
      {active && (
        <div className="mt-3 space-y-3">
          <label className="block">
            <span className="text-xs text-muted-foreground">
              Walking direction: {signed(direction)}° from forward
            </span>
            <input
              type="range"
              min={-180}
              max={180}
              value={direction}
              onChange={(e) => setDirection(Number(e.target.value))}
              className="w-full"
            />
          </label>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                tracker.step(performance.now());
                onStep();
              }}
            >
              One step
            </Button>
            <Button
              size="sm"
              variant={walking ? "default" : "outline"}
              onClick={() => setWalking((w) => !w)}
            >
              {walking ? "Stop walking" : "Walk"}
            </Button>
          </div>
        </div>
      )}
    </details>
  );
}

const SETTING_FIELDS: { key: keyof PdrSettings; label: string; step: number }[] = [
  { key: "stepLength", label: "Step length (m)", step: 0.05 },
  { key: "stepThreshold", label: "Step peak (m/s²)", step: 0.1 },
  { key: "stepReset", label: "Step reset (m/s²)", step: 0.1 },
  { key: "minStepInterval", label: "Min. time between steps (ms)", step: 50 },
  { key: "headingSmoothing", label: "Direction smoothing (ms)", step: 100 },
  { key: "walkingTimeout", label: "Standing still after (ms)", step: 100 },
];

function SettingsPanel({
  settings,
  onChange,
}: {
  settings: PdrSettings;
  onChange: (s: PdrSettings) => void;
}) {
  return (
    <details className="mt-4 rounded-md border p-3 text-sm">
      <summary className="cursor-pointer font-medium">Tracking settings</summary>
      <div className="mt-3 grid grid-cols-2 gap-3">
        {SETTING_FIELDS.map((f) => (
          <label key={f.key} className="block">
            <span className="text-xs text-muted-foreground">{f.label}</span>
            <input
              type="number"
              step={f.step}
              value={settings[f.key]}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v) && v > 0) onChange({ ...settings, [f.key]: v });
              }}
              className="mt-1 w-full rounded border bg-background px-2 py-1 tabular-nums"
            />
          </label>
        ))}
      </div>
      <Button
        variant="outline"
        size="sm"
        className="mt-3"
        onClick={() => onChange(DEFAULT_SETTINGS)}
      >
        Restore defaults
      </Button>
    </details>
  );
}

function RoomPanel({ room, onChange }: { room: RoomPlan; onChange: (r: RoomPlan) => void }) {
  const [text, setText] = useState(() => JSON.stringify(room, null, 2));
  const [error, setError] = useState("");
  useEffect(() => setText(JSON.stringify(room, null, 2)), [room]);
  return (
    <details className="mt-4 rounded-md border p-3 text-sm">
      <summary className="cursor-pointer font-medium">Room plan (JSON, metres)</summary>
      <p className="mt-2 text-xs text-muted-foreground">
        x runs across the room from the left wall, y along it from the start end.
      </p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={14}
        spellCheck={false}
        className="mt-2 w-full rounded border bg-background p-2 font-mono text-xs"
      />
      {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
      <div className="mt-2 flex gap-2">
        <Button
          size="sm"
          onClick={() => {
            try {
              onChange(parseRoom(text));
              setError("");
            } catch (e) {
              setError(e instanceof Error ? e.message : String(e));
            }
          }}
        >
          Apply
        </Button>
        <Button variant="outline" size="sm" onClick={() => onChange(DEFAULT_ROOM)}>
          Default 3 × 5 m room
        </Button>
      </div>
    </details>
  );
}
