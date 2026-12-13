---
title: 獲得経路ごとの購入率
course: logs
order: 4
difficulty: medium
dataset: events
ordered: true
tags: [LEFT JOIN, COUNT DISTINCT, ROUND]
statement: |
  会員 `app_users` を獲得経路（`channel`）ごとにまとめ、会員数と、購入したことのある会員の数、購入率を求めてください。

  - 購入したことのある会員は、`events` に `event_name` が `'purchase'` のイベントが 1 件以上ある会員。何回購入しても 1 人と数える
  - 期間中に 1 件もイベントがない会員も、会員数（購入率の分母）に含める
  - 購入率は「購入したことのある会員数 ÷ 会員数」を百分率（%）にして、小数第 1 位まで（四捨五入）
  - 出力する列は `channel`、`user_count`（会員数）、`purchaser_count`（購入したことのある会員数）、`purchase_rate`（購入率）の 4 列（この順）
  - 並び順は `channel` の昇順
  - どの会員も 1 つの `channel` を持つ。購入した会員が 0 人の経路も、購入数 0・購入率 0.0 で出力する
answers:
  postgres: |
    SELECT
      u.channel,
      COUNT(DISTINCT u.user_id) AS user_count,
      COUNT(DISTINCT e.user_id) AS purchaser_count,
      ROUND(COUNT(DISTINCT e.user_id) * 100.0 / COUNT(DISTINCT u.user_id), 1) AS purchase_rate
    FROM app_users AS u
    LEFT JOIN events AS e
      ON e.user_id = u.user_id
     AND e.event_name = 'purchase'
    GROUP BY u.channel
    ORDER BY u.channel
wrongAnswers:
  - sql: |
      SELECT
        u.channel,
        COUNT(DISTINCT u.user_id) AS user_count,
        COUNT(DISTINCT CASE WHEN e.event_name = 'purchase' THEN e.user_id END) AS purchaser_count,
        ROUND(
          COUNT(DISTINCT CASE WHEN e.event_name = 'purchase' THEN e.user_id END) * 100.0
            / COUNT(DISTINCT u.user_id),
          1
        ) AS purchase_rate
      FROM app_users AS u
      JOIN events AS e ON e.user_id = u.user_id
      GROUP BY u.channel
      ORDER BY u.channel
    reason: '`app_users` と `events` を `INNER JOIN` しているため、イベントが 1 件もない会員が消え、会員数（分母）が実際より少なくなる。購入率が実際より高く出る'
  - sql: |
      SELECT
        u.channel,
        COUNT(DISTINCT u.user_id) AS user_count,
        COUNT(DISTINCT e.user_id) AS purchaser_count,
        ROUND(COUNT(DISTINCT e.user_id) * 100.0 / COUNT(DISTINCT u.user_id), 1) AS purchase_rate
      FROM app_users AS u
      LEFT JOIN events AS e ON e.user_id = u.user_id
      WHERE e.event_name = 'purchase'
      GROUP BY u.channel
      ORDER BY u.channel
    reason: '`LEFT JOIN` した後の `WHERE` で購入だけに絞っているため、購入していない会員が会員数から消え、購入率が常に 100% になる。購入での絞り込みは、`ON` に書く'
  - sql: |
      SELECT
        u.channel,
        COUNT(DISTINCT u.user_id) AS user_count,
        COUNT(e.event_id) AS purchaser_count,
        ROUND(COUNT(e.event_id) * 100.0 / COUNT(DISTINCT u.user_id), 1) AS purchase_rate
      FROM app_users AS u
      LEFT JOIN events AS e
        ON e.user_id = u.user_id
       AND e.event_name = 'purchase'
      GROUP BY u.channel
      ORDER BY u.channel
    reason: '購入したイベントの件数（購入回数）を数えている。同じ会員が複数回購入していると、人数より大きくなる。人数は `COUNT(DISTINCT e.user_id)` で数える'
hints:
  - '会員をすべて残すため、`app_users` を左側にして `events` に `LEFT JOIN` します。購入だけに絞る条件は、`WHERE` ではなく `ON` に書きます。'
  - '購入した会員が 0 人の経路でも行が残るよう、`COUNT(DISTINCT e.user_id)` は NULL を数えないことを利用します。割り算は `* 100.0` で小数にします。'
---

## 解説

### 考え方

獲得経路（検索・広告・友だち紹介）ごとに、「登録した会員のうち、何割が購入までたどり着いたか」を見る問題です。分母は登録した会員全員で、一度もアプリを開かなかった会員も含みます。そのため、会員を軸にして、購入のイベントを `LEFT JOIN` で結びます。

### 模範解答の説明

```sql
SELECT
  u.channel,
  COUNT(DISTINCT u.user_id) AS user_count,
  COUNT(DISTINCT e.user_id) AS purchaser_count,
  ROUND(COUNT(DISTINCT e.user_id) * 100.0 / COUNT(DISTINCT u.user_id), 1) AS purchase_rate
FROM app_users AS u
LEFT JOIN events AS e
  ON e.user_id = u.user_id
 AND e.event_name = 'purchase'
GROUP BY u.channel
ORDER BY u.channel
```

- `LEFT JOIN` の `ON` に `e.event_name = 'purchase'` を入れるのがポイントです。購入のイベントだけが結合され、購入のない会員は `e` の列が NULL の 1 行として残ります。
- `COUNT(DISTINCT e.user_id)` は NULL を数えないので、購入のない会員は購入者に入りません。複数回購入した会員も 1 人です。
- 結合で行が増える（購入が複数回ある会員は複数行になる）ため、会員数も `COUNT(DISTINCT u.user_id)` で数えます。`COUNT(*)` では行数になってしまいます。
- `* 100.0` で小数にしてから割ります。整数どうしで割ると、小数点以下が切り捨てられます。

サンプルデータでは、広告（`ad`）が 6 人中 3 人で 50.0%、検索（`organic`）が 9 人中 3 人で 33.3%、友だち紹介（`referral`）が 6 人中 3 人で 50.0% です。

### よくある間違い

- **`INNER JOIN` にする**: イベントのない会員が分母から消えます。
- **購入の条件を `WHERE` に書く**: `LEFT JOIN` で残したはずの会員が `WHERE` で消え、購入率が 100% になります。外部結合の条件は `ON` に書きます。
- **購入のイベント数を人数として数える**: 複数回購入した会員が重複します。

実務では、獲得経路ごとの購入率を見て、広告費をかける経路を見直します。会員数が少ない経路の購入率は、1 人の違いで大きく変わるので、人数とあわせて見ます。

### 方言メモ

`LEFT JOIN` の `ON` に条件を書く方法、`COUNT(DISTINCT ...)`、`ROUND(x, 1)` は MySQL でも同じように使えます。
