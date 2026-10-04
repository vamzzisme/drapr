import { createFileRoute } from "@tanstack/react-router";

/**
 * Daily retention purge, called by .github/workflows/purge.yml with
 * `Authorization: Bearer $CRON_SECRET`.
 */
export const Route = createFileRoute("/api/public/cron/purge")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["CRON_SECRET"];
        if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
          return new Response("Not found", { status: 404 });
        }
        try {
          const { purgeExpired } = await import("@/lib/retention.server");
          return Response.json(await purgeExpired());
        } catch (error) {
          return Response.json(
            { error: error instanceof Error ? error.message : "Purge failed" },
            { status: 500 },
          );
        }
      },
    },
  },
});
