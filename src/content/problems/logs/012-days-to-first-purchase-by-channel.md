---
title: 登録から初回購入までの時間
course: logs
order: 12
difficulty: medium
dataset: events
ordered: true
tags: [PERCENTILE_CONT, AVG, CTE, EXTRACT, 日付]
statement: |
  獲得経路（`app_users.channel`）ごとに、会員が登録してから最初の購入までに、どのくらい時間がかかったかを求めてください。経路ごとの「購入までの早さ」を比べて、広告費をかける経路や、登録直後のフォローの仕方を決めるときに使います。

  - 会員ごとの初回購入は、`app_users.signup_at` 以後の最も早い `purchase` の `event_time`。購入のない会員は対象外
  - 経過時間は、`signup_at` から初回購入までを時間（1 時間 = 3,600 秒）で表した小数
  - 出力する列は `channel`、`buyers`（初回購入のある会員数）、`avg_hours`（経過時間の平均）、`median_hours`（経過時間の中央値）の 4 列（この順）。`avg_hours` と `median_hours` は小数第 2 位を四捨五入して小数第 1 位まで
  - 並び順は `channel` の昇順
  - 初回購入のある会員がいない経路は出力しなくてよい
answers:
  postgres: |
    WITH first_purchases AS (
      SELECT
        a.user_id,
        a.channel,
        MIN(e.event_time) - a.signup_at AS elapsed
      FROM app_users AS a
      JOIN events AS e
        ON e.user_id = a.user_id
       AND e.event_name = 'purchase'
       AND e.event_time >= a.signup_at
      GROUP BY a.user_id, a.channel, a.signup_at
    )
    SELECT
      channel,
      COUNT(*) AS buyers,
      ROUND(AVG(EXTRACT(EPOCH FROM elapsed) / 3600)::numeric, 1) AS avg_hours,
      ROUND((PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM elapsed) / 3600))::numeric, 1) AS median_hours
    FROM first_purchases
    GROUP BY channel
    ORDER BY channel
wrongAnswers:
  - sql: |
      SELECT
        a.channel,
        COUNT(DISTINCT a.user_id) AS buyers,
        ROUND(AVG(EXTRACT(EPOCH FROM e.event_time - a.signup_at) / 3600)::numeric, 1) AS avg_hours,
        ROUND((PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM e.event_time - a.signup_at) / 3600))::numeric, 1) AS median_hours
      FROM app_users AS a
      JOIN events AS e
        ON e.user_id = a.user_id
       AND e.event_name = 'purchase'
       AND e.event_time >= a.signup_at
      GROUP BY a.channel
      ORDER BY a.channel
    reason: 会員ごとに初回購入だけを取らず、すべての購入を平均している。購入を何度もする会員ほど、結果への影響が大きくなる。会員ごとに `MIN` で初回購入を 1 件に絞ってから平均する
  - sql: |
      WITH first_purchases AS (
        SELECT
          a.user_id,
          a.channel,
          MIN(e.event_time) - a.signup_at AS elapsed
        FROM app_users AS a
        JOIN events AS e
          ON e.user_id = a.user_id
         AND e.event_name = 'purchase'
         AND e.event_time >= a.signup_at
        GROUP BY a.user_id, a.channel, a.signup_at
      )
      SELECT
        channel,
        COUNT(*) AS buyers,
        ROUND(AVG(EXTRACT(DAY FROM elapsed) * 24 + EXTRACT(HOUR FROM elapsed))::numeric, 1) AS avg_hours,
        ROUND((PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY EXTRACT(DAY FROM elapsed) * 24 + EXTRACT(HOUR FROM elapsed)))::numeric, 1) AS median_hours
      FROM first_purchases
      GROUP BY channel
      ORDER BY channel
    reason: 'interval の「日の部分」と「時の部分」だけを足していて、分や秒が落ちている。登録から 30 分後の購入が 0 時間になるなど、細かい差が見えない。`EXTRACT(EPOCH FROM ...)`（秒）を 3600 で割ると、全体の経過時間を時間で表せる'
  - sql: |
      WITH first_purchases AS (
        SELECT
          a.user_id,
          a.channel,
          MIN(e.event_time) - a.signup_at AS elapsed
        FROM app_users AS a
        JOIN events AS e
          ON e.user_id = a.user_id
         AND e.event_name = 'purchase'
         AND e.event_time >= a.signup_at
        GROUP BY a.user_id, a.channel, a.signup_at
      )
      SELECT
        channel,
        COUNT(*) AS buyers,
        ROUND(AVG(EXTRACT(EPOCH FROM elapsed) / 3600)::numeric, 1) AS avg_hours,
        ROUND(AVG(EXTRACT(EPOCH FROM elapsed) / 3600)::numeric, 1) AS median_hours
      FROM first_purchases
      GROUP BY channel
      ORDER BY channel
    reason: 中央値の列にも平均を出している。登録直後に買う会員と、何週間もたってから買う会員が混ざる分布では、平均は大きい値に引っ張られる。中央値は `PERCENTILE_CONT(0.5)` で求める
hints:
  - 会員ごとの初回購入は、`app_users` と `events`（`purchase` のみ）を結合して `MIN(event_time)` を取ります。経過時間はその結果から `signup_at` を引きます。
  - 時間への換算は `EXTRACT(EPOCH FROM interval) / 3600` です。中央値は `PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY ...)` で求めます。
---

## 解説

実務では、獲得経路ごとに「登録してからどのくらいで初めて購入するか」を比べます。経路によって購入までの早さが違えば、登録直後にクーポンを送る、数日後にフォローを入れるなど、打つ手のタイミングが変わります。

### 考え方

1. 会員ごとに、初回購入の日時を 1 件に絞る（`MIN`）
2. 登録からの経過時間を求める
3. 経路ごとに平均と中央値を出す

購入までの時間は、すぐ買う人と何日もかかる人が混ざるため、平均だけでは実態が見えにくくなります。中央値を並べて、分布の偏りを確認します。

### 模範解答の説明

```sql
WITH first_purchases AS (
  SELECT
    a.user_id,
    a.channel,
    MIN(e.event_time) - a.signup_at AS elapsed
  FROM app_users AS a
  JOIN events AS e
    ON e.user_id = a.user_id
   AND e.event_name = 'purchase'
   AND e.event_time >= a.signup_at
  GROUP BY a.user_id, a.channel, a.signup_at
)
SELECT
  channel,
  COUNT(*) AS buyers,
  ROUND(AVG(EXTRACT(EPOCH FROM elapsed) / 3600)::numeric, 1) AS avg_hours,
  ROUND((PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM elapsed) / 3600))::numeric, 1) AS median_hours
FROM first_purchases
GROUP BY channel
ORDER BY channel
```

- `first_purchases` は、会員ごとに初回購入までの経過時間（interval）を求めた表です。内部結合なので、購入のない会員は含まれません。
- `EXTRACT(EPOCH FROM elapsed)` は interval を秒にします。3600 で割って時間にします。
- 平均と中央値は、その上で経路ごとにまとめます。

サンプルデータでは 3 つの経路にそれぞれ 3 人の購入者がいます。referral は平均 416.9 時間、中央値 208.8 時間で、organic は平均 66.2 時間、中央値 1.0 時間でした。organic は、登録した直後に買う会員が多く、一部の会員が平均を引き上げています。

### よくある間違い

- **すべての購入を平均する**: 初回購入だけに絞らないと、何度も買う会員の影響が大きくなります。
- **日と時だけを足す**: 分と秒が落ちます。全体の経過時間は `EPOCH` で秒にして換算します。
- **平均だけで判断する**: 少数の遅い会員に引っ張られるので、中央値も見ます。

### 方言メモ

`EXTRACT(EPOCH FROM ...)` は PostgreSQL の書き方です。MySQL では `TIMESTAMPDIFF(SECOND, a.signup_at, MIN(e.event_time)) / 3600` で、秒の差から時間を求められます。MySQL には `PERCENTILE_CONT` がないので、中央値は別の書き方が必要です。
