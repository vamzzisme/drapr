import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { LogOut, Pencil } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Input } from "@/components/ui/input";
import { StyleNotes } from "@/components/atelier/style-notes";
import { PhotoEditor } from "@/components/atelier/photo-editor";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { backend } from "@/lib/backend";
import { clearAccountLocalData } from "@/lib/preferences";
import { fileToCompressedDataUrl } from "@/lib/image-compress";
import { accountQuery } from "@/lib/queries";
import { saveAccountProfile } from "@/lib/wardrobe.functions";
import { ConfirmDelete } from "@/components/atelier/confirm-delete";

export const Route = createFileRoute("/_authenticated/account")({
  head: () => ({
    meta: [
      { title: "Your account · Drapr" },
      {
        name: "description",
        content:
          "Manage your Drapr profile: display name, portrait and the measurements that guide fit and try-on.",
      },
      { property: "og:title", content: "Your account · Drapr" },
      { property: "og:description", content: "Name, portrait and measurements." },
      { property: "og:type", content: "profile" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AccountPage,
});

const MEASUREMENTS = [
  { key: "heightCm", label: "Height (cm)", example: "e.g. 172" },
  { key: "weightKg", label: "Weight (kg)", example: "e.g. 68" },
  { key: "chestCm", label: "Chest (cm)", example: "e.g. 96" },
  { key: "waistCm", label: "Waist (cm)", example: "e.g. 80" },
  { key: "hipsCm", label: "Hips (cm)", example: "e.g. 98" },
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
  dressesAs: "men" | "women" | "any";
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
  dressesAs: "any",
};

function AccountPage() {
  const { data, isPending } = useQuery(accountQuery);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const avatarInput = useRef<HTMLInputElement>(null);
  const [pendingPortrait, setPendingPortrait] = useState<File | null>(null);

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
      dressesAs: profile.dressesAs ?? "any",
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
          dressesAs: draft.dressesAs,
        },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["account"] });
      toast.success("Profile saved");
    },
    onError: (error: Error) => toast.error(error.message),
  });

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
    await backend.auth.signOut();
    clearAccountLocalData();
    void navigate({ to: "/auth", replace: true });
  }

  if (!isPending && !data?.signedIn) {
    return (
      <div className="mx-auto w-full max-w-[900px] px-4 py-16 sm:px-8 sm:py-24">
        <h1 className="display text-display-lg">Not signed in.</h1>
        <p className="copy mt-6 max-w-md text-muted-foreground">
          Right now your closet only lives on this device. Make an account and it goes everywhere with you, along with everything you've added.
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
      <div className="border-b border-border pb-6">
        <h1 className="display text-display-lg">Your profile</h1>
      </div>

      <section className="py-8 sm:py-10">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
          {/* Phones: portrait centred with Log out right below it. */}
          <div className="flex shrink-0 flex-col items-center gap-4 self-center sm:self-start">
            <div className="relative shrink-0">
              <span className="flex size-24 items-center justify-center overflow-hidden rounded-full border border-border bg-secondary">
                {draft.avatarUrl ? (
                  <img
                    src={draft.avatarUrl}
                    alt="Your portrait"
                    className="h-full w-full object-cover"
                  />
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
            <ConfirmDelete
              title="Log out of Drapr?"
              description="Your wardrobe stays in your account. Sign back in any time."
              actionLabel="Log out"
              onConfirm={() => void signOut()}
            >
              {(ask) => (
                <button
                  type="button"
                  onClick={ask}
                  className="micro inline-flex items-center gap-2 border border-border px-4 py-2 text-destructive transition-colors hover:border-destructive"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  Log out
                </button>
              )}
            </ConfirmDelete>
          </div>
          <div className="w-full max-w-md space-y-1.5">
            <Label className="micro" htmlFor="profile-display-name">Display name</Label>
            <Input
              id="profile-display-name"
              value={draft.displayName}
              onChange={(e) => setDraft((prev) => ({ ...prev, displayName: e.target.value }))}
              placeholder="How you'd like to be addressed"
            />
          </div>
        </div>
      </section>

      <section className="border-t border-border py-8 sm:py-10">
        <h2 className="micro border-b border-border pb-3">Measurements</h2>
        <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
          {MEASUREMENTS.map((field) => (
            <div key={field.key} className="space-y-1.5">
              <Label className="micro" htmlFor={`profile-${field.key}`}>
                {field.label}
              </Label>
              <Input
                id={`profile-${field.key}`}
                inputMode="decimal"
                value={draft[field.key]}
                onChange={(e) => setDraft((prev) => ({ ...prev, [field.key]: e.target.value }))}
                placeholder={field.example}
              />
            </div>
          ))}
          <div className="space-y-1.5">
            <Label className="micro" htmlFor="profile-shoe-size">Shoe size</Label>
            <Input
              id="profile-shoe-size"
              value={draft.shoeSize}
              onChange={(e) => setDraft((prev) => ({ ...prev, shoeSize: e.target.value }))}
              placeholder="UK 9"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="micro" htmlFor="profile-preferred-size">Preferred size</Label>
            <Input
              id="profile-preferred-size"
              value={draft.preferredSize}
              onChange={(e) => setDraft((prev) => ({ ...prev, preferredSize: e.target.value }))}
              placeholder="M"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="micro" htmlFor="profile-dresses-as">I mostly wear</Label>
            <select
              id="profile-dresses-as"
              value={draft.dressesAs}
              onChange={(e) => setDraft((prev) => ({ ...prev, dressesAs: e.target.value as Draft["dressesAs"] }))}
              className="h-10 w-full border border-input bg-background px-3 text-sm"
            >
              <option value="any">Everything</option>
              <option value="men">Menswear</option>
              <option value="women">Womenswear</option>
            </select>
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
    </div>
  );
}
