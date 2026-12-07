import { createFileRoute, Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { primaryPill, softPanel } from "@/components/atelier/page-top";
import { pageSeo } from "@/lib/seo";

export const Route = createFileRoute("/pricing")({
  head: () => {
    const seo = pageSeo("/pricing");
    return {
      meta: [
        { title: "Pricing · Drapr" },
        {
          name: "description",
          content:
            "Drapr is free while it finds its feet: catalogue your wardrobe, drape fits on your own photo and save looks. A Pro tier is on the way.",
        },
        { property: "og:title", content: "Pricing · Drapr" },
        {
          property: "og:description",
          content: "Free today, Pro coming soon.",
        },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
        ...seo.meta,
      ],
      links: seo.links,
    };
  },
  component: PricingPage,
});

const FREE = [
  "Unlimited garments in your wardrobe",
  "AI auto-tagging on upload",
  "Drape fits with your own Gemini or OpenAI key",
  "Save looks and share them as a link",
  "The AI stylist",
];

const PRO = [
  "Drapes included, no key of your own needed",
  "Higher quality draping for jewellery and detail",
  "Priority queue when the studio is busy",
  "Batch drapes across a whole outfit set",
  "Longer history and full-resolution downloads",
];

function PricingPage() {
  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 pb-12 pt-6 sm:px-8 sm:pb-16 sm:pt-10">
      <h1 className="display text-display-md">Pricing</h1>
      <p className="copy mt-3 max-w-xl text-muted-foreground">
        Free for now. A paid plan comes later, once we can cover the renders for you.
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <section className={`${softPanel} flex flex-col p-6 sm:p-8`}>
          <p className="micro text-muted-foreground">Free</p>
          <p className="display mt-3 text-display-sm">₹0</p>
          <p className="copy-sm mt-2 text-muted-foreground">Everything shipped today.</p>
          <ul className="mb-8 mt-6 space-y-3">
            {FREE.map((item) => (
              <li key={item} className="copy-sm flex gap-3">
                <Check className="mt-0.5 size-4 shrink-0 text-accent" />
                {item}
              </li>
            ))}
          </ul>
          <Link
            to="/auth"
            className={`${primaryPill} mt-auto w-full sm:w-auto sm:self-start`}
          >
            Start free
          </Link>
        </section>

        <section className={`${softPanel} flex flex-col p-6 sm:p-8`}>
          <div className="flex items-center gap-3">
            <p className="micro text-muted-foreground">Pro</p>
            <span className="micro rounded-full bg-secondary px-2.5 py-1 text-muted-foreground">
              Coming soon
            </span>
          </div>
          <p className="display mt-3 text-display-sm">TBA</p>
          <p className="copy-sm mt-2 text-muted-foreground">Drapes on us, at a fair monthly rate.</p>
          <ul className="mb-8 mt-6 space-y-3">
            {PRO.map((item) => (
              <li key={item} className="copy-sm flex gap-3 text-muted-foreground">
                <Check className="mt-0.5 size-4 shrink-0" />
                {item}
              </li>
            ))}
          </ul>
          <button
            type="button"
            disabled
            className="micro mt-auto w-full cursor-not-allowed rounded-full bg-secondary px-5 py-3 text-muted-foreground sm:w-auto sm:self-start"
          >
            Not yet available
          </button>
        </section>
      </div>
    </div>
  );
}