export type TryOnEngine =
  "cloudflare_klein" | "mock" | "hf_spaces" | "openai_byok" | "gemini_byok" | "gemini_shared";

/** One piece being draped, in layering order. */
export type TryOnPiece = {
  /** The garment's id, so a piece an engine couldn't drape can be reported. */
  id: string;
  url: string;
  /** Human description, e.g. "charcoal wool blazer". */
  description: string;
  /** Where it sits: top, bottom, full-body, an outer layer over the top, or accessory. */
  slot: "top" | "bottom" | "full" | "outer" | "accessory";
  /** Wardrobe category ("eyewear", "footwear"…), for pieces that need their own placement. */
  category?: string;
  /** The tagged colour word; only used to find the cloth in the photo, never sent as a colour. */
  colour?: string | null;
  /** The cloth's own colour measured from its photo, as hex (see cloth-colour.ts). */
  cloth?: string | null;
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
  /** How the wearer wants the pieces worn (tucked, rolled, closed...), as prompt sentences. */
  styling?: string[];
  /** Use the finer, costlier model where the engine has one. */
  fineDetail?: boolean;
  openaiKey?: string | null;
  geminiKey?: string | null;
};

export type TryOnOutput = {
  bytes: Uint8Array;
  contentType: string;
  /** Which concrete model/space produced this image, when known. */
  detail?: string;
  /** Ids of pieces this engine left out (it can't drape them, or that step failed). */
  skipped?: string[];
};

export type TryOnProvider = {
  id: TryOnEngine;
  label: string;
  isAvailable: (input: TryOnInput) => boolean;
  run: (input: TryOnInput) => Promise<TryOnOutput>;
};
