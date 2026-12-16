import type { DatasetName } from '../problem-schema';
import { runAllCases, type CaseExecution, type CaseRun } from '../judge/submission';
import { TEST_CASES, type TestCaseId } from '../test-cases';
import type { ExecOutcome } from './execute';
import type { WorkerRequest, WorkerResponse } from './protocol';

export const RUN_TIMEOUT_MS = 5000;

/** 提出の進捗。preparing: テストケースのデータ（テンプレート）を準備中 / running: SQL を実行中 */
export interface SubmitProgress {
  phase: 'preparing' | 'running';
  /** 1 始まり */
  index: number;
  total: number;
}

export type RunResponse =
  | { kind: 'done'; outcome: ExecOutcome; elapsedMs: number }
  | { kind: 'timeout' }
  | { kind: 'fatal'; message: string };

/** Worker の応答を、採点側（judge）が扱う実行結果に変換する */
export function toCaseExecution(res: RunResponse): CaseExecution {
  switch (res.kind) {
    case 'timeout':
      return { kind: 'timeout' };
    case 'fatal':
      return { kind: 'fatal', message: res.message };
    case 'done':
      if (!res.outcome.ok) {
        return { kind: 'error', message: res.outcome.error.message, position: res.outcome.error.position };
      }
      return res.outcome.result ? { kind: 'result', result: res.outcome.result } : { kind: 'no-result' };
  }
}

export interface WorkerLike {
  postMessage(msg: WorkerRequest): void;
  terminate(): void;
  onmessage: ((ev: MessageEvent<WorkerResponse>) => void) | null;
  onerror: ((ev: ErrorEvent) => void) | null;
}

function createDefaultWorker(): WorkerLike {
  return new Worker(new URL('./worker.ts', import.meta.url), {
    type: 'module',
  }) as unknown as WorkerLike;
}

/**
 * Web Worker とのやり取りと、実行タイムアウトの管理。
 * 実行開始（started）から timeoutMs を超えたら Worker を terminate して作り直す。
 * インスタンスの準備時間（初回の数秒）はタイムアウトに含めない。
 */
export class SqlRunner {
  private worker: WorkerLike | null = null;
  private nextId = 1;
  private readonly warmed = new Set<DatasetName>();

  constructor(
    private readonly createWorker: () => WorkerLike = createDefaultWorker,
    private readonly timeoutMs: number = RUN_TIMEOUT_MS,
  ) {}

  private ensureWorker(): WorkerLike {
    if (!this.worker) this.worker = this.createWorker();
    return this.worker;
  }

  /**
   * データセットを先に読み込んでおく（失敗しても握りつぶす。実行時に改めてエラーになる）。
   * Worker はサンプルの準備が済んだあと、隠しテストケースのテンプレートをバックグラウンドで作る。
   */
  warmUp(dataset: DatasetName): void {
    if (this.warmed.has(dataset)) return;
    this.warmed.add(dataset);
    this.ensureWorker().postMessage({ type: 'init', dataset });
  }

  /** 指定したテストケースのデータで SQL を 1 回実行する（既定はサンプル） */
  run(
    dataset: DatasetName,
    sql: string,
    testCase: TestCaseId = 'sample',
    /** 実行を開始した（インスタンスの準備が終わった）ときに呼ばれる */
    onStarted?: () => void,
  ): Promise<RunResponse> {
    const worker = this.ensureWorker();
    const id = this.nextId++;
    return new Promise<RunResponse>((resolve) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const finish = (r: RunResponse) => {
        if (timer) clearTimeout(timer);
        worker.onmessage = null;
        worker.onerror = null;
        resolve(r);
      };
      worker.onmessage = (ev) => {
        const m = ev.data;
        if (m.type === 'started' && m.id === id) {
          onStarted?.();
          timer = setTimeout(() => {
            this.restart();
            finish({ kind: 'timeout' });
          }, this.timeoutMs);
        } else if (m.type === 'done' && m.id === id) {
          finish({ kind: 'done', outcome: m.outcome, elapsedMs: m.elapsedMs });
        } else if (m.type === 'fatal' && (m.id === id || m.id === undefined)) {
          this.restart();
          finish({ kind: 'fatal', message: m.message });
        }
      };
      worker.onerror = (ev) => {
        this.restart();
        finish({ kind: 'fatal', message: ev.message || 'Worker でエラーが発生しました' });
      };
      worker.postMessage({ type: 'run', id, dataset, testCase, sql });
    });
  }

  /**
   * 全テストケース（サンプル → 隠し 1 → 隠し 2 → 隠し 3）で順に実行する。
   * エラー・タイムアウトなどが出たらそこで止める（各ケースに個別のタイムアウトがかかる）。
   */
  submit(dataset: DatasetName, sql: string, onProgress?: (p: SubmitProgress) => void): Promise<CaseRun[]> {
    const total = TEST_CASES.length;
    return runAllCases(async (testCase) => {
      const index = TEST_CASES.indexOf(testCase) + 1;
      onProgress?.({ phase: 'preparing', index, total });
      return toCaseExecution(
        await this.run(dataset, sql, testCase, () => onProgress?.({ phase: 'running', index, total })),
      );
    });
  }

  /** Worker を破棄して作り直す（次の実行で再び準備が走る） */
  private restart() {
    this.worker?.terminate();
    this.worker = null;
    this.warmed.clear();
  }

  dispose() {
    this.restart();
  }
}
