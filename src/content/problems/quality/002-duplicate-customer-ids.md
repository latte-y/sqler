---
title: 重複している顧客 ID
course: quality
order: 2
difficulty: easy
dataset: staging
ordered: true
tags: [GROUP BY, HAVING, データ品質]
statement: |
  取り込んだ顧客データ `stg_customers` で、同じ `customer_id` が 2 行以上ある顧客 ID を取り出してください。

  - `customer_id` が NULL の行は対象外（NULL どうしは「同じ ID」として数えない）
  - 出力する列は `customer_id`、`row_count`（その ID の行数）の 2 列（この順）
  - 並び順は `customer_id` の昇順
answers:
  postgres: |
    SELECT customer_id, COUNT(*) AS row_count
    FROM stg_customers
    WHERE customer_id IS NOT NULL
    GROUP BY customer_id
    HAVING COUNT(*) >= 2
    ORDER BY customer_id
wrongAnswers:
  - sql: |
      SELECT customer_id, COUNT(*) AS row_count
      FROM stg_customers
      GROUP BY customer_id
      HAVING COUNT(*) >= 2
      ORDER BY customer_id
    reason: '`customer_id` が NULL の行も 1 つのグループとして集計され、「NULL の ID が重複している」ように結果へ混ざる。NULL は別の不良なので `WHERE customer_id IS NOT NULL` で除く必要がある'
  - sql: |
      SELECT customer_id, COUNT(email) AS row_count
      FROM stg_customers
      WHERE customer_id IS NOT NULL
      GROUP BY customer_id
      HAVING COUNT(*) >= 2
      ORDER BY customer_id
    reason: '`COUNT(email)` は `email` が NULL の行を数えないため、メールが欠けた行がある ID では行数が実際より少なくなる'
hints:
  - '`GROUP BY customer_id` で ID ごとの行数を数え、`HAVING` で 2 以上に絞ります。'
  - 'NULL は `GROUP BY` で 1 つのグループになるので、`WHERE` で先に除いておきます。'
---

## 解説

### 考え方

顧客 ID は本来 1 人に 1 つのはずですが、取り込み前のデータには制約がないので、同じ ID の行が複数入ることがあります。ID ごとに行数を数えて、2 以上のものを探します。

### 模範解答の説明

```sql
SELECT customer_id, COUNT(*) AS row_count
FROM stg_customers
WHERE customer_id IS NOT NULL
GROUP BY customer_id
HAVING COUNT(*) >= 2
ORDER BY customer_id
```

- `WHERE customer_id IS NOT NULL` で、ID が空の行を先に除きます。
- `GROUP BY customer_id` で ID ごとにまとめ、`COUNT(*)` で行数を数えます。
- 集計結果への条件は `WHERE` ではなく `HAVING` で書きます。

サンプルデータでは、ID 9 が 2 行、ID 12 が 3 行あり、計 2 件が見つかります。

### NULL の扱い

`GROUP BY` は NULL どうしを 1 つのグループにまとめます。そのため `WHERE` で除かないと、ID が空の行が複数あるときに「NULL の ID が重複している」という結果が混ざります。サンプルデータでは ID が NULL の行が 2 行あり、除き忘れると 3 件目として出てきます。ID が空であること自体は別の不良なので、重複のチェックとは分けて確認します。

### よくある間違い

- **`COUNT(列)` で行数を数える**: `COUNT(email)` は NULL を数えません。行数を数えるときは `COUNT(*)` を使います。
- **`HAVING` を `WHERE` に書く**: 集計関数は `WHERE` では使えません。

実務では、このチェックを取り込みのたびに自動で流し、結果が 0 行でなければ（主キーにするはずの列に重複があれば）通知する、という使い方をします。

### 方言メモ

`GROUP BY` と `HAVING` の書き方は MySQL でも同じです。
