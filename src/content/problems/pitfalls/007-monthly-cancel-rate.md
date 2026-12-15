---
title: 月ごとのキャンセル率
course: pitfalls
order: 7
difficulty: easy
dataset: ec
ordered: true
tags: [GROUP BY, COUNT, ROUND, CASE, TO_CHAR, 日付, つまずき]
statement: |
  注文日（`ordered_at`）の月ごとに、注文数・キャンセルされた注文数・キャンセル率を求めてください。キャンセルされた注文とは `status` が `'cancelled'` の注文です。

  - 使うテーブル: `orders`
  - 出力する列は `order_month`（`'2025-03'` のような `YYYY-MM` 形式の文字列）、`total_orders`（注文数）、`cancelled_orders`（キャンセル数）、`cancel_rate`（キャンセル率。キャンセル数 ÷ 注文数 × 100 を、小数第 1 位まで・四捨五入）の 4 列（この順）
  - 注文が 1 件もない月は出力しない
  - 月の古い順に並べる
answers:
  postgres: |
    SELECT
      TO_CHAR(ordered_at, 'YYYY-MM') AS order_month,
      COUNT(*) AS total_orders,
      COUNT(CASE WHEN status = 'cancelled' THEN 1 END) AS cancelled_orders,
      ROUND(COUNT(CASE WHEN status = 'cancelled' THEN 1 END) * 100.0 / COUNT(*), 1) AS cancel_rate
    FROM orders
    GROUP BY TO_CHAR(ordered_at, 'YYYY-MM')
    ORDER BY order_month
wrongAnswers:
  - sql: |
      SELECT
        TO_CHAR(ordered_at, 'YYYY-MM') AS order_month,
        COUNT(*) AS total_orders,
        COUNT(CASE WHEN status = 'cancelled' THEN 1 END) AS cancelled_orders,
        ROUND(COUNT(CASE WHEN status = 'cancelled' THEN 1 END) / COUNT(*) * 100, 1) AS cancel_rate
      FROM orders
      GROUP BY TO_CHAR(ordered_at, 'YYYY-MM')
      ORDER BY order_month
    reason: '`キャンセル数 / 注文数` が整数どうしの割り算になり、小数点以下が切り捨てられて 0 になる。0 に 100 を掛けても 0 のまま'
  - sql: |
      SELECT
        TO_CHAR(ordered_at, 'YYYY-MM') AS order_month,
        COUNT(*) AS total_orders,
        COUNT(CASE WHEN status = 'cancelled' THEN 1 END) AS cancelled_orders,
        ROUND(COUNT(CASE WHEN status = 'cancelled' THEN 1 END) * 1.0 / COUNT(*), 1) * 100 AS cancel_rate
      FROM orders
      GROUP BY TO_CHAR(ordered_at, 'YYYY-MM')
      ORDER BY order_month
    reason: 割合の段階で小数第 1 位に丸めてから 100 を掛けているため、丸め誤差が 100 倍に広がる（2025-02 は 1 ÷ 4 = 0.25 が 0.3 に丸められ、25.0 ではなく 30.0 になる）
hints:
  - 月ごとのキャンセル数は `COUNT(CASE WHEN status = 'cancelled' THEN 1 END)` で数えられます。
  - 整数どうしを割ると小数点以下が切り捨てられます。`100.0` を掛けてから割ると小数になります。
---

## 解説

### 考え方

月ごとに全注文とキャンセル注文を数え、その割合（%）を出します。キャンセル数と注文数はどちらも整数なので、そのまま割ると整数の割り算になる点に注意します。

### 模範解答の説明

```sql
SELECT
  TO_CHAR(ordered_at, 'YYYY-MM') AS order_month,
  COUNT(*) AS total_orders,
  COUNT(CASE WHEN status = 'cancelled' THEN 1 END) AS cancelled_orders,
  ROUND(COUNT(CASE WHEN status = 'cancelled' THEN 1 END) * 100.0 / COUNT(*), 1) AS cancel_rate
FROM orders
GROUP BY TO_CHAR(ordered_at, 'YYYY-MM')
ORDER BY order_month
```

- `COUNT(CASE WHEN ... THEN 1 END)` は、条件に合う行だけ 1 を返し、それ以外は NULL（`COUNT` が数えない）になるので、条件に合う行数が数えられます。
- `* 100.0` で小数にしてから `COUNT(*)` で割ります。`ROUND(..., 1)` で小数第 1 位に丸めます。

### なぜ間違った書き方でもエラーにならないのか

`cancelled / total * 100` と書いてもエラーにはなりません。PostgreSQL では整数どうしの割り算は小数点以下を切り捨てるので、キャンセル数が注文数より少ない限り、割り算の結果は 0 になります。0 に 100 を掛けても 0 です。

サンプルデータでは、正しい結果のキャンセル率が 2025-02 で 25.0、2025-03 で 20.0 などなのに対し、この書き方だとすべての月が 0.0 になります（`ROUND` で桁を指定しても戻りません）。

### 正しい書き方

- どちらかを小数にしてから割る: `* 100.0 / COUNT(*)`（模範解答）、`::numeric` を使ってもよい。
- 先に 100 を掛けて `cancelled * 100 / total` と書くと 0 にはなりませんが、整数の割り算なので小数部分が切り捨てられます（例: 1 ÷ 3 は 33.3% ではなく 33）。このコースのデータではキャンセル率がたまたま割り切れる値なので結果が一致しますが、データが変わると合わなくなる書き方です。

### よくある間違い

- **整数どうしを割る**: 0 になるか、小数点以下が切り捨てられます。
- **割合を丸めてから 100 を掛ける**: 丸めの誤差が 100 倍になります（2025-02 は 25.0 が 30.0 になります）。丸めは最後に 1 回だけ行います。

### 方言メモ

MySQL では整数どうしの `/` も小数を返すので、この間違いは起きにくいです（切り捨てるのは `DIV`）。月の文字列は `DATE_FORMAT(ordered_at, '%Y-%m')` で作ります。`COUNT(CASE WHEN ... END)` はそのまま動きます。
