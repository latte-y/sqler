---
title: 注文明細レポート
course: join
order: 18
difficulty: medium
dataset: ec
ordered: true
tags: [INNER JOIN, LEFT JOIN, 多テーブル結合, 自己結合]
statement: |
  2025 年 5 月 1 日〜6 月 30 日の注文について、明細 1 行ずつの注文明細レポート（経理や CS 担当に渡す一覧表）を作ってください。

  - 対象は、注文日（`ordered_at`）が `'2025-05-01'` 以上 `'2025-06-30'` 以下で、キャンセルされていない注文（`status` が `cancelled` 以外）の明細
  - 出力する列は `order_id`（注文ID）、`ordered_at`（注文日）、`user_name`（会員の氏名）、`product_name`（商品名）、`category_name`（商品のカテゴリ名）、`parent_category_name`（そのカテゴリの親カテゴリ名。親がなければ NULL）、`subtotal`（小計。`quantity * unit_price`）の 7 列（この順）
  - 注文ID（`order_id`）の小さい順、同じ注文の中では明細ID（`order_items.id`）の小さい順に並べる
  - 親カテゴリがない（最上位カテゴリの）商品の明細も出力する
answers:
  postgres: |
    SELECT o.id AS order_id,
           o.ordered_at,
           u.name AS user_name,
           p.name AS product_name,
           c.name AS category_name,
           pc.name AS parent_category_name,
           oi.quantity * oi.unit_price AS subtotal
    FROM orders o
    INNER JOIN users u ON u.id = o.user_id
    INNER JOIN order_items oi ON oi.order_id = o.id
    INNER JOIN products p ON p.id = oi.product_id
    INNER JOIN categories c ON c.id = p.category_id
    LEFT JOIN categories pc ON pc.id = c.parent_id
    WHERE o.status <> 'cancelled'
      AND o.ordered_at BETWEEN '2025-05-01' AND '2025-06-30'
    ORDER BY o.id, oi.id
wrongAnswers:
  - sql: |
      SELECT o.id AS order_id,
             o.ordered_at,
             u.name AS user_name,
             p.name AS product_name,
             c.name AS category_name,
             pc.name AS parent_category_name,
             oi.quantity * oi.unit_price AS subtotal
      FROM orders o
      INNER JOIN users u ON u.id = o.user_id
      INNER JOIN order_items oi ON oi.order_id = o.id
      INNER JOIN products p ON p.id = oi.product_id
      INNER JOIN categories c ON c.id = p.category_id
      INNER JOIN categories pc ON pc.id = c.parent_id
      WHERE o.status <> 'cancelled'
        AND o.ordered_at BETWEEN '2025-05-01' AND '2025-06-30'
      ORDER BY o.id, oi.id
    reason: 親カテゴリとの結合を `INNER JOIN` にしているため、親カテゴリがない（最上位カテゴリの）商品の明細が消える。親が NULL のものも残すには `LEFT JOIN`
  - sql: |
      SELECT o.id AS order_id,
             o.ordered_at,
             u.name AS user_name,
             p.name AS product_name,
             c.name AS category_name,
             pc.name AS parent_category_name,
             oi.quantity * oi.unit_price AS subtotal
      FROM orders o
      INNER JOIN users u ON u.id = o.user_id
      INNER JOIN order_items oi ON oi.order_id = o.id
      INNER JOIN products p ON p.id = oi.product_id
      INNER JOIN categories c ON c.id = p.category_id
      LEFT JOIN categories pc ON pc.id = c.parent_id
      WHERE o.ordered_at BETWEEN '2025-05-01' AND '2025-06-30'
      ORDER BY o.id, oi.id
    reason: キャンセルされた注文の明細が含まれている
  - sql: |
      SELECT o.id AS order_id,
             o.ordered_at,
             u.name AS user_name,
             p.name AS product_name,
             c.name AS category_name,
             pc.name AS parent_category_name,
             oi.unit_price AS subtotal
      FROM orders o
      INNER JOIN users u ON u.id = o.user_id
      INNER JOIN order_items oi ON oi.order_id = o.id
      INNER JOIN products p ON p.id = oi.product_id
      INNER JOIN categories c ON c.id = p.category_id
      LEFT JOIN categories pc ON pc.id = c.parent_id
      WHERE o.status <> 'cancelled'
        AND o.ordered_at BETWEEN '2025-05-01' AND '2025-06-30'
      ORDER BY o.id, oi.id
    reason: 小計が単価（`unit_price`）のままで、数量（`quantity`）を掛けていない。数量が 2 以上の明細で金額が小さくなる
hints:
  - '`orders` を起点に、会員（`users`）、明細（`order_items`）、商品（`products`）、カテゴリ（`categories`）を順番に結合します。親カテゴリ名は、`categories` をもう 1 回、別名を付けて結合して取ります。'
  - 親カテゴリがない行を残したいので、親カテゴリへの結合は `LEFT JOIN` にします。
---

## 解説

実務では、経理や問い合わせ対応の担当者に渡す「注文の明細一覧」のように、複数のテーブルの情報を 1 行に集めたレポートをよく作ります。

### 考え方

欲しい情報が注文・会員・商品・カテゴリ・親カテゴリの 5 つに散らばっているので、キーでつないで 1 つの表にします。

- 注文 → 会員: `orders.user_id = users.id`
- 注文 → 明細: `order_items.order_id = orders.id`
- 明細 → 商品: `order_items.product_id = products.id`
- 商品 → カテゴリ: `products.category_id = categories.id`
- カテゴリ → 親カテゴリ: `categories.parent_id = categories.id`（同じテーブルをもう一度、別名で結合する自己結合）

最上位カテゴリには親がないので、最後の結合だけは `LEFT JOIN` にして、親がなくても行を残します。

### 模範解答の説明

```sql
SELECT o.id AS order_id,
       o.ordered_at,
       u.name AS user_name,
       p.name AS product_name,
       c.name AS category_name,
       pc.name AS parent_category_name,
       oi.quantity * oi.unit_price AS subtotal
FROM orders o
INNER JOIN users u ON u.id = o.user_id
INNER JOIN order_items oi ON oi.order_id = o.id
INNER JOIN products p ON p.id = oi.product_id
INNER JOIN categories c ON c.id = p.category_id
LEFT JOIN categories pc ON pc.id = c.parent_id
WHERE o.status <> 'cancelled'
  AND o.ordered_at BETWEEN '2025-05-01' AND '2025-06-30'
ORDER BY o.id, oi.id
```

小計は注文時点の単価（`oi.unit_price`）に数量を掛けて計算します。現在の価格（`products.price`）は価格改定で変わっていることがあるため使いません。

### よくある間違い

- 親カテゴリの結合を `INNER JOIN` にして、最上位カテゴリの商品の明細を落とす。
- `categories` を 2 回結合するときに別名を付けず、列名が曖昧になる。
- 小計を計算するときに数量を掛け忘れる。また、現在の価格（`products.price`）ではなく、注文時点の単価（`unit_price`）を使います。
- キャンセルの除外を忘れる。

### 方言メモ

`INNER JOIN` / `LEFT JOIN` と `BETWEEN` は MySQL でも同じように使えます。
