// Run after changing font files: bumps FONT_VERSION (fonts are cached for a week) in every script that
// loads fonts and, since those scripts are cached for a year, gives each a ?v= no page has used before.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url);
const read = (path) => readFileSync(new URL(path, ROOT), 'utf8');
const write = (path, text) => writeFileSync(new URL(path, ROOT), text);
const files = [
  ...readdirSync(ROOT).filter((f) => f.endsWith('.html')),
  ...readdirSync(new URL('js/', ROOT)).filter((f) => f.endsWith('.js')).map((f) => `js/${f}`),
];

const versions = files.flatMap((f) => [...read(f).matchAll(/\.(?:js|css)\?v=(\d+)/g)].map((m) => Number(m[1])));
const next = Math.max(...versions) + 1;
const scripts = files.filter((f) => f.startsWith('js/') && /const FONT_VERSION = \d+;/.test(read(f)));
if (!scripts.length) throw new Error('no FONT_VERSION found in js/');

for (const script of scripts) {
  write(script, read(script).replace(/const FONT_VERSION = (\d+);/, (_, v) => `const FONT_VERSION = ${Number(v) + 1};`));
  const name = script.slice('js/'.length).replace('.', '\\.');
  const ref = new RegExp(`(/${name}\\?v=)\\d+`, 'g');
  for (const f of files) {
    const text = read(f);
    const bumped = text.replace(ref, `$1${next}`);
    if (bumped !== text) write(f, bumped);
  }
  console.log(`${script}: FONT_VERSION bumped, ?v=${next}`);
}
