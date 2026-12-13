---
title: 列ごとの欠損数
course: quality
order: 1
difficulty: easy
dataset: staging
ordered: false
tags: [COUNT, "NULL", データ品質]
statement: |
  取り込んだ顧客データ `stg_customers` で、列ごとの欠損（NULL）がどれだけあるかを調べてください。

  - 対象は `stg_customers` の全行（重複している行もそのまま数える）
  - 出力する列は `total_rows`（全体の行数）、`email_nulls`（`email` が NULL の行数）、`prefecture_nulls`（`prefecture` が NULL の行数）、`signup_date_nulls`（`signup_date` が NULL の行数）の 4 列（この順）
  - 結果は 1 行になる
  - 空文字 `''` は NULL ではないので、欠損として数えない
answers:
  postgres: |
    SELECT
      COUNT(*) AS total_rows,
      COUNT(*) - COUNT(email) AS email_nulls,
      COUNT(*) - COUNT(prefecture) AS prefecture_nulls,
      COUNT(*) - COUNT(signup_date) AS signup_date_nulls
    FROM stg_customers
wrongAnswers:
  - sql: |
      SELECT
        COUNT(*) AS total_rows,
        COUNT(email) AS email_nulls,
        COUNT(prefecture) AS prefecture_nulls,
        COUNT(signup_date) AS signup_date_nulls
      FROM stg_customers
    reason: '`COUNT(列)` は NULL でない行の数を返す。欠損数ではなく入力済みの件数を出してしまっている'
  - sql: |
      SELECT
        COUNT(*) AS total_rows,
        COUNT(*) FILTER (WHERE email = NULL) AS email_nulls,
        COUNT(*) FILTER (WHERE prefecture = NULL) AS prefecture_nulls,
        COUNT(*) FILTER (WHERE signup_date = NULL) AS signup_date_nulls
      FROM stg_customers
    reason: NULL は `= NULL` では比較できず、条件が常に「不明」になるため、欠損数がすべて 0 になる。`IS NULL` を使う必要がある
hints:
  - '`COUNT(*)` は NULL を含む全行を数え、`COUNT(列)` はその列が NULL でない行だけを数えます。この差が欠損数です。'
  - '`COUNT(*) FILTER (WHERE 列 IS NULL)` でも同じ値が出せます。`= NULL` ではなく `IS NULL` を使います。'
---

## 解説

### 考え方

データを取り込んだ直後は、まず「どの列がどれだけ欠けているか」を見ます。欠損の多い列は、あとの集計や結合で結果を歪めるからです。

### 模範解答の説明

```sql
SELECT
  COUNT(*) AS total_rows,
  COUNT(*) - COUNT(email) AS email_nulls,
  COUNT(*) - COUNT(prefecture) AS prefecture_nulls,
  COUNT(*) - COUNT(signup_date) AS signup_date_nulls
FROM stg_customers
```

- `COUNT(*)` は NULL かどうかにかかわらず全行を数えます。
- `COUNT(email)` は `email` が NULL でない行だけを数えます。
- したがって `COUNT(*) - COUNT(email)` が、`email` の NULL の数になります。

サンプルデータでは、全体 19 行のうち `email` が 2 行、`prefecture` が 3 行、`signup_date` が 1 行欠けています。`COUNT(*) FILTER (WHERE email IS NULL)` と書いても同じ結果になります。

### よくある間違い

- **`COUNT(列)` をそのまま欠損数だと思う**: `COUNT(列)` は入力済みの件数です。欠損数にするには全体の行数から引きます。
- **`= NULL` で比較する**: NULL との比較は常に「不明」になるので、1 行も数えられず 0 になります。NULL の判定は `IS NULL` で行います。
- **空文字を欠損に含める**: `''` は「値が空」という文字列で、NULL とは別物です。空文字の検出は別のチェックとして行います（この問題では対象外です）。

実務では、このチェックを取り込みのたびに自動で流し、必須の列で欠損数が 0 でなければ通知する、という使い方をします。

### 方言メモ

`COUNT(*) - COUNT(列)` は MySQL でも同じように動きます。`COUNT(*) FILTER (WHERE ...)` は MySQL にないので、`SUM(列 IS NULL)` や `COUNT(CASE WHEN 列 IS NULL THEN 1 END)` で書き換えます。
