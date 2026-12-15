---
title: 部署で最初に入社した社員
course: window
order: 10
difficulty: medium
dataset: company
ordered: true
tags: [ウィンドウ関数, FIRST_VALUE, PARTITION BY]
statement: |
  部署に所属している社員の一覧に、その社員が所属する部署で最初に入社した社員の名前を付けてください。

  - 使うテーブル: `employees`
  - 対象は部署に所属している社員のみ（`department_id` が NULL の社員は出力しない）
  - 「最初に入社した社員」は、部署内で `hired_at` が最も早い社員。入社日が同じ場合は `id` が小さい方とする
  - 出力する列は `id`、`name`、`department_id`、`hired_at`、`first_hired_name`（部署で最初に入社した社員の名前）の 5 列（この順）
  - その部署で最初に入社した社員自身の行では、`first_hired_name` は自分の名前になる
  - 並び順は `department_id` の昇順、`hired_at` の昇順、`id` の昇順
answers:
  postgres: |
    SELECT
      id,
      name,
      department_id,
      hired_at,
      FIRST_VALUE(name) OVER (
        PARTITION BY department_id
        ORDER BY hired_at, id
      ) AS first_hired_name
    FROM employees
    WHERE department_id IS NOT NULL
    ORDER BY department_id, hired_at, id
wrongAnswers:
  - sql: |
      SELECT
        id,
        name,
        department_id,
        hired_at,
        FIRST_VALUE(name) OVER (
          ORDER BY hired_at, id
        ) AS first_hired_name
      FROM employees
      WHERE department_id IS NOT NULL
      ORDER BY department_id, hired_at, id
    reason: PARTITION BY がなく、部署ごとではなく全体で最初に入社した社員の名前になっている
  - sql: |
      SELECT
        id,
        name,
        department_id,
        hired_at,
        FIRST_VALUE(name) OVER (
          PARTITION BY department_id
          ORDER BY hired_at DESC, id
        ) AS first_hired_name
      FROM employees
      WHERE department_id IS NOT NULL
      ORDER BY department_id, hired_at, id
    reason: ORDER BY が降順になっており、最初ではなく最も最近入社した社員の名前になっている
  - sql: |
      SELECT
        id,
        name,
        department_id,
        hired_at,
        MIN(name) OVER (PARTITION BY department_id) AS first_hired_name
      FROM employees
      WHERE department_id IS NOT NULL
      ORDER BY department_id, hired_at, id
    reason: MIN(name) は文字コード順で最小の名前を返すだけで、入社日の順とは関係がない
hints:
  - 「並べたときの最初の行の値」を取る関数は `FIRST_VALUE` です。何で並べるかは `OVER` の `ORDER BY` で指定します。
  - 入社日が同じ社員がいても結果が 1 つに決まるよう、`ORDER BY hired_at, id` のように `id` まで並べます。
---

## 解説

### 考え方

`FIRST_VALUE(列)` は、ウィンドウの中で並べた最初の行の値を返します。`PARTITION BY` で部署ごとに区切り、`ORDER BY` で入社の早い順に並べれば、各部署の先頭は「最初に入社した社員」です。その名前を、部署内の全員の行に付けます。

### 模範解答の説明

```sql
SELECT
  id,
  name,
  department_id,
  hired_at,
  FIRST_VALUE(name) OVER (PARTITION BY department_id ORDER BY hired_at, id) AS first_hired_name
FROM employees
WHERE department_id IS NOT NULL
ORDER BY department_id, hired_at, id
```

- `PARTITION BY department_id` で部署ごとに区切ります。
- `ORDER BY hired_at, id` で入社日の早い順に並べます。入社日が同じなら `id` が小さい方が先になるので、「最初の社員」が必ず 1 人に決まります。
- `FIRST_VALUE(name)` は、並べたときの先頭の行の `name` を返します。`ORDER BY` を指定したときの既定のウィンドウは「先頭から現在の行まで」ですが、先頭の行はどの行から見ても同じなので、全行で同じ名前になります。
- `WHERE department_id IS NOT NULL` で、部署に所属していない社員を除いています。

### よくある間違い

- `PARTITION BY` を忘れる: 全社員の中で最初に入社した人の名前が全行に入ります。
- 並べ方の向きを間違える: `DESC` にすると、最後に入社した社員の名前になります。
- `MIN` や `MAX` で代用する: 文字列の最小値は文字コード順の最小で、入社順とは関係がありません。「別の列の順序で並べた先頭の値」を取りたいときは `FIRST_VALUE` を使います。

### 方言メモ

`FIRST_VALUE` は MySQL 8.0 以降でも同じ書き方で使えます。
