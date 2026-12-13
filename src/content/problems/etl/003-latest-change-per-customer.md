---
title: 変更の記録から最新の状態を作る
course: etl
order: 3
difficulty: medium
dataset: warehouse
ordered: true
tags: [ROW_NUMBER, ウィンドウ関数, CREATE TABLE AS, ETL]
statement: |
  `stg_customer_changes` には、前回の取り込み以降の顧客の変更が起きた順に積まれています。同じ顧客の変更が何件もあるので、顧客ごとに最新の 1 件だけを取り出したテーブル `latest_changes` を作ってください。

  - テーブル名は `latest_changes`
  - 列は `customer_id`、`op`、`name`、`email`、`prefecture`、`changed_at` の 6 列（この順）で、中身は `stg_customer_changes` の同名の列そのまま
  - 最新とは、顧客ごとに `change_id` が最大の行。`changed_at` が同じ時刻の変更が 2 件あっても、`change_id` が大きいほうを最新とする
  - 1 顧客につき 1 行にする。`op` が `delete` の行も対象（除かない）
answers:
  postgres: |
    CREATE TABLE latest_changes AS
    SELECT customer_id, op, name, email, prefecture, changed_at
    FROM (
      SELECT
        customer_id, op, name, email, prefecture, changed_at,
        ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY change_id DESC) AS rn
      FROM stg_customer_changes
    ) AS t
    WHERE rn = 1
check: |
  SELECT customer_id, op, name, email, prefecture, changed_at
  FROM latest_changes
  ORDER BY customer_id
wrongAnswers:
  - sql: |
      CREATE TABLE latest_changes AS
      SELECT customer_id, op, name, email, prefecture, changed_at
      FROM (
        SELECT
          customer_id, op, name, email, prefecture, changed_at,
          ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY change_id) AS rn
        FROM stg_customer_changes
      ) AS t
      WHERE rn = 1
    reason: '`ORDER BY change_id` が昇順なので、最新ではなく最初の変更を取り出している。新しい順にするには `DESC` を付ける'
  - sql: |
      CREATE TABLE latest_changes AS
      SELECT c.customer_id, c.op, c.name, c.email, c.prefecture, c.changed_at
      FROM stg_customer_changes AS c
      JOIN (
        SELECT customer_id, MAX(changed_at) AS max_changed_at
        FROM stg_customer_changes
        GROUP BY customer_id
      ) AS m
        ON m.customer_id = c.customer_id
       AND m.max_changed_at = c.changed_at
    reason: '`changed_at` の最大値で絞っているので、同じ時刻の変更が 2 件ある顧客が 2 行になってしまう。時刻だけでは順序が決まらないので、通し番号の `change_id` で比べる'
  - sql: |
      CREATE TABLE latest_changes AS
      SELECT customer_id, op, name, email, prefecture, changed_at
      FROM (
        SELECT
          customer_id, op, name, email, prefecture, changed_at,
          ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY changed_at DESC) AS rn
        FROM stg_customer_changes
      ) AS t
      WHERE rn = 1
    reason: '`changed_at` だけで並べているので、同じ時刻の 2 件のどちらが 1 番目になるかが決まらない。`change_id` を並び順に使う（`changed_at` が同じなら後から積まれた変更が勝つ）'
hints:
  - '顧客ごとに順位を付けるのは `ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY ...)` です。1 番目だけを残します。'
  - '「新しい順」を決める列は `change_id` です。大きいほうが新しいので `DESC` で並べます。'
---

## 解説

### 考え方

変更の記録（CDC のログのようなもの）には、同じ顧客の変更が何件も積まれています。現在の状態を知りたいときは、顧客ごとに最新の 1 件だけを選びます。「各グループの中で、並び順の先頭の 1 行を取る」ので、`ROW_NUMBER()` で順位を付けて 1 位だけを残します。

### 模範解答の説明

```sql
CREATE TABLE latest_changes AS
SELECT customer_id, op, name, email, prefecture, changed_at
FROM (
  SELECT
    customer_id, op, name, email, prefecture, changed_at,
    ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY change_id DESC) AS rn
  FROM stg_customer_changes
) AS t
WHERE rn = 1
```

- `PARTITION BY customer_id` で顧客ごとに区切り、`ORDER BY change_id DESC` で新しい順に 1、2、3 と番号を付けます。
- サンプルデータでは、14 件の変更が 9 人分（顧客 2、3、5、7、13、14、16、20、99）になります。
- 顧客 3 には、`changed_at` が同じ時刻（2025-09-30 16:00）の変更が 2 件あります。時刻だけでは順序が決まらないので、通し番号の `change_id` が大きいほう（都道府県が三重県のほう）を最新にします。

### 実務での使いどころと注意点

- 並び順に使う列は、同じ値が重ならない列（通し番号など）にします。時刻は同時刻が起こりうるので、それだけだと実行のたびに結果が変わることがあります。
- `op` が `delete` の行を除かないのがこの問題の約束です。削除が最新の顧客は、「いま存在しない」という最新の状態として扱うので、次の問題以降で使います。

### よくある間違い

- **昇順で番号を付ける**: 最新ではなく最初の変更を取ります。
- **`MAX(changed_at)` で結合する**: 同じ時刻の変更が 2 件あると、1 顧客が 2 行になります。
- **`changed_at` だけで並べる**: 同じ時刻の行の順序が決まらず、どちらが残るかが不定になります。

### 方言メモ

`ROW_NUMBER()` は MySQL 8.0 以降で同じように使えます。PostgreSQL には、顧客ごとの先頭 1 行を取る `DISTINCT ON (customer_id)`（`ORDER BY customer_id, change_id DESC` と組み合わせる）という書き方もありますが、MySQL にはありません。

