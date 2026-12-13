---
title: MERGE で追加・更新・削除
course: etl
order: 7
difficulty: hard
dataset: warehouse
ordered: true
tags: [MERGE, ROW_NUMBER, CTE, 論理削除, ETL]
statement: |
  `stg_customer_changes` の最新の変更を、`MERGE` 文 1 文で `dw_customers` に反映してください。前の問題と違い、削除の変更も反映します。

  - 顧客ごとに、`change_id` が最大の変更（最新の変更）を 1 件だけ選び、`dw_customers` と `customer_id` で突き合わせる
  - `dw_customers` にあり、最新の変更が `'delete'` の顧客は、`is_deleted` を `true`、`updated_at` を変更の `changed_at` にする。行は消さず、ほかの列も変えない
  - `dw_customers` にあり、最新の変更が `'upsert'` の顧客は、`name`、`email`、`prefecture` を変更の値（NULL ならそのまま NULL）に、`is_deleted` を `false`、`updated_at` を変更の `changed_at` にする
  - `dw_customers` になく、最新の変更が `'upsert'` の顧客は、`is_deleted` を `false`、`updated_at` を変更の `changed_at` にして追加する
  - `dw_customers` になく、最新の変更が `'delete'` の顧客は、何もしない
answers:
  postgres: |
    MERGE INTO dw_customers AS t
    USING (
      SELECT customer_id, op, name, email, prefecture, changed_at
      FROM (
        SELECT
          customer_id, op, name, email, prefecture, changed_at,
          ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY change_id DESC) AS rn
        FROM stg_customer_changes
      ) AS ranked
      WHERE rn = 1
    ) AS s
    ON t.customer_id = s.customer_id
    WHEN MATCHED AND s.op = 'delete' THEN
      UPDATE SET is_deleted = true, updated_at = s.changed_at
    WHEN MATCHED THEN
      UPDATE SET
        name = s.name,
        email = s.email,
        prefecture = s.prefecture,
        is_deleted = false,
        updated_at = s.changed_at
    WHEN NOT MATCHED AND s.op = 'upsert' THEN
      INSERT (customer_id, name, email, prefecture, is_deleted, updated_at)
      VALUES (s.customer_id, s.name, s.email, s.prefecture, false, s.changed_at)
check: |
  SELECT customer_id, name, email, prefecture, is_deleted, updated_at
  FROM dw_customers
  ORDER BY customer_id
wrongAnswers:
  - sql: |
      MERGE INTO dw_customers AS t
      USING (
        SELECT customer_id, op, name, email, prefecture, changed_at
        FROM (
          SELECT
            customer_id, op, name, email, prefecture, changed_at,
            ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY change_id DESC) AS rn
          FROM stg_customer_changes
        ) AS ranked
        WHERE rn = 1
      ) AS s
      ON t.customer_id = s.customer_id
      WHEN MATCHED AND s.op = 'delete' THEN
        DELETE
      WHEN MATCHED THEN
        UPDATE SET
          name = s.name,
          email = s.email,
          prefecture = s.prefecture,
          is_deleted = false,
          updated_at = s.changed_at
      WHEN NOT MATCHED AND s.op = 'upsert' THEN
        INSERT (customer_id, name, email, prefecture, is_deleted, updated_at)
        VALUES (s.customer_id, s.name, s.email, s.prefecture, false, s.changed_at)
    reason: '削除の変更で行を物理的に消している。`dw_customers` は、削除された顧客も `is_deleted = true` で残す約束。行を消すと、過去の注文などから顧客をたどれなくなる'
  - sql: |
      MERGE INTO dw_customers AS t
      USING (
        SELECT customer_id, op, name, email, prefecture, changed_at
        FROM (
          SELECT
            customer_id, op, name, email, prefecture, changed_at,
            ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY change_id DESC) AS rn
          FROM stg_customer_changes
        ) AS ranked
        WHERE rn = 1
      ) AS s
      ON t.customer_id = s.customer_id
      WHEN MATCHED AND s.op = 'delete' THEN
        UPDATE SET is_deleted = true, updated_at = s.changed_at
      WHEN MATCHED THEN
        UPDATE SET
          name = s.name,
          email = s.email,
          prefecture = s.prefecture,
          is_deleted = false,
          updated_at = s.changed_at
      WHEN NOT MATCHED THEN
        INSERT (customer_id, name, email, prefecture, is_deleted, updated_at)
        VALUES (s.customer_id, s.name, s.email, s.prefecture, false, s.changed_at)
    reason: '`WHEN NOT MATCHED` に `op = ''upsert''` の条件がない。`dw_customers` にない顧客の削除の変更（`name` が NULL）まで追加しようとして、`name` の `NOT NULL` 制約でエラーになる'
  - sql: |
      MERGE INTO dw_customers AS t
      USING (
        SELECT customer_id, op, name, email, prefecture, changed_at
        FROM (
          SELECT
            customer_id, op, name, email, prefecture, changed_at,
            ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY change_id DESC) AS rn
          FROM stg_customer_changes
        ) AS ranked
        WHERE rn = 1
      ) AS s
      ON t.customer_id = s.customer_id
      WHEN MATCHED AND s.op = 'delete' THEN
        UPDATE SET is_deleted = true, updated_at = s.changed_at
      WHEN MATCHED THEN
        UPDATE SET
          name = s.name,
          email = s.email,
          prefecture = s.prefecture,
          updated_at = s.changed_at
      WHEN NOT MATCHED AND s.op = 'upsert' THEN
        INSERT (customer_id, name, email, prefecture, is_deleted, updated_at)
        VALUES (s.customer_id, s.name, s.email, s.prefecture, false, s.changed_at)
    reason: '更新のときに `is_deleted` を `false` に戻していない。過去に論理削除された顧客が `upsert` で戻ってきても、削除済みのままになる'
hints:
  - '`MERGE INTO dw_customers AS t USING (最新の変更を選ぶサブクエリ) AS s ON t.customer_id = s.customer_id` の形です。最新の変更は `ROW_NUMBER() ... ORDER BY change_id DESC` で選びます。'
  - '`WHEN` 句は上から順に評価され、最初に当てはまったものだけが実行されます。`WHEN MATCHED AND s.op = ''delete''` を、条件のない `WHEN MATCHED` より先に書きます。'
---

## 解説

### 考え方

`MERGE` は、取り込み元と取り込み先を突き合わせて、「あれば更新、なければ追加、条件によっては削除」を 1 文で書く文です。第 6 問は追加と更新だけでしたが、`MERGE` なら削除（ここでは論理削除）も同じ文の中で、場合分けして書けます。

### 模範解答の説明

```sql
MERGE INTO dw_customers AS t
USING (最新の変更を顧客ごとに 1 件選んだもの) AS s
ON t.customer_id = s.customer_id
WHEN MATCHED AND s.op = 'delete' THEN
  UPDATE SET is_deleted = true, updated_at = s.changed_at
WHEN MATCHED THEN
  UPDATE SET name = s.name, email = s.email, prefecture = s.prefecture,
             is_deleted = false, updated_at = s.changed_at
WHEN NOT MATCHED AND s.op = 'upsert' THEN
  INSERT (customer_id, name, email, prefecture, is_deleted, updated_at)
  VALUES (s.customer_id, s.name, s.email, s.prefecture, false, s.changed_at)
```

- `USING` に、顧客ごとの最新の変更（第 3 問と同じ `ROW_NUMBER()` の形）を渡し、`ON` で `customer_id` を突き合わせます。
- `WHEN` 句は上から順に評価され、最初に当てはまった 1 つだけが実行されます。そのため、条件の厳しい `WHEN MATCHED AND s.op = 'delete'` を、条件のない `WHEN MATCHED` より先に書きます。
- `WHEN NOT MATCHED AND s.op = 'upsert'` が、`dw_customers` にない顧客の追加です。`dw_customers` にない顧客の `delete` は、どの `WHEN` にも当てはまらず、何も起きません。
- サンプルデータでは、最新の変更が 9 人分あり、顧客 5 と 13 が `is_deleted = true` になります。顧客 16 が追加されて 16 行、顧客 20 と 99 の `delete` は何もしません。顧客 14 は `is_deleted` が `false` に戻ります。

### 実務での使いどころと注意点

- 削除の変更が来ても行は消さず、`is_deleted` を立てる（論理削除）のは、過去の注文などから顧客をたどれるようにするためです。
- `WHEN NOT MATCHED` に条件を付けないと、削除の変更（`name` が NULL）を追加しようとして、`NOT NULL` 制約でエラーになります。

### よくある間違い

- **削除の変更で `DELETE` する**: 行が物理的に消え、論理削除の約束を破ります。
- **`WHEN NOT MATCHED` に `op` の条件を付けない**: `dw_customers` にない顧客の削除が、追加の対象になってエラーになります。
- **更新で `is_deleted = false` に戻さない**: 論理削除された顧客が戻ってきても、削除済みのままになります。

### 方言メモ

`MERGE` は PostgreSQL では 15 以降で使えます。Oracle や SQL Server にもあります。MySQL には `MERGE` 文がないので、`INSERT ... ON DUPLICATE KEY UPDATE` と `UPDATE` を組み合わせて書きます。

