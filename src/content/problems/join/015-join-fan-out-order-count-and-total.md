---
title: 会員別の注文件数と購入額
course: join
order: 15
difficulty: hard
dataset: ec
ordered: true
tags: [JOIN, GROUP BY, COUNT DISTINCT, ファンアウト]
statement: |
  注文のある会員について、注文件数と購入合計額を求めてください。

  - 対象はキャンセルされていない注文（`status` が `cancelled` 以外）のみ
  - 注文件数は、注文（`orders`）の件数。注文に含まれる明細の数ではありません
  - 購入合計額は、注文明細の `quantity * unit_price` の合計
  - 出力する列は `user_id`（会員ID）、`name`（氏名）、`order_count`（注文件数）、`total_amount`（購入合計額）の 4 列（この順）
  - 会員ID（`user_id`）の小さい順に並べる。キャンセル以外の注文がない会員は出力しない
answers:
  postgres: |
    SELECT u.id AS user_id,
           u.name,
           COUNT(DISTINCT o.id) AS order_count,
           SUM(oi.quantity * oi.unit_price) AS total_amount
    FROM users u
    INNER JOIN orders o ON o.user_id = u.id
    INNER JOIN order_items oi ON oi.order_id = o.id
    WHERE o.status <> 'cancelled'
    GROUP BY u.id, u.name
    ORDER BY u.id
wrongAnswers:
  - sql: |
      SELECT u.id AS user_id,
             u.name,
             COUNT(o.id) AS order_count,
             SUM(oi.quantity * oi.unit_price) AS total_amount
      FROM users u
      INNER JOIN orders o ON o.user_id = u.id
      INNER JOIN order_items oi ON oi.order_id = o.id
      WHERE o.status <> 'cancelled'
      GROUP BY u.id, u.name
      ORDER BY u.id
    reason: 明細と結合したことで注文の行が明細の数だけ増えており、`COUNT(o.id)` は注文件数ではなく明細の件数になる（二重計上）
  - sql: |
      SELECT u.id AS user_id,
             u.name,
             COUNT(*) AS order_count,
             SUM(oi.quantity * oi.unit_price) AS total_amount
      FROM users u
      INNER JOIN orders o ON o.user_id = u.id
      INNER JOIN order_items oi ON oi.order_id = o.id
      WHERE o.status <> 'cancelled'
      GROUP BY u.id, u.name
      ORDER BY u.id
    reason: '`COUNT(*)` は結合後の行数（＝明細の数）を数える。注文件数にはならない'
  - sql: |
      SELECT u.id AS user_id,
             u.name,
             COUNT(DISTINCT o.id) AS order_count,
             SUM(oi.quantity * oi.unit_price) AS total_amount
      FROM users u
      INNER JOIN orders o ON o.user_id = u.id
      INNER JOIN order_items oi ON oi.order_id = o.id
      GROUP BY u.id, u.name
      ORDER BY u.id
    reason: キャンセルされた注文を除外していないため、件数も合計額も多くなる
hints:
  - 注文と明細を結合すると、注文 1 件が明細の数だけの行に増えます。この状態で `COUNT(o.id)` と数えると、注文ではなく明細を数えることになります。
  - '`COUNT(DISTINCT 列)` は重複を除いて数えます。'
---

## 解説

### 考え方

`orders` と `order_items` は 1 対多の関係です。結合すると、注文 1 件が明細の数だけの行に**増えます**（ファンアウト）。このとき、注文側の列を `COUNT` や `SUM` で集計すると、増えた行の分だけ重複して数えてしまいます。

- 金額は明細ごとの値なので、増えた行を足して問題ありません（`SUM(oi.quantity * oi.unit_price)`）。
- 件数は注文ごとの値なので、増えた行を重複として除く必要があります（`COUNT(DISTINCT o.id)`）。

### 模範解答の説明

```sql
SELECT u.id AS user_id,
       u.name,
       COUNT(DISTINCT o.id) AS order_count,
       SUM(oi.quantity * oi.unit_price) AS total_amount
FROM users u
INNER JOIN orders o ON o.user_id = u.id
INNER JOIN order_items oi ON oi.order_id = o.id
WHERE o.status <> 'cancelled'
GROUP BY u.id, u.name
ORDER BY u.id
```

`COUNT(DISTINCT o.id)` なら、同じ注文IDの行が何行あっても 1 件と数えます。

### よくある間違い

- `COUNT(o.id)` や `COUNT(*)`: 結合後の行数で数えるので、明細が 3 つある注文は 3 件になります。
- **逆に、注文単位の値を `SUM` してしまう**: たとえば注文ヘッダに合計金額の列があるテーブルで、明細と結合してから `SUM` すると、金額が明細の数だけ重複して膨らみます。1 対多の結合後は、「その列がどの粒度の値か」を意識しましょう。
- **キャンセルの除外を忘れる**。

### 別解

先に注文ごとに集計してから会員に結合すれば、行が増える問題を避けられます。

```sql
WITH order_totals AS (
  SELECT o.id, o.user_id, SUM(oi.quantity * oi.unit_price) AS amount
  FROM orders o
  INNER JOIN order_items oi ON oi.order_id = o.id
  WHERE o.status <> 'cancelled'
  GROUP BY o.id, o.user_id
)
SELECT u.id AS user_id, u.name, COUNT(*) AS order_count, SUM(t.amount) AS total_amount
FROM users u
INNER JOIN order_totals t ON t.user_id = u.id
GROUP BY u.id, u.name
ORDER BY u.id
```

### 方言メモ

`COUNT(DISTINCT ...)` と `WITH` 句は MySQL（`WITH` は 8.0 以降）でも使えます。
