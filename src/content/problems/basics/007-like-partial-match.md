---
title: 名前に「田」を含む会員
course: basics
order: 7
difficulty: easy
dataset: ec
ordered: true
tags: [WHERE, LIKE]
statement: |
  `users` テーブルから、氏名（`name`）に「田」を含む会員を取り出してください（位置は問わない）。

  - 出力する列は `id`、`name` の 2 列（この順）
  - '`id` の小さい順に並べる'
answers:
  postgres: |
    SELECT id, name
    FROM users
    WHERE name LIKE '%田%'
    ORDER BY id
wrongAnswers:
  - sql: |
      SELECT id, name
      FROM users
      WHERE name LIKE '田%'
      ORDER BY id
    reason: '`田%` は「田で始まる」という前方一致になり、途中に田を含む氏名が漏れる'
  - sql: |
      SELECT id, name
      FROM users
      WHERE name = '%田%'
      ORDER BY id
    reason: '`=` ではワイルドカードが使えず、「%田%」という文字列そのものとの比較になる（`LIKE` が必要）'
hints:
  - 文字列のパターン検索には `LIKE` を使います。
  - '`%` は「0 文字以上の任意の文字列」を表します。前後を `%` で挟むと部分一致になります。'
---

## 解説

### 考え方

「〜を含む」という部分一致の検索には `LIKE` を使い、パターンの中で `%`（任意の文字列）や `_`（任意の 1 文字）を使います。

### 模範解答の説明

```sql
SELECT id, name
FROM users
WHERE name LIKE '%田%'
ORDER BY id
```

| パターン | 意味 |
|---|---|
| `'田%'` | 田で始まる（前方一致） |
| `'%田'` | 田で終わる（後方一致） |
| `'%田%'` | 田を含む（部分一致） |

### よくある間違い

- `%` の位置を間違え、前方一致や後方一致になってしまう。
- `=` でパターンを書いてしまう。`=` は完全一致の比較なので、`%` は単なる文字として扱われます。

### 方言メモ

PostgreSQL の `LIKE` は大文字小文字を区別します。区別しない検索には `ILIKE` が使えます。MySQL の `LIKE` は、照合順序の設定によって区別しないのが一般的で、`ILIKE` はありません。
