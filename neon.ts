import { defineConfig } from "@neon/config/v1";

// Drapr's backend: Postgres + Managed Better Auth + the PostgREST-compatible
// Data API that the existing `.from()` queries talk to. Files stay on R2.
export default defineConfig({
  auth: true,
  dataApi: true,
});
