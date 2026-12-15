---
title: 誕生月の会員（クーポン配布）
course: basics
order: 20
difficulty: easy
dataset: ec
ordered: true
tags: [EXTRACT, WHERE, 日付, "NULL"]
statement: |
  12 月の誕生日クーポンを配る対象の会員を抽出してください。実務では、キャンペーンの配信対象リストを作るときの典型的な条件です。

  - 使うテーブル: `users`
  - 誕生日の月が 12 月である会員（生まれた年は問わない）
  - 生年月日（`birth_date`）が未登録（NULL）の会員は対象外
  - 出力する列は `id`、`name`、`birth_date` の 3 列（この順）
  - 会員ID（`id`）の小さい順に並べる
answers:
  postgres: |
    SELECT id, name, birth_date
    FROM users
    WHERE EXTRACT(MONTH FROM birth_date) = 12
    ORDER BY id
wrongAnswers:
  - sql: |
      SELECT id, name, birth_date
      FROM users
      WHERE EXTRACT(DAY FROM birth_date) = 12
      ORDER BY id
    reason: '`DAY`（日）を取り出しており、12 月ではなく 12 日生まれの会員を返している'
  - sql: |
      SELECT id, name, birth_date
      FROM users
      WHERE birth_date BETWEEN '2025-12-01' AND '2025-12-31'
      ORDER BY id
    reason: 年まで含めて期間を指定しているため、2025 年 12 月生まれの会員しか該当しない。誕生月は年を問わず「月」だけを比べる
hints:
  - '`EXTRACT(MONTH FROM 日付列)` で、日付から月の数値（1〜12）を取り出せます。'
  - '生まれた年は問わないので、日付の範囲ではなく月の数値を比べます。NULL の会員は `= 12` が真にならないので、自然に除外されます。'
---

## 解説

実務では、誕生日クーポンや誕生月の特典メールなど、「今月が誕生月の会員」を毎月抽出する場面があります。

### 考え方

誕生日は年によらず毎年めぐってくるので、「誕生日が何月か」だけを比べます。`EXTRACT(MONTH FROM birth_date)` は日付から月の数値を返すので、`= 12` と比べれば 12 月生まれの会員を絞れます。

### 模範解答の説明

```sql
SELECT id, name, birth_date
FROM users
WHERE EXTRACT(MONTH FROM birth_date) = 12
ORDER BY id
```

`birth_date` が NULL の会員は、`EXTRACT` の結果も NULL になり、`NULL = 12` は真にならないため、結果に含まれません。

### よくある間違い

- `EXTRACT(DAY ...)` と書いて、月ではなく日を比べる。
- `BETWEEN '2025-12-01' AND '2025-12-31'` のように年つきの範囲で絞る。生まれた年が違う会員が漏れます。
- 毎月配るなら、`12` を固定せず、実行時の月を渡す形にします（このコースの問題では 12 月に固定しています）。

### 方言メモ

`EXTRACT(MONTH FROM 日付)` は MySQL でも同じ書き方で使えます。MySQL には `MONTH(日付)` という短い書き方もあります。
