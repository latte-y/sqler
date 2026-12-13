---
title: 60 日以上あいて戻ってきた注文
course: window
order: 19
difficulty: medium
dataset: ec
ordered: true
tags: [ウィンドウ関数, LAG, PARTITION BY, 日付, CTE]
statement: |
  会員の注文のうち、その会員の前回の注文から 60 日以上あいて戻ってきた注文を取り出してください。実務では、休眠していた会員が戻ってきたきっかけを調べたり、「おかえりなさい」のメールの効果を測ったりする場面で使います。

  対象はキャンセルされていない注文（`orders.status` が `'cancelled'` 以外）です。「前回の注文」は、その会員のキャンセルされていない注文を、注文日（`ordered_at`）の古い順、同じ日なら注文ID（`id`）の小さい順に並べたときの 1 つ前の注文です。日数は、今回の注文日から前回の注文日を引いた日数で、60 日ちょうども対象に含めます。

  - 出力する列は `user_id`、`order_id`（注文ID）、`ordered_at`（今回の注文日）、`prev_ordered_at`（前回の注文日）、`days_since_prev`（前回からの日数）の 5 列（この順）
  - 最初の注文（前回がない注文）は出力しない
  - 並び順は `ordered_at` の昇順、同じ日なら `order_id` の昇順
answers:
  postgres: |
    WITH order_gaps AS (
      SELECT
        id AS order_id,
        user_id,
        ordered_at,
        LAG(ordered_at) OVER (PARTITION BY user_id ORDER BY ordered_at, id) AS prev_ordered_at
      FROM orders
      WHERE status <> 'cancelled'
    )
    SELECT
      user_id,
      order_id,
      ordered_at,
      prev_ordered_at,
      ordered_at - prev_ordered_at AS days_since_prev
    FROM order_gaps
    WHERE ordered_at - prev_ordered_at >= 60
    ORDER BY ordered_at, order_id
wrongAnswers:
  - sql: |
      WITH order_gaps AS (
        SELECT
          id AS order_id,
          user_id,
          ordered_at,
          LAG(ordered_at) OVER (PARTITION BY user_id ORDER BY ordered_at, id) AS prev_ordered_at
        FROM orders
        WHERE status <> 'cancelled'
      )
      SELECT
        user_id,
        order_id,
        ordered_at,
        prev_ordered_at,
        ordered_at - prev_ordered_at AS days_since_prev
      FROM order_gaps
      WHERE ordered_at - prev_ordered_at > 60
      ORDER BY ordered_at, order_id
    reason: 条件が `> 60` で、ちょうど 60 日あいた注文が漏れている（「60 日以上」は `>= 60`）
  - sql: |
      WITH order_gaps AS (
        SELECT
          id AS order_id,
          user_id,
          ordered_at,
          LAG(ordered_at) OVER (ORDER BY user_id, ordered_at, id) AS prev_ordered_at
        FROM orders
        WHERE status <> 'cancelled'
      )
      SELECT
        user_id,
        order_id,
        ordered_at,
        prev_ordered_at,
        ordered_at - prev_ordered_at AS days_since_prev
      FROM order_gaps
      WHERE ordered_at - prev_ordered_at >= 60
      ORDER BY ordered_at, order_id
    reason: PARTITION BY がなく、会員の最初の注文が、前の会員の最後の注文と比べられてしまう（日付が逆戻りして負の値になり、会員をまたぐ比較が混ざる）
  - sql: |
      WITH order_gaps AS (
        SELECT
          id AS order_id,
          user_id,
          ordered_at,
          LAG(ordered_at) OVER (PARTITION BY user_id ORDER BY ordered_at, id) AS prev_ordered_at
        FROM orders
      )
      SELECT
        user_id,
        order_id,
        ordered_at,
        prev_ordered_at,
        ordered_at - prev_ordered_at AS days_since_prev
      FROM order_gaps
      WHERE ordered_at - prev_ordered_at >= 60
      ORDER BY ordered_at, order_id
    reason: キャンセルされた注文を除外しておらず、キャンセルされた注文が「前回の注文」や「戻ってきた注文」として扱われる
hints:
  - 前回の注文日は `LAG(ordered_at) OVER (PARTITION BY user_id ORDER BY ordered_at, id)` で取れます。
  - ウィンドウ関数 `LAG` の結果は `WHERE` に直接書けません。CTE で前回の注文日を出してから、外側で日数を計算して絞ります。日付どうしの引き算は日数になります。
---

## 解説

### 考え方

「あいだが何日あいたか」は、1 つ前の行の日付を取れる `LAG` と、日付どうしの引き算で求められます。

1. キャンセルを除いた注文について、会員ごとに注文日の古い順に並べ、`LAG` で前回の注文日を付ける
2. 今回の注文日と前回の注文日の差（日数）が 60 以上の注文に絞る

### 模範解答の説明

```sql
WITH order_gaps AS (
  SELECT
    id AS order_id,
    user_id,
    ordered_at,
    LAG(ordered_at) OVER (PARTITION BY user_id ORDER BY ordered_at, id) AS prev_ordered_at
  FROM orders
  WHERE status <> 'cancelled'
)
SELECT
  user_id,
  order_id,
  ordered_at,
  prev_ordered_at,
  ordered_at - prev_ordered_at AS days_since_prev
FROM order_gaps
WHERE ordered_at - prev_ordered_at >= 60
ORDER BY ordered_at, order_id
```

- `ordered_at` は `DATE` 型なので、`ordered_at - prev_ordered_at` はそのまま日数（整数）になります。
- 会員の最初の注文は `prev_ordered_at` が NULL で、引き算の結果も NULL です。`NULL >= 60` は真にならないので、最初の注文は自然に除外されます。
- サンプルデータでは 7 件が該当します。たとえば会員 1 の注文 11（2025-03-20）は、前回の注文 1（2025-01-19）からちょうど 60 日あいており、`>= 60` なので含まれます。会員 6 の注文 25（2025-06-04）は前回の 2025-01-21 から 134 日あいています。
- キャンセルされた注文はそもそも「購入」ではないので、`LAG` で前回を探す対象からも外します。そのために、`LAG` を使う CTE の中で `WHERE` を先に適用します（`LAG` を使った後に除外すると、キャンセル分が「前回」として使われてしまいます）。

### よくある間違い

- **`>` と `>=` の取り違え**: 「60 日以上」はちょうど 60 日を含みます。境界の日数は、結果が変わりやすい所なので注意します。
- **`PARTITION BY` を付けない**: 会員が変わる行で別の会員の注文日と比べてしまいます。
- **`LAG` の後でキャンセルを除外する**: キャンセルされた注文が「前回」になり、日数が短く見えます。

### 方言メモ

MySQL では日付どうしの引き算が日数にならないため、`DATEDIFF(ordered_at, prev_ordered_at)` を使います。PostgreSQL の `ordered_at - prev_ordered_at` は `DATE` 型どうしのときだけ日数になります（`TIMESTAMP` どうしだと日数ではなく間隔になります）。
