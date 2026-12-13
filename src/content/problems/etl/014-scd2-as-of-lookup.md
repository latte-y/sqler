---
title: ある時点の顧客の状態を履歴から取り出す
course: etl
order: 14
difficulty: medium
dataset: warehouse
ordered: true
tags: [SCD Type 2, 期間検索, 履歴, 日付, ETL]
statement: |
  実務では、「半年前の時点の顧客の都道府県で、売上を集計し直したい」ということがあります。履歴を持つ `dw_customer_history`（SCD Type 2）から、ある日の時点の顧客の状態を取り出してください。

  - 基準日は `2025-06-01`。この日の時点で有効だった行を、顧客ごとに 1 行ずつ取り出す
  - 行の有効期間は、`valid_from`（この日から有効。その日を含む）から `valid_to`（この日の前日まで有効。`valid_to` の日は含まない）まで。`valid_to` が NULL の行は、今も有効な行
  - 出力する列は `customer_id`、`name`、`prefecture` の 3 列（この順）
  - 並び順は `customer_id` の昇順
answers:
  postgres: |
    SELECT customer_id, name, prefecture
    FROM dw_customer_history
    WHERE valid_from <= DATE '2025-06-01'
      AND (valid_to IS NULL OR DATE '2025-06-01' < valid_to)
    ORDER BY customer_id
wrongAnswers:
  - sql: |
      SELECT customer_id, name, prefecture
      FROM dw_customer_history
      WHERE is_current
      ORDER BY customer_id
    reason: '`is_current` の行は「今」の状態で、基準日の時点の状態ではない。基準日より後に変更された顧客では、その時点の名前・都道府県と食い違う'
  - sql: |
      SELECT customer_id, name, prefecture
      FROM dw_customer_history
      WHERE DATE '2025-06-01' BETWEEN valid_from AND COALESCE(valid_to, DATE '9999-12-31')
      ORDER BY customer_id, valid_from
    reason: '`BETWEEN` は両端を含むので、`valid_to`（次の行の `valid_from` と同じ日）も有効扱いになる。基準日がちょうど変更日だと、変更前と変更後の 2 行が出て顧客が重複する'
  - sql: |
      SELECT customer_id, name, prefecture
      FROM dw_customer_history
      WHERE DATE '2025-06-01' >= valid_from
        AND DATE '2025-06-01' < valid_to
      ORDER BY customer_id
    reason: '`valid_to` が NULL の行（今も有効な行）では `基準日 < NULL` が真にならず、今も有効な行がすべて漏れる。NULL を `IS NULL` で別に扱う必要がある'
hints:
  - '行が有効なのは「`valid_from` 以降」かつ「`valid_to` より前」の間です。`valid_to` は含まない（半開区間）ので、`BETWEEN` は使いません。'
  - '今も有効な行は `valid_to` が NULL です。`valid_to IS NULL OR 基準日 < valid_to` と書きます。'
---

## 解説

### 考え方

SCD Type 2 の履歴は、変更のたびに行を足し、古い行の `valid_to` を閉じる作りです。ある日の時点の状態は、その日が有効期間に入っている行を探せば取り出せます。この履歴では、期間を「`valid_from` 以上、`valid_to` 未満」という半開区間で持っています。変更があった日は、古い行の `valid_to` と新しい行の `valid_from` が同じ日になります。半開区間なので、その日はちょうど 1 行（新しい行）だけが当てはまります。

### 模範解答の説明

```sql
SELECT customer_id, name, prefecture
FROM dw_customer_history
WHERE valid_from <= DATE '2025-06-01'
  AND (valid_to IS NULL OR DATE '2025-06-01' < valid_to)
ORDER BY customer_id
```

- `valid_from <= 基準日` で、基準日より前（または当日）に始まった行に絞ります。
- `valid_to IS NULL OR 基準日 < valid_to` で、まだ閉じていない行、または基準日より後に閉じる行に絞ります。
- 1 顧客につき、基準日に有効な行はちょうど 1 行になります。

サンプルデータでは、基準日 2025-06-01 がちょうど顧客 8 の変更日にあたります。顧客 8 は変更後の `中村 さくら`（`valid_from` が 2025-06-01 の行）が取り出され、変更前の `松井 さくら` は含まれません。結果は 15 行（顧客 1〜15 が 1 行ずつ）です。

### 実務での使いどころ

注文日の時点の顧客の状態（当時の都道府県など）に注文を結び付けるときは、同じ条件を `JOIN ... ON` に書きます。現在の状態で過去の売上を集計すると、引っ越した顧客の売上が新しい都道府県に付け替わってしまいます。

### よくある間違い

- **`BETWEEN` を使う**: 境界の日で 2 行ヒットします。
- **`valid_to` の NULL を忘れる**: 今も有効な行がすべて消えます。
- **`is_current` で絞る**: 「今」の状態になり、過去の時点を再現できません。

### 方言メモ

この条件は MySQL でもそのまま使えます（`DATE '2025-06-01'` の書き方も同じです）。
