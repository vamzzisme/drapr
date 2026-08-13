import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowDown, ArrowRight } from "lucide-react";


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

export const Route = createFileRoute("/extension")({
  head: () => ({
    meta: [
      { title: "Drapr Browser Extension — Drape Any Product You Find" },
      {
        name: "description",
        content:
          "Install the Drapr MV3 extension in Chrome or Edge and drape any fashion product you find online onto your own photo. Setup steps and troubleshooting.",
      },
      { property: "og:title", content: "Drapr Browser Extension — Drape Any Product You Find" },
      {
        property: "og:description",
        content: "Install the Drapr extension in Chrome or Edge in under two minutes.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ExtensionPage,
});

function StepArrow({ index, total }: { index: number; total: number }) {
  if (index === total - 1) return null;

  const rightLg = [0, 1, 3, 4].includes(index);
  const downLg = index === 2;
  const rightSm = [0, 2, 4].includes(index);
  const downSm = [1, 3].includes(index);

  return (
    <>
      {/* Desktop (3 cols): right arrows on 0,1,3,4; down arrow on 2 */}
      <span
        className={`absolute right-0 top-1/2 z-10 hidden h-5 w-5 -translate-y-1/2 items-center justify-center text-muted-foreground lg:flex ${
          rightLg ? "" : "lg:!hidden"
        }`}
      >
        <ArrowRight className="h-3 w-3" />
      </span>
      <span
        className={`absolute bottom-0 left-1/2 z-10 hidden h-5 w-5 -translate-x-1/2 items-center justify-center text-muted-foreground lg:flex ${
          downLg ? "" : "lg:!hidden"
        }`}
      >
        <ArrowDown className="h-3 w-3" />
      </span>

      {/* Tablet (2 cols): right arrows on 0,2,4; down arrows on 1,3 */}
      <span
        className={`absolute right-0 top-1/2 z-10 hidden h-5 w-5 -translate-y-1/2 items-center justify-center text-muted-foreground sm:flex lg:hidden ${
          rightSm ? "" : "sm:!hidden"
        }`}
      >
        <ArrowRight className="h-3 w-3" />
      </span>
      <span
        className={`absolute bottom-0 left-1/2 z-10 hidden h-5 w-5 -translate-x-1/2 items-center justify-center text-muted-foreground sm:flex lg:hidden ${
          downSm ? "" : "sm:!hidden"
        }`}
      >
        <ArrowDown className="h-3 w-3" />
      </span>

      {/* Mobile (1 col): down arrows on all except last */}
      <span
        className={`absolute bottom-0 left-1/2 z-10 flex h-5 w-5 -translate-x-1/2 items-center justify-center text-muted-foreground sm:hidden ${
          index < total - 1 ? "" : "hidden"
        }`}
      >
        <ArrowDown className="h-3 w-3" />
      </span>
    </>
  );
}

function ExtensionPage() {
  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 py-12 sm:px-8 sm:py-16">
      <header className="border-b border-border pb-8">
        <p className="micro text-muted-foreground">Chrome · Edge · Brave · Arc · Opera</p>
        <h1 className="display mt-4 text-display-lg">
          Drape it <span className="italic">where you shop</span>
        </h1>
        <p className="copy-lg mt-6 max-w-2xl text-muted-foreground">
          The Drapr extension reads the product you are looking at on any fashion store, files it
          into your closet and drapes it on your own body shot — without leaving the tab.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <ExtensionDownloadButton />
          <Link
            to="/account"
            className="micro inline-flex items-center border border-foreground px-6 py-3 ink-fill"
          >
            Get my token
          </Link>
        </div>
      </header>

      <section className="border-b border-border py-12 sm:py-16">
        <h2 className="display text-display-sm">Install it in Chrome or Edge</h2>
        <ol className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {CHROME_STEPS.map((step, index) => (
            <li key={step} className="relative border border-border bg-background p-6 sm:p-8">
              <span className="micro text-muted-foreground">
                {String(index + 1).padStart(2, "0")}
              </span>
              <p className="copy mt-3">{step}</p>
              <StepArrow index={index} total={CHROME_STEPS.length} />
            </li>
          ))}
        </ol>
        <p className="copy-sm mt-6 max-w-2xl text-muted-foreground">
          Keep the unzipped folder where it is. Deleting or moving it disables the extension until
          you load it again.
        </p>
      </section>

      <section className="py-12 sm:py-16">
        <h2 className="display text-display-sm">Token &amp; permission help</h2>
        <Accordion type="single" collapsible className="mt-2 max-w-3xl">
          {EXTENSION_HELP.map((item) => (
            <AccordionItem key={item.q} value={item.q} className="border-border">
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
