-- 取り込みデータセット: 基幹システムから毎日取り込んだ、整形前のデータ（データ品質チェックのコースで使う）
-- 整形前なので主キー・外部キー・CHECK などの制約がなく、重複・欠損・参照切れ・不正な値が混ざっている。
-- 品質チェックの基準日時は 2025-10-01 06:00（毎朝 6 時に前日分までを取り込む想定）。

CREATE TABLE stg_customers (
  customer_id  INTEGER,
  name         TEXT,
  email        TEXT,
  prefecture   TEXT,
  signup_date  DATE,
  loaded_at    TIMESTAMP NOT NULL
);

CREATE TABLE stg_orders (
  order_id      INTEGER,
  customer_id   INTEGER,
  order_date    DATE,
  status        TEXT,
  total_amount  INTEGER,
  loaded_at     TIMESTAMP NOT NULL
);

CREATE TABLE stg_order_items (
  order_id      INTEGER,
  line_no       INTEGER,
  product_code  TEXT,
  quantity      INTEGER,
  unit_price    INTEGER,
  loaded_at     TIMESTAMP NOT NULL
);

CREATE TABLE source_row_counts (
  table_name  TEXT NOT NULL,
  row_count   INTEGER NOT NULL
);

COMMENT ON TABLE stg_customers IS '取り込んだ顧客データ（整形前）。制約がないため、重複・欠損・形式の誤りがありうる';
COMMENT ON COLUMN stg_customers.customer_id IS '顧客ID。本来は一意だが、重複や NULL がありうる';
COMMENT ON COLUMN stg_customers.name IS '氏名';
COMMENT ON COLUMN stg_customers.email IS 'メールアドレス。未入力（NULL）や形式の誤りがありうる';
COMMENT ON COLUMN stg_customers.prefecture IS '都道府県。未入力は NULL';
COMMENT ON COLUMN stg_customers.signup_date IS '会員登録日';
COMMENT ON COLUMN stg_customers.loaded_at IS 'この行を取り込んだ日時';

COMMENT ON TABLE stg_orders IS '取り込んだ注文データ（整形前）。1 注文 1 行のはずだが、重複がありうる';
COMMENT ON COLUMN stg_orders.order_id IS '注文ID。本来は一意';
COMMENT ON COLUMN stg_orders.customer_id IS '顧客ID（stg_customers.customer_id を指すはず）。存在しない顧客や NULL がありうる';
COMMENT ON COLUMN stg_orders.order_date IS '注文日';
COMMENT ON COLUMN stg_orders.status IS '注文状態。正しい値は paid（支払済み）・shipped（発送済み）・cancelled（キャンセル）の 3 つだけ';
COMMENT ON COLUMN stg_orders.total_amount IS '注文の合計金額（円）。明細の quantity * unit_price の合計と一致するはず';
COMMENT ON COLUMN stg_orders.loaded_at IS 'この行を取り込んだ日時';

COMMENT ON TABLE stg_order_items IS '取り込んだ注文明細データ（整形前）。order_id と line_no の組で一意のはず';
COMMENT ON COLUMN stg_order_items.order_id IS '注文ID（stg_orders.order_id を指すはず）';
COMMENT ON COLUMN stg_order_items.line_no IS '注文内の明細番号（1 から）';
COMMENT ON COLUMN stg_order_items.product_code IS '商品コード';
COMMENT ON COLUMN stg_order_items.quantity IS '数量。1 以上のはず';
COMMENT ON COLUMN stg_order_items.unit_price IS '単価（円）。0 以上のはず';
COMMENT ON COLUMN stg_order_items.loaded_at IS 'この行を取り込んだ日時';

COMMENT ON TABLE source_row_counts IS '送り元のシステムが報告した、テーブルごとの送信件数（取り込んだ件数と突き合わせるために使う）';
COMMENT ON COLUMN source_row_counts.table_name IS 'テーブル名（stg_customers など）';
COMMENT ON COLUMN source_row_counts.row_count IS '送り元が送ったと報告した行数';
