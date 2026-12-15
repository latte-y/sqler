---
title: カテゴリごとの商品数
course: pitfalls
order: 3
difficulty: easy
dataset: ec
ordered: true
tags: [LEFT JOIN, COUNT, GROUP BY, つまずき]
statement: |
  すべてのカテゴリ（親カテゴリも含む。商品が 1 件もないカテゴリもあります）について、そのカテゴリに属する商品の数を求めてください。商品が 1 件もないカテゴリは商品数 0 として出力します。

  - 使うテーブル: `categories`、`products`
  - 出力する列は `id`（カテゴリID）、`name`（カテゴリ名）、`product_count`（商品数）の 3 列（この順）
  - カテゴリID（`id`）の小さい順に並べる
answers:
  postgres: |
    SELECT c.id, c.name, COUNT(p.id) AS product_count
    FROM categories c
    LEFT JOIN products p ON p.category_id = c.id
    GROUP BY c.id, c.name
    ORDER BY c.id
wrongAnswers:
  - sql: |
      SELECT c.id, c.name, COUNT(*) AS product_count
      FROM categories c
      LEFT JOIN products p ON p.category_id = c.id
      GROUP BY c.id, c.name
      ORDER BY c.id
    reason: '`COUNT(*)` は NULL の行も 1 行として数える。商品のないカテゴリは結合後に商品側が NULL の行が 1 行できるので、商品数が 0 ではなく 1 になる'
  - sql: |
      SELECT c.id, c.name, COUNT(p.id) AS product_count
      FROM categories c
      INNER JOIN products p ON p.category_id = c.id
      GROUP BY c.id, c.name
      ORDER BY c.id
    reason: '`INNER JOIN` だと商品のないカテゴリが結果から消える。0 件のカテゴリも出すには `LEFT JOIN` が必要'
hints:
  - カテゴリを主（`FROM` 側）にして `LEFT JOIN` します。商品のないカテゴリは、商品側の列がすべて NULL の 1 行になります。
  - '`COUNT(*)` は行数を、`COUNT(列)` はその列が NULL でない行数を数えます。商品側の主キーを数えると 0 件が 0 になります。'
---

## 解説

### 考え方

「商品が 0 件のカテゴリも出す」ので、カテゴリを主にした `LEFT JOIN` で結び付けて集計します。このとき、何を `COUNT` するかで結果が変わります。

### 模範解答の説明

```sql
SELECT c.id, c.name, COUNT(p.id) AS product_count
FROM categories c
LEFT JOIN products p ON p.category_id = c.id
GROUP BY c.id, c.name
ORDER BY c.id
```

`COUNT(p.id)` は `p.id` が NULL でない行だけを数えます。商品がないカテゴリは `LEFT JOIN` 後に商品側がすべて NULL の 1 行になるため、`COUNT(p.id)` なら 0 になります。

### なぜ `COUNT(*)` でもエラーにならないのか

`COUNT(*)` に書き換えても構文としては正しく、ほとんどのカテゴリでは同じ数字が返ります。違いが出るのは商品のないカテゴリだけです。

商品のないカテゴリも結合後には「商品側が NULL の 1 行」として残ります。`COUNT(*)` はこの行も 1 件と数えてしまうので、サンプルデータではカテゴリ 2 とカテゴリ 3（商品 0 件）の商品数が 0 ではなく 1 になります。

### よくある間違い

- **`LEFT JOIN` の後で `COUNT(*)` を使う**: 0 件が 1 件になります。右側のテーブルの主キーなど、必ず値が入る列を `COUNT` します。
- **`INNER JOIN` を使う**: 0 件のカテゴリが結果から消えます。

### 方言メモ

この問題の SQL は MySQL でもそのまま動きます。
