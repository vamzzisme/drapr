/**
 * The retention purge is plain SQL, so it is tested against a real database:
 * a throwaway Neon branch (never production). Skipped unless
 * TEST_DATABASE_URL is set, e.g.
 *
 *   neon branches create --name purge-test --parent dev
 *   TEST_DATABASE_URL=<that branch's URL> bun test tests/db
 *   neon branches delete purge-test
 *
 * The purge acts on every row in the branch, so the seed uses fresh ids and
 * the assertions only look at those.
 */
import { afterAll, describe, expect, mock, test } from "bun:test";
import { neon } from "@neondatabase/serverless";

const url = process.env["TEST_DATABASE_URL"];
const removed: string[] = [];

mock.module("../../src/lib/storage.server", () => ({
  removeObject: async (key: string) => void removed.push(key),
}));

describe.skipIf(!url)("retention purge (real SQL)", () => {
  const sql = neon(url ?? "postgres://unused");
  const id = () => crypto.randomUUID();
  const [A, B, guestIdle, guestActive] = [id(), id(), id(), id()];
  const owned = id();
  const job = {
    aOldUnsaved: id(), aOldSaved: id(), aNewUnsaved: id(), sharedHero: id(), bOldUnsaved: id(), bOldFailed: id(),
  };
  const [oldEngine, newEngine, oldHuman] = [id(), id(), id()];
  const OLD = "2020-01-01T00:00:00Z";

  afterAll(async () => {
    await sql`delete from neon_auth."user" where email like 'purge-%@test.invalid'`;
    await sql`delete from public.closets where id = any(${[A, B, guestIdle, guestActive, owned]})`;
    await sql`delete from public.feedback where id = any(${[oldEngine, newEngine, oldHuman]})`;
  });

  test("deletes exactly what has expired", { timeout: 60_000 }, async () => {
    process.env["DATABASE_URL"] = url;
    // Each user has one closet, so the owned closet gets a throwaway user.
    const userId = id();
    await sql`insert into neon_auth."user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
      values (${userId}, 'purge test', ${`purge-${userId}@test.invalid`}, false, now(), now())`;
    // Closet A opted in to the 30-day clean-up; B didn't. Guests have no user.
    await sql`insert into public.closets (id, user_id, updated_at) values
      (${A}, null, now()), (${B}, null, now()), (${guestIdle}, null, ${OLD}), (${guestActive}, null, now()),
      (${owned}, ${userId}, ${OLD})`;
    await sql`insert into public.closet_ai_keys (closet_id, auto_delete_tryons) values (${A}, true), (${B}, false)`;
    await sql`insert into public.tryon_jobs (id, closet_id, status, is_saved, created_at, result_key, thumb_key) values
      (${job.aOldUnsaved}, ${A}, 'succeeded', false, ${OLD}, 'test/r1', 'test/t1'),
      (${job.aOldSaved}, ${A}, 'succeeded', true, ${OLD}, null, null),
      (${job.aNewUnsaved}, ${A}, 'succeeded', false, now(), null, null),
      (${job.sharedHero}, ${A}, 'succeeded', false, ${OLD}, null, null),
      (${job.bOldUnsaved}, ${B}, 'succeeded', false, ${OLD}, null, null),
      (${job.bOldFailed}, ${B}, 'failed', false, ${OLD}, 'test/r2', null)`;
    await sql`insert into public.outfits (closet_id, name, hero_job_id) values (${A}, 'shared', ${job.sharedHero})`;
    await sql`insert into public.feedback (id, message, user_agent, created_at) values
      (${oldEngine}, 'x', 'system:tryon-engine', ${OLD}), (${newEngine}, 'x', 'system:tryon-engine', now()),
      (${oldHuman}, 'x', 'Mozilla', ${OLD})`;
    // Keep the guest closets A and B from looking idle.
    await sql`update public.closets set updated_at = now() where id = any(${[A, B]})`;

    const { purgeExpired } = await import("../../src/lib/retention.server");
    await purgeExpired();

    const jobs = (await sql`select id from public.tryon_jobs where closet_id = any(${[A, B]})`).map((r) => r["id"]);
    expect(jobs.sort()).toEqual([job.aOldSaved, job.aNewUnsaved, job.sharedHero, job.bOldUnsaved].sort());
    expect(removed).toEqual(expect.arrayContaining(["test/r1", "test/t1", "test/r2"]));

    const closets = (await sql`select id from public.closets where id = any(${[guestIdle, guestActive, owned]})`).map((r) => r["id"]);
    expect(closets.sort()).toEqual([guestActive, owned].sort());

    const feedback = (await sql`select id from public.feedback where id = any(${[oldEngine, newEngine, oldHuman]})`).map((r) => r["id"]);
    expect(feedback.sort()).toEqual([newEngine, oldHuman].sort());
  });
});
