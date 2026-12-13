---
title: 遅れて届いたログ
course: logs
order: 10
difficulty: medium
dataset: events
ordered: true
tags: [CASE, GROUP BY, 日付, 遅延データ]
statement: |
  行動ログ `events` について、発生した日（`event_time` の日付）ごとに、全イベントの件数と、そのうち「発生した日と届いた日が違う」イベントの件数を求めてください。

  - 「発生した日と届いた日が違う」は、`event_time` の日付と `received_at` の日付が違うこと。たとえば、23 時 59 分に発生して、0 時 0 分に届いたログも、日付が違うので数える（届くまでの時間の長さは問わない）
  - 日付は発生した日（`event_time` の日付）でまとめる
  - 出力する列は `event_date`（発生した日）、`total_events`（その日に発生した全イベント数）、`late_events`（そのうち、別の日に届いたイベント数）の 3 列（この順）
  - 並び順は `event_date` の昇順
  - 別の日に届いたイベントがない日も、`late_events` を 0 にして出力する。イベントが 1 件もない日は出力しなくてよい
answers:
  postgres: |
    SELECT
      event_time::date AS event_date,
      COUNT(*) AS total_events,
      COUNT(CASE WHEN received_at::date <> event_time::date THEN 1 END) AS late_events
    FROM events
    GROUP BY event_time::date
    ORDER BY event_date
wrongAnswers:
  - sql: |
      SELECT
        event_time::date AS event_date,
        COUNT(*) AS total_events,
        COUNT(*) AS late_events
      FROM events
      WHERE received_at::date <> event_time::date
      GROUP BY event_time::date
      ORDER BY event_date
    reason: '`WHERE` で別の日に届いたイベントだけに絞っているため、`total_events` も同じ数字になる。さらに、遅れて届いたイベントがない日は行ごと消える。全件の数と条件に合う件数は、`COUNT(CASE WHEN ...)` のように 1 つの `SELECT` で数える'
  - sql: |
      SELECT
        event_time::date AS event_date,
        COUNT(*) AS total_events,
        COUNT(CASE WHEN received_at > event_time THEN 1 END) AS late_events
      FROM events
      GROUP BY event_time::date
      ORDER BY event_date
    reason: '`received_at > event_time` は「届くのが発生より後」という条件で、ほぼすべてのイベントが当てはまる（数秒の遅れも含む）。問題が見たいのは、日付が変わるほど遅れたログ'
  - sql: |
      SELECT
        received_at::date AS event_date,
        COUNT(*) AS total_events,
        COUNT(CASE WHEN received_at::date <> event_time::date THEN 1 END) AS late_events
      FROM events
      GROUP BY received_at::date
      ORDER BY event_date
    reason: '日付でまとめる基準が、届いた日（`received_at`）になっている。これだと、すべての行で届いた日が基準になり、「発生した日ごと」の数字にならない'
hints:
  - '発生した日でまとめ（`GROUP BY event_time::date`）、その中で、日付が違う行だけを数えます。条件に合う行だけ数えるには `COUNT(CASE WHEN 条件 THEN 1 END)` が使えます。'
  - '全イベント数は `COUNT(*)` のままにします。`WHERE` で絞ると、全件の数も減ってしまいます。'
---

## 解説

### 考え方

スマートフォンのアプリは、電波が悪い所や機内モードでは、ログを送れません。そのため、行動ログは、操作した時刻（`event_time`）と、サーバーに届いた時刻（`received_at`）がずれることがあります。数秒の遅れは気にならなくても、地下鉄の中で使ったログが数時間後に届いたり、夜に使ったログが翌日に届いたりすると、日ごとの集計に影響します。

この問題では、発生した日ごとに、別の日に届いたログがどれくらいあるかを数えます。

### 模範解答の説明

```sql
SELECT
  event_time::date AS event_date,
  COUNT(*) AS total_events,
  COUNT(CASE WHEN received_at::date <> event_time::date THEN 1 END) AS late_events
FROM events
GROUP BY event_time::date
ORDER BY event_date
```

- 発生した日（`event_time::date`）でまとめます。
- `COUNT(*)` は、その日に発生した全イベントの数です。
- `COUNT(CASE WHEN ... THEN 1 END)` は、条件に合う行だけを数える書き方です。条件に合わない行は `CASE` が NULL を返し、`COUNT` は NULL を数えません。該当が 1 件もない日は 0 になるので、0 件の日も出力されます。

サンプルデータでは 24 行が返り、9 月 5 日、7 日、14 日、15 日、28 日に、別の日に届いたログがあります。9 月 14 日は 21 件のうち 2 件、9 月 28 日は 18 件のうち 2 件です。数秒の遅れでも、23 時 59 分に発生して翌日の 0 時台に届けば、別の日に数えられます。

### 届いた日で集計すると、何がずれるのか

日ごとの数字を、届いた日（`received_at`）で集計すると、その日に届いたログだけを数えるので、日が終われば数字は変わりません。しかし、その数字は「その日に使われた量」ではなくなります。昨日に発生したログが、今日の数字に混ざるからです。

サンプルデータで 9 月 14 日を比べると、発生した日で数えると 21 件、届いた日で数えると 19 件で、2 件がずれます。また、イベントが 1 件も発生していない 9 月 16 日にも、2 件が「届いた」ことになってしまいます。

利用の実態を見るなら、発生日時（`event_time`）で集計します。ただし、こちらにも注意があります。遅れて届くログがあるため、昨日の数字が、今日以降に増えることがあります（9 月 14 日の 21 件のうち 2 件は、翌日以降に届いたログです）。毎朝「昨日の DAU」を報告すると、朝の時点の数字が、あとで少し大きくなる可能性があります。

実務では、「直近 3 日分は、毎日集計し直す」のように、遅れて届く分を見込んで、数日分をまとめて再集計します。この問題の `late_events` は、どの程度の遅れが起きているか（再集計の期間をどれくらいにするか）を決めるための材料になります。

### よくある間違い

- **`WHERE` で絞る**: 全イベントの件数が一緒に減り、遅れたログのない日が消えます。
- **`received_at > event_time` を条件にする**: 数秒の遅れも含まれ、ほぼすべてのイベントが当てはまります。
- **届いた日でまとめる**: 発生した日ごとの数字になりません。

### 方言メモ

MySQL では、`::date` の代わりに `DATE(event_time)`、`DATE(received_at)` を使います。`COUNT(CASE WHEN ... THEN 1 END)` と `<>` は MySQL でも同じです。
