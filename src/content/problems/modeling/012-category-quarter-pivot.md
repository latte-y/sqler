---
title: カテゴリ × 四半期の売上（横持ち）
course: modeling
order: 12
difficulty: medium
dataset: ec
ordered: true
tags: [CREATE TABLE AS, ピボット, FILTER, LEFT JOIN, COALESCE, データモデリング]
statement: |
  月次レポートや BI の表でそのまま使えるよう、縦に並んだ売上を四半期ごとの列に広げた横持ちのテーブル `category_quarter_sales` を作ってください（ピボット）。

  - テーブル名は `category_quarter_sales`
  - 列は次の 6 列（この順）
    - `category_id`: カテゴリID
    - `category_name`: カテゴリ名（親カテゴリにはまとめず、商品が直接属するカテゴリで数える）
    - `q1_sales`: 2025 年 1〜3 月の売上金額
    - `q2_sales`: 2025 年 4〜6 月の売上金額
    - `q3_sales`: 2025 年 7〜9 月の売上金額
    - `q4_sales`: 2025 年 10〜12 月の売上金額
  - 売上金額は、キャンセルされていない注文（`status` が `'cancelled'` 以外）の注文明細の `quantity * unit_price` の合計。売上のない四半期は 0
  - 行は `categories` の全カテゴリ 1 つにつき 1 行。商品がない・売上がないカテゴリも 1 行出し、4 列とも 0 にする
answers:
  postgres: |
    CREATE TABLE category_quarter_sales AS
    SELECT
      c.id AS category_id,
      c.name AS category_name,
      COALESCE(SUM(oi.quantity * oi.unit_price) FILTER (
        WHERE o.ordered_at >= DATE '2025-01-01' AND o.ordered_at < DATE '2025-04-01'), 0) AS q1_sales,
      COALESCE(SUM(oi.quantity * oi.unit_price) FILTER (
        WHERE o.ordered_at >= DATE '2025-04-01' AND o.ordered_at < DATE '2025-07-01'), 0) AS q2_sales,
      COALESCE(SUM(oi.quantity * oi.unit_price) FILTER (
        WHERE o.ordered_at >= DATE '2025-07-01' AND o.ordered_at < DATE '2025-10-01'), 0) AS q3_sales,
      COALESCE(SUM(oi.quantity * oi.unit_price) FILTER (
        WHERE o.ordered_at >= DATE '2025-10-01' AND o.ordered_at < DATE '2026-01-01'), 0) AS q4_sales
    FROM categories AS c
    LEFT JOIN products AS p ON p.category_id = c.id
    LEFT JOIN order_items AS oi ON oi.product_id = p.id
    LEFT JOIN orders AS o ON o.id = oi.order_id AND o.status <> 'cancelled'
    GROUP BY c.id, c.name
check: |
  SELECT category_id, category_name, q1_sales, q2_sales, q3_sales, q4_sales
  FROM category_quarter_sales
  ORDER BY category_id
wrongAnswers:
  - sql: |
      CREATE TABLE category_quarter_sales AS
      SELECT
        c.id AS category_id,
        c.name AS category_name,
        SUM(oi.quantity * oi.unit_price) FILTER (
          WHERE o.ordered_at >= DATE '2025-01-01' AND o.ordered_at < DATE '2025-04-01') AS q1_sales,
        SUM(oi.quantity * oi.unit_price) FILTER (
          WHERE o.ordered_at >= DATE '2025-04-01' AND o.ordered_at < DATE '2025-07-01') AS q2_sales,
        SUM(oi.quantity * oi.unit_price) FILTER (
          WHERE o.ordered_at >= DATE '2025-07-01' AND o.ordered_at < DATE '2025-10-01') AS q3_sales,
        SUM(oi.quantity * oi.unit_price) FILTER (
          WHERE o.ordered_at >= DATE '2025-10-01' AND o.ordered_at < DATE '2026-01-01') AS q4_sales
      FROM categories AS c
      LEFT JOIN products AS p ON p.category_id = c.id
      LEFT JOIN order_items AS oi ON oi.product_id = p.id
      LEFT JOIN orders AS o ON o.id = oi.order_id AND o.status <> 'cancelled'
      GROUP BY c.id, c.name
    reason: '売上のない四半期が 0 ではなく NULL になっている。`FILTER` や `CASE` で絞った `SUM` は、該当する行がないと NULL を返すので、`COALESCE(..., 0)` で 0 にする'
  - sql: |
      CREATE TABLE category_quarter_sales AS
      SELECT
        c.id AS category_id,
        c.name AS category_name,
        COALESCE(SUM(oi.quantity * oi.unit_price) FILTER (
          WHERE o.ordered_at >= DATE '2025-01-01' AND o.ordered_at < DATE '2025-04-01'), 0) AS q1_sales,
        COALESCE(SUM(oi.quantity * oi.unit_price) FILTER (
          WHERE o.ordered_at >= DATE '2025-04-01' AND o.ordered_at < DATE '2025-07-01'), 0) AS q2_sales,
        COALESCE(SUM(oi.quantity * oi.unit_price) FILTER (
          WHERE o.ordered_at >= DATE '2025-07-01' AND o.ordered_at < DATE '2025-10-01'), 0) AS q3_sales,
        COALESCE(SUM(oi.quantity * oi.unit_price) FILTER (
          WHERE o.ordered_at >= DATE '2025-10-01' AND o.ordered_at < DATE '2026-01-01'), 0) AS q4_sales
      FROM categories AS c
      JOIN products AS p ON p.category_id = c.id
      JOIN order_items AS oi ON oi.product_id = p.id
      JOIN orders AS o ON o.id = oi.order_id AND o.status <> 'cancelled'
      GROUP BY c.id, c.name
    reason: '`JOIN`（内部結合）にしているため、売上のないカテゴリの行が消える。全カテゴリを残すには、`categories` を軸に `LEFT JOIN` でつなぐ'
  - sql: |
      CREATE TABLE category_quarter_sales AS
      SELECT
        c.id AS category_id,
        c.name AS category_name,
        COALESCE(SUM(oi.quantity * oi.unit_price) FILTER (
          WHERE o.ordered_at >= DATE '2025-01-01' AND o.ordered_at < DATE '2025-04-01'), 0) AS q1_sales,
        COALESCE(SUM(oi.quantity * oi.unit_price) FILTER (
          WHERE o.ordered_at >= DATE '2025-04-01' AND o.ordered_at < DATE '2025-07-01'), 0) AS q2_sales,
        COALESCE(SUM(oi.quantity * oi.unit_price) FILTER (
          WHERE o.ordered_at >= DATE '2025-07-01' AND o.ordered_at < DATE '2025-10-01'), 0) AS q3_sales,
        COALESCE(SUM(oi.quantity * oi.unit_price) FILTER (
          WHERE o.ordered_at >= DATE '2025-10-01' AND o.ordered_at < DATE '2026-01-01'), 0) AS q4_sales
      FROM categories AS c
      LEFT JOIN products AS p ON p.category_id = c.id
      LEFT JOIN order_items AS oi ON oi.product_id = p.id
      LEFT JOIN orders AS o ON o.id = oi.order_id
      GROUP BY c.id, c.name
    reason: 'キャンセルされた注文を除いていないため、売上が実際より多くなる'
hints:
  - '`SUM(金額) FILTER (WHERE 条件)` は、条件に合う行だけを合計します。四半期ごとに条件を変えた `SUM` を 4 つ並べると、列が横に広がります。'
  - '全カテゴリを残すには `categories` から `LEFT JOIN` でつなぎます。キャンセルの除外は `WHERE` ではなく `LEFT JOIN` の `ON` に入れないと、カテゴリの行まで消えます。該当がない `SUM` は NULL なので `COALESCE` で 0 にします。'
---

## 解説

### 考え方

ピボットは、行方向に並んでいた値（四半期）を列に広げて、「カテゴリ × 四半期」のような表の形にする操作です。レポートや BI の表は横に並んでいる方が読みやすいので、集計の最後の仕上げとしてよく使います。標準的な書き方は、列ごとに条件を変えた集計（`SUM(...) FILTER (WHERE ...)` または `SUM(CASE WHEN ... THEN ... END)`）を並べる方法です。

### 模範解答の説明

```sql
CREATE TABLE category_quarter_sales AS
SELECT
  c.id AS category_id,
  c.name AS category_name,
  COALESCE(SUM(oi.quantity * oi.unit_price) FILTER (
    WHERE o.ordered_at >= DATE '2025-01-01' AND o.ordered_at < DATE '2025-04-01'), 0) AS q1_sales,
  ...（q2〜q4 も同様）
FROM categories AS c
LEFT JOIN products AS p ON p.category_id = c.id
LEFT JOIN order_items AS oi ON oi.product_id = p.id
LEFT JOIN orders AS o ON o.id = oi.order_id AND o.status <> 'cancelled'
GROUP BY c.id, c.name
```

- `categories` を軸に `LEFT JOIN` を重ねるので、商品がない・売れていないカテゴリも 1 行残ります。
- キャンセルの除外は `LEFT JOIN` の `ON` に入れます。`WHERE` に書くと、結合で NULL になった行まで落ちて、売上のないカテゴリが消えてしまうからです。
- 四半期の範囲は、`>= 開始日 AND < 次の開始日` の形で書くと、日付の端を間違えません。
- 該当する行がない `SUM` は NULL になるので、`COALESCE(..., 0)` で 0 にします。
- サンプルデータでは 8 行（カテゴリ数）になり、売上のない「本・雑誌」「食品」は 4 列とも 0 です。注文が 2025-09 までなので、`q4_sales` はすべて 0 です。

### よくある間違い

- **`COALESCE` を忘れる**: 売上のない四半期が NULL になり、そのままだと後続の計算で NULL が伝わります。
- **`JOIN` で内部結合にする**: 売上のないカテゴリの行が消えます。
- **キャンセルの除外を `WHERE` に書く**: `LEFT JOIN` の意味がなくなり、売上のないカテゴリが消えます。

実務では、列の数（四半期や月）が決まっているときにこの形で作ります。列の数が変わるピボットは、SQL を動的に組み立てるか、BI ツール側で行います。

### 方言メモ

`FILTER (WHERE ...)` は PostgreSQL の書き方で、MySQL にはありません。MySQL では `SUM(CASE WHEN 条件 THEN 金額 END)` と書きます（PostgreSQL でも動きます）。`COALESCE` と `LEFT JOIN` は同じです。
