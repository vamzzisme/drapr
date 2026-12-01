/**
 * One-off: turns the Lovable Cloud (Supabase) `public` schema dump into the
 * Neon schema. Run once during the move; kept so the migration can be redone.
 *
 *   pg_restore -s -n public --no-owner --no-acl -f public.sql <backup>
 *   bun neon/convert-schema.ts public.sql > neon/migrations/0001_schema.sql
 */
const [input] = process.argv.slice(2);
if (!input) throw new Error("usage: bun neon/convert-schema.ts <public-schema.sql>");
let sql = await Bun.file(input).text();

const swaps: Array<[RegExp, string]> = [
  // Supabase's uid() returns uuid; Neon's user_id() returns the JWT `sub` as text.
  [/auth\.uid\(\)/g, "(auth.user_id())::uuid"],
  // Users live in Managed Better Auth's table, whose id is also a uuid.
  [/REFERENCES auth\.users\(id\)/g, 'REFERENCES neon_auth."user"(id)'],
  [/DELETE FROM auth\.users WHERE id = p_user;/g, 'DELETE FROM neon_auth."user" WHERE id = p_user;'],
  // Better Auth keeps the display name and photo as plain columns.
  [
    /COALESCE\(NEW\.raw_user_meta_data ->> 'full_name', NEW\.raw_user_meta_data ->> 'name'\)/g,
    "NEW.name",
  ],
  [/NEW\.raw_user_meta_data ->> 'avatar_url'/g, "NEW.image"],
  // No service-role on Neon: privileged jobs connect as the database owner.
  [/CREATE POLICY [^;]*? TO service_role [^;]*;\n/g, ""],
  // Supabase's anon role is called anonymous on Neon.
  [/ TO anon /g, " TO anonymous "],
];
for (const [pattern, replacement] of swaps) sql = sql.replace(pattern, replacement);

const leftovers = sql.match(/(?<!neon_)auth\.(?!user_id)|service_role|raw_user_meta_data|storage\./g);
if (leftovers) throw new Error(`Unconverted Supabase references: ${[...new Set(leftovers)].join(", ")}`);

sql += `
-- Neon doesn't allow triggers on neon_auth tables, so Supabase's "new user
-- gets a profile row" trigger is gone; the app creates the profile instead.
DROP FUNCTION public.handle_new_user();

-- Data API access. Supabase granted tables to its API roles and let RLS decide;
-- the same here. Anonymous visitors only get the shared-look reader.
GRANT USAGE ON SCHEMA public TO authenticated, anonymous;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated;
REVOKE EXECUTE ON FUNCTION public.delete_account(uuid) FROM authenticated, PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_shared_look(text) TO anonymous;
`;
process.stdout.write(sql);
