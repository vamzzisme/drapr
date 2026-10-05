import { requireClosetId } from "./closet.server";
import { getAdmin } from "./db.server";
import { putObject, resolveImage } from "./storage.server";
import { runChain } from "./tryon/providers.server";
import type { TryOnEngine, TryOnPiece } from "./tryon/types";
import type { TryOnJob, TryOnPieceDetail } from "./wardrobe.server";

async function absoluteSource(key: string | null, url: string | null): Promise<string> {
  const src = await resolveImage(key, url);
  if (!src) throw new Error("That image is missing from storage");
  return src;
}

/** Where a garment category sits on the body, for layering in the prompt. */
function slotFor(category: string): TryOnPiece["slot"] {
  if (category === "dresses") return "full";
  if (category === "tops" || category === "outerwear") return "top";
  if (category === "bottoms") return "bottom";
  return "accessory";
}

const SLOT_ORDER: Record<TryOnPiece["slot"], number> = {
  full: 0,
  top: 1,
  bottom: 2,
  accessory: 3,
};

export async function createTryOnJob(input: { bodyPhotoId: string; garmentIds: string[] }) {
  return createTryOnJobForCloset(await requireClosetId(), input);
}

/** Same as {@link createTryOnJob} but for a closet resolved outside the request session. */
export async function createTryOnJobForCloset(
  closetId: string,
  input: { bodyPhotoId: string; garmentIds: string[] },
) {
  const admin = getAdmin();

  const ids = Array.from(new Set(input.garmentIds));
  if (ids.length === 0) throw new Error("Pick at least one piece to try on");

  const [{ data: ownedPhoto }, { data: ownedGarments }] = await Promise.all([
    admin
      .from("body_photos")
      .select("id")
      .eq("id", input.bodyPhotoId)
      .eq("closet_id", closetId)
      .maybeSingle(),
    admin.from("garments").select("id, category").in("id", ids).eq("closet_id", closetId),
  ]);
  if (!ownedPhoto) throw new Error("That body photo is not in your closet");
  if ((ownedGarments ?? []).length !== ids.length) {
    throw new Error("One of those pieces is not in your closet");
  }

  // Keep the layering order stable so the render prompt reads top-down.
  const ordered = [...(ownedGarments ?? [])].sort(
    (a, b) => SLOT_ORDER[slotFor(a.category)] - SLOT_ORDER[slotFor(b.category)],
  );
  const orderedIds = ordered.map((row) => row.id);

  const { data, error } = await admin
    .from("tryon_jobs")
    .insert({
      closet_id: closetId,
      body_photo_id: input.bodyPhotoId,
      garment_id: orderedIds[0]!,
      garment_ids: orderedIds,
      status: "queued",
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(error?.message ?? "Could not queue this try-on");
  return { id: data.id };
}

export async function runTryOnJob(jobId: string) {
  return runTryOnJobForCloset(await requireClosetId(), jobId);
}

/** Same as {@link runTryOnJob} but for a closet resolved outside the request session. */
export async function runTryOnJobForCloset(closetId: string, jobId: string) {
  const admin = getAdmin();

  const { data: job } = await admin
    .from("tryon_jobs")
    .select("id, status, body_photo_id, garment_id, garment_ids")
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
            "id, name, brand, colour, category, image_key, image_url, acquisition, price, currency",
          )
          .in("id", garmentIds.length ? garmentIds : ["00000000-0000-0000-0000-000000000000"])
          .eq("closet_id", closetId),
        admin
          .from("closet_ai_keys")
          .select("preferred_engine, openai_key, gemini_key, key_issue")
          .eq("closet_id", closetId)
          .maybeSingle(),
        import("./account.server").then((module) => module.loadAccount()),
      ],
    );

    if (!photo) throw new Error("Pick a body photo first");
    if (!garmentRows?.length) throw new Error("Those pieces are no longer in your closet");

    // Preserve the layering order chosen when the job was queued.
    const byId = new Map(garmentRows.map((row) => [row.id, row]));
    const rows = garmentIds
      .map((id) => byId.get(id))
      .filter((row): row is NonNullable<typeof row> => !!row);

    const personUrl = await absoluteSource(photo.image_key, photo.image_url);
    const pieces: TryOnPiece[] = await Promise.all(
      rows.map(async (row) => ({
        url: await absoluteSource(row.image_key, row.image_url),
        description: [row.colour, row.brand, row.name, row.category].filter(Boolean).join(" "),
        slot: slotFor(row.category),
      })),
    );

    const profile = account.profile;

    const result = await runChain((settings?.preferred_engine ?? "gemini_shared") as TryOnEngine, {
      personUrl,
      garmentUrl: pieces[0]!.url,
      garmentDescription: pieces[0]!.description,
      pieces,
      fit: profile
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
    const note = await writeFitNote({
      brief: await clientBrief().catch(() => ""),
      resultImage,
      pieces: rows.map((row) => ({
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
        engine_detail: result.output.detail ?? null,
        attempted_engines: result.attempted,
        result_key: key,
        thumb_key: thumbKey,
        ai_note: note ? JSON.stringify(note) : null,
        // Engine fallbacks are an operator concern, not something the wearer
        // should read under their outfit - they are filed as feedback instead.
        error_message: null,
        finished_at: new Date().toISOString(),
      })
      .eq("id", job.id);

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
    .limit(24);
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

      const [resultSrc, resultThumb, garmentImage] = await Promise.all([
        resolveImage(resultKey, rest.result_url),
        thumbKey ? resolveImage(thumbKey, null) : Promise.resolve(null),
        garments ? resolveImage(garments.image_key, garments.image_url) : Promise.resolve(null),
      ]);
      return {
        ...rest,
        resultSrc,
        resultThumb: resultThumb ?? resultSrc,
        garmentName: garments?.name ?? null,
        garmentImage,
        pieces,
        noteOverall: note?.overall ?? null,
        noteScore: note?.score ?? null,
      };
    }),
  );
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
  const { resolveImage } = await import("./storage.server");
  const url = job ? await resolveImage(job.result_key, job.result_url ?? null) : null;
  const response = url ? await fetch(url).catch(() => null) : null;
  if (!response?.ok) throw new Error("Couldn't download this try-on. Try again.");

  const bytes = new Uint8Array(await response.arrayBuffer());
  const type = (response.headers.get("content-type") ?? "image/png").split(";")[0]!;
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }

  const firstId = job?.garment_ids?.[0] ?? job?.garment_id ?? null;
  const { data: garment } = firstId
    ? await admin.from("garments").select("name").eq("id", firstId).maybeSingle()
    : { data: null };
  const slug =
    (garment?.name ?? "try-on").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") ||
    "try-on";
  const ext = type.split("/")[1]?.replace("jpeg", "jpg") ?? "png";
  return { dataUrl: `data:${type};base64,${btoa(binary)}`, filename: `drapr-${slug}.${ext}` };
}

export async function deleteTryOnJob(id: string) {
  const closetId = await requireClosetId();
  const admin = getAdmin();
  const { data } = await admin
    .from("tryon_jobs")
    .select("result_key, thumb_key")
    .eq("id", id)
    .eq("closet_id", closetId)
    .maybeSingle();

  const { error } = await admin.from("tryon_jobs").delete().eq("id", id).eq("closet_id", closetId);
  if (error) throw new Error(error.message);

  const { removeObjects } = await import("./wardrobe.server");
  await removeObjects(data?.result_key, data?.thumb_key);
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
