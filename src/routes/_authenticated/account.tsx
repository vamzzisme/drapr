import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Pencil } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Input } from "@/components/ui/input";
import { ExtensionTokens } from "@/components/atelier/extension-tokens";
import { StyleNotes } from "@/components/atelier/style-notes";
import { PhotoEditor } from "@/components/atelier/photo-editor";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { fileToCompressedDataUrl } from "@/lib/image-compress";
import { useBgRemoval } from "@/lib/preferences";
import { accountQuery, settingsQuery } from "@/lib/queries";
import type { TryOnEngine } from "@/lib/tryon/types";
import { saveAccountProfile, updateSettings } from "@/lib/wardrobe.functions";

export const Route = createFileRoute("/_authenticated/account")({
  head: () => ({
    meta: [
      { title: "Your account - Drapr" },
      {
        name: "description",
        content:
          "Manage your Drapr profile: display name, portrait and the measurements that guide fit and try-on.",
      },
      { property: "og:title", content: "Your account - Drapr" },
      { property: "og:description", content: "Name, portrait and measurements." },
      { property: "og:type", content: "profile" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AccountPage,
});

const ENGINES = [
  {
    id: "gemini_shared" as const,
    name: "Drapr Studio - included",
    blurb:
      "Drapr's own image model. Sharpest results; the free Spaces pick up if it is unavailable.",
  },
  {
    id: "hf_spaces" as const,
    name: "Free engine - no key needed",
    blurb:
      "WeShopAI and other public Spaces render the drape at no cost. Slower, and can queue - Drapr Studio picks up if they are all down.",
  },
  {
    id: "gemini_byok" as const,
    name: "Gemini - your key (free tier)",
    blurb: "Same image model, billed to your own Google AI Studio key.",
  },
  {
    id: "openai_byok" as const,
    name: "OpenAI - your key",
    blurb: "Highest quality, billed to your own OpenAI account.",
  },
  {
    id: "mock" as const,
    name: "Studio Mock - instant",
    blurb: "Composites the garment over your photo. Useful for testing the flow offline.",
  },
];

const MEASUREMENTS = [
  { key: "heightCm", label: "Height (cm)" },
  { key: "weightKg", label: "Weight (kg)" },
  { key: "chestCm", label: "Chest (cm)" },
  { key: "waistCm", label: "Waist (cm)" },
  { key: "hipsCm", label: "Hips (cm)" },
] as const;

type Draft = {
  displayName: string;
  avatarUrl: string | null;
  heightCm: string;
  weightKg: string;
  chestCm: string;
  waistCm: string;
  hipsCm: string;
  shoeSize: string;
  preferredSize: string;
};

const EMPTY: Draft = {
  displayName: "",
  avatarUrl: null,
  heightCm: "",
  weightKg: "",
  chestCm: "",
  waistCm: "",
  hipsCm: "",
  shoeSize: "",
  preferredSize: "",
};

function AccountPage() {
  const { data, isPending } = useQuery(accountQuery);
  const settings = useQuery(settingsQuery);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const avatarInput = useRef<HTMLInputElement>(null);
  const [pendingPortrait, setPendingPortrait] = useState<File | null>(null);
  const [openaiKey, setOpenaiKey] = useState("");
  const [geminiKey, setGeminiKey] = useState("");
  const [cutout, setCutout] = useBgRemoval();

  useEffect(() => {
    const profile = data?.profile;
    if (!profile) return;
    setDraft({
      displayName: profile.displayName ?? "",
      avatarUrl: profile.avatarUrl,
      heightCm: profile.heightCm?.toString() ?? "",
      weightKg: profile.weightKg?.toString() ?? "",
      chestCm: profile.chestCm?.toString() ?? "",
      waistCm: profile.waistCm?.toString() ?? "",
      hipsCm: profile.hipsCm?.toString() ?? "",
      shoeSize: profile.shoeSize ?? "",
      preferredSize: profile.preferredSize ?? "",
    });
  }, [data?.profile]);

  const save = useMutation({
    mutationFn: () =>
      saveAccountProfile({
        data: {
          displayName: draft.displayName || null,
          avatarUrl: draft.avatarUrl,
          heightCm: draft.heightCm ? Number(draft.heightCm) : null,
          weightKg: draft.weightKg ? Number(draft.weightKg) : null,
          chestCm: draft.chestCm ? Number(draft.chestCm) : null,
          waistCm: draft.waistCm ? Number(draft.waistCm) : null,
          hipsCm: draft.hipsCm ? Number(draft.hipsCm) : null,
          shoeSize: draft.shoeSize || null,
          preferredSize: draft.preferredSize || null,
        },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["account"] });
      toast.success("Profile saved");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const saveSettings = useMutation({
    mutationFn: (input: {
      preferredEngine: TryOnEngine;
      openaiKey?: string | null;
      geminiKey?: string | null;
    }) => updateSettings({ data: input }),
    onSuccess: () => {
      setOpenaiKey("");
      setGeminiKey("");
      void queryClient.invalidateQueries({ queryKey: ["settings"] });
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

  async function pickAvatar(file: File | undefined) {
    if (!file) return;
    try {
      const compressed = await fileToCompressedDataUrl(file);
      setDraft((prev) => ({ ...prev, avatarUrl: compressed }));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not read that image");
    }
  }

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    void navigate({ to: "/auth", replace: true });
  }

  if (!isPending && !data?.signedIn) {
    return (
      <div className="mx-auto w-full max-w-[900px] px-4 py-16 sm:px-8 sm:py-24">
        <p className="micro text-muted-foreground">Account</p>
        <h1 className="display mt-4 text-display-lg">Not signed in.</h1>
        <p className="copy mt-6 max-w-md text-muted-foreground">
          Your closet is currently tied to this device. Make an account and it follows you
          everywhere. The pieces you have already added come with you.
        </p>
        <Link
          to="/auth"
          className="micro mt-8 inline-flex w-full justify-center bg-foreground px-6 py-3 text-background ink-fill ink-fill-invert sm:w-auto"
        >
          Sign in or create an account
        </Link>
      </div>
    );
  }

  if (isPending) {
    return (
      <div className="mx-auto w-full max-w-[1100px] px-4 py-10 sm:px-8 sm:py-12">
        <div className="border-b border-border pb-6">
          <Skeleton className="h-3 w-40 rounded-none" />
          <Skeleton className="mt-4 h-10 w-64 rounded-none" />
        </div>
        <div className="mt-8 grid gap-8 sm:mt-10 sm:gap-10">
          <Skeleton className="size-24 rounded-full" />
          <div className="space-y-6">
            <Skeleton className="h-10 w-full rounded-none" />
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              {Array.from({ length: 7 }).map((_, index) => (
                <Skeleton key={index} className="h-10 w-full rounded-none" />
              ))}
            </div>
            <Skeleton className="h-10 w-40 rounded-none" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 py-10 sm:px-8 sm:py-12">
      <div className="flex flex-col gap-5 border-b border-border pb-6 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between sm:gap-6">
        <div className="min-w-0">
          <p className="micro truncate text-muted-foreground">{data?.email ?? "Account"}</p>
          <h1 className="display mt-3 text-display-lg">Your profile</h1>
        </div>
        <button
          type="button"
          onClick={() => void signOut()}
          className="micro w-full border border-border px-6 py-3 transition-colors hover:border-foreground sm:w-auto"
        >
          Sign out
        </button>
      </div>

      <section className="py-8 sm:py-10">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
          <div className="relative shrink-0">
            <span className="flex size-24 items-center justify-center overflow-hidden rounded-full border border-border bg-secondary">
              {draft.avatarUrl ? (
                <img src={draft.avatarUrl} alt="Your portrait" className="h-full w-full object-cover" />
              ) : (
                <span className="display text-2xl text-muted-foreground">
                  {(draft.displayName || data?.email || "D").slice(0, 1).toUpperCase()}
                </span>
              )}
            </span>
            <button
              type="button"
              onClick={() => avatarInput.current?.click()}
              aria-label="Change portrait"
              className="absolute -bottom-1 -right-1 rounded-full border border-border bg-background p-2 transition-colors hover:border-foreground"
            >
              <Pencil className="size-3.5" />
            </button>
            <input
              ref={avatarInput}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) setPendingPortrait(file);
                event.target.value = "";
              }}
            />
            <PhotoEditor
              file={pendingPortrait}
              onCancel={() => setPendingPortrait(null)}
              onConfirm={(file) => {
                setPendingPortrait(null);
                void pickAvatar(file);
              }}
            />
          </div>
          <div className="w-full max-w-md space-y-1.5">
            <Label className="micro">Display name</Label>
            <Input
              value={draft.displayName}
              onChange={(e) => setDraft((prev) => ({ ...prev, displayName: e.target.value }))}
              placeholder="How you'd like to be addressed"
            />
            {draft.avatarUrl ? (
              <button
                type="button"
                onClick={() => setDraft((prev) => ({ ...prev, avatarUrl: null }))}
                className="micro text-muted-foreground transition-colors hover:text-foreground"
              >
                Remove portrait
              </button>
            ) : null}
          </div>
        </div>
      </section>

      <section className="border-t border-border py-8 sm:py-10">
        <h2 className="micro border-b border-border pb-3">Measurements</h2>
        <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
              {MEASUREMENTS.map((field) => (
                <div key={field.key} className="space-y-1.5">
                  <Label className="micro">{field.label}</Label>
                  <Input
                    inputMode="decimal"
                    value={draft[field.key]}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, [field.key]: e.target.value }))
                    }
                    placeholder="-"
                  />
                </div>
              ))}
              <div className="space-y-1.5">
                <Label className="micro">Shoe size</Label>
                <Input
                  value={draft.shoeSize}
                  onChange={(e) => setDraft((prev) => ({ ...prev, shoeSize: e.target.value }))}
                  placeholder="UK 9"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="micro">Preferred size</Label>
                <Input
                  value={draft.preferredSize}
                  onChange={(e) => setDraft((prev) => ({ ...prev, preferredSize: e.target.value }))}
                  placeholder="M"
                />
              </div>
        </div>
        <button
          type="button"
          disabled={save.isPending}
          onClick={() => save.mutate()}
          className="micro mt-6 w-full bg-foreground px-6 py-3 text-background ink-fill ink-fill-invert disabled:opacity-40 sm:w-auto"
        >
          {save.isPending ? "Saving…" : "Save profile"}
        </button>
      </section>

      <StyleNotes />

      <section className="border-t border-border py-8 sm:py-10">
        <h2 className="display text-display-sm">Settings</h2>
        <p className="copy-sm mt-2 text-muted-foreground">
          Images are stored on {settings.data?.backend === "r2" ? "Cloudflare R2" : "Drapr cloud storage"}.
        </p>

        <div className="mt-8 border-t border-border pt-6">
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
                Cuts the background out of garment photos in your browser. Off by default; the
                first cutout downloads a small model once.
              </p>
            </div>
            <Switch id="cutout" checked={cutout} onCheckedChange={setCutout} />
          </div>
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
              <Label className="micro">API key</Label>
              <Input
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
              <Label className="micro">Secret key</Label>
              <Input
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
      </section>
    </div>
  );
}
