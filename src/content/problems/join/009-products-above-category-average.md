---
title: カテゴリ平均より高い商品
course: join
order: 9
difficulty: hard
dataset: ec
ordered: true
tags: [相関サブクエリ, AVG]
statement: |
  各商品について、同じカテゴリ（`category_id`）の商品の平均価格より高い価格の商品を取り出してください。平均には、その商品自身も含めます。

  - 使うテーブル: `products`
  - 平均は、同じカテゴリの商品 1 件ずつの `price` の単純平均（同じ価格の商品もそれぞれ 1 件として数える）。平均と同じ価格の商品は含めない
  - 出力する列は `id`、`name`、`category_id`、`price` の 4 列（この順）
  - 商品ID（`id`）の小さい順に並べる
answers:
  postgres: |
    SELECT p.id, p.name, p.category_id, p.price
    FROM products p
    WHERE p.price > (
      SELECT AVG(p2.price)
      FROM products p2
      WHERE p2.category_id = p.category_id
    )
    ORDER BY p.id
wrongAnswers:
  - sql: |
      SELECT p.id, p.name, p.category_id, p.price
      FROM products p
      WHERE p.price > (
        SELECT AVG(p2.price)
        FROM products p2
      )
      ORDER BY p.id
    reason: サブクエリがカテゴリで絞られておらず、全商品の平均と比較している（前の問題の解き方）
  - sql: |
      SELECT p.id, p.name, p.category_id, p.price
      FROM products p
      WHERE p.price >= (
        SELECT AVG(p2.price)
        FROM products p2
        WHERE p2.category_id = p.category_id
      )
      ORDER BY p.id
    reason: '`>=` にしたため、そのカテゴリに商品が 1 つしかない場合（価格＝平均）や平均とちょうど同額の商品まで含まれてしまう'
  - sql: |
      SELECT p.id, p.name, p.category_id, p.price
      FROM products p
      WHERE p.price > (
        SELECT AVG(p.price)
        FROM products p2
        WHERE p2.category_id = p.category_id
      )
      ORDER BY p.id
    reason: サブクエリ内で平均を取る対象が `p.price`（外側の商品自身の価格）になっている。`p2.price` の平均でなければならない
hints:
  - 外側の商品 1 件ごとに、「その商品と同じカテゴリの平均価格」を求めて比較します。
  - サブクエリの中で `p2.category_id = p.category_id` のように外側の行を参照すると、行ごとに平均が変わります。
---

## 解説

### 考え方

前の問題では平均がテーブル全体で 1 つでしたが、今回は**カテゴリごとに平均が違います**。外側の商品の行ごとに「その商品のカテゴリの平均」を計算し直す必要があるため、相関サブクエリを使います。

### 模範解答の説明

```sql
SELECT p.id, p.name, p.category_id, p.price
FROM products p
WHERE p.price > (
  SELECT AVG(p2.price)
  FROM products p2
  WHERE p2.category_id = p.category_id
)
ORDER BY p.id
```

- 外側の `products p` と内側の `products p2` は同じテーブルですが、別名で区別します。
- 内側の `WHERE p2.category_id = p.category_id` が外側の行を参照しており、外側の行が変わるたびにサブクエリが再評価されるイメージです。
- 平均には商品自身も含まれるので、カテゴリに商品が 1 つしかなければ価格＝平均となり、「より高い」には該当せず除外されます。

### よくある間違い

- **相関条件がない**: 全商品の平均との比較になり、前の問題と同じ結果になります。
- `>=` にする: 平均と同額のもの、商品が 1 つだけのカテゴリの商品が含まれます。
- **別名の取り違え**: サブクエリの中で `AVG(p.price)` と書くと、外側の商品の価格の平均（＝その価格自身）になります。

### 方言メモ

この問題の SQL は MySQL でもそのまま動きます。`GROUP BY` で平均を出した派生テーブルと `JOIN` する書き方でも同じ結果が得られます。
