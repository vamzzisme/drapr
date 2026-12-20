import { STYLING, stylingChoices, type Styling, type StylingKey } from "./drape-styling";

type Piece = { name: string; category: string; pieceLength?: string | null };

/**
 * The stylist's pick for how these pieces are worn (tuck, sleeves, outer
 * layer, hem, belt), for the best rating on this client. One fast call, only
 * over the choices the page shows, answered from a fixed list.
 */
export async function pickStyling(closetId: string, pieces: Piece[]): Promise<{ styling: Styling; why: string }> {
  const choices = stylingChoices(pieces);
  if (!choices.length) return { styling: {}, why: "" };

  const { assertAllowance } = await import("./allowance.server");
  await assertAllowance(closetId, "tag");
  const [{ chatJson, resolveChatTarget }, { clientBrief }, { ownerSql }] = await Promise.all([
    import("./ai-chat.server"),
    import("./rate-outfit.server"),
    import("./db.server"),
  ]);
  const brief = await clientBrief().catch(() => "");
  const menu = choices
    .map(({ key, options }) => `${key}: ${options.map((value) => `"${value}" (${(STYLING[key].options as Record<string, readonly [string, string]>)[value]![0]})`).join(", ")}`)
    .join("\n");
  const raw = await chatJson(await resolveChatTarget("fast"), [
    {
      role: "system",
      content: `You are a personal stylist. Choose how the client should wear these pieces together to look their best: proportions, the occasion the pieces suit, and their build. Answer only from the options given.
Reply with JSON only: {"styling":{"<choice>":"<option>"},"why":"one short plain sentence, no dashes"}`,
    },
    {
      role: "user",
      content: `Pieces: ${pieces.map((piece) => `${piece.name} (${piece.category})`).join("; ")}
${brief ? `Client: ${brief}\n` : ""}Choices:
${menu}`,
    },
  ]);
  await ownerSql()`insert into public.ai_usage (closet_id, kind) values (${closetId}, 'tag')`;

  const parsed = JSON.parse(raw) as { styling?: Record<string, unknown>; why?: unknown };
  const styling: Record<string, string> = {};
  for (const { key, options } of choices) {
    const value = parsed.styling?.[key];
    if (typeof value === "string" && options.includes(value)) styling[key as StylingKey] = value;
  }
  return { styling: styling as Styling, why: typeof parsed.why === "string" ? parsed.why.replace(/[—–]/g, ",").slice(0, 200) : "" };
}
