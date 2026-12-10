import { useEffect, useState } from 'react';
import { loadProgress, subscribeProgress, type ProgressData } from '../lib/progress';
import { computeStreak, levelForXp, totalXp, type Difficulty, type LevelInfo, type StreakInfo } from '../lib/gamification';

const EMPTY: ProgressData = { version: 1, problems: {} };

/** localStorage の進捗を購読する。SSR・初回描画は空データ（未着手）で、マウント後に実データへ置き換わる。 */
export function useProgress(): ProgressData {
  return useProgressState().data;
}

/** ready は「localStorage を読み終えた」（SSR・水和直後は false） */
export function useProgressState(): { data: ProgressData; ready: boolean } {
  const [state, setState] = useState<{ data: ProgressData; ready: boolean }>({ data: EMPTY, ready: false });
  useEffect(() => {
    setState({ data: loadProgress(), ready: true });
    return subscribeProgress(() => setState({ data: loadProgress(), ready: true }));
  }, []);
  return state;
}

export interface Stats {
  ready: boolean;
  data: ProgressData;
  xp: number;
  level: LevelInfo;
  streak: StreakInfo;
  solvedCount: number;
  /** 何か進捗（正解・不正解・日付）が 1 つでもある */
  hasProgress: boolean;
}

/** レベル・XP・連続日数をまとめて返す。日付はマウント後のローカル日付で計算する。 */
export function useStats(difficulties: Record<string, Difficulty>): Stats {
  const { data, ready } = useProgressState();
  const xp = totalXp(data, difficulties);
  const solvedCount = Object.values(data.problems).filter((p) => p.solved === true).length;
  const hasProgress =
    solvedCount > 0 || Object.values(data.problems).some((p) => p.attempted === true) || Object.keys(data.days ?? {}).length > 0;
  return {
    ready,
    data,
    xp,
    level: levelForXp(xp),
    streak: computeStreak(data.days ?? {}, new Date()),
    solvedCount,
    hasProgress,
  };
}
