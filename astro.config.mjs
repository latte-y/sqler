// @ts-check
import { readdirSync, existsSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import remarkCjkFriendly from 'remark-cjk-friendly';

// TODO: 本番ドメインが決まったら差し替える（canonical / OGP / sitemap / robots.txt に使われる）
const SITE = 'https://sqler.example.com';

/** 問題が 0 件のコースのページは sitemap に載せない */
/** @param {string} course */
function courseHasProblems(course) {
  const dir = new URL(`./src/content/problems/${course}/`, import.meta.url);
  return existsSync(dir) && readdirSync(dir).some((f) => f.endsWith('.md'));
}

export default defineConfig({
  site: SITE,
  trailingSlash: 'always',
  // 「**強調（括弧）**の」のように全角記号の直後で ** を閉じても太字になるようにする
  markdown: { remarkPlugins: [remarkCjkFriendly] },
  integrations: [
    react(),
    sitemap({
      filter: (page) => {
        const m = /\/courses\/([^/]+)\/?$/.exec(page);
        if (m && !courseHasProblems(m[1])) return false;
        return !/\/(404|me)\/?$/.test(page);
      },
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
    // PGlite は wasm と data を自前で取得するため、依存の事前バンドルから外す
    optimizeDeps: { exclude: ['@electric-sql/pglite'] },
    worker: { format: 'es' },
  },
});
