---
title: 月 × 注文状態の注文数と合計
course: analytics
order: 18
difficulty: medium
dataset: ec
ordered: true
tags: [CUBE, GROUPING, GROUP BY, TO_CHAR, 日付]
statement: |
  月 × 注文状態別の注文数に、月ごとの合計・注文状態ごとの合計・全体の合計の行も付けて、1 つの表で出力してください。

  - 注文数は `orders` の行数。キャンセルされた注文も含める。注文明細の有無は問わない
  - 月は、注文日 `ordered_at` の年月（`'YYYY-MM'` の文字列）
  - 注文のない月と状態の組み合わせの行は出力しない（注文が 1 件以上ある組み合わせの行だけを出す）
  - 出力する列は `month`、`status`、`order_count`（注文数）の 3 列（この順）
  - `month` は、月ごとの行は `'YYYY-MM'`。月に関係ない行（注文状態ごとの合計の行と、全体の合計の行）は `'全期間'`
  - `status` は、注文状態ごとの行は `status` の値。状態に関係ない行（月ごとの合計の行と、全体の合計の行）は `'全状態'`
  - 並び順は `month` の昇順で `'全期間'` を最後、同じ場合は `status` の昇順で `'全状態'` を最後。文字列の並びに頼らず、行の種類（まとめた行かどうか）で最後にすること
answers:
  postgres: |
    SELECT
      CASE
        WHEN GROUPING(TO_CHAR(ordered_at, 'YYYY-MM')) = 1 THEN '全期間'
        ELSE TO_CHAR(ordered_at, 'YYYY-MM')
      END AS month,
      CASE
        WHEN GROUPING(status) = 1 THEN '全状態'
        ELSE status
      END AS status,
      COUNT(*) AS order_count
    FROM orders
    GROUP BY CUBE (TO_CHAR(ordered_at, 'YYYY-MM'), status)
    ORDER BY
      GROUPING(TO_CHAR(ordered_at, 'YYYY-MM')),
      TO_CHAR(ordered_at, 'YYYY-MM'),
      GROUPING(status),
      status
wrongAnswers:
  - sql: |
      SELECT
        CASE
          WHEN GROUPING(TO_CHAR(ordered_at, 'YYYY-MM')) = 1 THEN '全期間'
          ELSE TO_CHAR(ordered_at, 'YYYY-MM')
        END AS month,
        CASE
          WHEN GROUPING(status) = 1 THEN '全状態'
          ELSE status
        END AS status,
        COUNT(*) AS order_count
      FROM orders
      GROUP BY ROLLUP (TO_CHAR(ordered_at, 'YYYY-MM'), status)
      ORDER BY
        GROUPING(TO_CHAR(ordered_at, 'YYYY-MM')),
        TO_CHAR(ordered_at, 'YYYY-MM'),
        GROUPING(status),
        status
    reason: '`ROLLUP` では、月ごとの合計と全体の合計は出るが、注文状態ごとの合計（全期間 × 状態）の行が出ない。月と状態のすべての組み合わせの合計が欲しいときは `CUBE` を使う'
  - sql: |
      SELECT
        TO_CHAR(ordered_at, 'YYYY-MM') AS month,
        status,
        COUNT(*) AS order_count
      FROM orders
      GROUP BY TO_CHAR(ordered_at, 'YYYY-MM'), status
      ORDER BY month, status
    reason: '`GROUP BY` だけでは、月ごとの合計・状態ごとの合計・全体の合計の行が出ない。`CUBE` で、列の組み合わせすべての集計を一度に出す'
  - sql: |
      SELECT
        CASE
          WHEN GROUPING(TO_CHAR(ordered_at, 'YYYY-MM')) = 1 THEN '全期間'
          ELSE TO_CHAR(ordered_at, 'YYYY-MM')
        END AS month,
        CASE
          WHEN GROUPING(status) = 1 THEN '全状態'
          ELSE status
        END AS status,
        COUNT(*) AS order_count
      FROM orders
      WHERE status <> 'cancelled'
      GROUP BY CUBE (TO_CHAR(ordered_at, 'YYYY-MM'), status)
      ORDER BY
        GROUPING(TO_CHAR(ordered_at, 'YYYY-MM')),
        TO_CHAR(ordered_at, 'YYYY-MM'),
        GROUPING(status),
        status
    reason: 'キャンセルされた注文を除いている。この問題の注文数は、キャンセルも含めた全注文の行数。除くと、`cancelled` の行が消え、各月・全体の注文数も少なくなる'
hints:
  - '`GROUP BY CUBE (月, status)` は、(月, status)・(月)・(status)・() の 4 種類の単位の集計を一度に出します。月は `TO_CHAR(ordered_at, ''YYYY-MM'')` で文字列にします。'
  - 'まとめた行の NULL は `GROUPING(列)`（まとめた行なら 1）で見分け、`CASE` で `''全期間''`・`''全状態''` に置き換えます。並び順にも `GROUPING()` を使うと、文字列の並びに頼らず最後にできます。'
---

## 解説

`ROLLUP` が「右の列から順に」まとめるのに対し、`CUBE` は指定した列の「すべての組み合わせ」でまとめます。月 × 状態のクロス集計に、月ごとの合計・状態ごとの合計・全体の合計を足した表が、1 回の集計で出ます。

### 考え方

1. 月は `TO_CHAR(ordered_at, 'YYYY-MM')` で文字列にする
2. `GROUP BY CUBE (月, status)` で、月 × 状態・月ごと・状態ごと・全体の 4 種類の単位を一度に集計する
3. まとめた列は NULL になるので、`GROUPING()` で判定して `'全期間'`・`'全状態'` に置き換える
4. 並び順は、`GROUPING()` を先に並べて、まとめた行を最後にする

### 模範解答の説明

```sql
SELECT
  CASE
    WHEN GROUPING(TO_CHAR(ordered_at, 'YYYY-MM')) = 1 THEN '全期間'
    ELSE TO_CHAR(ordered_at, 'YYYY-MM')
  END AS month,
  CASE
    WHEN GROUPING(status) = 1 THEN '全状態'
    ELSE status
  END AS status,
  COUNT(*) AS order_count
FROM orders
GROUP BY CUBE (TO_CHAR(ordered_at, 'YYYY-MM'), status)
ORDER BY
  GROUPING(TO_CHAR(ordered_at, 'YYYY-MM')),
  TO_CHAR(ordered_at, 'YYYY-MM'),
  GROUPING(status),
  status
```

- `CUBE (a, b)` は、`(a, b)`・`(a)`・`(b)`・`()` の 4 つの単位で集計します。`ROLLUP (a, b)` は `(a, b)`・`(a)`・`()` の 3 つで、`(b)` だけの行は出ません。
- `GROUPING(列)` は、その行でその列がまとめられていれば 1 です。`CASE` で、まとめられていれば `'全期間'`・`'全状態'`、そうでなければ元の値を出します。
- `'全期間'` や `'全状態'` は文字列として並べると、`'YYYY-MM'` や状態名との前後が文字コードで決まってしまいます。`GROUPING()` の値で並べれば、必ず最後になります。

サンプルデータでは 35 行になります。たとえば 2025-01 は、paid 1、shipped 4、月の合計 5 の 3 行です。最後の 4 行は全期間の行で、cancelled 4、paid 10、shipped 26、全状態 40 です。

### よくある間違い

- **`ROLLUP` で済ませる**: 状態ごとの合計の行が出ません。
- **キャンセルを除く**: この問題の注文数は全注文の行数です。
- **`'全期間'` を文字列のまま並べる**: 並び順が文字コードしだいになります。

### 方言メモ

PostgreSQL の `CUBE` と `GROUPING()` を使った書き方です。MySQL の `GROUP BY ... WITH ROLLUP` の書き方では、`CUBE` と同じ形の集計は書けません。MySQL で同じ結果が欲しいときは、`GROUP BY` の結果を `UNION ALL` でつないで、必要な単位の集計を 1 つずつ足します。`TO_CHAR(ordered_at, 'YYYY-MM')` は、MySQL では `DATE_FORMAT(ordered_at, '%Y-%m')` と書きます。
