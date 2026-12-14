import type { DatasetName } from '../problem-schema';
import type { TestCaseId } from '../test-cases';
import ecSchema from '../../datasets/ec/schema.sql?raw';
import ecSeed from '../../datasets/ec/seed.sql?raw';
import ecHidden1 from '../../datasets/ec/seed.hidden1.sql?raw';
import ecHidden2 from '../../datasets/ec/seed.hidden2.sql?raw';
import ecHidden3 from '../../datasets/ec/seed.hidden3.sql?raw';
import companySchema from '../../datasets/company/schema.sql?raw';
import companySeed from '../../datasets/company/seed.sql?raw';
import companyHidden1 from '../../datasets/company/seed.hidden1.sql?raw';
import companyHidden2 from '../../datasets/company/seed.hidden2.sql?raw';
import companyHidden3 from '../../datasets/company/seed.hidden3.sql?raw';
import stagingSchema from '../../datasets/staging/schema.sql?raw';
import stagingSeed from '../../datasets/staging/seed.sql?raw';
import stagingHidden1 from '../../datasets/staging/seed.hidden1.sql?raw';
import stagingHidden2 from '../../datasets/staging/seed.hidden2.sql?raw';
import stagingHidden3 from '../../datasets/staging/seed.hidden3.sql?raw';
import eventsSchema from '../../datasets/events/schema.sql?raw';
import eventsSeed from '../../datasets/events/seed.sql?raw';
import eventsHidden1 from '../../datasets/events/seed.hidden1.sql?raw';
import eventsHidden2 from '../../datasets/events/seed.hidden2.sql?raw';
import eventsHidden3 from '../../datasets/events/seed.hidden3.sql?raw';
import warehouseSchema from '../../datasets/warehouse/schema.sql?raw';
import warehouseSeed from '../../datasets/warehouse/seed.sql?raw';
import warehouseHidden1 from '../../datasets/warehouse/seed.hidden1.sql?raw';
import warehouseHidden2 from '../../datasets/warehouse/seed.hidden2.sql?raw';
import warehouseHidden3 from '../../datasets/warehouse/seed.hidden3.sql?raw';

/** ブラウザ（Worker）用。Vite の ?raw でバンドルに取り込む。Node 側は lib/build/datasets.ts。 */
export const DATASET_SQL: Record<DatasetName, { schema: string; seeds: Record<TestCaseId, string> }> = {
  ec: { schema: ecSchema, seeds: { sample: ecSeed, hidden1: ecHidden1, hidden2: ecHidden2, hidden3: ecHidden3 } },
  company: {
    schema: companySchema,
    seeds: { sample: companySeed, hidden1: companyHidden1, hidden2: companyHidden2, hidden3: companyHidden3 },
  },
  staging: {
    schema: stagingSchema,
    seeds: { sample: stagingSeed, hidden1: stagingHidden1, hidden2: stagingHidden2, hidden3: stagingHidden3 },
  },
  events: {
    schema: eventsSchema,
    seeds: { sample: eventsSeed, hidden1: eventsHidden1, hidden2: eventsHidden2, hidden3: eventsHidden3 },
  },
  warehouse: {
    schema: warehouseSchema,
    seeds: { sample: warehouseSeed, hidden1: warehouseHidden1, hidden2: warehouseHidden2, hidden3: warehouseHidden3 },
  },
};
