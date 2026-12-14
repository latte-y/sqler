---
title: 何回目の注文と累計購入額
course: window
order: 13
difficulty: medium
dataset: ec
ordered: true
tags: [ウィンドウ関数, ROW_NUMBER, SUM OVER, 累計, ROWS, PARTITION BY, CTE]
statement: |
  キャンセルされていない注文（`orders.status` が `'cancelled'` 以外）について、各注文がその会員の何回目の注文か、またその注文までの累計購入額を求めてください。注文の金額は、注文明細の `quantity * unit_price` の合計とします。

  - 対象は `status` が `'cancelled'` 以外の注文のみ。回数も累計も、キャンセルされていない注文だけで数える
  - 同じ会員の中で、注文日（`ordered_at`）の昇順、同日なら `id` の昇順を注文の順番とする。同日の注文は別々の回として数え、累計にも 1 件ずつ加える
  - 出力する列は `id`（注文ID）、`user_id`、`ordered_at`、`order_number`（その会員の何回目の注文か。1 から始まる）、`order_amount`（その注文の金額）、`cumulative_amount`（その注文までの累計購入額。その注文を含む）の 6 列（この順）
  - 注文明細が 1 行もない注文は対象外（回数にも累計にも数えない）
  - 並び順は `user_id` の昇順、`order_number` の昇順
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
    )
    SELECT
      id,
      user_id,
      ordered_at,
      ROW_NUMBER() OVER (
        PARTITION BY user_id
        ORDER BY ordered_at, id
      ) AS order_number,
      order_amount,
      SUM(order_amount) OVER (
        PARTITION BY user_id
        ORDER BY ordered_at, id
        ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
      ) AS cumulative_amount
    FROM order_totals
    ORDER BY user_id, order_number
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
      )
      SELECT
        id,
        user_id,
        ordered_at,
        ROW_NUMBER() OVER (
          PARTITION BY user_id
          ORDER BY ordered_at, id
        ) AS order_number,
        order_amount,
        SUM(order_amount) OVER (
          PARTITION BY user_id
          ORDER BY ordered_at
        ) AS cumulative_amount
      FROM order_totals
      ORDER BY user_id, order_number
    reason: 累計の ORDER BY が ordered_at だけで、既定のフレーム（RANGE）では同じ日の注文がまとめて加算され、同日の最初の注文の累計に後の注文の金額まで入ってしまう
  - sql: |
      WITH order_totals AS (
        SELECT
          o.id,
          o.user_id,
          o.ordered_at,
          SUM(oi.quantity * oi.unit_price) AS order_amount
        FROM orders AS o
        JOIN order_items AS oi ON oi.order_id = o.id
        GROUP BY o.id, o.user_id, o.ordered_at
      )
      SELECT
        id,
        user_id,
        ordered_at,
        ROW_NUMBER() OVER (
          PARTITION BY user_id
          ORDER BY ordered_at, id
        ) AS order_number,
        order_amount,
        SUM(order_amount) OVER (
          PARTITION BY user_id
          ORDER BY ordered_at, id
          ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
        ) AS cumulative_amount
      FROM order_totals
      ORDER BY user_id, order_number
    reason: キャンセルされた注文を除外しておらず、回数も累計もキャンセル分を含んでいる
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
      )
      SELECT
        id,
        user_id,
        ordered_at,
        ROW_NUMBER() OVER (ORDER BY user_id, ordered_at, id) AS order_number,
        order_amount,
        SUM(order_amount) OVER (
          ORDER BY user_id, ordered_at, id
          ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
        ) AS cumulative_amount
      FROM order_totals
      ORDER BY user_id, order_number
    reason: PARTITION BY user_id がなく、会員ごとではなく全体での通し番号と累計になっている
hints:
  - 何回目かは `ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY ordered_at, id)` で付けられます。累計も同じ `PARTITION BY` と `ORDER BY` を使います。
  - 注文の金額は先に `GROUP BY` で注文ごとにまとめておくと、あとのウィンドウ関数が書きやすくなります。
  - 同じ日の注文を 1 件ずつ加えるには、フレームを `ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW` と指定します。`ROWS` を使わないと、同じ日付の行がまとめて足されます。
---

## 解説

### 考え方

「何回目の注文か」は `ROW_NUMBER`、「その注文までの累計」は `SUM(...) OVER (ORDER BY ...)` です。どちらも会員ごとに区切り（`PARTITION BY user_id`）、同じ順序（`ORDER BY ordered_at, id`）で並べます。その前に、注文の金額（明細の合計）を注文ごとに求めておきます。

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
)
SELECT
  id,
  user_id,
  ordered_at,
  ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY ordered_at, id) AS order_number,
  order_amount,
  SUM(order_amount) OVER (
    PARTITION BY user_id
    ORDER BY ordered_at, id
    ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
  ) AS cumulative_amount
FROM order_totals
ORDER BY user_id, order_number
```

- CTE で、キャンセルを除いた注文ごとの金額を求めます。回数も累計も、ここに残った注文だけが対象です。
- `ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY ordered_at, id)` で、会員ごとに 1, 2, 3, ... と番号を付けます。同日の注文も `id` で順序が決まります。
- `SUM(order_amount) OVER (... ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)` は、会員の最初の注文から現在の行までの金額の合計です。

### ROWS と RANGE の違い

`ORDER BY` を指定してフレームを書かないとき、既定のフレームは `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW` です。`RANGE` は、`ORDER BY` の値が同じ行（同順位の行）をまとめて「現在の行」とみなします。そのため、`ORDER BY ordered_at` だけで同じ日に 2 件の注文があると、2 件とも同じ累計額（2 件分の合計）になります。

`ROWS` は物理的な行を 1 行ずつ数えます。同じ日の注文を 1 件ずつ加算したいときは、`ROWS` で指定するか、`ORDER BY ordered_at, id` のように並び順に `id` を足して同順位をなくします。この問題の模範解答は、両方を行って意図をはっきりさせています。

### よくある間違い

- `ORDER BY ordered_at` だけで累計を取る: 上で説明したとおり、同日の注文がまとめて加算されます。
- キャンセルの除外忘れ: 回数と累計の両方に影響します。
- `PARTITION BY user_id` を忘れる: 会員ごとではなく全体の通し番号と累計になります。

### 方言メモ

MySQL 8.0 以降でも、`ROW_NUMBER` と `ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW` は同じ書き方で使えます。
