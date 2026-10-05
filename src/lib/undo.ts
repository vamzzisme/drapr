import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { toast } from "sonner";

/** How long a deleted item can be brought back. */
export const UNDO_MS = 5000;

/** Deletes waiting out their undo window, so they can be sent early when the page goes away. */
const pendingDeletes = new Map<number, { commit: () => void; toastId: string | number }>();

/** Runs every waiting delete now (also used by tests/unit/undo.test.ts). */
export function flushPendingDeletes() {
  for (const [timer, { commit, toastId }] of pendingDeletes) {
    window.clearTimeout(timer);
    pendingDeletes.delete(timer);
    // Its Undo can't work any more, so the offer goes too.
    toast.dismiss(toastId);
    commit();
  }
}

// A hidden page (tab switch, app switch, closing) may never come back, so the
// deletes it promised go out now instead of being lost with the tab.
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushPendingDeletes();
  });
}

/**
 * Delete with an undo window instead of a "can't be undone" dialog: the item
 * disappears now, and `commit` (the real delete mutation) runs after UNDO_MS
 * unless Undo is pressed - nothing was deleted yet, so a refetch brings it back.
 * If the page is hidden first, the delete is sent straight away.
 */
export function deleteWithUndo<TData>(
  queryClient: QueryClient,
  queryKey: QueryKey,
  hide: (data: TData) => TData,
  message: string,
  commit: () => void,
) {
  void queryClient.cancelQueries({ queryKey });
  const current = queryClient.getQueryData<TData>(queryKey);
  if (current !== undefined) queryClient.setQueryData<TData>(queryKey, hide(current));
  const timer = window.setTimeout(() => {
    pendingDeletes.delete(timer);
    commit();
  }, UNDO_MS);
  const toastId = toast(message, {
    duration: UNDO_MS,
    action: {
      label: "Undo",
      onClick: () => {
        if (!pendingDeletes.delete(timer)) return;
        window.clearTimeout(timer);
        void queryClient.invalidateQueries({ queryKey });
      },
    },
  });
  pendingDeletes.set(timer, { commit, toastId });
}
