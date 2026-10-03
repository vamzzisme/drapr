/**
 * Encrypts small secrets (users' AI keys) at rest with AES-256-GCM, keyed from
 * the KEY_ENCRYPTION_SECRET env var. Stored form: `enc:v1:<iv>:<ciphertext>`
 * (base64). Anything reading the table - including the browser through the
 * owner's RLS policy - sees only ciphertext.
 *
 * Never fails a request: without the env var, values are stored as before;
 * plaintext rows written before encryption still read fine and are encrypted
 * on their next save.
 */
const PREFIX = "enc:v1:";

let cachedKey: Promise<CryptoKey> | null = null;
let warned = false;

function secretKey(): Promise<CryptoKey> | null {
  const secret = process.env["KEY_ENCRYPTION_SECRET"];
  if (!secret) {
    if (!warned) {
      console.warn("[secret-box] KEY_ENCRYPTION_SECRET is not set - AI keys are stored unencrypted");
      warned = true;
    }
    return null;
  }
  cachedKey ??= crypto.subtle
    .digest("SHA-256", new TextEncoder().encode(secret))
    .then((raw) => crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]));
  return cachedKey;
}

const toB64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromB64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export async function encryptSecret(plain: string): Promise<string> {
  const key = secretKey();
  if (!key) return plain;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await key,
    new TextEncoder().encode(plain),
  );
  return `${PREFIX}${toB64(iv)}:${toB64(new Uint8Array(sealed))}`;
}

/** Plaintext for a stored value; null when it can't be opened (wrong or missing secret). */
export async function decryptSecret(stored: string | null | undefined): Promise<string | null> {
  if (!stored) return null;
  if (!stored.startsWith(PREFIX)) return stored;
  const key = secretKey();
  if (!key) return null;
  try {
    const [iv, data] = stored.slice(PREFIX.length).split(":");
    const opened = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromB64(iv!) },
      await key,
      fromB64(data!),
    );
    return new TextDecoder().decode(opened);
  } catch {
    return null;
  }
}

/** True for a value stored before encryption existed, when it could now be encrypted. */
export function needsSealing(stored: string | null | undefined): stored is string {
  return Boolean(stored) && !stored!.startsWith(PREFIX) && Boolean(process.env["KEY_ENCRYPTION_SECRET"]);
}
