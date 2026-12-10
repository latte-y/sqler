---
title: 指定都道府県の会員
course: basics
order: 5
difficulty: easy
dataset: ec
ordered: true
tags: [WHERE, IN]
statement: |
  `users` テーブルから、都道府県（`prefecture`）が「東京都」「神奈川県」「大阪府」のいずれかの会員を取り出してください。

  - 出力する列は `id`、`name`、`prefecture` の 3 列（この順）
  - '`id` の小さい順に並べる'
answers:
  postgres: |
    SELECT id, name, prefecture
    FROM users
    WHERE prefecture IN ('東京都', '神奈川県', '大阪府')
    ORDER BY id
wrongAnswers:
  - sql: |
      SELECT id, name, prefecture
      FROM users
      WHERE prefecture = '東京都'
        AND prefecture = '神奈川県'
        AND prefecture = '大阪府'
      ORDER BY id
    reason: 1 行の `prefecture` が同時に 3 つの値になることはないため、`AND` では 1 行も該当しない（「いずれか」は `OR` か `IN`）
  - sql: |
      SELECT id, name, prefecture
      FROM users
      WHERE prefecture NOT IN ('東京都', '神奈川県', '大阪府')
      ORDER BY id
    reason: '`NOT IN` は「いずれでもない」という逆の条件になっている'
hints:
  - 「A または B または C」は `OR` でつなぐこともできますが、値が増えると長くなります。
  - 複数の値のどれかに一致するかは `列 IN (値1, 値2, ...)` で書けます。
---

## 解説

### 考え方

「いずれかの値に一致する」という条件は、`OR` を並べるより `IN` を使うと短く読みやすく書けます。

### 模範解答の説明

```sql
SELECT id, name, prefecture
FROM users
WHERE prefecture IN ('東京都', '神奈川県', '大阪府')
ORDER BY id
```

これは `prefecture = '東京都' OR prefecture = '神奈川県' OR prefecture = '大阪府'` と同じ意味です。

### よくある間違い

- 日本語の「いずれか」を `AND` でつないでしまう。1 つの列が同時に複数の値になることはないので、結果は 0 行になります。
- `NOT IN` にすると逆の意味になります。なお、`prefecture` が NULL の会員は `IN` にも `NOT IN` にも該当しません（NULL との比較は真にならないため）。

### 方言メモ

`IN` は MySQL でもそのまま使えます。
