export type TryOnEngine = "lovable_ai" | "mock" | "hf_spaces" | "openai_byok" | "gemini_byok";

export type TryOnInput = {
  personUrl: string;
  garmentUrl: string;
  garmentDescription: string;
  openaiKey?: string | null;
  geminiKey?: string | null;
};

export type TryOnOutput = {
  bytes: Uint8Array;
  contentType: string;
};

export type TryOnProvider = {
  id: TryOnEngine;
  label: string;
  isAvailable: (input: TryOnInput) => boolean;
  run: (input: TryOnInput) => Promise<TryOnOutput>;
};
