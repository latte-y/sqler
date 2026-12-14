---
title: 購入額の上位 25% の会員
course: window
order: 18
difficulty: medium
dataset: ec
ordered: true
tags: [ウィンドウ関数, PERCENT_RANK, SUM, GROUP BY, CTE, ROUND]
statement: |
  キャンセルされていない注文（`orders.status` が `'cancelled'` 以外）の購入額が多い順に会員を並べたとき、上位 25% に入る会員を取り出してください。実務では、優良顧客向けの招待メールやクーポンの配信対象を、人数ではなく割合で決める場面で使います。

  会員の購入額は、その会員の注文明細の `quantity * unit_price` の合計とします（注文のない会員は対象外）。「上位 25%」は、購入額の多い順の `PERCENT_RANK()`（最も多い会員が 0、最も少ない会員が 1）が 0.25 以下の会員とします。購入額が同じ会員は同じ値になります。

  - 出力する列は `user_id`、`total_spent`（購入額）、`percent_rank`（`PERCENT_RANK()` の値を小数第 2 位まで・四捨五入）の 3 列（この順）
  - `percent_rank` の列は表示用に丸めた値。上位 25% の判定は、丸める前の `PERCENT_RANK()` の値で行う
  - 並び順は `total_spent` の降順、同額なら `user_id` の昇順
answers:
  postgres: |
    WITH user_totals AS (
      SELECT
        o.user_id,
        SUM(oi.quantity * oi.unit_price) AS total_spent
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      WHERE o.status <> 'cancelled'
      GROUP BY o.user_id
    ), ranked AS (
      SELECT
        user_id,
        total_spent,
        PERCENT_RANK() OVER (ORDER BY total_spent DESC) AS pr
      FROM user_totals
    )
    SELECT
      user_id,
      total_spent,
      ROUND(pr::numeric, 2) AS percent_rank
    FROM ranked
    WHERE pr <= 0.25
    ORDER BY total_spent DESC, user_id
wrongAnswers:
  - sql: |
      WITH user_totals AS (
        SELECT
          o.user_id,
          SUM(oi.quantity * oi.unit_price) AS total_spent
        FROM orders AS o
        JOIN order_items AS oi ON oi.order_id = o.id
        WHERE o.status <> 'cancelled'
        GROUP BY o.user_id
      ), ranked AS (
        SELECT
          user_id,
          total_spent,
          CUME_DIST() OVER (ORDER BY total_spent DESC) AS pr
        FROM user_totals
      )
      SELECT
        user_id,
        total_spent,
        ROUND(pr::numeric, 2) AS percent_rank
      FROM ranked
      WHERE pr <= 0.25
      ORDER BY total_spent DESC, user_id
    reason: CUME_DIST は「自分以上の順位の人数 ÷ 全体の人数」で、最上位でも 0 にならない（1 ÷ 人数）。PERCENT_RANK とは値も、25% 以下に入る人数も違う
  - sql: |
      WITH user_totals AS (
        SELECT
          o.user_id,
          SUM(oi.quantity * oi.unit_price) AS total_spent
        FROM orders AS o
        JOIN order_items AS oi ON oi.order_id = o.id
        WHERE o.status <> 'cancelled'
        GROUP BY o.user_id
      ), ranked AS (
        SELECT
          user_id,
          total_spent,
          PERCENT_RANK() OVER (ORDER BY total_spent) AS pr
        FROM user_totals
      )
      SELECT
        user_id,
        total_spent,
        ROUND(pr::numeric, 2) AS percent_rank
      FROM ranked
      WHERE pr <= 0.25
      ORDER BY total_spent DESC, user_id
    reason: ORDER BY に DESC がなく、購入額の少ない順に順位を付けている。取り出されるのは上位ではなく下位 25% の会員になる
  - sql: |
      WITH user_totals AS (
        SELECT
          o.user_id,
          SUM(oi.quantity * oi.unit_price) AS total_spent
        FROM orders AS o
        JOIN order_items AS oi ON oi.order_id = o.id
        GROUP BY o.user_id
      ), ranked AS (
        SELECT
          user_id,
          total_spent,
          PERCENT_RANK() OVER (ORDER BY total_spent DESC) AS pr
        FROM user_totals
      )
      SELECT
        user_id,
        total_spent,
        ROUND(pr::numeric, 2) AS percent_rank
      FROM ranked
      WHERE pr <= 0.25
      ORDER BY total_spent DESC, user_id
    reason: キャンセルされた注文を購入額に含めており、購入額と順位がずれている
hints:
  - まず会員ごとの購入額を `GROUP BY` で求め、その結果に `PERCENT_RANK() OVER (ORDER BY total_spent DESC)` を付けます。
  - ウィンドウ関数の `PERCENT_RANK()` は `WHERE` に直接書けないので、CTE（またはサブクエリ）で順位を出してから外側の `WHERE` で絞ります。
---

## 解説

### 考え方

「上位 ○%」は、人数ではなく割合で対象を決めたいときの考え方です。人数が変わっても「上位 25%」という基準は変わりません。`PERCENT_RANK()` は、各行が全体のどのあたりに位置するかを 0〜1 の値で返します。

1. 会員ごとの購入額を求める（キャンセルは除外）
2. 購入額の多い順に `PERCENT_RANK()` を付ける
3. 値が 0.25 以下の会員を取り出す

### 模範解答の説明

```sql
WITH user_totals AS (
  SELECT
    o.user_id,
    SUM(oi.quantity * oi.unit_price) AS total_spent
  FROM orders AS o
  JOIN order_items AS oi ON oi.order_id = o.id
  WHERE o.status <> 'cancelled'
  GROUP BY o.user_id
), ranked AS (
  SELECT
    user_id,
    total_spent,
    PERCENT_RANK() OVER (ORDER BY total_spent DESC) AS pr
  FROM user_totals
)
SELECT
  user_id,
  total_spent,
  ROUND(pr::numeric, 2) AS percent_rank
FROM ranked
WHERE pr <= 0.25
ORDER BY total_spent DESC, user_id
```

- `PERCENT_RANK()` は `(順位 - 1) ÷ (全体の人数 - 1)` です（順位は `RANK()` と同じ付け方）。最上位は必ず 0、最下位は 1 になります。
- ウィンドウ関数は `WHERE` に直接書けないため、`ranked` で値を出してから外側で絞ります。
- 絞り込みには丸める前の値 `pr` を使い、表示にだけ `ROUND` を使います。丸めた値で絞ると、境界の判定が変わることがあります。
- サンプルデータでは購入のある会員が 13 人で、`PERCENT_RANK()` が 0.25 以下なのは 4 人（会員 2、1、7、8）です。

### PERCENT_RANK と CUME_DIST の違い

| 関数 | 意味 | 最上位の値 |
|---|---|---|
| `PERCENT_RANK()` | (順位 - 1) ÷ (人数 - 1) | 0 |
| `CUME_DIST()` | 自分以下に並ぶ人数（同順位を含む）÷ 人数 | 1 ÷ 人数 |

サンプルデータ（13 人）で `CUME_DIST() <= 0.25` と絞ると、1 ÷ 13、2 ÷ 13、3 ÷ 13 の 3 人までしか入らず、`PERCENT_RANK()` で絞った 4 人と食い違います。「上位 ○% に入る人」の定義を、どちらの関数で決めるかを先に確認しておくことが大切です。

### よくある間違い

- **昇順のまま順位を付ける**: `ORDER BY total_spent` だけだと購入額の少ない順に並ぶので、下位の会員が出てきます。
- **キャンセルの除外忘れ**: 購入額が変わり、順位も変わります。
- **窓関数の結果を `WHERE` で直接使う**: エラーになります。CTE かサブクエリを 1 段挟みます。

### 方言メモ

`PERCENT_RANK` と `CUME_DIST` は MySQL 8.0 以降でも使えます。`pr::numeric` は PostgreSQL の型変換の書き方で、MySQL では `ROUND(pr, 2)` のようにそのまま書けます（標準的には `CAST(pr AS DECIMAL(5, 4))` のように書きます）。
