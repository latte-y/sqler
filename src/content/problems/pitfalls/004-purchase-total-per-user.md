---
title: 会員ごとの購入金額
course: pitfalls
order: 4
difficulty: medium
dataset: ec
ordered: true
tags: [LEFT JOIN, SUM, COALESCE, GROUP BY, つまずき]
statement: |
  すべての会員について、購入金額の合計を求めてください。購入金額は、キャンセルされていない注文（`status` が `'cancelled'` 以外）の `quantity * unit_price` の合計です。購入がない会員（注文がない、またはキャンセルのみ）の購入金額は 0 とします。

  - 使うテーブル: `users`、`orders`、`order_items`
  - 出力する列は `id`（会員ID）、`name`（氏名）、`total_amount`（購入金額）の 3 列（この順）
  - `total_amount` の大きい順に並べ、同じ場合は会員ID（`id`）の小さい順
answers:
  postgres: |
    SELECT u.id, u.name, COALESCE(SUM(oi.quantity * oi.unit_price), 0) AS total_amount
    FROM users u
    LEFT JOIN orders o
      ON o.user_id = u.id
     AND o.status <> 'cancelled'
    LEFT JOIN order_items oi ON oi.order_id = o.id
    GROUP BY u.id, u.name
    ORDER BY total_amount DESC, u.id
wrongAnswers:
  - sql: |
      SELECT u.id, u.name, SUM(oi.quantity * oi.unit_price) AS total_amount
      FROM users u
      LEFT JOIN orders o
        ON o.user_id = u.id
       AND o.status <> 'cancelled'
      LEFT JOIN order_items oi ON oi.order_id = o.id
      GROUP BY u.id, u.name
      ORDER BY total_amount DESC, u.id
    reason: 購入のない会員の `SUM` は 0 ではなく NULL になる。`COALESCE(..., 0)` で 0 にしないと、NULL が表示され、しかも `DESC` の並び順では NULL が先頭に来てしまう
  - sql: |
      SELECT u.id, u.name, COALESCE(SUM(oi.quantity * oi.unit_price), 0) AS total_amount
      FROM users u
      LEFT JOIN orders o ON o.user_id = u.id
      LEFT JOIN order_items oi ON oi.order_id = o.id
      WHERE o.status <> 'cancelled'
      GROUP BY u.id, u.name
      ORDER BY total_amount DESC, u.id
    reason: キャンセルの条件を `WHERE` に書くと、結合で NULL になった行（注文のない会員）やキャンセルのみの会員が落ちて、会員自体が結果から消える。条件は `ON` に書く
  - sql: |
      SELECT u.id, u.name, COALESCE(SUM(oi.quantity * oi.unit_price), 0) AS total_amount
      FROM users u
      LEFT JOIN orders o ON o.user_id = u.id
      LEFT JOIN order_items oi ON oi.order_id = o.id
      GROUP BY u.id, u.name
      ORDER BY total_amount DESC, u.id
    reason: キャンセルされた注文を除外していないため、購入金額にキャンセル分が含まれてしまう
hints:
  - 会員を主にして `LEFT JOIN` します。キャンセルを除く条件は、`WHERE` ではなく `orders` との結合条件（`ON`）に書きます。
  - 合計の対象になる行が 1 件もない場合、`SUM` は 0 ではなく NULL を返します。`COALESCE` で 0 に置き換えます。
---

## 解説

### 考え方

「購入がない会員も 0 で出す」ので、会員を主にした `LEFT JOIN` で集計します。ここには 2 つの落とし穴があります。1 つは `SUM` が NULL になること、もう 1 つはキャンセルの条件の置き場所です。

### 模範解答の説明

```sql
SELECT u.id, u.name, COALESCE(SUM(oi.quantity * oi.unit_price), 0) AS total_amount
FROM users u
LEFT JOIN orders o
  ON o.user_id = u.id
 AND o.status <> 'cancelled'
LEFT JOIN order_items oi ON oi.order_id = o.id
GROUP BY u.id, u.name
ORDER BY total_amount DESC, u.id
```

- キャンセルの条件を `orders` の `ON` に書くことで、「キャンセル以外の注文だけを結び付け、なければ NULL」になります。会員の行は消えません。
- `order_items` は `o.id`（キャンセルを除いた注文）に結び付けるので、キャンセル分の明細は混ざりません。
- 注文のない会員は、合計の対象になる行がすべて NULL です。`SUM` は NULL のみの集合に対して 0 ではなく NULL を返すので、`COALESCE(..., 0)` で 0 にします。

### なぜ間違った書き方でもエラーにならないのか

- `COALESCE` を忘れても、エラーにならず NULL が返ります。さらに `ORDER BY total_amount DESC` では NULL が先頭に来る（PostgreSQL）ので、サンプルデータでは購入のない会員 7 人が表の先頭に並んでしまいます。
- キャンセルの条件を `WHERE o.status <> 'cancelled'` に書いても、構文は正しく動きます。しかし `WHERE` は結合の後に行を絞るので、注文のない会員（`o.status` が NULL）もキャンセルのみの会員も落ちます。サンプルデータでは会員 20 人のうち 13 人しか残りません。

### よくある間違い

- **`WHERE` にキャンセルの条件を書く**: 会員が消えます。`LEFT JOIN` で右側の条件は `ON` に書きます。
- **`COALESCE` を忘れる**: NULL が返ります。
- **キャンセル除外を忘れる**: 金額が多くなります。

### 方言メモ

`COALESCE` は MySQL でも使えます。この問題の SQL は MySQL でもそのまま動きます。ただし MySQL は `ORDER BY ... DESC` で NULL が末尾になるなど、NULL の並びが PostgreSQL と逆です。
