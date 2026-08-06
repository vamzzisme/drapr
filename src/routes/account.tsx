import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { ImageField } from "@/components/atelier/image-field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { accountQuery } from "@/lib/queries";
import { saveAccountProfile } from "@/lib/wardrobe.functions";

export const Route = createFileRoute("/account")({
  head: () => ({
    meta: [
      { title: "Your account — ATELIER" },
      {
        name: "description",
        content:
          "Manage your ATELIER profile: display name, portrait and the measurements that guide fit and try-on.",
      },
      { property: "og:title", content: "Your account — ATELIER" },
      { property: "og:description", content: "Name, portrait and measurements." },
      { property: "og:type", content: "profile" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AccountPage,
});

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
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [draft, setDraft] = useState<Draft>(EMPTY);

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

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    void navigate({ to: "/auth", replace: true });
  }

  if (!isPending && !data?.signedIn) {
    return (
      <div className="mx-auto w-full max-w-[900px] px-5 py-24 sm:px-8">
        <p className="micro text-muted-foreground">Account</p>
        <h1 className="display mt-4 text-[clamp(3rem,9vw,7rem)] leading-[0.85]">Not signed in.</h1>
        <p className="mt-6 max-w-md text-sm text-muted-foreground">
          Your closet is currently tied to this device. Make an account and it follows you
          everywhere — the pieces you have already added come with you.
        </p>
        <Link
          to="/auth"
          className="micro mt-8 inline-flex bg-foreground px-6 py-3 text-background transition-opacity hover:opacity-85"
        >
          Sign in or create an account
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1100px] px-5 py-12 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-6 border-b border-border pb-6">
        <div>
          <p className="micro text-muted-foreground">{data?.email ?? "Account"}</p>
          <h1 className="display mt-3 text-[clamp(3rem,9vw,7rem)] leading-[0.85]">Your profile</h1>
        </div>
        <button
          type="button"
          onClick={() => void signOut()}
          className="micro border border-border px-6 py-3 transition-colors hover:border-foreground"
        >
          Sign out
        </button>
      </div>

      <div className="mt-10 grid gap-10 sm:grid-cols-[240px_1fr]">
        <ImageField
          value={draft.avatarUrl}
          onChange={(value) => setDraft((prev) => ({ ...prev, avatarUrl: value }))}
          label="Portrait"
        />

        <div className="space-y-6">
          <div className="space-y-1.5">
            <Label className="micro">Display name</Label>
            <Input
              value={draft.displayName}
              onChange={(e) => setDraft((prev) => ({ ...prev, displayName: e.target.value }))}
              placeholder="How you'd like to be addressed"
            />
          </div>

          <div>
            <p className="micro text-muted-foreground">Measurements</p>
            <div className="mt-3 grid gap-4 sm:grid-cols-3">
              {MEASUREMENTS.map((field) => (
                <div key={field.key} className="space-y-1.5">
                  <Label className="micro">{field.label}</Label>
                  <Input
                    inputMode="decimal"
                    value={draft[field.key]}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, [field.key]: e.target.value }))
                    }
                    placeholder="—"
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
          </div>

          <button
            type="button"
            disabled={save.isPending}
            onClick={() => save.mutate()}
            className="micro bg-foreground px-6 py-3 text-background transition-opacity hover:opacity-85 disabled:opacity-40"
          >
            {save.isPending ? "Saving…" : "Save profile"}
          </button>
        </div>
      </div>
    </div>
  );
}
