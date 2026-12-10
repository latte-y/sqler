import { describe, expect, it } from 'vitest';
import { continueTarget } from '../src/lib/continue';

const order = ['a', 'b', 'c', 'd'].map((slug) => ({ slug, title: slug, courseId: 'basics' }));

describe('continueTarget', () => {
  it('何も解いていなければ最初の問題', () => {
    expect(continueTarget(order, { problems: {} })?.slug).toBe('a');
  });
  it('最後に提出して未正解の問題を優先する', () => {
    const data = {
      problems: {
        a: { solved: true },
        c: { attempted: true, attemptedAt: '2026-12-01T00:00:00Z' },
        d: { attempted: true, attemptedAt: '2026-12-05T00:00:00Z' },
      },
    };
    expect(continueTarget(order, data)?.slug).toBe('d');
  });
  it('正解済みの問題は飛ばし、全問正解なら null', () => {
    expect(continueTarget(order, { problems: { a: { solved: true } } })?.slug).toBe('b');
    expect(continueTarget(order, { problems: Object.fromEntries(order.map((p) => [p.slug, { solved: true }])) })).toBeNull();
  });
});
