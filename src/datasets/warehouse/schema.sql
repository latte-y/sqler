-- DWH データセット: 基幹システムから届いたデータ（src_ / stg_ / raw_）と、取り込み先の DWH のテーブル（dw_ / agg_ / etl_）（ETL のコースで使う）
-- 今日の取り込み日は 2025-10-01。dw_ / agg_ / etl_ のテーブルには、前日までの取り込みの結果が入っている。

-- 取り込み元 ------------------------------------------------------------

CREATE TABLE src_customers (
  customer_id  INTEGER NOT NULL,
  name         TEXT NOT NULL,
  email        TEXT,
  prefecture   TEXT,
  updated_at   TIMESTAMP NOT NULL
);

CREATE TABLE stg_customer_changes (
  change_id    INTEGER NOT NULL,
  customer_id  INTEGER NOT NULL,
  op           TEXT NOT NULL CHECK (op IN ('upsert', 'delete')),
  name         TEXT,
  email        TEXT,
  prefecture   TEXT,
  changed_at   TIMESTAMP NOT NULL
);

CREATE TABLE src_orders (
  order_id     INTEGER NOT NULL,
  customer_id  INTEGER NOT NULL,
  order_date   DATE NOT NULL,
  status       TEXT NOT NULL,
  amount       INTEGER NOT NULL,
  updated_at   TIMESTAMP NOT NULL
);

CREATE TABLE raw_store_sales (
  line_no     INTEGER NOT NULL,
  sale_date   TEXT,
  store_code  TEXT,
  amount      TEXT
);

-- 取り込み先 ------------------------------------------------------------

CREATE TABLE dw_customers (
  customer_id  INTEGER PRIMARY KEY,
  name         TEXT NOT NULL,
  email        TEXT,
  prefecture   TEXT,
  is_deleted   BOOLEAN NOT NULL DEFAULT false,
  updated_at   TIMESTAMP NOT NULL
);

CREATE TABLE dw_customer_history (
  customer_id  INTEGER NOT NULL,
  name         TEXT NOT NULL,
  prefecture   TEXT,
  valid_from   DATE NOT NULL,
  valid_to     DATE,
  is_current   BOOLEAN NOT NULL
);

CREATE TABLE dw_orders (
  order_id     INTEGER PRIMARY KEY,
  customer_id  INTEGER NOT NULL,
  order_date   DATE NOT NULL,
  status       TEXT NOT NULL,
  amount       INTEGER NOT NULL,
  updated_at   TIMESTAMP NOT NULL
);

CREATE TABLE dw_store_sales (
  line_no     INTEGER PRIMARY KEY,
  sale_date   DATE NOT NULL,
  store_code  TEXT NOT NULL,
  amount      INTEGER NOT NULL
);

CREATE TABLE agg_daily_sales (
  order_date    DATE PRIMARY KEY,
  order_count   INTEGER NOT NULL,
  total_amount  INTEGER NOT NULL
);

CREATE TABLE etl_watermarks (
  table_name      TEXT PRIMARY KEY,
  last_loaded_at  TIMESTAMP NOT NULL
);

COMMENT ON TABLE src_customers IS '基幹システムの顧客マスタの、今日時点の全件（スナップショット）。1 顧客 1 行。ここにない顧客は基幹側で削除された';
COMMENT ON COLUMN src_customers.customer_id IS '顧客ID';
COMMENT ON COLUMN src_customers.name IS '氏名';
COMMENT ON COLUMN src_customers.email IS 'メールアドレス';
COMMENT ON COLUMN src_customers.prefecture IS '都道府県';
COMMENT ON COLUMN src_customers.updated_at IS '基幹側で最後に更新された日時';

COMMENT ON TABLE stg_customer_changes IS '顧客の変更の記録（前回の取り込み以降の分）。起きた順に積まれ、同じ顧客の変更が何件もありうる';
COMMENT ON COLUMN stg_customer_changes.change_id IS '変更の通し番号。大きいほど新しい';
COMMENT ON COLUMN stg_customer_changes.customer_id IS '顧客ID';
COMMENT ON COLUMN stg_customer_changes.op IS '変更の種類。upsert（追加または更新）・delete（削除）';
COMMENT ON COLUMN stg_customer_changes.name IS '変更後の氏名（delete のときは NULL）';
COMMENT ON COLUMN stg_customer_changes.email IS '変更後のメールアドレス';
COMMENT ON COLUMN stg_customer_changes.prefecture IS '変更後の都道府県';
COMMENT ON COLUMN stg_customer_changes.changed_at IS '変更が起きた日時';

COMMENT ON TABLE src_orders IS '基幹システムの注文。新しい注文が追加されるほか、既存の注文の状態が変わると updated_at が更新される';
COMMENT ON COLUMN src_orders.order_id IS '注文ID（1 注文 1 行）';
COMMENT ON COLUMN src_orders.customer_id IS '顧客ID';
COMMENT ON COLUMN src_orders.order_date IS '注文日';
COMMENT ON COLUMN src_orders.status IS '注文状態。paid・shipped・cancelled';
COMMENT ON COLUMN src_orders.amount IS '注文金額（円）';
COMMENT ON COLUMN src_orders.updated_at IS '基幹側で最後に追加・更新された日時';

COMMENT ON TABLE raw_store_sales IS '店舗から届いた売上の CSV を、そのまま読み込んだもの。すべて文字列で、書式の揺れや不正な値がある';
COMMENT ON COLUMN raw_store_sales.line_no IS 'CSV の行番号';
COMMENT ON COLUMN raw_store_sales.sale_date IS '売上日（文字列）';
COMMENT ON COLUMN raw_store_sales.store_code IS '店舗コード（文字列）';
COMMENT ON COLUMN raw_store_sales.amount IS '売上金額（文字列）';

COMMENT ON TABLE dw_customers IS 'DWH の顧客テーブル（前日までの取り込み結果）。基幹で削除された顧客は is_deleted を true にして残す';
COMMENT ON COLUMN dw_customers.customer_id IS '顧客ID（主キー）';
COMMENT ON COLUMN dw_customers.name IS '氏名';
COMMENT ON COLUMN dw_customers.email IS 'メールアドレス';
COMMENT ON COLUMN dw_customers.prefecture IS '都道府県';
COMMENT ON COLUMN dw_customers.is_deleted IS '基幹側で削除されたら true（論理削除）';
COMMENT ON COLUMN dw_customers.updated_at IS 'この行の内容が基幹側で最後に更新された日時';

COMMENT ON TABLE dw_customer_history IS '顧客の氏名・都道府県の変更履歴（SCD Type 2）。変更のたびに行を追加し、古い行は有効期限を閉じる';
COMMENT ON COLUMN dw_customer_history.customer_id IS '顧客ID';
COMMENT ON COLUMN dw_customer_history.name IS 'その期間の氏名';
COMMENT ON COLUMN dw_customer_history.prefecture IS 'その期間の都道府県';
COMMENT ON COLUMN dw_customer_history.valid_from IS 'この内容が有効になった日';
COMMENT ON COLUMN dw_customer_history.valid_to IS 'この内容が有効だった最後の日の翌日。現在有効な行は NULL';
COMMENT ON COLUMN dw_customer_history.is_current IS '現在有効な行なら true（1 顧客につき 1 行だけ）';

COMMENT ON TABLE dw_orders IS 'DWH の注文テーブル（前日までの取り込み結果）';
COMMENT ON COLUMN dw_orders.order_id IS '注文ID（主キー）';
COMMENT ON COLUMN dw_orders.customer_id IS '顧客ID';
COMMENT ON COLUMN dw_orders.order_date IS '注文日';
COMMENT ON COLUMN dw_orders.status IS '注文状態';
COMMENT ON COLUMN dw_orders.amount IS '注文金額（円）';
COMMENT ON COLUMN dw_orders.updated_at IS '基幹側で最後に追加・更新された日時（取り込んだときの値）';

COMMENT ON TABLE dw_store_sales IS 'DWH の店舗売上。前回の取り込みが途中で止まり、raw_store_sales の一部だけが入っている';
COMMENT ON COLUMN dw_store_sales.line_no IS 'CSV の行番号（主キー）';
COMMENT ON COLUMN dw_store_sales.sale_date IS '売上日';
COMMENT ON COLUMN dw_store_sales.store_code IS '店舗コード';
COMMENT ON COLUMN dw_store_sales.amount IS '売上金額（円）';

COMMENT ON TABLE agg_daily_sales IS 'dw_orders から作った日別の売上集計（キャンセルを除く）。前回の集計のあとに dw_orders が変わった日は、数字が古くなっている';
COMMENT ON COLUMN agg_daily_sales.order_date IS '注文日（主キー）';
COMMENT ON COLUMN agg_daily_sales.order_count IS 'その日の注文数（キャンセルを除く）';
COMMENT ON COLUMN agg_daily_sales.total_amount IS 'その日の注文金額の合計（キャンセルを除く）';

COMMENT ON TABLE etl_watermarks IS '取り込みの進み具合（ウォーターマーク）。テーブルごとに、どこまで取り込んだか（集計したか）を記録する';
COMMENT ON COLUMN etl_watermarks.table_name IS '取り込み先のテーブル名（dw_orders・agg_daily_sales など）';
COMMENT ON COLUMN etl_watermarks.last_loaded_at IS '前回の取り込みで扱った、取り込み元の updated_at の最大値';
