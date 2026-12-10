---
title: 価格帯別の商品分類
course: basics
order: 14
difficulty: easy
dataset: ec
ordered: true
tags: [CASE, SELECT]
statement: |
  `products` テーブルの全商品について、価格に応じた価格帯を付けて取り出してください。

  - 出力する列は `id`、`name`、`price`、`price_band`（価格帯）の 4 列（この順）
  - 価格帯の値は次のとおり
    - 3,980 円以下 → `手頃`
    - 3,981 円以上 9,800 円以下 → `標準`
    - 9,801 円以上 → `高級`
  - '`id` の小さい順に並べる'
answers:
  postgres: |
    SELECT
      id,
      name,
      price,
      CASE
        WHEN price <= 3980 THEN '手頃'
        WHEN price <= 9800 THEN '標準'
        ELSE '高級'
      END AS price_band
    FROM products
    ORDER BY id
wrongAnswers:
  - sql: |
      SELECT
        id,
        name,
        price,
        CASE
          WHEN price < 3980 THEN '手頃'
          WHEN price < 9800 THEN '標準'
          ELSE '高級'
        END AS price_band
      FROM products
      ORDER BY id
    reason: '`<=` を `<` にしてしまい、境界値（ちょうど 3,980 円・9,800 円）の商品が 1 つ上の価格帯になっている'
  - sql: |
      SELECT
        id,
        name,
        price,
        CASE
          WHEN price <= 9800 THEN '標準'
          WHEN price <= 3980 THEN '手頃'
          ELSE '高級'
        END AS price_band
      FROM products
      ORDER BY id
    reason: 'CASE は上の WHEN から順に評価される。先に広い条件を書いたため、3,980 円以下の商品も「標準」になる'
hints:
  - 条件で値を切り替えるには `CASE WHEN 条件 THEN 値 ... ELSE 値 END` を使います。
  - '`WHEN` は上から順に評価され、最初に真になったものが採用されます。範囲の狭い条件から書きましょう。'
---

## 解説

### 考え方

`CASE` 式は、条件に応じて返す値を切り替える「SQL の if 文」です。結果は 1 つの列の値になるので、`AS` で名前を付けて `SELECT` に書きます。

### 模範解答の説明

```sql
SELECT
  id,
  name,
  price,
  CASE
    WHEN price <= 3980 THEN '手頃'
    WHEN price <= 9800 THEN '標準'
    ELSE '高級'
  END AS price_band
FROM products
ORDER BY id
```

`WHEN` は上から順に評価されます。2 つ目の `WHEN` に到達する時点で「3,980 円より高い」ことは確定しているので、`price <= 9800` だけで「3,981 円以上 9,800 円以下」を表せます。

### よくある間違い

- `<` と `<=` の取り違え。境界値ちょうどの商品がどちらの価格帯になるかを確認しましょう。
- `WHEN` の順序を間違える。広い条件を先に書くと、後ろの条件に到達しません。
- `ELSE` を省略すると、どの条件にも合わない行は NULL になります。

### 方言メモ

`CASE` 式は MySQL でもそのまま動きます。MySQL には `IF(条件, 値1, 値2)` という関数もありますが、PostgreSQL にはないので、標準的な `CASE` を使うのが移植性の面で安全です。
