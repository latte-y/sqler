import { getCollection, type CollectionEntry } from 'astro:content';
import { COURSES } from '../data/courses';
import { MIN_TIP_PROBLEMS, matchesTip, type Tip } from '../data/tips';
import { parseProblemPath, type CourseId } from './problem-schema';

export type ProblemEntry = CollectionEntry<'problems'>;

export interface ProblemRef {
  slug: string;
  entry: ProblemEntry;
}

/** 全問題を、コース内の order 順（コース間は定義順に依らず course 名順）で返す。 */
export async function getAllProblems(): Promise<ProblemRef[]> {
  const entries = await getCollection('problems');
  const refs = entries.map((entry) => {
    const parsed = parseProblemPath(`${entry.id}.md`);
    if (!parsed) throw new Error(`問題ファイル名が不正です: ${entry.id}`);
    return { slug: parsed.slug, entry };
  });
  return refs.sort(
    (a, b) =>
      a.entry.data.course.localeCompare(b.entry.data.course) ||
      a.entry.data.order - b.entry.data.order,
  );
}

export async function getCourseProblems(course: CourseId): Promise<ProblemRef[]> {
  return (await getAllProblems()).filter((p) => p.entry.data.course === course);
}

/** サイト全体の並び順（コースの定義順 → 問題の order）。問題ナビ・次の問題への導線で使う。 */
export async function getOrderedProblems(): Promise<ProblemRef[]> {
  const all = await getAllProblems();
  return COURSES.flatMap((c) =>
    all.filter((p) => p.entry.data.course === c.id).sort((a, b) => a.entry.data.order - b.entry.data.order),
  );
}

const DIFFICULTY_RANK = { easy: 0, medium: 1, hard: 2 } as const;

/** Tips に対応する問題を、易しい順（同じ難易度ならサイト全体の並び順）で返す。少なすぎる Tips はビルドを止める。 */
export async function getTipProblems(tip: Tip): Promise<ProblemRef[]> {
  const ordered = await getOrderedProblems();
  const problems = ordered
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => matchesTip(tip, p.entry.data.tags))
    .sort(
      (a, b) =>
        DIFFICULTY_RANK[a.p.entry.data.difficulty] - DIFFICULTY_RANK[b.p.entry.data.difficulty] || a.i - b.i,
    )
    .map(({ p }) => p);
  if (problems.length < MIN_TIP_PROBLEMS) {
    throw new Error(
      `Tips「${tip.name}」の練習問題が ${problems.length} 問しかありません（${MIN_TIP_PROBLEMS} 問以上必要）。src/data/tips.ts のタグを見直してください`,
    );
  }
  return problems;
}
