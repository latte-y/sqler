---
title: 完全に重複した注文行
course: quality
order: 3
difficulty: medium
dataset: staging
ordered: true
tags: [GROUP BY, HAVING, データ品質]
statement: |
  取り込んだ注文データ `stg_orders` で、すべての列が同じ値の行（`loaded_at` も含めて完全に一致する行）が 2 行以上あるものを、グループごとに取り出してください。

  - 比較する列は `order_id`、`customer_id`、`order_date`、`status`、`total_amount`、`loaded_at` の 6 列すべて（NULL どうしは同じ値として扱う）
  - `order_id` が同じでも、ほかの列の値が違う行は別のグループとして扱い、1 行しかなければ出力しない
  - 出力する列は上の 6 列と、そのグループの行数 `dup_count`（この順）
  - 並び順は `order_id` の昇順、同じ場合は `loaded_at` の昇順、さらに同じ場合は `customer_id`、`order_date`、`status`、`total_amount` の昇順（NULL は最後）
answers:
  postgres: |
    SELECT
      order_id, customer_id, order_date, status, total_amount, loaded_at,
      COUNT(*) AS dup_count
    FROM stg_orders
    GROUP BY order_id, customer_id, order_date, status, total_amount, loaded_at
    HAVING COUNT(*) >= 2
    ORDER BY order_id, loaded_at, customer_id, order_date, status, total_amount
wrongAnswers:
  - sql: |
      SELECT
        order_id, MIN(customer_id) AS customer_id, MIN(order_date) AS order_date,
        MIN(status) AS status, MIN(total_amount) AS total_amount, MIN(loaded_at) AS loaded_at,
        COUNT(*) AS dup_count
      FROM stg_orders
      GROUP BY order_id
      HAVING COUNT(*) >= 2
      ORDER BY order_id, loaded_at
    reason: '`order_id` だけでグループにしているため、同じ注文 ID で中身が違う行（別の不良）も「完全重複」として混ざり、行数も実際の重複数とずれる'
  - sql: |
      SELECT
        order_id, customer_id, order_date, status, total_amount, MIN(loaded_at) AS loaded_at,
        COUNT(*) AS dup_count
      FROM stg_orders
      GROUP BY order_id, customer_id, order_date, status, total_amount
      HAVING COUNT(*) >= 2
      ORDER BY order_id, loaded_at
    reason: '`loaded_at` をグループの条件に入れていないため、取り込み日時だけが違う行（別の日に再取り込みされた行）まで「完全重複」に含めてしまう。問題の条件は `loaded_at` も含めて一致すること'
hints:
  - 'すべての列を `GROUP BY` に並べて `HAVING COUNT(*) >= 2` にすると、完全に同じ行のグループを見つけられます。'
  - '`GROUP BY` は NULL どうしを同じグループにまとめるので、`customer_id` や `status` が NULL の行も扱えます。'
---

## 解説

### 考え方

「完全に重複した行」とは、すべての列の値が同じ行のことです。全列を `GROUP BY` に並べ、同じ組み合わせが 2 行以上あるものを `HAVING` で残します。

### 模範解答の説明

```sql
SELECT
  order_id, customer_id, order_date, status, total_amount, loaded_at,
  COUNT(*) AS dup_count
FROM stg_orders
GROUP BY order_id, customer_id, order_date, status, total_amount, loaded_at
HAVING COUNT(*) >= 2
ORDER BY order_id, loaded_at, customer_id, order_date, status, total_amount
```

サンプルデータでは、注文 1005 が 2 行、注文 1023 が 3 行、完全に同じ内容で入っており、計 2 件が見つかります。

### 「同じ order_id」と「完全に同じ行」は別物

サンプルデータには、似ていても完全重複ではない行があります。

- 注文 1010 は同じ `order_id` の行が 2 行ありますが、`status` や `total_amount` が違います。どちらが正しいか分からない矛盾した重複で、完全重複とは別の不良です。
- 注文 1018 は 2 行が `loaded_at` だけ違います。別の日に取り込み直された行で、`loaded_at` まで含めると一致しません。

`GROUP BY order_id` だけで数えるとこれらも混ざります。何を「同じ」とみなすかを、列の範囲で決める必要があります。

### NULL を含む行

`GROUP BY` は NULL どうしを同じグループにまとめます。`customer_id` や `status` が NULL の行も、他の列がすべて同じならきちんと重複として見つかります。同じことを自己結合で `a.col = b.col` と書くと、NULL 同士は一致せず見逃します。

### よくある間違い

- **`order_id` だけで重複を判定する**: 中身が違う行まで混ざります。
- **`loaded_at` を条件から外す**: 取り込みの日時だけが違う行まで重複に含めてしまいます。
- **自己結合で `=` を使う**: NULL を含む行が一致せず、見逃します。

実務では、このチェックを取り込みのたびに自動で流し、結果が 0 行でなければ通知します。完全重複なら `DISTINCT` などで取り除けますが、中身が違う重複は人が確認して決める必要があります。

### 方言メモ

`GROUP BY` に複数の列を並べる書き方は MySQL でも同じです。NULL どうしが同じグループになる点も同じです。
