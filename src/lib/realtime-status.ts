export type RealtimeStatus = "off" | "connecting" | "connected" | "error";

export type RealtimeConnectionPhase = "microphone" | "session" | "transport" | "context";

export function realtimeErrorMessage(error: unknown, phase?: RealtimeConnectionPhase): string {
  const name = error instanceof Error ? error.name : "";
  const message = error instanceof Error ? error.message : "";
  if (name === "NotAllowedError" || name === "SecurityError")
    return "Microphone access was denied. Allow microphone access for this site in your browser settings, then try again.";
  if (name === "NotFoundError")
    return "No microphone was found. Connect a microphone and try again.";
  if (name === "NotReadableError")
    return "The microphone is busy or unavailable. Check whether another application is using it.";
  if (message === "microphone_unsupported")
    return "This browser does not provide microphone access. Open this page in Chrome or Edge and allow the microphone.";
  if (message === "insecure_context") return "Microphone access requires HTTPS or localhost.";
  if (message === "audio_blocked")
    return "Your browser blocked audio playback. Click Try again to enable it.";
  if (message === "audio_unsupported")
    return "This browser does not support the required audio features. Open this page in Chrome or Edge.";
  if (message === "not_configured")
    return "Realtime is not configured on the server. A server API key is required.";
  if (name === "TimeoutError" || /timed out|timeout/i.test(message))
    return phase === "microphone"
      ? "Microphone access timed out. Allow the microphone, or open this page in Chrome or Edge and try again."
      : phase === "transport"
        ? "The voice connection timed out. Try again or open this page in Chrome or Edge; your network must allow the voice connection."
        : "The connection timed out. Check your internet connection and try again.";
  return "Realtime could not connect. Check your internet connection and try again.";
}
