-- 行動ログデータセット: 通販アプリの会員と、アプリ内の行動（イベント）のログ（行動ログの分析コースで使う）
-- 日時はすべて日本時間（タイムゾーンなし）。

CREATE TABLE app_users (
  user_id    INTEGER PRIMARY KEY,
  signup_at  TIMESTAMP NOT NULL,
  channel    TEXT NOT NULL CHECK (channel IN ('organic', 'ad', 'referral'))
);

CREATE TABLE events (
  event_id     INTEGER PRIMARY KEY,
  user_id      INTEGER NOT NULL REFERENCES app_users (user_id),
  event_time   TIMESTAMP NOT NULL,
  received_at  TIMESTAMP NOT NULL,
  event_name   TEXT NOT NULL CHECK (event_name IN ('app_open', 'page_view', 'add_to_cart', 'begin_checkout', 'purchase')),
  page_path    TEXT,
  device       TEXT NOT NULL CHECK (device IN ('ios', 'android', 'web')),
  amount       INTEGER CHECK (amount IS NULL OR amount > 0)
);

COMMENT ON TABLE app_users IS 'アプリの会員';
COMMENT ON COLUMN app_users.user_id IS '会員ID（主キー）';
COMMENT ON COLUMN app_users.signup_at IS '会員登録の日時';
COMMENT ON COLUMN app_users.channel IS '登録のきっかけ（獲得経路）。organic（検索など自然流入）・ad（広告）・referral（友だち紹介）';

COMMENT ON TABLE events IS 'アプリ内の行動ログ。1 回の操作につき 1 行';
COMMENT ON COLUMN events.event_id IS 'イベントID（主キー）。届いた順に振られるので、発生順とは限らない';
COMMENT ON COLUMN events.user_id IS '会員ID（app_users.user_id）';
COMMENT ON COLUMN events.event_time IS '端末で操作が発生した日時';
COMMENT ON COLUMN events.received_at IS 'ログがサーバーに届いた日時。通信が切れていると、発生よりかなり後に届くことがある';
COMMENT ON COLUMN events.event_name IS 'イベントの種類。app_open（アプリを開いた）・page_view（ページを見た）・add_to_cart（カートに入れた）・begin_checkout（購入手続きを始めた）・purchase（購入した）';
COMMENT ON COLUMN events.page_path IS '見たページのパス（page_view のときだけ。それ以外は NULL）';
COMMENT ON COLUMN events.device IS '端末の種類。ios・android・web';
COMMENT ON COLUMN events.amount IS '購入金額（円）。purchase のときだけ。それ以外は NULL';
