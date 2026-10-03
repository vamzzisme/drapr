import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

import { settingsQuery } from "@/lib/queries";

const KEY_PAGES = {
  Gemini: "https://aistudio.google.com/apikey",
  OpenAI: "https://platform.openai.com/api-keys",
} as const;

/**
 * Shown when the user's own AI key failed and Drapr's keys covered for it, so
 * nothing broke but they should paste a fresh key. Hidden otherwise.
 */
export function KeyIssueNotice({ className = "" }: { className?: string }) {
  // Short stale time so a failure from the last try-on or chat shows up soon.
  const { data } = useQuery({ ...settingsQuery, staleTime: 30_000 });
  if (!data?.keyIssue) return null;

  const provider = data.keyIssue.startsWith("OpenAI") ? "OpenAI" : "Gemini";
  const reason = data.keyIssue.replace(/^(Gemini|OpenAI):\s*/, "");

  return (
    <div role="status" className={`border border-accent bg-accent/10 px-4 py-3 ${className}`}>
      <p className="copy-sm">
        Your {provider} key isn't working: {reason}. Drapr's backup keys covered for it, so
        everything still ran.
      </p>
      <p className="copy-sm mt-1 text-muted-foreground">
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
