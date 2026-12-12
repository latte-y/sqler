// @ts-check
// 配布物（ブラウザに届く JS・CSS・wasm）に含まれるオープンソースの著作権表示を
// dist/licenses/third-party.txt に書き出す Astro インテグレーション。
// npm パッケージは「実際にバンドルされたモジュール」から集めるので、依存を足しても一覧が古くならない。
import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * CSS や HTML 内のスクリプトに取り込まれ、JS のモジュールとしては現れないパッケージ。
 * @shikijs/themes はビルド時にコードの色付けに使い、配色（dark-plus）が HTML に残る
 */
const EXTRA_PACKAGES = ['astro', 'tailwindcss', '@tailwindcss/typography', '@shikijs/themes'];

/** PGlite の wasm に組み込まれているもの（PGlite のビルド設定のリンク対象）。本文は src/licenses/ に置く */
const NATIVE = [
  { name: 'PostgreSQL', license: 'PostgreSQL License', url: 'https://www.postgresql.org/', file: 'postgresql.txt' },
  { name: 'ICU', license: 'Unicode-3.0 ほか', url: 'https://icu.unicode.org/', file: 'icu.txt' },
  { name: 'libxml2', license: 'MIT', url: 'https://gitlab.gnome.org/GNOME/libxml2', file: 'libxml2.txt' },
  { name: 'libxslt', license: 'MIT', url: 'https://gitlab.gnome.org/GNOME/libxslt', file: 'libxslt.txt' },
  { name: 'zlib', license: 'Zlib', url: 'https://zlib.net/', file: 'zlib.txt' },
  { name: 'LZ4', license: 'BSD-2-Clause', url: 'https://lz4.org/', file: 'lz4.txt' },
  { name: 'Emscripten', license: 'MIT / NCSA', url: 'https://emscripten.org/', file: 'emscripten.txt' },
  { name: 'musl', license: 'MIT', url: 'https://musl.libc.org/', file: 'musl.txt' },
];

/** 配色を借りているもの（コードの色付けと SQL エディタの配色）。本文は src/licenses/ に置く */
const DESIGN = [
  {
    name: 'Visual Studio Code の Dark+ テーマ',
    license: 'MIT',
    url: 'https://github.com/microsoft/vscode',
    file: 'vscode-dark-plus.txt',
  },
];

const LICENSE_FILE = /^(licen[sc]e|copying|notice)([.-].*)?$/i;

/** モジュール ID（絶対パス）から、それを含む npm パッケージのディレクトリを返す。 @param {string} id */
export function packageDirOf(id) {
  const path = id.replace(/^\0/, '').split('?')[0];
  const at = path.lastIndexOf('/node_modules/');
  if (at < 0) return null;
  const rest = path.slice(at + '/node_modules/'.length).split('/');
  const name = rest[0].startsWith('@') ? rest.slice(0, 2).join('/') : rest[0];
  // Vite の仮想モジュール（.vite など）は対象外
  if (name === '' || name.startsWith('.')) return null;
  return path.slice(0, at) + '/node_modules/' + name;
}

/** @param {string} dir */
export function readPackageLicense(dir) {
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  const texts = readdirSync(dir)
    .filter((f) => LICENSE_FILE.test(f))
    .sort()
    .map((f) => readFileSync(join(dir, f), 'utf8').trim());
  const repo = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url;
  return {
    name: /** @type {string} */ (pkg.name),
    version: /** @type {string} */ (pkg.version),
    license: /** @type {string} */ (pkg.license ?? ''),
    url: /** @type {string} */ (pkg.homepage ?? repo ?? ''),
    text: texts.join('\n\n'),
  };
}

/** @returns {import('astro').AstroIntegration} */
export default function licenses() {
  /** @type {Set<string>} */
  const dirs = new Set();
  let root = new URL('../../', import.meta.url);

  /** バンドルに残ったモジュールのパッケージを記録する Vite プラグイン（本体と Worker の両方に入れる） */
  const collect = () => ({
    name: 'sqler:collect-licenses',
    /** @param {unknown} _options @param {Record<string, any>} bundle */
    generateBundle(_options, bundle) {
      // @ts-expect-error Vite の environment は Rollup の型には無い
      const env = this.environment?.name;
      if (env && env !== 'client') return; // サーバー側（ビルド時だけ動くコード）は配布しない
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue;
        for (const id of Object.keys(chunk.modules)) {
          const dir = packageDirOf(id);
          if (dir) dirs.add(dir);
        }
      }
    },
  });

  return {
    name: 'sqler:licenses',
    hooks: {
      'astro:config:setup': ({ config, updateConfig }) => {
        root = config.root;
        updateConfig({ vite: { plugins: [collect()], worker: { plugins: () => [collect()] } } });
      },
      'astro:build:done': ({ dir, logger }) => {
        for (const name of EXTRA_PACKAGES) dirs.add(fileURLToPath(new URL(`node_modules/${name}`, root)));
        const packages = [...dirs]
          .filter((d) => existsSync(join(d, 'package.json')))
          .map(readPackageLicense)
          .sort((a, b) => a.name.localeCompare(b.name));
        const missing = packages.filter((p) => p.text === '').map((p) => p.name);
        if (missing.length > 0) logger.warn(`ライセンス本文が同梱されていません: ${missing.join(', ')}`);
        if (!packages.some((p) => p.name === '@electric-sql/pglite')) {
          throw new Error('ライセンス一覧に PGlite がありません。Worker のバンドルを収集できていない可能性があります。');
        }

        const line = '='.repeat(78);
        const out = [
          'sqler が配布しているオープンソースソフトウェアの著作権表示とライセンス',
          'Third-party software notices for sqler',
          ...packages.map((p) =>
            [line, `${p.name} ${p.version}`, `License: ${p.license}`, p.url, '', p.text || '(パッケージにライセンス本文の同梱なし)'].join('\n'),
          ),
          ...NATIVE.map((n) =>
            [
              line,
              `${n.name}（PGlite の WebAssembly に含まれるもの）`,
              `License: ${n.license}`,
              n.url,
              '',
              readFileSync(new URL(`src/licenses/${n.file}`, root), 'utf8').trim(),
            ].join('\n'),
          ),
          ...DESIGN.map((n) =>
            [
              line,
              `${n.name}（サイトの配色の元にしたもの）`,
              `License: ${n.license}`,
              n.url,
              '',
              readFileSync(new URL(`src/licenses/${n.file}`, root), 'utf8').trim(),
            ].join('\n'),
          ),
        ].join('\n\n');
        const file = fileURLToPath(new URL('licenses/third-party.txt', dir));
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, out + '\n');
        logger.info(`ライセンス一覧: npm ${packages.length} 件 + wasm 内 ${NATIVE.length} 件 + 配色 ${DESIGN.length} 件`);
      },
    },
  };
}
