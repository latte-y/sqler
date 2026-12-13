---
title: サロゲートキーを振る
course: modeling
order: 8
difficulty: medium
dataset: ec
ordered: true
tags: [CREATE TABLE AS, ROW_NUMBER, サロゲートキー, データモデリング]
statement: |
  会員のディメンション `dim_customer_sk` を、業務の ID とは別の連番（サロゲートキー）を付けて作ってください。

  - テーブル名は `dim_customer_sk`
  - 列は `customer_key`（サロゲートキー）、`customer_id`（元の会員ID = `users.id`）、`name`（氏名）の 3 列（この順）
  - `customer_key` は、`customer_id` の小さい順に 1, 2, 3, … と欠番なしで振った連番
  - 行は会員 1 人につき 1 行（注文のない会員も含める）
answers:
  postgres: |
    CREATE TABLE dim_customer_sk AS
    SELECT
      ROW_NUMBER() OVER (ORDER BY id) AS customer_key,
      id AS customer_id,
      name
    FROM users
check: |
  SELECT customer_key, customer_id, name
  FROM dim_customer_sk
  ORDER BY customer_key
wrongAnswers:
  - sql: |
      CREATE TABLE dim_customer_sk AS
      SELECT
        id AS customer_key,
        id AS customer_id,
        name
      FROM users
    reason: '業務の ID をそのままキーにしている。会員IDに欠番があるデータでは連番にならず、サロゲートキーを振る意味もない（業務の ID とキーを分けるのが目的）'
  - sql: |
      CREATE TABLE dim_customer_sk AS
      SELECT
        ROW_NUMBER() OVER (ORDER BY name) AS customer_key,
        id AS customer_id,
        name
      FROM users
    reason: '`ORDER BY name` で振っているため、会員IDの順にならない。指定は `customer_id` の小さい順'
  - sql: |
      CREATE TABLE dim_customer_sk AS
      SELECT
        ROW_NUMBER() OVER (ORDER BY o.user_id) AS customer_key,
        u.id AS customer_id,
        u.name
      FROM users AS u
      JOIN orders AS o ON o.user_id = u.id
    reason: '注文と結合しているため、注文のない会員が消え、注文の数だけ同じ会員が重複する。ディメンションは会員 1 人につき 1 行'
hints:
  - '連番は `ROW_NUMBER() OVER (ORDER BY id)` で振れます。`ORDER BY` に何を書くかで、番号の振られ方が決まります。'
  - '`users` だけから作れます。注文など他のテーブルと結合する必要はありません。'
---

## 解説

### 考え方

ディメンションの主キーには、業務で使う ID（ナチュラルキー、ここでは会員ID）ではなく、データウェアハウス側で振った連番（サロゲートキー）を使うことがよくあります。ファクトは、この `customer_key` で会員を指します。

### 模範解答の説明

```sql
CREATE TABLE dim_customer_sk AS
SELECT
  ROW_NUMBER() OVER (ORDER BY id) AS customer_key,
  id AS customer_id,
  name
FROM users
```

- `ROW_NUMBER() OVER (ORDER BY id)` は、`id` の小さい順に 1, 2, 3, … を振ります。同じ値が複数あっても必ず別の番号になるので、欠番も重複もない連番になります。
- 元の会員ID は `customer_id` として残します。業務側から探すときは `customer_id` を使います。
- サンプルデータでは 20 人に 1〜20 が振られ、`customer_key` と `customer_id` が一致します。会員IDに欠番があるデータ（`customer_id` が 2〜27 の途中が抜けているケース）では、`customer_key` と `customer_id` がずれます。

### なぜ業務の ID と分けるのか

- **ID の付け替えや統合に強い**: 業務システムの移行や、別のシステムのデータの統合で、同じ会員IDが別人を指したり、別の ID が同一人物を指したりすることがあります。サロゲートキーなら、ファクト側の参照を変えずに済みます。
- **履歴を持てる**: 会員の都道府県が変わったときに、変更前と変更後の行を別々に持ち（履歴管理）、別々のキーを振れます。
- **型や桁数が安定する**: 業務の ID が文字列や複合キーでも、整数 1 つのキーに揃えられます。結合も速くなります。

実務では、サロゲートキーは `GENERATED ALWAYS AS IDENTITY`（自動採番）で振ることも多く、その場合は先に `CREATE TABLE` で定義してから `INSERT` します。この問題は、`ROW_NUMBER` で一括で振る方法です。

### よくある間違い

- **業務の ID をそのままキーにする**: サロゲートキーにしたことになりません。
- **`ORDER BY` を指定しない・違う列にする**: 番号の振られ方が仕様と変わります。再現できる連番にするには、順序を一意に決めます。
- **他のテーブルと結合して行を増やす**: ディメンションの行数が会員数と合わなくなります。

### 方言メモ

`ROW_NUMBER() OVER (...)` は MySQL 8.0 以降で同じように使えます。自動採番は、PostgreSQL の `GENERATED ALWAYS AS IDENTITY` に対して、MySQL では `AUTO_INCREMENT` を使います。
