---
title: カートに入れた後に購入した会員
course: logs
order: 6
difficulty: hard
dataset: events
ordered: true
tags: [CTE, MIN, JOIN, 日付]
statement: |
  会員ごとに、最初の `add_to_cart` より後に `purchase` した会員を取り出し、カートに入れてから購入するまでの時間（分）を求めてください。

  - 使うテーブル: `events`
  - 基準は、その会員の最初の `add_to_cart` の `event_time`（`first_cart_at`）
  - 購入の日時は、`first_cart_at` より後（`first_cart_at` と同じ日時は含めない）にある `purchase` のうち、最も早いものの `event_time`（`purchased_at`）。`first_cart_at` より前にした購入は無視する
  - カートに入れた後の購入が 1 件もない会員は出力しない（カートに入れていない会員も、購入より後にしかカートに入れていない会員も出さない）
  - `minutes_to_purchase` は、`first_cart_at` から `purchased_at` までの時間を分に直して、小数点以下を切り捨てた整数。日をまたいでも、全体の経過時間で数える（たとえば 26 時間 11 分なら 1571）
  - 出力する列は `user_id`、`first_cart_at`、`purchased_at`、`minutes_to_purchase` の 4 列（この順）
  - 並び順は `user_id` の昇順
answers:
  postgres: |
    WITH first_cart AS (
      SELECT user_id, MIN(event_time) AS first_cart_at
      FROM events
      WHERE event_name = 'add_to_cart'
      GROUP BY user_id
    )
    SELECT
      c.user_id,
      c.first_cart_at,
      MIN(p.event_time) AS purchased_at,
      FLOOR(EXTRACT(EPOCH FROM MIN(p.event_time) - c.first_cart_at) / 60)::int AS minutes_to_purchase
    FROM first_cart AS c
    JOIN events AS p
      ON p.user_id = c.user_id
     AND p.event_name = 'purchase'
     AND p.event_time > c.first_cart_at
    GROUP BY c.user_id, c.first_cart_at
    ORDER BY c.user_id
wrongAnswers:
  - sql: |
      WITH firsts AS (
        SELECT
          user_id,
          MIN(CASE WHEN event_name = 'add_to_cart' THEN event_time END) AS first_cart_at,
          MIN(CASE WHEN event_name = 'purchase' THEN event_time END) AS purchased_at
        FROM events
        GROUP BY user_id
      )
      SELECT
        user_id,
        first_cart_at,
        purchased_at,
        FLOOR(EXTRACT(EPOCH FROM purchased_at - first_cart_at) / 60)::int AS minutes_to_purchase
      FROM firsts
      WHERE first_cart_at IS NOT NULL AND purchased_at IS NOT NULL
      ORDER BY user_id
    reason: 'カートと購入の「両方ある」会員を取り出しているだけで、順序を見ていない。購入より後にしかカートに入れていない会員が混ざり、カートより前の購入が `purchased_at` に選ばれて、時間がマイナスになることもある'
  - sql: |
      WITH first_cart AS (
        SELECT user_id, MIN(event_time) AS first_cart_at
        FROM events
        WHERE event_name = 'add_to_cart'
        GROUP BY user_id
      )
      SELECT
        c.user_id,
        c.first_cart_at,
        MIN(p.event_time) AS purchased_at,
        ROUND(EXTRACT(EPOCH FROM MIN(p.event_time) - c.first_cart_at) / 60)::int AS minutes_to_purchase
      FROM first_cart AS c
      JOIN events AS p
        ON p.user_id = c.user_id
       AND p.event_name = 'purchase'
       AND p.event_time > c.first_cart_at
      GROUP BY c.user_id, c.first_cart_at
      ORDER BY c.user_id
    reason: '分への変換で `ROUND`（四捨五入）を使っているため、5 分 59 秒が 6 分になる。問題の指定は切り捨てなので `FLOOR` を使う'
  - sql: |
      WITH first_cart AS (
        SELECT user_id, MIN(event_time) AS first_cart_at
        FROM events
        WHERE event_name = 'add_to_cart'
        GROUP BY user_id
      )
      SELECT
        c.user_id,
        c.first_cart_at,
        MIN(p.event_time) AS purchased_at,
        EXTRACT(MINUTE FROM MIN(p.event_time) - c.first_cart_at)::int AS minutes_to_purchase
      FROM first_cart AS c
      JOIN events AS p
        ON p.user_id = c.user_id
       AND p.event_name = 'purchase'
       AND p.event_time > c.first_cart_at
      GROUP BY c.user_id, c.first_cart_at
      ORDER BY c.user_id
    reason: '`EXTRACT(MINUTE FROM 差)` は、経過時間の「分の部分」（0〜59）だけを返す。1 時間以上あいた場合は、時間や日の部分が落ちて、分の合計にならない'
hints:
  - 'まず会員ごとの最初の `add_to_cart` の日時を CTE で求め、`events` の購入を `ON` で「`event_time` がそれより後」と条件を付けて結合します。'
  - '時間差は `MIN(p.event_time) - c.first_cart_at`（interval）から、`EXTRACT(EPOCH FROM ...)`（秒）を 60 で割って、`FLOOR` で切り捨てます。'
---

## 解説

### 考え方

「カートに入れた会員が、その後購入したか」を見るには、順序を考える必要があります。「カートに入れたことがある」「購入したことがある」の両方があるだけでは、購入のあとにカートに入れた会員も含まれてしまいます。そこで、会員ごとの最初のカートの日時を基準にして、それより後にある購入を探します。

### 模範解答の説明

```sql
WITH first_cart AS (
  SELECT user_id, MIN(event_time) AS first_cart_at
  FROM events
  WHERE event_name = 'add_to_cart'
  GROUP BY user_id
)
SELECT
  c.user_id,
  c.first_cart_at,
  MIN(p.event_time) AS purchased_at,
  FLOOR(EXTRACT(EPOCH FROM MIN(p.event_time) - c.first_cart_at) / 60)::int AS minutes_to_purchase
FROM first_cart AS c
JOIN events AS p
  ON p.user_id = c.user_id
 AND p.event_name = 'purchase'
 AND p.event_time > c.first_cart_at
GROUP BY c.user_id, c.first_cart_at
ORDER BY c.user_id
```

- `first_cart` は、会員ごとの最初の `add_to_cart` の日時です。
- `events` を `purchase` に絞って結合し、条件 `p.event_time > c.first_cart_at` で「カートより後の購入」だけを残します。内部結合なので、カートより後の購入がない会員は消えます。
- 結合後は、会員ごとに複数の購入が並ぶので、`MIN(p.event_time)` で最も早い購入を取ります。
- 時間差は、`EXTRACT(EPOCH FROM ...)` で秒にして 60 で割り、`FLOOR` で切り捨てます。

サンプルデータでは 8 人が該当します。ほとんどは数分で購入していますが、1 人は、カートに入れた翌日に購入していて、1571 分かかっています。また、5 分 59 秒かかった会員は、切り捨てて 5 分になります。

サンプルには、次のような会員もいて、結果から外れます。

- 購入した後にしかカートに入れていない会員
- 購入が 2 回あり、1 回目はカートより前、2 回目がカートより後の会員（2 回目の購入までの時間を測る）

### よくある間違い

- **両方あるかだけ見る**: 順序を見ないと、購入したあとでカートに入れた会員が混ざります。
- **`ROUND` で丸める**: 5 分 59 秒が 6 分になります。「切り捨て」は `FLOOR` です。
- **`EXTRACT(MINUTE ...)` を使う**: 1 時間を超えると、分の部分しか取れません。

実務では、カートから購入までの時間が長いほど、迷っている人が多いと考えます。時間が長い会員にだけリマインドの通知を送る、といった使い方があります。なお、カートに入れたまま離脱した会員は、この問題の結果には出ません。

### 方言メモ

`EXTRACT(EPOCH FROM ...)` は PostgreSQL の書き方です。MySQL では `TIMESTAMPDIFF(MINUTE, c.first_cart_at, MIN(p.event_time))` で、分の差（小数点以下は切り捨て）を直接求められます。CTE は MySQL 8.0 以降で使えます。
