---
title: 社員と上司の名前
course: join
order: 12
difficulty: medium
dataset: company
ordered: true
tags: [自己結合, LEFT JOIN]
statement: |
  `employees` テーブルのすべての社員について、社員の氏名と、その上司の氏名を並べて取り出してください。上司がいない社員（社長）も結果に含め、その場合の上司の氏名は NULL にします。

  - 出力する列は `id`（社員ID）、`name`（社員の氏名）、`manager_name`（上司の氏名）の 3 列（この順）
  - 社員ID（`id`）の小さい順に並べる
answers:
  postgres: |
    SELECT e.id, e.name, m.name AS manager_name
    FROM employees e
    LEFT JOIN employees m ON m.id = e.manager_id
    ORDER BY e.id
wrongAnswers:
  - sql: |
      SELECT e.id, e.name, m.name AS manager_name
      FROM employees e
      INNER JOIN employees m ON m.id = e.manager_id
      ORDER BY e.id
    reason: INNER JOIN だと上司のいない社員（社長）が結果から消える
  - sql: |
      SELECT e.id, e.name, m.name AS manager_name
      FROM employees e
      LEFT JOIN employees m ON m.manager_id = e.id
      ORDER BY e.id, m.id
    reason: 結合条件の向きが逆で、「部下の名前」が並んでしまう。部下が複数いると行も増える
hints:
  - 同じ `employees` テーブルを 2 回使います。社員役（`e`）と上司役（`m`）で別名を付けます。
  - 社員の `manager_id` と、上司の `id` を結び付けます。上司がいない社員も残すために `LEFT JOIN` にします。
---

## 解説

### 考え方

`employees.manager_id` は、同じ `employees` テーブルの別の行（上司）の `id` を指しています。社員と上司の情報を同じ行に並べるには、同じテーブルを 2 回結合します（自己結合）。

### 模範解答の説明

```sql
SELECT e.id, e.name, m.name AS manager_name
FROM employees e
LEFT JOIN employees m ON m.id = e.manager_id
ORDER BY e.id
```

- `e` が社員、`m` が上司の役です。「上司の `id` = 社員の `manager_id`」で結び付けます。
- 社長は `manager_id` が NULL なので、`INNER JOIN` では結果から消えます。`LEFT JOIN` にすれば、社長の行が `manager_name = NULL` で残ります。

### よくある間違い

- **`INNER JOIN` にする**: 最上位の人が落ちます。「すべての社員」を出す問題では `LEFT JOIN` です。
- **結合の向きを逆にする**: `m.manager_id = e.id` では、`m` が部下になってしまいます。矢印（`manager_id`）の出ている側が部下、指している側が上司です。

### 方言メモ

この問題の SQL は MySQL でもそのまま動きます。
