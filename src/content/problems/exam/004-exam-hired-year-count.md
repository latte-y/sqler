---
title: 入社年ごとの社員数
course: exam
order: 4
difficulty: easy
dataset: company
ordered: true
tags: [基本情報 SQL, EXTRACT, GROUP BY, COUNT, 基本情報, 試験対策]
statement: |
  〔業務の説明〕
  ある会社の採用担当者は、入社年ごとにどれだけの社員が入社したかを把握したい。社員の入社日は `employees.hired_at`（日付型）に記録されている。

  〔問題〕
  `employees` テーブルから、入社年ごとの社員数を求めてください。

  - 出力する列は `hired_year`（入社年。`2013` のような整数）、`employee_count`（人数）の 2 列（この順）
  - 社員が 1 人もいない年は出力しなくてよい
  - 並び順は `hired_year` の昇順
answers:
  postgres: |
    SELECT
      EXTRACT(YEAR FROM hired_at) AS hired_year,
      COUNT(*) AS employee_count
    FROM employees
    GROUP BY EXTRACT(YEAR FROM hired_at)
    ORDER BY hired_year
wrongAnswers:
  - sql: |
      SELECT
        EXTRACT(YEAR FROM hired_at) AS hired_year,
        COUNT(*) AS employee_count
      FROM employees
      GROUP BY hired_at
      ORDER BY hired_year
    reason: 入社日（年月日）でグループ化しているため、同じ年でも入社月が違えば別の行になる
  - sql: |
      SELECT
        EXTRACT(YEAR FROM hired_at) AS hired_year,
        COUNT(DISTINCT department_id) AS employee_count
      FROM employees
      GROUP BY EXTRACT(YEAR FROM hired_at)
      ORDER BY hired_year
    reason: 人数ではなく所属部署の種類数を数えている
hints:
  - 日付から年だけを取り出すには `EXTRACT(YEAR FROM 日付)` を使います。
  - グループ化のキーは「年」です。日付そのままではなく、取り出した年で `GROUP BY` します。
---

## 解説

### 考え方

「〜ごとの人数」は `GROUP BY` と `COUNT` です。ここでは、グループのキーが列そのものではなく、**日付から計算した年**になります。

### 模範解答の説明

```sql
SELECT
  EXTRACT(YEAR FROM hired_at) AS hired_year,
  COUNT(*) AS employee_count
FROM employees
GROUP BY EXTRACT(YEAR FROM hired_at)
ORDER BY hired_year
```

- `EXTRACT(YEAR FROM hired_at)` は、日付から年の部分（整数）を取り出します。`MONTH` や `DAY` も同じ書き方で取り出せます。
- `GROUP BY` には、`SELECT` に書いた式と同じ式を書きます。
- `ORDER BY` では `SELECT` で付けた別名（`hired_year`）が使えます。

### よくある間違い

- **日付そのままで `GROUP BY` する**: 同じ年でも `2012-04-01` と `2012-10-01` は別のグループになってしまいます。
- **`SELECT` の式と `GROUP BY` の式が揃っていない**: グループ化していない列を `SELECT` に書くとエラーになります。
- `COUNT(列)` と `COUNT(*)`: 列が NULL の行は `COUNT(列)` では数えられません。人数を数えるときは基本的に `COUNT(*)`（またはNULL にならない主キー）を使います。

### 試験との関係

日付関数と `GROUP BY` による集計は、基本情報技術者試験の SQL 分野で、集計問題の一部として登場しやすい内容です。

集計の基礎を固めたい人は [基礎コース](/courses/basics/)へ、複数テーブルの集計を練習したい人は [JOIN とサブクエリコース](/courses/join/)へ進みましょう。

### 方言メモ

`EXTRACT(YEAR FROM ...)` は MySQL・BigQuery でも使えます。MySQL では `YEAR(hired_at)` とも書けます。PostgreSQL の `EXTRACT` の戻り値は、バージョンによって `numeric` または `double precision` になることがありますが、年の値としては同じ数値です。
