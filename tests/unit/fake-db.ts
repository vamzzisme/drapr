/**
 * A tiny in-memory stand-in for the Supabase query builder, so server code
 * runs against rows that really get filtered and deleted. Supports only what
 * the tested code uses: select/insert/update/delete with eq, lt, in, is,
 * not(col, "is", null), order, limit, single and maybeSingle.
 */
type Row = Record<string, unknown>;
type Result = { data: unknown; error: null; count?: number };

export function fakeDb(tables: Record<string, Row[]>) {
  function from(table: string) {
    const filters: Array<(row: Row) => boolean> = [];
    let mode: "select" | "delete" | "update" | "insert" = "select";
    let payload: Row | Row[] = {};
    let limit = Infinity;
    let single = false;

    function run(): Result {
      const rows = (tables[table] ??= []);
      const hit = rows.filter((row) => filters.every((keep) => keep(row)));
      if (mode === "delete") {
        tables[table] = rows.filter((row) => !hit.includes(row));
        return { data: null, error: null, count: hit.length };
      }
      if (mode === "update") {
        hit.forEach((row) => Object.assign(row, payload));
        return { data: single ? (hit[0] ?? null) : hit, error: null };
      }
      if (mode === "insert") {
        const made = (Array.isArray(payload) ? payload : [payload]).map((p) => ({
          id: crypto.randomUUID(),
          ...p,
        }));
        rows.push(...made);
        return { data: single ? made[0] : made, error: null };
      }
      const out = hit.slice(0, limit);
      return { data: single ? (out[0] ?? null) : out, error: null, count: out.length };
    }

    const query = {
      select: () => query,
      delete: () => ((mode = "delete"), query),
      update: (value: Row) => ((mode = "update"), (payload = value), query),
      insert: (value: Row | Row[]) => ((mode = "insert"), (payload = value), query),
      eq: (col: string, value: unknown) => (filters.push((r) => r[col] === value), query),
      lt: (col: string, value: string) => (filters.push((r) => String(r[col]) < value), query),
      in: (col: string, values: unknown[]) => (filters.push((r) => values.includes(r[col])), query),
      is: (col: string, value: null) => (filters.push((r) => (r[col] ?? null) === value), query),
      not: (col: string, _op: "is", value: null) =>
        (filters.push((r) => (r[col] ?? null) !== value), query),
      order: () => query,
      limit: (n: number) => ((limit = n), query),
      single: () => ((single = true), query),
      maybeSingle: () => ((single = true), query),
      then: (resolve: (value: Result) => unknown, reject: (error: unknown) => unknown) => {
        try {
          return Promise.resolve(resolve(run()));
        } catch (error) {
          return Promise.resolve(reject(error));
        }
      },
    };
    return query;
  }
  return { from, tables };
}
