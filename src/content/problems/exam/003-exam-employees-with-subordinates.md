---
title: 部下を持つ社員の一覧
course: exam
order: 3
difficulty: medium
dataset: company
ordered: true
tags: [基本情報 SQL, EXISTS, 相関サブクエリ, 自己結合, 基本情報, 試験対策]
statement: |
  〔業務の説明〕
  ある会社では、社員の情報を `employees` テーブルに記録している。各社員の上司は `manager_id`（上司の社員番号。社長のみ NULL）で表す。人事担当者は、部下を 1 人以上持つ社員（管理職）の一覧を作りたい。

  〔問題〕
  `employees` テーブルから、自分を上司（`manager_id`）とする社員が 1 人以上いる社員を取り出してください。部下が何人いても、その社員は 1 行だけ出力します。

  - 出力する列は `id`、`name` の 2 列（この順）
  - 並び順は `id` の昇順
answers:
  postgres: |
    SELECT m.id, m.name
    FROM employees AS m
    WHERE EXISTS (
      SELECT 1
      FROM employees AS e
      WHERE e.manager_id = m.id
    )
    ORDER BY m.id
wrongAnswers:
  - sql: |
      SELECT m.id, m.name
      FROM employees AS m
      JOIN employees AS e ON e.manager_id = m.id
      ORDER BY m.id
    reason: 自己結合の結果を重複排除していないため、部下が複数いる社員が部下の人数分だけ出力される
  - sql: |
      SELECT id, name
      FROM employees
      WHERE manager_id IS NOT NULL
      ORDER BY id
    reason: 「上司を持つ社員」を求めており、条件が逆（部下を持つ社員ではない）
  - sql: |
      SELECT id, name
      FROM employees
      WHERE id NOT IN (
        SELECT manager_id
        FROM employees
      )
      ORDER BY id
    reason: 「部下を持たない社員」を求めるつもりの NOT IN であり、しかも社長の manager_id が NULL のため結果が空になる
hints:
  - 「条件に合う行が存在するか」を調べるのは `EXISTS` です。サブクエリの中で外側の行を参照する（相関サブクエリ）形にします。
  - 自己結合で書くなら、同じテーブルに 2 つの別名を付けます。ただし部下が複数いる社員の重複に注意が必要です。
---

## 解説

### 考え方

ある社員 `m` が管理職であるとは、「`manager_id` が `m.id` である社員がテーブル内に存在する」ことです。この「存在する」を直接書けるのが `EXISTS` です。

### 模範解答の説明

```sql
SELECT m.id, m.name
FROM employees AS m
WHERE EXISTS (
  SELECT 1
  FROM employees AS e
  WHERE e.manager_id = m.id
)
ORDER BY m.id
```

- 外側の `m` の 1 行ごとに、サブクエリが「`m` を上司とする `e` が 1 行でもあるか」を調べます（相関サブクエリ）。
- `EXISTS` は 1 行でも見つかれば真になります。サブクエリの `SELECT 1` の中身は何でも構いません。
- 部下が何人いても、外側の行は 1 行ずつしか評価されないので、重複は起きません。

### 自己結合で書く場合

同じ内容は自己結合と `DISTINCT` でも書けます。

```sql
SELECT DISTINCT m.id, m.name
FROM employees AS m
JOIN employees AS e ON e.manager_id = m.id
ORDER BY m.id
```

`DISTINCT` を付け忘れると、部下の人数分だけ同じ社員が出力されます。

### よくある間違い

- **自己結合の重複**: 上の `DISTINCT` の付け忘れです。
- **方向の取り違え**: `manager_id IS NOT NULL` は「上司がいる社員」、つまり社長以外の全員です。部下を持つ社員とは別物です。
- **`NOT IN` と NULL**: `NOT IN (サブクエリ)` の中に NULL が 1 つでもあると、結果は常に空になります。このテーブルは社長の `manager_id` が NULL なので典型的な落とし穴です。「部下を持たない社員」を求めるときは `NOT EXISTS` を使うと安全です。

### 試験との関係

自己結合や `EXISTS`（相関サブクエリ）は、応用情報技術者試験やデータベーススペシャリスト試験の SQL で、組織・部品表などの階層構造を扱う題材として問われやすい内容です。

JOIN をもっと練習したい人は [JOIN とサブクエリコース](/courses/join/)へ進みましょう。

### 方言メモ

この SQL は MySQL・BigQuery でもそのまま動きます。
