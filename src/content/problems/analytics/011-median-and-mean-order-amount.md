---
title: 月別の注文金額の中央値と平均
course: analytics
order: 11
difficulty: medium
dataset: ec
ordered: true
tags: [PERCENTILE_CONT, 中央値, AVG, CTE, GROUP BY]
statement: |
  月次レポートで「1 回の注文の金額は、ふつうどのくらいか」を示すために、月ごとの注文金額の平均と中央値を求めてください。平均は一部の高額な注文に引っ張られるため、中央値を並べて載せると実態が分かりやすくなります。

  - キャンセルされていない注文（`orders.status` が `'cancelled'` 以外）だけを対象にする
  - 1 件の注文の金額は、その注文の明細の `quantity * unit_price` の合計とする
  - 月は `orders.ordered_at` の年月とする
  - 注文明細が 1 件もない注文は対象外（`order_count` にも数えない）
  - 出力する列は `month`（`'2025-01'` のような `YYYY-MM` 形式の文字列）、`order_count`（注文数）、`avg_amount`（注文金額の平均）、`median_amount`（注文金額の中央値）の 4 列（この順）
  - `avg_amount` と `median_amount` は、小数第 1 位で四捨五入した整数にする。中央値は、注文数が偶数の月は真ん中 2 件の平均とする（連続値の中央値）
  - 並び順は `month` の昇順
  - 注文（キャンセル除く）のない月は出力しなくてよい
answers:
  postgres: |
    WITH order_totals AS (
      SELECT
        o.id,
        TO_CHAR(o.ordered_at, 'YYYY-MM') AS month,
        SUM(i.quantity * i.unit_price) AS amount
      FROM orders AS o
      JOIN order_items AS i ON i.order_id = o.id
      WHERE o.status <> 'cancelled'
      GROUP BY o.id, TO_CHAR(o.ordered_at, 'YYYY-MM')
    )
    SELECT
      month,
      COUNT(*) AS order_count,
      ROUND(AVG(amount)) AS avg_amount,
      ROUND((PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY amount))::numeric) AS median_amount
    FROM order_totals
    GROUP BY month
    ORDER BY month
wrongAnswers:
  - sql: |
      WITH order_totals AS (
        SELECT
          o.id,
          TO_CHAR(o.ordered_at, 'YYYY-MM') AS month,
          SUM(i.quantity * i.unit_price) AS amount
        FROM orders AS o
        JOIN order_items AS i ON i.order_id = o.id
        WHERE o.status <> 'cancelled'
        GROUP BY o.id, TO_CHAR(o.ordered_at, 'YYYY-MM')
      )
      SELECT
        month,
        COUNT(*) AS order_count,
        ROUND(AVG(amount)) AS avg_amount,
        ROUND(AVG(amount)) AS median_amount
      FROM order_totals
      GROUP BY month
      ORDER BY month
    reason: 中央値の列にも平均を出している。高額な注文が 1 件あると平均は大きく動くが、中央値は動かない。2 つの値が違うことに意味があるので、`PERCENTILE_CONT` で中央値を求める
  - sql: |
      SELECT
        TO_CHAR(o.ordered_at, 'YYYY-MM') AS month,
        COUNT(DISTINCT o.id) AS order_count,
        ROUND(SUM(i.quantity * i.unit_price) * 1.0 / COUNT(DISTINCT o.id)) AS avg_amount,
        ROUND((PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY i.quantity * i.unit_price))::numeric) AS median_amount
      FROM orders AS o
      JOIN order_items AS i ON i.order_id = o.id
      WHERE o.status <> 'cancelled'
      GROUP BY TO_CHAR(o.ordered_at, 'YYYY-MM')
      ORDER BY month
    reason: 明細の行ごとの金額で中央値を取っている。求めたいのは「注文 1 件あたり」の金額なので、先に注文ごとに合計してから中央値を取る
  - sql: |
      WITH order_totals AS (
        SELECT
          o.id,
          TO_CHAR(o.ordered_at, 'YYYY-MM') AS month,
          SUM(i.quantity * i.unit_price) AS amount
        FROM orders AS o
        JOIN order_items AS i ON i.order_id = o.id
        WHERE o.status <> 'cancelled'
        GROUP BY o.id, TO_CHAR(o.ordered_at, 'YYYY-MM')
      )
      SELECT
        month,
        COUNT(*) AS order_count,
        ROUND(AVG(amount)) AS avg_amount,
        ROUND((PERCENTILE_DISC(0.5) WITHIN GROUP (ORDER BY amount))::numeric) AS median_amount
      FROM order_totals
      GROUP BY month
      ORDER BY month
    reason: '`PERCENTILE_DISC` は実在する値を 1 つ選ぶので、注文数が偶数の月は真ん中 2 件のうち小さい方になる。真ん中 2 件の平均にするには `PERCENTILE_CONT` を使う'
hints:
  - 先に注文ごとの金額（明細の合計）を CTE で求めます。明細のままでは、中央値が「注文」ではなく「明細行」の中央値になってしまいます。
  - '中央値は `PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY 金額)` で求められます。結果は小数なので、`::numeric` にしてから `ROUND` します。'
---

## 解説

実務では、月次レポートの「客単価」に平均と中央値を並べて載せることがよくあります。平均は高額な注文に引っ張られるので、「ふつうの注文」の大きさを見るには中央値のほうが向いています。

### 考え方

1. 注文ごとの金額を求める（明細の `quantity * unit_price` を注文単位で合計）
2. 月ごとに、その金額の平均と中央値を求める

中央値は `AVG` のような単純な集計関数ではなく、`PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY ...)` という「順序つき集合集計関数」で求めます。

### 模範解答の説明

```sql
WITH order_totals AS (
  SELECT
    o.id,
    TO_CHAR(o.ordered_at, 'YYYY-MM') AS month,
    SUM(i.quantity * i.unit_price) AS amount
  FROM orders AS o
  JOIN order_items AS i ON i.order_id = o.id
  WHERE o.status <> 'cancelled'
  GROUP BY o.id, TO_CHAR(o.ordered_at, 'YYYY-MM')
)
SELECT
  month,
  COUNT(*) AS order_count,
  ROUND(AVG(amount)) AS avg_amount,
  ROUND((PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY amount))::numeric) AS median_amount
FROM order_totals
GROUP BY month
ORDER BY month
```

- `order_totals` は、キャンセルを除いた注文ごとの金額を求めた表です。
- `PERCENTILE_CONT(0.5)` は、金額を小さい順に並べたときの真ん中の値を返します。件数が偶数なら、真ん中 2 件の平均になります。
- `PERCENTILE_CONT` の結果は `double precision` なので、`::numeric` にしてから `ROUND` で整数にします。

サンプルデータでは 9 か月分の行が出ます。たとえば 2025-01 は注文 5 件で、平均は 24,096 円ですが中央値は 7,960 円です。1 件だけ高額な注文があるため、平均が大きく引き上げられています。

### よくある間違い

- **明細の行ごとに中央値を取る**: 「注文 1 件の金額」ではなく「明細 1 行の金額」の中央値になります。先に注文単位で合計します。
- **`PERCENTILE_DISC` を使う**: 実在する値を選ぶので、偶数件のときは真ん中 2 件の小さい方になります。
- **キャンセルを含める**: キャンセルされた注文は売上ではありません。

### 方言メモ

`PERCENTILE_CONT ... WITHIN GROUP` は PostgreSQL（や Oracle、SQL Server）の書き方です。MySQL には中央値を求める専用の関数がなく、`ROW_NUMBER` や `NTILE` で真ん中の行を取り出す書き方になります。`TO_CHAR(日付, 'YYYY-MM')` は MySQL では `DATE_FORMAT(日付, '%Y-%m')` です。
