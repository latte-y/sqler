---
title: 発送済み注文のある会員
course: join
order: 6
difficulty: medium
dataset: ec
ordered: true
tags: [EXISTS, 相関サブクエリ]
statement: |
  発送済み（`status` が `shipped`）の注文を 1 件以上持つ会員を取り出してください。`EXISTS` を使って解いてみましょう。

  - 使うテーブル: `users`、`orders`
  - 出力する列は `id`（会員ID）、`name`（氏名）の 2 列（この順）
  - 会員ID（`id`）の小さい順に並べる
  - 同じ会員が複数回出てはいけません
answers:
  postgres: |
    SELECT u.id, u.name
    FROM users u
    WHERE EXISTS (
      SELECT 1
      FROM orders o
      WHERE o.user_id = u.id
        AND o.status = 'shipped'
    )
    ORDER BY u.id
wrongAnswers:
  - sql: |
      SELECT u.id, u.name
      FROM users u
      INNER JOIN orders o ON o.user_id = u.id
      WHERE o.status = 'shipped'
      ORDER BY u.id
    reason: 結合すると発送済み注文の件数分だけ会員の行が重複する。`DISTINCT` か `EXISTS` が必要
  - sql: |
      SELECT u.id, u.name
      FROM users u
      WHERE EXISTS (
        SELECT 1
        FROM orders o
        WHERE o.status = 'shipped'
      )
      ORDER BY u.id
    reason: サブクエリに会員との結び付け（`o.user_id = u.id`）がないため、発送済みの注文が 1 件でもあれば全会員が返ってしまう
hints:
  - 会員 1 人ごとに「その会員の発送済み注文が存在するか」を確かめます。
  - '`EXISTS` のサブクエリの中に `o.user_id = u.id` と `o.status = ''shipped''` の両方を書きます。'
---

## 解説

### 考え方

「条件に合う関連行が 1 件でもある会員」を探す問題です。結合で解くと注文の件数分だけ行が増えてしまうので、**存在するかどうか**だけを確かめる `EXISTS` が向いています。

### 模範解答の説明

```sql
SELECT u.id, u.name
FROM users u
WHERE EXISTS (
  SELECT 1
  FROM orders o
  WHERE o.user_id = u.id
    AND o.status = 'shipped'
)
ORDER BY u.id
```

- 外側の会員 1 件ごとにサブクエリが評価され、1 行でも見つかれば `EXISTS` は真になります。
- 見つかった時点で判定が終わるので、件数を数える必要はありません。結果の行は会員の行のままで、重複も起きません。

### よくある間違い

- **`JOIN` で書いて重複する**: 発送済みの注文が複数ある会員は、その件数分だけ行が出ます。`SELECT DISTINCT` を付ければ重複は消せますが、「存在するか」を問う問題には `EXISTS` が素直です。
- **相関条件を忘れる**: `o.user_id = u.id` がないと、サブクエリは会員と無関係に評価され、結果が全員または 0 人になります。

### 方言メモ

この問題の SQL は MySQL でもそのまま動きます。
