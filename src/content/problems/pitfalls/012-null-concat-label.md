---
title: 宛名ラベルの作成
course: pitfalls
order: 12
difficulty: easy
dataset: ec
ordered: true
tags: [CONCAT, COALESCE, "NULL", 文字列連結, つまずき]
statement: |
  会員にメールを送るときの宛名ラベルを作ってください。ラベルは `氏名（都道府県）` の形にします（例: `佐藤 太郎（東京都）`）。実務では、メールの宛名や発送リストの表示名を作る場面で使います。

  都道府県が登録されていない会員（`prefecture` が NULL）は、`氏名（未登録）` とします。

  - 使うテーブル: `users`
  - 出力する列は `id`（会員ID）、`label`（宛名ラベル）の 2 列（この順）
  - 全会員を出力し、`id` の小さい順に並べる
answers:
  postgres: |
    SELECT
      id,
      name || '（' || COALESCE(prefecture, '未登録') || '）' AS label
    FROM users
    ORDER BY id
wrongAnswers:
  - sql: |
      SELECT
        id,
        name || '（' || prefecture || '）' AS label
      FROM users
      ORDER BY id
    reason: "`||` は片方が NULL だと結果全体が NULL になるため、都道府県が NULL の会員のラベルが丸ごと NULL になる"
  - sql: |
      SELECT
        id,
        CONCAT(name, '（', prefecture, '）') AS label
      FROM users
      ORDER BY id
    reason: "`CONCAT` は NULL を空文字として扱うので、NULL にはならないが、都道府県が NULL の会員が `氏名（）` になり、「未登録」と表示されない"
  - sql: |
      SELECT
        id,
        COALESCE(name || '（' || prefecture || '）', '未登録') AS label
      FROM users
      ORDER BY id
    reason: "連結した結果全体に `COALESCE` をかけているため、都道府県が NULL の会員は氏名まで消えて `未登録` だけになる。NULL を置き換える相手は都道府県の列だけ"
hints:
  - "PostgreSQL では、`||` で NULL をつなぐと結果が NULL になります。"
  - NULL を置き換えるのは `COALESCE(prefecture, '未登録')` のように、NULL になりうる列だけにします。
---

## 解説

### 考え方

文字列を `||` でつなぐとき、1 つでも NULL が混ざると、結果全体が NULL になります。NULL は「不明な値」なので、不明な値をつないだ結果も不明になる、という扱いです。NULL になりうる列は、つなぐ前に `COALESCE` で代わりの文字列に置き換えます。

### 模範解答の説明

```sql
SELECT
  id,
  name || '（' || COALESCE(prefecture, '未登録') || '）' AS label
FROM users
ORDER BY id
```

- `COALESCE(prefecture, '未登録')` は、`prefecture` が NULL のときだけ `'未登録'` を返します。
- 置き換えは、NULL になる列（`prefecture`）にだけ行います。`name` は `NOT NULL` の列なので不要です。
- サンプルデータの 20 人のうち、都道府県が未登録の会員は 2 人（会員 9 の `小林 亮`、会員 14 の `松本 琴音`）で、ラベルは `小林 亮（未登録）` のようになります。

### なぜ間違った書き方でもエラーにならないのか

`name || '（' || prefecture || '）'` は構文として正しく、エラーも警告も出ません。ほとんどの行は正しいラベルになり、NULL の行だけが NULL になるので、一覧を目で見ても気づきにくく、そのままメールの宛名にすると該当の会員だけ宛名が空になります。

### 関数ごとの NULL の扱い

| 書き方 | 都道府県が NULL のときの結果 |
|---|---|
| `name \|\| '（' \|\| prefecture \|\| '）'` | NULL（全体が消える） |
| `CONCAT(name, '（', prefecture, '）')` | `氏名（）`（NULL を空文字として扱う） |
| `name \|\| '（' \|\| COALESCE(prefecture, '未登録') \|\| '）'` | `氏名（未登録）` |

### よくある間違い

- **`||` で NULL の列をそのままつなぐ**: ラベル全体が NULL になります。
- **`CONCAT` なら安全だと思い込む**: NULL にはなりませんが、空のカッコ `（）` が残り、表示が不自然になります。
- **連結全体を `COALESCE` で包む**: NULL になるのは都道府県の部分だけなのに、氏名ごと置き換わります。

### 方言メモ

MySQL では `||` は文字列連結ではなく論理和の演算子（既定の設定の場合）なので、`CONCAT(name, '（', COALESCE(prefecture, '未登録'), '）')` と書きます。MySQL の `CONCAT` は、引数に NULL があると結果が NULL になります（PostgreSQL の `CONCAT` とは逆）。どの DB でも、NULL になりうる列は `COALESCE` で置き換えてからつなぐのが安全です。
