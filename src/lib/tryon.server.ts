import { applicableStyling, stylingByPiece, stylingLines, wantsFineDetail, type Styling } from "./drape-styling";
import { closeUpHint, fitsShot, isCloseUp, regionOf } from "./body-shots";
import { requireClosetId } from "./closet.server";
import { garmentCategory, pieceKind } from "./style-rules";
import { getAdmin } from "./db.server";
import { cleanKey, isMarked, MARKED } from "./marked";
import { completionOf, lengthWords, type PieceLength } from "./piece-length";
import { withoutColours } from "./studio-feed";
import { putObject, resolveImage } from "./storage.server";
import { runChain, type RunResult } from "./tryon/providers.server";
import type { TryOnEngine, TryOnPiece } from "./tryon/types";
import type { TryOnJob, TryOnPieceDetail } from "./wardrobe.server";

async function absoluteSource(key: string | null, url: string | null): Promise<string> {
  const src = await resolveImage(key, url);
  if (!src) throw new Error("That image is missing from storage");
  return src;
}

/** A piece's description with the sleeve or leg length it was completed with, so a half-sleeve shirt isn't drawn full-sleeved. */
export function withLength(description: string, length: PieceLength | null | undefined): string {
  const words = lengthWords(length);
  return words ? `${description}, with ${words}` : description;
}

/** Where a garment sits on the body, for layering in the prompt. A dress filed under tops by name is still "full". */
export function slotFor(category: string, name?: string): TryOnPiece["slot"] {
  if (garmentCategory(typeof name === "string" ? name : "", category) === "dresses") return "full";
  if (category === "tops") return "top";
  if (category === "outerwear") return "outer";
  if (category === "bottoms") return "bottom";
  return "accessory";
}

/** A dress drapes top to bottom on its own: no top, outer layer or bottoms with it. */
export function dressClash(categories: string[]): boolean {
  const slots = new Set(categories.map((category) => slotFor(category)));
  return slots.has("full") && (slots.has("top") || slots.has("bottom") || slots.has("outer"));
}

/**
 * Two tops or two outer layers in one drape: the second goes on over the
 * first (a shirt open over a tee, a jacket over an overshirt), so it is
 * draped as an open outer layer that names what it covers.
 */
export function layerPieces(pieces: TryOnPiece[]): TryOnPiece[] {
  const seen: Partial<Record<TryOnPiece["slot"], string>> = {};
  return pieces.map((piece) => {
    const under = seen[piece.slot];
    if (piece.slot !== "top" && piece.slot !== "outer") return piece;
    if (!under) {
      seen[piece.slot] = piece.description;
      return piece;
    }
    return { ...piece, slot: "outer", description: `${piece.description}, worn open over the ${under}` };
  });
}

/**
 * A remix only adds on top of a finished drape: one outer layer when the
 * look has none, and extras. Swapping a top, bottoms or a dress needs a new drape.
 */
export function remixRule(pieces: Array<{ name: string; category: string; inBase: boolean }>): void {
  const added = pieces.filter((piece) => !piece.inBase);
  if (added.some((piece) => ["top", "bottom", "full"].includes(slotFor(piece.category, piece.name)))) {
    throw new Error("A remix adds an outer layer or extras. Start a new drape to change the clothes.");
  }
  const outers = pieces.filter((piece) => slotFor(piece.category, piece.name) === "outer");
  if (added.some((piece) => slotFor(piece.category, piece.name) === "outer") && outers.length > 1) {
    throw new Error("This look already has an outer layer.");
  }
}

/**
 * Whether a new drape can start from an earlier one on the same photo, so the
 * extras already on it (watch, shoes, bag) aren't drawn again: it shares at
 * least one extra, keeps every extra it has (nothing can be taken off a
 * drape), and every piece of clothing it had is replaced by one that covers
 * the same place. Then only the changed pieces are drawn.
 */
export function canStartFrom(
  next: Array<{ id: string; name: string; category: string }>,
  base: Array<{ id: string; name: string; category: string }>,
): boolean {
  const nextIds = new Set(next.map((piece) => piece.id));
  const baseIds = new Set(base.map((piece) => piece.id));
  if (!next.some((piece) => !baseIds.has(piece.id))) return false;
  const slot = (piece: { name: string; category: string }) => slotFor(piece.category, piece.name);
  const baseExtras = base.filter((piece) => slot(piece) === "accessory");
  if (!baseExtras.some((piece) => nextIds.has(piece.id))) return false;
  if (baseExtras.some((piece) => !nextIds.has(piece.id))) return false;
  const has = new Set(next.map(slot));
  const covers: Record<string, boolean> = {
    top: has.has("top") || has.has("full"),
    bottom: has.has("bottom") || has.has("full"),
    full: has.has("full") || (has.has("top") && has.has("bottom")),
    outer: has.has("outer"),
  };
  return base.filter((piece) => slot(piece) !== "accessory" && !nextIds.has(piece.id)).every((piece) => covers[slot(piece)]);
}

/**
 * One of each kind per drape: one top, one bottom, one outer layer, one dress,
 * and extras of different types (a watch and a necklace, not two watches).
 */
export function onePerKind(pieces: Array<{ name: string; category: string }>): void {
  const label: Record<string, string> = {
    tops: "top", bottoms: "pair of bottoms", dresses: "dress", outerwear: "outer layer", footwear: "pair of shoes",
    caps: "cap", eyewear: "pair of glasses", bags: "bag", watches: "watch",
  };
  const seen = new Set<string>();
  for (const piece of pieces) {
    const kind = pieceKind(piece);
    if (seen.has(kind)) throw new Error(`Only one ${label[kind] ?? kind} per drape.`);
    seen.add(kind);
  }
}

/** Draping order: what's worn underneath goes on first. */
export const SLOT_ORDER: Record<TryOnPiece["slot"], number> = {
  full: 0,
  top: 1,
  bottom: 2,
  outer: 3,
  accessory: 4,
};

export async function createTryOnJob(input: { bodyPhotoId: string; garmentIds: string[]; baseJobId?: string | undefined }) {
  return createTryOnJobForCloset(await requireClosetId(), input);
}

/** Same as {@link createTryOnJob} but for a closet resolved outside the request session. */
export async function createTryOnJobForCloset(
  closetId: string,
  input: { bodyPhotoId: string; garmentIds: string[]; baseJobId?: string | undefined },
) {
  const admin = getAdmin();

  // A remix starts from a finished drape: same body shot, its pieces kept, new ones added on top.
  let base: { id: string; body_photo_id: string | null; garment_ids: string[] | null } | null = null;
  if (input.baseJobId) {
    const { data } = await admin
      .from("tryon_jobs")
      .select("id, status, body_photo_id, garment_ids")
      .eq("id", input.baseJobId)
      .eq("closet_id", closetId)
      .maybeSingle();
    if (!data || data.status !== "succeeded") throw new Error("That drape can't be remixed");
    base = data;
    input = { ...input, bodyPhotoId: data.body_photo_id ?? input.bodyPhotoId };
  }
  const baseIds = base?.garment_ids ?? [];
  const ids = Array.from(new Set([...baseIds, ...input.garmentIds]));
  if (ids.length === 0) throw new Error("Pick at least one piece to try on");
  if (base && ids.length === baseIds.length) throw new Error("Pick something new to add to this look");
  const { assertAllowance } = await import("./allowance.server");
  await assertAllowance(closetId, "drape");

  const [{ data: ownedPhoto }, { data: ownedGarments }] = await Promise.all([
    admin
      .from("body_photos")
      .select("id, label")
      .eq("id", input.bodyPhotoId)
      .eq("closet_id", closetId)
      .maybeSingle(),
    admin.from("garments").select("id, name, category").in("id", ids).eq("closet_id", closetId),
  ]);
  if (!ownedPhoto) throw new Error("That body photo is not in your closet");
  if ((ownedGarments ?? []).length !== ids.length) {
    throw new Error("One of those pieces is not in your closet");
  }
  const label = ownedPhoto.label;
  if (isCloseUp(label) && (ownedGarments ?? []).some((row) => !fitsShot(label, row.category))) {
    throw new Error(closeUpHint(label));
  }
  if (dressClash((ownedGarments ?? []).map((row) => garmentCategory(row.name, row.category)))) {
    throw new Error("A dress goes on alone. Pick a dress, or a top and bottoms.");
  }
  onePerKind(ownedGarments ?? []);
  if (base) remixRule((ownedGarments ?? []).map((row) => ({ ...row, inBase: baseIds.includes(row.id) })));

  // Keep the layering order stable so the render prompt reads top-down.
  const ordered = [...(ownedGarments ?? [])].sort(
    (a, b) => SLOT_ORDER[slotFor(a.category, a.name)] - SLOT_ORDER[slotFor(b.category, b.name)],
  );
  const orderedIds = ordered.map((row) => row.id);

  // Same extras as an earlier drape on this photo: start from it and draw only the changed clothes.
  if (!base) base = await reusableDrape(closetId, input.bodyPhotoId, ownedGarments ?? []);

  const { data, error } = await admin
    .from("tryon_jobs")
    .insert({
      closet_id: closetId,
      body_photo_id: input.bodyPhotoId,
      garment_id: orderedIds[0]!,
      garment_ids: orderedIds,
      base_job_id: base?.id ?? null,
      status: "queued",
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(error?.message ?? "Could not queue this try-on");
  return { id: data.id };
}

/** The newest finished drape on this photo that a new drape can start from, if any. */
async function reusableDrape(
  closetId: string,
  bodyPhotoId: string,
  next: Array<{ id: string; name: string; category: string }>,
): Promise<{ id: string; body_photo_id: string | null; garment_ids: string[] | null } | null> {
  if (!next.some((piece) => slotFor(piece.category, piece.name) === "accessory")) return null;
  const admin = getAdmin();
  const { data: jobs } = await admin
    .from("tryon_jobs")
    .select("id, body_photo_id, garment_ids, skipped_garment_ids, result_key")
    .eq("closet_id", closetId)
    .eq("body_photo_id", bodyPhotoId)
    .eq("status", "succeeded")
    .order("created_at", { ascending: false })
    .limit(10);
  // Only finished ones: extras still waiting for the browser pass aren't on the picture yet.
  const done = (jobs ?? []).filter((job) => job.result_key && !(job.skipped_garment_ids ?? []).length && (job.garment_ids ?? []).length);
  if (!done.length) return null;
  const ids = Array.from(new Set(done.flatMap((job) => job.garment_ids ?? [])));
  const { data: rows } = await admin.from("garments").select("id, name, category").in("id", ids).eq("closet_id", closetId);
  const byId = new Map((rows ?? []).map((row) => [row.id, row]));
  for (const job of done) {
    const pieces = (job.garment_ids ?? []).map((id) => byId.get(id));
    if (pieces.some((piece) => !piece)) continue;
    if (canStartFrom(next, pieces as Array<{ id: string; name: string; category: string }>)) {
      return { id: job.id, body_photo_id: job.body_photo_id, garment_ids: job.garment_ids };
    }
  }
  return null;
}

/** Shoes only: nothing for the main engines to draw, the edit pass starts from the photo itself. */
async function photoAsIs(personUrl: string): Promise<RunResult> {
  const response = await fetch(personUrl, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error("Couldn't read your body photo");
  return {
    output: {
      bytes: new Uint8Array(await response.arrayBuffer()),
      contentType: response.headers.get("content-type") ?? "image/jpeg",
      detail: "photo",
    },
    engine: "hf_spaces",
    attempted: [],
    failures: [],
  };
}

/** From the app: the browser finishes the render (layers, face) and then releases it. */
export async function runTryOnJob(jobId: string, styling: Styling = {}) {
  return runTryOnJobForCloset(await requireClosetId(), jobId, true, styling);
}

/**
 * Same as {@link runTryOnJob} but for a closet resolved outside the request
 * session. `held`: a browser will finish the render, so it is saved as
 * "finishing" and marked on release; otherwise it is marked and shown at once.
 */
export async function runTryOnJobForCloset(closetId: string, jobId: string, held = false, styling: Styling = {}) {
  const admin = getAdmin();

  const { data: job } = await admin
    .from("tryon_jobs")
    .select("id, status, body_photo_id, garment_id, garment_ids, base_job_id")
    .eq("id", jobId)
    .eq("closet_id", closetId)
    .maybeSingle();
  if (!job) throw new Error("That try-on no longer exists");
  if (job.status !== "queued") return { id: job.id, status: job.status };

  await admin
    .from("tryon_jobs")
    .update({ status: "running", started_at: new Date().toISOString() })
    .eq("id", job.id);

  try {
    const garmentIds = job.garment_ids?.length
      ? job.garment_ids
      : job.garment_id
        ? [job.garment_id]
        : [];

    const [{ data: photo }, { data: garmentRows }, { data: settings }, account] = await Promise.all(
      [
        admin
          .from("body_photos")
          .select("image_key, image_url")
          .eq("id", job.body_photo_id ?? "")
          .eq("closet_id", closetId)
          .maybeSingle(),
        admin
          .from("garments")
          .select(
            "id, name, brand, colour, category, image_key, cutout_key, image_url, acquisition, price, currency",
          )
          .in("id", garmentIds.length ? garmentIds : ["00000000-0000-0000-0000-000000000000"])
          .eq("closet_id", closetId),
        admin
          .from("closet_ai_keys")
          .select("*") // "*": a column from a pending migration reads as missing, not an error
          .eq("closet_id", closetId)
          .maybeSingle(),
        import("./account.server").then((module) => module.loadAccount()),
      ],
    );

    if (!photo) throw new Error("Pick a body photo first");
    if (!garmentRows?.length) throw new Error("Those pieces are no longer in your closet");

    // Preserve the layering order chosen when the job was queued.
    const byId = new Map(garmentRows.map((row) => [row.id, row]));
    // A piece completed with half sleeves (or shorts) carries that length: the
    // styling choices and the drape both follow it, not the name.
    const rows = garmentIds
      .map((id) => byId.get(id))
      .filter((row): row is NonNullable<typeof row> => !!row)
      .map((row) => ({ ...row, pieceLength: completionOf(row.image_key)?.length ?? null }));

    // A remix drapes only the new pieces, onto the finished drape it started from.
    const { data: base } = job.base_job_id
      ? await admin
          .from("tryon_jobs")
          .select("result_key, result_url, garment_ids")
          .eq("id", job.base_job_id)
          .eq("closet_id", closetId)
          .maybeSingle()
      : { data: null };
    if (job.base_job_id && !base) throw new Error("The drape this remix started from is gone");
    const personUrl = base
      ? await absoluteSource(cleanKey(base.result_key), base.result_url)
      : await absoluteSource(photo.image_key, photo.image_url);
    const toDrape = base ? rows.filter((row) => !(base.garment_ids ?? []).includes(row.id)) : rows;
    // Layers are worked out on the whole look (a remix's new shirt still goes
    // over the old one), then only the new pieces are drawn.
    // Described by name only: a tagged colour word can be wrong ("beige" for a white and plaid top)
    // and the engine trusts words over the picture. The image carries colour and pattern.
    // How each piece is worn goes on that piece's own line, where the engine heeds it.
    const worn = stylingByPiece(applicableStyling(styling, rows), rows);
    const layered = layerPieces(rows.map((row) => ({ id: row.id, url: "", description: withoutColours(row.name), slot: slotFor(row.category, row.name) })))
      .map((piece) => {
        const row = rows.find((item) => item.id === piece.id);
        const name = row?.name ?? "";
        const described = withLength(piece.description, row?.pieceLength);
        return { ...piece, description: worn.has(name) ? `${described}, worn ${worn.get(name)}` : described };
      });
    const pieces: TryOnPiece[] = await Promise.all(
      toDrape.map(async (row) => ({
        ...layered.find((piece) => piece.id === row.id)!,
        // The cut-out when there is one: the engine copies whatever else is in the photo.
        url: await absoluteSource(row.cutout_key ?? row.image_key, row.image_url),
        category: row.category,
        colour: row.colour || row.name,
      })),
    );

    const profile = account.profile;

    // Shoes go on afterwards in the browser, through the Qwen edit Space
    // (src/lib/edit-pass.ts): slower, but it keeps the shoe itself where the
    // main engines redraw it. Only when a browser is there to finish the drape.
    const shoeIds = held ? toDrape.filter((row) => row.category === "footwear").map((row) => row.id) : [];
    const drawn = pieces.filter((piece) => !shoeIds.includes(piece.id));

    const result = drawn.length === 0 ? await photoAsIs(personUrl) : await runChain((settings?.preferred_engine ?? "cloudflare_klein") as TryOnEngine, {
      personUrl,
      garmentUrl: drawn[0]!.url,
      garmentDescription: drawn[0]!.description,
      pieces: drawn,
      ...(() => {
        // Only choices that fit these pieces; the same rule the page uses for its label.
        const chosen = applicableStyling(styling, toDrape);
        return { styling: stylingLines(chosen, toDrape), fineDetail: wantsFineDetail(chosen, toDrape) };
      })(),
      // Measurements reach the engines only when the client opted in (P13).
      fit: profile && settings?.share_measurements
        ? {
            heightCm: profile.heightCm,
            weightKg: profile.weightKg,
            chestCm: profile.chestCm,
            waistCm: profile.waistCm,
            hipsCm: profile.hipsCm,
            preferredSize: profile.preferredSize,
            shoeSize: profile.shoeSize,
          }
        : null,
      ...(await import("./secret-box.server").then(async ({ decryptSecret }) => ({
        openaiKey: await decryptSecret(settings?.openai_key),
        geminiKey: await decryptSecret(settings?.gemini_key),
      }))),
    });

    // The owner's key failed and another engine covered: ask them for a new key.
    const ownFailure = result.failures.find(
      (failure) => failure.engine === "gemini_byok" || failure.engine === "openai_byok",
    );
    const ownWorked = result.engine === "gemini_byok" || result.engine === "openai_byok";
    if (ownFailure && !ownWorked) {
      const { noteKeyIssue } = await import("./key-health.server");
      await noteKeyIssue(
        closetId,
        ownFailure.engine === "gemini_byok" ? "gemini" : "openai",
        `try-on failed (${ownFailure.message.slice(0, 160)})`,
      );
    } else if (ownWorked && settings?.key_issue) {
      const { clearKeyIssue } = await import("./key-health.server");
      await clearKeyIssue(closetId);
    }

    const ext = result.output.contentType.includes("svg")
      ? "svg"
      : result.output.contentType.split("/")[1] || "png";
    const key = `tryon/${job.id}.${ext}`;
    const [, thumbKey] = await Promise.all([
      putObject(key, result.output.bytes, result.output.contentType),
      ext === "svg"
        ? Promise.resolve(null)
        : import("./thumbnail.server").then(({ storeThumbnail }) =>
            storeThumbnail(key, result.output.bytes),
          ),
    ]);

    // One styling note per result, written once and stored with the job.
    // ...and scored from the render itself, so every try-on gets a rating.
    const [{ writeFitNote }, { clientBrief }, { toDataUrl }] = await Promise.all([
      import("./tryon-note.server"),
      import("./rate-outfit.server"),
      import("./import-garment.server"),
    ]);
    const resultImage =
      ext === "svg"
        ? null
        : await toDataUrl(
            new Response(result.output.bytes as unknown as BodyInit, {
              headers: { "content-type": result.output.contentType },
            }),
          ).catch(() => null);
    // Only pieces actually in the image get a note; skipped ones are added later or not at all.
    const skipped = new Set([...(result.output.skipped ?? []), ...shoeIds]);
    const note = await writeFitNote({
      brief: await clientBrief().catch(() => ""),
      resultImage,
      pieces: rows.filter((row) => !skipped.has(row.id)).map((row) => ({
        id: row.id,
        name: row.name,
        brand: row.brand,
        colour: row.colour,
        category: row.category,
        acquisition: row.acquisition ?? "owned",
        price: row.price,
        currency: row.currency,
      })),
    });

    await admin
      .from("tryon_jobs")
      .update({
        status: "succeeded",
        engine: result.engine,
        // Held as "finishing" while the browser adds layers and puts the face back,
        // so nobody sees it before it's final (and marked).
        engine_detail: `${result.output.detail ?? "render"}${held ? FINISHING : ""}`,
        attempted_engines: result.attempted,
        result_key: key,
        thumb_key: thumbKey,
        ai_note: note ? JSON.stringify(note) : null,
        skipped_garment_ids: [...skipped],
        // Engine fallbacks are an operator concern, not something the wearer
        // should read under their outfit - they are filed as feedback instead.
        error_message: null,
        finished_at: new Date().toISOString(),
      })
      .eq("id", job.id);
    // Nothing will finish it in a browser: it's final now, so mark it now.
    if (!held) await burnMark(closetId, job.id).catch(() => undefined);

    if (result.failures.length) {
      const { reportEngineFailures } = await import("./feedback.server");
      await reportEngineFailures({
        jobId: job.id,
        engine: result.engine,
        failures: result.failures,
      });
    }

    return { id: job.id, status: "succeeded" as const };
  } catch (error) {
    const message = error instanceof Error ? error.message : "The try-on failed";
    await admin
      .from("tryon_jobs")
      .update({
        status: "failed",
        error_message: message,
        finished_at: new Date().toISOString(),
      })
      .eq("id", job.id);
    return { id: job.id, status: "failed" as const, error: message };
  }
}

export async function listTryOnJobs(): Promise<TryOnJob[]> {
  const closetId = await requireClosetId();
  const { data, error } = await getAdmin()
    .from("tryon_jobs")
    .select("*, garments(name, image_key, image_url)")
    .eq("closet_id", closetId)
    .order("created_at", { ascending: false })
    // ponytail: every try-on, newest first; page it if one closet passes a few hundred.
    .limit(500);
  if (error) throw new Error(error.message);

  // Every piece used across the visible jobs, fetched once.
  const allIds = Array.from(
    new Set(
      (data ?? []).flatMap((row) =>
        row.garment_ids?.length ? row.garment_ids : row.garment_id ? [row.garment_id] : [],
      ),
    ),
  );
  const { data: garmentRows } = allIds.length
    ? await getAdmin()
        .from("garments")
        .select(
          "id, name, brand, colour, category, image_key, thumb_key, image_url, source_url, retailer, price, currency, size, acquisition",
        )
        .eq("closet_id", closetId)
        .in("id", allIds)
    : { data: [] as never[] };

  // Signed in parallel, and as thumbnails: these only ever fill small tiles.
  const pieceImages = await Promise.all(
    (garmentRows ?? []).map((row) => resolveImage(row.thumb_key ?? row.image_key, row.image_url)),
  );
  const pieceById = new Map<string, TryOnPieceDetail>();
  for (const [index, row] of (garmentRows ?? []).entries()) {
    pieceById.set(row.id, {
      id: row.id,
      name: row.name,
      brand: row.brand,
      colour: row.colour,
      category: row.category,
      imageSrc: pieceImages[index] ?? null,
      sourceUrl: row.source_url,
      retailer: row.retailer,
      price: row.price,
      currency: row.currency,
      size: row.size,
      acquisition: row.acquisition ?? "owned",
      note: null,
    });
  }

  const { parseFitNote } = await import("./tryon-note.server");

  // Built in parallel - each job signs its render and thumbnail.
  return Promise.all(
    (data ?? []).map(async (row): Promise<TryOnJob> => {
      const {
        result_key: resultKey,
        thumb_key: thumbKey,
        detail_key: detailKey,
        garments,
        ...rest
      } = row as (typeof data)[number] & {
        garments: { name: string; image_key: string | null; image_url: string | null } | null;
      };
      const ids = rest.garment_ids?.length
        ? rest.garment_ids
        : rest.garment_id
          ? [rest.garment_id]
          : [];
      const note = parseFitNote(rest.ai_note);
      const pieces = ids
        .map((id) => pieceById.get(id))
        .filter((piece): piece is TryOnPieceDetail => Boolean(piece))
        .map((piece) => ({ ...piece, note: note?.pieces[piece.id] ?? null }));

      const [resultSrc, resultThumb, garmentImage, detailSrc] = await Promise.all([
        resolveImage(resultKey, rest.result_url),
        thumbKey ? resolveImage(thumbKey, null) : Promise.resolve(null),
        garments ? resolveImage(garments.image_key, garments.image_url) : Promise.resolve(null),
        detailKey ? resolveImage(detailKey, null) : Promise.resolve(null),
      ]);
      const finishing = isFinishing(rest.engine_detail);
      // Held back while the browser finishes it; shown anyway if that never happened (page left).
      const hold = finishing && rest.status === "succeeded" && Date.now() - Date.parse(rest.finished_at ?? "") < HOLD_MS;
      return {
        ...rest,
        status: hold ? "running" : rest.status,
        engine_detail: finishing ? (rest.engine_detail ?? "").slice(0, -FINISHING.length) : rest.engine_detail,
        finishing,
        resultSrc: hold ? null : resultSrc,
        resultThumb: hold ? null : (resultThumb ?? resultSrc),
        detailSrc: hold ? null : detailSrc,
        garmentName: garments?.name ?? null,
        garmentImage,
        pieces,
        noteOverall: note?.overall ?? null,
        noteScore: note?.score ?? null,
      };
    }),
  );
}

/** A piece the browser edit pass can add on top of a finished render. */
export type EditPassItem = {
  id: string;
  slot: "outer" | "accessory";
  category: string;
  description: string;
  imageDataUrl: string;
};

/**
 * What the in-browser edit pass needs for a finished try-on: the render so far
 * and every skipped outer layer or accessory, read here on the server.
 * Empty `items` when there's nothing left to add.
 */
export async function editPassInputs(
  jobId: string,
): Promise<{ person: string | null; items: EditPassItem[] }> {
  const closetId = await requireClosetId();
  const admin = getAdmin();
  const { data: job } = await admin
    .from("tryon_jobs")
    .select("status, result_key, result_url, skipped_garment_ids")
    .eq("id", jobId)
    .eq("closet_id", closetId)
    .maybeSingle();
  const skipped = job?.status === "succeeded" ? (job.skipped_garment_ids ?? []) : [];
  if (!job || skipped.length === 0) return { person: null, items: [] };

  const { data: rows } = await admin
    .from("garments")
    .select("id, name, brand, colour, category, image_key, cutout_key, image_url")
    .in("id", skipped)
    .eq("closet_id", closetId);
  const { storedDataUrl } = await import("./storage.server");
  const editable = (rows ?? []).filter((row) => {
    const slot = slotFor(row.category, row.name);
    return slot === "outer" || slot === "accessory";
  });
  if (editable.length === 0) return { person: null, items: [] };

  const [person, ...images] = await Promise.all([
    storedDataUrl(cleanKey(job.result_key), job.result_url ?? null),
    ...editable.map((row) => storedDataUrl(row.cutout_key ?? row.image_key, row.image_url ?? null)),
  ]);
  const items = editable.flatMap((row, index) => {
    const imageDataUrl = images[index];
    if (!imageDataUrl) return [];
    return [
      {
        id: row.id,
        slot: slotFor(row.category, row.name) as EditPassItem["slot"],
        category: row.category,
        description: withLength(withoutColours(row.name), completionOf(row.image_key)?.length),
        imageDataUrl,
      },
    ];
  });
  return { person, items };
}

/**
 * Saves the image the browser edit pass made: it replaces the render (old files
 * removed) and the added pieces come off the skipped list.
 */
export async function saveEditPass(input: {
  jobId: string;
  imageDataUrl: string;
  addedIds: string[];
}): Promise<{ id: string }> {
  const closetId = await requireClosetId();
  const admin = getAdmin();
  const { data: job } = await admin
    .from("tryon_jobs")
    .select("result_key, thumb_key, skipped_garment_ids, engine_detail")
    .eq("id", input.jobId)
    .eq("closet_id", closetId)
    .maybeSingle();
  if (!job) throw new Error("That try-on no longer exists");

  const { storeImageWithThumb, removeObjects } = await import("./wardrobe.server");
  const stored = await storeImageWithThumb("tryon", input.imageDataUrl);
  const added = new Set(input.addedIds);
  const { error } = await admin
    .from("tryon_jobs")
    .update({
      result_key: stored.key,
      thumb_key: stored.thumbKey,
      skipped_garment_ids: (job.skipped_garment_ids ?? []).filter((id) => !added.has(id)),
      engine_detail: `free engine + in-browser edit pass${isFinishing(job.engine_detail) ? FINISHING : ""}`,
    })
    .eq("id", input.jobId)
    .eq("closet_id", closetId);
  if (error) {
    await removeObjects(stored.key, stored.thumbKey);
    throw new Error("Couldn't save the updated try-on. Try again.");
  }
  await removeObjects(job.result_key, job.thumb_key);
  if (!isFinishing(job.engine_detail)) await burnMark(closetId, input.jobId);
  // The old note and score described the clothes-only render; rate the new image.
  // A failed note never fails the save.
  await rateTryOnJob(input.jobId).catch(() => null);
  return { id: input.jobId };
}

/** Suffix on engine_detail once the face was put back, so it's only done once. */
const FACE_PASTED = " + your face";
/** Suffix while the browser is still adding layers and the face: the job lists as running. */
const FINISHING = " · finishing";
const isFinishing = (detail: string | null | undefined) => (detail ?? "").endsWith(FINISHING);
/** How long a finishing render stays hidden if the browser never comes back to finish it. */
const HOLD_MS = 10 * 60_000;
/** Engines that redraw the face: both free ones (the Spaces drift a little too). */
const FACE_ENGINES = new Set(["cloudflare_klein", "hf_spaces"]);

/**
 * What the browser needs to put the wearer's real face back on a Drapr Free
 * render: the body photo and the render, as data URLs. Nulls when the render
 * isn't a Drapr Free one or already has the face back. `eyewear` says the
 * drape has glasses on, so the paste must leave the render's eyes alone.
 */
export async function facePasteInputs(
  jobId: string,
): Promise<{ person: string | null; render: string | null; eyewear: boolean }> {
  const closetId = await requireClosetId();
  const admin = getAdmin();
  const { data: job } = await admin
    .from("tryon_jobs")
    .select("status, engine, engine_detail, result_key, result_url, body_photo_id, garment_ids")
    .eq("id", jobId)
    .eq("closet_id", closetId)
    .maybeSingle();
  if (
    !job ||
    job.status !== "succeeded" ||
    !FACE_ENGINES.has(job.engine ?? "") ||
    (job.engine_detail ?? "").endsWith(FACE_PASTED)
  ) {
    return { person: null, render: null, eyewear: false };
  }
  const { data: photo } = await admin
    .from("body_photos")
    .select("image_key, image_url")
    .eq("id", job.body_photo_id ?? "")
    .eq("closet_id", closetId)
    .maybeSingle();
  if (!photo) return { person: null, render: null, eyewear: false };
  const { storedDataUrl } = await import("./storage.server");
  const [person, render, glasses] = await Promise.all([
    storedDataUrl(photo.image_key, photo.image_url ?? null),
    storedDataUrl(cleanKey(job.result_key), job.result_url ?? null),
    admin
      .from("garments")
      .select("id")
      .eq("closet_id", closetId)
      .eq("category", "eyewear")
      .in("id", job.garment_ids ?? [])
      .limit(1),
  ]);
  return { person, render, eyewear: !!glasses.data?.length };
}

/** Saves the render with the real face back in place of the old one. */
export async function saveFacePaste(input: { jobId: string; imageDataUrl: string }): Promise<{ id: string }> {
  const closetId = await requireClosetId();
  const admin = getAdmin();
  const { data: job } = await admin
    .from("tryon_jobs")
    .select("result_key, thumb_key, engine_detail")
    .eq("id", input.jobId)
    .eq("closet_id", closetId)
    .maybeSingle();
  if (!job) throw new Error("That try-on no longer exists");
  const { storeImageWithThumb, removeObjects } = await import("./wardrobe.server");
  const stored = await storeImageWithThumb("tryon", input.imageDataUrl);
  const { error } = await admin
    .from("tryon_jobs")
    .update({
      result_key: stored.key,
      thumb_key: stored.thumbKey,
      engine_detail: `${(job.engine_detail ?? "render").replace(FINISHING, "")}${FACE_PASTED}`,
    })
    .eq("id", input.jobId)
    .eq("closet_id", closetId);
  if (error) {
    await removeObjects(stored.key, stored.thumbKey);
    throw new Error("Couldn't save the try-on with your face. The original is kept.");
  }
  await removeObjects(job.result_key, job.thumb_key);
  return { id: input.jobId };
}

/** Releases a finishing render once the browser is done with it (face back, or none to put back). */
export async function finishTryOn(jobId: string): Promise<{ id: string }> {
  const closetId = await requireClosetId();
  const admin = getAdmin();
  const { data: job } = await admin
    .from("tryon_jobs")
    .select("engine_detail")
    .eq("id", jobId)
    .eq("closet_id", closetId)
    .maybeSingle();
  if (job && isFinishing(job.engine_detail)) {
    await admin
      .from("tryon_jobs")
      .update({ engine_detail: (job.engine_detail ?? "").slice(0, -FINISHING.length) })
      .eq("id", jobId)
      .eq("closet_id", closetId);
  }
  await burnMark(closetId, jobId);
  return { id: jobId };
}

/**
 * Burns the "DRAPR." mark into a finished result, bottom left. The marked copy
 * becomes the result and its thumbnail; the clean render stays beside it
 * (see MARKED) for later edits. Does nothing if it's already marked.
 */
async function burnMark(closetId: string, jobId: string) {
  const admin = getAdmin();
  const { data: job } = await admin
    .from("tryon_jobs")
    .select("status, result_key, thumb_key")
    .eq("id", jobId)
    .eq("closet_id", closetId)
    .maybeSingle();
  const key = job?.result_key;
  if (!job || job.status !== "succeeded" || !key || isMarked(key) || key.endsWith(".svg")) return;
  const [{ storedDataUrl }, { watermarkedJpeg }, { storeThumbnail }] = await Promise.all([
    import("./storage.server"),
    import("./og-card"),
    import("./thumbnail.server"),
  ]);
  const source = await storedDataUrl(key, null);
  const jpeg = source ? await watermarkedJpeg(source, 2048).catch(() => null) : null;
  if (!jpeg) return;
  const marked = `${key}${MARKED}`;
  const [, thumbKey] = await Promise.all([putObject(marked, jpeg, "image/jpeg"), storeThumbnail(marked, jpeg)]);
  // ponytail: a race with another save leaves the marked file orphaned; harmless, rare.
  const { data: updated } = await admin
    .from("tryon_jobs")
    .update({ result_key: marked, thumb_key: thumbKey ?? job.thumb_key })
    .eq("id", jobId)
    .eq("closet_id", closetId)
    .eq("result_key", key)
    .select("id");
  if (updated?.length && thumbKey && job.thumb_key && job.thumb_key !== thumbKey) {
    const { removeObjects } = await import("./wardrobe.server");
    await removeObjects(job.thumb_key);
  }
}

/**
 * A finished render's bytes as a data URL, read here on the server. The browser
 * can't reliably fetch the storage link itself (cross-origin), so downloads
 * come through this instead.
 */
export async function tryOnDownload(id: string): Promise<{ dataUrl: string; filename: string }> {
  const closetId = await requireClosetId();
  const admin = getAdmin();
  const { data: job } = await admin
    .from("tryon_jobs")
    .select("result_key, result_url, garment_id, garment_ids")
    .eq("id", id)
    .eq("closet_id", closetId)
    .maybeSingle();
  const { storedDataUrl } = await import("./storage.server");
  let dataUrl = job ? await storedDataUrl(job.result_key, job.result_url ?? null) : null;
  if (!dataUrl) throw new Error("Couldn't download this try-on. Try again.");
  // Results finished before the mark was burned in get it here instead.
  const { watermarkedJpeg } = await import("./og-card");
  const jpeg = isMarked(job?.result_key) ? null : await watermarkedJpeg(dataUrl, 2048).catch(() => null);
  if (jpeg) {
    let binary = "";
    for (let i = 0; i < jpeg.length; i += 8192) binary += String.fromCharCode(...jpeg.subarray(i, i + 8192));
    dataUrl = `data:image/jpeg;base64,${btoa(binary)}`;
  }
  const type = dataUrl.slice(5, dataUrl.indexOf(";"));

  const firstId = job?.garment_ids?.[0] ?? job?.garment_id ?? null;
  const { data: garment } = firstId
    ? await admin.from("garments").select("name").eq("id", firstId).maybeSingle()
    : { data: null };
  const slug =
    (garment?.name ?? "try-on").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") ||
    "try-on";
  const ext = type.split("/")[1]?.replace("jpeg", "jpg") ?? "png";
  return { dataUrl, filename: `drapr-${slug}.${ext}` };
}

export async function deleteTryOnJob(id: string) {
  const closetId = await requireClosetId();
  const admin = getAdmin();
  const { data } = await admin
    .from("tryon_jobs")
    .select("result_key, thumb_key, detail_key")
    .eq("id", id)
    .eq("closet_id", closetId)
    .maybeSingle();

  const { error } = await admin.from("tryon_jobs").delete().eq("id", id).eq("closet_id", closetId);
  if (error) throw new Error(error.message);

  const { removeObjects } = await import("./wardrobe.server");
  await removeObjects(data?.result_key, data?.thumb_key, data?.detail_key);
  return { id };
}

export async function setTryOnSaved(id: string, isSaved: boolean) {
  const closetId = await requireClosetId();
  const { error } = await getAdmin()
    .from("tryon_jobs")
    .update({ is_saved: isSaved })
    .eq("id", id)
    .eq("closet_id", closetId);
  if (error) throw new Error(error.message);
  return { id, is_saved: isSaved };
}

/**
 * Scores a try-on rendered before auto-rating existed (or whose rating failed):
 * reads the stored render, writes a fresh fit note with a score, and saves it.
 */
export async function rateTryOnJob(jobId: string) {
  const closetId = await requireClosetId();
  const admin = getAdmin();
  const { data: job } = await admin
    .from("tryon_jobs")
    .select("id, status, result_key, result_url, garment_id, garment_ids")
    .eq("id", jobId)
    .eq("closet_id", closetId)
    .maybeSingle();
  if (!job || job.status !== "succeeded") throw new Error("Only finished try-ons can be rated");

  const ids = job.garment_ids?.length ? job.garment_ids : job.garment_id ? [job.garment_id] : [];
  const [{ data: rows }, src, { writeFitNote }, { clientBrief }, { toDataUrl }] = await Promise.all(
    [
      admin
        .from("garments")
        .select("id, name, brand, colour, category, acquisition, price, currency")
        .in("id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"])
        .eq("closet_id", closetId),
      resolveImage(job.result_key, job.result_url),
      import("./tryon-note.server"),
      import("./rate-outfit.server"),
      import("./import-garment.server"),
    ],
  );
  if (!src) throw new Error("This try-on's image is gone");
  const response = await fetch(src);
  if (!response.ok) throw new Error("Couldn't read this try-on's image");

  const note = await writeFitNote({
    brief: await clientBrief().catch(() => ""),
    resultImage: await toDataUrl(response),
    pieces: (rows ?? []).map((row) => ({ ...row, acquisition: row.acquisition ?? "owned" })),
  });
  if (!note?.score) throw new Error("The stylist couldn't rate this one. Try again shortly.");

  await admin
    .from("tryon_jobs")
    .update({ ai_note: JSON.stringify(note) })
    .eq("id", job.id);
  return { id: job.id, score: note.score, overall: note.overall };
}

/* ------------------------- extras close-ups ------------------------- */

/** One of your own body shots as a data URL, so the browser can find the face, wrists and feet in it. */
export async function bodyShotPixels(photoId: string): Promise<{ image: string | null }> {
  const closetId = await requireClosetId();
  const { data: photo } = await getAdmin()
    .from("body_photos")
    .select("image_key, image_url")
    .eq("id", photoId)
    .eq("closet_id", closetId)
    .maybeSingle();
  if (!photo) return { image: null };
  const { storedDataUrl } = await import("./storage.server");
  return { image: await storedDataUrl(photo.image_key, photo.image_url ?? null) };
}

/**
 * What the browser needs to make a drape's extras zoom-ins: the finished
 * render (face back in, not yet marked) and the extras worn on the face,
 * wrist or feet. The zoom-ins are cut from the render itself, so they show
 * exactly what was draped. Empty once they exist, or when nothing qualifies.
 */
export async function detailInputs(
  jobId: string,
): Promise<{ render: string | null; pieces: Array<{ id: string; category: string; name: string }> }> {
  const closetId = await requireClosetId();
  const admin = getAdmin();
  const { data: job } = await admin
    .from("tryon_jobs")
    .select("status, body_photo_id, garment_ids, detail_key, result_key, result_url")
    .eq("id", jobId)
    .eq("closet_id", closetId)
    .maybeSingle();
  const none = { render: null, pieces: [] };
  if (!job || job.status !== "succeeded" || job.detail_key || !job.garment_ids?.length) return none;
  const [{ data: photo }, { data: rows }] = await Promise.all([
    admin.from("body_photos").select("label").eq("id", job.body_photo_id ?? "").eq("closet_id", closetId).maybeSingle(),
    admin.from("garments").select("id, category, name").in("id", job.garment_ids).eq("closet_id", closetId),
  ]);
  const pieces = (rows ?? []).filter((row) => regionOf(row));
  // A face close-up is already zoomed in.
  if (isCloseUp(photo?.label) || !pieces.length) return none;
  const { storedDataUrl } = await import("./storage.server");
  return { render: await storedDataUrl(cleanKey(job.result_key), job.result_url ?? null), pieces };
}

/** Saves the strip of close-ups beside a drape. */
export async function saveDetail(input: { jobId: string; imageDataUrl: string }): Promise<{ id: string }> {
  const closetId = await requireClosetId();
  const admin = getAdmin();
  const { data: job } = await admin
    .from("tryon_jobs")
    .select("detail_key")
    .eq("id", input.jobId)
    .eq("closet_id", closetId)
    .maybeSingle();
  if (!job) throw new Error("That try-on no longer exists");
  const { storeImage, removeObjects } = await import("./wardrobe.server");
  const key = await storeImage("tryon", input.imageDataUrl);
  const { error } = await admin.from("tryon_jobs").update({ detail_key: key }).eq("id", input.jobId).eq("closet_id", closetId);
  if (error) {
    await removeObjects(key);
    throw new Error("Couldn't save the close-ups");
  }
  await removeObjects(job.detail_key);
  return { id: input.jobId };
}
