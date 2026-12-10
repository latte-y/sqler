export interface MysqlHint {
  id: string;
  /** 検出した書き方（画面表示用） */
  found: string;
  message: string;
}

interface Rule {
  id: string;
  pattern: RegExp;
  found: string;
  message: string;
}

const RULES: Rule[] = [
  {
    id: 'backtick',
    pattern: /`/,
    found: 'バッククォート ` ',
    message:
      '識別子をバッククォート（`）で囲むのは MySQL の書き方です。PostgreSQL ではそのまま書くか、ダブルクォート（"）で囲みます。',
  },
  {
    id: 'limit-offset-comma',
    pattern: /\blimit\s+\d+\s*,\s*\d+/i,
    found: 'LIMIT a, b',
    message:
      '`LIMIT a, b` は MySQL の書き方です。PostgreSQL では `LIMIT b OFFSET a` と書きます。',
  },
  {
    id: 'ifnull',
    pattern: /\bifnull\s*\(/i,
    found: 'IFNULL(',
    message: '`IFNULL` は MySQL の関数です。PostgreSQL では `COALESCE(列, 代わりの値)` を使います。',
  },
  {
    id: 'if',
    pattern: /\bif\s*\(/i,
    found: 'IF(',
    message:
      '`IF(条件, 真, 偽)` は MySQL の関数です。PostgreSQL では `CASE WHEN 条件 THEN 真 ELSE 偽 END` と書きます。',
  },
  {
    id: 'date-format',
    pattern: /\bdate_format\s*\(/i,
    found: 'DATE_FORMAT(',
    message:
      '`DATE_FORMAT` は MySQL の関数です。PostgreSQL では `TO_CHAR(日付, \'YYYY-MM\')` のように書式文字列を使います（年月だけなら `DATE_TRUNC(\'month\', 日付)` も便利です）。',
  },
  {
    id: 'group-concat',
    pattern: /\bgroup_concat\s*\(/i,
    found: 'GROUP_CONCAT(',
    message:
      '`GROUP_CONCAT` は MySQL の関数です。PostgreSQL では `STRING_AGG(列, \',\' ORDER BY 列)` を使います。',
  },
  {
    id: 'datediff',
    pattern: /\bdatediff\s*\(/i,
    found: 'DATEDIFF(',
    message:
      '`DATEDIFF` は MySQL の関数です。PostgreSQL では日付どうしを引き算します（`日付1 - 日付2` で日数の整数になります）。',
  },
  {
    id: 'curdate',
    pattern: /\bcurdate\s*\(\s*\)/i,
    found: 'CURDATE()',
    message: '`CURDATE()` は MySQL の関数です。PostgreSQL では `CURRENT_DATE` を使います（括弧は不要です）。',
  },
];

/** コメントと文字列リテラルを空白に置き換える（リテラル中の語を誤検出しないため）。バッククォートは残す。 */
export function stripLiteralsAndComments(sql: string): string {
  return sql
    .replace(/--[^\n]*/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/'(?:[^']|'')*'/g, "''");
}

/** SQL から MySQL 特有の書き方を検出し、日本語のヒントを返す。純粋関数。 */
export function detectMysqlHints(sql: string): MysqlHint[] {
  const cleaned = stripLiteralsAndComments(sql);
  return RULES.filter((r) => r.pattern.test(cleaned)).map(({ id, found, message }) => ({
    id,
    found,
    message,
  }));
}
