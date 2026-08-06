import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — ATELIER" },
      {
        name: "description",
        content:
          "Create an ATELIER account to keep your wardrobe, body shots and saved looks across every device.",
      },
      { property: "og:title", content: "Sign in — ATELIER" },
      {
        property: "og:description",
        content: "Keep your digital wardrobe with you on every device.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => {
      if (data.user) void navigate({ to: "/wardrobe", replace: true });
    });
  }, [navigate]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { full_name: name || null },
          },
        });
        if (error) throw error;
        if (!data.session) {
          setSent(true);
          return;
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      await queryClient.invalidateQueries();
      toast.success("Welcome to the atelier");
      void navigate({ to: "/wardrobe", replace: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not sign you in");
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    setBusy(true);
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin,
    });
    if (result?.error) {
      toast.error(result.error.message);
      setBusy(false);
      return;
    }
    await queryClient.invalidateQueries();
    void navigate({ to: "/wardrobe", replace: true });
  }

  return (
    <div className="mx-auto grid w-full max-w-[1600px] gap-14 px-5 py-16 sm:px-8 lg:grid-cols-[1.1fr_0.9fr]">
      <div className="hidden lg:block">
        <p className="micro text-muted-foreground">Phase 02 — Accounts</p>
        <h1 className="display mt-6 text-[clamp(4rem,11vw,10rem)] leading-[0.82]">
          Your closet,
          <br />
          everywhere.
        </h1>
        <p className="mt-8 max-w-md text-sm leading-relaxed text-muted-foreground">
          Everything you have already added on this device is carried into your account the moment
          you sign in — nothing is left behind.
        </p>
      </div>

      <div className="border border-border p-8">
        <div className="flex gap-6 border-b border-border pb-4">
          {(["signin", "signup"] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => {
                setMode(value);
                setSent(false);
              }}
              className={`micro border-b pb-1 transition-colors ${
                mode === value
                  ? "border-foreground text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {value === "signin" ? "Sign in" : "Create account"}
            </button>
          ))}
        </div>

        {sent ? (
          <div className="py-10">
            <h2 className="display text-4xl">Check your inbox.</h2>
            <p className="mt-4 text-sm text-muted-foreground">
              We sent a confirmation link to {email}. Open it to finish creating your account.
            </p>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4 pt-6">
            {mode === "signup" ? (
              <div className="space-y-1.5">
                <Label className="micro">Name</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label className="micro">Email</Label>
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="micro">Password</Label>
              <Input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="micro w-full bg-foreground px-6 py-3 text-background transition-opacity hover:opacity-85 disabled:opacity-40"
            >
              {busy ? "One moment…" : mode === "signin" ? "Sign in" : "Create account"}
            </button>
          </form>
        )}

        <div className="my-6 flex items-center gap-4">
          <span className="h-px flex-1 bg-border" />
          <span className="micro text-muted-foreground">or</span>
          <span className="h-px flex-1 bg-border" />
        </div>

        <button
          type="button"
          onClick={() => void google()}
          disabled={busy}
          className="micro w-full border border-foreground px-6 py-3 transition-colors hover:bg-foreground hover:text-background disabled:opacity-40"
        >
          Continue with Google
        </button>

        <p className="micro mt-6 text-muted-foreground">
          No account? Keep browsing — this device already has a private closet.
        </p>
      </div>
    </div>
  );
}
