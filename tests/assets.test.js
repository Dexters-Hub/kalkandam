import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

// /js/* and /css/* are cached for a year (see _headers), so every reference must carry ?v=.
const ROOT = new URL('..', import.meta.url);
const read = (path) => readFileSync(new URL(path, ROOT), 'utf8');
const pages = readdirSync(ROOT).filter((f) => f.endsWith('.html'));
const scripts = readdirSync(new URL('js/', ROOT)).filter((f) => f.endsWith('.js')).map((f) => `js/${f}`);

test('every js and css reference is versioned', () => {
  const missing = [];
  for (const page of pages) {
    for (const [, url] of read(page).matchAll(/(?:src|href)="([^"]*\/(?:js|css)\/[^"]+)"/g)) {
      if (!url.includes('?v=')) missing.push(`${page}: ${url}`);
    }
  }
  for (const file of scripts) {
    for (const [, url] of read(file).matchAll(/(?:from\s+|import\()\s*'([^']+\.js[^']*)'/g)) {
      if (!url.includes('?v=')) missing.push(`${file}: ${url}`);
    }
  }
  assert.deepEqual(missing, []);
});
