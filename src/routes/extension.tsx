import { createFileRoute, Link, redirect } from "@tanstack/react-router";

import {
  CHROME_STEPS,
  EXTENSION_HELP,
  ExtensionDownloadButton,
} from "@/components/atelier/extension-install";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { pageSeo } from "@/lib/seo";
import { softPanel } from "@/components/atelier/page-top";

export const Route = createFileRoute("/extension")({
  // Archived for now: the page redirects home. Its code stays for when the
  // extension comes back (it also needs Neon sign-in, see extension.server.ts).
  beforeLoad: () => {
    throw redirect({ to: "/" });
  },
  head: () => {
    const seo = pageSeo("/extension");
    return {
      meta: [
        { title: "Browser Extension · Drapr" },
        {
          name: "description",
          content:
            "Install the Drapr MV3 extension in Chrome or Edge and drape any fashion product you find online onto your own photo. Setup steps and troubleshooting.",
        },
        { property: "og:title", content: "Browser Extension · Drapr" },
        {
          property: "og:description",
          content: "Install the Drapr extension in Chrome or Edge in under two minutes.",
        },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
        ...seo.meta,
      ],
      links: seo.links,
    };
  },
  component: ExtensionPage,
});


function ExtensionPage() {
  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 pb-12 pt-6 sm:px-8 sm:pb-16 sm:pt-10">
      <header className="pb-10">
        <p className="micro text-muted-foreground">
          <span className="mr-2 rounded-full bg-sand px-2.5 py-1 text-sand-foreground">Beta</span>
          Chrome · Edge · Brave · Arc · Opera
        </p>
        <h1 className="display mt-4 text-display-md">
          Drape it <span className="italic">where you shop</span>
        </h1>
        <p className="copy-lg mt-4 max-w-2xl text-muted-foreground">
          The Drapr extension grabs the product you're looking at, adds it to your closet and shows it on you, without leaving the page.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <ExtensionDownloadButton />
          <Link
            to="/account"
            className="micro inline-flex items-center justify-center gap-2 rounded-full bg-secondary px-5 py-3 transition-transform active:scale-[0.97]"
          >
            Get my token
          </Link>
        </div>
      </header>

      <section className="pb-10">
        <h2 className="display text-display-sm">Install it in Chrome or Edge</h2>
        <ol className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {CHROME_STEPS.map((step, index) => (
            <li key={step} className={`${softPanel} p-6 sm:p-8`}>
              <span className="micro text-muted-foreground">
                {String(index + 1).padStart(2, "0")}
              </span>
              <p className="copy mt-3">{step}</p>
            </li>
          ))}
        </ol>
        <p className="copy-sm mt-6 max-w-2xl text-muted-foreground">
          Keep the unzipped folder where it is. If you move or delete it, the extension stops working until you load it again.
        </p>
      </section>

      <section>
        <h2 className="display text-display-sm">Token &amp; permission help</h2>
        <Accordion type="single" collapsible className={`${softPanel} mt-5 max-w-3xl px-5 sm:px-8`}>
          {EXTENSION_HELP.map((item) => (
            <AccordionItem key={item.q} value={item.q} className="border-border last:border-b-0">
              <AccordionTrigger className="copy-lg text-left hover:no-underline">
                {item.q}
              </AccordionTrigger>
              <AccordionContent className="copy text-muted-foreground">{item.a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>
    </div>
  );
}
