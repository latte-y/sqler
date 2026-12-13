---
title: SCD Type 2 で履歴を残す
course: etl
order: 9
difficulty: hard
dataset: warehouse
ordered: true
tags: [SCD Type 2, IS DISTINCT FROM, NOT EXISTS, UPDATE FROM, ETL]
statement: |
  顧客の氏名・都道府県の変更履歴 `dw_customer_history`（SCD Type 2）を、今日の顧客マスタ `src_customers` に合わせて更新してください。今日の日付は `2025-10-01` として扱います。

  - 現在行（`is_current` が `true` の行）と `src_customers` を `customer_id` で比べる。`name` か `prefecture` が違う顧客は、現在行を閉じる（`valid_to` を `'2025-10-01'`、`is_current` を `false` にする）。そのうえで、新しい行を追加する（`valid_from` は `'2025-10-01'`、`valid_to` は NULL、`is_current` は `true`、`name` と `prefecture` は `src_customers` の値）
  - 現在行がまだない顧客（`src_customers` にだけいる新しい顧客）は、新しい行を追加する（内容は上と同じ）
  - `name` と `prefecture` が同じ顧客（`email` や `updated_at` だけが違っていてもよい）と、`src_customers` にいない顧客は、何もしない
  - `prefecture` は NULL のことがある。NULL から値に変わった場合、値から NULL に変わった場合も「変更」として扱い、NULL どうしは「同じ」として扱う
answers:
  postgres: |
    UPDATE dw_customer_history AS h
    SET valid_to = DATE '2025-10-01', is_current = false
    FROM src_customers AS s
    WHERE h.customer_id = s.customer_id
      AND h.is_current
      AND (h.name IS DISTINCT FROM s.name OR h.prefecture IS DISTINCT FROM s.prefecture);

    INSERT INTO dw_customer_history (customer_id, name, prefecture, valid_from, valid_to, is_current)
    SELECT s.customer_id, s.name, s.prefecture, DATE '2025-10-01', NULL, true
    FROM src_customers AS s
    WHERE NOT EXISTS (
      SELECT 1
      FROM dw_customer_history AS h
      WHERE h.customer_id = s.customer_id
        AND h.is_current
    )
check: |
  SELECT customer_id, name, prefecture, valid_from, valid_to, is_current
  FROM dw_customer_history
  ORDER BY customer_id, valid_from
wrongAnswers:
  - sql: |
      UPDATE dw_customer_history AS h
      SET valid_to = DATE '2025-10-01', is_current = false
      FROM src_customers AS s
      WHERE h.customer_id = s.customer_id
        AND h.is_current
        AND (h.name <> s.name OR h.prefecture <> s.prefecture);

      INSERT INTO dw_customer_history (customer_id, name, prefecture, valid_from, valid_to, is_current)
      SELECT s.customer_id, s.name, s.prefecture, DATE '2025-10-01', NULL, true
      FROM src_customers AS s
      WHERE NOT EXISTS (
        SELECT 1
        FROM dw_customer_history AS h
        WHERE h.customer_id = s.customer_id
          AND h.is_current
      )
    reason: '比較に `<>` を使っているので、どちらかが NULL のとき結果が NULL（真にならない）になり、NULL から値、値から NULL に変わった顧客の変更を見逃す。NULL を含めて比べるには `IS DISTINCT FROM` を使う'
  - sql: |
      UPDATE dw_customer_history AS h
      SET valid_to = DATE '2025-10-01', is_current = false
      FROM src_customers AS s
      WHERE h.customer_id = s.customer_id
        AND h.is_current
        AND (h.name IS DISTINCT FROM s.name OR h.prefecture IS DISTINCT FROM s.prefecture)
    reason: '現在行を閉じただけで、新しい行を追加していない。変更のあった顧客は、現在有効な行が 1 行もなくなってしまう。新しい顧客の行も入らない'
  - sql: |
      UPDATE dw_customer_history AS h
      SET valid_to = DATE '2025-10-01', is_current = false
      FROM src_customers AS s
      WHERE h.customer_id = s.customer_id
        AND h.is_current
        AND (
          h.name IS DISTINCT FROM s.name
          OR h.prefecture IS DISTINCT FROM s.prefecture
          OR s.email IS DISTINCT FROM (SELECT c.email FROM dw_customers AS c WHERE c.customer_id = s.customer_id)
        );

      INSERT INTO dw_customer_history (customer_id, name, prefecture, valid_from, valid_to, is_current)
      SELECT s.customer_id, s.name, s.prefecture, DATE '2025-10-01', NULL, true
      FROM src_customers AS s
      WHERE NOT EXISTS (
        SELECT 1
        FROM dw_customer_history AS h
        WHERE h.customer_id = s.customer_id
          AND h.is_current
      )
    reason: 'メールアドレスの変更でも履歴を切っている。この履歴は氏名と都道府県の変更だけを追う約束で、履歴に持たない列の変更で行を増やすと、中身が同じ行が並んでしまう'
hints:
  - '2 つの文に分けます。先に `UPDATE ... FROM src_customers` で、変わった顧客の現在行を閉じます。次に `INSERT ... SELECT ... WHERE NOT EXISTS (現在行がある)` で、現在行がない顧客に新しい行を足します。'
  - 'NULL を含めて「違う」を判定するのは `a IS DISTINCT FROM b` です。`a <> b` は、どちらかが NULL だと NULL になり、条件に当てはまりません。'
---

## 解説

### 考え方

SCD Type 2（ゆっくり変わるディメンション）は、属性が変わったとき、古い行を上書きせずに「有効期間を閉じて、新しい行を足す」履歴の持ち方です。これで「2025 年 6 月時点の顧客の都道府県」のような、過去の時点の状態を再現できます。更新は 2 つの手順です。変わった顧客の現在行を閉じ、現在行がない顧客に新しい行を足します。

### 模範解答の説明

```sql
UPDATE dw_customer_history AS h
SET valid_to = DATE '2025-10-01', is_current = false
FROM src_customers AS s
WHERE h.customer_id = s.customer_id
  AND h.is_current
  AND (h.name IS DISTINCT FROM s.name OR h.prefecture IS DISTINCT FROM s.prefecture);

INSERT INTO dw_customer_history (customer_id, name, prefecture, valid_from, valid_to, is_current)
SELECT s.customer_id, s.name, s.prefecture, DATE '2025-10-01', NULL, true
FROM src_customers AS s
WHERE NOT EXISTS (
  SELECT 1 FROM dw_customer_history AS h
  WHERE h.customer_id = s.customer_id AND h.is_current
)
```

- 1 文目は、現在行の `name` か `prefecture` が `src_customers` と違う顧客の現在行を閉じます。サンプルデータでは、顧客 2（氏名）、3（都道府県が変わる）、9（都道府県が NULL になる）、11（都道府県が NULL から茨城県になる）の 4 人です。
- 2 文目は、現在行がない顧客に、新しい行を足します。1 文目で現在行を閉じた 4 人と、新しい顧客 3 人（16、17、18）が対象です。変わっていない顧客には現在行があるので、足されません。
- `valid_to` は「有効だった最後の日の翌日」なので、新しい行の `valid_from` と同じ `2025-10-01` を入れます。
- 履歴は 18 行から 25 行になります（現在行を閉じた 4 行はそのまま残り、新しい行が 7 行増えます）。メールアドレスだけが変わった顧客 4 は、履歴に持たない列の変更なので、何もしません。

### 実務での使いどころと注意点

- NULL を含む列を比べるときは、`IS DISTINCT FROM` を使います。`<>` は、どちらかが NULL だと結果が NULL になり、条件に当てはまりません。サンプルデータで `<>` を使うと、検出できるのは顧客 2 と 3 だけで、顧客 9 と 11 の変更（NULL との行き来）を見逃します。
- 2 文目を「現在行がない顧客」という条件にすることで、同じ日にもう一度実行しても、行が重複しません（冪等です）。
- 1 文目の `UPDATE` と 2 文目の `INSERT` は、同じトランザクションで行います。途中で失敗して現在行のない状態が残ると、履歴が壊れます。

### よくある間違い

- **`<>` で比べる**: NULL との行き来の変更を見逃します。
- **現在行を閉じるだけで、新しい行を足さない**: 変わった顧客の現在行が、なくなります。
- **履歴に持たない列（メール）の変更でも行を切る**: 中身が同じ行が並びます。

### 方言メモ

`IS DISTINCT FROM` は、MySQL では `NOT (a <=> b)` と書きます（`<=>` は NULL どうしも等しいとみなす比較）。`UPDATE ... FROM` は MySQL にないので、`UPDATE dw_customer_history AS h JOIN src_customers AS s ON ... SET ...` の形で書きます。

