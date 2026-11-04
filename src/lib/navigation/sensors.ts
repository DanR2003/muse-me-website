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
  // Size of the acceleration without gravity, m/s².
  onMotion: (time: number, magnitude: number) => void;
  // Compass heading, degrees clockwise from magnetic north; accuracy in degrees when known.
  onHeading: (time: number, degrees: number, accuracy: number | null) => void;
};

export function subscribeSensors(handlers: SensorHandlers): () => void {
  // Without gravity removed by the phone, subtract it from the total; less exact, still usable.
  const motion = (e: DeviceMotionEvent) => {
    const a = e.acceleration;
    const g = e.accelerationIncludingGravity;
    let magnitude: number | null = null;
    if (a && a.x !== null && a.y !== null && a.z !== null) magnitude = Math.hypot(a.x, a.y, a.z);
    else if (g && g.x !== null && g.y !== null && g.z !== null)
      magnitude = Math.abs(Math.hypot(g.x, g.y, g.z) - 9.81);
    if (magnitude !== null) handlers.onMotion(performance.now(), magnitude);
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
