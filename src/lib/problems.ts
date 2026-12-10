import { getCollection, type CollectionEntry } from 'astro:content';
import { COURSES } from '../data/courses';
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
