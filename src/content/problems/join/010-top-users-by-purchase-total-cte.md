---
title: 購入額トップ5の会員
course: join
order: 10
difficulty: medium
dataset: ec
ordered: true
tags: [WITH, CTE, GROUP BY, JOIN]
statement: |
  会員ごとの購入合計額を求め、合計額の多い上位 5 人を取り出してください。`WITH` 句（共通テーブル式）を使って解いてみましょう。

  - 使うテーブル: `users`、`orders`、`order_items`
  - 購入合計額は、キャンセルされていない注文（`status` が `cancelled` 以外）について、注文明細の `quantity * unit_price` を合計したもの
  - キャンセル以外の注文がない会員は対象外（合計 0 の会員は出さない）
  - 出力する列は `user_id`（会員ID）、`name`（氏名）、`total_amount`（購入合計額）の 3 列（この順）
  - 合計額の多い順に並べる。合計額が同じ会員は会員ID（`user_id`）の小さい順にする
  - 上位 5 人のみを出力する
answers:
  postgres: |
    WITH user_totals AS (
      SELECT o.user_id, SUM(oi.quantity * oi.unit_price) AS total_amount
      FROM orders o
      INNER JOIN order_items oi ON oi.order_id = o.id
      WHERE o.status <> 'cancelled'
      GROUP BY o.user_id
    )
    SELECT t.user_id, u.name, t.total_amount
    FROM user_totals t
    INNER JOIN users u ON u.id = t.user_id
    ORDER BY t.total_amount DESC, t.user_id ASC
    LIMIT 5
wrongAnswers:
  - sql: |
      WITH user_totals AS (
        SELECT o.user_id, SUM(oi.quantity * oi.unit_price) AS total_amount
        FROM orders o
        INNER JOIN order_items oi ON oi.order_id = o.id
        GROUP BY o.user_id
      )
      SELECT t.user_id, u.name, t.total_amount
      FROM user_totals t
      INNER JOIN users u ON u.id = t.user_id
      ORDER BY t.total_amount DESC, t.user_id ASC
      LIMIT 5
    reason: キャンセルされた注文を除外していないため、合計額（と順位）が変わってしまう
  - sql: |
      WITH user_totals AS (
        SELECT o.user_id, SUM(oi.unit_price) AS total_amount
        FROM orders o
        INNER JOIN order_items oi ON oi.order_id = o.id
        WHERE o.status <> 'cancelled'
        GROUP BY o.user_id
      )
      SELECT t.user_id, u.name, t.total_amount
      FROM user_totals t
      INNER JOIN users u ON u.id = t.user_id
      ORDER BY t.total_amount DESC, t.user_id ASC
      LIMIT 5
    reason: 数量（`quantity`）を掛けておらず、単価の合計になっている
  - sql: |
      WITH user_totals AS (
        SELECT o.user_id, SUM(oi.quantity * p.price) AS total_amount
        FROM orders o
        INNER JOIN order_items oi ON oi.order_id = o.id
        INNER JOIN products p ON p.id = oi.product_id
        WHERE o.status <> 'cancelled'
        GROUP BY o.user_id
      )
      SELECT t.user_id, u.name, t.total_amount
      FROM user_totals t
      INNER JOIN users u ON u.id = t.user_id
      ORDER BY t.total_amount DESC, t.user_id ASC
      LIMIT 5
    reason: 注文時点の単価（`order_items.unit_price`）ではなく、現在の販売価格（`products.price`）で計算している
hints:
  - まず `WITH` 句の中で、会員ごとの購入合計額を求めるクエリを作ります。
  - 外側のクエリでその結果と `users` を結合し、`ORDER BY` と `LIMIT 5` で上位を取り出します。
---

## 解説

### 考え方

処理を 2 段階に分けると考えやすくなります。

1. 会員ごとに、キャンセル以外の注文の購入合計額を集計する
2. 集計結果に氏名を付け、合計額の多い順に上位 5 人を取り出す

`WITH` 句を使うと、1 の結果に名前を付けて、2 の `FROM` で通常のテーブルのように使えます。

### 模範解答の説明

```sql
WITH user_totals AS (
  SELECT o.user_id, SUM(oi.quantity * oi.unit_price) AS total_amount
  FROM orders o
  INNER JOIN order_items oi ON oi.order_id = o.id
  WHERE o.status <> 'cancelled'
  GROUP BY o.user_id
)
SELECT t.user_id, u.name, t.total_amount
FROM user_totals t
INNER JOIN users u ON u.id = t.user_id
ORDER BY t.total_amount DESC, t.user_id ASC
LIMIT 5
```

- 金額は 1 明細ごとに `quantity * unit_price` で求めてから `SUM` します。
- キャンセルの除外は集計前に行いたいので、`WHERE` に書きます。
- 同額の会員が出ても順位が揺れないよう、`user_id` を第 2 キーにしています。

### よくある間違い

- **キャンセルを除外し忘れる**: 注文の状態は `orders` にあるので、`orders` を結合して `WHERE` で絞ります。
- **数量を掛け忘れる**: 金額は単価 × 数量です。
- **現在価格を使ってしまう**: `products.price` は現在の価格で、注文時の単価は `order_items.unit_price` に保存されています。実際に支払われた金額は後者です。

### 方言メモ

`WITH` 句は MySQL 8.0 以降で使えます（5.7 以前では使えず、派生テーブルで書き換えます）。この問題の SQL はそれ以外そのまま動きます。
