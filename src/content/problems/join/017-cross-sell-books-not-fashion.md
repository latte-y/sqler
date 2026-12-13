---
title: 本は買ったがファッションは未購入の会員
course: join
order: 17
difficulty: medium
dataset: ec
ordered: true
tags: [NOT EXISTS, EXCEPT, 相関サブクエリ, JOIN]
statement: |
  「本・雑誌」のジャンルの商品は買ったことがあるが、「ファッション」のジャンルの商品は一度も買っていない会員を抽出してください。実務では、まだ買っていないジャンルを勧めるクロスセル（ファッションのおすすめメール）の配信対象を作るときに使います。

  - ジャンルは、商品のカテゴリ（`categories`）の最上位カテゴリで判断する。「本・雑誌」は `categories.id = 2`、「ファッション」は `categories.id = 4`。それぞれの子カテゴリ（`parent_id` がそのカテゴリ）の商品も、そのジャンルの商品とみなす（`products.category_id` がジャンル自身を指す商品もある）
  - 対象はキャンセルされていない注文（`status` が `cancelled` 以外）のみ。キャンセルした注文でだけ買った商品は「買っていない」扱い
  - 出力する列は `id`（会員ID）、`name`（氏名）の 2 列（この順）
  - 会員ID（`id`）の小さい順に並べる
answers:
  postgres: |
    WITH bought AS (
      SELECT DISTINCT o.user_id, COALESCE(c.parent_id, c.id) AS genre_id
      FROM orders o
      INNER JOIN order_items oi ON oi.order_id = o.id
      INNER JOIN products p ON p.id = oi.product_id
      INNER JOIN categories c ON c.id = p.category_id
      WHERE o.status <> 'cancelled'
    )
    SELECT u.id, u.name
    FROM users u
    WHERE EXISTS (
            SELECT 1 FROM bought b
            WHERE b.user_id = u.id AND b.genre_id = 2
          )
      AND NOT EXISTS (
            SELECT 1 FROM bought b
            WHERE b.user_id = u.id AND b.genre_id = 4
          )
    ORDER BY u.id
wrongAnswers:
  - sql: |
      SELECT DISTINCT u.id, u.name
      FROM users u
      INNER JOIN orders o ON o.user_id = u.id
      INNER JOIN order_items oi ON oi.order_id = o.id
      INNER JOIN products p ON p.id = oi.product_id
      INNER JOIN categories c ON c.id = p.category_id
      WHERE o.status <> 'cancelled'
        AND COALESCE(c.parent_id, c.id) = 2
      ORDER BY u.id
    reason: 本・雑誌を買った会員を拾うだけで、ファッションを買っていないという条件がない。ファッションも買っている会員が含まれる
  - sql: |
      SELECT DISTINCT u.id, u.name
      FROM users u
      INNER JOIN orders o ON o.user_id = u.id
      INNER JOIN order_items oi ON oi.order_id = o.id
      INNER JOIN products p ON p.id = oi.product_id
      INNER JOIN categories c ON c.id = p.category_id
      WHERE o.status <> 'cancelled'
        AND COALESCE(c.parent_id, c.id) = 2
        AND COALESCE(c.parent_id, c.id) <> 4
      ORDER BY u.id
    reason: 1 行ごとの条件で「ジャンルが 4 ではない」としているだけで、会員がファッションを買っているかどうかは見ていない。実際には 1 つ目の条件が成り立つ行はジャンルが 2 なので、この条件は常に真で、何も絞り込めていない
  - sql: |
      WITH bought AS (
        SELECT DISTINCT o.user_id, COALESCE(c.parent_id, c.id) AS genre_id
        FROM orders o
        INNER JOIN order_items oi ON oi.order_id = o.id
        INNER JOIN products p ON p.id = oi.product_id
        INNER JOIN categories c ON c.id = p.category_id
      )
      SELECT u.id, u.name
      FROM users u
      WHERE EXISTS (
              SELECT 1 FROM bought b
              WHERE b.user_id = u.id AND b.genre_id = 2
            )
        AND NOT EXISTS (
              SELECT 1 FROM bought b
              WHERE b.user_id = u.id AND b.genre_id = 4
            )
      ORDER BY u.id
    reason: キャンセルされた注文を除外していないため、キャンセルした注文の商品も「買った」ことになり、対象が変わる
hints:
  - 「買っていない」は、行に対する条件では書けません。「その会員がファッションの商品を買った行が存在しない」という形で、`NOT EXISTS` を使います。
  - 会員 × ジャンルの購入済みの一覧を CTE で先に作っておくと、「本・雑誌を買った」と「ファッションを買っていない」の 2 つの条件がそれぞれ `EXISTS` / `NOT EXISTS` で素直に書けます。
---

## 解説

### 考え方

「A は買ったが B は買っていない」は、買ったことを調べる条件（`EXISTS`）と、買っていないことを調べる条件（`NOT EXISTS`）を組み合わせます。「買っていない」を `WHERE ジャンル <> 4` のように 1 行の条件で書くと、本・雑誌の行を見ている時点でジャンルは 4 ではないので、何も絞れません。会員がファッションを買った行が「存在しない」ことを、会員単位で確かめる必要があります。

### 模範解答の説明

```sql
WITH bought AS (
  SELECT DISTINCT o.user_id, COALESCE(c.parent_id, c.id) AS genre_id
  FROM orders o
  INNER JOIN order_items oi ON oi.order_id = o.id
  INNER JOIN products p ON p.id = oi.product_id
  INNER JOIN categories c ON c.id = p.category_id
  WHERE o.status <> 'cancelled'
)
SELECT u.id, u.name
FROM users u
WHERE EXISTS (
        SELECT 1 FROM bought b
        WHERE b.user_id = u.id AND b.genre_id = 2
      )
  AND NOT EXISTS (
        SELECT 1 FROM bought b
        WHERE b.user_id = u.id AND b.genre_id = 4
      )
ORDER BY u.id
```

CTE `bought` は「どの会員がどのジャンルを買ったか」の一覧です（キャンセル除外、最上位カテゴリにまとめる）。本・雑誌（2）が存在し、ファッション（4）が存在しない会員だけを残します。

### 別解

`EXCEPT`（差集合）で、本・雑誌を買った会員の集合から、ファッションを買った会員の集合を引く書き方もあります。

```sql
SELECT u.id, u.name
FROM users u
WHERE u.id IN (
  SELECT user_id FROM bought WHERE genre_id = 2
  EXCEPT
  SELECT user_id FROM bought WHERE genre_id = 4
)
ORDER BY u.id
```

（`bought` は上と同じ CTE です。）

### よくある間違い

- 行ごとの条件（`<> 4`）で「買っていない」を表そうとする。会員単位で「存在しない」ことを確かめます。
- `NOT IN (サブクエリ)` で NULL が混ざると結果が空になる。サブクエリが NULL を返しうるときは `NOT EXISTS` のほうが安全です。
- キャンセルの除外を忘れる。

### 方言メモ

`EXISTS` / `NOT EXISTS` と `WITH` は MySQL（`WITH` は 8.0 以降）でも使えます。`EXCEPT` は MySQL 8.0.31 以降で使えます（それ以前は `NOT EXISTS` や `LEFT JOIN ... IS NULL` で書きます）。
