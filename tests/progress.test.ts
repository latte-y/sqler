import { describe, expect, it } from 'vitest';
import {
  PROGRESS_KEY,
  countStatuses,
  isSolved,
  loadProgress,
  markAttempted,
  markSolved,
  problemStatus,
  saveDraft,
} from '../src/lib/progress';

function fakeStorage(initial?: string) {
  const m = new Map<string, string>(initial ? [[PROGRESS_KEY, initial]] : []);
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
  };
}

describe('progress', () => {
  it('下書きと正解状況を保存・復元できる', () => {
    const s = fakeStorage();
    saveDraft('a', 'SELECT 1', s);
    markSolved('a', s, new Date('2025-01-01T00:00:00Z'));
    saveDraft('b', 'SELECT 2', s);
    const p = loadProgress(s);
    expect(p.problems.a).toEqual({ draft: 'SELECT 1', solved: true, solvedAt: '2025-01-01T00:00:00.000Z' });
    expect(isSolved(p, 'a')).toBe(true);
    expect(isSolved(p, 'b')).toBe(false);
  });
  it('壊れたデータは空として扱う', () => {
    expect(loadProgress(fakeStorage('{broken')).problems).toEqual({});
    expect(loadProgress(fakeStorage('{"version":2}')).problems).toEqual({});
  });
  it('storage が使えなくても落ちない', () => {
    expect(() => saveDraft('a', 'x', null)).not.toThrow();
    expect(loadProgress(null).problems).toEqual({});
  });
  it('不正解の実行で attempted になり、下書きだけなら未着手のまま', () => {
    const s = fakeStorage();
    saveDraft('a', 'SELECT 1', s);
    markAttempted('b', s);
    const p = loadProgress(s);
    expect(problemStatus(p, 'a')).toBe('untouched');
    expect(problemStatus(p, 'b')).toBe('attempted');
    expect(problemStatus(p, 'zzz')).toBe('untouched');
  });
  it('一度正解した問題は、その後に間違えても正解のまま', () => {
    const s = fakeStorage();
    markAttempted('a', s);
    markSolved('a', s);
    markAttempted('a', s);
    expect(problemStatus(loadProgress(s), 'a')).toBe('solved');
  });
  it('attempted を持たない旧データも読める', () => {
    const s = fakeStorage(
      JSON.stringify({ version: 1, problems: { a: { solved: true, solvedAt: 'x' }, b: { draft: 'q' } } }),
    );
    const p = loadProgress(s);
    expect(problemStatus(p, 'a')).toBe('solved');
    expect(problemStatus(p, 'b')).toBe('untouched');
    markAttempted('b', s);
    expect(loadProgress(s).problems.a.solved).toBe(true);
  });
  it('状態ごとの件数を数える', () => {
    const s = fakeStorage();
    markSolved('a', s);
    markAttempted('b', s);
    saveDraft('c', 'x', s);
    expect(countStatuses(loadProgress(s), ['a', 'b', 'c', 'd'])).toEqual({
      solved: 1,
      attempted: 1,
      untouched: 2,
      total: 4,
    });
  });
});

describe('recordAccepted（XP・連続日数）', () => {
  const diff = { a: 'easy', b: 'medium', c: 'hard' } as const;
  const d = (day: number) => new Date(2026, 11, day, 10);

  it('一発正解は 1.5 倍で、日別の回数と firstTry を記録する', async () => {
    const { recordAccepted } = await import('../src/lib/progress');
    const s = fakeStorage();
    const r = recordAccepted('b', diff, s, d(10));
    expect(r).toMatchObject({ firstSolve: true, firstTry: true, xpGained: 30, streak: 1, solvedCount: 1 });
    const p = loadProgress(s);
    expect(p.problems.b).toMatchObject({ solved: true, firstTry: true, xp: 30 });
    expect(p.days).toEqual({ '2026-12-10': 1 });
  });
  it('不正解の提出のあとの正解は基本 XP', async () => {
    const { recordAccepted } = await import('../src/lib/progress');
    const s = fakeStorage();
    markAttempted('a', s);
    const r = recordAccepted('a', diff, s, d(10));
    expect(r).toMatchObject({ firstTry: false, xpGained: 10 });
  });
  it('再正解は XP が入らず、日別の回数だけ増える', async () => {
    const { recordAccepted } = await import('../src/lib/progress');
    const s = fakeStorage();
    recordAccepted('a', diff, s, d(10));
    const r = recordAccepted('a', diff, s, d(11));
    expect(r).toMatchObject({ firstSolve: false, xpGained: 0, streak: 2 });
    const p = loadProgress(s);
    expect(p.problems.a.xp).toBe(15);
    expect(p.days).toEqual({ '2026-12-10': 1, '2026-12-11': 1 });
  });
  it('レベルアップを検出する（Lv.1 → Lv.2 は 50XP）', async () => {
    const { recordAccepted } = await import('../src/lib/progress');
    const s = fakeStorage();
    recordAccepted('c', diff, s, d(10)); // 60XP
    const s2 = fakeStorage();
    recordAccepted('a', diff, s2, d(10)); // 15
    const r = recordAccepted('c', diff, s2, d(10)); // +60 → 75
    expect(r.leveledUp).toBe(true);
    expect(r.after.level).toBe(2);
    expect(r.before.level).toBe(1);
  });
  it('days を持たない旧データも読めて、そこへ追記できる', async () => {
    const { recordAccepted } = await import('../src/lib/progress');
    const s = fakeStorage(JSON.stringify({ version: 1, problems: { a: { solved: true, solvedAt: 'x' } } }));
    const r = recordAccepted('b', diff, s, d(10));
    expect(r.before.xp).toBe(10); // 旧データの a は基本 XP
    expect(loadProgress(s).days).toEqual({ '2026-12-10': 1 });
  });
});
