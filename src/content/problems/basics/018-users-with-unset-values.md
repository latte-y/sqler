---
title: 未登録の項目を「未設定」と表示
course: basics
order: 18
difficulty: easy
dataset: ec
ordered: true
tags: [COALESCE, "NULL", TO_CHAR]
statement: |
  会員一覧画面に表示するデータを作ります。都道府県（`prefecture`）や生年月日（`birth_date`）が未登録（NULL）の会員は、空欄ではなく「未設定」と表示します。実務では、管理画面や帳票で NULL をそのまま出さないために使う書き方です。

  - 使うテーブル: `users`
  - 出力する列は `id`、`name`、`prefecture`（NULL のときは `'未設定'`）、`birth_date`（`'1988-04-12'` のような `YYYY-MM-DD` 形式の文字列。NULL のときは `'未設定'`）の 4 列（この順）
  - 会員ID（`id`）の小さい順に並べる
  - 全会員を出力する
answers:
  postgres: |
    SELECT id,
           name,
           COALESCE(prefecture, '未設定') AS prefecture,
           COALESCE(TO_CHAR(birth_date, 'YYYY-MM-DD'), '未設定') AS birth_date
    FROM users
    ORDER BY id
wrongAnswers:
  - sql: |
      SELECT id,
             name,
             COALESCE(prefecture, '未設定') AS prefecture,
             COALESCE(birth_date, '未設定') AS birth_date
      FROM users
      ORDER BY id
    reason: '`birth_date` は日付型なので、文字列の `''未設定''` を `COALESCE` の候補にすると型が合わずエラーになる。先に `TO_CHAR` で文字列にする'
  - sql: |
      SELECT id,
             name,
             prefecture,
             TO_CHAR(birth_date, 'YYYY-MM-DD') AS birth_date
      FROM users
      ORDER BY id
    reason: '`COALESCE` を使っていないので、未登録の会員は「未設定」ではなく NULL のまま'
  - sql: |
      SELECT id,
             name,
             COALESCE(prefecture, '未設定') AS prefecture,
             COALESCE(TO_CHAR(birth_date, 'YYYY-MM-DD'), '未設定') AS birth_date
      FROM users
      WHERE prefecture IS NOT NULL
      ORDER BY id
    reason: '`WHERE` で都道府県が未登録の会員を除いてしまっており、全会員が出力されない'
hints:
  - '`COALESCE(列, 代わりの値)` は、列が NULL のときに代わりの値を返します。左から順に見て、最初に NULL でない値を返す関数です。'
  - '`COALESCE` に渡す値は同じ型でなければなりません。日付の列に文字列を代わりに渡すには、先に日付を文字列に変換します。'
---

## 解説

実務では、NULL のまま画面や CSV に出すと空欄になって「入力漏れ」か「値が空」かの区別がつかないため、「未設定」などの表示用の値に置き換えることがよくあります。

### 考え方

`COALESCE(a, b, ...)` は、引数を左から順に見て最初に NULL でない値を返します。都道府県は文字列なので、そのまま `COALESCE(prefecture, '未設定')` で置き換えられます。

生年月日は日付型です。`COALESCE` の引数は同じ型にそろえる必要があるため、日付のまま `'未設定'` を渡すと型が合わずエラーになります。先に `TO_CHAR` で `YYYY-MM-DD` の文字列にしてから `COALESCE` に渡します。NULL を `TO_CHAR` に渡すと結果も NULL になるので、未登録の会員はちゃんと「未設定」になります。

### 模範解答の説明

```sql
SELECT id,
       name,
       COALESCE(prefecture, '未設定') AS prefecture,
       COALESCE(TO_CHAR(birth_date, 'YYYY-MM-DD'), '未設定') AS birth_date
FROM users
ORDER BY id
```

### よくある間違い

- 日付の列に文字列を代わりの値として渡して、型が合わずエラーになる。
- `WHERE ... IS NOT NULL` で行ごと除いてしまう。置き換えたいだけなら、行は残します。
- 表示用に置き換えた値を、あとの集計や結合に使ってしまう。`'未設定'` は本物の値ではないので、集計用のデータでは NULL のまま扱うほうが安全です。

### 方言メモ

`COALESCE` は MySQL でも使えます（標準 SQL）。MySQL では `DATE_FORMAT(birth_date, '%Y-%m-%d')` で日付を文字列にします。MySQL は型の暗黙の変換が緩く、日付に文字列を混ぜてもエラーにならない場合がありますが、結果の型が意図とずれやすいので、明示的に変換するのが安全です。
