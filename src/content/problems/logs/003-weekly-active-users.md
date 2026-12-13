---
title: 週ごとのアクティブユーザー数
course: logs
order: 3
difficulty: medium
dataset: events
ordered: true
tags: [date_trunc, GROUP BY, COUNT DISTINCT, 日付]
statement: |
  行動ログ `events` から、週ごとのアクティブユーザー数（WAU）を求めてください。WAU は、その週に 1 つでもイベントがあった会員の人数です。

  - 週は月曜始まり（月曜日から日曜日まで）。日付は `event_time`（端末で操作が発生した日時）で決める
  - 同じ会員が 1 週間に何日使っても、何回イベントを起こしても、1 人として数える
  - 出力する列は `week_start`（その週の月曜日の日付、`date` 型）、`active_users`（その週のアクティブな会員数）の 2 列（この順）
  - 並び順は `week_start` の昇順
  - イベントが 1 件もない週は出力しなくてよい
answers:
  postgres: |
    SELECT
      date_trunc('week', event_time)::date AS week_start,
      COUNT(DISTINCT user_id) AS active_users
    FROM events
    GROUP BY date_trunc('week', event_time)::date
    ORDER BY week_start
wrongAnswers:
  - sql: |
      WITH daily AS (
        SELECT event_time::date AS event_date, COUNT(DISTINCT user_id) AS dau
        FROM events
        GROUP BY event_time::date
      )
      SELECT
        date_trunc('week', event_date)::date AS week_start,
        SUM(dau) AS active_users
      FROM daily
      GROUP BY date_trunc('week', event_date)::date
      ORDER BY week_start
    reason: '日ごとの人数（DAU）を足している。同じ会員が週に何日か使っていると、その日数ぶん重複して数えられ、人数より大きくなる。週の人数は、週の単位で `COUNT(DISTINCT user_id)` を取る'
  - sql: |
      SELECT
        date_trunc('week', event_time)::date AS week_start,
        COUNT(*) AS active_users
      FROM events
      GROUP BY date_trunc('week', event_time)::date
      ORDER BY week_start
    reason: '`COUNT(*)` はイベントの件数で、人数ではない'
  - sql: |
      SELECT
        date_trunc('week', received_at)::date AS week_start,
        COUNT(DISTINCT user_id) AS active_users
      FROM events
      GROUP BY date_trunc('week', received_at)::date
      ORDER BY week_start
    reason: '週を、ログが届いた日時（`received_at`）で決めている。日曜の夜に起きて月曜に届いたイベントなど、週の境目をまたいで届くログが、翌週に数えられてしまう'
hints:
  - '`date_trunc(''week'', event_time)` は、その日時が含まれる週の月曜 0 時を返します。`::date` で日付にそろえると、週の開始日として使えます。'
  - '日ごとの人数を足すのではなく、週のグループの中で `COUNT(DISTINCT user_id)` を取ります。'
---

## 解説

### 考え方

WAU（Weekly Active Users）は、週単位で見た利用者の数です。DAU が日々の波を見るのに対し、WAU は曜日による増減をならして、全体の傾向を見るために使います。

1 つ注意があります。WAU は、DAU を 1 週間ぶん足した数ではありません。月曜と水曜に使った会員は、DAU では 2 回数えられますが、WAU では 1 人です。

### 模範解答の説明

```sql
SELECT
  date_trunc('week', event_time)::date AS week_start,
  COUNT(DISTINCT user_id) AS active_users
FROM events
GROUP BY date_trunc('week', event_time)::date
ORDER BY week_start
```

- `date_trunc('week', event_time)` は、日時を「その週の始まり」に切り捨てます。PostgreSQL では週の始まりは月曜日です。`::date` を付けて日付にすると、「9 月 1 日の週」のように読みやすくなります。
- あとは、週ごとに会員を重複なしで数えるだけです。

サンプルデータでは 4 行が返り、9 月 1 日の週が 10 人、8 日の週が 12 人、15 日と 22 日の週が 8 人です。

### よくある間違い

- **DAU を足す**: 週に複数日使った会員が重複して数えられます。
- **`received_at` で週を決める**: 日曜の夜に起きたイベントが、月曜に届くと次の週に入ります。サンプルデータにも、日曜 23 時台から月曜 0 時台にまたがって使われた会員がいます。

実務では、サービスの成長を報告するときに WAU がよく使われます。あわせて「WAU ÷ 登録会員数」を見て、登録した人のうち、どれくらいが実際に使っているかを確認します。

### 方言メモ

`date_trunc` は MySQL にありません。月曜始まりの週の開始日は、`DATE_SUB(DATE(event_time), INTERVAL WEEKDAY(event_time) DAY)` で求められます（`WEEKDAY` は月曜が 0 です）。`COUNT(DISTINCT ...)` は MySQL でも同じです。
