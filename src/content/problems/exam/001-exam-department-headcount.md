---
title: 部署ごとの社員数
course: exam
order: 1
difficulty: easy
dataset: company
ordered: true
tags: [基本情報 SQL, LEFT JOIN, GROUP BY, COUNT, 基本情報, 試験対策]
statement: |
  〔業務の説明〕
  ある会社では、部署の情報を `departments` テーブルに、社員の情報を `employees` テーブルに記録している。社員の所属部署は `employees.department_id` で表す。人事担当者は、部署ごとの人数一覧を作りたい。

  〔問題〕
  `departments` と `employees` から、すべての部署について所属社員の人数を求めてください。所属社員が 1 人もいない部署も、人数を 0 として出力します。

  - 出力する列は `department_name`（部署名）、`employee_count`（人数）の 2 列（この順）
  - 並び順は `departments.id` の昇順
answers:
  postgres: |
    SELECT
      d.name AS department_name,
      COUNT(e.id) AS employee_count
    FROM departments AS d
    LEFT JOIN employees AS e ON e.department_id = d.id
    GROUP BY d.id, d.name
    ORDER BY d.id
wrongAnswers:
  - sql: |
      SELECT
        d.name AS department_name,
        COUNT(*) AS employee_count
      FROM departments AS d
      LEFT JOIN employees AS e ON e.department_id = d.id
      GROUP BY d.id, d.name
      ORDER BY d.id
    reason: COUNT(*) は結合結果の行数を数えるため、社員のいない部署が 0 人ではなく 1 人になる
  - sql: |
      SELECT
        d.name AS department_name,
        COUNT(e.id) AS employee_count
      FROM departments AS d
      INNER JOIN employees AS e ON e.department_id = d.id
      GROUP BY d.id, d.name
      ORDER BY d.id
    reason: INNER JOIN では社員のいない部署の行が消え、0 人の部署が出力されない
hints:
  - 「社員がいない部署も出す」には、部署テーブルを左側にした `LEFT JOIN` を使います。
  - 人数を数える列は、結合された側（`employees`）の列を指定します。`COUNT(*)` と `COUNT(列)` の違いに注意しましょう。
---

## 解説

### 考え方

部署の一覧を基準にして、そこに社員をくっつけて数えます。「すべての部署」を出すには、基準側（`departments`）を必ず残す外部結合（`LEFT JOIN`）が必要です。

### 模範解答の説明

```sql
SELECT
  d.name AS department_name,
  COUNT(e.id) AS employee_count
FROM departments AS d
LEFT JOIN employees AS e ON e.department_id = d.id
GROUP BY d.id, d.name
ORDER BY d.id
```

- `LEFT JOIN` は、左側（`departments`）の行をすべて残します。社員が 1 人もいない部署は、`e` 側の列がすべて NULL になった 1 行として残ります。
- `COUNT(e.id)` は **NULL でない値だけ**を数えるので、社員のいない部署では 0 になります。

### よくある間違い

- **`COUNT(*)` を使う**: 行数を数えるため、社員のいない部署も「NULL だけの 1 行」が数えられて 1 になってしまいます。外部結合と組み合わせるときは、結合された側の列を `COUNT` するのが定石です。
- **`INNER JOIN` を使う**: 条件に合う行しか残らないため、社員のいない部署が結果から消えます。
- 所属のない社員（`department_id` が NULL）は、どの部署にも属さないのでこの集計には現れません。

### 試験との関係

「外部結合と集計の組み合わせ」は、基本情報技術者試験のデータベース分野（SQL）で題材になりやすいテーマです。「0 件のものを落とさない」という考え方は、応用情報技術者試験などでも前提になります。

JOIN をもっと練習したい人は [JOIN とサブクエリコース](/courses/join/)へ、集計の基礎を固めたい人は [基礎コース](/courses/basics/)へ進みましょう。

### 方言メモ

この SQL は MySQL・BigQuery でもそのまま動きます。
