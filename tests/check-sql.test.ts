import { describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { withCheck } from '../src/lib/check-sql';
import { executeSql } from '../src/lib/db/execute';

describe('withCheck', () => {
  it('check がなければ SQL をそのまま返す', () => {
    expect(withCheck('SELECT 1')).toBe('SELECT 1');
  });

  it('解答のあとに check の結果が返り、それが採点の対象になる', async () => {
    const db = new PGlite();
    try {
      const out = await executeSql(
        db,
        withCheck('CREATE TABLE t AS SELECT 1 AS a UNION ALL SELECT 2', 'SELECT a FROM t ORDER BY a'),
      );
      expect(out.ok && out.result?.rows).toEqual([[1], [2]]);
    } finally {
      await db.close();
    }
  });

  it('解答が行コメントで終わっていても check が実行される', async () => {
    const db = new PGlite();
    try {
      const out = await executeSql(db, withCheck('CREATE TABLE t (a int); -- 作った', 'SELECT count(*) AS n FROM t'));
      expect(out.ok && out.result?.rows).toEqual([['0']]);
    } finally {
      await db.close();
    }
  });

  it('解答が作るべきテーブルを作らなければ check がエラーになる', async () => {
    const db = new PGlite();
    try {
      const out = await executeSql(db, withCheck('SELECT 1', 'SELECT * FROM missing_table'));
      expect(out.ok).toBe(false);
    } finally {
      await db.close();
    }
  });
});
