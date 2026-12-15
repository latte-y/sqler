---
title: 新規とリピートの購入者数
course: analytics
order: 3
difficulty: hard
dataset: ec
ordered: true
tags: [CTE, MIN, CASE, COUNT, サブクエリ]
statement: |
  キャンセルされていない注文（`status` が `'cancelled'` 以外）について、月ごとの購入者を「新規」と「リピート」に分けて数えてください。

  - 使うテーブル: `orders`
  - 新規：その月が、その会員にとって初めての購入月（キャンセルされていない注文の中で最も古い月）である会員
  - リピート：その月に購入していて、初めての購入月がそれより前の会員
  - 同じ会員が同じ月に何回買っても 1 人として数える
  - 出力する列は `month`（`'2025-01'` のような `YYYY-MM` 形式の文字列）、`new_buyers`（新規の人数）、`repeat_buyers`（リピートの人数）の 3 列（この順）
  - 並び順は `month` の昇順
  - 注文（キャンセル除く）のない月は出力しなくてよい。新規やリピートが 0 人の月は 0 と表示する
answers:
  postgres: |
    WITH purchases AS (
      SELECT DISTINCT
        user_id,
        TO_CHAR(ordered_at, 'YYYY-MM') AS month
      FROM orders
      WHERE status <> 'cancelled'
    ),
    first_months AS (
      SELECT user_id, MIN(month) AS first_month
      FROM purchases
      GROUP BY user_id
    )
    SELECT
      p.month,
      COUNT(CASE WHEN p.month = f.first_month THEN 1 END) AS new_buyers,
      COUNT(CASE WHEN p.month > f.first_month THEN 1 END) AS repeat_buyers
    FROM purchases AS p
    JOIN first_months AS f ON f.user_id = p.user_id
    GROUP BY p.month
    ORDER BY p.month
wrongAnswers:
  - sql: |
      WITH purchases AS (
        SELECT DISTINCT user_id, TO_CHAR(ordered_at, 'YYYY-MM') AS month
        FROM orders
        WHERE status <> 'cancelled'
      ),
      first_months AS (
        SELECT user_id, TO_CHAR(MIN(ordered_at), 'YYYY-MM') AS first_month
        FROM orders
        GROUP BY user_id
      )
      SELECT
        p.month,
        COUNT(CASE WHEN p.month = f.first_month THEN 1 END) AS new_buyers,
        COUNT(CASE WHEN p.month > f.first_month THEN 1 END) AS repeat_buyers
      FROM purchases AS p
      JOIN first_months AS f ON f.user_id = p.user_id
      GROUP BY p.month
      ORDER BY p.month
    reason: 初回購入月をキャンセルされた注文も含めて求めている。キャンセルしか購入していなかった月が「初回」になり、新規・リピートの判定がずれる
  - sql: |
      WITH purchases AS (
        SELECT user_id, TO_CHAR(ordered_at, 'YYYY-MM') AS month
        FROM orders
        WHERE status <> 'cancelled'
      ),
      first_months AS (
        SELECT user_id, MIN(month) AS first_month
        FROM purchases
        GROUP BY user_id
      )
      SELECT
        p.month,
        COUNT(CASE WHEN p.month = f.first_month THEN 1 END) AS new_buyers,
        COUNT(CASE WHEN p.month > f.first_month THEN 1 END) AS repeat_buyers
      FROM purchases AS p
      JOIN first_months AS f ON f.user_id = p.user_id
      GROUP BY p.month
      ORDER BY p.month
    reason: 会員を月ごとに重複排除（`DISTINCT`）していないため、同じ月に複数回注文した会員が何度も数えられる
  - sql: |
      WITH purchases AS (
        SELECT DISTINCT user_id, TO_CHAR(ordered_at, 'YYYY-MM') AS month
        FROM orders
        WHERE status <> 'cancelled'
      ),
      first_months AS (
        SELECT user_id, MIN(month) AS first_month
        FROM purchases
        GROUP BY user_id
      )
      SELECT
        p.month,
        COUNT(CASE WHEN p.month = f.first_month THEN 1 END) AS new_buyers,
        COUNT(*) - COUNT(CASE WHEN p.month = f.first_month THEN 1 END) AS repeat_buyers
      FROM purchases AS p
      JOIN first_months AS f ON f.user_id = p.user_id
      GROUP BY p.month
      HAVING COUNT(CASE WHEN p.month = f.first_month THEN 1 END) > 0
      ORDER BY p.month
    reason: 「その月に購入したか」を数えるだけで、初回購入月との比較をしていない。全員が新規と数えられるか、あるいは新規がいない月が消えるなど、条件に合う集計になっていない
hints:
  - まず「会員ごとの初回購入月」を求めておき、各月の購入記録と結合します。
  - '`COUNT(CASE WHEN 月 = 初回購入月 THEN 1 END)` のように、条件に合う行だけを数えると、新規とリピートを同時に集計できます。'
---

## 解説

### 考え方

「新規かリピートか」は、その月の購入記録だけを見ても決まりません。会員ごとに「初めて購入した月」を先に求めておき、各月の購入記録と見比べる、という 2 段階に分けます。

1. 会員 × 購入月の一覧（重複なし）を作る
2. 会員ごとの初回購入月（`MIN`）を求める
3. 購入月ごとに、初回購入月と同じなら新規、より後ならリピートとして数える

### 模範解答の説明

```sql
WITH purchases AS (
  SELECT DISTINCT
    user_id,
    TO_CHAR(ordered_at, 'YYYY-MM') AS month
  FROM orders
  WHERE status <> 'cancelled'
),
first_months AS (
  SELECT user_id, MIN(month) AS first_month
  FROM purchases
  GROUP BY user_id
)
SELECT
  p.month,
  COUNT(CASE WHEN p.month = f.first_month THEN 1 END) AS new_buyers,
  COUNT(CASE WHEN p.month > f.first_month THEN 1 END) AS repeat_buyers
FROM purchases AS p
JOIN first_months AS f ON f.user_id = p.user_id
GROUP BY p.month
ORDER BY p.month
```

- `purchases` は「会員 × 月」の一覧です。`DISTINCT` で、同じ月に何度買っても 1 行にします。
- `first_months` は会員ごとの初回購入月です。`'YYYY-MM'` の文字列は、辞書順がそのまま時系列順になるので、`MIN` で最も古い月が取れます。
- `COUNT(CASE WHEN ... THEN 1 END)` は、条件に合う行だけを数える書き方です（`CASE` が条件外で NULL を返し、`COUNT` は NULL を数えないため）。条件に合う行がなければ 0 になります。

### よくある間違い

- **キャンセルを含めて初回を決める**: 初回購入月も、キャンセル除外の範囲で求めます。除外前の注文から求めると、判定がずれます。
- **重複排除を忘れる**: 同じ月に 2 回買った会員が 2 人と数えられます。
- **新規の月だけ集計する**: 新規が 0 人でもリピートがいる月は出力します。`HAVING` や `WHERE` で新規のいる月だけに絞らないようにします。

### 方言メモ

`TO_CHAR` は PostgreSQL の関数です。MySQL では `DATE_FORMAT(ordered_at, '%Y-%m')` を使います。`COUNT(CASE WHEN ...)` の書き方は MySQL でも同じです。
