import { getRequest } from "@tanstack/react-start/server";

import { runChain } from "./tryon/providers.server";

const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 3;
const hits = new Map<string, number[]>();

/**
 * The rate-limit identity must be something the caller cannot pick, so it is
 * derived from the request itself (edge-provided client IP) rather than the
 * browser-generated client id.
 */
function callerKey(): string {
  const headers = getRequest()?.headers;
  const ip =
    // Vercel writes these itself; a cf-connecting-ip header would be the caller's own and spoofable.
    headers?.get("x-real-ip") ??
    headers?.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ??
    headers?.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    null;
  return ip ? `ip:${ip}` : "ip:unknown";
}

function throttle(key: string) {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) {
    throw new Error("The free demo is busy right now. Sign in to keep going.");
  }
  recent.push(now);
  hits.set(key, recent);
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export async function runGuestTryOn(input: {
  personDataUrl: string;
  garmentDataUrl: string;
  garmentDescription: string;
  clientId: string;
}) {
  const [{ freeQuotaOut }, { FREE_QUOTA_OUT }] = await Promise.all([import("./allowance.server"), import("./allowance")]);
  if (await freeQuotaOut()) throw new Error(FREE_QUOTA_OUT);
  throttle(callerKey());

  const { output, engine } = await runChain("cloudflare_klein", {
    personUrl: input.personDataUrl,
    garmentUrl: input.garmentDataUrl,
    garmentDescription: input.garmentDescription || "the uploaded garment",
  });

  return {
    engine,
    imageDataUrl: `data:${output.contentType};base64,${toBase64(output.bytes)}`,
  };
}
