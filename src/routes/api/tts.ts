import { createFileRoute } from "@tanstack/react-router";

// Gemini TTS returns raw PCM (16-bit, 24kHz, mono); wrap it in a WAV header.
function pcmToWav(pcm: Uint8Array, sampleRate = 24000): Uint8Array {
  const header = new ArrayBuffer(44);
  const v = new DataView(header);
  const writeStr = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  writeStr(0, "RIFF");
  v.setUint32(4, 36 + pcm.length, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  writeStr(36, "data");
  v.setUint32(40, pcm.length, true);
  const wav = new Uint8Array(44 + pcm.length);
  wav.set(new Uint8Array(header), 0);
  wav.set(pcm, 44);
  return wav;
}

export const Route = createFileRoute("/api/tts")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const key = process.env["GEMINI_API_KEY"];
        if (!key) return new Response("TTS is not configured.", { status: 500 });
        let text = "";
        try {
          const body = await request.json();
          text = String(body?.text ?? "").slice(0, 4000);
        } catch { /* fall through */ }
        if (!text.trim()) return new Response("No text.", { status: 400 });

        const res = await fetch(
          "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent",
          {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-goog-api-key": key },
            body: JSON.stringify({
              contents: [{ parts: [{ text }] }],
              generationConfig: {
                responseModalities: ["AUDIO"],
                speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Aoede" } } },
              },
            }),
          },
        );
        if (!res.ok) {
          const msg = await res.text();
          return new Response(msg || "The voice service couldn't respond.", { status: res.status });
        }
        const data = await res.json();
        const b64: string | undefined = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (!b64) return new Response("No audio came back.", { status: 502 });
        const pcm = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        const wav = pcmToWav(pcm);
        return new Response(wav.buffer as ArrayBuffer, {
          headers: { "Content-Type": "audio/wav", "Cache-Control": "no-store" },
        });
      },
    },
  },
});
