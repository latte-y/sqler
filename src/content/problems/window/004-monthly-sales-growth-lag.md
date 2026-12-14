---
title: 前月比で見る売上
course: window
order: 4
difficulty: hard
dataset: ec
ordered: true
tags: [ウィンドウ関数, LAG, 前月比, CTE, ROUND]
statement: |
  キャンセルされていない注文（`orders.status` が `'cancelled'` 以外）の月別売上（注文明細の `quantity * unit_price` の合計）と、前月と比べた増減率（%）を求めてください。

  - 出力する列は `month`（`'2025-01'` のような `YYYY-MM` 形式の文字列）、`monthly_sales`（月の売上）、`prev_sales`（前月の売上）、`growth_rate`（増減率）の 4 列（この順）
  - 増減率は `(当月 - 前月) / 前月 * 100` を小数第 1 位に四捨五入（ROUND）した値とする。例: 前月 10,000 円、当月 12,345 円なら `23.5`
  - 最初の月は前月がないので、`prev_sales` と `growth_rate` は NULL のままでよい
  - 前月は、出力される行の 1 つ前の月とする（注文のない月があっても、その月を 0 円の月として補わない）。注文明細のない注文は売上に含まれない
  - 並び順は `month` の昇順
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
    ),
    with_prev AS (
      SELECT
        month,
        monthly_sales,
        LAG(monthly_sales) OVER (ORDER BY month) AS prev_sales
      FROM monthly
    )
    SELECT
      month,
      monthly_sales,
      prev_sales,
      ROUND((monthly_sales - prev_sales) * 100.0 / prev_sales, 1) AS growth_rate
    FROM with_prev
    ORDER BY month
wrongAnswers:
  - sql: |
      WITH monthly AS (
        SELECT
          TO_CHAR(o.ordered_at, 'YYYY-MM') AS month,
          SUM(oi.quantity * oi.unit_price) AS monthly_sales
        FROM orders AS o
        JOIN order_items AS oi ON oi.order_id = o.id
        WHERE o.status <> 'cancelled'
        GROUP BY TO_CHAR(o.ordered_at, 'YYYY-MM')
      ),
      with_prev AS (
        SELECT
          month,
          monthly_sales,
          LAG(monthly_sales) OVER (ORDER BY month) AS prev_sales
        FROM monthly
      )
      SELECT
        month,
        monthly_sales,
        prev_sales,
        ROUND((monthly_sales - prev_sales) * 100.0 / monthly_sales, 1) AS growth_rate
      FROM with_prev
      ORDER BY month
    reason: 前月ではなく当月の売上で割っており、増減率の分母が違う
  - sql: |
      WITH monthly AS (
        SELECT
          TO_CHAR(o.ordered_at, 'YYYY-MM') AS month,
          SUM(oi.quantity * oi.unit_price) AS monthly_sales
        FROM orders AS o
        JOIN order_items AS oi ON oi.order_id = o.id
        WHERE o.status <> 'cancelled'
        GROUP BY TO_CHAR(o.ordered_at, 'YYYY-MM')
      ),
      with_prev AS (
        SELECT
          month,
          monthly_sales,
          LAG(monthly_sales) OVER (ORDER BY month DESC) AS prev_sales
        FROM monthly
      )
      SELECT
        month,
        monthly_sales,
        prev_sales,
        ROUND((monthly_sales - prev_sales) * 100.0 / prev_sales, 1) AS growth_rate
      FROM with_prev
      ORDER BY month
    reason: OVER の ORDER BY が降順のため、LAG が前月ではなく翌月の売上を取ってしまう
  - sql: |
      WITH monthly AS (
        SELECT
          TO_CHAR(o.ordered_at, 'YYYY-MM') AS month,
          SUM(oi.quantity * oi.unit_price) AS monthly_sales
        FROM orders AS o
        JOIN order_items AS oi ON oi.order_id = o.id
        WHERE o.status <> 'cancelled'
        GROUP BY TO_CHAR(o.ordered_at, 'YYYY-MM')
      ),
      with_prev AS (
        SELECT
          month,
          monthly_sales,
          LAG(monthly_sales) OVER (ORDER BY month) AS prev_sales
        FROM monthly
      )
      SELECT
        month,
        monthly_sales,
        prev_sales,
        ROUND((monthly_sales - prev_sales) * 100.0 / prev_sales, 0) AS growth_rate
      FROM with_prev
      ORDER BY month
    reason: 丸めの桁が違い、小数第 1 位ではなく整数に四捨五入している
hints:
  - 「1 行前の値」を取り出すウィンドウ関数は `LAG(列) OVER (ORDER BY ...)` です。
  - まず月別売上を CTE で作り、次の段階で `LAG` を使うと整理しやすくなります。
  - 整数どうしの割り算は小数にならない DBMS があります。`100.0` を掛けて小数で計算します。
---

## 解説

### 考え方

前月比を出すには、各行に「前月の売上」を横に並べる必要があります。これを行う関数が `LAG` です。`LAG(列) OVER (ORDER BY 並び順)` は、並び順で 1 つ前の行の値を返します。そこから先は普通の四則演算です。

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
),
with_prev AS (
  SELECT
    month,
    monthly_sales,
    LAG(monthly_sales) OVER (ORDER BY month) AS prev_sales
  FROM monthly
)
SELECT
  month,
  monthly_sales,
  prev_sales,
  ROUND((monthly_sales - prev_sales) * 100.0 / prev_sales, 1) AS growth_rate
FROM with_prev
ORDER BY month
```

- 1 つ目の CTE `monthly` で月別売上を作ります。
- 2 つ目の CTE `with_prev` で `LAG` により前月の売上を足します。最初の月には前の行がないので NULL になります。
- 最後の `SELECT` で増減率を計算します。`prev_sales` が NULL の行は、計算結果も NULL になります（NULL を含む算術演算は NULL）。
- `LAG` はその場で計算結果を別の計算式の中に入れ子にもできますが、CTE で段階を分けるほうが読みやすく、検算もしやすくなります。

### よくある間違い

- 分母を取り違える: 「前月比」の基準は前月です。当月の売上で割ると別の指標（当月に占める増減の割合）になります。
- **`LAG` の並び順を逆にする**: `OVER (ORDER BY month DESC)` にすると、1 つ前の行が「翌月」になります。
- **整数除算**: 列がともに整数で、`100.0` のような小数を掛けていないと、DBMS によっては小数以下が切り捨てられます。
- **月が連続していない場合**: `LAG` は「前の行」であって「前の月」ではありません。注文のない月があると、飛んだ月どうしで比べてしまいます。このデータでは各月に注文がありますが、実務では月のカレンダーを別に用意して結合することがあります。

### 方言メモ

`LAG` は MySQL 8.0 以降・BigQuery でも同じ書き方です。月の文字列化は、MySQL では `DATE_FORMAT(ordered_at, '%Y-%m')`、BigQuery では `FORMAT_DATE('%Y-%m', ordered_at)` を使います。
