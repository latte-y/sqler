import type { PGlite } from '@electric-sql/pglite';
import type { ResultSet } from '../judge/types';

/**
 * 実行結果で日付・時刻をそのままの文字列で受け取るためのパーサ。
 * PGlite 既定のパーサは Date に変換するが、タイムゾーンの解釈が環境依存になるため使わない。
 * 型ごとの正規化は judge 側が OID を見て行う。
 */
const passthrough = (v: string) => v;
export const RAW_PARSERS = {
  20: passthrough, // int8（桁あふれ時の bigint を避ける）
  1082: passthrough, // date
  1114: passthrough, // timestamp
  1184: passthrough, // timestamptz
};

export type ExecOutcome =
  | { ok: true; result: ResultSet | null }
  | { ok: false; error: { message: string; position?: number } };

/** postMessage / JSON に載せられる値にする（bigint → 文字列） */
function toTransferable(v: unknown): unknown {
  if (typeof v === 'bigint') return v.toString();
  if (v instanceof Date) return v.toISOString();
  return v;
}

/**
 * SQL を exec で実行し、列を持つ最後の結果セットを返す。
 * 結果セットがなければ result: null。
 * Worker・ビルド・検証スクリプトで共有する。
 */
export async function executeSql(db: PGlite, sql: string): Promise<ExecOutcome> {
  try {
    const results = await db.exec(sql, { rowMode: 'array', parsers: RAW_PARSERS });
    for (let i = results.length - 1; i >= 0; i--) {
      const r = results[i];
      if (r.fields.length > 0) {
        return {
          ok: true,
          result: {
            fields: r.fields.map((f) => ({ name: f.name, dataTypeID: f.dataTypeID })),
            rows: (r.rows as unknown[][]).map((row) => row.map(toTransferable)),
          },
        };
      }
    }
    return { ok: true, result: null };
  } catch (e) {
    const err = e as { message?: string; position?: string | number };
    const position = err.position === undefined ? undefined : Number(err.position);
    return {
      ok: false,
      error: {
        message: err.message ?? String(e),
        position: Number.isFinite(position) ? position : undefined,
      },
    };
  }
}
