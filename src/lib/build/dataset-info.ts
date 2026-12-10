import type { DatasetName } from '../problem-schema';
import { getPristine } from './pglite';

export interface ColumnInfo {
  name: string;
  type: string;
  nullable: boolean;
  comment: string | null;
  isPrimaryKey: boolean;
  /** 参照先（例: `users.id`）。外部キーでなければ null */
  references: string | null;
}

export interface TableInfo {
  name: string;
  comment: string | null;
  columns: ColumnInfo[];
  sample: { columns: string[]; rows: string[][] };
}

const SAMPLE_ROWS = 5;

const TABLES_SQL = `
SELECT c.relname AS name, obj_description(c.oid, 'pg_class') AS comment
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r'
ORDER BY c.oid`;

const COLUMNS_SQL = `
SELECT c.relname AS table_name, a.attname AS name,
       format_type(a.atttypid, a.atttypmod) AS type,
       NOT a.attnotnull AS nullable,
       col_description(a.attrelid, a.attnum) AS comment
FROM pg_attribute a
JOIN pg_class c ON c.oid = a.attrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r' AND a.attnum > 0 AND NOT a.attisdropped
ORDER BY c.oid, a.attnum`;

const CONSTRAINTS_SQL = `
SELECT cl.relname AS table_name, con.contype AS kind,
       (SELECT array_agg(a.attname ORDER BY k.ord)
          FROM unnest(con.conkey) WITH ORDINALITY AS k(attnum, ord)
          JOIN pg_attribute a ON a.attrelid = con.conrelid AND a.attnum = k.attnum) AS columns,
       rcl.relname AS ref_table,
       (SELECT array_agg(a.attname ORDER BY k.ord)
          FROM unnest(con.confkey) WITH ORDINALITY AS k(attnum, ord)
          JOIN pg_attribute a ON a.attrelid = con.confrelid AND a.attnum = k.attnum) AS ref_columns
FROM pg_constraint con
JOIN pg_class cl ON cl.oid = con.conrelid
LEFT JOIN pg_class rcl ON rcl.oid = con.confrelid
WHERE con.contype IN ('p', 'f') AND con.connamespace = 'public'::regnamespace`;

function cell(v: unknown): string {
  if (v === null || v === undefined) return 'NULL';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v);
}

const cacheKey = '__sqlerDatasetInfo';
const G = globalThis as unknown as Record<string, Map<DatasetName, Promise<TableInfo[]>> | undefined>;

/** テーブル定義（列・型・コメント・主キー・外部キー）と、各テーブルの先頭 5 行を取り出す。データセットごとに 1 回だけ計算する。 */
export function getDatasetInfo(dataset: DatasetName): Promise<TableInfo[]> {
  const cache = (G[cacheKey] ??= new Map());
  let p = cache.get(dataset);
  if (!p) {
    p = loadDatasetInfo(dataset);
    cache.set(dataset, p);
  }
  return p;
}

async function loadDatasetInfo(dataset: DatasetName): Promise<TableInfo[]> {
  const db = await getPristine(dataset);
  const tables = (await db.query<{ name: string; comment: string | null }>(TABLES_SQL)).rows;
  const columns = (
    await db.query<{
      table_name: string;
      name: string;
      type: string;
      nullable: boolean;
      comment: string | null;
    }>(COLUMNS_SQL)
  ).rows;
  const constraints = (
    await db.query<{
      table_name: string;
      kind: string;
      columns: string[];
      ref_table: string | null;
      ref_columns: string[] | null;
    }>(CONSTRAINTS_SQL)
  ).rows;

  const result: TableInfo[] = [];
  for (const t of tables) {
    const cols: ColumnInfo[] = columns
      .filter((c) => c.table_name === t.name)
      .map((c) => {
        const pk = constraints.some(
          (k) => k.table_name === t.name && k.kind === 'p' && k.columns.includes(c.name),
        );
        const fk = constraints.find(
          (k) => k.table_name === t.name && k.kind === 'f' && k.columns.includes(c.name),
        );
        const references =
          fk && fk.ref_table && fk.ref_columns
            ? `${fk.ref_table}.${fk.ref_columns[fk.columns.indexOf(c.name)]}`
            : null;
        return {
          name: c.name,
          type: c.type,
          nullable: c.nullable,
          comment: c.comment,
          isPrimaryKey: pk,
          references,
        };
      });
    const sample = await db.query<unknown[]>(
      `SELECT * FROM "${t.name}" ORDER BY 1 LIMIT ${SAMPLE_ROWS}`,
      [],
      { rowMode: 'array' },
    );
    result.push({
      name: t.name,
      comment: t.comment,
      columns: cols,
      sample: {
        columns: sample.fields.map((f) => f.name),
        rows: (sample.rows as unknown[][]).map((r) => r.map(cell)),
      },
    });
  }
  return result;
}
