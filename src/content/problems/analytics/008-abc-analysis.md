---
title: 商品の ABC 分析
course: analytics
order: 8
difficulty: hard
dataset: ec
ordered: true
tags: [ウィンドウ関数, SUM OVER, 累計, CASE, CTE]
statement: |
  キャンセルされていない注文（`status` が `'cancelled'` 以外）について、商品別の売上を求め、ABC 分析を行ってください。売上は注文明細の `quantity * unit_price` の合計とします。

  - 商品を売上の多い順（同額なら `products.id` の小さい順）に並べ、その順に売上を足していった累計が、全体の売上に占める割合（累計構成比）を求める
  - 累計構成比が 70% 以下なら `'A'`、70% を超えて 90% 以下なら `'B'`、90% を超えるなら `'C'` とする（判定は丸める前の値で行う）
  - 売上のない商品は出力しない
  - 出力する列は `id`（商品ID）、`name`（商品名）、`sales`（売上）、`cumulative_ratio`（累計構成比。% 単位で小数第 1 位まで、四捨五入）、`abc_rank`（`'A'`・`'B'`・`'C'`）の 5 列（この順）
  - 並び順は `sales` の降順、同額なら `id` の昇順
answers:
  postgres: |
    WITH product_sales AS (
      SELECT
        p.id,
        p.name,
        SUM(oi.quantity * oi.unit_price) AS sales
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      JOIN products AS p ON p.id = oi.product_id
      WHERE o.status <> 'cancelled'
      GROUP BY p.id, p.name
    ),
    cumulative AS (
      SELECT
        id,
        name,
        sales,
        SUM(sales) OVER (ORDER BY sales DESC, id) * 100.0 / SUM(sales) OVER () AS cumulative_ratio
      FROM product_sales
    )
    SELECT
      id,
      name,
      sales,
      ROUND(cumulative_ratio, 1) AS cumulative_ratio,
      CASE
        WHEN cumulative_ratio <= 70 THEN 'A'
        WHEN cumulative_ratio <= 90 THEN 'B'
        ELSE 'C'
      END AS abc_rank
    FROM cumulative
    ORDER BY sales DESC, id
wrongAnswers:
  - sql: |
      WITH product_sales AS (
        SELECT p.id, p.name, SUM(oi.quantity * oi.unit_price) AS sales
        FROM orders AS o
        JOIN order_items AS oi ON oi.order_id = o.id
        JOIN products AS p ON p.id = oi.product_id
        WHERE o.status <> 'cancelled'
        GROUP BY p.id, p.name
      ),
      cumulative AS (
        SELECT id, name, sales,
          sales * 100.0 / SUM(sales) OVER () AS cumulative_ratio
        FROM product_sales
      )
      SELECT id, name, sales, ROUND(cumulative_ratio, 1) AS cumulative_ratio,
        CASE WHEN cumulative_ratio <= 70 THEN 'A' WHEN cumulative_ratio <= 90 THEN 'B' ELSE 'C' END AS abc_rank
      FROM cumulative
      ORDER BY sales DESC, id
    reason: 累計ではなく、各商品単独の構成比で判定している。上位の商品だけが A になり、「累計が 70% 以下」の基準にならない
  - sql: |
      WITH product_sales AS (
        SELECT p.id, p.name, SUM(oi.quantity * oi.unit_price) AS sales
        FROM orders AS o
        JOIN order_items AS oi ON oi.order_id = o.id
        JOIN products AS p ON p.id = oi.product_id
        GROUP BY p.id, p.name
      ),
      cumulative AS (
        SELECT id, name, sales,
          SUM(sales) OVER (ORDER BY sales DESC, id) * 100.0 / SUM(sales) OVER () AS cumulative_ratio
        FROM product_sales
      )
      SELECT id, name, sales, ROUND(cumulative_ratio, 1) AS cumulative_ratio,
        CASE WHEN cumulative_ratio <= 70 THEN 'A' WHEN cumulative_ratio <= 90 THEN 'B' ELSE 'C' END AS abc_rank
      FROM cumulative
      ORDER BY sales DESC, id
    reason: キャンセルされた注文を除外せずに売上を集計しているため、売上・累計構成比・ランクがずれる
  - sql: |
      WITH product_sales AS (
        SELECT p.id, p.name, SUM(oi.quantity * oi.unit_price) AS sales
        FROM orders AS o
        JOIN order_items AS oi ON oi.order_id = o.id
        JOIN products AS p ON p.id = oi.product_id
        WHERE o.status <> 'cancelled'
        GROUP BY p.id, p.name
      ),
      cumulative AS (
        SELECT id, name, sales,
          SUM(sales) OVER (ORDER BY sales, id) * 100.0 / SUM(sales) OVER () AS cumulative_ratio
        FROM product_sales
      )
      SELECT id, name, sales, ROUND(cumulative_ratio, 1) AS cumulative_ratio,
        CASE WHEN cumulative_ratio < 70 THEN 'A' WHEN cumulative_ratio < 90 THEN 'B' ELSE 'C' END AS abc_rank
      FROM cumulative
      ORDER BY sales DESC, id
    reason: 累計を売上の昇順（少ない順）で足している。`ORDER BY` に `DESC` を付けていないので、売れていない商品から累計され、A と C が逆になる
hints:
  - まず商品ごとの売上を `GROUP BY` で求め、その結果に対してウィンドウ関数で累計と全体合計を出します。
  - 累計は `SUM(sales) OVER (ORDER BY sales DESC, id)`、全体の合計は `SUM(sales) OVER ()` です。累計 ÷ 合計 × 100 が累計構成比です。
---

## 解説

### 考え方

ABC 分析は、売上の大きい商品から順に並べ、累計の構成比で A（主力）・B（準主力）・C（その他）にグループ分けする手法です。手順は次のとおりです。

1. 商品ごとの売上を集計する
2. 売上の多い順に並べて、売上の累計を計算する（`SUM OVER`）
3. 累計を全体の合計で割って、累計構成比（%）を求める
4. 累計構成比に応じて A / B / C を付ける（`CASE`）

### 模範解答の説明

```sql
WITH product_sales AS (
  SELECT
    p.id,
    p.name,
    SUM(oi.quantity * oi.unit_price) AS sales
  FROM orders AS o
  JOIN order_items AS oi ON oi.order_id = o.id
  JOIN products AS p ON p.id = oi.product_id
  WHERE o.status <> 'cancelled'
  GROUP BY p.id, p.name
),
cumulative AS (
  SELECT
    id,
    name,
    sales,
    SUM(sales) OVER (ORDER BY sales DESC, id) * 100.0 / SUM(sales) OVER () AS cumulative_ratio
  FROM product_sales
)
SELECT
  id,
  name,
  sales,
  ROUND(cumulative_ratio, 1) AS cumulative_ratio,
  CASE
    WHEN cumulative_ratio <= 70 THEN 'A'
    WHEN cumulative_ratio <= 90 THEN 'B'
    ELSE 'C'
  END AS abc_rank
FROM cumulative
ORDER BY sales DESC, id
```

- `product_sales` は商品別の売上です。売上のない商品は、そもそも結合結果に行がないので出力されません。
- `SUM(sales) OVER (ORDER BY sales DESC, id)` は、売上の多い順の累計です。`id` を並びに加えることで、同額の商品がいても累計が一意に決まります。
- `SUM(sales) OVER ()` は全商品の合計です。累計 × 100.0 ÷ 合計で、累計構成比になります。
- `CASE` の判定には、丸める前の `cumulative_ratio` を使います。表示用の `ROUND` は最後の `SELECT` で行います。

### よくある間違い

- **各商品単独の構成比で判定する**: A / B / C は「上位から足していった累計」で決めます。個々の構成比ではありません。
- **昇順で累計する**: 売上の少ない商品から足してしまうと、ランクの意味が逆になります。
- **キャンセルの除外忘れ**: 売上の集計時点で `WHERE` に条件を書きます。

### 方言メモ

ウィンドウ関数は MySQL 8.0 以降で使えます。この問題の SQL はそのまま動きます。なお `rank` は MySQL 8.0 では予約語のため、列名に使うなら引用符（`\`rank\``）が必要です。ここでは `abc_rank` という別名にしています。
