// A poster link opens the /connect maker with the text, font, size and colours already set,
// so any AI tool that can't render Malayalam in the real font can hand the user this link instead.
export const SIZES = ['instagram', 'reel', 'status', 'thumbnail', 'poster', 'invite', 'banner'];
const HEX = /^#?([0-9a-f]{6})$/i;
const COLOURS = ['bg', 'ink', 'accent'];

export function posterLink({ text, font, size, bg, ink, accent }, origin = 'https://kalkandam.in') {
  const url = new URL('/connect', origin);
  const set = (key, value) => { if (value) url.searchParams.set(key, value); };
  set('text', text);
  set('font', font);
  set('size', size);
  for (const [key, value] of Object.entries({ bg, ink, accent })) set(key, value && value.replace('#', ''));
  url.hash = 'make';
  return url.toString();
}

export function readPoster(params) {
  const out = {};
  const text = (params.get('text') || '').trim();
  if (text) out.text = [...text].slice(0, 200).join('');
  const font = (params.get('font') || '').trim();
  if (font) out.font = font.slice(0, 80);
  if (SIZES.includes(params.get('size'))) out.size = params.get('size');
  for (const key of COLOURS) {
    const m = HEX.exec(params.get(key) || '');
    if (m) out[key] = `#${m[1].toLowerCase()}`;
  }
  return Object.keys(out).length ? out : null;
}
