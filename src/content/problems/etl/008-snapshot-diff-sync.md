---
title: 全件スナップショットとの差分を反映
course: etl
order: 8
difficulty: medium
dataset: warehouse
ordered: true
tags: [ON CONFLICT DO UPDATE, NOT EXISTS, UPDATE, 論理削除, ETL]
statement: |
  基幹システムの顧客マスタ `src_customers`（今日時点の全件。ここにない顧客は基幹側で削除された）との差分を、`dw_customers` に反映してください。最初の問題（全件洗い替え）と違い、削除された顧客の行は消さずに残します。

  - `src_customers` にある顧客は、`dw_customers` になければ追加し、あれば `name`、`email`、`prefecture`、`updated_at` を `src_customers` の値にそろえる。どちらも `is_deleted` は `false`（過去に論理削除されていた顧客が `src_customers` に戻ってきた場合も `false` に戻す）
  - `dw_customers` にあって `src_customers` にない顧客は、`is_deleted` を `true` にする。行は消さず、ほかの列（`updated_at` を含む）も変えない
  - `src_customers` にない顧客のうち、すでに `is_deleted` が `true` のものは、そのまま
answers:
  postgres: |
    INSERT INTO dw_customers (customer_id, name, email, prefecture, is_deleted, updated_at)
    SELECT customer_id, name, email, prefecture, false, updated_at
    FROM src_customers
    ON CONFLICT (customer_id) DO UPDATE SET
      name = EXCLUDED.name,
      email = EXCLUDED.email,
      prefecture = EXCLUDED.prefecture,
      is_deleted = false,
      updated_at = EXCLUDED.updated_at;

    UPDATE dw_customers AS d
    SET is_deleted = true
    WHERE NOT EXISTS (
      SELECT 1 FROM src_customers AS s WHERE s.customer_id = d.customer_id
    )
check: |
  SELECT customer_id, name, email, prefecture, is_deleted, updated_at
  FROM dw_customers
  ORDER BY customer_id
wrongAnswers:
  - sql: |
      INSERT INTO dw_customers (customer_id, name, email, prefecture, is_deleted, updated_at)
      SELECT customer_id, name, email, prefecture, false, updated_at
      FROM src_customers
      ON CONFLICT (customer_id) DO UPDATE SET
        name = EXCLUDED.name,
        email = EXCLUDED.email,
        prefecture = EXCLUDED.prefecture,
        is_deleted = false,
        updated_at = EXCLUDED.updated_at
    reason: '追加と更新だけで、基幹で削除された顧客を反映していない。`src_customers` にない顧客は `is_deleted` が `false` のまま残り、すでにいない顧客が有効な顧客として集計に混ざる'
  - sql: |
      INSERT INTO dw_customers (customer_id, name, email, prefecture, is_deleted, updated_at)
      SELECT customer_id, name, email, prefecture, false, updated_at
      FROM src_customers
      ON CONFLICT (customer_id) DO UPDATE SET
        name = EXCLUDED.name,
        email = EXCLUDED.email,
        prefecture = EXCLUDED.prefecture,
        is_deleted = false,
        updated_at = EXCLUDED.updated_at;

      DELETE FROM dw_customers AS d
      WHERE NOT EXISTS (
        SELECT 1 FROM src_customers AS s WHERE s.customer_id = d.customer_id
      )
    reason: '基幹で削除された顧客の行を物理的に消している。「`is_deleted` を `true` にして残す」約束なので、`DELETE` ではなく `UPDATE` にする'
  - sql: |
      INSERT INTO dw_customers (customer_id, name, email, prefecture, is_deleted, updated_at)
      SELECT customer_id, name, email, prefecture, false, updated_at
      FROM src_customers
      ON CONFLICT (customer_id) DO UPDATE SET
        name = EXCLUDED.name,
        email = EXCLUDED.email,
        prefecture = EXCLUDED.prefecture,
        updated_at = EXCLUDED.updated_at;

      UPDATE dw_customers AS d
      SET is_deleted = true
      WHERE NOT EXISTS (
        SELECT 1 FROM src_customers AS s WHERE s.customer_id = d.customer_id
      )
    reason: '更新のときに `is_deleted` を `false` に戻していない。過去に論理削除された顧客が `src_customers` に戻ってきても、削除済みのままになる'
hints:
  - '追加と更新は `INSERT INTO ... SELECT ... FROM src_customers ON CONFLICT (customer_id) DO UPDATE SET ...` の 1 文で書けます。`DO UPDATE` の中でも `is_deleted = false` を指定します。'
  - '`src_customers` にない顧客は、`UPDATE dw_customers SET is_deleted = true WHERE NOT EXISTS (SELECT 1 FROM src_customers ...)` で見つけます。'
---

## 解説

### 考え方

取り込み元が「今日時点の全件」を渡してくる場合、変更の記録はなく、取り込み先との差を自分で見つける必要があります。全件との差は 3 通りです。取り込み元にだけある行は追加、両方にある行は更新、取り込み先にだけある行は削除（ここでは論理削除）です。

### 模範解答の説明

```sql
INSERT INTO dw_customers (customer_id, name, email, prefecture, is_deleted, updated_at)
SELECT customer_id, name, email, prefecture, false, updated_at
FROM src_customers
ON CONFLICT (customer_id) DO UPDATE SET
  name = EXCLUDED.name, email = EXCLUDED.email, prefecture = EXCLUDED.prefecture,
  is_deleted = false, updated_at = EXCLUDED.updated_at;

UPDATE dw_customers AS d
SET is_deleted = true
WHERE NOT EXISTS (
  SELECT 1 FROM src_customers AS s WHERE s.customer_id = d.customer_id
)
```

- 1 文目で、`src_customers` の全員を追加・更新します。`DO UPDATE` の中でも `is_deleted = false` にするので、過去に論理削除された顧客（サンプルデータでは顧客 14）が `src_customers` に戻ってきたら、削除が取り消されます。
- 2 文目で、`src_customers` にいない顧客の `is_deleted` を `true` にします。サンプルデータでは、顧客 12 と 13 です。行は消さず、`updated_at` も変えません。
- 結果は、`dw_customers` が 15 行から 18 行（新しい顧客 3 人が増える）になります。

### 実務での使いどころと注意点

- 第 1 問の洗い替えと違い、削除された顧客の行が残るので、過去の注文などから顧客をたどれます。
- 「ここにない」を調べるときは、`NOT EXISTS` が安全です。`NOT IN (サブクエリ)` は、サブクエリの結果に NULL が 1 つでもあると、結果が 1 行も返らなくなります。
- 全件を渡す取り込み元で、一時的に空や欠けたデータが届くと、全員を削除扱いにしてしまいます。実務では、件数の急な減少を検知して処理を止める確認を入れます。

### よくある間違い

- **追加と更新だけで終える**: 基幹で削除された顧客が、有効なまま残ります。
- **`DELETE` で行を消す**: 論理削除の約束を破ります。
- **更新で `is_deleted` を戻さない**: 戻ってきた顧客が削除済みのままになります。

### 方言メモ

MySQL では 1 文目を `INSERT ... ON DUPLICATE KEY UPDATE` で書きます。2 文目の `UPDATE ... WHERE NOT EXISTS (...)` は、そのまま使えます（MySQL では、同じ表を `WHERE` のサブクエリで読みながら更新することに制限がありますが、ここでは別の表 `src_customers` を読むだけなので問題ありません）。

