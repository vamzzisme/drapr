/**
 * The in-browser edit pass: adds the outer layer and accessories the free
 * try-on engine can't drape, using a public Qwen-Image-Edit Space on Hugging
 * Face. It runs in the user's own browser on purpose - ZeroGPU quota is
 * counted per caller (about 2 free minutes a day anonymously), so every user
 * spends their own allowance instead of sharing one server-side quota.
 */
import type { EditPassItem } from "./tryon.server";

/**
 * ponytail: a hobbyist's fast Space (Qwen-Image-Edit-2511 + speed-up weights,
 * which forces a style adapter on every call). Point VITE_EDIT_SPACE_HOST at
 * your own copy of the Space once it exists; nothing else changes.
 */
const SPACE_HOST =
  import.meta.env["VITE_EDIT_SPACE_HOST"] ?? "prithivmlmods-qwen-image-edit-2511-loras-fast.hf.space";
/** The least intrusive adapter that Space offers for real photos. */
const ADAPTER = "Anything2Real";
const STEPS = 4;
/** The person plus at most two items per call - the model follows that reliably. */
const PER_CALL = 2;

/** Where each accessory goes, by wardrobe category. */
const PLACEMENT: Record<string, string> = {
  watches: "wear it on their wrist, replacing any watch they already wear",
  eyewear: "wear it on their face, replacing any glasses they already wear",
  caps: "wear it on their head",
  footwear: "wear them on their feet, replacing their current shoes",
  bags: "have them carry it naturally (in hand or on the shoulder)",
  jewellery: "wear it where that kind of jewellery is worn (neck, ears, wrist or fingers)",
  accessories: "wear it where that kind of accessory is normally worn",
};

export class QuotaError extends Error {}

/** Splits the items into calls of at most `size`, keeping their order. */
export function batches<T>(items: T[], size = PER_CALL): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** One edit instruction for a call: image 1 is the person, the rest are the items. */
export function buildEditPrompt(
  items: Array<Pick<EditPassItem, "slot" | "category" | "description">>,
): string {
  const lines = items.map((item, index) => {
    const what = item.description || (item.slot === "outer" ? "a jacket" : "an accessory");
    const how =
      item.slot === "outer"
        ? "put it on them as an outer layer worn open over their top, so the top still shows down the front, with realistic folds and fit"
        : (PLACEMENT[item.category] ?? PLACEMENT["accessories"]!);
    return `Image ${index + 2} is ${what}; ${how}.`;
  });
  return [
    "Image 1 is a photo of a person.",
    ...lines,
    "Every item must look genuinely worn, at realistic scale, with matching lighting and reflections.",
    "Keep everything else exactly the same as image 1: their face, hair, skin tone, hands, body, pose, other clothes, lighting and background. Do not regrade, brighten or recolour the photo, and keep each item's own colour from its image. Do not change their body shape, build, muscle or proportions in any way.",
  ].join(" ");
}

/**
 * Reads a Gradio "call" event stream: the result of a `complete` event, or
 * the message of an `error` event. Pure, so it can be tested.
 */
export function parseEvents(text: string): { result: unknown } | { error: string } | null {
  for (const block of text.split(/\n\n+/)) {
    const event = /^event:\s*(\S+)/m.exec(block)?.[1];
    const data = /^data:\s*(.*)$/m.exec(block)?.[1] ?? "null";
    if (event === "complete") return { result: JSON.parse(data) };
    if (event === "error") {
      const parsed = JSON.parse(data) as { error?: string } | null;
      return { error: parsed?.error ?? "The free AI editor failed" };
    }
  }
  return null;
}

/** One call to the Space: returns the edited image as a data URL. */
async function editOnce(images: string[], prompt: string): Promise<string> {
  const base = `https://${SPACE_HOST}/gradio_api/call/edit_image`;
  const submit = await fetch(base, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      data: [JSON.stringify(images), prompt, ADAPTER, 42, false, 1.0, STEPS],
    }),
  });
  if (!submit.ok) throw new Error(`The free AI editor is busy (${submit.status})`);
  const { event_id: eventId } = (await submit.json()) as { event_id?: string };
  if (!eventId) throw new Error("The free AI editor didn't accept the request");

  const stream = await fetch(`${base}/${eventId}`);
  const outcome = parseEvents(await stream.text());
  if (!outcome) throw new Error("The free AI editor didn't answer");
  if ("error" in outcome) {
    if (/quota|runs limit/i.test(outcome.error)) throw new QuotaError(outcome.error);
    throw new Error(outcome.error);
  }
  const [first] = outcome.result as Array<{ image?: string; status?: string; message?: string }>;
  if (!first?.image || first.status !== "success") {
    throw new Error(first?.message ?? "The free AI editor returned no image");
  }
  return first.image.startsWith("data:") ? first.image : `data:image/png;base64,${first.image}`;
}

/**
 * Adds the items to the person image, a couple per call. A failed call keeps
 * the image so far and moves on; a quota error stops, since every later call
 * would hit the same limit.
 */
export async function runEditPass(
  person: string,
  items: EditPassItem[],
): Promise<{ image: string; added: string[]; failed: string[]; quota: boolean }> {
  let image = person;
  const added: string[] = [];
  const failed: string[] = [];
  let quota = false;
  for (const batch of batches(items)) {
    const ids = batch.map((item) => item.id);
    if (quota) {
      failed.push(...ids);
      continue;
    }
    try {
      image = await editOnce([image, ...batch.map((item) => item.imageDataUrl)], buildEditPrompt(batch));
      added.push(...ids);
    } catch (error) {
      failed.push(...ids);
      if (error instanceof QuotaError) quota = true;
      else console.error("[drapr] edit pass failed", error);
    }
  }
  return { image, added, failed, quota };
}
