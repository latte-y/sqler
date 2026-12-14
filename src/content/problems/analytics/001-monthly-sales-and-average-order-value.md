---
title: 月次の売上と客単価
course: analytics
order: 1
difficulty: easy
dataset: ec
ordered: true
tags: [GROUP BY, COUNT, ROUND, TO_CHAR]
statement: |
  キャンセルされていない注文（`orders.status` が `'cancelled'` 以外）について、月ごとの売上・注文数・購入者数・客単価を求めてください。売上は注文明細の `quantity * unit_price` の合計とします。

  - 出力する列は `month`（`'2025-01'` のような `YYYY-MM` 形式の文字列）、`sales`（売上）、`order_count`（注文数）、`buyer_count`（購入者数。同じ会員は 1 人と数える）、`avg_order_value`（客単価）の 5 列（この順）
  - 客単価は「売上 ÷ 注文数」を小数第 1 位で四捨五入した整数とする
  - 並び順は `month` の昇順
  - 注文のない月は出力しなくてよい
  - 注文明細が 1 件もない注文は対象外（注文数・購入者数にも数えない）
answers:
  postgres: |
    SELECT
      TO_CHAR(o.ordered_at, 'YYYY-MM') AS month,
      SUM(oi.quantity * oi.unit_price) AS sales,
      COUNT(DISTINCT o.id) AS order_count,
      COUNT(DISTINCT o.user_id) AS buyer_count,
      ROUND(SUM(oi.quantity * oi.unit_price) * 1.0 / COUNT(DISTINCT o.id)) AS avg_order_value
    FROM orders AS o
    JOIN order_items AS oi ON oi.order_id = o.id
    WHERE o.status <> 'cancelled'
    GROUP BY TO_CHAR(o.ordered_at, 'YYYY-MM')
    ORDER BY month
wrongAnswers:
  - sql: |
      SELECT
        TO_CHAR(o.ordered_at, 'YYYY-MM') AS month,
        SUM(oi.quantity * oi.unit_price) AS sales,
        COUNT(o.id) AS order_count,
        COUNT(DISTINCT o.user_id) AS buyer_count,
        ROUND(SUM(oi.quantity * oi.unit_price) * 1.0 / COUNT(o.id)) AS avg_order_value
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      WHERE o.status <> 'cancelled'
      GROUP BY TO_CHAR(o.ordered_at, 'YYYY-MM')
      ORDER BY month
    reason: '`COUNT(o.id)` だと、注文明細の行数ぶん重複して数えてしまい、注文数と客単価がずれる。`COUNT(DISTINCT o.id)` にする'
  - sql: |
      SELECT
        TO_CHAR(o.ordered_at, 'YYYY-MM') AS month,
        SUM(oi.quantity * oi.unit_price) AS sales,
        COUNT(DISTINCT o.id) AS order_count,
        COUNT(DISTINCT o.user_id) AS buyer_count,
        SUM(oi.quantity * oi.unit_price) / COUNT(DISTINCT o.id) AS avg_order_value
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      WHERE o.status <> 'cancelled'
      GROUP BY TO_CHAR(o.ordered_at, 'YYYY-MM')
      ORDER BY month
    reason: 客単価を丸めていない。「整数に丸める」条件を満たさず、割り切れない月で小数が残る
  - sql: |
      SELECT
        TO_CHAR(o.ordered_at, 'YYYY-MM') AS month,
        SUM(oi.quantity * oi.unit_price) AS sales,
        COUNT(DISTINCT o.id) AS order_count,
        COUNT(DISTINCT o.user_id) AS buyer_count,
        ROUND(SUM(oi.quantity * oi.unit_price) * 1.0 / COUNT(DISTINCT o.id)) AS avg_order_value
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      GROUP BY TO_CHAR(o.ordered_at, 'YYYY-MM')
      ORDER BY month
    reason: キャンセルされた注文を除外しておらず、売上・注文数・購入者数がすべて過大になっている
hints:
  - 注文と注文明細を結合すると、1 注文が明細の数だけ複数行になります。注文数・購入者数は重複を除いて数える必要があります。
  - '`COUNT(DISTINCT o.id)` で注文数、`COUNT(DISTINCT o.user_id)` で購入者数を数えられます。'
---

## 解説

### 考え方

月ごとに 4 つの指標（売上・注文数・購入者数・客単価）を 1 回の `GROUP BY` で出します。注意点は、注文（`orders`）と明細（`order_items`）を結合すると、1 つの注文が明細の数だけ複数行になることです。売上は明細の金額を足すので問題ありませんが、注文数や購入者数は行数をそのまま数えると過大になります。

### 模範解答の説明

```sql
SELECT
  TO_CHAR(o.ordered_at, 'YYYY-MM') AS month,
  SUM(oi.quantity * oi.unit_price) AS sales,
  COUNT(DISTINCT o.id) AS order_count,
  COUNT(DISTINCT o.user_id) AS buyer_count,
  ROUND(SUM(oi.quantity * oi.unit_price) * 1.0 / COUNT(DISTINCT o.id)) AS avg_order_value
FROM orders AS o
JOIN order_items AS oi ON oi.order_id = o.id
WHERE o.status <> 'cancelled'
GROUP BY TO_CHAR(o.ordered_at, 'YYYY-MM')
ORDER BY month
```

- `SUM(oi.quantity * oi.unit_price)` が売上です。単価は注文時点の `order_items.unit_price` を使います。
- `COUNT(DISTINCT o.id)` で注文を重複なく数え、`COUNT(DISTINCT o.user_id)` で購入者を重複なく数えます。同じ会員が月に 2 回買っても購入者は 1 人です。
- 客単価は 1 注文あたりの売上です。`* 1.0` を掛けて小数で割り算してから `ROUND` で整数にします。

### よくある間違い

- **`COUNT(o.id)` で数える**: 明細の行数を数えることになり、注文数が膨らみます。客単価（売上 ÷ 注文数）も小さくなります。
- **整数どうしの割り算**: PostgreSQL では整数 ÷ 整数は小数点以下が切り捨てられます。`ROUND` を使っても、その前に切り捨てられていては意味がありません。
- **キャンセルの除外忘れ**: `WHERE o.status <> 'cancelled'` で集計の前に除外します。

### 方言メモ

`TO_CHAR` は PostgreSQL（と Oracle）の関数です。MySQL では `DATE_FORMAT(o.ordered_at, '%Y-%m')` を使います。また MySQL の `/` は整数どうしでも小数を返す（整数の割り算は `DIV`）ので、PostgreSQL のような切り捨ての問題は起きません。
