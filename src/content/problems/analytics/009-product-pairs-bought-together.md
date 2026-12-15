---
title: 一緒に買われた商品ペア
course: analytics
order: 9
difficulty: hard
dataset: ec
ordered: true
tags: [自己結合, GROUP BY, COUNT]
statement: |
  キャンセルされていない注文（`status` が `'cancelled'` 以外）について、同じ注文に一緒に含まれていた商品のペアと、そのペアが同時に買われた注文の数を求めてください。

  - 使うテーブル: `orders`、`order_items`
  - ペアは、商品ID が小さい方を `product_a`、大きい方を `product_b` とする（同じ商品どうしのペアや、順序違いの重複は作らない）
  - 1 つの注文に同じ商品の明細が複数行あっても、その商品は 1 つと数え、ペアの `order_count` は注文ごとに 1 回だけ数える
  - 同時に買われたことのあるペアだけを出力する（注文数 0 のペアは出さない）
  - 出力する列は `product_a`、`product_b`、`order_count`（そのペアを含む注文の数）の 3 列（この順）
  - 並び順は `order_count` の降順、同数の場合は `product_a` の昇順、さらに `product_b` の昇順
answers:
  postgres: |
    SELECT
      a.product_id AS product_a,
      b.product_id AS product_b,
      COUNT(DISTINCT a.order_id) AS order_count
    FROM order_items AS a
    JOIN order_items AS b
      ON b.order_id = a.order_id
     AND b.product_id > a.product_id
    JOIN orders AS o ON o.id = a.order_id
    WHERE o.status <> 'cancelled'
    GROUP BY a.product_id, b.product_id
    ORDER BY order_count DESC, product_a, product_b
wrongAnswers:
  - sql: |
      SELECT a.product_id AS product_a, b.product_id AS product_b, COUNT(DISTINCT a.order_id) AS order_count
      FROM order_items AS a
      JOIN order_items AS b ON b.order_id = a.order_id AND b.product_id <> a.product_id
      JOIN orders AS o ON o.id = a.order_id
      WHERE o.status <> 'cancelled'
      GROUP BY a.product_id, b.product_id
      ORDER BY order_count DESC, product_a, product_b
    reason: 結合条件が `<>` なので、(A, B) と (B, A) の両方が出力され、ペアが二重に数えられる。`<` や `>` で片方向だけにする
  - sql: |
      SELECT a.product_id AS product_a, b.product_id AS product_b, COUNT(DISTINCT a.order_id) AS order_count
      FROM order_items AS a
      JOIN order_items AS b ON b.order_id = a.order_id AND b.product_id > a.product_id
      GROUP BY a.product_id, b.product_id
      ORDER BY order_count DESC, product_a, product_b
    reason: キャンセルされた注文を除外していないため、キャンセル注文の商品の組み合わせが含まれ、同時購入の注文数が過大になる
  - sql: |
      SELECT a.product_id AS product_a, b.product_id AS product_b, COUNT(DISTINCT a.order_id) AS order_count
      FROM order_items AS a
      JOIN order_items AS b ON b.order_id = a.order_id AND b.product_id >= a.product_id
      JOIN orders AS o ON o.id = a.order_id
      WHERE o.status <> 'cancelled'
      GROUP BY a.product_id, b.product_id
      ORDER BY order_count DESC, product_a, product_b
    reason: 結合条件を `>=` にしているため、同じ商品どうしのペア（A, A）が混ざり、「その商品を含む注文数」の行が出力される
hints:
  - '`order_items` を自分自身と結合し、同じ `order_id` で、別の商品どうしを組み合わせます。'
  - 片方の商品ID が小さい（`b.product_id > a.product_id`）という条件を付けると、ペアが 1 通りになります。
---

## 解説

### 考え方

「一緒に買われた商品」は、バスケット分析と呼ばれる定番の集計です。同じ注文の中の商品を 2 つずつ組み合わせるには、`order_items` を自分自身と結合します（自己結合）。

組み合わせを作るときは、(A, B) と (B, A) を別物として数えないように、片方向だけにします。商品ID の大小で `a < b` と決めると、ペアは 1 通りに定まります。

### 模範解答の説明

```sql
SELECT
  a.product_id AS product_a,
  b.product_id AS product_b,
  COUNT(DISTINCT a.order_id) AS order_count
FROM order_items AS a
JOIN order_items AS b
  ON b.order_id = a.order_id
 AND b.product_id > a.product_id
JOIN orders AS o ON o.id = a.order_id
WHERE o.status <> 'cancelled'
GROUP BY a.product_id, b.product_id
ORDER BY order_count DESC, product_a, product_b
```

- `a` と `b` は同じ `order_items` です。`b.order_id = a.order_id` で同じ注文に絞り、`b.product_id > a.product_id` で商品の組み合わせを 1 通りにします。
- `orders` を結合して、キャンセルを除外します。
- `COUNT(DISTINCT a.order_id)` で、そのペアを含む注文の数を数えます。
- 同じ注文で一度も一緒になっていないペアは、そもそも結合結果に現れないので出力されません。

### よくある間違い

- **`<>` で結合する**: (A, B) と (B, A) の 2 行ができ、順序違いの重複になります。
- **`>=` や `=` を含める**: 同じ商品どうしのペアが混ざります。
- **キャンセルの除外忘れ**: キャンセルされた注文の組み合わせは「買われた」ことになりません。

### 方言メモ

自己結合・`COUNT(DISTINCT ...)` はすべて MySQL でも同じです。この問題の SQL は MySQL でも変更なしで使えます。
