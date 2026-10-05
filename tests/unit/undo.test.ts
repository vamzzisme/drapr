/** Delete-with-undo: nothing is deleted during the window; Undo cancels; leaving sends it. */
import { describe, expect, mock, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";

let lastToast: { action: { onClick: () => void } } | null = null;
mock.module("sonner", () => ({
  toast: Object.assign(
    (_message: string, options: { action: { onClick: () => void } }) => {
      lastToast = options;
      return 1;
    },
    { dismiss: () => undefined },
  ),
}));
// No DOM in bun: the module only needs timers from `window`.
(globalThis as { window?: unknown }).window = globalThis;

const { deleteWithUndo, flushPendingDeletes } = await import("../../src/lib/undo");

function setup() {
  const client = new QueryClient();
  client.setQueryData(["items"], ["a", "b"]);
  const commit = mock(() => undefined);
  deleteWithUndo<string[]>(client, ["items"], (old) => old.filter((x) => x !== "a"), "Deleted", commit);
  return { client, commit };
}

describe("deleteWithUndo", () => {
  test("hides the item at once but deletes nothing yet", () => {
    const { client, commit } = setup();
    expect(client.getQueryData(["items"])).toEqual(["b"]);
    expect(commit).not.toHaveBeenCalled();
    flushPendingDeletes();
  });

  test("leaving the page sends the delete straight away", () => {
    const { commit } = setup();
    flushPendingDeletes();
    expect(commit).toHaveBeenCalledTimes(1);
  });

  test("Undo cancels the delete for good", () => {
    const { commit } = setup();
    lastToast!.action.onClick();
    flushPendingDeletes();
    expect(commit).not.toHaveBeenCalled();
  });
});
