---
title: 会員の活動タイムライン
course: join
order: 19
difficulty: medium
dataset: ec
ordered: true
tags: [UNION ALL, JOIN, 日付]
statement: |
  東京都（`prefecture` が `'東京都'`）の会員について、会員登録と注文を 1 つの時系列にまとめた活動履歴を作ってください。実務では、CS 担当が問い合わせ対応で会員の履歴を確認する画面や、行動ログの一覧を作るときに使う形です。

  - 使うテーブル: `users`、`orders`
  - 1 人の会員につき、会員登録の 1 行（`event_type` が `'会員登録'`）と、注文 1 件につき 1 行（`event_type` が `'注文'`）を出力する。キャンセルされた注文も含める
  - 出力する列は `user_id`（会員ID）、`event_date`（会員登録日、または注文日）、`event_type`、`order_id`（注文の行は注文ID。会員登録の行は NULL）の 4 列（この順）
  - 会員ID（`user_id`）の小さい順、同じ会員の中では `event_date` の古い順、同じ日付なら会員登録を先、注文は注文ID（`order_id`）の小さい順に並べる
answers:
  postgres: |
    SELECT user_id, event_date, event_type, order_id
    FROM (
      SELECT u.id AS user_id,
             u.created_at AS event_date,
             '会員登録' AS event_type,
             NULL::integer AS order_id
      FROM users u
      WHERE u.prefecture = '東京都'
      UNION ALL
      SELECT o.user_id,
             o.ordered_at,
             '注文',
             o.id
      FROM orders o
      INNER JOIN users u ON u.id = o.user_id
      WHERE u.prefecture = '東京都'
    ) t
    ORDER BY user_id, event_date, order_id NULLS FIRST
wrongAnswers:
  - sql: |
      SELECT user_id, event_date, event_type, order_id
      FROM (
        SELECT u.id AS user_id,
               u.created_at AS event_date,
               '会員登録' AS event_type,
               NULL::integer AS order_id
        FROM users u
        WHERE u.prefecture = '東京都'
        UNION ALL
        SELECT o.user_id,
               o.ordered_at,
               '注文',
               o.id
        FROM orders o
        INNER JOIN users u ON u.id = o.user_id
        WHERE u.prefecture = '東京都'
      ) t
      ORDER BY user_id, event_date, order_id
    reason: '`order_id` の NULL が並びの最後になる（PostgreSQL の昇順は NULL が最後）ため、同じ日に登録して注文した会員で、会員登録の行が注文より後ろに来る'
  - sql: |
      SELECT u.id AS user_id,
             u.created_at AS event_date,
             '会員登録' AS event_type,
             o.id AS order_id
      FROM users u
      LEFT JOIN orders o ON o.user_id = u.id
      WHERE u.prefecture = '東京都'
      ORDER BY user_id, event_date, order_id
    reason: 登録と注文を横に結合しているだけで、注文の行の日付が会員登録日のままになり、注文日も `event_type` も出せていない。縦に積み上げる `UNION ALL` を使う
  - sql: |
      SELECT user_id, event_date, event_type, order_id
      FROM (
        SELECT u.id AS user_id,
               u.created_at AS event_date,
               '会員登録' AS event_type,
               NULL::integer AS order_id
        FROM users u
        WHERE u.prefecture = '東京都'
        UNION ALL
        SELECT o.user_id,
               o.ordered_at,
               '注文',
               o.id
        FROM orders o
      ) t
      ORDER BY user_id, event_date, order_id NULLS FIRST
    reason: 注文側の `SELECT` で東京都の会員に絞っていないため、ほかの都道府県の会員の注文まで混ざる。`UNION ALL` の上下それぞれに条件が必要
hints:
  - 会員登録の行と注文の行は、列の意味をそろえたうえで `UNION ALL` で縦に積み上げます。会員登録の行の `order_id` は `NULL` にします。
  - 並べ替えは、積み上げた結果をサブクエリ（または CTE）にして、その外側で指定します。PostgreSQL の昇順では NULL が最後になるので、会員登録を先にしたいときは `NULLS FIRST` を付けます。
---

## 解説

### 考え方

会員登録と注文は別のテーブルですが、「いつ何があったか」という同じ形（会員ID・日付・種類）にそろえれば、1 つの時系列として並べられます。そのための道具が `UNION ALL` で、列の数と型をそろえた 2 つの結果を縦に積み上げます。

### 模範解答の説明

```sql
SELECT user_id, event_date, event_type, order_id
FROM (
  SELECT u.id AS user_id,
         u.created_at AS event_date,
         '会員登録' AS event_type,
         NULL::integer AS order_id
  FROM users u
  WHERE u.prefecture = '東京都'
  UNION ALL
  SELECT o.user_id,
         o.ordered_at,
         '注文',
         o.id
  FROM orders o
  INNER JOIN users u ON u.id = o.user_id
  WHERE u.prefecture = '東京都'
) t
ORDER BY user_id, event_date, order_id NULLS FIRST
```

- 上の `SELECT` は会員登録の行です。注文IDに相当する列がないので、`NULL`（型を合わせるため整数にキャスト）を置きます。
- 下の `SELECT` は注文の行です。会員の都道府県で絞るために `users` と結合します。
- 同じ日に登録と注文があるときは、登録を先に出すため、`order_id` の NULL を先頭にします。

### よくある間違い

- 2 つの `SELECT` で列の数や並びが違う（`UNION ALL` は位置で列を対応づけます）。
- `NULLS FIRST` を付けず、同じ日の会員登録が注文より後に並ぶ。
- 片方の `SELECT` にだけ絞り込み条件を書く。`UNION ALL` は上下それぞれの `SELECT` に条件が必要です。
- 重複を除く必要がないのに `UNION` を使う。`UNION` は重複を除くために全行を比較するので、不要なら `UNION ALL` を使います。
- 結合（`JOIN`）で横に広げようとする。時系列に縦に並べたいときは `UNION ALL` です。

### 方言メモ

`UNION ALL` は MySQL でも同じです。`NULLS FIRST` は MySQL にはなく、MySQL では NULL が昇順の先頭になるので、そのまま `ORDER BY user_id, event_date, order_id` で同じ結果になります。`NULL::integer` というキャストも PostgreSQL 独自で、MySQL では `NULL` のまま書くか、`CAST(NULL AS SIGNED)` を使います。
