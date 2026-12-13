---
title: 全件洗い替え
course: etl
order: 1
difficulty: easy
dataset: warehouse
ordered: true
tags: [DELETE, INSERT SELECT, 全件洗い替え, ETL]
statement: |
  基幹システムの顧客マスタ `src_customers`（今日時点の全件）で、DWH の顧客テーブル `dw_customers`（前日までの取り込み結果）を丸ごと置き換えてください。

  - 置き換えたあとの `dw_customers` は、`src_customers` の全行と同じ内容にする
  - 前日まで `dw_customers` にあって `src_customers` にない顧客の行は、残さない
  - `dw_customers` の列は `src_customers` の同名の列をそのまま入れる。`is_deleted` は全員 `false`
  - `dw_customers` のテーブル自体は作り直さない（中身の行を入れ替える）
answers:
  postgres: |
    DELETE FROM dw_customers;

    INSERT INTO dw_customers (customer_id, name, email, prefecture, is_deleted, updated_at)
    SELECT customer_id, name, email, prefecture, false, updated_at
    FROM src_customers
check: |
  SELECT customer_id, name, email, prefecture, is_deleted, updated_at
  FROM dw_customers
  ORDER BY customer_id
wrongAnswers:
  - sql: |
      INSERT INTO dw_customers (customer_id, name, email, prefecture, is_deleted, updated_at)
      SELECT customer_id, name, email, prefecture, false, updated_at
      FROM src_customers
      ON CONFLICT (customer_id) DO UPDATE SET
        name = EXCLUDED.name,
        email = EXCLUDED.email,
        prefecture = EXCLUDED.prefecture,
        is_deleted = EXCLUDED.is_deleted,
        updated_at = EXCLUDED.updated_at
    reason: '追加と更新はできているが、`src_customers` にない顧客（基幹で削除された顧客）の行が `dw_customers` に残っている。「丸ごと置き換える」なら、先に古い行を消す必要がある'
  - sql: |
      INSERT INTO dw_customers (customer_id, name, email, prefecture, is_deleted, updated_at)
      SELECT customer_id, name, email, prefecture, false, updated_at
      FROM src_customers AS s
      WHERE NOT EXISTS (
        SELECT 1 FROM dw_customers AS d WHERE d.customer_id = s.customer_id
      )
    reason: '新しい顧客を足しているだけで、すでに `dw_customers` にある顧客の変更（氏名・都道府県・メール）が反映されず、基幹で削除された顧客も残ったまま'
  - sql: |
      DELETE FROM dw_customers;

      INSERT INTO dw_customers (customer_id, name, email, prefecture, is_deleted, updated_at)
      SELECT customer_id, name, email, prefecture, false, CURRENT_TIMESTAMP
      FROM src_customers
    reason: '`updated_at` に実行時刻を入れている。この列は「基幹側で最後に更新された日時」なので、`src_customers.updated_at` をそのまま入れる。実行のたびに値が変わると、変更の検知にも使えなくなる'
hints:
  - '`DELETE FROM dw_customers` で全行を消してから、`INSERT INTO ... SELECT ... FROM src_customers` で入れ直します。`is_deleted` には `SELECT` の中で `false` を書きます。'
  - '2 つの文を `;` で区切って続けて書けます。`INSERT` の列リストに `is_deleted` を含めるのを忘れないでください。'
---

## 解説

### 考え方

全件洗い替え（フルリフレッシュ）は、取り込み先を一度空にして、取り込み元の全件を入れ直す方法です。差分を見分ける必要がないので、いちばん単純で間違えにくい方法です。何回実行しても、実行後の中身は `src_customers` と同じになります。

### 模範解答の説明

```sql
DELETE FROM dw_customers;

INSERT INTO dw_customers (customer_id, name, email, prefecture, is_deleted, updated_at)
SELECT customer_id, name, email, prefecture, false, updated_at
FROM src_customers
```

- 1 文目で `dw_customers` の全行を消し、2 文目で `src_customers` の全行を入れます。`is_deleted` は元の表にない列なので、`SELECT` の中で `false` を書きます。
- サンプルデータでは、`dw_customers` は 15 行、`src_customers` は 16 行です。基幹で削除された顧客（12 と 13）の行が消え、新しい顧客 3 人（16、17、18）が増えて、16 行になります。
- `updated_at` は「基幹側で最後に更新された日時」なので、実行時刻ではなく `src_customers` の値をそのまま入れます。

### 実務での使いどころと注意点

- 件数が少ないマスタ（数万行まで、などの目安）では、洗い替えが手軽で確実です。件数が多い表や、取り込み元に履歴がある表では、時間がかかりすぎるので、差分の取り込み（以降の問題）にします。
- 消してから入れるまでの間は、表が空の状態です。実務では 2 つの文を 1 つのトランザクションにまとめ、途中で失敗したら元に戻せるようにします。
- この方法では、削除された顧客の行も消えます。削除済みの顧客の行を残したいときは、第 8 問の方法を使います。

### よくある間違い

- **`ON CONFLICT` で更新だけして済ませる**: 取り込み元から消えた行が残ります。
- **新しい行だけを足す**: すでにある顧客の変更が反映されません。
- **`updated_at` に実行時刻を入れる**: 実行のたびに値が変わり、「いつ変更されたか」の情報が失われます。

### 方言メモ

`DELETE` と `INSERT ... SELECT` は MySQL でも同じです。全行を消すだけなら、`TRUNCATE TABLE dw_customers` のほうが速く、PostgreSQL と MySQL のどちらにもあります。ただし `TRUNCATE` は、MySQL では暗黙のコミットが走るため、途中で元に戻せません（PostgreSQL ではトランザクションの中で元に戻せます）。

