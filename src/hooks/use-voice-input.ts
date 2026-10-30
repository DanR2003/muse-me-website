// Records one spoken question: starts on demand, stops by itself after a pause in speech
// (or 20 s), then transcribes it on the server and hands back the text.
import { useCallback, useEffect, useRef, useState } from "react";
import { getProvider } from "@/lib/ai-provider";
import { monitorHeaders } from "@/lib/guide-monitor-browser";

async function transcribe(blob: Blob): Promise<string> {
  const fd = new FormData();
  const ext = blob.type.includes("mp4") ? "m4a" : blob.type.includes("ogg") ? "ogg" : "webm";
  fd.append("audio", blob, `question.${ext}`);
  fd.append("provider", (await getProvider()) ?? "");
  const res = await fetch("/api/transcribe", { method: "POST", body: fd, headers: monitorHeaders() });
  if (!res.ok) return "";
  const data = (await res.json()) as { text?: string };
  return (data.text ?? "").trim();
}

export function useVoiceInput(onText: (text: string) => void, onError: (message: string) => void) {
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const stream = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const ctx = useRef<AudioContext | null>(null);
  const timer = useRef<number | null>(null);
  const keep = useRef(false); // true when the recording should be transcribed (not cancelled)
  const cbs = useRef({ onText, onError });
  cbs.current = { onText, onError };

  const release = useCallback(() => {
    if (timer.current) { window.clearInterval(timer.current); timer.current = null; }
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    void ctx.current?.close().catch(() => {});
    ctx.current = null;
    setListening(false);
  }, []);

  // Stop recording; transcribe what was said unless `discard`.
  const stop = useCallback((discard = false) => {
    keep.current = !discard;
    const rec = recorder.current;
    if (rec && rec.state !== "inactive") { try { rec.stop(); return; } catch { /* already stopped */ } }
    release();
  }, [release]);

  const start = useCallback(async () => {
    stop(true);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      cbs.current.onError("This browser can't record audio — please type instead.");
      return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.current = s;
      const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((m) => MediaRecorder.isTypeSupported(m));
      const rec = new MediaRecorder(s, mime ? { mimeType: mime } : undefined);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
      rec.onstop = () => {
        recorder.current = null;
        release();
        const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
        if (!keep.current || blob.size < 2000) return;
        setTranscribing(true);
        transcribe(blob)
          .then((text) => (text ? cbs.current.onText(text) : cbs.current.onError("Didn't catch that — try again, or type.")))
          .catch(() => cbs.current.onError("Couldn't send the audio — please type instead."))
          .finally(() => setTranscribing(false));
      };
      recorder.current = rec;
      keep.current = true;
      setListening(true);
      rec.start();

      // Auto-stop after ~1.4 s of quiet once they've started, or after 20 s.
      const ac = new AudioContext();
      ctx.current = ac;
      const analyser = ac.createAnalyser();
      analyser.fftSize = 512;
      ac.createMediaStreamSource(s).connect(analyser);
      const buf = new Uint8Array(analyser.fftSize);
      const startedAt = Date.now();
      let quietSince = 0;
      timer.current = window.setInterval(() => {
        analyser.getByteTimeDomainData(buf);
        let peak = 0;
        for (let i = 0; i < buf.length; i++) peak = Math.max(peak, Math.abs(buf[i]! - 128));
        const now = Date.now();
        if (peak > 6) quietSince = 0;
        else if (!quietSince) quietSince = now;
        const elapsed = now - startedAt;
        if (elapsed > 20000 || (quietSince && now - quietSince > 1400 && elapsed > 1000)) stop();
      }, 200);
    } catch {
      release();
      cbs.current.onError("Microphone is blocked — allow it in your browser, or type instead.");
    }
  }, [release, stop]);

  useEffect(() => () => stop(true), [stop]);

  return { listening, transcribing, start, stop };
}
