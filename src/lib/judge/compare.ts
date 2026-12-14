import { compareRows, normalizeValue, valuesEqual } from './normalize';
import type { JudgeResult, NormalizedValue, ResultSet } from './types';

function normalizeRows(result: ResultSet): NormalizedValue[][] {
  return result.rows.map((row) =>
    result.fields.map((f, i) => normalizeValue(row[i], f.dataTypeID)),
  );
}

function rowsEqual(a: NormalizedValue[], b: NormalizedValue[]): boolean {
  return a.length === b.length && a.every((v, i) => valuesEqual(v, b[i]));
}

/**
 * 期待結果と実行結果を比較する。列の数 → 列名（完全一致） → 行の順に確かめる。
 * ordered が false のときは、両方の行を正規化値でソートしてから比較する。
 * 副作用なし。ブラウザと Node の両方で動く。
 */
export function judge(expected: ResultSet, actual: ResultSet, ordered: boolean): JudgeResult {
  if (expected.fields.length !== actual.fields.length) {
    return {
      ok: false,
      reason: 'column-count',
      expected: expected.fields.length,
      actual: actual.fields.length,
    };
  }

  const nameIndex = expected.fields.findIndex((f, i) => f.name !== actual.fields[i].name);
  if (nameIndex >= 0) {
    return {
      ok: false,
      reason: 'column-name',
      columnIndex: nameIndex,
      expected: expected.fields[nameIndex].name,
      actual: actual.fields[nameIndex].name,
    };
  }

  // 各結果は自身の型 OID で正規化する（int と numeric のように数値型どうしなら比較できる）
  const expectedRows = normalizeRows(expected);
  const actualRows = normalizeRows(actual);

  if (expectedRows.length !== actualRows.length) {
    return {
      ok: false,
      reason: 'row-count',
      expected: expectedRows.length,
      actual: actualRows.length,
    };
  }

  const sortedExpected = [...expectedRows].sort(compareRows);
  const sortedActual = [...actualRows].sort(compareRows);

  if (!ordered) {
    // 先頭行（index 0）で食い違う場合もあるので、null との厳密比較で判定する
    if (findSortedDifference(sortedExpected, sortedActual) === null) return { ok: true };
    return { ok: false, reason: 'rows-differ', ...multisetDiff(sortedExpected, sortedActual) };
  }

  for (let i = 0; i < expectedRows.length; i++) {
    if (!rowsEqual(expectedRows[i], actualRows[i])) {
      const columnIndex = expectedRows[i].findIndex((v, c) => !valuesEqual(v, actualRows[i][c]));
      return {
        ok: false,
        reason: 'row-mismatch',
        rowIndex: i,
        columnIndex,
        orderOnly: findSortedDifference(sortedExpected, sortedActual) === null,
      };
    }
  }
  return { ok: true };
}

function findSortedDifference(a: NormalizedValue[][], b: NormalizedValue[][]): number | null {
  for (let i = 0; i < a.length; i++) {
    if (!rowsEqual(a[i], b[i])) return i;
  }
  return null;
}

/** ソート済みの 2 つの行集合から、片方にしかない行の数を数える（マージ走査） */
function multisetDiff(
  a: NormalizedValue[][],
  b: NormalizedValue[][],
): { missingCount: number; extraCount: number } {
  let i = 0;
  let j = 0;
  let missingCount = 0;
  let extraCount = 0;
  while (i < a.length && j < b.length) {
    if (rowsEqual(a[i], b[j])) {
      i++;
      j++;
    } else if (compareRows(a[i], b[j]) < 0) {
      missingCount++;
      i++;
    } else {
      extraCount++;
      j++;
    }
  }
  missingCount += a.length - i;
  extraCount += b.length - j;
  return { missingCount, extraCount };
}
