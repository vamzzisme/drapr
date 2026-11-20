/**
 * Server logic that deletes people's data: the retention purge and the delete
 * cascades. Runs the real code against the in-memory database in fake-db.ts,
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

const { purgeExpired } = await import("../../src/lib/retention.server");
const { deleteBodyPhoto } = await import("../../src/lib/wardrobe.server");
const { deleteAllChats } = await import("../../src/lib/account-data.server");
const { slotFor, SLOT_ORDER } = await import("../../src/lib/tryon.server");
const { loadSavedAdvice, forgetAppearanceRead, refreshColouring } = await import("../../src/lib/stylist.server");
const { configuredSpaces, runChain, spacesFor, splitPasses } = await import(
  "../../src/lib/tryon/providers.server"
);

const OLD = "2020-01-01T00:00:00.000Z";
const NOW = new Date().toISOString();
const ids = (rows: Array<Record<string, unknown>> | undefined) => (rows ?? []).map((row) => row["id"]);

beforeEach(() => {
  removed = [];
  process.env["SUPABASE_SERVICE_ROLE_KEY"] = "test";
});

describe("retention purge", () => {
  beforeEach(() => {
    db = fakeDb({
      outfits: [{ id: "look", hero_job_id: "shared-hero" }],
      // Closet A opted in to the 30-day clean-up; B didn't.
      closet_ai_keys: [
        { closet_id: "A", auto_delete_tryons: true },
        { closet_id: "B", auto_delete_tryons: false },
      ],
      tryon_jobs: [
        { id: "a-old-unsaved", closet_id: "A", status: "succeeded", is_saved: false, created_at: OLD, result_key: "r/1", thumb_key: "t/1" },
        { id: "a-old-saved", closet_id: "A", status: "succeeded", is_saved: true, created_at: OLD },
        { id: "a-new-unsaved", closet_id: "A", status: "succeeded", is_saved: false, created_at: NOW },
        { id: "shared-hero", closet_id: "A", status: "succeeded", is_saved: false, created_at: OLD },
        { id: "b-old-unsaved", closet_id: "B", status: "succeeded", is_saved: false, created_at: OLD },
        { id: "b-old-failed", closet_id: "B", status: "failed", is_saved: false, created_at: OLD, result_key: "r/2" },
      ],
      closets: [
        { id: "guest-idle", user_id: null, updated_at: OLD },
        { id: "guest-active", user_id: null, updated_at: NOW },
        { id: "owned-idle", user_id: "someone", updated_at: OLD },
      ],
      feedback: [
        { id: "old-engine", user_agent: "system:tryon-engine", created_at: OLD },
        { id: "new-engine", user_agent: "system:tryon-engine", created_at: NOW },
        { id: "old-human", user_agent: "Mozilla", created_at: OLD },
      ],
    });
  });

  test("deletes old unsaved try-ons only where the owner opted in", async () => {
    await purgeExpired();
    expect(ids(db.tables["tryon_jobs"])).toEqual([
      "a-old-saved",
      "a-new-unsaved",
      "shared-hero",
      "b-old-unsaved",
    ]);
    expect(removed).toEqual(expect.arrayContaining(["r/1", "t/1", "r/2"]));
  });

  test("failed try-ons go for everyone; shared heroes and saved ones stay", async () => {
    const result = await purgeExpired();
    expect(result.tryOns).toBe(2);
    expect(ids(db.tables["tryon_jobs"])).not.toContain("b-old-failed");
    expect(ids(db.tables["tryon_jobs"])).toContain("shared-hero");
  });

  test("removes idle guest closets and old engine reports, nothing else", async () => {
    const result = await purgeExpired();
    expect(ids(db.tables["closets"])).toEqual(["guest-active", "owned-idle"]);
    expect(ids(db.tables["feedback"])).toEqual(["new-engine", "old-human"]);
    expect(result).toMatchObject({ guestClosets: 1, engineReports: 1 });
  });

  test("refuses to run without the service-role key", async () => {
    delete process.env["SUPABASE_SERVICE_ROLE_KEY"];
    await expect(purgeExpired()).rejects.toThrow("SUPABASE_SERVICE_ROLE_KEY");
  });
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
