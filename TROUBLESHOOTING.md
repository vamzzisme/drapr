# Drapr — Troubleshooting

Symptom → likely cause → where to look. Ordered by how often it bites.

---

### The try-on result looks like the garment was pasted on as a flat rectangle
The generative engine failed and the chain fell through to **Studio Mock**.
Check `tryon_jobs.engine`, `attempted_engines` and `error_message` for that row.
Common causes: AI gateway `429` (rate limited) or `402` (credits exhausted), Hugging Face
Space cold/offline, invalid BYO OpenAI key. Fix the engine, then re-run — results are
immutable, so you get a new job rather than an updated one.
Owner: `src/lib/tryon/providers.server.ts`.

### An image suddenly shows broken / 403
Storage URLs are **signed for 6 hours**. Old tabs and old screenshots expire. Reload the
page to mint fresh signed URLs. Rows store keys, not URLs, by design.
Owner: `src/lib/storage.server.ts` (`signedUrl`, `resolveImage`).

### "My wardrobe disappeared after signing in"
The device cookie closet is only claimed when its `user_id IS NULL`. If that closet was
already claimed by another account, a fresh closet is created instead (anti-theft).
Check `closets.user_id` for the cookie closet id.
Owner: `src/lib/closet.server.ts`.

### A server function returns 500 with "Invalid server function ID"
Something called `/_serverFn/...` over raw HTTP with a hand-built URL. Server functions
use TanStack's serialized RPC protocol — always call the imported function (or
`useServerFn`), never `fetch` the endpoint.

### Build fails mentioning a `*.server` import
A route or component imported a server-only module, directly or through a shared helper.
Route/component code may only import `src/lib/wardrobe.functions.ts`.

### `process.env.X is undefined`
It was read at module scope. Move the read **inside** the `.handler()`.

### Auto-tag fills nothing / errors
No photo attached (button should be disabled), or the gateway returned 429/402. The model
response is validated against the enums; unknown values are dropped silently rather than
throwing, so a partial fill is expected behaviour, not a crash.
Owner: `src/lib/tagging.server.ts`.

### Download button does nothing
The client fetches the image into a Blob first. An expired signature or a CORS failure
rejects that fetch. Reload the page and retry.
Owner: `downloadResult` in `src/routes/try-on.tsx`.

### Data shows for one user in another user's session
Would mean a query is missing `.eq("closet_id", closetId)`. That clause is the entire
security model for anonymous closets — grep for it in any new query.

### A job is stuck on "running" forever
`processTryOn` threw before it could write a terminal status (worker timeout, for
example). The row keeps `status = running`. Delete it and re-run.

### Something renders differently after a Worker deploy but works in dev
Dev runs on Node; production runs on Cloudflare `workerd`. Anything needing native
binaries, `child_process`, or a real filesystem will only fail in production. Check the
server-runtime constraints before adding a dependency.
