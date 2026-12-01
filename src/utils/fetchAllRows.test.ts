import { describe, expect, it } from 'vitest';
import { fetchAllRows } from './fetchAllRows';

// A fake table that, like Supabase, never returns more than `cap` rows per request
const fakeTable = (total: number, cap = 1000) => {
  const rows = Array.from({ length: total }, (_, i) => i);
  const calls: [number, number][] = [];
  const query = async (from: number, to: number) => {
    calls.push([from, to]);
    return { data: rows.slice(from, Math.min(to + 1, from + cap)), error: null };
  };
  return { rows, calls, query };
};

describe('fetchAllRows', () => {
  it('reads every row past the 1,000-row cap', async () => {
    const t = fakeTable(2500);
    const { data, error } = await fetchAllRows(t.query);
    expect(error).toBeNull();
    expect(data).toEqual(t.rows);
    expect(t.calls).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
  });

  it('asks once more when the table is an exact multiple of the page', async () => {
    const t = fakeTable(1000);
    const { data } = await fetchAllRows(t.query);
    expect(data).toHaveLength(1000);
    expect(t.calls).toHaveLength(2);
  });

  it('makes one request for a small table', async () => {
    const t = fakeTable(12);
    const { data } = await fetchAllRows(t.query);
    expect(data).toHaveLength(12);
    expect(t.calls).toHaveLength(1);
  });

  it('stops and passes on an error', async () => {
    let n = 0;
    const { error } = await fetchAllRows(async () => (n++ === 0
      ? { data: Array(1000).fill(0), error: null }
      : { data: null, error: new Error('boom') }));
    expect(error).toBeInstanceOf(Error);
  });
});
