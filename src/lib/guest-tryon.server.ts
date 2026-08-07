import { runChain } from "./tryon/providers.server";

const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 3;
const hits = new Map<string, number[]>();

function throttle(key: string) {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) {
    throw new Error("The free demo is busy right now — sign in to keep rendering.");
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
  throttle(input.clientId);

  const { output, engine } = await runChain("lovable_ai", {
    personUrl: input.personDataUrl,
    garmentUrl: input.garmentDataUrl,
    garmentDescription: input.garmentDescription || "the uploaded garment",
  });

  return {
    engine,
    imageDataUrl: `data:${output.contentType};base64,${toBase64(output.bytes)}`,
  };
}
