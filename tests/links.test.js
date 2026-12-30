import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url);
const read = (path) => readFileSync(new URL(path, ROOT), 'utf8');
const isFile = (path) => existsSync(new URL(path, ROOT)) && statSync(new URL(path, ROOT)).isFile();
const pages = readdirSync(ROOT).filter((f) => f.endsWith('.html'));
const FONTS = JSON.parse(read('data/fonts.json'));
// Paths the Worker answers (wrangler.jsonc run_worker_first), not files.
const WORKER = /^\/(api\/|css$|mcp$)/;

test('every local link and asset on the pages exists', () => {
  const broken = [];
  for (const page of pages) {
    for (const [, url] of read(page).matchAll(/(?:href|src)="([^"#]+)/g)) {
      if (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(url)) continue;
      const path = url.split('?')[0].replace(/^\.?\//, '');
      if (!path || WORKER.test(`/${path}`)) continue;
      if (![path, `${path}.html`, `${path}/index.html`].some(isFile)) broken.push(`${page}: ${url}`);
    }
  }
  assert.deepEqual(broken, []);
});

test('every font has its web copy', () => {
  assert.deepEqual(FONTS.filter((f) => !isFile(f.web)).map((f) => f.id), []);
});

test('font ids used in scripts exist, directly or as an alias', () => {
  const known = new Set(FONTS.flatMap((f) => [f.id, ...(f.aliases ?? [])]));
  const missing = [];
  for (const file of readdirSync(new URL('js/', ROOT)).filter((f) => f.endsWith('.js'))) {
    for (const [, id] of read(`js/${file}`).matchAll(/'((?:unicode|mlu|fml|ml-tt|ml-kv)-[a-z0-9-]+)'/g)) {
      if (!known.has(id)) missing.push(`js/${file}: ${id}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('every old font id redirects its web copy to a file that exists', () => {
  const ids = new Set(FONTS.map((f) => f.id));
  const redirects = new Map(
    read('_redirects').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split(/\s+/)),
  );
  const problems = [];
  for (const font of FONTS) {
    for (const alias of font.aliases ?? []) {
      if (ids.has(alias)) problems.push(`${alias} is both a font and an alias`);
      const to = redirects.get(`/fonts/web/${alias}.woff2`);
      if (to !== `/${font.web}`) problems.push(`${alias}: redirects to ${to}, expected /${font.web}`);
    }
  }
  for (const to of new Set([...redirects.values()].map((v) => v))) {
    if (to.startsWith('/') && !isFile(to.slice(1))) problems.push(`redirect target missing: ${to}`);
  }
  assert.deepEqual(problems, []);
});
