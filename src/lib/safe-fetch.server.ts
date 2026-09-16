/**
 * Outbound fetch guard for user-supplied links.
 *
 * Blocks loopback / private / link-local / cloud-metadata destinations in every
 * notation we can detect (dotted, decimal, hex, octal, IPv6 and IPv4-mapped
 * IPv6) and re-validates every redirect hop instead of trusting `redirect: follow`.
 */

const BLOCKED_NAMES = /^(localhost|.*\.local|.*\.internal|metadata|metadata\.google\.internal)$/i;

function ipv4IsPrivate(parts: number[]): boolean {
  const [a, b] = parts as [number, number];
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true; // link-local + cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true; // multicast + reserved
  return false;
}

/** Parses dotted, decimal, hex and octal IPv4 forms the way inet_aton does. */
function parseIpv4(host: string): number[] | null {
  const chunks = host.split(".");
  if (chunks.length === 0 || chunks.length > 4) return null;
  const values: number[] = [];
  for (const chunk of chunks) {
    if (!chunk) return null;
    let value: number;
    if (/^0[xX][0-9a-fA-F]+$/.test(chunk)) value = Number.parseInt(chunk, 16);
    else if (/^0[0-7]+$/.test(chunk)) value = Number.parseInt(chunk, 8);
    else if (/^\d+$/.test(chunk)) value = Number.parseInt(chunk, 10);
    else return null;
    if (!Number.isFinite(value) || value < 0) return null;
    values.push(value);
  }
  // Collapse short forms (e.g. 2130706433, 127.1) into four octets.
  let total = 0;
  if (values.length === 1) total = values[0]!;
  else {
    const last = values[values.length - 1]!;
    const leading = values.slice(0, -1);
    if (leading.some((value) => value > 255)) return null;
    total = leading.reduce((acc, value) => acc * 256 + value, 0);
    total = total * 256 ** (4 - values.length + 1 - 1) + last;
  }
  if (total > 0xffffffff) return null;
  return [(total >>> 24) & 255, (total >>> 16) & 255, (total >>> 8) & 255, total & 255];
}

function ipv6IsBlocked(host: string): boolean {
  const raw = host.replace(/^\[|\]$/g, "").toLowerCase();
  if (!raw.includes(":")) return false;
  if (raw === "::1" || raw === "::") return true;
  if (/^(fc|fd)/.test(raw)) return true; // unique local
  if (/^fe[89ab]/.test(raw)) return true; // link local
  const mapped = raw.match(/((\d{1,3}\.){3}\d{1,3})$/)?.[1];
  if (mapped) {
    const parts = parseIpv4(mapped);
    if (parts && ipv4IsPrivate(parts)) return true;
  }
  return true; // bare IPv6 literals are never legitimate product hosts
}

export function assertPublicUrl(url: URL): void {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Only http and https links are supported");
  }
  const host = url.hostname;
  if (!host || BLOCKED_NAMES.test(host)) throw new Error("That link is not reachable");
  if (host.startsWith("[") || host.includes(":")) {
    if (ipv6IsBlocked(host)) throw new Error("That link is not reachable");
    return;
  }
  const ipv4 = parseIpv4(host);
  if (ipv4) {
    if (ipv4IsPrivate(ipv4)) throw new Error("That link is not reachable");
    return;
  }
  if (!host.includes(".")) throw new Error("That link is not reachable");
}

/** Fetches a public URL, validating the target before every hop. */
export async function safeFetch(
  target: string | URL,
  init: RequestInit & { maxRedirects?: number; timeoutMs?: number } = {},
): Promise<Response> {
  const { maxRedirects = 4, timeoutMs = 10_000, ...rest } = init;
  let current = new URL(target.toString());
  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    assertPublicUrl(current);
    // Retailers that hang would otherwise pin a worker open until it is killed.
    const response = await fetch(current.toString(), {
      ...rest,
      redirect: "manual",
      signal: rest.signal ?? AbortSignal.timeout(timeoutMs),
    }).catch((error: unknown) => {
      if (
        error instanceof Error &&
        (error.name === "TimeoutError" || error.name === "AbortError")
      ) {
        throw new Error("That page took too long to respond");
      }
      throw error;
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) return response;
      current = new URL(location, current);
      continue;
    }
    return response;
  }
  throw new Error("That link redirected too many times");
}
