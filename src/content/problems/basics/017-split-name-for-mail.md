---
title: 宛名用に姓と名を分ける
course: basics
order: 17
difficulty: easy
dataset: ec
ordered: true
tags: [文字列関数, SPLIT_PART, SELECT]
statement: |
  お知らせメールの宛名（「佐藤 様」のように姓だけを差し込む）用に、会員の氏名（`name`）を姓と名に分けてください。氏名は、姓と名が半角スペース 1 つで区切られています。

  - 使うテーブル: `users`
  - 出力する列は `id`、`last_name`（姓。スペースより前）、`first_name`（名。スペースより後）の 3 列（この順）
  - 会員ID（`id`）の小さい順に並べる
  - 全会員を出力する
answers:
  postgres: |
    SELECT id,
           SPLIT_PART(name, ' ', 1) AS last_name,
           SPLIT_PART(name, ' ', 2) AS first_name
    FROM users
    ORDER BY id
wrongAnswers:
  - sql: |
      SELECT id,
             SPLIT_PART(name, ' ', 1) AS last_name,
             SPLIT_PART(name, ' ', 1) AS first_name
      FROM users
      ORDER BY id
    reason: '`first_name` も 1 番目の要素を取り出しており、名ではなく姓が入る'
  - sql: |
      SELECT id,
             SUBSTRING(name, 1, 2) AS last_name,
             SUBSTRING(name, 4) AS first_name
      FROM users
      ORDER BY id
    reason: 姓を「2 文字」と決め打ちしており、姓が 1 文字（林）や 3 文字（佐々木）の会員で切り出す位置がずれる
hints:
  - '`SPLIT_PART(文字列, 区切り文字, n)` は、文字列を区切り文字で分けたときの n 番目の要素を返します。'
  - 姓の長さは会員によって違うので、文字数ではなく区切りのスペースの位置で分けましょう。
---

## 解説

実務では、差し込み印刷やメール配信の宛名（「{姓} 様」）のために、氏名の列を分けて使うことがよくあります。

### 考え方

氏名は「姓 名」の形で、間に半角スペースが入っています。姓の文字数は 1 文字（林）から 3 文字（佐々木）までさまざまなので、`SUBSTRING` で何文字目までと決め打ちするとずれます。区切り文字で分割する `SPLIT_PART` なら、文字数に関係なく正しく切り出せます。

### 模範解答の説明

```sql
SELECT id,
       SPLIT_PART(name, ' ', 1) AS last_name,
       SPLIT_PART(name, ' ', 2) AS first_name
FROM users
ORDER BY id
```

`SPLIT_PART(name, ' ', 1)` は 1 番目（スペースより前）、`SPLIT_PART(name, ' ', 2)` は 2 番目（スペースより後）を返します。

### よくある間違い

- 姓の文字数を固定して `SUBSTRING` で切り出し、姓の長さが違う会員で結果がずれる。
- 2 つの列で同じ番号を指定してしまう。
- 区切りが全角スペースのデータには、半角スペースの指定では効かない（このデータはすべて半角スペース）。実務では、区切り文字の種類を先にデータで確認しましょう。

### 方言メモ

`SPLIT_PART` は PostgreSQL の関数で、MySQL にはありません。MySQL では `SUBSTRING_INDEX(name, ' ', 1)`（区切りより前）と `SUBSTRING_INDEX(name, ' ', -1)`（区切りより後）で同じことができます。
