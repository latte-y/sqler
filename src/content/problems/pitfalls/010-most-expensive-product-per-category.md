---
title: カテゴリで最も高い商品
course: pitfalls
order: 10
difficulty: hard
dataset: ec
ordered: true
tags: [ウィンドウ関数, RANK, ROW_NUMBER, サブクエリ, つまずき]
statement: |
  カテゴリごとに、価格が最も高い商品を取り出してください。同じカテゴリで同額の商品が複数あるときは、すべて取り出します。

  - 使うテーブル: `products`
  - 出力する列は `category_id`（カテゴリID）、`id`（商品ID）、`name`（商品名）、`price`（価格）の 4 列（この順）
  - 商品が 1 件もないカテゴリは出力しない
  - カテゴリID（`category_id`）の小さい順に並べ、同じカテゴリ内は商品ID（`id`）の小さい順
answers:
  postgres: |
    SELECT category_id, id, name, price
    FROM (
      SELECT
        category_id, id, name, price,
        RANK() OVER (PARTITION BY category_id ORDER BY price DESC) AS rnk
      FROM products
    ) t
    WHERE rnk = 1
    ORDER BY category_id, id
wrongAnswers:
  - sql: |
      SELECT category_id, id, name, price
      FROM (
        SELECT
          category_id, id, name, price,
          ROW_NUMBER() OVER (PARTITION BY category_id ORDER BY price DESC, id) AS rn
        FROM products
      ) t
      WHERE rn = 1
      ORDER BY category_id, id
    reason: '`ROW_NUMBER` は同額でも必ず別々の番号を振るため、1 位が 1 件だけになる。同額の商品の 2 件目以降が落ちる。同順位を同じ番号にするのは `RANK`'
  - sql: |
      SELECT DISTINCT ON (category_id) category_id, id, name, price
      FROM products
      ORDER BY category_id, price DESC, id
    reason: '`DISTINCT ON` はカテゴリごとに 1 行だけ残す書き方なので、同額の商品が複数あっても 1 件しか返らない'
  - sql: |
      SELECT p.category_id, p.id, p.name, p.price
      FROM products p
      JOIN (
        SELECT category_id, MAX(price) AS max_price
        FROM products
        GROUP BY category_id
      ) m ON p.price = m.max_price
      ORDER BY p.category_id, p.id
    reason: カテゴリIDを結合条件に入れていないため、ほかのカテゴリの最高価格と同額の商品まで混ざる
hints:
  - 「カテゴリごとの順位」を付けて 1 位だけを残す方法があります。同額を同じ順位にするウィンドウ関数を選びます。
  - 別の方法として、相関サブクエリで「同じカテゴリの `MAX(price)`」を求め、価格がそれと等しい商品を残すこともできます。
---

## 解説

### 考え方

「カテゴリごとの最高価格の商品」は、順位を付けて 1 位を残す方法と、カテゴリの最高価格と比べる方法の 2 通りで書けます。どちらでも、同額の商品が複数あるときの扱いが肝です。

### 模範解答の説明

```sql
SELECT category_id, id, name, price
FROM (
  SELECT
    category_id, id, name, price,
    RANK() OVER (PARTITION BY category_id ORDER BY price DESC) AS rnk
  FROM products
) t
WHERE rnk = 1
ORDER BY category_id, id
```

- `RANK()` は同じ価格に同じ順位を付けます。最高価格の商品はすべて 1 位になります。
- ウィンドウ関数は `WHERE` に直接書けないので、サブクエリで順位を計算してから外側で `rnk = 1` に絞ります。

### なぜ間違った書き方でもエラーにならないのか

`ROW_NUMBER() ... = 1` や `DISTINCT ON`、`ORDER BY ... LIMIT 1` は、どれもエラーにならず「カテゴリごとに最も高い商品」を 1 件ずつ返します。ほとんどのカテゴリでは正解と同じになるので、間違いに気付きません。

ただし、これらは「カテゴリごとに必ず 1 行」を返します。サンプルデータではカテゴリ 7 に 3280 円の商品が 2 件あり、正しい結果は 7 行ですが、`ROW_NUMBER` や `DISTINCT ON` では 6 行になります（同額の 2 件目が落ちる）。

### 正しい書き方

- `RANK() ... = 1`（模範解答）
- 相関サブクエリで最高価格と比べる:

```sql
SELECT p.category_id, p.id, p.name, p.price
FROM products p
WHERE p.price = (
  SELECT MAX(price) FROM products WHERE category_id = p.category_id
)
ORDER BY p.category_id, p.id
```

### よくある間違い

- **`ROW_NUMBER` や `DISTINCT ON` で 1 件に絞る**: 同額の商品が落ちます。同順位を残したいなら `RANK`（または `DENSE_RANK`）です。
- **カテゴリを結合条件に入れ忘れる**: `MAX` を求めたサブクエリとの結合に `category_id` が必要です。

### 方言メモ

`DISTINCT ON` は PostgreSQL 独自の書き方で、MySQL にはありません。`RANK()` と相関サブクエリはどちらも MySQL 8 以降でそのまま動きます。
