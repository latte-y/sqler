---
title: 7 月に注文した回数
course: pitfalls
order: 5
difficulty: medium
dataset: ec
ordered: true
tags: [LEFT JOIN, COUNT, GROUP BY, 日付, つまずき]
statement: |
  すべての会員について、2025 年 7 月（2025-07-01 〜 2025-07-31）に注文した回数を求めてください。キャンセルされた注文も数えます。7 月に注文がない会員の回数は 0 とします。

  - 使うテーブル: `users`、`orders`
  - 出力する列は `id`（会員ID）、`name`（氏名）、`order_count`（7 月の注文回数）の 3 列（この順）
  - `order_count` の大きい順に並べ、同じ場合は会員ID（`id`）の小さい順
answers:
  postgres: |
    SELECT u.id, u.name, COUNT(o.id) AS order_count
    FROM users u
    LEFT JOIN orders o
      ON o.user_id = u.id
     AND o.ordered_at >= DATE '2025-07-01'
     AND o.ordered_at <= DATE '2025-07-31'
    GROUP BY u.id, u.name
    ORDER BY order_count DESC, u.id
wrongAnswers:
  - sql: |
      SELECT u.id, u.name, COUNT(o.id) AS order_count
      FROM users u
      LEFT JOIN orders o ON o.user_id = u.id
      WHERE o.ordered_at >= DATE '2025-07-01'
        AND o.ordered_at <= DATE '2025-07-31'
      GROUP BY u.id, u.name
      ORDER BY order_count DESC, u.id
    reason: 日付の条件を `WHERE` に書くと、7 月に注文がない会員（`o.ordered_at` が NULL の行）が落ちる。結果として `INNER JOIN` と同じになり、0 回の会員が出力されない
  - sql: |
      SELECT u.id, u.name, COUNT(*) AS order_count
      FROM users u
      LEFT JOIN orders o
        ON o.user_id = u.id
       AND o.ordered_at >= DATE '2025-07-01'
       AND o.ordered_at <= DATE '2025-07-31'
      GROUP BY u.id, u.name
      ORDER BY order_count DESC, u.id
    reason: '`COUNT(*)` は結合後に注文側が NULL の行も 1 件と数えるため、7 月の注文が 0 回の会員が 1 回になる'
hints:
  - 会員を主にして `LEFT JOIN` します。7 月の日付の条件は `WHERE` ではなく、`orders` との結合条件（`ON`）に書きます。
  - 注文のない会員の行は注文側が NULL です。`COUNT(o.id)` なら NULL を数えないので 0 になります。
---

## 解説

### 考え方

「注文がない会員も 0 回で出す」ので、会員を主にした `LEFT JOIN` を使います。7 月に絞る日付条件を書く場所がこの問題の肝です。

### 模範解答の説明

```sql
SELECT u.id, u.name, COUNT(o.id) AS order_count
FROM users u
LEFT JOIN orders o
  ON o.user_id = u.id
 AND o.ordered_at >= DATE '2025-07-01'
 AND o.ordered_at <= DATE '2025-07-31'
GROUP BY u.id, u.name
ORDER BY order_count DESC, u.id
```

- 日付条件を `ON` に書くと、「7 月の注文だけを結び付け、なければ NULL」になります。会員の行は残るので、7 月に注文がない会員は注文側が NULL の 1 行になります。
- `COUNT(o.id)` は NULL を数えないので、その会員の回数は 0 になります。

### なぜ間違った書き方でもエラーにならないのか

日付条件を `WHERE` に書いても、構文は正しく、7 月に注文した会員については正しい回数が返ります。ところが `WHERE` は `LEFT JOIN` の結果を絞るので、7 月に注文がない会員（`o.ordered_at` が NULL）が条件に合わず消えます。`LEFT JOIN` を書いたのに `INNER JOIN` と同じ結果になってしまいます。

サンプルデータでは、正しい結果が会員 20 人なのに対し、`WHERE` に書くと 3 人になります。

また、`COUNT(*)` を使うと、0 回の会員が 1 回になります（0 件の行が結合後に 1 行残るため）。

### よくある間違い

- **右側のテーブルの条件を `WHERE` に書く**: 会員が消えます。`LEFT JOIN` で右側を絞る条件は `ON` に書きます。
- **`COUNT(*)` を使う**: 0 回が 1 回になります。

### 方言メモ

この問題の SQL は MySQL でもそのまま動きます（`DATE '2025-07-01'` は MySQL でも使えます）。
