import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { artworks, archivedArtworks } from "@/lib/artworks";
import { prepareContext } from "@/lib/context-research.server";
import { RESEARCH_PURPOSES } from "@/lib/research-policy";
import { requestTrace, monitorServer } from "@/lib/guide-monitor.server";
import { sanitizeProfile } from "@/lib/visitor-profile";

const bodySchema = z.object({
  artworkId: z.string().min(1).max(80),
  question: z.string().max(1200).default(""),
  purpose: z.enum(RESEARCH_PURPOSES).default("fill_gap"),
  knownSourceUrls: z.array(z.string().url().max(2000)).max(24).default([]),
  knownFacts: z.array(z.string().max(500)).max(24).default([]),
  profile: z.unknown().optional(),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(2400),
        artworkId: z.string().max(80).nullable(),
        interrupted: z.boolean().optional(),
      }),
    )
    .max(16)
    .default([]),
});

export const Route = createFileRoute("/api/context")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const origin = request.headers.get("Origin");
        if (origin && origin !== new URL(request.url).origin)
          return new Response("Forbidden", { status: 403 });
        const body = bodySchema.safeParse(await request.json().catch(() => null));
        if (!body.success) return new Response("Invalid context request", { status: 400 });
        const art = [...artworks, ...archivedArtworks].find((a) => a.id === body.data.artworkId);
        if (!art) return new Response("Unknown artwork", { status: 404 });
        const trace = requestTrace(request);
        monitorServer(trace, "context", body.data.question ? "lookup" : "prefetch", body.data);
        const { profile, ...options } = body.data;
        const result = await prepareContext(art, body.data.question, body.data.history, trace, {
          ...options,
          ...(profile === undefined ? {} : { profile: sanitizeProfile(profile) }),
        });
        monitorServer(trace, "context", "result", result);
        return Response.json(result, { headers: { "Cache-Control": "no-store" } });
      },
    },
  },
});
