const KEY = 'kalkandam:festive';
const LETTERS = 'ക്രിസ്മസ്നക്ഷത്രംമഞ്ഞ്';
const DAY = 24 * 60 * 60 * 1000;

const PARTS = {
  morning: { hello: 'സുപ്രഭാതം', density: 0.6, calm: [35, 60], glow: 'rgb(255 196 120 / .07)' },
  afternoon: { hello: 'നമസ്കാരം', density: 0.8, calm: [28, 50], glow: null },
  evening: { hello: 'ശുഭസായാഹ്നം', density: 1, calm: [20, 40], glow: 'rgb(255 120 90 / .05)' },
  night: { hello: 'ശുഭരാത്രി', density: 1.2, calm: [14, 28], glow: null },
};

export function inSeason(date = new Date()) {
  const month = date.getMonth();
  const day = date.getDate();
  return (month === 10 && day >= 25) || month === 11 || (month === 0 && day <= 6);
}

function partOf(hour) {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 20) return 'evening';
  return 'night';
}

function occasion(date) {
  const month = date.getMonth();
  const day = date.getDate();
  if (month === 0) return 'പുതുവത്സരാശംസകൾ';
  if (month === 11 && day === 31) return 'നാളെ പുതുവർഷം';
  if (month === 11 && day >= 25) return 'ക്രിസ്മസ് ആശംസകൾ';
  if (month === 11 && day === 24) return 'ക്രിസ്മസ് രാവ്';
  const today = Date.UTC(date.getFullYear(), month, day);
  const days = Math.round((Date.UTC(date.getFullYear(), 11, 25) - today) / DAY);
  return `ക്രിസ്മസിന് ${days} ദിവസം കൂടി`;
}

export function moment(date = new Date()) {
  const part = partOf(date.getHours());
  const { hello, density, calm, glow } = PARTS[part];
  const month = date.getMonth();
  const day = date.getDate();
  const holy = month === 11 && (day === 25 || (day === 24 && (part === 'evening' || part === 'night')));
  return {
    part,
    greeting: `${hello}! ${occasion(date)}`,
    glow,
    stars: part === 'night' || part === 'evening',
    weather: { density: holy ? density * 1.3 : density, calm, gust: [4, 8] },
  };
}

const between = ([min, max]) => min + Math.random() * (max - min);

function snowfall() {
  const canvas = document.createElement('canvas');
  canvas.className = 'snow';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.append(canvas);
  const ctx = canvas.getContext('2d');
  const letters = [...new Intl.Segmenter('ml', { granularity: 'grapheme' }).segment(LETTERS)].map((s) => s.segment);
  const font = getComputedStyle(document.body).fontFamily;
  let now = moment();
  let flakes = [];
  let stars = [];
  let width = 0;
  let height = 0;
  let colour = '';
  let glow = null;
  let frame = 0;
  let last = 0;
  let clock = 0;
  const air = { storm: 0, target: 0, dir: 1, strength: 1, breeze: 0, change: 0 };

  const calmSpell = () => { air.target = 0; air.change = clock + between(now.weather.calm); };
  const gust = (length = between(now.weather.gust)) => {
    air.target = 1;
    air.dir = Math.random() < 0.5 ? -1 : 1;
    air.strength = 0.6 + Math.random() * 0.4;
    air.change = clock + length;
  };
  const wind = () => air.breeze + air.storm * air.dir * 320 * air.strength;
  const target = () => Math.round(Math.min(80, width / 16) * now.weather.density * (1 + air.storm * 1.6));

  const flake = (fresh) => {
    const letter = Math.random() < 0.12 ? letters[Math.floor(Math.random() * letters.length)] : null;
    const f = {
      x: Math.random() * width,
      y: Math.random() * height,
      r: letter ? 11 + Math.random() * 5 : 1 + Math.random() * 2.2,
      depth: 0.5 + Math.random() * 0.7,
      speed: 18 + Math.random() * 34,
      sway: 8 + Math.random() * 18,
      phase: Math.random() * Math.PI * 2,
      letter,
    };
    if (fresh) {
      const windward = air.storm > 0.3 && Math.random() < 0.5;
      if (windward) f.x = wind() > 0 ? -20 : width + 20;
      else f.y = -20;
    }
    return f;
  };
  const resize = () => {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    while (flakes.length < target()) flakes.push(flake(false));
    stars = now.stars
      ? Array.from({ length: Math.round(width / 40) }, () => ({ x: Math.random() * width, y: Math.random() * height * 0.4, r: 0.6 + Math.random() * 0.8, rate: 0.6 + Math.random() * 1.4, phase: Math.random() * 6 }))
      : [];
    if (now.glow) {
      glow = ctx.createLinearGradient(0, 0, 0, height * 0.5);
      glow.addColorStop(0, now.glow);
      glow.addColorStop(1, 'transparent');
    } else glow = null;
  };
  const recolour = () => { colour = getComputedStyle(document.documentElement).getPropertyValue('--snow').trim(); };
  const tick = () => {
    const next = moment();
    if (next.part !== now.part) { now = next; resize(); }
  };

  const draw = (time) => {
    const dt = Math.min((time - (last || time)) / 1000, 0.05);
    last = time;
    clock += dt;
    if (clock >= air.change) (air.target ? calmSpell() : gust());
    air.storm += (air.target - air.storm) * Math.min(1, dt * 1.2);
    air.breeze = Math.sin(clock / 7) * 14;
    const blow = wind();
    const fall = 1 + air.storm * 2.2;
    const count = target();
    if (flakes.length < count) for (let i = 0; i < 3; i++) flakes.push(flake(true));

    ctx.clearRect(0, 0, width, height);
    if (glow) { ctx.fillStyle = glow; ctx.fillRect(0, 0, width, height * 0.5); }
    ctx.fillStyle = colour;
    ctx.strokeStyle = colour;
    ctx.lineCap = 'round';
    for (const s of stars) {
      ctx.globalAlpha = 0.15 + 0.45 * Math.sin(clock * s.rate + s.phase) ** 2;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (let i = flakes.length - 1; i >= 0; i--) {
      const f = flakes[i];
      f.phase += dt;
      const vx = blow * f.depth + Math.cos(f.phase) * f.sway;
      const vy = f.speed * fall * f.depth;
      f.x += vx * dt;
      f.y += vy * dt;
      if (f.x < -40) f.x = width + 20;
      else if (f.x > width + 40) f.x = -20;
      if (f.y > height + 20) {
        if (flakes.length > count) { flakes.splice(i, 1); continue; }
        Object.assign(f, flake(true), { x: Math.random() * width, y: -20 });
      }
      if (f.letter) {
        ctx.globalAlpha = 0.55;
        ctx.font = `${f.r}px ${font}`;
        ctx.fillText(f.letter, f.x, f.y);
        ctx.globalAlpha = 1;
      } else if (air.storm > 0.25) {
        ctx.lineWidth = f.r * 1.6;
        ctx.beginPath();
        ctx.moveTo(f.x, f.y);
        ctx.lineTo(f.x - vx * 0.04, f.y - vy * 0.04);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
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
  const minute = setInterval(tick, 60 * 1000);

  resize();
  recolour();
  calmSpell();
  play();
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', play);
  scheme.addEventListener('change', recolour);
  themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  return {
    flurry() { gust(3); },
    stop() {
      cancelAnimationFrame(frame);
      clearInterval(minute);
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
      if (toast) motion.toast(toast, moment().greeting);
    }
  });
  sync();
}
