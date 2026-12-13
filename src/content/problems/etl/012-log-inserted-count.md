---
title: 取り込んだ件数をログテーブルに記録する
course: etl
order: 12
difficulty: hard
dataset: warehouse
ordered: true
tags: [INSERT RETURNING, CTE, ON CONFLICT DO NOTHING, ログテーブル, ETL]
statement: |
  実務の取り込みでは、「今日は何件入ったか」を毎回ログテーブルに残します。件数が急に減ったり 0 件になったりすると、送り元の障害に気づけるからです。ログの件数は、取り込みの実行結果と食い違わないよう、実際に入った行から数えます。

  `src_orders` の全件を `dw_orders` に流し込み、実際に追加された件数をログに記録してください。

  - 最初に、ログテーブル `etl_run_log` を作る。列は `table_name`（`TEXT`、`NOT NULL`）、`inserted_count`（`INTEGER`、`NOT NULL`）、`run_date`（`DATE`、`NOT NULL`）の 3 列
  - `src_orders` の全件を `dw_orders` に入れる。`dw_orders` にすでにある `order_id` の行は、何も変えずにそのまま残す（上書きしない）
  - `etl_run_log` に 1 行入れる。`table_name` は `'dw_orders'`、`inserted_count` は今回の実行で `dw_orders` に実際に追加された行数、`run_date` は `2025-10-01`
  - 追加された行が 0 件でも、`inserted_count` が 0 の行を 1 行入れる
answers:
  postgres: |
    CREATE TABLE etl_run_log (
      table_name      TEXT NOT NULL,
      inserted_count  INTEGER NOT NULL,
      run_date        DATE NOT NULL
    );
    WITH inserted AS (
      INSERT INTO dw_orders (order_id, customer_id, order_date, status, amount, updated_at)
      SELECT order_id, customer_id, order_date, status, amount, updated_at
      FROM src_orders
      ON CONFLICT (order_id) DO NOTHING
      RETURNING order_id
    )
    INSERT INTO etl_run_log (table_name, inserted_count, run_date)
    SELECT 'dw_orders', COUNT(*), DATE '2025-10-01'
    FROM inserted;
check: |
  SELECT
    order_id, customer_id, order_date, status, amount, updated_at,
    (SELECT STRING_AGG(table_name || ':' || inserted_count || ':' || run_date, ',') FROM etl_run_log) AS run_log
  FROM dw_orders
  ORDER BY order_id
wrongAnswers:
  - sql: |
      CREATE TABLE etl_run_log (
        table_name      TEXT NOT NULL,
        inserted_count  INTEGER NOT NULL,
        run_date        DATE NOT NULL
      );
      INSERT INTO dw_orders (order_id, customer_id, order_date, status, amount, updated_at)
      SELECT order_id, customer_id, order_date, status, amount, updated_at
      FROM src_orders
      ON CONFLICT (order_id) DO NOTHING;
      INSERT INTO etl_run_log (table_name, inserted_count, run_date)
      SELECT 'dw_orders', COUNT(*), DATE '2025-10-01'
      FROM src_orders;
    reason: '`src_orders` の件数（取り込み元の全件）を数えているため、すでに `dw_orders` にあって何もしなかった行まで件数に含まれる。ログに残すのは実際に追加された行数で、`RETURNING` で受け取った行から数える'
  - sql: |
      CREATE TABLE etl_run_log (
        table_name      TEXT NOT NULL,
        inserted_count  INTEGER NOT NULL,
        run_date        DATE NOT NULL
      );
      WITH inserted AS (
        INSERT INTO dw_orders (order_id, customer_id, order_date, status, amount, updated_at)
        SELECT order_id, customer_id, order_date, status, amount, updated_at
        FROM src_orders
        ON CONFLICT (order_id) DO NOTHING
        RETURNING order_id
      )
      INSERT INTO etl_run_log (table_name, inserted_count, run_date)
      SELECT 'dw_orders', 1, DATE '2025-10-01'
      FROM inserted;
    reason: '`inserted_count` に固定の値（1）を入れていて、実際に追加された件数を記録していない。`inserted` の行数は `COUNT(*)` で数える'
  - sql: |
      CREATE TABLE etl_run_log (
        table_name      TEXT NOT NULL,
        inserted_count  INTEGER NOT NULL,
        run_date        DATE NOT NULL
      );
      INSERT INTO dw_orders (order_id, customer_id, order_date, status, amount, updated_at)
      SELECT order_id, customer_id, order_date, status, amount, updated_at
      FROM src_orders
      ON CONFLICT (order_id) DO NOTHING;
      INSERT INTO etl_run_log (table_name, inserted_count, run_date)
      SELECT 'dw_orders', COUNT(*), DATE '2025-10-01'
      FROM src_orders
      WHERE updated_at > (SELECT last_loaded_at FROM etl_watermarks WHERE table_name = 'dw_orders');
    reason: 'ウォーターマークより新しい行の数を数えている。これは「更新があった行」の数で、既存の注文の状態が変わった行（追加されていない行）も含むので、実際に追加された件数と合わない'
hints:
  - '「すでにある行は何もしない」は `INSERT ... ON CONFLICT (order_id) DO NOTHING` です。`ON CONFLICT DO NOTHING` では追加されなかった行は `RETURNING` に出ません。'
  - '`WITH inserted AS (INSERT ... RETURNING order_id) INSERT INTO etl_run_log SELECT ..., COUNT(*), ... FROM inserted` のように、`INSERT` を CTE に入れ、`RETURNING` で返った行を数えます。'
---

## 解説

### 考え方

取り込みの件数を、取り込み元の件数から計算してログに書くと、実際の結果とずれることがあります（重複で飛ばした行、エラーで入らなかった行など）。正しいログは、実際にテーブルに入った行から数えたものです。PostgreSQL では、`INSERT ... RETURNING` で入った行を受け取り、それを CTE として次の `INSERT` に渡せます。

### 模範解答の説明

```sql
WITH inserted AS (
  INSERT INTO dw_orders (...)
  SELECT ... FROM src_orders
  ON CONFLICT (order_id) DO NOTHING
  RETURNING order_id
)
INSERT INTO etl_run_log (table_name, inserted_count, run_date)
SELECT 'dw_orders', COUNT(*), DATE '2025-10-01'
FROM inserted;
```

- `INSERT ... RETURNING` を `WITH` の中に書けます。実際に追加された行だけが `inserted` に入ります（`DO NOTHING` で飛ばした行は入りません）。
- `COUNT(*)` は、`inserted` が空でも 1 行（0）を返します。0 件の日も、ログに 0 と残せます。
- 取り込みとログの記録が 1 つの文なので、取り込みだけ成功してログが残らない、という状態になりません。

サンプルデータでは、`src_orders` の 34 行のうち、31 行は `dw_orders` にすでにあり、新しい注文 3 件（1113・1114・1115）だけが追加されます。ログには `dw_orders:3:2025-10-01` が 1 行入ります。状態が変わった注文（1102 など）は、この問題では上書きしません。

### よくある間違い

- **取り込み元の件数をそのままログに書く**: 実際に入った件数と食い違います。
- **別の文で件数を数え直す**: 取り込みとの間に別の更新が入ると、ずれる可能性があります。

### 方言メモ

MySQL には `INSERT ... RETURNING` も、`INSERT` を含む CTE もありません（MariaDB には `RETURNING` があります）。MySQL では `ROW_COUNT()` で直前の文の影響行数を取るか、アプリ側で件数を受け取ってログに書きます。`ON CONFLICT DO NOTHING` の代わりには `INSERT IGNORE` を使います。
