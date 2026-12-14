---
title: 形式の正しくないメールアドレス
course: quality
order: 6
difficulty: medium
dataset: staging
ordered: true
tags: [LIKE, TRIM, "NULL", データ品質]
statement: |
  取り込んだ顧客データ `stg_customers` から、メールアドレスの形式が正しくない顧客を取り出してください。

  - 対象は `email` が NULL ではなく、次のどちらかに当てはまる行
    - `@` を含まない（空文字 `''` も含まれる）
    - 前後に空白がある（`email` と `TRIM(email)` が違う）
  - `email` が NULL の行は別の不良（欠損）なので、この問題では含めない
  - 出力する列は `customer_id`、`name`、`email` の 3 列（この順）
  - 並び順は `customer_id` の昇順（NULL は最後）、同じ場合は `name` の昇順（NULL は最後）、さらに同じ場合は `email` の昇順
answers:
  postgres: |
    SELECT customer_id, name, email
    FROM stg_customers
    WHERE email IS NOT NULL
      AND (email NOT LIKE '%@%' OR email <> TRIM(email))
    ORDER BY customer_id, name, email
wrongAnswers:
  - sql: |
      SELECT customer_id, name, email
      FROM stg_customers
      WHERE email IS NOT NULL
        AND email NOT LIKE '%@%'
      ORDER BY customer_id, name
    reason: '`@` の有無しか見ておらず、前後に空白のあるメールアドレスを見逃す'
  - sql: |
      SELECT customer_id, name, email
      FROM stg_customers
      WHERE email IS NULL
         OR email NOT LIKE '%@%'
         OR email <> TRIM(email)
      ORDER BY customer_id, name
    reason: '`email` が NULL の行まで含めている。NULL は「形式が違う」のではなく「欠損」という別の不良なので、この問題の対象外'
  - sql: |
      SELECT customer_id, name, email
      FROM stg_customers
      WHERE email IS NOT NULL
        AND email NOT LIKE '%@%'
        AND email <> TRIM(email)
      ORDER BY customer_id, name
    reason: '2 つの条件を `AND` でつないでいるため、「`@` がなく、かつ空白もある」行しか残らない。どちらか一方に当てはまれば不正なので `OR` でつなぐ'
hints:
  - '`LIKE ''%@%''` は「`@` を含む」という条件です。`NOT LIKE` で「含まない」を表せます。'
  - '前後の空白は、`email <> TRIM(email)`（トリムすると値が変わる）で見つけられます。'
---

## 解説

### 考え方

形式のチェックは、「正しい形」を完全に定義しようとすると複雑になるので、まず明らかな不良（`@` がない、前後に空白がある）から探します。これだけでも、取り込み時の入力ミスや変換ミスの多くを拾えます。

### 模範解答の説明

```sql
SELECT customer_id, name, email
FROM stg_customers
WHERE email IS NOT NULL
  AND (email NOT LIKE '%@%' OR email <> TRIM(email))
ORDER BY customer_id, name, email
```

- `email NOT LIKE '%@%'` は、`@` を 1 文字も含まない値です。空文字もここに入ります。
- `email <> TRIM(email)` は、前後の空白を取り除くと値が変わる、つまり前後に空白がある値です。
- `email IS NOT NULL` を先に付けて、欠損を別の不良として切り分けます。NULL のままだと、`NOT LIKE` も `<>` も「不明」になって結果に出ないので、付け忘れても気づきにくい点に注意が必要です。

サンプルデータでは、`@` がない値、前後に空白がある値、空文字の計 4 件が見つかります。

### よくある間違い

- **`@` の有無だけを見る**: 前後に空白がある値は、見た目には正しくても、そのまま結合や照合に使うと一致しません。
- **`OR` と `AND` を取り違える**: 「どちらかに当てはまる」は `OR` です。
- **NULL をここで拾おうとする**: 欠損は問題 1 のように別に数えます。

実務では、このチェックを取り込みのたびに自動で流し、件数が 0 でなければ通知します。より厳密に確かめたい場合は、正規表現（PostgreSQL の `~` 演算子）で形式全体を判定する方法もあります。

### 方言メモ

`LIKE` と `TRIM` は MySQL でも同じように使えます。正規表現は、MySQL では `REGEXP` を使います。
