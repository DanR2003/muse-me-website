export type VoiceTransport = "webrtc" | "websocket";
export type RealtimeCredentials = { key: string; model: string };
const preferenceKey = "musi:voice-transport:v2";
const preferenceLifetime = 24 * 60 * 60 * 1000;
export class RealtimeStartupError extends Error {
  constructor(
    public phase: "microphone" | "session",
    cause: unknown,
  ) {
    super(cause instanceof Error ? cause.message : String(cause), { cause });
  }
}

// Remember only a proven transport, never an ephemeral credential or an open session.
export function preferredVoiceTransport(): VoiceTransport {
  try {
    const item = JSON.parse(localStorage.getItem(preferenceKey) || "null") as {
      transport?: string;
      expires?: number;
    } | null;
    if (
      item?.expires &&
      item.expires > Date.now() &&
      (item.transport === "websocket" || item.transport === "webrtc")
    )
      return item.transport;
  } catch {
    /* Private browsing or SSR. */
  }
  // Buffered PCM makes it possible to replace future speech while a sentence is still playing.
  return "websocket";
}

export function rememberVoiceTransport(transport: VoiceTransport) {
  try {
    localStorage.setItem(
      preferenceKey,
      JSON.stringify({ transport, expires: Date.now() + preferenceLifetime }),
    );
  } catch {
    /* Storage is optional. */
  }
}

// Both jobs start inside the enable click. If either fails, cancel the other and release
// a microphone that was already granted (or is granted after cancellation).
export async function prepareRealtimeStart(
  microphone: (signal: AbortSignal) => Promise<MediaStream>,
  session: (signal: AbortSignal) => Promise<RealtimeCredentials>,
  parent: AbortSignal,
) {
  const controller = new AbortController();
  const signal = AbortSignal.any([parent, controller.signal]);
  let mic: MediaStream | undefined;
  let failed = false;
  try {
    signal.throwIfAborted();
    const micJob = microphone(signal)
      .then((stream) => {
        mic = stream;
        if (failed || signal.aborted) stream.getTracks().forEach((track) => track.stop());
        return stream;
      })
      .catch((error: unknown) => {
        throw new RealtimeStartupError("microphone", error);
      });
    const sessionJob = (() => {
      try {
        return session(signal);
      } catch (error) {
        return Promise.reject(error);
      }
    })().catch((error: unknown) => {
      throw new RealtimeStartupError("session", error);
    });
    const [stream, credentials] = await Promise.all([micJob, sessionJob]);
    signal.throwIfAborted();
    return { mic: stream, credentials };
  } catch (error) {
    failed = true;
    controller.abort();
    mic?.getTracks().forEach((track) => track.stop());
    throw error;
  }
}
