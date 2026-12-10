---
title: 明細の商品名と注文日
course: join
order: 3
difficulty: easy
dataset: ec
ordered: true
tags: [INNER JOIN, 多テーブル結合]
statement: |
  2025 年 8 月 27 日以降（`ordered_at >= '2025-08-27'`）の注文について、注文明細ごとに商品名と注文日を付けて取り出してください。

  - 出力する列は `order_id`（注文ID）、`ordered_at`（注文日）、`product_name`（商品名）、`quantity`（数量）の 4 列（この順）
  - 並び順は明細ID（`order_items.id`）の小さい順
  - キャンセルされた注文も含める
answers:
  postgres: |
    SELECT oi.order_id, o.ordered_at, p.name AS product_name, oi.quantity
    FROM order_items oi
    INNER JOIN orders o ON o.id = oi.order_id
    INNER JOIN products p ON p.id = oi.product_id
    WHERE o.ordered_at >= '2025-08-27'
    ORDER BY oi.id
wrongAnswers:
  - sql: |
      SELECT oi.order_id, o.ordered_at, p.name AS product_name, oi.quantity
      FROM order_items oi
      INNER JOIN orders o ON o.id = oi.order_id
      INNER JOIN products p ON p.id = oi.id
      WHERE o.ordered_at >= '2025-08-27'
      ORDER BY oi.id
    reason: 商品との結合条件が `p.id = oi.id` になっており、明細IDと商品IDを突き合わせてしまっている（正しくは `oi.product_id`）
  - sql: |
      SELECT oi.order_id, o.ordered_at, p.name AS product_name, oi.quantity
      FROM order_items oi
      INNER JOIN orders o ON o.id = oi.order_id
      INNER JOIN products p ON p.id = oi.product_id
      WHERE o.ordered_at > '2025-08-27'
      ORDER BY oi.id
    reason: 「以降」を「より後」にしてしまい、2025-08-27 当日の注文が漏れる（境界値）
  - sql: |
      SELECT oi.order_id, o.ordered_at, p.name AS product_name, oi.quantity
      FROM order_items oi
      INNER JOIN orders o ON o.id = oi.order_id
      INNER JOIN products p ON p.id = oi.product_id
      ORDER BY oi.id
    reason: 日付の絞り込みがなく、すべての明細が出てしまう
hints:
  - 明細（`order_items`）から、注文（`orders`）と商品（`products`）へそれぞれ結合します。
  - '`INNER JOIN` は何度でも続けて書けます。`oi.order_id = o.id` と `oi.product_id = p.id` の 2 本が必要です。'
---

## 解説

### 考え方

欲しい情報が 3 つのテーブルに分かれています。

- 注文ID・数量 → `order_items`
- 注文日 → `orders`
- 商品名 → `products`

`order_items` が「中心」で、`order_id` で `orders` へ、`product_id` で `products` へつながっています。結合は 1 つずつ重ねていきます。

### 模範解答の説明

```sql
SELECT oi.order_id, o.ordered_at, p.name AS product_name, oi.quantity
FROM order_items oi
INNER JOIN orders o ON o.id = oi.order_id
INNER JOIN products p ON p.id = oi.product_id
WHERE o.ordered_at >= '2025-08-27'
ORDER BY oi.id
```

- `FROM order_items oi` を起点に、`INNER JOIN` を 2 回続けています。各 `ON` には、そのテーブルと「すでに結合済みのテーブル」を結ぶ条件を書きます。
- 日付の絞り込みは結合後の `WHERE` で行います。`INNER JOIN` では `ON` に書いても `WHERE` に書いても結果は同じです。
- 商品名の列名は `name` で、他のテーブルにも `name` があるため、`p.name` のようにテーブルの別名を付けて曖昧さを避けます。

### よくある間違い

- **結合条件の列を取り違える**: 外部キー（`product_id`、`order_id`）と主キー（`id`）の対応を確認しましょう。`oi.id` は明細自身のIDです。
- **境界値**: 「以降」は `>=`、「より後」は `>` です。
- 結合を 1 つ忘れると、商品名や注文日が取れません。列を使いたいテーブルは、必ず結合に含めます。

### 方言メモ

この問題の SQL は MySQL でもそのまま動きます。
