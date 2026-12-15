---
title: 会員ごとの直近 3 件の閲覧ページ
course: logs
order: 14
difficulty: medium
dataset: events
ordered: true
tags: [ROW_NUMBER, ウィンドウ関数, CTE, PARTITION BY]
statement: |
  会員ごとに、直近に見たページを新しい順に 3 件取り出してください。「最近見た商品」をアプリに表示したり、おすすめを出したりするときの元データになります。

  - 使うテーブル: `events`
  - 対象は `event_name = 'page_view'` のイベントだけ。「新しい」は `event_time` の降順で決める（同じ会員で `event_time` が同じイベントはない）
  - 会員ごとに最新の 1 件から順に、`view_rank` を 1、2、3 とし、3 位までの行を出力する。`page_view` が 3 件に満たない会員は、ある分だけ出力する
  - 出力する列は `user_id`、`view_rank`、`event_time`、`page_path` の 4 列（この順）
  - 並び順は `user_id` の昇順、同じ場合は `view_rank` の昇順
  - `page_view` が 1 件もない会員は出力しない
answers:
  postgres: |
    WITH ranked AS (
      SELECT
        user_id,
        event_time,
        page_path,
        ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY event_time DESC) AS view_rank
      FROM events
      WHERE event_name = 'page_view'
    )
    SELECT user_id, view_rank, event_time, page_path
    FROM ranked
    WHERE view_rank <= 3
    ORDER BY user_id, view_rank
wrongAnswers:
  - sql: |
      WITH ranked AS (
        SELECT
          user_id,
          event_time,
          page_path,
          ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY event_time) AS view_rank
        FROM events
        WHERE event_name = 'page_view'
      )
      SELECT user_id, view_rank, event_time, page_path
      FROM ranked
      WHERE view_rank <= 3
      ORDER BY user_id, view_rank
    reason: '`ORDER BY event_time` が昇順なので、直近ではなく最も古い 3 件になる。新しい順にするには `DESC` を付ける'
  - sql: |
      SELECT user_id, ROW_NUMBER() OVER (ORDER BY event_time DESC) AS view_rank, event_time, page_path
      FROM events
      WHERE event_name = 'page_view'
      ORDER BY event_time DESC
      LIMIT 3
    reason: '`PARTITION BY user_id` も無く、`LIMIT 3` で全体の 3 件だけを返している。会員ごとに 3 件ずつ欲しいので、会員ごとに番号を振り、その番号で絞る'
  - sql: |
      WITH ranked AS (
        SELECT
          user_id,
          event_time,
          page_path,
          ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY event_time DESC) AS view_rank
        FROM events
      )
      SELECT user_id, view_rank, event_time, page_path
      FROM ranked
      WHERE view_rank <= 3
        AND page_path IS NOT NULL
      ORDER BY user_id, view_rank
    reason: すべてのイベントに番号を振ってから `page_path IS NOT NULL` で絞っている。`app_open` や `add_to_cart` などにも番号が使われ、直近 3 件の中に `page_view` が 3 件に満たなくなる。先に `page_view` だけに絞ってから番号を振る
hints:
  - 先に `WHERE event_name = 'page_view'` で絞ってから、`ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY event_time DESC)` で番号を振ります。
  - ウィンドウ関数の結果は `WHERE` で直接使えないので、CTE かサブクエリの外側で `view_rank <= 3` と絞ります。
---

## 解説

実務では、会員ごとの「最近見たページ」を、トップ画面の「最近チェックした商品」やおすすめの元データに使います。会員ごとに上位 N 件を取る問題は、`ROW_NUMBER` と `PARTITION BY` の定番の使い方です。

### 考え方

1. `page_view` だけに絞る
2. 会員ごとに、`event_time` の新しい順に番号を振る（`ROW_NUMBER`）
3. 番号が 3 以下の行だけを残す

### 模範解答の説明

```sql
WITH ranked AS (
  SELECT
    user_id,
    event_time,
    page_path,
    ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY event_time DESC) AS view_rank
  FROM events
  WHERE event_name = 'page_view'
)
SELECT user_id, view_rank, event_time, page_path
FROM ranked
WHERE view_rank <= 3
ORDER BY user_id, view_rank
```

- `PARTITION BY user_id` で会員ごとに番号を振り直します。
- `ORDER BY event_time DESC` なので、最新の `page_view` が 1 番になります。
- `ROW_NUMBER` の結果は、同じ階層の `WHERE` では使えません。そこで CTE に入れてから、外側で `view_rank <= 3` と絞っています。
- 3 件に満たない会員は、ある分だけが出ます。

サンプルデータでは 54 行が出ます。たとえば会員 1 は、最新が `/products/318`（9/8 00:09:03）で、その前が `/`、さらにその前が `/products/205` です。会員 3 は `page_view` が 2 件だけなので、2 行になります。

### よくある間違い

- **昇順で並べる**: 最も古い 3 件になります。「直近」は `DESC` です。
- **`LIMIT 3` で済ませる**: 全体で 3 件になるだけで、会員ごとの 3 件になりません。
- **絞る前に番号を振る**: `page_view` 以外のイベントにも番号が使われます。

### 方言メモ

`ROW_NUMBER() OVER (PARTITION BY ... ORDER BY ...)` は MySQL 8.0 以降で同じように書けます。MySQL 5.7 以前にはウィンドウ関数がありません。
