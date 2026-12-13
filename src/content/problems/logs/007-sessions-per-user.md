---
title: 会員ごとのセッション数
course: logs
order: 7
difficulty: hard
dataset: events
ordered: true
tags: [ウィンドウ関数, LAG, SUM OVER, セッション, CTE]
statement: |
  行動ログ `events` から、会員ごとのセッション数を求めてください。

  セッションは、ひとまとまりの利用のことです。この問題では、次のように決めます。

  - 同じ会員のイベントを `event_time` の順に並べたとき、直前のイベントから 30 分以上あいたら、そのイベントから新しいセッションが始まる（30 分ちょうども新しいセッション）
  - 29 分 59 秒までのすき間なら、同じセッションが続いているとみなす
  - その会員の最初のイベントは、必ずセッションの始まり
  - 日付をまたいでも、すき間が 30 分未満なら同じセッション
  - 出力する列は `user_id`、`session_count`（セッション数）の 2 列（この順）
  - 並び順は `user_id` の昇順
  - イベントが 1 件もない会員は出力しない
answers:
  postgres: |
    WITH with_prev AS (
      SELECT
        user_id,
        event_time,
        LAG(event_time) OVER (PARTITION BY user_id ORDER BY event_time) AS prev_time
      FROM events
    ),
    flagged AS (
      SELECT
        user_id,
        CASE
          WHEN prev_time IS NULL OR event_time - prev_time >= INTERVAL '30 minutes' THEN 1
          ELSE 0
        END AS is_start
      FROM with_prev
    )
    SELECT user_id, SUM(is_start) AS session_count
    FROM flagged
    GROUP BY user_id
    ORDER BY user_id
wrongAnswers:
  - sql: |
      WITH with_prev AS (
        SELECT
          user_id,
          event_time,
          LAG(event_time) OVER (PARTITION BY user_id ORDER BY event_time) AS prev_time
        FROM events
      ),
      flagged AS (
        SELECT
          user_id,
          CASE
            WHEN prev_time IS NULL OR event_time - prev_time > INTERVAL '30 minutes' THEN 1
            ELSE 0
          END AS is_start
        FROM with_prev
      )
      SELECT user_id, SUM(is_start) AS session_count
      FROM flagged
      GROUP BY user_id
      ORDER BY user_id
    reason: '比較が `>`（30 分より長い）になっていて、ちょうど 30 分のすき間が同じセッションとみなされる。問題の定義は「30 分以上」なので `>=` にする'
  - sql: |
      WITH with_prev AS (
        SELECT
          user_id,
          event_time,
          LAG(event_time) OVER (ORDER BY event_time) AS prev_time
        FROM events
      ),
      flagged AS (
        SELECT
          user_id,
          CASE
            WHEN prev_time IS NULL OR event_time - prev_time >= INTERVAL '30 minutes' THEN 1
            ELSE 0
          END AS is_start
        FROM with_prev
      )
      SELECT user_id, SUM(is_start) AS session_count
      FROM flagged
      GROUP BY user_id
      ORDER BY user_id
    reason: '`LAG` に `PARTITION BY user_id` がないため、直前のイベントが別の会員のイベントになる。会員の最初のイベントが新しいセッションの始まりと判定されず、セッション数が少なくなる'
  - sql: |
      WITH with_prev AS (
        SELECT
          user_id,
          event_time,
          LAG(event_time) OVER (PARTITION BY user_id ORDER BY event_id) AS prev_time
        FROM events
      ),
      flagged AS (
        SELECT
          user_id,
          CASE
            WHEN prev_time IS NULL OR event_time - prev_time >= INTERVAL '30 minutes' THEN 1
            ELSE 0
          END AS is_start
        FROM with_prev
      )
      SELECT user_id, SUM(is_start) AS session_count
      FROM flagged
      GROUP BY user_id
      ORDER BY user_id
    reason: '並べる順を `event_id` にしている。`event_id` は届いた順なので、遅れて届いたイベントがあると、発生順とずれる。そのため、本来はすき間のない場所に、すき間があるように見えてしまう。発生順（`event_time`）で並べる'
hints:
  - '`LAG(event_time) OVER (PARTITION BY user_id ORDER BY event_time)` で直前のイベントの日時を取り、すき間が 30 分以上（または直前がない）なら 1、そうでなければ 0 の列を作ります。'
  - '1 の列を会員ごとに合計すれば、セッションの始まりの数、つまりセッション数になります。'
---

## 解説

### 考え方

行動ログには「セッション」という列はありません。そこで、「一定時間以上あいたら、新しい利用が始まった」とみなして、自分たちでセッションを作ります。このやり方をセッション化と呼びます。30 分は Web の分析でよく使われる区切りです。

手順は、次のとおりです。

1. 会員ごとにイベントを時間順に並べ、直前のイベントの日時を `LAG` で取る
2. 直前がない、またはすき間が 30 分以上なら「セッションの始まり」の印（1）を付ける
3. 印を会員ごとに足し合わせると、セッション数になる

### 模範解答の説明

```sql
WITH with_prev AS (
  SELECT
    user_id,
    event_time,
    LAG(event_time) OVER (PARTITION BY user_id ORDER BY event_time) AS prev_time
  FROM events
),
flagged AS (
  SELECT
    user_id,
    CASE
      WHEN prev_time IS NULL OR event_time - prev_time >= INTERVAL '30 minutes' THEN 1
      ELSE 0
    END AS is_start
  FROM with_prev
)
SELECT user_id, SUM(is_start) AS session_count
FROM flagged
GROUP BY user_id
ORDER BY user_id
```

- `LAG(event_time) OVER (PARTITION BY user_id ORDER BY event_time)` は、同じ会員の 1 つ前のイベントの日時です。会員の最初のイベントは前がないので NULL になり、それが「最初のイベントはセッションの始まり」に対応します。
- `event_time - prev_time` は時間のすき間（interval）です。`>= INTERVAL '30 minutes'` で、30 分ちょうどを含めて新しいセッションにします。
- 印の合計（`SUM(is_start)`）が、会員ごとのセッション数です。

サンプルデータでは 20 人が返り、最も多い会員は 7 セッションです。30 分ちょうどや 29 分台・31 分台のすき間がある会員が含まれていて、`>` と `>=` を間違えると数が変わります。

### よくある間違い

- **`>` と `>=` を取り違える**: ちょうど 30 分の扱いがずれます。境目の値は、問題の定義をよく読んで決めます。
- **`PARTITION BY user_id` を忘れる**: 別の会員のイベントを「直前」にしてしまいます。
- **`event_id` 順に並べる**: 届いた順なので、遅れて届いたログがあると、発生順になりません。

実務では、セッション数は「1 人が 1 週間に何回使ったか」を見るのに使います。ただし、セッションの区切りは、サービスによって決め方が違います（30 分、15 分、アプリを閉じたら終わり、など）。数字を比べるときは、区切りの定義をそろえます。

### 方言メモ

`LAG(...) OVER (...)` は MySQL 8.0 以降で使えます。すき間の比較は、MySQL では `TIMESTAMPDIFF(SECOND, prev_time, event_time) >= 1800` のように、秒に直して比べると確実です。
