---
title: 曜日別の売上と構成比
course: analytics
order: 12
difficulty: easy
dataset: ec
ordered: true
tags: [EXTRACT, SUM OVER, GROUP BY, CASE, ウィンドウ関数]
statement: |
  キャンセルされていない注文（`orders.status` が `'cancelled'` 以外）について、注文日の曜日ごとの売上と、全体に占める割合を求めてください。曜日ごとの傾向は、キャンペーンやメール配信を打つ曜日を決めるときの材料になります。

  - 売上は注文明細の `quantity * unit_price` の合計とする
  - 曜日は `orders.ordered_at` の曜日とし、月曜を 1、日曜を 7 とする番号（`weekday_no`）で表す
  - 出力する列は `weekday_no`（1〜7）、`weekday`（`'月'`、`'火'`、`'水'`、`'木'`、`'金'`、`'土'`、`'日'` のいずれか）、`sales`（売上）、`share_pct`（全体の売上に占める割合（%）。小数第 2 位を四捨五入して小数第 1 位まで）の 4 列（この順）
  - 並び順は `weekday_no` の昇順
  - 売上のない曜日は出力しなくてよい（その曜日の行は出さず、割合は出ている曜日の合計で計算する）
answers:
  postgres: |
    WITH by_weekday AS (
      SELECT
        EXTRACT(ISODOW FROM o.ordered_at)::int AS weekday_no,
        SUM(i.quantity * i.unit_price) AS sales
      FROM orders AS o
      JOIN order_items AS i ON i.order_id = o.id
      WHERE o.status <> 'cancelled'
      GROUP BY EXTRACT(ISODOW FROM o.ordered_at)
    )
    SELECT
      weekday_no,
      CASE weekday_no
        WHEN 1 THEN '月' WHEN 2 THEN '火' WHEN 3 THEN '水' WHEN 4 THEN '木'
        WHEN 5 THEN '金' WHEN 6 THEN '土' ELSE '日'
      END AS weekday,
      sales,
      ROUND(sales * 100.0 / SUM(sales) OVER (), 1) AS share_pct
    FROM by_weekday
    ORDER BY weekday_no
wrongAnswers:
  - sql: |
      WITH by_weekday AS (
        SELECT
          EXTRACT(ISODOW FROM o.ordered_at)::int AS weekday_no,
          SUM(i.quantity * i.unit_price) AS sales
        FROM orders AS o
        JOIN order_items AS i ON i.order_id = o.id
        GROUP BY EXTRACT(ISODOW FROM o.ordered_at)
      )
      SELECT
        weekday_no,
        CASE weekday_no
          WHEN 1 THEN '月' WHEN 2 THEN '火' WHEN 3 THEN '水' WHEN 4 THEN '木'
          WHEN 5 THEN '金' WHEN 6 THEN '土' ELSE '日'
        END AS weekday,
        sales,
        ROUND(sales * 100.0 / SUM(sales) OVER (), 1) AS share_pct
      FROM by_weekday
      ORDER BY weekday_no
    reason: キャンセルされた注文も売上に含めている。キャンセルは売上ではないので、`WHERE o.status <> 'cancelled'` で除く
  - sql: |
      WITH by_weekday AS (
        SELECT
          EXTRACT(DOW FROM o.ordered_at)::int AS weekday_no,
          SUM(i.quantity * i.unit_price) AS sales
        FROM orders AS o
        JOIN order_items AS i ON i.order_id = o.id
        WHERE o.status <> 'cancelled'
        GROUP BY EXTRACT(DOW FROM o.ordered_at)
      )
      SELECT
        weekday_no,
        CASE weekday_no
          WHEN 1 THEN '月' WHEN 2 THEN '火' WHEN 3 THEN '水' WHEN 4 THEN '木'
          WHEN 5 THEN '金' WHEN 6 THEN '土' ELSE '日'
        END AS weekday,
        sales,
        ROUND(sales * 100.0 / SUM(sales) OVER (), 1) AS share_pct
      FROM by_weekday
      ORDER BY weekday_no
    reason: '`EXTRACT(DOW ...)` は日曜が 0、月曜が 1、…、土曜が 6 になる。月曜を 1・日曜を 7 にしたいときは `ISODOW` を使う。このままだと曜日の名前がずれ、並び順も日曜が先頭になる'
  - sql: |
      WITH by_weekday AS (
        SELECT
          EXTRACT(ISODOW FROM o.ordered_at)::int AS weekday_no,
          SUM(i.quantity * i.unit_price) AS sales
        FROM orders AS o
        JOIN order_items AS i ON i.order_id = o.id
        WHERE o.status <> 'cancelled'
        GROUP BY EXTRACT(ISODOW FROM o.ordered_at)
      )
      SELECT
        weekday_no,
        CASE weekday_no
          WHEN 1 THEN '月' WHEN 2 THEN '火' WHEN 3 THEN '水' WHEN 4 THEN '木'
          WHEN 5 THEN '金' WHEN 6 THEN '土' ELSE '日'
        END AS weekday,
        sales,
        ROUND(sales * 100.0 / SUM(sales) OVER (ORDER BY weekday_no), 1) AS share_pct
      FROM by_weekday
      ORDER BY weekday_no
    reason: '`OVER (ORDER BY ...)` を付けると、合計がその行までの累計になる。全体の合計で割りたいときは `OVER ()` と書く。月曜は 100% になり、以降もずれる'
hints:
  - 曜日の番号は `EXTRACT(ISODOW FROM 日付)` で取れます（月曜が 1、日曜が 7）。曜日ごとに `GROUP BY` して売上を合計します。
  - 全体の合計は `SUM(sales) OVER ()` で、集計後の行に並べて取れます。`* 100.0` を付けて割り算し、`ROUND(..., 1)` で丸めます。
---

## 解説

実務では、曜日ごとの売上の偏りを見て、メール配信やセールを打つ曜日を決めます。「どの曜日が売れるか」は、金額だけでなく全体に占める割合で見ると比べやすくなります。

### 考え方

1. 曜日ごとに売上を合計する（`GROUP BY`）
2. 集計した結果に対して、全体の合計で割って割合を出す（`SUM() OVER ()`）

集計結果の上でウィンドウ関数を使うと、サブクエリで全体の合計を別に求めなくても、割合を出せます。

### 模範解答の説明

```sql
WITH by_weekday AS (
  SELECT
    EXTRACT(ISODOW FROM o.ordered_at)::int AS weekday_no,
    SUM(i.quantity * i.unit_price) AS sales
  FROM orders AS o
  JOIN order_items AS i ON i.order_id = o.id
  WHERE o.status <> 'cancelled'
  GROUP BY EXTRACT(ISODOW FROM o.ordered_at)
)
SELECT
  weekday_no,
  CASE weekday_no
    WHEN 1 THEN '月' WHEN 2 THEN '火' WHEN 3 THEN '水' WHEN 4 THEN '木'
    WHEN 5 THEN '金' WHEN 6 THEN '土' ELSE '日'
  END AS weekday,
  sales,
  ROUND(sales * 100.0 / SUM(sales) OVER (), 1) AS share_pct
FROM by_weekday
ORDER BY weekday_no
```

- `ISODOW` は ISO 8601 の曜日番号で、月曜が 1、日曜が 7 です。
- `SUM(sales) OVER ()` は、集計後の全行の合計です。`100.0` を掛けて小数で割り算し、整数の割り算になるのを避けています。
- 曜日の名前は `CASE` で付けます。

サンプルデータでは 7 つの曜日すべてに売上があります。火曜が 208,100 円で全体の 32.9% と最も多く、日曜が 26.5%、土曜は 2.7% です。

### よくある間違い

- **`DOW` を使う**: 日曜が 0 になり、月曜 = 1 の前提とずれます。
- **`OVER (ORDER BY ...)` を付ける**: 合計が累計になり、割合が崩れます。
- **キャンセルを含める**: 売上が実態より大きくなります。

### 方言メモ

MySQL では曜日を `WEEKDAY(日付)`（月曜が 0）や `DAYOFWEEK(日付)`（日曜が 1）で取ります。`ISODOW` に当たる月曜 = 1 の番号は `WEEKDAY(日付) + 1` で得られます。`SUM() OVER ()` は MySQL 8.0 以降で使えます。
