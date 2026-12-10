---
title: カテゴリ別 価格ランキング
course: window
order: 1
difficulty: medium
dataset: ec
ordered: true
tags: [ウィンドウ関数, RANK, PARTITION BY]
statement: |
  `products` テーブルの全商品に、カテゴリ（`category_id`）ごとの価格の高い順位を付けてください。
  価格が同じ商品は同じ順位とし、次の順位は飛ばします（例: 1 位、1 位、3 位）。

  - 出力する列は `category_id`、`name`、`price`、`price_rank`（順位）の 4 列（この順）
  - 並び順は `category_id` の昇順、`price_rank` の昇順、`id` の昇順
answers:
  postgres: |
    SELECT
      category_id,
      name,
      price,
      RANK() OVER (PARTITION BY category_id ORDER BY price DESC) AS price_rank
    FROM products
    ORDER BY category_id, price_rank, id
wrongAnswers:
  - sql: |
      SELECT
        category_id,
        name,
        price,
        ROW_NUMBER() OVER (PARTITION BY category_id ORDER BY price DESC) AS price_rank
      FROM products
      ORDER BY category_id, price_rank, id
    reason: ROW_NUMBER は同額でも別々の連番になり、同順位にならない
  - sql: |
      SELECT
        category_id,
        name,
        price,
        DENSE_RANK() OVER (PARTITION BY category_id ORDER BY price DESC) AS price_rank
      FROM products
      ORDER BY category_id, price_rank, id
    reason: DENSE_RANK は同順位の次の順位を飛ばさない（1、1、2 になる）
  - sql: |
      SELECT
        category_id,
        name,
        price,
        RANK() OVER (ORDER BY price DESC) AS price_rank
      FROM products
      ORDER BY category_id, price_rank, id
    reason: PARTITION BY がなく、全商品での順位になっている
hints:
  - 「〜ごとの順位」は、ウィンドウ関数の `PARTITION BY` でグループを分けて付けます。
  - 同順位を作り、次の順位を飛ばす関数は `RANK()` です。
---

## 解説

ウィンドウ関数は、行を減らさずに「その行の周辺の行を使った計算結果」を列として足せる機能です。`GROUP BY` と違い、元の行がそのまま残ります。

```sql
SELECT
  category_id,
  name,
  price,
  RANK() OVER (PARTITION BY category_id ORDER BY price DESC) AS price_rank
FROM products
ORDER BY category_id, price_rank, id
```

`OVER (...)` の中身が意味するのは次のとおりです。

- `PARTITION BY category_id` : カテゴリごとにグループを分ける（グループの中だけで順位を数える）
- `ORDER BY price DESC` : 各グループの中で価格の高い順に並べる

### RANK / DENSE_RANK / ROW_NUMBER の違い

同額の商品があるとき、3 つの関数は次のように違う順位を付けます（価格が 3,280 円、3,280 円、2,480 円の場合）。

| 関数 | 結果 | 特徴 |
|---|---|---|
| `RANK()` | 1, 1, 3 | 同順位があり、次の順位は飛ぶ |
| `DENSE_RANK()` | 1, 1, 2 | 同順位があり、次の順位は飛ばない |
| `ROW_NUMBER()` | 1, 2, 3 | 同額でも必ず別の連番 |

### 外側の ORDER BY

`OVER` の中の `ORDER BY` は順位を数えるための並べ替えで、結果の並び順は保証しません。出力の並びを決めるには、クエリの最後に別途 `ORDER BY` が必要です。

### 方言メモ

ウィンドウ関数は MySQL 8.0 以降でも同じ書き方で使えます（MySQL 5.7 以前は使えません）。
