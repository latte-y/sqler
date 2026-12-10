---
title: 最新の注文だけ
course: window
order: 2
difficulty: medium
dataset: ec
ordered: true
tags: [ウィンドウ関数, ROW_NUMBER, PARTITION BY, サブクエリ]
statement: |
  `orders` テーブルから、会員（`user_id`）ごとに最新の注文を 1 件だけ取り出してください。キャンセルされた注文も含めて、すべての注文を対象にします。

  - 「最新」は注文日（`ordered_at`）が新しいものとする。注文日が同じ場合は `id` の大きい方を最新とみなす
  - 出力する列は `user_id`、`order_id`（注文の `id`）、`ordered_at`、`status` の 4 列（この順）
  - 注文のある会員だけを出力する。並び順は `user_id` の昇順
answers:
  postgres: |
    SELECT user_id, id AS order_id, ordered_at, status
    FROM (
      SELECT
        user_id,
        id,
        ordered_at,
        status,
        ROW_NUMBER() OVER (
          PARTITION BY user_id
          ORDER BY ordered_at DESC, id DESC
        ) AS rn
      FROM orders
    ) AS t
    WHERE rn = 1
    ORDER BY user_id
wrongAnswers:
  - sql: |
      SELECT user_id, id AS order_id, ordered_at, status
      FROM (
        SELECT
          user_id,
          id,
          ordered_at,
          status,
          ROW_NUMBER() OVER (
            PARTITION BY user_id
            ORDER BY ordered_at DESC, id ASC
          ) AS rn
        FROM orders
      ) AS t
      WHERE rn = 1
      ORDER BY user_id
    reason: 同じ注文日のときに id の小さい方を選んでしまい、同日に複数注文した会員で結果が変わる
  - sql: |
      SELECT user_id, id AS order_id, ordered_at, status
      FROM (
        SELECT
          user_id,
          id,
          ordered_at,
          status,
          RANK() OVER (PARTITION BY user_id ORDER BY ordered_at DESC) AS rn
        FROM orders
      ) AS t
      WHERE rn = 1
      ORDER BY user_id, order_id
    reason: RANK は同日の注文を同順位にするため、1 会員から複数行が返ってしまう
  - sql: |
      SELECT user_id, id AS order_id, ordered_at, status
      FROM (
        SELECT
          user_id,
          id,
          ordered_at,
          status,
          ROW_NUMBER() OVER (
            PARTITION BY user_id
            ORDER BY ordered_at ASC, id ASC
          ) AS rn
        FROM orders
      ) AS t
      WHERE rn = 1
      ORDER BY user_id
    reason: 昇順で並べているため、最新ではなく最初の注文を取り出している
hints:
  - 「グループごとに 1 件だけ」は、`ROW_NUMBER()` でグループ内の連番を付けて、連番が 1 の行だけを残す定番の書き方です。
  - ウィンドウ関数の結果は `WHERE` に直接書けません。いったんサブクエリ（または CTE）にして、外側で `rn = 1` と絞り込みます。
  - 同じ日の注文を `id` で決めるには、`OVER` の `ORDER BY` に第 2 キーを足します。
---

## 解説

### 考え方

「会員ごとの最新 1 件」は、`GROUP BY user_id` と `MAX(ordered_at)` だけでは書けません。`MAX` で取れるのは日付だけで、その日付に対応する注文の `id` や `status` といった他の列は取れないためです。そこで、会員ごとに「新しい順の連番」を振り、連番が 1 の行を残します。

### 模範解答の説明

```sql
SELECT user_id, id AS order_id, ordered_at, status
FROM (
  SELECT
    user_id, id, ordered_at, status,
    ROW_NUMBER() OVER (
      PARTITION BY user_id
      ORDER BY ordered_at DESC, id DESC
    ) AS rn
  FROM orders
) AS t
WHERE rn = 1
ORDER BY user_id
```

- `PARTITION BY user_id` で会員ごとにグループを分け、`ORDER BY ordered_at DESC, id DESC` で新しい順に並べます。
- `ROW_NUMBER()` は同順位を作らず、必ず 1, 2, 3, ... と別々の連番を振ります。このため `rn = 1` の行は各会員でちょうど 1 行になります。
- ウィンドウ関数は `WHERE` より後に評価されるので、`WHERE rn = 1` を同じ `SELECT` に書くことはできません。サブクエリ（または `WITH` による CTE）で包んで、外側で絞り込みます。

### よくある間違い

- **同日の注文の決め方を書き忘れる**: `ORDER BY ordered_at DESC` だけだと、同じ日の注文の順序は決まりません。実行のたびに結果が変わりうるので、`id` のような一意な列を第 2 キーに入れます。
- **`RANK()` を使う**: 同日の注文が同順位になり、`rn = 1` の行が複数残ります。「必ず 1 件」にしたいときは `ROW_NUMBER()` です。
- **昇順・降順の取り違え**: `DESC` を付け忘れると「最初の注文」になります。

### 方言メモ

MySQL 8.0 以降でも同じ書き方で動きます。BigQuery では `QUALIFY ROW_NUMBER() OVER (...) = 1` と書けば、サブクエリなしで絞り込めます。
