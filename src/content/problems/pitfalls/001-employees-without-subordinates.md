---
title: 部下のいない社員
course: pitfalls
order: 1
difficulty: medium
dataset: company
ordered: true
tags: [NOT IN, "NULL", NOT EXISTS, サブクエリ, つまずき]
statement: |
  部下が 1 人もいない社員（ほかの社員の上司になっていない社員）を取り出してください。

  - 使うテーブル: `employees`
  - 出力する列は `id`（社員ID）、`name`（氏名）の 2 列（この順）
  - 社員ID（`id`）の小さい順に並べる
answers:
  postgres: |
    SELECT e.id, e.name
    FROM employees e
    WHERE NOT EXISTS (
      SELECT 1
      FROM employees s
      WHERE s.manager_id = e.id
    )
    ORDER BY e.id
wrongAnswers:
  - sql: |
      SELECT id, name
      FROM employees
      WHERE id NOT IN (SELECT manager_id FROM employees)
      ORDER BY id
    reason: サブクエリの結果に NULL（社長の `manager_id`）が含まれるため、`NOT IN` の判定がすべて「不明（UNKNOWN）」になり、1 行も返らない。エラーにはならない
  - sql: |
      SELECT e.id, e.name
      FROM employees e
      LEFT JOIN employees m ON e.manager_id = m.id
      WHERE m.id IS NULL
      ORDER BY e.id
    reason: 結合の向きが逆。これは「上司がいない社員」（社長）を探す書き方で、「部下がいない社員」にはならない
hints:
  - '「その社員を `manager_id` に持つ社員が存在しない」と読み替えられます。`NOT EXISTS` の相関サブクエリが使えます。'
  - '`NOT IN` を使う場合は、サブクエリ側に NULL が混ざらないようにする必要があります（`WHERE manager_id IS NOT NULL` など）。'
---

## 解説

### 考え方

「部下がいない」は「自分の ID を `manager_id` に持つ社員が 1 人もいない」ということです。これを素直に書き下すと `NOT EXISTS` になります。

### 模範解答の説明

```sql
SELECT e.id, e.name
FROM employees e
WHERE NOT EXISTS (
  SELECT 1
  FROM employees s
  WHERE s.manager_id = e.id
)
ORDER BY e.id
```

外側の社員 `e` ごとに、`s.manager_id = e.id` となる社員 `s`（部下）がいるかを確かめ、1 人もいなければ残します。サンプルデータでは 11 人が該当します。

### なぜ `NOT IN` だと 0 行になるのか

次の書き方は、一見そのまま意味が通ります。

```sql
SELECT id, name
FROM employees
WHERE id NOT IN (SELECT manager_id FROM employees)
```

しかしエラーにならずに結果が 0 行になります。理由は次のとおりです。

- `employees.manager_id` には、社長（最上位）の NULL が含まれる。
- `id NOT IN (1, 2, ..., NULL)` は `id <> 1 AND id <> 2 AND ... AND id <> NULL` と同じ意味になる。
- `id <> NULL` は TRUE でも FALSE でもなく「不明（UNKNOWN）」になるため、AND 全体が TRUE にならない。結果として、どの社員も `WHERE` を通らない。

サンプルデータでは、本来 11 人いるはずの「部下のいない社員」が 0 行になります。

### 正しい書き方

- `NOT EXISTS` を使う（模範解答）。NULL の影響を受けません。
- `NOT IN` を使うなら、サブクエリで NULL を除く: `WHERE id NOT IN (SELECT manager_id FROM employees WHERE manager_id IS NOT NULL)`

### よくある間違い

- **`NOT IN` のサブクエリに NULL が入りうることを忘れる**: テスト時に NULL がないデータだと動いてしまい、本番データで突然 0 行になることがあります。
- **結合の向きを逆にする**: `employees e LEFT JOIN employees m ON e.manager_id = m.id` で NULL を探すと、「上司がいない社員」になります。

### 方言メモ

NULL を含むサブクエリに対する `NOT IN` の挙動は MySQL でも同じで、`NOT EXISTS` の書き方もそのまま動きます。
