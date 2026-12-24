import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { CloudSun, History, ImagePlus, Palette, Plus, Send, Shirt, Star, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { AskPiecesDialog, AskPiecesTray } from "@/components/atelier/ask-pieces";
import { RatingCard } from "@/components/atelier/rate-outfit";
import { PageTop } from "@/components/atelier/page-top";
import { KeyIssueNotice } from "@/components/atelier/key-issue-notice";
import { StyleNotes } from "@/components/atelier/style-notes";
import { ZoomImage } from "@/components/atelier/zoom-image";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { fileToCompressedDataUrl } from "@/lib/image-compress";
import { backend } from "@/lib/backend";
import {
  deleteWithUndo,
  optimistic,
  refreshColouringInBackground,
  stylistChatQuery,
  stylistChatsQuery,
  wardrobeQuery,
  type StylistChatData,
  type StylistChatsData,
} from "@/lib/queries";
import type { ChatEvent, ChatMessage } from "@/lib/stylist-chat.server";
import type { Garment } from "@/lib/wardrobe.server";
import { rateStylistOutfit, removeStylistChat } from "@/lib/wardrobe.functions";
import { todaysWeather } from "@/lib/weather";

export const Route = createFileRoute("/_authenticated/stylist")({
  /** ?c=<chat id> is the open conversation; none means a fresh one. */
  validateSearch: (search: Record<string, unknown>): { c?: string | undefined } =>
    typeof search["c"] === "string" ? { c: search["c"] } : {},
  head: () => ({
    meta: [
      { title: "Stylist · Drapr" },
      {
        name: "description",
        content:
          "Your AI stylist: chat about what to wear, or send a photo and get your outfit rated.",
      },
    ],
  }),
  component: ChatPage,
});

const STARTERS = [
  "What should I wear to a dinner date tonight?",
  "Build me three work outfits from my wardrobe",
  "Which colours suit me best?",
  "What's missing from my wardrobe?",
];

/** Occasions for "Dress me for today's weather" - the wardrobe's own occasion tags. */
const OCCASIONS = ["casual", "work", "formal", "party", "sport", "travel"];

function ChatPage() {
  const queryClient = useQueryClient();
  // Once per visit: make sure the colouring read matches the current photo.
  useEffect(() => refreshColouringInBackground(queryClient), [queryClient]);
  const navigate = useNavigate({ from: Route.fullPath });
  const chatId = Route.useSearch().c ?? null;
  const chats = useQuery(stylistChatsQuery);
  const chat = useQuery({ ...stylistChatQuery(chatId ?? ""), enabled: !!chatId });
  const wardrobe = useQuery(wardrobeQuery);
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  /** Wardrobe pieces the next message is about. */
  const [pieceIds, setPieceIds] = useState<string[]>([]);
  const [pickingPieces, setPickingPieces] = useState(false);
  const [occasion, setOccasion] = useState("casual");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [readingWeather, setReadingWeather] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  /** Set when "Rate my outfit" opened the picker: the chosen photo is rated straight away. */
  const rateNext = useRef(false);
  const endRef = useRef<HTMLDivElement>(null);

  const garments = new Map((wardrobe.data?.garments ?? []).map((g) => [g.id, g]));
  const askPieces = pieceIds.flatMap((id) => garments.get(id) ?? []);
  const messages = chatId ? (chat.data ?? []) : [];

  const openChat = (id: string | null) => navigate({ search: id ? { c: id } : {}, replace: false, viewTransition: false });

  /** The turn in flight: its chat, the client's message, the reply text so far, and the saved reply. */
  const [turn, setTurn] = useState<{
    chatId: string | null;
    /** A "Rate my outfit" turn: no streaming, the reply is a rating card. */
    rating?: boolean;
    user: ChatMessage;
    received: string;
    final: ChatMessage | null;
  } | null>(null);
  const [shown, setShown] = useState(0);
  const sending = turn !== null;

  // Reveal the reply one word at a time; skip ahead when the stream runs far in front.
  const received = turn?.received ?? "";
  useEffect(() => {
    if (shown >= received.length) return;
    const timer = setTimeout(() => {
      const behind = received.length - shown;
      const words = behind > 240 ? 4 : behind > 80 ? 2 : 1;
      let next = shown;
      for (let i = 0; i < words && next < received.length; i += 1) {
        const space = received.slice(next + 1).search(/\s/);
        next = space === -1 ? received.length : next + 1 + space;
      }
      setShown(next);
    }, 35);
    return () => clearTimeout(timer);
  }, [shown, received]);

  // Once every word is on screen, file the saved reply into the conversation.
  useEffect(() => {
    if (!turn?.final || shown < turn.received.length) return;
    const { user, final } = turn;
    if (turn.chatId) {
      queryClient.setQueryData<StylistChatData>(stylistChatQuery(turn.chatId).queryKey, (old) => [
        ...(old ?? []),
        user,
        final,
      ]);
    }
    setTurn(null);
    setShown(0);
    // The chat just moved to the top of the list.
    void queryClient.invalidateQueries({ queryKey: stylistChatsQuery.queryKey });
  }, [turn, shown, queryClient]);

  async function send(value: string, imageDataUrl: string | null, garmentIds: string[]) {
    setText("");
    setPhoto(null);
    setPieceIds([]);
    setShown(0);
    setTurn({
      chatId,
      user: {
        id: "pending",
        role: "user",
        content: value,
        imageSrc: imageDataUrl,
        garmentIds,
        createdAt: new Date().toISOString(),
        rating: null,
      },
      received: "",
      final: null,
    });
    try {
      const { data } = await backend.auth.getSession();
      const token = data.session?.access_token;
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ chatId, text: value, imageDataUrl, garmentIds }),
      });
      if (!response.ok || !response.body) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? "The stylist couldn't answer. Try again.");
      }
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      let finished = false;
      while (!finished) {
        const { value: chunk, done } = await reader.read();
        if (done) break;
        buffer += chunk;
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const event = JSON.parse(line) as ChatEvent;
          if (event.type === "error") throw new Error(event.message);
          if (event.type === "chat") {
            // A brand-new conversation: list it, seed it empty so it doesn't refetch, open it.
            const created = event.chat;
            queryClient.setQueryData<StylistChatsData>(stylistChatsQuery.queryKey, (old) => [
              created,
              ...(old ?? []),
            ]);
            queryClient.setQueryData<StylistChatData>(stylistChatQuery(created.id).queryKey, []);
            setTurn((t) => (t ? { ...t, chatId: created.id } : t));
            void navigate({ search: { c: created.id }, replace: true, viewTransition: false });
          }
          if (event.type === "user") setTurn((t) => (t ? { ...t, user: event.message } : t));
          if (event.type === "delta") {
            setTurn((t) => (t ? { ...t, received: t.received + event.text } : t));
          }
          if (event.type === "done") {
            // The saved text is authoritative - it drops the hidden PIECES line.
            setTurn((t) =>
              t ? { ...t, received: event.message.content, final: event.message } : t,
            );
            finished = true;
          }
        }
      }
      if (!finished) throw new Error("The reply was cut off. Try again.");
      // A failed own key is recorded server-side; refresh so the notice shows.
      void queryClient.invalidateQueries({ queryKey: ["settings"] });
    } catch (error) {
      setTurn(null);
      setShown(0);
      // Hand the draft back so nothing typed is lost.
      setText(value);
      setPhoto(imageDataUrl);
      setPieceIds(garmentIds);
      toast.error(error instanceof Error ? error.message : "The stylist couldn't answer");
      void queryClient.invalidateQueries({ queryKey: ["stylist-chat"] });
      void queryClient.invalidateQueries({ queryKey: stylistChatsQuery.queryKey });
    }
  }

  const dropChat = useMutation({
    mutationFn: (id: string) => removeStylistChat({ data: { chatId: id } }),
    ...optimistic(queryClient, stylistChatsQuery.queryKey, (old: StylistChatsData, id: string) =>
      old.filter((item) => item.id !== id),
    ),
  });

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, sending, shown]);

  function submit(value = text) {
    if (sending || (!value.trim() && !photo && !askPieces.length)) return;
    const question =
      value.trim() ||
      (photo || !askPieces.length
        ? ""
        : askPieces.length === 1
          ? "What goes well with this?"
          : "What do you think of these together?");
    void send(question, photo, askPieces.map((garment) => garment.id));
  }

  /** Rates an outfit photo inside this chat; the reply arrives as a rating card. */
  async function rate(imageDataUrl: string, note: string) {
    setText("");
    setPhoto(null);
    setShown(0);
    setTurn({
      chatId,
      rating: true,
      user: {
        id: "pending",
        role: "user",
        content: note || "Rate my outfit",
        imageSrc: imageDataUrl,
        garmentIds: [],
        createdAt: new Date().toISOString(),
        rating: null,
      },
      received: "",
      final: null,
    });
    try {
      const result = await rateStylistOutfit({ data: { chatId, imageDataUrl, note } });
      if (result.chat) {
        const created = result.chat;
        queryClient.setQueryData<StylistChatsData>(stylistChatsQuery.queryKey, (old) => [
          created,
          ...(old ?? []),
        ]);
        queryClient.setQueryData<StylistChatData>(stylistChatQuery(created.id).queryKey, []);
        void navigate({ search: { c: created.id }, replace: true, viewTransition: false });
      }
      // Nothing to reveal word by word, so the effect above files both messages at once.
      setTurn((t) =>
        t ? { ...t, chatId: result.chatId, user: result.messages[0]!, final: result.messages[1]! } : t,
      );
    } catch (error) {
      setTurn(null);
      setText(note);
      setPhoto(imageDataUrl);
      toast.error(error instanceof Error ? error.message : "Couldn't rate that outfit");
    }
  }

  /** Asks the stylist for today's outfit, with the local forecast written into the question. */
  async function dressForWeather() {
    if (sending || readingWeather) return;
    setReadingWeather(true);
    try {
      const weather = await todaysWeather();
      submit(`Dress me from my wardrobe for today (${occasion}). The weather here: ${weather}.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't read today's weather");
    } finally {
      setReadingWeather(false);
    }
  }

  /** "Rate my outfit": rate the attached photo, or pick one and rate it as soon as it's chosen. */
  function startRating() {
    if (sending) return;
    if (photo) {
      void rate(photo, text.trim());
      return;
    }
    rateNext.current = true;
    fileRef.current?.click();
  }

  async function attach(file: File | undefined) {
    if (!file) {
      rateNext.current = false;
      return;
    }
    try {
      const dataUrl = await fileToCompressedDataUrl(file);
      if (rateNext.current) {
        rateNext.current = false;
        void rate(dataUrl, text.trim());
      } else {
        setPhoto(dataUrl);
      }
    } catch (error) {
      rateNext.current = false;
      toast.error(error instanceof Error ? error.message : "Could not read that image");
    }
  }

  const chatList = (
    <ul className="flex flex-col gap-1">
      {(chats.data ?? []).map((item) => (
        <li
          key={item.id}
          className={`group flex items-center rounded-2xl pr-1 ${
            item.id === chatId ? "bg-foreground text-background" : "hover:bg-card"
          }`}
        >
          <button
            type="button"
            onClick={() => {
              setHistoryOpen(false);
              void openChat(item.id);
            }}
            disabled={sending}
            aria-current={item.id === chatId ? "page" : undefined}
            className={`copy-sm min-w-0 flex-1 truncate py-2.5 pl-4 pr-1 text-left disabled:opacity-60 ${
              item.id === chatId ? "" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {item.title}
          </button>
          <button
            type="button"
            onClick={() => {
              if (item.id === chatId) void openChat(null);
              deleteWithUndo(
                queryClient,
                stylistChatsQuery.queryKey,
                (old: StylistChatsData) => old.filter((chat) => chat.id !== item.id),
                "Chat deleted",
                () => dropChat.mutate(item.id),
              );
            }}
            disabled={sending}
            aria-label={`Delete chat: ${item.title}`}
            className="rounded-full p-2 opacity-60 hover:opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus:opacity-100"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col px-4 pb-4 sm:px-8">
      <PageTop
        title="Stylist"
        note="Ask what to wear, or get a fit rated"
        action={
          <div className="flex items-center gap-2">
          {(chats.data ?? []).length ? (
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              aria-label="Your chats"
              className="micro inline-flex items-center gap-2 rounded-full bg-card px-4 py-3 shadow-[0_1px_2px_rgb(0_0_0/0.05),0_6px_16px_-8px_rgb(0_0_0/0.2)] lg:hidden"
            >
              <History className="h-3.5 w-3.5" /> {(chats.data ?? []).length}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => openChat(null)}
            disabled={sending}
            aria-label="New chat"
            className="micro inline-flex items-center gap-2 rounded-full bg-card px-4 py-3 shadow-[0_1px_2px_rgb(0_0_0/0.05),0_6px_16px_-8px_rgb(0_0_0/0.2)] disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" /> <span className="hidden sm:inline">New chat</span>
          </button>
          </div>
        }
      />

      <KeyIssueNotice className="mb-4" />

      <AskPiecesDialog
        open={pickingPieces}
        onOpenChange={setPickingPieces}
        garments={wardrobe.data?.garments ?? []}
        picked={pieceIds}
        onChange={setPieceIds}
      />

      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="max-h-[80vh] lg:max-w-md overflow-y-auto p-3 sm:p-4">
          <DialogTitle className="display text-display-xs px-1 pr-12">Your chats</DialogTitle>
          {chatList}
        </DialogContent>
      </Dialog>

      {/* Your palette, pairings and colouring read (moved here from the old Profile page). */}
      <details
        id="style-notes"
        ref={(node) => {
          // Home's Style profile card links here with #style-notes: open it.
          if (node && typeof window !== "undefined" && window.location.hash === "#style-notes") node.open = true;
        }}
        className="group rounded-3xl bg-card px-4 py-3.5 shadow-[0_1px_2px_rgb(0_0_0/0.04)] ring-1 ring-border/60">
        <summary className="ui-label flex cursor-pointer list-none items-center justify-between font-semibold [&::-webkit-details-marker]:hidden">
          <span className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-sand">
              <Palette className="h-3.5 w-3.5" />
            </span>
            Your style notes
          </span>
          <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-full bg-secondary text-muted-foreground transition-transform group-open:rotate-45">+</span>
        </summary>
        <StyleNotes />
      </details>

      {/* minmax(0,1fr): a grid column otherwise grows to its widest child, so the
          chat row widened the page instead of scrolling on phones. */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        {/* Desktop: a sidebar of chats. Phones: behind the Chats button up top. */}
        <nav aria-label="Your chats" className="hidden min-w-0 pt-6 lg:block">
          {chatList}
        </nav>

        <div className="flex min-w-0 flex-col">
          <div className="flex-1 space-y-5 py-6" aria-live="polite">
            {chatId && chat.isPending ? (
              <div className="space-y-3">
                <Skeleton className="h-16 w-2/3 rounded-3xl" />
                <Skeleton className="ml-auto h-10 w-1/2 rounded-3xl" />
              </div>
            ) : messages.length === 0 && !turn ? (
              <div className="py-2">
                <p className="copy text-muted-foreground">
                  Ask anything about what to wear, or send a photo of your outfit for a rating.
                </p>
                <div className="mt-5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={startRating}
                    className="micro inline-flex items-center gap-1.5 bg-foreground px-4 py-2.5 text-left text-background ink-fill ink-fill-invert"
                  >
                    <Star className="h-3 w-3" /> Rate my outfit
                  </button>
                  <span className="inline-flex overflow-hidden rounded-2xl bg-card ring-1 ring-border">
                    <button
                      type="button"
                      onClick={() => void dressForWeather()}
                      disabled={readingWeather}
                      className="ui-label inline-flex items-center gap-1.5 px-4 py-2.5 text-left disabled:opacity-60"
                    >
                      <CloudSun className="h-3 w-3" />
                      {readingWeather ? "Checking the weather…" : "Dress me for today's weather"}
                    </button>
                    <select
                      value={occasion}
                      onChange={(event) => setOccasion(event.target.value)}
                      aria-label="Occasion"
                      className="ui-label border-l border-border bg-card px-2 capitalize"
                    >
                      {OCCASIONS.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                  </span>
                  {STARTERS.map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      onClick={() => submit(starter)}
                      className="ui-label rounded-2xl bg-card px-4 py-2.5 text-left ring-1 ring-border hover:ring-foreground"
                    >
                      {starter}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((message) => (
                <div
                  key={message.id}
                  className={
                    message.role === "user" ? "ml-auto max-w-[85%]" : "mr-auto max-w-[92%]"
                  }
                >
                  {message.imageSrc ? (
                    // A stylist message with an image is the try-on a chat was started from.
                    <div
                      className={`mb-2 h-48 w-36 overflow-hidden rounded-2xl ${
                        message.role === "user" ? "ml-auto" : ""
                      }`}
                    >
                      <ZoomImage
                        src={message.imageSrc}
                        alt={message.role === "user" ? "Photo you sent" : "Your try-on"}
                        className="h-full w-full"
                      />
                    </div>
                  ) : null}
                  {message.rating ? (
                    <RatingCard rating={message.rating} messageId={message.id} />
                  ) : message.content ? (
                    <p
                      className={`copy-sm whitespace-pre-wrap px-4 py-3 ${
                        message.role === "user"
                          ? "rounded-3xl rounded-br-lg bg-foreground text-background"
                          : "rounded-3xl rounded-bl-lg bg-card shadow-[0_1px_2px_rgb(0_0_0/0.05)]"
                      }`}
                    >
                      {message.content}
                    </p>
                  ) : null}
                  <PieceRow ids={message.garmentIds} garments={garments} mine={message.role === "user"} />
                </div>
              ))
            )}
            {turn ? (
              <>
                <div className="ml-auto max-w-[85%]">
                  {turn.user.imageSrc ? (
                    <div className="mb-2 ml-auto h-48 w-36 overflow-hidden rounded-2xl">
                      <ZoomImage src={turn.user.imageSrc} alt="Photo you sent" className="h-full w-full" />
                    </div>
                  ) : null}
                  {turn.user.content ? (
                    <p className="copy-sm whitespace-pre-wrap rounded-3xl rounded-br-lg bg-foreground px-4 py-3 text-background">
                      {turn.user.content}
                    </p>
                  ) : null}
                  <PieceRow ids={turn.user.garmentIds} garments={garments} mine />
                </div>
                {shown > 0 ? (
                  <p className="copy-sm mr-auto max-w-[92%] whitespace-pre-wrap rounded-3xl rounded-bl-lg bg-card px-4 py-3 shadow-[0_1px_2px_rgb(0_0_0/0.05)]">
                    {received.slice(0, shown)}
                  </p>
                ) : (
                  <p className="ui-label mr-auto inline-flex items-center gap-2 rounded-full bg-card px-4 py-2.5 text-muted-foreground">
                    <span className="drape-dot h-2 w-2 rounded-full bg-accent" />
                    {turn.rating
                      ? "Looking you over: colours, fit and proportion…"
                      : "Your stylist is typing…"}
                  </p>
                )}
              </>
            ) : null}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
            className="sticky bottom-[calc(6rem+env(safe-area-inset-bottom))] rounded-[1.75rem] bg-card/95 p-2 shadow-[0_1px_2px_rgb(0_0_0/0.06),0_18px_40px_-16px_rgb(0_0_0/0.3)] ring-1 ring-border/60 backdrop-blur-xl md:bottom-4"
          >
            <AskPiecesTray
              garments={askPieces}
              onRemove={(id) => setPieceIds((prev) => prev.filter((other) => other !== id))}
            />
            {photo ? (
              <div className="relative mb-3 h-24 w-18">
                <img src={photo} alt="Attached outfit" className="h-24 w-18 rounded-xl object-cover" />
                <button
                  type="button"
                  onClick={() => setPhoto(null)}
                  aria-label="Remove photo"
                  className="absolute -right-2 -top-2 rounded-full border border-border bg-background p-1"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : null}
            <div className="flex items-end gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                aria-label="Attach a photo"
                className="shrink-0 rounded-full bg-secondary p-2.5 hover:bg-sand"
              >
                <ImagePlus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setPickingPieces(true)}
                aria-label="Choose clothes to ask about"
                title="Choose clothes to ask about"
                className="shrink-0 rounded-full bg-secondary p-2.5 hover:bg-sand"
              >
                <Shirt className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={startRating}
                disabled={sending}
                aria-label="Rate my outfit"
                title="Rate my outfit"
                className="shrink-0 rounded-full bg-secondary p-2.5 hover:bg-sand disabled:opacity-40"
              >
                <Star className="h-4 w-4" />
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(event) => {
                  void attach(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
              <Textarea
                value={text}
                onChange={(event) => setText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    submit();
                  }
                }}
                placeholder={photo ? "Ask about this…" : askPieces.length ? "Ask about these…" : "Ask your stylist…"}
                rows={1}
                maxLength={2000}
                className="min-h-10 resize-none rounded-2xl border-0 bg-transparent shadow-none focus-visible:ring-0"
              />
              <button
                type="submit"
                disabled={sending || (!text.trim() && !photo && !askPieces.length)}
                aria-label="Send"
                className="shrink-0 rounded-full bg-foreground p-2.5 text-background transition-transform active:scale-90 disabled:opacity-40"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}

/** The clothes a message is about: the ones you picked, or the ones the stylist named. */
function PieceRow({ ids, garments, mine }: { ids: string[]; garments: Map<string, Garment>; mine: boolean }) {
  const pieces = ids.flatMap((id) => garments.get(id) ?? []);
  if (!pieces.length) return null;
  return (
    <ul className={`mt-2 flex gap-2 overflow-x-auto pb-1 ${mine ? "ml-auto w-fit max-w-full" : ""}`}>
      {pieces.map((garment) => (
        <li key={garment.id} className="w-20 shrink-0">
          <ZoomImage
            src={garment.thumbSrc}
            fullSrc={garment.imageSrc}
            alt={garment.name}
            className="aspect-[3/4] w-full overflow-hidden rounded-xl"
          />
          <Link
            to="/try-on"
            search={{ pieces: ids.join(",") }}
            aria-label={`Try on ${garment.name}`}
            className="micro mt-1 block truncate hover:underline"
          >
            {garment.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}
