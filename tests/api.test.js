import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { api, convert, looksLegacy, resolveFonts, handleRpc } from '../worker/api.js';

const FONTS = JSON.parse(readFileSync(new URL('../data/fonts.json', import.meta.url)));
const ORIGIN = 'https://kalkandam.in';
const call = (path, init) => api(new Request(ORIGIN + path, init), new URL(ORIGIN + path), FONTS);

test('convert detects input and converts both ways', () => {
  assert.equal(convert('കേരളം', 'fml'), 'tIcfw');
  assert.equal(convert('tIcfw', 'unicode'), 'കേരളം');
  assert.equal(convert('ente kEraLam', 'unicode'), 'എന്റെ കേരളം');
  assert.equal(convert('കേരളം', 'manglish'), 'keralam');
  assert.equal(convert('ഉണ്ട്', 'ml', { display: true }), 'Dïv');
  assert.throws(() => convert('x', 'nope'), RangeError);
});

test('legacy text is told apart from Manglish', () => {
  for (const s of ['tIcfw', 'HmWw', 'C¶s¯ Gähpw']) assert.equal(looksLegacy(s), true, s);
  for (const s of ['ente kEraLam', 'sneham', 'nanni', 'bhaarathaM']) assert.equal(looksLegacy(s), false, s);
});

test('family names resolve to every style, Unicode first', () => {
  const manjari = resolveFonts(FONTS, ['Manjari']);
  assert.ok(manjari.length >= 3);
  assert.ok(manjari.every((f) => f.family === 'Manjari' && f.encoding === 'unicode'));
  assert.equal(resolveFonts(FONTS, ['unicode-chilanka-regular'])[0].id, 'unicode-chilanka-regular');
});

test('/css returns @font-face with CORS', async () => {
  const res = await call('/css?family=Anek+Malayalam');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
  const css = await res.text();
  assert.match(css, /font-family: 'Anek Malayalam'/);
  assert.match(css, /font-weight: 100 900/);
  assert.equal((await call('/css?family=zzzz-not-a-font')).status, 404);
});

test('ids retired by a font update still resolve to their replacement', async () => {
  const font = FONTS.find((f) => f.aliases?.length);
  if (!font) return;
  const [old] = font.aliases;
  assert.equal(resolveFonts(FONTS, [old])[0].id, font.id);
  const css = await (await call(`/css?font=${old}`)).text();
  assert.ok(css.includes(font.web), css);
  assert.equal((await call(`/api/fonts/${old}`)).status, 200);
});

test('/api/fonts/:font prepares text for legacy fonts', async () => {
  const out = await (await call('/api/fonts/FML%20Karthika?text=%E0%B4%93%E0%B4%A3%E0%B4%82')).json();
  assert.equal(out.font.encoding, 'fml');
  assert.equal(out.font.style, 'Regular');
  assert.equal(out.text_unicode, 'ഓണം');
  assert.equal(out.text, 'HmWw');
  assert.match(out.font.ttf_url, /^https:\/\/raw\.githubusercontent\.com\//);
});

test('/api/convert answers in plain text or JSON', async () => {
  assert.equal(await (await call('/api/convert?to=unicode&text=tIcfw')).text(), 'കേരളം');
  const json = await (await call('/api/convert?to=fml&format=json&text=%E0%B4%95%E0%B5%87%E0%B4%B0%E0%B4%B3%E0%B4%82')).json();
  assert.equal(json.text, 'tIcfw');
  assert.equal((await call('/api/convert?to=ml')).status, 400);
});

test('non-API paths fall through to static assets', async () => {
  assert.equal(await call('/about'), null);
  assert.equal(await call('/fonts/web/x.woff2'), null);
});

test('MCP: initialize, list and call tools', async () => {
  const init = handleRpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } }, FONTS, ORIGIN);
  assert.equal(init.result.protocolVersion, '2025-06-18');
  assert.ok(init.result.capabilities.tools);
  assert.equal(handleRpc({ jsonrpc: '2.0', method: 'notifications/initialized' }, FONTS, ORIGIN), null);

  const tools = handleRpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, FONTS, ORIGIN).result.tools.map((t) => t.name);
  assert.deepEqual(tools, ['search_fonts', 'use_font', 'convert_text']);

  const used = handleRpc({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'use_font', arguments: { font: 'Manjari', text: 'ഓണം' } } }, FONTS, ORIGIN);
  assert.equal(used.result.structuredContent.font.id, 'unicode-manjari-regular');
  assert.equal(used.result.structuredContent.text, 'ഓണം');

  const missing = handleRpc({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'use_font', arguments: { font: 'zzzz-nothing' } } }, FONTS, ORIGIN);
  assert.equal(missing.result.isError, true);
  assert.equal(handleRpc({ jsonrpc: '2.0', id: 5, method: 'nope' }, FONTS, ORIGIN).error.code, -32601);
});

test('MCP over HTTP: POST works, notifications get 202, GET is 405', async () => {
  const post = (body) => call('/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal((await post({ jsonrpc: '2.0', id: 1, method: 'ping' })).status, 200);
  assert.equal((await post({ jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202);
  assert.equal((await call('/mcp')).status, 405);
});

test('font URLs use https on kalkandam.in and the local origin in dev', async () => {
  const urlFor = async (origin) => {
    const path = '/api/fonts/Manjari';
    const res = await api(new Request(origin + path), new URL(origin + path), FONTS);
    return (await res.json()).font.woff2_url;
  };
  assert.equal(await urlFor('http://kalkandam.in'), 'https://kalkandam.in/fonts/web/unicode-manjari-regular.woff2');
  assert.equal(await urlFor('http://www.kalkandam.in'), 'https://kalkandam.in/fonts/web/unicode-manjari-regular.woff2');
  assert.equal(await urlFor('http://localhost:8787'), 'http://localhost:8787/fonts/web/unicode-manjari-regular.woff2');
});

test('/api/fonts has the same shape with or without a search', async () => {
  const bare = await (await call('/api/fonts')).json();
  const search = await (await call('/api/fonts?q=manjari')).json();
  assert.ok(Array.isArray(bare.fonts) && bare.fonts.length > 0);
  assert.ok(Array.isArray(search.fonts) && search.fonts.length > 0);
  assert.equal(typeof bare.total, 'number');
});

test('fonts say whether they are variable and what file format they are', async () => {
  const anek = (await (await call('/api/fonts/Anek%20Malayalam')).json()).font;
  assert.equal(anek.variable, true);
  assert.equal(anek.file_format, 'ttf');
  const chilanka = (await (await call('/api/fonts/Chilanka')).json()).font;
  assert.equal(chilanka.variable, false);
});

test('a malformed font name is a 400, not a crash', async () => {
  assert.equal((await call('/api/fonts/%E0')).status, 400);
});

test('a browser opening /mcp falls through to the page, mcp clients still get 405', async () => {
  assert.equal(await call('/mcp', { headers: { Accept: 'text/html,application/xhtml+xml,*/*;q=0.8' } }), null);
  assert.equal((await call('/mcp', { headers: { Accept: 'text/event-stream' } })).status, 405);
  assert.equal((await call('/mcp', { headers: { Accept: 'text/html, text/event-stream' } })).status, 405);
  assert.equal((await call('/mcp')).status, 405);
});

test('fonts their makers sell are flagged as paid, others are not', async () => {
  const { font: kv } = await (await call('/api/fonts/Ayisha')).json();
  assert.equal(kv.paid, true);
  assert.equal(kv.owner, 'Veerankutty');
  const { font: free } = await (await call('/api/fonts/Manjari')).json();
  assert.equal(free.paid, false);
});
