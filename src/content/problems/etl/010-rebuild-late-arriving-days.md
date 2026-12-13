---
title: 遅れて届いたデータで集計を作り直す
course: etl
order: 10
difficulty: hard
dataset: warehouse
ordered: true
tags: [DELETE, INSERT SELECT, GROUP BY, ウォーターマーク, 遅延データ, ETL]
statement: |
  日別の売上集計 `agg_daily_sales`（`dw_orders` から作った、キャンセルを除く日別の注文数と金額合計）が、前回の集計のあとに `dw_orders` が変わったせいで古くなっています。変わった日だけを作り直してください。

  - 前回の集計の時点は、`etl_watermarks` の `table_name` が `'agg_daily_sales'` の行の `last_loaded_at`。`dw_orders` のうち `updated_at` がこの時点より新しい（`>`）注文を「変わった注文」とし、その `order_date` の日を「作り直す日」とする（注文日が過去の日付でも、遅れて届いたり状態が変わったりしていれば対象）
  - 作り直す日の `agg_daily_sales` の行は、いったん消して、`dw_orders` から集計し直して入れる。集計は `status` が `'cancelled'` 以外の注文の件数（`order_count`）と `amount` の合計（`total_amount`）。キャンセル以外の注文が 1 件もなくなった日は、行を作らない（行がなくなる）
  - 作り直す日以外の行は変えない
  - 最後に、`'agg_daily_sales'` の `last_loaded_at` を `dw_orders` の `updated_at` の最大値に更新する（`'dw_orders'` の行は変更しない）。集計の元は `dw_orders` で、`src_orders` は使わない
answers:
  postgres: |
    DELETE FROM agg_daily_sales
    WHERE order_date IN (
      SELECT order_date
      FROM dw_orders
      WHERE updated_at > (SELECT last_loaded_at FROM etl_watermarks WHERE table_name = 'agg_daily_sales')
    );

    INSERT INTO agg_daily_sales (order_date, order_count, total_amount)
    SELECT order_date, COUNT(*), SUM(amount)
    FROM dw_orders
    WHERE status <> 'cancelled'
      AND order_date IN (
        SELECT order_date
        FROM dw_orders
        WHERE updated_at > (SELECT last_loaded_at FROM etl_watermarks WHERE table_name = 'agg_daily_sales')
      )
    GROUP BY order_date;

    UPDATE etl_watermarks
    SET last_loaded_at = (SELECT MAX(updated_at) FROM dw_orders)
    WHERE table_name = 'agg_daily_sales'
check: |
  SELECT
    order_date, order_count, total_amount,
    (SELECT last_loaded_at FROM etl_watermarks WHERE table_name = 'agg_daily_sales') AS watermark
  FROM agg_daily_sales
  ORDER BY order_date
wrongAnswers:
  - sql: |
      INSERT INTO agg_daily_sales (order_date, order_count, total_amount)
      SELECT order_date, COUNT(*), SUM(amount)
      FROM dw_orders
      WHERE status <> 'cancelled'
        AND order_date IN (
          SELECT order_date
          FROM dw_orders
          WHERE updated_at > (SELECT last_loaded_at FROM etl_watermarks WHERE table_name = 'agg_daily_sales')
        )
      GROUP BY order_date
      ON CONFLICT (order_date) DO UPDATE SET
        order_count = EXCLUDED.order_count,
        total_amount = EXCLUDED.total_amount;

      UPDATE etl_watermarks
      SET last_loaded_at = (SELECT MAX(updated_at) FROM dw_orders)
      WHERE table_name = 'agg_daily_sales'
    reason: '集計し直した日を上書きするだけで、先に消していない。注文がすべてキャンセルになった日は、集計し直しても行ができないので、古い集計の行がそのまま残ってしまう'
  - sql: |
      DELETE FROM agg_daily_sales
      WHERE order_date IN (
        SELECT order_date
        FROM dw_orders
        WHERE updated_at > (SELECT last_loaded_at FROM etl_watermarks WHERE table_name = 'agg_daily_sales')
      );

      INSERT INTO agg_daily_sales (order_date, order_count, total_amount)
      SELECT order_date, COUNT(*), SUM(amount)
      FROM dw_orders
      WHERE status <> 'cancelled'
        AND order_date IN (
          SELECT order_date
          FROM dw_orders
          WHERE updated_at > (SELECT last_loaded_at FROM etl_watermarks WHERE table_name = 'agg_daily_sales')
        )
      GROUP BY order_date
    reason: '集計し直したあとにウォーターマークを更新していない。次回も同じ時点から「変わった注文」を探すことになり、今回作り直した日をもう一度処理する（増分処理が進まない）'
  - sql: |
      DELETE FROM agg_daily_sales
      WHERE order_date > (
        SELECT last_loaded_at::date FROM etl_watermarks WHERE table_name = 'agg_daily_sales'
      );

      INSERT INTO agg_daily_sales (order_date, order_count, total_amount)
      SELECT order_date, COUNT(*), SUM(amount)
      FROM dw_orders
      WHERE status <> 'cancelled'
        AND order_date > (
          SELECT last_loaded_at::date FROM etl_watermarks WHERE table_name = 'agg_daily_sales'
        )
      GROUP BY order_date;

      UPDATE etl_watermarks
      SET last_loaded_at = (SELECT MAX(updated_at) FROM dw_orders)
      WHERE table_name = 'agg_daily_sales'
    reason: '`updated_at`（更新された日時）ではなく `order_date`（注文日）をウォーターマークと比べている。遅れて届いた注文や、過去の注文の状態変更は、注文日が古いので作り直す日に入らず、集計が古いまま残る'
hints:
  - '「作り直す日」は、`SELECT order_date FROM dw_orders WHERE updated_at > (ウォーターマーク)` で求められます。この副問い合わせを、`DELETE` と `INSERT` の両方の `WHERE order_date IN (...)` で使います。'
  - 'ウォーターマークの更新は最後に行います。先に更新すると、「作り直す日」が求められなくなります。'
---

## 解説

### 考え方

日別の集計表は、元の表が変わると古くなります。特に、遅れて届いた注文（注文日は過去なのに、あとから取り込まれた注文）や、過去の注文の状態の変化（キャンセルなど）は、注文日が古い日の数字を変えます。「新しく届いた日」だけを集計し直すと、これらを取りこぼします。そこで、「集計したあとに更新された注文」を探し、その注文日の日だけを、元の表から集計し直します。

### 模範解答の説明

```sql
DELETE FROM agg_daily_sales
WHERE order_date IN (
  SELECT order_date FROM dw_orders
  WHERE updated_at > (SELECT last_loaded_at FROM etl_watermarks WHERE table_name = 'agg_daily_sales')
);

INSERT INTO agg_daily_sales (order_date, order_count, total_amount)
SELECT order_date, COUNT(*), SUM(amount)
FROM dw_orders
WHERE status <> 'cancelled'
  AND order_date IN (/* 上と同じ、作り直す日 */)
GROUP BY order_date;

UPDATE etl_watermarks
SET last_loaded_at = (SELECT MAX(updated_at) FROM dw_orders)
WHERE table_name = 'agg_daily_sales'
```

- 集計のウォーターマークは `2025-09-29 23:00:00` です。`dw_orders` で、これより新しく更新された注文は 7 件あり、その注文日は 7 日です（9/5、9/10、9/15、9/20、9/25、9/26、9/30）。
- その 7 日の行を `agg_daily_sales` からいったん消し、`dw_orders` から集計し直します。キャンセル以外の注文が 1 件もなくなった日（9/15 と 9/26）は、集計し直しても行ができないので、行がなくなります。
- 新しく行ができる日もあります。9/5 は遅れて届いた注文だけの日、9/30 はまだ集計されていなかった日です。注文が増えた 9/10 は 1 件から 2 件になり、注文がキャンセルになった 9/20 は 2 件 12000 円から 1 件 3000 円に変わります。9/25 は注文の金額が変わって、合計が 6800 円から 7000 円になります。
- 結果は 20 行のままですが、中身は変わっています（2 日ぶんの行がなくなり、2 日ぶんの行が増えます）。最後に、ウォーターマークを `dw_orders` の `updated_at` の最大値（`2025-09-30 23:00:00`）に進めます。

### 実務での使いどころと注意点

- 変わった日だけを作り直すのは、全部を作り直すより速く、集計表を読んでいる人への影響も小さくなります。結果が同じになるなら、全部作り直す方法（`agg_daily_sales` を空にして、`dw_orders` 全体から集計する）でも正解です。注文が数百万行になると、毎日の全件集計は時間がかかるので、変わった日だけにします。
- 「消してから入れ直す」にするのは、キャンセル以外の注文がなくなった日の行を、確実に消すためです。上書き（`ON CONFLICT DO UPDATE`）だけでは、集計し直しても行ができない日の古い行が残ります。
- 作り直す日は、`updated_at`（いつ更新されたか）で探します。`order_date`（注文日）で探すと、遅れて届いた注文を取りこぼします。
- 集計の元は `dw_orders` です。`src_orders` から集計すると、まだ `dw_orders` に取り込んでいない注文が混ざり、取り込み先と集計がずれます。

### よくある間違い

- **上書きだけで、先に消さない**: すべてキャンセルになった日の古い行が残ります。
- **ウォーターマークを進めない**: 次回も同じ日を処理します。
- **注文日で作り直す日を決める**: 遅れて届いた注文や、過去の注文の状態変化を取りこぼします。

### 方言メモ

`DELETE`、`INSERT ... SELECT`、`GROUP BY`、`IN (サブクエリ)` は MySQL でも同じです。MySQL では、同じ表を `WHERE` のサブクエリで読みながら `DELETE` や `UPDATE` をする書き方に制限があります。この問題では、`DELETE` のサブクエリが読むのは `dw_orders` で、消すのは `agg_daily_sales` なので問題ありません。

