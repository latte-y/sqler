/**
 * テーブルを作る・更新する問題の採点用。
 * 解答の SQL のあとに、確認用の SELECT（check）を続けて 1 回で実行する。
 * executeSql は「列を持つ最後の結果セット」を返すので、check の結果が採点の対象になる。
 * 解答が行コメント（--）で終わっていても check が消えないよう、改行を挟む。
 */
export function withCheck(sql: string, check?: string): string {
  if (!check) return sql;
  return `${sql}\n;\n${check}`;
}
