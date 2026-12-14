import { describe, expect, it, vi } from 'vitest';
import { SqlRunner, toCaseExecution, type WorkerLike } from '../src/lib/db/client';
import type { WorkerRequest, WorkerResponse } from '../src/lib/db/protocol';

function fakeWorker(behavior: (req: WorkerRequest, reply: (r: WorkerResponse) => void) => void) {
  const w: WorkerLike & { terminated: boolean } = {
    terminated: false,
    onmessage: null,
    onerror: null,
    postMessage(req) {
      behavior(req, (r) => w.onmessage?.({ data: r } as MessageEvent<WorkerResponse>));
    },
    terminate() {
      w.terminated = true;
    },
  };
  return w;
}

describe('SqlRunner', () => {
  it('正常に結果を返す', async () => {
    const w = fakeWorker((req, reply) => {
      if (req.type !== 'run') return;
      reply({ type: 'started', id: req.id });
      reply({ type: 'done', id: req.id, outcome: { ok: true, result: null }, elapsedMs: 1 });
    });
    const runner = new SqlRunner(() => w, 50);
    await expect(runner.run('ec', 'select 1')).resolves.toMatchObject({ kind: 'done' });
    expect(w.terminated).toBe(false);
  });

  it('実行開始後にタイムアウトすると terminate して作り直す', async () => {
    vi.useFakeTimers();
    const workers: ReturnType<typeof fakeWorker>[] = [];
    const runner = new SqlRunner(() => {
      const w = fakeWorker((req, reply) => {
        if (req.type === 'run' && workers.length === 1) reply({ type: 'started', id: req.id }); // 返事をしない = 無限ループ
        if (req.type === 'run' && workers.length > 1) {
          reply({ type: 'started', id: req.id });
          reply({ type: 'done', id: req.id, outcome: { ok: true, result: null }, elapsedMs: 1 });
        }
      });
      workers.push(w);
      return w;
    }, 5000);
    const p = runner.run('ec', 'loop');
    await vi.advanceTimersByTimeAsync(5001);
    await expect(p).resolves.toEqual({ kind: 'timeout' });
    expect(workers[0].terminated).toBe(true);
    // 次の実行は新しい Worker で動く
    await expect(runner.run('ec', 'select 1')).resolves.toMatchObject({ kind: 'done' });
    expect(workers).toHaveLength(2);
    vi.useRealTimers();
  });

  it('準備中（started 前）はタイムアウトを数えない', async () => {
    vi.useFakeTimers();
    let reply!: (r: WorkerResponse) => void;
    let reqId = 0;
    const w = fakeWorker((req, r) => {
      if (req.type === 'run') {
        reply = r;
        reqId = req.id;
      }
    });
    const runner = new SqlRunner(() => w, 5000);
    const p = runner.run('ec', 'select 1');
    await vi.advanceTimersByTimeAsync(20000);
    expect(w.terminated).toBe(false);
    reply({ type: 'started', id: reqId });
    reply({ type: 'done', id: reqId, outcome: { ok: true, result: null }, elapsedMs: 1 });
    await expect(p).resolves.toMatchObject({ kind: 'done' });
    vi.useRealTimers();
  });
});

describe('SqlRunner: テストケースと提出', () => {
  const rows = { fields: [{ name: 'n', dataTypeID: 23 }], rows: [[1]] };

  it('run はテストケースを Worker に伝える（既定はサンプル）', async () => {
    const seen: unknown[] = [];
    const w = fakeWorker((req, reply) => {
      if (req.type !== 'run') return;
      seen.push(req.testCase);
      reply({ type: 'started', id: req.id });
      reply({ type: 'done', id: req.id, outcome: { ok: true, result: rows }, elapsedMs: 1 });
    });
    const runner = new SqlRunner(() => w, 50);
    await runner.run('ec', 'select 1');
    await runner.run('ec', 'select 1', 'hidden2');
    expect(seen).toEqual(['sample', 'hidden2']);
  });

  it('submit は 4 ケースを順に実行する', async () => {
    const seen: unknown[] = [];
    const w = fakeWorker((req, reply) => {
      if (req.type !== 'run') return;
      seen.push(req.testCase);
      reply({ type: 'started', id: req.id });
      reply({ type: 'done', id: req.id, outcome: { ok: true, result: rows }, elapsedMs: 1 });
    });
    const runs = await new SqlRunner(() => w, 50).submit('ec', 'select 1');
    expect(seen).toEqual(['sample', 'hidden1', 'hidden2', 'hidden3']);
    expect(runs.map((r) => r.execution.kind)).toEqual(['result', 'result', 'result', 'result']);
  });

  it('submit は SQL エラーで止まる', async () => {
    const seen: unknown[] = [];
    const w = fakeWorker((req, reply) => {
      if (req.type !== 'run') return;
      seen.push(req.testCase);
      reply({ type: 'started', id: req.id });
      reply({ type: 'done', id: req.id, outcome: { ok: false, error: { message: 'bad', position: 2 } }, elapsedMs: 1 });
    });
    const runs = await new SqlRunner(() => w, 50).submit('ec', 'bad');
    expect(seen).toEqual(['sample']);
    expect(runs).toEqual([{ testCase: 'sample', execution: { kind: 'error', message: 'bad', position: 2 } }]);
  });

  it('submit は隠しケースのタイムアウトで止まり、Worker を作り直す', async () => {
    vi.useFakeTimers();
    const workers: ReturnType<typeof fakeWorker>[] = [];
    const runner = new SqlRunner(() => {
      const w = fakeWorker((req, reply) => {
        if (req.type !== 'run') return;
        reply({ type: 'started', id: req.id });
        if (req.testCase !== 'hidden1') {
          reply({ type: 'done', id: req.id, outcome: { ok: true, result: rows }, elapsedMs: 1 });
        } // hidden1 は返事をしない = 無限ループ
      });
      workers.push(w);
      return w;
    }, 5000);
    const p = runner.submit('ec', 'loop');
    await vi.advanceTimersByTimeAsync(5001);
    const runs = await p;
    expect(runs.map((r) => [r.testCase, r.execution.kind])).toEqual([
      ['sample', 'result'],
      ['hidden1', 'timeout'],
    ]);
    expect(workers[0].terminated).toBe(true);
    vi.useRealTimers();
  });

  it('toCaseExecution: Worker の応答を採点用の形にする', () => {
    expect(toCaseExecution({ kind: 'timeout' })).toEqual({ kind: 'timeout' });
    expect(toCaseExecution({ kind: 'fatal', message: 'x' })).toEqual({ kind: 'fatal', message: 'x' });
    expect(toCaseExecution({ kind: 'done', outcome: { ok: true, result: null }, elapsedMs: 1 })).toEqual({
      kind: 'no-result',
    });
    expect(toCaseExecution({ kind: 'done', outcome: { ok: true, result: rows }, elapsedMs: 1 })).toEqual({
      kind: 'result',
      result: rows,
    });
  });
});


describe('SqlRunner.submit の進捗通知', () => {
  it('ケースごとに準備中 → 実行中の順で通知する', async () => {
    const w = fakeWorker((req, reply) => {
      if (req.type !== 'run') return;
      reply({ type: 'started', id: req.id });
      reply({ type: 'done', id: req.id, outcome: { ok: true, result: null }, elapsedMs: 1 });
    });
    const runner = new SqlRunner(() => w, 50);
    const seen: string[] = [];
    await runner.submit('ec', 'select 1', (p) => seen.push(`${p.phase}:${p.index}/${p.total}`));
    // 結果セットなし（no-result）で最初のケースで止まる
    expect(seen).toEqual(['preparing:1/4', 'running:1/4']);
  });
});
