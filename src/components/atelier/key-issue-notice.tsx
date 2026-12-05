import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { X } from "lucide-react";
import { useEffect, useState } from "react";

import { settingsQuery } from "@/lib/queries";

const KEY_PAGES = {
  Gemini: "https://aistudio.google.com/apikey",
  OpenAI: "https://platform.openai.com/api-keys",
} as const;

/**
 * Shown when the user's own AI key failed and Drapr's keys covered for it, so
 * nothing broke but they should paste a fresh key. Hidden otherwise.
 */
const DISMISSED = "drapr:key-issue-dismissed";

export function KeyIssueNotice({ className = "" }: { className?: string }) {
  // Short stale time so a failure from the last try-on or chat shows up soon.
  const { data } = useQuery({ ...settingsQuery, staleTime: 30_000 });
  // A closed notice stays closed until a different problem comes up.
  const [dismissed, setDismissed] = useState<string | null>(null);
  useEffect(() => setDismissed(localStorage.getItem(DISMISSED)), []);
  if (!data?.keyIssue || dismissed === data.keyIssue) return null;
  const issue = data.keyIssue;

  const provider = data.keyIssue.startsWith("OpenAI") ? "OpenAI" : "Gemini";
  const reason = data.keyIssue.replace(/^(Gemini|OpenAI):\s*/, "");

  return (
    <div role="status" className={`relative rounded-[1.25rem] bg-sand/70 py-3 pl-4 pr-12 text-sand-foreground ${className}`}>
      <button
        type="button"
        onClick={() => {
          localStorage.setItem(DISMISSED, issue);
          setDismissed(issue);
        }}
        aria-label="Close"
        className="absolute right-2 top-2 inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-background/60"
      >
        <X className="h-4 w-4" />
      </button>
      <p className="copy-sm">
        Your {provider} key isn't working: {reason}. Drapr used its own instead, so nothing broke.
      </p>
      <p className="copy-sm mt-1 opacity-75">
        Get a new key from{" "}
        <a
          href={KEY_PAGES[provider]}
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-4"
        >
          {provider === "Gemini" ? "Google AI Studio" : "the OpenAI dashboard"}
        </a>{" "}
        and paste it in{" "}
        <Link to="/settings" className="underline underline-offset-4">
          Settings
        </Link>
        .
      </p>
    </div>
  );
}
