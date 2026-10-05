import { queryOptions, type QueryClient, type QueryKey } from "@tanstack/react-query";
import { toast } from "sonner";

import {
  checkIsAdmin,
  getAccount,
  getAdminUsage,
  getFittingRoom,
  getStylistChat,
  getStylistChats,
  getSavedStylistAdvice,
  getSettings,
  getTryOnJobs,
  getWardrobe,
  syncColouring,
} from "./wardrobe.functions";

/**
 * Re-reads the client's colouring when their default photo changed (a no-op
 * otherwise), then refreshes anything that shows it. Never throws - it is
 * background upkeep, not something the user asked for.
 */
export function refreshColouringInBackground(queryClient: QueryClient) {
  void queryClient
    .fetchQuery({ queryKey: ["colouring-sync"], queryFn: () => syncColouring(), staleTime: 0 })
    .then((result) => {
      if (result.updated) void queryClient.invalidateQueries({ queryKey: ["stylist-advice"] });
    })
    .catch(() => undefined);
}

export type WardrobeData = Awaited<ReturnType<typeof getWardrobe>>;
export type TryOnJobsData = Awaited<ReturnType<typeof getTryOnJobs>>;

/**
 * Mutation handlers that edit the cache on tap: the screen changes instantly,
 * the server catches up behind the scenes, and a failure restores the old data.
 */
export function optimistic<TData, TVars>(
  queryClient: QueryClient,
  queryKey: QueryKey,
  update: (data: TData, vars: TVars) => TData,
) {
  return {
    onMutate: async (vars: TVars) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<TData>(queryKey);
      if (previous !== undefined) queryClient.setQueryData<TData>(queryKey, update(previous, vars));
      return { previous };
    },
    onError: (error: Error, _vars: TVars, context?: { previous: TData | undefined }) => {
      if (context?.previous !== undefined) queryClient.setQueryData(queryKey, context.previous);
      toast.error(error.message);
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey }),
  };
}

/** How long a deleted item can be brought back. */
export const UNDO_MS = 5000;

/**
 * Delete with an undo window instead of a "can't be undone" dialog: the item
 * disappears now, and `commit` (the real delete mutation) runs after UNDO_MS
 * unless Undo is pressed - nothing was deleted yet, so a refetch brings it back.
 * ponytail: the pending delete lives in this tab; closing it inside the window keeps the item.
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
  let undone = false;
  toast(message, {
    duration: UNDO_MS,
    action: {
      label: "Undo",
      onClick: () => {
        undone = true;
        void queryClient.invalidateQueries({ queryKey });
      },
    },
  });
  window.setTimeout(() => {
    if (!undone) commit();
  }, UNDO_MS);
}

export const stylistChatsQuery = queryOptions({
  queryKey: ["stylist-chats"],
  queryFn: () => getStylistChats(),
  staleTime: 60_000,
});
export type StylistChatsData = Awaited<ReturnType<typeof getStylistChats>>;

export const stylistChatQuery = (chatId: string) =>
  queryOptions({
    queryKey: ["stylist-chat", chatId],
    queryFn: () => getStylistChat({ data: { chatId } }),
    staleTime: 60_000,
  });
export type StylistChatData = Awaited<ReturnType<typeof getStylistChat>>;

/** Pieces shown instantly while their upload finishes carry this id prefix. */
export const PENDING_PREFIX = "pending-";
export const isPendingId = (id: string) => id.startsWith(PENDING_PREFIX);

export const wardrobeQuery = queryOptions({
  queryKey: ["wardrobe"],
  queryFn: () => getWardrobe(),
  staleTime: 5 * 60_000,
});

export const settingsQuery = queryOptions({
  queryKey: ["settings"],
  queryFn: () => getSettings(),
  staleTime: 5 * 60_000,
});

export const tryOnJobsQuery = queryOptions({
  queryKey: ["tryon-jobs"],
  queryFn: () => getTryOnJobs(),
  staleTime: 60_000,
});

export const accountQuery = queryOptions({
  queryKey: ["account"],
  queryFn: () => getAccount(),
  staleTime: 5 * 60_000,
});

export const stylistAdviceQuery = queryOptions({
  queryKey: ["stylist-advice"],
  queryFn: () => getSavedStylistAdvice(),
  staleTime: 60_000,
});

export const fittingRoomQuery = queryOptions({
  queryKey: ["fitting-room"],
  queryFn: () => getFittingRoom(),
  staleTime: 30_000,
});

export const CATEGORIES = [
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
] as const;

export const SEASONS = ["spring", "summer", "autumn", "winter", "all_season"] as const;

export const OCCASIONS = [
  "casual",
  "work",
  "formal",
  "party",
  "sport",
  "travel",
  "loungewear",
] as const;

export function pretty(value: string): string {
  return value.replace(/_/g, " ");
}

export const adminStatusQuery = queryOptions({
  queryKey: ["admin-status"],
  queryFn: () => checkIsAdmin(),
  staleTime: 60_000,
});

export const adminUsageQuery = queryOptions({
  queryKey: ["admin-usage"],
  queryFn: () => getAdminUsage(),
  staleTime: 30_000,
});

export const FEEDBACK_KINDS = ["all", "bug", "feature", "design", "other"] as const;
