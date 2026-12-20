import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { SHOT_LABELS } from "./body-shots";

/** Every uploaded photo: an image data URL of at most about 9 MB. */
const photoData = z.string().max(12_000_000).refine((value) => value.startsWith("data:image/"), "Upload a photo");

const category = z.enum([
  "tops",
  "bottoms",
  "dresses",
  "outerwear",
  "footwear",
  "caps",
  "eyewear",
  "bags",
  "jewellery",
  "watches",
  "accessories",
]);
const season = z.enum(["spring", "summer", "autumn", "winter", "all_season"]);
const occasion = z.enum(["casual", "work", "formal", "party", "sport", "travel", "loungewear"]);
const engine = z.enum([
  "hf_spaces",
  "openai_byok",
  "gemini_byok",
  "cloudflare_klein",
  "gemini_shared",
]);

const pieceLength = z.enum(["full", "half", "sleeveless", "fullLength", "shorts"]);

const garmentSchema = z.object({
  name: z.string().min(1).max(120),
  brand: z.string().max(120).nullish(),
  category,
  colour: z.string().max(60).nullish(),
  season,
  occasion,
  fitFor: z.enum(["men", "women", "unisex"]).optional(),
  notes: z.string().max(600).nullish(),
  imageDataUrl: photoData.nullish(),
  /** The photo came from "Complete this piece", with the length it was completed with. */
  completed: z.object({ length: pieceLength.nullish() }).nullish(),
  sourceUrl: z.string().max(2000).nullish(),
  retailer: z.string().max(120).nullish(),
  price: z.coerce.number().min(0).max(10_000_000).nullish(),
  currency: z.string().max(3).nullish(),
  size: z.string().max(12).nullish(),
  acquisition: z.enum(["owned", "wishlist"]).optional(),
});

const idSchema = z.object({ id: z.string().uuid() });

export const getWardrobe = createServerFn({ method: "GET" }).handler(async () => {
  const { loadWardrobe } = await import("./wardrobe.server");
  return loadWardrobe();
});

export const getSettings = createServerFn({ method: "GET" }).handler(async () => {
  const { loadSettings } = await import("./wardrobe.server");
  return loadSettings();
});

export const updateSettings = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        preferredEngine: engine,
        openaiKey: z.string().max(200).nullish(),
        geminiKey: z.string().max(200).nullish(),
        autoDeleteTryOns: z.boolean().optional(),
        appearanceRead: z.boolean().optional(),
        shareMeasurements: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { saveSettings } = await import("./wardrobe.server");
    return saveSettings(data);
  });

export const addGarment = createServerFn({ method: "POST" })
  .inputValidator((input) => garmentSchema.parse(input))
  .handler(async ({ data }) => {
    const { createGarment } = await import("./wardrobe.server");
    return createGarment(data);
  });

export const getGarmentForCutout = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { garmentForCutout } = await import("./wardrobe.server");
    return garmentForCutout(data.id);
  });

export const saveCutout = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        id: z.string().uuid(),
        imageDataUrl: photoData,
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { saveGarmentCutout } = await import("./wardrobe.server");
    return saveGarmentCutout(data);
  });

export const editGarment = createServerFn({ method: "POST" })
  .inputValidator((input) => garmentSchema.extend({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { updateGarment } = await import("./wardrobe.server");
    return updateGarment(data);
  });

export const favouriteGarment = createServerFn({ method: "POST" })
  .inputValidator((input) => idSchema.parse(input))
  .handler(async ({ data }) => {
    const { toggleGarmentFavourite } = await import("./wardrobe.server");
    return toggleGarmentFavourite(data.id);
  });

/** Swaps only the stored image, used to re-encode formats the AI engines reject. */
export const replaceGarmentImage = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({ id: z.string().uuid(), imageDataUrl: photoData }).parse(input),
  )
  .handler(async ({ data }) => {
    const { swapGarmentImage } = await import("./wardrobe.server");
    return swapGarmentImage(data.id, data.imageDataUrl);
  });

export const removeGarment = createServerFn({ method: "POST" })
  .inputValidator((input) => idSchema.parse(input))
  .handler(async ({ data }) => {
    const { deleteGarment } = await import("./wardrobe.server");
    return deleteGarment(data.id);
  });

export const addBodyShot = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({ label: z.enum(SHOT_LABELS).nullish(), imageDataUrl: photoData }).parse(input),
  )
  .handler(async ({ data }) => {
    const { addBodyPhoto } = await import("./wardrobe.server");
    return addBodyPhoto(data);
  });

export const makeBodyShotPrimary = createServerFn({ method: "POST" })
  .inputValidator((input) => idSchema.parse(input))
  .handler(async ({ data }) => {
    const { setPrimaryBodyPhoto } = await import("./wardrobe.server");
    return setPrimaryBodyPhoto(data.id);
  });

export const removeBodyShot = createServerFn({ method: "POST" })
  .inputValidator((input) => idSchema.parse(input))
  .handler(async ({ data }) => {
    const { deleteBodyPhoto } = await import("./wardrobe.server");
    return deleteBodyPhoto(data.id);
  });

export const addOutfit = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        name: z.string().min(1).max(120),
        notes: z.string().max(600).nullish(),
        garmentIds: z.array(z.string().uuid()).min(1).max(12),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { createOutfit } = await import("./wardrobe.server");
    return createOutfit(data);
  });

export const removeOutfit = createServerFn({ method: "POST" })
  .inputValidator((input) => idSchema.parse(input))
  .handler(async ({ data }) => {
    const { deleteOutfit } = await import("./wardrobe.server");
    return deleteOutfit(data.id);
  });

export const queueTryOn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        bodyPhotoId: z.string().uuid(),
        garmentIds: z.array(z.string().uuid()).min(1).max(12),
        /** Remix: drape the new pieces onto this finished drape instead of the photo. */
        baseJobId: z.string().uuid().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { createTryOnJob } = await import("./tryon.server");
    return createTryOnJob(data);
  });

export const processTryOn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        jobId: z.string().uuid(),
        // Fixed choices only; the drape prompt never gets free text.
        styling: z
          .object({
            tuck: z.enum(["in", "half", "out"]),
            sleeves: z.enum(["elbow", "pushed", "down"]),
            outer: z.enum(["open", "closed", "shoulders"]),
            hem: z.enum(["full", "cuffed", "rolled"]),
            belt: z.enum(["belted", "loose"]),
          })
          .partial()
          .optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { runTryOnJob } = await import("./tryon.server");
    return runTryOnJob(data.jobId, data.styling ?? {});
  });

export const getTryOnJobs = createServerFn({ method: "GET" }).handler(async () => {
  const { listTryOnJobs } = await import("./tryon.server");
  return listTryOnJobs();
});

export const getAccount = createServerFn({ method: "GET" }).handler(async () => {
  const { loadAccount } = await import("./account.server");
  return loadAccount();
});

const numberish = z.coerce.number().min(0).max(400).nullish();

export const saveAccountProfile = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        displayName: z.string().max(80).nullish(),
        avatarUrl: z.string().max(2_000_000).nullish(),
        heightCm: numberish,
        weightKg: numberish,
        chestCm: numberish,
        waistCm: numberish,
        hipsCm: numberish,
        shoeSize: z.string().max(12).nullish(),
        preferredSize: z.string().max(12).nullish(),
        dressesAs: z.enum(["men", "women", "any"]).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { saveProfile } = await import("./account.server");
    return saveProfile(data);
  });

export const tagGarmentPhoto = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        imageDataUrl: photoData.optional(),
        /** A saved piece: its stored photo is read here, not fetched by the browser. */
        garmentId: z.string().uuid().optional(),
      })
      .refine((value) => value.imageDataUrl || value.garmentId, "Add a photo of the piece first")
      .parse(input),
  )
  .handler(async ({ data }) => {
    const [{ autoTagGarment }, { garmentImageDataUrl }] = await Promise.all([
      import("./tagging.server"),
      import("./wardrobe.server"),
    ]);
    await spendTagging();
    const imageDataUrl = data.imageDataUrl ?? (await garmentImageDataUrl(data.garmentId!));
    return autoTagGarment(imageDataUrl);
  });

/** The piece redrawn whole and laid flat; returned for the person to compare, never saved here. */
export const completePiece = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        imageDataUrl: photoData.optional(),
        garmentId: z.string().uuid().optional(),
        name: z.string().trim().max(120).default(""),
        category: z.string().max(40).default(""),
        length: pieceLength.optional(),
      })
      .refine((value) => value.imageDataUrl || value.garmentId, "Add a photo of the piece first")
      .parse(input),
  )
  .handler(async ({ data }) => {
    const [{ requireClosetId }, { assertAllowance }, { garmentImageDataUrl }, { decodeDataUrl }, { completePieceImage }, { ownerSql }] =
      await Promise.all([
        import("./closet.server"),
        import("./allowance.server"),
        import("./wardrobe.server"),
        import("./storage.server"),
        import("./tryon/providers.server"),
        import("./db.server"),
      ]);
    const closetId = await requireClosetId();
    await assertAllowance(closetId, "complete");
    const source = data.imageDataUrl ?? (await garmentImageDataUrl(data.garmentId!));
    const { PIECE_LENGTHS } = await import("./piece-length");
    const length = data.length ? PIECE_LENGTHS[data.length][1] : undefined;
    const { withoutColours } = await import("./studio-feed");
    const bytes = await completePieceImage(decodeDataUrl(source).bytes, withoutColours(data.name) || "a piece of clothing", data.category, length);
    await ownerSql()`insert into public.ai_usage (closet_id, kind) values (${closetId}, 'complete')`;
    return { imageDataUrl: `data:image/png;base64,${Buffer.from(bytes).toString("base64")}` };
  });

/** A saved piece's photo as a data URL, for browser-side work like the AVIF repair. */
export const readGarmentImage = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { garmentImageDataUrl } = await import("./wardrobe.server");
    return garmentImageDataUrl(data.id);
  });

export const tagOutfitPhoto = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ imageDataUrl: photoData }).parse(input))
  .handler(async ({ data }) => {
    await spendTagging();
    const { autoTagOutfit } = await import("./tagging.server");
    return autoTagOutfit(data.imageDataUrl);
  });

/** The stylist's pick for how the picked pieces are worn; one small AI call per outfit. */
export const suggestStyling = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ garmentIds: z.array(z.string().uuid()).min(1).max(12) }).parse(input))
  .handler(async ({ data }) => {
    const [{ requireClosetId }, { ownerSql }, { pickStyling }] = await Promise.all([
      import("./closet.server"),
      import("./db.server"),
      import("./styling-pick.server"),
    ]);
    const closetId = await requireClosetId();
    const { completionOf } = await import("./piece-length");
    const rows = (await ownerSql()`select name, category, image_key from public.garments
      where closet_id = ${closetId} and id = any(${data.garmentIds})`) as Array<{ name: string; category: string; image_key: string | null }>;
    return pickStyling(
      closetId,
      rows.map(({ image_key, ...row }) => ({ ...row, pieceLength: completionOf(image_key)?.length ?? null })),
    );
  });

/** One tagging call against today's allowance (throws when it's used up). */
async function spendTagging() {
  const [{ requireClosetId }, { spendTag }] = await Promise.all([
    import("./closet.server"),
    import("./allowance.server"),
  ]);
  await spendTag(await requireClosetId());
}

/** Today's allowance for the header meter. */
export const getAllowance = createServerFn({ method: "GET" }).handler(async () => {
  const [{ requireClosetId }, { allowanceFor }] = await Promise.all([
    import("./closet.server"),
    import("./allowance.server"),
  ]);
  return allowanceFor(await requireClosetId());
});

export const addGarmentBatch = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ pieces: z.array(garmentSchema).min(1).max(12) }).parse(input))
  .handler(async ({ data }) => {
    const { createGarments } = await import("./wardrobe.server");
    return createGarments(data.pieces);
  });

export const removeTryOn = createServerFn({ method: "POST" })
  .inputValidator((input) => idSchema.parse(input))
  .handler(async ({ data }) => {
    const { deleteTryOnJob } = await import("./tryon.server");
    return deleteTryOnJob(data.id);
  });

export const saveTryOn = createServerFn({ method: "POST" })
  .inputValidator((input) => idSchema.extend({ isSaved: z.boolean() }).parse(input))
  .handler(async ({ data }) => {
    const { setTryOnSaved } = await import("./tryon.server");
    return setTryOnSaved(data.id, data.isSaved);
  });

export const sendFeedback = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        kind: z.enum(["bug", "feature", "design", "other"]),
        message: z.string().min(5).max(4000),
        email: z.string().max(200).nullish(),
        pagePath: z.string().max(300).nullish(),
        userAgent: z.string().max(400).nullish(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { submitFeedback } = await import("./feedback.server");
    return submitFeedback(data);
  });

export const checkIsAdmin = createServerFn({ method: "GET" }).handler(async () => {
  const { viewerIsAdmin } = await import("./admin.server");
  return { isAdmin: await viewerIsAdmin() };
});

export const getOwnerBoard = createServerFn({ method: "GET" }).handler(async () => {
  const { loadOwnerBoard } = await import("./admin.server");
  return loadOwnerBoard();
});

export const getFeedbackList = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        search: z.string().max(120).nullish(),
        kind: z.string().max(20).nullish(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { listFeedback } = await import("./admin.server");
    return listFeedback({ search: data.search ?? null, kind: data.kind ?? null });
  });

export const importGarmentLink = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ url: z.string().trim().min(8).max(2000) }).parse(input))
  .handler(async ({ data }) => {
    // Signed-in only: otherwise anyone could use the server to fetch pages for them.
    const { requireClosetId } = await import("./closet.server");
    await requireClosetId();
    const { importGarmentFromUrl } = await import("./import-garment.server");
    return importGarmentFromUrl(data.url);
  });

export const getStylistAdvice = createServerFn({ method: "POST" }).handler(async () => {
  const { getStyleAdvice } = await import("./stylist.server");
  return getStyleAdvice();
});

export const rateTryOn = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { rateTryOnJob } = await import("./tryon.server");
    return rateTryOnJob(data.id);
  });

export const getStylistChats = createServerFn({ method: "GET" }).handler(async () => {
  const { listChats } = await import("./stylist-chat.server");
  return listChats();
});

export const getStylistChat = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ chatId: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { listChat } = await import("./stylist-chat.server");
    return listChat(data.chatId);
  });

export const getEditPassInputs = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ jobId: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { editPassInputs } = await import("./tryon.server");
    return editPassInputs(data.jobId);
  });

export const saveEditedTryOn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        jobId: z.string().uuid(),
        imageDataUrl: photoData,
        addedIds: z.array(z.string().uuid()).min(1).max(20),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { saveEditPass } = await import("./tryon.server");
    return saveEditPass(data);
  });

export const finishTryOnJob = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ jobId: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { finishTryOn } = await import("./tryon.server");
    return finishTryOn(data.jobId);
  });

export const getFacePasteInputs = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ jobId: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { facePasteInputs } = await import("./tryon.server");
    return facePasteInputs(data.jobId);
  });

export const saveFacePastedTryOn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        jobId: z.string().uuid(),
        imageDataUrl: photoData,
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { saveFacePaste } = await import("./tryon.server");
    return saveFacePaste(data);
  });

export const downloadTryOn = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { tryOnDownload } = await import("./tryon.server");
    return tryOnDownload(data.id);
  });

export const visualiseRatingPhoto = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ messageId: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { bodyShotFromRating } = await import("./stylist-chat.server");
    return bodyShotFromRating(data.messageId);
  });

export const askAboutTryOn = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ jobId: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { startTryOnChat } = await import("./stylist-chat.server");
    return startTryOnChat(data.jobId);
  });

export const rateStylistOutfit = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        chatId: z.string().uuid().nullable().default(null),
        imageDataUrl: photoData,
        note: z.string().max(300).default(""),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { rateInChat } = await import("./stylist-chat.server");
    return rateInChat(data);
  });

export const removeStylistChat = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ chatId: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { deleteChat } = await import("./stylist-chat.server");
    return deleteChat(data.chatId);
  });

export const rateSavedLook = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { rateLook } = await import("./combo-feedback.server");
    return rateLook(data.id);
  });

export const getComboFeedback = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({ garmentIds: z.array(z.string().uuid()).min(2).max(20) }).parse(input),
  )
  .handler(async ({ data }) => {
    const { rateCombo } = await import("./combo-feedback.server");
    return rateCombo(data.garmentIds);
  });

export const syncColouring = createServerFn({ method: "POST" }).handler(async () => {
  const { refreshColouring } = await import("./stylist.server");
  return refreshColouring();
});

export const makeMissingThumbnails = createServerFn({ method: "POST" }).handler(async () => {
  const { backfillThumbnails } = await import("./thumbnail.server");
  return backfillThumbnails();
});

export const getSavedStylistAdvice = createServerFn({ method: "GET" }).handler(async () => {
  const { loadSavedAdvice } = await import("./stylist.server");
  return loadSavedAdvice();
});

const fittingRoomSchema = z.object({
  photoId: z.string().uuid().nullable(),
  topId: z.string().uuid().nullable(),
  bottomId: z.string().uuid().nullable(),
  outerId: z.string().uuid().nullable().default(null),
  accessoryIds: z.array(z.string().uuid()).max(20),
});

export const getFittingRoom = createServerFn({ method: "GET" }).handler(async () => {
  const { loadFittingRoom } = await import("./wardrobe.server");
  return loadFittingRoom();
});

export const putFittingRoom = createServerFn({ method: "POST" })
  .inputValidator((input) => fittingRoomSchema.parse(input))
  .handler(async ({ data }) => {
    const { saveFittingRoom } = await import("./wardrobe.server");
    return saveFittingRoom(data);
  });

export const shareLook = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    idSchema
      .extend({
        shared: z.boolean(),
        heroJobId: z.string().uuid().nullable().optional(),
        showOwner: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { setLookShared } = await import("./share.server");
    return setLookShared(data.id, data.shared, {
      heroJobId: data.heroJobId ?? null,
      showOwner: data.showOwner ?? false,
    });
  });

export const shareTryOn = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    idSchema.extend({ includeRender: z.boolean(), showOwner: z.boolean() }).parse(input),
  )
  .handler(async ({ data }) => {
    const { shareTryOnJob } = await import("./share.server");
    return shareTryOnJob(data.id, data);
  });

export const getSharedLook = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ slug: z.string().min(4).max(40) }).parse(input))
  .handler(async ({ data }) => {
    const [{ loadSharedLook }, { getRequest }] = await Promise.all([
      import("./share.server"),
      import("@tanstack/react-start/server"),
    ]);
    // Link previews need absolute URLs; take the host the visitor actually used.
    const request = getRequest();
    const url = new URL(request.url);
    const host = request.headers.get("x-forwarded-host") ?? url.host;
    const proto = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
    return { look: await loadSharedLook(data.slug), origin: `${proto}://${host}` };
  });

export const deleteMyAccount = createServerFn({ method: "POST" }).handler(async () => {
  const { deleteAccount } = await import("./account-data.server");
  return deleteAccount();
});

export const deleteMyTryOns = createServerFn({ method: "POST" }).handler(async () => {
  const { deleteAllTryOns } = await import("./account-data.server");
  return deleteAllTryOns();
});

export const deleteMyChats = createServerFn({ method: "POST" }).handler(async () => {
  const { deleteAllChats } = await import("./account-data.server");
  return deleteAllChats();
});

export const downloadMyData = createServerFn({ method: "POST" }).handler(async () => {
  const { exportMyData } = await import("./account-data.server");
  // Serialised here so the client gets one plain string to save as a file.
  return JSON.stringify(await exportMyData(), null, 2);
});

const imageDataUrl = z.string().max(4_000_000).refine((v) => v.startsWith("data:image/"));

export const getBodyShotPixels = createServerFn({ method: "POST" })
  .inputValidator((input) => idSchema.parse(input))
  .handler(async ({ data }) => {
    const { bodyShotPixels } = await import("./tryon.server");
    return bodyShotPixels(data.id);
  });

export const getDetailInputs = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ jobId: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    const { detailInputs } = await import("./tryon.server");
    return detailInputs(data.jobId);
  });

export const saveTryOnDetail = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ jobId: z.string().uuid(), imageDataUrl }).parse(input))
  .handler(async ({ data }) => {
    const { saveDetail } = await import("./tryon.server");
    return saveDetail(data);
  });
