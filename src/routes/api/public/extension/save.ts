import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const schema = z.object({ jobId: z.string().uuid() });

export const Route = createFileRoute("/api/public/extension/save")({
  server: {
    handlers: {
      OPTIONS: async () => {
        const { preflight } = await import("@/lib/extension-http.server");
        return preflight();
      },
      POST: async ({ request }) => {
        const { json, failure } = await import("@/lib/extension-http.server");
        try {
          const { authenticateExtension, saveExtensionDrape } = await import(
            "@/lib/extension.server"
          );
          const caller = await authenticateExtension(request);
          if (!caller) return json({ error: "Invalid or revoked token" }, 401);

          const parsed = schema.safeParse(await request.json());
          if (!parsed.success) return json({ error: "Send a valid drape id" }, 400);

          return json(await saveExtensionDrape(caller, parsed.data.jobId));
        } catch (error) {
          return failure(error, 400);
        }
      },
    },
  },
});
