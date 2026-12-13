---
title: ウォーターマークで増分ロード
course: etl
order: 5
difficulty: medium
dataset: warehouse
ordered: true
tags: [ON CONFLICT DO UPDATE, UPSERT, ウォーターマーク, 増分ロード, ETL]
statement: |
  基幹システムの注文 `src_orders` を、DWH の `dw_orders` に増分で取り込みます。前回までに取り込んだ時点は、`etl_watermarks` の `table_name` が `'dw_orders'` の行の `last_loaded_at` に入っています。

  - `src_orders` のうち、`updated_at` が `'dw_orders'` のウォーターマークより新しい（`>`。同じ時刻は取り込み済みとみなす）行だけを、`dw_orders` に反映する
  - `dw_orders` にない注文（`order_id` が新しい）は追加し、すでにある注文は 5 つの列（`customer_id`、`order_date`、`status`、`amount`、`updated_at`）をすべて新しい内容に更新する
  - 反映したあと、`etl_watermarks` の `'dw_orders'` の `last_loaded_at` を、`dw_orders` の `updated_at` の最大値に更新する（`'agg_daily_sales'` の行は変更しない）
answers:
  postgres: |
    INSERT INTO dw_orders (order_id, customer_id, order_date, status, amount, updated_at)
    SELECT order_id, customer_id, order_date, status, amount, updated_at
    FROM src_orders
    WHERE updated_at > (
      SELECT last_loaded_at FROM etl_watermarks WHERE table_name = 'dw_orders'
    )
    ON CONFLICT (order_id) DO UPDATE SET
      customer_id = EXCLUDED.customer_id,
      order_date = EXCLUDED.order_date,
      status = EXCLUDED.status,
      amount = EXCLUDED.amount,
      updated_at = EXCLUDED.updated_at;

    UPDATE etl_watermarks
    SET last_loaded_at = (SELECT MAX(updated_at) FROM dw_orders)
    WHERE table_name = 'dw_orders'
check: |
  SELECT
    order_id, customer_id, order_date, status, amount, updated_at,
    (SELECT last_loaded_at FROM etl_watermarks WHERE table_name = 'dw_orders') AS watermark
  FROM dw_orders
  ORDER BY order_id
wrongAnswers:
  - sql: |
      INSERT INTO dw_orders (order_id, customer_id, order_date, status, amount, updated_at)
      SELECT order_id, customer_id, order_date, status, amount, updated_at
      FROM src_orders
      WHERE updated_at > (
        SELECT last_loaded_at FROM etl_watermarks WHERE table_name = 'dw_orders'
      )
      ON CONFLICT (order_id) DO NOTHING;

      UPDATE etl_watermarks
      SET last_loaded_at = (SELECT MAX(updated_at) FROM dw_orders)
      WHERE table_name = 'dw_orders'
    reason: '`DO NOTHING` では、すでにある注文が更新されない。状態が変わった注文（キャンセルなど）が `dw_orders` に古いまま残り、ウォーターマークだけが進むので、次回以降も直らない'
  - sql: |
      INSERT INTO dw_orders (order_id, customer_id, order_date, status, amount, updated_at)
      SELECT order_id, customer_id, order_date, status, amount, updated_at
      FROM src_orders
      WHERE updated_at > (
        SELECT last_loaded_at FROM etl_watermarks WHERE table_name = 'dw_orders'
      )
      ON CONFLICT (order_id) DO UPDATE SET
        customer_id = EXCLUDED.customer_id,
        order_date = EXCLUDED.order_date,
        status = EXCLUDED.status,
        amount = EXCLUDED.amount,
        updated_at = EXCLUDED.updated_at
    reason: 'ウォーターマークを更新していない。次回の取り込みでも同じ時点から読み直すことになり、毎回同じ行を再処理してしまう（増分ロードにならない）'
  - sql: |
      INSERT INTO dw_orders (order_id, customer_id, order_date, status, amount, updated_at)
      SELECT order_id, customer_id, order_date, status, amount, updated_at
      FROM src_orders
      WHERE updated_at > (
        SELECT last_loaded_at FROM etl_watermarks WHERE table_name = 'dw_orders'
      )
      ON CONFLICT (order_id) DO UPDATE SET
        customer_id = EXCLUDED.customer_id,
        order_date = EXCLUDED.order_date,
        status = EXCLUDED.status,
        amount = EXCLUDED.amount,
        updated_at = EXCLUDED.updated_at;

      UPDATE etl_watermarks
      SET last_loaded_at = TIMESTAMP '2025-10-01 00:00:00'
      WHERE table_name = 'dw_orders'
    reason: 'ウォーターマークを「今日の 0 時」にしている。ウォーターマークは「取り込んだ行の `updated_at` の最大値」でなければならない。実行日時や今日の日付にすると、取り込んだ行より新しい時刻に進んでしまい、その間に更新された行を次回読み飛ばす'
hints:
  - '`INSERT ... SELECT ... WHERE updated_at > (SELECT last_loaded_at FROM etl_watermarks WHERE ...)` に、`ON CONFLICT (order_id) DO UPDATE SET ...` を付けます。更新後の値は `EXCLUDED.列名` で参照できます。'
  - 'ウォーターマークの更新は `UPDATE etl_watermarks SET last_loaded_at = (SELECT MAX(updated_at) FROM dw_orders) WHERE table_name = ...` です。取り込みを済ませたあとで実行します。'
---

## 解説

### 考え方

毎回、取り込み元の全件を読むのは無駄が大きいので、「前回どこまで取り込んだか」をウォーターマーク（高水位標）として記録しておき、それより新しい行だけを取り込みます。新しい注文は追加し、すでにある注文は更新する必要があるので、追加と更新を一度に行う UPSERT（`INSERT ... ON CONFLICT DO UPDATE`）を使います。

### 模範解答の説明

```sql
INSERT INTO dw_orders (order_id, customer_id, order_date, status, amount, updated_at)
SELECT order_id, customer_id, order_date, status, amount, updated_at
FROM src_orders
WHERE updated_at > (SELECT last_loaded_at FROM etl_watermarks WHERE table_name = 'dw_orders')
ON CONFLICT (order_id) DO UPDATE SET
  customer_id = EXCLUDED.customer_id,
  order_date = EXCLUDED.order_date,
  status = EXCLUDED.status,
  amount = EXCLUDED.amount,
  updated_at = EXCLUDED.updated_at;

UPDATE etl_watermarks
SET last_loaded_at = (SELECT MAX(updated_at) FROM dw_orders)
WHERE table_name = 'dw_orders'
```

- ウォーターマークは `2025-09-30 23:00:00` です。`src_orders` 34 行のうち、これより新しい 6 行が対象で、3 行は新しい注文（追加）、3 行はすでにある注文の更新です。
- `updated_at` がちょうどウォーターマークと同じ注文（1111）は、前回すでに取り込んだものなので `>` で除かれます。`>=` にすると、毎回同じ行をもう一度処理することになります。
- `EXCLUDED` は、入れようとした行（衝突した新しい側の値）を指す特別な名前です。
- 最後にウォーターマークを `dw_orders` の `updated_at` の最大値（`2025-10-01 08:00:00`）に進めます。結果は `dw_orders` が 31 行から 34 行になります。

### 実務での使いどころと注意点

- ウォーターマークは「取り込んだ行の `updated_at` の最大値」にします。実行した時刻や今日の日付にすると、取り込み中や直後に更新された行を、次回読み飛ばすことがあります。
- ウォーターマークの更新は、取り込みが成功したあとに行います。実務では、取り込みとウォーターマークの更新を同じトランザクションにします。
- 状態が変わった注文（キャンセルなど）は、`updated_at` が新しくなって届きます。`DO NOTHING` にすると、これが反映されません。

### よくある間違い

- **`DO NOTHING` にする**: すでにある注文が更新されません。
- **ウォーターマークを更新しない**: 毎回同じ行を再処理し、増分ロードになりません。
- **ウォーターマークを実行日時にする**: 取り込んだ最大値より先に進み、間の行を取りこぼします。

### 方言メモ

MySQL では `INSERT ... ON DUPLICATE KEY UPDATE 列 = VALUES(列), ...` と書きます（8.0.20 以降は `VALUES()` の代わりに、行の別名を付けて参照する書き方が推奨されます）。`ON DUPLICATE KEY` は、主キーか一意キーが衝突したときに働きます。

