---
title: 不正な行をエラーテーブルに隔離する
course: etl
order: 11
difficulty: hard
dataset: warehouse
ordered: true
tags: [エラーテーブル, 隔離, 正規表現, INSERT SELECT, ETL]
statement: |
  実務の取り込みでは、不正な行が 1 行あっただけで全体を止めると、毎朝の処理が進みません。正しい行は取り込み先に入れ、不正な行は理由を付けて別のテーブルに隔離しておき、あとで送り元と確認します。

  `raw_store_sales`（店舗の売上 CSV をそのまま読み込んだ、すべて文字列のテーブル）を、次のとおりに振り分けてください。

  - 最初に、エラーテーブル `store_sales_errors` を作る。列は `line_no`（`INTEGER`、主キー）と `error_reason`（`TEXT`、`NOT NULL`）の 2 列
  - 正しい行は `dw_store_sales`（列は `line_no`、`sale_date`（`DATE`）、`store_code`、`amount`（`INTEGER`））に入れる。すでに入っている行はそのまま残し、重複して入れたり、エラーにしたりしない
  - 不正な行は `store_sales_errors` に 1 行ずつ入れる。`line_no` は元の行番号、`error_reason` は下の 3 つのどれか
  - 正しい行と不正な行の判定は、次の規則による
    - `sale_date`: 前後の半角スペースを取り除く。形式は `YYYY-MM-DD` か `YYYY/MM/DD`（月・日は 2 桁。区切りは `-` か `/` のどちらかにそろっている必要があり、`2025-09/26` のように混ざった形は不正）。`2025-02-30` のような存在しない日付や、日付でない文字列、空文字、NULL は不正
    - `store_code`: 前後の半角スペースを取り除き、大文字にそろえる。取り除いたあとに空になるもの、NULL は不正
    - `amount`: 前後の半角スペースを取り除き、`¥` とカンマ `,` を取り除く（空白を先に取り除く。`¥` のあとに空白が残る `'¥ 1,200'` は不正）。残りが半角数字だけのものが正しい金額。負の値、小数、数字以外を含むもの、空文字、NULL は不正（`0` は正しい）
  - 複数の項目が不正な行は、`sale_date`、`store_code`、`amount` の順に最初に当てはまったものだけを理由にする。`error_reason` は、日付が不正なら `'invalid_sale_date'`、店舗コードが不正なら `'invalid_store_code'`、金額が不正なら `'invalid_amount'`
answers:
  postgres: |
    CREATE TABLE store_sales_errors (
      line_no       INTEGER PRIMARY KEY,
      error_reason  TEXT NOT NULL
    );
    CREATE TEMP TABLE parsed AS
    SELECT
      line_no,
      CASE
        WHEN d ~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'
             AND (LEFT(d, 7) || '-01')::date + (RIGHT(d, 2)::int - 1)
                 < (LEFT(d, 7) || '-01')::date + INTERVAL '1 month'
        THEN d::date
      END AS sale_date,
      store_code,
      a
    FROM (
      SELECT
        line_no,
        CASE WHEN TRIM(sale_date) ~ '^[0-9]{4}/[0-9]{2}/[0-9]{2}$' THEN REPLACE(TRIM(sale_date), '/', '-') ELSE TRIM(sale_date) END AS d,
        UPPER(TRIM(store_code)) AS store_code,
        REPLACE(REPLACE(TRIM(amount), '¥', ''), ',', '') AS a
      FROM raw_store_sales
    ) AS cleaned;
    INSERT INTO dw_store_sales (line_no, sale_date, store_code, amount)
    SELECT line_no, sale_date, store_code, a::integer
    FROM parsed
    WHERE sale_date IS NOT NULL
      AND store_code <> ''
      AND a ~ '^[0-9]+$'
    ON CONFLICT (line_no) DO NOTHING;
    INSERT INTO store_sales_errors (line_no, error_reason)
    SELECT
      line_no,
      CASE
        WHEN sale_date IS NULL THEN 'invalid_sale_date'
        WHEN store_code IS NULL OR store_code = '' THEN 'invalid_store_code'
        ELSE 'invalid_amount'
      END
    FROM parsed
    WHERE sale_date IS NULL
       OR store_code IS NULL OR store_code = ''
       OR a IS NULL OR a !~ '^[0-9]+$';
check: |
  SELECT line_no, 'loaded' AS result, amount, NULL::text AS error_reason
  FROM dw_store_sales
  UNION ALL
  SELECT line_no, 'rejected', NULL, error_reason
  FROM store_sales_errors
  ORDER BY line_no
wrongAnswers:
  - sql: |
      CREATE TABLE store_sales_errors (
        line_no       INTEGER PRIMARY KEY,
        error_reason  TEXT NOT NULL
      );
      CREATE TEMP TABLE parsed AS
      SELECT
        line_no,
        CASE
          WHEN d ~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'
               AND (LEFT(d, 7) || '-01')::date + (RIGHT(d, 2)::int - 1)
                   < (LEFT(d, 7) || '-01')::date + INTERVAL '1 month'
          THEN d::date
        END AS sale_date,
        store_code,
        a
      FROM (
        SELECT
          line_no,
          CASE WHEN TRIM(sale_date) ~ '^[0-9]{4}/[0-9]{2}/[0-9]{2}$' THEN REPLACE(TRIM(sale_date), '/', '-') ELSE TRIM(sale_date) END AS d,
          UPPER(TRIM(store_code)) AS store_code,
          REPLACE(REPLACE(TRIM(amount), '¥', ''), ',', '') AS a
        FROM raw_store_sales
      ) AS cleaned;
      INSERT INTO dw_store_sales (line_no, sale_date, store_code, amount)
      SELECT line_no, sale_date, store_code, a::integer
      FROM parsed
      WHERE sale_date IS NOT NULL
        AND store_code <> ''
        AND a ~ '^[0-9]+$'
      ON CONFLICT (line_no) DO NOTHING;
      INSERT INTO store_sales_errors (line_no, error_reason)
      SELECT
        line_no,
        CASE
          WHEN sale_date IS NULL THEN 'invalid_sale_date'
          WHEN store_code IS NULL OR store_code = '' THEN 'invalid_store_code'
          ELSE 'invalid_amount'
        END
      FROM parsed
      WHERE NOT (
        sale_date IS NOT NULL
        AND store_code <> ''
        AND a ~ '^[0-9]+$'
      );
    reason: '`NOT (正しい行の条件)` で不正な行を選ぶと、日付・店舗コード・金額が NULL の行では条件が NULL になり、不正な行なのに選ばれずにエラーテーブルから漏れる。NULL は「真でも偽でもない」ので、不正な側の条件は `IS NULL` を含めて直接書くか、`COALESCE` で偽に寄せる'
  - sql: |
      CREATE TABLE store_sales_errors (
        line_no       INTEGER PRIMARY KEY,
        error_reason  TEXT NOT NULL
      );
      CREATE TEMP TABLE parsed AS
      SELECT
        line_no,
        CASE
          WHEN d ~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'
               AND (LEFT(d, 7) || '-01')::date + (RIGHT(d, 2)::int - 1)
                   < (LEFT(d, 7) || '-01')::date + INTERVAL '1 month'
          THEN d::date
        END AS sale_date,
        store_code,
        a
      FROM (
        SELECT
          line_no,
          CASE WHEN TRIM(sale_date) ~ '^[0-9]{4}/[0-9]{2}/[0-9]{2}$' THEN REPLACE(TRIM(sale_date), '/', '-') ELSE TRIM(sale_date) END AS d,
          UPPER(TRIM(store_code)) AS store_code,
          REPLACE(REPLACE(TRIM(amount), '¥', ''), ',', '') AS a
        FROM raw_store_sales
      ) AS cleaned;
      INSERT INTO dw_store_sales (line_no, sale_date, store_code, amount)
      SELECT line_no, sale_date, store_code, a::integer
      FROM parsed
      WHERE sale_date IS NOT NULL
        AND store_code <> ''
        AND a ~ '^[0-9]+$'
      ON CONFLICT (line_no) DO NOTHING;
      INSERT INTO store_sales_errors (line_no, error_reason)
      SELECT
        line_no,
        CASE
          WHEN sale_date IS NULL THEN 'invalid_sale_date'
          ELSE 'invalid_amount'
        END
      FROM parsed
      WHERE sale_date IS NULL
         OR a IS NULL OR a !~ '^[0-9]+$';
    reason: '不正な行の条件に店舗コードの検査が入っておらず、店舗コードが空の行が、取り込み先にも入らず、エラーテーブルにも入らずに消える。正しい行の判定と不正な行の判定は、同じ規則から作らないと食い違う'
  - sql: |
      CREATE TABLE store_sales_errors (
        line_no       INTEGER PRIMARY KEY,
        error_reason  TEXT NOT NULL
      );
      CREATE TEMP TABLE parsed AS
      SELECT
        line_no,
        CASE
          WHEN d ~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'
               AND (LEFT(d, 7) || '-01')::date + (RIGHT(d, 2)::int - 1)
                   < (LEFT(d, 7) || '-01')::date + INTERVAL '1 month'
          THEN d::date
        END AS sale_date,
        store_code,
        a
      FROM (
        SELECT
          line_no,
          CASE WHEN TRIM(sale_date) ~ '^[0-9]{4}/[0-9]{2}/[0-9]{2}$' THEN REPLACE(TRIM(sale_date), '/', '-') ELSE TRIM(sale_date) END AS d,
          UPPER(TRIM(store_code)) AS store_code,
          REPLACE(REPLACE(TRIM(amount), '¥', ''), ',', '') AS a
        FROM raw_store_sales
      ) AS cleaned;
      INSERT INTO store_sales_errors (line_no, error_reason)
      SELECT
        line_no,
        CASE
          WHEN sale_date IS NULL THEN 'invalid_sale_date'
          WHEN store_code IS NULL OR store_code = '' THEN 'invalid_store_code'
          ELSE 'invalid_amount'
        END
      FROM parsed
      WHERE sale_date IS NULL
         OR store_code IS NULL OR store_code = ''
         OR a IS NULL OR a !~ '^[0-9]+$';
    reason: '不正な行をエラーテーブルに入れていない。不正な行は捨てられ、あとで原因を確認できない（作ったはずの `store_sales_errors` が空のまま）'
hints:
  - '整形（空白の除去、大文字化、`¥` とカンマの除去）と日付の検証は、一時テーブル（`CREATE TEMP TABLE ... AS`）に 1 度だけ作り、正しい行の `INSERT` と不正な行の `INSERT` の両方から使うと、規則が 1 か所で済みます。'
  - '不正な行の条件は、正しい行の条件の否定です。NULL を含む比較は `NOT (...)` で漏れるので、`IS NULL` を使って直接書きます。理由は `CASE` で上から順に判定します。'
---

## 解説

### 考え方

不正な行を捨てるだけでは、「何が、なぜ入らなかったのか」がわかりません。かといって、1 行でもエラーになると全体が止まる書き方では、毎日の取り込みが続きません。そこで、正しい行は取り込み先へ、不正な行は理由付きでエラーテーブルへ振り分けます。エラーテーブルを見れば、送り元に何を直してもらうかがわかります。

### 模範解答の説明

```sql
CREATE TABLE store_sales_errors (line_no INTEGER PRIMARY KEY, error_reason TEXT NOT NULL);

CREATE TEMP TABLE parsed AS ...;   -- 整形と日付の検証を 1 回だけ行う

INSERT INTO dw_store_sales ... FROM parsed WHERE (正しい行) ON CONFLICT (line_no) DO NOTHING;
INSERT INTO store_sales_errors ... FROM parsed WHERE (不正な行);   -- error_reason は CASE で決める
```

- 整形と日付の検証を一時テーブル `parsed` にまとめると、2 つの `INSERT` が同じ判定を使います。規則を直すときに 1 か所で済み、「入らなかった行がエラーテーブルにも入っていない」という取りこぼしを防げます。
- 正しい行の `INSERT` は、前の取り込み（前回途中で止まった分）と同じく `ON CONFLICT DO NOTHING` で、すでに入っている行を飛ばします。
- 不正な行の条件は、`NOT (...)` ではなく `IS NULL` を含めて直接書いています。`NOT (NULL)` は NULL で、行が選ばれないからです。
- `CASE` は上から順に判定するので、最初に当てはまった項目だけが理由になります。

サンプルデータでは 27 行のうち、正しい行が 15 行（うち 6 行は取り込み済み）、不正な行が 12 行で、合わせて 27 行すべてがどちらかに入ります。

### よくある間違い

- **NULL の行がエラーテーブルから漏れる**: `NOT (条件)` は NULL のとき行を選びません。
- **正しい行と不正な行を別々の条件で書き、重なりや漏れが出る**: 1 つの判定から両方を作ると防げます。

### 方言メモ

MySQL では `ON CONFLICT DO NOTHING` の代わりに `INSERT IGNORE` を使います。一時テーブルは `CREATE TEMPORARY TABLE ... AS SELECT` で作れますが、正規表現（`~`、`!~`）は `REGEXP` / `NOT REGEXP` を使い、日付の変換と検証の書き方も違います。
