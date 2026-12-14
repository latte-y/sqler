---
title: 範囲外の値の明細
course: quality
order: 7
difficulty: medium
dataset: staging
ordered: true
tags: [CASE, WHERE, データ品質]
statement: |
  取り込んだ注文明細データ `stg_order_items` から、値が範囲外の明細を取り出し、どの条件に当たったかを示してください。

  - 範囲外とは、`quantity`（数量）が 0 以下、または `unit_price`（単価）が負（0 未満）のこと。単価が 0 は範囲内として扱う。`quantity` や `unit_price` が NULL の場合は、その列については範囲外とみなさない（`reason` の判定も同じ）
  - 出力する列は `order_id`、`line_no`、`quantity`、`unit_price`、`reason` の 5 列（この順）
  - `reason` は、数量だけが範囲外なら `'quantity'`、単価だけが範囲外なら `'unit_price'`、両方なら `'both'`
  - 並び順は `order_id` の昇順、同じ場合は `line_no` の昇順、さらに同じ場合は `quantity`、`unit_price` の昇順（NULL は最後。`(order_id, line_no)` が重複している行があるため）
answers:
  postgres: |
    SELECT
      order_id,
      line_no,
      quantity,
      unit_price,
      CASE
        WHEN quantity <= 0 AND unit_price < 0 THEN 'both'
        WHEN quantity <= 0 THEN 'quantity'
        ELSE 'unit_price'
      END AS reason
    FROM stg_order_items
    WHERE quantity <= 0 OR unit_price < 0
    ORDER BY order_id, line_no, quantity, unit_price
wrongAnswers:
  - sql: |
      SELECT
        order_id, line_no, quantity, unit_price,
        CASE
          WHEN quantity < 0 AND unit_price < 0 THEN 'both'
          WHEN quantity < 0 THEN 'quantity'
          ELSE 'unit_price'
        END AS reason
      FROM stg_order_items
      WHERE quantity < 0 OR unit_price < 0
      ORDER BY order_id, line_no
    reason: '数量の条件が `< 0` で、0 を範囲内にしてしまっている。数量は 1 以上のはずなので、0 も範囲外（`<= 0`）'
  - sql: |
      SELECT
        order_id, line_no, quantity, unit_price,
        CASE
          WHEN quantity <= 0 AND unit_price <= 0 THEN 'both'
          WHEN quantity <= 0 THEN 'quantity'
          ELSE 'unit_price'
        END AS reason
      FROM stg_order_items
      WHERE quantity <= 0 OR unit_price <= 0
      ORDER BY order_id, line_no
    reason: '単価にも `<= 0` を使っているため、単価が 0 の明細（範囲内）まで不良として拾ってしまう。単価は 0 以上が正しく、範囲外は負の値だけ'
  - sql: |
      SELECT
        order_id, line_no, quantity, unit_price,
        CASE
          WHEN quantity <= 0 THEN 'quantity'
          ELSE 'unit_price'
        END AS reason
      FROM stg_order_items
      WHERE quantity <= 0 OR unit_price < 0
      ORDER BY order_id, line_no
    reason: '`CASE` で数量の条件を先に判定して終わりにしているため、数量も単価も範囲外の行が `''quantity''` になり、`''both''` が出てこない'
hints:
  - '`WHERE` で範囲外の行を絞り、`SELECT` の `CASE` で理由の文字列を決めます。'
  - '`CASE` は上から順に判定して最初に当てはまった結果を返します。「両方」の条件を先に置かないと、一方だけの結果で終わってしまいます。'
---

## 解説

### 考え方

数量や単価のように、取りうる値の範囲が決まっている列は、範囲外の値が入っていないかを確かめます。見つけるだけでなく、「どの条件に当たったか」まで出すと、原因の見当がつきやすくなります。

### 模範解答の説明

```sql
SELECT
  order_id,
  line_no,
  quantity,
  unit_price,
  CASE
    WHEN quantity <= 0 AND unit_price < 0 THEN 'both'
    WHEN quantity <= 0 THEN 'quantity'
    ELSE 'unit_price'
  END AS reason
FROM stg_order_items
WHERE quantity <= 0 OR unit_price < 0
ORDER BY order_id, line_no, quantity, unit_price
```

- `WHERE quantity <= 0 OR unit_price < 0` で、どちらか一方でも範囲外の行に絞ります。
- `CASE` は上から順に判定します。両方に当たる行は最初の `WHEN` で `'both'` になり、数量だけなら 2 つ目、残り（`WHERE` を通っているので単価だけ）は `ELSE` で `'unit_price'` になります。

サンプルデータでは 4 件が見つかり、`'quantity'` が 2 件、`'unit_price'` が 1 件、`'both'` が 1 件です。

### 境界の値に注意

- 数量は 1 以上のはずなので、0 も範囲外です（`<= 0`）。
- 単価は 0 以上のはずなので、0 は範囲内です。無料の景品のように単価 0 は実際にありうるため、負の値（`< 0`）だけを不良とします。

境界を `<` にするか `<=` にするかで、拾う行が変わります。仕様（「1 以上」「0 以上」）を確認してから書きます。

### よくある間違い

- **`CASE` の順番を間違える**: 条件が重なるときは、より限定的な条件（`both`）を先に置きます。
- **境界値を取り違える**: 数量の 0 を見逃したり、単価の 0 を不良にしたりします。

実務では、このチェックを取り込みのたびに自動で流し、結果が 0 行でなければ通知します。不良が出た明細を合計に含めると、売上が合わなくなります。

### 方言メモ

`CASE` 式は MySQL でも同じ書き方で使えます。
