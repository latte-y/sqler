---
title: 登録月コホートごとの累計購入額
course: analytics
order: 13
difficulty: hard
dataset: ec
ordered: true
tags: [コホート, SUM OVER, 累計, CTE, 日付]
statement: |
  会員を登録月ごとのグループ（コホート）に分け、登録した月から数えて何か月目までに、1 人あたりいくら購入したか（LTV）を求めてください。登録月ごとの育ち方を比べるための、マーケティングの定番の分析です。

  - コホートは `users.created_at` の年月（`'2025-01'` のような `YYYY-MM` 形式の文字列）。登録した月を 0 か月目とし、`orders.ordered_at` の年月との差を `months_since`（0 以上の整数）とする
  - 売上はキャンセルされていない注文（`orders.status` が `'cancelled'` 以外）の明細の `quantity * unit_price` の合計とする
  - 登録した月より前の日付の注文（`months_since` が負になるもの）は対象外とする
  - 出力する列は `cohort`、`months_since`、`cohort_users`（そのコホートの会員数。購入していない会員も含める）、`cumulative_sales`（そのコホートの、0 か月目から `months_since` か月目までの売上の累計）、`ltv`（`cumulative_sales` を `cohort_users` で割って、小数第 1 位で四捨五入した整数）の 5 列（この順）
  - 売上のある `months_since` の行だけを出力する（売上のない月の行は出さない。累計は出ている行の間で前の行の値に足していく）
  - 並び順は `cohort` の昇順、同じ場合は `months_since` の昇順
answers:
  postgres: |
    WITH cohort_sizes AS (
      SELECT TO_CHAR(created_at, 'YYYY-MM') AS cohort, COUNT(*) AS cohort_users
      FROM users
      GROUP BY TO_CHAR(created_at, 'YYYY-MM')
    ),
    monthly AS (
      SELECT
        TO_CHAR(u.created_at, 'YYYY-MM') AS cohort,
        (EXTRACT(YEAR FROM o.ordered_at) - EXTRACT(YEAR FROM u.created_at)) * 12
          + EXTRACT(MONTH FROM o.ordered_at) - EXTRACT(MONTH FROM u.created_at) AS months_since,
        SUM(i.quantity * i.unit_price) AS sales
      FROM users AS u
      JOIN orders AS o ON o.user_id = u.id
      JOIN order_items AS i ON i.order_id = o.id
      WHERE o.status <> 'cancelled'
      GROUP BY 1, 2
    )
    SELECT
      m.cohort,
      m.months_since::int AS months_since,
      c.cohort_users,
      SUM(m.sales) OVER (PARTITION BY m.cohort ORDER BY m.months_since) AS cumulative_sales,
      ROUND(SUM(m.sales) OVER (PARTITION BY m.cohort ORDER BY m.months_since) * 1.0 / c.cohort_users) AS ltv
    FROM monthly AS m
    JOIN cohort_sizes AS c ON c.cohort = m.cohort
    WHERE m.months_since >= 0
    ORDER BY m.cohort, m.months_since
wrongAnswers:
  - sql: |
      WITH monthly AS (
        SELECT
          TO_CHAR(u.created_at, 'YYYY-MM') AS cohort,
          (EXTRACT(YEAR FROM o.ordered_at) - EXTRACT(YEAR FROM u.created_at)) * 12
            + EXTRACT(MONTH FROM o.ordered_at) - EXTRACT(MONTH FROM u.created_at) AS months_since,
          SUM(i.quantity * i.unit_price) AS sales
        FROM users AS u
        JOIN orders AS o ON o.user_id = u.id
        JOIN order_items AS i ON i.order_id = o.id
        WHERE o.status <> 'cancelled'
        GROUP BY 1, 2
      ),
      cohort_sizes AS (
        SELECT TO_CHAR(u.created_at, 'YYYY-MM') AS cohort, COUNT(DISTINCT u.id) AS cohort_users
        FROM users AS u
        JOIN orders AS o ON o.user_id = u.id
        WHERE o.status <> 'cancelled'
        GROUP BY 1
      )
      SELECT
        m.cohort,
        m.months_since::int AS months_since,
        c.cohort_users,
        SUM(m.sales) OVER (PARTITION BY m.cohort ORDER BY m.months_since) AS cumulative_sales,
        ROUND(SUM(m.sales) OVER (PARTITION BY m.cohort ORDER BY m.months_since) * 1.0 / c.cohort_users) AS ltv
      FROM monthly AS m
      JOIN cohort_sizes AS c ON c.cohort = m.cohort
      WHERE m.months_since >= 0
      ORDER BY m.cohort, m.months_since
    reason: コホートの会員数を「購入した会員」だけで数えている。LTV は、購入していない会員も含めた 1 人あたりの金額なので、`users` 全体からコホートの人数を数える
  - sql: |
      WITH cohort_sizes AS (
        SELECT TO_CHAR(created_at, 'YYYY-MM') AS cohort, COUNT(*) AS cohort_users
        FROM users
        GROUP BY TO_CHAR(created_at, 'YYYY-MM')
      ),
      monthly AS (
        SELECT
          TO_CHAR(u.created_at, 'YYYY-MM') AS cohort,
          (EXTRACT(YEAR FROM o.ordered_at) - EXTRACT(YEAR FROM u.created_at)) * 12
            + EXTRACT(MONTH FROM o.ordered_at) - EXTRACT(MONTH FROM u.created_at) AS months_since,
          SUM(i.quantity * i.unit_price) AS sales
        FROM users AS u
        JOIN orders AS o ON o.user_id = u.id
        JOIN order_items AS i ON i.order_id = o.id
        WHERE o.status <> 'cancelled'
        GROUP BY 1, 2
      )
      SELECT
        m.cohort,
        m.months_since::int AS months_since,
        c.cohort_users,
        SUM(m.sales) OVER (PARTITION BY m.cohort ORDER BY m.months_since) AS cumulative_sales,
        ROUND(SUM(m.sales) OVER (PARTITION BY m.cohort ORDER BY m.months_since) * 1.0 / c.cohort_users) AS ltv
      FROM monthly AS m
      JOIN cohort_sizes AS c ON c.cohort = m.cohort
      ORDER BY m.cohort, m.months_since
    reason: 登録より前の日付の注文（`months_since` が負）を除いていない。負の月の売上が累計の先頭に入り、0 か月目以降の累計がずれる
  - sql: |
      WITH cohort_sizes AS (
        SELECT TO_CHAR(created_at, 'YYYY-MM') AS cohort, COUNT(*) AS cohort_users
        FROM users
        GROUP BY TO_CHAR(created_at, 'YYYY-MM')
      ),
      monthly AS (
        SELECT
          TO_CHAR(u.created_at, 'YYYY-MM') AS cohort,
          (EXTRACT(YEAR FROM o.ordered_at) - EXTRACT(YEAR FROM u.created_at)) * 12
            + EXTRACT(MONTH FROM o.ordered_at) - EXTRACT(MONTH FROM u.created_at) AS months_since,
          SUM(i.quantity * i.unit_price) AS sales
        FROM users AS u
        JOIN orders AS o ON o.user_id = u.id
        JOIN order_items AS i ON i.order_id = o.id
        WHERE o.status <> 'cancelled'
        GROUP BY 1, 2
      )
      SELECT
        m.cohort,
        m.months_since::int AS months_since,
        c.cohort_users,
        m.sales AS cumulative_sales,
        ROUND(m.sales * 1.0 / c.cohort_users) AS ltv
      FROM monthly AS m
      JOIN cohort_sizes AS c ON c.cohort = m.cohort
      WHERE m.months_since >= 0
      ORDER BY m.cohort, m.months_since
    reason: その月の売上をそのまま出していて、累計になっていない。`SUM(...) OVER (PARTITION BY コホート ORDER BY months_since)` で、コホートごとに月を追って足していく
hints:
  - 登録月からの経過月数は、年の差 × 12 + 月の差で求められます。コホートと経過月数ごとに売上を合計した CTE を作り、コホートの会員数は `users` から別に数えます。
  - 累計は `SUM(sales) OVER (PARTITION BY cohort ORDER BY months_since)` です。経過月数が負の行は、ウィンドウ関数の前（`WHERE` や CTE の中）で除きます。
---

## 解説

実務では、登録した月ごとの会員が、時間がたつにつれてどのくらい購入額を積み上げるか（LTV の伸び方）を比べます。広告を強化した月に登録した会員の LTV が低ければ、集客の質が落ちていた、といった判断ができます。

### 考え方

1. 会員を登録月（コホート）に分け、コホートごとの会員数を数える（購入していない会員も含める）
2. 注文を「登録から何か月目か」に直し、コホートと月数ごとに売上を合計する
3. コホートごとに月数の順で累計を取り、会員数で割る

### 模範解答の説明

```sql
WITH cohort_sizes AS (
  SELECT TO_CHAR(created_at, 'YYYY-MM') AS cohort, COUNT(*) AS cohort_users
  FROM users
  GROUP BY TO_CHAR(created_at, 'YYYY-MM')
),
monthly AS (
  SELECT
    TO_CHAR(u.created_at, 'YYYY-MM') AS cohort,
    (EXTRACT(YEAR FROM o.ordered_at) - EXTRACT(YEAR FROM u.created_at)) * 12
      + EXTRACT(MONTH FROM o.ordered_at) - EXTRACT(MONTH FROM u.created_at) AS months_since,
    SUM(i.quantity * i.unit_price) AS sales
  FROM users AS u
  JOIN orders AS o ON o.user_id = u.id
  JOIN order_items AS i ON i.order_id = o.id
  WHERE o.status <> 'cancelled'
  GROUP BY 1, 2
)
SELECT
  m.cohort,
  m.months_since::int AS months_since,
  c.cohort_users,
  SUM(m.sales) OVER (PARTITION BY m.cohort ORDER BY m.months_since) AS cumulative_sales,
  ROUND(SUM(m.sales) OVER (PARTITION BY m.cohort ORDER BY m.months_since) * 1.0 / c.cohort_users) AS ltv
FROM monthly AS m
JOIN cohort_sizes AS c ON c.cohort = m.cohort
WHERE m.months_since >= 0
ORDER BY m.cohort, m.months_since
```

- `months_since` は、年の差に 12 を掛けて月の差を足した「月数の差」です。登録と同じ月の注文は 0 になります。
- `WHERE m.months_since >= 0` は、登録日より前の日付の注文を除きます。ウィンドウ関数は `WHERE` のあとで計算されるので、除いた行は累計に入りません。
- `PARTITION BY m.cohort ORDER BY m.months_since` で、コホートごとに月数の順に売上を足します。月数は行ごとに異なるので、`ORDER BY` だけの既定のフレームでも累計になります。
- LTV の分母は `cohort_users` で、購入していない会員も含みます。

サンプルデータでは 21 行が出ます。2025-01 のコホート（3 人）は、0 か月目で累計 56,920 円（1 人あたり 18,973 円）、8 か月目には累計 299,080 円（1 人あたり 99,693 円）になります。月によっては売上のない月数があり、その行は出ません。

### よくある間違い

- **分母を購入者だけにする**: 購入していない会員が抜けて、LTV が大きく出ます。
- **累計にしない**: その月の売上だけだと、LTV の伸び方が見えません。
- **負の月数を除かない**: 登録前の注文が先頭に混ざります。

### 方言メモ

`TO_CHAR(日付, 'YYYY-MM')` は MySQL では `DATE_FORMAT(日付, '%Y-%m')` です。月数の差は MySQL では `TIMESTAMPDIFF(MONTH, ...)` が使えますが、日付どうしの月数の数え方が異なるので、月の初日に揃えてから差を取ると安全です。`SUM() OVER` は MySQL 8.0 以降で使えます。
