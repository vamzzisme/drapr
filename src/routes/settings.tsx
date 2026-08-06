import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { settingsQuery } from "@/lib/queries";
import { updateSettings } from "@/lib/wardrobe.functions";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Settings — ATELIER" },
      {
        name: "description",
        content:
          "Choose which AI try-on engine renders your fits and store your own OpenAI key for higher quality results.",
      },
      { property: "og:title", content: "Settings — ATELIER" },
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
      "Generative try-on: the model re-renders your photo with the garment actually draped on your body. Best default.",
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

  const save = useMutation({
    mutationFn: (input: { preferredEngine: (typeof ENGINES)[number]["id"]; openaiKey?: string | null }) =>
      updateSettings({ data: input }),
    onSuccess: () => {
      setKey("");
      void queryClient.invalidateQueries({ queryKey: ["settings"] });
      toast.success("Settings saved");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const active = data?.preferredEngine ?? "hf_spaces";

  return (
    <div className="mx-auto w-full max-w-[1100px] px-5 py-12 sm:px-8">
      <div className="border-b border-border pb-6">
        <p className="micro text-muted-foreground">
          Images stored on {data?.backend === "r2" ? "Cloudflare R2" : "Lovable Cloud storage"}
        </p>
        <h1 className="display mt-3 text-[clamp(3rem,9vw,7rem)]">Settings</h1>
      </div>

      <section className="py-10">
        <h2 className="micro border-b border-border pb-3">Try-on engine</h2>
        <div className="mt-6 space-y-px bg-border">
          {ENGINES.map((engine) => (
            <button
              key={engine.id}
              onClick={() => save.mutate({ preferredEngine: engine.id })}
              className={`flex w-full flex-wrap items-start justify-between gap-4 p-6 text-left transition-colors ${
                active === engine.id ? "bg-foreground text-background" : "bg-background hover:bg-secondary"
              }`}
            >
              <div className="max-w-xl">
                <p className="display text-3xl">{engine.name}</p>
                <p className="mt-2 text-sm opacity-80">{engine.blurb}</p>
              </div>
              <span className="micro">{active === engine.id ? "Active" : engine.cost}</span>
            </button>
          ))}
        </div>
        <p className="micro mt-4 text-muted-foreground">
          If your chosen engine fails, ATELIER automatically falls back down the list so you always
          get a render.
        </p>
      </section>

      <section className="border-t border-border py-10">
        <h2 className="micro border-b border-border pb-3">OpenAI key</h2>
        <p className="mt-5 max-w-2xl text-sm text-muted-foreground">
          Optional. Stored server-side against this closet and never sent to the browser.{" "}
          {data?.hasOpenAiKey ? "A key is currently saved." : "No key saved yet."}
        </p>
        <div className="mt-5 flex flex-wrap items-end gap-3">
          <div className="min-w-[280px] flex-1 space-y-1.5">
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
            className="micro bg-foreground px-6 py-3 text-background disabled:opacity-40"
          >
            Save key
          </button>
          {data?.hasOpenAiKey ? (
            <button
              onClick={() => save.mutate({ preferredEngine: active, openaiKey: null })}
              className="micro border border-border px-6 py-3 hover:border-destructive hover:text-destructive"
            >
              Remove key
            </button>
          ) : null}
        </div>
      </section>
    </div>
  );
}
