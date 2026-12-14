import { describe, expect, it } from 'vitest';
import { judge, describeJudgeResult, normalizeValue, OID } from '../src/lib/judge';
import type { ResultSet } from '../src/lib/judge';

const f = (name: string, dataTypeID: number) => ({ name, dataTypeID });
const rs = (fields: ReturnType<typeof f>[], rows: unknown[][]): ResultSet => ({ fields, rows });

describe('normalizeValue', () => {
  it('数値型は数値になる（numeric の文字列も）', () => {
    expect(normalizeValue('1.50', OID.NUMERIC)).toBe(1.5);
    expect(normalizeValue(1, OID.INT4)).toBe(1);
    expect(normalizeValue('9007199254740993', OID.INT8)).toBe(Number('9007199254740993'));
    expect(normalizeValue(10n, OID.INT8)).toBe(10);
  });
  it('NULL は型に関わらず null', () => {
    for (const oid of [OID.INT4, OID.NUMERIC, OID.BOOL, OID.DATE, 25]) {
      expect(normalizeValue(null, oid)).toBeNull();
    }
  });
  it('真偽値', () => {
    expect(normalizeValue('t', OID.BOOL)).toBe(true);
    expect(normalizeValue(false, OID.BOOL)).toBe(false);
  });
  it('日付・タイムスタンプは ISO 文字列にそろう', () => {
    expect(normalizeValue('2025-01-05', OID.DATE)).toBe('2025-01-05');
    expect(normalizeValue(new Date('2025-01-05T00:00:00Z'), OID.DATE)).toBe('2025-01-05');
    expect(normalizeValue('2025-01-05 10:00:00', OID.TIMESTAMP)).toBe('2025-01-05T10:00:00');
    expect(normalizeValue('2025-01-05 10:00:00.500', OID.TIMESTAMP)).toBe('2025-01-05T10:00:00.5');
    expect(normalizeValue('2025-01-05 10:00:00+00', OID.TIMESTAMPTZ)).toBe('2025-01-05T10:00:00');
    expect(normalizeValue('2025-01-05 19:00:00+09', OID.TIMESTAMPTZ)).toBe('2025-01-05T10:00:00');
    expect(normalizeValue(new Date('2025-01-05T10:00:00Z'), OID.TIMESTAMPTZ)).toBe(
      '2025-01-05T10:00:00.000Z',
    );
  });
  it('その他は文字列', () => {
    expect(normalizeValue('abc', 25)).toBe('abc');
    expect(normalizeValue({ a: 1 }, 3802)).toBe('{"a":1}');
  });
});

describe('judge', () => {
  it('数値 1 と 1.0 は一致する（int と numeric）', () => {
    const e = rs([f('a', OID.INT4)], [[1]]);
    const a = rs([f('a', OID.NUMERIC)], [['1.0']]);
    expect(judge(e, a, true)).toEqual({ ok: true });
  });

  it('numeric の文字列と数値が一致する', () => {
    const e = rs([f('a', OID.FLOAT8)], [[1.5]]);
    const a = rs([f('a', OID.NUMERIC)], [['1.50']]);
    expect(judge(e, a, true).ok).toBe(true);
  });

  it('1e-6 以内の誤差は許容し、それを超えると不一致', () => {
    const e = rs([f('a', OID.FLOAT8)], [[0.3]]);
    expect(judge(e, rs([f('a', OID.FLOAT8)], [[0.1 + 0.2]]), true).ok).toBe(true);
    expect(judge(e, rs([f('a', OID.FLOAT8)], [[0.3000005]]), true).ok).toBe(true);
    expect(judge(e, rs([f('a', OID.FLOAT8)], [[0.30001]]), true).ok).toBe(false);
  });

  it('文字列の数字と数値は別物として扱う', () => {
    const e = rs([f('a', OID.INT4)], [[1]]);
    const a = rs([f('a', 25)], [['1']]);
    expect(judge(e, a, true).ok).toBe(false);
  });

  it('NULL 同士は一致、NULL と値は不一致', () => {
    const t = [f('a', OID.INT4), f('b', 25)];
    expect(judge(rs(t, [[1, null]]), rs(t, [[1, null]]), true).ok).toBe(true);
    expect(judge(rs(t, [[1, null]]), rs(t, [[1, '']]), true).ok).toBe(false);
    expect(judge(rs(t, [[null, 'x']]), rs(t, [[0, 'x']]), true).ok).toBe(false);
  });

  it('列名が違えば不正解（最初に食い違った列を報告する）', () => {
    const e = rs([f('id', OID.INT4), f('total', OID.INT4)], [[1, 2]]);
    const a = rs([f('id', OID.INT4), f('sum', OID.INT4)], [[1, 2]]);
    const r = judge(e, a, true);
    expect(r).toEqual({ ok: false, reason: 'column-name', columnIndex: 1, expected: 'total', actual: 'sum' });
    expect(describeJudgeResult(r, true)).toBe('2 列目の列名が違います（期待 total / あなたの結果 sum）。AS で列名を付けてください');
  });

  it('列名は大文字小文字も区別する（引用符付きの別名は小文字にならない）', () => {
    const e = rs([f('total', OID.INT4)], [[1]]);
    const a = rs([f('Total', OID.INT4)], [[1]]);
    expect(judge(e, a, true)).toMatchObject({ ok: false, reason: 'column-name' });
  });

  it('列数が違う場合', () => {
    const e = rs([f('a', OID.INT4), f('b', OID.INT4)], [[1, 2]]);
    const a = rs([f('a', OID.INT4)], [[1]]);
    const r = judge(e, a, true);
    expect(r).toEqual({ ok: false, reason: 'column-count', expected: 2, actual: 1 });
    expect(describeJudgeResult(r, true)).toBe('列の数が違います（期待 2 列 / あなたの結果 1 列）');
  });

  it('行数が違う場合', () => {
    const t = [f('a', OID.INT4)];
    const r = judge(rs(t, [[1], [2]]), rs(t, [[1]]), true);
    expect(r).toEqual({ ok: false, reason: 'row-count', expected: 2, actual: 1 });
    expect(describeJudgeResult(r, true)).toContain('行の数が違います');
  });

  it('ordered: 最初に違う行と列を報告する', () => {
    const t = [f('a', OID.INT4), f('b', 25)];
    const e = rs(t, [[1, 'x'], [2, 'y'], [3, 'z']]);
    const a = rs(t, [[1, 'x'], [2, 'Y'], [4, 'z']]);
    const r = judge(e, a, true);
    expect(r).toEqual({ ok: false, reason: 'row-mismatch', rowIndex: 1, columnIndex: 1, orderOnly: false });
    expect(describeJudgeResult(r, true)).toContain('2 行目が違います');
  });

  it('ordered: 並び順だけ違う場合はそれを伝える', () => {
    const t = [f('a', OID.INT4)];
    const r = judge(rs(t, [[1], [2], [3]]), rs(t, [[1], [3], [2]]), true);
    expect(r).toMatchObject({ ok: false, reason: 'row-mismatch', rowIndex: 1, orderOnly: true });
    expect(describeJudgeResult(r, true)).toContain('並び順が違います');
  });

  it('unordered: 順序が違っても一致する', () => {
    const t = [f('a', OID.INT4), f('b', 25)];
    const e = rs(t, [[1, 'x'], [2, null], [3, 'z']]);
    const a = rs(t, [[3, 'z'], [1, 'x'], [2, null]]);
    expect(judge(e, a, false)).toEqual({ ok: true });
    expect(judge(e, a, true).ok).toBe(false);
  });

  it('unordered: ソート後の先頭行（index 0）が違う場合も不正解になる', () => {
    // 回帰テスト: 差分の位置 0 を falsy とみなして正解にしてしまうバグがあった
    const e = rs([f('id', OID.INT4), f('cnt', OID.INT8)], [[1, '2'], [2, '0']]);
    const a = rs([f('id', OID.INT4), f('cnt', OID.INT4)], [[1, 0], [2, 0]]);
    const r = judge(e, a, false);
    expect(r).toEqual({ ok: false, reason: 'rows-differ', missingCount: 1, extraCount: 1 });
  });

  it('unordered: 重複行の個数も区別する', () => {
    const t = [f('a', OID.INT4)];
    const r = judge(rs(t, [[1], [1], [2]]), rs(t, [[1], [2], [2]]), false);
    expect(r).toEqual({ ok: false, reason: 'rows-differ', missingCount: 1, extraCount: 1 });
    expect(describeJudgeResult(r, false)).toContain('足りません');
  });

  it('unordered: 数値の型が混在してもソート後に比較できる', () => {
    const e = rs([f('a', OID.INT4)], [[2], [10], [1]]);
    const a = rs([f('a', OID.NUMERIC)], [['10.0'], ['1.00'], ['2']]);
    expect(judge(e, a, false).ok).toBe(true);
  });

  it('日付は Date でも文字列でも同じ値として比較する', () => {
    const e = rs([f('d', OID.DATE)], [['2025-03-01']]);
    expect(judge(e, rs([f('d', OID.DATE)], [[new Date('2025-03-01T00:00:00Z')]]), true).ok).toBe(true);
    expect(judge(e, rs([f('d', OID.DATE)], [['2025-03-02']]), true).ok).toBe(false);
    // timestamp と date は別物（時刻部分が違う）
    const ts = rs([f('d', OID.TIMESTAMP)], [['2025-03-01 00:00:00']]);
    expect(judge(ts, rs([f('d', OID.TIMESTAMP)], [['2025-03-01T00:00:00']]), true).ok).toBe(true);
  });

  it('真偽値の比較', () => {
    const e = rs([f('b', OID.BOOL)], [[true], [false]]);
    expect(judge(e, rs([f('b', OID.BOOL)], [['t'], ['f']]), true).ok).toBe(true);
    expect(judge(e, rs([f('b', OID.BOOL)], [[false], [true]]), true).ok).toBe(false);
  });

  it('空の結果どうしは一致する', () => {
    const t = [f('a', OID.INT4)];
    expect(judge(rs(t, []), rs(t, []), true).ok).toBe(true);
  });
});

describe('describeJudgeResult', () => {
  it('正解', () => {
    expect(describeJudgeResult({ ok: true }, true)).toBe('正解です！');
  });
});

describe('computeDiff', () => {
  const f = (oid: number) => ({ name: 'c', dataTypeID: oid });
  const rs = (rows: unknown[][]) => ({ fields: [f(23), f(25)], rows });
  it('順序なしの不一致は、相手に対応のない行を強調する', async () => {
    const { computeDiff } = await import('../src/lib/judge/diff');
    const expected = rs([[1, 'a'], [2, 'b'], [3, 'c']]);
    const actual = rs([[3, 'c'], [1, 'a'], [9, 'z']]);
    const d = computeDiff(expected, actual, { ok: false, reason: 'rows-differ', missingCount: 1, extraCount: 1 });
    expect([...d.expected.rows]).toEqual([1]);
    expect([...d.actual.rows]).toEqual([2]);
  });
  it('N 行目の不一致は行とセルを強調する', async () => {
    const { computeDiff } = await import('../src/lib/judge/diff');
    const d = computeDiff(rs([[1, 'a']]), rs([[1, 'b']]), {
      ok: false,
      reason: 'row-mismatch',
      rowIndex: 0,
      columnIndex: 1,
      orderOnly: false,
    });
    expect(d.actual.cell).toEqual({ row: 0, col: 1 });
  });
  it('列数の違い・正解では何も強調しない', async () => {
    const { computeDiff } = await import('../src/lib/judge/diff');
    const d = computeDiff(rs([]), rs([]), { ok: false, reason: 'column-count', expected: 1, actual: 2 });
    expect(d.actual.rows.size).toBe(0);
  });
});
