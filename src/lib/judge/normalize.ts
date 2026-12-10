import type { NormalizedValue } from './types';

/** PostgreSQL の型 OID（pg_type.oid）。ビルド時に Node 側でも使うので定数で持つ。 */
export const OID = {
  BOOL: 16,
  INT8: 20,
  INT2: 21,
  INT4: 23,
  FLOAT4: 700,
  FLOAT8: 701,
  DATE: 1082,
  TIMESTAMP: 1114,
  TIMESTAMPTZ: 1184,
  NUMERIC: 1700,
} as const;

const NUMERIC_OIDS = new Set<number>([
  OID.INT2,
  OID.INT4,
  OID.INT8,
  OID.FLOAT4,
  OID.FLOAT8,
  OID.NUMERIC,
]);
const DATETIME_OIDS = new Set<number>([OID.DATE, OID.TIMESTAMP, OID.TIMESTAMPTZ]);

/** 数値比較の許容誤差 */
export const NUMERIC_TOLERANCE = 1e-6;

/** ソート用の丸め。許容誤差の 1/10 の粒度で丸め、同一視できる値が同じキーになるようにする。 */
const SORT_GRANULARITY = 1e7;

export function isNumericOid(oid: number): boolean {
  return NUMERIC_OIDS.has(oid);
}

function toNumber(value: unknown): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'bigint') return Number(value);
  if (typeof value === 'string') return Number(value.trim());
  return Number.NaN;
}

function toBoolean(value: unknown): boolean | string {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const v = value.trim().toLowerCase();
    if (v === 't' || v === 'true') return true;
    if (v === 'f' || v === 'false') return false;
  }
  return String(value);
}

function pad(n: number, len = 2): string {
  return String(n).padStart(len, '0');
}

/** タイムゾーンなしの秒以下の末尾ゼロを落とす（`10:00:00.500` → `10:00:00.5`、`.000` → なし） */
function trimFraction(s: string): string {
  return s.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
}

function normalizeDateTime(value: unknown, oid: number): string {
  if (value instanceof Date) {
    const t = value.getTime();
    if (Number.isNaN(t)) return 'Invalid Date';
    const iso = value.toISOString();
    return oid === OID.DATE ? iso.slice(0, 10) : iso;
  }
  const s = String(value).trim();
  if (oid === OID.DATE) {
    return s.slice(0, 10);
  }
  const isoLike = s.replace(' ', 'T');
  if (oid === OID.TIMESTAMP) {
    // タイムゾーンを持たない値は文字列のまま ISO 形式に揃える
    const m = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}:\d{2}(?:\.\d+)?))?$/.exec(isoLike);
    if (!m) return isoLike;
    return `${m[1]}T${trimFraction(m[2] ?? '00:00:00')}`;
  }
  // timestamptz: UTC の ISO 文字列にそろえる
  const withTz = /[+-]\d{2}$/.test(isoLike) ? `${isoLike}:00` : isoLike;
  const t = Date.parse(withTz);
  if (Number.isNaN(t)) return isoLike;
  const d = new Date(t);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(
    d.getUTCHours(),
  )}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}${
    d.getUTCMilliseconds() ? '.' + pad(d.getUTCMilliseconds(), 3).replace(/0+$/, '') : ''
  }`;
}

/** 型 OID に応じてセル値を比較用の値に正規化する。副作用なし。 */
export function normalizeValue(value: unknown, oid: number): NormalizedValue {
  if (value === null || value === undefined) return null;
  if (NUMERIC_OIDS.has(oid)) return toNumber(value);
  if (oid === OID.BOOL) return toBoolean(value);
  if (DATETIME_OIDS.has(oid)) return normalizeDateTime(value, oid);
  if (typeof value === 'string') return value;
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

/** ソート用キー。数値は許容誤差内で同じ値になるよう丸める。 */
function sortKey(v: NormalizedValue): NormalizedValue {
  return typeof v === 'number' && Number.isFinite(v)
    ? Math.round(v * SORT_GRANULARITY) / SORT_GRANULARITY
    : v;
}

const TYPE_RANK: Record<string, number> = { null: 0, boolean: 1, number: 2, string: 3 };

function rank(v: NormalizedValue): number {
  return v === null ? TYPE_RANK.null : TYPE_RANK[typeof v];
}

export function compareValues(a: NormalizedValue, b: NormalizedValue): number {
  const ra = rank(a);
  const rb = rank(b);
  if (ra !== rb) return ra - rb;
  const ka = sortKey(a);
  const kb = sortKey(b);
  if (ka === kb) return 0;
  if (typeof ka === 'number' && typeof kb === 'number') {
    if (Number.isNaN(ka)) return Number.isNaN(kb) ? 0 : 1;
    if (Number.isNaN(kb)) return -1;
    return ka < kb ? -1 : 1;
  }
  if (ka === null || kb === null) return 0;
  return ka < kb ? -1 : 1;
}

export function compareRows(a: NormalizedValue[], b: NormalizedValue[]): number {
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const c = compareValues(a[i], b[i]);
    if (c !== 0) return c;
  }
  return a.length - b.length;
}

/** 正規化済みの値が一致するか（数値は許容誤差つき、NULL 同士は一致、NaN 同士は一致） */
export function valuesEqual(a: NormalizedValue, b: NormalizedValue): boolean {
  if (a === null || b === null) return a === b;
  if (typeof a === 'number' && typeof b === 'number') {
    if (Number.isNaN(a) || Number.isNaN(b)) return Number.isNaN(a) && Number.isNaN(b);
    if (a === b) return true;
    return Math.abs(a - b) <= NUMERIC_TOLERANCE;
  }
  return a === b;
}
