---
title: 注文状態の表記ゆれ
course: quality
order: 12
difficulty: medium
dataset: staging
ordered: true
tags: [LOWER, TRIM, ウィンドウ関数, GROUP BY, データ品質]
statement: |
  実務では、集計の前に「同じ意味なのに綴りが違う値」を見つけて、正しい綴りにそろえる（名寄せ・正規化する）作業があります。取り込んだ注文データ `stg_orders` の `status` について、表記ゆれのある値を一覧にしてください。

  - 正規化とは、前後の空白を取り除き（`TRIM`）、小文字にそろえること（`LOWER`）。`status` が NULL の行は対象外
  - 正規化したあとの値が同じで、正規化する前の値が 2 種類以上ある場合を「表記ゆれ」とする。表記ゆれのある値だけを出力する（ゆれがなく 1 種類だけの値は出さない）
  - 出力する列は `normalized_status`（正規化後の値）、`raw_status`（元の値そのまま）、`row_count`（元の値ごとの行数）の 3 列（この順）
  - 並び順は `normalized_status` の昇順、同じ場合は `raw_status` の昇順
answers:
  postgres: |
    WITH variants AS (
      SELECT
        LOWER(TRIM(status)) AS normalized_status,
        status AS raw_status,
        COUNT(*) AS row_count
      FROM stg_orders
      WHERE status IS NOT NULL
      GROUP BY LOWER(TRIM(status)), status
    ),
    counted AS (
      SELECT
        normalized_status,
        raw_status,
        row_count,
        COUNT(*) OVER (PARTITION BY normalized_status) AS variant_count
      FROM variants
    )
    SELECT normalized_status, raw_status, row_count
    FROM counted
    WHERE variant_count >= 2
    ORDER BY normalized_status, raw_status
wrongAnswers:
  - sql: |
      SELECT
        LOWER(TRIM(status)) AS normalized_status,
        status AS raw_status,
        COUNT(*) AS row_count
      FROM stg_orders
      WHERE status IS NOT NULL
      GROUP BY LOWER(TRIM(status)), status
      ORDER BY normalized_status, raw_status
    reason: '表記ゆれのない値（`cancelled` や `refunded` など、元の値が 1 種類だけのもの）まで出てしまう。正規化後の値ごとに、元の値が 2 種類以上あるものだけに絞る必要がある'
  - sql: |
      WITH variants AS (
        SELECT
          LOWER(status) AS normalized_status,
          status AS raw_status,
          COUNT(*) AS row_count
        FROM stg_orders
        WHERE status IS NOT NULL
        GROUP BY LOWER(status), status
      ),
      counted AS (
        SELECT
          normalized_status,
          raw_status,
          row_count,
          COUNT(*) OVER (PARTITION BY normalized_status) AS variant_count
        FROM variants
      )
      SELECT normalized_status, raw_status, row_count
      FROM counted
      WHERE variant_count >= 2
      ORDER BY normalized_status, raw_status
    reason: '`TRIM` を忘れているため、`''paid ''`（末尾に空白）が `''paid ''` という別の正規化後の値になり、`paid` のゆれとして同じグループに入らない'
hints:
  - 'まず `GROUP BY` で「正規化した値」と「元の値」の組ごとに行数を数えます。'
  - '正規化後の値ごとに元の値が何種類あるかは、集計結果に対して `COUNT(*) OVER (PARTITION BY ...)` で数えられます。ウィンドウ関数は `WHERE` に直接書けないので、CTE をもう 1 段重ねます。'
---

## 解説

### 考え方

`'paid'`・`'Paid'`・`'PAID'`・`'paid '` は人間には同じ値ですが、SQL では別の値です。そのまま `GROUP BY status` すると別々の行に分かれ、集計が割れてしまいます。まず、どんなゆれがあるかを一覧にして原因を調べます。

### 模範解答の説明

```sql
WITH variants AS (
  SELECT LOWER(TRIM(status)) AS normalized_status,
         status AS raw_status,
         COUNT(*) AS row_count
  FROM stg_orders
  WHERE status IS NOT NULL
  GROUP BY LOWER(TRIM(status)), status
,
counted AS (
  SELECT normalized_status, raw_status, row_count,
         COUNT(*) OVER (PARTITION BY normalized_status) AS variant_count
  FROM variants
)
SELECT normalized_status, raw_status, row_count
FROM counted
WHERE variant_count >= 2
ORDER BY normalized_status, raw_status
```

- `variants` は、「正規化後の値」と「元の値」の組ごとの行数です。この時点で 1 行が「元の値 1 種類」にあたります。
- `COUNT(*) OVER (PARTITION BY normalized_status)`（`variant_count`）は、同じ正規化後の値を持つ行（＝元の値の種類）の数です。2 以上なら表記ゆれです。
- ウィンドウ関数は `WHERE` の中では使えない（`WHERE` の後に評価される）ので、いったん CTE の列にしてから、外側の `WHERE` で絞っています。

サンプルデータでは `paid` に `'Paid'` と `'paid'` の 2 種類のゆれがあり、2 行が出ます。

### 実務での使いどころ

見つけたゆれは、取り込みのときに `LOWER(TRIM(status))` でそろえて直すか、送り元に修正を依頼します。この一覧は「何を正規化すれば直るか」を決める材料になります。

### よくある間違い

- **`TRIM` か `LOWER` の片方だけでそろえる**: 空白や大文字のゆれが残ります。
- **ゆれのない値も出してしまう**: 件数が増えて、本当に直すべき値が目立たなくなります。

### 方言メモ

MySQL の既定の照合順序は大文字小文字を区別しないため、`'Paid' = 'paid'` が真になり、`GROUP BY` でも同じ値としてまとまることがあります。ゆれの調査では、バイナリで比べる `BINARY` などを使います。
