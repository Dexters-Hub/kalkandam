import * as motion from './motion.js?v=18';
import { initThemeToggle, trackVisit } from './common.js?v=18';
import { fromManglish, toLegacy } from './malayalam.js?v=18';

initThemeToggle(motion);
trackVisit();

const $ = (id) => document.getElementById(id);
const say = (message) => motion.toast($('toast'), message);
const LLMS = 'Use kalkandam.in for Malayalam fonts. Read https://kalkandam.in/llms.txt first and follow it.';

const FONTS = [
  { id: 'unicode-karumbi-regular', name: 'Karumbi', css: 'Karumbi' },
  { id: 'unicode-chilanka-regular', name: 'Chilanka', css: 'Chilanka' },
  { id: 'unicode-nupuram-display', name: 'Nupuram Display', css: 'Nupuram Display' },
  { id: 'unicode-manjari-regular', name: 'Manjari', css: 'Manjari' },
  { id: 'unicode-gayathri-regular', name: 'Gayathri', css: 'Gayathri' },
  { id: 'unicode-baloochettan2-wght', name: 'Baloo Chettan 2', css: 'Baloo Chettan 2' },
  { id: 'fml-fmlkr0nps', name: 'FML Karthika', css: 'FML Karthika', legacy: 'fml' },
  { id: 'unicode-anekmalayalam-wdth-wght', name: 'Anek Malayalam', css: 'Anek Malayalam' },
];
const KINDS = ['poster', 'Instagram post', 'reel cover', 'WhatsApp status', 'invitation'];
const state = { font: FONTS[0], kind: KINDS[0], text: 'ഓണാശംസകൾ', edited: false };

// ---------- fonts load on demand, same origin ----------
const loaded = new Map();
function loadFont(font) {
  if (!loaded.has(font.id)) {
    const face = new FontFace(font.css, `url(/fonts/web/${font.id}.woff2) format('woff2')`, { display: 'swap' });
    loaded.set(font.id, face.load().then((f) => { document.fonts.add(f); return f; }).catch(() => null));
  }
  return loaded.get(font.id);
}

// ---------- chips ----------
function chips(container, items, label, current, onPick) {
  const el = $(container);
  for (const item of items) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cx-chip';
    button.textContent = label(item);
    button.setAttribute('aria-pressed', String(item === current));
    button.addEventListener('click', () => {
      for (const b of el.children) b.setAttribute('aria-pressed', String(b === button));
      onPick(item);
    });
    el.append(button);
  }
}

// ---------- preview + prompt ----------
const toUnicode = (raw) => (/[ഀ-ൿ]/.test(raw) || !/[A-Za-z]/.test(raw) ? raw : fromManglish(raw));
const buildPrompt = () => (state.text
  ? `${LLMS}\n\nMake a ${state.kind} with the Malayalam text “${state.text}” in the ${state.font.name} font from Kalkandam.`
  : `${LLMS}\n\nMake a ${state.kind} in Malayalam using the ${state.font.name} font from Kalkandam.`);

function render() {
  const preview = $('cx-preview');
  const empty = !state.text;
  preview.classList.toggle('is-empty', empty);
  preview.textContent = empty ? 'Type your text above' : (state.font.legacy ? toLegacy(state.text, state.font.legacy, { forDisplay: true }) : state.text);
  preview.style.fontFamily = empty ? '' : `'${state.font.css}', sans-serif`;
  $('cx-preview-font').textContent = state.font.legacy ? `${state.font.name}, text converted to FML for you` : state.font.name;
  loadFont(state.font);

  if (!state.edited) $('cx-prompt').value = buildPrompt();
  const prompt = $('cx-prompt').value;
  $('open-chatgpt').href = `https://chatgpt.com/?q=${encodeURIComponent(prompt)}`;
  $('open-claude').href = `https://claude.ai/new?q=${encodeURIComponent(prompt)}`;
  $('code-css').textContent = `<link rel="stylesheet" href="https://kalkandam.in/css?family=${encodeURIComponent(state.font.css).replace(/%20/g, '+')}">`;
}

chips('cx-fonts', FONTS, (f) => f.name, state.font, (f) => { state.font = f; state.edited = false; render(); });
chips('cx-kinds', KINDS, (k) => k[0].toUpperCase() + k.slice(1), state.kind, (k) => { state.kind = k; state.edited = false; render(); });

$('cx-text').addEventListener('input', (e) => {
  state.text = toUnicode(e.target.value.trim()).slice(0, 200);
  state.edited = false;
  render();
});
$('cx-prompt').addEventListener('input', () => { state.edited = true; render(); });

// ---------- copy ----------
async function copy(text, button, message = 'Copied') {
  try {
    await navigator.clipboard.writeText(text);
    if (button) {
      button.classList.add('copied');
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

// ---------- tabs (WAI-ARIA tabs pattern) ----------
const tabs = [...document.querySelectorAll('.cx-tab')];
function select(tab, focus, remember) {
  for (const t of tabs) {
    const on = t === tab;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    $(t.getAttribute('aria-controls')).hidden = !on;
  }
  if (focus) tab.focus();
  // Keep the chosen app in the URL so it can be shared (#gemini).
  if (remember) history.replaceState(null, '', `#${tab.id.slice(4)}`);
}
tabs.forEach((tab, i) => {
  tab.addEventListener('click', () => select(tab, false, true));
  tab.addEventListener('keydown', (e) => {
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    select(tabs[(next + tabs.length) % tabs.length], true, true);
  });
});
const fromHash = tabs.find((t) => `#${t.id.slice(4)}` === location.hash);
select(fromHash || tabs[0]);
if (fromHash) document.querySelector('.cx-setup').scrollIntoView();

render();
