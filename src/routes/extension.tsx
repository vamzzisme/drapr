import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

export const ZIP_PATH = "/drapr-extension.zip";

export const CHROME_STEPS = [
  "Download the Drapr extension zip and unzip it into a folder you will keep — Chrome loads it from that folder every launch.",
  "Open chrome://extensions in Chrome, or edge://extensions in Edge.",
  "Turn on Developer mode, top right.",
  "Click “Load unpacked” and pick the unzipped folder (the one holding manifest.json).",
  "Pin Drapr from the puzzle-piece menu so it sits next to the address bar.",
  "Open your Drapr profile, generate an extension token under Browser extension, paste it into the popup and hit Verify.",
];

export const EXTENSION_HELP = [
  {
    q: "The popup says “Invalid or revoked token”",
    a: "The token is copied once, at creation. If you closed that dialog before copying, or revoked it later, it will not work again — generate a fresh one on your profile page and paste the whole string, including the drapr_ prefix and no spaces.",
  },
  {
    q: "Verify fails with a network or CORS error",
    a: "Check the Drapr address field in the popup. It must be the full origin you actually use, for example https://drapr.lovable.app, with no trailing slash and no /auth path. Self-hosted or preview builds need their own address.",
  },
  {
    q: "“No product detected on this page”",
    a: "You are probably on a listing or search page. Open the individual product page and reopen the popup. Some stores lazy-load their gallery, so let the main image render first.",
  },
  {
    q: "Nothing happens on a page I just opened",
    a: "Tabs opened before you installed the extension do not have the detector running. Reload the tab once. Chrome also blocks extensions on chrome://, edge:// and the Web Store, by design.",
  },
  {
    q: "It asks for access to all sites — why?",
    a: "The detector has to read the product image and title on whichever store you happen to be on, and there is no way to list every fashion retailer in advance. It only reads a page when you open the popup, and only the page you are looking at is ever sent to Drapr.",
  },
  {
    q: "“You have hit the hourly drape limit”",
    a: "Extension drapes are capped at twelve an hour per account so the free render engines stay available for everyone. Wait for the window to roll over, or drape from the fitting room.",
  },
  {
    q: "The drape returns but looks wrong",
    a: "Add a clean, front-on, full-body photo in Drapr first — the extension drapes onto your primary body shot. Without one, the render has nothing accurate to work from.",
  },
];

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

/** Static assets need auth in preview, so fetch to a blob rather than a bare href. */
export function useZipDownload() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const download = () => {
    setBusy(true);
    setError(null);
    fetch(ZIP_PATH)
      .then((response) => {
        if (!response.ok) throw new Error(`Download failed (${response.status})`);
        return response.blob();
      })
      .then((blob) => {
        const anchor = document.createElement("a");
        anchor.href = URL.createObjectURL(blob);
        anchor.download = "drapr-extension.zip";
        anchor.click();
        URL.revokeObjectURL(anchor.href);
      })
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Download failed"))
      .finally(() => setBusy(false));
  };

  return { download, busy, error };
}

export function ExtensionDownloadButton({ className = "" }: { className?: string }) {
  const { download, busy, error } = useZipDownload();
  return (
    <div>
      <button
        type="button"
        onClick={download}
        disabled={busy}
        className={`micro inline-flex items-center justify-center gap-2 bg-foreground px-6 py-3 text-background ink-fill ink-fill-invert disabled:opacity-60 ${className}`}
      >
        {busy ? "Preparing…" : "Download the zip"}
      </button>
      {error ? <p className="micro mt-2 text-destructive">{error}</p> : null}
    </div>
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
          <Link to="/account" className="micro inline-flex items-center border border-foreground px-6 py-3 ink-fill">
            Get my token
          </Link>
        </div>
      </header>

      <section className="border-b border-border py-12 sm:py-16">
        <h2 className="display text-display-sm">Install it in Chrome or Edge</h2>
        <ol className="mt-8 grid gap-px bg-border sm:grid-cols-2 lg:grid-cols-3">
          {CHROME_STEPS.map((step, index) => (
            <li key={step} className="bg-background p-6 sm:p-8">
              <span className="micro text-muted-foreground">{String(index + 1).padStart(2, "0")}</span>
              <p className="copy mt-3">{step}</p>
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
