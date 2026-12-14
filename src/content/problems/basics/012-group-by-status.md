---
title: 注文状態ごとの件数
course: basics
order: 12
difficulty: easy
dataset: ec
ordered: true
tags: [GROUP BY, COUNT, ORDER BY]
statement: |
  `orders` テーブルについて、注文状態（`status`）ごとの注文件数を求めてください。

  - 出力する列は `status`、`order_count`（注文件数）の 2 列（この順）
  - 注文が 1 件もない状態は出力しない
  - 件数の多い順に並べる。件数が同じ場合は `status` のアルファベット昇順にする
answers:
  postgres: |
    SELECT status, COUNT(*) AS order_count
    FROM orders
    GROUP BY status
    ORDER BY order_count DESC, status
wrongAnswers:
  - sql: |
      SELECT status, COUNT(*) AS order_count
      FROM orders
      ORDER BY order_count DESC, status
    reason: '`GROUP BY` がなく、集約関数と通常の列を混ぜているためエラーになる'
  - sql: |
      SELECT status, COUNT(DISTINCT status) AS order_count
      FROM orders
      GROUP BY status
      ORDER BY order_count DESC, status
    reason: '`COUNT(DISTINCT status)` は状態の種類数（常に 1）を数えており、注文件数になっていない'
hints:
  - グループごとに集計するには `GROUP BY 列` を使います。
  - '`SELECT` に書ける列は、`GROUP BY` に指定した列か集約関数だけです。'
---

## 解説

### 考え方

「〜ごとの件数」は `GROUP BY` の出番です。`status` が同じ行を 1 グループにまとめ、グループごとに `COUNT(*)` を計算します。

### 模範解答の説明

```sql
SELECT status, COUNT(*) AS order_count
FROM orders
GROUP BY status
ORDER BY order_count DESC, status
```

`ORDER BY` は `SELECT` の後に評価されるので、`order_count` という別名が使えます。同数のグループは第 2 キーの `status` で順序を確定させています。

### よくある間違い

- `GROUP BY` を書かずに集約関数と通常の列を並べる。「`GROUP BY` に含まれていない列」というエラーになります。
- `COUNT(DISTINCT 列)` は「異なる値の数」です。グループ内ではグループ化した列の値は 1 種類なので、常に 1 になります。

### 方言メモ

MySQL は設定（`ONLY_FULL_GROUP_BY` を無効にした場合）によっては、`GROUP BY` にない列を `SELECT` に書いてもエラーにならず、不定な値が返ることがあります。PostgreSQL では常にエラーになります。
