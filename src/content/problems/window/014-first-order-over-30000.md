---
title: 累計 3 万円に達した注文
course: window
order: 14
difficulty: hard
dataset: ec
ordered: true
tags: [ウィンドウ関数, SUM OVER, 累計, ROWS, PARTITION BY, CTE, サブクエリ]
statement: |
  キャンセルされていない注文（`orders.status` が `'cancelled'` 以外）について、会員ごとの累計購入額が初めて 30,000 円以上になった注文を、会員ごとに 1 件ずつ求めてください。注文の金額は、注文明細の `quantity * unit_price` の合計とします。

  - 対象は `status` が `'cancelled'` 以外の注文のみ
  - 同じ会員の中で、注文日（`ordered_at`）の昇順、同日なら `id` の昇順を注文の順番とする。累計は、この順番で 1 件ずつ加えていった合計（その注文を含む）
  - 累計が 30,000 円以上になったことのない会員は出力しない
  - 出力する列は `user_id`、`id`（注文ID）、`ordered_at`、`order_amount`（その注文の金額）、`cumulative_amount`（その注文までの累計購入額）の 5 列（この順）
  - 注文明細が 1 行もない注文は対象外（累計にも数えない）
  - 並び順は `user_id` の昇順
answers:
  postgres: |
    WITH order_totals AS (
      SELECT
        o.id,
        o.user_id,
        o.ordered_at,
        SUM(oi.quantity * oi.unit_price) AS order_amount
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      WHERE o.status <> 'cancelled'
      GROUP BY o.id, o.user_id, o.ordered_at
    ),
    cumulative AS (
      SELECT
        user_id,
        id,
        ordered_at,
        order_amount,
        SUM(order_amount) OVER (
          PARTITION BY user_id
          ORDER BY ordered_at, id
          ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
        ) AS cumulative_amount
      FROM order_totals
    )
    SELECT user_id, id, ordered_at, order_amount, cumulative_amount
    FROM cumulative
    WHERE cumulative_amount >= 30000
      AND cumulative_amount - order_amount < 30000
    ORDER BY user_id
wrongAnswers:
  - sql: |
      WITH order_totals AS (
        SELECT
          o.id,
          o.user_id,
          o.ordered_at,
          SUM(oi.quantity * oi.unit_price) AS order_amount
        FROM orders AS o
        JOIN order_items AS oi ON oi.order_id = o.id
        WHERE o.status <> 'cancelled'
        GROUP BY o.id, o.user_id, o.ordered_at
      ),
      cumulative AS (
        SELECT
          user_id,
          id,
          ordered_at,
          order_amount,
          SUM(order_amount) OVER (
            PARTITION BY user_id
            ORDER BY ordered_at, id
            ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
          ) AS cumulative_amount
        FROM order_totals
      )
      SELECT user_id, id, ordered_at, order_amount, cumulative_amount
      FROM cumulative
      WHERE cumulative_amount >= 30000
      ORDER BY user_id, id
    reason: 累計が 30,000 円以上の注文をすべて出しており、「初めて」達した注文 1 件に絞れていない
  - sql: |
      SELECT
        o.user_id,
        o.id,
        o.ordered_at,
        SUM(oi.quantity * oi.unit_price) AS order_amount,
        SUM(oi.quantity * oi.unit_price) AS cumulative_amount
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      WHERE o.status <> 'cancelled'
      GROUP BY o.user_id, o.id, o.ordered_at
      HAVING SUM(oi.quantity * oi.unit_price) >= 30000
      ORDER BY o.user_id, o.id
    reason: 1 件の注文の金額だけで判定しており、複数の注文を重ねて累計が 30,000 円に達した会員を拾えていない
  - sql: |
      WITH order_totals AS (
        SELECT
          o.id,
          o.user_id,
          o.ordered_at,
          SUM(oi.quantity * oi.unit_price) AS order_amount
        FROM orders AS o
        JOIN order_items AS oi ON oi.order_id = o.id
        WHERE o.status <> 'cancelled'
        GROUP BY o.id, o.user_id, o.ordered_at
      ),
      cumulative AS (
        SELECT
          user_id,
          id,
          ordered_at,
          order_amount,
          SUM(order_amount) OVER (
            PARTITION BY user_id
            ORDER BY ordered_at
          ) AS cumulative_amount
        FROM order_totals
      )
      SELECT user_id, id, ordered_at, order_amount, cumulative_amount
      FROM cumulative
      WHERE cumulative_amount >= 30000
        AND cumulative_amount - order_amount < 30000
      ORDER BY user_id
    reason: ORDER BY が ordered_at だけで既定のフレーム（RANGE）になり、同じ日の注文がまとめて加算されるため、累計額や「初めて達した」注文の判定がずれる
hints:
  - まず注文ごとの金額を求め、会員ごとの累計を `SUM(...) OVER (PARTITION BY user_id ORDER BY ordered_at, id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)` で付けます。
  - 「初めて 30,000 円以上になった」注文は、その注文までの累計が 30,000 以上で、かつ 1 つ前の注文までの累計（累計 − その注文の金額）が 30,000 未満の注文です。
  - ウィンドウ関数の結果は `WHERE` で使えないので、累計を付けた CTE の外側で絞り込みます。
---

## 解説

### 考え方

「累計が初めて基準を超えた行」は、累計を求めたあとで、次の 2 つの条件を同時に満たす行として見つけます。

- この注文までの累計は、基準（30,000 円）以上である
- この注文を除いた累計（= 累計 − この注文の金額）は、基準未満である

注文は金額が正の値で累計が単調に増えるので、この条件を満たす行は会員ごとにちょうど 1 件になります。

### 模範解答の説明

```sql
WITH order_totals AS (
  SELECT
    o.id,
    o.user_id,
    o.ordered_at,
    SUM(oi.quantity * oi.unit_price) AS order_amount
  FROM orders AS o
  JOIN order_items AS oi ON oi.order_id = o.id
  WHERE o.status <> 'cancelled'
  GROUP BY o.id, o.user_id, o.ordered_at
),
cumulative AS (
  SELECT
    user_id,
    id,
    ordered_at,
    order_amount,
    SUM(order_amount) OVER (
      PARTITION BY user_id
      ORDER BY ordered_at, id
      ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
    ) AS cumulative_amount
  FROM order_totals
)
SELECT user_id, id, ordered_at, order_amount, cumulative_amount
FROM cumulative
WHERE cumulative_amount >= 30000
  AND cumulative_amount - order_amount < 30000
ORDER BY user_id
```

- 1 つ目の CTE で、キャンセルを除いた注文ごとの金額を求めます。
- 2 つ目の CTE で、会員ごとに注文順の累計を付けます。同日の注文も 1 件ずつ加えるよう、`ROWS` で指定し、`ORDER BY` に `id` も入れています。
- 最後に、累計が基準以上になった最初の行だけを残します。累計が基準に届いていない会員の行は、1 つ目の条件で落ちるので出力されません。
- 累計が基準以上になった行は、その後の注文でも続きますが、2 つ目の条件（直前までの累計が基準未満）を満たすのは最初の 1 行だけです。

### よくある間違い

- `WHERE cumulative_amount >= 30000` だけで絞る: 基準を超えた後の注文もすべて残り、「初めて」になりません。
- 1 件の注文の金額で判定する: `HAVING SUM(...) >= 30000` のように注文単位で見ると、複数の注文を合わせて基準に達した会員を拾えません。
- `ORDER BY ordered_at` だけで累計を取る: 既定のフレームでは同日の注文がまとめて加算され、「その注文までの累計」がずれます。

### 方言メモ

MySQL 8.0 以降でも同じ書き方です。基準の判定に使った「累計 − 金額」は、`LAG` で「1 つ前の行の累計」を取って判定する書き方もあります。
