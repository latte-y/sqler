---
title: 会員ディメンション
course: modeling
order: 3
difficulty: medium
dataset: ec
ordered: true
tags: [CREATE TABLE AS, CASE, COALESCE, "NULL", ディメンション, データモデリング]
statement: |
  会員の属性を分析しやすい形にまとめたテーブル `dim_customer` を、`users` から作ってください。

  - テーブル名は `dim_customer`
  - 列は `customer_id`（会員ID）、`name`（氏名）、`prefecture`（都道府県）、`age_group`（年代）の 4 列（この順）
  - `prefecture` が NULL の会員は `'不明'` にする
  - `age_group` は、2025-09-30 時点の満年齢（誕生日が来ていなければ 1 つ引く）で決める。19 歳以下は `'10代'`、20〜29 歳は `'20代'`、30〜39 歳は `'30代'`、40〜49 歳は `'40代'`、50〜59 歳は `'50代'`、60〜69 歳は `'60代'`、70 歳以上は `'70代以上'`
  - `birth_date` が NULL の会員の `age_group` は `'不明'`
  - 行は会員 1 人につき 1 行（注文のない会員も含める）
answers:
  postgres: |
    CREATE TABLE dim_customer AS
    SELECT
      id AS customer_id,
      name,
      COALESCE(prefecture, '不明') AS prefecture,
      CASE
        WHEN birth_date IS NULL THEN '不明'
        WHEN DATE_PART('year', AGE(DATE '2025-09-30', birth_date)) < 20 THEN '10代'
        WHEN DATE_PART('year', AGE(DATE '2025-09-30', birth_date)) < 30 THEN '20代'
        WHEN DATE_PART('year', AGE(DATE '2025-09-30', birth_date)) < 40 THEN '30代'
        WHEN DATE_PART('year', AGE(DATE '2025-09-30', birth_date)) < 50 THEN '40代'
        WHEN DATE_PART('year', AGE(DATE '2025-09-30', birth_date)) < 60 THEN '50代'
        WHEN DATE_PART('year', AGE(DATE '2025-09-30', birth_date)) < 70 THEN '60代'
        ELSE '70代以上'
      END AS age_group
    FROM users
check: |
  SELECT customer_id, name, prefecture, age_group
  FROM dim_customer
  ORDER BY customer_id
wrongAnswers:
  - sql: |
      CREATE TABLE dim_customer AS
      SELECT
        id AS customer_id,
        name,
        prefecture,
        CASE
          WHEN birth_date IS NULL THEN '不明'
          WHEN DATE_PART('year', AGE(DATE '2025-09-30', birth_date)) < 20 THEN '10代'
          WHEN DATE_PART('year', AGE(DATE '2025-09-30', birth_date)) < 30 THEN '20代'
          WHEN DATE_PART('year', AGE(DATE '2025-09-30', birth_date)) < 40 THEN '30代'
          WHEN DATE_PART('year', AGE(DATE '2025-09-30', birth_date)) < 50 THEN '40代'
          WHEN DATE_PART('year', AGE(DATE '2025-09-30', birth_date)) < 60 THEN '50代'
          WHEN DATE_PART('year', AGE(DATE '2025-09-30', birth_date)) < 70 THEN '60代'
          ELSE '70代以上'
        END AS age_group
      FROM users
    reason: "都道府県の NULL を `'不明'` に置き換えていない。NULL のままだと、集計や絞り込みで「どれにも当てはまらない行」になってしまう"
  - sql: |
      CREATE TABLE dim_customer AS
      SELECT
        id AS customer_id,
        name,
        COALESCE(prefecture, '不明') AS prefecture,
        CASE
          WHEN DATE_PART('year', AGE(DATE '2025-09-30', birth_date)) < 20 THEN '10代'
          WHEN DATE_PART('year', AGE(DATE '2025-09-30', birth_date)) < 30 THEN '20代'
          WHEN DATE_PART('year', AGE(DATE '2025-09-30', birth_date)) < 40 THEN '30代'
          WHEN DATE_PART('year', AGE(DATE '2025-09-30', birth_date)) < 50 THEN '40代'
          WHEN DATE_PART('year', AGE(DATE '2025-09-30', birth_date)) < 60 THEN '50代'
          WHEN DATE_PART('year', AGE(DATE '2025-09-30', birth_date)) < 70 THEN '60代'
          ELSE '70代以上'
        END AS age_group
      FROM users
    reason: "`birth_date` が NULL の会員を先に拾っていない。年齢が NULL になり、どの `WHEN` にも当てはまらず `ELSE` の `'70代以上'` に入ってしまう"
  - sql: |
      CREATE TABLE dim_customer AS
      SELECT
        id AS customer_id,
        name,
        COALESCE(prefecture, '不明') AS prefecture,
        CASE
          WHEN birth_date IS NULL THEN '不明'
          WHEN 2025 - EXTRACT(YEAR FROM birth_date) < 20 THEN '10代'
          WHEN 2025 - EXTRACT(YEAR FROM birth_date) < 30 THEN '20代'
          WHEN 2025 - EXTRACT(YEAR FROM birth_date) < 40 THEN '30代'
          WHEN 2025 - EXTRACT(YEAR FROM birth_date) < 50 THEN '40代'
          WHEN 2025 - EXTRACT(YEAR FROM birth_date) < 60 THEN '50代'
          WHEN 2025 - EXTRACT(YEAR FROM birth_date) < 70 THEN '60代'
          ELSE '70代以上'
        END AS age_group
      FROM users
    reason: '年の差だけで年齢を出していて、誕生日がまだ来ていない会員が 1 歳多くなる。基準日（2025-09-30）の時点で誕生日が来ていない人は、年代が 1 つ上にずれることがある。`AGE()` で満年齢を求める'
hints:
  - "満年齢は `DATE_PART('year', AGE(基準日, birth_date))` で求められます。基準日は `DATE '2025-09-30'` のように固定します。"
  - "`CASE` は上から順に評価されます。`birth_date IS NULL` を最初に書いて、NULL の会員を `'不明'` に振り分けます。"
---

## 解説

### 考え方

会員の「年代」や「都道府県」は、分析で切り口としてよく使います。ところが元の `users` には生年月日はあっても年代はなく、都道府県には NULL が混ざっています。ディメンションを作る時点で、年代を計算し、NULL を意味のある値（`'不明'`）にしておけば、使う側は `GROUP BY age_group` だけで集計できます。

### 模範解答の説明

```sql
CREATE TABLE dim_customer AS
SELECT
  id AS customer_id,
  name,
  COALESCE(prefecture, '不明') AS prefecture,
  CASE
    WHEN birth_date IS NULL THEN '不明'
    WHEN DATE_PART('year', AGE(DATE '2025-09-30', birth_date)) < 20 THEN '10代'
    ...
    ELSE '70代以上'
  END AS age_group
FROM users
```

- `AGE(基準日, 生年月日)` は経過期間を返し、`DATE_PART('year', ...)` でその年の部分（満年齢）を取り出します。
- 基準日を `DATE '2025-09-30'` で固定しているので、いつ実行しても同じ結果になります。`CURRENT_DATE` を使うと、実行する日によって年代がずれます。
- `CASE` は上から順に評価されるので、`birth_date IS NULL` を先に書きます。
- サンプルデータでは 20 人全員が入ります。都道府県が NULL の会員は 2 人、生年月日が NULL の会員は 3 人です。

### なぜ NULL を '不明' にするのか

NULL は比較や集計で「どれにも当てはまらない」扱いになりがちです。`GROUP BY` では NULL 専用のグループになり、`WHERE prefecture <> '東京都'` では NULL の行が黙って消えます。ディメンションで `'不明'` と明示しておけば、「不明も 1 つの区分」として扱えます。

実務では年代のように、毎回計算すると結果がぶれる属性は、基準日を決めてディメンションに焼き込むのが一般的です。

### よくある間違い

- **NULL を放置する**: 集計から漏れたり、意図しないグループに入ったりします。
- **`CASE` の順序**: 先に `birth_date IS NULL` を判定しないと、NULL の会員が `ELSE` に入ります。
- **年の差だけで年齢を出す**: 誕生日が来ていない人が 1 歳多くなります。

### 方言メモ

`AGE()` と `DATE_PART` は PostgreSQL の書き方です。MySQL では、満年齢を `TIMESTAMPDIFF(YEAR, birth_date, '2025-09-30')` で求められます。`COALESCE` と `CASE` は同じように使えます。
