---
title: セッションの長さ
course: logs
order: 8
difficulty: hard
dataset: events
ordered: true
tags: [ウィンドウ関数, LAG, SUM OVER, セッション, CTE]
statement: |
  行動ログ `events` を、前の問題と同じ定義でセッションに分け、セッションごとの開始・終了日時、イベント数、長さを求めてください。

  - セッションの定義：同じ会員のイベントを `event_time` の順に並べたとき、直前のイベントから 30 分以上あいたら、そのイベントから新しいセッションが始まる（30 分ちょうども新しいセッション）。会員の最初のイベントも、セッションの始まり
  - `session_no` は、会員ごとのセッションの通し番号（開始が早い順に 1, 2, 3, ...）。会員が変わると 1 に戻る
  - `started_at` はセッションの最初のイベントの `event_time`、`ended_at` は最後のイベントの `event_time`
  - `event_count` はセッションに含まれるイベントの数
  - `duration_seconds` は `started_at` から `ended_at` までの秒数（整数）。イベントが 1 件だけのセッションは 0
  - 出力する列は `user_id`、`session_no`、`started_at`、`ended_at`、`event_count`、`duration_seconds` の 6 列（この順）
  - 並び順は `user_id`、`session_no` の昇順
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
        event_time,
        CASE
          WHEN prev_time IS NULL OR event_time - prev_time >= INTERVAL '30 minutes' THEN 1
          ELSE 0
        END AS is_start
      FROM with_prev
    ),
    numbered AS (
      SELECT
        user_id,
        event_time,
        SUM(is_start) OVER (PARTITION BY user_id ORDER BY event_time) AS session_no
      FROM flagged
    )
    SELECT
      user_id,
      session_no,
      MIN(event_time) AS started_at,
      MAX(event_time) AS ended_at,
      COUNT(*) AS event_count,
      EXTRACT(EPOCH FROM MAX(event_time) - MIN(event_time))::int AS duration_seconds
    FROM numbered
    GROUP BY user_id, session_no
    ORDER BY user_id, session_no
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
          event_time,
          CASE
            WHEN prev_time IS NULL OR event_time - prev_time > INTERVAL '30 minutes' THEN 1
            ELSE 0
          END AS is_start
        FROM with_prev
      ),
      numbered AS (
        SELECT
          user_id,
          event_time,
          SUM(is_start) OVER (PARTITION BY user_id ORDER BY event_time) AS session_no
        FROM flagged
      )
      SELECT
        user_id,
        session_no,
        MIN(event_time) AS started_at,
        MAX(event_time) AS ended_at,
        COUNT(*) AS event_count,
        EXTRACT(EPOCH FROM MAX(event_time) - MIN(event_time))::int AS duration_seconds
      FROM numbered
      GROUP BY user_id, session_no
      ORDER BY user_id, session_no
    reason: 'すき間の比較が `>` になっていて、ちょうど 30 分あいた場合に新しいセッションにならず、前のセッションとつながってしまう。「30 分以上」は `>=`'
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
          event_time,
          CASE
            WHEN prev_time IS NULL OR event_time - prev_time >= INTERVAL '30 minutes' THEN 1
            ELSE 0
          END AS is_start
        FROM with_prev
      ),
      numbered AS (
        SELECT
          user_id,
          event_time,
          SUM(is_start) OVER (ORDER BY user_id, event_time) AS session_no
        FROM flagged
      )
      SELECT
        user_id,
        session_no,
        MIN(event_time) AS started_at,
        MAX(event_time) AS ended_at,
        COUNT(*) AS event_count,
        EXTRACT(EPOCH FROM MAX(event_time) - MIN(event_time))::int AS duration_seconds
      FROM numbered
      GROUP BY user_id, session_no
      ORDER BY user_id, session_no
    reason: '`SUM(is_start) OVER` に `PARTITION BY user_id` がないため、セッション番号が会員をまたいで通し番号になる。2 人目以降の会員は 1 に戻らない'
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
          event_time,
          CASE
            WHEN prev_time IS NULL OR event_time - prev_time >= INTERVAL '30 minutes' THEN 1
            ELSE 0
          END AS is_start
        FROM with_prev
      ),
      numbered AS (
        SELECT
          user_id,
          event_time,
          SUM(is_start) OVER (PARTITION BY user_id ORDER BY event_time) AS session_no
        FROM flagged
      )
      SELECT
        user_id,
        session_no,
        MIN(event_time) AS started_at,
        MAX(event_time) AS ended_at,
        COUNT(*) AS event_count,
        EXTRACT(EPOCH FROM MAX(event_time) - MIN(event_time))::int AS duration_seconds
      FROM numbered
      GROUP BY user_id, session_no
      ORDER BY user_id, session_no
    reason: '直前のイベントを `event_id` の順で取っている。`event_id` は届いた順なので、遅れて届いたイベントがあると、発生順の「直前」とずれて、セッションの切れ目の判定が狂う'
hints:
  - '前の問題と同じように、`LAG` で直前の日時を取り、セッションの始まりに 1 の印を付けます。'
  - '印を `SUM(...) OVER (PARTITION BY user_id ORDER BY event_time)` で累計すると、会員内のセッション番号になります。その番号で `GROUP BY` して、`MIN`・`MAX`・`COUNT` を取ります。'
---

## 解説

### 考え方

前の問題で「セッションの始まり」に印（1）を付けました。この印を、会員ごとに時間順に累計すると、セッションの通し番号になります。最初のセッションの間は累計が 1、次のセッションが始まったところで 2、というように、新しいセッションが始まるたびに番号が増えるためです。番号が付けば、あとは普通の `GROUP BY` で、セッションごとの開始・終了・件数が出せます。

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
    event_time,
    CASE
      WHEN prev_time IS NULL OR event_time - prev_time >= INTERVAL '30 minutes' THEN 1
      ELSE 0
    END AS is_start
  FROM with_prev
),
numbered AS (
  SELECT
    user_id,
    event_time,
    SUM(is_start) OVER (PARTITION BY user_id ORDER BY event_time) AS session_no
  FROM flagged
)
SELECT
  user_id,
  session_no,
  MIN(event_time) AS started_at,
  MAX(event_time) AS ended_at,
  COUNT(*) AS event_count,
  EXTRACT(EPOCH FROM MAX(event_time) - MIN(event_time))::int AS duration_seconds
FROM numbered
GROUP BY user_id, session_no
ORDER BY user_id, session_no
```

- `with_prev` と `flagged` は前の問題と同じです。
- `numbered` で、`is_start` を会員ごとに累計して、`session_no` にします。`PARTITION BY user_id` があるので、会員が変わると 1 から数え直します。
- 最後に、会員とセッション番号で `GROUP BY` して、開始（`MIN`）、終了（`MAX`）、イベント数（`COUNT(*)`）、長さを求めます。長さは、`EXTRACT(EPOCH FROM ...)` で秒にしています。

サンプルデータでは 54 行（54 セッション）が返ります。イベントが 1 件だけで、長さが 0 秒のセッションもあります。日付をまたいで続くセッションもあり、そのセッションは 1 行にまとまります。

### よくある間違い

- **`PARTITION BY user_id` を忘れる**: セッション番号が会員をまたいで増え続けます。
- **`>` と `>=`**: ちょうど 30 分のすき間の扱いがずれて、セッションの数や長さが変わります。
- **`event_id` 順に並べる**: 遅れて届いたログがあると、発生順にならず、すき間の判定が狂います。

実務では、セッションの長さ（滞在時間）やセッションあたりのイベント数を、画面の改善やコンテンツの評価に使います。長さが 0 秒のセッションが多いときは、開いてすぐ離脱している人が多い、と読めます。

### 方言メモ

`LAG` と `SUM(...) OVER (...)` は MySQL 8.0 以降で使えます。すき間の比較と長さは、`TIMESTAMPDIFF(SECOND, prev_time, event_time) >= 1800`、`TIMESTAMPDIFF(SECOND, MIN(event_time), MAX(event_time))` のように、秒の差を取れば MySQL でも同じ結果になります。
