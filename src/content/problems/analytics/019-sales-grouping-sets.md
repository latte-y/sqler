---
title: 親カテゴリ別・月別・全体の売上を 1 つの表に
course: analytics
order: 19
difficulty: hard
dataset: ec
ordered: true
tags: [GROUPING SETS, GROUPING, GROUP BY, 自己結合, COALESCE, TO_CHAR]
statement: |
  売上を「親カテゴリ別」「月別」「全体」の 3 つの単位で集計し、1 つの表にまとめて出力してください。3 つの集計は、別々のクエリをつなぐのではなく、1 回の集計で出すことを想定しています。

  - 使うテーブル: `categories`、`products`、`orders`、`order_items`
  - 売上は、キャンセルされていない注文（`status` が `'cancelled'` 以外）の注文明細について、`quantity * unit_price` を合計したもの。注文明細のない注文は売上に含まれない
  - 親カテゴリは、商品が属するカテゴリに親がある（`parent_id` が NULL でない）場合はその親カテゴリ、親がない（最上位のカテゴリに直接属している）場合はそのカテゴリ自身
  - 月は、注文日 `ordered_at` の年月（`'YYYY-MM'` の文字列）
  - 売上のない親カテゴリ・月の行は出力しない
  - 出力する列は `breakdown`（集計の単位）、`key`（その単位での値）、`sales`（売上）の 3 列（この順）
  - `breakdown` は、親カテゴリ別の行は `'category'`、月別の行は `'month'`、全体の行は `'total'`。`key` は、それぞれ親カテゴリ名、`'YYYY-MM'` の文字列、全体の行は NULL
  - 並び順は `breakdown` を `'category'` → `'month'` → `'total'` の順にし、同じ場合は `key` の昇順（名前や年月の文字の並び順）
answers:
  postgres: |
    SELECT
      CASE
        WHEN GROUPING(top.name) = 0 THEN 'category'
        WHEN GROUPING(TO_CHAR(o.ordered_at, 'YYYY-MM')) = 0 THEN 'month'
        ELSE 'total'
      END AS breakdown,
      COALESCE(top.name, TO_CHAR(o.ordered_at, 'YYYY-MM')) AS key,
      SUM(oi.quantity * oi.unit_price) AS sales
    FROM orders AS o
    JOIN order_items AS oi ON oi.order_id = o.id
    JOIN products AS p ON p.id = oi.product_id
    JOIN categories AS c ON c.id = p.category_id
    JOIN categories AS top ON top.id = COALESCE(c.parent_id, c.id)
    WHERE o.status <> 'cancelled'
    GROUP BY GROUPING SETS (
      (top.name),
      (TO_CHAR(o.ordered_at, 'YYYY-MM')),
      ()
    )
    ORDER BY
      CASE
        WHEN GROUPING(top.name) = 0 THEN 1
        WHEN GROUPING(TO_CHAR(o.ordered_at, 'YYYY-MM')) = 0 THEN 2
        ELSE 3
      END,
      key
wrongAnswers:
  - sql: |
      SELECT 'category' AS breakdown, top.name AS key, SUM(oi.quantity * oi.unit_price) AS sales
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      JOIN products AS p ON p.id = oi.product_id
      JOIN categories AS c ON c.id = p.category_id
      JOIN categories AS top ON top.id = COALESCE(c.parent_id, c.id)
      WHERE o.status <> 'cancelled'
      GROUP BY top.name
      UNION ALL
      SELECT 'month', TO_CHAR(o.ordered_at, 'YYYY-MM'), SUM(oi.quantity * oi.unit_price)
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      WHERE o.status <> 'cancelled'
      GROUP BY TO_CHAR(o.ordered_at, 'YYYY-MM')
      ORDER BY 1, 2
    reason: '`UNION ALL` で親カテゴリ別と月別の 2 つの集計だけをつないでいて、全体の行（`breakdown` が `''total''`）が出ない。3 つ目の集計を足し忘れやすい。`GROUPING SETS` なら、`()` を 1 つ足すだけで済む'
  - sql: |
      SELECT
        'category_month' AS breakdown,
        top.name || ' ' || TO_CHAR(o.ordered_at, 'YYYY-MM') AS key,
        SUM(oi.quantity * oi.unit_price) AS sales
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      JOIN products AS p ON p.id = oi.product_id
      JOIN categories AS c ON c.id = p.category_id
      JOIN categories AS top ON top.id = COALESCE(c.parent_id, c.id)
      WHERE o.status <> 'cancelled'
      GROUP BY GROUPING SETS ((top.name, TO_CHAR(o.ordered_at, 'YYYY-MM')))
      ORDER BY key
    reason: '`GROUPING SETS ((a, b))` のように、1 つの組に 2 つの列を入れると、「親カテゴリ × 月」の 1 種類の集計になる。親カテゴリ別・月別・全体という 3 つの別々の集計にするには、`((a), (b), ())` のように組を分けて書く'
  - sql: |
      SELECT
        CASE
          WHEN GROUPING(top.name) = 0 THEN 'category'
          WHEN GROUPING(TO_CHAR(o.ordered_at, 'YYYY-MM')) = 0 THEN 'month'
          ELSE 'total'
        END AS breakdown,
        COALESCE(top.name, TO_CHAR(o.ordered_at, 'YYYY-MM')) AS key,
        SUM(oi.quantity * oi.unit_price) AS sales
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      JOIN products AS p ON p.id = oi.product_id
      JOIN categories AS c ON c.id = p.category_id
      JOIN categories AS top ON top.id = COALESCE(c.parent_id, c.id)
      GROUP BY GROUPING SETS (
        (top.name),
        (TO_CHAR(o.ordered_at, 'YYYY-MM')),
        ()
      )
      ORDER BY
        CASE
          WHEN GROUPING(top.name) = 0 THEN 1
          WHEN GROUPING(TO_CHAR(o.ordered_at, 'YYYY-MM')) = 0 THEN 2
          ELSE 3
        END,
        key
    reason: 'キャンセルされた注文を除く条件（`WHERE o.status <> ''cancelled''`）がない。キャンセルの売上まで入ってしまい、どの行も売上が大きくなる'
hints:
  - '`GROUP BY GROUPING SETS ((親カテゴリ名), (月), ())` と書くと、親カテゴリ別・月別・全体の 3 つの集計が一度に出ます。`()` は「どの列でも分けない」全体の集計です。'
  - '行の種類は `GROUPING(親カテゴリ名)` と `GROUPING(月)` で判定し、`CASE` で `''category''`・`''month''`・`''total''` を付けます。`key` は `COALESCE(親カテゴリ名, 月)` で作れます（全体の行は両方 NULL なので NULL のまま）。'
---

## 解説

親カテゴリ別・月別・全体の 3 種類の集計を 1 つの表にしたいとき、`UNION ALL` で 3 つの `GROUP BY` をつなぐ書き方もあります。`GROUPING SETS` を使えば、同じ結果を、表を 1 回読むだけで出せます。

### 考え方

1. 親カテゴリは `COALESCE(c.parent_id, c.id)` で決める（親がなければ自分自身）
2. `GROUP BY GROUPING SETS ((親カテゴリ名), (月), ())` で、3 つの単位の集計を一度に出す
3. 行がどの集計から来たかは、`GROUPING()` で判定して `breakdown` を付ける
4. `key` は、親カテゴリ名か月（どちらか一方だけが NULL でない）。全体の行は両方 NULL なので NULL のまま

### 模範解答の説明

```sql
SELECT
  CASE
    WHEN GROUPING(top.name) = 0 THEN 'category'
    WHEN GROUPING(TO_CHAR(o.ordered_at, 'YYYY-MM')) = 0 THEN 'month'
    ELSE 'total'
  END AS breakdown,
  COALESCE(top.name, TO_CHAR(o.ordered_at, 'YYYY-MM')) AS key,
  SUM(oi.quantity * oi.unit_price) AS sales
FROM orders AS o
JOIN order_items AS oi ON oi.order_id = o.id
JOIN products AS p ON p.id = oi.product_id
JOIN categories AS c ON c.id = p.category_id
JOIN categories AS top ON top.id = COALESCE(c.parent_id, c.id)
WHERE o.status <> 'cancelled'
GROUP BY GROUPING SETS (
  (top.name),
  (TO_CHAR(o.ordered_at, 'YYYY-MM')),
  ()
)
ORDER BY
  CASE
    WHEN GROUPING(top.name) = 0 THEN 1
    WHEN GROUPING(TO_CHAR(o.ordered_at, 'YYYY-MM')) = 0 THEN 2
    ELSE 3
  END,
  key
```

- `GROUPING SETS` には、集計したい単位を 1 つずつ括弧で書きます。`(top.name)` は親カテゴリ別、`(月)` は月別、`()` は全体です。
- `GROUPING(top.name) = 0` は、その行で親カテゴリが集計の単位に使われている（まとめられていない）ことを表します。親カテゴリ別の行だけがこれに当てはまります。月別の行は、親カテゴリはまとめられ、月は使われています。全体の行は、どちらもまとめられています。
- 親カテゴリ別・月別・全体の 3 つの集計を `UNION ALL` でつなぐと、`orders` などの表を 3 回読むことになります。`GROUPING SETS` は 1 回の読み込みで済み、結合や `WHERE` の条件も 1 か所に書けます。

サンプルデータでは 13 行になります。親カテゴリ別が 3 行（ファッション 55,360、家電 466,480、本・雑誌 111,280）、月別が 9 行（2025-01 から 2025-09）、全体が 1 行（633,120）です。

### よくある間違い

- **全体の行を忘れる**: `UNION ALL` で書くと、3 つ目の集計の足し忘れが起きやすい。
- **1 つの組に 2 つの列を書く**: `((a, b))` は「a × b」の 1 種類の集計です。
- **キャンセル除外を忘れる**: `WHERE` に条件を書きます。

### 方言メモ

PostgreSQL の `GROUPING SETS` と `GROUPING()` の書き方です。MySQL の `GROUP BY ... WITH ROLLUP` の書き方では、この問題のような「親カテゴリ別・月別・全体」を 1 つの `GROUP BY` で出すことはできません。どの DB でも書けるのは `UNION ALL` で、集計の単位ごとに `GROUP BY` のクエリを書いて、`breakdown` の値を固定で付けてつなぎます。`TO_CHAR(ordered_at, 'YYYY-MM')` は、MySQL では `DATE_FORMAT(ordered_at, '%Y-%m')` と書きます。
