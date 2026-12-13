---
title: 親カテゴリ別の売上
course: analytics
order: 2
difficulty: medium
dataset: ec
ordered: true
tags: [自己結合, COALESCE, GROUP BY, SUM]
statement: |
  カテゴリは `categories.parent_id` による 2 階層の構造になっています。子カテゴリの売上を親カテゴリにまとめて、親カテゴリ（最上位のカテゴリ）ごとの売上を求めてください。

  - 売上は、キャンセルされていない注文（`status` が `'cancelled'` 以外）の注文明細について、`quantity * unit_price` を合計したもの
  - 商品が属するカテゴリに親がある（`parent_id` が NULL でない）場合はその親に、親がない（最上位のカテゴリに直接属している）場合はそのカテゴリ自身に集計する
  - 売上のない親カテゴリは出力しない
  - 出力する列は `id`（親カテゴリID）、`name`（親カテゴリ名）、`sales`（売上）の 3 列（この順）
  - 売上の多い順に並べ、売上が同じ場合は `id` の小さい順にする
answers:
  postgres: |
    SELECT
      top.id,
      top.name,
      SUM(oi.quantity * oi.unit_price) AS sales
    FROM orders AS o
    JOIN order_items AS oi ON oi.order_id = o.id
    JOIN products AS p ON p.id = oi.product_id
    JOIN categories AS c ON c.id = p.category_id
    JOIN categories AS top ON top.id = COALESCE(c.parent_id, c.id)
    WHERE o.status <> 'cancelled'
    GROUP BY top.id, top.name
    ORDER BY sales DESC, top.id
wrongAnswers:
  - sql: |
      SELECT
        c.id,
        c.name,
        SUM(oi.quantity * oi.unit_price) AS sales
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      JOIN products AS p ON p.id = oi.product_id
      JOIN categories AS c ON c.id = p.category_id
      WHERE o.status <> 'cancelled'
      GROUP BY c.id, c.name
      ORDER BY sales DESC, c.id
    reason: 商品が属するカテゴリ（子カテゴリ）のまま集計していて、親カテゴリにまとめられていない
  - sql: |
      SELECT
        top.id,
        top.name,
        SUM(oi.quantity * oi.unit_price) AS sales
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      JOIN products AS p ON p.id = oi.product_id
      JOIN categories AS c ON c.id = p.category_id
      JOIN categories AS top ON top.id = c.parent_id
      WHERE o.status <> 'cancelled'
      GROUP BY top.id, top.name
      ORDER BY sales DESC, top.id
    reason: '`parent_id` が NULL のカテゴリ（最上位に直接属する商品）が結合で落ちてしまい、その売上が抜ける。`COALESCE(c.parent_id, c.id)` で自分自身を親として扱う必要がある'
  - sql: |
      SELECT
        top.id,
        top.name,
        SUM(oi.quantity * oi.unit_price) AS sales
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      JOIN products AS p ON p.id = oi.product_id
      JOIN categories AS c ON c.id = p.category_id
      JOIN categories AS top ON top.id = COALESCE(c.parent_id, c.id)
      GROUP BY top.id, top.name
      ORDER BY sales DESC, top.id
    reason: キャンセルされた注文を除外しておらず、売上が過大になっている
hints:
  - '`categories` を 2 回結合します（商品のカテゴリ `c` と、その親にあたる `top`）。'
  - 親がないカテゴリは自分自身を親とみなします。`COALESCE(c.parent_id, c.id)` が使えます。
---

## 解説

### 考え方

売上は商品ごと、つまり一番下のカテゴリごとに記録されますが、知りたいのは最上位のカテゴリ単位です。商品のカテゴリ（`c`）から「集計先の親カテゴリ」を引き当てるため、`categories` テーブルを自分自身と結合します（自己結合）。

このデータには、子カテゴリを持つ最上位カテゴリ（家電、本・雑誌）と、子を持たず商品が直接属する最上位カテゴリ（ファッションなど）が混在しています。後者は親がないので、自分自身を集計先にします。

### 模範解答の説明

```sql
SELECT
  top.id,
  top.name,
  SUM(oi.quantity * oi.unit_price) AS sales
FROM orders AS o
JOIN order_items AS oi ON oi.order_id = o.id
JOIN products AS p ON p.id = oi.product_id
JOIN categories AS c ON c.id = p.category_id
JOIN categories AS top ON top.id = COALESCE(c.parent_id, c.id)
WHERE o.status <> 'cancelled'
GROUP BY top.id, top.name
ORDER BY sales DESC, top.id
```

- `c` は商品が属するカテゴリ、`top` は集計先の親カテゴリです。
- `COALESCE(c.parent_id, c.id)` は、親があればその ID、なければ自分自身の ID です。これを結合条件にして `top` を引き当てます。
- あとは `top` ごとに `GROUP BY` して売上を合計するだけです。

### よくある間違い

- **子カテゴリのまま集計する**: 「親にまとめる」の核心が抜けます。
- **`top.id = c.parent_id` で結合する**: 親がない（`parent_id` が NULL の）カテゴリは、結合条件が成り立たず行ごと消えます。最上位に直接属する商品の売上が丸ごと欠けます。
- **キャンセルの除外忘れ**: `WHERE` で注文の状態を絞ります。

### 方言メモ

`COALESCE` と自己結合は MySQL でもそのまま動きます。この問題の SQL は MySQL でも変更なしで使えます。
