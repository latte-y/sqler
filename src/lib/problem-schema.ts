import { z } from 'zod';

export const COURSE_IDS = [
  'basics',
  'join',
  'window',
  'pitfalls',
  'analytics',
  'logs',
  'quality',
  'modeling',
  'etl',
  'exam',
] as const;
export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export const DATASET_NAMES = ['ec', 'company', 'staging', 'events', 'warehouse'] as const;

export { TEST_CASES, type TestCaseId } from './test-cases';

export type CourseId = (typeof COURSE_IDS)[number];
export type Difficulty = (typeof DIFFICULTIES)[number];
export type DatasetName = (typeof DATASET_NAMES)[number];

/** 問題 frontmatter のスキーマ。Astro のコンテンツコレクションと検証スクリプトで共有する。 */
export const problemSchema = z.object({
  title: z.string().min(1),
  course: z.enum(COURSE_IDS),
  order: z.number().int().positive(),
  difficulty: z.enum(DIFFICULTIES),
  dataset: z.enum(DATASET_NAMES),
  ordered: z.boolean(),
  tags: z.array(z.string().min(1)),
  statement: z.string().min(1),
  answers: z.object({ postgres: z.string().min(1) }),
  /**
   * テーブルを作る・更新する問題で、解答のあとに実行する確認用の SELECT。
   * 指定すると、解答の結果ではなくこの SELECT の結果で採点する（模範解答・誤答・利用者の SQL のどれも同じ）。
   */
  check: z.string().min(1).optional(),
  wrongAnswers: z
    .array(z.object({ sql: z.string().min(1), reason: z.string().min(1) }))
    .optional(),
  hints: z.array(z.string().min(1)).optional(),
});

export type ProblemFrontmatter = z.infer<typeof problemSchema>;

/** `<3桁の順番>-<英小文字とハイフンの slug>.md` */
const FILENAME_RE = /^(\d{3})-([a-z0-9]+(?:-[a-z0-9]+)*)\.md$/;

export interface ParsedProblemPath {
  course: string;
  /** ファイル名先頭の 3 桁 */
  sequence: string;
  /** URL に使う slug（順番を除いた部分） */
  slug: string;
}

/** `basics/001-select-all-users.md` のようなパス（コース配下の相対パス）を分解する。不正なら null。 */
export function parseProblemPath(relativePath: string): ParsedProblemPath | null {
  const parts = relativePath.split(/[\\/]/).filter(Boolean);
  if (parts.length !== 2) return null;
  const [course, file] = parts;
  const m = FILENAME_RE.exec(file);
  if (!m) return null;
  return { course, sequence: m[1], slug: m[2] };
}
