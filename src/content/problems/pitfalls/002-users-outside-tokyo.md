---
title: 東京都以外の会員
course: pitfalls
order: 2
difficulty: easy
dataset: ec
ordered: true
tags: ["NULL", IS NULL, WHERE, つまずき]
statement: |
  東京都に住んでいない会員を取り出してください。都道府県が未登録（`prefecture` が NULL）の会員も、東京都に住んでいるとは言えないので対象に含めます。

  - 使うテーブル: `users`
  - 出力する列は `id`（会員ID）、`name`（氏名）、`prefecture`（都道府県）の 3 列（この順）
  - 会員ID（`id`）の小さい順に並べる
answers:
  postgres: |
    SELECT id, name, prefecture
    FROM users
    WHERE prefecture <> '東京都'
       OR prefecture IS NULL
    ORDER BY id
wrongAnswers:
  - sql: |
      SELECT id, name, prefecture
      FROM users
      WHERE prefecture <> '東京都'
      ORDER BY id
    reason: NULL との比較は常に「不明（UNKNOWN）」になり `WHERE` を通らないため、都道府県が未登録の会員が結果から消える。エラーにはならない
  - sql: |
      SELECT id, name, prefecture
      FROM users
      WHERE prefecture <> '東京都'
        AND prefecture IS NULL
      ORDER BY id
    reason: '`AND` でつないでいるため、「東京都ではない」と「NULL」を同時に満たす行が必要になり、常に 0 行になる。`OR` でつなぐ'
hints:
  - 都道府県が NULL の行では、`prefecture <> '東京都'` の結果は TRUE でも FALSE でもなく「不明」になります。
  - NULL の行は `IS NULL` で別に拾い、`OR` でつなぎます。PostgreSQL なら `IS DISTINCT FROM` でも書けます。
---

## 解説

### 考え方

「東京都ではない」だけなら `<>` で書けそうに見えますが、都道府県が NULL の会員が含まれます。NULL は「値が分からない」状態なので、`<>` や `=` で比べても TRUE にならないのがポイントです。

### 模範解答の説明

```sql
SELECT id, name, prefecture
FROM users
WHERE prefecture <> '東京都'
   OR prefecture IS NULL
ORDER BY id
```

- `prefecture <> '東京都'` は、都道府県が入っていて東京都以外の会員を拾います。
- `prefecture IS NULL` は、未登録の会員を拾います。
- 2 つを `OR` でつなぐことで、両方を結果に含めます。サンプルデータでは 15 人です。

### なぜ間違った書き方でもエラーにならないのか

`WHERE prefecture <> '東京都'` だけで書いてもエラーにならず、それらしい結果が返ります。しかし NULL を含む行の判定は TRUE でも FALSE でもなく「不明（UNKNOWN）」になり、`WHERE` は TRUE の行だけを残すため、NULL の行は黙って消えます。

サンプルデータでは、`<> '東京都'` だけだと 13 人になり、NULL の会員 2 人が抜け落ちます。

### 正しい書き方

- `WHERE prefecture <> '東京都' OR prefecture IS NULL`（模範解答）
- `WHERE prefecture IS DISTINCT FROM '東京都'`: NULL を 1 つの値のように扱って比べる PostgreSQL の書き方です。

### よくある間違い

- **`<>` だけで書く**: NULL の行が消えます。「〜以外」という条件では、NULL の扱いを必ず考えます。
- **`OR` と `AND` を取り違える**: `<> '東京都' AND IS NULL` は同時に満たせないので 0 行になります。

### 方言メモ

`IS DISTINCT FROM` は PostgreSQL の書き方です。MySQL では同じ意味の `NOT (prefecture <=> '東京都')`（NULL 安全な等価演算子 `<=>`）を使います。`OR ... IS NULL` の書き方は MySQL でもそのまま動きます。
