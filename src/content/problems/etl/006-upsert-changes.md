---
title: 変更の記録を UPSERT する
course: etl
order: 6
difficulty: medium
dataset: warehouse
ordered: true
tags: [ON CONFLICT DO UPDATE, UPSERT, ROW_NUMBER, CTE, ETL]
statement: |
  `stg_customer_changes`（顧客の変更の記録。同じ顧客の変更が何件もある）のうち、追加・更新の変更を `dw_customers` に反映してください。

  - 顧客ごとに、`change_id` が最大の変更（最新の変更）を 1 件だけ選ぶ。そのうち `op` が `'upsert'` のものを反映する。最新の変更が `'delete'` の顧客は、この問題では何もしない（`dw_customers` の行は変えず、追加もしない）
  - `dw_customers` にない顧客は追加し、すでにある顧客は `name`、`email`、`prefecture` を最新の変更の値に更新する。変更の `email` や `prefecture` が NULL なら、NULL に更新する（元の値は残さない）
  - 反映した行は、`is_deleted` を `false`、`updated_at` を変更の `changed_at` にする（過去に論理削除されていた顧客が `upsert` で戻ってきた場合も同じ）
answers:
  postgres: |
    WITH latest AS (
      SELECT customer_id, op, name, email, prefecture, changed_at
      FROM (
        SELECT
          customer_id, op, name, email, prefecture, changed_at,
          ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY change_id DESC) AS rn
        FROM stg_customer_changes
      ) AS t
      WHERE rn = 1
    )
    INSERT INTO dw_customers (customer_id, name, email, prefecture, is_deleted, updated_at)
    SELECT customer_id, name, email, prefecture, false, changed_at
    FROM latest
    WHERE op = 'upsert'
    ON CONFLICT (customer_id) DO UPDATE SET
      name = EXCLUDED.name,
      email = EXCLUDED.email,
      prefecture = EXCLUDED.prefecture,
      is_deleted = false,
      updated_at = EXCLUDED.updated_at
check: |
  SELECT customer_id, name, email, prefecture, is_deleted, updated_at
  FROM dw_customers
  ORDER BY customer_id
wrongAnswers:
  - sql: |
      INSERT INTO dw_customers (customer_id, name, email, prefecture, is_deleted, updated_at)
      SELECT customer_id, name, email, prefecture, false, changed_at
      FROM (
        SELECT
          customer_id, name, email, prefecture, changed_at,
          ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY change_id DESC) AS rn
        FROM stg_customer_changes
        WHERE op = 'upsert'
      ) AS t
      WHERE rn = 1
      ON CONFLICT (customer_id) DO UPDATE SET
        name = EXCLUDED.name,
        email = EXCLUDED.email,
        prefecture = EXCLUDED.prefecture,
        is_deleted = false,
        updated_at = EXCLUDED.updated_at
    reason: '`op = ''upsert''` で絞ってから最新を選んでいる。最新の変更が `delete` の顧客でも、その前の `upsert` が選ばれて反映されてしまう。最新を選んでから `op` を見る'
  - sql: |
      INSERT INTO dw_customers (customer_id, name, email, prefecture, is_deleted, updated_at)
      SELECT customer_id, name, email, prefecture, false, changed_at
      FROM (
        SELECT
          customer_id, op, name, email, prefecture, changed_at,
          ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY change_id) AS rn
        FROM stg_customer_changes
      ) AS t
      WHERE rn = 1
        AND op = 'upsert'
      ON CONFLICT (customer_id) DO UPDATE SET
        name = EXCLUDED.name,
        email = EXCLUDED.email,
        prefecture = EXCLUDED.prefecture,
        is_deleted = false,
        updated_at = EXCLUDED.updated_at
    reason: '並び順が昇順なので、最新ではなく最初の変更を使っている。同じ顧客に複数の変更があるとき、途中の古い内容で上書きされる'
  - sql: |
      INSERT INTO dw_customers (customer_id, name, email, prefecture, is_deleted, updated_at)
      SELECT customer_id, name, email, prefecture, false, changed_at
      FROM (
        SELECT
          customer_id, op, name, email, prefecture, changed_at,
          ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY change_id DESC) AS rn
        FROM stg_customer_changes
      ) AS t
      WHERE rn = 1
        AND op = 'upsert'
      ON CONFLICT (customer_id) DO UPDATE SET
        name = EXCLUDED.name,
        email = COALESCE(EXCLUDED.email, dw_customers.email),
        prefecture = EXCLUDED.prefecture,
        is_deleted = false,
        updated_at = EXCLUDED.updated_at
    reason: '`COALESCE` で「変更の値が NULL なら元の値を残す」としている。変更でメールアドレスを空にした（NULL にした）場合も古いメールが残ってしまう。変更の記録は変更後の値そのものなので、NULL でもそのまま上書きする'
hints:
  - '先に `ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY change_id DESC)` で最新の変更を 1 件ずつ選び、そのあとで `op = ''upsert''` の行だけを `INSERT` します。'
  - '`ON CONFLICT (customer_id) DO UPDATE SET` で、更新後の値は `EXCLUDED.列名` です。`is_deleted` は `false` を直接書きます。'
---

## 解説

### 考え方

変更の記録を取り込み先に反映するには、まず顧客ごとに最新の変更を選び、その内容を UPSERT します。選ぶ順番が大切です。「最新の変更を選ぶ」のが先で、「`upsert` のものだけを反映する」のはそのあとです。

### 模範解答の説明

```sql
WITH latest AS (
  SELECT customer_id, op, name, email, prefecture, changed_at
  FROM (
    SELECT
      customer_id, op, name, email, prefecture, changed_at,
      ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY change_id DESC) AS rn
    FROM stg_customer_changes
  ) AS t
  WHERE rn = 1
)
INSERT INTO dw_customers (customer_id, name, email, prefecture, is_deleted, updated_at)
SELECT customer_id, name, email, prefecture, false, changed_at
FROM latest
WHERE op = 'upsert'
ON CONFLICT (customer_id) DO UPDATE SET
  name = EXCLUDED.name,
  email = EXCLUDED.email,
  prefecture = EXCLUDED.prefecture,
  is_deleted = false,
  updated_at = EXCLUDED.updated_at
```

- `latest` で、第 3 問と同じように顧客ごとの最新の変更を選びます。サンプルデータでは 9 人です。そのうち最新が `delete` の顧客（5、13、20、99）は、この問題では何もしません。
- 最新が `upsert` の 5 人（2、3、7、14、16）が反映されます。顧客 16 は `dw_customers` にないので追加（15 行 → 16 行）、それ以外は更新です。顧客 14 は過去に論理削除されていた顧客で、`is_deleted` が `false` に戻ります。
- 顧客 7 の最新の変更はメールアドレスが NULL です。変更の記録は変更後の値そのものなので、NULL のまま上書きします。

### 実務での使いどころと注意点

- 先に `op = 'upsert'` で絞ってから最新を選ぶと、最新が `delete` の顧客（顧客 5 のように、更新のあとに削除された顧客）に、削除前の古い内容が反映されてしまいます。「最新の状態は何か」を先に決めるのが大切です。
- 変更の記録は、取り込みが失敗してやり直しても同じ結果になります（最新を選んで上書きするだけなので、冪等です）。

### よくある間違い

- **`upsert` で絞ってから最新を選ぶ**: 削除された顧客に、削除前の内容が残ります。
- **昇順で選ぶ**: 最初の変更で上書きします。
- **`COALESCE` で NULL のときは元の値を残す**: 値を空にした変更が反映されません。

### 方言メモ

MySQL では `INSERT ... ON DUPLICATE KEY UPDATE` を使い、`WITH` 句を `INSERT` の前に置く書き方ではなく、`INSERT INTO ... WITH ... SELECT ...` の形（8.0 以降）にします。`ROW_NUMBER()` も 8.0 以降です。

