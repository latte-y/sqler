---
title: 登録週ごとの継続率
course: logs
order: 9
difficulty: hard
dataset: events
ordered: true
tags: [LEFT JOIN, CTE, date_trunc, 日付]
statement: |
  2025-09-01 から 2025-09-28 の間に登録した会員を、登録した週ごとにまとめ、登録した週の翌週にアプリを使った会員の割合（翌週継続率）を求めてください。

  - 対象の会員は、`app_users.signup_at` が 2025-09-01 00:00:00 以上、2025-09-29 00:00:00 未満の会員。期間の前に登録した会員は対象外
  - 登録週は、`signup_at` を含む週（月曜始まり）の月曜日の日付
  - 翌週に使った会員は、登録週の翌週（月曜 0:00:00 から日曜 23:59:59 まで）に、`event_time` のイベントが 1 件以上ある会員。登録した週に使ったかどうかや、翌々週以降に使ったかどうかは関係ない
  - 継続率は「翌週に使った会員数 ÷ 登録人数」を百分率（%）にして、小数第 1 位まで（四捨五入）
  - 行動ログのデータは 2025-09-28 までしかない。翌週が 9 月 28 日までに収まらない登録週（9 月 22 日の週）は、継続率が計算できないので出力しない。つまり、出力する登録週は 9 月 1 日、8 日、15 日の週だけ
  - 翌週に使った会員が 0 人の登録週も、0 人・0.0 で出力する
  - 出力する列は `signup_week`（登録週の月曜日、`date` 型）、`signups`（登録人数）、`retained_users`（翌週に使った会員数）、`retention_rate`（継続率）の 4 列（この順）
  - 並び順は `signup_week` の昇順
answers:
  postgres: |
    WITH new_users AS (
      SELECT
        user_id,
        date_trunc('week', signup_at)::date AS signup_week
      FROM app_users
      WHERE signup_at >= '2025-09-01'
        AND signup_at < '2025-09-29'
    )
    SELECT
      n.signup_week,
      COUNT(DISTINCT n.user_id) AS signups,
      COUNT(DISTINCT e.user_id) AS retained_users,
      ROUND(COUNT(DISTINCT e.user_id) * 100.0 / COUNT(DISTINCT n.user_id), 1) AS retention_rate
    FROM new_users AS n
    LEFT JOIN events AS e
      ON e.user_id = n.user_id
     AND e.event_time >= n.signup_week + 7
     AND e.event_time < n.signup_week + 14
    WHERE n.signup_week <= DATE '2025-09-15'
    GROUP BY n.signup_week
    ORDER BY n.signup_week
wrongAnswers:
  - sql: |
      WITH new_users AS (
        SELECT
          user_id,
          date_trunc('week', signup_at)::date AS signup_week
        FROM app_users
        WHERE signup_at >= '2025-09-01'
          AND signup_at < '2025-09-29'
      )
      SELECT
        n.signup_week,
        COUNT(DISTINCT n.user_id) AS signups,
        COUNT(DISTINCT e.user_id) AS retained_users,
        ROUND(COUNT(DISTINCT e.user_id) * 100.0 / COUNT(DISTINCT n.user_id), 1) AS retention_rate
      FROM new_users AS n
      LEFT JOIN events AS e
        ON e.user_id = n.user_id
       AND e.event_time >= n.signup_week + 7
      WHERE n.signup_week <= DATE '2025-09-15'
      GROUP BY n.signup_week
      ORDER BY n.signup_week
    reason: '翌週の範囲に上限がなく、翌々週以降に使った会員まで「継続」に数えている。翌週にいったん来なくなって、あとで戻った会員が混ざり、継続率が高く出る'
  - sql: |
      WITH new_users AS (
        SELECT
          user_id,
          date_trunc('week', signup_at)::date AS signup_week
        FROM app_users
        WHERE signup_at >= '2025-09-01'
          AND signup_at < '2025-09-29'
      )
      SELECT
        n.signup_week,
        COUNT(DISTINCT n.user_id) AS signups,
        COUNT(DISTINCT e.user_id) AS retained_users,
        ROUND(COUNT(DISTINCT e.user_id) * 100.0 / COUNT(DISTINCT n.user_id), 1) AS retention_rate
      FROM new_users AS n
      JOIN events AS e
        ON e.user_id = n.user_id
       AND e.event_time >= n.signup_week + 7
       AND e.event_time < n.signup_week + 14
      WHERE n.signup_week <= DATE '2025-09-15'
      GROUP BY n.signup_week
      ORDER BY n.signup_week
    reason: '`INNER JOIN` にしているため、翌週に使った会員が 1 人もいない登録週は行ごと消える。さらに、翌週に使わなかった会員が登録人数（分母）に入らず、継続率が 100% になる'
  - sql: |
      WITH new_users AS (
        SELECT
          user_id,
          date_trunc('week', signup_at)::date AS signup_week
        FROM app_users
        WHERE signup_at >= '2025-09-01'
          AND signup_at < '2025-09-29'
      )
      SELECT
        n.signup_week,
        COUNT(DISTINCT n.user_id) AS signups,
        COUNT(DISTINCT e.user_id) AS retained_users,
        ROUND(COUNT(DISTINCT e.user_id) * 100.0 / COUNT(DISTINCT n.user_id), 1) AS retention_rate
      FROM new_users AS n
      LEFT JOIN events AS e
        ON e.user_id = n.user_id
       AND e.event_time >= n.signup_week + 7
       AND e.event_time < n.signup_week + 14
      GROUP BY n.signup_week
      ORDER BY n.signup_week
    reason: '翌週がデータの期間外になる 9 月 22 日の週まで出力している。その週は「翌週に使った会員が 0 人」と計算されるが、実際は「まだ分からない」ので、継続率 0.0% は誤り'
hints:
  - '登録週は `date_trunc(''week'', signup_at)::date`。登録した会員を CTE に入れ、`events` に `LEFT JOIN` します。結合の条件には「`event_time` が登録週の月曜 + 7 日以上、+ 14 日未満」を `ON` で書きます。'
  - '人数は `COUNT(DISTINCT ...)` で数えます。出力する登録週は、翌週が 9 月 28 日までに収まる 9 月 15 日の週までです。'
---

## 解説

### 考え方

継続率（リテンション）は、登録した人のうち、あとでまた使った人の割合です。「何日後・何週後に使ったか」で区切るのが一般的で、この問題では「登録した週の次の週」に使ったかを見ます。サービスに定着するかどうかを見る指標で、広告で獲得した会員がすぐ離脱していないかの確認などに使います。

考え方は次のとおりです。

1. 期間内に登録した会員を、登録週（月曜日）ごとに整理する
2. 登録週の翌週（月曜日 + 7 日以上、+ 14 日未満）にイベントがあるかを、会員ごとに調べる
3. 登録週ごとに、登録人数と、翌週に使った人数を数える

### 模範解答の説明

```sql
WITH new_users AS (
  SELECT
    user_id,
    date_trunc('week', signup_at)::date AS signup_week
  FROM app_users
  WHERE signup_at >= '2025-09-01'
    AND signup_at < '2025-09-29'
)
SELECT
  n.signup_week,
  COUNT(DISTINCT n.user_id) AS signups,
  COUNT(DISTINCT e.user_id) AS retained_users,
  ROUND(COUNT(DISTINCT e.user_id) * 100.0 / COUNT(DISTINCT n.user_id), 1) AS retention_rate
FROM new_users AS n
LEFT JOIN events AS e
  ON e.user_id = n.user_id
 AND e.event_time >= n.signup_week + 7
 AND e.event_time < n.signup_week + 14
WHERE n.signup_week <= DATE '2025-09-15'
GROUP BY n.signup_week
ORDER BY n.signup_week
```

- 会員を軸にして、翌週のイベントを `LEFT JOIN` します。翌週に 1 回も使っていない会員は、`e` が NULL の行として残るので、登録人数（分母）に入ります。
- 結合の条件に、日付の範囲を書きます。`signup_week + 7` は、登録週の翌週の月曜日です（PostgreSQL では、日付に整数を足すと日数を足せます）。`+ 14` 未満で、翌週の日曜日の終わりまでになります。
- 人数は、結合で行が増えるので、`COUNT(DISTINCT ...)` で数えます。
- `WHERE n.signup_week <= DATE '2025-09-15'` で、翌週が期間内に収まる登録週だけにします。

サンプルデータでは、次のようになります。

| signup_week | signups | retained_users | retention_rate |
|---|---|---|---|
| 2025-09-01 | 11 | 7 | 63.6 |
| 2025-09-08 | 4 | 2 | 50.0 |
| 2025-09-15 | 2 | 1 | 50.0 |

9 月 22 日の週に登録した会員は 2 人いますが、翌週（9 月 29 日の週）はデータにないので、結果に出しません。「0 人が継続した」のではなく、「まだ分からない」からです。

サンプルデータには、境目の例もあります。日曜の夜（23:59:57）に使った会員は、その時刻が翌週に入っていれば継続に数えます。月曜 0:00:00 ちょうどの利用は、その月曜の週に入ります。

### よくある間違い

- **翌週の範囲に上限を付けない**: 翌々週以降に使った人まで入ります。「翌週に使ったか」という定義がぶれます。
- **`INNER JOIN` にする**: 使わなかった会員が分母から消え、継続率が 100% になります。
- **期間外の週を出す**: 翌週のデータがない週は、継続率を 0% と出すと誤解されます。

実務では、まだ観測できていない期間を「0」と表示しないように気を付けます。直近の週のデータは「集計中」として、別に扱います。

### 方言メモ

`date_trunc` と、日付への整数の加算（`signup_week + 7`）は PostgreSQL の書き方です。MySQL では、登録週の月曜日を `DATE_SUB(DATE(signup_at), INTERVAL WEEKDAY(signup_at) DAY)` で求め、`DATE_ADD(signup_week, INTERVAL 7 DAY)` のように日数を足します。`LEFT JOIN` の `ON` の書き方と `COUNT(DISTINCT ...)` は同じです。
