import type { DatasetName } from '../problem-schema';
import type { TestCaseId } from '../test-cases';
import ecSchema from '../../datasets/ec/schema.sql?raw';
import ecSeed from '../../datasets/ec/seed.sql?raw';
import ecHidden1 from '../../datasets/ec/seed.hidden1.sql?raw';
import ecHidden2 from '../../datasets/ec/seed.hidden2.sql?raw';
import companySchema from '../../datasets/company/schema.sql?raw';
import companySeed from '../../datasets/company/seed.sql?raw';
import companyHidden1 from '../../datasets/company/seed.hidden1.sql?raw';
import companyHidden2 from '../../datasets/company/seed.hidden2.sql?raw';

/** ブラウザ（Worker）用。Vite の ?raw でバンドルに取り込む。Node 側は lib/build/datasets.ts。 */
export const DATASET_SQL: Record<DatasetName, { schema: string; seeds: Record<TestCaseId, string> }> = {
  ec: { schema: ecSchema, seeds: { sample: ecSeed, hidden1: ecHidden1, hidden2: ecHidden2 } },
  company: {
    schema: companySchema,
    seeds: { sample: companySeed, hidden1: companyHidden1, hidden2: companyHidden2 },
  },
};
