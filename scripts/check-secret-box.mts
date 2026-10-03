// Self-check for src/lib/secret-box.server.ts: `npx tsx scripts/check-secret-box.mts`
import assert from "node:assert/strict";

process.env["KEY_ENCRYPTION_SECRET"] = "check-secret";
const { encryptSecret, decryptSecret, needsSealing } = await import("../src/lib/secret-box.server.ts");

const sealed = await encryptSecret("AIzaSy-example-key");
assert.ok(sealed.startsWith("enc:v1:") && !sealed.includes("AIzaSy"), "stored form hides the key");
assert.equal(await decryptSecret(sealed), "AIzaSy-example-key", "round trip");
assert.notEqual(await encryptSecret("AIzaSy-example-key"), sealed, "fresh IV every time");
assert.equal(await decryptSecret("legacy-plaintext"), "legacy-plaintext", "old rows still read");
assert.ok(needsSealing("legacy-plaintext") && !needsSealing(sealed), "only plaintext needs sealing");
console.log("secret-box ok");
