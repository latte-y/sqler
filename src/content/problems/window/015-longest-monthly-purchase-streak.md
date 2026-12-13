---
title: 連続して購入した月数
course: window
order: 15
difficulty: hard
dataset: ec
ordered: true
tags: [ウィンドウ関数, ROW_NUMBER, 連続, GROUP BY, CTE, 日付]
statement: |
  キャンセルされていない注文（`orders.status` が `'cancelled'` 以外）について、会員ごとに、注文のある月が連続した最長の月数を求めてください。

  - 対象は `status` が `'cancelled'` 以外の注文のみ。1 つの月に何件注文があっても、その月は 1 か月として数える
  - 「連続」は、暦の上で隣り合う月（たとえば 1 月、2 月、3 月）が続くこと。月が 1 つでも飛んでいたら連続は途切れる
  - 注文が 1 か月だけの会員は、最長の連続月数が 1 になる。キャンセルされていない注文がない会員は出力しない
  - 出力する列は `user_id`、`max_streak_months`（最長の連続月数）の 2 列（この順）
  - 並び順は `max_streak_months` の降順、`user_id` の昇順
answers:
  postgres: |
    WITH user_months AS (
      SELECT DISTINCT
        user_id,
        EXTRACT(YEAR FROM ordered_at)::int * 12 + EXTRACT(MONTH FROM ordered_at)::int AS month_no
      FROM orders
      WHERE status <> 'cancelled'
    ),
    grouped AS (
      SELECT
        user_id,
        month_no,
        month_no - ROW_NUMBER() OVER (
          PARTITION BY user_id
          ORDER BY month_no
        ) AS grp
      FROM user_months
    ),
    streaks AS (
      SELECT user_id, grp, COUNT(*) AS streak_months
      FROM grouped
      GROUP BY user_id, grp
    )
    SELECT user_id, MAX(streak_months) AS max_streak_months
    FROM streaks
    GROUP BY user_id
    ORDER BY max_streak_months DESC, user_id
wrongAnswers:
  - sql: |
      SELECT
        user_id,
        COUNT(DISTINCT TO_CHAR(ordered_at, 'YYYY-MM')) AS max_streak_months
      FROM orders
      WHERE status <> 'cancelled'
      GROUP BY user_id
      ORDER BY max_streak_months DESC, user_id
    reason: 注文のある月の数を数えているだけで、月が飛んでいるかどうか（連続しているか）を見ていない
  - sql: |
      WITH user_months AS (
        SELECT
          user_id,
          EXTRACT(YEAR FROM ordered_at)::int * 12 + EXTRACT(MONTH FROM ordered_at)::int AS month_no
        FROM orders
        WHERE status <> 'cancelled'
      ),
      grouped AS (
        SELECT
          user_id,
          month_no,
          month_no - ROW_NUMBER() OVER (
            PARTITION BY user_id
            ORDER BY month_no
          ) AS grp
        FROM user_months
      ),
      streaks AS (
        SELECT user_id, grp, COUNT(*) AS streak_months
        FROM grouped
        GROUP BY user_id, grp
      )
      SELECT user_id, MAX(streak_months) AS max_streak_months
      FROM streaks
      GROUP BY user_id
      ORDER BY max_streak_months DESC, user_id
    reason: 月の重複を取り除いていない（DISTINCT がない）ため、同じ月に複数の注文があると行番号と月の通し番号がずれ、連続が誤って途切れたり、件数が多く数えられたりする
  - sql: |
      WITH user_months AS (
        SELECT DISTINCT
          user_id,
          EXTRACT(YEAR FROM ordered_at)::int * 12 + EXTRACT(MONTH FROM ordered_at)::int AS month_no
        FROM orders
        WHERE status <> 'cancelled'
      ),
      grouped AS (
        SELECT
          user_id,
          month_no,
          month_no - ROW_NUMBER() OVER (
            PARTITION BY user_id
            ORDER BY month_no
          ) AS grp
        FROM user_months
      )
      SELECT user_id, COUNT(*) AS max_streak_months
      FROM grouped
      GROUP BY user_id, grp
      ORDER BY max_streak_months DESC, user_id
    reason: 連続のかたまりごとの月数を出しただけで、会員ごとに最長のもの 1 つに絞っていない（同じ会員が複数行出る）
hints:
  - 月を通し番号にします。たとえば `年 * 12 + 月` のようにすれば、隣り合う月は番号が 1 ずつ違う値になります。
  - 会員ごとに月の通し番号を昇順に並べて `ROW_NUMBER()` を付け、「月の通し番号 − 行番号」を計算します。連続する月では、この差が同じ値になります。
  - 同じ月に複数の注文があると行番号がずれます。先に `DISTINCT` で、会員と月の組を 1 行にしておきます。
  - 差が同じ値のグループごとに件数を数えると、連続した月数になります。その最大値を会員ごとに取ります。
---

## 解説

### 考え方

「連続している範囲を見つける」問題は、gaps and islands（ギャップと島）と呼ばれる定番のパターンです。次の性質を使います。

> 連続する値に、同じように 1 ずつ増える行番号を付けると、「値 − 行番号」は連続している間ずっと同じ値になる

たとえば月の通し番号が 1, 2, 3, 5, 6 のとき、行番号は 1, 2, 3, 4, 5 なので、差は 0, 0, 0, 1, 1 です。途切れた箇所で差が変わるので、差が同じ行の集まりが「連続した島」になります。

### 模範解答の説明

```sql
WITH user_months AS (
  SELECT DISTINCT
    user_id,
    EXTRACT(YEAR FROM ordered_at)::int * 12 + EXTRACT(MONTH FROM ordered_at)::int AS month_no
  FROM orders
  WHERE status <> 'cancelled'
),
grouped AS (
  SELECT
    user_id,
    month_no,
    month_no - ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY month_no) AS grp
  FROM user_months
),
streaks AS (
  SELECT user_id, grp, COUNT(*) AS streak_months
  FROM grouped
  GROUP BY user_id, grp
)
SELECT user_id, MAX(streak_months) AS max_streak_months
FROM streaks
GROUP BY user_id
ORDER BY max_streak_months DESC, user_id
```

1. `user_months`: キャンセルを除き、会員と月の組を重複なしで取り出します。月は `年 * 12 + 月` の通し番号にします。これで、12 月と翌年 1 月のように年をまたぐ月も、番号が 1 違いになります。
2. `grouped`: 会員ごとに月の通し番号を昇順に並べて `ROW_NUMBER()` を付け、「月の通し番号 − 行番号」を `grp` とします。連続する月は同じ `grp` になります。
3. `streaks`: `grp` ごとに行数を数え、連続した月数を求めます。
4. 最後に、会員ごとに最大の月数を取ります。

### よくある間違い

- 月を重複させたまま行番号を付ける: 同じ月の注文が複数あると、通し番号は変わらないのに行番号だけ増え、差が変わって連続が途切れたように見えます。`DISTINCT` で会員と月の組を 1 行にします。
- 注文のある月の数を数えるだけにする: 月が飛んでいても数えてしまい、「連続」にはなりません。
- 最大値を取らない: 連続のかたまりごとの月数が会員ごとに複数行出ます。`MAX` で 1 行にします。
- 年をまたぐ月を `EXTRACT(MONTH ...)` だけで扱う: 12 月の次が 1 月になり、通し番号の差が 1 になりません。年も含めた通し番号にします。

### 方言メモ

MySQL 8.0 以降でも考え方は同じです。月の通し番号は `YEAR(ordered_at) * 12 + MONTH(ordered_at)` で求められます（`::int` は PostgreSQL 独自の型変換の書き方で、MySQL では不要です）。
