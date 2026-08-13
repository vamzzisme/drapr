import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const schema = z.object({ productUrl: z.string().url().max(2000) });

export const Route = createFileRoute("/api/public/extension/drape")({
  server: {
    handlers: {
      OPTIONS: async () => {
        const { preflight } = await import("@/lib/extension-http.server");
        return preflight();
      },
      POST: async ({ request }) => {
        const { json, failure } = await import("@/lib/extension-http.server");
        try {
          const { authenticateExtension, drapeProductUrl, throttle } = await import(
            "@/lib/extension.server"
          );
          const caller = await authenticateExtension(request);
          if (!caller) return json({ error: "Invalid or revoked token" }, 401);

          const parsed = schema.safeParse(await request.json());
          if (!parsed.success) return json({ error: "Send a valid product link" }, 400);

          throttle(caller.userId);
          return json(await drapeProductUrl(caller, parsed.data.productUrl));
        } catch (error) {
          return failure(error, 400);
        }
      },
    },
  },
});
