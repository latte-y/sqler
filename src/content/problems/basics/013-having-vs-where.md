---
title: 常連会員の抽出
course: basics
order: 13
difficulty: medium
dataset: ec
ordered: true
tags: [HAVING, GROUP BY, WHERE, COUNT]
statement: |
  `orders` テーブルについて、キャンセルされていない注文（`status` が `cancelled` 以外）の件数が 3 件以上の会員を求めてください。

  - 出力する列は `user_id`、`order_count`（キャンセルを除いた注文件数）の 2 列（この順）
  - 件数の多い順に並べる。件数が同じ場合は `user_id` の小さい順にする
answers:
  postgres: |
    SELECT user_id, COUNT(*) AS order_count
    FROM orders
    WHERE status <> 'cancelled'
    GROUP BY user_id
    HAVING COUNT(*) >= 3
    ORDER BY order_count DESC, user_id
wrongAnswers:
  - sql: |
      SELECT user_id, COUNT(*) AS order_count
      FROM orders
      WHERE status <> 'cancelled' AND COUNT(*) >= 3
      GROUP BY user_id
      ORDER BY order_count DESC, user_id
    reason: '`WHERE` の段階ではまだ集計されていないため、集約関数は使えずエラーになる（集計後の条件は `HAVING`）'
  - sql: |
      SELECT user_id, COUNT(*) AS order_count
      FROM orders
      GROUP BY user_id
      HAVING COUNT(*) >= 3
      ORDER BY order_count DESC, user_id
    reason: キャンセルされた注文も数えており、件数や該当する会員が変わる（行の絞り込みは集計前に `WHERE` で行う）
hints:
  - 集計する前の行の絞り込みは `WHERE`、集計した後の結果の絞り込みは `HAVING` です。
  - 評価順は `FROM` → `WHERE` → `GROUP BY` → `HAVING` → `SELECT` → `ORDER BY` です。
---

## 解説

### 考え方

この問題には 2 種類の条件があります。

1. 「キャンセルでない注文だけを数える」→ **集計前**の行の条件
2. 「件数が 3 件以上」→ **集計後**のグループの条件

前者は `WHERE`、後者は `HAVING` に書きます。

### 模範解答の説明

```sql
SELECT user_id, COUNT(*) AS order_count
FROM orders
WHERE status <> 'cancelled'
GROUP BY user_id
HAVING COUNT(*) >= 3
ORDER BY order_count DESC, user_id
```

`WHERE` で不要な行を除いてから `GROUP BY` で集計し、`HAVING` でグループを絞っています。

### よくある間違い

- `WHERE COUNT(*) >= 3` と書く。`WHERE` の時点では集計が終わっていないので、集約関数は使えません。
- キャンセルの除外を忘れる。`HAVING` だけで条件を書くと、キャンセル分も件数に含まれてしまいます。`HAVING` で `status` を使うことはできず（`GROUP BY` にない列のため）、行の条件は `WHERE` に書くのが基本です。

### 方言メモ

この問題の SQL は MySQL でもそのまま動きます。MySQL は `HAVING` で `SELECT` の別名を使える（`HAVING order_count >= 3`）ことがありますが、PostgreSQL では使えません。
