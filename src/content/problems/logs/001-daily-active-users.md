---
title: 日別のアクティブユーザー数
course: logs
order: 1
difficulty: easy
dataset: events
ordered: true
tags: [COUNT DISTINCT, GROUP BY, 日付]
statement: |
  行動ログ `events` から、日ごとのアクティブユーザー数（DAU）を求めてください。DAU は、その日に 1 つでもイベントがあった会員の人数です。

  - 日付は `event_time`（端末で操作が発生した日時）の日付で決める。届いた日（`received_at`）ではない
  - 同じ会員が 1 日に何回イベントを起こしても、1 人として数える
  - 出力する列は `event_date`（日付）、`active_users`（その日のアクティブな会員数）の 2 列（この順）
  - 並び順は `event_date` の昇順
  - イベントが 1 件もない日は出力しなくてよい
answers:
  postgres: |
    SELECT
      event_time::date AS event_date,
      COUNT(DISTINCT user_id) AS active_users
    FROM events
    GROUP BY event_time::date
    ORDER BY event_date
wrongAnswers:
  - sql: |
      SELECT
        event_time::date AS event_date,
        COUNT(*) AS active_users
      FROM events
      GROUP BY event_time::date
      ORDER BY event_date
    reason: '`COUNT(*)` はイベントの件数を数えるので、同じ会員が複数のイベントを起こした日は、人数ではなく操作の回数になる。会員を 1 人と数えるには `COUNT(DISTINCT user_id)` が必要'
  - sql: |
      SELECT
        received_at::date AS event_date,
        COUNT(DISTINCT user_id) AS active_users
      FROM events
      GROUP BY received_at::date
      ORDER BY event_date
    reason: '日付を、ログが届いた日（`received_at`）で決めている。通信が切れていて遅れて届いたイベントが、実際に使った日とは別の日に数えられる。「その日に使った人数」は発生日時（`event_time`）で数える'
hints:
  - '`event_time` を日付にそろえ（`event_time::date`）、その日付ごとに `GROUP BY` します。'
  - '1 日に何回イベントがあっても 1 人と数えるには、`COUNT(DISTINCT user_id)` を使います。'
---

## 解説

### 考え方

DAU（Daily Active Users）は、サービスがどれだけ使われているかを見る代表的な指標です。「その日に 1 回でも使った会員の人数」なので、イベントの件数ではなく、会員の重複を取り除いた人数を数えます。

### 模範解答の説明

```sql
SELECT
  event_time::date AS event_date,
  COUNT(DISTINCT user_id) AS active_users
FROM events
GROUP BY event_time::date
ORDER BY event_date
```

- `event_time::date` は、日時から日付だけを取り出します。これでグループ分けします。
- `COUNT(DISTINCT user_id)` は、グループの中の会員をダブらせずに数えます。1 日に 20 回操作した会員も 1 人です。
- `GROUP BY` で作るのは「イベントのある日」のグループだけなので、イベントが 1 件もない日は出力されません。

サンプルデータでは 24 行が返ります。9 月 16 日、20 日、24 日、25 日はイベントがないため、行がありません。

### よくある間違い

- **`COUNT(*)` を使う**: 件数が出てしまい、人数になりません。たとえば 9 月 14 日は、イベント 21 件に対して、アクティブな会員は 4 人です。
- **届いた日で日付を決める**: 遅れて届いたログが別の日に混ざります。この違いは最後の問題で詳しく扱います。

実務では、DAU は毎日追いかけるサービスの「体温」のような指標です。広告や機能の公開の前後で、DAU がどう動いたかを比べます。

### 方言メモ

`::date` は PostgreSQL の書き方です。MySQL では `DATE(event_time)`（または `CAST(event_time AS DATE)`）を使います。`COUNT(DISTINCT ...)` と `GROUP BY` は MySQL でも同じです。
