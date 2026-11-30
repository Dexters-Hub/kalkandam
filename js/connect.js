import * as motion from './motion.js?v=18';
import { initThemeToggle, trackVisit } from './common.js?v=18';
import { fromManglish, toLegacy } from './malayalam.js?v=18';

initThemeToggle(motion);
trackVisit();

const $ = (id) => document.getElementById(id);
const say = (message) => motion.toast($('toast'), message);
const LLMS = 'Use kalkandam.in for Malayalam fonts. Read https://kalkandam.in/llms.txt first and follow it.';

const FONTS = [
  { id: 'unicode-karumbi-regular', name: 'Karumbi' },
  { id: 'unicode-chilanka-regular', name: 'Chilanka' },
  { id: 'unicode-nupuram-display', name: 'Nupuram Display' },
  { id: 'unicode-manjari-regular', name: 'Manjari' },
  { id: 'unicode-gayathri-regular', name: 'Gayathri' },
  { id: 'unicode-baloochettan2-wght', name: 'Baloo Chettan 2' },
  { id: 'fml-fmlkr0nps', name: 'FML Karthika', legacy: 'fml' },
  { id: 'unicode-anekmalayalam-wdth-wght', name: 'Anek Malayalam' },
];
// Each format's real pixel size drives the preview frame's shape and goes into the prompt.
const KINDS = [
  { name: 'poster', label: 'Poster', size: 'A4, 2480 × 3508 px', w: 2480, h: 3508, icon: '<path d="M6 2.5h12v19H6z"/><path d="M9 15h6M9 18h4"/>' },
  { name: 'Instagram post', label: 'Instagram', size: '1080 × 1350 px', w: 1080, h: 1350, icon: '<rect x="4.5" y="2.5" width="15" height="19" rx="4"/><circle cx="12" cy="12" r="3.5"/><circle cx="16.25" cy="6.5" r=".9" fill="currentColor" stroke="none"/>' },
  { name: 'reel cover', label: 'Reel', size: '1080 × 1920 px', w: 1080, h: 1920, icon: '<rect x="6.5" y="1.5" width="11" height="21" rx="2.5"/><path d="M10.5 9v6l4.5-3z" fill="currentColor" stroke="none"/>' },
  { name: 'WhatsApp status', label: 'Status', size: '1080 × 1920 px', w: 1080, h: 1920, icon: '<circle cx="12" cy="12" r="9.5" stroke-dasharray="12.5 2.4"/><circle cx="12" cy="12" r="5.5"/>' },
  { name: 'YouTube thumbnail', label: 'Thumbnail', size: '1280 × 720 px', w: 1280, h: 720, icon: '<rect x="1.5" y="5.5" width="21" height="13" rx="2.5"/><path d="M10 9v6l5-3z" fill="currentColor" stroke="none"/>' },
  { name: 'invitation card', label: 'Invitation', size: '5 × 7 in, 1500 × 2100 px', w: 1500, h: 2100, icon: '<rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M3 6.5l9 6.5 9-6.5"/>' },
];
const state = { font: FONTS[0], kind: KINDS[0], text: 'ഓണാശംസകൾ', edited: false };

const loaded = new Map();
function loadFont(font) {
  if (!loaded.has(font.id)) {
    const face = new FontFace(font.name, `url(/fonts/web/${font.id}.woff2) format('woff2')`, { display: 'swap' });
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
    button.className = icon ? 'cx-chip cx-kind' : 'cx-chip';
    if (icon) {
      button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">${icon(item)}</svg>`;
      button.append(Object.assign(document.createElement('span'), { textContent: label(item) }));
    } else {
      button.textContent = label(item);
    }
    button.setAttribute('aria-pressed', String(item === current));
    button.addEventListener('click', () => {
      for (const b of el.querySelectorAll('.cx-chip')) b.setAttribute('aria-pressed', String(b === button));
      moveIndicator(button);
      onPick(item);
    });
    el.append(button);
  }
  // Fade the right edge only while more chips are hidden off to the side.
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
  const { kind, font, text } = state;
  const thing = `${/^[aeiou]/i.test(kind.name) ? 'an' : 'a'} ${kind.name} (${kind.size})`;
  return text
    ? `${LLMS}\n\nMake ${thing} with the Malayalam text “${text}” in the ${font.name} font from Kalkandam.`
    : `${LLMS}\n\nMake ${thing} in Malayalam using the ${font.name} font from Kalkandam.`;
}

// Largest size at which the text fits the frame without breaking inside a word.
function fitText() {
  const frame = $('cx-frame');
  const text = $('cx-preview');
  if (text.classList.contains('is-empty')) { text.style.fontSize = ''; return; }
  const room = { width: frame.clientWidth * 0.86, height: frame.clientHeight * 0.86 };
  let size = Math.min(room.height * 0.45, 120);
  text.style.fontSize = `${size}px`;
  while (size > 14 && (text.scrollWidth > room.width || text.scrollHeight > room.height)) {
    size *= 0.92;
    text.style.fontSize = `${size}px`;
  }
}

// Fit the frame to the chosen format inside the stage, morphing between shapes.
function sizeFrame({ animate = false } = {}) {
  const frame = $('cx-frame');
  const room = frame.parentElement.clientWidth - 32;
  const maxHeight = window.innerWidth < 600 ? 260 : 320;
  const ratio = state.kind.w / state.kind.h;
  const height = Math.round(Math.min(maxHeight, room / ratio));
  const size = { width: Math.round(height * ratio), height };
  if (animate && motion.enabled) {
    window.gsap.to(frame, { ...size, duration: 0.6, ease: 'expo.out', onUpdate: fitText });
  } else {
    Object.assign(frame.style, { width: `${size.width}px`, height: `${size.height}px` });
    fitText();
  }
}

function render({ animate = false } = {}) {
  const preview = $('cx-preview');
  if (animate) {
    motion.crossfade(preview, () => render());
    return;
  }
  const empty = !state.text;
  preview.classList.toggle('is-empty', empty);
  preview.textContent = empty ? 'Type your text above' : (state.font.legacy ? toLegacy(state.text, state.font.legacy, { forDisplay: true }) : state.text);
  preview.style.fontFamily = empty ? '' : `'${state.font.name}', sans-serif`;
  fitText();
  const fontNote = state.font.legacy ? `${state.font.name}, converted to ${state.font.legacy.toUpperCase()}` : state.font.name;
  $('cx-preview-font').textContent = `${fontNote} · ${state.kind.label}, ${state.kind.size}`;
  loadFont(state.font);

  if (!state.edited) $('cx-prompt').value = buildPrompt();
  const prompt = $('cx-prompt').value;
  $('open-chatgpt').href = `https://chatgpt.com/?q=${encodeURIComponent(prompt)}`;
  $('open-claude').href = `https://claude.ai/new?q=${encodeURIComponent(prompt)}`;
  $('code-css').textContent = `<link rel="stylesheet" href="https://kalkandam.in/css?family=${encodeURIComponent(state.font.name).replace(/%20/g, '+')}">`;
}

chips('cx-fonts', FONTS, (f) => f.name, state.font, (f) => { state.font = f; state.edited = false; loadFont(f).then(() => render({ animate: true })); });
loadFont(state.font).then(fitText);
chips('cx-kinds', KINDS, (k) => k.label, state.kind, (k) => { state.kind = k; state.edited = false; sizeFrame({ animate: true }); render(); }, (k) => k.icon);
sizeFrame();
window.addEventListener('resize', () => sizeFrame());

$('cx-text').addEventListener('input', (e) => {
  state.text = toUnicode(e.target.value.trim()).slice(0, 200);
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
window.addEventListener('resize', () => moveTabIndicator(tabs.find((t) => t.getAttribute('aria-selected') === 'true')));

render();
motion.pressFeedback();
if (motion.enabled && !fromHash) {
  window.gsap.timeline({ defaults: { ease: 'expo.out' } })
    .from('.cx-hero > *', { y: 16, opacity: 0, stagger: 0.08, duration: 0.8 })
    .from('.cx-make', { y: 24, opacity: 0, duration: 0.9 }, '-=0.55');
}
