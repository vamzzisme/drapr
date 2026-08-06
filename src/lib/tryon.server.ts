import { requireClosetId } from "./closet.server";
import { getAdmin } from "./db.server";
import { putObject, removeObject, resolveImage } from "./storage.server";
import { runChain } from "./tryon/providers.server";
import type { TryOnEngine } from "./tryon/types";
import type { TryOnJob } from "./wardrobe.server";

async function absoluteSource(key: string | null, url: string | null): Promise<string> {
  const src = await resolveImage(key, url);
  if (!src) throw new Error("That image is missing from storage");
  return src;
}

export async function createTryOnJob(input: { bodyPhotoId: string; garmentId: string }) {
  const closetId = await requireClosetId();
  const admin = getAdmin();

  const [{ data: ownedPhoto }, { data: ownedGarment }] = await Promise.all([
    admin
      .from("body_photos")
      .select("id")
      .eq("id", input.bodyPhotoId)
      .eq("closet_id", closetId)
      .maybeSingle(),
    admin
      .from("garments")
      .select("id")
      .eq("id", input.garmentId)
      .eq("closet_id", closetId)
      .maybeSingle(),
  ]);
  if (!ownedPhoto) throw new Error("That body photo is not in your closet");
  if (!ownedGarment) throw new Error("That piece is not in your closet");

  const { data, error } = await admin
    .from("tryon_jobs")
    .insert({
      closet_id: closetId,
      body_photo_id: input.bodyPhotoId,
      garment_id: input.garmentId,
      status: "queued",
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(error?.message ?? "Could not queue this try-on");
  return { id: data.id };
}

export async function runTryOnJob(jobId: string) {
  const closetId = await requireClosetId();
  const admin = getAdmin();

  const { data: job } = await admin
    .from("tryon_jobs")
    .select("id, status, body_photo_id, garment_id")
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
    const [{ data: photo }, { data: garment }, { data: settings }] = await Promise.all([
      admin
        .from("body_photos")
        .select("image_key, image_url")
        .eq("id", job.body_photo_id ?? "")
        .eq("closet_id", closetId)
        .maybeSingle(),
      admin
        .from("garments")
        .select("name, brand, colour, category, image_key, image_url")
        .eq("id", job.garment_id ?? "")
        .eq("closet_id", closetId)
        .maybeSingle(),
      admin
        .from("closet_ai_keys")
        .select("preferred_engine, openai_key, gemini_key")
        .eq("closet_id", closetId)
        .maybeSingle(),
    ]);

    if (!photo) throw new Error("Pick a body photo first");
    if (!garment) throw new Error("That piece is no longer in your closet");

    const [personUrl, garmentUrl] = await Promise.all([
      absoluteSource(photo.image_key, photo.image_url),
      absoluteSource(garment.image_key, garment.image_url),
    ]);

    const description = [garment.colour, garment.brand, garment.name, garment.category]
      .filter(Boolean)
      .join(" ");

    const result = await runChain((settings?.preferred_engine ?? "lovable_ai") as TryOnEngine, {
      personUrl,
      garmentUrl,
      garmentDescription: description,
      openaiKey: settings?.openai_key ?? null,
      geminiKey: settings?.gemini_key ?? null,
    });

    const ext = result.output.contentType.includes("svg")
      ? "svg"
      : result.output.contentType.split("/")[1] || "png";
    const key = `tryon/${job.id}.${ext}`;
    await putObject(key, result.output.bytes, result.output.contentType);

    await admin
      .from("tryon_jobs")
      .update({
        status: "succeeded",
        engine: result.engine,
        attempted_engines: result.attempted,
        result_key: key,
        // When a better engine failed and we fell back, keep the reason so it
        // can be shown instead of silently returning the mock composite.
        error_message: result.failures.length
          ? result.failures.map((f) => `${f.engine}: ${f.message}`).join(" · ")
          : null,
        finished_at: new Date().toISOString(),
      })
      .eq("id", job.id);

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

  const jobs: TryOnJob[] = [];
  for (const row of data ?? []) {
    const { result_key: resultKey, garments, ...rest } = row as (typeof data)[number] & {
      garments: { name: string; image_key: string | null; image_url: string | null } | null;
    };
    jobs.push({
      ...rest,
      resultSrc: await resolveImage(resultKey, rest.result_url),
      garmentName: garments?.name ?? null,
      garmentImage: garments
        ? await resolveImage(garments.image_key, garments.image_url)
        : null,
    });
  }
  return jobs;
}

export async function deleteTryOnJob(id: string) {
  const closetId = await requireClosetId();
  const admin = getAdmin();
  const { data } = await admin
    .from("tryon_jobs")
    .select("result_key")
    .eq("id", id)
    .eq("closet_id", closetId)
    .maybeSingle();

  const { error } = await admin
    .from("tryon_jobs")
    .delete()
    .eq("id", id)
    .eq("closet_id", closetId);
  if (error) throw new Error(error.message);

  if (data?.result_key) await removeObject(data.result_key).catch(() => undefined);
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
