export interface NavProblem {
  slug: string;
  title: string;
  courseId: string;
  /** 次の問題ボタンに難易度を出すため。省略可（既存のテスト・呼び出しとの互換） */
  difficulty?: 'easy' | 'medium' | 'hard';
}

/** 全体の並び順での「次の問題」。最後なら null。 */
export function nextProblem(order: NavProblem[], currentSlug: string): NavProblem | null {
  const i = order.findIndex((p) => p.slug === currentSlug);
  return i >= 0 && i < order.length - 1 ? order[i + 1] : null;
}

/**
 * 今の問題より後ろから、まだ正解していない問題を探す。なければ先頭から今の問題の手前まで探す。
 * 今の問題自体は対象外。見つからなければ null。
 */
export function nextUnsolved(
  order: NavProblem[],
  currentSlug: string,
  isSolved: (slug: string) => boolean,
): NavProblem | null {
  const i = order.findIndex((p) => p.slug === currentSlug);
  const n = order.length;
  if (i < 0) return order.find((p) => !isSolved(p.slug)) ?? null;
  for (let k = 1; k < n; k++) {
    const p = order[(i + k) % n];
    if (!isSolved(p.slug)) return p;
  }
  return null;
}
