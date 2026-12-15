---
title: カテゴリ別の売上と小計・総計
course: analytics
order: 16
difficulty: medium
dataset: ec
ordered: true
tags: [ROLLUP, GROUP BY, 小計, 自己結合, COALESCE]
statement: |
  親カテゴリ・カテゴリ別の売上の表に、親カテゴリごとの小計の行と、全体の総計の行を付けて、1 つの表で出力してください。

  - 使うテーブル: `categories`、`products`、`orders`、`order_items`
  - 売上は、キャンセルされていない注文（`status` が `'cancelled'` 以外）の注文明細について、`quantity * unit_price` を合計したもの。注文明細のない注文は売上に含まれない
  - 商品が属するカテゴリに親がある（`parent_id` が NULL でない）場合は、その親カテゴリを「親カテゴリ」とし、商品のカテゴリを「カテゴリ」とする。親がない（最上位のカテゴリに直接属している）場合は、親カテゴリもカテゴリもそのカテゴリ自身とする
  - 売上のない親カテゴリ・カテゴリの行は出力しない
  - 出力する列は `parent_category`（親カテゴリ名）、`category`（カテゴリ名）、`sales`（売上）の 3 列（この順）
  - 親カテゴリごとの小計の行は、`category` を NULL にして、その親カテゴリの売上の合計を `sales` に出す。総計の行は、`parent_category` と `category` の両方を NULL にして、全体の売上の合計を `sales` に出す
  - 並び順は `parent_category` の昇順（NULL は最後）、同じ場合は `category` の昇順（NULL は最後）。名前は文字の並び順（文字コード順）で比べる
answers:
  postgres: |
    SELECT
      top.name AS parent_category,
      c.name AS category,
      SUM(oi.quantity * oi.unit_price) AS sales
    FROM orders AS o
    JOIN order_items AS oi ON oi.order_id = o.id
    JOIN products AS p ON p.id = oi.product_id
    JOIN categories AS c ON c.id = p.category_id
    JOIN categories AS top ON top.id = COALESCE(c.parent_id, c.id)
    WHERE o.status <> 'cancelled'
    GROUP BY ROLLUP (top.name, c.name)
    ORDER BY top.name ASC NULLS LAST, c.name ASC NULLS LAST
wrongAnswers:
  - sql: |
      SELECT
        top.name AS parent_category,
        c.name AS category,
        SUM(oi.quantity * oi.unit_price) AS sales
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      JOIN products AS p ON p.id = oi.product_id
      JOIN categories AS c ON c.id = p.category_id
      JOIN categories AS top ON top.id = COALESCE(c.parent_id, c.id)
      WHERE o.status <> 'cancelled'
      GROUP BY top.name, c.name
      ORDER BY top.name ASC NULLS LAST, c.name ASC NULLS LAST
    reason: '`GROUP BY` だけでは、親カテゴリごとの小計と総計の行が出ない。`ROLLUP` を使うと、集計の単位を 1 段ずつ粗くした行（小計・総計）も同時に出せる'
  - sql: |
      SELECT
        top.name AS parent_category,
        c.name AS category,
        SUM(oi.quantity * oi.unit_price) AS sales
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      JOIN products AS p ON p.id = oi.product_id
      JOIN categories AS c ON c.id = p.category_id
      JOIN categories AS top ON top.id = COALESCE(c.parent_id, c.id)
      WHERE o.status <> 'cancelled'
      GROUP BY ROLLUP (c.name, top.name)
      ORDER BY top.name ASC NULLS LAST, c.name ASC NULLS LAST
    reason: '`ROLLUP` の列の順番が逆。`ROLLUP (a, b)` は「右の列から順に NULL にしていく」ので、`(c.name, top.name)` の順だと小計が親カテゴリごとではなくカテゴリごとになる。大きい単位（親カテゴリ）から小さい単位（カテゴリ）の順に書く'
  - sql: |
      SELECT
        top.name AS parent_category,
        c.name AS category,
        SUM(oi.quantity * oi.unit_price) AS sales
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      JOIN products AS p ON p.id = oi.product_id
      JOIN categories AS c ON c.id = p.category_id
      JOIN categories AS top ON top.id = COALESCE(c.parent_id, c.id)
      WHERE o.status <> 'cancelled'
      GROUP BY ROLLUP (top.name, c.name)
      ORDER BY top.name ASC NULLS FIRST, c.name ASC NULLS FIRST
    reason: '並び順で NULL を先にしている。小計・総計の行が、それぞれの先頭や表の先頭に来てしまう。小計は明細の後ろ、総計は表の最後に来るよう、`NULLS LAST` を指定する'
hints:
  - 商品のカテゴリの親は `COALESCE(c.parent_id, c.id)` で決められます。親がなければ自分自身になるので、`categories` をもう一度 `JOIN` して親カテゴリの名前を取ります。
  - '`GROUP BY ROLLUP (親カテゴリ名, カテゴリ名)` と書くと、(親, カテゴリ)・(親)・() の 3 種類の単位の集計が一度に出ます。NULL の行の並びは `ORDER BY ... NULLS LAST` で指定します。'
---

## 解説

レポートでは、明細の集計の下に「小計」や「総計」の行を付けた表がよく求められます。`GROUP BY` だけで書くと、小計・総計は別のクエリで求めて `UNION ALL` でつなぐ必要があります。`ROLLUP` を使えば、1 回の集計で明細・小計・総計がまとめて出ます。

### 考え方

1. 商品のカテゴリから、親カテゴリを決める（親がなければ自分自身。`COALESCE(c.parent_id, c.id)`）
2. キャンセル以外の注文の明細を、親カテゴリ・カテゴリごとに合計する
3. `GROUP BY ROLLUP (親カテゴリ名, カテゴリ名)` で、右の列から順に「まとめた」行を足す
4. 小計の行・総計の行に出る NULL を並び順で最後にする

### 模範解答の説明

```sql
SELECT
  top.name AS parent_category,
  c.name AS category,
  SUM(oi.quantity * oi.unit_price) AS sales
FROM orders AS o
JOIN order_items AS oi ON oi.order_id = o.id
JOIN products AS p ON p.id = oi.product_id
JOIN categories AS c ON c.id = p.category_id
JOIN categories AS top ON top.id = COALESCE(c.parent_id, c.id)
WHERE o.status <> 'cancelled'
GROUP BY ROLLUP (top.name, c.name)
ORDER BY top.name ASC NULLS LAST, c.name ASC NULLS LAST
```

- `ROLLUP (top.name, c.name)` は、`(top.name, c.name)`・`(top.name)`・`()` の 3 つの単位で集計し、結果を 1 つの表にまとめます。まとめた列は NULL で表されます。
- `(top.name)` の行が親カテゴリごとの小計（`category` が NULL）、`()` の行が総計（両方 NULL）です。
- 最上位のカテゴリに直接属する商品（例: 食品や、サンプルデータの「ファッション」）は、親カテゴリ名とカテゴリ名が同じ行になり、その親カテゴリの小計と同じ金額の行が 2 行続きます。これは仕様どおりです。
- `ORDER BY` の `NULLS LAST` で、小計は各親カテゴリの明細の後ろ、総計は表の最後に並びます。

サンプルデータでは 10 行になります。「家電」は、オーディオ 347,520、パソコン周辺機器 79,160、家電 39,800 のあとに、小計 466,480 の行が続きます。最後の行が総計で、633,120 です。

### よくある間違い

- **小計と総計を出さない**: `GROUP BY` だけでは出ません。
- **`ROLLUP` の列の順番を逆にする**: 小計の単位が変わります。大きい単位から書きます。
- **NULL の並びを考えない**: PostgreSQL は昇順なら NULL が最後に来ますが、`NULLS FIRST` を付けると先頭になります。仕様で並びを決めるときは明示します。

### 方言メモ

MySQL では `GROUP BY top.name, c.name WITH ROLLUP` の書き方をします。PostgreSQL の `ROLLUP (a, b)` と同じく、小計・総計の行ができます。`NULLS LAST` は MySQL にないため、`ORDER BY top.name IS NULL, top.name, c.name IS NULL, c.name` のように書きます。
