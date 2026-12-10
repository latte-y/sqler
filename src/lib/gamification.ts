/**
 * XP・レベル・連続日数・ヒートマップ（仕様 11.6 / 11.7）。すべて副作用のない純粋関数。
 * 日付は「ブラウザのローカル日付」を YYYY-MM-DD で扱う。
 */

export type Difficulty = 'easy' | 'medium' | 'hard';

/** 初回正解の基本 XP */
export const BASE_XP: Record<Difficulty, number> = { easy: 10, medium: 20, hard: 40 };

/** 一発正解（不正解の提出なしで正解）の倍率 */
export const FIRST_TRY_MULTIPLIER = 1.5;

export function xpForSolve(difficulty: Difficulty, firstTry: boolean): number {
  const base = BASE_XP[difficulty];
  return firstTry ? Math.ceil(base * FIRST_TRY_MULTIPLIER) : base;
}

export interface LevelDef {
  level: number;
  title: string;
  /** このレベルに必要な累計 XP */
  min: number;
}

export const LEVELS: readonly LevelDef[] = [
  { level: 1, title: 'SQL見習い', min: 0 },
  { level: 2, title: 'SELECT使い', min: 50 },
  { level: 3, title: 'JOIN職人', min: 150 },
  { level: 4, title: '集計の達人', min: 300 },
  { level: 5, title: 'ウィンドウ使い', min: 500 },
  { level: 6, title: 'クエリ魔術師', min: 750 },
  { level: 7, title: 'SQLマスター', min: 1000 },
];

export interface LevelInfo {
  level: number;
  title: string;
  xp: number;
  /** このレベルの開始 XP */
  min: number;
  /** 次のレベルの開始 XP（最高レベルなら null） */
  nextMin: number | null;
  nextTitle: string | null;
  /** 現在レベル内で獲得した XP */
  into: number;
  /** 次のレベルまでの残り XP（最高レベルなら 0） */
  remaining: number;
  /** 現在レベル内の進み具合 0〜1（最高レベルは 1） */
  ratio: number;
}

export function levelForXp(xp: number): LevelInfo {
  const safe = Math.max(0, Math.floor(Number.isFinite(xp) ? xp : 0));
  let idx = 0;
  for (let i = 0; i < LEVELS.length; i++) if (safe >= LEVELS[i].min) idx = i;
  const cur = LEVELS[idx];
  const next = LEVELS[idx + 1] ?? null;
  const into = safe - cur.min;
  return {
    level: cur.level,
    title: cur.title,
    xp: safe,
    min: cur.min,
    nextMin: next ? next.min : null,
    nextTitle: next ? next.title : null,
    into,
    remaining: next ? next.min - safe : 0,
    ratio: next ? into / (next.min - cur.min) : 1,
  };
}

/** XP の集計に必要な最小限の進捗の形（progress.ts との循環 import を避ける） */
export interface XpSource {
  problems: Record<string, { solved?: boolean; xp?: number; attempted?: boolean }>;
}

/**
 * 累計 XP。solved の問題の xp を合計する。xp を持たない旧データは「基本 XP（一発正解ボーナスなし）」で数える。
 * difficulties に無い slug（削除された問題など）で xp も無ければ 0。
 */
export function totalXp(data: XpSource, difficulties: Record<string, Difficulty>): number {
  let sum = 0;
  for (const [slug, p] of Object.entries(data.problems)) {
    if (p?.solved !== true) continue;
    if (typeof p.xp === 'number') sum += p.xp;
    else if (difficulties[slug]) sum += BASE_XP[difficulties[slug]];
  }
  return sum;
}

// ---------------------------------------------------------------------------
// 日付（ローカル）
// ---------------------------------------------------------------------------

const pad = (n: number) => String(n).padStart(2, '0');

/** ローカルタイムゾーンの日付キー（YYYY-MM-DD） */
export function localDateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 日付キーを、夏時間に影響されない通し日数にする。不正なキーは NaN。 */
function dayNumber(key: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!m) return NaN;
  return Math.round(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86_400_000);
}

function keyFromDayNumber(n: number): string {
  const d = new Date(n * 86_400_000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** 日ごとの正解回数（キーはローカル日付） */
export type DayCounts = Record<string, number>;

export interface StreakInfo {
  /** 今日または昨日まで途切れず続いている日数 */
  current: number;
  /** 過去最長 */
  longest: number;
  solvedToday: boolean;
  /** 今日まだ解いていなくて、昨日まで続いている（今日解くと current + 1） */
  atRisk: boolean;
}

export function computeStreak(days: DayCounts, today: Date): StreakInfo {
  const set = new Set<number>();
  for (const [k, n] of Object.entries(days)) {
    const dn = dayNumber(k);
    if (!Number.isNaN(dn) && n > 0) set.add(dn);
  }
  const t = dayNumber(localDateKey(today));
  const solvedToday = set.has(t);

  let longest = 0;
  const sorted = [...set].sort((a, b) => a - b);
  let run = 0;
  for (let i = 0; i < sorted.length; i++) {
    run = i > 0 && sorted[i] === sorted[i - 1] + 1 ? run + 1 : 1;
    if (run > longest) longest = run;
  }

  let cursor = solvedToday ? t : t - 1;
  let current = 0;
  while (set.has(cursor)) {
    current++;
    cursor--;
  }
  return { current, longest, solvedToday, atRisk: !solvedToday && current > 0 };
}

// ---------------------------------------------------------------------------
// ヒートマップ
// ---------------------------------------------------------------------------

/** 0: なし / 1: 1 回 / 2: 2 回 / 3: 3〜4 回 / 4: 5 回以上 */
export function heatLevel(count: number): 0 | 1 | 2 | 3 | 4 {
  if (!(count > 0)) return 0;
  if (count === 1) return 1;
  if (count === 2) return 2;
  if (count <= 4) return 3;
  return 4;
}

export interface HeatCell {
  date: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
  /** 今日より後の日（描画しない） */
  future: boolean;
}

/**
 * 直近 weeks 週のヒートマップ。列 = 週（古い → 新しい、日曜始まり）、各列 7 セル（日〜土）。
 * 最後の列は今日を含む週。
 */
export function buildHeatmap(days: DayCounts, today: Date, weeks = 20): HeatCell[][] {
  const t = dayNumber(localDateKey(today));
  const dow = new Date(t * 86_400_000).getUTCDay(); // 0 = 日曜
  const start = t - dow - (weeks - 1) * 7;
  const grid: HeatCell[][] = [];
  for (let w = 0; w < weeks; w++) {
    const col: HeatCell[] = [];
    for (let d = 0; d < 7; d++) {
      const n = start + w * 7 + d;
      const key = keyFromDayNumber(n);
      const count = days[key] ?? 0;
      col.push({ date: key, count, level: heatLevel(count), future: n > t });
    }
    grid.push(col);
  }
  return grid;
}

// ---------------------------------------------------------------------------
// X でシェア（仕様 11.8）
// ---------------------------------------------------------------------------

export function buildShareUrl(text: string, pageUrl: string): string {
  const p = new URLSearchParams({ text, url: pageUrl });
  return `https://x.com/intent/post?${p.toString()}`;
}

export function solveShareText(title: string, solved: number, total: number, streak: number): string {
  const streakPart = streak > 0 ? `・🔥${streak}日連続` : '';
  return `sqler で「${title}」を解きました！ ${solved} / ${total} 問${streakPart} #sqler #SQL`;
}

export function courseShareText(courseTitle: string, solved: number, total: number, streak: number): string {
  const streakPart = streak > 0 ? `・🔥${streak}日連続` : '';
  return `sqler の「${courseTitle}」コースを制覇しました！ ${solved} / ${total} 問${streakPart} #sqler #SQL`;
}
