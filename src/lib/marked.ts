/**
 * A try-on result with the "DRAPR." mark burned in is stored at
 * `<clean key>.marked.jpg`; the clean render stays beside it for edits,
 * the face swap and the stylist.
 */
export const MARKED = ".marked.jpg";
export const isMarked = (key: string | null | undefined) => Boolean(key?.endsWith(MARKED));
export const cleanKey = <T extends string | null | undefined>(key: T): T =>
  (isMarked(key) ? key!.slice(0, -MARKED.length) : key) as T;
