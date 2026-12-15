---
title: 会員ごとの最終購入日・購入回数・購入金額
course: analytics
order: 7
difficulty: medium
dataset: ec
ordered: true
tags: [GROUP BY, MAX, COUNT, SUM]
statement: |
  RFM 分析の元になる集計として、キャンセルされていない注文（`status` が `'cancelled'` 以外）について、会員ごとの最終購入日・購入回数・購入金額を求めてください。購入金額は注文明細の `quantity * unit_price` の合計とします。

  - 使うテーブル: `orders`、`order_items`
  - 出力する列は `user_id`、`last_ordered_at`（最終購入日）、`order_count`（購入回数）、`total_amount`（購入金額）の 4 列（この順）
  - 購入のない会員（注文がない、またはキャンセルのみ）は出力しない
  - 注文明細が 1 件もない注文は対象外（`order_count` にも数えない）
  - 並び順は `total_amount` の降順、同じ場合は `user_id` の昇順
answers:
  postgres: |
    SELECT
      o.user_id,
      MAX(o.ordered_at) AS last_ordered_at,
      COUNT(DISTINCT o.id) AS order_count,
      SUM(oi.quantity * oi.unit_price) AS total_amount
    FROM orders AS o
    JOIN order_items AS oi ON oi.order_id = o.id
    WHERE o.status <> 'cancelled'
    GROUP BY o.user_id
    ORDER BY total_amount DESC, o.user_id
wrongAnswers:
  - sql: |
      SELECT
        o.user_id,
        MAX(o.ordered_at) AS last_ordered_at,
        COUNT(*) AS order_count,
        SUM(oi.quantity * oi.unit_price) AS total_amount
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      WHERE o.status <> 'cancelled'
      GROUP BY o.user_id
      ORDER BY total_amount DESC, o.user_id
    reason: '`COUNT(*)` は結合後の行数（明細の数）なので、購入回数が実際の注文数より多くなる。`COUNT(DISTINCT o.id)` で注文を重複なく数える'
  - sql: |
      SELECT
        o.user_id,
        MAX(o.ordered_at) AS last_ordered_at,
        COUNT(DISTINCT o.id) AS order_count,
        SUM(oi.quantity * oi.unit_price) AS total_amount
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      GROUP BY o.user_id
      ORDER BY total_amount DESC, o.user_id
    reason: キャンセルされた注文を除外していないため、最終購入日・購入回数・購入金額のすべてにキャンセルが混ざる
  - sql: |
      SELECT
        u.id AS user_id,
        MAX(o.ordered_at) AS last_ordered_at,
        COUNT(DISTINCT o.id) AS order_count,
        COALESCE(SUM(oi.quantity * oi.unit_price), 0) AS total_amount
      FROM users AS u
      LEFT JOIN orders AS o ON o.user_id = u.id AND o.status <> 'cancelled'
      LEFT JOIN order_items AS oi ON oi.order_id = o.id
      GROUP BY u.id
      ORDER BY total_amount DESC, u.id
    reason: '`users` から `LEFT JOIN` しているため、購入のない会員も行として出力されている（購入回数 0・最終購入日 NULL の行が混ざる）'
hints:
  - 注文と明細を結合してから、会員ごとに `GROUP BY` します。
  - 購入回数は、明細の行ではなく注文の数です。結合で行が増えることに注意してください。
---

## 解説

### 考え方

RFM 分析は、顧客を Recency（最近いつ買ったか）、Frequency（何回買ったか）、Monetary（いくら買ったか）で見る手法です。ここでは、その 3 つの元になる値を会員ごとに集計します。

注文（`orders`）と明細（`order_items`）を結合してから `GROUP BY o.user_id` で集計するだけですが、結合のせいで 1 注文が明細の数だけ複数行になる点に気をつけます。

### 模範解答の説明

```sql
SELECT
  o.user_id,
  MAX(o.ordered_at) AS last_ordered_at,
  COUNT(DISTINCT o.id) AS order_count,
  SUM(oi.quantity * oi.unit_price) AS total_amount
FROM orders AS o
JOIN order_items AS oi ON oi.order_id = o.id
WHERE o.status <> 'cancelled'
GROUP BY o.user_id
ORDER BY total_amount DESC, o.user_id
```

- `MAX(o.ordered_at)` が Recency にあたる最終購入日です。
- `COUNT(DISTINCT o.id)` が Frequency の購入回数です。明細の行数ではなく、注文の数を数えます。
- `SUM(oi.quantity * oi.unit_price)` が Monetary の購入金額です。
- 購入のない会員は、そもそも `orders` に（キャンセル除外後の）行がないため、`GROUP BY` の結果にも現れません。`users` との結合は不要です。

### よくある間違い

- **`COUNT(*)` で購入回数を数える**: 明細の行数になります。1 注文に商品が 3 つあれば 3 回と数えられます。
- **キャンセルの除外忘れ**: キャンセルは「購入していない」ものとして、最終購入日や購入回数からも外します。
- **`users` を主にして `LEFT JOIN`**: 購入のない会員も出力されます。この問題では出さない条件です。

### 方言メモ

この問題の SQL は MySQL でも変更なしで動きます。
