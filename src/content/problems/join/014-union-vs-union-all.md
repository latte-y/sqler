---
title: 東京在住または注文経験者
course: join
order: 14
difficulty: medium
dataset: ec
ordered: true
tags: [UNION, UNION ALL]
statement: |
  次のいずれかに当てはまる会員を、重複なく一覧にしてください。両方に当てはまる会員は 1 回だけ出力します。`UNION` を使って解いてみましょう。

  - 都道府県（`prefecture`）が `東京都` である
  - 注文（`orders`）を 1 件以上している（注文の状態は問わない）

  出力する列は `id`（会員ID）、`name`（氏名）の 2 列（この順）。会員ID（`id`）の小さい順に並べる。
answers:
  postgres: |
    SELECT id, name
    FROM users
    WHERE prefecture = '東京都'
    UNION
    SELECT u.id, u.name
    FROM users u
    INNER JOIN orders o ON o.user_id = u.id
    ORDER BY id
wrongAnswers:
  - sql: |
      SELECT id, name
      FROM users
      WHERE prefecture = '東京都'
      UNION ALL
      SELECT u.id, u.name
      FROM users u
      INNER JOIN orders o ON o.user_id = u.id
      ORDER BY id
    reason: '`UNION ALL` は重複を除かない。両方に当てはまる会員や、複数回注文した会員が何度も出てしまう'
  - sql: |
      SELECT id, name
      FROM users
      WHERE prefecture = '東京都'
      INTERSECT
      SELECT u.id, u.name
      FROM users u
      INNER JOIN orders o ON o.user_id = u.id
      ORDER BY id
    reason: '`INTERSECT`（共通部分）にしてしまい、「どちらにも当てはまる会員」だけになっている。「いずれか」は和集合（`UNION`）'
hints:
  - 「東京都の会員」と「注文したことがある会員」を別々の SELECT で作り、結果を縦に結合します。
  - '`UNION` は結果の重複を取り除きます。`UNION ALL` は取り除きません。'
---

## 解説

### 考え方

条件の違う 2 つの結果を、縦に（行として）つなげたいときに `UNION` を使います。2 つの SELECT は、列の数と型が対応している必要があります。

### 模範解答の説明

```sql
SELECT id, name
FROM users
WHERE prefecture = '東京都'
UNION
SELECT u.id, u.name
FROM users u
INNER JOIN orders o ON o.user_id = u.id
ORDER BY id
```

- `UNION` は 2 つの結果を連結したあと、**完全に同じ行を 1 つにまとめます**。東京都在住で注文もある会員は 1 行になります。注文を複数回した会員も、2 つ目の SELECT の中で同じ `(id, name)` が並ぶだけなので 1 行になります。
- `ORDER BY` は最後の SELECT の後ろに 1 回だけ書き、全体の並び順を指定します。

### UNION と UNION ALL の違い

| | 重複行 | 速度 |
|---|---|---|
| `UNION` | 取り除く | 重複を判定する分、やや遅い |
| `UNION ALL` | そのまま残す | 速い |

重複が起きない（または重複が必要な）ことがわかっているなら `UNION ALL` を使うと無駄がありません。この問題のように「重複なく」と求められる場合は `UNION` です。

### よくある間違い

- **`UNION ALL` を使う**: 重複を除きたいのに残ってしまいます。
- **「いずれか」と「どちらも」を取り違える**: 「または」は `UNION`、「かつ」は `INTERSECT`（共通部分）です。
- 同じ結果は `WHERE prefecture = '東京都' OR EXISTS (...)` でも書けます。

### 方言メモ

`UNION` / `UNION ALL` は MySQL でも同じです。`INTERSECT` は MySQL 8.0.31 以降で使えます。
