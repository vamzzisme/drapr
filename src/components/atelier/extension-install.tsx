import { useState } from "react";

export const ZIP_PATH = "/drapr-extension.zip";

export const CHROME_STEPS = [
  "Download the Drapr extension zip and unzip it into a folder you will keep. The browser loads it from that folder every launch.",
  "Open chrome://extensions in Chrome, or edge://extensions in Edge.",
  "Turn on Developer mode, top right.",
  "Click “Load unpacked” and pick the unzipped folder (the one holding manifest.json).",
  "Pin Drapr from the puzzle-piece menu so it sits next to the address bar.",
  "Open your Drapr profile, generate an extension token under Browser extension, paste it into the popup and hit Verify.",
];

export const EXTENSION_HELP = [
  {
    q: "The popup says “Invalid or revoked token”",
    a: "The token only shows once, when you create it. If you didn't copy it, or you revoked it, make a new one on your profile and paste the whole thing, including drapr_, with no spaces.",
  },
  {
    q: "Verify fails with a network or CORS error",
    a: "Check the Drapr address in the popup. It should be exactly the address you use, like https://drapr.vercel.app, with no slash or /auth at the end.",
  },
  {
    q: "“No product detected on this page”",
    a: "You're probably on a list or search page. Open the product itself and try again. Some shops load their photos late, so wait for the main image first.",
  },
  {
    q: "Nothing happens on this tab",
    a: "Browsers don't let extensions run on chrome:// or edge:// pages or the Web Store. On a shop page, reload once and open the popup again.",
  },
  {
    q: "What can the extension see?",
    a: "Nothing, until you click its icon. Then it reads just that tab, once, to find the product photo, name and price, and sends only those to Drapr.",
  },
  {
    q: "“You have hit the hourly drape limit”",
    a: "The extension can do twelve try-ons an hour per account. Wait a bit, or keep going from Try on in the app.",
  },
  {
    q: "The drape returns but looks wrong",
    a: "Add a clear, full-length photo of yourself in Drapr first. The extension uses your main body shot.",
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
