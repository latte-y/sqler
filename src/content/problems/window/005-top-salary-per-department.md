---
title: 部署の高給トップ4
course: window
order: 5
difficulty: hard
dataset: company
ordered: true
tags: [ウィンドウ関数, DENSE_RANK, PARTITION BY, サブクエリ]
statement: |
  部署に所属する社員について、部署ごとの給与（`salary`）の高い順に順位を付け、順位が 4 位までの社員を取り出してください。

  - 給与が同額の社員は同じ順位とし、次の順位は飛ばさない（例: 1 位、2 位、2 位、3 位）。同額で 4 位になった社員は全員含める
  - 部署に所属していない社員（`department_id` が NULL）は対象外
  - 出力する列は `department_name`（部署名）、`name`（社員名）、`salary`、`salary_rank`（順位）の 4 列（この順）
  - 並び順は `departments.id` の昇順、`salary_rank` の昇順、`employees.id` の昇順
answers:
  postgres: |
    SELECT department_name, name, salary, salary_rank
    FROM (
      SELECT
        d.id AS department_id,
        d.name AS department_name,
        e.id AS employee_id,
        e.name,
        e.salary,
        DENSE_RANK() OVER (
          PARTITION BY d.id
          ORDER BY e.salary DESC
        ) AS salary_rank
      FROM employees AS e
      JOIN departments AS d ON d.id = e.department_id
    ) AS t
    WHERE salary_rank <= 4
    ORDER BY department_id, salary_rank, employee_id
wrongAnswers:
  - sql: |
      SELECT department_name, name, salary, salary_rank
      FROM (
        SELECT
          d.id AS department_id,
          d.name AS department_name,
          e.id AS employee_id,
          e.name,
          e.salary,
          ROW_NUMBER() OVER (
            PARTITION BY d.id
            ORDER BY e.salary DESC, e.id
          ) AS salary_rank
        FROM employees AS e
        JOIN departments AS d ON d.id = e.department_id
      ) AS t
      WHERE salary_rank <= 4
      ORDER BY department_id, salary_rank, employee_id
    reason: ROW_NUMBER は同額でも別の連番になるため、同額の社員が 4 位に並ぶ部署で漏れが出る
  - sql: |
      SELECT department_name, name, salary, salary_rank
      FROM (
        SELECT
          d.id AS department_id,
          d.name AS department_name,
          e.id AS employee_id,
          e.name,
          e.salary,
          DENSE_RANK() OVER (ORDER BY e.salary DESC) AS salary_rank
        FROM employees AS e
        JOIN departments AS d ON d.id = e.department_id
      ) AS t
      WHERE salary_rank <= 4
      ORDER BY department_id, salary_rank, employee_id
    reason: PARTITION BY がなく、部署ごとではなく全社での順位になっている
  - sql: |
      SELECT
        d.name AS department_name,
        e.name,
        e.salary,
        DENSE_RANK() OVER (PARTITION BY d.id ORDER BY e.salary DESC) AS salary_rank
      FROM employees AS e
      JOIN departments AS d ON d.id = e.department_id
      ORDER BY d.id, salary_rank, e.id
      LIMIT 4
    reason: LIMIT は全体で 4 行に絞るだけで、部署ごとの上位 4 位にはならない
hints:
  - 同額を同順位にして次の順位を飛ばさない関数は `DENSE_RANK()` です。部署ごとに数えるには `PARTITION BY` を使います。
  - ウィンドウ関数の結果は同じ `SELECT` の `WHERE` では使えません。サブクエリか CTE にして、外側で `salary_rank <= 4` と絞り込みます。
  - 出力の並び順用に、`departments.id` と `employees.id` もサブクエリの中で取り出しておくと、外側の `ORDER BY` で使えます。
---

## 解説

### 考え方

「各グループの上位 N 件」は、(1) グループ内で順位を付ける、(2) 順位が N 以下の行に絞る、の 2 段階で書きます。(1) と (2) は同じ `SELECT` では書けないため、サブクエリ（または CTE）で段階を分けます。

### 模範解答の説明

```sql
SELECT department_name, name, salary, salary_rank
FROM (
  SELECT
    d.id AS department_id,
    d.name AS department_name,
    e.id AS employee_id,
    e.name,
    e.salary,
    DENSE_RANK() OVER (PARTITION BY d.id ORDER BY e.salary DESC) AS salary_rank
  FROM employees AS e
  JOIN departments AS d ON d.id = e.department_id
) AS t
WHERE salary_rank <= 4
ORDER BY department_id, salary_rank, employee_id
```

- `JOIN`（内部結合）で、部署に所属しない社員は自然に除かれます。
- `DENSE_RANK() OVER (PARTITION BY d.id ORDER BY e.salary DESC)` で、部署ごとに給与の高い順の順位を付けます。同額は同順位で、次の順位は飛びません。
- 外側の `WHERE salary_rank <= 4` で上位だけを残します。同額で 4 位になった社員は同じ順位なので、全員残ります（そのため部署によって人数は 4 人以上になることがあります）。
- ウィンドウ関数は `WHERE` の後に評価されるので、同じ階層の `WHERE` では順位を使えません。これが外側のクエリが必要な理由です。

### よくある間違い

- **`ROW_NUMBER()` を使う**: 同額でも別々の連番になり、同額の社員のうち誰かが「5 位」になって落ちてしまいます。「同額は全員含める」ときは `DENSE_RANK()` または `RANK()` です。
- `PARTITION BY` を忘れる: 全社員での順位になり、部署ごとの上位にはなりません。
- **`LIMIT` で絞ろうとする**: `LIMIT` は結果全体の行数を制限するもので、グループごとの上位 N 件にはなりません。
- **`RANK()` と `DENSE_RANK()` の違い**: 同額が複数あると、`RANK()` は次の順位を飛ばします（1, 2, 2, 4）。「順位 4 位まで」と数えたときに入る人が変わりうるので、問題文の「次の順位を飛ばさない」の指定に従って選びます。

### 方言メモ

MySQL 8.0 以降でも同じ書き方です。BigQuery では `QUALIFY DENSE_RANK() OVER (...) <= 4` と書けば、サブクエリなしで絞り込めます。
