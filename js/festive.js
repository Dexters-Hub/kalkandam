const KEY = 'kalkandam:festive';
const LETTERS = 'ക്രിസ്മസ്നക്ഷത്രംമഞ്ഞ്';

export function inSeason(date = new Date()) {
  const month = date.getMonth();
  const day = date.getDate();
  return (month === 10 && day >= 25) || month === 11 || (month === 0 && day <= 6);
}

function snowfall() {
  const canvas = document.createElement('canvas');
  canvas.className = 'snow';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.append(canvas);
  const ctx = canvas.getContext('2d');
  const letters = [...new Intl.Segmenter('ml', { granularity: 'grapheme' }).segment(LETTERS)].map((s) => s.segment);
  const font = getComputedStyle(document.body).fontFamily;
  let flakes = [];
  let width = 0;
  let height = 0;
  let colour = '';
  let frame = 0;
  let last = 0;

  const flake = (y = Math.random() * height) => {
    const letter = Math.random() < 0.12 ? letters[Math.floor(Math.random() * letters.length)] : null;
    return {
      x: Math.random() * width,
      y,
      r: letter ? 11 + Math.random() * 5 : 1 + Math.random() * 2.2,
      speed: 18 + Math.random() * 34,
      sway: 8 + Math.random() * 18,
      phase: Math.random() * Math.PI * 2,
      letter,
    };
  };
  const resize = () => {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const count = Math.round(Math.min(80, width / 16));
    flakes = flakes.slice(0, count);
    while (flakes.length < count) flakes.push(flake());
  };
  const recolour = () => { colour = getComputedStyle(document.documentElement).getPropertyValue('--snow').trim(); };
  const draw = (now) => {
    const dt = Math.min((now - (last || now)) / 1000, 0.05);
    last = now;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = colour;
    for (const f of flakes) {
      f.y += f.speed * dt;
      f.phase += dt;
      if (f.y > height + 20) Object.assign(f, flake(-20));
      const x = f.x + Math.sin(f.phase) * f.sway;
      if (f.letter) {
        ctx.globalAlpha = 0.55;
        ctx.font = `${f.r}px ${font}`;
        ctx.fillText(f.letter, x, f.y);
        ctx.globalAlpha = 1;
      } else {
        ctx.beginPath();
        ctx.arc(x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    frame = requestAnimationFrame(draw);
  };
  const play = () => {
    cancelAnimationFrame(frame);
    last = 0;
    if (!document.hidden) frame = requestAnimationFrame(draw);
  };
  const themeWatch = new MutationObserver(recolour);
  const scheme = window.matchMedia('(prefers-color-scheme: dark)');

  resize();
  recolour();
  play();
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', play);
  scheme.addEventListener('change', recolour);
  themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  return {
    flurry() {
      for (let i = 0; i < 40; i++) flakes.push({ ...flake(-Math.random() * height * 0.6), speed: 60 + Math.random() * 60 });
    },
    stop() {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', play);
      scheme.removeEventListener('change', recolour);
      themeWatch.disconnect();
      canvas.remove();
    },
  };
}

export function initFestive(motion) {
  const root = document.documentElement;
  const button = document.querySelector('#festive-toggle');
  if (!button) return;
  const active = () => root.dataset.festive === 'christmas';
  if (!inSeason() && !active()) return;

  const snowy = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const toast = document.querySelector('#toast');
  let snow = null;

  const sync = () => {
    button.setAttribute('aria-pressed', String(active()));
    const label = active() ? 'Turn off the Christmas theme' : 'Turn on the Christmas theme';
    button.setAttribute('aria-label', label);
    button.title = label;
    if (active() && snowy && !snow) snow = snowfall();
    if (!active() && snow) { snow.stop(); snow = null; }
  };

  button.hidden = false;
  button.addEventListener('click', () => {
    const on = !active();
    if (on) root.dataset.festive = 'christmas';
    else delete root.dataset.festive;
    try { on ? localStorage.setItem(KEY, 'christmas') : localStorage.removeItem(KEY); } catch {}
    sync();
    motion.spin(button.querySelector('svg'));
    if (on) {
      snow?.flurry();
      if (toast) motion.toast(toast, 'ക്രിസ്മസ് ആശംസകൾ! Merry Christmas');
    }
  });
  sync();
}
