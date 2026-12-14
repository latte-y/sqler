---
title: 会員の初回注文で買った商品
course: window
order: 20
difficulty: medium
dataset: ec
ordered: true
tags: [ウィンドウ関数, ROW_NUMBER, PARTITION BY, JOIN, CTE]
statement: |
  会員ごとに、最初の注文（初回注文）に含まれていた商品を取り出してください。実務では、新規の会員がまず何を買うのかを調べて、入口になる商品を見つけたり、初回購入者向けの広告やおすすめを考えたりする場面で使います。

  対象はキャンセルされていない注文（`orders.status` が `'cancelled'` 以外）です。「初回注文」は、その会員のキャンセルされていない注文のうち、注文日（`ordered_at`）が最も古いもので、同じ日に複数あるときは注文ID（`id`）が最も小さい 1 件とします。注文のない会員は出力しません。

  - 出力する列は `user_id`、`order_id`（初回注文の注文ID）、`product_id`、`product_name`（商品名）、`quantity`（その注文での数量）の 5 列（この順）
  - 初回注文に複数の商品が含まれるときは、商品ごとに 1 行（明細が 1 行なら 1 行）
  - 初回注文に明細が 1 行もない会員は出力しない（2 番目以降の注文には繰り下げない）。同じ商品が明細に複数行あれば、明細 1 行につき 1 行出力する
  - 並び順は `user_id` の昇順、同じ会員内は `product_id` の昇順
answers:
  postgres: |
    WITH first_orders AS (
      SELECT
        id AS order_id,
        user_id,
        ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY ordered_at, id) AS rn
      FROM orders
      WHERE status <> 'cancelled'
    )
    SELECT
      fo.user_id,
      fo.order_id,
      p.id AS product_id,
      p.name AS product_name,
      oi.quantity
    FROM first_orders AS fo
    JOIN order_items AS oi ON oi.order_id = fo.order_id
    JOIN products AS p ON p.id = oi.product_id
    WHERE fo.rn = 1
    ORDER BY fo.user_id, p.id
wrongAnswers:
  - sql: |
      WITH first_orders AS (
        SELECT
          id AS order_id,
          user_id,
          ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY ordered_at, id) AS rn
        FROM orders
      )
      SELECT
        fo.user_id,
        fo.order_id,
        p.id AS product_id,
        p.name AS product_name,
        oi.quantity
      FROM first_orders AS fo
      JOIN order_items AS oi ON oi.order_id = fo.order_id
      JOIN products AS p ON p.id = oi.product_id
      WHERE fo.rn = 1
      ORDER BY fo.user_id, p.id
    reason: キャンセルされた注文を除外しておらず、最初の注文がキャンセルされた会員では、キャンセルされた注文の商品が初回の商品になる
  - sql: |
      SELECT
        o.user_id,
        o.id AS order_id,
        p.id AS product_id,
        p.name AS product_name,
        oi.quantity
      FROM orders AS o
      JOIN (
        SELECT user_id, MIN(ordered_at) AS first_date
        FROM orders
        WHERE status <> 'cancelled'
        GROUP BY user_id
      ) AS f ON f.user_id = o.user_id AND f.first_date = o.ordered_at
      JOIN order_items AS oi ON oi.order_id = o.id
      JOIN products AS p ON p.id = oi.product_id
      WHERE o.status <> 'cancelled'
      ORDER BY o.user_id, p.id
    reason: 初回の注文日で絞っているため、同じ日に複数の注文をした会員では、その日の注文がすべて入り、初回の 1 件に絞れていない
  - sql: |
      WITH first_orders AS (
        SELECT
          id AS order_id,
          user_id,
          ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY ordered_at DESC, id DESC) AS rn
        FROM orders
        WHERE status <> 'cancelled'
      )
      SELECT
        fo.user_id,
        fo.order_id,
        p.id AS product_id,
        p.name AS product_name,
        oi.quantity
      FROM first_orders AS fo
      JOIN order_items AS oi ON oi.order_id = fo.order_id
      JOIN products AS p ON p.id = oi.product_id
      WHERE fo.rn = 1
      ORDER BY fo.user_id, p.id
    reason: ORDER BY が降順で、初回ではなく最新の注文になっている
hints:
  - 会員ごとに注文を古い順に並べて `ROW_NUMBER()` を付け、1 番の注文だけを残すと、初回注文が 1 件に決まります。
  - 初回注文の ID が決まったら、`order_items` と `products` を JOIN して、その注文に含まれる商品を取り出します。
---

## 解説

### 考え方

「会員ごとの最初の 1 件」を選ぶ典型的な方法が、`ROW_NUMBER()` です。ウィンドウ関数で初回注文を 1 件に決めてから、明細と結合して商品を取り出します。

1. キャンセルを除いた注文に、会員ごと・古い順で `ROW_NUMBER()` を付け、1 番の注文を「初回注文」とする
2. 初回注文の ID で `order_items` と `products` を結合し、商品を取り出す

### 模範解答の説明

```sql
WITH first_orders AS (
  SELECT
    id AS order_id,
    user_id,
    ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY ordered_at, id) AS rn
  FROM orders
  WHERE status <> 'cancelled'
)
SELECT
  fo.user_id,
  fo.order_id,
  p.id AS product_id,
  p.name AS product_name,
  oi.quantity
FROM first_orders AS fo
JOIN order_items AS oi ON oi.order_id = fo.order_id
JOIN products AS p ON p.id = oi.product_id
WHERE fo.rn = 1
ORDER BY fo.user_id, p.id
```

- `ORDER BY ordered_at, id` と注文IDまで指定することで、同じ日に複数の注文があっても初回の 1 件が必ず決まります。
- `ROW_NUMBER()` は同じ日でも必ず別々の番号を振るので、`rn = 1` の注文は会員ごとにちょうど 1 件です。
- 初回注文に複数の商品が含まれていれば、明細の数だけ行が出ます。サンプルデータでは、会員 3 の初回注文（注文 20）は USB-Cハブと人気コミック全巻セットの 2 行、会員 8 の初回注文（注文 17）は 3 行になります。出力は全部で 24 行です。
- 購入のない会員は `orders` に行がないので、結果にも出ません。

### よくある間違い

- **キャンセルの除外忘れ**: キャンセルされた注文が最初にあると、その注文が「初回」になってしまいます。
- **`MIN(ordered_at)` で日付だけを比べる**: 同じ日に複数の注文があると、初回が 1 件に決まりません。同日の決め方（注文ID）まで含めて `ROW_NUMBER()` で決めるのが確実です。
- **並び順の向き**: `DESC` にすると初回ではなく最新の注文になります。

### 方言メモ

`ROW_NUMBER()` は MySQL 8.0 以降でも同じ書き方で使えます。PostgreSQL では `DISTINCT ON (user_id)` で会員ごとの 1 件を取る方法もありますが、MySQL にはない書き方です。
