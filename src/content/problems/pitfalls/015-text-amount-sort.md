---
title: 文字列のまま並べた金額
course: pitfalls
order: 15
difficulty: medium
dataset: warehouse
ordered: true
tags: [ORDER BY, CAST, 文字列, 正規表現, つまずき]
statement: |
  店舗から届いた売上の CSV を読み込んだテーブル `raw_store_sales` から、金額の大きい上位 5 件を取り出してください。実務では、取り込んだばかりの生データで、売上の大きい行をざっと確認する場面で使います。

  `raw_store_sales` の列はすべて文字列で、`amount` には `3,400` や `¥1,200`、`abc` のような数字だけではない値も入っています。ここでは、`amount` が数字だけ（`^[0-9]+$` に一致する）の行だけを対象にします。

  - 出力する列は `line_no`（CSV の行番号）、`store_code`（店舗コード）、`amount_yen`（金額を整数にしたもの）の 3 列（この順）
  - 金額の大きい順に並べ、同額の行は `line_no` の小さい順にして、上位 5 件だけを出力する
answers:
  postgres: |
    SELECT
      line_no,
      store_code,
      amount::integer AS amount_yen
    FROM raw_store_sales
    WHERE amount ~ '^[0-9]+$'
    ORDER BY amount::integer DESC, line_no
    LIMIT 5
wrongAnswers:
  - sql: |
      SELECT
        line_no,
        store_code,
        amount::integer AS amount_yen
      FROM raw_store_sales
      WHERE amount ~ '^[0-9]+$'
      ORDER BY amount DESC, line_no
      LIMIT 5
    reason: "`amount` が文字列のまま並べ替えられ、文字の順（辞書順）になる。`'980'` は `'3300'` より大きいとされ、桁数の少ない値が上位に出てくる"
  - sql: |
      SELECT
        line_no,
        store_code,
        amount::integer AS amount_yen
      FROM raw_store_sales
      WHERE amount ~ '^[0-9]+$'
      ORDER BY amount::integer, line_no
      LIMIT 5
    reason: 数値に直して並べているが、`DESC` がなく金額の小さい順になっている
hints:
  - 文字列の列は、数字の見た目をしていても、並べ替えでは 1 文字目から順に文字として比べられます。
  - "`amount::integer`（または `CAST(amount AS INTEGER)`）で整数にしてから並べ替えます。`ORDER BY` に別名を書くと、元の列ではなく別名が使われることにも注意します。"
---

## 解説

### 考え方

文字列の列は、中身が数字でも、並べ替えでは文字の並び（辞書順）で比べられます。1 文字目から順に比べるため、`'980'` は `'3300'` より後ろ（大きい）になり、桁数の少ない値が上位に来てしまいます。金額として並べるには、整数に変換してから並べ替えます。

### 模範解答の説明

```sql
SELECT
  line_no,
  store_code,
  amount::integer AS amount_yen
FROM raw_store_sales
WHERE amount ~ '^[0-9]+$'
ORDER BY amount::integer DESC, line_no
LIMIT 5
```

- `WHERE amount ~ '^[0-9]+$'` は、数字だけの文字列の行に絞ります。`3,400` や `abc` のような値を `::integer` で変換するとエラーになるため、変換の前に除外します。
- `ORDER BY amount::integer DESC` で、数値として大きい順に並べます。同額の行は `line_no` で決めます。
- サンプルデータの正しい結果は、3,300、2,800、2,000、1,500、1,500 円の 5 件です。文字列のまま並べると、980、800、500、3,300、2,800 円の順になり、実際には金額の小さい 980 円の行が 1 位になります。

### 列の別名に注意

`SELECT` で `amount::integer AS amount` と、元の列と同じ名前の別名を付けると、`ORDER BY amount` が別名（整数）を指すため、並べ替えが偶然正しくなることがあります。この問題の出力列を `amount_yen` にしているのは、元の列（文字列）と区別するためです。このように、書き方や別名の付け方で結果が変わる点にも注意が必要です。

### よくある間違い

- **文字列のまま `ORDER BY` する**: 辞書順になり、`'10'` が `'9'` より前に並びます。
- **変換できない値をそのまま `::integer` する**: `abc` や `3,400` があるとエラーになります。変換する前に `WHERE` で除外するか、カンマや `¥` を取り除いて変換します。
- **`DESC` の付け忘れ**: 小さい順になります。

### 方言メモ

MySQL では `CAST(amount AS UNSIGNED)` で整数に変換します。MySQL は変換できない文字列をエラーにせず、先頭の数字だけを読んで残りを無視する（`3,400` が `3` になる）ことがあるため、先に `WHERE amount REGEXP '^[0-9]+$'` で絞る書き方が安全です。
