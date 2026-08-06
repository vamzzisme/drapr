import { useSession } from "@tanstack/react-start/server";

import { getAdmin } from "./db.server";

type ClosetSession = { closetId?: string };

function sessionConfig() {
  const password = process.env["CLOSET_COOKIE_SECRET"];
  if (!password) throw new Error("CLOSET_COOKIE_SECRET is not configured");
  return {
    name: "atelier_closet",
    password,
    cookie: {
      httpOnly: true,
      sameSite: "lax" as const,
      secure: true,
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    },
  };
}

/**
 * Resolves the current visitor's closet, creating one on first visit.
 * Ownership lives in an encrypted, http-only cookie so no login is needed yet.
 * When accounts land, the closet row simply gains a user_id.
 */
export async function requireClosetId(): Promise<string> {
  const session = await useSession<ClosetSession>(sessionConfig());
  const existing = session.data.closetId;

  if (existing) {
    const admin = getAdmin();
    const { data } = await admin.from("closets").select("id").eq("id", existing).maybeSingle();
    if (data?.id) return data.id;
  }

  const admin = getAdmin();
  const { data, error } = await admin
    .from("closets")
    .insert({ display_name: null })
    .select("id")
    .single();
  if (error || !data) throw new Error(error?.message ?? "Could not create a closet");

  await session.update({ closetId: data.id });
  return data.id;
}
