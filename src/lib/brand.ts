/**
 * A shop's name as people say it: "myntra.com" and "www.myntra.com" become
 * "Myntra", "nykaa.in" becomes "Nykaa", "Veirdo | Shop online" becomes "Veirdo".
 * Names that already look like a brand ("H&M", "Levi's") pass through.
 */
export function cleanBrand(raw: string | null | undefined): string | null {
  let name = (raw ?? "").trim();
  if (!name) return null;
  // "Brand | tagline", "Brand - Online Shopping": keep the part before the separator.
  name = name.split(/\s+[|–—-]\s+|\s*[|:]\s*/)[0]!.trim();
  const looksLikeHost = /^[\w.-]+\.[a-z]{2,}$/i.test(name) || /^(www|m|shop)\./i.test(name);
  name = name
    .replace(/^https?:\/\//i, "")
    .replace(/^(www|m|shop|store)\./i, "")
    .replace(/\/.*$/, "")
    // Trailing domain endings, including two-part ones like .co.in.
    .replace(/(\.(co|com|net|org))?\.(com|in|co|net|org|shop|store|online|fashion|clothing|io|uk|us)$/i, "")
    .trim();
  if (!name) return null;
  // A bare host was lowercase; give it a capital. Real brand casing stays.
  return looksLikeHost ? name.charAt(0).toUpperCase() + name.slice(1) : name;
}
