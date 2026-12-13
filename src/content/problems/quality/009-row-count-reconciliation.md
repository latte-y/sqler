---
title: 送信件数との突き合わせ
course: quality
order: 9
difficulty: medium
dataset: staging
ordered: true
tags: [UNION ALL, JOIN, CTE, データ品質]
statement: |
  送り元のシステムが報告した件数 `source_row_counts` と、実際に取り込んだ件数を、テーブルごとに突き合わせてください。

  - 対象は `source_row_counts` にある 3 つのテーブル（`stg_customers`、`stg_orders`、`stg_order_items`）。一致していても全テーブルを出力する
  - 実際の件数は、各テーブルの全行数（重複や欠損のある行も含む `COUNT(*)`）
  - 出力する列は `table_name`、`reported_count`（送り元の報告件数）、`actual_count`（実際の件数）、`diff`（`actual_count` から `reported_count` を引いた値）の 4 列（この順）
  - 並び順は `table_name` の昇順
answers:
  postgres: |
    WITH actual_counts AS (
      SELECT 'stg_customers' AS table_name, COUNT(*) AS actual_count FROM stg_customers
      UNION ALL
      SELECT 'stg_orders', COUNT(*) FROM stg_orders
      UNION ALL
      SELECT 'stg_order_items', COUNT(*) FROM stg_order_items
    )
    SELECT
      r.table_name,
      r.row_count AS reported_count,
      a.actual_count,
      a.actual_count - r.row_count AS diff
    FROM source_row_counts AS r
    JOIN actual_counts AS a ON a.table_name = r.table_name
    ORDER BY r.table_name
wrongAnswers:
  - sql: |
      WITH actual_counts AS (
        SELECT 'stg_customers' AS table_name, COUNT(customer_id) AS actual_count FROM stg_customers
        UNION ALL
        SELECT 'stg_orders', COUNT(*) FROM stg_orders
        UNION ALL
        SELECT 'stg_order_items', COUNT(*) FROM stg_order_items
      )
      SELECT
        r.table_name,
        r.row_count AS reported_count,
        a.actual_count,
        a.actual_count - r.row_count AS diff
      FROM source_row_counts AS r
      JOIN actual_counts AS a ON a.table_name = r.table_name
      ORDER BY r.table_name
    reason: '顧客の件数を `COUNT(customer_id)` で数えているため、ID が NULL の行が実際の件数から抜け、一致しているはずの顧客テーブルが不一致に見える。行数は `COUNT(*)` で数える'
  - sql: |
      WITH actual_counts AS (
        SELECT 'stg_customers' AS table_name, COUNT(*) AS actual_count FROM stg_customers
        UNION ALL
        SELECT 'stg_orders', COUNT(*) FROM stg_orders
        UNION ALL
        SELECT 'stg_order_items', COUNT(*) FROM stg_order_items
      )
      SELECT
        r.table_name,
        r.row_count AS reported_count,
        a.actual_count,
        r.row_count - a.actual_count AS diff
      FROM source_row_counts AS r
      JOIN actual_counts AS a ON a.table_name = r.table_name
      ORDER BY r.table_name
    reason: '差の向きが逆（報告件数から実際の件数を引いている）。「実際の件数から報告件数を引く」ので、取り込みが多すぎれば正、足りなければ負になる'
hints:
  - '3 つのテーブルの `COUNT(*)` を `UNION ALL` で縦に並べ、テーブル名の列を付けた一覧を作ります（CTE にすると読みやすくなります）。'
  - 'その一覧を `source_row_counts` とテーブル名で `JOIN` します。差は `実際の件数 - 報告件数` です。'
---

## 解説

### 考え方

送り元が「何件送った」と報告している以上、取り込み側の件数と合っているはずです。ずれていれば、取りこぼしや二重取り込みが起きています。ほかの不良を調べるより前に、まず件数を合わせるのが定石です。

### 模範解答の説明

```sql
WITH actual_counts AS (
  SELECT 'stg_customers' AS table_name, COUNT(*) AS actual_count FROM stg_customers
  UNION ALL
  SELECT 'stg_orders', COUNT(*) FROM stg_orders
  UNION ALL
  SELECT 'stg_order_items', COUNT(*) FROM stg_order_items
)
SELECT
  r.table_name,
  r.row_count AS reported_count,
  a.actual_count,
  a.actual_count - r.row_count AS diff
FROM source_row_counts AS r
JOIN actual_counts AS a ON a.table_name = r.table_name
ORDER BY r.table_name
```

- `UNION ALL` で、3 つのテーブルの件数を「テーブル名と件数」の縦長の形に並べます。最初の `SELECT` で付けた列名 `table_name`、`actual_count` が結果の列名になります。
- この一覧を、報告件数のテーブルとテーブル名で `JOIN` します。
- `diff` が 0 なら一致、正なら報告より多く取り込んでいる（二重取り込みなど）、負なら足りない（取りこぼしなど）です。

サンプルデータでは、顧客は 19 件で一致、注文は報告 34 件に対して実際は 33 件（`diff` は -1）、明細は報告 39 件に対して実際は 42 件（`diff` は 3）です。

### 全テーブルを出す理由

一致したテーブルも含めて一覧にすると、「どれがずれていて、どれが合っているか」が一目で分かります。不一致だけを出す書き方（`WHERE` で絞る）も後から作れますが、チェックの結果としては「全部出して、ずれを見る」形のほうが、確認漏れが起きにくくなります。

### よくある間違い

- **`COUNT(列)` で数える**: 列が NULL の行が抜けて、件数がずれます。行数は `COUNT(*)` で数えます。
- **`UNION` を使う**: `UNION` は重複を除くので、同じ値の行が消える場合があります。縦に並べるだけなら `UNION ALL` です。
- **差の向きを取り違える**: 引く順序を決めて、結果の読み方（正は取り込みが多い）を揃えます。

実務では、このチェックを取り込みのたびに自動で流し、`diff` が 0 でないテーブルがあれば通知します。

### 方言メモ

`UNION ALL` と CTE は MySQL（8.0 以降）でも同じように使えます。
