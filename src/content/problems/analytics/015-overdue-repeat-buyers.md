---
title: いつもの購入間隔を過ぎた会員
course: analytics
order: 15
difficulty: hard
dataset: ec
ordered: true
tags: [日付, CTE, AVG, GROUP BY, HAVING]
statement: |
  購入間隔が空いている会員に声をかけるため、「その会員のいつもの購入間隔を、すでに過ぎているのに買っていない会員」を抽出してください。たとえば 1 か月に 1 回買う会員が 2 か月買っていなければ、リマインドを送る候補になります。

  - 基準日は `2025-09-30`。基準日より後の注文は無いものとして扱う（`ordered_at` が基準日以前の注文だけを使う）
  - 対象はキャンセルされていない注文（`orders.status` が `'cancelled'` 以外）で、2 回以上購入した会員だけ。購入が 1 回だけの会員は、間隔が決まらないので出力しない
  - 平均購入間隔（日）は、`(最後の購入日 − 最初の購入日)` を `(注文の回数 − 1)` で割った値。同じ日に複数の注文があっても、それぞれ 1 回と数える
  - 経過日数 `days_since` は、基準日 − 最後の購入日（日数）。`days_since` が平均購入間隔より大きい会員が対象（等しい場合は含めない。比較は丸める前の平均購入間隔で行う）
  - 出力する列は `id`（会員ID）、`name`（氏名）、`order_count`（注文の回数）、`avg_interval_days`（平均購入間隔。小数第 2 位を四捨五入して小数第 1 位まで）、`last_ordered_at`（最後の購入日）、`days_since`（経過日数）、`overdue_days`（`days_since` から平均購入間隔を引いた日数。小数第 2 位を四捨五入して小数第 1 位まで）の 7 列（この順）
  - 並び順は（出力する、丸めた後の）`overdue_days` の降順、同じ場合は `id` の昇順
answers:
  postgres: |
    WITH stats AS (
      SELECT
        user_id,
        COUNT(*) AS order_count,
        MIN(ordered_at) AS first_ordered_at,
        MAX(ordered_at) AS last_ordered_at
      FROM orders
      WHERE status <> 'cancelled'
        AND ordered_at <= DATE '2025-09-30'
      GROUP BY user_id
      HAVING COUNT(*) >= 2
    ),
    intervals AS (
      SELECT
        user_id,
        order_count,
        last_ordered_at,
        (last_ordered_at - first_ordered_at) * 1.0 / (order_count - 1) AS avg_interval,
        DATE '2025-09-30' - last_ordered_at AS days_since
      FROM stats
    )
    SELECT
      u.id,
      u.name,
      v.order_count,
      ROUND(v.avg_interval, 1) AS avg_interval_days,
      v.last_ordered_at,
      v.days_since,
      ROUND(v.days_since - v.avg_interval, 1) AS overdue_days
    FROM intervals AS v
    JOIN users AS u ON u.id = v.user_id
    WHERE v.days_since > v.avg_interval
    ORDER BY overdue_days DESC, u.id
wrongAnswers:
  - sql: |
      WITH stats AS (
        SELECT
          user_id,
          COUNT(*) AS order_count,
          MIN(ordered_at) AS first_ordered_at,
          MAX(ordered_at) AS last_ordered_at
        FROM orders
        WHERE ordered_at <= DATE '2025-09-30'
        GROUP BY user_id
        HAVING COUNT(*) >= 2
      ),
      intervals AS (
        SELECT
          user_id,
          order_count,
          last_ordered_at,
          (last_ordered_at - first_ordered_at) * 1.0 / (order_count - 1) AS avg_interval,
          DATE '2025-09-30' - last_ordered_at AS days_since
        FROM stats
      )
      SELECT
        u.id,
        u.name,
        v.order_count,
        ROUND(v.avg_interval, 1) AS avg_interval_days,
        v.last_ordered_at,
        v.days_since,
        ROUND(v.days_since - v.avg_interval, 1) AS overdue_days
      FROM intervals AS v
      JOIN users AS u ON u.id = v.user_id
      WHERE v.days_since > v.avg_interval
      ORDER BY overdue_days DESC, u.id
    reason: キャンセルされた注文も購入として数えている。回数や最後の購入日が実際と変わり、間隔の計算がずれる
  - sql: |
      WITH stats AS (
        SELECT
          user_id,
          COUNT(*) AS order_count,
          MIN(ordered_at) AS first_ordered_at,
          MAX(ordered_at) AS last_ordered_at
        FROM orders
        WHERE status <> 'cancelled'
          AND ordered_at <= DATE '2025-09-30'
        GROUP BY user_id
        HAVING COUNT(*) >= 2
      ),
      intervals AS (
        SELECT
          user_id,
          order_count,
          last_ordered_at,
          (last_ordered_at - first_ordered_at) * 1.0 / order_count AS avg_interval,
          DATE '2025-09-30' - last_ordered_at AS days_since
        FROM stats
      )
      SELECT
        u.id,
        u.name,
        v.order_count,
        ROUND(v.avg_interval, 1) AS avg_interval_days,
        v.last_ordered_at,
        v.days_since,
        ROUND(v.days_since - v.avg_interval, 1) AS overdue_days
      FROM intervals AS v
      JOIN users AS u ON u.id = v.user_id
      WHERE v.days_since > v.avg_interval
      ORDER BY overdue_days DESC, u.id
    reason: 期間を注文の回数で割っている。n 回の購入には間隔が n − 1 個しかないので、`order_count - 1` で割る。このままだと間隔が短く出て、対象の会員が増える
  - sql: |
      WITH stats AS (
        SELECT
          user_id,
          COUNT(*) AS order_count,
          MIN(ordered_at) AS first_ordered_at,
          MAX(ordered_at) AS last_ordered_at
        FROM orders
        WHERE status <> 'cancelled'
        GROUP BY user_id
        HAVING COUNT(*) >= 2
      ),
      intervals AS (
        SELECT
          user_id,
          order_count,
          last_ordered_at,
          (last_ordered_at - first_ordered_at) * 1.0 / (order_count - 1) AS avg_interval,
          DATE '2025-09-30' - last_ordered_at AS days_since
        FROM stats
      )
      SELECT
        u.id,
        u.name,
        v.order_count,
        ROUND(v.avg_interval, 1) AS avg_interval_days,
        v.last_ordered_at,
        v.days_since,
        ROUND(v.days_since - v.avg_interval, 1) AS overdue_days
      FROM intervals AS v
      JOIN users AS u ON u.id = v.user_id
      WHERE v.days_since > v.avg_interval
      ORDER BY overdue_days DESC, u.id
    reason: 基準日より後の注文を除いていない。基準日の時点で分かっている注文だけで判定するべきで、後の日付の注文が混ざると最後の購入日や回数が変わる
hints:
  - まず会員ごとに、注文の回数・最初の購入日・最後の購入日を求め、`HAVING COUNT(*) >= 2` で 2 回以上の会員に絞ります。
  - 平均購入間隔は `(最後 − 最初) * 1.0 / (回数 - 1)` です。日付どうしの引き算は日数（整数）になるので、`1.0` を掛けて小数にします。
---

## 解説

実務では、会員ごとの「いつもの買い方」を基準にして、リマインドメールの対象者を選びます。全員に同じ「60 日たったら送る」という固定のルールを使うと、毎週買う人には遅すぎ、半年に 1 回買う人には早すぎます。会員ごとの購入間隔と比べれば、その人にとって「いつもより遅い」会員だけに送れます。

### 考え方

1. 会員ごとに、購入の回数と最初・最後の購入日を求める（2 回以上の会員だけ）
2. 平均の購入間隔 = (最後 − 最初) ÷ (回数 − 1)。間隔の数は、回数より 1 少ない
3. 基準日までの経過日数が平均の購入間隔を超えている会員を取り出す

### 模範解答の説明

```sql
WITH stats AS (
  SELECT
    user_id,
    COUNT(*) AS order_count,
    MIN(ordered_at) AS first_ordered_at,
    MAX(ordered_at) AS last_ordered_at
  FROM orders
  WHERE status <> 'cancelled'
    AND ordered_at <= DATE '2025-09-30'
  GROUP BY user_id
  HAVING COUNT(*) >= 2
),
intervals AS (
  SELECT
    user_id,
    order_count,
    last_ordered_at,
    (last_ordered_at - first_ordered_at) * 1.0 / (order_count - 1) AS avg_interval,
    DATE '2025-09-30' - last_ordered_at AS days_since
  FROM stats
)
SELECT
  u.id,
  u.name,
  v.order_count,
  ROUND(v.avg_interval, 1) AS avg_interval_days,
  v.last_ordered_at,
  v.days_since,
  ROUND(v.days_since - v.avg_interval, 1) AS overdue_days
FROM intervals AS v
JOIN users AS u ON u.id = v.user_id
WHERE v.days_since > v.avg_interval
ORDER BY overdue_days DESC, u.id
```

- `stats` で、キャンセルと基準日より後の注文を除いて会員ごとに集計し、`HAVING` で 2 回以上の会員に絞ります。
- `avg_interval` は、期間（日数）を間隔の数で割った平均です。整数どうしの割り算にならないよう `* 1.0` を付けます。
- 「次に買うはずだった日」は、最後の購入日 + 平均間隔です。基準日がそれを過ぎていることは、`days_since > avg_interval` と同じです。

サンプルデータでは 2 人が該当します。田中 美咲さん（会員ID 4）は平均間隔 37.0 日に対し、最後の購入から 217 日たっていて、180.0 日の超過です。山田 真由美さん（会員ID 12）は平均 24.0 日に対し 77 日で、53.0 日の超過です。ほかの会員は、最近購入しているか、間隔の範囲内です。

### よくある間違い

- **回数で割る**: 回数が n のとき、間隔は n − 1 個です。
- **キャンセルを含める**: 購入していない注文が回数や日付に入ります。
- **基準日より後の注文を含める**: 基準日の時点で分かる情報だけで判定します。

### 方言メモ

日付の引き算は PostgreSQL の書き方です。MySQL では `DATEDIFF(last_ordered_at, first_ordered_at)` のように日数の差を求めます。`DATE '2025-09-30'` のリテラルは MySQL でも書けます。
