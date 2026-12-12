import type { TipExample } from '../../data/tips';
import { runAnswer } from './pglite';

export const TIP_PREVIEW_ROWS = 8;

export type TipExampleOutput =
  | { kind: 'rows'; fields: { name: string; numeric: boolean }[]; rows: unknown[][]; total: number }
  | { kind: 'error'; message: string };

// 整数・小数の型（右寄せにする列）
const NUMERIC_OIDS = new Set([20, 21, 23, 700, 701, 1700]);

// 共有インスタンスはトランザクションで囲んで使うので、同時に走らせると、エラーになる例の
// トランザクションに別の例が巻き込まれる。1 つずつ順に実行する（globalThis に置く理由は pglite.ts と同じ）
const G = globalThis as unknown as { __sqlerTipQueue?: Promise<unknown> };

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const next = (G.__sqlerTipQueue ?? Promise.resolve()).then(task, task);
  G.__sqlerTipQueue = next.catch(() => {});
  return next;
}

/**
 * Tips の例をサンプルデータで実行する（ビルド時）。
 * 本文の主張（エラーになる・何行になる）と結果がずれたら、ビルドを止める。
 */
export async function runTipExample(slug: string, ex: TipExample): Promise<TipExampleOutput> {
  const where = `Tips「${slug}」の例:\n${ex.sql}`;
  const r = await enqueue(() => runAnswer(ex.dataset ?? 'ec', ex.sql));
  if (!r.ok) {
    if (!ex.error) throw new Error(`${where}\nがエラーになりました: ${r.error.message}`);
    return { kind: 'error', message: r.error.message };
  }
  if (ex.error) throw new Error(`${where}\nはエラーになるはずですが、実行できました`);
  if (!r.result) throw new Error(`${where}\nが結果を返しませんでした`);
  const total = r.result.rows.length;
  if (ex.rows !== undefined && ex.rows !== total) {
    throw new Error(`${where}\nの結果は ${ex.rows} 行のはずが ${total} 行でした（本文と合わせてください）`);
  }
  return {
    kind: 'rows',
    fields: r.result.fields.map((f) => ({ name: f.name, numeric: NUMERIC_OIDS.has(f.dataTypeID) })),
    rows: r.result.rows.slice(0, TIP_PREVIEW_ROWS),
    total,
  };
}
