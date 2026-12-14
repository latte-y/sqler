---
title: 年代別の売上
course: analytics
order: 6
difficulty: hard
dataset: ec
ordered: true
tags: [日付, CASE, "NULL", CTE, GROUP BY]
statement: |
  キャンセルされていない注文（`status` が `'cancelled'` 以外）について、注文した会員の年代ごとの売上を求めてください。売上は注文明細の `quantity * unit_price` の合計とします。

  - 年代は、注文日（`orders.ordered_at`）時点の満年齢を求め、10 歳ごとに区切ったもの（満年齢が 25 歳なら `'20代'`）。満年齢は、誕生日を迎える前なら 1 歳少なくなる
  - 10 歳未満は `'0代'` とする
  - `birth_date` が NULL の会員の注文は `'不明'` にまとめる
  - 注文明細が 1 件もない注文は対象外（`order_count` にも数えない）
  - 出力する列は `age_group`（`'20代'` のような文字列）、`sales`（売上）、`order_count`（注文数）の 3 列（この順）
  - 並び順は年代の若い順で、`'不明'` は最後にする
  - 注文のない年代は出力しなくてよい
answers:
  postgres: |
    WITH order_totals AS (
      SELECT
        o.id,
        o.ordered_at,
        u.birth_date,
        SUM(oi.quantity * oi.unit_price) AS amount
      FROM orders AS o
      JOIN users AS u ON u.id = o.user_id
      JOIN order_items AS oi ON oi.order_id = o.id
      WHERE o.status <> 'cancelled'
      GROUP BY o.id, o.ordered_at, u.birth_date
    ),
    with_decade AS (
      SELECT
        amount,
        CASE
          WHEN birth_date IS NULL THEN NULL
          ELSE CAST(EXTRACT(YEAR FROM AGE(ordered_at, birth_date)) AS INTEGER) / 10 * 10
        END AS decade
      FROM order_totals
    )
    SELECT
      COALESCE(decade || '代', '不明') AS age_group,
      SUM(amount) AS sales,
      COUNT(*) AS order_count
    FROM with_decade
    GROUP BY decade
    ORDER BY decade NULLS LAST
wrongAnswers:
  - sql: |
      WITH order_totals AS (
        SELECT o.id, o.ordered_at, u.birth_date, SUM(oi.quantity * oi.unit_price) AS amount
        FROM orders AS o
        JOIN users AS u ON u.id = o.user_id
        JOIN order_items AS oi ON oi.order_id = o.id
        WHERE o.status <> 'cancelled'
        GROUP BY o.id, o.ordered_at, u.birth_date
      ),
      with_decade AS (
        SELECT
          amount,
          CASE
            WHEN birth_date IS NULL THEN NULL
            ELSE (CAST(EXTRACT(YEAR FROM ordered_at) AS INTEGER) - CAST(EXTRACT(YEAR FROM birth_date) AS INTEGER)) / 10 * 10
          END AS decade
        FROM order_totals
      )
      SELECT COALESCE(decade || '代', '不明') AS age_group, SUM(amount) AS sales, COUNT(*) AS order_count
      FROM with_decade
      GROUP BY decade
      ORDER BY decade NULLS LAST
    reason: 年齢を「注文日の年 − 生まれた年」で求めているため、その年にまだ誕生日が来ていない会員が 1 歳多くなり、年代の境目で違う年代に入る
  - sql: |
      WITH order_totals AS (
        SELECT o.id, o.ordered_at, u.birth_date, SUM(oi.quantity * oi.unit_price) AS amount
        FROM orders AS o
        JOIN users AS u ON u.id = o.user_id
        JOIN order_items AS oi ON oi.order_id = o.id
        WHERE o.status <> 'cancelled'
        GROUP BY o.id, o.ordered_at, u.birth_date
      ),
      with_decade AS (
        SELECT
          amount,
          CAST(EXTRACT(YEAR FROM AGE(DATE '2025-09-30', birth_date)) AS INTEGER) / 10 * 10 AS decade
        FROM order_totals
      )
      SELECT COALESCE(decade || '代', '不明') AS age_group, SUM(amount) AS sales, COUNT(*) AS order_count
      FROM with_decade
      GROUP BY decade
      ORDER BY decade NULLS LAST
    reason: 年齢を固定の日付（今日や 2025-09-30）で求めている。注文した時点の年齢ではなく、その後に年代が変わった会員が違う年代に分類される
  - sql: |
      WITH order_totals AS (
        SELECT o.id, o.ordered_at, u.birth_date, SUM(oi.quantity * oi.unit_price) AS amount
        FROM orders AS o
        JOIN users AS u ON u.id = o.user_id
        JOIN order_items AS oi ON oi.order_id = o.id
        WHERE o.status <> 'cancelled' AND u.birth_date IS NOT NULL
        GROUP BY o.id, o.ordered_at, u.birth_date
      ),
      with_decade AS (
        SELECT amount, CAST(EXTRACT(YEAR FROM AGE(ordered_at, birth_date)) AS INTEGER) / 10 * 10 AS decade
        FROM order_totals
      )
      SELECT decade || '代' AS age_group, SUM(amount) AS sales, COUNT(*) AS order_count
      FROM with_decade
      GROUP BY decade
      ORDER BY decade
    reason: '`birth_date` が NULL の会員を除外しているため、`''不明''` の行が出力されず、その売上が抜ける'
hints:
  - 先に注文ごとの売上と、会員の `birth_date` を結合した表を作り、その上で年代を計算します。
  - 満年齢は `EXTRACT(YEAR FROM AGE(ordered_at, birth_date))` で求められます。整数にして 10 で割り、10 を掛けると年代の下限が出ます。
---

## 解説

### 考え方

年代を出すには、注文した時点での満年齢が必要です。年齢は単に年の差では求められません。誕生日がまだ来ていなければ 1 引く必要があります。PostgreSQL の `AGE(新しい日付, 古い日付)` は、この満年齢を含む期間を返してくれます。

手順は次のとおりです。

1. 注文ごとの売上を求め、会員の誕生日を結合する
2. 注文日時点の満年齢から年代（10 歳刻みの下限）を求める
3. 年代ごとに売上と注文数を集計する

### 模範解答の説明

```sql
WITH order_totals AS (
  SELECT
    o.id,
    o.ordered_at,
    u.birth_date,
    SUM(oi.quantity * oi.unit_price) AS amount
  FROM orders AS o
  JOIN users AS u ON u.id = o.user_id
  JOIN order_items AS oi ON oi.order_id = o.id
  WHERE o.status <> 'cancelled'
  GROUP BY o.id, o.ordered_at, u.birth_date
),
with_decade AS (
  SELECT
    amount,
    CASE
      WHEN birth_date IS NULL THEN NULL
      ELSE CAST(EXTRACT(YEAR FROM AGE(ordered_at, birth_date)) AS INTEGER) / 10 * 10
    END AS decade
  FROM order_totals
)
SELECT
  COALESCE(decade || '代', '不明') AS age_group,
  SUM(amount) AS sales,
  COUNT(*) AS order_count
FROM with_decade
GROUP BY decade
ORDER BY decade NULLS LAST
```

- `order_totals` は 1 注文 1 行の表です。注文数を数えるため、注文単位にしておきます。
- `EXTRACT(YEAR FROM AGE(ordered_at, birth_date))` は満年齢です。`CAST(... AS INTEGER) / 10 * 10` で、整数の割り算の切り捨てを利用して 10 歳刻みにします（25 → 2 → 20）。
- `birth_date` が NULL なら `decade` も NULL にし、表示では `COALESCE(decade || '代', '不明')` で `'不明'` にします。NULL に文字列を連結すると NULL になることを使っています。
- `ORDER BY decade NULLS LAST` で、年代の若い順にして NULL（不明）を最後にします。

### よくある間違い

- **年の差で年齢を求める**: 誕生日の前後を考慮しないため、境目の年代が 1 つずれる会員が出ます。
- **基準日を固定する**: この問題で必要なのは「注文した時点の年齢」です。固定日で求めると、あとから年代が変わった会員の注文が違う年代に入ります。
- **NULL の会員を捨てる**: `WHERE birth_date IS NOT NULL` で除外すると、不明の売上が合計から抜けます。

### 方言メモ

`AGE` と `NULLS LAST` は PostgreSQL の機能です。MySQL では満年齢を `TIMESTAMPDIFF(YEAR, birth_date, ordered_at)` で求め、文字列の連結は `||` ではなく `CONCAT(decade, '代')` を使います。NULL を最後にするには `ORDER BY decade IS NULL, decade` と書きます。
