---
title: 注文の状態の変化を履歴に追記する
course: etl
order: 15
difficulty: medium
dataset: warehouse
ordered: true
tags: [履歴テーブル, 追記型, UPDATE FROM, INSERT SELECT, ETL]
statement: |
  注文の状態（`status`）は、`paid` → `shipped` のように変わっていきます。`dw_orders` を新しい状態で上書きするだけだと、「いつ何から何に変わったか」が残りません。実務では、変わった行だけを履歴テーブルに追記してから、`dw_orders` を更新します。

  `src_orders` と `dw_orders` を比べ、状態が変わった注文を履歴に残して `dw_orders` に反映してください。

  - 最初に、履歴テーブル `order_status_history` を作る。列は `order_id`（`INTEGER`）、`old_status`（`TEXT`）、`new_status`（`TEXT`）、`changed_at`（`TIMESTAMP`）の 4 列。すべて `NOT NULL`
  - 対象は、`order_id` が `dw_orders` と `src_orders` の両方にあり、`status` が違う注文。`src_orders` にだけある新しい注文（`dw_orders` にまだない注文）や、`status` が同じ注文は履歴に入れない
  - 履歴の各列は、`old_status` が `dw_orders` の今の `status`、`new_status` が `src_orders` の `status`、`changed_at` が `src_orders` の `updated_at`
  - 履歴を追記したあとで、状態が変わった注文の `dw_orders` の `status` と `updated_at` を、`src_orders` の値に更新する。それ以外の列と、ほかの行は変えない
answers:
  postgres: |
    CREATE TABLE order_status_history (
      order_id    INTEGER NOT NULL,
      old_status  TEXT NOT NULL,
      new_status  TEXT NOT NULL,
      changed_at  TIMESTAMP NOT NULL
    );
    INSERT INTO order_status_history (order_id, old_status, new_status, changed_at)
    SELECT d.order_id, d.status, s.status, s.updated_at
    FROM dw_orders AS d
    JOIN src_orders AS s ON s.order_id = d.order_id
    WHERE d.status <> s.status;
    UPDATE dw_orders AS d
    SET status = s.status, updated_at = s.updated_at
    FROM src_orders AS s
    WHERE s.order_id = d.order_id
      AND d.status <> s.status;
check: |
  SELECT
    h.order_id, h.old_status, h.new_status, h.changed_at,
    d.status AS dw_status, d.updated_at AS dw_updated_at
  FROM order_status_history AS h
  JOIN dw_orders AS d ON d.order_id = h.order_id
  ORDER BY h.order_id, h.changed_at
wrongAnswers:
  - sql: |
      CREATE TABLE order_status_history (
        order_id    INTEGER NOT NULL,
        old_status  TEXT NOT NULL,
        new_status  TEXT NOT NULL,
        changed_at  TIMESTAMP NOT NULL
      );
      UPDATE dw_orders AS d
      SET status = s.status, updated_at = s.updated_at
      FROM src_orders AS s
      WHERE s.order_id = d.order_id
        AND d.status <> s.status;
      INSERT INTO order_status_history (order_id, old_status, new_status, changed_at)
      SELECT d.order_id, d.status, s.status, s.updated_at
      FROM dw_orders AS d
      JOIN src_orders AS s ON s.order_id = d.order_id
      WHERE d.status <> s.status;
    reason: '`dw_orders` を先に更新してから履歴を作っているので、`dw_orders` の `status` はすでに新しい状態になっていて、`src_orders` と比べても「変わった行」が 1 行も見つからず、履歴が空のままになる。比べるための古い値が必要な処理は、履歴の追記を先にする'
  - sql: |
      CREATE TABLE order_status_history (
        order_id    INTEGER NOT NULL,
        old_status  TEXT NOT NULL,
        new_status  TEXT NOT NULL,
        changed_at  TIMESTAMP NOT NULL
      );
      INSERT INTO order_status_history (order_id, old_status, new_status, changed_at)
      SELECT d.order_id, d.status, s.status, s.updated_at
      FROM dw_orders AS d
      JOIN src_orders AS s ON s.order_id = d.order_id;
      UPDATE dw_orders AS d
      SET status = s.status, updated_at = s.updated_at
      FROM src_orders AS s
      WHERE s.order_id = d.order_id
        AND d.status <> s.status;
    reason: '状態が違うという条件（`d.status <> s.status`）を付けていないので、変わっていない注文も履歴に入ってしまう。履歴には変わった行だけを入れる'
  - sql: |
      CREATE TABLE order_status_history (
        order_id    INTEGER NOT NULL,
        old_status  TEXT NOT NULL,
        new_status  TEXT NOT NULL,
        changed_at  TIMESTAMP NOT NULL
      );
      INSERT INTO order_status_history (order_id, old_status, new_status, changed_at)
      SELECT d.order_id, d.status, s.status, d.updated_at
      FROM dw_orders AS d
      JOIN src_orders AS s ON s.order_id = d.order_id
      WHERE d.status <> s.status;
      UPDATE dw_orders AS d
      SET status = s.status, updated_at = s.updated_at
      FROM src_orders AS s
      WHERE s.order_id = d.order_id
        AND d.status <> s.status;
    reason: '`changed_at` に `dw_orders` の古い `updated_at` を使っている。履歴に残すのは変わった日時で、`src_orders` の `updated_at` を使う'
hints:
  - '履歴の追記は `INSERT INTO ... SELECT ... FROM dw_orders JOIN src_orders ON ... WHERE d.status <> s.status` です。`dw_orders` の `status` は、更新する前の古い値です。'
  - '`dw_orders` の更新は `UPDATE dw_orders AS d SET ... FROM src_orders AS s WHERE s.order_id = d.order_id AND d.status <> s.status` です。履歴を作るより前に実行すると、古い値が残りません。'
---

## 解説

### 考え方

現在の状態だけを持つテーブルは、上書きすると過去が消えます。「いつ変わったか」「何回変わったか」を分析するには、変化の 1 件 1 件を履歴として足していく（追記型の）テーブルが必要です。履歴は更新も削除もせず、足すだけにしておくと、あとから事実を確認できます。

### 模範解答の説明

```sql
INSERT INTO order_status_history (order_id, old_status, new_status, changed_at)
SELECT d.order_id, d.status, s.status, s.updated_at
FROM dw_orders AS d
JOIN src_orders AS s ON s.order_id = d.order_id
WHERE d.status <> s.status;

UPDATE dw_orders AS d
SET status = s.status, updated_at = s.updated_at
FROM src_orders AS s
WHERE s.order_id = d.order_id AND d.status <> s.status;
```

- `JOIN` なので、`dw_orders` にまだない新しい注文は対象になりません（新しい注文の履歴は別の仕組みで扱います）。
- `d.status <> s.status` で、変わった行だけに絞ります。`status` は `NOT NULL` なので、`<>` で比べられます（NULL がありうる列なら `IS DISTINCT FROM` を使います）。
- 履歴の追記を `UPDATE` より先にするのが肝心です。先に更新すると、古い状態が失われ、変わった行を見つけられなくなります。
- `dw_orders` を同じ条件で更新するので、もう一度この処理を流しても、2 回目は状態が同じになっていて何も追記されません（冪等です）。

サンプルデータでは、状態が変わった注文が 3 件あります（1102: `paid` → `shipped`、1116: `paid` → `shipped`、1117: `paid` → `cancelled`）。

### よくある間違い

- **更新してから履歴を作る**: 古い状態を取り出せなくなります。
- **変わっていない行も履歴に入れる**: 履歴が毎回全件増えます。

### 方言メモ

`UPDATE ... FROM` は MySQL にありません。MySQL では `UPDATE dw_orders AS d JOIN src_orders AS s ON ... SET d.status = s.status, ...` と書きます。
