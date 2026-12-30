// Public font and conversion API: JSON/text endpoints, @font-face CSS, and a stateless MCP server.
import { toLegacy, fromLegacy, toManglish, fromManglish, normalize } from '../js/malayalam.js';

const RAW = 'https://raw.githubusercontent.com/Dexters-Hub/kalkandam/main/';
const MAX_TEXT = 20000;
const TARGETS = ['unicode', 'ml', 'fml', 'kv', 'manglish'];
const LEGACY = new Set(['ml', 'fml', 'kv']);
const PROTOCOLS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const POPULAR = ['Anek Malayalam', 'Manjari', 'Chilanka', 'Gayathri', 'Karumbi', 'Noto Sans Malayalam', 'Noto Serif Malayalam', 'Baloo Chettan 2', 'Arima', 'Meera', 'Rachana', 'Keraleeyam', 'Uroob', 'Dyuthi'];

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, Authorization, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID',
  'Access-Control-Expose-Headers': 'Mcp-Session-Id, Mcp-Protocol-Version',
  'Access-Control-Max-Age': '86400',
};
const CACHE = { 'Cache-Control': 'public, max-age=3600' };

const text = (body, type, status = 200, extra = {}) => new Response(body, {
  status,
  headers: { 'Content-Type': `${type}; charset=utf-8`, 'X-Content-Type-Options': 'nosniff', ...CORS, ...extra },
});
const json = (body, status = 200, extra = {}) => text(JSON.stringify(body, null, 2), 'application/json', status, extra);
const empty = (status, extra = {}) => new Response(null, { status, headers: { ...CORS, ...extra } });

const fold = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const encodePath = (path) => path.split('/').map(encodeURIComponent).join('/');
const isVariable = (font) => font.id.includes('wght');
// Legacy families are prefixed with their collection: "Kala" exists as both ML-TT and FML.
const cssFamily = (font) => (font.encoding === 'unicode' ? font.family : `${font.collection} ${font.family}`);
// Lower is closer to a plain regular style; prefer the Unicode collection over its MLU copy.
const styleCost = (f) => (isVariable(f) ? 0 : Math.abs(400 - f.weight)) + (f.italic ? 1000 : 0) + (f.collection === 'Unicode' ? 0 : 0.5);
const mostRegular = (list) => list.reduce((best, f) => (styleCost(f) < styleCost(best) ? f : best));

function describe(font, origin) {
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
    needs_conversion: LEGACY.has(font.encoding),
    variable: isVariable(font),
    file_format: font.file.split('.').pop().toLowerCase(),
    css_url: `${origin}/css?font=${encodeURIComponent(font.id)}`,
    woff2_url: `${origin}/${encodePath(font.web)}`,
    ttf_url: RAW + encodePath(font.file),
    license: font.license || null,
    paid: font.rights === 'paid',
    owner: font.owner || font.foundry || font.designer || null,
    copyright: font.copyright || null,
  };
}

function popular(fonts) {
  return POPULAR
    .map((name) => fonts.filter((f) => f.encoding === 'unicode' && fold(f.family) === fold(name)))
    .filter((styles) => styles.length)
    .map(mostRegular);
}

function findFonts(fonts, { query = '', encoding = '', collection = '', limit = 20 } = {}) {
  const q = fold(query);
  const enc = String(encoding || '').toLowerCase();
  const col = fold(collection);
  const scored = [];
  for (const font of fonts) {
    if (enc && font.encoding !== enc) continue;
    if (col && fold(font.collection) !== col) continue;
    let score = 1;
    if (q) {
      const family = fold(font.family);
      const name = fold(font.name);
      if (fold(font.id) === q) score = 100;
      else if (family === q) score = 90 - styleCost(font) / 1000;
      else if (name === q) score = 80;
      else if (family.startsWith(q) || name.startsWith(q)) score = 60;
      else if (name.includes(q) || fold(font.id).includes(q)) score = 40;
      else if (fold(`${font.designer} ${font.foundry} ${font.owner}`).includes(q)) score = 20;
      else continue;
    }
    // On a tie, Unicode fonts win: they need no conversion.
    if (font.encoding === 'unicode') score += 0.5;
    scored.push([score, font]);
  }
  scored.sort((a, b) => b[0] - a[0]);
  const n = Math.max(1, Math.min(Number(limit) || 20, 100));
  return { total: scored.length, fonts: scored.slice(0, n).map(([, f]) => f) };
}

// Accepts ids ("unicode-manjari-bold") or family names ("Manjari", "FML Kala"); a family gives all its styles.
export function resolveFonts(fonts, refs) {
  const found = new Map();
  for (const ref of refs) {
    const r = fold(ref);
    if (!r) continue;
    // Old ids (kept in `aliases` by scripts/build_fonts.py) still resolve after a family's files change.
    const byId = fonts.find((f) => fold(f.id) === r) ?? fonts.find((f) => f.aliases?.some((a) => fold(a) === r));
    if (byId) {
      found.set(byId.id, byId);
      continue;
    }
    const named = fonts.filter((f) => fold(cssFamily(f)) === r || fold(f.family) === r || fold(f.name) === r);
    // A bare family name like "Arima" can exist in several collections; the Unicode one wins.
    const unicode = named.filter((f) => f.encoding === 'unicode' && fold(cssFamily(f)) === r);
    const family = unicode.length ? unicode : named.filter((f) => cssFamily(f) === cssFamily(named[0] ?? {}));
    const matches = family.length ? family : findFonts(fonts, { query: ref, limit: 1 }).fonts;
    for (const f of matches) found.set(f.id, f);
  }
  return [...found.values()];
}

function fontCss(list, origin) {
  return list.map((font) => {
    const note = LEGACY.has(font.encoding)
      ? `, ${font.encoding.toUpperCase()} encoding: render text from ${origin}/api/convert?to=${font.encoding}&display=1&text=…`
      : '';
    return [
      `/* ${font.name} (${font.collection}${note}) */`,
      '@font-face {',
      `  font-family: '${cssFamily(font).replace(/'/g, "\\'")}';`,
      `  font-style: ${font.italic ? 'italic' : 'normal'};`,
      `  font-weight: ${isVariable(font) ? '100 900' : font.weight};`,
      '  font-display: swap;',
      `  src: url(${origin}/${encodePath(font.web)}) format('woff2');`,
      '}',
    ].join('\n');
  }).join('\n\n') + '\n';
}

const looksUnicode = (s) => /[\u0D00-\u0D7F]/.test(s);
// Legacy-encoded text has Latin-1 symbols and few vowels ("C¶s¯", "tIcfw"); Manglish reads like words.
export function looksLegacy(s) {
  if (/[\u0080-\u00FF{}[\]\\|^`]/.test(s)) return true;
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
  if (from === 'auto') from = looksUnicode(src) ? 'unicode' : looksLegacy(src) ? 'legacy' : 'manglish';
  if (LEGACY.has(from)) from = 'legacy';

  const decoders = { unicode: normalize, legacy: fromLegacy, manglish: fromManglish };
  if (!decoders[from]) throw new RangeError('"from" must be auto, unicode, legacy (ml/fml/kv) or manglish');
  const unicode = decoders[from](src);

  if (to === 'unicode') return unicode;
  if (to === 'manglish') return toManglish(unicode);
  return toLegacy(unicode, to, { forDisplay: Boolean(display) });
}

function useFont(fonts, ref, sample, origin) {
  const matches = resolveFonts(fonts, [ref]);
  if (!matches.length) return null;
  const font = mostRegular(matches);
  const family = cssFamily(font);
  const out = {
    font: describe(font, origin),
    css: fontCss(resolveFonts(fonts, [family]), origin),
    css_link: `<link rel="stylesheet" href="${origin}/css?family=${encodeURIComponent(family)}">`,
    css_rule: `font-family: '${family}', sans-serif;`,
  };
  if (sample == null || sample === '') return out;

  out.text_unicode = convert(sample, 'unicode');
  out.text = out.text_unicode;
  if (LEGACY.has(font.encoding)) {
    out.text = convert(out.text_unicode, font.encoding, { from: 'unicode', display: true });
    out.text_for_design_apps = convert(out.text_unicode, font.encoding, { from: 'unicode' });
    out.note = `${font.collection} is a legacy font: render "text", not the Unicode. Paste "text_for_design_apps" into Photoshop, Illustrator or PageMaker.`;
  }
  return out;
}

const INSTRUCTIONS = `Kalkandam (kalkandam.in) has 700+ Malayalam fonts (Unicode, and legacy ML-TT, FML and ML-KV) and text converters.
For posters, reels, thumbnails, slides, web pages and images:
1. Pick a font with search_fonts. Unicode fonts such as Manjari, Chilanka, Karumbi and Gayathri take normal Malayalam text.
2. Call use_font with the font and the text. It returns @font-face CSS, WOFF2 and TTF URLs, and the text in the encoding that font needs.
3. Legacy fonts (ML-TT, FML, ML-KV) can't render Unicode Malayalam: always use the converted text. They are also the safe choice for tools without complex-script shaping (Pillow without libraqm, ffmpeg drawtext), since each glyph is one character.
4. convert_text also turns Manglish ("ente kEraLam") into Malayalam and back.
5. Set Malayalam with code (HTML, SVG, Canvas, Pillow, ffmpeg) using the font file. Never draw it with an image generator: it misspells Malayalam and can't use the font.
Use only the text the user gave, check the font really loaded, and tell the user each font's licence and owner when you hand over a design.`;

const TOOLS = [
  {
    name: 'search_fonts',
    title: 'Search Malayalam fonts',
    description: 'Search the 700+ Malayalam fonts on kalkandam.in by name, family, designer or foundry, optionally by encoding. Returns ids, CSS family names, CSS/WOFF2/TTF URLs and licence info. With no query, lists popular Unicode fonts.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Font name, family, designer or foundry, e.g. "Manjari", "Karthika", "SMC".' },
        encoding: { type: 'string', enum: ['unicode', 'ml', 'fml', 'kv'], description: 'unicode takes normal Malayalam text; ml, fml and kv are legacy fonts that need converted text.' },
        limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
      },
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'use_font',
    title: 'Use a Malayalam font',
    description: 'Everything needed to render Malayalam text in one font: @font-face CSS, WOFF2/TTF URLs, licence, and the given text converted to the encoding the font needs. Call it before writing HTML, SVG, canvas, video or image code with Malayalam text.',
    inputSchema: {
      type: 'object',
      properties: {
        font: { type: 'string', description: 'Font id from search_fonts, or a family name such as "Manjari" or "FML Karthika".' },
        text: { type: 'string', description: 'Malayalam text (Unicode or Manglish) to prepare for this font.' },
      },
      required: ['font'],
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'convert_text',
    title: 'Convert Malayalam text',
    description: 'Convert Malayalam between Unicode, legacy font encodings (ml = ML-TT, fml = FML, kv = ML-KV) and Manglish. The input type is detected unless "from" is given.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: `Text to convert, up to ${MAX_TEXT} characters.` },
        to: { type: 'string', enum: TARGETS },
        from: { type: 'string', enum: ['auto', 'unicode', 'legacy', 'manglish'], default: 'auto' },
        display: { type: 'boolean', default: false, description: 'Legacy targets only: true when you render the text yourself (HTML, SVG, canvas, Pillow), false when the user pastes it into Photoshop, Illustrator, PageMaker or Word.' },
      },
      required: ['text', 'to'],
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
];

const toolResult = (data) => ({ content: [{ type: 'text', text: JSON.stringify(data, null, 2) }], structuredContent: data });
const toolError = (message) => ({ content: [{ type: 'text', text: message }], isError: true });

function callTool(name, args, fonts, origin) {
  args = args && typeof args === 'object' ? args : {};
  try {
    switch (name) {
      case 'search_fonts': {
        if (!args.query && !args.encoding) {
          return toolResult({ note: 'Popular Unicode fonts. Pass query or encoding to search all 700+.', fonts: popular(fonts).map((f) => describe(f, origin)) });
        }
        const { total, fonts: found } = findFonts(fonts, args);
        return toolResult({ total, fonts: found.map((f) => describe(f, origin)) });
      }
      case 'use_font': {
        const out = useFont(fonts, args.font, args.text, origin);
        return out ? toolResult(out) : toolError(`No font matches "${args.font}". Try search_fonts.`);
      }
      case 'convert_text':
        return toolResult({ text: convert(args.text, args.to, { from: args.from, display: args.display }) });
      default:
        return null;
    }
  } catch (err) {
    return toolError(err.message);
  }
}

const rpcResult = (id, result) => ({ jsonrpc: '2.0', id, result });
const rpcError = (id, code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

export function handleRpc(msg, fonts, origin) {
  if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return rpcError(msg?.id, -32600, 'Invalid Request');
  const { id, method, params = {} } = msg;
  // Notifications carry no id and get no reply.
  if (id === undefined) return null;
  switch (method) {
    case 'initialize':
      return rpcResult(id, {
        protocolVersion: PROTOCOLS.includes(params.protocolVersion) ? params.protocolVersion : PROTOCOLS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'kalkandam', title: 'Kalkandam Malayalam fonts', version: '1.0.0', websiteUrl: origin },
        instructions: INSTRUCTIONS,
      });
    case 'ping':
      return rpcResult(id, {});
    case 'tools/list':
      return rpcResult(id, { tools: TOOLS });
    case 'tools/call': {
      const result = callTool(params.name, params.arguments, fonts, origin);
      return result ? rpcResult(id, result) : rpcError(id, -32602, `Unknown tool: ${params.name}`);
    }
    default:
      return rpcError(id, -32601, `Method not found: ${method}`);
  }
}

// Streamable HTTP without server-initiated streams: POST only, JSON replies.
async function mcp(request, fonts, origin) {
  if (request.method !== 'POST') return empty(405, { Allow: 'POST' });
  const raw = await request.text();
  if (raw.length > 100_000) return json(rpcError(null, -32600, 'Request too large'), 413);
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json(rpcError(null, -32700, 'Parse error'), 400);
  }
  const replies = (Array.isArray(body) ? body : [body]).map((m) => handleRpc(m, fonts, origin)).filter(Boolean);
  if (!replies.length) return empty(202);
  return json(Array.isArray(body) ? replies : replies[0]);
}

async function readParams(request, url) {
  const out = Object.fromEntries(url.searchParams);
  if (request.method !== 'POST') return out;
  const type = request.headers.get('Content-Type') || '';
  const raw = (await request.text()).slice(0, MAX_TEXT * 4);
  if (type.includes('application/json')) {
    try {
      Object.assign(out, JSON.parse(raw));
    } catch {
      throw new RangeError('Body is not valid JSON');
    }
  } else if (type.includes('application/x-www-form-urlencoded')) {
    Object.assign(out, Object.fromEntries(new URLSearchParams(raw)));
  } else if (raw) {
    out.text = raw;
  }
  return out;
}

// A browser opening the MCP URL asks for HTML; MCP clients ask for JSON or an event stream.
export const wantsPage = (request) => {
  const accept = request.headers.get('Accept') || '';
  return (request.method === 'GET' || request.method === 'HEAD') && accept.includes('text/html') && !accept.includes('text/event-stream');
};

const truthy = (v) => v === true || v === 1 || /^(1|true|yes)$/i.test(String(v ?? ''));
const isApiPath = (path) => path === '/mcp' || path === '/css' || path === '/api/convert' || path === '/api/fonts' || path.startsWith('/api/fonts/');

// Returns a Response for API paths, or null so the caller serves static assets.
export async function api(request, url, fonts) {
  const path = url.pathname.replace(/\/+$/, '') || '/';
  if (!isApiPath(path)) return null;
  if (request.method === 'OPTIONS') return empty(204);
  const origin = /(^|\.)kalkandam\.in$/.test(url.hostname) ? 'https://kalkandam.in' : url.origin;
  if (path === '/mcp') return wantsPage(request) ? null : mcp(request, fonts, origin);
  if (!['GET', 'HEAD', 'POST'].includes(request.method)) return empty(405, { Allow: 'GET, HEAD, POST' });

  let p;
  try {
    p = await readParams(request, url);
  } catch (err) {
    return json({ error: err.message }, 400);
  }

  if (path === '/css') {
    const refs = [...url.searchParams.getAll('family'), ...url.searchParams.getAll('font')].flatMap((v) => v.split(/[|,]/));
    const list = resolveFonts(fonts, refs);
    if (!list.length) return text('/* No fonts matched. Use ?family=Manjari or ?font=<id> (ids: /api/fonts) */\n', 'text/css', 404);
    return text(fontCss(list, origin), 'text/css', 200, CACHE);
  }

  if (path === '/api/fonts') {
    if (!p.q && !p.query && !p.encoding && !p.collection && !p.limit) {
      return json({ total: fonts.length, note: 'Popular Unicode fonts. Search all with ?q=name&encoding=unicode|ml|fml|kv&limit=20', fonts: popular(fonts).map((f) => describe(f, origin)) }, 200, CACHE);
    }
    const { total, fonts: found } = findFonts(fonts, { query: p.q || p.query, encoding: p.encoding, collection: p.collection, limit: p.limit });
    return json({ total, fonts: found.map((f) => describe(f, origin)) }, 200, CACHE);
  }

  if (path.startsWith('/api/fonts/')) {
    let ref;
    try {
      ref = decodeURIComponent(path.slice('/api/fonts/'.length));
    } catch {
      return json({ error: 'Font name is not valid URL encoding' }, 400);
    }
    let out;
    try {
      out = useFont(fonts, ref, p.text, origin);
    } catch (err) {
      return json({ error: err.message }, 400);
    }
    return out ? json(out, 200, CACHE) : json({ error: `No font matches "${ref}"` }, 404);
  }

  if (p.text == null) return json({ error: 'Pass text and to, e.g. /api/convert?to=ml&text=കേരളം', targets: TARGETS }, 400);
  let result;
  try {
    result = convert(p.text, p.to, { from: p.from, display: truthy(p.display) });
  } catch (err) {
    return json({ error: err.message }, 400);
  }
  // Plain text by default, so browsing agents can read the answer straight off the page.
  if (p.format === 'json' || /^application\/json/.test(request.headers.get('Accept') || '')) return json({ text: result, to: p.to });
  return text(result, 'text/plain');
}
