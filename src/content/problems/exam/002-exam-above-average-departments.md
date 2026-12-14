---
title: 全社平均を上回る部署
course: exam
order: 2
difficulty: medium
dataset: company
ordered: true
tags: [応用情報 SQL, HAVING, サブクエリ, AVG, ROUND, 応用情報, 試験対策]
statement: |
  〔業務の説明〕
  ある会社の給与担当者は、給与水準が高い部署を把握したい。比較の基準は、社長を除く全社員の平均給与とする。社長は `employees.manager_id` が NULL の社員であり、部署には所属していない。

  〔問題〕
  部署ごとの平均給与（`salary` の平均）が、社長を除く全社員の平均給与より高い部署を求めてください。

  - 出力する列は `department_name`（部署名）、`avg_salary`（部署の平均給与）の 2 列（この順）
  - 基準の平均給与は、社長以外の全社員（部署が NULL の未配属の社員も含む）の平均とする。部署の平均は、その部署の所属社員だけで求める（所属社員がいない部署は対象外）
  - 「基準より高い」の判定は、丸める前の平均で行う（等しい場合は含めない）
  - `avg_salary` は小数第 1 位を四捨五入して整数にする（`ROUND(..., 0)`）
  - 並び順は `departments.id` の昇順
answers:
  postgres: |
    SELECT
      d.name AS department_name,
      ROUND(AVG(e.salary), 0) AS avg_salary
    FROM employees AS e
    JOIN departments AS d ON d.id = e.department_id
    GROUP BY d.id, d.name
    HAVING AVG(e.salary) > (
      SELECT AVG(salary)
      FROM employees
      WHERE manager_id IS NOT NULL
    )
    ORDER BY d.id
wrongAnswers:
  - sql: |
      SELECT
        d.name AS department_name,
        ROUND(AVG(e.salary), 0) AS avg_salary
      FROM employees AS e
      JOIN departments AS d ON d.id = e.department_id
      GROUP BY d.id, d.name
      HAVING AVG(e.salary) > (
        SELECT AVG(salary)
        FROM employees
      )
      ORDER BY d.id
    reason: 基準に社長（高給）を含めた全員の平均を使っており、問題文の基準（社長を除く）と異なる
  - sql: |
      SELECT
        d.name AS department_name,
        AVG(e.salary) AS avg_salary
      FROM employees AS e
      JOIN departments AS d ON d.id = e.department_id
      GROUP BY d.id, d.name
      HAVING AVG(e.salary) > (
        SELECT AVG(salary)
        FROM employees
        WHERE manager_id IS NOT NULL
      )
      ORDER BY d.id
    reason: 指定された四捨五入（ROUND）をしておらず、小数が残っている
  - sql: |
      SELECT
        d.name AS department_name,
        ROUND(AVG(e.salary), 0) AS avg_salary
      FROM employees AS e
      JOIN departments AS d ON d.id = e.department_id
      WHERE e.salary > (
        SELECT AVG(salary)
        FROM employees
        WHERE manager_id IS NOT NULL
      )
      GROUP BY d.id, d.name
      ORDER BY d.id
    reason: WHERE は集計前の個々の社員に対する条件であり、部署の平均給与での絞り込みになっていない
hints:
  - 集計した結果（部署ごとの平均）に対する条件は、`WHERE` ではなく `HAVING` に書きます。
  - 比較の基準になる「社長を除く全社員の平均給与」は、サブクエリ（`SELECT AVG(salary) FROM ...`）で求めて `HAVING` の中に書けます。
  - 社長を除くには `manager_id IS NOT NULL` を使います。NULL の判定に `=` は使えません。
---

## 解説

### 考え方

2 つの平均を比べる問題です。

1. 比較の基準 : 社長を除く全社員の平均給与（1 つの値）
2. 部署ごとの平均給与（部署の数だけある値）

1 つ目をサブクエリで求め、2 つ目を `GROUP BY` で求めて、`HAVING` で比較します。

### 模範解答の説明

```sql
SELECT
  d.name AS department_name,
  ROUND(AVG(e.salary), 0) AS avg_salary
FROM employees AS e
JOIN departments AS d ON d.id = e.department_id
GROUP BY d.id, d.name
HAVING AVG(e.salary) > (
  SELECT AVG(salary)
  FROM employees
  WHERE manager_id IS NOT NULL
)
ORDER BY d.id
```

- `HAVING` は `GROUP BY` で作ったグループに対する条件です。`AVG(e.salary)` のような集計関数は `WHERE` には書けず、`HAVING` に書きます。
- `HAVING` の中のサブクエリは、結果が 1 行 1 列（スカラ値）になるので、`>` でそのまま比較できます。
- 丸めは表示用の列（`SELECT` 側）だけに行い、比較には丸める前の `AVG(e.salary)` を使っています。

### よくある間違い

- **`WHERE` に集計条件を書く**: `WHERE` は行ごとの絞り込みで、グループの平均は使えません。例のように別の意味の絞り込みになるか、エラーになります。
- **基準の範囲を間違える**: 「全社員の平均」を機械的に `SELECT AVG(salary) FROM employees` とすると、社長の高い給与が含まれて基準が上がります。問題文の「誰を含めるか」を丁寧に読みます。
- **NULL の比較**: 社長を `manager_id = NULL` で探すことはできません。`IS NULL` / `IS NOT NULL` を使います。

### 試験との関係

「`GROUP BY` / `HAVING` とサブクエリの組み合わせ」は、基本情報技術者試験から応用情報技術者試験にかけて、SQL の問題で定番となる型です。データベーススペシャリスト試験でも、これを土台にした複雑な副問合せが出されます。

サブクエリをもっと練習したい人は [JOIN とサブクエリコース](/courses/join/)へ、`GROUP BY` や `HAVING` の基礎は [基礎コース](/courses/basics/)へ進みましょう。

### 方言メモ

この SQL は MySQL でもそのまま動きます。PostgreSQL では `ROUND(数値, 桁数)` に `numeric` 型が必要で、`AVG` の結果は `numeric` なのでそのまま使えます。
