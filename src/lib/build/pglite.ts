import { PGlite } from '@electric-sql/pglite';
import type { DatasetName, TestCaseId } from '../problem-schema';
import { executeSql, type ExecOutcome } from '../db/execute';
import { readDatasetSql } from './datasets';

interface DatasetCache {
  /** 読み込み済みのまっさらなインスタンス（読み取り専用の用途に使い回す） */
  pristine: Promise<PGlite>;
  /** pristine のダンプ。破壊的な SQL 用に新しいインスタンスを起こすのに使う */
  dump: Promise<File | Blob>;
}

// ビルド（Astro / Vite）では同じモジュールが複数回評価されうるので、globalThis に置いて
// 1 プロセスにつきデータセットごとに 1 つだけ作る。
const G = globalThis as unknown as {
  __sqlerPgliteCache?: Map<string, DatasetCache>;
  __sqlerShuffledCache?: Map<string, Promise<PGlite>>;
};
const cache = (G.__sqlerPgliteCache ??= new Map());

function getCache(dataset: DatasetName, testCase: TestCaseId): DatasetCache {
  const key = `${dataset}:${testCase}`;
  let c = cache.get(key);
  if (!c) {
    const pristine = (async () => {
      const db = new PGlite();
      const { schema, seed } = readDatasetSql(dataset, testCase);
      await db.exec(schema);
      await db.exec(seed);
      return db;
    })();
    const dump = pristine.then((db) => db.dumpDataDir('none'));
    c = { pristine, dump };
    cache.set(key, c);
  }
  return c;
}

/** schema と seed を読み込んだまっさらなインスタンス（データセット×テストケースごとに 1 つ・共有）。変更しないこと。 */
export function getPristine(dataset: DatasetName, testCase: TestCaseId = 'sample'): Promise<PGlite> {
  return getCache(dataset, testCase).pristine;
}

/** 毎回新しく起こすまっさらなインスタンス。使い終わったら close() すること。 */
export async function createFresh(dataset: DatasetName, testCase: TestCaseId = 'sample'): Promise<PGlite> {
  const dump = await getCache(dataset, testCase).dump;
  const db = new PGlite({ loadDataDir: dump });
  await db.waitReady;
  return db;
}

/** 共有インスタンスでモデル解答を実行する。トランザクションで囲み、必ず ROLLBACK して状態を残さない。 */
export async function runAnswer(
  dataset: DatasetName,
  sql: string,
  testCase: TestCaseId = 'sample',
): Promise<ExecOutcome> {
  const db = await getPristine(dataset, testCase);
  await db.exec('BEGIN');
  try {
    return await executeSql(db, sql);
  } finally {
    await db.exec('ROLLBACK').catch(() => {});
  }
}

/** 使い捨てのインスタンスでユーザー（誤答）の SQL を実行する。 */
export async function runIsolated(
  dataset: DatasetName,
  sql: string,
  testCase: TestCaseId = 'sample',
): Promise<ExecOutcome> {
  const db = await createFresh(dataset, testCase);
  try {
    return await executeSql(db, sql);
  } finally {
    await db.close().catch(() => {});
  }
}

const shuffledCache = (G.__sqlerShuffledCache ??= new Map());

/**
 * 全テーブルの行の物理的な並びを入れ替えたインスタンス（variant ごとに 1 つ・共有）。制約は外れる。読み取り専用で使うこと。
 * ORDER BY だけで順序が一意に決まっているかの検査用（並びが変わると結果の順序が変わる問題を見つける）。
 */
export function getShuffled(dataset: DatasetName, testCase: TestCaseId, variant: 'reverse' | 'random'): Promise<PGlite> {
  const key = `${dataset}:${testCase}:${variant}`;
  let p = shuffledCache.get(key);
  if (!p) {
    p = (async () => {
      const db = await createFresh(dataset, testCase);
      const tables = await db.query<{ tablename: string }>(
        `SELECT tablename FROM pg_tables WHERE schemaname = 'public'`,
      );
      const order = variant === 'reverse' ? 'ctid DESC' : 'random()';
      for (const { tablename: t } of tables.rows) {
        await db.exec(`CREATE TABLE "${t}__s" AS SELECT * FROM "${t}" ORDER BY ${order}`);
      }
      for (const { tablename: t } of tables.rows) {
        await db.exec(`DROP TABLE "${t}" CASCADE`);
      }
      for (const { tablename: t } of tables.rows) {
        await db.exec(`ALTER TABLE "${t}__s" RENAME TO "${t}"`);
      }
      return db;
    })();
    shuffledCache.set(key, p);
  }
  return p;
}

/** 行の並びを入れ替えたインスタンスで模範解答を実行する（状態は ROLLBACK で残さない）。 */
export async function runAnswerShuffled(
  dataset: DatasetName,
  sql: string,
  testCase: TestCaseId,
  variant: 'reverse' | 'random',
): Promise<ExecOutcome> {
  const db = await getShuffled(dataset, testCase, variant);
  await db.exec('BEGIN');
  try {
    return await executeSql(db, sql);
  } finally {
    await db.exec('ROLLBACK').catch(() => {});
  }
}
