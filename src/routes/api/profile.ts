import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { artworks, archivedArtworks } from "@/lib/artworks";
import { requestTrace } from "@/lib/guide-monitor.server";
import {
  getProfile,
  learnFromStatement,
  resetProfile,
  seedProfile,
} from "@/lib/visitor-profile.server";

const bodySchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("reset"),
    previousVisitId: z
      .string()
      .regex(/^[\w.-]{1,100}$/)
      .optional(),
  }),
  z.object({
    action: z.literal("learn"),
    utterance: z.string().min(1).max(1200),
    artworkId: z.string().max(80).nullable().default(null),
    recent: z
      .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(2400) }))
      .max(12)
      .default([]),
    profile: z.unknown().optional(),
  }),
  z.object({
    action: z.literal("seed"),
    source: z.string().max(40).default("onboarding"),
    interests: z.unknown().optional(),
    requests: z.unknown().optional(),
    avoid: z.unknown().optional(),
  }),
]);

// The visitor profile of the current visit (X-Guide-Visit-Id): reset at the start of a visit,
// seeded with the onboarding quiz, then updated from every visitor statement.
export const Route = createFileRoute("/api/profile")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const trace = requestTrace(request);
        return Response.json(await getProfile(trace.visitId), {
          headers: { "Cache-Control": "no-store" },
        });
      },
      POST: async ({ request }) => {
        const origin = request.headers.get("Origin");
        if (origin && origin !== new URL(request.url).origin)
          return new Response("Forbidden", { status: 403 });
        const body = bodySchema.safeParse(await request.json().catch(() => null));
        if (!body.success) return new Response("Invalid profile request", { status: 400 });
        const trace = requestTrace(request);
        const data = body.data;
        if (data.action === "reset")
          return Response.json(await resetProfile(trace, data.previousVisitId));
        if (data.action === "seed")
          return Response.json(await seedProfile(trace, data, data.source), {
            headers: { "Cache-Control": "no-store" },
          });
        const art = [...artworks, ...archivedArtworks].find((a) => a.id === data.artworkId);
        const result = await learnFromStatement(trace, {
          utterance: data.utterance,
          artwork: art ? { id: art.id, title: art.title } : null,
          recent: data.recent,
          profile: data.profile,
        });
        return Response.json(result, { headers: { "Cache-Control": "no-store" } });
      },
    },
  },
});
