---
title: 会員 × 月の月次スナップショット
course: modeling
order: 10
difficulty: hard
dataset: ec
ordered: true
tags: [CREATE TABLE AS, CROSS JOIN, LEFT JOIN, generate_series, CTE, データモデリング]
statement: |
  会員ごと・月ごとの購入状況を、注文のなかった月も 0 で埋めて持つ集計テーブル `agg_customer_monthly`（月次スナップショット）を作ってください。

  - 使うテーブル: `users`、`orders`、`order_items`
  - テーブル名は `agg_customer_monthly`
  - 列は `sales_month`（月。`'2025-01'` のような `YYYY-MM` の文字列）、`customer_id`（会員ID）、`order_count`（その月の注文数）、`sales_amount`（その月の売上金額）の 4 列（この順）
  - 行は「全会員 × 対象の月」の組み合わせ 1 つにつき 1 行。注文のない会員も、注文のない月も含め、その場合は `order_count`、`sales_amount` とも 0
  - 対象の月は、キャンセルされていない注文がある最初の月から最後の月までのすべての月（途中で注文が 1 件もない月も含める）
  - 注文数と売上金額は、キャンセルされていない注文（`status` が `'cancelled'` 以外）だけで数える。売上金額は注文明細の `quantity * unit_price` の合計。注文明細が 1 行もない注文は、注文数にも数えない
answers:
  postgres: |
    CREATE TABLE agg_customer_monthly AS
    WITH months AS (
      SELECT GENERATE_SERIES(
        (SELECT DATE_TRUNC('month', MIN(ordered_at)) FROM orders WHERE status <> 'cancelled'),
        (SELECT DATE_TRUNC('month', MAX(ordered_at)) FROM orders WHERE status <> 'cancelled'),
        INTERVAL '1 month'
      ) AS month_start
    ),
    monthly AS (
      SELECT
        o.user_id,
        DATE_TRUNC('month', o.ordered_at) AS month_start,
        COUNT(DISTINCT o.id) AS order_count,
        SUM(oi.quantity * oi.unit_price) AS sales_amount
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      WHERE o.status <> 'cancelled'
      GROUP BY o.user_id, DATE_TRUNC('month', o.ordered_at)
    )
    SELECT
      TO_CHAR(m.month_start, 'YYYY-MM') AS sales_month,
      u.id AS customer_id,
      COALESCE(mo.order_count, 0) AS order_count,
      COALESCE(mo.sales_amount, 0) AS sales_amount
    FROM months AS m
    CROSS JOIN users AS u
    LEFT JOIN monthly AS mo ON mo.user_id = u.id AND mo.month_start = m.month_start
check: |
  SELECT sales_month, customer_id, order_count, sales_amount
  FROM agg_customer_monthly
  ORDER BY sales_month, customer_id
wrongAnswers:
  - sql: |
      CREATE TABLE agg_customer_monthly AS
      SELECT
        TO_CHAR(o.ordered_at, 'YYYY-MM') AS sales_month,
        o.user_id AS customer_id,
        COUNT(DISTINCT o.id) AS order_count,
        SUM(oi.quantity * oi.unit_price) AS sales_amount
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      WHERE o.status <> 'cancelled'
      GROUP BY TO_CHAR(o.ordered_at, 'YYYY-MM'), o.user_id
    reason: '注文のあった会員・月の組み合わせしか行がない。注文のなかった月や、一度も注文していない会員が抜け、0 の行が存在しない。全会員 × 全月を先に作る（`CROSS JOIN`）必要がある'
  - sql: |
      CREATE TABLE agg_customer_monthly AS
      WITH months AS (
        SELECT GENERATE_SERIES(
          (SELECT DATE_TRUNC('month', MIN(ordered_at)) FROM orders),
          (SELECT DATE_TRUNC('month', MAX(ordered_at)) FROM orders),
          INTERVAL '1 month'
        ) AS month_start
      ),
      monthly AS (
        SELECT
          o.user_id,
          DATE_TRUNC('month', o.ordered_at) AS month_start,
          COUNT(DISTINCT o.id) AS order_count,
          SUM(oi.quantity * oi.unit_price) AS sales_amount
        FROM orders AS o
        JOIN order_items AS oi ON oi.order_id = o.id
        WHERE o.status <> 'cancelled'
        GROUP BY o.user_id, DATE_TRUNC('month', o.ordered_at)
      )
      SELECT
        TO_CHAR(m.month_start, 'YYYY-MM') AS sales_month,
        u.id AS customer_id,
        COALESCE(mo.order_count, 0) AS order_count,
        COALESCE(mo.sales_amount, 0) AS sales_amount
      FROM months AS m
      CROSS JOIN users AS u
      LEFT JOIN monthly AS mo ON mo.user_id = u.id AND mo.month_start = m.month_start
    reason: '月の範囲を、キャンセルも含めたすべての注文で決めている。最後の月がキャンセルの注文だけだと、注文のない月が余分に 1 か月ぶん入る。範囲はキャンセルを除いた注文で決める'
  - sql: |
      CREATE TABLE agg_customer_monthly AS
      WITH months AS (
        SELECT GENERATE_SERIES(
          (SELECT DATE_TRUNC('month', MIN(ordered_at)) FROM orders WHERE status <> 'cancelled'),
          (SELECT DATE_TRUNC('month', MAX(ordered_at)) FROM orders WHERE status <> 'cancelled'),
          INTERVAL '1 month'
        ) AS month_start
      )
      SELECT
        TO_CHAR(m.month_start, 'YYYY-MM') AS sales_month,
        u.id AS customer_id,
        COUNT(o.id) AS order_count,
        COALESCE(SUM(oi.quantity * oi.unit_price), 0) AS sales_amount
      FROM months AS m
      CROSS JOIN users AS u
      LEFT JOIN orders AS o
        ON o.user_id = u.id
       AND DATE_TRUNC('month', o.ordered_at) = m.month_start
       AND o.status <> 'cancelled'
      LEFT JOIN order_items AS oi ON oi.order_id = o.id
      GROUP BY m.month_start, u.id
    reason: '注文に明細を結合したまま `COUNT(o.id)` で数えているため、1 つの注文が持つ明細の数だけ注文数が重複して数えられる。`COUNT(DISTINCT o.id)` にするか、先に注文単位に集計してから結合する'
hints:
  - '先に「全会員 × 対象の月」の組み合わせを `CROSS JOIN` で作り、そこへ月ごとの集計を `LEFT JOIN` します。集計がない組み合わせは `COALESCE` で 0 にします。'
  - "月のリストは `generate_series` で、最初の月から最後の月まで 1 か月ずつ作れます。月の初日にそろえるには `DATE_TRUNC('month', ...)` を使います。"
---

## 解説

### 考え方

月次スナップショットは、会員 × 月のように「あるはずの組み合わせ」をすべて行として持つ集計テーブルです。注文のなかった月も 0 の行として残すことで、「注文が途切れた会員」の検出や、月ごとの会員数を分母にした割合の計算などが、欠けなく簡単にできます。

### 模範解答の説明

```sql
CREATE TABLE agg_customer_monthly AS
WITH months AS (...),    -- 最初の月〜最後の月を 1 か月ずつ
monthly AS (...)         -- 注文のあった会員・月ごとの集計
SELECT
  TO_CHAR(m.month_start, 'YYYY-MM') AS sales_month,
  u.id AS customer_id,
  COALESCE(mo.order_count, 0) AS order_count,
  COALESCE(mo.sales_amount, 0) AS sales_amount
FROM months AS m
CROSS JOIN users AS u
LEFT JOIN monthly AS mo ON mo.user_id = u.id AND mo.month_start = m.month_start
```

- `months` は、`generate_series` で最初の月から最後の月までの月初日を作ります。範囲はキャンセルを除いた注文で決めます。
- `monthly` は、会員 × 月ごとの注文数と売上を先に集計します。注文に明細を結合しているので、注文数は `COUNT(DISTINCT o.id)` で数えます。
- `CROSS JOIN` で「全会員 × 全月」を作り、そこへ `monthly` を `LEFT JOIN` します。注文のない組み合わせは NULL になるので、`COALESCE` で 0 にします。
- サンプルデータでは、2025-01 から 2025-09 の 9 か月 × 20 人 = 180 行になります。

### よくある間違い

- **注文のある組み合わせだけを出す**: 0 の行が作られず、「注文のなかった月」が結果から消えます。
- **月の範囲の決め方**: キャンセルを含めると、範囲の端に注文のない月が加わることがあります。
- **明細を結合して注文数を数える**: 注文数が明細の数だけ膨らみます。先に注文単位で集計するか、`DISTINCT` で数えます。

実務では、このような会員 × 月の表を毎月のバッチで作り足していき、解約予兆や継続率の分析に使います。

### 方言メモ

`generate_series` と `DATE_TRUNC` は PostgreSQL の機能です。MySQL にはどちらもなく、月のリストは再帰 CTE（`WITH RECURSIVE`）で作り、月初日は `DATE_FORMAT(ordered_at, '%Y-%m-01')` で求めます。`CROSS JOIN` と `LEFT JOIN` は同じです。
