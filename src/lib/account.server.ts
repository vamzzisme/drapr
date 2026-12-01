import { getViewer } from "./auth.server";
import { getAdmin } from "./db.server";

export type Profile = {
  displayName: string | null;
  avatarUrl: string | null;
  heightCm: number | null;
  weightKg: number | null;
  chestCm: number | null;
  waistCm: number | null;
  hipsCm: number | null;
  shoeSize: string | null;
  preferredSize: string | null;
  /** What the wearer mostly wears: Try on hides pieces cut for the other. */
  dressesAs: "men" | "women" | "any";
};

export type Account = {
  signedIn: boolean;
  email: string | null;
  profile: Profile | null;
};

const EMPTY: Profile = {
  displayName: null,
  avatarUrl: null,
  heightCm: null,
  weightKg: null,
  chestCm: null,
  waistCm: null,
  hipsCm: null,
  shoeSize: null,
  preferredSize: null,
  dressesAs: "any",
};

export async function loadAccount(): Promise<Account> {
  const viewer = await getViewer();
  if (!viewer) return { signedIn: false, email: null, profile: null };

  const admin = getAdmin();
  const { data } = await admin
    .from("profiles")
    .select("*")
    .eq("user_id", viewer.userId)
    .maybeSingle();

  if (!data) {
    await admin.from("profiles").insert({ user_id: viewer.userId }).select("id").maybeSingle();
    return { signedIn: true, email: viewer.email, profile: EMPTY };
  }

  return {
    signedIn: true,
    email: viewer.email,
    profile: {
      displayName: data.display_name,
      avatarUrl: data.avatar_url,
      heightCm: data.height_cm,
      weightKg: data.weight_kg,
      chestCm: data.chest_cm,
      waistCm: data.waist_cm,
      hipsCm: data.hips_cm,
      shoeSize: data.shoe_size,
      preferredSize: data.preferred_size,
      dressesAs: (data.dresses_as as "men" | "women" | "any" | undefined) ?? "any",
    },
  };
}

export type ProfileInput = {
  displayName?: string | null | undefined;
  avatarUrl?: string | null | undefined;
  heightCm?: number | null | undefined;
  weightKg?: number | null | undefined;
  chestCm?: number | null | undefined;
  waistCm?: number | null | undefined;
  hipsCm?: number | null | undefined;
  shoeSize?: string | null | undefined;
  preferredSize?: string | null | undefined;
  dressesAs?: "men" | "women" | "any" | undefined;
};

export async function saveProfile(input: ProfileInput): Promise<Account> {
  const viewer = await getViewer();
  if (!viewer) throw new Error("Please sign in to save your profile");

  const { error } = await getAdmin()
    .from("profiles")
    .upsert(
      {
        user_id: viewer.userId,
        display_name: input.displayName?.trim() || null,
        avatar_url: input.avatarUrl || null,
        height_cm: input.heightCm ?? null,
        weight_kg: input.weightKg ?? null,
        chest_cm: input.chestCm ?? null,
        waist_cm: input.waistCm ?? null,
        hips_cm: input.hipsCm ?? null,
        shoe_size: input.shoeSize?.trim() || null,
        preferred_size: input.preferredSize?.trim() || null,
        ...(input.dressesAs ? { dresses_as: input.dressesAs } : {}),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );
  if (error) throw new Error(error.message);
  return loadAccount();
}
