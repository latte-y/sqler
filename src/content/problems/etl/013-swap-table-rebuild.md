---
title: テーブルを入れ替えて集計を更新する
course: etl
order: 13
difficulty: medium
dataset: warehouse
ordered: true
tags: [RENAME, テーブル入れ替え, CREATE TABLE, トランザクション, ETL]
statement: |
  日別の売上集計 `agg_daily_sales` は、レポートの画面から常に読まれています。そのため、`DELETE` してから `INSERT` する方法だと、作り直している途中の「空の表」や「半分だけ入った表」を読まれてしまうことがあります。実務では、新しい表を別名で作り終えてから、名前を入れ替えて切り替えます。

  `dw_orders` から日別の集計を作り直し、`agg_daily_sales` を入れ替えてください。

  - まず、新しい集計用のテーブル（名前は自由）を作る。列は `agg_daily_sales` と同じ `order_date`（`DATE`、主キー）、`order_count`（`INTEGER`）、`total_amount`（`INTEGER`）。中身は `dw_orders` の `status` が `'cancelled'` ではない注文を、`order_date` ごとに集計したもの（件数と `amount` の合計）。注文が 1 件もない日は行を作らない
  - 次に、今の `agg_daily_sales` を `agg_daily_sales_old` に名前を変えて残す（切り戻しに使う）
  - 最後に、新しいテーブルを `agg_daily_sales` に名前を変える
  - 完了したとき、`agg_daily_sales` が新しい集計、`agg_daily_sales_old` が入れ替え前の集計になり、`agg` で始まる名前のテーブルは、この 2 つだけが残っていること（途中で作ったテーブルが別名で残っていない）。`agg_daily_sales` には `order_date` の主キーがあること
answers:
  postgres: |
    CREATE TABLE agg_daily_sales_new (
      order_date    DATE PRIMARY KEY,
      order_count   INTEGER NOT NULL,
      total_amount  INTEGER NOT NULL
    );
    INSERT INTO agg_daily_sales_new (order_date, order_count, total_amount)
    SELECT order_date, COUNT(*), SUM(amount)
    FROM dw_orders
    WHERE status <> 'cancelled'
    GROUP BY order_date;
    ALTER TABLE agg_daily_sales RENAME TO agg_daily_sales_old;
    ALTER TABLE agg_daily_sales_new RENAME TO agg_daily_sales;
check: |
  SELECT
    order_date, order_count, total_amount,
    (SELECT COUNT(*) FROM agg_daily_sales_old) AS old_rows,
    (SELECT COUNT(*) FROM pg_constraint
      WHERE conrelid = 'agg_daily_sales'::regclass AND contype = 'p') AS pk_count,
    (SELECT COUNT(*) FROM pg_tables
      WHERE schemaname = 'public' AND tablename LIKE 'agg%') AS table_count
  FROM agg_daily_sales
  ORDER BY order_date
wrongAnswers:
  - sql: |
      CREATE TABLE agg_daily_sales_new (
        order_date    DATE PRIMARY KEY,
        order_count   INTEGER NOT NULL,
        total_amount  INTEGER NOT NULL
      );
      INSERT INTO agg_daily_sales_new (order_date, order_count, total_amount)
      SELECT order_date, COUNT(*), SUM(amount)
      FROM dw_orders
      GROUP BY order_date;
      ALTER TABLE agg_daily_sales RENAME TO agg_daily_sales_old;
      ALTER TABLE agg_daily_sales_new RENAME TO agg_daily_sales;
    reason: '集計の対象から `cancelled`（キャンセル）を除いていない。`agg_daily_sales` はキャンセルを除いた集計なので、キャンセルした注文の件数・金額が混ざって数字が大きくなる'
  - sql: |
      DELETE FROM agg_daily_sales;
      INSERT INTO agg_daily_sales (order_date, order_count, total_amount)
      SELECT order_date, COUNT(*), SUM(amount)
      FROM dw_orders
      WHERE status <> 'cancelled'
      GROUP BY order_date;
    reason: '`DELETE` してから `INSERT` しており、テーブルの入れ替えになっていない。途中の状態を読まれる危険があり、入れ替え前の集計を残す `agg_daily_sales_old` も作られない'
  - sql: |
      CREATE TABLE agg_daily_sales_new (
        order_date    DATE PRIMARY KEY,
        order_count   INTEGER NOT NULL,
        total_amount  INTEGER NOT NULL
      );
      INSERT INTO agg_daily_sales_new (order_date, order_count, total_amount)
      SELECT order_date, COUNT(*), SUM(amount)
      FROM dw_orders
      WHERE status <> 'cancelled'
      GROUP BY order_date;
      ALTER TABLE agg_daily_sales RENAME TO agg_daily_sales_old;
      ALTER TABLE agg_daily_sales_new RENAME TO agg_daily_sales;
      DROP TABLE agg_daily_sales_old;
    reason: '入れ替えのあと、`agg_daily_sales_old` を `DROP` してしまっている。切り戻し用に入れ替え前のテーブルを残す必要があり、問題の条件に合わない'
hints:
  - '集計は新しいテーブル（例: `agg_daily_sales_new`）に作ります。`CREATE TABLE` で列と主キーを書いてから、`INSERT ... SELECT ... GROUP BY order_date` で入れます。'
  - '名前の変更は `ALTER TABLE 旧名 RENAME TO 新名` です。先に今のテーブルを `_old` に変え、そのあとで新しいテーブルを `agg_daily_sales` に変えます（順序を逆にすると、同じ名前のテーブルがあるのでエラーになります）。'
---

## 解説

### 考え方

読まれ続けているテーブルを、その場で `DELETE` して `INSERT` で作り直すと、途中の状態が見えてしまいます。そこで、新しいテーブルに時間をかけて作り、作り終えてから `RENAME` で名前を入れ替えます。名前の変更は一瞬で終わるので、読む側には「古い集計」か「新しい集計」のどちらかしか見えません。入れ替え前のテーブルを残しておけば、問題があったときに名前を戻して切り戻せます。

### 模範解答の説明

```sql
CREATE TABLE agg_daily_sales_new (...);          -- 列・主キーは元と同じ
INSERT INTO agg_daily_sales_new ... GROUP BY order_date;   -- キャンセルを除いて集計
ALTER TABLE agg_daily_sales RENAME TO agg_daily_sales_old;
ALTER TABLE agg_daily_sales_new RENAME TO agg_daily_sales;
```

- 重い作業（集計）は新しいテーブルに対して行い、`agg_daily_sales` には触りません。
- 2 つの `RENAME` は一瞬で終わります。実務では `BEGIN` / `COMMIT` で囲んで 1 つのまとまりにすると、途中で失敗したときも元の名前に戻ります（PostgreSQL ではテーブル名の変更もトランザクションに含められます）。
- 主キーは、新しいテーブルの作成時に付けておきます（あとから付けると、そのぶん切り替えが遅れます）。

サンプルデータでは、入れ替え前の `agg_daily_sales` も、作り直した新しい集計も 20 行ですが、中身が変わります。たとえば 9/5 と 9/30 の行ができ、全部キャンセルになった 9/15 と 9/26 の行がなくなり、9/10 の数字が更新されます。

### よくある間違い

- **`DELETE` + `INSERT` で作り直す**: 途中の状態が読まれたり、失敗したときに空の表が残ったりします。
- **入れ替えの順序を間違える**: 新しいテーブルを先に `agg_daily_sales` に変えようとすると、同じ名前があるのでエラーになります。
- **古いテーブルをすぐ消す**: 切り戻せなくなります。確認が済んでから消します。

### 方言メモ

MySQL では `RENAME TABLE a TO a_old, a_new TO a` と 1 文で複数の名前を同時に入れ替えられ、これが入れ替えの標準的な書き方です（MySQL の DDL は暗黙にコミットされ、PostgreSQL のようにロールバックできません）。
