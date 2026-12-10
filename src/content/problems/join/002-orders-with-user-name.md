---
title: 注文と会員名の一覧
course: join
order: 2
difficulty: easy
dataset: ec
ordered: true
tags: [INNER JOIN]
statement: |
  `orders` テーブルのすべての注文について、注文した会員の氏名を付けて取り出してください。

  - 出力する列は `id`（注文ID）、`name`（会員の氏名）、`ordered_at`（注文日）、`status`（注文状態）の 4 列（この順）
  - 並び順は注文日の新しい順。注文日が同じ場合は注文ID（`id`）の小さい順にする
answers:
  postgres: |
    SELECT o.id, u.name, o.ordered_at, o.status
    FROM orders o
    INNER JOIN users u ON u.id = o.user_id
    ORDER BY o.ordered_at DESC, o.id ASC
wrongAnswers:
  - sql: |
      SELECT o.id, u.name, o.ordered_at, o.status
      FROM orders o
      INNER JOIN users u ON u.id = o.id
      ORDER BY o.ordered_at DESC, o.id ASC
    reason: 結合条件が `u.id = o.id` になっており、注文IDと会員IDを突き合わせてしまっている（正しくは `o.user_id`）
  - sql: |
      SELECT o.id, u.name, o.ordered_at, o.status
      FROM orders o, users u
      ORDER BY o.ordered_at DESC, o.id ASC
    reason: 結合条件がないため、すべての注文とすべての会員の組み合わせ（直積）になっている
  - sql: |
      SELECT o.id, u.name, o.ordered_at, o.status
      FROM orders o
      INNER JOIN users u ON u.id = o.user_id
      ORDER BY o.ordered_at DESC
    reason: 注文日が同じ行の順序が決まらない。第 2 キーに `o.id` が必要
hints:
  - 注文テーブルの `user_id` は、会員テーブルの `id` を指しています。
  - '`FROM orders o INNER JOIN users u ON ...` のように、結合条件を `ON` に書きます。'
---

## 解説

### 考え方

注文の情報は `orders`、会員の氏名は `users` にあります。2 つのテーブルを「注文の `user_id` = 会員の `id`」という関係で結び付ければ、1 行に両方の情報を並べられます。

### 模範解答の説明

```sql
SELECT o.id, u.name, o.ordered_at, o.status
FROM orders o
INNER JOIN users u ON u.id = o.user_id
ORDER BY o.ordered_at DESC, o.id ASC
```

- `INNER JOIN` は、両方のテーブルで `ON` の条件に合う行だけを結果に残します。
- `orders o` のようにテーブルに別名を付けると、`o.id` と `u.id` のように同名の列を区別できます。複数のテーブルを結合するときは、列名の前に別名を付ける習慣をつけましょう。
- `orders.user_id` は外部キーなので、すべての注文に対応する会員が必ず存在します。そのため `INNER JOIN` でも注文は 1 件も欠けません。

### よくある間違い

- **結合条件を間違える**: `u.id = o.id` のように、意味の違う列同士を結び付けると、無関係な会員の氏名が付いてしまいます。外部キーの列（`user_id`）を使います。
- **結合条件を書き忘れる**: `FROM orders o, users u` と書いて `WHERE` で結合しないと、すべての組み合わせ（直積）になります。
- **並び順が決まっていない**: `ORDER BY ordered_at DESC` だけでは、同じ日の注文の順序が保証されません。`id` を第 2 キーにします。

### 方言メモ

この問題の SQL は MySQL でもそのまま動きます。
