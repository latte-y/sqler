---
title: 未来の日付の注文
course: quality
order: 14
difficulty: easy
dataset: staging
ordered: true
tags: [日付, WHERE, データ品質]
statement: |
  基幹システムの入力ミスや時計のずれで、まだ来ていない日付の注文が混ざることがあります。日次の売上レポートに混ざらないよう、取り込んだ注文データ `stg_orders` から、注文日が基準日より後の注文を取り出してください。

  - 基準日は `2025-10-01`。注文日が基準日ちょうどの注文は未来ではない（対象外）。`order_date` が NULL の注文も対象外
  - 出力する列は `order_id`、`order_date`、`days_ahead`（注文日が基準日の何日後か。整数）の 3 列（この順）
  - 並び順は `order_date` の昇順、同じ場合は `order_id` の昇順
answers:
  postgres: |
    SELECT
      order_id,
      order_date,
      order_date - DATE '2025-10-01' AS days_ahead
    FROM stg_orders
    WHERE order_date > DATE '2025-10-01'
    ORDER BY order_date, order_id
wrongAnswers:
  - sql: |
      SELECT
        order_id,
        order_date,
        order_date - DATE '2025-10-01' AS days_ahead
      FROM stg_orders
      WHERE order_date >= DATE '2025-10-01'
      ORDER BY order_date, order_id
    reason: '`>=` にしているため、基準日ちょうどの注文（`days_ahead` が 0）も未来として拾ってしまう。基準日当日の注文は正しいデータ'
  - sql: |
      SELECT
        order_id,
        order_date,
        DATE '2025-10-01' - order_date AS days_ahead
      FROM stg_orders
      WHERE order_date > DATE '2025-10-01'
      ORDER BY order_date, order_id
    reason: '引き算の向きが逆で、`days_ahead` が負の値になる。「注文日が基準日の何日後か」は `order_date - 基準日`'
hints:
  - '「今日」ではなく、固定の基準日 `DATE ''2025-10-01''` と比べます。'
  - '`DATE` 型どうしの引き算は日数（整数）になります。'
---

## 解説

### 考え方

注文日が未来になっているデータは、売上の日次集計や、前日比の計算を狂わせます。取り込み直後に、基準日（取り込みを実行する日）より後の日付がないかを確かめます。

### 模範解答の説明

```sql
SELECT order_id, order_date,
       order_date - DATE '2025-10-01' AS days_ahead
FROM stg_orders
WHERE order_date > DATE '2025-10-01'
ORDER BY order_date, order_id
```

- `DATE` 型どうしの引き算は、日数の整数になります。
- 基準日ちょうどは「今日の注文」なので、`>`（より後）で判定します。

サンプルデータでは、2025-10-02 と 2025-10-03 の注文の 2 件が見つかります。

### よくある間違い

- **境界の取り違え**: `>=` にすると、当日の正しい注文が混ざります。
- **基準日に `CURRENT_DATE` を使う**: 実行する日で結果が変わるため、再現できません。このサイトの問題では固定の日付を使います。

実務では、取り込みのたびに自動で流し、1 件でもあれば通知します。

### 方言メモ

MySQL では日付の引き算に `DATEDIFF(order_date, '2025-10-01')` を使います（`-` では日数になりません）。
