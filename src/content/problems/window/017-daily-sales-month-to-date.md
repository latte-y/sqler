---
title: 日別売上と月初からの累計
course: window
order: 17
difficulty: medium
dataset: ec
ordered: true
tags: [ウィンドウ関数, SUM OVER, 累計, PARTITION BY, GROUP BY, CTE]
statement: |
  キャンセルされていない注文（`orders.status` が `'cancelled'` 以外）について、注文日ごとの売上と、その月の初めからその日までの累計売上（月初来累計、MTD）を求めてください。実務では、月の売上目標に対して「今日の時点でどこまで来ているか」を日次レポートで見せる場面で使います。累計は月が変わると 0 から数え直します。

  売上は注文明細の `quantity * unit_price` の合計とします。

  - 出力する列は `order_date`（注文日。`orders.ordered_at`）、`daily_sales`（その日の売上）、`mtd_sales`（月初からその日までの累計売上）の 3 列（この順）
  - 並び順は `order_date` の昇順
  - 注文のない日は出力しなくてよい
answers:
  postgres: |
    WITH daily AS (
      SELECT
        o.ordered_at AS order_date,
        SUM(oi.quantity * oi.unit_price) AS daily_sales
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      WHERE o.status <> 'cancelled'
      GROUP BY o.ordered_at
    )
    SELECT
      order_date,
      daily_sales,
      SUM(daily_sales) OVER (
        PARTITION BY TO_CHAR(order_date, 'YYYY-MM')
        ORDER BY order_date
      ) AS mtd_sales
    FROM daily
    ORDER BY order_date
wrongAnswers:
  - sql: |
      WITH daily AS (
        SELECT
          o.ordered_at AS order_date,
          SUM(oi.quantity * oi.unit_price) AS daily_sales
        FROM orders AS o
        JOIN order_items AS oi ON oi.order_id = o.id
        WHERE o.status <> 'cancelled'
        GROUP BY o.ordered_at
      )
      SELECT
        order_date,
        daily_sales,
        SUM(daily_sales) OVER (ORDER BY order_date) AS mtd_sales
      FROM daily
      ORDER BY order_date
    reason: PARTITION BY がなく、月が変わっても 0 に戻らない。期間の最初からの累計になってしまう
  - sql: |
      WITH daily AS (
        SELECT
          o.ordered_at AS order_date,
          SUM(oi.quantity * oi.unit_price) AS daily_sales
        FROM orders AS o
        JOIN order_items AS oi ON oi.order_id = o.id
        WHERE o.status <> 'cancelled'
        GROUP BY o.ordered_at
      )
      SELECT
        order_date,
        daily_sales,
        SUM(daily_sales) OVER (PARTITION BY TO_CHAR(order_date, 'YYYY-MM')) AS mtd_sales
      FROM daily
      ORDER BY order_date
    reason: OVER に ORDER BY がないため、日ごとの累計ではなく、その月の合計が月内の全行に入っている
  - sql: |
      WITH daily AS (
        SELECT
          o.ordered_at AS order_date,
          SUM(oi.quantity * oi.unit_price) AS daily_sales
        FROM orders AS o
        JOIN order_items AS oi ON oi.order_id = o.id
        GROUP BY o.ordered_at
      )
      SELECT
        order_date,
        daily_sales,
        SUM(daily_sales) OVER (
          PARTITION BY TO_CHAR(order_date, 'YYYY-MM')
          ORDER BY order_date
        ) AS mtd_sales
      FROM daily
      ORDER BY order_date
    reason: キャンセルされた注文を除外しておらず、売上と累計が過大になっている
hints:
  - まず日ごとの売上を `GROUP BY` で求め、その結果に累計のウィンドウ関数を使います。
  - 月ごとに累計を数え直すには、`PARTITION BY` に月（`TO_CHAR(order_date, 'YYYY-MM')`）を指定します。
---

## 解説

### 考え方

月初来累計（MTD、Month To Date）は、「月の 1 日から、その日までの売上の合計」です。通常の累計との違いは、月が変わったら 0 から数え直すことです。ウィンドウ関数では、この「数え直す」を `PARTITION BY` で表します。

1. 注文と明細を結合し、キャンセルを除いて、日ごとの売上を求める
2. 月ごとにグループを分け（`PARTITION BY` 月）、日付の古い順（`ORDER BY order_date`）に売上を足していく

### 模範解答の説明

```sql
WITH daily AS (
  SELECT
    o.ordered_at AS order_date,
    SUM(oi.quantity * oi.unit_price) AS daily_sales
  FROM orders AS o
  JOIN order_items AS oi ON oi.order_id = o.id
  WHERE o.status <> 'cancelled'
  GROUP BY o.ordered_at
)
SELECT
  order_date,
  daily_sales,
  SUM(daily_sales) OVER (
    PARTITION BY TO_CHAR(order_date, 'YYYY-MM')
    ORDER BY order_date
  ) AS mtd_sales
FROM daily
ORDER BY order_date
```

- `PARTITION BY TO_CHAR(order_date, 'YYYY-MM')` で、年月が同じ行を 1 つのグループにします。年も含めた `'YYYY-MM'` にしておけば、年が変わっても別のグループになります（月の数字だけで分けると、別の年の同じ月が混ざります）。
- グループの中で `ORDER BY order_date` を付けると、グループの先頭の行から現在の行までの合計になります。
- サンプルデータでは、2025-01-19 は 64,880 円（累計も 64,880 円）、2025-01-21 は 55,600 円で累計は 120,480 円です。2025-02-25 は月が変わるので、累計は 74,700 円（その日の売上と同じ）から数え直します。

### 通常の累計との違い

| 書き方 | 意味 |
|---|---|
| `SUM(x) OVER (ORDER BY d)` | 最初の日から現在の日までの累計（リセットなし） |
| `SUM(x) OVER (PARTITION BY 月 ORDER BY d)` | 月ごとに数え直す累計（MTD） |
| `SUM(x) OVER (PARTITION BY 月)` | 月の合計が月内の全行に入る（累計ではない） |

### よくある間違い

- **`PARTITION BY` がない**: 月が変わっても累計が続き、期間の最初からの累計になります。
- **`ORDER BY` がない**: 累計ではなく、月の合計が全行に入ります。
- **キャンセルの除外忘れ**: 日ごとの売上が過大になり、累計にも影響します。

### 方言メモ

`TO_CHAR` は PostgreSQL（と Oracle）の関数です。MySQL では `DATE_FORMAT(order_date, '%Y-%m')` を使います。ウィンドウ関数の部分は MySQL 8.0 以降でも同じです。
