---
title: 日別の集計を縦持ちにする
course: etl
order: 16
difficulty: medium
dataset: warehouse
ordered: true
tags: [アンピボット, LATERAL, VALUES, UNION ALL, ETL]
statement: |
  `agg_daily_sales` は、1 行が 1 日で、`order_count`（注文数）と `total_amount`（注文金額の合計）が横に並んだ表（横持ち）です。BI ツールには、1 行が「1 日 × 1 つの指標」の形（縦持ち）で渡す必要があります。横に並んだ列を縦の行に変える、アンピボットをしてください。

  - 1 日につき、`order_count` と `total_amount` の 2 行を出力する。`agg_daily_sales` の行がすべて対象で、条件による絞り込みはしない
  - 出力する列は `order_date`（注文日）、`metric`（指標の名前。`order_count` の行は `'order_count'`、`total_amount` の行は `'total_amount'`）、`value`（その指標の値）の 3 列（この順）
  - 並び順は `order_date` の昇順、同じ場合は `metric` の昇順
answers:
  postgres: |
    SELECT
      d.order_date,
      v.metric,
      v.value
    FROM agg_daily_sales AS d
    CROSS JOIN LATERAL (
      VALUES
        ('order_count', d.order_count),
        ('total_amount', d.total_amount)
    ) AS v(metric, value)
    ORDER BY d.order_date, v.metric
wrongAnswers:
  - sql: |
      SELECT
        order_date,
        'order_count' AS metric,
        order_count AS value
      FROM agg_daily_sales
      ORDER BY order_date, metric
    reason: '`order_count` の行だけで、`total_amount` の行が出ていない。指標が 2 つあるので、1 日につき 2 行になるはず。アンピボットでは、横に並んでいた列の数だけ行が作られているか確かめる'
  - sql: |
      SELECT
        d.order_date,
        v.metric,
        v.value
      FROM agg_daily_sales AS d
      CROSS JOIN LATERAL (
        VALUES
          ('order_count', d.order_count),
          ('total', d.total_amount)
      ) AS v(metric, value)
      ORDER BY d.order_date, v.metric
    reason: '`total_amount` の行の `metric` が `''total''` になっている。指標の名前は、元の列名と同じ `''total_amount''` にする。名前が違うと、BI ツール側で指標を見分けられない'
  - sql: |
      SELECT
        d.order_date,
        v.metric,
        v.value
      FROM agg_daily_sales AS d
      CROSS JOIN LATERAL (
        VALUES
          ('order_count', d.order_count),
          ('total_amount', d.total_amount)
      ) AS v(metric, value)
      ORDER BY v.metric, d.order_date
    reason: '並び順の優先順位が逆。先に `order_date` で並べ、同じ日の中で `metric` を並べる'
hints:
  - '1 日の行を 2 行に増やすには、`agg_daily_sales` の各行に、指標の名前と値の 2 行の `VALUES` を結び付けます。`CROSS JOIN LATERAL (VALUES (...), (...)) AS v(metric, value)` の形です。'
  - '`VALUES` の中では、元の表の列（`d.order_count`、`d.total_amount`）が使えます。`LATERAL` を付けると、左の表の行ごとに `VALUES` が評価されます。'
---

## 解説

分析や BI ツールに渡すデータでは、指標が列に並んだ横持ちの表より、「1 行 = 1 つの値」の縦持ちの表のほうが扱いやすいことがあります。指標が増えても、列を足さずに行が増えるだけで済むからです。横から縦への変換が、アンピボット（UNPIVOT）です。

### 考え方

1. 1 日の行を、指標の数（2 つ）だけの行に増やす
2. 増やした各行に、指標の名前（`'order_count'` など）と、その指標の値を付ける

### 模範解答の説明

```sql
SELECT
  d.order_date,
  v.metric,
  v.value
FROM agg_daily_sales AS d
CROSS JOIN LATERAL (
  VALUES
    ('order_count', d.order_count),
    ('total_amount', d.total_amount)
) AS v(metric, value)
ORDER BY d.order_date, v.metric
```

- `VALUES ('order_count', d.order_count), ('total_amount', d.total_amount)` は、指標の名前と値の 2 行の小さな表です。
- `LATERAL` を付けると、`agg_daily_sales` の行ごとに、その行の列を使って `VALUES` が作られます。`CROSS JOIN` なので、元の 1 行が 2 行になります。
- 表を読むのは 1 回だけです。指標が増えても、`VALUES` の行を足すだけで書き足せます。

`UNION ALL` でも同じ結果になります。

```sql
SELECT order_date, 'order_count' AS metric, order_count AS value FROM agg_daily_sales
UNION ALL
SELECT order_date, 'total_amount', total_amount FROM agg_daily_sales
ORDER BY order_date, metric
```

こちらは指標の数だけ表を読むため、指標が多いほど無駄が増えます。また、指標ごとに同じような `SELECT` を書くので、書き間違いも起きやすくなります。

サンプルデータでは 40 行（20 日 × 2 指標）になります。最初の 2025-08-28 は、`order_count` が 1、`total_amount` が 4,800 の 2 行です。

### よくある間違い

- **指標を 1 つ落とす**: 行数が足りなくなります。元の列の数だけ行ができているか確かめます。
- **`metric` の名前を元の列名と変える**: 後で指標を見分けられません。
- **並び順の優先順位を逆にする**: 日付ごとにまとまりません。

### 方言メモ

`UNION ALL` を使った書き方は、どの DB でも同じように書けます。`LATERAL` と `VALUES` を使った書き方は PostgreSQL のものです。他の DB では、使えるかどうかや書き方が異なる場合があるため、DB のマニュアルで確かめてください。
