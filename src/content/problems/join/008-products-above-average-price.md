---
title: 平均より高い商品
course: join
order: 8
difficulty: medium
dataset: ec
ordered: true
tags: [スカラーサブクエリ, AVG]
statement: |
  `products` テーブルのすべての商品の平均価格より高い価格の商品を取り出してください。

  - 平均は、商品 1 件ずつの `price` の単純平均（同じ価格の商品もそれぞれ 1 件として数える）。平均と同じ価格の商品は含めない
  - 出力する列は `id`、`name`、`price` の 3 列（この順）
  - 価格の高い順に並べる。価格が同じ商品は `id` の小さい順にする
answers:
  postgres: |
    SELECT id, name, price
    FROM products
    WHERE price > (SELECT AVG(price) FROM products)
    ORDER BY price DESC, id ASC
wrongAnswers:
  - sql: |
      SELECT id, name, price
      FROM products
      WHERE price > AVG(price)
      ORDER BY price DESC, id ASC
    reason: 集約関数は `WHERE` では使えず、エラーになる。平均はサブクエリで先に求める
  - sql: |
      SELECT id, name, price
      FROM products
      WHERE price > (SELECT AVG(DISTINCT price) FROM products)
      ORDER BY price DESC, id ASC
    reason: 'AVG(DISTINCT price) は同額の価格を 1 つにまとめてから平均を取るため、商品全体の平均価格とは別の値になる'
  - sql: |
      SELECT id, name, price
      FROM products
      WHERE price < (SELECT AVG(price) FROM products)
      ORDER BY price DESC, id ASC
    reason: 不等号の向きが逆で、平均より**安い**商品が出ている
hints:
  - 平均価格は `SELECT AVG(price) FROM products` で求められます。
  - この 1 つの値を返すサブクエリ（スカラーサブクエリ）を、`WHERE` の比較の右側に書けます。
---

## 解説

### 考え方

「平均より高い」を判定するには、先に平均を求める必要があります。ところが `WHERE` 句では `AVG()` のような集約関数を直接使えません（`WHERE` は行ごとの絞り込みで、集約はその後に行われるため）。そこで、平均を返すサブクエリを `WHERE` の中に入れます。

### 模範解答の説明

```sql
SELECT id, name, price
FROM products
WHERE price > (SELECT AVG(price) FROM products)
ORDER BY price DESC, id ASC
```

`(SELECT AVG(price) FROM products)` は 1 行 1 列の結果を返すので、1 つの値のように扱えます。これをスカラーサブクエリと呼びます。値は 1 度だけ計算され、外側の全行の比較に使われます。

### よくある間違い

- **`WHERE price > AVG(price)`**: 集約関数は `WHERE` では使えません。
- **`DISTINCT` を付けてしまう**: `AVG(DISTINCT price)` は同額の価格を 1 つにまとめてから平均します。同額の商品が多いと、全商品の平均とずれます。
- **不等号の向き**: `>` は「より高い」、`<` は「より低い」です。

### 方言メモ

この問題の SQL は MySQL でもそのまま動きます。
