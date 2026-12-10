import type { NavProblem } from './navigation';
import { nextUnsolved } from './navigation';

interface ProgressLike {
  problems: Record<string, { solved?: boolean; attempted?: boolean; attemptedAt?: string }>;
}

/**
 * 「続きから解く」の行き先。
 * 1. 提出して不正解のまま（未正解）の問題のうち、最後に提出したもの
 * 2. なければ、全体の並び順で最初の未正解の問題
 * すべて正解済みなら null。
 */
export function continueTarget(order: NavProblem[], data: ProgressLike): NavProblem | null {
  let best: { p: NavProblem; at: string } | null = null;
  for (const p of order) {
    const pr = data.problems[p.slug];
    if (pr?.attempted && !pr.solved) {
      const at = pr.attemptedAt ?? '';
      if (!best || at > best.at) best = { p, at };
    }
  }
  if (best) return best.p;
  return nextUnsolved(order, '', (slug) => data.problems[slug]?.solved === true);
}
