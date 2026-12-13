---
title: カテゴリ内の売上構成比
course: window
order: 7
difficulty: medium
dataset: ec
ordered: true
tags: [ウィンドウ関数, SUM OVER, PARTITION BY, CTE, ROUND]
statement: |
  キャンセルされていない注文（`orders.status` が `'cancelled'` 以外）について、商品ごとの売上と、その商品が属するカテゴリの売上全体に占める割合（構成比）を求めてください。売上は注文明細の `quantity * unit_price` の合計とします。

  - 出力する列は `category_id`、`name`（商品名）、`sales`（商品の売上）、`share_pct`（カテゴリ内の構成比。単位は %）の 4 列（この順）
  - `share_pct` は「商品の売上 ÷ 同じカテゴリの売上合計 × 100」を、小数第 1 位まで（四捨五入）にする
  - 売上のない商品（キャンセル分しかない商品や、一度も売れていない商品）は出力しない。カテゴリの売上合計も、出力する商品の売上だけで計算する
  - 並び順は `category_id` の昇順、`sales` の降順、`products.id` の昇順
answers:
  postgres: |
    WITH product_sales AS (
      SELECT
        p.id AS product_id,
        p.category_id,
        p.name,
        SUM(oi.quantity * oi.unit_price) AS sales
      FROM order_items AS oi
      JOIN orders AS o ON o.id = oi.order_id
      JOIN products AS p ON p.id = oi.product_id
      WHERE o.status <> 'cancelled'
      GROUP BY p.id, p.category_id, p.name
    )
    SELECT
      category_id,
      name,
      sales,
      ROUND(100.0 * sales / SUM(sales) OVER (PARTITION BY category_id), 1) AS share_pct
    FROM product_sales
    ORDER BY category_id, sales DESC, product_id
wrongAnswers:
  - sql: |
      WITH product_sales AS (
        SELECT
          p.id AS product_id,
          p.category_id,
          p.name,
          SUM(oi.quantity * oi.unit_price) AS sales
        FROM order_items AS oi
        JOIN orders AS o ON o.id = oi.order_id
        JOIN products AS p ON p.id = oi.product_id
        WHERE o.status <> 'cancelled'
        GROUP BY p.id, p.category_id, p.name
      )
      SELECT
        category_id,
        name,
        sales,
        ROUND(100.0 * sales / SUM(sales) OVER (), 1) AS share_pct
      FROM product_sales
      ORDER BY category_id, sales DESC, product_id
    reason: PARTITION BY がなく、カテゴリ内ではなく全商品の売上合計に対する割合になっている
  - sql: |
      WITH product_sales AS (
        SELECT
          p.id AS product_id,
          p.category_id,
          p.name,
          SUM(oi.quantity * oi.unit_price) AS sales
        FROM order_items AS oi
        JOIN orders AS o ON o.id = oi.order_id
        JOIN products AS p ON p.id = oi.product_id
        GROUP BY p.id, p.category_id, p.name
      )
      SELECT
        category_id,
        name,
        sales,
        ROUND(100.0 * sales / SUM(sales) OVER (PARTITION BY category_id), 1) AS share_pct
      FROM product_sales
      ORDER BY category_id, sales DESC, product_id
    reason: キャンセルされた注文を除外しておらず、売上と構成比が過大になっている
  - sql: |
      WITH product_sales AS (
        SELECT
          p.id AS product_id,
          p.category_id,
          p.name,
          SUM(oi.quantity * oi.unit_price) AS sales
        FROM order_items AS oi
        JOIN orders AS o ON o.id = oi.order_id
        JOIN products AS p ON p.id = oi.product_id
        WHERE o.status <> 'cancelled'
        GROUP BY p.id, p.category_id, p.name
      )
      SELECT
        category_id,
        name,
        sales,
        ROUND(100 * sales / SUM(sales) OVER (PARTITION BY category_id)) AS share_pct
      FROM product_sales
      ORDER BY category_id, sales DESC, product_id
    reason: 整数どうしの割り算になり、小数が切り捨てられて 0 や 100 などの整数になっている（かつ小数第 1 位まで求めていない）
hints:
  - まず商品ごとの売上を `GROUP BY` で求め、その結果に対して `SUM(...) OVER (PARTITION BY category_id)` でカテゴリの合計を横に付けると考えやすくなります。
  - 構成比の割り算は、整数どうしだと小数点以下が切り捨てられます。`100.0` を掛けて小数にします。
---

## 解説

### 考え方

構成比は「自分の値 ÷ グループ全体の合計」です。グループ全体の合計を、行を減らさずに各行へ付けられるのが `SUM(...) OVER (PARTITION BY ...)` です。2 段階に分けて考えます。

1. 注文と明細・商品を結合し、キャンセルを除いて商品ごとに売上を集計する（`GROUP BY`）
2. 商品別売上に対して、カテゴリごとの合計をウィンドウ関数で付け、割り算する

### 模範解答の説明

```sql
WITH product_sales AS (
  SELECT
    p.id AS product_id,
    p.category_id,
    p.name,
    SUM(oi.quantity * oi.unit_price) AS sales
  FROM order_items AS oi
  JOIN orders AS o ON o.id = oi.order_id
  JOIN products AS p ON p.id = oi.product_id
  WHERE o.status <> 'cancelled'
  GROUP BY p.id, p.category_id, p.name
)
SELECT
  category_id,
  name,
  sales,
  ROUND(100.0 * sales / SUM(sales) OVER (PARTITION BY category_id), 1) AS share_pct
FROM product_sales
ORDER BY category_id, sales DESC, product_id
```

- `JOIN`（内部結合）なので、売上のない商品は 1 件も明細に現れず、自然に出力されません。
- `SUM(sales) OVER (PARTITION BY category_id)` は、同じカテゴリの商品別売上の合計を各行に付けます。`GROUP BY` で作った商品別売上の上で計算するので、カテゴリの合計も「出力される商品の売上の合計」になります。
- `100.0 * sales` のように小数を含む数を掛けると、割り算が小数で行われます。`ROUND(..., 1)` で小数第 1 位に丸めます。

### よくある間違い

- 整数どうしで割り算する: PostgreSQL では `100 * sales / 合計` の結果の小数点以下が切り捨てられます。`100.0` を掛けるのが定番の対処です。
- `PARTITION BY` を忘れる: `OVER ()` は全商品の合計になり、カテゴリ内の構成比にはなりません。
- キャンセルの除外忘れ: 条件は `WHERE` に書きます。除外しないと売上も構成比も変わります。

### 方言メモ

MySQL 8.0 以降でも同じ書き方です。MySQL では整数どうしの `/` が小数になるので整数除算の問題は起きにくいですが、`100.0 *` と書いておけば環境によらず安全です。
