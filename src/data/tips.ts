import type { CourseId, DatasetName } from '../lib/problem-schema';

/**
 * SQL Tips（/tips/<slug>/）。技法ごとに、書き方のコツとよくある間違いを解説し、最後に練習問題へつなぐ。
 *
 * - 本文（intro・body・after）は Markdown
 * - 例の SQL はビルド時にサンプルデータで実行し、結果を表で出す。
 *   error / rows を書いた例は、本文の主張（エラーになる・何行になる）とずれたらビルドを止める
 * - 練習問題は、tags のどれかを持つ問題を全コースから集める（1 つのタグは 1 つの Tips にだけ属する）
 */
export interface TipExample {
  /** 省略時は ec */
  dataset?: DatasetName;
  /** 間違った書き方（ng）・正しい書き方（ok）。比べないときは省略 */
  label?: 'ng' | 'ok';
  caption?: string;
  sql: string;
  /** エラーになることを示す例 */
  error?: boolean;
  /** 結果の行数（本文で触れている行数をビルド時に確かめる） */
  rows?: number;
}

export interface TipSection {
  heading: string;
  body: string;
  examples?: TipExample[];
  /** 例のあとに続ける本文 */
  after?: string;
}

export interface Tip {
  slug: string;
  /** 短い名前（一覧・リンク用） */
  name: string;
  /** h1 と <title> */
  title: string;
  description: string;
  intro: string;
  sections: TipSection[];
  summary: string[];
  tags: string[];
}

/** Tips に載せる練習問題の最低数。これより少ないとビルドを止める */
export const MIN_TIP_PROBLEMS = 3;

export const TIPS: Tip[] = [
  // ───────────────────────────── WHERE
  {
    slug: 'where',
    name: 'WHERE 句',
    title: 'WHERE 句の書き方と落とし穴（AND・OR・IN・BETWEEN・LIKE）',
    description:
      'SQL の WHERE 句の書き方と、よくある間違いをまとめました。AND と OR の優先順位、IN、BETWEEN の境界、LIKE の大文字・小文字など、実行結果つきで解説します。',
    intro:
      'WHERE 句は、条件に合う行だけを取り出すための句です。書き方は単純ですが、条件の組み合わせ方を間違えても**エラーにならず、結果だけが静かに変わる**のが怖いところです。ここでは EC サイトのサンプルデータ（`products` など）を使って、よくある落とし穴を実行結果つきで見ていきます。',
    sections: [
      {
        heading: 'AND は OR より先に評価される',
        body: '「パソコン周辺機器（`category_id = 5`）かオーディオ（`6`）の、5,000 円以上の商品」を取り出したいとします。思ったとおりに書くと、次のようになりがちです。',
        examples: [
          {
            label: 'ng',
            caption: '括弧なし。5,000 円未満の商品まで出てくる',
            sql: `SELECT id, name, category_id, price
FROM products
WHERE category_id = 5 OR category_id = 6 AND price >= 5000
ORDER BY id;`,
            rows: 6,
          },
          {
            label: 'ok',
            caption: 'OR の部分を括弧で囲む',
            sql: `SELECT id, name, category_id, price
FROM products
WHERE (category_id = 5 OR category_id = 6) AND price >= 5000
ORDER BY id;`,
            rows: 4,
          },
        ],
        after:
          'AND は OR より先に結び付くので、括弧がないと `category_id = 5 OR (category_id = 6 AND price >= 5000)` と解釈されます。その結果、パソコン周辺機器は値段に関係なく全部出てきます。**AND と OR を混ぜるときは、必ず括弧を付ける**と覚えておくと安全です。',
      },
      {
        heading: '同じ列の OR は IN で短く書ける',
        body: '同じ列を複数の値と比べるなら、`IN` を使うと短く書けて、括弧の付け忘れも起きません。',
        examples: [
          {
            label: 'ok',
            sql: `SELECT id, name, category_id, price
FROM products
WHERE category_id IN (5, 6) AND price >= 5000
ORDER BY id;`,
            rows: 4,
          },
        ],
        after:
          '否定の `NOT IN` も使えますが、リストやサブクエリの結果に NULL が混ざると 1 行も返らなくなる落とし穴があります。詳しくは [NULL の扱い](/tips/null/) で説明しています。',
      },
      {
        heading: 'BETWEEN は両端の値を含む',
        body: '`BETWEEN a AND b` は `>= a AND <= b` と同じ意味で、**両端の値も含みます**。次の例では、ちょうど 2,480 円と 3,980 円の商品も出てきます。',
        examples: [
          {
            sql: `SELECT id, name, price
FROM products
WHERE price BETWEEN 2480 AND 3980
ORDER BY price, id;`,
          },
        ],
        after:
          '日付の範囲を BETWEEN で書くときは注意が必要です。列が時刻を含む型（`timestamp`）だと、`BETWEEN \'2025-03-01\' AND \'2025-03-31\'` は 3 月 31 日の 0 時ちょうどまでしか含みません。期間は「`>= 開始日 AND < 終了日の翌日`」で書く習慣をつけておくと、型を気にせず済みます（[日付の扱い](/tips/date/) も参照）。',
      },
      {
        heading: 'LIKE は大文字と小文字を区別する（PostgreSQL）',
        body: '`LIKE` では、`%` が 0 文字以上の任意の文字列、`_` が任意の 1 文字を表します。PostgreSQL の `LIKE` は大文字と小文字を区別するので、`usb` では「USB-Cハブ」が見つかりません。',
        examples: [
          {
            label: 'ng',
            caption: '小文字の usb では見つからない',
            sql: `SELECT id, name
FROM products
WHERE name LIKE '%usb%';`,
            rows: 0,
          },
          {
            label: 'ok',
            caption: 'ILIKE は大文字と小文字を区別しない',
            sql: `SELECT id, name
FROM products
WHERE name ILIKE '%usb%';`,
            rows: 1,
          },
        ],
        after:
          '`ILIKE` は PostgreSQL 独自の書き方です。MySQL では、標準の設定（照合順序）なら `LIKE` がもともと大文字と小文字を区別しません。どのデータベースでも通る書き方にするなら `LOWER(name) LIKE \'%usb%\'` のように、両方を小文字にそろえて比べます。',
      },
      {
        heading: 'NULL は = では比べられない',
        body: '「都道府県が未登録の会員」を `WHERE prefecture = NULL` で探しても、1 行も返りません。NULL かどうかは `IS NULL` で調べます。`<>` で比べたときに NULL の行が消える落とし穴も含めて、[NULL の扱い](/tips/null/) にまとめています。',
      },
    ],
    summary: [
      'AND は OR より先に評価される。混ぜるときは括弧を付ける',
      '同じ列の OR は IN で書くと短く、間違いにくい',
      'BETWEEN は両端を含む。時刻を含む列の期間は「以上・未満」で書く',
      'PostgreSQL の LIKE は大文字と小文字を区別する（ILIKE なら区別しない）',
      'NULL の判定は IS NULL',
    ],
    tags: ['WHERE'],
  },

  // ───────────────────────────── GROUP BY
  {
    slug: 'group-by',
    name: 'GROUP BY と集計',
    title: 'GROUP BY と HAVING の使い方：WHERE との違いと COUNT の数え方',
    description:
      'SQL の GROUP BY・HAVING・集計関数の使い方とよくある間違い。SELECT に書ける列のルール、WHERE と HAVING の違い、COUNT(*) と COUNT(列) の違い、JOIN による数え過ぎを実行結果つきで解説します。',
    intro:
      'GROUP BY は、行をグループにまとめて `COUNT`・`SUM`・`AVG` などで集計するための句です。月別の注文数や会員ごとの購入額など、データ分析でも面接でも最もよく使われます。ここでは、集計でつまずきやすいポイントを実行結果つきで見ていきます。',
    sections: [
      {
        heading: '基本の形',
        body: '`GROUP BY` に書いた列の値ごとに 1 行にまとまり、集計関数はグループごとに計算されます。次の例は、注文の状態（`status`）ごとの件数です。',
        examples: [
          {
            sql: `SELECT status, COUNT(*) AS order_count
FROM orders
GROUP BY status
ORDER BY status;`,
            rows: 3,
          },
        ],
      },
      {
        heading: 'SELECT に書けるのは、GROUP BY の列と集計関数だけ',
        body: 'グループにまとめたあとは、1 グループが 1 行になります。グループの中で値が 1 つに決まらない列は、そのまま SELECT に書けません。',
        examples: [
          {
            label: 'ng',
            caption: '会員ごとにまとめたのに、注文日をそのまま出そうとしている',
            sql: `SELECT user_id, ordered_at, COUNT(*) AS order_count
FROM orders
GROUP BY user_id;`,
            error: true,
          },
          {
            label: 'ok',
            caption: '注文日は集計関数で 1 つにする（ここでは最新の注文日）',
            sql: `SELECT user_id, MAX(ordered_at) AS last_ordered_at, COUNT(*) AS order_count
FROM orders
GROUP BY user_id
ORDER BY user_id;`,
          },
        ],
        after:
          'MySQL では、設定（`ONLY_FULL_GROUP_BY` が無効）によっては 1 つ目の SQL もエラーにならずに動きます。ただし、どの行の注文日が出るかは決まっていないので、結果を信用できません。PostgreSQL のようにエラーにしてくれるほうが安全です。',
      },
      {
        heading: 'WHERE は集計の前、HAVING は集計の後',
        body: '「キャンセル以外の注文が 3 件以上ある会員」を求めます。集計した結果（件数）で絞り込みたいので、`WHERE` ではなく `HAVING` を使います。',
        examples: [
          {
            label: 'ng',
            caption: 'WHERE の時点では、まだ集計されていない',
            sql: `SELECT user_id, COUNT(*) AS order_count
FROM orders
WHERE status <> 'cancelled' AND COUNT(*) >= 3
GROUP BY user_id;`,
            error: true,
          },
          {
            label: 'ok',
            caption: '行の条件は WHERE、集計結果の条件は HAVING',
            sql: `SELECT user_id, COUNT(*) AS order_count
FROM orders
WHERE status <> 'cancelled'
GROUP BY user_id
HAVING COUNT(*) >= 3
ORDER BY order_count DESC, user_id;`,
          },
        ],
        after:
          'SQL は「FROM → WHERE → GROUP BY → HAVING → SELECT → ORDER BY」の順に処理されると考えると、どこに何を書くかを決めやすくなります。キャンセルを除く条件は集計の前に効かせたいので `WHERE` に、件数の条件は集計の後なので `HAVING` に書きます。',
      },
      {
        heading: 'COUNT(*)・COUNT(列)・COUNT(DISTINCT 列) の違い',
        body: '`COUNT(*)` は行数を数えます。`COUNT(列)` はその列が NULL でない行だけを数え、`COUNT(DISTINCT 列)` は重複を除いた値の種類を数えます。',
        examples: [
          {
            sql: `SELECT
  COUNT(*)                   AS all_rows,
  COUNT(prefecture)          AS with_prefecture,
  COUNT(DISTINCT prefecture) AS prefectures
FROM users;`,
            rows: 1,
          },
        ],
        after: '会員は 20 人ですが、都道府県が未登録（NULL）の会員は `COUNT(prefecture)` に数えられません。',
      },
      {
        heading: 'JOIN してから数えると、数が膨らむ',
        body: '注文（`orders`）と注文明細（`order_items`）を結合すると、1 件の注文が明細の数だけの行に増えます。そのまま `COUNT(*)` すると、注文数ではなく明細の行数を数えてしまいます。',
        examples: [
          {
            label: 'ng',
            caption: '会員 1 の「注文数」が明細の行数になっている',
            sql: `SELECT o.user_id, COUNT(*) AS order_count
FROM orders AS o
JOIN order_items AS oi ON oi.order_id = o.id
WHERE o.user_id = 1
GROUP BY o.user_id;`,
            rows: 1,
          },
          {
            label: 'ok',
            caption: '注文 ID の種類を数える',
            sql: `SELECT o.user_id, COUNT(DISTINCT o.id) AS order_count
FROM orders AS o
JOIN order_items AS oi ON oi.order_id = o.id
WHERE o.user_id = 1
GROUP BY o.user_id;`,
            rows: 1,
          },
        ],
        after:
          '`SUM` は `DISTINCT` では直せません。注文ごとの合計と明細ごとの合計を同時に出したいときは、先にそれぞれを集計してから結合します（[WITH 句（CTE）](/tips/cte/) が便利です）。',
      },
    ],
    summary: [
      'SELECT に書けるのは GROUP BY の列と集計関数だけ',
      '行の条件は WHERE、集計結果の条件は HAVING',
      'COUNT(*) は行数、COUNT(列) は NULL 以外、COUNT(DISTINCT 列) は種類の数',
      'JOIN で行が増えたあとに数えると数え過ぎる。COUNT(DISTINCT) か、先に集計してから結合する',
    ],
    tags: ['GROUP BY', 'HAVING', 'COUNT DISTINCT'],
  },

  // ───────────────────────────── LEFT JOIN
  {
    slug: 'left-join',
    name: 'LEFT JOIN（外部結合）',
    title: 'LEFT JOIN の使い方：INNER JOIN との違いと ON・WHERE の落とし穴',
    description:
      'SQL の LEFT JOIN（左外部結合）の使い方とよくある間違い。INNER JOIN との違い、COUNT(*) で 0 件が 1 件になる理由、右側の条件を WHERE に書くと INNER JOIN になる落とし穴を、実行結果つきで解説します。',
    intro:
      'LEFT JOIN は、左のテーブルの行をすべて残したまま、右のテーブルを結合します。相手が見つからない行は、右側の列が NULL になります。「注文のない会員も 0 件として出す」「一度も売れていない商品を探す」といった集計に欠かせない一方、**条件の書き場所ひとつで INNER JOIN と同じ結果になってしまう**落とし穴があります。',
    sections: [
      {
        heading: 'INNER JOIN は相手がいない行を落とす',
        body: '会員（`users`）ごとの注文数を出します。`INNER JOIN` だと、注文が 1 件もない会員は結果から消えます。会員は 20 人いますが、結果は 14 行です。',
        examples: [
          {
            label: 'ng',
            caption: '注文のない会員が消える',
            sql: `SELECT u.id, u.name, COUNT(o.id) AS order_count
FROM users AS u
INNER JOIN orders AS o ON o.user_id = u.id
GROUP BY u.id, u.name
ORDER BY order_count, u.id;`,
            rows: 14,
          },
          {
            label: 'ok',
            caption: 'LEFT JOIN なら全員が残り、注文のない会員は 0 件になる',
            sql: `SELECT u.id, u.name, COUNT(o.id) AS order_count
FROM users AS u
LEFT JOIN orders AS o ON o.user_id = u.id
GROUP BY u.id, u.name
ORDER BY order_count, u.id;`,
            rows: 20,
          },
        ],
      },
      {
        heading: 'COUNT(*) だと 0 件が 1 件になる',
        body: 'LEFT JOIN で相手がいない会員も、右側が NULL の行として 1 行残ります。`COUNT(*)` は行数を数えるので、この行も 1 と数えてしまいます。',
        examples: [
          {
            sql: `SELECT u.id, u.name,
  COUNT(*)    AS count_star,
  COUNT(o.id) AS count_order_id
FROM users AS u
LEFT JOIN orders AS o ON o.user_id = u.id
WHERE u.id IN (10, 11)
GROUP BY u.id, u.name
ORDER BY u.id;`,
            rows: 2,
          },
        ],
        after:
          '注文のない会員 10 は、`COUNT(*)` では 1、`COUNT(o.id)` では 0 になります。LEFT JOIN の件数は、**右のテーブルの、NULL にならない列（主キーなど）を数える**のが定石です。',
      },
      {
        heading: '右のテーブルの条件を WHERE に書くと、INNER JOIN と同じになる',
        body: '今度は「会員ごとの、発送済み（`shipped`）の注文数」を、0 件の会員も含めて出します。発送済みの条件を `WHERE` に書くと、会員が減ってしまいます。',
        examples: [
          {
            label: 'ng',
            caption: 'WHERE で右側の列を条件にすると、NULL の行が消える',
            sql: `SELECT u.id, u.name, COUNT(o.id) AS shipped_count
FROM users AS u
LEFT JOIN orders AS o ON o.user_id = u.id
WHERE o.status = 'shipped'
GROUP BY u.id, u.name
ORDER BY shipped_count, u.id;`,
            rows: 11,
          },
          {
            label: 'ok',
            caption: '右側の条件は ON に書く',
            sql: `SELECT u.id, u.name, COUNT(o.id) AS shipped_count
FROM users AS u
LEFT JOIN orders AS o ON o.user_id = u.id AND o.status = 'shipped'
GROUP BY u.id, u.name
ORDER BY shipped_count, u.id;`,
            rows: 20,
          },
        ],
        after:
          '`WHERE` は結合が終わったあとに評価されます。相手がいない行は `o.status` が NULL なので、`o.status = \'shipped\'` を満たさずに消えます。その結果、20 人のはずが 11 人になります。**右のテーブルの条件は ON に、左のテーブルの条件は WHERE に**書き分けましょう。',
      },
      {
        heading: '相手がいない行を探す：LEFT JOIN と IS NULL',
        body: 'LEFT JOIN で相手がいない行は右側が NULL になる、という性質を逆に使うと、「一度も売れていない商品」のような行を探せます。',
        examples: [
          {
            sql: `SELECT p.id, p.name
FROM products AS p
LEFT JOIN order_items AS oi ON oi.product_id = p.id
WHERE oi.id IS NULL
ORDER BY p.id;`,
            rows: 2,
          },
        ],
        after:
          '`IS NULL` で調べる列は、右のテーブルで本来 NULL にならない列（主キーなど）を選びます。同じことは `NOT EXISTS` でも書けます（[サブクエリ](/tips/subquery/) を参照）。',
      },
    ],
    summary: [
      'INNER JOIN は両方にある行だけ、LEFT JOIN は左の行をすべて残す',
      'LEFT JOIN の件数は COUNT(*) ではなく COUNT(右側の主キー) で数える',
      '右のテーブルの条件は ON に書く。WHERE に書くと INNER JOIN と同じ結果になる',
      '「相手がいない行」は LEFT JOIN して右側の主キーが IS NULL の行',
    ],
    tags: ['LEFT JOIN'],
  },

  // ───────────────────────────── 自己結合
  {
    slug: 'self-join',
    name: '自己結合',
    title: '自己結合（セルフジョイン）の書き方：社員と上司・親カテゴリ',
    description:
      'SQL の自己結合（同じテーブル同士の JOIN）の書き方を、社員と上司、カテゴリと親カテゴリの例で解説します。別名の付け方、結合条件の向きの間違い、同じテーブルの行どうしのペアの作り方まで。',
    intro:
      '自己結合は、同じテーブルに 2 つの別名を付けて、自分自身と結合する書き方です。社員と上司、カテゴリと親カテゴリのように、**同じテーブルの行どうしが参照し合う**データで使います。情報処理試験でもよく出題されます。ここでは社員・部署のサンプルデータ（`employees`）を使います。',
    sections: [
      {
        heading: '基本の形：社員と上司の名前を並べる',
        body: '`employees` には、上司の社員 ID が `manager_id` 列に入っています。社員を表す `e` と、上司を表す `m` の 2 つの別名を付けて結合します。',
        examples: [
          {
            dataset: 'company',
            sql: `SELECT e.id, e.name, m.name AS manager_name
FROM employees AS e
LEFT JOIN employees AS m ON m.id = e.manager_id
ORDER BY e.id;`,
            rows: 25,
          },
        ],
        after:
          '社長（上司がいない社員）は `manager_id` が NULL です。`INNER JOIN` にすると社長が結果から消えるので、全員を出すなら `LEFT JOIN` にします。',
      },
      {
        heading: '結合条件の向きを間違えると、部下が出てくる',
        body: '自己結合でいちばん多い間違いは、ON の向きの取り違えです。「`m` は `e` の上司」なら、`m.id = e.manager_id`（上司の ID = 社員が持つ上司 ID）です。',
        examples: [
          {
            label: 'ng',
            dataset: 'company',
            caption: '向きが逆。社員ごとに「部下」の名前が出て、行も増える',
            sql: `SELECT e.id, e.name, m.name AS manager_name
FROM employees AS e
LEFT JOIN employees AS m ON m.manager_id = e.id
ORDER BY e.id, m.id;`,
            rows: 35,
          },
        ],
        after:
          '書く前に「どちらの別名が何の役割か」を決め、**主キー（`id`）の側が参照される側**だと確かめると間違えません。結果の行数が元のテーブルより増えたら、向きを疑いましょう。',
      },
      {
        heading: '階層データ：カテゴリと親カテゴリ',
        body: '同じ形で、`categories` の `parent_id` から親カテゴリの名前を引けます。最上位のカテゴリは親がないので、LEFT JOIN で NULL になります。',
        examples: [
          {
            sql: `SELECT c.id, c.name, p.name AS parent_name
FROM categories AS c
LEFT JOIN categories AS p ON p.id = c.parent_id
ORDER BY c.id;`,
            rows: 8,
          },
        ],
        after:
          '自己結合 1 回でたどれるのは 1 段だけです。「上司の上司」なら 2 回結合します。何段あるか分からない階層を全部たどるには、再帰 CTE（`WITH RECURSIVE`）を使います（[WITH 句（CTE）](/tips/cte/) を参照）。',
      },
      {
        heading: '同じテーブルの行どうしのペアを作る',
        body: '「同じ日に入社した社員のペア」のように、行どうしを組み合わせるときにも自己結合を使います。`a.id < b.id` が大事です。',
        examples: [
          {
            dataset: 'company',
            sql: `SELECT a.name AS name_a, b.name AS name_b, a.hired_at
FROM employees AS a
JOIN employees AS b ON b.hired_at = a.hired_at AND a.id < b.id
ORDER BY a.hired_at, a.id, b.id;`,
          },
        ],
        after:
          '条件が `a.hired_at = b.hired_at` だけだと、自分自身との組み合わせ（A と A）が出てきます。`a.id <> b.id` にしても、A と B、B と A の両方が出て二重になります。`a.id < b.id` にすると、1 つのペアが 1 回だけ出ます。',
      },
    ],
    summary: [
      '同じテーブルに別名を 2 つ付け、役割（部下・上司など）を先に決める',
      '「m が e の上司」なら ON m.id = e.manager_id。向きを間違えると部下が出て行が増える',
      '上司や親がいない行も出すなら LEFT JOIN',
      'ペアを作るときは a.id < b.id で、自分自身との組み合わせと重複を除く',
    ],
    tags: ['自己結合'],
  },

  // ───────────────────────────── サブクエリ
  {
    slug: 'subquery',
    name: 'サブクエリ',
    title: 'サブクエリの使い方：IN・EXISTS・相関サブクエリの使い分け',
    description:
      'SQL のサブクエリ（副問い合わせ）の種類と使い分け。値を 1 つ返すスカラーサブクエリ、IN、相関サブクエリ、EXISTS・NOT EXISTS を、よくあるエラーや JOIN との違いも含めて実行結果つきで解説します。',
    intro:
      'サブクエリは、SQL の中に入れた別の SELECT 文です。「平均価格より高い商品」のように、別に計算した結果を条件に使いたいときに使います。返す結果の形（1 つの値か、複数の行か）と、外側の行を参照するかどうかで使い方が変わります。',
    sections: [
      {
        heading: '値を 1 つ返す：スカラーサブクエリ',
        body: '括弧の中の SELECT が 1 行 1 列の値を返すなら、その値を普通の値と同じように使えます。次の例は、全商品の平均価格より高い商品です。',
        examples: [
          {
            sql: `SELECT id, name, price
FROM products
WHERE price > (SELECT AVG(price) FROM products)
ORDER BY price DESC, id;`,
          },
        ],
      },
      {
        heading: '複数行を返すなら = ではなく IN',
        body: 'サブクエリが複数行を返すのに `=` で比べると、エラーになります。「キャンセルした注文がある会員」を探す例です。',
        examples: [
          {
            label: 'ng',
            caption: 'キャンセルした注文は複数あるので、= では比べられない',
            sql: `SELECT id, name
FROM users
WHERE id = (SELECT user_id FROM orders WHERE status = 'cancelled');`,
            error: true,
          },
          {
            label: 'ok',
            sql: `SELECT id, name
FROM users
WHERE id IN (SELECT user_id FROM orders WHERE status = 'cancelled')
ORDER BY id;`,
          },
        ],
        after:
          'テスト用の少ないデータではたまたま 1 行しか返らず、本番データで初めてエラーになる、ということも起きます。1 行になると言い切れないなら `IN` を使います。',
      },
      {
        heading: 'IN と JOIN の違い：JOIN は行が重複する',
        body: '「ノイズキャンセリングヘッドホン（商品 5）を買った会員」を出します。JOIN でも書けますが、同じ会員が何度も買っていると、その回数だけ行が出ます。',
        examples: [
          {
            label: 'ng',
            caption: 'JOIN だと、2 回以上買った会員が重複する',
            sql: `SELECT u.id, u.name
FROM users AS u
JOIN orders AS o ON o.user_id = u.id
JOIN order_items AS oi ON oi.order_id = o.id
WHERE oi.product_id = 5
ORDER BY u.id;`,
          },
          {
            label: 'ok',
            caption: 'IN なら、条件に合う会員が 1 回ずつ出る',
            sql: `SELECT id, name
FROM users
WHERE id IN (
  SELECT o.user_id
  FROM orders AS o
  JOIN order_items AS oi ON oi.order_id = o.id
  WHERE oi.product_id = 5
)
ORDER BY id;`,
          },
        ],
        after: '「条件に合うものがあるか」だけを知りたいときは、JOIN よりも `IN` や `EXISTS` のほうが意図どおりの結果になります。',
      },
      {
        heading: '外側の行ごとに計算する：相関サブクエリ',
        body: 'サブクエリの中から外側のテーブルの列を参照すると、外側の行ごとに計算されるサブクエリになります。次の例は「自分のカテゴリの平均価格より高い商品」です。',
        examples: [
          {
            sql: `SELECT p.id, p.name, p.category_id, p.price
FROM products AS p
WHERE p.price > (
  SELECT AVG(p2.price)
  FROM products AS p2
  WHERE p2.category_id = p.category_id
)
ORDER BY p.category_id, p.id;`,
          },
        ],
        after:
          '内側と外側で同じテーブルを使うときは、`p` と `p2` のように別名を分けます。別名を付け忘れると、`category_id = category_id` のように内側の列どうしの比較になり、全体の平均と比べたのと同じ結果になってしまいます。同じことは、ウィンドウ関数（`AVG(price) OVER (PARTITION BY category_id)`）でも書けます。',
      },
      {
        heading: 'あるか・ないか：EXISTS と NOT EXISTS',
        body: '`EXISTS` は、サブクエリが 1 行でも返せば真になります。「注文が 1 件もない会員」なら `NOT EXISTS` を使います。',
        examples: [
          {
            sql: `SELECT u.id, u.name
FROM users AS u
WHERE NOT EXISTS (
  SELECT 1 FROM orders AS o WHERE o.user_id = u.id
)
ORDER BY u.id;`,
            rows: 6,
          },
        ],
        after:
          '`NOT IN (SELECT ...)` でも書けそうに見えますが、サブクエリの結果に NULL が 1 つでも混ざると、1 行も返らなくなります。「ないもの」を探すときは `NOT EXISTS` を選ぶのが安全です（[NULL の扱い](/tips/null/) で実例を見られます）。',
      },
      {
        heading: 'FROM 句のサブクエリ',
        body: 'FROM 句にサブクエリを書くと、その結果を表のように扱えます。PostgreSQL 16 以降は別名を省略できますが、MySQL などでは別名が必須なので、付けておくと安全です。入れ子が深くなるときは、[WITH 句（CTE）](/tips/cte/) で書くと読みやすくなります。',
      },
    ],
    summary: [
      '1 行 1 列を返すサブクエリは、値として使える（スカラーサブクエリ）',
      '複数行を返すなら = ではなく IN',
      '「あるか」だけを知りたいなら、行が重複する JOIN より IN や EXISTS',
      '外側の行を参照する相関サブクエリは、内と外で別名を分ける',
      '「ないもの」を探すなら NOT IN ではなく NOT EXISTS',
    ],
    tags: ['サブクエリ', '相関サブクエリ', 'スカラーサブクエリ', 'EXISTS', 'NOT EXISTS'],
  },

  // ───────────────────────────── CTE
  {
    slug: 'cte',
    name: 'WITH 句（CTE）',
    title: 'WITH 句（CTE）の使い方：サブクエリを読みやすく書く',
    description:
      'SQL の WITH 句（CTE・共通テーブル式）の使い方。入れ子のサブクエリを上から読める形に書き直す方法、複数の CTE のつなぎ方、再帰 CTE（WITH RECURSIVE）で階層をたどる方法を、実行結果つきで解説します。',
    intro:
      'WITH 句（CTE、共通テーブル式）は、クエリの途中結果に名前を付けて、あとから表のように参照できる書き方です。サブクエリを何段も入れ子にする代わりに、**上から順に読める形**で書けます。集計した結果をさらに集計・結合するときや、面接で複雑なクエリを書くときに役立ちます。',
    sections: [
      {
        heading: '基本の形',
        body: '`WITH 名前 AS (SELECT ...)` で途中結果を定義し、そのあとの本体の SELECT で、テーブルと同じように使います。次の例は、会員ごとの購入額を出してから、上位 3 名の名前を付けて出します。',
        examples: [
          {
            sql: `WITH totals AS (
  SELECT o.user_id, SUM(oi.quantity * oi.unit_price) AS total
  FROM orders AS o
  JOIN order_items AS oi ON oi.order_id = o.id
  WHERE o.status <> 'cancelled'
  GROUP BY o.user_id
)
SELECT u.name, t.total
FROM totals AS t
JOIN users AS u ON u.id = t.user_id
ORDER BY t.total DESC, u.id
LIMIT 3;`,
            rows: 3,
          },
        ],
        after:
          '同じクエリを FROM 句のサブクエリで書くこともできますが、`totals` の中身を読んでから本体を読む、という順に読めるのが CTE の利点です。',
      },
      {
        heading: '複数の CTE をつなげる',
        body: 'カンマで区切って CTE を並べると、後の CTE から前の CTE を参照できます。「月別の売上」を出してから「月の平均を上回った月」を探す例です。',
        examples: [
          {
            sql: `WITH monthly AS (
  SELECT TO_CHAR(o.ordered_at, 'YYYY-MM') AS month,
         SUM(oi.quantity * oi.unit_price) AS sales
  FROM orders AS o
  JOIN order_items AS oi ON oi.order_id = o.id
  WHERE o.status <> 'cancelled'
  GROUP BY TO_CHAR(o.ordered_at, 'YYYY-MM')
),
average AS (
  SELECT AVG(sales) AS avg_sales FROM monthly
)
SELECT m.month, m.sales
FROM monthly AS m, average AS a
WHERE m.sales > a.avg_sales
ORDER BY m.month;`,
          },
        ],
        after:
          '書くときは、CTE を 1 つ書くたびに `SELECT * FROM monthly;` のように中身を確かめながら進めると、どこで間違えたかがすぐに分かります。',
      },
      {
        heading: '先に集計してから結合する',
        body: '注文数と購入額のように、別々の粒度で集計した結果を並べたいとき、全部を JOIN してから集計すると数が膨らみます（[GROUP BY と集計](/tips/group-by/) を参照）。CTE でそれぞれ先に集計し、最後に結合すると正しく出せます。',
        examples: [
          {
            sql: `WITH order_counts AS (
  SELECT user_id, COUNT(*) AS order_count
  FROM orders
  WHERE status <> 'cancelled'
  GROUP BY user_id
),
item_totals AS (
  SELECT o.user_id, SUM(oi.quantity) AS item_count
  FROM orders AS o
  JOIN order_items AS oi ON oi.order_id = o.id
  WHERE o.status <> 'cancelled'
  GROUP BY o.user_id
)
SELECT c.user_id, c.order_count, t.item_count
FROM order_counts AS c
JOIN item_totals AS t ON t.user_id = c.user_id
ORDER BY c.order_count DESC, c.user_id;`,
          },
        ],
      },
      {
        heading: '階層をたどる：WITH RECURSIVE',
        body: '`WITH RECURSIVE` を使うと、CTE が自分自身を参照して、何段あるか分からない階層をたどれます。次の例は、開発部の部長（社員 3）の部下を、孫の代まで全員出します。',
        examples: [
          {
            dataset: 'company',
            sql: `WITH RECURSIVE subordinates AS (
  SELECT id, name, manager_id, 1 AS depth
  FROM employees
  WHERE manager_id = 3
  UNION ALL
  SELECT e.id, e.name, e.manager_id, s.depth + 1
  FROM employees AS e
  JOIN subordinates AS s ON e.manager_id = s.id
)
SELECT id, name, depth
FROM subordinates
ORDER BY depth, id;`,
          },
        ],
        after:
          '1 つ目の SELECT が出発点、`UNION ALL` のあとの SELECT が「1 段下をたどる」処理です。新しい行が出なくなったところで止まります。',
      },
    ],
    summary: [
      'WITH 名前 AS (...) で途中結果に名前を付け、本体の SELECT で表のように使う',
      'カンマで複数並べられ、後の CTE から前の CTE を参照できる',
      '粒度の違う集計は、CTE で先に集計してから結合する',
      '何段あるか分からない階層は WITH RECURSIVE でたどる',
    ],
    tags: ['CTE', 'WITH'],
  },

  // ───────────────────────────── NULL
  {
    slug: 'null',
    name: 'NULL の扱い',
    title: 'SQL の NULL の扱い：= NULL・NOT IN・COUNT・並び順の落とし穴',
    description:
      'SQL の NULL の扱いと、よくある落とし穴をまとめました。= NULL が使えない理由、<> で NULL の行が消える、NOT IN が 1 行も返さない、COALESCE での置き換え、ORDER BY での NULL の位置を実行結果つきで解説します。',
    intro:
      'NULL は「値がない（分からない）」ことを表す特別な値です。NULL との比較は真でも偽でもない「不明」になり、WHERE では不明の行が取り除かれます。このしくみを知らないと、**エラーにならないまま行が消える**ので、SQL で最も間違えやすいポイントの 1 つです。',
    sections: [
      {
        heading: '= NULL では見つからない',
        body: '都道府県が未登録の会員を探します。`= NULL` の比較は常に「不明」になるので、1 行も返りません。',
        examples: [
          {
            label: 'ng',
            sql: `SELECT id, name
FROM users
WHERE prefecture = NULL;`,
            rows: 0,
          },
          {
            label: 'ok',
            sql: `SELECT id, name
FROM users
WHERE prefecture IS NULL
ORDER BY id;`,
            rows: 2,
          },
        ],
      },
      {
        heading: '<> でも NULL の行は出てこない',
        body: '「東京都以外の会員」を `<>` で探すと、都道府県が未登録の会員も消えます。NULL と `\'東京都\'` の比較も「不明」だからです。',
        examples: [
          {
            label: 'ng',
            caption: '都道府県が未登録の会員（id 9 と 14）が含まれない',
            sql: `SELECT id, name, prefecture
FROM users
WHERE prefecture <> '東京都'
ORDER BY id;`,
          },
          {
            label: 'ok',
            caption: 'NULL も含めるなら、明示的に書く',
            sql: `SELECT id, name, prefecture
FROM users
WHERE prefecture <> '東京都' OR prefecture IS NULL
ORDER BY id;`,
          },
        ],
        after:
          'PostgreSQL では `prefecture IS DISTINCT FROM \'東京都\'` とも書けます。NULL を普通の値のように比べる演算子です（MySQL では `NOT (prefecture <=> \'東京都\')`）。',
      },
      {
        heading: 'NOT IN は NULL が 1 つあると 1 行も返さない',
        body: '「部下がいない社員」を探します。上司の ID の一覧に入っていない社員、と考えて `NOT IN` で書くと、結果は 0 行になります。',
        examples: [
          {
            label: 'ng',
            dataset: 'company',
            caption: 'manager_id には社長の NULL が含まれる',
            sql: `SELECT id, name
FROM employees
WHERE id NOT IN (SELECT manager_id FROM employees)
ORDER BY id;`,
            rows: 0,
          },
          {
            label: 'ok',
            dataset: 'company',
            sql: `SELECT e.id, e.name
FROM employees AS e
WHERE NOT EXISTS (
  SELECT 1 FROM employees AS s WHERE s.manager_id = e.id
)
ORDER BY e.id;`,
            rows: 11,
          },
        ],
        after:
          '`id NOT IN (2, 3, NULL)` は `id <> 2 AND id <> 3 AND id <> NULL` という意味です。最後の `id <> NULL` が常に「不明」なので、全体が真になる行がなくなります。サブクエリに `WHERE manager_id IS NOT NULL` を足しても直せますが、**「ないもの」を探すなら NOT EXISTS**と決めておくほうが安全です。',
      },
      {
        heading: '集計関数は NULL を無視する',
        body: '`SUM`・`AVG`・`COUNT(列)` は NULL の行を飛ばして計算します。一方で、LEFT JOIN で相手がいないグループの `SUM` は、0 ではなく NULL になります。`COALESCE` で 0 に置き換えます。',
        examples: [
          {
            sql: `SELECT c.id, c.name,
  SUM(oi.quantity * oi.unit_price)              AS sales,
  COALESCE(SUM(oi.quantity * oi.unit_price), 0) AS sales_or_zero
FROM categories AS c
LEFT JOIN products AS p ON p.category_id = c.id
LEFT JOIN order_items AS oi ON oi.product_id = p.id
GROUP BY c.id, c.name
ORDER BY c.id;`,
            rows: 8,
          },
        ],
        after:
          '`COALESCE(a, b, ...)` は、引数のうち最初の NULL でない値を返します。NULL を含む足し算（`price + NULL`）も結果が NULL になるので、計算の前に置き換えるときにも使います。',
      },
      {
        heading: 'ORDER BY での NULL の位置はデータベースで違う',
        body: 'PostgreSQL では、NULL は「どの値よりも大きい」扱いで、昇順なら最後、**降順なら先頭**に来ます。生年月日の新しい順に並べると、未登録の会員が先頭に来てしまいます。',
        examples: [
          {
            label: 'ng',
            caption: '降順だと NULL が先頭に来る（PostgreSQL）',
            sql: `SELECT id, name, birth_date
FROM users
ORDER BY birth_date DESC, id
LIMIT 4;`,
            rows: 4,
          },
          {
            label: 'ok',
            caption: 'NULLS LAST で最後に回す',
            sql: `SELECT id, name, birth_date
FROM users
ORDER BY birth_date DESC NULLS LAST, id
LIMIT 4;`,
            rows: 4,
          },
        ],
        after:
          'MySQL は逆で、NULL を「最も小さい」扱いにします。`NULLS LAST` も使えないので、`ORDER BY birth_date IS NULL, birth_date DESC` のように書きます。',
      },
    ],
    summary: [
      'NULL との比較（=、<> など）は「不明」になり、WHERE では行が消える',
      'NULL の判定は IS NULL / IS NOT NULL',
      'NOT IN は NULL が 1 つあると 1 行も返さない。「ないもの」は NOT EXISTS で探す',
      '集計関数は NULL を無視する。相手がいないグループの SUM は NULL なので COALESCE で 0 にする',
      'ORDER BY の NULL の位置はデータベースで違う。PostgreSQL は NULLS FIRST / LAST で指定できる',
    ],
    tags: ['IS NULL', 'NULL', 'COALESCE'],
  },

  // ───────────────────────────── 日付
  {
    slug: 'date',
    name: '日付の扱い',
    title: 'SQL の日付の扱い：期間の絞り込みと月別集計（PostgreSQL・MySQL）',
    description:
      'SQL で日付を扱う書き方をまとめました。期間の絞り込みで BETWEEN を避ける理由、TO_CHAR・DATE_TRUNC・EXTRACT での月別・曜日別の集計、日数の計算、PostgreSQL と MySQL の関数の違いを解説します。',
    intro:
      '期間で絞り込む、月ごとに集計するといった日付の処理は、売上分析やログ集計で毎日のように使います。日付の関数は**データベースごとの違いがとくに大きい**分野なので、ここでは PostgreSQL の書き方を中心に、MySQL での書き方も併せて紹介します。',
    sections: [
      {
        heading: '期間は「以上・未満」で絞り込む',
        body: '2025 年 3 月の注文を取り出します。月末の日付を書く代わりに、「3 月 1 日以上、4 月 1 日未満」と書くのがおすすめです。',
        examples: [
          {
            sql: `SELECT id, user_id, ordered_at
FROM orders
WHERE ordered_at >= '2025-03-01' AND ordered_at < '2025-04-01'
ORDER BY id;`,
          },
        ],
        after:
          '`BETWEEN \'2025-03-01\' AND \'2025-03-31\'` でも、列が日付（`date`）型なら同じ結果です。ところが、列が時刻を含む（`timestamp`）型だと、3 月 31 日の 0 時より後の行が漏れます。次の例で確かめられます。',
      },
      {
        heading: 'BETWEEN と時刻の落とし穴',
        body: '`\'2025-03-31\'` を時刻と比べると、`2025-03-31 00:00:00` として扱われます。そのため、3 月 31 日の 15 時は範囲に入りません。',
        examples: [
          {
            sql: `SELECT
  TIMESTAMP '2025-03-31 15:00' BETWEEN '2025-03-01' AND '2025-03-31' AS between_result,
  TIMESTAMP '2025-03-31 15:00' >= '2025-03-01'
    AND TIMESTAMP '2025-03-31 15:00' < '2025-04-01'                 AS half_open_result;`,
            rows: 1,
          },
        ],
        after: '「以上・未満」で書いておけば、列の型が日付でも時刻でも同じ書き方で正しく絞り込めます。',
      },
      {
        heading: '月別に集計する：TO_CHAR と DATE_TRUNC',
        body: '月ごとにまとめるには、日付を「年-月」の形にそろえてから `GROUP BY` します。PostgreSQL では `TO_CHAR` で文字列にするか、`DATE_TRUNC` で月初の日時に切り捨てます。',
        examples: [
          {
            sql: `SELECT TO_CHAR(ordered_at, 'YYYY-MM') AS month, COUNT(*) AS order_count
FROM orders
GROUP BY TO_CHAR(ordered_at, 'YYYY-MM')
ORDER BY month;`,
            rows: 9,
          },
        ],
        after:
          '`DATE_TRUNC(\'month\', ordered_at)` は `2025-03-01 00:00:00` のような日時を返します。並べ替えや、さらに日付の計算をするなら `DATE_TRUNC`、画面に出す形にするなら `TO_CHAR` が便利です。注文のない月は結果に出てこない点にも注意しましょう（0 件の月も出すには、月の一覧を作ってから LEFT JOIN します）。',
      },
      {
        heading: '年・月・曜日を取り出す：EXTRACT',
        body: '`EXTRACT(項目 FROM 日付)` で、年（`YEAR`）、月（`MONTH`）、曜日（`DOW`）などを数値で取り出せます。`DOW` は日曜が 0、土曜が 6 です。次の例は、曜日ごとの注文数です。',
        examples: [
          {
            sql: `SELECT EXTRACT(DOW FROM ordered_at) AS day_of_week, COUNT(*) AS order_count
FROM orders
GROUP BY EXTRACT(DOW FROM ordered_at)
ORDER BY day_of_week;`,
          },
        ],
      },
      {
        heading: '日数の計算',
        body: 'PostgreSQL では、日付（`date`）どうしを引き算すると日数（整数）になります。次の例は、2 回以上注文した会員の、最初の注文から最後の注文までの日数です。',
        examples: [
          {
            sql: `SELECT user_id,
  MIN(ordered_at) AS first_ordered_at,
  MAX(ordered_at) AS last_ordered_at,
  MAX(ordered_at) - MIN(ordered_at) AS days_between
FROM orders
GROUP BY user_id
HAVING COUNT(*) >= 2
ORDER BY days_between DESC, user_id;`,
          },
        ],
        after:
          '日付に期間を足すには `ordered_at + INTERVAL \'1 month\'` のように書きます。今日の日付は `CURRENT_DATE` です。',
      },
      {
        heading: 'PostgreSQL と MySQL の書き方の違い',
        body: `よく使う処理の書き方を並べます。EXTRACT は両方で使えます。

| やりたいこと | PostgreSQL | MySQL |
| --- | --- | --- |
| 「年-月」の文字列にする | \`TO_CHAR(d, 'YYYY-MM')\` | \`DATE_FORMAT(d, '%Y-%m')\` |
| 月初に切り捨てる | \`DATE_TRUNC('month', d)\` | \`DATE_FORMAT(d, '%Y-%m-01')\` |
| 2 つの日付の差（日数） | \`d1 - d2\` | \`DATEDIFF(d1, d2)\` |
| 1 か月後 | \`d + INTERVAL '1 month'\` | \`d + INTERVAL 1 MONTH\` |
| 曜日 | \`EXTRACT(DOW FROM d)\`（日曜 = 0） | \`DAYOFWEEK(d)\`（日曜 = 1） |`,
      },
    ],
    summary: [
      '期間は BETWEEN ではなく「>= 開始 AND < 終了の翌日」で書く',
      '月別の集計は TO_CHAR か DATE_TRUNC でそろえてから GROUP BY',
      '年・月・曜日は EXTRACT で取り出す（DOW は日曜が 0）',
      '日付の関数はデータベースごとの違いが大きい。PostgreSQL と MySQL で書き方を確かめる',
    ],
    tags: ['日付', 'EXTRACT', 'TO_CHAR'],
  },

  // ───────────────────────────── 順位付け
  {
    slug: 'ranking',
    name: 'RANK・ROW_NUMBER',
    title: 'RANK・DENSE_RANK・ROW_NUMBER の違いと使い分け',
    description:
      'SQL のウィンドウ関数 RANK・DENSE_RANK・ROW_NUMBER の違いと使い分け。同順位の扱い、PARTITION BY でのグループごとの順位、上位 N 件の取り出し方、WHERE で使えない理由を実行結果つきで解説します。',
    intro:
      'グループごとの順位や「各会員の最新の注文」を求めるには、ウィンドウ関数の `RANK`・`DENSE_RANK`・`ROW_NUMBER` を使います。面接でとくによく出る形で、**3 つの違いを説明できるか**もよく問われます。',
    sections: [
      {
        heading: '3 つの違いは「同じ値のとき」だけ',
        body: 'ビジネス書（カテゴリ 7）の商品を、価格の高い順に順位付けします。3,280 円の商品が 2 つあるところで、3 つの関数の結果が分かれます。',
        examples: [
          {
            sql: `SELECT name, price,
  ROW_NUMBER() OVER (ORDER BY price DESC, id) AS row_num,
  RANK()       OVER (ORDER BY price DESC)     AS rnk,
  DENSE_RANK() OVER (ORDER BY price DESC)     AS dense_rnk
FROM products
WHERE category_id = 7
ORDER BY price DESC, id;`,
            rows: 3,
          },
        ],
        after: `- \`ROW_NUMBER\`：同じ値でも 1, 2, 3 と必ず別の番号を振る
- \`RANK\`：同じ値は同じ順位にして、次の順位を飛ばす（1, 1, 3）
- \`DENSE_RANK\`：同じ値は同じ順位にして、次の順位を飛ばさない（1, 1, 2）

\`ROW_NUMBER\` は同じ値のどちらを先にするかが決まらないので、\`id\` のような一意な列を \`ORDER BY\` に足して、結果が毎回同じになるようにします。`,
      },
      {
        heading: 'PARTITION BY でグループごとに順位を付ける',
        body: '`OVER` の中に `PARTITION BY` を書くと、グループごとに 1 位から数え直します。`GROUP BY` と違って、行はまとめられずにそのまま残ります。',
        examples: [
          {
            sql: `SELECT category_id, name, price,
  RANK() OVER (PARTITION BY category_id ORDER BY price DESC) AS rank_in_category
FROM products
ORDER BY category_id, rank_in_category, id;`,
            rows: 15,
          },
        ],
      },
      {
        heading: '順位で絞り込むには、サブクエリか CTE で包む',
        body: '「部署ごとの給与トップの社員」を求めます。ウィンドウ関数は SELECT の段階で計算されるので、`WHERE` には書けません。',
        examples: [
          {
            label: 'ng',
            dataset: 'company',
            sql: `SELECT department_id, name, salary
FROM employees
WHERE RANK() OVER (PARTITION BY department_id ORDER BY salary DESC) = 1;`,
            error: true,
          },
          {
            label: 'ok',
            dataset: 'company',
            caption: 'CTE で順位を付けてから、外側で絞り込む',
            sql: `WITH ranked AS (
  SELECT department_id, name, salary,
    RANK() OVER (PARTITION BY department_id ORDER BY salary DESC) AS rnk
  FROM employees
  WHERE department_id IS NOT NULL
)
SELECT department_id, name, salary
FROM ranked
WHERE rnk = 1
ORDER BY department_id;`,
          },
        ],
        after:
          '`HAVING` にも書けません。ウィンドウ関数の結果で絞り込むときは、いったんサブクエリか CTE で順位を列にしてから、外側の `WHERE` で条件を書きます。',
      },
      {
        heading: '各グループから 1 件だけ取る：ROW_NUMBER',
        body: '「各会員の最新の注文を 1 件」のように、同じ値があっても必ず 1 件に絞りたいときは `ROW_NUMBER` を使います。会員 2 のように同じ日に複数の注文がある場合に備えて、`id` でも並べて順番を確定させます。',
        examples: [
          {
            sql: `WITH numbered AS (
  SELECT user_id, id AS order_id, ordered_at,
    ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY ordered_at DESC, id DESC) AS rn
  FROM orders
)
SELECT user_id, order_id, ordered_at
FROM numbered
WHERE rn = 1
ORDER BY user_id;`,
            rows: 14,
          },
        ],
        after: `使い分けの目安は次のとおりです。

- **必ず 1 件に絞る**（最新の 1 件、重複の削除）→ \`ROW_NUMBER\`
- **同点も含めて上位 N 位まで**（売上トップ 3 の商品）→ \`RANK\`
- **値の段階で数える**（2 番目に高い給与）→ \`DENSE_RANK\`

ウィンドウ関数全体は、[ウィンドウ関数コース](/courses/window/) で累計や前月比と一緒に練習できます。`,
      },
    ],
    summary: [
      'ROW_NUMBER は必ず連番、RANK は同順位のあと飛ばす、DENSE_RANK は飛ばさない',
      'PARTITION BY でグループごとに数え直す。行はまとめられない',
      'ウィンドウ関数は WHERE・HAVING に書けない。サブクエリか CTE で包んでから絞り込む',
      'ROW_NUMBER は一意な列も ORDER BY に足して、結果を確定させる',
    ],
    tags: ['RANK', 'DENSE_RANK', 'ROW_NUMBER'],
  },
];

export const TIP_BY_SLUG: Record<string, Tip> = Object.fromEntries(TIPS.map((t) => [t.slug, t]));

/** Tips を作らず、コースページを入口にするタグ */
const COURSE_TAGS: Partial<Record<CourseId, string[]>> = {
  join: ['INNER JOIN', 'JOIN', '多テーブル結合', '複数テーブル結合'],
  window: ['ウィンドウ関数', 'PARTITION BY', 'SUM OVER', 'LAG', '累計', '前月比'],
  exam: [
    '試験対策',
    '基本情報',
    '基本情報 SQL',
    '応用情報',
    '応用情報 SQL',
    'データベーススペシャリスト',
    'データベーススペシャリスト SQL',
  ],
};

const TAG_HREF = new Map<string, string>([
  ...TIPS.flatMap((t) => t.tags.map((tag) => [tag, `/tips/${t.slug}/`] as const)),
  ...Object.entries(COURSE_TAGS).flatMap(([course, tags]) =>
    (tags ?? []).map((tag) => [tag, `/courses/${course}/`] as const),
  ),
]);

/** タグから、その Tips（またはコース）のページの URL を返す。対応するページがなければ undefined */
export function tagHref(tag: string): string | undefined {
  return TAG_HREF.get(tag);
}

/** Tips に属する問題かどうか */
export function matchesTip(tip: Tip, tags: readonly string[]): boolean {
  return tags.some((t) => tip.tags.includes(t));
}
