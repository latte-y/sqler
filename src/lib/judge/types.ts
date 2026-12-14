/** 実行結果の 1 列分の情報（PGlite の fields に相当） */
export interface ResultField {
  name: string;
  /** PostgreSQL の型 OID */
  dataTypeID: number;
}

/** 実行結果。rows は列順の配列（列名が重複しても潰れない）。 */
export interface ResultSet {
  fields: ResultField[];
  rows: unknown[][];
}

/** 正規化後のセル値 */
export type NormalizedValue = null | number | boolean | string;

export type JudgeResult =
  | { ok: true }
  | { ok: false; reason: 'column-count'; expected: number; actual: number }
  | {
      ok: false;
      reason: 'column-name';
      /** 0 始まりの列番号（最初に食い違った列） */
      columnIndex: number;
      expected: string;
      actual: string;
    }
  | { ok: false; reason: 'row-count'; expected: number; actual: number }
  | {
      ok: false;
      reason: 'row-mismatch';
      /** 0 始まりの行番号（ordered の問題のみ） */
      rowIndex: number;
      columnIndex: number;
      /** 行の中身は合っているが並び順だけが違う */
      orderOnly: boolean;
    }
  | {
      ok: false;
      reason: 'rows-differ';
      /** 期待結果にあるが結果にない行の数 */
      missingCount: number;
      /** 結果にあるが期待結果にない行の数 */
      extraCount: number;
    };
