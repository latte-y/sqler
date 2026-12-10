import {
  computeStreak,
  levelForXp,
  localDateKey,
  totalXp,
  xpForSolve,
  type DayCounts,
  type Difficulty,
  type LevelInfo,
} from './gamification';

export const PROGRESS_KEY = 'sqler:v1:progress';

export interface ProblemProgress {
  draft?: string;
  solved?: boolean;
  solvedAt?: string;
  /** 正解以外の結果で実行したことがある（正解済みでも立つことがある） */
  attempted?: boolean;
  attemptedAt?: string;
  /** 一度も不正解の提出をせずに初回正解した（旧データには無い） */
  firstTry?: boolean;
  /** 初回正解で獲得した XP（旧データには無い。無ければ基本 XP として数える） */
  xp?: number;
}

export type ProblemStatus = 'solved' | 'attempted' | 'untouched';

/** 同一タブ内の進捗更新を知らせるイベント名 */
export const PROGRESS_EVENT = 'sqler:progress';

export interface ProgressData {
  version: 1;
  problems: Record<string, ProblemProgress>;
  /** 提出で正解した日（ローカル日付）ごとの回数。旧データには無い。 */
  days?: DayCounts;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function emptyData(): ProgressData {
  return { version: 1, problems: {} };
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    // プライベートモード等でアクセスできない場合
    return null;
  }
}

export function loadProgress(storage: StorageLike | null = defaultStorage()): ProgressData {
  if (!storage) return emptyData();
  try {
    const raw = storage.getItem(PROGRESS_KEY);
    if (!raw) return emptyData();
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      (parsed as ProgressData).version === 1 &&
      typeof (parsed as ProgressData).problems === 'object' &&
      (parsed as ProgressData).problems !== null
    ) {
      return parsed as ProgressData;
    }
  } catch {
    // 壊れたデータは捨てる
  }
  return emptyData();
}

function update(
  slug: string,
  patch: ProblemProgress,
  storage: StorageLike | null,
  mutate?: (data: ProgressData) => void,
): ProgressData {
  const data = loadProgress(storage);
  data.problems[slug] = { ...data.problems[slug], ...patch };
  mutate?.(data);
  try {
    storage?.setItem(PROGRESS_KEY, JSON.stringify(data));
  } catch {
    // 容量超過など。進捗が保存できなくても動作は続ける
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(PROGRESS_EVENT));
  return data;
}

export function saveDraft(
  slug: string,
  draft: string,
  storage: StorageLike | null = defaultStorage(),
): ProgressData {
  return update(slug, { draft }, storage);
}

export function markSolved(
  slug: string,
  storage: StorageLike | null = defaultStorage(),
  now: Date = new Date(),
  extra: Pick<ProblemProgress, 'firstTry' | 'xp'> = {},
): ProgressData {
  const prev = loadProgress(storage).problems[slug];
  return update(
    slug,
    { ...extra, solved: true, solvedAt: prev?.solvedAt ?? now.toISOString() },
    storage,
    (data) => {
      const key = localDateKey(now);
      data.days = { ...data.days, [key]: (data.days?.[key] ?? 0) + 1 };
    },
  );
}

/** 提出で正解したときの結果（演出用） */
export interface AcceptedReward {
  /** この問題を初めて正解した */
  firstSolve: boolean;
  firstTry: boolean;
  /** 今回獲得した XP（再正解は 0） */
  xpGained: number;
  before: LevelInfo;
  after: LevelInfo;
  leveledUp: boolean;
  streak: number;
  /** 今日すでに正解済みだった（連続日数は増えていない） */
  alreadySolvedToday: boolean;
  /** 全体の正解数（今回を含む） */
  solvedCount: number;
}

/**
 * 提出で正解したことを記録し、XP・レベル・連続日数の変化を返す。
 * XP は初回正解のときだけ入る。一発正解（それまでに不正解の提出がない）は 1.5 倍。
 */
export function recordAccepted(
  slug: string,
  difficulties: Record<string, Difficulty>,
  storage: StorageLike | null = defaultStorage(),
  now: Date = new Date(),
): AcceptedReward {
  const prevData = loadProgress(storage);
  const prev = prevData.problems[slug];
  const firstSolve = prev?.solved !== true;
  const firstTry = firstSolve ? prev?.attempted !== true : prev?.firstTry === true;
  const xpGained = firstSolve && difficulties[slug] ? xpForSolve(difficulties[slug], firstTry) : 0;
  const before = levelForXp(totalXp(prevData, difficulties));
  const beforeStreak = computeStreak(prevData.days ?? {}, now);

  const data = markSolved(slug, storage, now, firstSolve ? { firstTry, xp: xpGained } : {});
  const after = levelForXp(totalXp(data, difficulties));
  const streak = computeStreak(data.days ?? {}, now);
  return {
    firstSolve,
    firstTry,
    xpGained,
    before,
    after,
    leveledUp: after.level > before.level,
    streak: streak.current,
    alreadySolvedToday: beforeStreak.solvedToday,
    solvedCount: Object.values(data.problems).filter((p) => p.solved === true).length,
  };
}

export function isSolved(data: ProgressData, slug: string): boolean {
  return data.problems[slug]?.solved === true;
}

/** 正解以外の結果で実行した。正解済みの問題は正解のまま（solved は触らない）。 */
export function markAttempted(
  slug: string,
  storage: StorageLike | null = defaultStorage(),
  now: Date = new Date(),
): ProgressData {
  return update(slug, { attempted: true, attemptedAt: now.toISOString() }, storage);
}

/** 正解 > 不正解（実行したがまだ正解していない） > 未着手（下書きだけの場合も含む） */
export function problemStatus(data: ProgressData, slug: string): ProblemStatus {
  const p = data.problems[slug];
  if (p?.solved === true) return 'solved';
  if (p?.attempted === true) return 'attempted';
  return 'untouched';
}

export interface StatusCounts {
  solved: number;
  attempted: number;
  untouched: number;
  total: number;
}

export function countStatuses(data: ProgressData, slugs: string[]): StatusCounts {
  const c: StatusCounts = { solved: 0, attempted: 0, untouched: 0, total: slugs.length };
  for (const slug of slugs) c[problemStatus(data, slug)]++;
  return c;
}

/** 進捗の変更（同一タブ・他タブ）を購読する。戻り値で購読解除。 */
export function subscribeProgress(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === PROGRESS_KEY || e.key === null) cb();
  };
  window.addEventListener(PROGRESS_EVENT, cb);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(PROGRESS_EVENT, cb);
    window.removeEventListener('storage', onStorage);
  };
}
