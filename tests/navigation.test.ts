import { describe, expect, it } from 'vitest';
import { nextProblem, nextUnsolved, type NavProblem } from '../src/lib/navigation';

const order: NavProblem[] = ['a', 'b', 'c', 'd'].map((slug, i) => ({
  slug,
  title: slug.toUpperCase(),
  courseId: i < 2 ? 'basics' : 'join',
}));

describe('nextProblem', () => {
  it('コースをまたいで次の問題を返す', () => {
    expect(nextProblem(order, 'b')?.slug).toBe('c');
  });
  it('最後の問題・未知の slug は null', () => {
    expect(nextProblem(order, 'd')).toBeNull();
    expect(nextProblem(order, 'x')).toBeNull();
  });
});

describe('nextUnsolved', () => {
  it('今の問題より後ろの未正解を優先する', () => {
    expect(nextUnsolved(order, 'a', (s) => s === 'b')?.slug).toBe('c');
  });
  it('後ろがすべて正解済みなら先頭へ折り返す', () => {
    expect(nextUnsolved(order, 'c', (s) => s === 'c' || s === 'd' || s === 'b')?.slug).toBe('a');
  });
  it('今の問題自身は対象外。他がすべて正解済みなら null', () => {
    expect(nextUnsolved(order, 'b', (s) => s !== 'b')).toBeNull();
  });
  it('全問題が正解済みなら null', () => {
    expect(nextUnsolved(order, 'a', () => true)).toBeNull();
  });
});
