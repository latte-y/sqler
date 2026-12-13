---
title: 時間帯ごとの利用
course: logs
order: 2
difficulty: easy
dataset: events
ordered: true
tags: [EXTRACT, GROUP BY, COUNT DISTINCT]
statement: |
  行動ログ `events` から、時間帯（0 時〜23 時）ごとのイベント数と、イベントを起こした会員数を求めてください。

  - 時間帯は `event_time`（端末で操作が発生した日時）の「時」（0〜23 の整数）で決める。日付は区別せず、全期間をまとめて数える
  - 会員数は、その時間帯に 1 つでもイベントがあった会員の人数（同じ会員は 1 人と数える）
  - 出力する列は `event_hour`（時、整数）、`event_count`（イベント数）、`active_users`（会員数）の 3 列（この順）
  - 並び順は `event_hour` の昇順
  - イベントが 1 件もない時間帯は出力しなくてよい
answers:
  postgres: |
    SELECT
      EXTRACT(HOUR FROM event_time)::int AS event_hour,
      COUNT(*) AS event_count,
      COUNT(DISTINCT user_id) AS active_users
    FROM events
    GROUP BY EXTRACT(HOUR FROM event_time)::int
    ORDER BY event_hour
wrongAnswers:
  - sql: |
      SELECT
        EXTRACT(HOUR FROM received_at)::int AS event_hour,
        COUNT(*) AS event_count,
        COUNT(DISTINCT user_id) AS active_users
      FROM events
      GROUP BY EXTRACT(HOUR FROM received_at)::int
      ORDER BY event_hour
    reason: '時間帯を、ログが届いた時刻（`received_at`）で決めている。遅れて届いたイベントは、使われた時間帯とは別の時間帯に数えられてしまう。利用の時間帯は、操作が発生した `event_time` で見る'
  - sql: |
      SELECT
        EXTRACT(HOUR FROM event_time)::int AS event_hour,
        COUNT(*) AS event_count,
        COUNT(*) AS active_users
      FROM events
      GROUP BY EXTRACT(HOUR FROM event_time)::int
      ORDER BY event_hour
    reason: '会員数を `COUNT(*)` で出しているため、イベント数と同じ数字になる。人数は `COUNT(DISTINCT user_id)` で重複を除いて数える'
hints:
  - '時間帯は `EXTRACT(HOUR FROM event_time)` で取り出せます。`GROUP BY` にも同じ式を書きます。'
  - 'イベント数は `COUNT(*)`、会員数は `COUNT(DISTINCT user_id)` です。'
---

## 解説

### 考え方

「何時ごろに使われているか」は、通知を送る時間帯や、メンテナンスを入れる時間帯を決めるときの材料になります。日付は区別せず、時間（0〜23）だけでまとめます。

### 模範解答の説明

```sql
SELECT
  EXTRACT(HOUR FROM event_time)::int AS event_hour,
  COUNT(*) AS event_count,
  COUNT(DISTINCT user_id) AS active_users
FROM events
GROUP BY EXTRACT(HOUR FROM event_time)::int
ORDER BY event_hour
```

- `EXTRACT(HOUR FROM event_time)` は、日時の「時」の部分を取り出します。結果は数値（`numeric`）なので、`::int` で整数にそろえています。
- 「イベント数」と「会員数」は別の数字です。イベント数は行数（`COUNT(*)`）、会員数は重複を除いた人数（`COUNT(DISTINCT user_id)`）です。

サンプルデータでは 17 行が返ります。イベント数が多いのは 20 時台（36 件）と 17 時台（34 件）で、夜に使う会員が多いことが読み取れます。一方、1 時〜6 時はイベントがなく、行が出ません。

### よくある間違い

- **届いた時刻（`received_at`）で数える**: 通信が切れていた間のイベントが、届いた時間帯に混ざります。
- **会員数も `COUNT(*)` で数える**: イベント数と同じ数字になってしまいます。1 人の会員が同じ時間帯に何度も操作するためです。

実務では、時間帯ごとの利用数を見て、プッシュ通知を送る時刻や、サーバーの負荷が高くなる時間帯を決めます。

### 方言メモ

MySQL では `HOUR(event_time)` で「時」が取れます（`EXTRACT(HOUR FROM event_time)` も使えます）。MySQL の `GROUP BY` には、`SELECT` で付けた別名（`event_hour`）をそのまま書くこともできます。
