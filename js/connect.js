import * as motion from './motion.js?v=50';
import { initThemeToggle, initToTop, initStars, trackVisit } from './common.js?v=50';
import { fromManglish, toLegacy } from './malayalam.js?v=18';

initThemeToggle(motion);
initToTop(motion);
initStars(motion);
trackVisit();

const $ = (id) => document.getElementById(id);
const say = (message) => motion.toast($('toast'), message);
const pick = (list, not) => {
  const options = list.length > 1 ? list.filter((x) => x !== not) : list;
  return options[Math.floor(Math.random() * options.length)];
};
const LLMS = 'Use kalkandam.in for Malayalam fonts. Read https://kalkandam.in/llms.txt first and follow it. Set the Malayalam text in the real font with code, never with an image generator.';
// Shown first, so the opening shuffle is always a display face.
const OPENERS = ['unicode-karumbi-regular', 'unicode-chilanka-regular', 'unicode-nupuram-display', 'unicode-baloochettan2-wght', 'unicode-manjari-bold', 'unicode-gayathri-bold', 'fml-fmlkr0nps'];

// Each format's real pixel size drives the frame's shape and goes into the prompt.
const KINDS = [
  { id: 'instagram', name: 'Instagram post', label: 'Instagram', size: '1080 × 1350 px', w: 1080, h: 1350, icon: '<rect x="4.5" y="2.5" width="15" height="19" rx="4"/><circle cx="12" cy="12" r="3.5"/><circle cx="16.25" cy="6.5" r=".9" fill="currentColor" stroke="none"/>' },
  { id: 'reel', name: 'reel cover', label: 'Reel', size: '1080 × 1920 px', w: 1080, h: 1920, icon: '<rect x="6.5" y="1.5" width="11" height="21" rx="2.5"/><path d="M10.5 9v6l4.5-3z" fill="currentColor" stroke="none"/>' },
  { id: 'status', name: 'WhatsApp status', label: 'Status', size: '1080 × 1920 px', w: 1080, h: 1920, icon: '<circle cx="12" cy="12" r="9.5" stroke-dasharray="12.5 2.4"/><circle cx="12" cy="12" r="5.5"/>' },
  { id: 'thumbnail', name: 'YouTube thumbnail', label: 'Thumbnail', size: '1280 × 720 px', w: 1280, h: 720, icon: '<rect x="1.5" y="5.5" width="21" height="13" rx="2.5"/><path d="M10 9v6l5-3z" fill="currentColor" stroke="none"/>' },
  { id: 'poster', name: 'poster', label: 'Poster', size: 'A4, 2480 × 3508 px', w: 2480, h: 3508, icon: '<path d="M6 2.5h12v19H6z"/><path d="M9 15h6M9 18h4"/>' },
  { id: 'invite', name: 'invitation card', label: 'Invitation', size: '5 × 7 in, 1500 × 2100 px', w: 1500, h: 2100, icon: '<rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M3 6.5l9 6.5 9-6.5"/>' },
  { id: 'banner', name: 'banner', label: 'Banner', size: '3:1, 1500 × 500 px', w: 1500, h: 500, icon: '<rect x="1.5" y="7.5" width="21" height="9" rx="1.5"/><path d="M5 12h9M17 12h2"/>' },
];

const PALETTES = [
  { name: 'paper and ink', bg: '#fafaf8', ink: '#121212', accent: '#ff4f1f' },
  { name: 'kasavu cream and gold', bg: '#f3ecdc', ink: '#3b2a1a', accent: '#b08d3c' },
  { name: 'banana leaf', bg: '#e7ede3', ink: '#1f3a2a', accent: '#6b8f5e' },
  { name: 'monsoon slate', bg: '#2f3e46', ink: '#eef1ef', accent: '#9fb8ad' },
  { name: 'laterite clay', bg: '#efe4da', ink: '#4a2c22', accent: '#b5654a' },
  { name: 'midnight and brass', bg: '#16181d', ink: '#f3f2ef', accent: '#d9b36c' },
  { name: 'temple maroon', bg: '#4a1a1f', ink: '#f4e9d8', accent: '#c9a25a' },
  { name: 'coconut and coffee', bg: '#ede4da', ink: '#3e2b22', accent: '#8a6a52' },
];

// Everyday words to start from; an empty box falls back to today's word.
const WORDS = [['ഞാൻ', 'njaan'], ['ഭൂമി', 'bhoomi'], ['നമസ്കാരം', 'namaskaaram'], ['സ്നേഹം', 'snEham'], ['മലയാളം', 'malayaaLam'], ['കേരളം', 'kEraLam']];
const [defaultWord, defaultManglish] = pick(WORDS);
const state = { kind: KINDS[0], palette: pick(PALETTES), font: null, text: defaultWord, edited: false };

const displayName = (f) => (f.encoding === 'unicode' ? f.family : `${f.collection} ${f.family}`);
const fontsReady = fetch('/data/fonts.json')
  .then((r) => r.json())
  .then((all) => all.filter((f) => f.web && !f.italic).map((f) => ({ ...f, display: displayName(f), face: `kx-${f.id}` })));

const loaded = new Map();
function loadFont(font) {
  if (!loaded.has(font.id)) {
    const face = new FontFace(font.face, `url(/${font.web}) format('woff2')`, { display: 'swap' });
    loaded.set(font.id, face.load().then((f) => { document.fonts.add(f); return f; }).catch(() => null));
  }
  return loaded.get(font.id);
}

function chips(container, items, label, current, onPick, icon) {
  const el = $(container);
  const moveIndicator = motion.indicator(el, 'chip-ind');
  for (const item of items) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cx-chip cx-kind';
    button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">${icon(item)}</svg>`;
    button.append(Object.assign(document.createElement('span'), { textContent: label(item) }));
    button.setAttribute('aria-pressed', String(item === current));
    button.addEventListener('click', () => {
      for (const b of el.querySelectorAll('.cx-chip')) b.setAttribute('aria-pressed', String(b === button));
      moveIndicator(button);
      onPick(item);
    });
    el.append(button);
  }
  // Fade the right edge only while more options are hidden off to the side.
  const updateEdge = () => {
    el.classList.toggle('is-scrollable', el.scrollWidth > el.clientWidth + 1);
    el.classList.toggle('at-end', el.scrollLeft + el.clientWidth >= el.scrollWidth - 1);
  };
  const placeIndicator = () => { moveIndicator(el.querySelector('[aria-pressed="true"]')); updateEdge(); };
  el.addEventListener('scroll', updateEdge, { passive: true });
  document.fonts.ready.then(placeIndicator);
  window.addEventListener('resize', placeIndicator);
}

const toUnicode = (raw) => (/[\u0D00-\u0D7F]/.test(raw) || !/[A-Za-z]/.test(raw) ? raw : fromManglish(raw));

function buildPrompt() {
  const { kind, font, text, palette } = state;
  const thing = `${/^[aeiou]/i.test(kind.name) ? 'an' : 'a'} ${kind.name} (${kind.size})`;
  const what = text ? `with the Malayalam text “${text}”` : 'in Malayalam';
  const colours = `background ${palette.bg}, text ${palette.ink}, accent ${palette.accent}`;
  const ask = `${LLMS}\n\nMake ${thing} ${what} in the ${font ? font.display : 'Karumbi'} font from Kalkandam, using a ${palette.name} colour palette (${colours}).${text ? ' Put only this text on it.' : ''}`;
  return font ? `${ask}\n\n${fontLinks(font)}` : ask;
}

const RAW = 'https://raw.githubusercontent.com/Dexters-Hub/kalkandam/main/';
function fontLinks(font) {
  const file = RAW + font.file.split('/').map(encodeURIComponent).join('/');
  const legacy = font.encoding === 'unicode' ? '' : ` It's a legacy ${font.encoding.toUpperCase()} font, so convert the text for it first (see llms.txt).`;
  return `The ${font.display} font: CSS https://kalkandam.in/css?font=${font.id} · font file ${file}${legacy}`;
}

// Display fonts like Karumbi draw well past their advance widths, which layout can't see.
// So lines are broken and sized from the canvas ink box, and each line is centred by its ink.
const ink = document.createElement('canvas').getContext('2d');
const LINE_HEIGHT = 1.3;
function measure(line) {
  const m = ink.measureText(line);
  return { width: m.actualBoundingBoxLeft + m.actualBoundingBoxRight, shift: (m.width - m.actualBoundingBoxRight + m.actualBoundingBoxLeft) / 2 };
}
function breakLines(words, maxWidth) {
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && measure(next).width > maxWidth) { lines.push(line); line = word; } else { line = next; }
  }
  if (line) lines.push(line);
  return lines;
}
function layoutText() {
  const frame = $('cx-frame');
  const el = $('cx-preview');
  const { font, text } = state;
  if (!text || !font) {
    el.classList.toggle('is-empty', !text);
    el.textContent = text ? '' : 'Type your text below';
    el.style.fontSize = '';
    return;
  }
  el.classList.remove('is-empty');
  const value = font.encoding === 'unicode' ? text : toLegacy(text, font.encoding, { forDisplay: true });
  const words = value.split(/\s+/).filter(Boolean);
  const room = { width: frame.clientWidth * 0.74, height: frame.clientHeight * 0.6 };
  let size = Math.min(room.height * 0.5, 140);
  let lines = [];
  for (; size > 10; size *= 0.92) {
    ink.font = `${size}px "${font.face}"`;
    lines = breakLines(words, room.width);
    if (lines.length * size * LINE_HEIGHT <= room.height && lines.every((l) => measure(l).width <= room.width)) break;
  }
  el.style.fontFamily = `"${font.face}", sans-serif`;
  el.style.fontSize = `${size}px`;
  el.replaceChildren(...lines.map((line) => {
    const span = Object.assign(document.createElement('span'), { textContent: line });
    span.style.transform = `translateX(${measure(line).shift}px)`;
    return span;
  }));
}

// Fit the frame to the chosen format inside the stage, morphing between shapes.
function sizeFrame({ animate = false } = {}) {
  const frame = $('cx-frame');
  const room = frame.parentElement.clientWidth - 32;
  const maxHeight = window.innerWidth < 600 ? 300 : 380;
  const ratio = state.kind.w / state.kind.h;
  const height = Math.round(Math.min(maxHeight, room / ratio));
  const size = { width: Math.round(height * ratio), height };
  frame.dataset.kind = state.kind.id;
  if (animate && motion.enabled) {
    window.gsap.to(frame, { ...size, duration: 0.35, ease: 'power3.out', onUpdate: layoutText });
  } else {
    Object.assign(frame.style, { width: `${size.width}px`, height: `${size.height}px` });
    layoutText();
  }
}

const SWATCHES = [['bg', 'Background'], ['ink', 'Text'], ['accent', 'Accent']];
function applyPalette() {
  const frame = $('cx-frame');
  for (const [key] of SWATCHES) frame.style.setProperty(`--t-${key}`, state.palette[key]);
  $('cx-palette').setAttribute('aria-label', `Colour palette: ${state.palette.name}`);
  $('cx-palette').replaceChildren(...SWATCHES.map(([key, label]) => {
    const hex = state.palette[key];
    const button = Object.assign(document.createElement('button'), { type: 'button', className: 'cx-swatch' });
    button.setAttribute('aria-label', `Copy ${label.toLowerCase()} colour ${hex}`);
    button.title = label;
    const dot = Object.assign(document.createElement('span'), { className: 'cx-swatch-dot' });
    dot.style.background = hex;
    button.append(dot, Object.assign(document.createElement('span'), { textContent: hex, translate: false }));
    button.addEventListener('click', () => copy(hex, button, `Copied ${hex}`));
    return button;
  }));
}

function render() {
  layoutText();
  const { font, kind } = state;
  if (font) {
    const converted = font.encoding === 'unicode' ? '' : `, converted to ${font.encoding.toUpperCase()}`;
    $('cx-preview-font').textContent = `${font.display}${converted} · ${kind.label}`;
    $('code-css').textContent = `<link rel="stylesheet" href="https://kalkandam.in/css?family=${encodeURIComponent(font.display).replace(/%20/g, '+')}">`;
  }
  if (!state.edited) $('cx-prompt').value = buildPrompt();
  const prompt = $('cx-prompt').value;
  $('open-chatgpt').href = `https://chatgpt.com/?q=${encodeURIComponent(prompt)}`;
  $('open-claude').href = `https://claude.ai/new?q=${encodeURIComponent(prompt)}`;
}

async function shuffle({ first = false } = {}) {
  const fonts = await fontsReady;
  const next = first
    ? pick(fonts.filter((f) => OPENERS.includes(f.id)))
    : pick(fonts, state.font);
  await loadFont(next);
  const swap = () => {
    state.font = next;
    if (!first) state.palette = pick(PALETTES, state.palette);
    state.edited = false;
    applyPalette();
    render();
  };
  if (first) swap();
  else motion.crossfade($('cx-preview'), swap);
}

chips('cx-kinds', KINDS, (k) => k.label, state.kind, (k) => { state.kind = k; state.edited = false; sizeFrame({ animate: true }); render(); }, (k) => k.icon);
applyPalette();
sizeFrame();
render();
shuffle({ first: true });
document.fonts.addEventListener('loadingdone', layoutText);
new ResizeObserver(layoutText).observe($('cx-frame'));
window.addEventListener('resize', () => sizeFrame());

$('cx-shuffle').addEventListener('click', (e) => {
  if (motion.enabled) window.gsap.fromTo(e.currentTarget.querySelector('svg'), { rotate: 0 }, { rotate: 360, duration: 0.4, ease: 'power3.out' });
  shuffle();
});
$('cx-text').placeholder = `${defaultWord} or ${defaultManglish}…`;
$('cx-text').addEventListener('input', (e) => {
  state.text = toUnicode(e.target.value.trim()).slice(0, 200) || defaultWord;
  state.edited = false;
  render();
});
$('cx-prompt').addEventListener('input', () => { state.edited = true; render(); });

async function copy(text, button, message = 'Copied') {
  try {
    await navigator.clipboard.writeText(text);
    if (button) {
      button.classList.add('copied');
      motion.pulse(button);
      setTimeout(() => button.classList.remove('copied'), 1600);
    }
    say(message);
  } catch {
    say('Couldn’t copy. Select the text and copy it yourself.');
  }
}

for (const button of document.querySelectorAll('[data-copy]')) {
  button.addEventListener('click', () => {
    const target = $(button.dataset.copy);
    copy('value' in target ? target.value : target.textContent, button);
  });
}

// Gemini can't take a prompt from a link: copy it, and the link still opens Gemini.
$('open-gemini').addEventListener('click', () => copy($('cx-prompt').value, null, 'Prompt copied. Paste it into Gemini.'));

// Info popovers use the native Popover API: tap to open, tap outside or Esc to close.
// With a mouse they also open on hover, clicking only ever shows them, and they follow their icon on scroll.
const canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
for (const button of document.querySelectorAll('.cx-info')) {
  const tip = $(button.getAttribute('popovertarget'));
  tip.placeNear = () => {
    const b = button.getBoundingClientRect();
    const width = Math.min(280, window.innerWidth - 32);
    tip.style.width = `${width}px`;
    tip.style.left = `${Math.min(Math.max(16, b.left + b.width / 2 - width / 2), window.innerWidth - width - 16)}px`;
    tip.style.top = `${b.bottom + 8}px`;
  };
  tip.addEventListener('beforetoggle', (e) => { if (e.newState === 'open') tip.placeNear(); });
  if (!canHover) continue;
  button.setAttribute('popovertargetaction', 'show');
  let timer;
  const show = () => { clearTimeout(timer); if (!tip.matches(':popover-open')) tip.showPopover(); };
  const hide = () => { timer = setTimeout(() => tip.hidePopover(), 150); };
  button.addEventListener('mouseenter', show);
  button.addEventListener('mouseleave', hide);
  tip.addEventListener('mouseenter', () => clearTimeout(timer));
  tip.addEventListener('mouseleave', hide);
}
window.addEventListener('scroll', () => {
  for (const tip of document.querySelectorAll('.cx-tip:popover-open')) tip.placeNear();
}, { passive: true });

// Tabs follow the WAI-ARIA tabs pattern; the chosen app is kept in the URL (#gemini) so it can be shared.
const tabs = [...document.querySelectorAll('.cx-tab')];
const appOf = (tab) => tab.id.replace('tab-', '');
const moveTabIndicator = motion.indicator(document.querySelector('.cx-tabs'), 'tab-ind');
function select(tab, { focus = false, remember = false } = {}) {
  for (const t of tabs) {
    const on = t === tab;
    const panel = $(t.getAttribute('aria-controls'));
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    if (on && panel.hidden && remember) motion.showView(panel);
    panel.hidden = !on;
  }
  moveTabIndicator(tab);
  if (focus) tab.focus();
  if (remember) history.replaceState(null, '', `#${appOf(tab)}`);
}
tabs.forEach((tab, i) => {
  tab.addEventListener('click', () => select(tab, { remember: true }));
  tab.addEventListener('keydown', (e) => {
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    select(tabs[(next + tabs.length) % tabs.length], { focus: true, remember: true });
  });
});
const fromHash = tabs.find((t) => `#${appOf(t)}` === location.hash);
select(fromHash || tabs[0]);
if (fromHash) document.querySelector('.cx-setup').scrollIntoView();
window.addEventListener('hashchange', () => {
  const tab = tabs.find((t) => `#${appOf(t)}` === location.hash);
  if (!tab) return;
  select(tab, { remember: true });
  document.querySelector('.cx-setup').scrollIntoView({ behavior: motion.enabled ? 'smooth' : 'auto' });
});
window.addEventListener('resize', () => moveTabIndicator(tabs.find((t) => t.getAttribute('aria-selected') === 'true')));

render();
motion.pressFeedback();

// The headline's last word cycles through apps and formats; click to skip, hover to pause.
const CYCLE = ['AI', 'ChatGPT', 'Gemini', 'Claude', 'posters', 'reels', 'thumbnails'];
if (motion.enabled) {
  const word = $('cx-cycle');
  let index = 0;
  let timer;
  const next = () => {
    index = (index + 1) % CYCLE.length;
    window.gsap.timeline()
      .to(word, { yPercent: -30, opacity: 0, duration: 0.15, ease: 'power2.in', onComplete: () => { word.textContent = CYCLE[index]; } })
      .fromTo(word, { yPercent: 30, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.25, ease: 'power3.out' });
  };
  const start = () => { clearInterval(timer); timer = setInterval(next, 2000); };
  const stop = () => clearInterval(timer);
  word.addEventListener('click', () => { next(); start(); });
  word.addEventListener('mouseenter', stop);
  word.addEventListener('mouseleave', start);
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  start();
}
if (motion.enabled && !fromHash) {
  window.gsap.timeline({ defaults: { ease: 'expo.out' } })
    .from('.cx-hero > *', { y: 10, opacity: 0, stagger: 0.05, duration: 0.4 })
    .from('.cx-make', { y: 12, opacity: 0, duration: 0.45 }, '-=0.3');
}
