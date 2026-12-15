---
title: 月別・カテゴリ別売上のビュー
course: modeling
order: 9
difficulty: medium
dataset: ec
ordered: true
tags: [CREATE VIEW, GROUP BY, TO_CHAR, ビュー, データモデリング]
statement: |
  月別・カテゴリ別の売上を、いつでも最新の状態で読めるビュー `v_monthly_category_sales` を作ってください。

  - 使うテーブル: `categories`、`products`、`orders`、`order_items`
  - ビュー名は `v_monthly_category_sales`
  - 列は `sales_month`（注文月。`'2025-01'` のような `YYYY-MM` の文字列）、`category_name`（商品が属するカテゴリの名前。親カテゴリにはまとめない）、`sales_amount`（売上金額の合計）の 3 列（この順）
  - 売上金額は、キャンセルされていない注文（`status` が `'cancelled'` 以外）の注文明細の `quantity * unit_price` を合計したもの
  - 売上のない月・カテゴリの組み合わせは含めない
answers:
  postgres: |
    CREATE VIEW v_monthly_category_sales AS
    SELECT
      TO_CHAR(o.ordered_at, 'YYYY-MM') AS sales_month,
      c.name AS category_name,
      SUM(oi.quantity * oi.unit_price) AS sales_amount
    FROM orders AS o
    JOIN order_items AS oi ON oi.order_id = o.id
    JOIN products AS p ON p.id = oi.product_id
    JOIN categories AS c ON c.id = p.category_id
    WHERE o.status <> 'cancelled'
    GROUP BY TO_CHAR(o.ordered_at, 'YYYY-MM'), c.name
check: |
  SELECT sales_month, category_name, sales_amount
  FROM v_monthly_category_sales
  ORDER BY sales_month, category_name
wrongAnswers:
  - sql: |
      CREATE VIEW v_monthly_category_sales AS
      SELECT
        TO_CHAR(o.ordered_at, 'YYYY-MM') AS sales_month,
        c.name AS category_name,
        SUM(oi.quantity * oi.unit_price) AS sales_amount
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      JOIN products AS p ON p.id = oi.product_id
      JOIN categories AS c ON c.id = p.category_id
      GROUP BY TO_CHAR(o.ordered_at, 'YYYY-MM'), c.name
    reason: 'キャンセルされた注文を除いていないため、売上が実際より多くなる'
  - sql: |
      CREATE VIEW v_monthly_category_sales AS
      SELECT
        TO_CHAR(o.ordered_at, 'YYYY-MM') AS sales_month,
        c.name AS category_name,
        SUM(oi.quantity * p.price) AS sales_amount
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      JOIN products AS p ON p.id = oi.product_id
      JOIN categories AS c ON c.id = p.category_id
      WHERE o.status <> 'cancelled'
      GROUP BY TO_CHAR(o.ordered_at, 'YYYY-MM'), c.name
    reason: '単価に商品マスタの現在の価格（`products.price`）を使っているため、注文時点の単価と違う商品では売上が合わない。注文明細の `unit_price` を使う'
  - sql: |
      CREATE VIEW v_monthly_category_sales AS
      SELECT
        TO_CHAR(o.ordered_at, 'YYYY-MM') AS sales_month,
        c.name AS category_name,
        SUM(oi.quantity * oi.unit_price) AS sales_amount
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      JOIN products AS p ON p.id = oi.product_id
      JOIN categories AS c ON c.id = p.category_id
      WHERE o.status <> 'cancelled'
      GROUP BY TO_CHAR(o.ordered_at, 'YYYY-MM'), c.name
      HAVING SUM(oi.quantity * oi.unit_price) >= 10000
    reason: '指定にない `HAVING` で、売上の小さい月・カテゴリの行を捨てている。ビューは集計の定義だけを持たせ、絞り込みは読む側が行う'
hints:
  - 'ビューは `CREATE VIEW ビュー名 AS SELECT ...` で作ります。中身は、普通の集計の SELECT です。'
  - "月の文字列は `TO_CHAR(ordered_at, 'YYYY-MM')` で作れます。`GROUP BY` にも同じ式を書きます。"
---

## 解説

### 考え方

ビューは、SELECT に名前を付けて保存したものです。テーブルのように読めますが、データそのものは持たず、読むたびに元のテーブルから計算されます。「月別・カテゴリ別の売上」のようによく使う集計を、ビューにしておけば、毎回同じ長い SQL を書かずに済みます。

### 模範解答の説明

```sql
CREATE VIEW v_monthly_category_sales AS
SELECT
  TO_CHAR(o.ordered_at, 'YYYY-MM') AS sales_month,
  c.name AS category_name,
  SUM(oi.quantity * oi.unit_price) AS sales_amount
FROM orders AS o
JOIN order_items AS oi ON oi.order_id = o.id
JOIN products AS p ON p.id = oi.product_id
JOIN categories AS c ON c.id = p.category_id
WHERE o.status <> 'cancelled'
GROUP BY TO_CHAR(o.ordered_at, 'YYYY-MM'), c.name
```

- `TO_CHAR(日付, 'YYYY-MM')` で、`2025-01` のような月の文字列を作ります。
- 4 つのテーブルを結合して、キャンセルを除いた明細を月とカテゴリごとに合計します。
- サンプルデータでは 38 行になります（`sales_month` が `2025-01` から `2025-09` まで）。

### テーブルではなくビューにする利点

テーブルとして作った場合、元のデータが変わっても、作った時点の内容のままです。ビューは読むたびに元のテーブルから計算するので、元データが更新されると結果に自動で反映されます。「作り直し忘れ」による古い数字がありません。

一方、データが多いと読むたびに計算するので遅くなります。その場合は、結果を保存する「マテリアライズドビュー」や、定期的に作り直すテーブル（次の問題のようなスナップショット）を使います。速さを取るか、最新さを取るかの設計判断です。

### よくある間違い

- **キャンセルを含める**: 売上が実際より多くなります。ビューの定義に入れておけば、読む側が毎回意識する必要がありません。
- **現在の価格を使う**: 注文時点の金額と合わなくなります。
- **ビューの中で絞りすぎる**: 読む側が使う可能性のある行まで捨てないようにします。

### 方言メモ

`CREATE VIEW` と集計は MySQL でも同じ書き方です。月の文字列は、MySQL では `DATE_FORMAT(o.ordered_at, '%Y-%m')` で作ります。
