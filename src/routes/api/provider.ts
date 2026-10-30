import { createFileRoute } from "@tanstack/react-router";
import { chooseProvider } from "@/lib/ai-providers.server";
import { requestTrace } from "@/lib/guide-monitor.server";

// Called once when a visit starts; the answer is then used for the whole visit.
export const Route = createFileRoute("/api/provider")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const provider = await chooseProvider(requestTrace(request));
        return new Response(JSON.stringify({ provider }), {
          headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
        });
      },
    },
  },
});
