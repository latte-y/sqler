---
title: 次の注文までの日数
course: window
order: 9
difficulty: medium
dataset: ec
ordered: true
tags: [ウィンドウ関数, LEAD, PARTITION BY, 日付, CTE]
statement: |
  キャンセルされていない注文（`orders.status` が `'cancelled'` 以外）について、同じ会員の次の注文の日付と、次の注文までの日数を求めてください。

  - 対象は `status` が `'cancelled'` 以外の注文のみ。次の注文も、キャンセルされていない注文の中で数える
  - 同じ会員の中で、注文日（`ordered_at`）の昇順、同日なら `id` の昇順を注文の順番とする
  - 出力する列は `id`（注文ID）、`user_id`、`ordered_at`、`next_ordered_at`（次の注文の日付）、`days_to_next`（`ordered_at` から `next_ordered_at` までの日数。`next_ordered_at - ordered_at`）の 5 列（この順）
  - その会員の最後の注文は、次の注文がないので `next_ordered_at` と `days_to_next` を NULL にする（行は出力する）
  - 次の注文が同じ日なら `days_to_next` は 0 になる
  - 並び順は `user_id` の昇順、`ordered_at` の昇順、`id` の昇順
answers:
  postgres: |
    WITH valid_orders AS (
      SELECT id, user_id, ordered_at
      FROM orders
      WHERE status <> 'cancelled'
    )
    SELECT
      id,
      user_id,
      ordered_at,
      LEAD(ordered_at) OVER (
        PARTITION BY user_id
        ORDER BY ordered_at, id
      ) AS next_ordered_at,
      LEAD(ordered_at) OVER (
        PARTITION BY user_id
        ORDER BY ordered_at, id
      ) - ordered_at AS days_to_next
    FROM valid_orders
    ORDER BY user_id, ordered_at, id
wrongAnswers:
  - sql: |
      SELECT
        id,
        user_id,
        ordered_at,
        LEAD(ordered_at) OVER (
          PARTITION BY user_id
          ORDER BY ordered_at, id
        ) AS next_ordered_at,
        LEAD(ordered_at) OVER (
          PARTITION BY user_id
          ORDER BY ordered_at, id
        ) - ordered_at AS days_to_next
      FROM orders
      ORDER BY user_id, ordered_at, id
    reason: キャンセルされた注文を除外しておらず、キャンセル分の行や、キャンセルを「次の注文」として数えた行が出ている
  - sql: |
      SELECT *
      FROM (
        SELECT
          id,
          user_id,
          ordered_at,
          status,
          LEAD(ordered_at) OVER (
            PARTITION BY user_id
            ORDER BY ordered_at, id
          ) AS next_ordered_at,
          LEAD(ordered_at) OVER (
            PARTITION BY user_id
            ORDER BY ordered_at, id
          ) - ordered_at AS days_to_next
        FROM orders
      ) AS t
      WHERE status <> 'cancelled'
      ORDER BY user_id, ordered_at, id
    reason: 先に LEAD を計算してからキャンセルを除いているため、次の注文がキャンセルだった行の「次の注文」がキャンセル分になっている
  - sql: |
      WITH valid_orders AS (
        SELECT id, user_id, ordered_at
        FROM orders
        WHERE status <> 'cancelled'
      )
      SELECT
        id,
        user_id,
        ordered_at,
        LEAD(ordered_at) OVER (ORDER BY ordered_at, id) AS next_ordered_at,
        LEAD(ordered_at) OVER (ORDER BY ordered_at, id) - ordered_at AS days_to_next
      FROM valid_orders
      ORDER BY user_id, ordered_at, id
    reason: PARTITION BY user_id がなく、会員をまたいで全体の次の注文を参照している
hints:
  - 「次の行の値」を取り出すウィンドウ関数は `LEAD` です。会員ごとに数えるので `PARTITION BY user_id` を付けます。
  - 先にキャンセルを除いた注文だけの表（CTE）を作り、その上で `LEAD` を使うと、「次の注文」もキャンセルを除いたものになります。
  - 日付どうしの引き算は日数になります（PostgreSQL の場合）。
---

## 解説

### 考え方

「次の注文の日付」は、同じ会員の注文を日付順に並べたときの「次の行」の値です。これを取れるのが `LEAD` です。`LAG` が 1 つ前の行を見るのに対し、`LEAD` は 1 つ後ろの行を見ます。最後の行には「次」がないので NULL になります。

### 模範解答の説明

```sql
WITH valid_orders AS (
  SELECT id, user_id, ordered_at
  FROM orders
  WHERE status <> 'cancelled'
)
SELECT
  id,
  user_id,
  ordered_at,
  LEAD(ordered_at) OVER (PARTITION BY user_id ORDER BY ordered_at, id) AS next_ordered_at,
  LEAD(ordered_at) OVER (PARTITION BY user_id ORDER BY ordered_at, id) - ordered_at AS days_to_next
FROM valid_orders
ORDER BY user_id, ordered_at, id
```

- 先にキャンセルを除いた注文だけの CTE を作ります。ウィンドウ関数は `WHERE` で絞り込んだあとの行に対して計算されるので、同じ階層に `WHERE` を書いても同じ結果になります。ここでは「何を対象に順序を付けるか」を見やすくするため、段階を分けています。
- `PARTITION BY user_id` で会員ごとに区切り、`ORDER BY ordered_at, id` で日付順（同日なら `id` 順）に並べます。同日の注文でも順序が一意に決まります。
- `LEAD(ordered_at)` は次の行の `ordered_at` を返します。最後の注文では NULL になります。
- PostgreSQL では日付どうしの引き算が日数（整数）になります。次の注文が NULL のときは、引き算の結果も NULL です。

### よくある間違い

- **キャンセルを除くタイミング**: 先に `LEAD` を計算してからキャンセルを除くと、「次の注文がキャンセルされたもの」になった行が出てしまいます。ウィンドウ関数を適用する前に、対象の行を絞っておきます。
- `PARTITION BY` を忘れる: 会員をまたいで、全体の中での次の注文を見てしまいます。
- 同日の注文の順序: `ORDER BY ordered_at` だけだと同日の順序が不定になります。`id` を足して一意にします。

### 方言メモ

MySQL では日付の差は `DATEDIFF(next_ordered_at, ordered_at)` で求めます（`DATEDIFF(終わり, 始まり)` の順）。`LEAD` 自体は MySQL 8.0 以降で同じ書き方です。
