---
title: 会計年度と四半期を持つ日付ディメンション
course: modeling
order: 15
difficulty: medium
dataset: ec
ordered: true
tags: [CREATE TABLE AS, generate_series, 会計年度, 日付, ディメンション, データモデリング]
statement: |
  会計年度が 4 月始まりの会社向けに、会計年度と四半期の列を持つ日付ディメンション `dim_fiscal_date` を作ってください。決算資料では「2025 年度 第 1 四半期（4〜6 月）」のように、暦の年・四半期とはずれた区切りで集計します。

  - テーブル名は `dim_fiscal_date`
  - 期間は 2025-01-01 から 2026-03-31 まで（この両端を含む）
  - 列は次の 6 列（この順）
    - `date_key`: 日付を `YYYYMMDD` の形にした整数（例: 2025-04-01 は `20250401`）
    - `full_date`: 日付（`DATE` 型）
    - `fiscal_year`: 会計年度。4 月 1 日から翌年 3 月 31 日までを、始まる年の年度とする（2025-04-01〜2026-03-31 は 2025 年度。2025-03-31 は 2024 年度）
    - `fiscal_quarter`: 会計四半期（1〜4）。4〜6 月が 1、7〜9 月が 2、10〜12 月が 3、1〜3 月が 4
    - `fiscal_month`: 会計年度内の月の番号（1〜12）。4 月が 1、翌年 3 月が 12
    - `fiscal_label`: `'2025年度Q1'` のような文字列（`fiscal_year` と `fiscal_quarter` から作る）
  - 行は期間内の日付 1 日につき 1 行
answers:
  postgres: |
    CREATE TABLE dim_fiscal_date AS
    WITH days AS (
      SELECT d::DATE AS full_date
      FROM generate_series(DATE '2025-01-01', DATE '2026-03-31', INTERVAL '1 day') AS g(d)
    ),
    fiscal AS (
      SELECT
        full_date,
        EXTRACT(YEAR FROM full_date - INTERVAL '3 months')::INTEGER AS fiscal_year,
        (EXTRACT(MONTH FROM full_date)::INTEGER + 8) % 12 + 1 AS fiscal_month
      FROM days
    )
    SELECT
      TO_CHAR(full_date, 'YYYYMMDD')::INTEGER AS date_key,
      full_date,
      fiscal_year,
      (fiscal_month - 1) / 3 + 1 AS fiscal_quarter,
      fiscal_month,
      fiscal_year || '年度Q' || ((fiscal_month - 1) / 3 + 1) AS fiscal_label
    FROM fiscal
check: |
  SELECT date_key, full_date, fiscal_year, fiscal_quarter, fiscal_month, fiscal_label
  FROM dim_fiscal_date
  ORDER BY date_key
wrongAnswers:
  - sql: |
      CREATE TABLE dim_fiscal_date AS
      WITH days AS (
        SELECT d::DATE AS full_date
        FROM generate_series(DATE '2025-01-01', DATE '2026-03-31', INTERVAL '1 day') AS g(d)
      ),
      fiscal AS (
        SELECT
          full_date,
          EXTRACT(YEAR FROM full_date)::INTEGER AS fiscal_year,
          EXTRACT(MONTH FROM full_date)::INTEGER AS fiscal_month
        FROM days
      )
      SELECT
        TO_CHAR(full_date, 'YYYYMMDD')::INTEGER AS date_key,
        full_date,
        fiscal_year,
        EXTRACT(QUARTER FROM full_date)::INTEGER AS fiscal_quarter,
        fiscal_month,
        fiscal_year || '年度Q' || (EXTRACT(QUARTER FROM full_date)::INTEGER) AS fiscal_label
      FROM fiscal
    reason: '暦の年・四半期・月をそのまま使っている。会計年度は 4 月始まりなので、1〜3 月は前の年度に入り、四半期も 4〜6 月が第 1 四半期になる。月をずらして計算する'
  - sql: |
      CREATE TABLE dim_fiscal_date AS
      WITH days AS (
        SELECT d::DATE AS full_date
        FROM generate_series(DATE '2025-01-01', DATE '2026-03-31', INTERVAL '1 day') AS g(d)
      ),
      fiscal AS (
        SELECT
          full_date,
          EXTRACT(YEAR FROM full_date - INTERVAL '3 months')::INTEGER + 1 AS fiscal_year,
          (EXTRACT(MONTH FROM full_date)::INTEGER + 8) % 12 + 1 AS fiscal_month
        FROM days
      )
      SELECT
        TO_CHAR(full_date, 'YYYYMMDD')::INTEGER AS date_key,
        full_date,
        fiscal_year,
        (fiscal_month - 1) / 3 + 1 AS fiscal_quarter,
        fiscal_month,
        fiscal_year || '年度Q' || ((fiscal_month - 1) / 3 + 1) AS fiscal_label
      FROM fiscal
    reason: '会計年度を、終わる年（3 月が属する年）で数えている。この問題の年度は、始まる年の年度（2025-04-01〜2026-03-31 は 2025 年度）。1 年ずれてしまう'
  - sql: |
      CREATE TABLE dim_fiscal_date AS
      WITH days AS (
        SELECT d::DATE AS full_date
        FROM generate_series(DATE '2025-01-01', DATE '2026-03-31', INTERVAL '1 day') AS g(d)
      ),
      fiscal AS (
        SELECT
          full_date,
          EXTRACT(YEAR FROM full_date - INTERVAL '3 months')::INTEGER AS fiscal_year,
          (EXTRACT(MONTH FROM full_date)::INTEGER + 8) % 12 + 1 AS fiscal_month
        FROM days
      )
      SELECT
        TO_CHAR(full_date, 'YYYYMMDD')::INTEGER AS date_key,
        full_date,
        fiscal_year,
        EXTRACT(QUARTER FROM full_date)::INTEGER AS fiscal_quarter,
        fiscal_month,
        fiscal_year || '年度Q' || (EXTRACT(QUARTER FROM full_date)::INTEGER) AS fiscal_label
      FROM fiscal
    reason: '年度と月は会計年度で出しているが、四半期だけ暦の四半期（1〜3 月が 1）のままになっている。会計四半期は 4〜6 月が 1。会計月の番号から `(fiscal_month - 1) / 3 + 1` で出す'
hints:
  - "4 月始まりの年度は、日付から 3 か月引いた日付の年（`EXTRACT(YEAR FROM 日付 - INTERVAL '3 months')`）で求められます。2025-03-31 を 3 か月引くと 2024 年になります。"
  - '会計月は `(暦の月 + 8) % 12 + 1` で、4 月が 1、3 月が 12 になります。会計四半期は、会計月から `(会計月 - 1) / 3 + 1` と整数の割り算で求めます。'
---

## 解説

### 考え方

会社の決算は、1 月始まりとは限りません。日本では 4 月始まり（翌年 3 月まで）が多く、売上の報告は「2025 年度 第 1 四半期」のような単位で行われます。暦の年や四半期（`EXTRACT(YEAR ...)`、`EXTRACT(QUARTER ...)`）では、1〜3 月が前の年度に入ることを表せません。会計年度・四半期を日付ディメンションに最初から持たせておけば、ファクトを `date_key` で結合して `GROUP BY fiscal_year, fiscal_quarter` するだけで決算の区切りの集計ができ、「4 月始まり」のルールを集計のたびに SQL に書かずに済みます。

### 模範解答の説明

```sql
CREATE TABLE dim_fiscal_date AS
WITH days AS (
  SELECT d::DATE AS full_date
  FROM generate_series(DATE '2025-01-01', DATE '2026-03-31', INTERVAL '1 day') AS g(d)
),
fiscal AS (
  SELECT
    full_date,
    EXTRACT(YEAR FROM full_date - INTERVAL '3 months')::INTEGER AS fiscal_year,
    (EXTRACT(MONTH FROM full_date)::INTEGER + 8) % 12 + 1 AS fiscal_month
  FROM days
)
SELECT
  TO_CHAR(full_date, 'YYYYMMDD')::INTEGER AS date_key,
  full_date,
  fiscal_year,
  (fiscal_month - 1) / 3 + 1 AS fiscal_quarter,
  fiscal_month,
  fiscal_year || '年度Q' || ((fiscal_month - 1) / 3 + 1) AS fiscal_label
FROM fiscal
```

- `generate_series` で、期間の日付を 1 日ずつ作ります。
- 4 月始まりの会計年度は、日付を 3 か月前にずらすと暦の年と一致します。4 月 1 日の 3 か月前は 1 月 1 日（同じ年）、翌年 3 月 31 日の 3 か月前は 12 月 31 日（前の年）なので、年度は「始まる年」になります。
- 会計月は `(暦の月 + 8) % 12 + 1` です。4 月は 12 % 12 + 1 = 1、3 月は 11 % 12 + 1 = 12、1 月は 9 % 12 + 1 = 10 になります。
- 会計四半期は、会計月 1〜3 が 1、4〜6 が 2 … なので `(会計月 - 1) / 3 + 1` です。整数どうしの割り算は小数点以下が切り捨てられます。
- `fiscal_label` は、整数を `||` で文字列とつないで作ります。
- 期間は 455 日で、2025-01-01〜2025-03-31 は 2024 年度 Q4、2025-04-01 以降は 2025 年度になります。注文データに関係なく、日付の規則だけで決まるテーブルです。

### よくある間違い

- **暦の年・四半期をそのまま使う**: 1〜3 月が次の年度の扱いになり、決算の区切りとずれます。
- **年度を終わる年で数える**: 1 年ずれます。どちらの年で呼ぶかは会社ごとのルールなので、定義を問題文や設計書に残します。
- **一部の列だけを会計の規則にする**: 年度は会計なのに四半期は暦のまま、といった不一致が起きます。

### 方言メモ

`generate_series` は PostgreSQL の関数で、MySQL にはありません。MySQL では、再帰 CTE（`WITH RECURSIVE`）で日付を 1 日ずつ増やして作ります。日付から月を引くには、`DATE_SUB(日付, INTERVAL 3 MONTH)` と `YEAR()` を使います。文字列の連結は、MySQL では `||` ではなく `CONCAT()` を使います（`||` は論理 OR として扱われるのが既定です）。
