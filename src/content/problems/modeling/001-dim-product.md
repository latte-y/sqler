---
title: 商品ディメンション
course: modeling
order: 1
difficulty: easy
dataset: ec
ordered: true
tags: [CREATE TABLE AS, JOIN, ディメンション, データモデリング]
statement: |
  分析用に、商品とカテゴリ名を 1 つにまとめたテーブル `dim_product` を作ってください。`products` と `categories` を結合して作ります。

  - テーブル名は `dim_product`
  - 列は `product_id`（商品ID）、`product_name`（商品名）、`price`（現在の販売価格）、`category_name`（商品が属するカテゴリの名前）の 4 列（この順）
  - 行は商品 1 件につき 1 行。一度も売れていない商品も含める
  - 親カテゴリはここでは使わない。`category_name` は、商品の `category_id` が指すカテゴリの名前そのまま
answers:
  postgres: |
    CREATE TABLE dim_product AS
    SELECT
      p.id AS product_id,
      p.name AS product_name,
      p.price,
      c.name AS category_name
    FROM products AS p
    JOIN categories AS c ON c.id = p.category_id
check: |
  SELECT product_id, product_name, price, category_name
  FROM dim_product
  ORDER BY product_id
wrongAnswers:
  - sql: |
      CREATE TABLE dim_product AS
      SELECT DISTINCT
        p.id AS product_id,
        p.name AS product_name,
        p.price,
        c.name AS category_name
      FROM order_items AS oi
      JOIN products AS p ON p.id = oi.product_id
      JOIN categories AS c ON c.id = p.category_id
    reason: '売上の明細（`order_items`）から商品を拾っているため、一度も売れていない商品がディメンションに入らない。ディメンションは売れたかどうかに関係なく、商品マスタ全体から作る'
  - sql: |
      CREATE TABLE dim_product AS
      SELECT
        p.id AS product_id,
        p.name AS product_name,
        p.price,
        p.category_id AS category_name
      FROM products AS p
    reason: 'カテゴリ名ではなく `category_id`（数値）を入れている。結合してカテゴリ名を持たせることが、この問題で作りたい形'
  - sql: |
      CREATE TABLE dim_product AS
      SELECT
        p.id AS product_id,
        p.name AS product_name,
        p.price,
        COALESCE(parent.name, c.name) AS category_name
      FROM products AS p
      JOIN categories AS c ON c.id = p.category_id
      LEFT JOIN categories AS parent ON parent.id = c.parent_id
    reason: '商品が属するカテゴリではなく、親カテゴリの名前を入れている。この問題の `category_name` は、商品の `category_id` が指すカテゴリの名前そのまま（親を使うのは次の問題）'
hints:
  - '`CREATE TABLE ... AS SELECT ...` で、SELECT の結果をそのままテーブルにできます。'
  - '商品のテーブルを基準にして、`categories` を `category_id` で結合します。結合するだけなので、売れたかどうかは関係ありません。'
---

## 解説

### 考え方

元のデータは「正規化」されていて、商品とカテゴリが別のテーブルに分かれています。更新や重複の面では良い形ですが、分析のたびに `JOIN` を書くのは手間です。そこで、分析でよく使う切り口（商品名・カテゴリ名など）を 1 つのテーブルにまとめておきます。これが「ディメンション（切り口）テーブル」で、売上などの数値を持つ「ファクトテーブル」と組み合わせて使います。

### 模範解答の説明

```sql
CREATE TABLE dim_product AS
SELECT
  p.id AS product_id,
  p.name AS product_name,
  p.price,
  c.name AS category_name
FROM products AS p
JOIN categories AS c ON c.id = p.category_id
```

- `CREATE TABLE ... AS SELECT` は、SELECT の結果をそのまま新しいテーブルとして保存します。
- `products.category_id` は `NOT NULL` で `categories` を参照しているので、`JOIN` で商品が落ちることはありません。サンプルデータでは 15 行のテーブルができます。
- 一度も売れていない商品（「4Kモニター」「ミニスピーカー」）も入ります。ディメンションは「売れたもの」ではなく「存在するもの」の一覧だからです。

### なぜこの形にすると分析しやすいか

カテゴリ別の売上を出したいとき、ファクトと `dim_product` を 1 回結合するだけで済みます。カテゴリ名を取りに行く結合が 1 つ減り、クエリが短く、読みやすくなります。同じカテゴリ名が商品の行ごとに重複して持たれる（非正規化）代わりに、結合の手間を減らす、というのがスタースキーマの考え方です。

実務では、BI ツールやデータマートの土台として、このようなディメンションを夜間のバッチで作り直すのが定番です。

### よくある間違い

- **売上の明細から商品を拾う**: 売れていない商品が消えます。
- **カテゴリの意味を取り違える**: 商品が直接属するカテゴリと、その親カテゴリは別の列です。何を入れるかを先に決めます。

### 方言メモ

`CREATE TABLE ... AS SELECT` は MySQL でも同じ書き方で使えます。ただし、列の型や主キーは SELECT の結果から決まるので、本番では先に `CREATE TABLE` で定義してから `INSERT ... SELECT` で入れることも多いです。
