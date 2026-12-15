---
title: カテゴリごとの購入者数
course: pitfalls
order: 8
difficulty: medium
dataset: ec
ordered: true
tags: [COUNT, GROUP BY, JOIN, つまずき]
statement: |
  カテゴリごとに、そのカテゴリの商品を購入した会員が何人いるかを求めてください。購入はキャンセルされていない注文（`status` が `'cancelled'` 以外）だけを対象にし、同じ会員が同じカテゴリの商品を何度買っても 1 人と数えます。

  - 使うテーブル: `categories`、`products`、`orders`、`order_items`
  - 購入のないカテゴリは出力しない
  - 出力する列は `category_id`（カテゴリID）、`name`（カテゴリ名）、`buyer_count`（購入者数）の 3 列（この順）
  - `buyer_count` の大きい順に並べ、同じ場合は `category_id` の小さい順
answers:
  postgres: |
    SELECT c.id AS category_id, c.name, COUNT(DISTINCT o.user_id) AS buyer_count
    FROM categories c
    INNER JOIN products p ON p.category_id = c.id
    INNER JOIN order_items oi ON oi.product_id = p.id
    INNER JOIN orders o ON o.id = oi.order_id
    WHERE o.status <> 'cancelled'
    GROUP BY c.id, c.name
    ORDER BY buyer_count DESC, c.id
wrongAnswers:
  - sql: |
      SELECT c.id AS category_id, c.name, COUNT(o.user_id) AS buyer_count
      FROM categories c
      INNER JOIN products p ON p.category_id = c.id
      INNER JOIN order_items oi ON oi.product_id = p.id
      INNER JOIN orders o ON o.id = oi.order_id
      WHERE o.status <> 'cancelled'
      GROUP BY c.id, c.name
      ORDER BY buyer_count DESC, c.id
    reason: '`COUNT(o.user_id)` は結合後の行（注文明細）の数を数えるため、同じ会員が何度も買った分や、1 注文で複数商品を買った分も重複して数えられ、「購入者数」ではなく「明細の数」になる'
  - sql: |
      SELECT c.id AS category_id, c.name, COUNT(DISTINCT o.id) AS buyer_count
      FROM categories c
      INNER JOIN products p ON p.category_id = c.id
      INNER JOIN order_items oi ON oi.product_id = p.id
      INNER JOIN orders o ON o.id = oi.order_id
      WHERE o.status <> 'cancelled'
      GROUP BY c.id, c.name
      ORDER BY buyer_count DESC, c.id
    reason: '`DISTINCT` を付けても、数えているのが注文ID（`o.id`）なので「注文数」になる。同じ会員が複数回注文していると、人数より多くなる'
  - sql: |
      SELECT c.id AS category_id, c.name, COUNT(DISTINCT o.user_id) AS buyer_count
      FROM categories c
      INNER JOIN products p ON p.category_id = c.id
      INNER JOIN order_items oi ON oi.product_id = p.id
      INNER JOIN orders o ON o.id = oi.order_id
      GROUP BY c.id, c.name
      ORDER BY buyer_count DESC, c.id
    reason: キャンセルされた注文を除外していないため、キャンセルした会員も購入者に数えられてしまう
hints:
  - カテゴリ → 商品 → 注文明細 → 注文 の順に結合すると、会員ID（`orders.user_id`）にたどり着けます。
  - 結合すると 1 人の会員が何行にも増えます。人数を数えるときは、重複を除く `COUNT(DISTINCT ...)` を使います。
---

## 解説

### 考え方

カテゴリから会員までは「カテゴリ → 商品 → 注文明細 → 注文 → 会員ID」とつなぎます。この結合後の 1 行は「注文明細 1 件」であって、「会員 1 人」ではありません。同じ会員が何度も買えば、同じ会員の行が何行も並びます。

### 模範解答の説明

```sql
SELECT c.id AS category_id, c.name, COUNT(DISTINCT o.user_id) AS buyer_count
FROM categories c
INNER JOIN products p ON p.category_id = c.id
INNER JOIN order_items oi ON oi.product_id = p.id
INNER JOIN orders o ON o.id = oi.order_id
WHERE o.status <> 'cancelled'
GROUP BY c.id, c.name
ORDER BY buyer_count DESC, c.id
```

- `WHERE` でキャンセル以外の注文に絞ります（`INNER JOIN` なので `WHERE` に書いて構いません）。
- `COUNT(DISTINCT o.user_id)` で、カテゴリごとに会員ID の重複を除いて数えます。

### なぜ間違った書き方でもエラーにならないのか

`COUNT(o.user_id)` と書いても構文は正しく、数字も返ります。ただ、これは「会員 ID が NULL でない行数」＝結合後の行数（注文明細の数）で、人数ではありません。

サンプルデータでは、たとえばカテゴリ 7（ビジネス書）の購入者数は正しくは 8 人ですが、`COUNT(o.user_id)` だと 15 になります。また `COUNT(DISTINCT o.id)`（注文数）でも 14 になります。

### 正しい書き方

- `COUNT(DISTINCT o.user_id)`（模範解答）
- 先に `SELECT DISTINCT p.category_id, o.user_id` で「カテゴリと会員の組」の重複を除き、外側で `COUNT(*)` する方法もあります。

### よくある間違い

- **`COUNT(列)` で人数を数えたつもりになる**: 結合後の行数を数えているだけです。
- **`DISTINCT` の対象を間違える**: `o.id`（注文ID）を数えると注文数になります。
- **キャンセル除外を忘れる**。

### 方言メモ

`COUNT(DISTINCT ...)` は MySQL でもそのまま動きます。この問題の SQL は MySQL でも同じです。
