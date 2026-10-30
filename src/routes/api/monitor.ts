import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import {
  monitorAllowed,
  monitorEvents,
  monitorServer,
  subscribeMonitor,
} from "@/lib/guide-monitor.server";

const eventSchema = z.object({
  time: z.string().datetime(),
  visitId: z.string().regex(/^[\w.-]{1,100}$/),
  traceId: z.string().regex(/^[\w.-]{1,100}$/),
  actor: z.string().max(100),
  kind: z.string().max(120),
  data: z.unknown(),
  model: z.string().max(100).optional(),
  level: z.enum(["info", "error"]).optional(),
  durationMs: z.number().nonnegative().optional(),
});

export const Route = createFileRoute("/api/monitor")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!monitorAllowed(request))
          return new Response("Local diagnostics only", { status: 403 });
        const events = await monitorEvents();
        const url = new URL(request.url);
        const after = request.headers.get("Last-Event-ID") || url.searchParams.get("after");
        const index = after ? events.findIndex((event) => event.id === after) : -1;
        if (url.searchParams.get("stream") === "1") {
          const encoder = new TextEncoder();
          let stop = () => {};
          const stream = new ReadableStream<Uint8Array>({
            start(controller) {
              let closed = false;
              const send = (batch: typeof events) => {
                if (!closed && batch.length)
                  controller.enqueue(
                    encoder.encode(
                      `id: ${batch.at(-1)!.id}\ndata: ${JSON.stringify({ events: batch })}\n\n`,
                    ),
                  );
              };
              send(events.slice(index + 1));
              const unsubscribe = subscribeMonitor((event) => send([event]));
              const heartbeat = setInterval(() => {
                if (!closed) controller.enqueue(encoder.encode(": keepalive\n\n"));
              }, 15000);
              stop = () => {
                if (closed) return;
                closed = true;
                unsubscribe();
                clearInterval(heartbeat);
                request.signal.removeEventListener("abort", stop);
              };
              request.signal.addEventListener("abort", stop, { once: true });
              if (request.signal.aborted) stop();
            },
            cancel() {
              stop();
            },
          });
          return new Response(stream, {
            headers: {
              "Content-Type": "text/event-stream",
              "Cache-Control": "no-cache, no-transform",
              "X-Accel-Buffering": "no",
            },
          });
        }
        return Response.json(
          { events: events.slice(index + 1), logFile: ".cache/guide-monitor.jsonl" },
          {
            headers: { "Cache-Control": "no-store" },
          },
        );
      },
      POST: async ({ request }) => {
        if (!monitorAllowed(request))
          return new Response("Local diagnostics only", { status: 403 });
        const text = await request.text();
        if (text.length > 1500000) return new Response("Trace too large", { status: 413 });
        let json: unknown;
        try {
          json = JSON.parse(text);
        } catch {
          return new Response("Invalid JSON", { status: 400 });
        }
        const body = z.object({ events: z.array(eventSchema).max(15) }).safeParse(json);
        if (!body.success) return new Response("Invalid trace", { status: 400 });
        for (const event of body.data.events)
          monitorServer(event, event.actor, event.kind, event.data, {
            time: event.time,
            ...(event.model ? { model: event.model } : {}),
            ...(event.level ? { level: event.level } : {}),
            ...(event.durationMs !== undefined ? { durationMs: event.durationMs } : {}),
          });
        return new Response(null, { status: 204 });
      },
    },
  },
});
