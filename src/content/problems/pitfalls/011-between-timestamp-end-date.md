---
title: 期間末日の更新が漏れる BETWEEN
course: pitfalls
order: 11
difficulty: medium
dataset: warehouse
ordered: true
tags: [BETWEEN, TIMESTAMP, 日付, GROUP BY, つまずき]
statement: |
  基幹システムから取り込んだ注文（`src_orders`）のうち、2025-09-01 から 2025-09-06 までの 6 日間（両端の日を含む）に更新された注文について、更新された日ごとの注文数と金額の合計を求めてください。実務では、週次レポートや差分連携で「この期間に更新されたもの」を取り出す場面で使います。

  更新日時は `updated_at`（時刻つきの `TIMESTAMP`）です。注文の状態（`status`）は問いません。

  - 出力する列は `update_date`（`updated_at` の日付部分）、`order_count`（注文数）、`total_amount`（`amount` の合計）の 3 列（この順）
  - 更新日の古い順に並べる
  - 注文数は `src_orders` の行数（1 注文 1 行）
  - 更新のない日は出力しなくてよい
answers:
  postgres: |
    SELECT
      updated_at::date AS update_date,
      COUNT(*) AS order_count,
      SUM(amount) AS total_amount
    FROM src_orders
    WHERE updated_at >= '2025-09-01'
      AND updated_at < '2025-09-07'
    GROUP BY updated_at::date
    ORDER BY update_date
wrongAnswers:
  - sql: |
      SELECT
        updated_at::date AS update_date,
        COUNT(*) AS order_count,
        SUM(amount) AS total_amount
      FROM src_orders
      WHERE updated_at BETWEEN '2025-09-01' AND '2025-09-06'
      GROUP BY updated_at::date
      ORDER BY update_date
    reason: "'2025-09-06' は 2025-09-06 00:00:00 として扱われるため、9 月 6 日の 0 時より後に更新された行がすべて漏れる。時刻つきの列では、終わりの日を含めるつもりの BETWEEN が最終日を落とす"
  - sql: |
      SELECT
        updated_at::date AS update_date,
        COUNT(*) AS order_count,
        SUM(amount) AS total_amount
      FROM src_orders
      WHERE updated_at >= '2025-09-01'
        AND updated_at < '2025-09-06'
      GROUP BY updated_at::date
      ORDER BY update_date
    reason: 終わりを「2025-09-06 より前」としているため、9 月 6 日の更新が丸ごと漏れる。末日を含めるには、翌日（2025-09-07）より前と書く
hints:
  - "`'2025-09-06'` のように日付だけを書くと、時刻つきの列とは `2025-09-06 00:00:00` として比べられます。"
  - 終わりの日を含めたいときは、終わりの日の翌日を「より前（`<`）」で指定します。
---

## 解説

### 考え方

時刻つきの列（`TIMESTAMP`）の範囲指定では、「終わりの日の 24 時まで」を条件にしたつもりで書くと、終わりの日の大半が漏れます。日付だけのリテラル `'2025-09-06'` は `2025-09-06 00:00:00` という 1 点の時刻として扱われるからです。

### 模範解答の説明

```sql
SELECT
  updated_at::date AS update_date,
  COUNT(*) AS order_count,
  SUM(amount) AS total_amount
FROM src_orders
WHERE updated_at >= '2025-09-01'
  AND updated_at < '2025-09-07'
GROUP BY updated_at::date
ORDER BY update_date
```

- 範囲は「開始日の 0 時以上、終わりの日の翌日の 0 時より前」という半開区間 `[開始, 終了の翌日)` で書きます。終わりの日の 23:59:59 までが入り、秒の端数（`23:59:59.5` など）も漏れません。
- `updated_at::date` で日付に直してから `GROUP BY` します。時刻のまま集計すると、同じ日の更新が別々の行になります。
- サンプルデータでは、模範解答は 5 行（9/1、9/2、9/3、9/4、9/6）です。`BETWEEN '2025-09-01' AND '2025-09-06'` だと 9/6 の行（1 件、9,800 円）が落ちて 4 行になります。

### なぜ間違った書き方でもエラーにならないのか

`BETWEEN a AND b` は `>= a AND <= b` の省略形です。`b` が日付だけなら 0 時として解釈されるだけで、構文としては正しいため、エラーも警告も出ません。期間の最終日の 0 時ちょうどに更新された行だけが入り、結果は一見もっともらしく見えます。

### よくある間違い

- **`BETWEEN '開始日' AND '終了日'`**: 時刻つきの列では終了日の 0 時までしか含まれません。
- **`< '終了日'`**: 終了日そのものが入りません。含めるなら翌日を指定します。
- **`BETWEEN ... AND '2025-09-06 23:59:59'`**: 秒より細かい時刻（ミリ秒など）が漏れます。列の精度に依存するので避けます。
- **`updated_at::date BETWEEN ...`**: 結果は正しくなりますが、列に関数を適用するため、`updated_at` のインデックスが使われにくくなります。

### 方言メモ

MySQL でも `DATETIME` の列に日付だけを比べると同じ問題が起きます。半開区間の書き方（`>= '2025-09-01' AND < '2025-09-07'`）はそのまま使えます。日付への変換は `DATE(updated_at)` と書きます。
