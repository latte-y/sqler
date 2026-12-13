---
title: 取り込みの鮮度
course: quality
order: 10
difficulty: medium
dataset: staging
ordered: true
tags: [EXTRACT, UNION ALL, 日付, データ品質]
statement: |
  3 つのテーブルについて、最後にデータを取り込んだ日時と、基準日時からどれだけ経過しているかを調べてください。基準日時は `2025-10-01 06:00:00` とします。

  - 対象は `stg_customers`、`stg_orders`、`stg_order_items` の 3 テーブル。各テーブルの最終取り込み日時は `loaded_at` の最大値
  - 出力する列は `table_name`（テーブル名）、`last_loaded_at`（最終取り込み日時）、`hours_since`（基準日時までの経過時間。時間単位の整数で、端数は切り捨て）、`is_stale`（経過時間が 24 時間以上なら true、それ未満なら false）の 4 列（この順）
  - `is_stale` は、切り捨てる前の経過時間で判定する（ちょうど 24 時間は true）
  - 並び順は `table_name` の昇順
answers:
  postgres: |
    WITH last_loaded AS (
      SELECT 'stg_customers' AS table_name, MAX(loaded_at) AS last_loaded_at FROM stg_customers
      UNION ALL
      SELECT 'stg_orders', MAX(loaded_at) FROM stg_orders
      UNION ALL
      SELECT 'stg_order_items', MAX(loaded_at) FROM stg_order_items
    )
    SELECT
      table_name,
      last_loaded_at,
      FLOOR(EXTRACT(EPOCH FROM (TIMESTAMP '2025-10-01 06:00:00' - last_loaded_at)) / 3600)::INTEGER AS hours_since,
      EXTRACT(EPOCH FROM (TIMESTAMP '2025-10-01 06:00:00' - last_loaded_at)) >= 24 * 3600 AS is_stale
    FROM last_loaded
    ORDER BY table_name
wrongAnswers:
  - sql: |
      WITH last_loaded AS (
        SELECT 'stg_customers' AS table_name, MIN(loaded_at) AS last_loaded_at FROM stg_customers
        UNION ALL
        SELECT 'stg_orders', MIN(loaded_at) FROM stg_orders
        UNION ALL
        SELECT 'stg_order_items', MIN(loaded_at) FROM stg_order_items
      )
      SELECT
        table_name,
        last_loaded_at,
        FLOOR(EXTRACT(EPOCH FROM (TIMESTAMP '2025-10-01 06:00:00' - last_loaded_at)) / 3600)::INTEGER AS hours_since,
        EXTRACT(EPOCH FROM (TIMESTAMP '2025-10-01 06:00:00' - last_loaded_at)) >= 24 * 3600 AS is_stale
      FROM last_loaded
      ORDER BY table_name
    reason: '`MIN` は最も古い取り込みを返す。知りたいのは「最後に取り込んだ日時」なので `MAX` を使う。`MIN` だと、直近に取り込まれていても古いと判定される'
  - sql: |
      WITH last_loaded AS (
        SELECT 'stg_customers' AS table_name, MAX(loaded_at) AS last_loaded_at FROM stg_customers
        UNION ALL
        SELECT 'stg_orders', MAX(loaded_at) FROM stg_orders
        UNION ALL
        SELECT 'stg_order_items', MAX(loaded_at) FROM stg_order_items
      )
      SELECT
        table_name,
        last_loaded_at,
        ROUND(EXTRACT(EPOCH FROM (TIMESTAMP '2025-10-01 06:00:00' - last_loaded_at)) / 3600)::INTEGER AS hours_since,
        EXTRACT(EPOCH FROM (TIMESTAMP '2025-10-01 06:00:00' - last_loaded_at)) >= 24 * 3600 AS is_stale
      FROM last_loaded
      ORDER BY table_name
    reason: '`ROUND` は四捨五入なので、30 分以上の端数が切り上がり、経過時間が実際より大きく出る。端数は切り捨てるので `FLOOR` を使う'
  - sql: |
      WITH last_loaded AS (
        SELECT 'stg_customers' AS table_name, MAX(loaded_at) AS last_loaded_at FROM stg_customers
        UNION ALL
        SELECT 'stg_orders', MAX(loaded_at) FROM stg_orders
        UNION ALL
        SELECT 'stg_order_items', MAX(loaded_at) FROM stg_order_items
      )
      SELECT
        table_name,
        last_loaded_at,
        FLOOR(EXTRACT(EPOCH FROM (TIMESTAMP '2025-10-01 06:00:00' - last_loaded_at)) / 3600)::INTEGER AS hours_since,
        EXTRACT(EPOCH FROM (TIMESTAMP '2025-10-01 06:00:00' - last_loaded_at)) > 24 * 3600 AS is_stale
      FROM last_loaded
      ORDER BY table_name
    reason: '`is_stale` の判定が `>`（24 時間を超える）になっていて、ちょうど 24 時間のテーブルが古いと判定されない。「24 時間以上」なので `>=`'
hints:
  - '3 つのテーブルの `MAX(loaded_at)` を `UNION ALL` で縦に並べた一覧を作り、そこから経過時間を計算します。'
  - '時刻の差は、`EXTRACT(EPOCH FROM (時刻 - 時刻))` で秒数になります。3600 で割って `FLOOR` で切り捨てます。'
---

## 解説

### 考え方

毎朝取り込むデータが止まっていないかは、各テーブルの最終取り込み日時を見ればわかります。基準の時刻から一定時間以上たっていれば、取り込みが止まっている（鮮度が落ちている）と判断します。

### 模範解答の説明

```sql
WITH last_loaded AS (
  SELECT 'stg_customers' AS table_name, MAX(loaded_at) AS last_loaded_at FROM stg_customers
  UNION ALL
  SELECT 'stg_orders', MAX(loaded_at) FROM stg_orders
  UNION ALL
  SELECT 'stg_order_items', MAX(loaded_at) FROM stg_order_items
)
SELECT
  table_name,
  last_loaded_at,
  FLOOR(EXTRACT(EPOCH FROM (TIMESTAMP '2025-10-01 06:00:00' - last_loaded_at)) / 3600)::INTEGER AS hours_since,
  EXTRACT(EPOCH FROM (TIMESTAMP '2025-10-01 06:00:00' - last_loaded_at)) >= 24 * 3600 AS is_stale
FROM last_loaded
ORDER BY table_name
```

- `last_loaded` で、3 つのテーブルの最終取り込み日時（`MAX(loaded_at)`）を縦に並べます。
- 時刻どうしの引き算は間隔（`interval`）になります。`EXTRACT(EPOCH FROM ...)` で秒数に直し、3600 で割ると時間になります。
- `FLOOR` で端数を切り捨て、整数にします。`is_stale` は、切り捨てる前の秒数で 24 時間（`24 * 3600` 秒）以上かどうかを判定します。

サンプルデータでは、顧客が 2 時間、注文が 0 時間、注文明細が 48 時間で、`is_stale` が true になるのは注文明細だけです。

### 切り捨ての前で判定する理由

23 時間 59 分のテーブルは、切り捨てると `hours_since` は 23 になり、判定は false です。逆に、四捨五入すると 24 になってしまい、実際にはまだ 24 時間たっていないのに「古い」と判定されます。時間の単位に丸めた値ではなく、元の秒数で比べるほうが安全です。

### よくある間違い

- **`MIN` を使う**: 「最後に取り込んだ日時」は最大値です。
- **`ROUND` を使う**: 端数が切り上がり、経過時間が実際より長く出ます。
- **境界を取り違える**: 「24 時間以上」はちょうど 24 時間も含みます。

実務では、このチェックを取り込みのたびに（あるいは定期的に）自動で流し、`is_stale` が true のテーブルがあれば通知します。

### 方言メモ

`EXTRACT(EPOCH FROM ...)` は PostgreSQL の書き方です。MySQL では `TIMESTAMPDIFF(SECOND, 開始, 終了)` のように、秒数や時間数を直接求められます。
