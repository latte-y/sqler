---
title: 両端を含む期間の注文
course: basics
order: 6
difficulty: medium
dataset: ec
ordered: true
tags: [WHERE, BETWEEN, 日付]
statement: |
  `orders` テーブルから、注文日（`ordered_at`）が 2025-03-20 以降、2025-04-20 以前（両端の日を含む）の注文を取り出してください。

  - 出力する列は `id`、`user_id`、`ordered_at`、`status` の 4 列（この順）
  - 注文日の古い順に並べる。注文日が同じ場合は `id` の小さい順にする
answers:
  postgres: |
    SELECT id, user_id, ordered_at, status
    FROM orders
    WHERE ordered_at >= '2025-03-20'
      AND ordered_at < '2025-04-21'
    ORDER BY ordered_at, id
wrongAnswers:
  - sql: |
      SELECT id, user_id, ordered_at, status
      FROM orders
      WHERE ordered_at > '2025-03-20'
        AND ordered_at < '2025-04-20'
      ORDER BY ordered_at, id
    reason: 不等号が `>` と `<` になっており、両端の日（3/20 と 4/20）の注文が漏れている
  - sql: |
      SELECT id, user_id, ordered_at, status
      FROM orders
      WHERE ordered_at BETWEEN '2025-03-20' AND '2025-04-19'
      ORDER BY ordered_at, id
    reason: 終了日を 1 日手前にしてしまい、4/20 の注文が漏れている
hints:
  - 「以降」は `>=`、「以前」は `<=`、期間の両端を含めるなら `BETWEEN 開始 AND 終了` も使えます。
  - 並べ替えは `ORDER BY ordered_at, id` のように複数のキーを指定できます。
---

## 解説

### 考え方

期間指定では、**両端の日を含めるかどうか**を最初に確認します。「以降・以前」なら両端を含みます。

### 模範解答の説明

```sql
SELECT id, user_id, ordered_at, status
FROM orders
WHERE ordered_at >= '2025-03-20'
  AND ordered_at < '2025-04-21'
ORDER BY ordered_at, id
```

「開始日以上、終了日の翌日**未満**」と書くのが、日付範囲を扱うときの定石です。この問題の `ordered_at` は `DATE` 型なので、`BETWEEN '2025-03-20' AND '2025-04-20'` と書いても同じ結果になります。

### よくある間違い（timestamp 型の落とし穴）

`BETWEEN '2025-04-01' AND '2025-04-30'` のような書き方は、列が `DATE` 型なら問題ありません。しかし `TIMESTAMP`（時刻を含む）型の列では、`'2025-04-30'` は `2025-04-30 00:00:00` と解釈されるため、**4/30 の日中の注文（例: 4/30 15:00）が取りこぼされます**。そのため、型に関わらず安全な「`>= 開始日` かつ `< 終了日の翌日`」の形を身につけておくと安心です。

`>` と `<` を使うと両端が漏れる、終了日を 1 日手前にしてしまう、といった境界値のミスにも注意しましょう。

### 方言メモ

この問題の SQL は MySQL でもそのまま動きます。`DATETIME` 型でも「翌日未満」の書き方なら同様に安全です。
