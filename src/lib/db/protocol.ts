import type { DatasetName } from '../problem-schema';
import type { TestCaseId } from '../test-cases';
import type { ExecOutcome } from './execute';

export type WorkerRequest =
  /** サンプルのテンプレートと次回用インスタンスを準備し、続けて隠しケースのテンプレートをバックグラウンドで作る */
  | { type: 'init'; dataset: DatasetName }
  | { type: 'run'; id: number; dataset: DatasetName; testCase: TestCaseId; sql: string };

export type WorkerResponse =
  | { type: 'ready'; dataset: DatasetName }
  /** 実行を開始した（タイムアウトはここから数える） */
  | { type: 'started'; id: number }
  | { type: 'done'; id: number; outcome: ExecOutcome; elapsedMs: number }
  | { type: 'fatal'; id?: number; message: string };
