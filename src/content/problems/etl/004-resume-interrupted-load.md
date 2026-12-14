---
title: 途中で止まった取り込みをやり直す
course: etl
order: 4
difficulty: medium
dataset: warehouse
ordered: true
tags: [ON CONFLICT DO NOTHING, 冪等性, 正規表現, INSERT SELECT, ETL]
statement: |
  `raw_store_sales`（店舗の売上 CSV をそのまま読み込んだ、すべて文字列のテーブル）を `dw_store_sales` に取り込む処理が、前回は途中で止まりました。`dw_store_sales` には、正しい行のうち行番号の小さいほうの一部だけが入っています。残りを入れて、取り込みを完了させてください。

  - 取り込むのは、次の規則ですべて正しい行だけ。`dw_store_sales` の列は `line_no`、`sale_date`（`DATE`）、`store_code`、`amount`（`INTEGER`）
  - `sale_date`: 前後の半角スペースを取り除く。形式は `YYYY-MM-DD` か `YYYY/MM/DD`（月・日は 2 桁。区切りは `-` か `/` のどちらかにそろっている必要があり、`2025-09/26` のように混ざった形は不正）。`2025-02-30` のような存在しない日付や、日付でない文字列、空文字、NULL は不正
  - `store_code`: 前後の半角スペースを取り除き、大文字にそろえる。取り除いたあとに空になるもの、NULL は不正
  - `amount`: 前後の半角スペースを取り除き、`¥` とカンマ `,` を取り除く（空白を先に取り除く。`¥` のあとに空白が残る `'¥ 1,200'` は不正）。残りが半角数字だけのものが正しい金額。負の値、小数、数字以外を含むもの、空文字、NULL は不正（`0` は正しい）
  - すでに `dw_store_sales` に入っている行は、そのまま残す。同じ `line_no` の行を重複して入れたり、エラーにしたりしない（もう一度実行しても同じ結果になるようにする）
answers:
  postgres: |
    INSERT INTO dw_store_sales (line_no, sale_date, store_code, amount)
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
    SELECT line_no, sale_date, store_code, a::integer
    FROM parsed
    WHERE sale_date IS NOT NULL
      AND store_code <> ''
      AND a ~ '^[0-9]+$'
    ON CONFLICT (line_no) DO NOTHING
check: |
  SELECT line_no, sale_date, store_code, amount
  FROM dw_store_sales
  ORDER BY line_no
wrongAnswers:
  - sql: |
      INSERT INTO dw_store_sales (line_no, sale_date, store_code, amount)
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
      SELECT line_no, sale_date, store_code, a::integer
      FROM parsed
      WHERE sale_date IS NOT NULL
        AND store_code <> ''
        AND a ~ '^[0-9]+$'
    reason: '`ON CONFLICT` がないので、前回すでに入っている行をもう一度入れようとして主キー違反（`line_no` の重複）でエラーになる。途中で止まったあとにやり直す処理は、入っている行を飛ばせる書き方にする'
  - sql: |
      INSERT INTO dw_store_sales (line_no, sale_date, store_code, amount)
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
      SELECT line_no, sale_date, store_code, a::integer
      FROM parsed
      WHERE sale_date IS NOT NULL
        AND store_code <> ''
        AND a ~ '^[0-9]+$'
      ON CONFLICT (line_no) DO NOTHING
    reason: '店舗コードを大文字にそろえていない。`s01` のような小文字の行が、すでに入っている `S01` の行と別の店舗として入ってしまう'
  - sql: |
      INSERT INTO dw_store_sales (line_no, sale_date, store_code, amount)
      WITH cleaned AS (
        SELECT
          line_no,
          CASE WHEN TRIM(sale_date) ~ '^[0-9]{4}/[0-9]{2}/[0-9]{2}$' THEN REPLACE(TRIM(sale_date), '/', '-') ELSE TRIM(sale_date) END AS d,
          UPPER(TRIM(store_code)) AS store_code,
          REPLACE(TRIM(amount), ',', '') AS a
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
      SELECT line_no, sale_date, store_code, a::integer
      FROM parsed
      WHERE sale_date IS NOT NULL
        AND store_code <> ''
        AND a ~ '^[0-9]+$'
      ON CONFLICT (line_no) DO NOTHING
    reason: '金額から `¥` を取り除いていない。`¥1,200` のような行は数字だけの形にならず、正しい行なのに取り込まれずに漏れる'
hints:
  - '正しい行だけに絞る部分は、前の問題（型をそろえて取り込む）と同じ考え方です。形を正規表現で確かめてから、`::date` や `::integer` で変換します。'
  - '入っている行を飛ばすには、`INSERT` の最後に `ON CONFLICT (line_no) DO NOTHING` を付けます。`WITH ... SELECT` を `INSERT INTO ... (列)` の直後に続けて書けます。'
---

## 解説

### 考え方

取り込みが途中で止まったとき、最初から全部やり直しても、入っている行を飛ばしながら続きだけをやり直しても、結果が同じになるように作っておくと安全です。このような性質を冪等性（べきとうせい）と呼びます。何回実行しても結果が変わらない処理は、失敗したらもう一度流せばよいので、運用が楽になります。

### 模範解答の説明

```sql
INSERT INTO dw_store_sales (line_no, sale_date, store_code, amount)
WITH cleaned AS (...),   -- 前の問題と同じ整形
parsed AS (...)          -- 前の問題と同じ日付の検証
SELECT line_no, sale_date, store_code, a::integer
FROM parsed
WHERE sale_date IS NOT NULL AND store_code <> '' AND a ~ '^[0-9]+$'
ON CONFLICT (line_no) DO NOTHING
```

- 整形と検証の部分は、前の問題（型をそろえて取り込む）と同じです。
- `ON CONFLICT (line_no) DO NOTHING` は、主キー `line_no` がすでにある行を、エラーにせず飛ばします。
- サンプルデータでは、正しい行は 15 行あり、`dw_store_sales` には行番号の小さい 6 行がすでに入っています。残りの 9 行が追加されて、15 行になります。もう一度実行しても、行は増えません。

### 実務での使いどころと注意点

- 主キー（または一意制約）が、重複を防ぐ土台です。主キーがない表では、`NOT EXISTS` で入っている行を除く書き方を使います。
- `DO NOTHING` は「入っている行は正しい」という前提のやり方です。元の行が修正されることがあるなら、`DO UPDATE` で上書きします（第 5 問）。

### よくある間違い

- **`ON CONFLICT` を付けない**: 入っている行を入れ直そうとして、主キー違反でエラーになります。
- **整形のルールを一部だけ適用する**: 店舗コードの大文字化や `¥` の除去を忘れると、正しい行が漏れたり、別の店舗として入ったりします。

### 方言メモ

MySQL では、`ON CONFLICT DO NOTHING` の代わりに `INSERT IGNORE INTO ...` を使います。ただし `IGNORE` は、主キーの重複以外のエラー（型が合わない値など）も警告に変えて飛ばすので、使い方に注意が必要です。正規表現（`~`）、`::date` のようなキャスト、`INTERVAL` の書き方も違い、前の問題の方言メモのとおりです。

