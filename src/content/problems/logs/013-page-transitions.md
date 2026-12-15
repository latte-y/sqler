---
title: ページの遷移
course: logs
order: 13
difficulty: hard
dataset: events
ordered: true
tags: [LEAD, ウィンドウ関数, CTE, GROUP BY]
statement: |
  あるページを見た次に、会員がどのページを見ることが多いかを求めてください。ページの遷移（どこからどこへ移動するか）の上位を見ると、導線の改善や、おすすめを置く場所の検討に使えます。

  - 使うテーブル: `events`
  - 対象は `event_name = 'page_view'` のイベントだけ。同じ会員の `page_view` を `event_time` の昇順に並べたとき（同じ会員で `event_time` が同じ `page_view` はない）、あるページ（`from_page`）の次の `page_view` のページを `to_page` とする
  - 次の `page_view` が 30 分未満（30 分ちょうどは含めない）の間隔で行われたものだけを遷移として数える。次の `page_view` が無い場合や、間隔が 30 分以上の場合は数えない
  - 同じページへの遷移（`from_page` と `to_page` が同じ。再読み込みなど）も、ほかの遷移と同じように数える
  - 出力する列は `from_page`、`to_page`、`transitions`（その遷移の回数）の 3 列（この順）
  - 並び順は `transitions` の降順、同じ場合は `from_page`、`to_page` の昇順
  - 上位 10 件だけを出力する
answers:
  postgres: |
    WITH views AS (
      SELECT
        event_time,
        page_path AS from_page,
        LEAD(page_path) OVER (PARTITION BY user_id ORDER BY event_time) AS to_page,
        LEAD(event_time) OVER (PARTITION BY user_id ORDER BY event_time) AS next_time
      FROM events
      WHERE event_name = 'page_view'
    )
    SELECT from_page, to_page, COUNT(*) AS transitions
    FROM views
    WHERE next_time - event_time < INTERVAL '30 minutes'
    GROUP BY from_page, to_page
    ORDER BY transitions DESC, from_page, to_page
    LIMIT 10
wrongAnswers:
  - sql: |
      WITH views AS (
        SELECT
          event_time,
          page_path AS from_page,
          LEAD(page_path) OVER (ORDER BY user_id, event_time) AS to_page,
          LEAD(event_time) OVER (ORDER BY user_id, event_time) AS next_time
        FROM events
        WHERE event_name = 'page_view'
      )
      SELECT from_page, to_page, COUNT(*) AS transitions
      FROM views
      WHERE next_time - event_time < INTERVAL '30 minutes'
      GROUP BY from_page, to_page
      ORDER BY transitions DESC, from_page, to_page
      LIMIT 10
    reason: '`PARTITION BY user_id` が無いので、会員の最後のページの「次」が、次の会員の最初のページになる。会員をまたいだ遷移が混ざる。時間が離れていれば 30 分の条件で落ちるが、離れていない場合は数えてしまう'
  - sql: |
      WITH views AS (
        SELECT
          page_path AS from_page,
          LEAD(page_path) OVER (PARTITION BY user_id ORDER BY event_time) AS to_page
        FROM events
        WHERE event_name = 'page_view'
      )
      SELECT from_page, to_page, COUNT(*) AS transitions
      FROM views
      WHERE to_page IS NOT NULL
      GROUP BY from_page, to_page
      ORDER BY transitions DESC, from_page, to_page
      LIMIT 10
    reason: 次のページまでの間隔を見ていない。何時間も何日も空いた次のページまで「遷移」として数えてしまうが、それは別の利用になる。`LEAD(event_time)` で間隔を求め、30 分未満に絞る
  - sql: |
      WITH views AS (
        SELECT
          event_time,
          event_name,
          page_path AS from_page,
          LEAD(page_path) OVER (PARTITION BY user_id ORDER BY event_time) AS to_page,
          LEAD(event_time) OVER (PARTITION BY user_id ORDER BY event_time) AS next_time
        FROM events
      )
      SELECT from_page, to_page, COUNT(*) AS transitions
      FROM views
      WHERE event_name = 'page_view'
        AND to_page IS NOT NULL
        AND next_time - event_time < INTERVAL '30 minutes'
      GROUP BY from_page, to_page
      ORDER BY transitions DESC, from_page, to_page
      LIMIT 10
    reason: '`WHERE event_name = ''page_view''` で絞る前に `LEAD` を計算しているので、「次」が `page_view` とは限らない。間に `add_to_cart` などが挟まると `to_page` が NULL になり、そのページの遷移が数えられない。先に `page_view` だけに絞ってから `LEAD` を使う'
hints:
  - 先に `WHERE event_name = 'page_view'` で絞ってから、`LEAD(page_path)` と `LEAD(event_time)` を会員ごと（`PARTITION BY user_id ORDER BY event_time`）に取ります。
  - 次の `page_view` までの間隔は `next_time - event_time` で求められます。`INTERVAL '30 minutes'` より小さいものだけを残して、`from_page` と `to_page` の組み合わせで `COUNT(*)` します。
---

## 解説

実務では、ページの遷移の回数から、利用者がどのような順番でアプリを使っているかを調べます。たとえば「商品ページから検索に戻る遷移が多い」なら、商品ページに関連商品を置く、といった導線の改善につながります。

### 考え方

「次のページ」は、同じ会員の行を時間順に並べたときの次の行です。これを求めるのが `LEAD` です。ただし、会員が数時間後にアプリを開き直して見たページは、直前のページからの「遷移」ではないので、間隔が 30 分未満のものだけを数えます。

### 模範解答の説明

```sql
WITH views AS (
  SELECT
    event_time,
    page_path AS from_page,
    LEAD(page_path) OVER (PARTITION BY user_id ORDER BY event_time) AS to_page,
    LEAD(event_time) OVER (PARTITION BY user_id ORDER BY event_time) AS next_time
  FROM events
  WHERE event_name = 'page_view'
)
SELECT from_page, to_page, COUNT(*) AS transitions
FROM views
WHERE next_time - event_time < INTERVAL '30 minutes'
GROUP BY from_page, to_page
ORDER BY transitions DESC, from_page, to_page
LIMIT 10
```

- `FROM events WHERE event_name = 'page_view'` で先に `page_view` だけに絞ってから `LEAD` を取ります。`WHERE` はウィンドウ関数より先に評価されるので、「次の `page_view`」を取れます。
- `PARTITION BY user_id` で、会員をまたいで次の行を取らないようにします。
- `next_time` が NULL（次がない）の行は、`NULL < INTERVAL` が真にならず、自然に除かれます。
- 回数が同じ遷移の並びは、`from_page`、`to_page` の順で決めています。

サンプルデータでは、`/products/101` から `/cart` への遷移が 4 回で最も多く、`/search` から `/search` への遷移（検索条件を変えた再検索など）も 4 回です。

### よくある間違い

- **`PARTITION BY` を忘れる**: 会員の境目で、別の会員のページが「次」になります。
- **間隔を見ない**: 別の日の利用まで、遷移として数えてしまいます。
- **絞り込む前に `LEAD` を取る**: 間に別のイベントがあると、「次の `page_view`」ではなくなります。

### 方言メモ

`LEAD` は MySQL 8.0 以降で同じように使えます。間隔の判定は、MySQL では `TIMESTAMPDIFF(MINUTE, event_time, next_time) < 30`（分単位で切り捨てられるので、30 分ちょうどを正確に除くには秒単位の `TIMESTAMPDIFF(SECOND, ...) < 1800`）と書きます。
