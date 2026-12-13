---
title: カテゴリ階層を平らにする
course: modeling
order: 2
difficulty: medium
dataset: ec
ordered: true
tags: [CREATE TABLE AS, 自己結合, COALESCE, ディメンション, データモデリング]
statement: |
  カテゴリは `categories.parent_id` による 2 階層の構造になっています。商品のディメンションに親カテゴリの名前も持たせて、階層をたどらなくても親カテゴリ別の集計ができるテーブル `dim_product` を作ってください。

  - テーブル名は `dim_product`
  - 列は `product_id`（商品ID）、`product_name`（商品名）、`category_name`（商品が属するカテゴリの名前）、`parent_category_name`（その親カテゴリの名前）の 4 列（この順）
  - 商品のカテゴリが最上位カテゴリ（`parent_id` が NULL）の場合、`parent_category_name` にはそのカテゴリ自身の名前を入れる（NULL にしない）
  - 行は商品 1 件につき 1 行。一度も売れていない商品も含める
answers:
  postgres: |
    CREATE TABLE dim_product AS
    SELECT
      p.id AS product_id,
      p.name AS product_name,
      c.name AS category_name,
      COALESCE(parent.name, c.name) AS parent_category_name
    FROM products AS p
    JOIN categories AS c ON c.id = p.category_id
    LEFT JOIN categories AS parent ON parent.id = c.parent_id
check: |
  SELECT product_id, product_name, category_name, parent_category_name
  FROM dim_product
  ORDER BY product_id
wrongAnswers:
  - sql: |
      CREATE TABLE dim_product AS
      SELECT
        p.id AS product_id,
        p.name AS product_name,
        c.name AS category_name,
        parent.name AS parent_category_name
      FROM products AS p
      JOIN categories AS c ON c.id = p.category_id
      JOIN categories AS parent ON parent.id = c.parent_id
    reason: '親カテゴリを `INNER JOIN` しているため、最上位カテゴリに直接属する商品（親がない）が落ちる。階層の途中が欠けるデータでは `LEFT JOIN` にする'
  - sql: |
      CREATE TABLE dim_product AS
      SELECT
        p.id AS product_id,
        p.name AS product_name,
        c.name AS category_name,
        parent.name AS parent_category_name
      FROM products AS p
      JOIN categories AS c ON c.id = p.category_id
      LEFT JOIN categories AS parent ON parent.id = c.parent_id
    reason: '`LEFT JOIN` にしたので商品は残るが、最上位カテゴリの商品の `parent_category_name` が NULL のまま。NULL だと親カテゴリ別の集計で「名前のないグループ」になってしまう。`COALESCE` で自分自身の名前を入れる'
  - sql: |
      CREATE TABLE dim_product AS
      SELECT
        p.id AS product_id,
        p.name AS product_name,
        c.name AS category_name,
        COALESCE(parent.name, c.name) AS parent_category_name
      FROM categories AS c
      JOIN products AS p ON p.category_id = c.id
      JOIN categories AS parent ON parent.id = COALESCE(c.parent_id, c.id)
      JOIN order_items AS oi ON oi.product_id = p.id
    reason: '売上の明細と結合しているため、一度も売れていない商品が落ち、売れた商品は明細の数だけ行が重複する。ディメンションは商品 1 件につき 1 行にする'
hints:
  - '同じ `categories` テーブルを 2 回使います。1 つは商品のカテゴリ、もう 1 つはその親カテゴリです（自己結合）。'
  - '最上位カテゴリは `parent_id` が NULL なので、親カテゴリは `LEFT JOIN` で結合し、`COALESCE(親の名前, 自分の名前)` で埋めます。'
---

## 解説

### 考え方

`categories` は `parent_id` で親を指す階層構造です。このままだと「親カテゴリ別の売上」を出すたびに、自己結合で階層をたどる必要があります。ディメンションを作る時点で親の名前も持たせておけば（階層の「平坦化」）、分析する側は `GROUP BY parent_category_name` と書くだけで済みます。

### 模範解答の説明

```sql
CREATE TABLE dim_product AS
SELECT
  p.id AS product_id,
  p.name AS product_name,
  c.name AS category_name,
  COALESCE(parent.name, c.name) AS parent_category_name
FROM products AS p
JOIN categories AS c ON c.id = p.category_id
LEFT JOIN categories AS parent ON parent.id = c.parent_id
```

- `categories` を `c`（商品のカテゴリ）と `parent`（その親）として 2 回結合します。
- 親がないカテゴリの商品は `parent` が NULL になるので、`COALESCE` で自分自身のカテゴリ名を入れます。サンプルデータには「家電」「ファッション」のように最上位カテゴリへ直接属する商品があり、`COALESCE` を外すと、この 3 商品の `parent_category_name` が NULL になります。
- 結果は `products` と同じ 15 行のままです。

### なぜ NULL ではなく自分の名前にするのか

親がない場合に NULL のままだと、`GROUP BY parent_category_name` で NULL のグループができ、ダッシュボードで「（空欄）」のように見えます。「最上位は自分が親」とルールを決めて埋めておけば、親カテゴリ別の集計がすべての商品を漏れなく拾えます。この「どう埋めるか」はデータの意味に合わせて決める設計判断で、今回は集計しやすさを優先しました。

### よくある間違い

- **親を `INNER JOIN` する**: 最上位カテゴリの商品が消えます。
- **`COALESCE` を忘れる**: 最上位の商品の親カテゴリが NULL になります。
- **売上の明細と結合する**: 商品の行が重複したり、売れていない商品が消えたりします。ディメンションは商品だけで作ります。

### 方言メモ

自己結合、`LEFT JOIN`、`COALESCE`、`CREATE TABLE ... AS SELECT` は MySQL でも同じ書き方で動きます。
