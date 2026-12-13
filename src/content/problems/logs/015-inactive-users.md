---
title: 7 日以上使っていない会員
course: logs
order: 15
difficulty: easy
dataset: events
ordered: true
tags: [MAX, 日付, GROUP BY, CTE]
statement: |
  基準日を `2025-09-28` として、最後にアプリを使った日から 7 日以上たっている会員を求めてください。離脱しかけている会員への呼び戻しメッセージ（プッシュ通知やメール）を送る対象を絞るための指標です。

  - 「最後に使った日」は、会員の全イベントのうち最も新しい `event_time` の日付（`event_time::date`）
  - 経過日数 `days_inactive` は、基準日 − 最後に使った日（日数）。7 以上の会員が対象（ちょうど 7 日前に最後に使った会員も含める）
  - イベントが 1 件もない会員は、最後に使った日が決まらないので出力しない
  - 出力する列は `user_id`、`channel`（`app_users.channel`）、`last_active_date`（最後に使った日）、`days_inactive` の 4 列（この順）
  - 並び順は `days_inactive` の降順、同じ場合は `user_id` の昇順
answers:
  postgres: |
    WITH last_active AS (
      SELECT user_id, MAX(event_time)::date AS last_active_date
      FROM events
      GROUP BY user_id
    )
    SELECT
      a.user_id,
      a.channel,
      l.last_active_date,
      DATE '2025-09-28' - l.last_active_date AS days_inactive
    FROM last_active AS l
    JOIN app_users AS a ON a.user_id = l.user_id
    WHERE DATE '2025-09-28' - l.last_active_date >= 7
    ORDER BY days_inactive DESC, a.user_id
wrongAnswers:
  - sql: |
      SELECT
        a.user_id,
        a.channel,
        MIN(e.event_time)::date AS last_active_date,
        DATE '2025-09-28' - MIN(e.event_time)::date AS days_inactive
      FROM events AS e
      JOIN app_users AS a ON a.user_id = e.user_id
      GROUP BY a.user_id, a.channel
      HAVING DATE '2025-09-28' - MIN(e.event_time)::date >= 7
      ORDER BY days_inactive DESC, a.user_id
    reason: '`MIN` で最初に使った日を求めている。最近も使っている会員まで、最初のイベントが古いというだけで対象になる。「最後に使った日」は `MAX`'
  - sql: |
      SELECT
        a.user_id,
        a.channel,
        MAX(e.event_time)::date AS last_active_date,
        DATE '2025-09-28' - MAX(e.event_time)::date AS days_inactive
      FROM events AS e
      JOIN app_users AS a ON a.user_id = e.user_id
      WHERE e.event_time::date <= DATE '2025-09-21'
      GROUP BY a.user_id, a.channel
      ORDER BY days_inactive DESC, a.user_id
    reason: 先に「7 日以上前のイベント」に絞ってから最後の日を求めている。最近も使っている会員でも、古いイベントがあれば残ってしまい、最後に使った日も古い日付になる。まず会員ごとの最後の日を求めてから、基準日との差で絞る
  - sql: |
      WITH last_active AS (
        SELECT user_id, MAX(event_time)::date AS last_active_date
        FROM events
        GROUP BY user_id
      )
      SELECT
        a.user_id,
        a.channel,
        l.last_active_date,
        DATE '2025-09-28' - l.last_active_date AS days_inactive
      FROM last_active AS l
      JOIN app_users AS a ON a.user_id = l.user_id
      WHERE DATE '2025-09-28' - l.last_active_date > 7
      ORDER BY days_inactive DESC, a.user_id
    reason: '`> 7` なので、ちょうど 7 日前に最後に使った会員が抜ける。「7 日以上」は `>= 7`'
hints:
  - まず会員ごとの最後のイベントの日付を `MAX(event_time)::date` で求めます。
  - PostgreSQL では、日付どうしの引き算（`DATE '2025-09-28' - last_active_date`）で日数の差が求められます。その差が 7 以上の会員に絞ります。
---

## 解説

実務では、「最後に使ってから一定の日数がたった会員」を離脱の候補として、呼び戻しの通知を送ります。日数は、アプリの使われ方（毎日使うアプリか、週に 1 回のアプリか）に合わせて決めます。

### 考え方

「最後に使った日」は、会員ごとに `MAX(event_time)` を取れば決まります。基準日との差で絞る処理は、その集計の後に行います。集計の前にイベントを絞ってしまうと、「最近も使っている会員」の古いイベントまで拾ってしまいます。

### 模範解答の説明

```sql
WITH last_active AS (
  SELECT user_id, MAX(event_time)::date AS last_active_date
  FROM events
  GROUP BY user_id
)
SELECT
  a.user_id,
  a.channel,
  l.last_active_date,
  DATE '2025-09-28' - l.last_active_date AS days_inactive
FROM last_active AS l
JOIN app_users AS a ON a.user_id = l.user_id
WHERE DATE '2025-09-28' - l.last_active_date >= 7
ORDER BY days_inactive DESC, a.user_id
```

- `last_active` は、会員ごとの最後のイベントの日付です。イベントのない会員は、`events` に行がないので、ここに現れません。
- 「今日」ではなく固定の基準日を使うので、いつ実行しても同じ結果になります。
- `>= 7` で、ちょうど 7 日前の会員も含めます。

サンプルデータでは 12 人が該当します。最も長いのは会員 4 の 25 日（最後に使った日が 9/3）で、会員 16 は 9/21 なのでちょうど 7 日です。

### よくある間違い

- **`MIN` を使う**: 最初に使った日になってしまいます。
- **集計の前にイベントを絞る**: 最近使っている会員も混ざります。
- **`> 7` にする**: ちょうど 7 日の会員が抜けます。

### 方言メモ

日付の引き算は PostgreSQL の書き方です。MySQL では `DATEDIFF('2025-09-28', DATE(MAX(event_time)))` を使います。`::date` は MySQL では `DATE(...)` と書きます。
