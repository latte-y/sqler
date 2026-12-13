---
title: よく絞り込む列にインデックスを付ける
course: modeling
order: 14
difficulty: medium
dataset: ec
ordered: true
tags: [CREATE INDEX, インデックス, 複合インデックス, pg_index, データモデリング]
statement: |
  注文データが増えると、次の 2 つの検索が遅くなってきました。検索を速くするインデックスを作ってください。

  - 会員ごとの注文を、注文日の順に取り出す（`WHERE user_id = ... ORDER BY ordered_at`）。テーブルは `orders`
  - 商品ごとの注文明細を取り出す（`WHERE product_id = ...`）。テーブルは `order_items`

  作るインデックスは次の 2 つです。名前は自由に付けてかまいません。

  - `orders` の `user_id`、`ordered_at` の 2 列（この順）にまたがる 1 つのインデックス
  - `order_items` の `product_id` 1 列のインデックス
  - 重複を禁止する `UNIQUE` インデックスにはしない

  採点は、`orders` と `order_items` に付いているインデックスのうち、主キーと `UNIQUE` 制約のためのもの以外を、テーブル名・列の並び（`,` 区切り）・一意かどうかで読み取った結果で行います。インデックスの名前は結果に含まれません。
answers:
  postgres: |
    CREATE INDEX idx_orders_user_ordered ON orders (user_id, ordered_at);
    CREATE INDEX idx_order_items_product ON order_items (product_id)
check: |
  SELECT
    t.relname AS table_name,
    (
      SELECT STRING_AGG(a.attname, ',' ORDER BY k.ord)
      FROM UNNEST(i.indkey::INT[]) WITH ORDINALITY AS k(attnum, ord)
      JOIN pg_attribute AS a ON a.attrelid = i.indrelid AND a.attnum = k.attnum
    ) AS index_columns,
    i.indisunique AS is_unique
  FROM pg_index AS i
  JOIN pg_class AS t ON t.oid = i.indrelid
  JOIN pg_namespace AS n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public'
    AND t.relname IN ('orders', 'order_items')
    AND NOT i.indisprimary
    AND NOT EXISTS (SELECT 1 FROM pg_constraint AS c WHERE c.conindid = i.indexrelid)
  ORDER BY t.relname, index_columns
wrongAnswers:
  - sql: |
      CREATE INDEX idx_orders_ordered_user ON orders (ordered_at, user_id);
      CREATE INDEX idx_order_items_product ON order_items (product_id)
    reason: '複合インデックスは、先頭の列から順に使われる。`user_id` で絞り込んで `ordered_at` で並べたいので、列の順は `(user_id, ordered_at)`。`(ordered_at, user_id)` だと、会員を指定した検索には使えない'
  - sql: |
      CREATE INDEX idx_orders_user ON orders (user_id);
      CREATE INDEX idx_order_items_product ON order_items (product_id)
    reason: '`orders` のインデックスが `user_id` だけになっている。会員で絞ったあと、注文日で並べ替える処理が残り、`(user_id, ordered_at)` のように並べる列まで含めた複合インデックスより効果が小さい'
  - sql: |
      CREATE INDEX idx_orders_user_ordered ON orders (user_id, ordered_at)
    reason: '`order_items` の `product_id` のインデックスがない。主キーや外部キーを付けても、PostgreSQL は外部キーの列に自動ではインデックスを作らないので、商品での絞り込みには自分で作る必要がある'
  - sql: |
      CREATE UNIQUE INDEX idx_orders_user_ordered ON orders (user_id, ordered_at);
      CREATE INDEX idx_order_items_product ON order_items (product_id)
    reason: '`UNIQUE` を付けているため、同じ会員が同じ日に複数回注文することを許さなくなる。検索を速くしたいだけのインデックスに一意制約を付けてはいけない（データによっては、作成時にエラーにもなる）'
hints:
  - 'インデックスは `CREATE INDEX 名前 ON テーブル (列1, 列2)` で作ります。2 つのインデックスは、`;` で区切って続けて書きます。'
  - '複合インデックスは、先頭の列から順に絞り込みに使われます。等しいかで絞る列（`user_id`）を先に、並べ替える列（`ordered_at`）を後に置きます。'
---

## 解説

### 考え方

インデックスは、テーブルの特定の列に対する「索引」です。索引がないと、`WHERE user_id = 3` のような検索は、テーブルのすべての行を端から読んで確かめます（全件スキャン）。索引があれば、該当する行の場所を直接たどれるので、データが増えても速さが落ちにくくなります。ただし、索引は書き込みのたびに更新が必要で、ディスクも使うので、むやみには付けません。「よく絞り込む列」「よく結合に使う列」に付けるのが基本です。

### 模範解答の説明

```sql
CREATE INDEX idx_orders_user_ordered ON orders (user_id, ordered_at);
CREATE INDEX idx_order_items_product ON order_items (product_id)
```

- 1 つ目は 2 列の複合インデックスです。`user_id` で絞り込んだ範囲の中が、すでに `ordered_at` の順に並んでいるので、`WHERE user_id = ... ORDER BY ordered_at` は並べ替えなしで取り出せます。複合インデックスの列の順は大切で、先頭の列から順に使われます。`(ordered_at, user_id)` では、会員だけを指定した検索に使えません。
- 2 つ目は `order_items.product_id` のインデックスです。PostgreSQL は、外部キー制約を付けても、その列に自動ではインデックスを作りません（参照される側の主キーには付きます）。商品での検索や結合を速くしたいときは、自分で作ります。

### 採点用の SELECT の読み方

インデックスの名前は自由に付けられるので、名前で比べると、正解の書き方が一通りに決まってしまいます。そこで採点では、システムカタログ（`pg_index` など）から、インデックスが付いているテーブル名と列の並びを取り出して比べます。

- `pg_index.indkey` はインデックスに含まれる列の番号の配列で、`pg_attribute` で列名に直します。`WITH ORDINALITY` で列の並び順を保ちます。
- 主キー（`indisprimary`）や、`UNIQUE` 制約のために自動で作られるインデックスは除き、自分で `CREATE INDEX` したものだけを見ます。
- `indisunique` は一意インデックスかどうかです。

学習用として、`pg_indexes` という名前でも見られます。こちらは `indexdef` に `CREATE INDEX` の文そのものが入るので、読みやすい一方、インデックス名を含む文字列になります。

### よくある間違い

- **複合インデックスの列の順を逆にする**: 先頭の列で絞り込めないと、効果がなくなります。
- **外部キーの列にインデックスを付け忘れる**: 結合や検索が全件スキャンになります。
- **`UNIQUE` を付けてしまう**: 重複を禁止する意味が加わり、データによっては作成に失敗します。

### 方言メモ

`CREATE INDEX` は MySQL でも同じ書き方です。MySQL（InnoDB）は、外部キー制約を付けると、その列にインデックスがなければ自動で作ります。この点が PostgreSQL と違います。インデックスの確認は、`SHOW INDEX FROM テーブル名` などで行い、`pg_index` はありません。
