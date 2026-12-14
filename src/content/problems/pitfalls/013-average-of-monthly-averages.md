---
title: 注文 1 件あたりの平均金額
course: pitfalls
order: 13
difficulty: medium
dataset: ec
ordered: false
tags: [AVG, GROUP BY, サブクエリ, CTE, ROUND, つまずき]
statement: |
  キャンセルされていない注文（`orders.status` が `'cancelled'` 以外）について、全期間の注文 1 件あたりの平均金額を求めてください。実務では、月次レポートの月別の平均注文金額をもとに、年間（期間全体）の平均を出す場面で使います。

  1 件の注文の金額は、その注文の明細の `quantity * unit_price` の合計とします。

  - 明細が 1 件もない注文は、金額を持たないので平均の対象外とする
  - 出力する列は `avg_order_amount`（注文 1 件あたりの平均金額。小数第 1 位まで・四捨五入）の 1 列
  - 結果は 1 行
answers:
  postgres: |
    WITH order_totals AS (
      SELECT
        o.id AS order_id,
        SUM(oi.quantity * oi.unit_price) AS order_total
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      WHERE o.status <> 'cancelled'
      GROUP BY o.id
    )
    SELECT ROUND(AVG(order_total), 1) AS avg_order_amount
    FROM order_totals
wrongAnswers:
  - sql: |
      WITH monthly AS (
        SELECT
          TO_CHAR(o.ordered_at, 'YYYY-MM') AS order_month,
          AVG(t.order_total) AS avg_amount
        FROM orders AS o
        JOIN (
          SELECT order_id, SUM(quantity * unit_price) AS order_total
          FROM order_items
          GROUP BY order_id
        ) AS t ON t.order_id = o.id
        WHERE o.status <> 'cancelled'
        GROUP BY TO_CHAR(o.ordered_at, 'YYYY-MM')
      )
      SELECT ROUND(AVG(avg_amount), 1) AS avg_order_amount
      FROM monthly
    reason: 月ごとの平均をもう一度平均している（平均の平均）。注文数が多い月も少ない月も同じ重みになるため、注文全体の平均とずれる
  - sql: |
      SELECT ROUND(AVG(oi.quantity * oi.unit_price), 1) AS avg_order_amount
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      WHERE o.status <> 'cancelled'
    reason: 注文ではなく明細 1 行ごとの平均になっている。1 注文に複数の明細があると、注文 1 件あたりの金額より小さくなる
  - sql: |
      WITH order_totals AS (
        SELECT
          o.id AS order_id,
          SUM(oi.quantity * oi.unit_price) AS order_total
        FROM orders AS o
        JOIN order_items AS oi ON oi.order_id = o.id
        GROUP BY o.id
      )
      SELECT ROUND(AVG(order_total), 1) AS avg_order_amount
      FROM order_totals
    reason: キャンセルされた注文を除外しておらず、平均が変わっている
hints:
  - 平均は、元になる行（ここでは注文）が何件あるかで重みが決まります。まず注文ごとの金額を出し、その全部の平均を取ります。
  - 月ごとの平均を求めてから平均すると、注文数の違う月が同じ重みで扱われます。
---

## 解説

### 考え方

「全体の平均」は、元の 1 件ずつの値（ここでは注文金額）を全部集めて平均します。月ごとの平均をいったん出してからそれを平均すると、注文が多い月も少ない月も 1 か月分として同じ重みになり、全体の平均と一致しません（平均の平均）。

### 模範解答の説明

```sql
WITH order_totals AS (
  SELECT
    o.id AS order_id,
    SUM(oi.quantity * oi.unit_price) AS order_total
  FROM orders AS o
  JOIN order_items AS oi ON oi.order_id = o.id
  WHERE o.status <> 'cancelled'
  GROUP BY o.id
)
SELECT ROUND(AVG(order_total), 1) AS avg_order_amount
FROM order_totals
```

- 先に注文ごとの金額（`order_total`）を 1 注文 1 行にまとめ、その全行に `AVG` を使います。
- サンプルデータでは、注文は 36 件で、正しい平均は 17,586.7 円です。月ごとの平均を平均すると 17,609.0 円になり、数字が少しずれます。
- 差が小さく見えても、月によって注文数が違えば、ずれは大きくなります。隠しデータでは、正しい平均が 9,808.9 円なのに、平均の平均は 9,665.1 円になります。
- 重みがそろうのは、全部の月で注文数が同じ場合だけです。

### 明細の平均との違い

`AVG(quantity * unit_price)` を明細の行に直接かけると、「注文 1 件」ではなく「明細 1 行」あたりの平均になります。1 件の注文に 2 行以上の明細があるので、分母が増えて、サンプルデータでは約 9,740 円と、注文 1 件あたりの平均より小さくなります。

### よくある間違い

- **平均の平均**: 月別や部署別の平均を再び平均すると、元の件数の違いが無視されます。全体の平均は、元の行から直接求めるか、`合計 ÷ 件数` で求めます。
- **粒度の取り違え**: 注文 1 件あたりを求めたいのに、明細の行を平均してしまいます。
- **キャンセルの除外忘れ**: 平均が変わります。

### 方言メモ

`AVG` と `ROUND` は MySQL でも同じ書き方です。月の文字列は `DATE_FORMAT(ordered_at, '%Y-%m')` で作れます。
