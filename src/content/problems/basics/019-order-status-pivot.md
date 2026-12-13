---
title: 注文状態別の件数を 1 行にまとめる
course: basics
order: 19
difficulty: medium
dataset: ec
ordered: false
tags: [COUNT, FILTER, CASE, 集計]
statement: |
  日次レポートの先頭に載せるサマリーとして、注文の状態（`status`）ごとの件数を、状態を列に広げた 1 行で出してください（横持ち）。

  - 対象は `orders` テーブルの全注文
  - 出力する列は `paid_count`（`paid` の件数）、`shipped_count`（`shipped` の件数）、`cancelled_count`（`cancelled` の件数）の 3 列（この順）
  - 結果は 1 行。該当する注文がない状態は 0 とする
answers:
  postgres: |
    SELECT COUNT(*) FILTER (WHERE status = 'paid') AS paid_count,
           COUNT(*) FILTER (WHERE status = 'shipped') AS shipped_count,
           COUNT(*) FILTER (WHERE status = 'cancelled') AS cancelled_count
    FROM orders
wrongAnswers:
  - sql: |
      SELECT status, COUNT(*) AS cnt
      FROM orders
      GROUP BY status
      ORDER BY status
    reason: 状態ごとに 1 行ずつ出す縦持ちになっている。状態を列に広げた 1 行にはなっていない
  - sql: |
      SELECT COUNT(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) AS paid_count,
             COUNT(CASE WHEN status = 'shipped' THEN 1 ELSE 0 END) AS shipped_count,
             COUNT(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled_count
      FROM orders
    reason: '`COUNT` は NULL 以外の行を数えるので、`ELSE 0` の行も数えてしまい、3 列とも全注文の件数になる。`ELSE 0` を省く（NULL にする）か、`SUM` を使う'
hints:
  - 状態ごとに「その状態の行だけを数える」列を 3 つ作ります。`COUNT(*) FILTER (WHERE 条件)` で、条件に合う行だけを数えられます。
  - '`CASE` を使うなら、`SUM(CASE WHEN status = ''paid'' THEN 1 ELSE 0 END)` のように 1 と 0 を足し合わせる方法があります。'
---

## 解説

実務では、日次・月次のレポートで「状態別の件数」を横に並べた 1 行のサマリーにすることがよくあります。この形（行を列に変換する集計）は、ピボットや横持ちと呼ばれます。

### 考え方

`GROUP BY status` では状態ごとに別の行になります（縦持ち）。1 行にまとめるには、`GROUP BY` を使わずに、各列で「その状態の行だけを数える」集計を 3 つ並べます。

### 模範解答の説明

```sql
SELECT COUNT(*) FILTER (WHERE status = 'paid') AS paid_count,
       COUNT(*) FILTER (WHERE status = 'shipped') AS shipped_count,
       COUNT(*) FILTER (WHERE status = 'cancelled') AS cancelled_count
FROM orders
```

`FILTER (WHERE ...)` は、集計関数に渡す行を条件で絞り込みます。

### 別解

`CASE` で 1 と 0 を作り、`SUM` で足し合わせる書き方もあります。

```sql
SELECT SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) AS paid_count,
       SUM(CASE WHEN status = 'shipped' THEN 1 ELSE 0 END) AS shipped_count,
       SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled_count
FROM orders
```

### よくある間違い

- `COUNT(CASE WHEN ... THEN 1 ELSE 0 END)`: `COUNT` は NULL を数えないだけで、0 は数えます。そのため全行を数えて、どの列も全注文の件数になります。`ELSE` を書かない（NULL になる）なら `COUNT` でも正しく数えられます。
- `GROUP BY status` のままで、縦持ちの結果を返してしまう。

### 方言メモ

`FILTER` は PostgreSQL（9.4 以降）の構文で、MySQL にはありません。MySQL では `SUM(CASE WHEN ... THEN 1 ELSE 0 END)` で書きます。この形は多くのデータベースで使えます。
