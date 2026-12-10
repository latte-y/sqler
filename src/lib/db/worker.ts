/// <reference lib="webworker" />
import { PGlite } from '@electric-sql/pglite';
import { DATASET_SQL } from './datasets';
import { executeSql } from './execute';
import type { WorkerRequest, WorkerResponse } from './protocol';
import type { DatasetName } from '../problem-schema';
import { TEST_CASES, type TestCaseId } from '../test-cases';

/**
 * 「毎回まっさらな状態」の方式:
 *  1. データセット×テストケースごとに、schema + seed を流し込んだ PGlite の data dir をダンプ（tar）して保持する
 *     （サンプルは初回のみ 1〜2 秒。隠しケースはサンプルの準備が終わってからバックグラウンドで作る）。
 *  2. 実行のたびに、そのダンプから新しいインスタンスを起動して SQL を流す（約 100〜300ms）。
 *  3. サンプルは、実行後にインスタンスを破棄して次回用のインスタンスをバックグラウンドで先に作っておく。
 *     これにより 2 回目以降の「実行」は、インスタンス起動待ちなしでクエリ時間だけで返る。
 *     隠しケースは、ダンプ 1 つが約 40MB・インスタンスもメモリを食うため、次回用の予備は持たず提出のたびに起動する。
 */
const templates = new Map<string, Promise<Blob>>();
const spares = new Map<string, Promise<PGlite>>();

const keyOf = (dataset: DatasetName, testCase: TestCaseId) => `${dataset}:${testCase}`;

function post(msg: WorkerResponse) {
  self.postMessage(msg);
}

function getTemplate(dataset: DatasetName, testCase: TestCaseId): Promise<Blob> {
  const key = keyOf(dataset, testCase);
  const cached = templates.get(key);
  if (cached) return cached;
  const t = (async () => {
    const base = new PGlite();
    await base.exec(DATASET_SQL[dataset].schema);
    await base.exec(DATASET_SQL[dataset].seeds[testCase]);
    const dump = await base.dumpDataDir('none');
    await base.close();
    return dump;
  })();
  templates.set(key, t);
  t.catch(() => templates.delete(key));
  return t;
}

async function createInstance(dataset: DatasetName, testCase: TestCaseId): Promise<PGlite> {
  const template = await getTemplate(dataset, testCase);
  const db = new PGlite({ loadDataDir: template });
  await db.waitReady;
  return db;
}

function prepareSpare(dataset: DatasetName, testCase: TestCaseId): Promise<PGlite> {
  const key = keyOf(dataset, testCase);
  const p = createInstance(dataset, testCase);
  spares.set(key, p);
  p.catch(() => spares.delete(key));
  return p;
}

function takeInstance(dataset: DatasetName, testCase: TestCaseId): Promise<PGlite> {
  const key = keyOf(dataset, testCase);
  const existing = spares.get(key);
  if (existing) {
    spares.delete(key);
    return existing;
  }
  return testCase === 'sample' ? prepareSpare(dataset, testCase) : createInstance(dataset, testCase);
}

/** 隠しケースのテンプレートを順に作る（失敗しても握りつぶす。提出時に改めて作られエラーになる） */
async function warmHiddenTemplates(dataset: DatasetName) {
  for (const testCase of TEST_CASES) {
    if (testCase === 'sample') continue;
    try {
      await getTemplate(dataset, testCase);
    } catch {
      // 提出時に再試行される
    }
  }
}

self.onmessage = async (ev: MessageEvent<WorkerRequest>) => {
  const msg = ev.data;
  try {
    if (msg.type === 'init') {
      await prepareSpare(msg.dataset, 'sample');
      post({ type: 'ready', dataset: msg.dataset });
      void warmHiddenTemplates(msg.dataset);
      return;
    }
    const db = await takeInstance(msg.dataset, msg.testCase);
    post({ type: 'started', id: msg.id });
    const t0 = performance.now();
    const outcome = await executeSql(db, msg.sql);
    const elapsedMs = performance.now() - t0;
    post({ type: 'done', id: msg.id, outcome, elapsedMs });
    // 使い終わったインスタンスは破棄し、サンプルは次回用を先に作っておく
    void db.close().catch(() => {});
    if (msg.testCase === 'sample') void prepareSpare(msg.dataset, 'sample');
  } catch (e) {
    post({
      type: 'fatal',
      id: msg.type === 'run' ? msg.id : undefined,
      message: e instanceof Error ? e.message : String(e),
    });
  }
};
