---
title: 月別の売れ筋トップ 3
course: window
order: 12
difficulty: hard
dataset: ec
ordered: true
tags: [ウィンドウ関数, DENSE_RANK, PARTITION BY, GROUP BY, CTE]
statement: |
  キャンセルされていない注文（`orders.status` が `'cancelled'` 以外）について、月ごと・商品ごとの販売数量を求め、各月の販売数量が多い順に 3 位までの商品を取り出してください。

  - 販売数量は、その月の注文明細の `quantity` の合計
  - 月ごとに販売数量の多い順で順位を付ける。同数量の商品は同じ順位とし、次の順位は飛ばさない（例: 1 位、2 位、2 位、3 位）。同数量で 3 位になった商品は全員含める
  - 出力する列は `month`（`'2025-01'` のような `YYYY-MM` 形式の文字列）、`name`（商品名）、`total_quantity`（販売数量）、`quantity_rank`（順位）の 4 列（この順）
  - 並び順は `month` の昇順、`quantity_rank` の昇順、`products.id` の昇順
answers:
  postgres: |
    WITH monthly_product AS (
      SELECT
        TO_CHAR(o.ordered_at, 'YYYY-MM') AS month,
        p.id AS product_id,
        p.name,
        SUM(oi.quantity) AS total_quantity
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      JOIN products AS p ON p.id = oi.product_id
      WHERE o.status <> 'cancelled'
      GROUP BY TO_CHAR(o.ordered_at, 'YYYY-MM'), p.id, p.name
    ),
    ranked AS (
      SELECT
        month,
        product_id,
        name,
        total_quantity,
        DENSE_RANK() OVER (
          PARTITION BY month
          ORDER BY total_quantity DESC
        ) AS quantity_rank
      FROM monthly_product
    )
    SELECT month, name, total_quantity, quantity_rank
    FROM ranked
    WHERE quantity_rank <= 3
    ORDER BY month, quantity_rank, product_id
wrongAnswers:
  - sql: |
      WITH monthly_product AS (
        SELECT
          TO_CHAR(o.ordered_at, 'YYYY-MM') AS month,
          p.id AS product_id,
          p.name,
          SUM(oi.quantity) AS total_quantity
        FROM orders AS o
        JOIN order_items AS oi ON oi.order_id = o.id
        JOIN products AS p ON p.id = oi.product_id
        WHERE o.status <> 'cancelled'
        GROUP BY TO_CHAR(o.ordered_at, 'YYYY-MM'), p.id, p.name
      ),
      ranked AS (
        SELECT
          month,
          product_id,
          name,
          total_quantity,
          ROW_NUMBER() OVER (
            PARTITION BY month
            ORDER BY total_quantity DESC, product_id
          ) AS quantity_rank
        FROM monthly_product
      )
      SELECT month, name, total_quantity, quantity_rank
      FROM ranked
      WHERE quantity_rank <= 3
      ORDER BY month, quantity_rank, product_id
    reason: ROW_NUMBER は同数量でも別の連番になるため、同数量で 3 位に並ぶ商品が落ちてしまう
  - sql: |
      WITH monthly_product AS (
        SELECT
          TO_CHAR(o.ordered_at, 'YYYY-MM') AS month,
          p.id AS product_id,
          p.name,
          SUM(oi.quantity) AS total_quantity
        FROM orders AS o
        JOIN order_items AS oi ON oi.order_id = o.id
        JOIN products AS p ON p.id = oi.product_id
        WHERE o.status <> 'cancelled'
        GROUP BY TO_CHAR(o.ordered_at, 'YYYY-MM'), p.id, p.name
      ),
      ranked AS (
        SELECT
          month,
          product_id,
          name,
          total_quantity,
          RANK() OVER (
            PARTITION BY month
            ORDER BY total_quantity DESC
          ) AS quantity_rank
        FROM monthly_product
      )
      SELECT month, name, total_quantity, quantity_rank
      FROM ranked
      WHERE quantity_rank <= 3
      ORDER BY month, quantity_rank, product_id
    reason: RANK は同順位の次の順位を飛ばす（1、2、2、4）ため、同数量が続くと 3 位までに入る商品や順位の値が変わる
  - sql: |
      WITH monthly_product AS (
        SELECT
          TO_CHAR(o.ordered_at, 'YYYY-MM') AS month,
          p.id AS product_id,
          p.name,
          SUM(oi.quantity) AS total_quantity
        FROM orders AS o
        JOIN order_items AS oi ON oi.order_id = o.id
        JOIN products AS p ON p.id = oi.product_id
        WHERE o.status <> 'cancelled'
        GROUP BY TO_CHAR(o.ordered_at, 'YYYY-MM'), p.id, p.name
      ),
      ranked AS (
        SELECT
          month,
          product_id,
          name,
          total_quantity,
          DENSE_RANK() OVER (ORDER BY total_quantity DESC) AS quantity_rank
        FROM monthly_product
      )
      SELECT month, name, total_quantity, quantity_rank
      FROM ranked
      WHERE quantity_rank <= 3
      ORDER BY month, quantity_rank, product_id
    reason: PARTITION BY month がなく、月ごとではなく全期間の月・商品の組での順位になっている
hints:
  - まず月・商品ごとの販売数量を `GROUP BY` で求め、次にその結果へ順位を付ける、と 2 段階に分けます（CTE を 2 つ続けると読みやすくなります）。
  - 月ごとに同数量を同順位にして次の順位を飛ばさない関数は `DENSE_RANK() OVER (PARTITION BY month ORDER BY ...)` です。
  - ウィンドウ関数の結果は同じ `SELECT` の `WHERE` では使えません。順位を付けた CTE の外側で `quantity_rank <= 3` と絞り込みます。
---

## 解説

### 考え方

「各グループの上位 N 件」は、(1) グループ内で順位を付ける、(2) 順位が N 以下の行に絞る、の 2 段階です。この問題ではその前に「月・商品ごとの販売数量」を集計する段階が加わるため、3 段階になります。

1. 注文・明細・商品を結合し、キャンセルを除いて月・商品ごとの販売数量を集計する（`GROUP BY`）
2. 月ごとに販売数量の多い順で順位を付ける（`DENSE_RANK`）
3. 順位が 3 以下の行に絞る

### 模範解答の説明

```sql
WITH monthly_product AS (
  SELECT
    TO_CHAR(o.ordered_at, 'YYYY-MM') AS month,
    p.id AS product_id,
    p.name,
    SUM(oi.quantity) AS total_quantity
  FROM orders AS o
  JOIN order_items AS oi ON oi.order_id = o.id
  JOIN products AS p ON p.id = oi.product_id
  WHERE o.status <> 'cancelled'
  GROUP BY TO_CHAR(o.ordered_at, 'YYYY-MM'), p.id, p.name
),
ranked AS (
  SELECT
    month,
    product_id,
    name,
    total_quantity,
    DENSE_RANK() OVER (PARTITION BY month ORDER BY total_quantity DESC) AS quantity_rank
  FROM monthly_product
)
SELECT month, name, total_quantity, quantity_rank
FROM ranked
WHERE quantity_rank <= 3
ORDER BY month, quantity_rank, product_id
```

- 1 つ目の CTE で、月・商品ごとの販売数量を求めます。キャンセルの除外は `WHERE` に書きます。
- 2 つ目の CTE で、`PARTITION BY month` により月ごとに順位を付けます。`DENSE_RANK` なので、同数量は同順位で次の順位は飛びません。
- 最後の `WHERE quantity_rank <= 3` で上位を残します。同数量で 3 位になった商品は全員残るため、月によって 3 件より多くなることがあります。

### よくある間違い

- `ROW_NUMBER()` を使う: 同数量でも別の連番になり、3 位に並ぶ商品のうち誰かが 4 位として落ちてしまいます。
- `RANK()` を使う: 同数量があると次の順位が飛ぶため（1、2、2、4）、順位の値や 3 位までに入る商品が変わることがあります。問題の「次の順位は飛ばさない」の指定に従って選びます。
- `PARTITION BY month` を忘れる: 月ごとではなく、全月・全商品の中での順位になります。
- 順位付けの前に絞り込む: 月・商品ごとの集計をする前に順位を付けても意味がありません。集計 → 順位 → 絞り込みの順を守ります。

### 方言メモ

MySQL 8.0 以降でも同じ書き方です。月の文字列は `DATE_FORMAT(ordered_at, '%Y-%m')` で作ります。BigQuery では `QUALIFY` を使うと、順位での絞り込みを CTE なしで書けます。
