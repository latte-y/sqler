---
title: 商品の税込価格
course: basics
order: 3
difficulty: easy
dataset: ec
ordered: true
tags: [SELECT, 算術演算, ROUND]
statement: |
  `products` テーブルの全商品について、価格に消費税 10% を加えた税込価格を求めてください。

  - 出力する列は `id`、`name`、`price`、`price_with_tax`（税込価格）の 4 列（この順）
  - 税込価格は `price` × 1.1 を小数第 1 位で四捨五入して整数にした値（`ROUND`。ちょうど 0.5 のときは切り上げ）
  - '`id` の小さい順に並べる'
answers:
  postgres: |
    SELECT id, name, price, ROUND(price * 1.1) AS price_with_tax
    FROM products
    ORDER BY id
wrongAnswers:
  - sql: |
      SELECT id, name, price, price * 0.1 AS price_with_tax
      FROM products
      ORDER BY id
    reason: 「消費税額」を計算していて、税込価格になっていない（`price * 1.1` が必要）
  - sql: |
      SELECT id, name, price, ROUND(price * (1 + 10 / 100)) AS price_with_tax
      FROM products
      ORDER BY id
    reason: 整数同士の割り算 `10 / 100` は 0 になるため、税込価格が元の価格と同じになる
hints:
  - 税込価格は `price * 1.1` で計算できます。
  - 四捨五入して整数にするには `ROUND(式)` を使います。
---

## 解説

### 考え方

`SELECT` には列だけでなく、四則演算などの**式**を書けます。式には `AS` で名前を付けておくと、結果が読みやすくなります。

### 模範解答の説明

```sql
SELECT id, name, price, ROUND(price * 1.1) AS price_with_tax
FROM products
ORDER BY id
```

`price * 1.1` は小数を含む値になるため、`ROUND` で整数に丸めています。`ROUND(値, 桁数)` と書けば小数点以下の桁数を指定でき、省略すると整数に丸めます。

### よくある間違い

- 税込価格ではなく税額（`price * 0.1`）を求めてしまう。
- `1 + 10 / 100` と書くと、**整数同士の割り算は小数点以下が切り捨てられる**ため `10 / 100` は 0 になり、結果は `price * 1` になってしまいます。小数を使いたいときは `1.1` や `10 / 100.0` のように、どちらかを小数にします。

### 方言メモ

`ROUND(price * 1.1)` は MySQL でも動きます。ただし、整数同士の割り算は MySQL だと小数になる（`10 / 100` は `0.1000`）など、割り算の扱いが PostgreSQL と異なります。
