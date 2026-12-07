import { Link, createFileRoute, useRouter } from "@tanstack/react-router";
import { ArrowUpRight, Sparkles } from "lucide-react";

import { cardMedia, primaryPill, softCard } from "@/components/atelier/page-top";
import { SmartImage } from "@/components/atelier/smart-image";
import { pretty } from "@/lib/queries";
import type { SharedLook } from "@/lib/share.server";
import { getSharedLook } from "@/lib/wardrobe.functions";

/** Cache-buster for the preview card and hero (v9: card served as JPEG). */
const OG_VERSION = 9;

export const Route = createFileRoute("/look/$slug")({
  // Loaded on the server so link previews (WhatsApp, iMessage, X, Slack) see this look's tags.
  loader: ({ params }) => getSharedLook({ data: { slug: params.slug } }),
  head: ({ loaderData, params }) => {
    const look = loaderData?.look;
    if (!look) {
      return { meta: [{ title: "Look unavailable · Drapr" }, { name: "robots", content: "noindex" }] };
    }
    const origin = loaderData.origin;
    const title = look.owner.name ? `${look.name} · styled by ${look.owner.name}` : look.name;
    const description =
      look.notes?.trim() ||
      `${look.pieces.length} pieces: ${look.pieces.map((piece) => piece.name).join(", ")}. Styled in Drapr.`;
    // Bump OG_VERSION when the card design changes: CDNs and chat apps cache by image URL.
    const image = `${origin}/api/og/look/${params.slug}?v=${OG_VERSION}`;
    const url = `${origin}/look/${params.slug}`;
    return {
      meta: [
        { title: `${title} · Drapr` },
        { name: "description", content: description },
        // Shared by link, not published: link previews work, search engines don't list it.
        { name: "robots", content: "noindex, nofollow" },
        { property: "og:type", content: "article" },
        { property: "og:site_name", content: "Drapr" },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:url", content: url },
        { property: "og:image", content: image },
        { property: "og:image:width", content: "1200" },
        { property: "og:image:height", content: "630" },
        { property: "og:image:alt", content: `${look.name} - a look shared from Drapr` },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
        { name: "twitter:image", content: image },
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
  component: SharedLookPage,
  errorComponent: LoadFailed,
});

function LoadFailed() {
  const router = useRouter();
  return (
    <Notice
      title="Couldn't load this look"
      body="Something went wrong on our side. The link itself is fine."
      action={
        <button
          type="button"
          onClick={() => void router.invalidate()}
          className={primaryPill}
        >
          Try again
        </button>
      }
    />
  );
}

function Notice(props: { title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-[70vh] w-full max-w-xl flex-col items-start justify-center px-4 py-16 sm:px-8">
      <p className="micro text-muted-foreground">Shared look</p>
      <h1 className="display mt-3 text-display-md">{props.title}</h1>
      <p className="copy mt-4 text-muted-foreground">{props.body}</p>
      <div className="mt-8 flex flex-wrap gap-3">
        {props.action}
        <Link to="/" className="micro rounded-full bg-secondary px-5 py-3 transition-transform active:scale-[0.97]">
          Go to Drapr
        </Link>
      </div>
    </div>
  );
}

function initials(name: string | null): string {
  return (name ?? "D")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function TryCta({ className = "" }: { className?: string }) {
  return (
    <Link
      to="/auth"
      className={`${primaryPill} ${className}`}
    >
      <Sparkles className="h-4 w-4" /> Try this look on yourself
    </Link>
  );
}

/**
 * The hero: the render of this exact look, served watermarked, or a collage of
 * its pieces when there isn't one.
 */
function Hero({ look, slug }: { look: SharedLook; slug: string }) {
  if (look.hero) {
    return (
      <div className={`${softCard}`}>
        <div className={`${cardMedia} aspect-[3/4] w-full overflow-hidden bg-secondary`}>
        <SmartImage
          src={`/api/og/look-hero/${slug}?v=${OG_VERSION}`}
          alt={`${look.name}, worn`}
          loading="eager"
          imgClassName="object-contain"
        />
        </div>
      </div>
    );
  }
  const tiles = look.pieces.filter((piece) => piece.imageSrc).slice(0, 4);
  return (
    <div className={`${softCard} grid aspect-[3/4] w-full grid-cols-2 gap-2`}>
      {tiles.map((piece) => (
        <div key={piece.id} className={`${cardMedia} overflow-hidden bg-secondary ${tiles.length === 1 ? "col-span-2 row-span-2" : ""}`}>
          <SmartImage src={piece.imageSrc} alt={piece.name} loading="eager" imgClassName="object-contain" />
        </div>
      ))}
    </div>
  );
}

function SharedLookPage() {
  const { look } = Route.useLoaderData();
  const { slug } = Route.useParams();
  if (!look) {
    return (
      <Notice
        title="This link has been switched off"
        body="The owner stopped sharing this look, or the address is mistyped."
      />
    );
  }

  const shared = look.sharedAt
    ? new Date(look.sharedAt).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })
    : null;

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 pb-32 pt-6 sm:px-8 sm:pt-10 lg:pb-16">
      <section className="grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-end lg:gap-14">
        <Hero look={look} slug={slug} />

        <div className="lg:pb-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-secondary">
              {look.owner.avatarUrl ? (
                <SmartImage src={look.owner.avatarUrl} alt="" fallback="" />
              ) : (
                <span className="micro">{initials(look.owner.name)}</span>
              )}
            </span>
            <p className="micro text-muted-foreground">
              {look.owner.name ? `Styled by ${look.owner.name}` : "A shared look"}
              {shared ? ` · ${shared}` : ""}
            </p>
          </div>

          <h1 className="display mt-5 text-display-md leading-[0.95]">{look.name}</h1>
          {look.notes ? <p className="copy mt-5 max-w-prose text-muted-foreground">{look.notes}</p> : null}

          <p className="micro mt-6 text-muted-foreground">
            {look.pieces.length} {look.pieces.length === 1 ? "piece" : "pieces"} ·{" "}
            {Array.from(new Set(look.pieces.map((piece) => pretty(piece.category)))).join(", ")}
          </p>

          <TryCta className="mt-8 hidden w-full sm:w-auto lg:inline-flex" />
        </div>
      </section>

      <section className="mt-12">
        <h2 className="display text-display-xs">In this look</h2>
        <ul className="mt-4 grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
          {look.pieces.map((piece) => (
            <li key={piece.id} className="min-w-0">
              <div className={`${softCard}`}>
                <div className={`${cardMedia} aspect-[3/4] overflow-hidden bg-secondary`}>
                <SmartImage src={piece.thumbSrc} alt={piece.name} fallback={piece.name} imgClassName="object-contain" />
                </div>
              </div>
              <p className="copy-sm mt-3 truncate px-1">{piece.name}</p>
              <p className="micro mt-1 truncate px-1 text-muted-foreground">
                {[piece.brand, piece.colour, pretty(piece.category)].filter(Boolean).join(" · ")}
              </p>
              {piece.shopUrl ? (
                <a
                  href={piece.shopUrl}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="micro mt-2 inline-flex items-center gap-1 rounded-full bg-secondary px-3 py-1.5"
                >
                  Shop{piece.retailer ? ` at ${piece.retailer}` : ""} <ArrowUpRight className="h-3 w-3" />
                </a>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-14 grid gap-6 rounded-[1.75rem] bg-sand p-6 sm:p-10 lg:grid-cols-[1fr_auto] lg:items-center">
        <div>
          <h2 className="display text-display-sm">See it on you.</h2>
          <p className="copy mt-3 max-w-prose text-muted-foreground">
            Drapr keeps your whole wardrobe, puts outfits on your own photo, and has a stylist who knows your colours.
          </p>
        </div>
        <TryCta />
      </section>

      {/* Phones: the call to action stays in reach while scrolling. */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] lg:hidden">
        <TryCta className="pointer-events-auto w-full py-4" />
      </div>
    </div>
  );
}
