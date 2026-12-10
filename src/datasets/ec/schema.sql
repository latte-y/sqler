-- EC サイトのデータセット
CREATE TABLE users (
  id          INTEGER PRIMARY KEY,
  name        VARCHAR(50) NOT NULL,
  email       VARCHAR(100) NOT NULL UNIQUE,
  prefecture  VARCHAR(10),
  birth_date  DATE,
  created_at  DATE NOT NULL
);

CREATE TABLE categories (
  id         INTEGER PRIMARY KEY,
  name       VARCHAR(50) NOT NULL,
  parent_id  INTEGER REFERENCES categories (id)
);

CREATE TABLE products (
  id           INTEGER PRIMARY KEY,
  name         VARCHAR(100) NOT NULL,
  category_id  INTEGER NOT NULL REFERENCES categories (id),
  price        INTEGER NOT NULL,
  created_at   DATE NOT NULL
);

CREATE TABLE orders (
  id          INTEGER PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users (id),
  ordered_at  DATE NOT NULL,
  status      VARCHAR(20) NOT NULL CHECK (status IN ('paid', 'shipped', 'cancelled'))
);

CREATE TABLE order_items (
  id          INTEGER PRIMARY KEY,
  order_id    INTEGER NOT NULL REFERENCES orders (id),
  product_id  INTEGER NOT NULL REFERENCES products (id),
  quantity    INTEGER NOT NULL,
  unit_price  INTEGER NOT NULL
);

COMMENT ON TABLE users IS '会員。EC サイトに登録しているユーザー';
COMMENT ON COLUMN users.id IS '会員ID（主キー）';
COMMENT ON COLUMN users.name IS '氏名';
COMMENT ON COLUMN users.email IS 'メールアドレス（重複不可）';
COMMENT ON COLUMN users.prefecture IS '都道府県。未登録の会員は NULL';
COMMENT ON COLUMN users.birth_date IS '生年月日。未登録の会員は NULL';
COMMENT ON COLUMN users.created_at IS '会員登録日';

COMMENT ON TABLE categories IS '商品カテゴリ。parent_id による階層構造（最上位は parent_id が NULL）';
COMMENT ON COLUMN categories.id IS 'カテゴリID（主キー）';
COMMENT ON COLUMN categories.name IS 'カテゴリ名';
COMMENT ON COLUMN categories.parent_id IS '親カテゴリID。最上位カテゴリは NULL';

COMMENT ON TABLE products IS '商品';
COMMENT ON COLUMN products.id IS '商品ID（主キー）';
COMMENT ON COLUMN products.name IS '商品名';
COMMENT ON COLUMN products.category_id IS 'カテゴリID（categories.id）';
COMMENT ON COLUMN products.price IS '現在の販売価格（円）';
COMMENT ON COLUMN products.created_at IS '商品の登録日';

COMMENT ON TABLE orders IS '注文（ヘッダ）。1 回の購入につき 1 行';
COMMENT ON COLUMN orders.id IS '注文ID（主キー）';
COMMENT ON COLUMN orders.user_id IS '注文した会員のID（users.id）';
COMMENT ON COLUMN orders.ordered_at IS '注文日';
COMMENT ON COLUMN orders.status IS '注文状態。paid（支払い済み）/ shipped（発送済み）/ cancelled（キャンセル）';

COMMENT ON TABLE order_items IS '注文明細。1 注文に複数の商品が含まれる';
COMMENT ON COLUMN order_items.id IS '明細ID（主キー）';
COMMENT ON COLUMN order_items.order_id IS '注文ID（orders.id）';
COMMENT ON COLUMN order_items.product_id IS '商品ID（products.id）';
COMMENT ON COLUMN order_items.quantity IS '購入数量';
COMMENT ON COLUMN order_items.unit_price IS '注文時点の単価（円）。products.price と異なる場合がある';
