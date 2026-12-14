---
title: 見えない欠損のメールアドレス
course: quality
order: 11
difficulty: easy
dataset: staging
ordered: true
tags: [TRIM, CASE, "NULL", データ品質]
statement: |
  実務では、お知らせメールを送る前に「メールアドレスが実質的に空の顧客」を洗い出して、送信対象から外します。取り込んだ顧客データ `stg_customers` から、メールアドレスが使えない顧客を取り出してください。

  - 対象は `email` が NULL の行、または `email` が空文字・空白だけの行（`TRIM(email)` が空文字になる行）
  - 出力する列は `customer_id`、`name`、`email_state` の 3 列（この順）
  - `email_state` は、`email` が NULL なら `'null'`、空文字・空白だけなら `'blank'`
  - 並び順は `customer_id` の昇順（NULL は最後）、同じ場合は `name` の昇順（NULL は最後）、さらに同じ場合は `email_state` の昇順
answers:
  postgres: |
    SELECT
      customer_id,
      name,
      CASE WHEN email IS NULL THEN 'null' ELSE 'blank' END AS email_state
    FROM stg_customers
    WHERE email IS NULL OR TRIM(email) = ''
    ORDER BY customer_id, name, email_state
wrongAnswers:
  - sql: |
      SELECT customer_id, name, 'blank' AS email_state
      FROM stg_customers
      WHERE TRIM(email) = ''
      ORDER BY customer_id, name
    reason: '`NULL = ''''` は真にならないので、NULL の行が拾えない。「NULL」と「空文字・空白だけ」は別の欠損なので、`IS NULL` を別に書く必要がある'
  - sql: |
      SELECT
        customer_id,
        name,
        CASE WHEN email IS NULL THEN 'null' ELSE 'blank' END AS email_state
      FROM stg_customers
      WHERE email IS NULL OR email NOT LIKE '%@%'
      ORDER BY customer_id, name
    reason: '`@` を含まない行は、空文字だけでなく `ito.aya.example.com` のような形式の誤りも含んでしまう。この問題の対象は空であることで、形式の誤りは別のチェック'
hints:
  - '`email = ''''` だけでは空白だけの値を見逃します。`TRIM(email) = ''''` で前後の空白を取り除いてから比べます。'
  - 'NULL は `= ''''` では判定できません。`IS NULL` を `OR` で足し、`CASE` でどちらかを書き分けます。'
---

## 解説

### 考え方

実務では、メールアドレスが「入っていない」データは 2 種類あります。NULL（値がない）と、空文字・空白だけ（値はあるが中身がない）です。画面で見ると、どちらも空欄に見えるため「見えない欠損」とも呼ばれます。`IS NULL` だけで調べると、空文字の行を見逃します。

### 模範解答の説明

```sql
SELECT
  customer_id,
  name,
  CASE WHEN email IS NULL THEN 'null' ELSE 'blank' END AS email_state
FROM stg_customers
WHERE email IS NULL OR TRIM(email) = ''
ORDER BY customer_id, name, email_state
```

- `TRIM(email) = ''` で、前後の空白を取り除いた結果が空文字になる行（空文字・空白だけ）を拾います。PostgreSQL の `TRIM` は、既定では半角スペースを取り除きます。
- NULL の行は `TRIM(NULL)` も NULL になって条件が真にならないので、`email IS NULL` を `OR` で足します。
- `WHERE` を通った行は、NULL でなければ空文字・空白だけなので、`CASE` の `ELSE` は `'blank'` になります。

サンプルデータでは、NULL が 2 件、空文字が 1 件で、計 3 件が見つかります。

### よくある間違い

- **`IS NULL` だけで調べる**: 空文字の行が残り、送信エラーの原因になります。
- **`= ''` だけで調べる**: NULL の行を見逃します。

### 方言メモ

MySQL でも `TRIM` と `CASE` は同じ書き方です。ただし Oracle は空文字を NULL として扱うので、このチェックの考え方が変わります。
