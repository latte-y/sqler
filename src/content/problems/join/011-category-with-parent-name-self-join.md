---
title: カテゴリと親カテゴリ名
course: join
order: 11
difficulty: medium
dataset: ec
ordered: true
tags: [自己結合, LEFT JOIN]
statement: |
  `categories` テーブルのすべてのカテゴリについて、カテゴリ名と、その親カテゴリの名前を並べて取り出してください。親カテゴリを持たない最上位のカテゴリも結果に含め、その場合の親カテゴリ名は NULL にします。

  - 出力する列は `id`（カテゴリID）、`name`（カテゴリ名）、`parent_name`（親カテゴリ名）の 3 列（この順）
  - カテゴリID（`id`）の小さい順に並べる
answers:
  postgres: |
    SELECT c.id, c.name, p.name AS parent_name
    FROM categories c
    LEFT JOIN categories p ON p.id = c.parent_id
    ORDER BY c.id
wrongAnswers:
  - sql: |
      SELECT c.id, c.name, p.name AS parent_name
      FROM categories c
      INNER JOIN categories p ON p.id = c.parent_id
      ORDER BY c.id
    reason: INNER JOIN だと親を持たない最上位カテゴリ（parent_id が NULL）が結果から消える
  - sql: |
      SELECT c.id, c.name, p.name AS parent_name
      FROM categories c
      LEFT JOIN categories p ON p.parent_id = c.id
      ORDER BY c.id, p.id
    reason: 結合条件の向きが逆で、「子カテゴリの名前」が並んでしまう（親カテゴリ名ではない）。しかも子が複数あると行が増える
hints:
  - 同じテーブルを 2 回使います。1 つは「子」、もう 1 つは「親」の役で、別名を付けて区別します。
  - 子の `parent_id` と、親の `id` を結び付けます。親がない行も残すために `LEFT JOIN` にします。
---

## 解説

### 考え方

`categories.parent_id` は、同じテーブルの別の行（親カテゴリ）の `id` を指しています。このように**同じテーブル同士を結合**することを自己結合と呼びます。同じテーブルを 2 回使うので、「子」役と「親」役に別々の別名を付けます。

### 模範解答の説明

```sql
SELECT c.id, c.name, p.name AS parent_name
FROM categories c
LEFT JOIN categories p ON p.id = c.parent_id
ORDER BY c.id
```

- `c` が子（結果の主役）、`p` が親です。結合条件は「親の `id` = 子の `parent_id`」です。
- 最上位カテゴリは `parent_id` が NULL なので、結合しても対応する親が見つかりません。`LEFT JOIN` なら左側（子）の行が残り、`p.name` は NULL になります。

### よくある間違い

- **`INNER JOIN` にする**: 親がない行が消えます。「すべてのカテゴリ」を出すには `LEFT JOIN` です。
- **結合の向きを逆にする**: `p.parent_id = c.id` と書くと、`p` が子、`c` が親の関係になり、列の意味が入れ替わります。どちらが親か、必ず `parent_id` の側（子）から考えましょう。

### 方言メモ

この問題の SQL は MySQL でもそのまま動きます。
