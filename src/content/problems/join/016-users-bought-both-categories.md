---
title: 家電と本の両方を買った会員
course: join
order: 16
difficulty: medium
dataset: ec
ordered: true
tags: [INTERSECT, HAVING, COUNT DISTINCT, JOIN]
statement: |
  「家電」と「本・雑誌」の両方のジャンルの商品を買ったことがある会員を抽出してください。実務では、複数ジャンルを買う優良顧客に向けた、まとめ買いキャンペーンの配信リストを作るときに使います。

  - ジャンルは、商品のカテゴリ（`categories`）の最上位カテゴリで判断する。「家電」は `categories.id = 1`、「本・雑誌」は `categories.id = 2`。それぞれの子カテゴリ（`parent_id` がそのカテゴリ）の商品も、そのジャンルの商品とみなす（`products.category_id` がジャンル自身を指す商品もある）
  - 対象はキャンセルされていない注文（`status` が `cancelled` 以外）のみ
  - 出力する列は `id`（会員ID）、`name`（氏名）の 2 列（この順）
  - 会員ID（`id`）の小さい順に並べる
answers:
  postgres: |
    SELECT u.id, u.name
    FROM users u
    INNER JOIN orders o ON o.user_id = u.id
    INNER JOIN order_items oi ON oi.order_id = o.id
    INNER JOIN products p ON p.id = oi.product_id
    INNER JOIN categories c ON c.id = p.category_id
    WHERE o.status <> 'cancelled'
      AND COALESCE(c.parent_id, c.id) IN (1, 2)
    GROUP BY u.id, u.name
    HAVING COUNT(DISTINCT COALESCE(c.parent_id, c.id)) = 2
    ORDER BY u.id
wrongAnswers:
  - sql: |
      SELECT DISTINCT u.id, u.name
      FROM users u
      INNER JOIN orders o ON o.user_id = u.id
      INNER JOIN order_items oi ON oi.order_id = o.id
      INNER JOIN products p ON p.id = oi.product_id
      INNER JOIN categories c ON c.id = p.category_id
      WHERE o.status <> 'cancelled'
        AND COALESCE(c.parent_id, c.id) IN (1, 2)
      ORDER BY u.id
    reason: '`IN (1, 2)` は「どちらかを買った」会員を拾う条件で、「両方」にはならない。どちらか片方だけ買った会員も含まれる'
  - sql: |
      SELECT u.id, u.name
      FROM users u
      INNER JOIN orders o ON o.user_id = u.id
      INNER JOIN order_items oi ON oi.order_id = o.id
      INNER JOIN products p ON p.id = oi.product_id
      WHERE o.status <> 'cancelled'
        AND p.category_id = 1
        AND p.category_id = 2
      ORDER BY u.id
    reason: 1 行の中で 1 つの列が同時に 1 と 2 になることはないので、結果が 0 行になる。「両方買った」は、行をまたいだ条件なので、会員ごとにまとめて数えるか集合演算で表す
  - sql: |
      SELECT u.id, u.name
      FROM users u
      INNER JOIN orders o ON o.user_id = u.id
      INNER JOIN order_items oi ON oi.order_id = o.id
      INNER JOIN products p ON p.id = oi.product_id
      INNER JOIN categories c ON c.id = p.category_id
      WHERE COALESCE(c.parent_id, c.id) IN (1, 2)
      GROUP BY u.id, u.name
      HAVING COUNT(DISTINCT COALESCE(c.parent_id, c.id)) = 2
      ORDER BY u.id
    reason: キャンセルされた注文を除外していないため、キャンセルした商品だけが「買った」ことになる会員まで含まれる
hints:
  - 「両方買った」は、1 行の条件では書けません。会員ごとに買ったジャンルの種類数を数えて、2 種類そろっているかを調べる方法があります（`HAVING COUNT(DISTINCT ...)`）。
  - 子カテゴリの商品は親カテゴリのジャンルにまとめます。最上位カテゴリは `parent_id` が NULL なので、`COALESCE(parent_id, id)` でジャンルの ID を作れます。
---

## 解説

### 考え方

「A も B も買った会員」は、1 行（1 件の明細）では判定できません。ある明細は家電、別の明細は本、というように、複数の行にまたがる条件だからです。会員ごとにまとめてから、「買ったジャンルが 2 種類そろっているか」を調べます。

商品のカテゴリは 2 階層で、「パソコン周辺機器」などの子カテゴリと、「家電」などの最上位カテゴリがあります。ジャンルとしては最上位で判断したいので、`COALESCE(c.parent_id, c.id)` で「親があれば親の ID、なければ自分の ID」を求めます。

### 模範解答の説明

```sql
SELECT u.id, u.name
FROM users u
INNER JOIN orders o ON o.user_id = u.id
INNER JOIN order_items oi ON oi.order_id = o.id
INNER JOIN products p ON p.id = oi.product_id
INNER JOIN categories c ON c.id = p.category_id
WHERE o.status <> 'cancelled'
  AND COALESCE(c.parent_id, c.id) IN (1, 2)
GROUP BY u.id, u.name
HAVING COUNT(DISTINCT COALESCE(c.parent_id, c.id)) = 2
ORDER BY u.id
```

`WHERE` でキャンセルを除き、家電か本・雑誌のどちらかの明細だけに絞ります。そのうえで会員ごとにジャンルの種類数を数え、2 種類（両方）のものだけを `HAVING` で残します。

### 別解

「家電を買った会員」と「本・雑誌を買った会員」をそれぞれ求めて、`INTERSECT`（共通部分）を取る書き方もあります。

```sql
WITH bought AS (
  SELECT DISTINCT o.user_id, COALESCE(c.parent_id, c.id) AS genre_id
  FROM orders o
  INNER JOIN order_items oi ON oi.order_id = o.id
  INNER JOIN products p ON p.id = oi.product_id
  INNER JOIN categories c ON c.id = p.category_id
  WHERE o.status <> 'cancelled'
)
SELECT u.id, u.name
FROM users u
WHERE u.id IN (
  SELECT user_id FROM bought WHERE genre_id = 1
  INTERSECT
  SELECT user_id FROM bought WHERE genre_id = 2
)
ORDER BY u.id
```

### よくある間違い

- `IN (1, 2)` だけで終わらせる。「どちらか」の会員になります。
- `category_id = 1 AND category_id = 2` と書く。1 行の中では同時に成り立たないので 0 行になります。
- キャンセルの除外を忘れる。
- 子カテゴリを親にまとめずに、`category_id` を直接 1 や 2 と比べる。子カテゴリの商品が漏れます。

### 方言メモ

`HAVING COUNT(DISTINCT ...)` や `COALESCE` は MySQL でも使えます。`INTERSECT` は MySQL 8.0.31 以降で使えます。それより古い版では `INNER JOIN` や `IN` で代用します。
