---
title: 新着商品の 2 ページ目
course: basics
order: 16
difficulty: easy
dataset: ec
ordered: true
tags: [ORDER BY, LIMIT, OFFSET, ページネーション]
statement: |
  商品一覧ページの「新着順」の 2 ページ目に表示する商品を、`products` テーブルから取り出してください。実務では、一覧画面のページ送りを SQL で実現するときに使う書き方です。

  - 新着順とは、商品の登録日（`created_at`）が新しい順。登録日が同じ商品は、商品ID（`id`）の大きい順に並べる
  - 1 ページは 5 件。1 ページ目は新着順の 1〜5 件目、2 ページ目は 6〜10 件目
  - 出力する列は `id`、`name`、`price`、`created_at` の 4 列（この順）
  - 並び順は上記の新着順のまま
answers:
  postgres: |
    SELECT id, name, price, created_at
    FROM products
    ORDER BY created_at DESC, id DESC
    LIMIT 5 OFFSET 5
wrongAnswers:
  - sql: |
      SELECT id, name, price, created_at
      FROM products
      ORDER BY created_at DESC, id ASC
      LIMIT 5 OFFSET 5
    reason: 登録日が同じ商品の並びが「商品ID の大きい順」になっていない。同順の商品が多いと、ページの境目で表示される商品が入れ替わる
  - sql: |
      SELECT id, name, price, created_at
      FROM products
      ORDER BY created_at DESC, id DESC
      LIMIT 5
    reason: '`OFFSET` がないので、1 ページ目（新着順の 1〜5 件目）を返している'
  - sql: |
      SELECT id, name, price, created_at
      FROM products
      ORDER BY created_at DESC, id DESC
      LIMIT 5 OFFSET 2
    reason: '`OFFSET` には「ページ番号」ではなく「読み飛ばす件数」を指定する。2 ページ目なら 1 ページ分（5 件）を飛ばすので `OFFSET 5`'
hints:
  - '`LIMIT 件数` で取り出す件数、`OFFSET 件数` で先頭から読み飛ばす件数を指定します。'
  - 2 ページ目は、1 ページ目の 5 件を読み飛ばした続きです。登録日が同じ商品の順序を決めるため、`ORDER BY` に 2 つ目のキーを加えます。
---

## 解説

実務では、商品一覧や会員一覧のページ送り（1 ページ 20 件など）をこの形で実現します。

### 考え方

ページ送りは「並べ替えてから、先頭の何件かを飛ばして、何件か取り出す」という操作です。`LIMIT` で 1 ページの件数を、`OFFSET` で読み飛ばす件数を指定します。ページ番号を `n`、1 ページの件数を `s` とすると、`LIMIT s OFFSET (n - 1) * s` です。

### 模範解答の説明

```sql
SELECT id, name, price, created_at
FROM products
ORDER BY created_at DESC, id DESC
LIMIT 5 OFFSET 5
```

登録日（`created_at`）は同じ日の商品が複数あります。登録日だけで並べると同じ日の商品どうしの順序が決まらず、ページを切り替えたときに「同じ商品が両方のページに出る」「どこにも出ない」といったことが起きえます。そこで、商品ID（`id`）を 2 つ目の並べ替えキーにして、順序が必ず 1 通りに決まるようにします。ページ送りでは、一意に決まる列を最後の並べ替えキーに入れるのが定石です。

### よくある間違い

- `ORDER BY` に同順を決める列を入れない、または向きが問題の指定と違う。
- `OFFSET` にページ番号をそのまま入れる。`OFFSET` は読み飛ばす件数です。
- `ORDER BY` を書かずに `LIMIT` / `OFFSET` を使う。並びが保証されないので、取り出される行が不定になります。

### 方言メモ

MySQL でも `LIMIT 5 OFFSET 5` と書けます。`LIMIT 5, 5`（`LIMIT 読み飛ばす件数, 取り出す件数`）という書き方もありますが、引数の順序が逆なので注意してください。SQL Server では `OFFSET 5 ROWS FETCH NEXT 5 ROWS ONLY` を使います。
