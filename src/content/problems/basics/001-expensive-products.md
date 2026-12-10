---
title: 高額商品ピックアップ
course: basics
order: 1
difficulty: easy
dataset: ec
ordered: true
tags: [WHERE, ORDER BY, SELECT]
statement: |
  `products` テーブルから、価格（`price`）が 3,980 円以上の商品を取り出してください。

  - 出力する列は `id`、`name`、`price` の 3 列（この順）
  - 価格の高い順に並べる。価格が同じ商品は `id` の小さい順にする
answers:
  postgres: |
    SELECT id, name, price
    FROM products
    WHERE price >= 3980
    ORDER BY price DESC, id ASC
wrongAnswers:
  - sql: |
      SELECT id, name, price
      FROM products
      WHERE price > 3980
      ORDER BY price DESC, id ASC
    reason: 「以上」を「より大きい」にしてしまい、ちょうど 3,980 円の商品が漏れている
  - sql: |
      SELECT id, name, price
      FROM products
      WHERE price >= 3980
      ORDER BY price ASC, id ASC
    reason: 並び順が安い順になっている
hints:
  - 条件で行を絞り込むのは `WHERE`、並べ替えは `ORDER BY` です。
  - 「以上」は `>=` で書きます。降順（高い順）は `DESC` を指定します。
---

## 解説

行の絞り込みには `WHERE`、並べ替えには `ORDER BY` を使います。実行順序は `FROM` → `WHERE` → `SELECT` → `ORDER BY` です。

```sql
SELECT id, name, price
FROM products
WHERE price >= 3980
ORDER BY price DESC, id ASC
```

### 境界値に注意する

「3,980 円**以上**」は `>=`、「3,980 円**より大きい**」は `>` です。このデータには、ちょうど 3,980 円の商品が 2 つあります。`>` で書くとその 2 つが結果から消えるため、境界値の商品が含まれるかどうかを必ず確認する癖をつけましょう。

### 同じ価格の商品の並び順

`ORDER BY price DESC` だけでは、同額の商品の順序は SQL の仕様上決まりません（実行のたびに変わる可能性があります）。結果を一意にしたいときは、`id` のような一意な列を第 2 キーに加えます。

### 方言メモ

この問題の SQL は MySQL でもそのまま動きます。
