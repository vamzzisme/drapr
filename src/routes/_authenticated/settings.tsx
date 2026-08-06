import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { settingsQuery } from "@/lib/queries";
import { updateSettings } from "@/lib/wardrobe.functions";
import type { TryOnEngine } from "@/lib/tryon/types";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title: "Settings — Drapr" },
      {
        name: "description",
        content:
          "Choose which AI try-on engine renders your fits and store your own OpenAI key for higher quality results.",
      },
      { property: "og:title", content: "Settings — Drapr" },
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
    id: "lovable_ai" as const,
    name: "Lovable AI",
    cost: "Included",
    blurb:
      "Generative try-on that re-renders your photo with the garment draped on your body. Only available when the app runs on Lovable hosting.",
  },
  {
    id: "gemini_byok" as const,
    name: "Gemini — your key",
    cost: "Free tier",
    blurb:
      "The same generative image model, billed to your own Google AI Studio key. Get a free key at aistudio.google.com and paste it below — this is the one to use on your own hosting.",
  },
  {
    id: "hf_spaces" as const,
    name: "Hugging Face Spaces",
    cost: "Free",
    blurb:
      "A public try-on Space renders the fit. Costs nothing, but the queue is shared so renders can be slow or busy.",
  },
  {
    id: "openai_byok" as const,
    name: "OpenAI — your key",
    cost: "Your account",
    blurb:
      "Highest quality. Your key is stored server-side for this closet only and billed to your own OpenAI account.",
  },
  {
    id: "mock" as const,
    name: "Studio Mock",
    cost: "Free, instant",
    blurb:
      "No AI at all — composites the garment over your photo. Useful for testing the flow offline.",
  },
];

function SettingsPage() {
  const { data } = useQuery(settingsQuery);
  const queryClient = useQueryClient();
  const [key, setKey] = useState("");
  const [geminiKey, setGeminiKey] = useState("");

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

  const active = data?.preferredEngine ?? "hf_spaces";

  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 py-10 sm:px-8 sm:py-12">
      <div className="border-b border-border pb-6">
        <p className="micro text-muted-foreground">
          Images stored on {data?.backend === "r2" ? "Cloudflare R2" : "Lovable Cloud storage"}
        </p>
        <h1 className="display mt-3 text-display-lg">Settings</h1>
      </div>

      <section className="py-8 sm:py-10">
        <h2 className="micro border-b border-border pb-3">Try-on engine</h2>
        <div className="mt-6 space-y-px bg-border">
          {ENGINES.map((engine) => (
            <button
              key={engine.id}
              onClick={() => save.mutate({ preferredEngine: engine.id })}
              className={`flex w-full flex-col gap-3 p-5 text-left transition-colors sm:flex-row sm:flex-wrap sm:items-start sm:justify-between sm:gap-4 sm:p-6 ${
                active === engine.id ? "bg-foreground text-background" : "bg-background hover:bg-secondary"
              }`}
            >
              <div className="min-w-0 max-w-xl">
                <p className="display text-display-xs">{engine.name}</p>
                <p className="copy mt-2 opacity-80">{engine.blurb}</p>
              </div>
              <span className="micro shrink-0">{active === engine.id ? "Active" : engine.cost}</span>
            </button>
          ))}
        </div>
        <p className="micro mt-4 text-muted-foreground">
          If your chosen engine fails, Drapr automatically falls back down the list so you always
          get a render.
        </p>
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
