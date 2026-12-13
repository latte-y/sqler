---
title: 購入までのファネル
course: logs
order: 5
difficulty: medium
dataset: events
ordered: true
tags: [CTE, VALUES, COUNT DISTINCT, ROUND]
statement: |
  行動ログ `events` から、購入までの段階ごとに、その段階に 1 回でも到達した会員の人数を求めてください（ファネル分析）。

  段階は次の 5 つ（`step` の番号の順）。

  | step | event_name |
  |---|---|
  | 1 | app_open |
  | 2 | page_view |
  | 3 | add_to_cart |
  | 4 | begin_checkout |
  | 5 | purchase |

  - 各段階の人数は、その `event_name` のイベントを期間中に 1 回でも起こした会員の人数（何回起こしても 1 人）
  - 割合は、段階 1（`app_open`）の人数に対する、その段階の人数の割合（%）。小数第 1 位まで（四捨五入）。段階 1 は 100.0 になる
  - イベントが 1 件もない段階も、人数 0・割合 0.0 で出力する
  - 出力する列は `step`、`event_name`、`user_count`（人数）、`rate`（割合）の 4 列（この順）
  - 並び順は `step` の昇順
answers:
  postgres: |
    WITH steps (step, event_name) AS (
      VALUES
        (1, 'app_open'),
        (2, 'page_view'),
        (3, 'add_to_cart'),
        (4, 'begin_checkout'),
        (5, 'purchase')
    ),
    counts AS (
      SELECT event_name, COUNT(DISTINCT user_id) AS user_count
      FROM events
      GROUP BY event_name
    )
    SELECT
      s.step,
      s.event_name,
      COALESCE(c.user_count, 0) AS user_count,
      ROUND(
        COALESCE(c.user_count, 0) * 100.0
          / (SELECT user_count FROM counts WHERE event_name = 'app_open'),
        1
      ) AS rate
    FROM steps AS s
    LEFT JOIN counts AS c ON c.event_name = s.event_name
    ORDER BY s.step
wrongAnswers:
  - sql: |
      WITH steps (step, event_name) AS (
        VALUES
          (1, 'app_open'),
          (2, 'page_view'),
          (3, 'add_to_cart'),
          (4, 'begin_checkout'),
          (5, 'purchase')
      ),
      counts AS (
        SELECT event_name, COUNT(*) AS user_count
        FROM events
        GROUP BY event_name
      )
      SELECT
        s.step,
        s.event_name,
        COALESCE(c.user_count, 0) AS user_count,
        ROUND(
          COALESCE(c.user_count, 0) * 100.0
            / (SELECT user_count FROM counts WHERE event_name = 'app_open'),
          1
        ) AS rate
      FROM steps AS s
      LEFT JOIN counts AS c ON c.event_name = s.event_name
      ORDER BY s.step
    reason: '`COUNT(*)` はイベントの件数で、人数ではない。同じ会員が何回も `page_view` や `app_open` を起こすため、段階ごとの数字が人数より大きくなり、割合も意味を持たなくなる'
  - sql: |
      WITH steps (step, event_name) AS (
        VALUES
          (1, 'app_open'),
          (2, 'page_view'),
          (3, 'add_to_cart'),
          (4, 'begin_checkout'),
          (5, 'purchase')
      ),
      counts AS (
        SELECT event_name, COUNT(DISTINCT user_id) AS user_count
        FROM events
        GROUP BY event_name
      )
      SELECT
        s.step,
        s.event_name,
        COALESCE(c.user_count, 0) AS user_count,
        ROUND(
          COALESCE(c.user_count, 0) * 100
            / (SELECT user_count FROM counts WHERE event_name = 'app_open'),
          1
        ) AS rate
      FROM steps AS s
      LEFT JOIN counts AS c ON c.event_name = s.event_name
      ORDER BY s.step
    reason: '`* 100` と整数どうしで割っているため、小数点以下が切り捨てられる（たとえば 15 人 ÷ 26 人は 57.7 ではなく 57 になる）。`* 100.0` で小数にしてから割る'
  - sql: |
      WITH steps (step, event_name) AS (
        VALUES
          (1, 'app_open'),
          (2, 'page_view'),
          (3, 'add_to_cart'),
          (4, 'begin_checkout'),
          (5, 'purchase')
      ),
      counts AS (
        SELECT event_name, COUNT(DISTINCT user_id) AS user_count
        FROM events
        GROUP BY event_name
      )
      SELECT
        s.step,
        s.event_name,
        COALESCE(c.user_count, 0) AS user_count,
        ROUND(
          COALESCE(c.user_count, 0) * 100.0
            / (SELECT user_count FROM counts WHERE event_name = 'app_open'),
          1
        ) AS rate
      FROM steps AS s
      LEFT JOIN counts AS c ON c.event_name = s.event_name
      ORDER BY s.event_name
    reason: '並び順を `event_name` の文字順にしている。ファネルは「開く → 見る → カート → 手続き → 購入」という段階の順で並べる必要があるので、`step` で並べる'
hints:
  - '段階の順番はテーブルには入っていません。`VALUES` で「番号と `event_name`」の一覧を作り（または `CASE` で番号を付け）、会員数を数えた結果と結合します。'
  - '人数は `event_name` ごとの `COUNT(DISTINCT user_id)`。割合の分母は、`app_open` の人数です（サブクエリで取り出せます）。'
---

## 解説

### 考え方

ファネル分析は、ユーザーが「開く → 見る → カートに入れる → 手続きを始める → 購入する」と進むうちに、どの段階でどれだけ減るかを見る分析です。段階の間で人数が大きく減る所が、改善の候補になります。

この問題では、段階ごとに「その行動を 1 回でもした会員」を数えます。順序（先にカート、あとで購入）は見ず、各段階を独立に数える、もっとも基本的なファネルです。順序を考える場合は、次の問題以降で扱います。

### 模範解答の説明

```sql
WITH steps (step, event_name) AS (
  VALUES
    (1, 'app_open'),
    (2, 'page_view'),
    (3, 'add_to_cart'),
    (4, 'begin_checkout'),
    (5, 'purchase')
),
counts AS (
  SELECT event_name, COUNT(DISTINCT user_id) AS user_count
  FROM events
  GROUP BY event_name
)
SELECT
  s.step,
  s.event_name,
  COALESCE(c.user_count, 0) AS user_count,
  ROUND(
    COALESCE(c.user_count, 0) * 100.0
      / (SELECT user_count FROM counts WHERE event_name = 'app_open'),
    1
  ) AS rate
FROM steps AS s
LEFT JOIN counts AS c ON c.event_name = s.event_name
ORDER BY s.step
```

- `steps` は、段階の番号と名前を並べた一覧です。`event_name` の文字順は段階の順と違うので、番号を自分で持たせます。
- `counts` は、イベントの種類ごとの会員数です。
- `steps` を軸に `LEFT JOIN` するので、イベントが 1 件もない段階も残ります（人数は NULL になるので `COALESCE` で 0 にします）。
- 割合の分母は、段階 1 の `app_open` の人数をサブクエリで取り出しています。

サンプルデータでは、`app_open` と `page_view` が 20 人（100.0%）、`add_to_cart` が 12 人（60.0%）、`begin_checkout` が 9 人（45.0%）、`purchase` が 9 人（45.0%）です。会員の総数（21 人）ではなく、アプリを開いた 20 人を分母にしている点に注意してください。

`VALUES` を使わず、`CASE event_name WHEN 'app_open' THEN 1 ...` で番号の列を作る方法もあります。この場合、イベントが 1 件もない段階は行になりません。

### よくある間違い

- **`COUNT(*)` で数える**: イベントの件数になります。人数は `COUNT(DISTINCT user_id)` です。
- **整数のまま割る**: 割合の小数点以下が切り捨てられます。
- **段階の順に並べない**: 名前の文字順では、`add_to_cart` が最初に来てしまいます。

実務では、ファネルの各段階の割合を毎週追いかけます。たとえば「カートに入れた会員の 25% が手続きまで進まない」とわかれば、手続き画面の改善が次の施策になります。

### 方言メモ

`VALUES` で作る一覧は、MySQL では書き方が違います（8.0.19 以降は `VALUES ROW(1, 'app_open'), ROW(2, 'page_view'), ...`）。確実なのは、`SELECT 1 AS step, 'app_open' AS event_name UNION ALL SELECT 2, 'page_view' UNION ALL ...` で一覧を作る方法です。それ以外の部分は MySQL でも同じように使えます。
