---
title: 前回の注文との金額差
course: window
order: 16
difficulty: medium
dataset: ec
ordered: true
tags: [ウィンドウ関数, LAG, PARTITION BY, CTE]
statement: |
  購入額が前回より増えたか減ったかを会員ごとに追えるよう、注文ごとに、その会員の前回の注文との金額の差を求めてください。実務では、購入額が急に落ちた会員のフォロー対象を探したり、注文金額の推移を会員別に見たりする場面で使います。

  対象はキャンセルされていない注文（`orders.status` が `'cancelled'` 以外）です。1 件の注文の金額は、その注文の明細の `quantity * unit_price` の合計とします。「前回の注文」は、その会員のキャンセルされていない注文を、注文日（`ordered_at`）の古い順、同じ日なら注文ID（`id`）の小さい順に並べたときの 1 つ前の注文です。

  - 出力する列は `user_id`、`order_id`（注文ID）、`ordered_at`、`order_total`（注文金額）、`diff_from_prev`（今回の注文金額 - 前回の注文金額）の 5 列（この順）
  - 会員の最初の注文は前回がないので、`diff_from_prev` は NULL
  - 注文明細が 1 行もない注文は対象外（「前回の注文」にも数えない）
  - 並び順は `user_id`、`ordered_at`、`order_id` の昇順
answers:
  postgres: |
    WITH order_totals AS (
      SELECT
        o.id AS order_id,
        o.user_id,
        o.ordered_at,
        SUM(oi.quantity * oi.unit_price) AS order_total
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      WHERE o.status <> 'cancelled'
      GROUP BY o.id, o.user_id, o.ordered_at
    )
    SELECT
      user_id,
      order_id,
      ordered_at,
      order_total,
      order_total - LAG(order_total) OVER (PARTITION BY user_id ORDER BY ordered_at, order_id) AS diff_from_prev
    FROM order_totals
    ORDER BY user_id, ordered_at, order_id
wrongAnswers:
  - sql: |
      WITH order_totals AS (
        SELECT
          o.id AS order_id,
          o.user_id,
          o.ordered_at,
          SUM(oi.quantity * oi.unit_price) AS order_total
        FROM orders AS o
        JOIN order_items AS oi ON oi.order_id = o.id
        WHERE o.status <> 'cancelled'
        GROUP BY o.id, o.user_id, o.ordered_at
      )
      SELECT
        user_id,
        order_id,
        ordered_at,
        order_total,
        order_total - LAG(order_total) OVER (ORDER BY user_id, ordered_at, order_id) AS diff_from_prev
      FROM order_totals
      ORDER BY user_id, ordered_at, order_id
    reason: PARTITION BY がなく、会員が変わっても前の行（別の会員の最後の注文）との差を取ってしまう。各会員の最初の注文が NULL にならない
  - sql: |
      WITH order_totals AS (
        SELECT
          o.id AS order_id,
          o.user_id,
          o.ordered_at,
          SUM(oi.quantity * oi.unit_price) AS order_total
        FROM orders AS o
        JOIN order_items AS oi ON oi.order_id = o.id
        WHERE o.status <> 'cancelled'
        GROUP BY o.id, o.user_id, o.ordered_at
      )
      SELECT
        user_id,
        order_id,
        ordered_at,
        order_total,
        LAG(order_total) OVER (PARTITION BY user_id ORDER BY ordered_at, order_id) - order_total AS diff_from_prev
      FROM order_totals
      ORDER BY user_id, ordered_at, order_id
    reason: 引き算の向きが逆で、「前回 - 今回」になっている。増えた注文が負の値になる
  - sql: |
      WITH order_totals AS (
        SELECT
          o.id AS order_id,
          o.user_id,
          o.ordered_at,
          SUM(oi.quantity * oi.unit_price) AS order_total
        FROM orders AS o
        JOIN order_items AS oi ON oi.order_id = o.id
        GROUP BY o.id, o.user_id, o.ordered_at
      )
      SELECT
        user_id,
        order_id,
        ordered_at,
        order_total,
        order_total - LAG(order_total) OVER (PARTITION BY user_id ORDER BY ordered_at, order_id) AS diff_from_prev
      FROM order_totals
      ORDER BY user_id, ordered_at, order_id
    reason: キャンセルされた注文を除外しておらず、キャンセル分が「前回の注文」として差の計算に入ってしまう
hints:
  - 先に注文ごとの金額を `GROUP BY` で求め、その結果に対して `LAG` を使うと考えやすくなります。
  - 「同じ会員の 1 つ前の行」は `LAG(order_total) OVER (PARTITION BY user_id ORDER BY ordered_at, order_id)` で取れます。1 つ前がなければ NULL になります。
---

## 解説

### 考え方

「前回の注文」は、同じ会員の注文を時系列に並べたときの 1 つ前の行です。ウィンドウ関数の `LAG` は、並べた順で 1 つ前の行の値を、元の行に付けて返せます。

1. 注文と明細を結合し、キャンセルを除いて、注文ごとの金額を `GROUP BY` で求める
2. その結果に対して、会員ごと（`PARTITION BY user_id`）・注文の古い順（`ORDER BY ordered_at, order_id`）に 1 つ前の金額を取り、今回との差を計算する

### 模範解答の説明

```sql
WITH order_totals AS (
  SELECT
    o.id AS order_id,
    o.user_id,
    o.ordered_at,
    SUM(oi.quantity * oi.unit_price) AS order_total
  FROM orders AS o
  JOIN order_items AS oi ON oi.order_id = o.id
  WHERE o.status <> 'cancelled'
  GROUP BY o.id, o.user_id, o.ordered_at
)
SELECT
  user_id,
  order_id,
  ordered_at,
  order_total,
  order_total - LAG(order_total) OVER (PARTITION BY user_id ORDER BY ordered_at, order_id) AS diff_from_prev
FROM order_totals
ORDER BY user_id, ordered_at, order_id
```

- `LAG(order_total)` は 1 つ前の行の `order_total` を返します。会員の最初の注文には前の行がないので NULL になり、`order_total - NULL` も NULL です。
- `ORDER BY ordered_at, order_id` と注文IDまで指定するのは、同じ日に複数の注文があるときの順番を決めるためです。指定しないと、どちらを「前」とするかが実行のたびに変わりえます。
- たとえば会員 1 の 2025-03-20 の注文（注文 11）は 21,420 円で、前回（2025-01-19 の注文 1）は 660 円なので、差は 20,760 です。

### よくある間違い

- **`PARTITION BY` を付けない**: 会員をまたいで前の行を取ってしまい、各会員の最初の注文が NULL にならなくなります。
- **引き算の向き**: 「今回 - 前回」にするか「前回 - 今回」にするかは、問題文どおりに合わせます。
- **キャンセルの除外忘れ**: キャンセルされた注文も「前回」として扱ってしまいます。条件は `GROUP BY` より前の `WHERE` に書きます。
- **`LAG` を `WHERE` で使う**: ウィンドウ関数は `WHERE` に直接書けません。差の大きい注文だけに絞りたいときは、この CTE をさらに別の `SELECT` で包んで絞ります。

### 方言メモ

`LAG` は MySQL 8.0 以降でも同じ書き方で使えます（MySQL 5.7 以前は使えません）。
