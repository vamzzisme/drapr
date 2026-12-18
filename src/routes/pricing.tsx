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
            "Drapr is free: about 8 drapes a day on your own photo, your whole wardrobe tagged, looks saved and shared. Pro, with the fancy extras, is on the way.",
        },
        { property: "og:title", content: "Pricing · Drapr" },
        {
          property: "og:description",
          content: "Free today. Pro, for people with standards, coming soon.",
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
  "About 8 drapes a day on your own photo, reset at 5:30 am",
  "Unlimited pieces in your wardrobe, tagged for you",
  "Several pieces from one photo, each with its own tags",
  "The AI stylist, with ratings for your looks",
  "Save looks and share them as a link",
];

/** The nice extras, written for people who already own three white shirts. */
const PRO = [
  ["Complete this piece", "Your shirt was folded in a heap. We lay it out flat like it costs four figures."],
  ["Compare looks", "Two outfits side by side, so you can still pick the one you were always going to pick."],
  ["Several body shots", "Poses and a face close-up, because one angle never did you justice."],
  ["Jewellery and watch close-ups", "Earrings, glasses and that watch you bring up in every conversation, in detail."],
  ["Detailed drapes", "The finer model, for when the stitching matters more than the weather."],
  ["More drapes a day", "For people who try on 40 outfits and wear the first one."],
] as const;

function PricingPage() {
  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 pb-12 pt-6 sm:px-8 sm:pb-16 sm:pt-10">
      <h1 className="display text-display-md">Pricing</h1>
      <p className="copy mt-3 max-w-xl text-muted-foreground">
        Free for now. Pro comes later, for the ones who can't leave the house without a second opinion. The
        Pro extras are free while we're early, so enjoy them before we remember to charge.
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <section className={`${softPanel} flex flex-col p-6 sm:p-8`}>
          <p className="micro text-muted-foreground">Free</p>
          <p className="display mt-3 text-display-sm">₹0</p>
          <p className="copy-sm mt-2 text-muted-foreground">Everything you need to get dressed.</p>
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
          <p className="display mt-3 text-display-sm">Less than your last impulse buy</p>
          <p className="copy-sm mt-2 text-muted-foreground">For people with standards. Or at least opinions.</p>
          <ul className="mb-8 mt-6 space-y-3">
            {PRO.map(([title, line]) => (
              <li key={title} className="copy-sm flex gap-3">
                <Check className="mt-0.5 size-4 shrink-0 text-accent" />
                <span>
                  <span className="font-medium">{title}.</span>{" "}
                  <span className="text-muted-foreground">{line}</span>
                </span>
              </li>
            ))}
          </ul>
          <button
            type="button"
            disabled
            className="micro mt-auto w-full cursor-not-allowed rounded-full bg-secondary px-5 py-3 text-muted-foreground sm:w-auto sm:self-start"
          >
            Not yet. Your wallet can relax
          </button>
        </section>
      </div>
    </div>
  );
}