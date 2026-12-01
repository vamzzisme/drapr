import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Pulls the product link out of whatever a shopping app's Share puts on the
 * clipboard ("Hey, look what I found on Myntra! https://myntr.it/abc").
 * Returns null when the text has no link in it.
 */
export function extractLink(text: string): string | null {
  const found =
    text.match(/https?:\/\/[^\s<>"'`]+/i)?.[0] ??
    // "www.shop.com/item" or "amzn.in/d/xyz" with the scheme left off.
    text.match(/(?:^|\s)((?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}\/[^\s<>"'`]*)/i)?.[1];
  if (!found) return null;
  // Sentence punctuation and closing brackets stuck to the end aren't part of the link.
  const trimmed = found.replace(/[)\]}>.,;:!?'"]+$/, "");
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    return new URL(withScheme).toString();
  } catch {
    return null;
  }
}
