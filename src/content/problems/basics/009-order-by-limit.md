---
title: 安い商品トップ5
course: basics
order: 9
difficulty: easy
dataset: ec
ordered: true
tags: [ORDER BY, LIMIT]
statement: |
  `products` テーブルから、価格（`price`）が安い順に上位 5 件の商品を取り出してください。

  - 出力する列は `id`、`name`、`price` の 3 列（この順）
  - 価格の安い順に並べる。価格が同じ商品は `id` の小さい順にする
  - 5 件目が同額で複数あるときも、この並び順で先に来る 1 件だけを残す
answers:
  postgres: |
    SELECT id, name, price
    FROM products
    ORDER BY price ASC, id ASC
    LIMIT 5
wrongAnswers:
  - sql: |
      SELECT id, name, price
      FROM products
      ORDER BY price DESC, id ASC
      LIMIT 5
    reason: 降順になっており、安い商品ではなく高い商品の上位 5 件が返る
  - sql: |
      SELECT id, name, price
      FROM products
      ORDER BY price ASC, id DESC
      LIMIT 5
    reason: 同額の商品の並びが `id` の降順になっており、順序と 5 件目に選ばれる商品が指定とずれる
hints:
  - 並べ替えは `ORDER BY`、件数の制限は `LIMIT` です。
  - 複数のキーは `ORDER BY price ASC, id ASC` のようにカンマで区切ります。
---

## 解説

### 考え方

「上位 N 件」は、**先に並べ替えてから先頭 N 件だけ取り出す**と考えます。`ORDER BY` で順序を決め、`LIMIT N` で件数を絞ります。

### 模範解答の説明

```sql
SELECT id, name, price
FROM products
ORDER BY price ASC, id ASC
LIMIT 5
```

`ORDER BY` は左のキーから順に使われ、左のキーが同じ行どうしだけが次のキーで比較されます。

### よくある間違い

同額の商品があるときに `ORDER BY price` だけで `LIMIT` を付けると、**どの商品が残るかが決まりません**。このデータでは 5 件目と 6 件目が同額なので、`id` のような一意な列を第 2 キーに加えて結果を確定させる必要があります。また `ASC`（昇順）と `DESC`（降順）の取り違えにも注意しましょう。

### 方言メモ

`LIMIT 5` は MySQL でも同じです。SQL Server は `TOP 5`、Oracle は `FETCH FIRST 5 ROWS ONLY` と書きます。
