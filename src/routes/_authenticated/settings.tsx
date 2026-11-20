import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

import { ConfirmDelete } from "@/components/atelier/confirm-delete";
import { KeyIssueNotice } from "@/components/atelier/key-issue-notice";
import { ExtensionTokens } from "@/components/atelier/extension-tokens";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useBgRemoval, useTheme } from "@/lib/preferences";
import { refreshColouringInBackground, settingsQuery, stylistAdviceQuery } from "@/lib/queries";
import type { TryOnEngine } from "@/lib/tryon/types";
import {
  deleteMyAccount,
  deleteMyChats,
  deleteMyTryOns,
  downloadMyData,
  updateSettings,
} from "@/lib/wardrobe.functions";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title: "Settings · Drapr" },
      {
        name: "description",
        content:
          "Choose your try-on engine, garment cutouts, your own AI keys and browser-extension access.",
      },
    ],
  }),
  component: SettingsPage,
});

const ENGINES = [
  {
    id: "gemini_shared" as const,
    name: "Drapr Studio (included)",
    blurb:
      "Drapr's own image model. Sharpest results; the free Spaces pick up if it is unavailable.",
  },
  {
    id: "hf_spaces" as const,
    name: "Free engine (no key needed)",
    blurb:
      "WeShopAI and other public Spaces render the drape at no cost. Slower, and can queue. Drapr Studio picks up if they are all down.",
  },
  {
    id: "gemini_byok" as const,
    name: "Gemini (your key)",
    blurb: "Same image model, billed to your own Google AI Studio key.",
  },
  {
    id: "openai_byok" as const,
    name: "OpenAI (your key)",
    blurb: "Highest quality, billed to your own OpenAI account.",
  },
];

function SettingsPage() {
  const settings = useQuery(settingsQuery);
  const queryClient = useQueryClient();
  const [openaiKey, setOpenaiKey] = useState("");
  const [geminiKey, setGeminiKey] = useState("");
  const [cutout, setCutout] = useBgRemoval();
  const [theme, setTheme] = useTheme();
  const navigate = useNavigate();

  const deleteAccount = useMutation({
    mutationFn: () => deleteMyAccount(),
    onSuccess: async () => {
      queryClient.clear();
      // Nothing of this account stays on the device either.
      try {
        for (const key of Object.keys(window.localStorage)) {
          if (key.startsWith("drapr.")) window.localStorage.removeItem(key);
        }
      } catch {
        // Storage blocked: nothing to clear.
      }
      await supabase.auth.signOut();
      toast.success("Your account and everything in it are deleted");
      void navigate({ to: "/", replace: true });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const exportData = useMutation({
    mutationFn: () => downloadMyData(),
    onSuccess: (json) => {
      const href = URL.createObjectURL(new Blob([json], { type: "application/json" }));
      const anchor = document.createElement("a");
      anchor.href = href;
      anchor.download = `drapr-data-${new Date().toISOString().slice(0, 10)}.json`;
      anchor.click();
      URL.revokeObjectURL(href);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const clearTryOns = useMutation({
    mutationFn: () => deleteMyTryOns(),
    onSuccess: ({ deleted }) => {
      void queryClient.invalidateQueries();
      toast.success(`Deleted ${deleted} try-on${deleted === 1 ? "" : "s"}`);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const clearChats = useMutation({
    mutationFn: () => deleteMyChats(),
    onSuccess: ({ deleted }) => {
      void queryClient.invalidateQueries();
      toast.success(`Deleted ${deleted} chat${deleted === 1 ? "" : "s"} and every outfit rating`);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const saveSettings = useMutation({
    mutationFn: (input: {
      preferredEngine: TryOnEngine;
      openaiKey?: string | null;
      geminiKey?: string | null;
      autoDeleteTryOns?: boolean;
      appearanceRead?: boolean;
      shareMeasurements?: boolean;
    }) => updateSettings({ data: input }),
    onSuccess: (_, input) => {
      setOpenaiKey("");
      setGeminiKey("");
      void queryClient.invalidateQueries({ queryKey: ["settings"] });
      // The stylist's report shows or hides the read with this switch.
      if (input.appearanceRead === false) void queryClient.invalidateQueries({ queryKey: stylistAdviceQuery.queryKey });
      if (input.appearanceRead === true) refreshColouringInBackground(queryClient);
      toast.success("Settings saved");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const engine = settings.data?.preferredEngine ?? "gemini_shared";
  const savedAt = settings.data?.keysUpdatedAt
    ? new Date(settings.data.keysUpdatedAt).toLocaleString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 py-10 sm:px-8 sm:py-12">
      <div className="border-b border-border pb-6">
        <h1 className="display text-display-lg">Settings</h1>
      </div>
      <section className="py-8 sm:py-10">
        <KeyIssueNotice className="mb-6" />

        <div className="border-border pt-6">
          <h3 className="micro">Try-on engine</h3>
          {settings.isPending ? (
            <Skeleton className="mt-4 h-10 w-full max-w-md rounded-none" />
          ) : (
            <div className="mt-4 max-w-md space-y-2">
              <select
                id="engine"
                aria-label="Try-on engine"
                value={engine}
                onChange={(event) =>
                  saveSettings.mutate({ preferredEngine: event.target.value as TryOnEngine })
                }
                disabled={saveSettings.isPending}
                className="h-10 w-full border border-input bg-background px-3 text-sm outline-none focus-visible:border-foreground disabled:opacity-50"
              >
                {ENGINES.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                  </option>
                ))}
              </select>
              <p className="copy-sm text-muted-foreground">
                {ENGINES.find((option) => option.id === engine)?.blurb}
              </p>
            </div>
          )}
        </div>

        <div className="mt-8 border-t border-border pt-6">
          <h3 className="micro">Garment cutouts</h3>
          <div className="mt-4 flex max-w-2xl items-start justify-between gap-6">
            <div className="min-w-0">
              <Label className="micro" htmlFor="cutout">
                Background removal
              </Label>
              <p className="copy-sm mt-2 text-muted-foreground">
                Cuts the background out of garment photos in your browser. Off by default; the first
                cutout downloads a small model once.
              </p>
            </div>
            <Switch id="cutout" checked={cutout} onCheckedChange={setCutout} />
          </div>
        </div>

        <div className="mt-8 border-t border-border pt-6">
          <h3 className="micro">Appearance</h3>
          <div
            role="radiogroup"
            aria-label="Theme"
            className="mt-4 inline-flex border border-border"
          >
            {(["light", "dark", "system"] as const).map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={theme === value}
                onClick={() => setTheme(value)}
                className={`micro px-4 py-2 capitalize transition-colors ${
                  theme === value ? "bg-foreground text-background" : "hover:bg-secondary"
                }`}
              >
                {value}
              </button>
            ))}
          </div>
          <p className="copy-sm mt-2 text-muted-foreground">
            Light by default. System follows your device. Saved on this device only.
          </p>
        </div>

        <div className="mt-8 border-t border-border pt-6">
          <h3 className="micro">
            Gemini key
            <span className="ml-2 border border-border px-1.5 py-0.5 text-accent">Beta</span>
          </h3>
          {savedAt && settings.data?.hasGeminiKey ? (
            <p className="micro mt-2 text-muted-foreground">Keys updated {savedAt}</p>
          ) : null}
          <p className="copy-sm mt-3 max-w-2xl text-muted-foreground">
            Free from Google AI Studio. Powers draping and auto-tagging. Stored server-side and
            never sent back to the browser.{" "}
            {settings.data?.hasGeminiKey ? "A key is saved." : "No key saved yet."}
          </p>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
            <div className="w-full min-w-0 space-y-1.5 sm:w-auto sm:min-w-[280px] sm:flex-1">
              <Label className="micro" htmlFor="settings-api-key">API key</Label>
              <Input
                id="settings-api-key"
                type="password"
                value={geminiKey}
                onChange={(event) => setGeminiKey(event.target.value)}
                placeholder="AIza..."
                autoComplete="off"
              />
            </div>
            <button
              onClick={() => saveSettings.mutate({ preferredEngine: engine, geminiKey })}
              disabled={!geminiKey.trim() || saveSettings.isPending}
              className="micro w-full bg-foreground px-6 py-3 text-background ink-fill ink-fill-invert disabled:opacity-40 sm:w-auto"
            >
              Save key
            </button>
            {settings.data?.hasGeminiKey ? (
              <button
                onClick={() => saveSettings.mutate({ preferredEngine: engine, geminiKey: null })}
                className="micro w-full border border-border px-6 py-3 hover:border-destructive hover:text-destructive sm:w-auto"
              >
                Remove key
              </button>
            ) : null}
          </div>
        </div>

        <div className="mt-8 border-t border-border pt-6">
          <h3 className="micro">
            OpenAI key
            <span className="ml-2 border border-border px-1.5 py-0.5 text-accent">Beta</span>
          </h3>
          {savedAt && settings.data?.hasOpenAiKey ? (
            <p className="micro mt-2 text-muted-foreground">Keys updated {savedAt}</p>
          ) : null}
          <p className="copy-sm mt-3 max-w-2xl text-muted-foreground">
            Optional. Stored server-side and never sent back to the browser.{" "}
            {settings.data?.hasOpenAiKey ? "A key is saved." : "No key saved yet."}
          </p>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
            <div className="w-full min-w-0 space-y-1.5 sm:w-auto sm:min-w-[280px] sm:flex-1">
              <Label className="micro" htmlFor="settings-secret-key">Secret key</Label>
              <Input
                id="settings-secret-key"
                type="password"
                value={openaiKey}
                onChange={(event) => setOpenaiKey(event.target.value)}
                placeholder="sk-..."
                autoComplete="off"
              />
            </div>
            <button
              onClick={() => saveSettings.mutate({ preferredEngine: engine, openaiKey })}
              disabled={!openaiKey.trim() || saveSettings.isPending}
              className="micro w-full bg-foreground px-6 py-3 text-background ink-fill ink-fill-invert disabled:opacity-40 sm:w-auto"
            >
              Save key
            </button>
            {settings.data?.hasOpenAiKey ? (
              <button
                onClick={() => saveSettings.mutate({ preferredEngine: engine, openaiKey: null })}
                className="micro w-full border border-border px-6 py-3 hover:border-destructive hover:text-destructive sm:w-auto"
              >
                Remove key
              </button>
            ) : null}
          </div>
        </div>

        <ExtensionTokens />

        <div className="mt-8 border-t border-border pt-6">
          <h3 className="micro">Your data</h3>
          <div className="mt-4 flex max-w-2xl items-start justify-between gap-6">
            <div className="min-w-0">
              <Label className="micro" htmlFor="auto-delete-tryons">
                Delete try-ons after 30 days
              </Label>
              <p className="copy-sm mt-2 text-muted-foreground">
                Try-ons you haven't saved are deleted once they're 30 days old, files included. Saved
                ones, and ones a shared look shows, are kept. Off by default.
              </p>
            </div>
            <Switch
              id="auto-delete-tryons"
              checked={settings.data?.autoDeleteTryOns ?? false}
              disabled={!settings.data || saveSettings.isPending}
              onCheckedChange={(checked) =>
                saveSettings.mutate({ preferredEngine: engine, autoDeleteTryOns: checked })
              }
            />
          </div>
          <div className="mt-6 flex max-w-2xl items-start justify-between gap-6">
            <div className="min-w-0">
              <Label className="micro" htmlFor="appearance-read">
                Read my colouring from my photo
              </Label>
              <p className="copy-sm mt-2 text-muted-foreground">
                The stylist reads your skin tone, face shape and build from your main body shot and
                uses it in its advice. Turning this off deletes the read. Off by default.
              </p>
            </div>
            <Switch
              id="appearance-read"
              checked={settings.data?.appearanceRead ?? false}
              disabled={!settings.data || saveSettings.isPending}
              onCheckedChange={(checked) =>
                saveSettings.mutate({ preferredEngine: engine, appearanceRead: checked })
              }
            />
          </div>
          <div className="mt-6 flex max-w-2xl items-start justify-between gap-6">
            <div className="min-w-0">
              <Label className="micro" htmlFor="share-measurements">
                Send my measurements to the try-on engines
              </Label>
              <p className="copy-sm mt-2 text-muted-foreground">
                Your saved height, weight and sizes go with each try-on, so clothes are drawn to your
                proportions. Off by default.
              </p>
            </div>
            <Switch
              id="share-measurements"
              checked={settings.data?.shareMeasurements ?? false}
              disabled={!settings.data || saveSettings.isPending}
              onCheckedChange={(checked) =>
                saveSettings.mutate({ preferredEngine: engine, shareMeasurements: checked })
              }
            />
          </div>
          <p className="copy-sm mt-6 max-w-2xl text-muted-foreground">
            Download everything Drapr holds about you as one file, or clear whole sections at once,
            including older items the app no longer lists.
          </p>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <button
              type="button"
              onClick={() => exportData.mutate()}
              disabled={exportData.isPending}
              className="micro w-full border border-foreground px-6 py-3 ink-fill disabled:opacity-40 sm:w-auto"
            >
              {exportData.isPending ? "Preparing…" : "Download my data"}
            </button>
            <ConfirmDelete
              title="Delete every try-on?"
              description="Every render and its files are erased, saved ones included. Your photos and pieces stay. This can't be undone."
              onConfirm={() => clearTryOns.mutate()}
            >
              {(ask) => (
                <button
                  type="button"
                  onClick={ask}
                  disabled={clearTryOns.isPending}
                  className="micro w-full border border-border px-6 py-3 hover:border-destructive hover:text-destructive disabled:opacity-40 sm:w-auto"
                >
                  {clearTryOns.isPending ? "Deleting…" : "Delete all try-ons"}
                </button>
              )}
            </ConfirmDelete>
            <ConfirmDelete
              title="Delete every chat and rating?"
              description="All stylist chats, outfit ratings and the photos you sent are erased. This can't be undone."
              onConfirm={() => clearChats.mutate()}
            >
              {(ask) => (
                <button
                  type="button"
                  onClick={ask}
                  disabled={clearChats.isPending}
                  className="micro w-full border border-border px-6 py-3 hover:border-destructive hover:text-destructive disabled:opacity-40 sm:w-auto"
                >
                  {clearChats.isPending ? "Deleting…" : "Delete all chats and ratings"}
                </button>
              )}
            </ConfirmDelete>
          </div>
        </div>

        <div className="mt-8 border-t border-border pt-6">
          <h3 className="micro">Delete account</h3>
          <p className="copy-sm mt-2 max-w-2xl text-muted-foreground">
            Permanently deletes your account and everything in it: pieces, photos, try-ons, looks,
            chats, ratings, measurements and saved keys. Shared links stop working.
          </p>
          <ConfirmDelete
            title="Delete your account?"
            description="Everything is erased for good, including every photo. This can't be undone."
            confirmText="DELETE"
            onConfirm={() => deleteAccount.mutate()}
          >
            {(ask) => (
              <button
                type="button"
                onClick={ask}
                disabled={deleteAccount.isPending}
                className="micro mt-4 w-full border border-destructive px-6 py-3 text-destructive hover:bg-destructive hover:text-destructive-foreground disabled:opacity-40 sm:w-auto"
              >
                {deleteAccount.isPending ? "Deleting…" : "Delete my account"}
              </button>
            )}
          </ConfirmDelete>
        </div>
      </section>
    </div>
  );
}
