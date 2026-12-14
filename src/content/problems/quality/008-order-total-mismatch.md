---
title: 注文の合計金額の不一致
course: quality
order: 8
difficulty: hard
dataset: staging
ordered: true
tags: [LEFT JOIN, COALESCE, CTE, データ品質]
statement: |
  取り込んだ注文データ `stg_orders` で、`total_amount`（合計金額）が、明細 `stg_order_items` の `quantity * unit_price` の合計と一致しない注文を取り出してください。

  - 対象は、`stg_orders` の中で `order_id` が 1 行しかない注文だけ。同じ `order_id` が 2 行以上ある注文は、どの行が正しいか決められないので、この問題では対象外
  - 明細の合計は、`stg_order_items` のその注文の行すべて（`(order_id, line_no)` が重複している行や範囲外の値の行も、そのまま）で計算する
  - `quantity` か `unit_price` が NULL の明細は、合計に足さない（0 として扱う）。`total_amount` が NULL の注文は、比べられないので対象外
  - 明細が 1 行もない注文は、明細の合計を 0 として比べる（`total_amount` が 0 なら一致、0 以外なら不一致）
  - 出力する列は `order_id`、`total_amount`、`items_total`（明細の合計）、`diff`（`total_amount` から `items_total` を引いた値）の 4 列（この順）
  - 並び順は `order_id` の昇順
answers:
  postgres: |
    WITH single_orders AS (
      SELECT order_id
      FROM stg_orders
      GROUP BY order_id
      HAVING COUNT(*) = 1
    ),
    item_totals AS (
      SELECT order_id, SUM(quantity * unit_price) AS items_total
      FROM stg_order_items
      GROUP BY order_id
    )
    SELECT
      o.order_id,
      o.total_amount,
      COALESCE(t.items_total, 0) AS items_total,
      o.total_amount - COALESCE(t.items_total, 0) AS diff
    FROM stg_orders AS o
    JOIN single_orders AS s ON s.order_id = o.order_id
    LEFT JOIN item_totals AS t ON t.order_id = o.order_id
    WHERE o.total_amount <> COALESCE(t.items_total, 0)
    ORDER BY o.order_id
wrongAnswers:
  - sql: |
      WITH single_orders AS (
        SELECT order_id
        FROM stg_orders
        GROUP BY order_id
        HAVING COUNT(*) = 1
      ),
      item_totals AS (
        SELECT order_id, SUM(quantity * unit_price) AS items_total
        FROM stg_order_items
        GROUP BY order_id
      )
      SELECT
        o.order_id,
        o.total_amount,
        t.items_total,
        o.total_amount - t.items_total AS diff
      FROM stg_orders AS o
      JOIN single_orders AS s ON s.order_id = o.order_id
      JOIN item_totals AS t ON t.order_id = o.order_id
      WHERE o.total_amount <> t.items_total
      ORDER BY o.order_id
    reason: '明細の合計と `INNER JOIN` しているため、明細が 1 行もない注文が結果から消える。合計が 0 以外なのに明細がない注文（不一致）を見逃す'
  - sql: |
      WITH item_totals AS (
        SELECT order_id, SUM(quantity * unit_price) AS items_total
        FROM stg_order_items
        GROUP BY order_id
      )
      SELECT
        o.order_id,
        o.total_amount,
        COALESCE(t.items_total, 0) AS items_total,
        o.total_amount - COALESCE(t.items_total, 0) AS diff
      FROM stg_orders AS o
      LEFT JOIN item_totals AS t ON t.order_id = o.order_id
      WHERE o.total_amount <> COALESCE(t.items_total, 0)
      ORDER BY o.order_id
    reason: '`order_id` が重複している注文を除いていないため、同じ注文の行が複数出たり、重複のどちらかの行だけ不一致として出たりして、対象外のはずの注文が結果に混ざる'
  - sql: |
      WITH single_orders AS (
        SELECT order_id
        FROM stg_orders
        GROUP BY order_id
        HAVING COUNT(*) = 1
      ),
      item_totals AS (
        SELECT order_id, SUM(quantity * unit_price) AS items_total
        FROM stg_order_items
        GROUP BY order_id
      )
      SELECT
        o.order_id,
        o.total_amount,
        t.items_total,
        o.total_amount - t.items_total AS diff
      FROM stg_orders AS o
      JOIN single_orders AS s ON s.order_id = o.order_id
      LEFT JOIN item_totals AS t ON t.order_id = o.order_id
      WHERE o.total_amount <> t.items_total
      ORDER BY o.order_id
    reason: '`LEFT JOIN` にしても、明細がない注文の `items_total` は NULL のままで、`<> NULL` は「不明」になるため結果に残らない。`COALESCE(..., 0)` で 0 に直してから比べる必要がある'
hints:
  - '明細は先に `order_id` ごとに合計しておき（CTE など）、注文に `LEFT JOIN` します。明細がない注文は合計が NULL になるので、`COALESCE` で 0 にします。'
  - '`order_id` が重複している注文は、`GROUP BY order_id HAVING COUNT(*) = 1` で「1 行だけの注文」の一覧を作り、結合して絞り込めます。'
---

## 解説

### 考え方

注文の合計金額は、明細の `quantity * unit_price` を足したものと一致するはずです。ずれていれば、金額の入力ミス、明細の取りこぼし、重複して取り込まれた明細などが疑われます。明細を先に注文ごとに合計し、注文と突き合わせます。

### 模範解答の説明

```sql
WITH single_orders AS (
  SELECT order_id
  FROM stg_orders
  GROUP BY order_id
  HAVING COUNT(*) = 1
),
item_totals AS (
  SELECT order_id, SUM(quantity * unit_price) AS items_total
  FROM stg_order_items
  GROUP BY order_id
)
SELECT
  o.order_id,
  o.total_amount,
  COALESCE(t.items_total, 0) AS items_total,
  o.total_amount - COALESCE(t.items_total, 0) AS diff
FROM stg_orders AS o
JOIN single_orders AS s ON s.order_id = o.order_id
LEFT JOIN item_totals AS t ON t.order_id = o.order_id
WHERE o.total_amount <> COALESCE(t.items_total, 0)
ORDER BY o.order_id
```

- `single_orders` は、`stg_orders` に 1 行しかない `order_id` の一覧です。重複している注文は、どの行が正しいか決められないので除きます。
- `item_totals` は、明細を `order_id` ごとに合計したものです。
- 注文に `LEFT JOIN` するので、明細のない注文は `items_total` が NULL になります。`COALESCE(..., 0)` で 0 とみなして比べます。

サンプルデータでは 5 件が見つかります。

- 金額の入力ミス（合計が明細と違う）
- 明細がないのに合計が 0 でない注文
- 同じ明細が重複して取り込まれ、明細の合計が実際より多くなっている注文（`(order_id, line_no)` の重複）

明細がなく合計も 0 の注文は一致とみなすので、結果には出ません。

### なぜ `COALESCE` が必要か

明細のない注文は、`LEFT JOIN` すると `items_total` が NULL になります。`total_amount <> NULL` は「不明」になり、`WHERE` を通りません。つまり、一番見つけたい「明細がないのに合計がある」注文が、黙って消えます。比較の前に 0 へ直します。

### よくある間違い

- **`INNER JOIN` で明細と結合する**: 明細のない注文が結果から消えます。
- **`COALESCE` を忘れる**: `LEFT JOIN` にしても、NULL との比較で消えます。
- **注文の重複を考えずに比べる**: 同じ `order_id` の行が複数あると、どの行を基準にするかで結果が変わります。範囲を決めて明記します。

実務では、このチェックを取り込みのたびに自動で流し、結果が 0 行でなければ通知します。重複や範囲外の明細を先に取り除くかどうかは、チェックの目的に合わせて決めます。

### 方言メモ

`COALESCE`、`LEFT JOIN`、CTE（`WITH`）は MySQL（8.0 以降）でも同じように使えます。
