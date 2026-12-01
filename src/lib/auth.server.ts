import { getRequest } from "@tanstack/react-start/server";
import { createRemoteJWKSet, jwtVerify } from "jose";

import { authJwksUrl } from "./env.server";

export type Viewer = { userId: string; email: string | null } | null;

/** Neon Auth's signing keys, fetched once and cached by jose. */
let jwks: ReturnType<typeof createRemoteJWKSet> | undefined;

/**
 * Reads and verifies the optional Neon Auth bearer token on the current request.
 * Signed-out visitors simply get `null`.
 */
export async function getViewer(): Promise<Viewer> {
  const header = getRequest()?.headers?.get("authorization");
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  if (token.split(".").length !== 3) return null;

  const url = authJwksUrl();
  if (!url) return null;
  jwks ??= createRemoteJWKSet(new URL(url));

  try {
    const { payload } = await jwtVerify(token, jwks);
    if (!payload.sub) return null;
    return { userId: payload.sub, email: typeof payload["email"] === "string" ? payload["email"] : null };
  } catch {
    return null;
  }
}

export async function requireViewer(): Promise<NonNullable<Viewer>> {
  const viewer = await getViewer();
  if (!viewer) throw new Error("Please sign in to continue");
  return viewer;
}
