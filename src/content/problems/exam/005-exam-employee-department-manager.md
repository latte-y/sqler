---
title: 社員と部署・上司の名簿
course: exam
order: 5
difficulty: hard
dataset: company
ordered: true
tags: [データベーススペシャリスト SQL, LEFT JOIN, 自己結合, 複数テーブル結合, データベーススペシャリスト, 試験対策]
statement: |
  〔業務の説明〕
  ある会社では、社員を `employees` テーブルに、部署を `departments` テーブルに記録している。社員は所属部署を `department_id` で、上司を `manager_id`（上司の社員番号）で表す。社長は部署に所属せず、上司もいない。また、未配属の社員がいる場合は `department_id` が NULL になる。総務担当者は、社員名簿として社員・所属部署名・上司名を 1 行にまとめた一覧を作りたい。

  〔問題〕
  すべての社員について、社員名、所属部署名、上司名を出力してください。所属部署がない社員の部署名、上司がいない社員の上司名は NULL のまま出力します。

  - 出力する列は `employee_name`（社員名）、`department_name`（所属部署名）、`manager_name`（上司名）の 3 列（この順）
  - 並び順は `employees.id` の昇順
answers:
  postgres: |
    SELECT
      e.name AS employee_name,
      d.name AS department_name,
      m.name AS manager_name
    FROM employees AS e
    LEFT JOIN departments AS d ON d.id = e.department_id
    LEFT JOIN employees AS m ON m.id = e.manager_id
    ORDER BY e.id
wrongAnswers:
  - sql: |
      SELECT
        e.name AS employee_name,
        d.name AS department_name,
        m.name AS manager_name
      FROM employees AS e
      JOIN departments AS d ON d.id = e.department_id
      LEFT JOIN employees AS m ON m.id = e.manager_id
      ORDER BY e.id
    reason: 部署との結合が INNER JOIN のため、部署に所属しない社員（社長）が結果から消える
  - sql: |
      SELECT
        e.name AS employee_name,
        d.name AS department_name,
        m.name AS manager_name
      FROM employees AS e
      LEFT JOIN departments AS d ON d.id = e.department_id
      JOIN employees AS m ON m.id = e.manager_id
      ORDER BY e.id
    reason: 上司との結合が INNER JOIN のため、上司のいない社員（社長）が結果から消える
  - sql: |
      SELECT
        e.name AS employee_name,
        d.name AS department_name,
        m.name AS manager_name
      FROM employees AS e
      LEFT JOIN departments AS d ON d.id = e.department_id
      LEFT JOIN employees AS m ON m.manager_id = e.id
      ORDER BY e.id
    reason: 結合条件が逆で、上司ではなく部下の名前を取り出している（部下が複数いれば行も増える）
hints:
  - 同じ `employees` テーブルを 2 回使うので、「社員」用と「上司」用に別名（例 `e` と `m`）を付けます。
  - 結合の左側は社員です。部署がない社員、上司がいない社員も残したいので、どちらの結合も `LEFT JOIN` にします。
  - 上司を引く結合条件は「上司の `id` = 社員の `manager_id`」です。
---

## 解説

### 考え方

名簿の基準は「すべての社員」です。そこに、所属部署の名前（`departments`）と上司の名前（同じ `employees`）を、それぞれ横にくっつけます。付随情報がない社員も落としたくないので、どちらも外部結合（`LEFT JOIN`）です。

### 模範解答の説明

```sql
SELECT
  e.name AS employee_name,
  d.name AS department_name,
  m.name AS manager_name
FROM employees AS e
LEFT JOIN departments AS d ON d.id = e.department_id
LEFT JOIN employees AS m ON m.id = e.manager_id
ORDER BY e.id
```

- `employees` を `e`（社員）と `m`（上司）の 2 つの別名で使うのが自己結合です。同じテーブルでも、別名を付ければ別の表のように扱えます。
- 結合条件 `m.id = e.manager_id` は、「社員の上司番号」と「上司の社員番号」を一致させます。
- 社長は `department_id` も `manager_id` も NULL です。NULL は何とも等しくないため、結合相手が見つからず、`d` と `m` の列が NULL になった行として残ります。

### よくある間違い

- **`INNER JOIN` にしてしまう**: 結合相手のない社員（社長）が消えます。2 つの結合のうち 1 つでも `INNER JOIN` にすると消えるので、どちらも `LEFT JOIN` にします。
- **結合条件の左右を取り違える**: `m.manager_id = e.id` と書くと、「社員を上司とする人」を引くことになり、部下の名前が出て、部下の人数分の行にも増えます。「どちらが親で、どちらが子か」を意識します。
- **`WHERE` で絞ってしまう**: たとえば `WHERE d.name = '営業部'` のように外部結合した側を `WHERE` で絞ると、NULL の行が落ちて内部結合と同じ結果になります。

### 試験との関係

複数テーブルの結合や自己結合は、データベーススペシャリスト試験をはじめ、応用情報技術者試験の SQL でもよく使われる分野です。組織図のように、同じ表の中に親子関係を持つデータの扱いが典型です。

JOIN をもっと練習したい人は [JOIN とサブクエリコース](/courses/join/)へ進みましょう。

### 方言メモ

この SQL は MySQL・BigQuery でもそのまま動きます。
