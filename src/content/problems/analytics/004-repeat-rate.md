---
title: リピート率
course: analytics
order: 4
difficulty: medium
dataset: ec
ordered: false
tags: [CTE, GROUP BY, CASE, COUNT, ROUND]
statement: |
  キャンセルされていない注文（`status` が `'cancelled'` 以外）を 1 件以上行った会員を「購入者」とします。購入者のうち、キャンセルされていない注文が 2 件以上ある会員を「リピーター」とし、リピート率を求めてください。

  - 使うテーブル: `orders`
  - 出力する列は `buyer_count`（購入者数）、`repeat_buyer_count`（リピーター数）、`repeat_rate`（リピート率。リピーター数 ÷ 購入者数 × 100 を小数第 1 位まで、四捨五入）の 3 列（この順）
  - 結果は 1 行になる
  - 注文のない会員やキャンセルのみの会員は、購入者に含めない
answers:
  postgres: |
    WITH user_orders AS (
      SELECT user_id, COUNT(*) AS order_count
      FROM orders
      WHERE status <> 'cancelled'
      GROUP BY user_id
    )
    SELECT
      COUNT(*) AS buyer_count,
      COUNT(CASE WHEN order_count >= 2 THEN 1 END) AS repeat_buyer_count,
      ROUND(COUNT(CASE WHEN order_count >= 2 THEN 1 END) * 100.0 / COUNT(*), 1) AS repeat_rate
    FROM user_orders
wrongAnswers:
  - sql: |
      WITH user_orders AS (
        SELECT user_id, COUNT(*) AS order_count
        FROM orders
        WHERE status <> 'cancelled'
        GROUP BY user_id
      )
      SELECT
        COUNT(*) AS buyer_count,
        COUNT(CASE WHEN order_count >= 2 THEN 1 END) AS repeat_buyer_count,
        ROUND(COUNT(CASE WHEN order_count >= 2 THEN 1 END) * 100 / COUNT(*), 1) AS repeat_rate
      FROM user_orders
    reason: '`* 100` の後に整数どうしで割っているため、小数点以下が切り捨てられ、`ROUND` で小数第 1 位を求めても `.0` になってしまう。`* 100.0` にして小数で計算する'
  - sql: |
      WITH user_orders AS (
        SELECT user_id, COUNT(*) AS order_count
        FROM orders
        GROUP BY user_id
      )
      SELECT
        COUNT(*) AS buyer_count,
        COUNT(CASE WHEN order_count >= 2 THEN 1 END) AS repeat_buyer_count,
        ROUND(COUNT(CASE WHEN order_count >= 2 THEN 1 END) * 100.0 / COUNT(*), 1) AS repeat_rate
      FROM user_orders
    reason: キャンセルされた注文を除外せずに数えているため、キャンセルがあるだけで 2 回購入したことになるなど、購入者数やリピーター数がずれる
  - sql: |
      WITH user_orders AS (
        SELECT user_id, COUNT(*) AS order_count
        FROM orders
        WHERE status <> 'cancelled'
        GROUP BY user_id
      )
      SELECT
        (SELECT COUNT(*) FROM users) AS buyer_count,
        COUNT(CASE WHEN order_count >= 2 THEN 1 END) AS repeat_buyer_count,
        ROUND(COUNT(CASE WHEN order_count >= 2 THEN 1 END) * 100.0 / (SELECT COUNT(*) FROM users), 1) AS repeat_rate
      FROM user_orders
    reason: 分母を全会員数（`users` の行数）にしている。購入したことのない会員まで含めてしまい、「購入者のうちリピーターの割合」にならない
hints:
  - 会員ごとの注文数（キャンセル除く）を先に集計し、その結果を使って全体の人数を数えます。
  - リピーター数は `COUNT(CASE WHEN order_count >= 2 THEN 1 END)` で数えられます。割合は `* 100.0` で小数にします。
---

## 解説

### 考え方

「会員ごとの購入回数」が分かれば、あとは人数を数えるだけです。そこで 2 段階にします。

1. 会員ごとに、キャンセルされていない注文の件数を集計する（これが「購入者」の一覧にもなる）
2. その一覧全体を数えて、購入者数・リピーター数・割合を求める

購入者の一覧は、注文のない会員を含まないので、分母がそのまま購入者数になります。

### 模範解答の説明

```sql
WITH user_orders AS (
  SELECT user_id, COUNT(*) AS order_count
  FROM orders
  WHERE status <> 'cancelled'
  GROUP BY user_id
)
SELECT
  COUNT(*) AS buyer_count,
  COUNT(CASE WHEN order_count >= 2 THEN 1 END) AS repeat_buyer_count,
  ROUND(COUNT(CASE WHEN order_count >= 2 THEN 1 END) * 100.0 / COUNT(*), 1) AS repeat_rate
FROM user_orders
```

- `user_orders` は会員ごとの注文件数です。注文が 1 件もない（またはキャンセルのみの）会員は行自体ができません。
- `COUNT(*)` はその行数、つまり購入者数です。
- `COUNT(CASE WHEN order_count >= 2 THEN 1 END)` は、2 回以上購入した会員だけを数えます。
- 割合は `* 100.0` で小数にしてから割り、`ROUND(..., 1)` で小数第 1 位に丸めます。

### よくある間違い

- **整数の割り算**: `* 100 / COUNT(*)` のように整数のまま割ると、PostgreSQL では小数点以下が切り捨てられます。`100.0` を掛けて小数にします。
- **キャンセルの扱い**: キャンセルされた注文は購入に含めません。`WHERE` で集計の前に除外します。
- **分母の取り違え**: 分母は「購入者」です。全会員数ではありません。

### 方言メモ

MySQL の `/` は整数どうしでも小数を返すので、PostgreSQL のような切り捨ては起きませんが、`* 100.0` と書いておけばどちらでも同じ結果になります。それ以外の部分は MySQL でもそのまま動きます。
