---
title: 商品別売上のマテリアライズドビュー
course: modeling
order: 13
difficulty: medium
dataset: ec
ordered: true
tags: [CREATE MATERIALIZED VIEW, GROUP BY, LEFT JOIN, マテリアライズドビュー, データモデリング]
statement: |
  ダッシュボードが開くたびに重い集計を走らせなくて済むよう、商品別の売上を保存しておくマテリアライズドビュー `mv_product_sales` を作ってください。

  - 名前は `mv_product_sales`。通常のビュー（`CREATE VIEW`）ではなく、マテリアライズドビュー（`CREATE MATERIALIZED VIEW`）にする
  - 列は次の 5 列（この順）
    - `product_id`: 商品ID
    - `product_name`: 商品名
    - `order_count`: その商品を含む注文の数
    - `total_quantity`: 販売数量の合計
    - `sales_amount`: 売上金額の合計（`quantity * unit_price`）
  - 注文数・数量・売上金額は、キャンセルされていない注文（`status` が `'cancelled'` 以外）の明細だけで数える
  - 行は `products` の全商品 1 つにつき 1 行。一度も売れていない商品も含め、その場合は 3 つの数値列とも 0

  採点は、ビューの中身に加えて、`mv_product_sales` がマテリアライズドビューとして登録されているか（`pg_matviews`）も確かめます。
answers:
  postgres: |
    CREATE MATERIALIZED VIEW mv_product_sales AS
    SELECT
      p.id AS product_id,
      p.name AS product_name,
      COUNT(DISTINCT s.order_id) AS order_count,
      COALESCE(SUM(s.quantity), 0) AS total_quantity,
      COALESCE(SUM(s.quantity * s.unit_price), 0) AS sales_amount
    FROM products AS p
    LEFT JOIN (
      SELECT oi.product_id, oi.order_id, oi.quantity, oi.unit_price
      FROM order_items AS oi
      JOIN orders AS o ON o.id = oi.order_id
      WHERE o.status <> 'cancelled'
    ) AS s ON s.product_id = p.id
    GROUP BY p.id, p.name
check: |
  SELECT
    product_id,
    product_name,
    order_count,
    total_quantity,
    sales_amount,
    (SELECT COUNT(*) FROM pg_matviews WHERE matviewname = 'mv_product_sales') AS is_materialized
  FROM mv_product_sales
  ORDER BY product_id
wrongAnswers:
  - sql: |
      CREATE VIEW mv_product_sales AS
      SELECT
        p.id AS product_id,
        p.name AS product_name,
        COUNT(DISTINCT s.order_id) AS order_count,
        COALESCE(SUM(s.quantity), 0) AS total_quantity,
        COALESCE(SUM(s.quantity * s.unit_price), 0) AS sales_amount
      FROM products AS p
      LEFT JOIN (
        SELECT oi.product_id, oi.order_id, oi.quantity, oi.unit_price
        FROM order_items AS oi
        JOIN orders AS o ON o.id = oi.order_id
        WHERE o.status <> 'cancelled'
      ) AS s ON s.product_id = p.id
      GROUP BY p.id, p.name
    reason: '`CREATE VIEW`（通常のビュー）で作っている。通常のビューは読むたびに集計し直すので、結果を保存しておく目的を満たさない。結果を保存するのは `CREATE MATERIALIZED VIEW`'
  - sql: |
      CREATE MATERIALIZED VIEW mv_product_sales AS
      SELECT
        p.id AS product_id,
        p.name AS product_name,
        COUNT(DISTINCT o.id) AS order_count,
        COALESCE(SUM(oi.quantity), 0) AS total_quantity,
        COALESCE(SUM(oi.quantity * oi.unit_price), 0) AS sales_amount
      FROM products AS p
      LEFT JOIN order_items AS oi ON oi.product_id = p.id
      LEFT JOIN orders AS o ON o.id = oi.order_id AND o.status <> 'cancelled'
      GROUP BY p.id, p.name
    reason: 'キャンセルの条件を `LEFT JOIN orders` の `ON` に入れただけでは、キャンセルされた注文の明細（`order_items`）は結合されたまま残り、`SUM(oi.quantity ...)` に入ってしまう。明細と注文を先に結合して絞り込んでから、商品に `LEFT JOIN` する'
  - sql: |
      CREATE MATERIALIZED VIEW mv_product_sales AS
      SELECT
        p.id AS product_id,
        p.name AS product_name,
        COUNT(DISTINCT o.id) AS order_count,
        SUM(oi.quantity) AS total_quantity,
        SUM(oi.quantity * oi.unit_price) AS sales_amount
      FROM products AS p
      JOIN order_items AS oi ON oi.product_id = p.id
      JOIN orders AS o ON o.id = oi.order_id
      WHERE o.status <> 'cancelled'
      GROUP BY p.id, p.name
    reason: '内部結合のため、一度も売れていない商品の行が消える。全商品を残すには `products` から `LEFT JOIN` し、売上のない商品は `COALESCE` で 0 にする'
hints:
  - '`CREATE MATERIALIZED VIEW 名前 AS SELECT ...` で作ります。通常のビューと違い、作った時点の結果がテーブルのように保存されます。'
  - '売れていない商品も残すには `products` を軸に `LEFT JOIN` します。キャンセルの除外は、明細と注文を先に結合して絞り込んだ結果（サブクエリや CTE）を、商品に `LEFT JOIN` すると確実です。'
---

## 解説

### 考え方

通常のビューは「SELECT に付けた名前」で、読むたびに元のテーブルから集計し直します。マテリアライズドビューは、作った時点の結果を実際に保存します。読むときは保存済みの結果を返すだけなので速く、重い集計をダッシュボードから切り離せます。代わりに、元のデータが変わっても自動では更新されず、`REFRESH MATERIALIZED VIEW mv_product_sales` で更新します（実務では夜間バッチなどで実行します）。

### 模範解答の説明

```sql
CREATE MATERIALIZED VIEW mv_product_sales AS
SELECT
  p.id AS product_id,
  p.name AS product_name,
  COUNT(DISTINCT s.order_id) AS order_count,
  COALESCE(SUM(s.quantity), 0) AS total_quantity,
  COALESCE(SUM(s.quantity * s.unit_price), 0) AS sales_amount
FROM products AS p
LEFT JOIN (
  SELECT oi.product_id, oi.order_id, oi.quantity, oi.unit_price
  FROM order_items AS oi
  JOIN orders AS o ON o.id = oi.order_id
  WHERE o.status <> 'cancelled'
) AS s ON s.product_id = p.id
GROUP BY p.id, p.name
```

- サブクエリ `s` は、キャンセルされていない注文の明細だけです。先に絞り込んでから `products` に `LEFT JOIN` するので、売れていない商品も 0 の行として残ります。
- 1 つの注文に同じ商品が複数の明細で入ることがあるため、注文数は `COUNT(DISTINCT s.order_id)` で数えます。
- 売れていない商品は `s` の列がすべて NULL なので、`SUM` を `COALESCE(..., 0)` で 0 にします。
- サンプルデータでは、商品の数と同じ 15 行になり、一度も売れていない商品が 2 つあります。

### 採点で `pg_matviews` を見る理由

通常のビューで作っても、読んだ中身は同じになります。そこで採点用の SELECT は、`pg_matviews`（マテリアライズドビューの一覧）に `mv_product_sales` があるかも列として出し、通常のビューだと値が変わるようにしています。

### 通常のビュー・マテリアライズドビュー・テーブルの使い分け

- ビュー: 常に最新。ただし、読むたびに集計するので重い集計には向かない。
- マテリアライズドビュー: 速い。ただし、更新するまで古い。更新（`REFRESH`）で作り直せるので、定義を 1 か所に持てる。
- `CREATE TABLE AS` のテーブル: 速く、自由に索引を付けられるが、更新は自分で作り直す処理を書く。

### よくある間違い

- **`CREATE VIEW` で作る**: 結果が保存されません。
- **キャンセルの条件を `LEFT JOIN` の `ON` だけに入れる**: キャンセルされた明細が数に入ります。
- **内部結合にする**: 売れていない商品が消えます。

### 方言メモ

MySQL にはマテリアライズドビューがありません。代わりに、集計結果を `CREATE TABLE ... AS SELECT` で作ったテーブルに入れ、定期的に作り直す（またはイベントで更新する）のが一般的です。
