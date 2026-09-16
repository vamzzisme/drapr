export type TryOnEngine =
  "lovable_ai" | "mock" | "hf_spaces" | "openai_byok" | "gemini_byok" | "gemini_shared";

/** One piece being draped, in layering order. */
export type TryOnPiece = {
  url: string;
  /** Human description, e.g. "charcoal wool blazer". */
  description: string;
  /** Where it sits: top, bottom, full-body or accessory. */
  slot: "top" | "bottom" | "full" | "accessory";
};

/** Body measurements used to size the drape correctly. */
export type FitProfile = {
  heightCm?: number | null;
  weightKg?: number | null;
  chestCm?: number | null;
  waistCm?: number | null;
  hipsCm?: number | null;
  preferredSize?: string | null;
  shoeSize?: string | null;
};

export type TryOnInput = {
  personUrl: string;
  garmentUrl: string;
  garmentDescription: string;
  /** Full ordered set of pieces. When absent, the single garment above is used. */
  pieces?: TryOnPiece[];
  fit?: FitProfile | null;
  openaiKey?: string | null;
  geminiKey?: string | null;
};

export type TryOnOutput = {
  bytes: Uint8Array;
  contentType: string;
  /** Which concrete model/space produced this image, when known. */
  detail?: string;
};

export type TryOnProvider = {
  id: TryOnEngine;
  label: string;
  isAvailable: (input: TryOnInput) => boolean;
  run: (input: TryOnInput) => Promise<TryOnOutput>;
};
