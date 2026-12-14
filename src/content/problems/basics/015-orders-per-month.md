---
title: 月別の注文件数
course: basics
order: 15
difficulty: medium
dataset: ec
ordered: true
tags: [GROUP BY, COUNT, TO_CHAR, 日付]
statement: |
  `orders` テーブルについて、注文日（`ordered_at`）の月ごとの注文件数を求めてください（キャンセルされた注文も含めます）。

  - 出力する列は `order_month`（`'2025-03'` のような `YYYY-MM` 形式の文字列）、`order_count`（注文件数）の 2 列（この順）
  - 注文が 1 件もない月は出力しない
  - 月の古い順に並べる
answers:
  postgres: |
    SELECT TO_CHAR(ordered_at, 'YYYY-MM') AS order_month, COUNT(*) AS order_count
    FROM orders
    GROUP BY TO_CHAR(ordered_at, 'YYYY-MM')
    ORDER BY order_month
wrongAnswers:
  - sql: |
      SELECT TO_CHAR(ordered_at, 'YYYY-MM-DD') AS order_month, COUNT(*) AS order_count
      FROM orders
      GROUP BY TO_CHAR(ordered_at, 'YYYY-MM-DD')
      ORDER BY order_month
    reason: 書式が日付までになっており、月ではなく日ごとの集計になっている
  - sql: |
      SELECT EXTRACT(MONTH FROM ordered_at) AS order_month, COUNT(*) AS order_count
      FROM orders
      GROUP BY EXTRACT(MONTH FROM ordered_at)
      ORDER BY order_month
    reason: 月の数値（3 など）だけを返しており、`YYYY-MM` 形式の文字列になっていない（年が違う同じ月が混ざる点も危険）
hints:
  - 日付を `YYYY-MM` 形式の文字列にするには `TO_CHAR(日付, 'YYYY-MM')` が使えます。
  - 月に変換した式を `GROUP BY` に指定して、`COUNT(*)` で件数を数えます。
---

## 解説

### 考え方

「月ごと」に集計するには、日付を**月単位の値に変換**してから `GROUP BY` します。変換の方法は `TO_CHAR` で書式を指定するのが読みやすく、結果も `'2025-03'` のような並べ替えしやすい文字列になります。

### 模範解答の説明

```sql
SELECT TO_CHAR(ordered_at, 'YYYY-MM') AS order_month, COUNT(*) AS order_count
FROM orders
GROUP BY TO_CHAR(ordered_at, 'YYYY-MM')
ORDER BY order_month
```

`YYYY-MM` 形式の文字列は、文字列として並べても時系列順になります。別の方法として、`DATE_TRUNC('month', ordered_at)`（月初の日付に切り捨てる）を使う書き方もあります。こちらは日付（タイムスタンプ）型のまま扱えるので、さらに日付計算をしたいときに便利です。

### よくある間違い

- 書式を `'YYYY-MM-DD'` にして、日ごとの集計になる。
- `EXTRACT(MONTH FROM ...)` だけでグループ化する。複数年のデータでは、年が違う同じ月が 1 つにまとまってしまいます。年と月の両方を含めましょう。

### 方言メモ

MySQL では `TO_CHAR` の代わりに `DATE_FORMAT(ordered_at, '%Y-%m')` を使います。書式指定子も異なります（PostgreSQL は `YYYY-MM`、MySQL は `%Y-%m`）。PostgreSQL の `DATE_TRUNC('month', ...)` に相当する関数は MySQL にはなく、`DATE_FORMAT` や `LAST_DAY` などで代用します。
