/**
 * Server logic that deletes people's data: the delete cascades (the retention
 * purge is SQL, tested against a real branch in tests/db/retention.test.ts). Runs the real code against the in-memory database in fake-db.ts,
 * with storage, auth and the closet lookup stubbed.
 */
import { beforeEach, describe, expect, mock, test } from "bun:test";

import { fakeDb } from "./fake-db";

let db = fakeDb({});
let removed: string[] = [];

mock.module("../../src/lib/db.server", () => ({ getAdmin: () => db }));
mock.module("../../src/lib/closet.server", () => ({
  requireClosetId: async () => "A",
  forgetCloset: async () => undefined,
}));
mock.module("../../src/lib/auth.server", () => ({
  requireViewer: async () => ({ userId: "user-a", email: null }),
  getViewer: async () => ({ userId: "user-a", email: null }),
}));
mock.module("../../src/lib/storage.server", () => ({
  removeObject: async (key: string) => void removed.push(key),
  signedUrl: async (key: string) => `https://storage.test/${key}`,
  resolveImage: async (key: string | null) => (key ? `https://storage.test/${key}` : null),
  storedDataUrl: async () => null,
  decodeDataUrl: () => ({ bytes: new Uint8Array(), contentType: "image/png" }),
  putObject: async () => undefined,
  storageBackend: () => "r2",
}));

const { deleteBodyPhoto } = await import("../../src/lib/wardrobe.server");
const { deleteAllChats } = await import("../../src/lib/account-data.server");
const { dressClash, layerPieces, onePerKind, remixRule, slotFor, SLOT_ORDER, withLength } = await import("../../src/lib/tryon.server");
const { loadSavedAdvice, forgetAppearanceRead, refreshColouring } = await import("../../src/lib/stylist.server");
const { buildChain, configuredSpaces, kleinOutputSize, kleinPrompt, runChain, spacesFor, splitPasses } = await import(
  "../../src/lib/tryon/providers.server"
);

const OLD = "2020-01-01T00:00:00.000Z";
const NOW = new Date().toISOString();
const ids = (rows: Array<Record<string, unknown>> | undefined) => (rows ?? []).map((row) => row["id"]);

beforeEach(() => {
  removed = [];
});

describe("delete cascades", () => {
  test("deleting a body photo deletes the try-ons made from it, files included", async () => {
    db = fakeDb({
      body_photos: [
        { id: "p1", closet_id: "A", image_key: "body/1", thumb_key: "body/1t" },
        { id: "p2", closet_id: "A", image_key: "body/2", thumb_key: null },
      ],
      tryon_jobs: [
        { id: "from-p1", closet_id: "A", body_photo_id: "p1", result_key: "r/p1", thumb_key: "t/p1" },
        { id: "from-p2", closet_id: "A", body_photo_id: "p2", result_key: "r/p2", thumb_key: null },
      ],
    });
    await deleteBodyPhoto("p1");
    expect(ids(db.tables["body_photos"])).toEqual(["p2"]);
    expect(ids(db.tables["tryon_jobs"])).toEqual(["from-p2"]);
    expect(removed.sort()).toEqual(["body/1", "body/1t", "r/p1", "t/p1"]);
  });

  test("deleting all chats clears messages, ratings and their photos for this closet only", async () => {
    db = fakeDb({
      stylist_chats: [
        { id: "c1", closet_id: "A" },
        { id: "c2", closet_id: "B" },
      ],
      stylist_messages: [
        { id: "m1", closet_id: "A", image_key: "chat/1" },
        { id: "m2", closet_id: "B", image_key: "chat/2" },
      ],
      outfit_ratings: [
        { id: "r1", closet_id: "A", image_key: "ratings/1" },
        { id: "r2", closet_id: "B", image_key: "ratings/2" },
      ],
    });
    const result = await deleteAllChats();
    expect(result.deleted).toBe(1);
    expect(ids(db.tables["stylist_chats"])).toEqual(["c2"]);
    expect(ids(db.tables["stylist_messages"])).toEqual(["m2"]);
    expect(ids(db.tables["outfit_ratings"])).toEqual(["r2"]);
    expect(removed.sort()).toEqual(["chat/1", "ratings/1"]);
  });
});

describe("multi-piece try-on", () => {
  test("outerwear is its own layer, draped after the top and bottom", () => {
    expect(["tops", "outerwear", "bottoms", "dresses", "watches"].map(slotFor)).toEqual([
      "top",
      "outer",
      "bottom",
      "full",
      "accessory",
    ]);
    expect(SLOT_ORDER.top).toBeLessThan(SLOT_ORDER.bottom);
    expect(SLOT_ORDER.bottom).toBeLessThan(SLOT_ORDER.outer);
    expect(SLOT_ORDER.outer).toBeLessThan(SLOT_ORDER.accessory);
  });

  test("a dress can't be draped with a top or bottoms, but can with outerwear and extras", () => {
    expect(dressClash(["dresses", "tops"])).toBe(true);
    expect(dressClash(["dresses", "bottoms"])).toBe(true);
    expect(dressClash(["dresses", "outerwear"])).toBe(true);
    expect(slotFor("tops", "Pink anarkali")).toBe("full");
    expect(slotFor("tops", "Oxford shirt")).toBe("top");
    expect(dressClash(["dresses", "footwear", "bags", "jewellery"])).toBe(false);
    expect(dressClash(["tops", "bottoms", "outerwear"])).toBe(false);
  });

  test("the free engine drapes garments and leaves outer layers and accessories to the edit pass", () => {
    const piece = (id: string, slot: "top" | "bottom" | "outer" | "accessory") => ({
      id,
      slot,
      url: "",
      description: id,
    });
    const { garments, edits } = splitPasses([
      piece("shirt", "top"),
      piece("jacket", "outer"),
      piece("chinos", "bottom"),
      piece("watch", "accessory"),
    ]);
    expect(garments.map((p) => p.id)).toEqual(["shirt", "chinos"]);
    expect(edits.map((p) => p.id)).toEqual(["jacket", "watch"]);
  });

  test("trousers never go to a whole-outfit space, so the chosen shirt survives", () => {
    delete process.env["HF_SPACE_ID"];
    const ids = (category: "upper" | "lower" | "overall", layered: boolean) =>
      spacesFor(configuredSpaces(), category, layered).map((space) => space.id);
    // First layer, a top: WeShopAI (best quality) may lead.
    expect(ids("upper", false)[0]).toBe("WeShopAI/WeShopAI-Virtual-Try-On");
    // Trousers, first or layered: only spaces that repaint the lower body.
    expect(ids("lower", false)).toEqual(["zhengchong/CatVTON", "levihsu/OOTDiffusion"]);
    expect(ids("lower", true)).toEqual(["zhengchong/CatVTON", "levihsu/OOTDiffusion"]);
    // Anything after the first layer: no whole-outfit space.
    expect(ids("upper", true)).not.toContain("WeShopAI/WeShopAI-Virtual-Try-On");
  });

  test("accessories only: the free engine returns the photo itself, every piece marked skipped", async () => {
    delete process.env["GEMINI_IMAGE_API_KEY"];
    delete process.env["LOVABLE_API_KEY"];
    const person = "data:image/jpeg;base64,/9j/AA==";
    const result = await runChain("hf_spaces", {
      personUrl: person,
      garmentUrl: "",
      garmentDescription: "",
      pieces: [
        { id: "watch", slot: "accessory", url: "", description: "watch" },
        { id: "jacket", slot: "outer", url: "", description: "jacket" },
      ],
    });
    expect(result.engine).toBe("hf_spaces");
    expect(result.output.skipped).toEqual(["watch", "jacket"]);
    expect(Buffer.from(result.output.bytes).toString("base64")).toBe("/9j/AA==");
  });
});

describe("privacy opt-ins (P12, P13)", () => {
  const read = { read: "warm undertone", flatter: ["rust #B7410E"], avoid: [], source: "photo" };
  const seed = (optIn: boolean) =>
    (db = fakeDb({
      closet_ai_keys: [{ closet_id: "A", appearance_read: optIn }],
      stylist_reports: [{ id: "r", closet_id: "A", created_at: NOW, payload: { complexion: read, palette: ["ink"] } }],
      body_photos: [{ id: "photo-2", closet_id: "A", image_key: "body/2", is_primary: true, created_at: NOW }],
    }));

  test("without the opt-in, a stored read never leaves the server", async () => {
    seed(false);
    expect((await loadSavedAdvice())?.advice.complexion).toBeNull();
    seed(true);
    expect((await loadSavedAdvice())?.advice.complexion?.read).toBe("warm undertone");
  });

  test("without the opt-in, a new photo is not read", async () => {
    seed(false);
    expect(await refreshColouring()).toEqual({ updated: false });
  });

  test("forgetting the read keeps the rest of the report", async () => {
    seed(true);
    await forgetAppearanceRead();
    const payload = (await db.from("stylist_reports").select("payload").eq("id", "r").single()).data?.payload;
    expect(payload).toEqual({ complexion: null, palette: ["ink"] });
  });
});

describe("Drapr Free engine (Cloudflare FLUX.2 klein)", () => {
  const input = { personUrl: "p", garmentUrl: "g", garmentDescription: "shirt" };

  test("leads for outfits and single pieces; the Spaces back it up", () => {
    process.env["CLOUDFLARE_AI_TOKEN"] = "t";
    process.env["R2_ACCOUNT_ID"] = "a";
    const outfit = {
      ...input,
      pieces: [
        { id: "t", url: "t", description: "shirt", slot: "top" as const },
        { id: "b", url: "b", description: "trousers", slot: "bottom" as const },
      ],
    };
    for (const picked of ["hf_spaces", "mock", "gemini_shared", "cloudflare_klein"] as const) {
      expect(buildChain(picked, outfit)[0]?.id).toBe("cloudflare_klein");
      // A single piece too: the Spaces take no prompt, so they recolour the cloth.
      expect(buildChain(picked, input).map((p) => p.id).slice(0, 2)).toEqual(["cloudflare_klein", "hf_spaces"]);
    }
    // An own key still goes first.
    expect(buildChain("gemini_byok", { ...input, geminiKey: "k" })[0]?.id).toBe("gemini_byok");
    expect(buildChain("cloudflare_klein", input).map((p) => p.id)).not.toContain("lovable_ai");
  });

  test("keeps the photo's shape at about 0.8 MP in multiples of 16", () => {
    expect(kleinOutputSize(3, 4)).toEqual({ width: 768, height: 1024 });
    const wide = kleinOutputSize(1600, 900);
    expect(wide.width % 16).toBe(0);
    expect(wide.width).toBeGreaterThan(wide.height);
  });

  test("numbers pieces from image 1, since image 0 is the person", () => {
    const prompt = kleinPrompt([
      { id: "a", url: "", description: "olive shirt", slot: "top" },
      { id: "b", url: "", description: "brown jacket", slot: "outer" },
    ]);
    expect(prompt).toContain("Image 0 is a photo of a person");
    expect(prompt).toContain("- Image 1: olive shirt");
    expect(prompt).toContain("- Image 2: brown jacket. Wear it as the outer layer");
  });

  test("a second top or outer layer goes on open over the first", () => {
    const piece = (id: string, slot: "top" | "outer" | "bottom", description: string) => ({ id, url: "", slot, description });
    const out = layerPieces([
      piece("t", "top", "White tee"),
      piece("s", "top", "Blue linen shirt"),
      piece("b", "bottom", "Jeans"),
      piece("o", "outer", "Overshirt"),
      piece("j", "outer", "Denim jacket"),
    ]);
    expect(out.map((p) => p.slot)).toEqual(["top", "outer", "bottom", "outer", "outer"]);
    expect(out[1]!.description).toBe("Blue linen shirt, worn open over the White tee");
    expect(out[3]!.description).toBe("Overshirt");
    expect(out[4]!.description).toBe("Denim jacket, worn open over the Overshirt");
  });

  test("a piece completed with half sleeves is described as half-sleeved to the engine", () => {
    expect(withLength("Checked shirt", "half")).toBe("Checked shirt, with short sleeves ending above the elbow, NOT long sleeves");
    expect(withLength("Checked shirt", null)).toBe("Checked shirt");
  });

  test("a remix only adds an outer layer the look lacks, and extras", () => {
    const shirt = { name: "Olive shirt", category: "tops", inBase: true };
    const jeans = { name: "Jeans", category: "bottoms", inBase: true };
    expect(() => remixRule([shirt, jeans, { name: "Denim jacket", category: "outerwear", inBase: false }, { name: "Steel watch", category: "watches", inBase: false }])).not.toThrow();
    expect(() => remixRule([shirt, jeans, { name: "Plaid shirt", category: "tops", inBase: false }])).toThrow("Start a new drape");
    expect(() => remixRule([shirt, { name: "Shorts", category: "bottoms", inBase: false }])).toThrow("Start a new drape");
    const withJacket = [shirt, jeans, { name: "Brown jacket", category: "outerwear", inBase: true }];
    expect(() => remixRule([...withJacket, { name: "Overcoat", category: "outerwear", inBase: false }])).toThrow("already has an outer layer");
    expect(() => remixRule([...withJacket, { name: "Aviators", category: "eyewear", inBase: false }])).not.toThrow();
  });

  test("glasses go on the face, and the face may change only by them", () => {
    const plain = kleinPrompt([{ id: "a", url: "", description: "olive shirt", slot: "top" }]);
    expect(plain).toContain("face, hair, glasses");
    const prompt = kleinPrompt([{ id: "g", url: "", description: "Aviator sunglasses", slot: "accessory", category: "eyewear" }]);
    expect(prompt).toContain("- Image 1: Aviator sunglasses. Wear it as glasses worn ON THE FACE");
    expect(prompt).toContain("Not hanging from the shirt");
    expect(prompt).not.toContain("face, hair, glasses");
  });

  test("styling choices reach the prompt and override placement", () => {
    const pieces = [{ id: "a", url: "", description: "olive shirt", slot: "top" as const }];
    expect(kleinPrompt(pieces)).not.toContain("How the pieces are worn");
    const prompt = kleinPrompt(pieces, null, ["The top is fully tucked into the waistband."]);
    expect(prompt).toContain("How the pieces are worn (this overrides the placement above):\n- The top is fully tucked");
  });
});

describe("one of each kind per drape", () => {
  test("one top, one bottom, extras of different types", () => {
    const tee = { name: "White tee", category: "tops" };
    const jeans = { name: "Blue jeans", category: "bottoms" };
    expect(() => onePerKind([tee, jeans, { name: "Steel watch", category: "watches" }, { name: "Gold chain", category: "jewellery" }, { name: "Silver studs earrings", category: "jewellery" }])).not.toThrow();
    expect(() => onePerKind([tee, { name: "Gold chain", category: "jewellery" }, { name: "Pearl necklace", category: "jewellery" }])).toThrow("Only one necklace");
    expect(() => onePerKind([tee, { name: "Plaid shirt", category: "tops" }, jeans])).toThrow("Only one top");
    expect(() => onePerKind([tee, jeans, { name: "Chinos", category: "bottoms" }])).toThrow("Only one pair of bottoms");
    expect(() => onePerKind([tee, { name: "Steel watch", category: "watches" }, { name: "Gold watch", category: "watches" }])).toThrow("Only one watch");
  });
});

describe("a new drape starts from an earlier one with the same extras", () => {
  const g = (id: string, name: string, category: string) => ({ id, name, category });
  const dressA = g("a", "Printed botanical midi dress", "dresses");
  const dressB = g("b", "Black slip dress", "dresses");
  const necklace = g("n", "Gold star necklace", "jewellery");
  const bag = g("t", "Pink tote bag", "bags");
  const tee = g("tee", "White t-shirt", "tops");
  const jeans = g("j", "Blue jeans", "bottoms");
  const jacket = g("jk", "Navy bomber jacket", "outerwear");
  test("swapping the dress keeps the extras", async () => {
    const { canStartFrom } = await import("../../src/lib/tryon.server");
    expect(canStartFrom([dressB, necklace, bag], [dressA, necklace, bag])).toBe(true);
    expect(canStartFrom([tee, jeans, necklace], [dressA, necklace])).toBe(true);
  });
  test("not when an extra would have to come off, or a piece isn't covered", async () => {
    const { canStartFrom } = await import("../../src/lib/tryon.server");
    expect(canStartFrom([dressB, necklace], [dressA, necklace, bag])).toBe(false);
    expect(canStartFrom([tee, necklace], [dressA, necklace])).toBe(false);
    expect(canStartFrom([tee, jeans, necklace], [tee, jeans, jacket, necklace])).toBe(false);
    expect(canStartFrom([dressB], [dressA])).toBe(false);
    expect(canStartFrom([dressA, necklace], [dressA, necklace])).toBe(false);
  });
});
