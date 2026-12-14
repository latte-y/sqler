---
title: 許可されていない状態の注文
course: quality
order: 5
difficulty: easy
dataset: staging
ordered: true
tags: [NOT IN, "NULL", データ品質]
statement: |
  取り込んだ注文データ `stg_orders` から、`status` が許可されていない値の注文を取り出してください。

  - 許可されている値は `'paid'`、`'shipped'`、`'cancelled'` の 3 つだけ（小文字のこの綴りと完全に一致するもの。`'Paid'` や末尾に空白のある値は許可されない）
  - `status` が NULL の注文も不正として含める
  - 出力する列は `order_id`、`status` の 2 列（この順）
  - 並び順は `order_id` の昇順、同じ場合は `status` の昇順（NULL は最後。`order_id` が重複している行があるため）
answers:
  postgres: |
    SELECT order_id, status
    FROM stg_orders
    WHERE status NOT IN ('paid', 'shipped', 'cancelled')
       OR status IS NULL
    ORDER BY order_id, status
wrongAnswers:
  - sql: |
      SELECT order_id, status
      FROM stg_orders
      WHERE status NOT IN ('paid', 'shipped', 'cancelled')
      ORDER BY order_id
    reason: 'NULL は `NOT IN` の判定が「不明」になって `WHERE` を通らないため、`status` が NULL の注文が漏れる'
  - sql: |
      SELECT order_id, status
      FROM stg_orders
      WHERE LOWER(TRIM(status)) NOT IN ('paid', 'shipped', 'cancelled')
         OR status IS NULL
      ORDER BY order_id
    reason: '`LOWER` や `TRIM` で整えてから比べているため、`''Paid''` のような大文字違いや空白付きの値を「正しい」とみなして見逃す。この問題では綴りが完全に一致しない値も不正'
hints:
  - '`NOT IN (...)` は NULL との比較が「不明」になり、NULL の行を拾いません。`IS NULL` を別に足す必要があります。'
  - '「許可された値の外にあるもの」を探すので、大文字小文字や空白を整えずにそのまま比べます。'
---

## 解説

### 考え方

状態を表す列は、許可された値の一覧が決まっていることが多く、それ以外の値が入っていないかを確かめます。値の表記ゆれ（大文字小文字、空白）や、一覧にない別の値、未設定の NULL がよくある不良です。

### 模範解答の説明

```sql
SELECT order_id, status
FROM stg_orders
WHERE status NOT IN ('paid', 'shipped', 'cancelled')
   OR status IS NULL
ORDER BY order_id, status
```

- `status NOT IN (...)` で、許可された 3 つ以外の値を拾います。
- `OR status IS NULL` で、NULL の行を別に拾います。

サンプルデータでは、`'Paid'`（大文字違い）、`'refunded'`（一覧にない値）、NULL の 3 件が見つかります。

### NULL が漏れる理由

`status NOT IN ('paid', 'shipped', 'cancelled')` は、`status <> 'paid' AND status <> 'shipped' AND status <> 'cancelled'` と同じです。`status` が NULL だと、どの比較も「不明」になるため、条件全体が TRUE になりません。そのため NULL の行は `WHERE` を通らず、`IS NULL` を別に書かない限り拾えません。

### よくある間違い

- **`NOT IN` だけで NULL を拾えたつもりになる**: NULL の行が結果から消えます。
- **`LOWER` や `TRIM` で整えてから比べる**: 表記ゆれを直すための処理を、検出の段階で使うと、探したい不良を自分で隠してしまいます。検出では値をそのまま比べます。

実務では、このチェックを取り込みのたびに自動で流し、結果が 0 行でなければ通知します。許可される値が増えたら、一覧を管理用のテーブルに持たせて `NOT IN` のサブクエリにする方法もあります（その場合もサブクエリに NULL が入らないようにします）。

### 方言メモ

`NOT IN` と NULL の関係は MySQL でも同じです。ただし MySQL の文字列比較は、設定（照合順序）によって大文字小文字を区別しないことがあるため、`'Paid'` と `'paid'` が同じとみなされる場合があります。
