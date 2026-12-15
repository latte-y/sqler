---
title: 会員 1 人あたりの平均注文数
course: pitfalls
order: 6
difficulty: medium
dataset: ec
ordered: false
tags: [AVG, COUNT, サブクエリ, ROUND, つまずき]
statement: |
  注文がない会員も含めた全会員で平均して、会員 1 人あたり何件の注文があるかを求めてください。注文はキャンセルされていないもの（`status` が `'cancelled'` 以外）だけを数えます。

  - 使うテーブル: `users`、`orders`
  - 出力する列は `avg_orders`（1 人あたりの平均注文数）の 1 列だけ。結果は 1 行
  - 小数第 2 位まで（四捨五入）
answers:
  postgres: |
    SELECT ROUND(
      (SELECT COUNT(*) FROM orders WHERE status <> 'cancelled') * 1.0
      / (SELECT COUNT(*) FROM users),
      2
    ) AS avg_orders
wrongAnswers:
  - sql: |
      SELECT ROUND(AVG(order_count), 2) AS avg_orders
      FROM (
        SELECT user_id, COUNT(*) AS order_count
        FROM orders
        WHERE status <> 'cancelled'
        GROUP BY user_id
      ) t
    reason: 注文テーブルだけで会員ごとに集計しているため、注文のない会員が分母に入らず、「購入者 1 人あたり」の平均になってしまう。数字が大きめに出る
  - sql: |
      SELECT ROUND(
        (SELECT COUNT(*) FROM orders WHERE status <> 'cancelled')
        / (SELECT COUNT(*) FROM users),
        2
      ) AS avg_orders
    reason: 整数どうしの割り算は小数点以下が切り捨てになる。`ROUND(..., 2)` を付けても、割り算の時点で整数になっているので小数は戻らない
  - sql: |
      SELECT ROUND(COUNT(o.id) * 1.0 / COUNT(DISTINCT u.id), 2) AS avg_orders
      FROM users u
      LEFT JOIN orders o ON o.user_id = u.id
    reason: キャンセルされた注文を除外していないため、注文数が多めになる
hints:
  - 分母は「全会員数」、分子は「キャンセル以外の注文の総数」です。会員を主にして集計するか、2 つの件数をそれぞれ数えて割ります。
  - 整数どうしを割ると小数点以下が切り捨てられます。どちらかに `1.0` を掛けて小数にしてから割ります。
---

## 解説

### 考え方

「全会員での平均」は、キャンセル以外の注文の総数 ÷ 全会員数 です。注文テーブルだけを見て平均を取ると、注文がない会員が最初から対象外になります。

### 模範解答の説明

```sql
SELECT ROUND(
  (SELECT COUNT(*) FROM orders WHERE status <> 'cancelled') * 1.0
  / (SELECT COUNT(*) FROM users),
  2
) AS avg_orders
```

- 分子はキャンセル以外の注文の数、分母は `users` の行数（注文のない会員も含む）です。
- 分子に `1.0` を掛けて小数にしてから割ります。
- 最後に `ROUND(..., 2)` で小数第 2 位に丸めます。

### なぜ間違った書き方でもエラーにならないのか

- 注文テーブルだけで `GROUP BY user_id` して `AVG` を取る書き方は、構文も正しく、もっともらしい数字を返します。しかし集計の対象は「注文が 1 件以上ある会員」だけなので、これは購入者 1 人あたりの平均です。サンプルデータでは 2.77 となり、全会員の平均 1.80 より大きくなります。
- 整数どうしの割り算（`COUNT(*) / COUNT(*)`）は、PostgreSQL では小数点以下が切り捨てられ、サンプルデータでは 1.00 になります。`ROUND` で桁を指定しても戻りません。

### 正しい書き方

分母を「会員数」にするには、会員テーブルを基準にします。ほかに、会員を主にした `LEFT JOIN` で会員ごとの件数を出し、`AVG` を取る方法もあります。

```sql
SELECT ROUND(AVG(order_count), 2) AS avg_orders
FROM (
  SELECT u.id, COUNT(o.id) AS order_count
  FROM users u
  LEFT JOIN orders o ON o.user_id = u.id AND o.status <> 'cancelled'
  GROUP BY u.id
) t
```

注文のない会員が件数 0 で入るので、同じ結果になります。

### よくある間違い

- **分母から 0 件の会員が抜ける**: 平均は「何で割るか」で意味が変わります。対象を明確にします。
- **整数どうしで割る**: どちらかを小数にします。
- **キャンセルを数えてしまう**: `status <> 'cancelled'` を忘れずに。

### 方言メモ

MySQL では整数どうしの `/` は小数になるため、`* 1.0` がなくても小数が返ります（切り捨てたいときは `DIV`）。PostgreSQL では整数どうしだと切り捨てなので、`* 1.0` や `::numeric` が必要です。それ以外はそのまま動きます。
