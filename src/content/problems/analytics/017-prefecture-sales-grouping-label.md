---
title: 都道府県別の売上と合計の行
course: analytics
order: 17
difficulty: hard
dataset: ec
ordered: true
tags: [ROLLUP, GROUPING, GROUP BY, "NULL", COALESCE, CASE]
statement: |
  都道府県別の売上に、全体の合計の行を付けて出力してください。会員の都道府県は未登録（NULL）のことがあるため、「未登録の会員の行」と「合計の行」を見分けてラベルを付ける必要があります。

  - 売上は、キャンセルされていない注文（`status` が `'cancelled'` 以外）の注文明細について、`quantity * unit_price` を合計したもの。注文明細のない注文は売上に含まれない
  - 都道府県は、注文した会員の `users.prefecture`。NULL（未登録）の会員の売上は、`'未登録'` の 1 行にまとめる
  - 全体の合計の行を 1 行付ける。合計の行の `prefecture` は `'合計'`
  - 売上のない都道府県の行は出力しない
  - 出力する列は `prefecture`（都道府県名。未登録は `'未登録'`、合計の行は `'合計'`）、`sales`（売上）の 2 列（この順）
  - 並び順は、合計の行を最後にし、それ以外の行は `sales` の降順、同じ場合は `prefecture`（`'未登録'` という文字列として比べる）の昇順
answers:
  postgres: |
    SELECT
      CASE
        WHEN GROUPING(u.prefecture) = 1 THEN '合計'
        ELSE COALESCE(u.prefecture, '未登録')
      END AS prefecture,
      SUM(oi.quantity * oi.unit_price) AS sales
    FROM orders AS o
    JOIN order_items AS oi ON oi.order_id = o.id
    JOIN users AS u ON u.id = o.user_id
    WHERE o.status <> 'cancelled'
    GROUP BY ROLLUP (u.prefecture)
    ORDER BY
      GROUPING(u.prefecture),
      sales DESC,
      COALESCE(u.prefecture, '未登録')
wrongAnswers:
  - sql: |
      SELECT
        COALESCE(u.prefecture, '合計') AS prefecture,
        SUM(oi.quantity * oi.unit_price) AS sales
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      JOIN users AS u ON u.id = o.user_id
      WHERE o.status <> 'cancelled'
      GROUP BY ROLLUP (u.prefecture)
      ORDER BY
        GROUPING(u.prefecture),
        sales DESC,
        COALESCE(u.prefecture, '合計')
    reason: '`COALESCE(prefecture, ''合計'')` では、未登録の会員の行（元から NULL）まで「合計」になってしまう。ROLLUP の合計の行も都道府県が NULL なので、見た目では区別できない。`GROUPING()` で「集計でまとめた NULL か」を判定する'
  - sql: |
      SELECT
        CASE WHEN u.prefecture IS NULL THEN '未登録' ELSE u.prefecture END AS prefecture,
        SUM(oi.quantity * oi.unit_price) AS sales
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      JOIN users AS u ON u.id = o.user_id
      WHERE o.status <> 'cancelled'
      GROUP BY ROLLUP (u.prefecture)
      ORDER BY
        GROUPING(u.prefecture),
        sales DESC,
        COALESCE(u.prefecture, '未登録')
    reason: '`prefecture IS NULL` だけで判定しているので、合計の行にも「未登録」が付き、「未登録」の行が 2 つになる。元から NULL の行と、`ROLLUP` が作った NULL の行は、`GROUPING()` でしか見分けられない'
  - sql: |
      SELECT
        CASE
          WHEN GROUPING(u.prefecture) = 1 THEN '合計'
          ELSE COALESCE(u.prefecture, '未登録')
        END AS prefecture,
        SUM(oi.quantity * oi.unit_price) AS sales
      FROM orders AS o
      JOIN order_items AS oi ON oi.order_id = o.id
      JOIN users AS u ON u.id = o.user_id
      WHERE o.status <> 'cancelled'
      GROUP BY ROLLUP (u.prefecture)
      ORDER BY
        sales DESC,
        COALESCE(u.prefecture, '未登録')
    reason: '合計の行を最後にする指定がない。合計は常に全体で最大の値なので、売上の降順だと先頭に来てしまう。`ORDER BY GROUPING(u.prefecture)` を先頭に置いて、合計の行を最後にする'
hints:
  - '`GROUP BY ROLLUP (u.prefecture)` で都道府県別の行と合計の行が出ます。どちらも NULL がある列なので、`GROUPING(u.prefecture)`（合計の行なら 1、そうでなければ 0）で見分けます。'
  - 'ラベルは `CASE WHEN GROUPING(u.prefecture) = 1 THEN ''合計'' ELSE COALESCE(u.prefecture, ''未登録'') END` のように、先に合計の行かどうかを判定します。並び順にも `GROUPING(u.prefecture)` を使えます。'
---

## 解説

`ROLLUP` で作った小計・総計の行は、まとめた列が NULL になります。ところが、元のデータにも NULL があるとき（ここでは都道府県が未登録の会員）、その NULL と見分けがつきません。この問題の学びどころは、`GROUPING()` 関数で「集計でまとめたことによる NULL」と「元から NULL」を区別することです。

### 考え方

1. キャンセル以外の注文の明細を、会員の都道府県ごとに合計する
2. `GROUP BY ROLLUP (u.prefecture)` で、都道府県別の行に全体の合計の行を足す
3. `GROUPING(u.prefecture)` が 1 の行は合計の行。0 で `prefecture` が NULL の行は、未登録の会員の行
4. 並び順でも `GROUPING()` を使い、合計の行を最後にする

### 模範解答の説明

```sql
SELECT
  CASE
    WHEN GROUPING(u.prefecture) = 1 THEN '合計'
    ELSE COALESCE(u.prefecture, '未登録')
  END AS prefecture,
  SUM(oi.quantity * oi.unit_price) AS sales
FROM orders AS o
JOIN order_items AS oi ON oi.order_id = o.id
JOIN users AS u ON u.id = o.user_id
WHERE o.status <> 'cancelled'
GROUP BY ROLLUP (u.prefecture)
ORDER BY
  GROUPING(u.prefecture),
  sales DESC,
  COALESCE(u.prefecture, '未登録')
```

- `GROUPING(u.prefecture)` は、その行で `prefecture` が集計によってまとめられていれば 1、そうでなければ 0 を返します。
- ラベルは、先に `GROUPING()` で合計の行かどうかを判定し、そうでなければ `COALESCE` で NULL を `'未登録'` にします。この順序が大事です。
- `ORDER BY GROUPING(u.prefecture)` を先頭に置くので、合計の行は最後に並びます。そのあとは売上の降順、同じ売上なら都道府県名の昇順です。

サンプルデータでは 10 行になります。東京都 212,160、神奈川県 183,560 と続き、未登録の会員の行（12,540）も、売上の順の位置に入ります。最後が合計 633,120 の行です。

### よくある間違い

- **`COALESCE(prefecture, '合計')` で済ませる**: 未登録の会員の行まで「合計」になります。
- **`IS NULL` だけで判定する**: 合計の行と未登録の行を区別できません。
- **合計の行の位置を指定しない**: 売上の降順だと、合計が先頭に来ます。

### 方言メモ

MySQL では `GROUP BY u.prefecture WITH ROLLUP` と書きます。`GROUPING()` 関数を使って、合計の行を見分ける考え方は同じです。`ROLLUP (u.prefecture)` のように括弧で書く PostgreSQL の書き方は、MySQL では使いません。
