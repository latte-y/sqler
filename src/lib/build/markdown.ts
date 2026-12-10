import { createMarkdownProcessor, type MarkdownRenderer } from '@astrojs/markdown-remark';
import remarkCjkFriendly from 'remark-cjk-friendly';

let processor: Promise<MarkdownRenderer> | undefined;

/** frontmatter 内の Markdown（問題文）を HTML にする。ビルド時のみ使用。 */
export async function renderMarkdown(source: string): Promise<string> {
  // 本文（解説）と同じく、日本語の強調が崩れないようにする（astro.config.mjs と合わせる）
  processor ??= createMarkdownProcessor({ remarkPlugins: [remarkCjkFriendly] });
  const result = await (await processor).render(source);
  return result.code;
}
