---
title: 都道府県別の購入者率
course: analytics
order: 5
difficulty: medium
dataset: ec
ordered: true
tags: [LEFT JOIN, COALESCE, "NULL", GROUP BY, CTE]
statement: |
  都道府県ごとに、会員数・購入者数・購入者率を求めてください。購入者とは、キャンセルされていない注文（`status` が `'cancelled'` 以外）を 1 件以上行った会員のことです。

  - `users.prefecture` が NULL の会員は、`'未登録'` という 1 つの都道府県としてまとめる
  - 購入者が 0 人の都道府県も出力する（購入者数 0、購入者率 0.0）
  - 出力する列は `prefecture`、`member_count`（会員数）、`buyer_count`（購入者数。同じ会員は 1 人と数える）、`buyer_rate`（購入者率。購入者数 ÷ 会員数 × 100 を小数第 1 位まで、四捨五入）の 4 列（この順）
  - 並び順は（出力する、丸めた後の）`buyer_rate` の降順、同じ場合は `member_count` の降順、それも同じ場合は `prefecture` の昇順
answers:
  postgres: |
    WITH buyers AS (
      SELECT DISTINCT user_id
      FROM orders
      WHERE status <> 'cancelled'
    )
    SELECT
      COALESCE(u.prefecture, '未登録') AS prefecture,
      COUNT(*) AS member_count,
      COUNT(b.user_id) AS buyer_count,
      ROUND(COUNT(b.user_id) * 100.0 / COUNT(*), 1) AS buyer_rate
    FROM users AS u
    LEFT JOIN buyers AS b ON b.user_id = u.id
    GROUP BY COALESCE(u.prefecture, '未登録')
    ORDER BY buyer_rate DESC, member_count DESC, prefecture
wrongAnswers:
  - sql: |
      WITH buyers AS (
        SELECT DISTINCT user_id
        FROM orders
        WHERE status <> 'cancelled'
      )
      SELECT
        COALESCE(u.prefecture, '未登録') AS prefecture,
        COUNT(*) AS member_count,
        COUNT(b.user_id) AS buyer_count,
        ROUND(COUNT(b.user_id) * 100.0 / COUNT(*), 1) AS buyer_rate
      FROM users AS u
      JOIN buyers AS b ON b.user_id = u.id
      GROUP BY COALESCE(u.prefecture, '未登録')
      ORDER BY buyer_rate DESC, member_count DESC, prefecture
    reason: 購入者を `JOIN` で内部結合しているため、購入者が 0 人の都道府県が結果から消える（会員数も購入者のみになってしまう）
  - sql: |
      SELECT
        COALESCE(u.prefecture, '未登録') AS prefecture,
        COUNT(u.id) AS member_count,
        COUNT(o.id) AS buyer_count,
        ROUND(COUNT(o.id) * 100.0 / COUNT(u.id), 1) AS buyer_rate
      FROM users AS u
      LEFT JOIN orders AS o ON o.user_id = u.id AND o.status <> 'cancelled'
      GROUP BY COALESCE(u.prefecture, '未登録')
      ORDER BY buyer_rate DESC, member_count DESC, prefecture
    reason: 注文を直接 `LEFT JOIN` して `COUNT` しているため、1 人が複数回購入すると、会員数も購入者数も注文の件数ぶん重複して数えられる
  - sql: |
      WITH buyers AS (
        SELECT DISTINCT user_id
        FROM orders
        WHERE status <> 'cancelled'
      )
      SELECT
        u.prefecture,
        COUNT(*) AS member_count,
        COUNT(b.user_id) AS buyer_count,
        ROUND(COUNT(b.user_id) * 100.0 / COUNT(*), 1) AS buyer_rate
      FROM users AS u
      LEFT JOIN buyers AS b ON b.user_id = u.id
      GROUP BY u.prefecture
      ORDER BY buyer_rate DESC, member_count DESC, prefecture
    reason: '`prefecture` が NULL の会員を `COALESCE` で `''未登録''` にまとめていないため、都道府県名が NULL の行になっている'
hints:
  - 先に「購入者（会員ID の重複なし）」の一覧を作り、会員を主にして `LEFT JOIN` します。
  - '`COUNT(b.user_id)` は NULL を数えないので、購入者でない会員は数えられず、購入者数になります。'
---

## 解説

### 考え方

「購入者が 0 人の都道府県も出す」ので、会員（`users`）を主にして集計します。購入したかどうかは、あらかじめ「購入者の一覧（会員 ID を 1 人 1 行に）」を作っておき、それを `LEFT JOIN` するのが安全です。`orders` を直接 `LEFT JOIN` すると、複数回購入した会員の行が増えてしまい、会員数がずれます。

### 模範解答の説明

```sql
WITH buyers AS (
  SELECT DISTINCT user_id
  FROM orders
  WHERE status <> 'cancelled'
)
SELECT
  COALESCE(u.prefecture, '未登録') AS prefecture,
  COUNT(*) AS member_count,
  COUNT(b.user_id) AS buyer_count,
  ROUND(COUNT(b.user_id) * 100.0 / COUNT(*), 1) AS buyer_rate
FROM users AS u
LEFT JOIN buyers AS b ON b.user_id = u.id
GROUP BY COALESCE(u.prefecture, '未登録')
ORDER BY buyer_rate DESC, member_count DESC, prefecture
```

- `buyers` は、キャンセルされていない注文がある会員 ID の一覧です。`DISTINCT` で 1 人 1 行にします。
- `users` を主にして `buyers` を `LEFT JOIN` すると、購入者でない会員の `b.user_id` は NULL になります。
- `COUNT(*)` は会員数、`COUNT(b.user_id)` は NULL を数えないので購入者数になります。
- `COALESCE(u.prefecture, '未登録')` で NULL の都道府県をまとめます。`GROUP BY` にも同じ式を書きます。

### よくある間違い

- **`INNER JOIN` にする**: 購入者のいない都道府県は行が消えます。「購入者 0 も出す」要件に合いません。
- **`orders` を直接結合して数える**: 会員 1 人に注文が複数あると、行が増えます。購入者数を数えるなら `COUNT(DISTINCT ...)` などで重複を除く必要があります。
- **NULL をそのまま `GROUP BY`**: NULL の会員は 1 つの NULL グループになります。表示名が NULL のままだと読みにくいので、`COALESCE` で名前を付けます。

### 方言メモ

`COALESCE` と `LEFT JOIN` は MySQL でも同じように動きます。この問題の SQL は MySQL でも変更なしで使えます。
