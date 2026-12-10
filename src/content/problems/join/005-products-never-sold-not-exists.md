---
title: 売れ残り商品
course: join
order: 5
difficulty: medium
dataset: ec
ordered: true
tags: [NOT EXISTS, 相関サブクエリ]
statement: |
  注文明細（`order_items`）に一度も登場しない商品を取り出してください。注文の状態（キャンセルを含む）は問いません。`NOT EXISTS` を使って解いてみましょう。

  - 出力する列は `id`（商品ID）、`name`（商品名）、`price`（価格）の 3 列（この順）
  - 商品ID（`id`）の小さい順に並べる
answers:
  postgres: |
    SELECT p.id, p.name, p.price
    FROM products p
    WHERE NOT EXISTS (
      SELECT 1
      FROM order_items oi
      WHERE oi.product_id = p.id
    )
    ORDER BY p.id
wrongAnswers:
  - sql: |
      SELECT p.id, p.name, p.price
      FROM products p
      WHERE NOT EXISTS (
        SELECT 1
        FROM order_items oi
      )
      ORDER BY p.id
    reason: サブクエリに商品との結び付け（`oi.product_id = p.id`）がない。明細が 1 行でもあれば NOT EXISTS は常に偽になり、1 行も返らない
  - sql: |
      SELECT DISTINCT p.id, p.name, p.price
      FROM products p
      INNER JOIN order_items oi ON oi.product_id <> p.id
      ORDER BY p.id
    reason: '`<>` で結合すると「自分以外の商品の明細」と結び付くだけで、ほぼすべての商品が残ってしまう。「ない」ことは結合条件では表せない'
hints:
  - '`NOT EXISTS (サブクエリ)` は、サブクエリが 1 行も返さないときに真になります。'
  - サブクエリの中で、外側の商品と同じ `product_id` の明細を探します（`oi.product_id = p.id`）。
---

## 解説

### 考え方

「〜が存在しない」を表すのが `NOT EXISTS` です。外側の商品 1 件ごとに「その商品の明細があるか」をサブクエリで確かめ、1 行もなければその商品を残します。

### 模範解答の説明

```sql
SELECT p.id, p.name, p.price
FROM products p
WHERE NOT EXISTS (
  SELECT 1
  FROM order_items oi
  WHERE oi.product_id = p.id
)
ORDER BY p.id
```

- サブクエリは外側の `p.id` を参照しています（相関サブクエリ）。商品ごとに「明細が存在するか」を判定します。
- `EXISTS` は行の有無だけを見るので、`SELECT 1` のように何を選んでも構いません。

### よくある間違い

- **相関条件の書き忘れ**: サブクエリ内で `oi.product_id = p.id` を忘れると、「明細テーブルが空か」を判定することになり、結果が空になります。
- **`<>` で結合して「ない」を表そうとする**: 結合は「ある」ものを結び付ける操作です。「ない」を探すなら `NOT EXISTS`、または `LEFT JOIN ... IS NULL` を使います。

### NOT IN と NULL の罠

同じ目的を `NOT IN` で書く方法もあります。

```sql
WHERE p.id NOT IN (SELECT product_id FROM order_items)
```

このデータでは `order_items.product_id` が `NOT NULL` なので同じ結果になりますが、**サブクエリの結果に NULL が 1 つでも含まれると、`NOT IN` は 1 行も返さなくなります**。`x NOT IN (1, 2, NULL)` は `x <> 1 AND x <> 2 AND x <> NULL` と同じで、最後の比較が常に不明（UNKNOWN）になるためです。NULL を含みうる列では `NOT EXISTS` のほうが安全です。

### 方言メモ

この問題の SQL は MySQL でもそのまま動きます。
