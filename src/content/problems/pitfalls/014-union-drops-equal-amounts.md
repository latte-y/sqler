---
title: 期間を分けた集計をつなぐ
course: pitfalls
order: 14
difficulty: medium
dataset: ec
ordered: false
tags: [UNION, UNION ALL, SUM, COUNT, つまずき]
statement: |
  キャンセルされていない注文（`orders.status` が `'cancelled'` 以外）について、注文数・売上の合計・注文 1 件あたりの平均金額を求めてください。データが多いときに期間を分けて処理する場面を想定して、次の 2 つの期間の注文金額の一覧を 1 つにつなげてから集計します。

  - 前半: 注文日（`ordered_at`）が 2025-05-01 より前
  - 後半: 注文日が 2025-05-01 以降

  1 件の注文の金額は、その注文の明細の `quantity * unit_price` の合計とします。2 つの期間の一覧は、金額（注文金額の列）だけを取り出してつなげてください。

  - 明細が 1 件もない注文は、金額を持たないので対象外とする
  - 出力する列は `total_orders`（注文数）、`total_sales`（売上の合計）、`avg_order_amount`（注文 1 件あたりの平均金額。小数第 1 位まで・四捨五入）の 3 列（この順）
  - 結果は 1 行
answers:
  postgres: |
    WITH order_totals AS (
      SELECT
        o.id AS order_id,
        o.ordered_at,
        SUM(oi.quantity * oi.unit_price) AS order_total
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      WHERE o.status <> 'cancelled'
      GROUP BY o.id, o.ordered_at
    )
    SELECT
      COUNT(*) AS total_orders,
      SUM(order_total) AS total_sales,
      ROUND(AVG(order_total), 1) AS avg_order_amount
    FROM (
      SELECT order_total FROM order_totals WHERE ordered_at < '2025-05-01'
      UNION ALL
      SELECT order_total FROM order_totals WHERE ordered_at >= '2025-05-01'
    ) AS t
wrongAnswers:
  - sql: |
      WITH order_totals AS (
        SELECT
          o.id AS order_id,
          o.ordered_at,
          SUM(oi.quantity * oi.unit_price) AS order_total
        FROM orders AS o
        JOIN order_items AS oi ON oi.order_id = o.id
        WHERE o.status <> 'cancelled'
        GROUP BY o.id, o.ordered_at
      )
      SELECT
        COUNT(*) AS total_orders,
        SUM(order_total) AS total_sales,
        ROUND(AVG(order_total), 1) AS avg_order_amount
      FROM (
        SELECT order_total FROM order_totals WHERE ordered_at < '2025-05-01'
        UNION
        SELECT order_total FROM order_totals WHERE ordered_at >= '2025-05-01'
      ) AS t
    reason: UNION は重複する行を消すため、金額が同じ注文が 1 件にまとめられて、注文数も売上も平均も変わる。注文 ID を持たない金額だけの一覧では、別々の注文でも同じ金額なら重複と見なされる
  - sql: |
      WITH order_totals AS (
        SELECT
          o.id AS order_id,
          o.ordered_at,
          SUM(oi.quantity * oi.unit_price) AS order_total
        FROM orders AS o
        JOIN order_items AS oi ON oi.order_id = o.id
        GROUP BY o.id, o.ordered_at
      )
      SELECT
        COUNT(*) AS total_orders,
        SUM(order_total) AS total_sales,
        ROUND(AVG(order_total), 1) AS avg_order_amount
      FROM (
        SELECT order_total FROM order_totals WHERE ordered_at < '2025-05-01'
        UNION ALL
        SELECT order_total FROM order_totals WHERE ordered_at >= '2025-05-01'
      ) AS t
    reason: キャンセルされた注文を除外しておらず、注文数・売上・平均がすべて過大になっている
hints:
  - 2 つの SELECT を縦につなげる演算子には、重複する行を消すものと、消さないものがあります。
  - つなげたあとで、各行は「注文」ではなく「金額の値」になっています。同じ金額の注文が 2 件あっても、別々に数える必要があります。
---

## 解説

### 考え方

`UNION` は、2 つの結果をつなげたあとで、完全に同じ値の行を 1 行にまとめます。注文の ID などを持たず、金額だけを取り出した一覧では、別々の注文でも金額が同じなら同じ行になるため、`UNION` を使うと件数と合計が実際より小さくなります。重複を消す必要がない（消してはいけない）ときは `UNION ALL` を使います。

### 模範解答の説明

```sql
WITH order_totals AS (
  SELECT
    o.id AS order_id,
    o.ordered_at,
    SUM(oi.quantity * oi.unit_price) AS order_total
  FROM orders AS o
  JOIN order_items AS oi ON oi.order_id = o.id
  WHERE o.status <> 'cancelled'
  GROUP BY o.id, o.ordered_at
)
SELECT
  COUNT(*) AS total_orders,
  SUM(order_total) AS total_sales,
  ROUND(AVG(order_total), 1) AS avg_order_amount
FROM (
  SELECT order_total FROM order_totals WHERE ordered_at < '2025-05-01'
  UNION ALL
  SELECT order_total FROM order_totals WHERE ordered_at >= '2025-05-01'
) AS t
```

- `UNION ALL` は重複を消さずに単純に縦へつなぐので、36 件の注文が 36 行のまま残ります。
- サンプルデータの正しい結果は、注文 36 件・売上 633,120 円・平均 17,586.7 円です。`UNION` にすると、同じ金額の注文（たとえば 6,560 円や 5,960 円の注文が複数ある）が 1 行にまとまり、30 件・554,800 円・平均 18,493.3 円になります。
- 件数が減るので、合計が減るだけでなく、平均も変わります。

### なぜ間違った書き方でもエラーにならないのか

`UNION` も `UNION ALL` も、列の数と型が合っていれば同じように動きます。結果は 1 行の数字なので、おかしいことに気づきにくい書き方です。

### UNION と UNION ALL の使い分け

| 書き方 | 重複する行 | 向いている場面 |
|---|---|---|
| `UNION` | 1 行にまとめる | 値の種類の一覧を作りたいとき（重複を消したいとき） |
| `UNION ALL` | そのまま残す | 件数や合計を数えるとき（同じ値も別の行として数えたいとき） |

`UNION` は重複を探すために並べ替えやハッシュを使うので、`UNION ALL` より遅くなることも多く、重複を消す必要がないなら `UNION ALL` が基本です。

### よくある間違い

- **集計の前に `UNION` を使う**: 同じ値の別々のデータが 1 件にまとめられ、件数・合計・平均がずれます。
- **キャンセルの除外忘れ**: 件数も売上も過大になります。

### 方言メモ

`UNION` と `UNION ALL` の違いは MySQL でも同じです。`ROUND` と `AVG` もそのまま使えます。
