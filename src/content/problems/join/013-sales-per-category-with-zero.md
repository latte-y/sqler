---
title: 全カテゴリの売上集計
course: join
order: 13
difficulty: hard
dataset: ec
ordered: true
tags: [LEFT JOIN, SUM, COALESCE, サブクエリ]
statement: |
  すべてのカテゴリについて、カテゴリ別の売上を求めてください。商品は `products.category_id` で直接属しているカテゴリに集計します（親カテゴリへの合算はしません）。

  - 売上は、キャンセルされていない注文（`status` が `cancelled` 以外）の注文明細について、`quantity * unit_price` を合計したもの
  - 商品が 1 つもない、または売上がないカテゴリも、売上を 0 として結果に含める
  - 出力する列は `id`（カテゴリID）、`name`（カテゴリ名）、`sales`（売上）の 3 列（この順）
  - カテゴリID（`id`）の小さい順に並べる
answers:
  postgres: |
    SELECT c.id, c.name, COALESCE(SUM(s.amount), 0) AS sales
    FROM categories c
    LEFT JOIN (
      SELECT p.category_id, oi.quantity * oi.unit_price AS amount
      FROM products p
      INNER JOIN order_items oi ON oi.product_id = p.id
      INNER JOIN orders o ON o.id = oi.order_id
      WHERE o.status <> 'cancelled'
    ) s ON s.category_id = c.id
    GROUP BY c.id, c.name
    ORDER BY c.id
wrongAnswers:
  - sql: |
      SELECT c.id, c.name, SUM(oi.quantity * oi.unit_price) AS sales
      FROM categories c
      LEFT JOIN products p ON p.category_id = c.id
      LEFT JOIN order_items oi ON oi.product_id = p.id
      LEFT JOIN orders o ON o.id = oi.order_id
      WHERE o.status <> 'cancelled'
      GROUP BY c.id, c.name
      ORDER BY c.id
    reason: '`WHERE` でキャンセルを除くと、売上のないカテゴリ（o.status が NULL の行）まで消えてしまう'
  - sql: |
      SELECT c.id, c.name, SUM(s.amount) AS sales
      FROM categories c
      LEFT JOIN (
        SELECT p.category_id, oi.quantity * oi.unit_price AS amount
        FROM products p
        INNER JOIN order_items oi ON oi.product_id = p.id
        INNER JOIN orders o ON o.id = oi.order_id
        WHERE o.status <> 'cancelled'
      ) s ON s.category_id = c.id
      GROUP BY c.id, c.name
      ORDER BY c.id
    reason: 売上のないカテゴリの `SUM` は NULL になる。`COALESCE` で 0 に置き換えていない
  - sql: |
      SELECT c.id, c.name, COALESCE(SUM(oi.quantity * oi.unit_price), 0) AS sales
      FROM categories c
      LEFT JOIN products p ON p.category_id = c.id
      LEFT JOIN order_items oi ON oi.product_id = p.id
      LEFT JOIN orders o
        ON o.id = oi.order_id
       AND o.status <> 'cancelled'
      GROUP BY c.id, c.name
      ORDER BY c.id
    reason: 最後の `LEFT JOIN` の `ON` にキャンセル除外を書いても、明細（`oi`）の行は残るため、キャンセル注文の明細も合計されてしまう
hints:
  - カテゴリを主にした `LEFT JOIN` で、売上がないカテゴリも残します。
  - キャンセル除外を `WHERE` に書くと LEFT JOIN の意味が失われます。先に「キャンセル以外の明細」だけをサブクエリで作り、それを結合する方法があります。
  - 売上がないカテゴリの `SUM` は NULL になるので、`COALESCE(..., 0)` で 0 にします。
---

## 解説

### 考え方

「売上がないカテゴリも 0 で出す」ので、カテゴリを主にした `LEFT JOIN` で集計します。ただし、キャンセルを除外しながら `LEFT JOIN` で複数テーブルをつなぐと、条件の置き場所が難しくなります。

そこで、先に「キャンセル以外の明細だけ」の表（カテゴリID と金額）をサブクエリで作り、それをカテゴリに `LEFT JOIN` します。

### 模範解答の説明

```sql
SELECT c.id, c.name, COALESCE(SUM(s.amount), 0) AS sales
FROM categories c
LEFT JOIN (
  SELECT p.category_id, oi.quantity * oi.unit_price AS amount
  FROM products p
  INNER JOIN order_items oi ON oi.product_id = p.id
  INNER JOIN orders o ON o.id = oi.order_id
  WHERE o.status <> 'cancelled'
) s ON s.category_id = c.id
GROUP BY c.id, c.name
ORDER BY c.id
```

- サブクエリ `s` の中は `INNER JOIN` と `WHERE` だけで、通常どおりキャンセルを除外できます。
- 外側ではカテゴリを残したまま `s` を `LEFT JOIN` します。対応する行がないカテゴリは `s.amount` が NULL になります。
- `SUM` は NULL のみの集合に対して 0 ではなく NULL を返します。`COALESCE(SUM(...), 0)` で 0 にします。

### よくある間違い

- **`WHERE` で除外する**: `LEFT JOIN` の後に `WHERE o.status <> 'cancelled'` と書くと、結合で NULL になった行が条件に合わず落ち、売上ゼロのカテゴリが消えます。
- **`ON` に書いても足りない**: 複数テーブルを順に `LEFT JOIN` している場合、最後の `orders` の `ON` に条件を書いても、すでに結合済みの `order_items` の行は残ります。キャンセル注文の明細の金額が集計に混ざります。
- **`COALESCE` を忘れる**: 売上がないカテゴリの値が 0 ではなく NULL で返ります。

### 方言メモ

`COALESCE` は MySQL でも使えます（`IFNULL` は MySQL 独自）。この問題の SQL は MySQL でもそのまま動きます。
