---
title: 若い順の会員一覧
course: pitfalls
order: 9
difficulty: easy
dataset: ec
ordered: true
tags: [ORDER BY, "NULL", つまずき]
statement: |
  会員を生年月日（`birth_date`）が新しい順（若い順）に並べて一覧にしてください。生年月日が未登録（NULL）の会員は、最後にまとめて並べます。

  - 使うテーブル: `users`
  - 出力する列は `id`（会員ID）、`name`（氏名）、`birth_date`（生年月日）の 3 列（この順）
  - 生年月日の新しい順。未登録（NULL）の会員は最後。同じ生年月日の会員、および未登録の会員どうしは会員ID（`id`）の小さい順
answers:
  postgres: |
    SELECT id, name, birth_date
    FROM users
    ORDER BY birth_date DESC NULLS LAST, id
wrongAnswers:
  - sql: |
      SELECT id, name, birth_date
      FROM users
      ORDER BY birth_date DESC, id
    reason: PostgreSQL では `DESC` のとき NULL が先頭に並ぶ。生年月日が未登録の会員が一番上に来てしまう（`ASC` では最後になる）
  - sql: |
      SELECT id, name, birth_date
      FROM users
      ORDER BY birth_date ASC NULLS LAST, id
    reason: NULL が最後になるが、`ASC` は古い順（年上から順）になる。「若い順」は新しい生年月日から並べる `DESC`
hints:
  - PostgreSQL は、昇順（`ASC`）では NULL を最後に、降順（`DESC`）では NULL を先頭に並べます。
  - '並べ替えのキーの後ろに `NULLS LAST` を付けると、NULL を最後に置けます。'
---

## 解説

### 考え方

「新しい順（`DESC`）」で並べたいだけなので、`ORDER BY birth_date DESC` と書きたくなります。しかし NULL をどこに置くかは、並べ替えの向きによって変わります。

### 模範解答の説明

```sql
SELECT id, name, birth_date
FROM users
ORDER BY birth_date DESC NULLS LAST, id
```

- `DESC` で生年月日の新しい順に並べます。
- `NULLS LAST` で、NULL の会員を最後に置きます。
- 同じ生年月日の会員や NULL どうしは、`id` の昇順で並べます。

### なぜ間違った書き方でもエラーにならないのか

`ORDER BY birth_date DESC, id` はエラーになりません。PostgreSQL は NULL を「ほかのどの値よりも大きい」ものとして扱うので、`ASC` では NULL が最後、`DESC` では NULL が先頭に来ます。

サンプルデータでは、生年月日が未登録の会員 3 人（会員ID 6、14、19）が表の先頭に並び、肝心の「一番若い会員」は 4 行目に押し出されます。見た目はもっともらしいので気付きにくい間違いです。

### 正しい書き方

- `ORDER BY birth_date DESC NULLS LAST, id`（模範解答）
- 逆に NULL を先頭に置きたいときは `NULLS FIRST` です。

### よくある間違い

- **`DESC` だけで NULL が最後になると思い込む**: DBMS やデータベースの設定によって NULL の位置が違います。
- **`ASC NULLS LAST` で済ませる**: NULL は最後になりますが、古い順になってしまいます。

### 方言メモ

`NULLS LAST` / `NULLS FIRST` は MySQL にはありません（MySQL 8 では未対応）。MySQL は NULL を「最小」として扱い、`ASC` では先頭、`DESC` では最後になります（PostgreSQL と逆）。MySQL で NULL を最後にしつつ降順にするには `ORDER BY birth_date IS NULL, birth_date DESC, id` のように書きます。
