---
title: カテゴリ×価格で絞り込み
course: basics
order: 4
difficulty: easy
dataset: ec
ordered: true
tags: [WHERE, AND, OR]
statement: |
  `products` テーブルから、カテゴリID（`category_id`）が 5 または 6 で、かつ価格（`price`）が 5,000 円以上の商品を取り出してください。

  - 出力する列は `id`、`name`、`category_id`、`price` の 4 列（この順）
  - '`id` の小さい順に並べる'
answers:
  postgres: |
    SELECT id, name, category_id, price
    FROM products
    WHERE (category_id = 5 OR category_id = 6)
      AND price >= 5000
    ORDER BY id
wrongAnswers:
  - sql: |
      SELECT id, name, category_id, price
      FROM products
      WHERE category_id = 5 OR category_id = 6 AND price >= 5000
      ORDER BY id
    reason: AND は OR より先に評価されるため、「カテゴリ 5 のすべて」または「カテゴリ 6 かつ 5,000 円以上」という意味になり、安いカテゴリ 5 の商品が混ざる
  - sql: |
      SELECT id, name, category_id, price
      FROM products
      WHERE (category_id = 5 OR category_id = 6)
        OR price >= 5000
      ORDER BY id
    reason: '「かつ」を `OR` にしてしまい、他のカテゴリの 5,000 円以上の商品まで混ざる'
hints:
  - 「A または B、かつ C」は、`(A OR B) AND C` のように括弧でまとめます。
  - '`AND` は `OR` より優先順位が高いので、括弧がないと意図と違う意味になります。'
---

## 解説

### 考え方

条件を `AND` と `OR` で組み合わせるときは、**どの条件がひとまとまりか**を先に整理します。ここでは「カテゴリが 5 または 6」が 1 つのまとまりで、それと「価格が 5,000 円以上」を `AND` で結びます。

### 模範解答の説明

```sql
SELECT id, name, category_id, price
FROM products
WHERE (category_id = 5 OR category_id = 6)
  AND price >= 5000
ORDER BY id
```

### よくある間違い

`AND` は `OR` より優先順位が高いため、括弧なしで `category_id = 5 OR category_id = 6 AND price >= 5000` と書くと、`category_id = 5 OR (category_id = 6 AND price >= 5000)` と解釈されます。その結果、価格が 5,000 円未満のカテゴリ 5 の商品も結果に混ざってしまいます。`AND` と `OR` を混ぜるときは、迷わず括弧を付けましょう。

### 方言メモ

この問題の SQL は MySQL でもそのまま動き、優先順位のルールも同じです。
