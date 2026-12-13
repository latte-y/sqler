---
title: 日付ディメンション
course: modeling
order: 4
difficulty: medium
dataset: ec
ordered: true
tags: [CREATE TABLE AS, generate_series, 日付, ディメンション, データモデリング]
statement: |
  日付の切り口をまとめたテーブル `dim_date`（日付ディメンション）を作ってください。期間は、`orders.ordered_at` の最も古い日から最も新しい日まで（キャンセルされた注文も含めて決める）です。

  - テーブル名は `dim_date`
  - 列は次の 7 列（この順）
    - `date_key`: 日付を `YYYYMMDD` の形にした整数（例: 2025-01-05 は `20250105`）
    - `full_date`: 日付（`DATE` 型）
    - `year`: 年
    - `month`: 月
    - `day`: 日
    - `day_of_week`: 曜日の番号。月曜が 1、日曜が 7（ISO 方式）
    - `is_weekend`: 土曜・日曜なら `true`、それ以外は `false`
  - 行は期間内の日付 1 日につき 1 行。注文が 1 件もない日も含める
answers:
  postgres: |
    CREATE TABLE dim_date AS
    SELECT
      TO_CHAR(d, 'YYYYMMDD')::INTEGER AS date_key,
      d::DATE AS full_date,
      EXTRACT(YEAR FROM d)::INTEGER AS year,
      EXTRACT(MONTH FROM d)::INTEGER AS month,
      EXTRACT(DAY FROM d)::INTEGER AS day,
      EXTRACT(ISODOW FROM d)::INTEGER AS day_of_week,
      EXTRACT(ISODOW FROM d) IN (6, 7) AS is_weekend
    FROM generate_series(
      (SELECT MIN(ordered_at) FROM orders),
      (SELECT MAX(ordered_at) FROM orders),
      INTERVAL '1 day'
    ) AS g(d)
check: |
  SELECT date_key, full_date, year, month, day, day_of_week, is_weekend
  FROM dim_date
  ORDER BY date_key
wrongAnswers:
  - sql: |
      CREATE TABLE dim_date AS
      SELECT DISTINCT
        TO_CHAR(ordered_at, 'YYYYMMDD')::INTEGER AS date_key,
        ordered_at AS full_date,
        EXTRACT(YEAR FROM ordered_at)::INTEGER AS year,
        EXTRACT(MONTH FROM ordered_at)::INTEGER AS month,
        EXTRACT(DAY FROM ordered_at)::INTEGER AS day,
        EXTRACT(ISODOW FROM ordered_at)::INTEGER AS day_of_week,
        EXTRACT(ISODOW FROM ordered_at) IN (6, 7) AS is_weekend
      FROM orders
    reason: '注文のある日だけを拾っているため、注文がなかった日が抜ける。日付ディメンションは「注文のない日」も含めて、期間のすべての日を 1 行ずつ持つ'
  - sql: |
      CREATE TABLE dim_date AS
      SELECT
        TO_CHAR(d, 'YYYYMMDD')::INTEGER AS date_key,
        d::DATE AS full_date,
        EXTRACT(YEAR FROM d)::INTEGER AS year,
        EXTRACT(MONTH FROM d)::INTEGER AS month,
        EXTRACT(DAY FROM d)::INTEGER AS day,
        EXTRACT(DOW FROM d)::INTEGER AS day_of_week,
        EXTRACT(DOW FROM d) IN (0, 6) AS is_weekend
      FROM generate_series(
        (SELECT MIN(ordered_at) FROM orders),
        (SELECT MAX(ordered_at) FROM orders),
        INTERVAL '1 day'
      ) AS g(d)
    reason: '`DOW` は日曜が 0、月曜が 1 … 土曜が 6 になる。指定は月曜 1〜日曜 7 なので、`ISODOW` を使う'
  - sql: |
      CREATE TABLE dim_date AS
      SELECT
        TO_CHAR(d, 'YYYYMMDD')::INTEGER AS date_key,
        d::DATE AS full_date,
        EXTRACT(YEAR FROM d)::INTEGER AS year,
        EXTRACT(MONTH FROM d)::INTEGER AS month,
        EXTRACT(DAY FROM d)::INTEGER AS day,
        EXTRACT(ISODOW FROM d)::INTEGER AS day_of_week,
        EXTRACT(ISODOW FROM d) IN (6, 7) AS is_weekend
      FROM generate_series(
        (SELECT MIN(ordered_at) FROM orders WHERE status <> 'cancelled'),
        (SELECT MAX(ordered_at) FROM orders WHERE status <> 'cancelled'),
        INTERVAL '1 day'
      ) AS g(d)
    reason: '期間の端をキャンセルされていない注文で決めている。この問題の期間は、キャンセルも含めたすべての注文の最も古い日と最も新しい日'
hints:
  - "`generate_series(開始日, 終了日, INTERVAL '1 day')` で、期間の全日付を 1 日ずつ作れます。開始日・終了日は `MIN` / `MAX` で求めます。"
  - "曜日の番号は `EXTRACT(ISODOW FROM 日付)` で、月曜が 1、日曜が 7 になります。`date_key` は `TO_CHAR(日付, 'YYYYMMDD')` を整数にします。"
---

## 解説

### 考え方

日付ディメンションは、スタースキーマでほぼ必ず作るテーブルです。ファクト（売上など）は日付を `date_key` で持ち、年・月・曜日・休日かどうかといった切り口は `dim_date` から取ります。注文のない日も 1 行ずつ持たせておくことで、「注文のなかった日」を結果に出したり、日別の推移を欠けなく並べたりできます。

### 模範解答の説明

```sql
CREATE TABLE dim_date AS
SELECT
  TO_CHAR(d, 'YYYYMMDD')::INTEGER AS date_key,
  d::DATE AS full_date,
  EXTRACT(YEAR FROM d)::INTEGER AS year,
  EXTRACT(MONTH FROM d)::INTEGER AS month,
  EXTRACT(DAY FROM d)::INTEGER AS day,
  EXTRACT(ISODOW FROM d)::INTEGER AS day_of_week,
  EXTRACT(ISODOW FROM d) IN (6, 7) AS is_weekend
FROM generate_series(
  (SELECT MIN(ordered_at) FROM orders),
  (SELECT MAX(ordered_at) FROM orders),
  INTERVAL '1 day'
) AS g(d)
```

- `generate_series` は、開始から終了まで一定の間隔で行を作る関数です。注文の有無に関係なく、期間のすべての日が 1 行ずつ作られます。
- 結果は `timestamp` 型になるので、`d::DATE` で日付に戻します。
- `date_key` は `20250119` のような整数です。結合や絞り込みが速く、人間にも読みやすいので、日付ディメンションの主キーとしてよく使われます。
- サンプルデータでは、最初の注文日が 2025-01-19、最後が 2025-09-25 で、250 日分の行ができます。注文のある日は 16 日しかないので、注文のある日だけを拾うと 16 行に減ってしまいます。

### よくある間違い

- **注文のある日だけを拾う**: 注文のない日が消え、日別の集計に穴があきます。
- **`DOW` を使う**: 日曜が 0 になります。月曜 1〜日曜 7 が欲しいときは `ISODOW` です。
- **期間の決め方を変える**: キャンセルを除くかどうかで、最初と最後の日が変わります。

実務では、日付ディメンションを何年も先まで一括で作り、祝日フラグや会計年度・四半期の列も加えます。

### 方言メモ

`generate_series` は PostgreSQL の関数で、MySQL にはありません。MySQL では、再帰 CTE（`WITH RECURSIVE`）で日付を 1 日ずつ増やしながら作ります。曜日は `WEEKDAY()`（月曜が 0）や `DAYOFWEEK()`（日曜が 1）で、番号の振り方が PostgreSQL の `ISODOW` と違うので注意してください。
