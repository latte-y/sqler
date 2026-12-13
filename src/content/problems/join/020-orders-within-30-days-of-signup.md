---
title: 登録から 30 日以内に注文した会員
course: join
order: 20
difficulty: medium
dataset: ec
ordered: true
tags: [JOIN, 日付, GROUP BY, 条件付き結合]
statement: |
  会員登録から 30 日以内に、最初の購入をした（注文した）会員を調べてください。実務では、新規会員がどれだけ早く購入に至ったかを見る、オンボーディングの効果測定に使います。

  - 注文日（`orders.ordered_at`）が、会員の登録日（`users.created_at`）以降で、登録日の 30 日後（登録日 + 30 日）以前である注文を、「登録から 30 日以内の注文」とする（登録日当日と 30 日後の日を含む）
  - 対象はキャンセルされていない注文（`status` が `cancelled` 以外）のみ
  - 出力する列は `user_id`（会員ID）、`name`（氏名）、`order_count`（登録から 30 日以内の注文の件数）の 3 列（この順）
  - 該当する注文が 1 件もない会員は出力しない。会員ID（`user_id`）の小さい順に並べる
answers:
  postgres: |
    SELECT u.id AS user_id,
           u.name,
           COUNT(*) AS order_count
    FROM users u
    INNER JOIN orders o ON o.user_id = u.id
    WHERE o.status <> 'cancelled'
      AND o.ordered_at BETWEEN u.created_at AND u.created_at + 30
    GROUP BY u.id, u.name
    ORDER BY u.id
wrongAnswers:
  - sql: |
      SELECT u.id AS user_id,
             u.name,
             COUNT(*) AS order_count
      FROM users u
      INNER JOIN orders o ON o.user_id = u.id
      WHERE o.ordered_at BETWEEN u.created_at AND u.created_at + 30
      GROUP BY u.id, u.name
      ORDER BY u.id
    reason: キャンセルされた注文を除外していないため、キャンセルだけの会員が含まれ、件数も多くなる
  - sql: |
      SELECT u.id AS user_id,
             u.name,
             COUNT(*) AS order_count
      FROM users u
      INNER JOIN orders o ON o.user_id = u.id
      WHERE o.status <> 'cancelled'
      GROUP BY u.id, u.name
      ORDER BY u.id
    reason: 登録からの日数の条件がなく、すべての（キャンセル以外の）注文を数えている
  - sql: |
      SELECT u.id AS user_id,
             u.name,
             COUNT(*) AS order_count
      FROM users u
      INNER JOIN orders o ON o.user_id = u.id
      WHERE o.status <> 'cancelled'
        AND o.ordered_at <= u.created_at + 30
      GROUP BY u.id, u.name
      ORDER BY u.id
    reason: 下限（登録日以降）がないため、登録日より前の注文も数えてしまう。期間は両端を書く
hints:
  - '`users` と `orders` を会員IDで結合し、その結合した行に対して「注文日が登録日から 30 日以内」という条件を付けます。日付に整数を足すと、その日数だけ後の日付になります（PostgreSQL の `DATE`）。'
  - '期間の判定は 2 つの列を比べる条件なので、定数の `BETWEEN` ではなく、列どうしで `BETWEEN u.created_at AND u.created_at + 30` のように書きます。'
---

## 解説

### 考え方

「登録から 30 日以内」は、会員ごとに基準日（登録日）が違うので、固定の日付では書けません。会員と注文を結合した行ごとに、注文日と登録日を比べます。基準日が行によって違う、日付の条件付き結合（または結合後の絞り込み）です。

### 模範解答の説明

```sql
SELECT u.id AS user_id,
       u.name,
       COUNT(*) AS order_count
FROM users u
INNER JOIN orders o ON o.user_id = u.id
WHERE o.status <> 'cancelled'
  AND o.ordered_at BETWEEN u.created_at AND u.created_at + 30
GROUP BY u.id, u.name
ORDER BY u.id
```

`u.created_at + 30` は、登録日の 30 日後の日付です（`DATE` に整数を足すと日数を足せます）。`BETWEEN` は両端を含むので、登録当日と 30 日後の日も対象です。内部結合なので、該当する注文がない会員は自然に出力されません。

### よくある間違い

- キャンセルの除外を忘れる。
- 期間の端の扱い（含むか含まないか）を問題文と取り違える。
- 結合条件を忘れ、すべての会員とすべての注文の組み合わせで日付を比べる。
- 「30 日以内」を「1 か月以内」と同じと考える。月によって日数が違うので、日数で指定するのか月で指定するのかを確認します。

### 方言メモ

MySQL では日付に整数を直接足せません。`u.created_at + INTERVAL 30 DAY` または `DATE_ADD(u.created_at, INTERVAL 30 DAY)` と書きます。PostgreSQL でも `u.created_at + INTERVAL '30 days'` と書けますが、結果が `TIMESTAMP` 型になるので、`DATE` 型の列との比較では `+ 30` のほうが簡潔です。
