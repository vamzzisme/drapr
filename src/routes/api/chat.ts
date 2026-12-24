import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { MAX_ASK_PIECES } from "@/lib/ask-pieces";

const schema = z.object({
  chatId: z.string().uuid().nullable().default(null),
  text: z.string().max(2000).default(""),
  imageDataUrl: z
    .string()
    .max(9_000_000)
    .refine((value) => value.startsWith("data:image/"))
    .nullable()
    .default(null),
  /** Wardrobe pieces picked in the chat bar to ask about. */
  garmentIds: z.array(z.string().uuid()).max(MAX_ASK_PIECES).default([]),
});

/**
 * The stylist chat, streamed. A plain server route rather than a server
 * function so the reply can flow to the browser word by word.
 */
export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const parsed = schema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) {
          return Response.json({ error: "Send a message or a photo" }, { status: 400 });
        }
        const { getViewer } = await import("@/lib/auth.server");
        if (!(await getViewer())) {
          return Response.json({ error: "Sign in to chat with your stylist" }, { status: 401 });
        }
        const { streamChatResponse } = await import("@/lib/stylist-chat.server");
        return streamChatResponse(parsed.data);
      },
    },
  },
});
