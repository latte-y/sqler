---
title: 月別売上と累計売上
course: window
order: 3
difficulty: medium
dataset: ec
ordered: true
tags: [ウィンドウ関数, SUM OVER, 累計, GROUP BY, CTE]
statement: |
  キャンセルされていない注文（`orders.status` が `'cancelled'` 以外）について、月ごとの売上と、その月までの累計売上を求めてください。売上は注文明細の `quantity * unit_price` の合計とします。

  - 出力する列は `month`（`'2025-01'` のような `YYYY-MM` 形式の文字列）、`monthly_sales`（月の売上）、`cumulative_sales`（累計売上）の 3 列（この順）
  - 注文明細が 1 行もない注文は売上に含まれない（その月に売上が 0 の月として出力することもしない）
  - 並び順は `month` の昇順
  - 注文のない月は出力しなくてよい
answers:
  postgres: |
    WITH monthly AS (
      SELECT
        TO_CHAR(o.ordered_at, 'YYYY-MM') AS month,
        SUM(oi.quantity * oi.unit_price) AS monthly_sales
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      WHERE o.status <> 'cancelled'
      GROUP BY TO_CHAR(o.ordered_at, 'YYYY-MM')
    )
    SELECT
      month,
      monthly_sales,
      SUM(monthly_sales) OVER (ORDER BY month) AS cumulative_sales
    FROM monthly
    ORDER BY month
wrongAnswers:
  - sql: |
      WITH monthly AS (
        SELECT
          TO_CHAR(o.ordered_at, 'YYYY-MM') AS month,
          SUM(oi.quantity * oi.unit_price) AS monthly_sales
        FROM orders AS o
        JOIN order_items AS oi ON oi.order_id = o.id
        GROUP BY TO_CHAR(o.ordered_at, 'YYYY-MM')
      )
      SELECT
        month,
        monthly_sales,
        SUM(monthly_sales) OVER (ORDER BY month) AS cumulative_sales
      FROM monthly
      ORDER BY month
    reason: キャンセルされた注文を除外しておらず、売上が過大になっている
  - sql: |
      WITH monthly AS (
        SELECT
          TO_CHAR(o.ordered_at, 'YYYY-MM') AS month,
          SUM(oi.quantity * oi.unit_price) AS monthly_sales
        FROM orders AS o
        JOIN order_items AS oi ON oi.order_id = o.id
        WHERE o.status <> 'cancelled'
        GROUP BY TO_CHAR(o.ordered_at, 'YYYY-MM')
      )
      SELECT
        month,
        monthly_sales,
        SUM(monthly_sales) OVER () AS cumulative_sales
      FROM monthly
      ORDER BY month
    reason: OVER に ORDER BY がないため、累計ではなく全期間の合計が全行に入っている
  - sql: |
      SELECT
        TO_CHAR(o.ordered_at, 'YYYY-MM') AS month,
        SUM(oi.quantity) AS monthly_sales,
        SUM(SUM(oi.quantity)) OVER (ORDER BY TO_CHAR(o.ordered_at, 'YYYY-MM')) AS cumulative_sales
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      WHERE o.status <> 'cancelled'
      GROUP BY TO_CHAR(o.ordered_at, 'YYYY-MM')
      ORDER BY month
    reason: 売上金額（数量 × 単価）ではなく数量だけを合計している
hints:
  - まず月ごとの売上を `GROUP BY` で求め、その結果に対してウィンドウ関数を使うと考えやすくなります。
  - 月は `TO_CHAR(ordered_at, 'YYYY-MM')` で文字列にできます。
  - 累計は `SUM(...) OVER (ORDER BY month)` です。`ORDER BY` を付けると「先頭からその行まで」の合計になります。
---

## 解説

### 考え方

累計売上は「月別売上を、古い月から順に足していったもの」です。そこで 2 段階に分けます。

1. 注文と明細を結合し、キャンセルを除いて月ごとに売上を集計する（`GROUP BY`）
2. 月別売上の列に対して、累計のウィンドウ関数を適用する

### 模範解答の説明

```sql
WITH monthly AS (
  SELECT
    TO_CHAR(o.ordered_at, 'YYYY-MM') AS month,
    SUM(oi.quantity * oi.unit_price) AS monthly_sales
  FROM orders AS o
  JOIN order_items AS oi ON oi.order_id = o.id
  WHERE o.status <> 'cancelled'
  GROUP BY TO_CHAR(o.ordered_at, 'YYYY-MM')
)
SELECT
  month,
  monthly_sales,
  SUM(monthly_sales) OVER (ORDER BY month) AS cumulative_sales
FROM monthly
ORDER BY month
```

- `WITH` で「月別売上」という名前を付けた中間結果を作り、その上でウィンドウ関数を使います。
- `SUM(...) OVER (ORDER BY month)` は、`ORDER BY` を指定するとウィンドウ（計算の範囲）の既定値が「先頭の行から現在の行まで」になるため、そのまま累計になります。
- 売上は単価と数量の積です。注文時点の単価は `order_items.unit_price` を使います（`products.price` は現在の価格で、過去の注文とは一致しないことがあります）。

### よくある間違い

- **キャンセルの除外忘れ**: 条件は `WHERE` に書きます。`GROUP BY` より前に絞り込むので、除外した注文は月別売上にも累計にも入りません。
- **`OVER ()` や `OVER (PARTITION BY ...)` だけで済ませる**: `ORDER BY` がなければ累計にならず、全期間（またはグループ全体）の合計が全行に入ります。
- **同じ月が複数行に分かれる**: 月の文字列で `GROUP BY` していれば 1 月 1 行になります。日付のまま `GROUP BY` しないよう注意します。

### 方言メモ

`TO_CHAR` は PostgreSQL（と Oracle）の関数です。MySQL では `DATE_FORMAT(ordered_at, '%Y-%m')`、BigQuery では `FORMAT_DATE('%Y-%m', ordered_at)` を使います。ウィンドウ関数の部分は共通です。
