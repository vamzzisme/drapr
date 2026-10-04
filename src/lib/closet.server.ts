import { useSession } from "@tanstack/react-start/server";

import { getViewer } from "./auth.server";
import { getAdmin } from "./db.server";

type ClosetSession = { closetId?: string };

function sessionConfig() {
  const password = process.env["CLOSET_COOKIE_SECRET"];
  if (!password) return null;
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

type Session = {
  data: ClosetSession;
  update: (value: ClosetSession) => Promise<unknown>;
};

/**
 * The device cookie is a convenience for signed-out visitors. When the cookie
 * secret is not configured (e.g. a fresh Vercel deploy) we degrade gracefully
 * instead of breaking every read for signed-in users.
 */
async function readSession(): Promise<Session> {
  const config = sessionConfig();
  if (!config) return { data: {}, update: async () => undefined };
  try {
    return (await useSession<ClosetSession>(config)) as unknown as Session;
  } catch {
    return { data: {}, update: async () => undefined };
  }
}

/**
 * Resolves the current closet.
 *
 * Signed in  -> the closet owned by that account. On first sign-in the closet
 *               already sitting in the device cookie is claimed, so nothing a
 *               visitor built before making an account is lost.
 * Signed out -> the closet id in the encrypted, http-only device cookie.
 */
/**
 * A signed-in user's closet never changes once it exists, so it is looked up
 * once per server instance instead of on every call.
 * ponytail: per-instance memory; a shared cache only if instances multiply.
 */
const closetByUser = new Map<string, string>();

export async function requireClosetId(): Promise<string> {
  const viewer = await getViewer();
  const known = viewer ? closetByUser.get(viewer.userId) : undefined;
  if (known) return known;

  const admin = getAdmin();
  const session = await readSession();
  const cookieClosetId = session.data.closetId;

  if (viewer) {
    const { data: owned } = await admin
      .from("closets")
      .select("id")
      .eq("user_id", viewer.userId)
      .maybeSingle();
    if (owned?.id) {
      if (cookieClosetId !== owned.id) await session.update({ closetId: owned.id });
      closetByUser.set(viewer.userId, owned.id);
      return owned.id;
    }

    if (cookieClosetId) {
      const { data: claimed } = await admin
        .from("closets")
        .update({ user_id: viewer.userId, updated_at: new Date().toISOString() })
        .eq("id", cookieClosetId)
        .is("user_id", null)
        .select("id")
        .maybeSingle();
      if (claimed?.id) return claimed.id;
    }

    const { data, error } = await admin
      .from("closets")
      .insert({ user_id: viewer.userId, display_name: null })
      .select("id")
      .single();
    if (error || !data) throw new Error(error?.message ?? "Could not create a closet");
    await session.update({ closetId: data.id });
    return data.id;
  }

  if (cookieClosetId) {
    const { data } = await admin
      .from("closets")
      .select("id, updated_at")
      .eq("id", cookieClosetId)
      .is("user_id", null)
      .maybeSingle();
    if (data?.id) {
      // Guest closets are purged after GUEST_CLOSET_DAYS idle (retention.server.ts),
      // so mark them used - at most once a day to keep reads cheap.
      if (Date.now() - Date.parse(data.updated_at) > 24 * 60 * 60 * 1000) {
        await admin.from("closets").update({ updated_at: new Date().toISOString() }).eq("id", data.id);
      }
      return data.id;
    }
  }

  if (!sessionConfig()) {
    throw new Error("Please sign in to continue");
  }

  const { data, error } = await admin
    .from("closets")
    .insert({ display_name: null })
    .select("id")
    .single();
  if (error || !data) throw new Error(error?.message ?? "Could not create a closet");

  await session.update({ closetId: data.id });
  return data.id;
}

/** Drops a deleted account's closet from this instance's cache and the device cookie. */
export async function forgetCloset(userId: string): Promise<void> {
  closetByUser.delete(userId);
  const session = await readSession();
  await session.update({});
}
