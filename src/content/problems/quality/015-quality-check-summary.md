---
title: 品質チェックのサマリー表
course: quality
order: 15
difficulty: medium
dataset: staging
ordered: true
tags: [UNION ALL, CASE, COUNT, データ品質]
statement: |
  実務では、毎朝の取り込みのあとに複数の品質チェックの結果を 1 つの表にまとめ、日次レポートとして送ります。次の 6 つのチェックについて、違反の件数を 1 つの表にまとめてください。

  - `customer_id_null`: `stg_customers` で `customer_id` が NULL の行数
  - `email_missing`: `stg_customers` で `email` が NULL、または空文字・空白だけの行数
  - `status_invalid`: `stg_orders` で `status` が NULL、または `'paid'`・`'shipped'`・`'cancelled'`（この綴りと完全に一致するもの）以外の行数
  - `order_future_date`: `stg_orders` で `order_date` が `2025-10-01` より後の行数（`order_date` が NULL の行は数えない）
  - `item_out_of_range`: `stg_order_items` で `quantity` が 0 以下、または `unit_price` が負の行数（NULL の列は範囲外とみなさない）
  - `order_negative_total`: `stg_orders` で `total_amount` が負（0 未満）の行数（`total_amount` が NULL の行は数えない）
  - 出力する列は `check_name`、`violation_count`（違反の行数）、`result` の 3 列（この順）
  - `result` は、`violation_count` が 0 なら `'OK'`、1 以上なら `'NG'`
  - 違反が 0 件のチェックも 1 行として出力する
  - 並び順は `check_name` の昇順
answers:
  postgres: |
    WITH checks AS (
      SELECT 'customer_id_null' AS check_name, COUNT(*) AS violation_count
      FROM stg_customers
      WHERE customer_id IS NULL
      UNION ALL
      SELECT 'email_missing', COUNT(*)
      FROM stg_customers
      WHERE email IS NULL OR TRIM(email) = ''
      UNION ALL
      SELECT 'status_invalid', COUNT(*)
      FROM stg_orders
      WHERE status IS NULL OR status NOT IN ('paid', 'shipped', 'cancelled')
      UNION ALL
      SELECT 'order_future_date', COUNT(*)
      FROM stg_orders
      WHERE order_date > DATE '2025-10-01'
      UNION ALL
      SELECT 'item_out_of_range', COUNT(*)
      FROM stg_order_items
      WHERE quantity <= 0 OR unit_price < 0
      UNION ALL
      SELECT 'order_negative_total', COUNT(*)
      FROM stg_orders
      WHERE total_amount < 0
    )
    SELECT
      check_name,
      violation_count,
      CASE WHEN violation_count = 0 THEN 'OK' ELSE 'NG' END AS result
    FROM checks
    ORDER BY check_name
wrongAnswers:
  - sql: |
      SELECT 'customer_id_null' AS check_name, COUNT(*) AS violation_count,
             CASE WHEN COUNT(*) = 0 THEN 'OK' ELSE 'NG' END AS result
      FROM stg_customers WHERE customer_id IS NULL
      UNION ALL
      SELECT 'email_missing', COUNT(*), CASE WHEN COUNT(*) = 0 THEN 'OK' ELSE 'NG' END
      FROM stg_customers WHERE email IS NULL OR TRIM(email) = ''
      UNION ALL
      SELECT 'status_invalid', COUNT(*), CASE WHEN COUNT(*) = 0 THEN 'OK' ELSE 'NG' END
      FROM stg_orders WHERE status NOT IN ('paid', 'shipped', 'cancelled')
      UNION ALL
      SELECT 'order_future_date', COUNT(*), CASE WHEN COUNT(*) = 0 THEN 'OK' ELSE 'NG' END
      FROM stg_orders WHERE order_date > DATE '2025-10-01'
      UNION ALL
      SELECT 'item_out_of_range', COUNT(*), CASE WHEN COUNT(*) = 0 THEN 'OK' ELSE 'NG' END
      FROM stg_order_items WHERE quantity <= 0 OR unit_price < 0
      UNION ALL
      SELECT 'order_negative_total', COUNT(*), CASE WHEN COUNT(*) = 0 THEN 'OK' ELSE 'NG' END
      FROM stg_orders WHERE total_amount < 0
      ORDER BY check_name
    reason: '`status NOT IN (...)` は `status` が NULL の行で真にならないので、NULL の注文が `status_invalid` の件数から漏れる。NULL は `OR status IS NULL` で別に数える必要がある'
  - sql: |
      SELECT 'customer_id_null' AS check_name, COUNT(customer_id) AS violation_count,
             CASE WHEN COUNT(customer_id) = 0 THEN 'OK' ELSE 'NG' END AS result
      FROM stg_customers WHERE customer_id IS NULL
      UNION ALL
      SELECT 'email_missing', COUNT(*), CASE WHEN COUNT(*) = 0 THEN 'OK' ELSE 'NG' END
      FROM stg_customers WHERE email IS NULL OR TRIM(email) = ''
      UNION ALL
      SELECT 'status_invalid', COUNT(*), CASE WHEN COUNT(*) = 0 THEN 'OK' ELSE 'NG' END
      FROM stg_orders WHERE status IS NULL OR status NOT IN ('paid', 'shipped', 'cancelled')
      UNION ALL
      SELECT 'order_future_date', COUNT(*), CASE WHEN COUNT(*) = 0 THEN 'OK' ELSE 'NG' END
      FROM stg_orders WHERE order_date > DATE '2025-10-01'
      UNION ALL
      SELECT 'item_out_of_range', COUNT(*), CASE WHEN COUNT(*) = 0 THEN 'OK' ELSE 'NG' END
      FROM stg_order_items WHERE quantity <= 0 OR unit_price < 0
      UNION ALL
      SELECT 'order_negative_total', COUNT(*), CASE WHEN COUNT(*) = 0 THEN 'OK' ELSE 'NG' END
      FROM stg_orders WHERE total_amount < 0
      ORDER BY check_name
    reason: '`COUNT(customer_id)` は NULL を数えない。NULL の行を数えるチェックなのに、結果が常に 0（`OK`）になる'
  - sql: |
      SELECT check_name, COUNT(*) AS violation_count,
             CASE WHEN COUNT(*) = 0 THEN 'OK' ELSE 'NG' END AS result
      FROM (
        SELECT 'customer_id_null' AS check_name FROM stg_customers WHERE customer_id IS NULL
        UNION ALL
        SELECT 'email_missing' FROM stg_customers WHERE email IS NULL OR TRIM(email) = ''
        UNION ALL
        SELECT 'status_invalid' FROM stg_orders WHERE status IS NULL OR status NOT IN ('paid', 'shipped', 'cancelled')
        UNION ALL
        SELECT 'order_future_date' FROM stg_orders WHERE order_date > DATE '2025-10-01'
        UNION ALL
        SELECT 'item_out_of_range' FROM stg_order_items WHERE quantity <= 0 OR unit_price < 0
        UNION ALL
        SELECT 'order_negative_total' FROM stg_orders WHERE total_amount < 0
      ) v
      GROUP BY check_name
      ORDER BY check_name
    reason: '違反の行を集めてから `GROUP BY` で数えると、違反が 0 件のチェックは集める段階で 1 行もないため、結果から行ごと消える（`OK` の行が出ない）'
hints:
  - 'チェックごとに `SELECT ''名前'', COUNT(*) FROM ... WHERE 違反の条件` を書き、`UNION ALL` で縦に並べます。'
  - '`COUNT(*)` は 0 件でも 1 行（0）を返すので、違反がないチェックも行が消えません。`result` は外側の `SELECT` で `CASE` を使います。'
---

## 解説

### 考え方

品質チェックは、1 つずつ別のクエリで流すと結果を見る手間が増えます。チェックごとに「名前と違反件数」の同じ形の SELECT を作り、`UNION ALL` で縦に並べると、1 つの表で全体の状態がわかります。

### 模範解答の説明

```sql
WITH checks AS (
  SELECT 'customer_id_null' AS check_name, COUNT(*) AS violation_count
  FROM stg_customers WHERE customer_id IS NULL
  UNION ALL
  ...
)
SELECT check_name, violation_count,
       CASE WHEN violation_count = 0 THEN 'OK' ELSE 'NG' END AS result
FROM checks
ORDER BY check_name
```

- 各チェックは `WHERE` に違反の条件を書いて `COUNT(*)` で数えます。集計関数だけの `SELECT` は、条件に合う行が 0 件でも 1 行（0）を返します。
- `UNION ALL` は行をそのまま積みます。`UNION` だと、件数と名前がたまたま同じ行が消える心配がありますし、重複を取り除く分の無駄もあります。
- `OK` / `NG` の判定は、集めたあとの `CASE` 1 か所に書けば、チェックを増やしても直す場所が増えません。

サンプルデータでは、`customer_id_null` が 2、`email_missing` が 3、`status_invalid` が 3、`order_future_date` が 2、`item_out_of_range` が 4 で `NG`、`order_negative_total` だけが 0 で `OK` です。違反のない `order_negative_total` の行も消えずに出ているかを確かめてください。

### よくある間違い

- **NULL の扱いを忘れる**: `NOT IN` は NULL の行で真にならないため、NULL を別に数えます。
- **`COUNT(列)` を使う**: NULL の行は数えられません。
- **違反の行を集めてから `GROUP BY` で数える**: 違反が 0 件のチェックは、集める段階で 1 行もないので、結果から行ごと消えます（`OK` の行が出ない）。

実務では、`NG` が 1 つでもあれば担当者に通知し、日付を付けて履歴テーブルに保存して推移を見ます。

### 方言メモ

`UNION ALL`・`CASE`・`COUNT` は MySQL でも同じ書き方です。
