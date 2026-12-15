---
title: 全会員の注文件数
course: join
order: 1
difficulty: medium
dataset: ec
ordered: false
tags: [LEFT JOIN, GROUP BY, COUNT]
statement: |
  すべての会員について、キャンセルされていない注文（`status` が `cancelled` 以外）の件数を求めてください。

  - 使うテーブル: `users`、`orders`
  - 出力する列は `id`（会員ID）、`name`（氏名）、`order_count`（注文件数）の 3 列（この順）
  - 注文が 1 件もない会員も、`order_count` を 0 として結果に含める
  - キャンセルされた注文しかない会員も 0 件として含める
  - 並び順は問わない
answers:
  postgres: |
    SELECT u.id, u.name, COUNT(o.id) AS order_count
    FROM users u
    LEFT JOIN orders o
      ON o.user_id = u.id
     AND o.status <> 'cancelled'
    GROUP BY u.id, u.name
wrongAnswers:
  - sql: |
      SELECT u.id, u.name, COUNT(o.id) AS order_count
      FROM users u
      INNER JOIN orders o
        ON o.user_id = u.id
       AND o.status <> 'cancelled'
      GROUP BY u.id, u.name
    reason: INNER JOIN だと注文のない会員が結果から消える
  - sql: |
      SELECT u.id, u.name, COUNT(*) AS order_count
      FROM users u
      LEFT JOIN orders o
        ON o.user_id = u.id
       AND o.status <> 'cancelled'
      GROUP BY u.id, u.name
    reason: COUNT(*) は結合結果の行数を数えるので、注文のない会員が 1 件になる
  - sql: |
      SELECT u.id, u.name, COUNT(o.id) AS order_count
      FROM users u
      LEFT JOIN orders o ON o.user_id = u.id
      WHERE o.status <> 'cancelled'
      GROUP BY u.id, u.name
    reason: WHERE で絞ると、注文のない会員（o.status が NULL の行）が落ちてしまう
hints:
  - 注文のない会員も残したいときは、会員テーブルを主にして `LEFT JOIN` します。
  - キャンセル除外の条件を `WHERE` に書くと、結合で NULL になった行まで消えます。条件を書く場所を考えましょう。
  - 件数は `COUNT(*)` ではなく `COUNT(o.id)` で数えると、NULL の行が 0 件になります。
---

## 解説

ポイントは 2 つです。

1. 注文のない会員を残すために `LEFT JOIN` を使う
2. 件数を `COUNT(o.id)` で数える

```sql
SELECT u.id, u.name, COUNT(o.id) AS order_count
FROM users u
LEFT JOIN orders o
  ON o.user_id = u.id
 AND o.status <> 'cancelled'
GROUP BY u.id, u.name
```

### 条件は ON に書く

`LEFT JOIN` では、右側のテーブルに対する絞り込みを `WHERE` に書くと意味が変わります。注文のない会員は結合後に `o.status` が NULL になり、`NULL <> 'cancelled'` は真にならないため、`WHERE` で行ごと消えてしまいます。これでは「内部結合した」のと同じ結果です。

右側テーブルの条件は `ON` に書けば、「条件に合う注文だけを結合し、なければ NULL で残す」という動きになります。

### COUNT(*) と COUNT(列)

`COUNT(*)` は行数を数えます。注文のない会員も結合後は 1 行あるため、`COUNT(*)` では 1 になってしまいます。`COUNT(o.id)` は NULL でない値だけを数えるので、注文がなければ 0 になります。

### 方言メモ

この問題の SQL は MySQL でもそのまま動きます。
