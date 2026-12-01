/**
 * Shared by the app (src/utils/fetchAllRows.ts) and the edge functions.
 *
 * Supabase's API returns at most 1,000 rows per request (Project Settings → API → Max rows), and
 * silently stops there. Tables that can pass that (songs, votes, mates, profiles, party members)
 * are read in pages with `.range()` until a short page comes back.
 *
 * `query` must build a fresh, fully ordered query each time (end the order with a unique column,
 * such as `id`, so rows can't swap between pages).
 */
export const PAGE_SIZE = 1000;

type PageResult<T> = PromiseLike<{ data: T[] | null; error: unknown }>;

export async function fetchAllRows<T>(
  query: (from: number, to: number) => PageResult<T>,
  pageSize = PAGE_SIZE,
): Promise<{ data: T[]; error: unknown }> {
  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await query(from, from + pageSize - 1);
    if (error) return { data: rows, error };
    const page = data ?? [];
    rows.push(...page);
    if (page.length < pageSize) return { data: rows, error: null };
  }
}
