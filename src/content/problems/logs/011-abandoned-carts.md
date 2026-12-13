---
title: カゴ落ちした会員
course: logs
order: 11
difficulty: medium
dataset: events
ordered: true
tags: [NOT EXISTS, MAX, CTE, 日付]
statement: |
  カートに入れたのに、その後 24 時間以内に購入しなかった会員（カゴ落ち）を取り出してください。この結果は、「カートに商品が残っています」というリマインドメールを送る対象者の一覧になります。

  - 会員ごとに、最後の `add_to_cart` の `event_time`（`last_cart_at`）を基準にする
  - 基準の日時 `last_cart_at` 以降 `last_cart_at` の 24 時間後まで（24 時間ちょうども含む）に、同じ会員の `purchase` がなければカゴ落ちとする。`last_cart_at` より前の購入は、購入とみなさない
  - 24 時間の経過がログの期間（`2025-09-28` まで）に収まるように、`last_cart_at` が `2025-09-28 00:00:00` より前の会員だけを対象にする
  - 出力する列は `user_id`、`channel`（`app_users.channel`）、`last_cart_at` の 3 列（この順）
  - 並び順は `last_cart_at` の昇順、同じ場合は `user_id` の昇順
answers:
  postgres: |
    WITH last_carts AS (
      SELECT user_id, MAX(event_time) AS last_cart_at
      FROM events
      WHERE event_name = 'add_to_cart'
      GROUP BY user_id
    )
    SELECT c.user_id, a.channel, c.last_cart_at
    FROM last_carts AS c
    JOIN app_users AS a ON a.user_id = c.user_id
    WHERE c.last_cart_at < TIMESTAMP '2025-09-28 00:00:00'
      AND NOT EXISTS (
        SELECT 1
        FROM events AS p
        WHERE p.user_id = c.user_id
          AND p.event_name = 'purchase'
          AND p.event_time >= c.last_cart_at
          AND p.event_time <= c.last_cart_at + INTERVAL '24 hours'
      )
    ORDER BY c.last_cart_at, c.user_id
wrongAnswers:
  - sql: |
      WITH last_carts AS (
        SELECT user_id, MAX(event_time) AS last_cart_at
        FROM events
        WHERE event_name = 'add_to_cart'
        GROUP BY user_id
      )
      SELECT c.user_id, a.channel, c.last_cart_at
      FROM last_carts AS c
      JOIN app_users AS a ON a.user_id = c.user_id
      WHERE c.last_cart_at < TIMESTAMP '2025-09-28 00:00:00'
        AND c.user_id NOT IN (
          SELECT user_id FROM events WHERE event_name = 'purchase'
        )
      ORDER BY c.last_cart_at, c.user_id
    reason: 購入が 1 回でもある会員を全員除いている。カートの前に購入した会員や、24 時間より後に購入した会員は、このカートについてはカゴ落ちなのに外れてしまう。購入が「カートの後 24 時間以内」にあるかを見る
  - sql: |
      WITH last_carts AS (
        SELECT user_id, MAX(event_time) AS last_cart_at
        FROM events
        WHERE event_name = 'add_to_cart'
        GROUP BY user_id
      )
      SELECT c.user_id, a.channel, c.last_cart_at
      FROM last_carts AS c
      JOIN app_users AS a ON a.user_id = c.user_id
      WHERE c.last_cart_at < TIMESTAMP '2025-09-28 00:00:00'
        AND NOT EXISTS (
          SELECT 1
          FROM events AS p
          WHERE p.user_id = c.user_id
            AND p.event_name = 'purchase'
            AND p.event_time <= c.last_cart_at + INTERVAL '24 hours'
        )
      ORDER BY c.last_cart_at, c.user_id
    reason: 購入の下限がなく、カートより前の購入も「購入した」とみなしている。購入してからカートに入れ直した会員が、カゴ落ちから外れてしまう
  - sql: |
      WITH first_carts AS (
        SELECT user_id, MIN(event_time) AS last_cart_at
        FROM events
        WHERE event_name = 'add_to_cart'
        GROUP BY user_id
      )
      SELECT c.user_id, a.channel, c.last_cart_at
      FROM first_carts AS c
      JOIN app_users AS a ON a.user_id = c.user_id
      WHERE c.last_cart_at < TIMESTAMP '2025-09-28 00:00:00'
        AND NOT EXISTS (
          SELECT 1
          FROM events AS p
          WHERE p.user_id = c.user_id
            AND p.event_name = 'purchase'
            AND p.event_time >= c.last_cart_at
            AND p.event_time <= c.last_cart_at + INTERVAL '24 hours'
        )
      ORDER BY c.last_cart_at, c.user_id
    reason: 最初のカートを基準にしている（`MIN`）。最初のカートのあとに何度かカートに入れ直した会員は、最後のカートの状態でリマインドするべきなので、基準は `MAX`
hints:
  - まず会員ごとの最後の `add_to_cart` を `MAX(event_time)` で求めます。その結果と `events` の `purchase` を、`NOT EXISTS` で突き合わせます。
  - '`NOT EXISTS` の中で、購入の `event_time` が「カートの日時以上、カートの日時 + `INTERVAL ''24 hours''` 以下」という条件を書きます。'
---

## 解説

実務では、カートに商品を入れたまま購入しなかった会員（カゴ落ち）に、リマインドメールやプッシュ通知を送ります。結果は、そのまま送信対象者のリストとして使えます。

### 考え方

「購入していない」会員を探すとき、会員ごとの購入が 1 件もないかではなく、「カートの後の一定時間内に購入がないか」を調べます。すでに購入した会員を丸ごと除くと、以前に買ったことがあるだけの会員が対象から消えてしまうからです。

### 模範解答の説明

```sql
WITH last_carts AS (
  SELECT user_id, MAX(event_time) AS last_cart_at
  FROM events
  WHERE event_name = 'add_to_cart'
  GROUP BY user_id
)
SELECT c.user_id, a.channel, c.last_cart_at
FROM last_carts AS c
JOIN app_users AS a ON a.user_id = c.user_id
WHERE c.last_cart_at < TIMESTAMP '2025-09-28 00:00:00'
  AND NOT EXISTS (
    SELECT 1
    FROM events AS p
    WHERE p.user_id = c.user_id
      AND p.event_name = 'purchase'
      AND p.event_time >= c.last_cart_at
      AND p.event_time <= c.last_cart_at + INTERVAL '24 hours'
  )
ORDER BY c.last_cart_at, c.user_id
```

- `last_carts` は、会員ごとの最後のカートの日時です。
- `NOT EXISTS` は、条件に合う購入が 1 件もないときに真になります。カートの日時から 24 時間以内の購入があれば、その会員は対象から外れます。
- `c.last_cart_at < '2025-09-28 00:00:00'` は、24 時間たつ前にログが終わっている会員（まだ購入するかもしれない会員）を除くための条件です。

サンプルデータでは 7 人が該当します。たとえば会員 6 は、カートに入れる前（9/5）に購入していますが、9/8 のカートの後には購入していないので、カゴ落ちです。会員 10 は 9/10 に購入していますが、カートの 26 時間後なので、24 時間以内ではなくカゴ落ちとみなします。

### よくある間違い

- **購入のある会員を全員除く**: 過去に購入した会員のカゴ落ちを見逃します。
- **カートより前の購入を数える**: 順序を考えないと、購入の後でカートに入れた会員が外れます。
- **最初のカートを基準にする**: 最後にカートに入れた時点の状態でリマインドします。

### 方言メモ

`INTERVAL '24 hours'` は PostgreSQL の書き方です。MySQL では `c.last_cart_at + INTERVAL 24 HOUR` と書きます。`NOT EXISTS` と CTE は MySQL 8.0 以降でそのまま使えます。
