---
title: お手頃商品リスト
course: basics
order: 2
difficulty: easy
dataset: ec
ordered: true
tags: [SELECT, AS, WHERE]
statement: |
  `products` テーブルから、価格（`price`）が 3,000 円以下の商品を取り出してください。

  - 出力する列は `id`、`name`（別名 `product_name`）、`price`（別名 `price_yen`）の 3 列（この順）
  - '`id` の小さい順に並べる'
answers:
  postgres: |
    SELECT id, name AS product_name, price AS price_yen
    FROM products
    WHERE price <= 3000
    ORDER BY id
wrongAnswers:
  - sql: |
      SELECT id, name AS product_name, price AS price_yen
      FROM products
      WHERE price_yen <= 3000
      ORDER BY id
    reason: WHERE は SELECT より先に評価されるため、SELECT で付けた別名 `price_yen` はまだ使えずエラーになる
  - sql: |
      SELECT id, price AS price_yen, name AS product_name
      FROM products
      WHERE price <= 3000
      ORDER BY id
    reason: 列の順序が指定と違う（`name` と `price` が入れ替わっている）
hints:
  - 列に別名を付けるには、列名の後ろに `AS 別名` を書きます。
  - 絞り込みの条件には、別名ではなく元の列名（`price`）を使います。
---

## 解説

### 考え方

`SELECT` の列には `AS` で別名を付けられます。結果の列名が分かりやすくなり、計算列に名前を付けるときにも必須になります。

### 模範解答の説明

```sql
SELECT id, name AS product_name, price AS price_yen
FROM products
WHERE price <= 3000
ORDER BY id
```

`name AS product_name` のように書くと、結果の列名が `product_name` になります。`AS` は省略できますが、読みやすさのために付けるのがおすすめです。

### よくある間違い

SQL は書いた順ではなく `FROM` → `WHERE` → `SELECT` → `ORDER BY` の順に評価されます。そのため `WHERE` の中では、`SELECT` で付けた別名は使えません（`ORDER BY` では使えます）。`WHERE` には元の列名を書きましょう。

### 方言メモ

MySQL でもそのまま動きます。別名に日本語や空白を使う場合、PostgreSQL は `"価格"` のようにダブルクォートで、MySQL は `` `価格` `` のようにバッククォートで囲みます。
