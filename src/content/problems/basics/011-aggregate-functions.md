---
title: 注文明細の集計サマリー
course: basics
order: 11
difficulty: easy
dataset: ec
ordered: false
tags: [COUNT, SUM, AVG, MIN, MAX, ROUND]
statement: |
  `order_items` テーブル全体について、次の 5 つの値を 1 行で求めてください。

  - 出力する列は、次の順の 5 列
    1. `item_count`（明細の件数）
    2. `total_quantity`（購入数量 `quantity` の合計）
    3. `avg_unit_price`（明細 1 行ずつの単価 `unit_price` の単純平均。数量は考慮せず、同じ単価の明細もそれぞれ 1 件として数える。小数第 1 位に四捨五入、`ROUND`）
    4. `min_unit_price`（最小の単価）
    5. `max_unit_price`（最大の単価）
answers:
  postgres: |
    SELECT
      COUNT(*) AS item_count,
      SUM(quantity) AS total_quantity,
      ROUND(AVG(unit_price), 1) AS avg_unit_price,
      MIN(unit_price) AS min_unit_price,
      MAX(unit_price) AS max_unit_price
    FROM order_items
wrongAnswers:
  - sql: |
      SELECT
        COUNT(*) AS item_count,
        SUM(quantity) AS total_quantity,
        AVG(unit_price) AS avg_unit_price,
        MIN(unit_price) AS min_unit_price,
        MAX(unit_price) AS max_unit_price
      FROM order_items
    reason: 平均を丸めておらず、小数点以下が長く続く値になる（`ROUND(AVG(unit_price), 1)` が必要）
  - sql: |
      SELECT
        COUNT(*) AS item_count,
        SUM(quantity) AS total_quantity,
        ROUND(AVG(unit_price)) AS avg_unit_price,
        MIN(unit_price) AS min_unit_price,
        MAX(unit_price) AS max_unit_price
      FROM order_items
    reason: '`ROUND` の桁数を省略すると整数に丸められ、小数第 1 位まで求める指定を満たさない'
hints:
  - 集約関数は `COUNT(*)`、`SUM(列)`、`AVG(列)`、`MIN(列)`、`MAX(列)` です。複数を同じ `SELECT` に並べられます。
  - 小数第 1 位に丸めるには `ROUND(式, 1)` と書きます。
---

## 解説

### 考え方

集約関数は、複数行を 1 つの値にまとめます。`GROUP BY` がなければ、テーブル全体が 1 つのグループとして扱われ、結果は 1 行になります。

### 模範解答の説明

```sql
SELECT
  COUNT(*) AS item_count,
  SUM(quantity) AS total_quantity,
  ROUND(AVG(unit_price), 1) AS avg_unit_price,
  MIN(unit_price) AS min_unit_price,
  MAX(unit_price) AS max_unit_price
FROM order_items
```

- `COUNT(*)` は行数、`COUNT(列)` は**その列が NULL でない行数**です。
- `AVG` は NULL を除いて平均を取ります。

### よくある間違い

`AVG` の結果は `2 / 3` のように割り切れないと小数が長く続きます。「何桁に丸めるか」を決めて `ROUND(式, 桁数)` を使いましょう。桁数を省略すると整数に丸められます。

### 方言メモ

これらの関数は MySQL でも同じ書き方で動きます。ただし `AVG` の結果の小数桁数など、表示の細かい仕様は異なることがあるため、`ROUND` で明示するのが安全です。
