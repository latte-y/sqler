import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { problemSchema } from './lib/problem-schema';

const problems = defineCollection({
  // 1 問 = 1 ファイル。id はコース/ファイル名（拡張子なし）
  loader: glob({
    pattern: '*/*.md',
    base: './src/content/problems',
    generateId: ({ entry }) => entry.replace(/\.md$/, ''),
  }),
  schema: problemSchema,
});

export const collections = { problems };
