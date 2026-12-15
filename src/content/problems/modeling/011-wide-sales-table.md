---
title: 分析用のワイドテーブル
course: modeling
order: 11
difficulty: medium
dataset: ec
ordered: true
tags: [CREATE TABLE AS, LEFT JOIN, ワイドテーブル, 非正規化, データモデリング]
statement: |
  BI ツールやアナリストが JOIN なしで読める、注文明細・会員・商品・カテゴリを 1 つにまとめた分析用のワイドテーブル（One Big Table）`wide_sales` を作ってください。実務では、毎朝のバッチで作り直し、ダッシュボードの元データにします。

  - 使うテーブル: `users`、`categories`、`products`、`orders`、`order_items`
  - テーブル名は `wide_sales`
  - 列は次の 9 列（この順）
    - `order_item_id`: 注文明細のID
    - `order_date`: 注文日
    - `customer_name`: 注文した会員の氏名
    - `prefecture`: 会員の都道府県（未登録なら NULL のまま）
    - `product_name`: 商品名
    - `category_name`: 商品が属するカテゴリ名
    - `parent_category_name`: 親カテゴリ名。親のない（最上位の）カテゴリの商品は NULL
    - `quantity`: 購入数量
    - `sales_amount`: 売上金額（`quantity * unit_price`。注文時点の単価を使う）
  - 行は注文明細 1 行につき 1 行。キャンセルされた注文（`status` が `'cancelled'`）の明細は含めない
answers:
  postgres: |
    CREATE TABLE wide_sales AS
    SELECT
      oi.id AS order_item_id,
      o.ordered_at AS order_date,
      u.name AS customer_name,
      u.prefecture,
      p.name AS product_name,
      c.name AS category_name,
      pc.name AS parent_category_name,
      oi.quantity,
      oi.quantity * oi.unit_price AS sales_amount
    FROM order_items AS oi
    JOIN orders AS o ON o.id = oi.order_id
    JOIN users AS u ON u.id = o.user_id
    JOIN products AS p ON p.id = oi.product_id
    JOIN categories AS c ON c.id = p.category_id
    LEFT JOIN categories AS pc ON pc.id = c.parent_id
    WHERE o.status <> 'cancelled'
check: |
  SELECT order_item_id, order_date, customer_name, prefecture, product_name,
         category_name, parent_category_name, quantity, sales_amount
  FROM wide_sales
  ORDER BY order_item_id
wrongAnswers:
  - sql: |
      CREATE TABLE wide_sales AS
      SELECT
        oi.id AS order_item_id,
        o.ordered_at AS order_date,
        u.name AS customer_name,
        u.prefecture,
        p.name AS product_name,
        c.name AS category_name,
        pc.name AS parent_category_name,
        oi.quantity,
        oi.quantity * oi.unit_price AS sales_amount
      FROM order_items AS oi
      JOIN orders AS o ON o.id = oi.order_id
      JOIN users AS u ON u.id = o.user_id
      JOIN products AS p ON p.id = oi.product_id
      JOIN categories AS c ON c.id = p.category_id
      JOIN categories AS pc ON pc.id = c.parent_id
      WHERE o.status <> 'cancelled'
    reason: '親カテゴリの結合を `JOIN`（内部結合）にしているため、親のない最上位カテゴリの商品の明細がすべて消える。親が NULL になる行も残したいので `LEFT JOIN` にする'
  - sql: |
      CREATE TABLE wide_sales AS
      SELECT
        oi.id AS order_item_id,
        o.ordered_at AS order_date,
        u.name AS customer_name,
        u.prefecture,
        p.name AS product_name,
        c.name AS category_name,
        pc.name AS parent_category_name,
        oi.quantity,
        oi.quantity * oi.unit_price AS sales_amount
      FROM order_items AS oi
      JOIN orders AS o ON o.id = oi.order_id
      JOIN users AS u ON u.id = o.user_id
      JOIN products AS p ON p.id = oi.product_id
      JOIN categories AS c ON c.id = p.category_id
      LEFT JOIN categories AS pc ON pc.id = c.parent_id
    reason: 'キャンセルされた注文の明細を除いていないため、行数も売上も実際より多くなる'
  - sql: |
      CREATE TABLE wide_sales AS
      SELECT
        oi.id AS order_item_id,
        o.ordered_at AS order_date,
        u.name AS customer_name,
        u.prefecture,
        p.name AS product_name,
        c.name AS category_name,
        pc.name AS parent_category_name,
        oi.quantity,
        oi.quantity * p.price AS sales_amount
      FROM order_items AS oi
      JOIN orders AS o ON o.id = oi.order_id
      JOIN users AS u ON u.id = o.user_id
      JOIN products AS p ON p.id = oi.product_id
      JOIN categories AS c ON c.id = p.category_id
      LEFT JOIN categories AS pc ON pc.id = c.parent_id
      WHERE o.status <> 'cancelled'
    reason: '売上金額に商品マスタの現在の価格（`products.price`）を使っているため、注文時点の単価と違う明細で金額が合わない。注文明細の `unit_price` を使う'
hints:
  - '粒度は注文明細 1 行です。`order_items` を軸に、`orders`、`users`、`products`、`categories` を順に結合します。'
  - '親カテゴリは、`categories` を別名でもう 1 回結合して取ります。最上位カテゴリは `parent_id` が NULL なので、`LEFT JOIN` にします。'
---

## 解説

### 考え方

ワイドテーブル（One Big Table）は、分析でよく使う属性を最初から 1 つのテーブルに横に並べたものです。正規化されたテーブルは更新に強い反面、分析のたびに 5 つのテーブルを JOIN しなければなりません。読む側に JOIN を書かせない形にしておくと、集計が簡単になり、書き間違い（JOIN 条件のミスによる行の増減）も防げます。

### 模範解答の説明

```sql
CREATE TABLE wide_sales AS
SELECT
  oi.id AS order_item_id,
  o.ordered_at AS order_date,
  u.name AS customer_name,
  u.prefecture,
  p.name AS product_name,
  c.name AS category_name,
  pc.name AS parent_category_name,
  oi.quantity,
  oi.quantity * oi.unit_price AS sales_amount
FROM order_items AS oi
JOIN orders AS o ON o.id = oi.order_id
JOIN users AS u ON u.id = o.user_id
JOIN products AS p ON p.id = oi.product_id
JOIN categories AS c ON c.id = p.category_id
LEFT JOIN categories AS pc ON pc.id = c.parent_id
WHERE o.status <> 'cancelled'
```

- 粒度は注文明細 1 行です。注文・会員・商品・カテゴリはどれも「明細 1 行から見て 1 つに決まる」（多対 1 の）関係なので、結合しても行数は増えません。
- 親カテゴリは `categories` を自己結合して取ります。最上位カテゴリの商品は親がないので、`LEFT JOIN` で NULL を残します。
- サンプルデータでは、キャンセル以外の明細が 65 行できます。うち、親カテゴリがなく `parent_category_name` が NULL の行（家電・ファッション直下の商品）もあります。

### なぜこの形にすると分析しやすいか

- 「都道府県別・親カテゴリ別の売上」のような集計が、`wide_sales` 1 つだけを `GROUP BY` すれば書けます。
- 分析者が JOIN の書き方を知らなくても、同じ結果が得られます。
- 一方で、会員名や商品名が行ごとに重複して持たれるので、データ量は増えます。元のテーブルが更新されても自動では変わらないため、定期的に作り直す運用が前提です。

### よくある間違い

- **親カテゴリを `JOIN` で結ぶ**: 最上位カテゴリの商品の行がすべて消えます。「関連がないかもしれない相手」は `LEFT JOIN` です。
- **キャンセルを除き忘れる**: 売上が実際より多くなります。
- **現在の価格を使う**: 注文時点の金額と合わなくなります。

### 方言メモ

`CREATE TABLE ... AS SELECT` と `LEFT JOIN`、同じテーブルへの別名での複数回の結合は、MySQL でも同じ書き方で動きます。
