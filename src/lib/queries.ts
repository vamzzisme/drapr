import { queryOptions } from "@tanstack/react-query";

import {
  checkIsAdmin,
  getAccount,
  getAdminUsage,
  getFittingRoom,
  getSavedStylistAdvice,
  getSettings,
  getTryOnJobs,
  getWardrobe,
} from "./wardrobe.functions";

export const wardrobeQuery = queryOptions({
  queryKey: ["wardrobe"],
  queryFn: () => getWardrobe(),
  staleTime: 15_000,
});

export const settingsQuery = queryOptions({
  queryKey: ["settings"],
  queryFn: () => getSettings(),
  staleTime: 60_000,
});

export const tryOnJobsQuery = queryOptions({
  queryKey: ["tryon-jobs"],
  queryFn: () => getTryOnJobs(),
  staleTime: 10_000,
});

export const accountQuery = queryOptions({
  queryKey: ["account"],
  queryFn: () => getAccount(),
  staleTime: 30_000,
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
