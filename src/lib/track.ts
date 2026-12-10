/**
 * 計測イベントの送信口。
 * サイト内では `track(event, props)` だけを呼ぶ。`window.gtag`（GA4）があれば GA4 のイベントに変換して送り、
 * なければ（PUBLIC_GA_ID 未設定・広告ブロッカーなど）何もしない。
 *
 * 送るのは問題の slug・難易度・件数・成否などの機械的な値だけ。SQL 本文や個人を特定できる情報は送らない
 * （許可リストにないキーは捨て、文字列は 100 文字で切る）。
 */

export type TrackEvent =
  | 'run'
  | 'submit'
  | 'mysql_hint'
  | 'accepted'
  | 'share'
  | 'level_up'
  | 'hint_open'
  | 'timeout';

export type TrackParams = Record<string, string | number | boolean>;

/** サイト内のイベント名 → GA4 のイベント名 */
const EVENT_NAMES: Record<TrackEvent, string> = {
  run: 'sql_run',
  submit: 'sql_submit',
  mysql_hint: 'mysql_hint_shown',
  accepted: 'problem_accepted',
  share: 'share',
  level_up: 'level_up',
  hint_open: 'hint_open',
  timeout: 'sql_timeout',
};

/** サイト内のパラメータ名 → GA4 のパラメータ名。ここにないキー（特に SQL 本文）は送らない。 */
const PARAM_NAMES: Record<string, string> = {
  slug: 'problem_slug',
  difficulty: 'difficulty',
  result: 'result',
  passed: 'passed_cases',
  total: 'total_cases',
  first_try: 'first_try',
  first_solve: 'first_solve',
  hint_ids: 'hint_ids',
  index: 'hint_index',
  method: 'method',
  content_type: 'content_type',
  item_id: 'item_id',
  level: 'level',
  character: 'character',
};

const MAX_STRING = 100;

export interface GaEvent {
  name: string;
  params: Record<string, string | number | boolean>;
}

/** サイト内イベントを GA4 イベントに変換する。未知のイベントは null（送らない）。 */
export function toGaEvent(event: string, props: Record<string, unknown> = {}): GaEvent | null {
  const name = EVENT_NAMES[event as TrackEvent];
  if (!name) return null;
  const params: GaEvent['params'] = {};
  for (const [key, value] of Object.entries(props)) {
    const mapped = PARAM_NAMES[key];
    if (!mapped) continue;
    if (typeof value === 'string') params[mapped] = value.slice(0, MAX_STRING);
    else if (typeof value === 'number' && Number.isFinite(value)) params[mapped] = value;
    else if (typeof value === 'boolean') params[mapped] = value;
  }
  return { name, params };
}

type Gtag = (command: 'event', name: string, params: Record<string, unknown>) => void;

export function track(event: TrackEvent, props?: TrackParams): void {
  if (typeof window === 'undefined') return;
  const gtag = (window as unknown as { gtag?: Gtag }).gtag;
  if (typeof gtag !== 'function') return;
  const e = toGaEvent(event, props);
  if (!e) return;
  try {
    gtag('event', e.name, e.params);
  } catch {
    // 計測の失敗でアプリを止めない
  }
}
