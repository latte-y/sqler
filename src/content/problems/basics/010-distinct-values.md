---
title: 購入経験のある会員
course: basics
order: 10
difficulty: easy
dataset: ec
ordered: true
tags: [DISTINCT, SELECT]
statement: |
  `orders` テーブルから、1 件以上注文している会員の ID（`user_id`）を重複なしで取り出してください（キャンセルされた注文も含めます）。

  - 出力する列は `user_id` の 1 列
  - '`user_id` の小さい順に並べる'
answers:
  postgres: |
    SELECT DISTINCT user_id
    FROM orders
    ORDER BY user_id
wrongAnswers:
  - sql: |
      SELECT user_id
      FROM orders
      ORDER BY user_id
    reason: DISTINCT がなく、複数回注文した会員が注文の数だけ繰り返し出てくる
  - sql: |
      SELECT DISTINCT user_id, ordered_at
      FROM orders
      ORDER BY user_id
    reason: DISTINCT は選択した列の組み合わせ全体で重複を除くため、`ordered_at` を加えると会員が重複し、列の数も違う
hints:
  - 結果の重複行を取り除くには、`SELECT` の直後に `DISTINCT` を付けます。
  - '`DISTINCT` は SELECT に並べた**列全体の組み合わせ**で重複を判定します。'
---

## 解説

### 考え方

`orders` は 1 注文 1 行なので、複数回注文した会員の `user_id` は何度も現れます。「会員の一覧」がほしいときは重複を取り除きます。

### 模範解答の説明

```sql
SELECT DISTINCT user_id
FROM orders
ORDER BY user_id
```

`DISTINCT` は結果の行から重複を取り除きます。

### よくある間違い

- `DISTINCT` を付け忘れて、同じ会員が複数行出てしまう。
- 列を増やすと、`DISTINCT` は**列の組み合わせ**で判定するので重複が残ります。`SELECT DISTINCT user_id, ordered_at` は「会員と注文日の組み合わせ」の一覧になります。`DISTINCT` は特定の 1 列だけに効くわけではありません。

### 方言メモ

`DISTINCT` は MySQL でも同じように使えます。PostgreSQL には `DISTINCT ON (列)` という独自の構文もあります。
