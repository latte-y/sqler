---
title: 注文の粒度のファクト
course: modeling
order: 6
difficulty: medium
dataset: ec
ordered: true
tags: [CREATE TABLE AS, GROUP BY, ファクト, 粒度, データモデリング]
statement: |
  前の問題は注文明細 1 行ごとのファクトでした。今度は、注文 1 件を 1 行にしたファクトテーブル `fact_orders` を作ってください。

  - 使うテーブル: `orders`、`order_items`
  - テーブル名は `fact_orders`
  - 列は `order_id`（注文ID）、`order_date`（注文日）、`customer_id`（注文した会員のID）、`status`（注文状態）、`item_count`（その注文の `quantity` の合計）、`order_amount`（その注文の `quantity * unit_price` の合計）の 6 列（この順）
  - キャンセルされた注文も含める（`status` で区別できるようにする）
  - 行は注文 1 件につき 1 行。注文明細が 1 行もない注文は含めない
answers:
  postgres: |
    CREATE TABLE fact_orders AS
    SELECT
      o.id AS order_id,
      o.ordered_at AS order_date,
      o.user_id AS customer_id,
      o.status,
      SUM(oi.quantity) AS item_count,
      SUM(oi.quantity * oi.unit_price) AS order_amount
    FROM orders AS o
    JOIN order_items AS oi ON oi.order_id = o.id
    GROUP BY o.id, o.ordered_at, o.user_id, o.status
check: |
  SELECT order_id, order_date, customer_id, status, item_count, order_amount
  FROM fact_orders
  ORDER BY order_id
wrongAnswers:
  - sql: |
      CREATE TABLE fact_orders AS
      SELECT
        o.id AS order_id,
        o.ordered_at AS order_date,
        o.user_id AS customer_id,
        o.status,
        oi.quantity AS item_count,
        oi.quantity * oi.unit_price AS order_amount
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
    reason: '明細と結合したまま集計していないため、粒度が明細 1 行のままになる。複数の商品を含む注文が複数行になり、注文ごとの合計も出ていない'
  - sql: |
      CREATE TABLE fact_orders AS
      SELECT
        o.id AS order_id,
        o.ordered_at AS order_date,
        o.user_id AS customer_id,
        o.status,
        SUM(oi.quantity) AS item_count,
        SUM(oi.quantity * oi.unit_price) AS order_amount
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      WHERE o.status <> 'cancelled'
      GROUP BY o.id, o.ordered_at, o.user_id, o.status
    reason: 'キャンセルの注文を除いている。この問題ではキャンセルも `status` 付きで残す。残しておけば、キャンセル率のような分析もできる'
  - sql: |
      CREATE TABLE fact_orders AS
      SELECT
        o.id AS order_id,
        o.ordered_at AS order_date,
        o.user_id AS customer_id,
        o.status,
        COUNT(*) AS item_count,
        SUM(oi.quantity * oi.unit_price) AS order_amount
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      GROUP BY o.id, o.ordered_at, o.user_id, o.status
    reason: '`item_count` を `COUNT(*)`（明細の行数）で数えている。指定は `quantity` の合計。同じ商品を 2 個買った明細は、行数では 1、数量では 2 になる'
hints:
  - '注文に明細を結合し、`GROUP BY` で注文 1 件にまとめます。`GROUP BY` には、SELECT に並べる注文の列をすべて入れます。'
  - '個数は `SUM(quantity)`、金額は `SUM(quantity * unit_price)` です。`COUNT(*)` は明細の行数なので、個数にはなりません。'
---

## 解説

### 考え方

同じ売上でも、「注文明細 1 行」と「注文 1 件」では粒度が違います。注文の粒度のファクトは、注文数・注文金額・キャンセル率のように「注文」を単位にした分析に向きます。商品別の売上のように明細を見たいときは、明細の粒度のファクトを使います。目的ごとに粒度の違うファクトを用意するのは、実務でもよくあります。

### 模範解答の説明

```sql
CREATE TABLE fact_orders AS
SELECT
  o.id AS order_id,
  o.ordered_at AS order_date,
  o.user_id AS customer_id,
  o.status,
  SUM(oi.quantity) AS item_count,
  SUM(oi.quantity * oi.unit_price) AS order_amount
FROM orders AS o
JOIN order_items AS oi ON oi.order_id = o.id
GROUP BY o.id, o.ordered_at, o.user_id, o.status
```

- 明細を結合してから `GROUP BY` で注文 1 件にまとめ、個数と金額を合計します。
- サンプルデータでは 40 件の注文がすべて 1 行ずつになり、キャンセルの注文も入ります。
- 先に注文の粒度にまとめておけば、「注文数を数えながら金額を合計する」ような集計でも、結合による二重カウントが起きません。

### 二重に数えるとは

注文と明細を結合した表で `COUNT(*)` や注文単位の値を集計すると、明細の数だけ同じ注文が重複します。たとえば、注文が 3 つの明細を持つと、注文の件数が 3 件に数えられます。ファクトの粒度が 1 行 = 1 注文に揃っていれば、`COUNT(*)` は注文数そのものになります。また、粒度の違うファクトを 1 つの結合に混ぜて集計するのも、二重カウントの典型的な原因です。

### よくある間違い

- **集計せずに明細のまま持つ**: 粒度が明細のままで、注文単位の分析に使えません。
- **キャンセルを除く**: 指定は「`status` 付きで残す」です。除く・除かないは使う側が選べるように、`status` を持たせます。
- **個数を `COUNT(*)` で数える**: 明細の行数と購入個数は別物です。

### 方言メモ

`SUM`、`GROUP BY`、`CREATE TABLE ... AS SELECT` は MySQL でも同じように動きます。MySQL では、`GROUP BY` に含めない列を SELECT するとエラーになる設定（`ONLY_FULL_GROUP_BY`）が標準なので、模範解答のように SELECT する列をすべて `GROUP BY` に入れる書き方が安全です。
