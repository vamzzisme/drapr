/** The in-browser edit pass that adds outer layers and accessories after the free engine. */
import { afterEach, describe, expect, test } from "bun:test";

import { batches, buildEditPrompt, parseEvents, runEditPass } from "../../src/lib/edit-pass";

const item = (id: string, category: string, slot: "outer" | "accessory" = "accessory") => ({
  id,
  slot,
  category,
  description: `${id} item`,
  imageDataUrl: `data:image/png;base64,${id}`,
});

describe("prompt and batching", () => {
  test("two items per call, in order", () => {
    expect(batches([1, 2, 3, 4, 5])).toEqual([[1, 2], [3, 4], [5]]);
  });

  test("numbers the items after the person and places each by category", () => {
    const prompt = buildEditPrompt([item("watch", "watches"), item("jacket", "outerwear", "outer")]);
    expect(prompt).toContain("Image 1 is a photo of a person.");
    expect(prompt).toContain("Image 2 is watch item; wear it on their wrist");
    expect(prompt).toContain("Image 3 is jacket item; put it on them as an outer layer worn open");
    expect(prompt).toContain("Keep everything else exactly the same as image 1");
  });
});

describe("parseEvents", () => {
  test("reads a completed result past heartbeats", () => {
    const text = 'event: heartbeat\ndata: null\n\nevent: complete\ndata: [{"image":"abc","status":"success"}]\n\n';
    expect(parseEvents(text)).toEqual({ result: [{ image: "abc", status: "success" }] });
  });

  test("reads an error message", () => {
    const text = 'event: error\ndata: {"error": "You have exceeded your ZeroGPU runs limit."}\n\n';
    expect(parseEvents(text)).toEqual({ error: "You have exceeded your ZeroGPU runs limit." });
  });
});

describe("runEditPass", () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  /** Fakes the Space: one scripted outcome per call ("ok", "fail" or "quota"). */
  function fakeSpace(outcomes: Array<"ok" | "fail" | "quota">) {
    let call = 0;
    globalThis.fetch = (async (_url: string, init?: RequestInit) => {
      if (init?.method === "POST") return Response.json({ event_id: `e${call}` });
      const outcome = outcomes[call++];
      const body =
        outcome === "ok"
          ? `event: complete\ndata: [{"image":"data:image/png;base64,step${call}","status":"success"}]\n\n`
          : outcome === "quota"
            ? 'event: error\ndata: {"error": "You have exceeded your ZeroGPU runs limit."}\n\n'
            : 'event: error\ndata: {"error": "CUDA out of memory"}\n\n';
      return new Response(body);
    }) as typeof fetch;
  }

  test("adds every item, a couple per call, building on the last image", async () => {
    fakeSpace(["ok", "ok"]);
    const out = await runEditPass("data:image/png;base64,person", [
      item("a", "watches"),
      item("b", "eyewear"),
      item("c", "caps"),
    ]);
    expect(out).toEqual({ image: "data:image/png;base64,step2", added: ["a", "b", "c"], failed: [], quota: false });
  });

  test("a failed call keeps the image so far and carries on", async () => {
    fakeSpace(["fail", "ok"]);
    const out = await runEditPass("data:image/png;base64,person", [
      item("a", "watches"),
      item("b", "eyewear"),
      item("c", "caps"),
    ]);
    expect(out.added).toEqual(["c"]);
    expect(out.failed).toEqual(["a", "b"]);
    expect(out.quota).toBe(false);
  });

  test("a quota error stops the remaining calls", async () => {
    fakeSpace(["quota", "ok"]);
    const out = await runEditPass("data:image/png;base64,person", [
      item("a", "watches"),
      item("b", "eyewear"),
      item("c", "caps"),
    ]);
    expect(out).toEqual({ image: "data:image/png;base64,person", added: [], failed: ["a", "b", "c"], quota: true });
  });
});
