---
title: 存在しない顧客への注文
course: quality
order: 4
difficulty: medium
dataset: staging
ordered: true
tags: [NOT EXISTS, サブクエリ, "NULL", データ品質]
statement: |
  取り込んだ注文データ `stg_orders` から、`customer_id` が顧客データ `stg_customers` に存在しない注文を取り出してください。

  - 対象は、`customer_id` が NULL ではなく、かつ `stg_customers.customer_id` に同じ値がない注文
  - `customer_id` が NULL の注文は別の不良なので、この問題では含めない
  - 出力する列は `order_id`、`customer_id`、`order_date` の 3 列（この順）
  - 並び順は `order_id` の昇順、同じ場合は `customer_id`、`order_date` の昇順（`order_id` が重複している行があるため）
answers:
  postgres: |
    SELECT o.order_id, o.customer_id, o.order_date
    FROM stg_orders AS o
    WHERE o.customer_id IS NOT NULL
      AND NOT EXISTS (
        SELECT 1
        FROM stg_customers AS c
        WHERE c.customer_id = o.customer_id
      )
    ORDER BY o.order_id, o.customer_id, o.order_date
wrongAnswers:
  - sql: |
      SELECT order_id, customer_id, order_date
      FROM stg_orders
      WHERE customer_id NOT IN (SELECT customer_id FROM stg_customers)
      ORDER BY order_id
    reason: '`stg_customers.customer_id` に NULL の行があるため、`NOT IN` の判定がすべて「不明」になり、1 行も返らない（エラーにもならない）'
  - sql: |
      SELECT o.order_id, o.customer_id, o.order_date
      FROM stg_orders AS o
      LEFT JOIN stg_customers AS c ON c.customer_id = o.customer_id
      WHERE c.customer_id IS NULL
      ORDER BY o.order_id
    reason: '`customer_id` が NULL の注文も「相手が見つからない」扱いで混ざる。NULL の注文は別の不良なので、`o.customer_id IS NOT NULL` で除く必要がある'
hints:
  - 注文ごとに「同じ `customer_id` の顧客が存在するか」を調べ、存在しないものを残します。`NOT EXISTS` の相関サブクエリが使えます。
  - 'NULL の `customer_id` は参照切れではなく「未設定」なので、`WHERE` で別に除きます。'
---

## 解説

### 考え方

注文の `customer_id` は、本来は顧客データのどれかの顧客を指すはずです。指す先がない注文（参照切れ）を探します。取り込み前のデータには外部キー制約がないので、こうした注文が入り込むことがあります。

### 模範解答の説明

```sql
SELECT o.order_id, o.customer_id, o.order_date
FROM stg_orders AS o
WHERE o.customer_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM stg_customers AS c
    WHERE c.customer_id = o.customer_id
  )
ORDER BY o.order_id, o.customer_id, o.order_date
```

- 外側の注文 `o` ごとに、同じ `customer_id` の顧客 `c` がいるかを確かめ、1 人もいなければ残します。
- `o.customer_id IS NOT NULL` で、顧客が未設定の注文を除きます。未設定は「参照切れ」ではなく「欠損」という別の不良です。

サンプルデータでは、顧客 ID が 99・57・88 の 3 件の注文が見つかります。

### なぜ `NOT IN` だと 0 行になるのか

```sql
WHERE customer_id NOT IN (SELECT customer_id FROM stg_customers)
```

`stg_customers.customer_id` には、ID が空の顧客行（NULL）が含まれています。`x NOT IN (1, 2, NULL)` は、`x <> NULL` の部分が「不明」になるため、どの `x` でも TRUE になりません。結果は 0 行で、エラーも出ないため、「不良はなかった」と見落とす危険があります。取り込み前のデータは NULL が混ざっている前提で書くのが安全です。

### よくある間違い

- **`NOT IN` を使う**: 上のとおり、サブクエリ側に NULL があると 0 行になります。
- **`LEFT JOIN ... IS NULL` で NULL の注文まで拾う**: 顧客 ID が NULL の注文も一緒に出てしまい、「参照切れ」と「欠損」が混ざります。

実務では、このチェックを取り込みのたびに自動で流し、結果が 0 行でなければ通知する、という使い方をします。

### 方言メモ

`NOT EXISTS` と `NOT IN` の NULL の扱いは MySQL でも同じです。
