import { useState } from "react";

export const ZIP_PATH = "/drapr-extension.zip";

export const CHROME_STEPS = [
  "Download the Drapr extension zip and unzip it into a folder you will keep — the browser loads it from that folder every launch.",
  "Open chrome://extensions in Chrome, or edge://extensions in Edge.",
  "Turn on Developer mode, top right.",
  "Click “Load unpacked” and pick the unzipped folder (the one holding manifest.json).",
  "Pin Drapr from the puzzle-piece menu so it sits next to the address bar.",
  "Open your Drapr profile, generate an extension token under Browser extension, paste it into the popup and hit Verify.",
];

export const EXTENSION_HELP = [
  {
    q: "The popup says “Invalid or revoked token”",
    a: "The token is shown once, at creation. If you closed that dialog before copying, or revoked it later, it will not work again — generate a fresh one on your profile page and paste the whole string, including the drapr_ prefix and no spaces.",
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
    q: "Nothing happens on a tab I already had open",
    a: "Tabs opened before you installed the extension do not have the detector running. Reload the tab once. Browsers also block extensions on chrome://, edge:// and the Web Store, by design.",
  },
  {
    q: "It asks for access to all sites — why?",
    a: "The detector has to read the product image and title on whichever store you happen to be on, and there is no way to list every fashion retailer in advance. It only reads a page when you open the popup, and only that page is ever sent to Drapr.",
  },
  {
    q: "“You have hit the hourly drape limit”",
    a: "Extension drapes are capped at twelve an hour per account so the free render engines stay available to everyone. Wait for the window to roll over, or drape from the fitting room.",
  },
  {
    q: "The drape returns but looks wrong",
    a: "Add a clean, front-on, full-body photo in Drapr first — the extension drapes onto your primary body shot. Without one, the render has nothing accurate to work from.",
  },
];

/** Static assets need auth in preview, so fetch to a blob rather than a bare href. */
export function ExtensionDownloadButton({ className = "" }: { className?: string }) {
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
      .catch((cause: unknown) =>
        setError(cause instanceof Error ? cause.message : "Download failed"),
      )
      .finally(() => setBusy(false));
  };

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
