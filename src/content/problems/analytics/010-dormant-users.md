---
title: 休眠会員
course: analytics
order: 10
difficulty: medium
dataset: ec
ordered: true
tags: [CTE, MAX, 日付, GROUP BY]
statement: |
  基準日を `2025-09-30` として、休眠会員を求めてください。休眠会員とは、キャンセルされていない注文（`status` が `'cancelled'` 以外）のうち、最後の購入日から基準日まで 60 日以上たっている会員のことです。

  - 使うテーブル: `users`、`orders`
  - 購入したことのない会員（注文がない、またはキャンセルのみ）は含めない
  - 最後の購入日が基準日からちょうど 60 日前の会員は含める
  - 出力する列は `id`（会員ID）、`name`（氏名）、`last_ordered_at`（最後の購入日）、`days_since`（基準日 − 最後の購入日の日数）の 4 列（この順）
  - 並び順は `days_since` の降順、同じ場合は `id` の昇順
answers:
  postgres: |
    WITH last_orders AS (
      SELECT user_id, MAX(ordered_at) AS last_ordered_at
      FROM orders
      WHERE status <> 'cancelled'
      GROUP BY user_id
    )
    SELECT
      u.id,
      u.name,
      l.last_ordered_at,
      DATE '2025-09-30' - l.last_ordered_at AS days_since
    FROM last_orders AS l
    JOIN users AS u ON u.id = l.user_id
    WHERE DATE '2025-09-30' - l.last_ordered_at >= 60
    ORDER BY days_since DESC, u.id
wrongAnswers:
  - sql: |
      SELECT u.id, u.name, MIN(o.ordered_at) AS last_ordered_at, DATE '2025-09-30' - MIN(o.ordered_at) AS days_since
      FROM orders AS o
      JOIN users AS u ON u.id = o.user_id
      WHERE o.status <> 'cancelled'
      GROUP BY u.id, u.name
      HAVING DATE '2025-09-30' - MIN(o.ordered_at) >= 60
      ORDER BY days_since DESC, u.id
    reason: 最後の購入日ではなく、最初の購入日（`MIN`）で判定している。最近も購入している会員が休眠扱いになる
  - sql: |
      SELECT DISTINCT u.id, u.name, o.ordered_at AS last_ordered_at, DATE '2025-09-30' - o.ordered_at AS days_since
      FROM orders AS o
      JOIN users AS u ON u.id = o.user_id
      WHERE o.status <> 'cancelled' AND DATE '2025-09-30' - o.ordered_at >= 60
      ORDER BY days_since DESC, u.id
    reason: 「60 日以上前の注文が 1 件でもある会員」を抽出している。会員ごとの最後の購入日で判定しておらず、最近購入した会員も休眠会員に含まれる
  - sql: |
      WITH last_orders AS (
        SELECT user_id, MAX(ordered_at) AS last_ordered_at
        FROM orders
        GROUP BY user_id
      )
      SELECT u.id, u.name, l.last_ordered_at, DATE '2025-09-30' - l.last_ordered_at AS days_since
      FROM last_orders AS l
      JOIN users AS u ON u.id = l.user_id
      WHERE DATE '2025-09-30' - l.last_ordered_at >= 60
      ORDER BY days_since DESC, u.id
    reason: キャンセルされた注文も最後の購入として扱っている。キャンセルが最後の注文の会員は、実際の最後の購入日がもっと前になるはずなので判定がずれる
hints:
  - まず会員ごとの最後の購入日（キャンセル除く）を `MAX` で求め、その結果に対して基準日との差を判定します。
  - PostgreSQL では `DATE '2025-09-30' - last_ordered_at` で日数の差（整数）が求められます。
---

## 解説

### 考え方

「最後の購入から 60 日以上たっている」かどうかは、会員ごとの最後の購入日（`MAX`）で決まります。そこで、まず会員ごとに最後の購入日を求め、その結果に対して基準日との差で絞ります。

購入したことのない会員は、最後の購入日が存在しないので、自然に対象外になります。`users` を主にして `LEFT JOIN` する必要はありません。

### 模範解答の説明

```sql
WITH last_orders AS (
  SELECT user_id, MAX(ordered_at) AS last_ordered_at
  FROM orders
  WHERE status <> 'cancelled'
  GROUP BY user_id
)
SELECT
  u.id,
  u.name,
  l.last_ordered_at,
  DATE '2025-09-30' - l.last_ordered_at AS days_since
FROM last_orders AS l
JOIN users AS u ON u.id = l.user_id
WHERE DATE '2025-09-30' - l.last_ordered_at >= 60
ORDER BY days_since DESC, u.id
```

- `last_orders` は、キャンセルされていない注文について、会員ごとの最後の購入日を求めた表です。
- `DATE '2025-09-30' - l.last_ordered_at` は日数の差（整数）になります。「今日」ではなく固定の基準日を使うので、いつ実行しても同じ結果になります。
- `>= 60` で、ちょうど 60 日前の会員も含めます。

### よくある間違い

- **最初の購入日で判定する**: `MIN` を使うと、「最後」ではなく「最初」の購入からの日数になります。
- **注文の行ごとに判定する**: 古い注文があるだけで、最近購入した会員まで拾ってしまいます。判定は会員単位の最後の購入日で行います。
- **キャンセルを含める**: キャンセルは購入ではありません。

### 方言メモ

日付の引き算は PostgreSQL の書き方です。MySQL では `DATEDIFF('2025-09-30', l.last_ordered_at)` を使います。`DATE '2025-09-30'` のリテラルは MySQL でも書けます。
