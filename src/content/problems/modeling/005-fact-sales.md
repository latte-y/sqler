---
title: 売上ファクト（明細の粒度）
course: modeling
order: 5
difficulty: medium
dataset: ec
ordered: true
tags: [CREATE TABLE AS, JOIN, ファクト, 粒度, データモデリング]
statement: |
  売上を分析するためのファクトテーブル `fact_sales` を作ってください。粒度（1 行が表すもの）は「注文明細 1 行」です。

  - テーブル名は `fact_sales`
  - 列は `order_item_id`（明細ID）、`order_id`（注文ID）、`order_date`（注文日）、`customer_id`（注文した会員のID）、`product_id`（商品ID）、`quantity`（数量）、`unit_price`（注文時点の単価）、`sales_amount`（売上金額 = `quantity * unit_price`）の 8 列（この順）
  - キャンセルされた注文（`status` が `'cancelled'`）の明細は含めない
  - 単価は `order_items.unit_price`（注文時点の単価）を使い、`products.price`（現在の価格）は使わない
answers:
  postgres: |
    CREATE TABLE fact_sales AS
    SELECT
      oi.id AS order_item_id,
      o.id AS order_id,
      o.ordered_at AS order_date,
      o.user_id AS customer_id,
      oi.product_id,
      oi.quantity,
      oi.unit_price,
      oi.quantity * oi.unit_price AS sales_amount
    FROM order_items AS oi
    JOIN orders AS o ON o.id = oi.order_id
    WHERE o.status <> 'cancelled'
check: |
  SELECT order_item_id, order_id, order_date, customer_id, product_id,
         quantity, unit_price, sales_amount
  FROM fact_sales
  ORDER BY order_item_id
wrongAnswers:
  - sql: |
      CREATE TABLE fact_sales AS
      SELECT
        oi.id AS order_item_id,
        o.id AS order_id,
        o.ordered_at AS order_date,
        o.user_id AS customer_id,
        oi.product_id,
        oi.quantity,
        oi.unit_price,
        oi.quantity * oi.unit_price AS sales_amount
      FROM order_items AS oi
      JOIN orders AS o ON o.id = oi.order_id
    reason: 'キャンセルされた注文の明細が入っている。ファクトに混ぜてしまうと、集計のたびに除外する条件が必要になり、書き忘れると売上が膨らむ'
  - sql: |
      CREATE TABLE fact_sales AS
      SELECT
        oi.id AS order_item_id,
        o.id AS order_id,
        o.ordered_at AS order_date,
        o.user_id AS customer_id,
        oi.product_id,
        oi.quantity,
        p.price AS unit_price,
        oi.quantity * p.price AS sales_amount
      FROM order_items AS oi
      JOIN orders AS o ON o.id = oi.order_id
      JOIN products AS p ON p.id = oi.product_id
      WHERE o.status <> 'cancelled'
    reason: '単価に商品マスタの現在の価格（`products.price`）を使っている。値上げ・値下げがあった商品では、注文時点の金額と合わなくなる。売上は注文明細の `unit_price` で計算する'
  - sql: |
      CREATE TABLE fact_sales AS
      SELECT
        o.id AS order_item_id,
        o.id AS order_id,
        o.ordered_at AS order_date,
        o.user_id AS customer_id,
        oi.product_id,
        oi.quantity,
        oi.unit_price,
        oi.quantity * oi.unit_price AS sales_amount
      FROM order_items AS oi
      JOIN orders AS o ON o.id = oi.order_id
      WHERE o.status <> 'cancelled'
    reason: '`order_item_id` に注文ID を入れてしまっている。1 行 = 1 明細の粒度なら、明細のIDがその行を識別するキーになる'
hints:
  - '明細（`order_items`）を基準にして、注文（`orders`）を結合します。注文日・会員ID・状態は `orders` が持っています。'
  - '`sales_amount` は、結合しなくても `order_items` の `quantity * unit_price` で計算できます。`products` は使いません。'
---

## 解説

### 考え方

ファクトテーブルは「出来事の記録」です。このコースでは、売上を最も細かい単位である注文明細 1 行ごとに持ちます。この「1 行が何を表すか」を粒度（グレイン）と呼びます。最も細かい粒度で持っておけば、あとから月別・商品別・会員別など、どの切り口にも集計できます。逆に粗い粒度で作ると、細かい分析ができなくなります。

### 模範解答の説明

```sql
CREATE TABLE fact_sales AS
SELECT
  oi.id AS order_item_id,
  o.id AS order_id,
  o.ordered_at AS order_date,
  o.user_id AS customer_id,
  oi.product_id,
  oi.quantity,
  oi.unit_price,
  oi.quantity * oi.unit_price AS sales_amount
FROM order_items AS oi
JOIN orders AS o ON o.id = oi.order_id
WHERE o.status <> 'cancelled'
```

- 明細を基準にして注文を結合し、日付と会員を取り込みます。会員名や商品名のような属性は持たず、IDだけを持ちます。名前などは `dim_customer` や `dim_product` から取ります（スタースキーマ）。
- `sales_amount` を最初から計算して持たせておくと、利用者が毎回 `quantity * unit_price` を書かなくて済みます。
- サンプルデータでは、73 件の明細のうちキャンセルの注文に属する 8 件を除いた 65 行になります。

### よくある間違い

- **キャンセルを含める**: キャンセルを含めたままだと、使う人が毎回除外する必要があります。ファクトを作る段階で除くか、状態の列を持たせて使う側が選べるようにするか、方針を決めておきます。
- **現在の価格を使う**: 注文時点の単価と、現在の価格は違うことがあります。「出来事の記録」には、出来事が起きたときの値を残します。
- **粒度を混ぜる**: 1 行が明細なのか注文なのかが曖昧になると、合計が二重になります。次の問題で注文の粒度を扱います。

### 方言メモ

`CREATE TABLE ... AS SELECT` と、この問題の結合・`WHERE` は MySQL でも同じ書き方で動きます。
