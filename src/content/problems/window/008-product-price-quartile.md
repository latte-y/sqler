---
title: 価格帯を 4 等分
course: window
order: 8
difficulty: easy
dataset: ec
ordered: true
tags: [ウィンドウ関数, NTILE]
statement: |
  `products` テーブルの全商品を、価格の高い順に並べて 4 つのグループに等分してください。最も高い価格帯がグループ 1、最も安い価格帯がグループ 4 です。

  - 出力する列は `id`、`name`、`price`、`price_group`（グループ番号 1〜4）の 4 列（この順）
  - 商品数が 4 で割り切れないときは、番号の小さいグループから順に 1 件ずつ多く割り当てる
  - 同じ価格の商品は `id` の小さい方を先（高い価格帯側）に並べて分ける（同額でも別のグループに分かれることがある）
  - 並び順は `price` の降順、`id` の昇順
answers:
  postgres: |
    SELECT
      id,
      name,
      price,
      NTILE(4) OVER (ORDER BY price DESC, id) AS price_group
    FROM products
    ORDER BY price DESC, id
wrongAnswers:
  - sql: |
      SELECT
        id,
        name,
        price,
        NTILE(4) OVER (ORDER BY price, id) AS price_group
      FROM products
      ORDER BY price DESC, id
    reason: 価格の昇順で分けているため、グループ 1 が最も安い価格帯になっている
  - sql: |
      SELECT
        id,
        name,
        price,
        NTILE(4) OVER (PARTITION BY category_id ORDER BY price DESC, id) AS price_group
      FROM products
      ORDER BY price DESC, id
    reason: PARTITION BY category_id を付けたため、カテゴリごとに 4 分割されている（全商品での 4 等分になっていない）
  - sql: |
      SELECT
        id,
        name,
        price,
        CEIL(ROW_NUMBER() OVER (ORDER BY price DESC, id) * 4.0 / COUNT(*) OVER ()) AS price_group
      FROM products
      ORDER BY price DESC, id
    reason: 行番号から自前で割り振っており、端数の分け方が NTILE と異なる（NTILE は番号の小さいグループから 1 件ずつ多くする）
hints:
  - 行を n 個のグループにほぼ等分する関数があります。`NTILE(4)` です。
  - 価格の高い順にグループ 1 から割り当てるので、`OVER (ORDER BY price DESC, id)` のように並べ方を指定します。
---

## 解説

### 考え方

`NTILE(n)` は、`OVER` の `ORDER BY` で並べた行を、先頭から n 個のグループにほぼ等しい行数で分け、グループ番号（1〜n）を返します。「上位 25%」「下位 25%」のような四分位の分類によく使います。

### 模範解答の説明

```sql
SELECT
  id,
  name,
  price,
  NTILE(4) OVER (ORDER BY price DESC, id) AS price_group
FROM products
ORDER BY price DESC, id
```

- `NTILE(4)` で全商品を 4 グループに分けます。
- `ORDER BY price DESC, id` で、価格の高い順（同額なら `id` の小さい順）に並べてから分けます。`id` まで指定するのは、同額の商品の順序を一意に決めるためです。
- 商品数が 15 件のとき、15 ÷ 4 は割り切れません。この場合は先頭のグループから順に 1 件ずつ多くなり、4 件・4 件・4 件・3 件に分かれます。

### よくある間違い

- `ORDER BY` の向きを逆にする: `DESC` を付け忘れると、グループ 1 が安い価格帯になります。
- `PARTITION BY` を付ける: 付けるとグループごとに別々に 4 分割され、全商品での 4 等分になりません。
- 同額の商品の扱い: `NTILE` は価格が同じでも行を別のグループに分けることがあります。同額を同じグループにしたいときは、`NTILE` ではなく別の方法（価格の閾値で `CASE` を使う、など）が必要です。

### 方言メモ

`NTILE` は MySQL 8.0 以降でも同じ書き方で使えます。端数の割り振りのルール（先頭のグループから 1 件ずつ多くなる）も同様です。
