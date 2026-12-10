import { describe, expect, it } from 'vitest';
import { detectMysqlHints } from '../src/lib/hints/mysql';

const ids = (sql: string) => detectMysqlHints(sql).map((h) => h.id);

describe('detectMysqlHints', () => {
  it('バッククォートを検出する', () => {
    expect(ids('SELECT `name` FROM users')).toEqual(['backtick']);
  });
  it('LIMIT a, b を検出し、LIMIT a OFFSET b は検出しない', () => {
    expect(ids('SELECT * FROM users LIMIT 5, 10')).toEqual(['limit-offset-comma']);
    expect(ids('SELECT * FROM users LIMIT 10 OFFSET 5')).toEqual([]);
  });
  it('IFNULL / IF( を別々に検出する', () => {
    expect(ids('SELECT IFNULL(prefecture, 0) FROM users')).toEqual(['ifnull']);
    expect(ids('SELECT IF(price > 100, 1, 0) FROM products')).toEqual(['if']);
  });
  it('DATE_FORMAT / GROUP_CONCAT / DATEDIFF / CURDATE() を検出する', () => {
    expect(ids("SELECT DATE_FORMAT(ordered_at, '%Y-%m') FROM orders")).toEqual(['date-format']);
    expect(ids('SELECT GROUP_CONCAT(name) FROM users')).toEqual(['group-concat']);
    expect(ids('SELECT DATEDIFF(a, b) FROM t')).toEqual(['datediff']);
    expect(ids('SELECT CURDATE()')).toEqual(['curdate']);
  });
  it('大文字小文字を区別しない', () => {
    expect(ids('select ifnull(a, 0) from t')).toEqual(['ifnull']);
  });
  it('文字列リテラルとコメントの中は無視する', () => {
    expect(ids("SELECT 'IFNULL(' AS s FROM t")).toEqual([]);
    expect(ids('SELECT 1 -- GROUP_CONCAT(x)')).toEqual([]);
    expect(ids('SELECT 1 /* `x` */')).toEqual([]);
  });
  it('PostgreSQL の書き方では何も検出しない', () => {
    expect(
      ids("SELECT COALESCE(prefecture, '不明'), CASE WHEN price > 100 THEN 1 ELSE 0 END, CURRENT_DATE FROM users"),
    ).toEqual([]);
  });
  it('複数あれば全部返し、日本語のメッセージを持つ', () => {
    const hints = detectMysqlHints('SELECT IFNULL(a, 0), CURDATE() FROM `t`');
    expect(hints.map((h) => h.id).sort()).toEqual(['backtick', 'curdate', 'ifnull']);
    expect(hints.every((h) => /[ぁ-ん]/.test(h.message))).toBe(true);
  });
});
