import { afterEach, describe, expect, it, vi } from 'vitest';
import { toGaEvent, track } from '../src/lib/track';

describe('toGaEvent', () => {
  it('サイト内イベントを GA4 のイベント名とパラメータに変換する', () => {
    expect(toGaEvent('submit', { slug: 'a', result: 'wrong', passed: 1, total: 3 })).toEqual({
      name: 'sql_submit',
      params: { problem_slug: 'a', result: 'wrong', passed_cases: 1, total_cases: 3 },
    });
    expect(toGaEvent('accepted', { slug: 'a', difficulty: 'easy', first_try: true, first_solve: true })).toEqual({
      name: 'problem_accepted',
      params: { problem_slug: 'a', difficulty: 'easy', first_try: true, first_solve: true },
    });
    expect(toGaEvent('share', { method: 'x', content_type: 'problem', item_id: 'a' })?.name).toBe('share');
    expect(toGaEvent('level_up', { level: 3, character: 'JOIN職人' })?.name).toBe('level_up');
    expect(toGaEvent('mysql_hint', { slug: 'a', hint_ids: 'backtick' })?.name).toBe('mysql_hint_shown');
  });

  it('許可リストにないキー（SQL 本文など）は送らず、長い文字列は切る', () => {
    const e = toGaEvent('run', { slug: 'x'.repeat(300), sql: 'SELECT secret', email: 'a@b.c', nested: { a: 1 } });
    expect(Object.keys(e!.params)).toEqual(['problem_slug']);
    expect((e!.params.problem_slug as string).length).toBe(100);
  });

  it('未知のイベントは null', () => {
    expect(toGaEvent('unknown')).toBeNull();
  });
});

describe('track', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('window.gtag があれば event として送る', () => {
    const gtag = vi.fn();
    vi.stubGlobal('window', { gtag });
    track('run', { slug: 'a' });
    expect(gtag).toHaveBeenCalledWith('event', 'sql_run', { problem_slug: 'a' });
  });

  it('gtag がなければ何もしない（例外も出さない）', () => {
    vi.stubGlobal('window', {});
    expect(() => track('run', { slug: 'a' })).not.toThrow();
  });

  it('gtag が例外を投げても握りつぶす', () => {
    vi.stubGlobal('window', {
      gtag: () => {
        throw new Error('boom');
      },
    });
    expect(() => track('run', { slug: 'a' })).not.toThrow();
  });
});
