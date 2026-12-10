// E2E 用に dist/ を配信する小さな静的サーバー（依存なし）。
// python の http.server は同時接続に弱く、Playwright を並列で流すと読み込みが詰まるため置き換えた。
// 使い方: node scripts/serve-dist.mjs [port]
import { createServer } from 'node:http';
import { createReadStream, readFileSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../dist/', import.meta.url));
const port = Number(process.argv[2] ?? 4330);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
  '.data': 'application/octet-stream',
};

/**
 * dist/_headers（Cloudflare Pages 形式）の簡易パーサー。
 * 行頭に空白のない行が URL パターン（`*` はワイルドカード）、インデントした `Name: value` がヘッダー。
 * 同じヘッダーが複数のルールに当たったときは「, 」で連結する（Cloudflare と同じ）。
 */
function loadHeaderRules() {
  let text;
  try {
    text = readFileSync(join(root, '_headers'), 'utf8');
  } catch {
    return [];
  }
  const rules = [];
  let current = null;
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\s+$/, '');
    if (line === '' || line.startsWith('#')) continue;
    if (/^\s/.test(line)) {
      const i = line.indexOf(':');
      if (current && i > 0) current.headers.push([line.slice(0, i).trim(), line.slice(i + 1).trim()]);
    } else {
      const source = line.trim();
      const pattern = new RegExp('^' + source.split('*').map((p) => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
      current = { pattern, headers: [] };
      rules.push(current);
    }
  }
  return rules;
}

const headerRules = loadHeaderRules();

function headersFor(pathname) {
  const out = {};
  for (const rule of headerRules) {
    if (!rule.pattern.test(pathname)) continue;
    for (const [name, value] of rule.headers) {
      const key = name.toLowerCase();
      out[key] = out[key] ? `${out[key]}, ${value}` : value;
    }
  }
  return out;
}

/** URL のパスを dist 内のファイルに対応させる。dist の外は指せない。 */
async function resolveFile(urlPath) {
  const decoded = decodeURIComponent(urlPath.split('?')[0]);
  const target = normalize(join(root, decoded));
  if (!target.startsWith(root.endsWith(sep) ? root : root + sep)) return null;
  for (const candidate of [target, join(target, 'index.html')]) {
    try {
      const s = await stat(candidate);
      if (s.isFile()) return { path: candidate, size: s.size };
    } catch {
      // 次の候補へ
    }
  }
  return null;
}

createServer(async (req, res) => {
  const extra = headersFor(decodeURIComponent((req.url ?? '/').split('?')[0]));
  const file = await resolveFile(req.url ?? '/');
  if (!file) {
    const notFound = await resolveFile('/404.html');
    res.writeHead(404, { ...extra, 'content-type': TYPES['.html'] });
    if (notFound) createReadStream(notFound.path).pipe(res);
    else res.end('Not Found');
    return;
  }
  res.writeHead(200, {
    ...extra,
    'content-type': TYPES[extname(file.path)] ?? 'application/octet-stream',
    'content-length': file.size,
  });
  if (req.method === 'HEAD') res.end();
  else createReadStream(file.path).pipe(res);
}).listen(port, '127.0.0.1', () => {
  console.log(`dist を http://127.0.0.1:${port} で配信中`);
});
