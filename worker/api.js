// Public, keyless API so any AI tool (Claude, ChatGPT, Gemini, Cursor, scripts) can use Kalkandam's
// fonts and converters: JSON/text endpoints, a Google-Fonts-style CSS endpoint, and an MCP server.
import { toLegacy, fromLegacy, toManglish, fromManglish, normalize } from '../js/malayalam.js';

const REPO = 'Dexters-Hub/kalkandam';
const RAW = `https://raw.githubusercontent.com/${REPO}/main/`;
const MAX_TEXT = 20000;
export const TARGETS = ['unicode', 'ml', 'fml', 'kv', 'manglish'];
const LEGACY = new Set(['ml', 'fml', 'kv']);

export const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, Authorization, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID',
  'Access-Control-Expose-Headers': 'Mcp-Session-Id, Mcp-Protocol-Version',
  'Access-Control-Max-Age': '86400',
};

const json = (body, status = 200, extra = {}) => new Response(JSON.stringify(body, null, 2), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff', ...CORS, ...extra },
});
const text = (body, type, status = 200, extra = {}) => new Response(body, {
  status,
  headers: { 'Content-Type': `${type}; charset=utf-8`, 'X-Content-Type-Options': 'nosniff', ...CORS, ...extra },
});

// ---------- fonts ----------

const isVariable = (font) => /wght/.test(font.id);
// Unicode fonts keep their real family name so weights group like Google Fonts; legacy ones are
// prefixed with their collection because e.g. "Kala" exists as both ML-TT and FML.
export const cssFamily = (font) => (font.encoding === 'unicode' ? font.family : `${font.collection} ${font.family}`);
const encodePath = (path) => path.split('/').map(encodeURIComponent).join('/');

export function describe(font, origin) {
  const legacy = LEGACY.has(font.encoding);
  return {
    id: font.id,
    name: font.name,
    family: font.family,
    css_family: cssFamily(font),
    style: font.style,
    weight: isVariable(font) ? '100 900' : font.weight,
    italic: font.italic,
    collection: font.collection,
    encoding: font.encoding,
    needs_conversion: legacy,
    variable: isVariable(font),
    file_format: font.file.split('.').pop().toLowerCase(),
    css_url: `${origin}/css?font=${encodeURIComponent(font.id)}`,
    woff2_url: `${origin}/${encodePath(font.web)}`,
    ttf_url: RAW + encodePath(font.file),
    page_url: `${origin}/?font=${encodeURIComponent(font.id)}`,
    license: font.license || null,
    owner: font.owner || font.foundry || font.designer || null,
    copyright: font.copyright || null,
  };
}

const fold = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');

export function findFonts(fonts, { query = '', encoding = '', collection = '', limit = 20 } = {}) {
  const q = fold(query);
  const enc = String(encoding || '').toLowerCase();
  const col = fold(collection);
  const scored = [];
  for (const font of fonts) {
    if (enc && font.encoding !== enc) continue;
    if (col && fold(font.collection) !== col) continue;
    let score = 1;
    if (q) {
      const fam = fold(font.family);
      const name = fold(font.name);
      if (fold(font.id) === q) score = 100;
      else if (fam === q) score = 90 - Math.abs(400 - font.weight) / 100 - (font.italic ? 1 : 0);
      else if (name === q) score = 80;
      else if (fam.startsWith(q) || name.startsWith(q)) score = 60;
      else if (name.includes(q) || fold(font.id).includes(q)) score = 40;
      else if (fold(`${font.designer} ${font.foundry} ${font.owner}`).includes(q)) score = 20;
      else continue;
    }
    // Unicode fonts first when nothing else decides: they work everywhere without conversion.
    if (font.encoding === 'unicode') score += 0.5;
    scored.push([score, font]);
  }
  scored.sort((a, b) => b[0] - a[0]);
  const n = Math.max(1, Math.min(Number(limit) || 20, 100));
  return { total: scored.length, fonts: scored.slice(0, n).map(([, f]) => f) };
}

// Resolve ids or family names ("Manjari", "unicode-manjari-bold", "FML Kala") to font records.
export function resolveFonts(fonts, refs) {
  const out = [];
  const seen = new Set();
  const add = (f) => { if (!seen.has(f.id)) { seen.add(f.id); out.push(f); } };
  for (const ref of refs) {
    const r = fold(ref);
    if (!r) continue;
    const byId = fonts.find((f) => fold(f.id) === r);
    if (byId) { add(byId); continue; }
    const fam = fonts.filter((f) => fold(cssFamily(f)) === r || fold(f.family) === r || fold(f.name) === r);
    if (fam.length) {
      // A bare family name that exists in several collections: prefer the Unicode one.
      const uni = fam.filter((f) => f.encoding === 'unicode');
      (uni.length && fold(cssFamily(uni[0])) === r ? uni : fam.filter((f) => fold(cssFamily(f)) === fold(cssFamily(fam[0])))).forEach(add);
      continue;
    }
    const loose = findFonts(fonts, { query: ref, limit: 1 }).fonts[0];
    if (loose) add(loose);
  }
  return out;
}

export function fontCss(list, origin) {
  return list.map((font) => [
    `/* ${font.name} (${font.collection}${LEGACY.has(font.encoding) ? `, ${font.encoding.toUpperCase()} encoding: convert Unicode text first, ${origin}/api/convert?to=${font.encoding}&display=1&text=...` : ''}) */`,
    '@font-face {',
    `  font-family: '${cssFamily(font).replace(/'/g, "\\'")}';`,
    `  font-style: ${font.italic ? 'italic' : 'normal'};`,
    `  font-weight: ${isVariable(font) ? '100 900' : font.weight};`,
    '  font-display: swap;',
    `  src: url(${origin}/${encodePath(font.web)}) format('woff2');`,
    '}',
  ].join('\n')).join('\n\n') + '\n';
}

// ---------- conversion ----------

const looksUnicode = (s) => /[ഀ-ൿ]/.test(s);
// Legacy-encoded text uses Latin-1 symbols and few vowels ("C¶s¯", "tIcfw"); Manglish reads like words.
export function looksLegacy(s) {
  if (/[\u0080-ÿ{}[\]\\|^`]/.test(s)) return true;
  const letters = s.match(/[A-Za-z]/g) || [];
  if (!letters.length) return false;
  const vowels = (s.match(/[aeiouAEIOU]/g) || []).length;
  return vowels / letters.length < 0.25;
}

export function convert(input, to, { from = 'auto', display = false } = {}) {
  const src = String(input ?? '').slice(0, MAX_TEXT);
  to = String(to || '').toLowerCase();
  from = String(from || 'auto').toLowerCase();
  if (!TARGETS.includes(to)) throw new RangeError(`"to" must be one of ${TARGETS.join(', ')}`);
  if (!['auto', 'unicode', 'legacy', 'manglish', ...LEGACY].includes(from)) throw new RangeError('"from" must be auto, unicode, legacy (ml/fml/kv) or manglish');
  if (from === 'auto') from = looksUnicode(src) ? 'unicode' : (looksLegacy(src) ? 'legacy' : 'manglish');
  if (LEGACY.has(from)) from = 'legacy';

  let unicode;
  if (from === 'unicode') unicode = normalize(src);
  else if (from === 'legacy') unicode = fromLegacy(src);
  else unicode = fromManglish(src);

  if (to === 'unicode') return unicode;
  if (to === 'manglish') return toManglish(unicode);
  return toLegacy(unicode, to, { forDisplay: Boolean(display) });
}

// ---------- MCP (Streamable HTTP, stateless, JSON responses) ----------

const PROTOCOLS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];

const INSTRUCTIONS = `Kalkandam (kalkandam.in) hosts 700+ Malayalam fonts (Unicode and legacy ML-TT, FML, ML-KV) and converters.
Workflow for posters, reels, thumbnails, slides, web pages and images:
1. search_fonts to pick a font (Unicode fonts such as Anek Malayalam, Manjari, Chilanka, Karumbi, Gayathri work directly).
2. use_font with the font and the Malayalam text: it returns the CSS @font-face (paste into HTML/SVG), the WOFF2 and TTF URLs (for Pillow, ffmpeg drawtext, Canvas, Remotion, After Effects, Figma, Canva uploads) and the text already converted to the encoding that font needs.
3. Legacy fonts (ML-TT, FML, ML-KV) do NOT render Unicode Malayalam: always use the converted text use_font or convert_text returns. Legacy fonts are also the safest choice for tools without complex-script shaping (Pillow without libraqm, ffmpeg drawtext, old design apps), because each glyph is a plain character.
4. convert_text also turns Manglish (e.g. "ente keralam") into Malayalam and back.
Always show the user the font's licence/owner info when you hand over a design.`;

const TOOLS = [
  {
    name: 'search_fonts',
    title: 'Search Malayalam fonts',
    description: 'Search the 700+ Malayalam fonts on kalkandam.in by name, family, designer or foundry, optionally filtered by encoding. Returns ids, CSS family names, CSS/WOFF2/TTF URLs and licence info. Call with no query to list popular Unicode fonts.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Font name, family, designer or foundry, e.g. "Anek Malayalam", "Manjari", "Karthika", "SMC".' },
        encoding: { type: 'string', enum: ['unicode', 'ml', 'fml', 'kv'], description: 'unicode works with normal Malayalam text; ml/fml/kv are legacy fonts that need converted text.' },
        limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
      },
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'use_font',
    title: 'Use a Malayalam font',
    description: 'Get everything needed to render Malayalam text in a font: CSS @font-face, WOFF2/TTF download URLs, and (if text is given) the text converted to the encoding that font needs. Use this before writing HTML, SVG, canvas, video or image code with Malayalam text.',
    inputSchema: {
      type: 'object',
      properties: {
        font: { type: 'string', description: 'Font id from search_fonts, or a family/name such as "Anek Malayalam" or "FML Karthika".' },
        text: { type: 'string', description: 'Malayalam text (Unicode or Manglish) to prepare for this font.' },
      },
      required: ['font'],
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'convert_text',
    title: 'Convert Malayalam text',
    description: 'Convert Malayalam between Unicode, legacy font encodings (ml = ML-TT, fml = FML, kv = ML-KV) and Manglish (Latin transliteration). Input type is detected automatically unless "from" is given.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: `Text to convert (up to ${MAX_TEXT} characters).` },
        to: { type: 'string', enum: TARGETS },
        from: { type: 'string', enum: ['auto', 'unicode', 'legacy', 'manglish'], default: 'auto' },
        display: { type: 'boolean', default: false, description: 'For legacy targets: true when the result will be rendered in a browser/HTML/SVG (uses a visible glyph for ണ്ട), false for pasting into Photoshop, Illustrator, PageMaker or Word.' },
      },
      required: ['text', 'to'],
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
];

const POPULAR = ['Anek Malayalam', 'Manjari', 'Chilanka', 'Gayathri', 'Karumbi', 'Noto Sans Malayalam', 'Noto Serif Malayalam', 'Baloo Chettan 2', 'Arima', 'Meera', 'Rachana', 'Keraleeyam', 'Uroob', 'Dyuthi'];

const styleCost = (f) => (isVariable(f) ? 0 : Math.abs(400 - f.weight)) + (f.italic ? 1000 : 0) + (f.collection === 'Unicode' ? 0 : 0.5);

function popular(fonts) {
  const out = [];
  for (const fam of POPULAR) {
    const all = fonts.filter((x) => x.encoding === 'unicode' && fold(x.family) === fold(fam));
    if (all.length) out.push(all.reduce((best, f) => (styleCost(f) < styleCost(best) ? f : best)));
  }
  return out;
}

export function useFont(fonts, ref, sample, origin) {
  const matches = resolveFonts(fonts, [ref]);
  if (!matches.length) return null;
  // A family name gives several styles; hand back the regular one.
  const font = matches.reduce((best, f) => (styleCost(f) < styleCost(best) ? f : best));
  const family = resolveFonts(fonts, [cssFamily(font)]);
  const legacy = LEGACY.has(font.encoding);
  const out = {
    font: describe(font, origin),
    css: fontCss(family.length ? family : [font], origin),
    css_link: `<link rel="stylesheet" href="${origin}/css?family=${encodeURIComponent(cssFamily(font))}">`,
    css_rule: `font-family: '${cssFamily(font)}', 'Anek Malayalam', sans-serif;`,
  };
  if (sample != null && sample !== '') {
    const unicode = convert(sample, 'unicode');
    out.text_unicode = unicode;
    if (legacy) {
      out.text = convert(unicode, font.encoding, { from: 'unicode', display: true });
      out.text_for_design_apps = convert(unicode, font.encoding, { from: 'unicode' });
      out.note = `${font.collection} is a legacy font: render "text" (not the Unicode) in this font. Use "text_for_design_apps" when pasting into Photoshop/Illustrator/PageMaker.`;
    } else {
      out.text = unicode;
    }
  }
  return out;
}

const toolResult = (data) => ({
  content: [{ type: 'text', text: typeof data === 'string' ? data : JSON.stringify(data, null, 2) }],
  ...(typeof data === 'string' ? {} : { structuredContent: data }),
});
const toolError = (message) => ({ content: [{ type: 'text', text: message }], isError: true });

function callTool(name, args, fonts, origin) {
  args = args && typeof args === 'object' ? args : {};
  try {
    if (name === 'search_fonts') {
      if (!args.query && !args.encoding) {
        return toolResult({ note: 'Popular Unicode fonts. Pass query or encoding to search all 700+.', fonts: popular(fonts).map((f) => describe(f, origin)) });
      }
      const { total, fonts: found } = findFonts(fonts, args);
      return toolResult({ total, fonts: found.map((f) => describe(f, origin)) });
    }
    if (name === 'use_font') {
      const out = useFont(fonts, args.font, args.text, origin);
      return out ? toolResult(out) : toolError(`No font matches "${args.font}". Try search_fonts.`);
    }
    if (name === 'convert_text') {
      return toolResult({ text: convert(args.text, args.to, { from: args.from, display: args.display }) });
    }
    return null;
  } catch (err) {
    return toolError(err.message);
  }
}

const rpcError = (id, code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

export function handleRpc(msg, fonts, origin) {
  if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return rpcError(msg?.id, -32600, 'Invalid Request');
  const { id, method, params = {} } = msg;
  if (id === undefined) return null; // notification
  switch (method) {
    case 'initialize': {
      const asked = params.protocolVersion;
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: 'kalkandam', title: 'Kalkandam Malayalam fonts', version: '1.0.0', websiteUrl: origin },
          instructions: INSTRUCTIONS,
        },
      };
    }
    case 'ping':
      return { jsonrpc: '2.0', id, result: {} };
    case 'tools/list':
      return { jsonrpc: '2.0', id, result: { tools: TOOLS } };
    case 'tools/call': {
      const result = callTool(params.name, params.arguments, fonts, origin);
      return result ? { jsonrpc: '2.0', id, result } : rpcError(id, -32602, `Unknown tool: ${params.name}`);
    }
    case 'resources/list':
      return { jsonrpc: '2.0', id, result: { resources: [] } };
    case 'prompts/list':
      return { jsonrpc: '2.0', id, result: { prompts: [] } };
    default:
      return rpcError(id, -32601, `Method not found: ${method}`);
  }
}

async function mcp(request, fonts, origin) {
  if (request.method === 'GET') {
    // No server-initiated stream; clients fall back to plain POST.
    return new Response(null, { status: 405, headers: { Allow: 'POST', ...CORS } });
  }
  if (request.method === 'DELETE') return new Response(null, { status: 405, headers: { Allow: 'POST', ...CORS } });
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST', ...CORS } });
  const raw = await request.text();
  if (raw.length > 100_000) return json(rpcError(null, -32600, 'Request too large'), 413);
  let body;
  try { body = JSON.parse(raw); } catch { return json(rpcError(null, -32700, 'Parse error'), 400); }
  if (Array.isArray(body)) {
    const replies = body.map((m) => handleRpc(m, fonts, origin)).filter(Boolean);
    return replies.length ? json(replies) : new Response(null, { status: 202, headers: CORS });
  }
  const reply = handleRpc(body, fonts, origin);
  return reply ? json(reply) : new Response(null, { status: 202, headers: CORS });
}

// ---------- HTTP routes ----------

async function params(request, url) {
  const out = Object.fromEntries(url.searchParams);
  if (request.method === 'POST') {
    const type = request.headers.get('Content-Type') || '';
    const raw = (await request.text()).slice(0, MAX_TEXT * 4 + 2000);
    if (type.includes('application/json')) {
      try { Object.assign(out, JSON.parse(raw)); } catch { throw new RangeError('Body is not valid JSON'); }
    } else if (type.includes('application/x-www-form-urlencoded')) {
      Object.assign(out, Object.fromEntries(new URLSearchParams(raw)));
    } else if (raw) {
      out.text = raw;
    }
  }
  return out;
}

const truthy = (v) => v === true || v === 1 || /^(1|true|yes)$/i.test(String(v ?? ''));

// Returns a Response for API paths, or null to let static assets handle it.
export async function api(request, url, loadFonts) {
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const isApi = path === '/mcp' || path === '/css' || path.startsWith('/api/fonts') || path === '/api/convert';
  if (!isApi) return null;
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  const origin = /(^|\.)kalkandam\.in$/.test(url.hostname) ? 'https://kalkandam.in' : url.origin;
  const fonts = await loadFonts();

  if (path === '/mcp') return mcp(request, fonts, origin);

  if (!['GET', 'HEAD', 'POST'].includes(request.method)) return json({ error: 'method' }, 405);
  let p;
  try { p = await params(request, url); } catch (err) { return json({ error: err.message }, 400); }
  const cache = { 'Cache-Control': 'public, max-age=3600' };

  if (path === '/css') {
    const refs = [...url.searchParams.getAll('family'), ...url.searchParams.getAll('font')]
      .flatMap((v) => v.split(/[|,]/));
    const list = resolveFonts(fonts, refs);
    if (!list.length) return text('/* No fonts matched. Use ?family=Anek+Malayalam or ?font=<id> (ids: /api/fonts) */\n', 'text/css', 404);
    return text(fontCss(list, origin), 'text/css', 200, cache);
  }

  if (path === '/api/fonts') {
    if (!p.q && !p.query && !p.encoding && !p.collection && !p.limit) {
      return json({ total: fonts.length, note: 'Popular Unicode fonts. Search all with ?q=name&encoding=unicode|ml|fml|kv&limit=20', fonts: popular(fonts).map((f) => describe(f, origin)) }, 200, cache);
    }
    const { total, fonts: found } = findFonts(fonts, { query: p.q || p.query, encoding: p.encoding, collection: p.collection, limit: p.limit });
    return json({ total, fonts: found.map((f) => describe(f, origin)) }, 200, cache);
  }

  if (path.startsWith('/api/fonts/')) {
    const ref = decodeURIComponent(path.slice('/api/fonts/'.length));
    let out;
    try { out = useFont(fonts, ref, p.text, origin); } catch (err) { return json({ error: err.message }, 400); }
    return out ? json(out, 200, cache) : json({ error: `No font matches "${ref}"` }, 404);
  }

  // /api/convert
  if (p.text == null) return json({ error: 'Pass text and to, e.g. /api/convert?to=ml&text=കേരളം', targets: TARGETS }, 400);
  let result;
  try { result = convert(p.text, p.to, { from: p.from, display: truthy(p.display) }); } catch (err) { return json({ error: err.message }, 400); }
  // Plain text by default so browsing agents (ChatGPT, Gemini) can read the answer straight off the page.
  if (p.format === 'json' || /^application\/json/.test(request.headers.get('Accept') || '')) {
    return json({ text: result, to: p.to });
  }
  return text(result, 'text/plain');
}
