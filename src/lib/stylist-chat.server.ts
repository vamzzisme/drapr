import { chatStream, resolveChatTarget } from "./ai-chat.server";
import { requireClosetId } from "./closet.server";
import { getAdmin } from "./db.server";
import { matchPieces } from "./match-garments";
import { removeObject, resolveImage } from "./storage.server";

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  imageSrc: string | null;
  garmentIds: string[];
  createdAt: string;
};

export type ChatSummary = { id: string; title: string; updatedAt: string };

/** How many earlier turns the stylist re-reads each time. */
const HISTORY = 16;

const SYSTEM = `You are Drapr's personal stylist, chatting with one client about what to wear.
You know their wardrobe, measurements and colouring (below). Be warm, specific and concise - like a stylist friend texting back.
Write your reply as plain text: no markdown headings or bold. Short paragraphs; "- " bullets are fine for lists. Usually under 120 words unless they ask for detail.
Then ALWAYS end with one final line listing the EXACT names of the wardrobe pieces your reply recommends or discusses, in order, separated by " | ":
PIECES: White oxford shirt | Navy chinos
Write "PIECES: none" when there are none. Never mention this line in the reply.
- Build outfits from their wardrobe first; when something is missing, describe a generic piece to buy (type, cut, colour), never a shop or link.
- When they send a photo of an outfit, rate it out of 10 for how it suits THEM (colours against their colouring, cut against their proportions, occasion), say what works, and give fixes from their wardrobe.
- Talk about how clothes work with their colouring and proportions; never criticise the body, weight, age, ethnicity or looks.
- Stay on style, clothes, grooming and shopping; gently steer anything else back.`;

const COLUMNS = "id, role, content, image_key, garment_ids, created_at";

type Row = {
  id: string;
  role: string;
  content: string;
  image_key: string | null;
  garment_ids: string[];
  created_at: string;
};

async function toMessage(row: Row): Promise<ChatMessage> {
  return {
    id: row.id,
    role: row.role === "assistant" ? "assistant" : "user",
    content: row.content,
    imageSrc: row.image_key ? await resolveImage(row.image_key, null) : null,
    garmentIds: row.garment_ids ?? [],
    createdAt: row.created_at,
  };
}

const NOT_SET_UP = "The chat isn't set up yet - apply the stylist chat migrations";

/** This closet's conversations, most recently active first. */
export async function listChats(): Promise<ChatSummary[]> {
  const closetId = await requireClosetId();
  const { data, error } = await getAdmin()
    .from("stylist_chats")
    .select("id, title, updated_at")
    .eq("closet_id", closetId)
    .order("updated_at", { ascending: false })
    .limit(100);
  if (error) return [];
  return (data ?? []).map((row) => ({ id: row.id, title: row.title, updatedAt: row.updated_at }));
}

/** One conversation so far, oldest first. */
export async function listChat(chatId: string): Promise<ChatMessage[]> {
  const closetId = await requireClosetId();
  const { data, error } = await getAdmin()
    .from("stylist_messages")
    .select(COLUMNS)
    .eq("closet_id", closetId)
    .eq("chat_id", chatId)
    .order("created_at", { ascending: false })
    .limit(80);
  if (error) return [];
  return Promise.all((data ?? []).reverse().map(toMessage));
}

/** A chat's title: the first thing the client asked, cut to fit a list. */
function titleFrom(text: string, hasPhoto: boolean): string {
  const line = text.replace(/\s+/g, " ").trim();
  if (!line) return hasPhoto ? "Outfit photo" : "New chat";
  return line.length > 48 ? `${line.slice(0, 47).trimEnd()}…` : line;
}

/** Everything the stylist should know about this client, as one block of text. */
async function context(): Promise<{ text: string; garments: Awaited<ReturnType<typeof loadGarments>> }> {
  const [{ clientBrief }, { loadSavedAdvice }, garments] = await Promise.all([
    import("./rate-outfit.server"),
    import("./stylist.server"),
    loadGarments(),
  ]);
  const [brief, saved, history] = await Promise.all([
    clientBrief().catch(() => ""),
    loadSavedAdvice().catch(() => null),
    ratingHistory(new Map(garments.map((g) => [g.id, g.name]))).catch(() => ""),
  ]);
  const advice = saved?.advice;
  const text = [
    `Client: ${brief || "no measurements or colouring on file yet"}.`,
    advice?.palette.length ? `Their best palette: ${advice.palette.join(", ")}.` : null,
    advice?.complexion?.read ? `Colouring read: ${advice.complexion.read}` : null,
    history || null,
    `Wardrobe (${garments.length} pieces):`,
    garments.length
      ? garments
          .slice(0, 120)
          .map((g) => [g.name, g.colour, g.brand, g.category, g.season, g.occasion].filter(Boolean).join(" · "))
          .join("\n")
      : "(empty)",
  ]
    .filter(Boolean)
    .join("\n");
  return { text, garments };
}

/**
 * Every recent rating - photo ratings and rated try-ons - as compact lines, so
 * the stylist can see patterns in what scores well on this client.
 */
async function ratingHistory(names: Map<string, string>): Promise<string> {
  const closetId = await requireClosetId();
  const admin = getAdmin();
  const [{ data: photos }, { data: fits }] = await Promise.all([
    admin
      .from("outfit_ratings")
      .select("score, payload, created_at")
      .eq("closet_id", closetId)
      .order("created_at", { ascending: false })
      .limit(20),
    admin
      .from("tryon_jobs")
      .select("ai_note, garment_ids, garment_id, created_at")
      .eq("closet_id", closetId)
      .eq("status", "succeeded")
      .not("ai_note", "is", null)
      .order("created_at", { ascending: false })
      .limit(40),
  ]);
  const { parseFitNote } = await import("./tryon-note.server");
  const day = (iso: string) => iso.slice(0, 10);

  const photoLines = (photos ?? []).map((row) => {
    const verdict = (row.payload as { verdict?: string } | null)?.verdict ?? "";
    return `- ${day(row.created_at)} photo ${row.score}/10: ${verdict}`;
  });
  const fitLines = (fits ?? [])
    .map((row) => {
      const note = parseFitNote(row.ai_note);
      if (!note?.score) return null;
      const ids = row.garment_ids?.length ? row.garment_ids : row.garment_id ? [row.garment_id] : [];
      const pieces = ids.map((id) => names.get(id)).filter(Boolean).join(" + ") || "removed pieces";
      return `- ${day(row.created_at)} try-on ${note.score}/10 (${pieces}): ${note.overall ?? ""}`;
    })
    .filter((line): line is string => !!line)
    .slice(0, 20);

  if (!photoLines.length && !fitLines.length) return "";
  return [
    "Their rating history (newest first) - use the patterns: what scores high on them, what keeps scoring low:",
    ...photoLines,
    ...fitLines,
  ].join("\n");
}

async function loadGarments() {
  const { loadWardrobe } = await import("./wardrobe.server");
  return (await loadWardrobe()).garments;
}

export type ChatEvent =
  | { type: "chat"; chat: ChatSummary }
  | { type: "user"; message: ChatMessage }
  | { type: "delta"; text: string }
  | { type: "done"; message: ChatMessage }
  | { type: "error"; message: string };

const MARKER = "PIECES:";

/** The part of a growing reply that is safe to show: never the PIECES line, even half-written. */
function visiblePart(full: string): string {
  const at = full.indexOf(MARKER);
  // Untrimmed: text already sent must never shrink. The saved reply is trimmed instead.
  if (at !== -1) return full.slice(0, at);
  const lineStart = full.lastIndexOf("\n") + 1;
  const tail = full.slice(lineStart);
  // Hold back a last line that could still turn into "PIECES:".
  return tail && MARKER.startsWith(tail.trimStart()) ? full.slice(0, lineStart) : full;
}

/**
 * Saves the client's message, then streams the stylist's reply as it is written.
 * The finished reply is saved with the wardrobe pieces it named.
 */
export async function* streamChat(input: ChatInput): AsyncGenerator<ChatEvent> {
  const closetId = await requireClosetId();
  const admin = getAdmin();
  const text = input.text.trim();
  if (!text && !input.imageDataUrl) throw new Error("Say something or add a photo");

  // No chat id means "start a new conversation", titled from this first message.
  let chatId = input.chatId;
  if (chatId) {
    const { data: owned } = await admin
      .from("stylist_chats")
      .select("id")
      .eq("id", chatId)
      .eq("closet_id", closetId)
      .maybeSingle();
    if (!owned) throw new Error("That chat no longer exists");
  } else {
    const { data: created, error } = await admin
      .from("stylist_chats")
      .insert({ closet_id: closetId, title: titleFrom(text, !!input.imageDataUrl) })
      .select("id, title, updated_at")
      .single();
    if (error || !created) throw new Error(NOT_SET_UP);
    chatId = created.id;
    yield { type: "chat", chat: { id: created.id, title: created.title, updatedAt: created.updated_at } };
  }

  const [{ data: past, error: pastError }, ctx] = await Promise.all([
    admin
      .from("stylist_messages")
      .select("role, content, image_key")
      .eq("chat_id", chatId)
      .order("created_at", { ascending: false })
      .limit(HISTORY),
    context(),
  ]);
  if (pastError) throw new Error(NOT_SET_UP);

  let imageKey: string | null = null;
  if (input.imageDataUrl) {
    const { storeImage } = await import("./wardrobe.server");
    imageKey = await storeImage("chat", input.imageDataUrl);
  }
  const { data: userRow, error: userError } = await admin
    .from("stylist_messages")
    .insert({ closet_id: closetId, chat_id: chatId, role: "user", content: text, image_key: imageKey })
    .select(COLUMNS)
    .single();
  if (userError || !userRow) throw new Error(NOT_SET_UP);
  yield { type: "user", message: await toMessage(userRow) };

  // Earlier photos are not re-sent - only the one attached to this turn.
  const history = (past ?? []).reverse().map((row) => ({
    role: row.role === "assistant" ? "assistant" : "user",
    content: row.image_key ? `${row.content}\n[sent a photo]`.trim() : row.content,
  }));
  const ask = text || "What do you think of this outfit on me?";

  let full = "";
  let shown = 0;
  for await (const piece of chatStream(await resolveChatTarget("smart"), [
    { role: "system", content: `${SYSTEM}\n\n${ctx.text}` },
    ...history,
    {
      role: "user",
      content: input.imageDataUrl
        ? [
            { type: "text", text: ask },
            { type: "image_url", image_url: { url: input.imageDataUrl } },
          ]
        : ask,
    },
  ])) {
    full += piece;
    const visible = visiblePart(full);
    if (visible.length > shown) {
      yield { type: "delta", text: visible.slice(shown) };
      shown = visible.length;
    }
  }

  const at = full.indexOf(MARKER);
  const reply =
    (at === -1 ? full : full.slice(0, at)).trim().slice(0, 4000) ||
    "Sorry - I lost my train of thought. Could you ask that again?";
  const names =
    at === -1
      ? []
      : full
          .slice(at + MARKER.length)
          .split("\n")[0]!
          .split("|")
          .map((name) => name.trim())
          .filter((name) => name && name.toLowerCase() !== "none")
          .slice(0, 8);
  const garmentIds = matchPieces(names, ctx.garments)
    .map((match) => match.garment?.id)
    .filter((id): id is string => !!id);

  const { data: botRow, error: botError } = await admin
    .from("stylist_messages")
    .insert({ closet_id: closetId, chat_id: chatId, role: "assistant", content: reply, garment_ids: garmentIds })
    .select(COLUMNS)
    .single();
  if (botError || !botRow) throw new Error("The reply couldn't be saved - try again");
  // Bump the chat to the top of the list.
  await admin.from("stylist_chats").update({ updated_at: new Date().toISOString() }).eq("id", chatId);
  yield { type: "done", message: await toMessage(botRow) };
}

/** Wraps {@link streamChat} as a newline-delimited JSON response. */
export type ChatInput = { chatId: string | null; text: string; imageDataUrl: string | null };

export function streamChatResponse(input: ChatInput): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: ChatEvent) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      try {
        for await (const event of streamChat(input)) send(event);
      } catch (error) {
        send({ type: "error", message: error instanceof Error ? error.message : "The stylist went quiet" });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(body, {
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      // Ask proxies not to buffer, so words arrive as they are written.
      "x-accel-buffering": "no",
    },
  });
}

/** Deletes one conversation, photos included. */
export async function deleteChat(chatId: string): Promise<{ id: string }> {
  const closetId = await requireClosetId();
  const admin = getAdmin();
  // Collect the photos first: the cascade removes the message rows that name them.
  const { data } = await admin
    .from("stylist_messages")
    .select("image_key")
    .eq("chat_id", chatId)
    .eq("closet_id", closetId);
  await admin.from("stylist_chats").delete().eq("id", chatId).eq("closet_id", closetId);
  await Promise.all(
    (data ?? [])
      .map((row) => row.image_key)
      .filter((key): key is string => !!key)
      .map((key) => removeObject(key).catch(() => undefined)),
  );
  return { id: chatId };
}
