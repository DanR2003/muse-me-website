// The phone's motion sensors in the browser: the web counterpart of CMDeviceMotion. iPhones only
// deliver them on HTTPS (the deployed site) and after the visitor allows it in a tap.

export type SensorStatus = "idle" | "granted" | "denied" | "unsupported" | "insecure";

type PermissionApi = { requestPermission?: () => Promise<"granted" | "denied"> };

// Must be called from a tap. Asks for motion and orientation access where the browser requires it.
export async function requestSensors(): Promise<SensorStatus> {
  if (typeof window === "undefined" || !("DeviceMotionEvent" in window)) return "unsupported";
  if (!window.isSecureContext) return "insecure";
  try {
    const motion = DeviceMotionEvent as unknown as PermissionApi;
    const orientation = DeviceOrientationEvent as unknown as PermissionApi;
    const answers = await Promise.all([
      motion.requestPermission?.() ?? "granted",
      orientation.requestPermission?.() ?? "granted",
    ]);
    return answers.every((a) => a === "granted") ? "granted" : "denied";
  } catch {
    return "denied";
  }
}

export type SensorHandlers = {
  onMotion: (time: number, sample: MotionSample) => void;
  // Compass heading, degrees clockwise from magnetic north; accuracy in degrees when known.
  onHeading: (time: number, degrees: number, accuracy: number | null) => void;
};

type V3 = { x: number; y: number; z: number };
type Raw = { x: number | null; y: number | null; z: number | null } | null | undefined;
const v3 = (r: Raw): V3 | null =>
  r && r.x !== null && r.y !== null && r.z !== null ? { x: r.x, y: r.y, z: r.z } : null;

export type MotionSample = {
  vertical: number; // size of the up-and-down acceleration (gravity removed), m/s²
  turnRate: number; // how fast the phone rotates, degrees per second
};

// Footsteps bounce the phone up and down; turning on the spot swings it sideways. So only the
// acceleration along gravity is kept. Gravity is the difference between the two acceleration
// readings, or (if the phone gives only the total) a slow average of the total.
export class MotionReader {
  private gravity: V3 | null = null;
  private last: number | null = null;

  read(
    time: number,
    acceleration: Raw,
    withGravity: Raw,
    rotation?: { alpha: number | null; beta: number | null; gamma: number | null } | null,
  ): MotionSample | null {
    const total = v3(withGravity);
    if (!total) return null;
    const linearReported = v3(acceleration);
    let g: V3;
    if (linearReported)
      g = {
        x: total.x - linearReported.x,
        y: total.y - linearReported.y,
        z: total.z - linearReported.z,
      };
    else {
      const k =
        this.gravity && this.last !== null ? 1 - Math.exp(-Math.max(0, time - this.last) / 500) : 1;
      const prev = this.gravity ?? total;
      g = {
        x: prev.x + k * (total.x - prev.x),
        y: prev.y + k * (total.y - prev.y),
        z: prev.z + k * (total.z - prev.z),
      };
    }
    this.gravity = g;
    this.last = time;
    const linear = linearReported ?? { x: total.x - g.x, y: total.y - g.y, z: total.z - g.z };
    const size = Math.hypot(g.x, g.y, g.z);
    const vertical =
      size > 1
        ? Math.abs((linear.x * g.x + linear.y * g.y + linear.z * g.z) / size)
        : Math.hypot(linear.x, linear.y, linear.z);
    // rotationRate: alpha around the screen's z axis, beta around x, gamma around y (°/s).
    const turnRate = rotation
      ? Math.hypot(rotation.alpha ?? 0, rotation.beta ?? 0, rotation.gamma ?? 0)
      : 0;
    return { vertical, turnRate };
  }
}

export function subscribeSensors(handlers: SensorHandlers): () => void {
  const reader = new MotionReader();
  const motion = (e: DeviceMotionEvent) => {
    const time = performance.now();
    const sample = reader.read(
      time,
      e.acceleration,
      e.accelerationIncludingGravity,
      e.rotationRate,
    );
    if (sample) handlers.onMotion(time, sample);
  };
  // iPhone: webkitCompassHeading is already a compass heading. Others: the absolute orientation's
  // alpha runs counter-clockwise, so the heading is 360 - alpha.
  const orientation = (e: DeviceOrientationEvent) => {
    const ios = e as DeviceOrientationEvent & {
      webkitCompassHeading?: number;
      webkitCompassAccuracy?: number;
    };
    if (typeof ios.webkitCompassHeading === "number")
      handlers.onHeading(
        performance.now(),
        ios.webkitCompassHeading,
        typeof ios.webkitCompassAccuracy === "number" && ios.webkitCompassAccuracy >= 0
          ? ios.webkitCompassAccuracy
          : null,
      );
    else if (e.absolute && e.alpha !== null)
      handlers.onHeading(performance.now(), (360 - e.alpha) % 360, null);
  };
  const absolute = "ondeviceorientationabsolute" in window;
  window.addEventListener("devicemotion", motion);
  window.addEventListener(
    absolute ? "deviceorientationabsolute" : "deviceorientation",
    orientation,
  );
  return () => {
    window.removeEventListener("devicemotion", motion);
    window.removeEventListener(
      absolute ? "deviceorientationabsolute" : "deviceorientation",
      orientation,
    );
  };
}
