---
title: 都道府県が未登録の会員
course: basics
order: 8
difficulty: easy
dataset: ec
ordered: true
tags: [WHERE, IS NULL, "NULL"]
statement: |
  `users` テーブルから、都道府県（`prefecture`）が未登録（NULL）の会員を取り出してください。

  - 出力する列は `id`、`name`、`prefecture` の 3 列（この順）
  - '`id` の小さい順に並べる'
answers:
  postgres: |
    SELECT id, name, prefecture
    FROM users
    WHERE prefecture IS NULL
    ORDER BY id
wrongAnswers:
  - sql: |
      SELECT id, name, prefecture
      FROM users
      WHERE prefecture = NULL
      ORDER BY id
    reason: 'NULL との比較（`= NULL`）は常に「不明」となり真にならないため、1 行も返らない（`IS NULL` が必要）'
  - sql: |
      SELECT id, name, prefecture
      FROM users
      WHERE prefecture = ''
      ORDER BY id
    reason: 空文字と NULL は別物。未登録の会員は NULL で入っているので、空文字との比較では該当しない
hints:
  - NULL は「値が存在しない」ことを表す特別な値で、`=` では比較できません。
  - NULL かどうかの判定には `IS NULL`（NULL でないなら `IS NOT NULL`）を使います。
---

## 解説

### 考え方

NULL は「値が不明・未登録」を表します。「何かと等しいかどうか」は判断できないので、`NULL = NULL` も結果は真ではなく「不明（UNKNOWN）」になり、`WHERE` では行が除外されます。

### 模範解答の説明

```sql
SELECT id, name, prefecture
FROM users
WHERE prefecture IS NULL
ORDER BY id
```

NULL の判定には専用の `IS NULL` / `IS NOT NULL` を使います。

### よくある間違い

- `prefecture = NULL` や `prefecture <> NULL` と書く。エラーにはならず、ただ 1 行も返らないので気付きにくいミスです。
- 空文字 `''` と NULL を同じものだと思い込む。両者は別の値です。

### 方言メモ

`IS NULL` は MySQL でもそのまま使えます。
