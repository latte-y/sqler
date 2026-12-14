import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { DatasetName, TestCaseId } from '../problem-schema';

/** テストケースごとの seed ファイル名 */
export const SEED_FILE: Record<TestCaseId, string> = {
  sample: 'seed.sql',
  hidden1: 'seed.hidden1.sql',
  hidden2: 'seed.hidden2.sql',
  hidden3: 'seed.hidden3.sql',
};

/** Node 側（ビルド・検証スクリプト）用。プロジェクトルートからの相対パスで読む。 */
export function readDatasetSql(
  dataset: DatasetName,
  testCase: TestCaseId = 'sample',
): { schema: string; seed: string } {
  const dir = path.resolve(process.cwd(), 'src/datasets', dataset);
  return {
    schema: readFileSync(path.join(dir, 'schema.sql'), 'utf8'),
    seed: readFileSync(path.join(dir, SEED_FILE[testCase]), 'utf8'),
  };
}
