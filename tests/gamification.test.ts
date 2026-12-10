import { describe, expect, it } from 'vitest';
import {
  buildHeatmap,
  buildShareUrl,
  computeStreak,
  courseShareText,
  heatLevel,
  levelForXp,
  localDateKey,
  solveShareText,
  totalXp,
  xpForSolve,
} from '../src/lib/gamification';

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h, 0, 0);

describe('xpForSolve', () => {
  it('難易度ごとの基本 XP', () => {
    expect(xpForSolve('easy', false)).toBe(10);
    expect(xpForSolve('medium', false)).toBe(20);
    expect(xpForSolve('hard', false)).toBe(40);
  });
  it('一発正解は 1.5 倍（切り上げ）', () => {
    expect(xpForSolve('easy', true)).toBe(15);
    expect(xpForSolve('medium', true)).toBe(30);
    expect(xpForSolve('hard', true)).toBe(60);
  });
});

describe('levelForXp', () => {
  it('閾値ちょうどでレベルが上がる', () => {
    expect(levelForXp(0).level).toBe(1);
    expect(levelForXp(49).level).toBe(1);
    expect(levelForXp(50)).toMatchObject({ level: 2, title: 'SELECT使い', into: 0 });
    expect(levelForXp(149).level).toBe(2);
    expect(levelForXp(150).title).toBe('JOIN職人');
    expect(levelForXp(300).title).toBe('集計の達人');
    expect(levelForXp(500).title).toBe('ウィンドウ使い');
    expect(levelForXp(750).title).toBe('クエリ魔術師');
    expect(levelForXp(1000).title).toBe('SQLマスター');
  });
  it('次のレベルまでの残りと進み具合', () => {
    const l = levelForXp(100);
    expect(l).toMatchObject({ level: 2, nextMin: 150, remaining: 50, into: 50 });
    expect(l.ratio).toBeCloseTo(0.5);
  });
  it('最高レベルは満タンで残り 0、負数・NaN は 0 扱い', () => {
    expect(levelForXp(5000)).toMatchObject({ level: 7, nextMin: null, remaining: 0, ratio: 1 });
    expect(levelForXp(-3).xp).toBe(0);
    expect(levelForXp(NaN).level).toBe(1);
  });
});

describe('totalXp', () => {
  const diff = { a: 'easy', b: 'hard', c: 'medium' } as const;
  it('保存済みの xp を合計し、旧データは基本 XP で数える', () => {
    const data = { problems: { a: { solved: true, xp: 15 }, b: { solved: true }, c: { attempted: true } } };
    expect(totalXp(data, diff)).toBe(15 + 40);
  });
  it('不明な slug で xp が無ければ 0', () => {
    expect(totalXp({ problems: { zzz: { solved: true } } }, diff)).toBe(0);
  });
});

describe('localDateKey', () => {
  it('ローカル日付で YYYY-MM-DD にする（深夜 0 時台・23 時台）', () => {
    expect(localDateKey(new Date(2026, 0, 5, 0, 0, 1))).toBe('2026-01-05');
    expect(localDateKey(new Date(2026, 11, 31, 23, 59, 59))).toBe('2026-12-31');
  });
});

describe('computeStreak', () => {
  const today = at(2026, 12, 10);
  it('記録なしは 0', () => {
    expect(computeStreak({}, today)).toEqual({ current: 0, longest: 0, solvedToday: false, atRisk: false });
  });
  it('今日まで連続', () => {
    const s = computeStreak({ '2026-12-08': 1, '2026-12-09': 2, '2026-12-10': 1 }, today);
    expect(s).toEqual({ current: 3, longest: 3, solvedToday: true, atRisk: false });
  });
  it('今日まだ解いていなくても昨日まで続いていれば維持（atRisk）', () => {
    const s = computeStreak({ '2026-12-08': 1, '2026-12-09': 1 }, today);
    expect(s).toEqual({ current: 2, longest: 2, solvedToday: false, atRisk: true });
  });
  it('一昨日で途切れていれば current は 0、longest は残る', () => {
    const s = computeStreak({ '2026-12-07': 1, '2026-12-08': 1 }, today);
    expect(s).toMatchObject({ current: 0, longest: 2, atRisk: false });
  });
  it('今日だけ解いた場合は 1', () => {
    expect(computeStreak({ '2026-12-10': 1 }, today).current).toBe(1);
  });
  it('最長は過去の連続でも数える・月またぎ・年またぎ', () => {
    const s = computeStreak(
      { '2026-11-28': 1, '2026-11-29': 1, '2026-11-30': 1, '2026-12-01': 1, '2026-12-02': 1, '2026-12-10': 1 },
      today,
    );
    expect(s).toMatchObject({ current: 1, longest: 5 });
    const y = computeStreak({ '2025-12-31': 1, '2026-01-01': 1 }, at(2026, 1, 1));
    expect(y.current).toBe(2);
  });
  it('回数 0・不正なキーは無視する', () => {
    expect(computeStreak({ '2026-12-10': 0, bogus: 3 }, today).current).toBe(0);
  });
  it('夏時間の切り替えをまたいでも日数がずれない', () => {
    const s = computeStreak({ '2026-03-07': 1, '2026-03-08': 1, '2026-03-09': 1 }, at(2026, 3, 9));
    expect(s.current).toBe(3);
  });
});

describe('heatLevel / buildHeatmap', () => {
  it('回数のバケット', () => {
    expect([0, 1, 2, 3, 4, 5, 9].map(heatLevel)).toEqual([0, 1, 2, 3, 3, 4, 4]);
  });
  it('20 週 × 7 日・日曜始まり・最後の列に今日を含む', () => {
    // 2026-12-10 は木曜
    const grid = buildHeatmap({ '2026-12-10': 3, '2026-12-06': 1 }, at(2026, 12, 10));
    expect(grid).toHaveLength(20);
    expect(grid.every((c) => c.length === 7)).toBe(true);
    const last = grid[19];
    expect(last[0].date).toBe('2026-12-06'); // 日曜
    expect(last[0]).toMatchObject({ count: 1, level: 1, future: false });
    expect(last[4]).toMatchObject({ date: '2026-12-10', count: 3, level: 3, future: false });
    expect(last[5].future).toBe(true);
    expect(last[6].future).toBe(true);
    expect(grid[0][0].date).toBe('2026-07-26');
  });
  it('今日が日曜なら最後の列は今日だけが非 future', () => {
    const grid = buildHeatmap({}, at(2026, 12, 6));
    expect(grid[19].filter((c) => !c.future)).toHaveLength(1);
  });
});

describe('share', () => {
  it('投稿画面の URL を作る', () => {
    const u = new URL(buildShareUrl(solveShareText('注文ゼロの会員', 12, 40, 3), 'https://example.com/problems/x/'));
    expect(u.origin + u.pathname).toBe('https://x.com/intent/post');
    expect(u.searchParams.get('text')).toBe('sqler で「注文ゼロの会員」を解きました！ 12 / 40 問・🔥3日連続 #sqler #SQL');
    expect(u.searchParams.get('url')).toBe('https://example.com/problems/x/');
  });
  it('連続 0 日のときは連続の表記を省く', () => {
    expect(solveShareText('A', 1, 40, 0)).not.toContain('連続');
    expect(courseShareText('基礎', 15, 40, 2)).toContain('「基礎」コースを制覇');
  });
});
