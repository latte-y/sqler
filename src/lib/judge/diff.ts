import { normalizeValue, valuesEqual } from './normalize';
import type { JudgeResult, NormalizedValue, ResultSet } from './types';

/** 結果表で強調する場所 */
export interface DiffMarks {
  /** 強調する行（0 始まり） */
  rows: Set<number>;
  /** 値が違うセル（行・列とも 0 始まり） */
  cell: { row: number; col: number } | null;
}

export interface DiffView {
  expected: DiffMarks;
  actual: DiffMarks;
}

const none = (): DiffMarks => ({ rows: new Set(), cell: null });

function normalizeRows(r: ResultSet): NormalizedValue[][] {
  return r.rows.map((row) => row.map((v, c) => normalizeValue(v, r.fields[c]?.dataTypeID ?? 0)));
}

/** 順序を無視して行を突き合わせ、相手に対応する行がない行の番号を返す（表示用の近似。判定には使わない）。 */
function unmatchedRows(expected: NormalizedValue[][], actual: NormalizedValue[][]) {
  const used = new Set<number>();
  const actualUnmatched = new Set<number>();
  actual.forEach((row, i) => {
    const j = expected.findIndex(
      (e, k) => !used.has(k) && e.length === row.length && e.every((v, c) => valuesEqual(v, row[c])),
    );
    if (j >= 0) used.add(j);
    else actualUnmatched.add(i);
  });
  const expectedUnmatched = new Set<number>();
  expected.forEach((_, k) => {
    if (!used.has(k)) expectedUnmatched.add(k);
  });
  return { expectedUnmatched, actualUnmatched };
}

/** 不正解のときに、期待結果とあなたの結果のどこが違うかを求める。純粋関数。 */
export function computeDiff(expected: ResultSet, actual: ResultSet, verdict: JudgeResult): DiffView {
  const view: DiffView = { expected: none(), actual: none() };
  if (verdict.ok || verdict.reason === 'column-count' || verdict.reason === 'column-name') return view;
  if (verdict.reason === 'row-mismatch') {
    view.expected.rows.add(verdict.rowIndex);
    view.actual.rows.add(verdict.rowIndex);
    if (!verdict.orderOnly) {
      view.expected.cell = { row: verdict.rowIndex, col: verdict.columnIndex };
      view.actual.cell = { row: verdict.rowIndex, col: verdict.columnIndex };
    }
    return view;
  }
  const { expectedUnmatched, actualUnmatched } = unmatchedRows(normalizeRows(expected), normalizeRows(actual));
  view.expected.rows = expectedUnmatched;
  view.actual.rows = actualUnmatched;
  return view;
}
