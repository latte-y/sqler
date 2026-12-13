---
title: 主キーと制約を付けて作る
course: modeling
order: 7
difficulty: medium
dataset: ec
ordered: true
tags: [CREATE TABLE, 主キー, NOT NULL, information_schema, データモデリング]
statement: |
  `CREATE TABLE AS` では主キーや `NOT NULL` は付きません。今度は、制約を自分で定義したテーブル `dim_category` を作り、`categories` の中身を入れてください。

  - テーブル名は `dim_category`
  - 列は次の 3 列（この順）
    - `category_id`: `INTEGER`。主キー
    - `category_name`: `VARCHAR(50)`。`NOT NULL`
    - `parent_category_id`: `INTEGER`。NULL を許す（最上位カテゴリは NULL）
  - `CREATE TABLE` でテーブルを定義し、`INSERT` で `categories` の全行を入れる（`categories.id` → `category_id`、`categories.name` → `category_name`、`categories.parent_id` → `parent_category_id`）

  採点は、`information_schema` から読み取った列ごとの定義（列名・型・NULL を許すか・主キーか）と、テーブルの行数で行われます。
answers:
  postgres: |
    CREATE TABLE dim_category (
      category_id INTEGER PRIMARY KEY,
      category_name VARCHAR(50) NOT NULL,
      parent_category_id INTEGER
    );

    INSERT INTO dim_category (category_id, category_name, parent_category_id)
    SELECT id, name, parent_id
    FROM categories
check: |
  SELECT
    c.column_name,
    c.data_type,
    c.is_nullable,
    CASE WHEN pk.column_name IS NOT NULL THEN 'PRIMARY KEY' ELSE '' END AS key_type,
    (SELECT COUNT(*) FROM dim_category) AS row_count
  FROM information_schema.columns AS c
  LEFT JOIN (
    SELECT kcu.column_name
    FROM information_schema.table_constraints AS tc
    JOIN information_schema.key_column_usage AS kcu
      ON kcu.constraint_name = tc.constraint_name
     AND kcu.table_schema = tc.table_schema
     AND kcu.table_name = tc.table_name
    WHERE tc.table_schema = 'public'
      AND tc.table_name = 'dim_category'
      AND tc.constraint_type = 'PRIMARY KEY'
  ) AS pk ON pk.column_name = c.column_name
  WHERE c.table_schema = 'public'
    AND c.table_name = 'dim_category'
  ORDER BY c.ordinal_position
wrongAnswers:
  - sql: |
      CREATE TABLE dim_category (
        category_id INTEGER,
        category_name VARCHAR(50) NOT NULL,
        parent_category_id INTEGER
      );

      INSERT INTO dim_category (category_id, category_name, parent_category_id)
      SELECT id, name, parent_id
      FROM categories
    reason: '`category_id` に `PRIMARY KEY` が付いていない。主キーがないと、同じカテゴリIDの行を重複して入れられてしまう。主キーは一意であることに加えて NOT NULL も保証するので、`is_nullable` も `YES` になる'
  - sql: |
      CREATE TABLE dim_category (
        category_id INTEGER PRIMARY KEY,
        category_name VARCHAR(50),
        parent_category_id INTEGER
      );

      INSERT INTO dim_category (category_id, category_name, parent_category_id)
      SELECT id, name, parent_id
      FROM categories
    reason: '`category_name` に `NOT NULL` が付いていない。名前が空のカテゴリを入れられる状態になり、分析で名前を使うときに NULL を気にする必要が残る'
  - sql: |
      CREATE TABLE dim_category (
        category_id INTEGER PRIMARY KEY,
        category_name VARCHAR(50) NOT NULL,
        parent_category_id INTEGER
      );
    reason: 'テーブルは定義したが、`INSERT` で中身を入れていない。構造が正しくても、行数が 0 では使えない'
hints:
  - '列ごとに制約を書きます。`category_id INTEGER PRIMARY KEY` のように、列の型のあとに続けます。`NOT NULL` も同じ位置です。'
  - '`CREATE TABLE` のあとに `;` で区切って、`INSERT INTO dim_category (...) SELECT ... FROM categories` を書きます。'
---

## 解説

### 考え方

`CREATE TABLE ... AS SELECT` は手軽ですが、できるテーブルには主キーも `NOT NULL` も付きません。長く使うテーブルでは、`CREATE TABLE` で制約まで定義し、あとから `INSERT` で中身を入れるのが基本です。制約は「入ってはいけないデータを入れさせない」仕組みで、データの品質をテーブル自身に守らせます。

### 模範解答の説明

```sql
CREATE TABLE dim_category (
  category_id INTEGER PRIMARY KEY,
  category_name VARCHAR(50) NOT NULL,
  parent_category_id INTEGER
);

INSERT INTO dim_category (category_id, category_name, parent_category_id)
SELECT id, name, parent_id
FROM categories
```

- `PRIMARY KEY` は、重複を許さず、NULL も許さない列に付けます。1 行を一意に特定するキーです。
- `NOT NULL` は、その列を空にできなくします。
- `parent_category_id` は最上位カテゴリが NULL なので、制約を付けません。
- `INSERT INTO ... SELECT` は、別のテーブルの行をまとめて入れます。サンプルデータでは 8 行が入ります。

### 採点用の `information_schema` の読み方

`information_schema` は、データベースが持つテーブルや列の情報を、普通のテーブルとして読めるようにしたものです。

- `information_schema.columns`: 列名（`column_name`）、型（`data_type`）、NULL を許すか（`is_nullable`）、列の並び順（`ordinal_position`）
- `information_schema.table_constraints`: 制約の種類（`PRIMARY KEY`、`UNIQUE`、`FOREIGN KEY` など）
- `information_schema.key_column_usage`: 制約がどの列に付いているか

主キーの列を知るには、`table_constraints` で `constraint_type = 'PRIMARY KEY'` の制約を探し、`key_column_usage` と制約名で結び付けます。この問題の採点は、その結果を `columns` と合わせた 3 行（列ごとに 1 行）と、行数です。型の `VARCHAR(50)` は、`data_type` では `character varying` と表示されます。

### なぜ主キーを付けるのか

主キーがあると、重複した行を入れようとした時点でエラーになります。分析用のテーブルでは、重複した行が混ざると、JOIN したときに行が増えて合計が二重になる原因になります。ファクトテーブルは `order_item_id` のような主キーを持たせるのが定石で、ディメンションは主キー（`product_id` など）で一意にします。

### よくある間違い

- **主キーを付け忘れる**: 重複を入れられる状態になります。
- **`NOT NULL` の付け忘れ**: 名前が空の行を許してしまいます。
- **`CREATE TABLE` だけで終える**: 定義しただけでは中身は空です。

### 方言メモ

`PRIMARY KEY`、`NOT NULL`、`INSERT ... SELECT` は MySQL でも同じ書き方です。`information_schema` も MySQL にありますが、型の表記は `varchar` のようになり、`information_schema.columns` の `column_key` 列で `PRI`（主キー）が分かるなど、見え方が少し違います。
