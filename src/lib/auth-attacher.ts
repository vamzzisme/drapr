import { createMiddleware } from "@tanstack/react-start";

import { backend } from "./backend";

// Registered as a global `functionMiddleware` in `src/start.ts`, so every
// server function call carries the signed-in person's Neon token.
export const attachAuth = createMiddleware({ type: "function" }).client(async ({ next }) => {
  const { data } = await backend.auth.getSession();
  const token = data.session?.access_token;
  return next({ headers: token ? { Authorization: `Bearer ${token}` } : {} });
});
