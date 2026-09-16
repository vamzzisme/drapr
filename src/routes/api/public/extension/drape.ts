import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

// The extension parses the live page in the visitor's own browser, which sees
// what a datacenter fetch cannot, so whatever it found is passed along.
const schema = z.object({
  productUrl: z.string().url().max(2000),
  image: z.string().url().max(2000).optional(),
  title: z.string().max(300).optional(),
  brand: z.string().max(120).optional(),
  price: z.number().positive().max(10_000_000).optional(),
  currency: z.string().min(1).max(8).optional(),
});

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
          const { productUrl, image, ...rest } = parsed.data;
          return json(await drapeProductUrl(caller, productUrl, { ...rest, imageUrl: image }));
        } catch (error) {
          return failure(error, 400);
        }
      },
    },
  },
});
