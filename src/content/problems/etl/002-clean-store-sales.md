---
title: 型をそろえて取り込む
course: etl
order: 2
difficulty: medium
dataset: warehouse
ordered: true
tags: [正規表現, CAST, CASE, TRIM, CREATE TABLE AS, ETL]
statement: |
  店舗から届いた売上の CSV を、そのまま読み込んだ `raw_store_sales`（すべて文字列）を、型をそろえた新しいテーブル `clean_store_sales` にしてください。変換できない行は入れません。

  - テーブル名は `clean_store_sales`
  - 列は `line_no`（`INTEGER`）、`sale_date`（`DATE`）、`store_code`（`TEXT`）、`amount`（`INTEGER`）の 4 列（この順）
  - `sale_date`: 前後の半角スペースを取り除く。形式は `YYYY-MM-DD` か `YYYY/MM/DD`（月・日は 2 桁。区切りは `-` か `/` のどちらかにそろっている必要があり、`2025-09/26` のように混ざった形は不正。`2025-9-26` や `20250926` は不正）。`2025-02-30` のような存在しない日付、日付でない文字列、空文字、NULL も不正
  - `store_code`: 前後の半角スペースを取り除き、大文字にそろえる（`' s01 '` → `'S01'`）。取り除いたあとに空になるもの、NULL は不正
  - `amount`: 前後の半角スペースを取り除き、`¥` とカンマ `,` を取り除く（`'¥1,200'` → `1200`。空白を先に取り除くので、`¥` のあとに空白が残る `'¥ 1,200'` は不正）。残りが半角数字だけのものが正しい金額。負の値、小数、数字以外を含むもの、空文字、NULL は不正（`0` は正しい）
  - 日付・店舗コード・金額のどれか 1 つでも不正な行は、`clean_store_sales` に入れない
answers:
  postgres: |
    CREATE TABLE clean_store_sales AS
    WITH cleaned AS (
      SELECT
        line_no,
        CASE WHEN TRIM(sale_date) ~ '^[0-9]{4}/[0-9]{2}/[0-9]{2}$' THEN REPLACE(TRIM(sale_date), '/', '-') ELSE TRIM(sale_date) END AS d,
        UPPER(TRIM(store_code)) AS store_code,
        REPLACE(REPLACE(TRIM(amount), '¥', ''), ',', '') AS a
      FROM raw_store_sales
    ),
    parsed AS (
      SELECT
        line_no,
        store_code,
        a,
        CASE
          WHEN d ~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' THEN
            CASE
              WHEN (LEFT(d, 7) || '-01')::date + (RIGHT(d, 2)::int - 1)
                   < (LEFT(d, 7) || '-01')::date + INTERVAL '1 month'
              THEN d::date
            END
        END AS sale_date
      FROM cleaned
    )
    SELECT line_no, sale_date, store_code, a::integer AS amount
    FROM parsed
    WHERE sale_date IS NOT NULL
      AND store_code <> ''
      AND a ~ '^[0-9]+$'
check: |
  SELECT
    line_no,
    sale_date::text AS sale_date,
    store_code,
    amount,
    pg_typeof(sale_date)::text AS sale_date_type,
    pg_typeof(amount)::text AS amount_type
  FROM clean_store_sales
  ORDER BY line_no
wrongAnswers:
  - sql: |
      CREATE TABLE clean_store_sales AS
      WITH cleaned AS (
        SELECT
          line_no,
          REPLACE(TRIM(sale_date), '/', '-') AS d,
          UPPER(TRIM(store_code)) AS store_code,
          REPLACE(REPLACE(TRIM(amount), '¥', ''), ',', '') AS a
        FROM raw_store_sales
      ),
      parsed AS (
        SELECT
          line_no,
          store_code,
          a,
          CASE
            WHEN d ~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' THEN
              CASE
                WHEN (LEFT(d, 7) || '-01')::date + (RIGHT(d, 2)::int - 1)
                     < (LEFT(d, 7) || '-01')::date + INTERVAL '1 month'
                THEN d::date
              END
          END AS sale_date
        FROM cleaned
      )
      SELECT line_no, sale_date, store_code, a::integer AS amount
      FROM parsed
      WHERE sale_date IS NOT NULL
        AND store_code <> ''
        AND a ~ '^[0-9]+$'
    reason: '`/` をすべて `-` に置き換えてから判定しているので、`2025-09/26` のように区切りが混ざった日付も正しい日付として通ってしまう。`YYYY/MM/DD` の形のものだけを置き換える'
  - sql: |
      CREATE TABLE clean_store_sales AS
      SELECT
        line_no,
        REPLACE(TRIM(sale_date), '/', '-')::date AS sale_date,
        UPPER(TRIM(store_code)) AS store_code,
        REPLACE(REPLACE(TRIM(amount), '¥', ''), ',', '')::integer AS amount
      FROM raw_store_sales
    reason: '不正な値を除かずに、そのまま `::date` と `::integer` に変換している。`2025-02-30` や `不明`、`abc` のような値でエラーになり、テーブルが作れない。変換の前に、形を確かめて不正な行を外す'
  - sql: |
      CREATE TABLE clean_store_sales AS
      WITH cleaned AS (
        SELECT
          line_no,
          CASE WHEN TRIM(sale_date) ~ '^[0-9]{4}/[0-9]{2}/[0-9]{2}$' THEN REPLACE(TRIM(sale_date), '/', '-') ELSE TRIM(sale_date) END AS d,
          TRIM(store_code) AS store_code,
          REPLACE(REPLACE(TRIM(amount), '¥', ''), ',', '') AS a
        FROM raw_store_sales
      ),
      parsed AS (
        SELECT
          line_no,
          store_code,
          a,
          CASE
            WHEN d ~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' THEN
              CASE
                WHEN (LEFT(d, 7) || '-01')::date + (RIGHT(d, 2)::int - 1)
                     < (LEFT(d, 7) || '-01')::date + INTERVAL '1 month'
                THEN d::date
              END
          END AS sale_date
        FROM cleaned
      )
      SELECT line_no, sale_date, store_code, a::integer AS amount
      FROM parsed
      WHERE sale_date IS NOT NULL
        AND store_code <> ''
        AND a ~ '^[0-9]+$'
    reason: '店舗コードを大文字にそろえていない。`s01` と `S01` が別の店舗として扱われ、店舗別に集計したときに同じ店が 2 つに割れる'
  - sql: |
      CREATE TABLE clean_store_sales AS
      WITH cleaned AS (
        SELECT
          line_no,
          CASE WHEN TRIM(sale_date) ~ '^[0-9]{4}/[0-9]{2}/[0-9]{2}$' THEN REPLACE(TRIM(sale_date), '/', '-') ELSE TRIM(sale_date) END AS d,
          UPPER(TRIM(store_code)) AS store_code,
          REPLACE(REPLACE(TRIM(amount), '¥', ''), ',', '') AS a
        FROM raw_store_sales
      ),
      parsed AS (
        SELECT
          line_no,
          store_code,
          a,
          CASE
            WHEN d ~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' THEN
              CASE
                WHEN (LEFT(d, 7) || '-01')::date + (RIGHT(d, 2)::int - 1)
                     < (LEFT(d, 7) || '-01')::date + INTERVAL '1 month'
                THEN d::date
              END
          END AS sale_date
        FROM cleaned
      )
      SELECT line_no, sale_date, store_code, a::integer AS amount
      FROM parsed
      WHERE sale_date IS NOT NULL
        AND store_code <> ''
        AND a ~ '^-?[0-9]+$'
    reason: '金額の形を確かめる正規表現が `-?` で負の値を通している。負の売上は不正な行として外す約束なので、数字だけ（`^[0-9]+$`）を通す'
hints:
  - '`::date` や `::integer` は、変換できない値があるとクエリ全体がエラーになります。先に正規表現（`~`）で形を確かめ、変換するのは形が正しい行だけにします。'
  - '`2025-02-30` は形だけ見ると正しい日付に見えます。その月の 1 日に「日 - 1」日を足して、翌月に入らないかで存在する日付かどうかを確かめられます（`CASE` を入れ子にすると、確かめてから変換する順序が保証されます）。'
---

## 解説

### 考え方

CSV をそのまま読み込んだ表は、すべて文字列で、書式の揺れや不正な値が混ざっています。取り込みでは、「整えられるものは整え、整えられないものは入れない」を 1 つずつ規則にして、型をそろえた表に移します。ここで型をそろえておけば、あとの集計では日付や数値として扱えます。

### 模範解答の説明

```sql
CREATE TABLE clean_store_sales AS
WITH cleaned AS (
  SELECT
    line_no,
    CASE WHEN TRIM(sale_date) ~ '^[0-9]{4}/[0-9]{2}/[0-9]{2}$' THEN REPLACE(TRIM(sale_date), '/', '-') ELSE TRIM(sale_date) END AS d,
    UPPER(TRIM(store_code)) AS store_code,
    REPLACE(REPLACE(TRIM(amount), '¥', ''), ',', '') AS a
  FROM raw_store_sales
),
parsed AS (
  SELECT line_no, store_code, a,
    CASE
      WHEN d ~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' THEN
        CASE
          WHEN (LEFT(d, 7) || '-01')::date + (RIGHT(d, 2)::int - 1)
               < (LEFT(d, 7) || '-01')::date + INTERVAL '1 month'
          THEN d::date
        END
    END AS sale_date
  FROM cleaned
)
SELECT line_no, sale_date, store_code, a::integer AS amount
FROM parsed
WHERE sale_date IS NOT NULL AND store_code <> '' AND a ~ '^[0-9]+$'
```

- `cleaned` で空白の除去、`YYYY/MM/DD` の形のものだけ `/` を `-` に統一（区切りが混ざったものはそのまま残り、次の正規表現で不正になる）、大文字化、`¥` とカンマの除去をします。`NULL` は `TRIM` や `REPLACE` を通っても `NULL` のままです。
- `parsed` では、先に正規表現（`~`）で `YYYY-MM-DD` の形かどうかを確かめます。`NULL` のときは条件が真にならないので、`CASE` は `NULL` を返します。
- `2025-02-30` は形だけなら正しく見えます。そこで、その月の 1 日に「日 - 1」日を足し、翌月 1 日より前に収まるかで、存在する日付かどうかを確かめます。2 月 30 日なら 3 月 1 日になって翌月に入るので、不正です。
- `CASE` を入れ子にしているのは、「形を確かめてから変換する」順序を保証するためです。`WHERE` や `AND` で並べただけだと、確かめる前に変換が走ってエラーになることがあります。
- 最後の `WHERE` で、日付・店舗コード・金額のどれかが不正な行を外し、`a::integer` で整数にします。
- サンプルデータでは、27 行のうち 15 行が入ります。外れる 12 行は、日付が不正な行が 6 行、金額が不正な行が 4 行、店舗コードが不正な行が 2 行です。

### 実務での使いどころと注意点

- 変換できない行は、黙って捨てずに、別の表に退避して件数を記録するのが普通です。この問題は変換の書き方に集中するため、入れない行は捨てています。
- 採点では、列の型も確かめています。`sale_date` は `date`、`amount` は `integer` になっている必要があります。

### よくある間違い

- **変換してから不正な行を探す**: `::date` や `::integer` は、1 行でも変換できない値があるとクエリ全体がエラーになります。形を確かめるのが先です。
- **正規表現だけで日付を確かめる**: `2025-02-30` や `2025-04-31` のような存在しない日付が通ります。
- **店舗コードの大文字化を忘れる**: `s01` と `S01` が別の店になります。
- **`-?` を付けて負の値を通す**: 売上が負になる行は不正として外す約束です。

### 方言メモ

PostgreSQL の `::date`、`::integer` は、MySQL では `CAST(x AS DATE)`、`CAST(x AS SIGNED)` と書きます。正規表現は MySQL では `~` ではなく `REGEXP` で、`TRIM`、`UPPER`、`REPLACE`、`LEFT`、`RIGHT` は同じように使えます。不正な値を変換したときにエラーになるか、NULL や警告で済むかは、設定（SQL モード）によって変わります。

