---
title: 初回購入のカテゴリ別リピート率
course: analytics
order: 14
difficulty: hard
dataset: ec
ordered: true
tags: [CTE, DISTINCT ON, 自己結合, COUNT, ROUND]
statement: |
  会員の初回購入に含まれていた商品のカテゴリごとに、その後リピート（2 回以上購入）した会員の割合を求めてください。「どのカテゴリで入ってきた会員が定着しやすいか」を見て、新規会員向けの商品の訴求を決めるための分析です。

  - 対象はキャンセルされていない注文（`orders.status` が `'cancelled'` 以外）だけ。会員の初回購入は、その中で `ordered_at` が最も古い注文（同じ日の注文が複数あるときは `orders.id` が小さい方）
  - カテゴリは、最上位のカテゴリ（`categories.parent_id` が NULL のもの。子カテゴリの商品は親カテゴリ）で数える。初回購入の注文に、複数の最上位カテゴリの商品が含まれていたら、会員はそれぞれのカテゴリで 1 人ずつ数える（同じカテゴリの商品が複数あっても 1 人）
  - リピートした会員とは、キャンセルされていない注文が 2 回以上ある会員
  - 出力する列は `category`（最上位カテゴリの名前）、`first_buyers`（初回購入にそのカテゴリを含んでいた会員数）、`repeat_buyers`（そのうちリピートした会員数）、`repeat_rate`（`repeat_buyers` ÷ `first_buyers` を % にして、小数第 2 位を四捨五入して小数第 1 位まで）の 4 列（この順）
  - 並び順は（出力する、丸めた後の）`repeat_rate` の降順、同じ場合は `categories.id` の昇順
  - 初回購入に含まれたことのないカテゴリは出力しなくてよい
answers:
  postgres: |
    WITH valid_orders AS (
      SELECT id, user_id, ordered_at
      FROM orders
      WHERE status <> 'cancelled'
    ),
    first_orders AS (
      SELECT DISTINCT ON (user_id) id, user_id
      FROM valid_orders
      ORDER BY user_id, ordered_at, id
    ),
    repeaters AS (
      SELECT user_id
      FROM valid_orders
      GROUP BY user_id
      HAVING COUNT(*) >= 2
    ),
    first_categories AS (
      SELECT DISTINCT f.user_id, COALESCE(c.parent_id, c.id) AS top_category_id
      FROM first_orders AS f
      JOIN order_items AS i ON i.order_id = f.id
      JOIN products AS p ON p.id = i.product_id
      JOIN categories AS c ON c.id = p.category_id
    )
    SELECT
      t.name AS category,
      COUNT(*) AS first_buyers,
      COUNT(r.user_id) AS repeat_buyers,
      ROUND(COUNT(r.user_id) * 100.0 / COUNT(*), 1) AS repeat_rate
    FROM first_categories AS fc
    JOIN categories AS t ON t.id = fc.top_category_id
    LEFT JOIN repeaters AS r ON r.user_id = fc.user_id
    GROUP BY t.id, t.name
    ORDER BY repeat_rate DESC, t.id
wrongAnswers:
  - sql: |
      WITH first_orders AS (
        SELECT DISTINCT ON (user_id) id, user_id
        FROM orders
        ORDER BY user_id, ordered_at, id
      ),
      repeaters AS (
        SELECT user_id
        FROM orders
        WHERE status <> 'cancelled'
        GROUP BY user_id
        HAVING COUNT(*) >= 2
      ),
      first_categories AS (
        SELECT DISTINCT f.user_id, COALESCE(c.parent_id, c.id) AS top_category_id
        FROM first_orders AS f
        JOIN order_items AS i ON i.order_id = f.id
        JOIN products AS p ON p.id = i.product_id
        JOIN categories AS c ON c.id = p.category_id
      )
      SELECT
        t.name AS category,
        COUNT(*) AS first_buyers,
        COUNT(r.user_id) AS repeat_buyers,
        ROUND(COUNT(r.user_id) * 100.0 / COUNT(*), 1) AS repeat_rate
      FROM first_categories AS fc
      JOIN categories AS t ON t.id = fc.top_category_id
      LEFT JOIN repeaters AS r ON r.user_id = fc.user_id
      GROUP BY t.id, t.name
      ORDER BY repeat_rate DESC, t.id
    reason: 初回購入の注文を、キャンセルも含めて選んでいる。最初の注文がキャンセルだった会員は、実際の初回購入ではなくキャンセルした注文のカテゴリで数えてしまう
  - sql: |
      WITH valid_orders AS (
        SELECT id, user_id, ordered_at
        FROM orders
        WHERE status <> 'cancelled'
      ),
      first_orders AS (
        SELECT DISTINCT ON (user_id) id, user_id
        FROM valid_orders
        ORDER BY user_id, ordered_at, id
      ),
      repeaters AS (
        SELECT o.user_id
        FROM valid_orders AS o
        JOIN order_items AS i ON i.order_id = o.id
        GROUP BY o.user_id
        HAVING COUNT(*) >= 2
      ),
      first_categories AS (
        SELECT DISTINCT f.user_id, COALESCE(c.parent_id, c.id) AS top_category_id
        FROM first_orders AS f
        JOIN order_items AS i ON i.order_id = f.id
        JOIN products AS p ON p.id = i.product_id
        JOIN categories AS c ON c.id = p.category_id
      )
      SELECT
        t.name AS category,
        COUNT(*) AS first_buyers,
        COUNT(r.user_id) AS repeat_buyers,
        ROUND(COUNT(r.user_id) * 100.0 / COUNT(*), 1) AS repeat_rate
      FROM first_categories AS fc
      JOIN categories AS t ON t.id = fc.top_category_id
      LEFT JOIN repeaters AS r ON r.user_id = fc.user_id
      GROUP BY t.id, t.name
      ORDER BY repeat_rate DESC, t.id
    reason: 注文と明細を結合してから `COUNT(*)` しているので、数えているのは注文の数ではなく明細の行数。1 回の注文に 2 商品あるだけの会員もリピートとみなされる。注文の数は `orders` の行で数える
  - sql: |
      WITH valid_orders AS (
        SELECT id, user_id, ordered_at
        FROM orders
        WHERE status <> 'cancelled'
      ),
      first_orders AS (
        SELECT DISTINCT ON (user_id) id, user_id
        FROM valid_orders
        ORDER BY user_id, ordered_at, id
      ),
      repeaters AS (
        SELECT user_id
        FROM valid_orders
        GROUP BY user_id
        HAVING COUNT(*) >= 2
      ),
      first_categories AS (
        SELECT DISTINCT f.user_id, c.id AS top_category_id
        FROM first_orders AS f
        JOIN order_items AS i ON i.order_id = f.id
        JOIN products AS p ON p.id = i.product_id
        JOIN categories AS c ON c.id = p.category_id
      )
      SELECT
        t.name AS category,
        COUNT(*) AS first_buyers,
        COUNT(r.user_id) AS repeat_buyers,
        ROUND(COUNT(r.user_id) * 100.0 / COUNT(*), 1) AS repeat_rate
      FROM first_categories AS fc
      JOIN categories AS t ON t.id = fc.top_category_id
      LEFT JOIN repeaters AS r ON r.user_id = fc.user_id
      GROUP BY t.id, t.name
      ORDER BY repeat_rate DESC, t.id
    reason: 商品に付いているカテゴリをそのまま使っていて、子カテゴリを親カテゴリにまとめていない。「パソコン周辺機器」のような子カテゴリごとに行が分かれ、最上位カテゴリ別の集計にならない
hints:
  - 初回購入の注文は、`DISTINCT ON (user_id)` を `ORDER BY user_id, ordered_at, id` と組み合わせるか、`ROW_NUMBER()` で選べます。リピートした会員は、別の CTE で注文数が 2 以上の会員を取り出しておくと扱いやすくなります。
  - 最上位カテゴリは `COALESCE(parent_id, id)` で求められます。1 回の初回購入に同じカテゴリの商品が複数あっても 1 人と数えるので、`(会員, カテゴリ)` の重複を `DISTINCT` で消してから集計します。
---

## 解説

実務では、新規会員が最初に買ったカテゴリごとに、その後リピートする割合を比べます。リピート率の高いカテゴリは、新規会員の入口にふさわしい商品として、広告やクーポンの対象に選ぶ判断材料になります。

### 考え方

1. キャンセルを除いた注文から、会員ごとの初回購入の注文を 1 件選ぶ
2. その注文の明細から、会員が買ったカテゴリ（最上位）を `(会員, カテゴリ)` の重複なしで取り出す
3. 注文が 2 回以上ある会員を「リピート」として、カテゴリごとに割合を出す

### 模範解答の説明

```sql
WITH valid_orders AS (
  SELECT id, user_id, ordered_at
  FROM orders
  WHERE status <> 'cancelled'
),
first_orders AS (
  SELECT DISTINCT ON (user_id) id, user_id
  FROM valid_orders
  ORDER BY user_id, ordered_at, id
),
repeaters AS (
  SELECT user_id
  FROM valid_orders
  GROUP BY user_id
  HAVING COUNT(*) >= 2
),
first_categories AS (
  SELECT DISTINCT f.user_id, COALESCE(c.parent_id, c.id) AS top_category_id
  FROM first_orders AS f
  JOIN order_items AS i ON i.order_id = f.id
  JOIN products AS p ON p.id = i.product_id
  JOIN categories AS c ON c.id = p.category_id
)
SELECT
  t.name AS category,
  COUNT(*) AS first_buyers,
  COUNT(r.user_id) AS repeat_buyers,
  ROUND(COUNT(r.user_id) * 100.0 / COUNT(*), 1) AS repeat_rate
FROM first_categories AS fc
JOIN categories AS t ON t.id = fc.top_category_id
LEFT JOIN repeaters AS r ON r.user_id = fc.user_id
GROUP BY t.id, t.name
ORDER BY repeat_rate DESC, t.id
```

- `first_orders` は、会員ごとに `ordered_at`、`id` の順で並べた先頭の注文です（`DISTINCT ON` は PostgreSQL の書き方）。
- `first_categories` で `DISTINCT` を付けているので、初回購入に同じカテゴリの商品が 2 つあっても 1 人です。子カテゴリの商品は `COALESCE(parent_id, id)` で親カテゴリにまとめます。
- `repeaters` に `LEFT JOIN` し、`COUNT(r.user_id)` でリピートした会員だけを数えます（`LEFT JOIN` で一致しない行は NULL になり、`COUNT(列)` は NULL を数えません）。

サンプルデータでは 3 行が出ます。家電は 9 人のうち 4 人（44.4%）、本・雑誌は 8 人のうち 3 人（37.5%）、ファッションは 4 人のうち 1 人（25.0%）がリピートしています。1 人が複数のカテゴリに入るため、合計は会員数より多くなります。

### よくある間違い

- **キャンセルを含める**: 初回購入の注文や注文数の数え方がずれます。
- **明細の行数を数える**: 注文数ではなく商品の数になり、1 回の注文に複数の商品があるだけでリピート扱いになります。
- **子カテゴリのまま集計する**: 最上位カテゴリ別になりません。

### 方言メモ

`DISTINCT ON` は PostgreSQL 独自の構文です。MySQL では `ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY ordered_at, id)` で 1 番目の行を選びます。`COALESCE` と CTE は MySQL 8.0 以降でそのまま使えます。
