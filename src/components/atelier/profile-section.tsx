import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { LogOut, Pencil } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { ConfirmDelete } from "@/components/atelier/confirm-delete";
import { InfoTip } from "@/components/atelier/info-tip";
import { PhotoEditor } from "@/components/atelier/photo-editor";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { backend } from "@/lib/backend";
import { fileToCompressedDataUrl } from "@/lib/image-compress";
import { clearAccountLocalData } from "@/lib/preferences";
import { accountQuery } from "@/lib/queries";
import { saveAccountProfile } from "@/lib/wardrobe.functions";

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

/**
 * Profile, measurements and what you mostly wear: the top of Settings.
 * (Was its own Profile page; merged into Settings.)
 */
export function ProfileSection() {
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
      <section className="rounded-3xl bg-card p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04),0_10px_30px_-18px_rgb(0_0_0/0.3)]">
        <p className="copy max-w-md text-muted-foreground">
          Right now your closet only lives on this device. Make an account and it goes everywhere with you, along with everything you've added.
        </p>
        <Link
          to="/auth"
          className="micro mt-6 inline-flex w-full justify-center bg-foreground px-6 py-3 text-background ink-fill ink-fill-invert sm:w-auto"
        >
          Sign in or create an account
        </Link>
      </section>
    );
  }

  if (isPending) {
    return (
      <section className="space-y-4 py-8">
        <Skeleton className="size-20 rounded-full" />
        <Skeleton className="h-10 w-full max-w-md " />
      </section>
    );
  }

  return (
    <section className="rounded-3xl bg-card p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04),0_10px_30px_-18px_rgb(0_0_0/0.3)]">
      <div>
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
          {/* Phones: portrait centred with Log out right below it. */}
          <div className="flex shrink-0 flex-col items-center gap-4 self-center sm:self-start">
            <div className="relative shrink-0">
              <span className="flex size-24 items-center justify-center overflow-hidden rounded-full bg-secondary ring-4 ring-background">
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
                  className="micro inline-flex items-center gap-2 bg-secondary px-4 py-2.5 text-destructive"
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
      </div>

        <div className="mt-8 flex items-center gap-1.5">
          <p className="micro text-muted-foreground">Measurements</p>
          <InfoTip>All optional. They help the stylist and, if you allow it in Privacy, the try-on fit.</InfoTip>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 md:grid-cols-4">
          {MEASUREMENTS.map((field) => (
            <div key={field.key} className="space-y-1.5">
              <Label className="text-[11px] text-muted-foreground" htmlFor={`profile-${field.key}`}>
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
            <Label className="text-[11px] text-muted-foreground" htmlFor="profile-shoe-size">Shoe size</Label>
            <Input
              id="profile-shoe-size"
              value={draft.shoeSize}
              onChange={(e) => setDraft((prev) => ({ ...prev, shoeSize: e.target.value }))}
              placeholder="UK 9"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-[11px] text-muted-foreground" htmlFor="profile-preferred-size">Preferred size</Label>
            <Input
              id="profile-preferred-size"
              value={draft.preferredSize}
              onChange={(e) => setDraft((prev) => ({ ...prev, preferredSize: e.target.value }))}
              placeholder="M"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-[11px] text-muted-foreground" htmlFor="profile-dresses-as">I mostly wear</Label>
            <select
              id="profile-dresses-as"
              value={draft.dressesAs}
              onChange={(e) => setDraft((prev) => ({ ...prev, dressesAs: e.target.value as Draft["dressesAs"] }))}
              className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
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
  );
}
