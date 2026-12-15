---
title: 部署平均との給与差
course: window
order: 6
difficulty: easy
dataset: company
ordered: true
tags: [ウィンドウ関数, AVG, PARTITION BY, ROUND]
statement: |
  部署に所属している社員について、その社員が所属する部署の平均給与と、自分の給与との差を求めてください。

  - 使うテーブル: `employees`
  - 対象は部署に所属している社員のみ（`department_id` が NULL の社員は出力しない）
  - 出力する列は `name`、`department_id`、`salary`、`dept_avg_salary`（部署の平均給与）、`salary_diff`（`salary - dept_avg_salary`）の 5 列（この順）
  - `dept_avg_salary` は部署内の全社員（本人を含む）の `salary` の平均を、小数第 1 位で四捨五入した整数にする
  - `salary_diff` は、丸めたあとの `dept_avg_salary` を使って求める（平均より低い給与なら負の値）
  - 並び順は `department_id` の昇順、`id` の昇順
answers:
  postgres: |
    SELECT
      name,
      department_id,
      salary,
      ROUND(AVG(salary) OVER (PARTITION BY department_id)) AS dept_avg_salary,
      salary - ROUND(AVG(salary) OVER (PARTITION BY department_id)) AS salary_diff
    FROM employees
    WHERE department_id IS NOT NULL
    ORDER BY department_id, id
wrongAnswers:
  - sql: |
      SELECT
        name,
        department_id,
        salary,
        ROUND(AVG(salary) OVER ()) AS dept_avg_salary,
        salary - ROUND(AVG(salary) OVER ()) AS salary_diff
      FROM employees
      WHERE department_id IS NOT NULL
      ORDER BY department_id, id
    reason: PARTITION BY がなく、部署ごとではなく全社員の平均になっている
  - sql: |
      SELECT
        name,
        department_id,
        salary,
        ROUND(AVG(salary) OVER (PARTITION BY department_id)) AS dept_avg_salary,
        salary - ROUND(AVG(salary) OVER (PARTITION BY department_id)) AS salary_diff
      FROM employees
      ORDER BY department_id, id
    reason: 部署に所属していない社員（department_id が NULL）も出力している。NULL どうしは同じグループになり、社長が 1 人だけの「部署」の平均が使われてしまう
  - sql: |
      SELECT
        name,
        department_id,
        salary,
        ROUND(AVG(salary) OVER (PARTITION BY department_id)) AS dept_avg_salary,
        salary - AVG(salary) OVER (PARTITION BY department_id) AS salary_diff
      FROM employees
      WHERE department_id IS NOT NULL
      ORDER BY department_id, id
    reason: 差を丸める前の平均から計算しており、小数が残って期待する値と一致しない
hints:
  - 「部署ごとの平均を、行を減らさずに各行へ付ける」には `AVG(...) OVER (PARTITION BY ...)` を使います。
  - 差は、同じウィンドウ関数の式を 2 回書いてもかまいません。`ROUND` をかけた値から `salary` を引き算します。
---

## 解説

### 考え方

`GROUP BY department_id` で平均を求めると、社員の行は部署ごとの 1 行にまとまってしまいます。「各社員の行はそのままで、横に部署の平均を並べたい」ときは、集計関数に `OVER` を付けたウィンドウ関数を使います。

### 模範解答の説明

```sql
SELECT
  name,
  department_id,
  salary,
  ROUND(AVG(salary) OVER (PARTITION BY department_id)) AS dept_avg_salary,
  salary - ROUND(AVG(salary) OVER (PARTITION BY department_id)) AS salary_diff
FROM employees
WHERE department_id IS NOT NULL
ORDER BY department_id, id
```

- `AVG(salary) OVER (PARTITION BY department_id)` は、同じ部署の社員全員の給与の平均を、その部署の各行に付けます。`ORDER BY` を書いていないので、部署内の全行が計算の対象になります。
- `ROUND(...)` は小数第 1 位で四捨五入して整数にします。`salary_diff` もこの丸めた値から引くので、結果は整数になります。
- `WHERE department_id IS NOT NULL` で、部署に所属していない社員を除いています。

### NULL の扱い

`PARTITION BY` は、NULL どうしを同じグループとして扱います。絞り込まないと、部署未所属の社員が 1 つの「NULL の部署」としてまとめられ、その中での平均が計算されます。この問題では社長が 1 人だけなので、平均が本人の給与と同じになり、差が 0 になってしまいます。

### よくある間違い

- `PARTITION BY` を忘れる: `OVER ()` は全社員を 1 つのグループとして扱うので、全社平均との差になります。
- 丸める前の平均から差を求める: 平均に小数が含まれる部署では、差にも小数が残ります。

### 方言メモ

MySQL 8.0 以降でも同じ書き方です。
