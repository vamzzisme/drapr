import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

import { ConfirmDelete } from "@/components/atelier/confirm-delete";
import { KeyIssueNotice } from "@/components/atelier/key-issue-notice";
import { ProfileSection } from "@/components/atelier/profile-section";
import { backend } from "@/lib/backend";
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
    id: "cloudflare_klein" as const,
    name: "Drapr Free (included)",
    blurb:
      "Puts your whole outfit on you at once, layers and all, for free. Runs on Cloudflare, which doesn't keep your photos or train on them.",
  },
  {
    id: "gemini_byok" as const,
    name: "Gemini (your key)",
    blurb: "Google's image model, on your own Google AI Studio key. Needs billing turned on in that project.",
  },
  {
    id: "openai_byok" as const,
    name: "OpenAI (your key)",
    blurb: "OpenAI's image model, on your own OpenAI account.",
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
      await backend.auth.signOut();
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

  const engine = settings.data?.preferredEngine ?? "cloudflare_klein";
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
    <div className="mx-auto w-full max-w-[900px] px-4 py-10 sm:px-8 sm:py-12">
      <h1 className="display text-display-lg">Settings</h1>
      <KeyIssueNotice className="mt-6" />

      <ProfileSection />

      <Section title="Try-on">
        {settings.isPending ? (
          <Skeleton className="h-10 w-full max-w-md rounded-none" />
        ) : (
          <div className="max-w-md space-y-2">
            <Label className="micro" htmlFor="engine">Engine</Label>
            <select
              id="engine"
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
        <ToggleRow
          id="cutout"
          label="Remove photo backgrounds"
          hint="Done in your browser. The first time downloads a small model."
          checked={cutout}
          onChange={setCutout}
        />
        <div className="flex items-center justify-between gap-6">
          <span className="micro">Theme</span>
          <div role="radiogroup" aria-label="Theme" className="inline-flex border border-border">
            {(["light", "dark", "system"] as const).map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={theme === value}
                onClick={() => setTheme(value)}
                className={`micro px-3 py-1.5 capitalize transition-colors ${
                  theme === value ? "bg-foreground text-background" : "hover:bg-secondary"
                }`}
              >
                {value}
              </button>
            ))}
          </div>
        </div>
      </Section>

      <Section title="Privacy">
        <ToggleRow
          id="appearance-read"
          label="Read my colouring from my photo"
          hint="The stylist uses your skin tone, face shape and build. Turning it off deletes the read."
          checked={settings.data?.appearanceRead ?? false}
          disabled={!settings.data || saveSettings.isPending}
          onChange={(checked) => saveSettings.mutate({ preferredEngine: engine, appearanceRead: checked })}
        />
        <ToggleRow
          id="share-measurements"
          label="Use my measurements in try-ons"
          hint="Your height, weight and sizes go with each try-on so clothes fit you."
          checked={settings.data?.shareMeasurements ?? false}
          disabled={!settings.data || saveSettings.isPending}
          onChange={(checked) => saveSettings.mutate({ preferredEngine: engine, shareMeasurements: checked })}
        />
        <ToggleRow
          id="auto-delete-tryons"
          label="Delete unsaved try-ons after 30 days"
          hint="Saved ones and ones in shared looks stay."
          checked={settings.data?.autoDeleteTryOns ?? false}
          disabled={!settings.data || saveSettings.isPending}
          onChange={(checked) => saveSettings.mutate({ preferredEngine: engine, autoDeleteTryOns: checked })}
        />
      </Section>

      <details className="group border-t border-border py-6">
        <summary className="micro flex cursor-pointer list-none items-center justify-between [&::-webkit-details-marker]:hidden">
          Your own AI keys (optional)
          <span aria-hidden className="text-muted-foreground transition-transform group-open:rotate-45">+</span>
        </summary>
        <p className="copy-sm mt-3 max-w-2xl text-muted-foreground">
          Drapr works without these. A key you add is tried first and kept on our server, never sent back to your browser.
          {savedAt ? ` Last changed ${savedAt}.` : ""}
        </p>
        {[
          {
            id: "settings-api-key",
            name: "Gemini",
            placeholder: "AIza...",
            value: geminiKey,
            set: setGeminiKey,
            saved: settings.data?.hasGeminiKey,
            save: () => saveSettings.mutate({ preferredEngine: engine, geminiKey }),
            remove: () => saveSettings.mutate({ preferredEngine: engine, geminiKey: null }),
          },
          {
            id: "settings-secret-key",
            name: "OpenAI",
            placeholder: "sk-...",
            value: openaiKey,
            set: setOpenaiKey,
            saved: settings.data?.hasOpenAiKey,
            save: () => saveSettings.mutate({ preferredEngine: engine, openaiKey }),
            remove: () => saveSettings.mutate({ preferredEngine: engine, openaiKey: null }),
          },
        ].map((key) => (
          <div key={key.id} className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1 space-y-1.5">
              <Label className="micro" htmlFor={key.id}>
                {key.name} key {key.saved ? "· saved" : ""}
              </Label>
              <Input
                id={key.id}
                type="password"
                value={key.value}
                onChange={(event) => key.set(event.target.value)}
                placeholder={key.placeholder}
                autoComplete="off"
              />
            </div>
            <div className="flex gap-2">
              <button
                onClick={key.save}
                disabled={!key.value.trim() || saveSettings.isPending}
                className="micro flex-1 bg-foreground px-5 py-3 text-background ink-fill ink-fill-invert disabled:opacity-40 sm:flex-none"
              >
                Save
              </button>
              {key.saved ? (
                <button
                  onClick={key.remove}
                  className="micro flex-1 border border-border px-5 py-3 hover:border-destructive hover:text-destructive sm:flex-none"
                >
                  Remove
                </button>
              ) : null}
            </div>
          </div>
        ))}
      </details>

      <Section title="Your data">
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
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
            description="Every try-on and its files go, saved ones too. Your photos and pieces stay. You can't undo this."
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
            description="All stylist chats, ratings and the photos you sent are deleted. You can't undo this."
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
        <ConfirmDelete
          title="Delete your account?"
          description="Everything goes for good, every photo included. Shared links stop working. You can't undo this."
          confirmText="DELETE"
          onConfirm={() => deleteAccount.mutate()}
        >
          {(ask) => (
            <button
              type="button"
              onClick={ask}
              disabled={deleteAccount.isPending}
              className="micro self-start text-destructive underline-offset-4 hover:underline disabled:opacity-40"
            >
              {deleteAccount.isPending ? "Deleting…" : "Delete my account"}
            </button>
          )}
        </ConfirmDelete>
      </Section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-border py-8">
      <h2 className="micro">{title}</h2>
      <div className="mt-5 flex flex-col gap-6">{children}</div>
    </section>
  );
}

/** One setting: a short label, one line of help, and its switch. */
function ToggleRow({
  id,
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-6">
      <div className="min-w-0">
        <Label className="copy-sm font-medium" htmlFor={id}>
          {label}
        </Label>
        <p className="copy-sm mt-1 text-muted-foreground">{hint}</p>
      </div>
      <Switch id={id} checked={checked} disabled={disabled ?? false} onCheckedChange={onChange} />
    </div>
  );
}
