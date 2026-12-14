---
title: 金額の外れ値の明細
course: quality
order: 13
difficulty: hard
dataset: staging
ordered: true
tags: [PERCENTILE_CONT, 四分位範囲, CTE, データ品質]
statement: |
  実務では、入力ミスや桁違いの値を見つけるために、平均ではなく四分位範囲（IQR）で外れ値を探すことがあります（平均は外れ値そのものに引っ張られるため）。取り込んだ注文明細 `stg_order_items` の明細金額（`quantity * unit_price`）で、外れ値の明細を取り出してください。

  - 明細金額は `quantity * unit_price`。`stg_order_items` のすべての行（範囲外の値や重複している行も含む）を対象に計算する
  - 明細金額が NULL の行（`quantity` か `unit_price` が NULL）は、四分位数の計算にも外れ値の判定にも含めない
  - 第 1 四分位数 `q1` と第 3 四分位数 `q3` は、`PERCENTILE_CONT(0.25)`・`PERCENTILE_CONT(0.75)` で全行から求める。`iqr` は `q3 - q1`
  - 外れ値は、明細金額が `q1 - 1.5 * iqr` より小さい、または `q3 + 1.5 * iqr` より大きい行（境界ちょうどは外れ値ではない）
  - 出力する列は `order_id`、`line_no`、`line_amount`（明細金額）、`side` の 4 列（この順）
  - `side` は、下限を下回るなら `'low'`、上限を上回るなら `'high'`
  - 並び順は `order_id` の昇順、同じ場合は `line_no` の昇順、さらに同じ場合は `line_amount` の昇順
answers:
  postgres: |
    WITH lines AS (
      SELECT order_id, line_no, quantity * unit_price AS line_amount
      FROM stg_order_items
    ),
    q AS (
      SELECT
        PERCENTILE_CONT(0.25) WITHIN GROUP (ORDER BY line_amount) AS q1,
        PERCENTILE_CONT(0.75) WITHIN GROUP (ORDER BY line_amount) AS q3
      FROM lines
    )
    SELECT
      l.order_id,
      l.line_no,
      l.line_amount,
      CASE WHEN l.line_amount < q.q1 - 1.5 * (q.q3 - q.q1) THEN 'low' ELSE 'high' END AS side
    FROM lines AS l
    CROSS JOIN q
    WHERE l.line_amount < q.q1 - 1.5 * (q.q3 - q.q1)
       OR l.line_amount > q.q3 + 1.5 * (q.q3 - q.q1)
    ORDER BY l.order_id, l.line_no, l.line_amount
wrongAnswers:
  - sql: |
      WITH lines AS (
        SELECT order_id, line_no, quantity * unit_price AS line_amount
        FROM stg_order_items
      ),
      q AS (
        SELECT
          PERCENTILE_CONT(0.25) WITHIN GROUP (ORDER BY line_amount) AS q1,
          PERCENTILE_CONT(0.75) WITHIN GROUP (ORDER BY line_amount) AS q3
        FROM lines
      )
      SELECT l.order_id, l.line_no, l.line_amount, 'high' AS side
      FROM lines AS l
      CROSS JOIN q
      WHERE l.line_amount > q.q3 + 1.5 * (q.q3 - q.q1)
      ORDER BY l.order_id, l.line_no, l.line_amount
    reason: '上限（大きすぎる値）しか見ておらず、負の金額のような小さすぎる外れ値を見逃す。外れ値は上下の両側にある'
  - sql: |
      WITH lines AS (
        SELECT order_id, line_no, quantity * unit_price AS line_amount
        FROM stg_order_items
      ),
      q AS (
        SELECT AVG(line_amount) AS m, STDDEV(line_amount) AS s FROM lines
      )
      SELECT
        l.order_id, l.line_no, l.line_amount,
        CASE WHEN l.line_amount < q.m THEN 'low' ELSE 'high' END AS side
      FROM lines AS l
      CROSS JOIN q
      WHERE ABS(l.line_amount - q.m) > 3 * q.s
      ORDER BY l.order_id, l.line_no, l.line_amount
    reason: '平均と標準偏差は外れ値そのものに引っ張られ、基準が甘くなる（外れ値が大きいほど標準偏差も大きくなって、見逃す）。四分位範囲は外れ値の影響を受けにくい'
hints:
  - '`PERCENTILE_CONT(0.25) WITHIN GROUP (ORDER BY ...)` で第 1 四分位数を求められます。四分位数は CTE で 1 行にまとめ、明細と `CROSS JOIN` します。'
  - '下限は `q1 - 1.5 * (q3 - q1)`、上限は `q3 + 1.5 * (q3 - q1)` です。`WHERE` で下限未満・上限超過のどちらかに絞り、`CASE` で `low` / `high` を書き分けます。'
---

## 解説

### 考え方

外れ値の探し方には、平均 ± 標準偏差の何倍か、という方法もあります。しかし平均も標準偏差も外れ値自身に引っ張られます。中央付近の半分のデータ（第 1〜第 3 四分位数）をもとにする IQR の方法は、外れ値の影響を受けにくく、実務でよく使われます。

### 模範解答の説明

```sql
WITH lines AS (...),   -- 明細金額 = quantity * unit_price
q AS (
  SELECT PERCENTILE_CONT(0.25) WITHIN GROUP (ORDER BY line_amount) AS q1,
         PERCENTILE_CONT(0.75) WITHIN GROUP (ORDER BY line_amount) AS q3
  FROM lines
)
SELECT ... FROM lines CROSS JOIN q
WHERE line_amount < q1 - 1.5 * (q3 - q1)
   OR line_amount > q3 + 1.5 * (q3 - q1)
```

- `PERCENTILE_CONT` は連続的なパーセンタイルで、データの間の値は線形補間されます。
- `q` は 1 行だけの CTE なので、`CROSS JOIN` で全明細に基準値を付けられます。
- 係数 1.5 は箱ひげ図のひげと同じ慣習です。

サンプルデータでは、`q1 = 1,675`、`q3 = 3,750` で上限は 6,862.5 です。上限を超える 7,800 円の明細（注文 1015）が 1 件見つかります。隠しデータでは、負の金額（`low`）の明細が外れ値になる場合があります。

### 外れ値は「誤り」とは限らない

IQR の外側にあるのは「普通と違う」というだけで、誤りとは限りません。高額な注文が正しいこともあります。一覧にして人が確認するのが基本です。

### よくある間違い

- **片側だけ見る**: 小さすぎる値（負の金額）を見逃します。
- **平均 ± 標準偏差を使う**: 外れ値に基準が引っ張られます。

### 方言メモ

`PERCENTILE_CONT ... WITHIN GROUP` は MySQL にありません。MySQL 8 では `ROW_NUMBER()` や `NTILE` などを使って位置から求めるか、アプリ側で計算します。
