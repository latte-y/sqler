---
title: 売上の 3 か月移動平均
course: window
order: 11
difficulty: medium
dataset: ec
ordered: true
tags: [ウィンドウ関数, AVG, 移動平均, ROWS, GROUP BY, CTE, ROUND]
statement: |
  キャンセルされていない注文（`orders.status` が `'cancelled'` 以外）について、月ごとの売上と、その月を含む直近 3 か月の売上の移動平均を求めてください。売上は注文明細の `quantity * unit_price` の合計とします。

  - 出力する列は `month`（`'2025-01'` のような `YYYY-MM` 形式の文字列）、`monthly_sales`（月の売上）、`moving_avg_3m`（3 か月移動平均）の 3 列（この順）
  - 移動平均は、月別売上を月の昇順に並べたとき、その行と直前の 2 行（合計 3 行）の `monthly_sales` の平均
  - 最初の月は 1 か月分、2 番目の月は 2 か月分の平均になる（3 か月分そろわない月も出力する）
  - 注文のある月だけを対象に行を並べる（注文のない月は行がなく、飛ばして数える）
  - `moving_avg_3m` は小数第 1 位まで（四捨五入）にする
  - 注文明細が 1 行もない注文は売上に含まれない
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
    )
    SELECT
      month,
      monthly_sales,
      ROUND(
        AVG(monthly_sales) OVER (
          ORDER BY month
          ROWS BETWEEN 2 PRECEDING AND CURRENT ROW
        ),
        1
      ) AS moving_avg_3m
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
        WHERE o.status <> 'cancelled'
        GROUP BY TO_CHAR(o.ordered_at, 'YYYY-MM')
      )
      SELECT
        month,
        monthly_sales,
        ROUND(AVG(monthly_sales) OVER (ORDER BY month), 1) AS moving_avg_3m
      FROM monthly
      ORDER BY month
    reason: フレーム（ROWS BETWEEN ...）を指定していないため、直近 3 か月ではなく「先頭からその月まで」の平均（累計平均）になっている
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
        ROUND(
          AVG(monthly_sales) OVER (
            ORDER BY month
            ROWS BETWEEN 3 PRECEDING AND CURRENT ROW
          ),
          1
        ) AS moving_avg_3m
      FROM monthly
      ORDER BY month
    reason: 「直前の 3 行 + 現在の行」で 4 か月分になっている。現在の行を含めて 3 か月なら、直前は 2 行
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
        ROUND(
          AVG(monthly_sales) OVER (
            ORDER BY month
            ROWS BETWEEN 2 PRECEDING AND CURRENT ROW
          ),
          1
        ) AS moving_avg_3m
      FROM monthly
      ORDER BY month
    reason: キャンセルされた注文を除外しておらず、売上が過大になっている
hints:
  - まず月ごとの売上を `GROUP BY` で求め、その結果に対して `AVG(...) OVER (...)` を使うと考えやすくなります。
  - 「直近 3 か月」は、ウィンドウの範囲（フレーム）で指定します。`ROWS BETWEEN 2 PRECEDING AND CURRENT ROW` は「2 行前から現在の行まで」です。
---

## 解説

### 考え方

移動平均は、「今の行を含む直近 N 行」のように、ずらしながら範囲を決めて平均を取る計算です。ウィンドウ関数では、その範囲をフレーム（`ROWS BETWEEN ... AND ...`）で指定します。

1. 注文と明細を結合し、キャンセルを除いて月ごとに売上を集計する（`GROUP BY`）
2. 月別売上を月順に並べ、各行から見て「2 行前から現在の行まで」の平均を取る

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
  ROUND(
    AVG(monthly_sales) OVER (
      ORDER BY month
      ROWS BETWEEN 2 PRECEDING AND CURRENT ROW
    ),
    1
  ) AS moving_avg_3m
FROM monthly
ORDER BY month
```

- `ROWS BETWEEN 2 PRECEDING AND CURRENT ROW` は「現在の行の 2 行前から、現在の行まで」の合計 3 行をウィンドウにします。
- 最初の月には前の行がなく、2 番目の月には前の行が 1 つしかありません。そのため、先頭の 2 行は 1 行分・2 行分の平均になります（NULL にはなりません）。
- `ROWS` は「行の数」で範囲を決めます。この問題では月ごとに 1 行にまとめているので、「3 行 = 3 か月」になります。注文のない月があると行自体がなくなるため、その場合は飛ばして数えることになります。

### よくある間違い

- フレームを指定しない: `ORDER BY` だけを付けると、既定のフレームは「先頭から現在の行まで」になり、累計の平均になります。
- 行数を数え間違える: `3 PRECEDING` だと現在の行と合わせて 4 行です。「現在の行を含めて 3 行」なら `2 PRECEDING` です。
- キャンセルの除外忘れ: 条件は `WHERE` に書きます。

### 方言メモ

MySQL 8.0 以降でも `ROWS BETWEEN 2 PRECEDING AND CURRENT ROW` は同じ書き方です。月の文字列は `DATE_FORMAT(ordered_at, '%Y-%m')` で作ります。
