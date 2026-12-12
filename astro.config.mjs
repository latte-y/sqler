// @ts-check
import { readdirSync, existsSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import remarkCjkFriendly from 'remark-cjk-friendly';
import licenses from './src/integrations/licenses.mjs';

// 本番 URL（canonical / OGP / sitemap / robots.txt に使われる）。別の URL で試すときだけ環境変数 SITE_URL で上書きする。
// ドメインを変えるときは wrangler.jsonc と .github/workflows/ci.yml も合わせて直すこと。
const SITE = (process.env.SITE_URL || 'https://sqler.dev').trim();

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
    licenses(),
    sitemap({
      filter: (page) => {
        const m = /\/courses\/([^/]+)\/?$/.exec(page);
        if (m && !courseHasProblems(m[1])) return false;
        return !/\/(404|me|licenses)\/?$/.test(page); // /about/ と /privacy/ は載せる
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
