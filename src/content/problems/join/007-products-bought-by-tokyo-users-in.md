---
title: 東京都の会員が買った商品
course: join
order: 7
difficulty: medium
dataset: ec
ordered: true
tags: [IN, サブクエリ]
statement: |
  都道府県（`prefecture`）が `東京都` の会員が、一度でも注文したことがある商品を取り出してください。注文の状態（キャンセルを含む）は問いません。`IN` とサブクエリを使って解いてみましょう。

  - 使うテーブル: `users`、`products`、`orders`、`order_items`
  - 出力する列は `id`（商品ID）、`name`（商品名）の 2 列（この順）
  - 商品ID（`id`）の小さい順に並べる
  - 同じ商品が複数回出てはいけません
answers:
  postgres: |
    SELECT p.id, p.name
    FROM products p
    WHERE p.id IN (
      SELECT oi.product_id
      FROM order_items oi
      WHERE oi.order_id IN (
        SELECT o.id
        FROM orders o
        WHERE o.user_id IN (
          SELECT u.id
          FROM users u
          WHERE u.prefecture = '東京都'
        )
      )
    )
    ORDER BY p.id
wrongAnswers:
  - sql: |
      SELECT p.id, p.name
      FROM products p
      INNER JOIN order_items oi ON oi.product_id = p.id
      INNER JOIN orders o ON o.id = oi.order_id
      INNER JOIN users u ON u.id = o.user_id
      WHERE u.prefecture = '東京都'
      ORDER BY p.id
    reason: 結合すると、複数回買われた商品が購入回数の分だけ重複して出てしまう（`DISTINCT` が必要）
  - sql: |
      SELECT p.id, p.name
      FROM products p
      WHERE p.id IN (
        SELECT oi.product_id
        FROM order_items oi
        WHERE oi.order_id = (
          SELECT o.id
          FROM orders o
          WHERE o.user_id IN (
            SELECT u.id
            FROM users u
            WHERE u.prefecture = '東京都'
          )
        )
      )
      ORDER BY p.id
    reason: '`=` の右側のサブクエリが複数行を返すためエラーになる。複数の値と比較するときは `IN` を使う'
  - sql: |
      SELECT p.id, p.name
      FROM products p
      WHERE p.id NOT IN (
        SELECT oi.product_id
        FROM order_items oi
        WHERE oi.order_id IN (
          SELECT o.id
          FROM orders o
          WHERE o.user_id IN (
            SELECT u.id
            FROM users u
            WHERE u.prefecture = '東京都'
          )
        )
      )
      ORDER BY p.id
    reason: '`NOT IN` にしてしまい、東京都の会員が買って**いない**商品が出ている'
hints:
  - '内側から順に考えます。まず「東京都の会員のID」、次に「そのIDの注文のID」、最後に「その注文の明細の商品ID」です。'
  - '`WHERE 列 IN (SELECT ...)` を入れ子にして、会員 → 注文 → 明細 → 商品とたどります。'
---

## 解説

### 考え方

商品を出力したいのに、条件（都道府県）は会員テーブルにあります。そこで、条件の側から順に「ID の集合」を作ってたどります。

1. 東京都の会員の ID の集合
2. その会員が行った注文の ID の集合
3. その注文に含まれる明細の商品 ID の集合
4. その ID を持つ商品

### 模範解答の説明

```sql
SELECT p.id, p.name
FROM products p
WHERE p.id IN (
  SELECT oi.product_id
  FROM order_items oi
  WHERE oi.order_id IN (
    SELECT o.id
    FROM orders o
    WHERE o.user_id IN (
      SELECT u.id
      FROM users u
      WHERE u.prefecture = '東京都'
    )
  )
)
ORDER BY p.id
```

`IN` は「候補の集合のどれかと一致するか」を調べる演算子です。集合の中に同じ値が何度出てきても、一致するかどうかの判定は 1 回なので、出力される商品の行は重複しません。

### よくある間違い

- **`JOIN` だけで書く**: 4 つのテーブルを結合すると、同じ商品が買われた回数だけ行が増えます。`DISTINCT` を付ければ解決しますが、「あるかどうか」の判定には `IN` や `EXISTS` が素直です。
- **`=` に複数行のサブクエリを渡す**: `=` はサブクエリが 1 行のときしか使えません。複数行になりうるときは `IN` にします。
- **`IN` と `NOT IN` の取り違え**: 結果が補集合になります。

### 方言メモ

この問題の SQL は MySQL でもそのまま動きます。
