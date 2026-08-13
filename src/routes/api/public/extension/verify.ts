import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/extension/verify")({
  server: {
    handlers: {
      OPTIONS: async () => {
        const { preflight } = await import("@/lib/extension-http.server");
        return preflight();
      },
      POST: async ({ request }) => {
        const { json, failure } = await import("@/lib/extension-http.server");
        try {
          const { authenticateExtension } = await import("@/lib/extension.server");
          const caller = await authenticateExtension(request);
          if (!caller) return json({ error: "Invalid or revoked token" }, 401);

          const { getAdmin } = await import("@/lib/db.server");
          const admin = getAdmin();
          const [{ data: profile }, { count }] = await Promise.all([
            admin.from("profiles").select("display_name").eq("user_id", caller.userId).maybeSingle(),
            admin
              .from("body_photos")
              .select("id", { count: "exact", head: true })
              .eq("closet_id", caller.closetId),
          ]);

          return json({
            ok: true,
            displayName: profile?.display_name ?? null,
            hasBodyPhoto: (count ?? 0) > 0,
          });
        } catch (error) {
          return failure(error, 500);
        }
      },
    },
  },
});
