import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { useBgRemoval } from "@/lib/preferences";
import { settingsQuery } from "@/lib/queries";
import { updateSettings } from "@/lib/wardrobe.functions";
import type { TryOnEngine } from "@/lib/tryon/types";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title: "Settings - Drapr" },
      {
        name: "description",
        content:
          "Choose which AI try-on engine renders your fits and store your own OpenAI key for higher quality results.",
      },
      { property: "og:title", content: "Settings - Drapr" },
      {
        property: "og:description",
        content: "Pick your try-on engine and storage backend.",
      },
    ],
  }),
  component: SettingsPage,
});

const ENGINES = [
  {
    id: "gemini_shared" as const,
    name: "Drapr Studio - included",
    blurb:
      "Drapr's own image model. Sharpest results; the free engine picks up if it is unavailable.",
  },
  {
    id: "hf_spaces" as const,
    name: "Free engine - no key needed",
    blurb:
      "WeShopAI and other public Spaces render the drape at no cost. Free, but the queue can be slow.",
  },
  {
    id: "lovable_ai" as const,
    name: "Lovable AI",
    blurb:
      "Renders through Lovable's shared credits. Only works while that workspace has credit left.",
  },
  {
    id: "gemini_byok" as const,
    name: "Gemini (your key, free tier)",
    blurb:
      "Same image model, billed to your own Google AI Studio key. Best pick on your own hosting.",
  },
  {
    id: "openai_byok" as const,
    name: "OpenAI (your key)",
    blurb: "Highest quality, billed to your own OpenAI account.",
  },
  {
    id: "mock" as const,
    name: "Studio Mock (instant)",
    blurb: "Composites the garment over your photo. Useful for testing the flow offline.",
  },
];

function SettingsPage() {
  const { data, isPending } = useQuery(settingsQuery);
  const queryClient = useQueryClient();
  const [key, setKey] = useState("");
  const [geminiKey, setGeminiKey] = useState("");
  const [cutout, setCutout] = useBgRemoval();

  const save = useMutation({
    mutationFn: (input: {
      preferredEngine: TryOnEngine;
      openaiKey?: string | null;
      geminiKey?: string | null;
    }) => updateSettings({ data: input }),
    onSuccess: () => {
      setKey("");
      setGeminiKey("");
      void queryClient.invalidateQueries({ queryKey: ["settings"] });
      toast.success("Settings saved");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const active = data?.preferredEngine ?? "gemini_shared";
  const activeEngine = ENGINES.find((engine) => engine.id === active);

  return (
    <div className="mx-auto w-full max-w-[820px] px-4 py-10 sm:px-8 sm:py-12">
      <div className="border-b border-border pb-6">
        <p className="micro text-muted-foreground">
          Images stored on {data?.backend === "r2" ? "Cloudflare R2" : "Lovable Cloud storage"}
        </p>
        <h1 className="display mt-3 text-display-lg">Settings</h1>
      </div>

      <section className="py-8 sm:py-10">
        <h2 className="micro border-b border-border pb-3">Try-on engine</h2>
        {isPending ? (
          <Skeleton className="mt-5 h-10 w-full rounded-none" />
        ) : (
          <div className="mt-5 max-w-md space-y-2">
            <Label className="micro" htmlFor="engine">
              Engine
            </Label>
            <select
              id="engine"
              value={active}
              onChange={(event) =>
                save.mutate({ preferredEngine: event.target.value as TryOnEngine })
              }
              disabled={save.isPending}
              className="h-10 w-full border border-input bg-background px-3 text-sm outline-none focus-visible:border-foreground disabled:opacity-50"
            >
              {ENGINES.map((engine) => (
                <option key={engine.id} value={engine.id}>
                  {engine.name}
                </option>
              ))}
            </select>
            <p className="copy-sm text-muted-foreground">{activeEngine?.blurb}</p>
          </div>
        )}
        <p className="micro mt-4 text-muted-foreground">
          If your chosen engine fails, Drapr falls back down the list so you still get a render.
        </p>
      </section>

      <section className="border-t border-border py-8 sm:py-10">
        <h2 className="micro border-b border-border pb-3">Garment cutouts</h2>
        <div className="mt-5 flex max-w-2xl items-start justify-between gap-6">
          <div className="min-w-0">
            <Label className="micro" htmlFor="cutout">
              Background removal
            </Label>
            <p className="copy-sm mt-2 text-muted-foreground">
              Cuts the background out of garment photos in your browser, so pieces sit cleanly on
              the rail. Nothing is uploaded for this step. The first cutout downloads a small model
              once.
            </p>
          </div>
          <Switch id="cutout" checked={cutout} onCheckedChange={setCutout} />
        </div>
      </section>

      <section className="border-t border-border py-8 sm:py-10">
        <h2 className="micro border-b border-border pb-3">Gemini key</h2>
        <p className="copy mt-5 max-w-2xl text-muted-foreground">
          Free from Google AI Studio. Powers generative try-on and auto-tagging when the app runs
          outside Lovable hosting. Stored server-side against this closet and never sent to the
          browser. {data?.hasGeminiKey ? "A key is currently saved." : "No key saved yet."}
        </p>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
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
            onClick={() => save.mutate({ preferredEngine: active, geminiKey })}
            disabled={!geminiKey.trim() || save.isPending}
            className="micro w-full bg-foreground px-6 py-3 text-background ink-fill ink-fill-invert disabled:opacity-40 sm:w-auto"
          >
            Save key
          </button>
          {data?.hasGeminiKey ? (
            <button
              onClick={() => save.mutate({ preferredEngine: active, geminiKey: null })}
              className="micro w-full border border-border px-6 py-3 hover:border-destructive hover:text-destructive sm:w-auto"
            >
              Remove key
            </button>
          ) : null}
        </div>
      </section>

      <section className="border-t border-border py-8 sm:py-10">
        <h2 className="micro border-b border-border pb-3">OpenAI key</h2>
        <p className="copy mt-5 max-w-2xl text-muted-foreground">
          Optional. Stored server-side against this closet and never sent to the browser.{" "}
          {data?.hasOpenAiKey ? "A key is currently saved." : "No key saved yet."}
        </p>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
          <div className="w-full min-w-0 space-y-1.5 sm:w-auto sm:min-w-[280px] sm:flex-1">
            <Label className="micro">Secret key</Label>
            <Input
              type="password"
              value={key}
              onChange={(event) => setKey(event.target.value)}
              placeholder="sk-..."
              autoComplete="off"
            />
          </div>
          <button
            onClick={() => save.mutate({ preferredEngine: active, openaiKey: key })}
            disabled={!key.trim() || save.isPending}
            className="micro w-full bg-foreground px-6 py-3 text-background ink-fill ink-fill-invert disabled:opacity-40 sm:w-auto"
          >
            Save key
          </button>
          {data?.hasOpenAiKey ? (
            <button
              onClick={() => save.mutate({ preferredEngine: active, openaiKey: null })}
              className="micro w-full border border-border px-6 py-3 hover:border-destructive hover:text-destructive sm:w-auto"
            >
              Remove key
            </button>
          ) : null}
        </div>
      </section>
    </div>
  );
}
