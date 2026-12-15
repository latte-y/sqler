---
title: 注文ゼロの会員
course: join
order: 4
difficulty: easy
dataset: ec
ordered: true
tags: [LEFT JOIN, IS NULL]
statement: |
  一度も注文をしていない会員を取り出してください。注文の状態（キャンセルを含む）は問いません。`LEFT JOIN` を使って解いてみましょう。

  - 使うテーブル: `users`、`orders`
  - 出力する列は `id`（会員ID）、`name`（氏名）の 2 列（この順）
  - 会員ID（`id`）の小さい順に並べる
answers:
  postgres: |
    SELECT u.id, u.name
    FROM users u
    LEFT JOIN orders o ON o.user_id = u.id
    WHERE o.id IS NULL
    ORDER BY u.id
wrongAnswers:
  - sql: |
      SELECT u.id, u.name
      FROM users u
      LEFT JOIN orders o ON o.user_id = u.id
      WHERE o.id IS NOT NULL
      ORDER BY u.id
    reason: '`IS NOT NULL` だと「注文した会員」になり、条件が逆'
  - sql: |
      SELECT u.id, u.name
      FROM users u
      LEFT JOIN orders o ON o.user_id = u.id
      WHERE o.id = NULL
      ORDER BY u.id
    reason: NULL との比較に `=` を使っている。`= NULL` は常に不明（UNKNOWN）になり 1 行も返らない。`IS NULL` を使う
  - sql: |
      SELECT u.id, u.name
      FROM users u
      LEFT JOIN orders o
        ON o.user_id = u.id
       AND o.status <> 'cancelled'
      WHERE o.id IS NULL
      ORDER BY u.id
    reason: キャンセル以外の注文だけを結合しているため、キャンセル注文しかない会員まで「注文していない」ことになってしまう
hints:
  - 会員テーブルを主（`FROM` 側）にして、`LEFT JOIN` で注文を結び付けます。注文がない会員は、注文側の列がすべて NULL になります。
  - 結合後に、注文側の列（主キーの `o.id` など）が NULL の行だけを `WHERE` で残します。
---

## 解説

### 考え方

`LEFT JOIN` は、左側（`FROM` 側）のテーブルの行をすべて残し、右側に対応する行がなければ右側の列を NULL にします。つまり「結合した結果、右側の主キーが NULL の行」は「対応する注文が 1 件もない会員」を表します。

### 模範解答の説明

```sql
SELECT u.id, u.name
FROM users u
LEFT JOIN orders o ON o.user_id = u.id
WHERE o.id IS NULL
ORDER BY u.id
```

`WHERE` では、右側テーブルで**必ず値が入っている列**（主キーなど）を NULL 判定します。そうでない列（たとえば NULL を許す列）を使うと、元々 NULL の行と見分けがつきません。

### よくある間違い

- **`= NULL` と書く**: NULL との比較は `IS NULL` / `IS NOT NULL` を使います。`= NULL` はエラーにならず、ただ 1 行も返りません。
- 条件が逆になる: `IS NULL` は「ない」、`IS NOT NULL` は「ある」です。
- **`ON` に余計な条件を足す**: 「キャンセル以外」などの条件を `ON` に入れると、「条件に合う注文が 1 件もない会員」を探すことになります。この問題は注文の状態を問わないので、条件は不要です。

### 方言メモ

この問題の SQL は MySQL でもそのまま動きます。同じ目的は `NOT EXISTS`（次の問題で扱います）でも書けます。
