// Общая оболочка: меню (тема, сложность, язык), HUD, пауза, звук.
const TOPICS = ['add', 'sub', 'mul', 'div', 'mix', 'frac', 'pct', 'eq'];
const BASE = {
  ru: {
    add: 'Сложение', sub: 'Вычитание', mul: 'Умножение', div: 'Деление', mix: 'Всё вперемешку',
    frac: 'Дроби', pct: 'Проценты', eq: 'Уравнения',
    easy: 'Легко', medium: 'Средне', hard: 'Сложно',
    topic: 'Тема', level: 'Сложность', start: 'Играть', pause: 'Пауза', resume: 'Продолжить',
    menu: 'Меню', soundOn: 'Звук: вкл', soundOff: 'Звук: выкл', loading: 'Загрузка…', how: 'Как играть',
  },
  en: {
    add: 'Addition', sub: 'Subtraction', mul: 'Multiplication', div: 'Division', mix: 'Mixed',
    frac: 'Fractions', pct: 'Percentages', eq: 'Equations',
    easy: 'Easy', medium: 'Medium', hard: 'Hard',
    topic: 'Topic', level: 'Difficulty', start: 'Play', pause: 'Pause', resume: 'Resume',
    menu: 'Menu', soundOn: 'Sound: on', soundOff: 'Sound: off', loading: 'Loading…', how: 'How to play',
  },
};

const store = {
  get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
};

export const state = { lang: store.get('mg_lang', 'ru'), topic: 'add', diff: 'easy', paused: true, inGame: false, sound: false };
let STR = BASE;
const langListeners = [];
export function t(k) { return (STR[state.lang] && STR[state.lang][k]) ?? k; }
export function onLang(fn) { langListeners.push(fn); }

// ---------- звук (WebAudio, без речи), по умолчанию выключен ----------
let ac = null;
export function sfx(kind) {
  if (!state.sound) return;
  ac ||= new (window.AudioContext || window.webkitAudioContext)();
  const now = ac.currentTime;
  const seq = {
    good: [[660, 0, .09], [880, .09, .12], [1320, .2, .16]],
    bad: [[220, 0, .18], [180, .16, .2]],
    click: [[520, 0, .05]],
    pop: [[900, 0, .05], [400, .03, .08]],
    whoosh: [[300, 0, .12]],
    win: [[523, 0, .12], [659, .12, .12], [784, .24, .12], [1046, .36, .3]],
  }[kind] || [[440, 0, .1]];
  for (const [f, st, dur] of seq) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = kind === 'bad' ? 'triangle' : 'sine';
    o.frequency.setValueAtTime(f, now + st);
    g.gain.setValueAtTime(0.0001, now + st);
    g.gain.exponentialRampToValueAtTime(0.18, now + st + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + st + dur);
    o.connect(g).connect(ac.destination);
    o.start(now + st); o.stop(now + st + dur + 0.02);
  }
}

// ---------- DOM ----------
const css = `
html,body{margin:0;height:100%;overflow:hidden;background:#0b0f17;color:#f2f5fb;font:16px/1.35 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;user-select:none}
canvas{position:fixed;inset:0;display:block}
[hidden]{display:none!important}
#bar{position:fixed;top:10px;right:10px;display:flex;gap:8px;z-index:4}
#bar button,.btn{font:800 16px system-ui,sans-serif;border:0;border-radius:10px;padding:10px 14px;cursor:pointer;background:#ffffffe6;color:#16202e;box-shadow:0 3px 10px #0005}
#bar button:hover,.btn:hover{filter:brightness(1.07)}
.btn.main{background:#ffc531;color:#1b1406;font-size:20px;padding:14px 34px}
#ov{position:fixed;inset:0;display:grid;place-items:center;background:#060a12cc;z-index:6;padding:14px;overflow:auto}
#card{width:min(760px,100%);background:#121a28;border:1px solid #ffffff22;border-top:5px solid #ffc531;border-radius:14px;padding:22px 24px;box-shadow:0 10px 40px #0008}
#card h1{margin:0 0 4px;font-size:34px}
#card .sub{margin:0 0 12px;color:#bcc8dc;font-size:18px}
#card h3{margin:14px 0 8px;font-size:15px;color:#ffc531;text-transform:uppercase;letter-spacing:.06em}
.grid{display:flex;flex-wrap:wrap;gap:8px}
.opt{font:700 17px system-ui,sans-serif;padding:10px 14px;border-radius:10px;border:2px solid #ffffff2a;background:#1b2537;color:#eef3ff;cursor:pointer}
.opt.on{background:#ffc531;border-color:#ffc531;color:#1b1406}
#card ul{margin:6px 0 0;padding-left:20px;color:#d6deeb;font-size:16px}#card li{margin:3px 0}
.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:16px}
#toast{position:fixed;left:50%;top:22%;transform:translate(-50%,0) scale(.9);font-weight:900;font-size:36px;text-shadow:0 3px 14px #000;text-align:center;opacity:0;transition:opacity .25s,transform .25s;pointer-events:none;z-index:5;white-space:pre-line}
#toast.on{opacity:1;transform:translate(-50%,0) scale(1)}
`;

let ui = {};
let cfg = null;

export function initUI(c) {
  cfg = c;
  STR = { ru: { ...BASE.ru, ...c.str.ru }, en: { ...BASE.en, ...c.str.en } };
  const st = document.createElement('style'); st.textContent = css + (c.css || ''); document.head.appendChild(st);
  document.body.insertAdjacentHTML('beforeend', `
    <div id="bar" hidden><button id="bPause"></button><button id="bSound"></button></div>
    <div id="toast"></div>
    <div id="ov"><div id="card"></div></div>`);
  ui = { bar: $('#bar'), bPause: $('#bPause'), bSound: $('#bSound'), ov: $('#ov'), card: $('#card'), toast: $('#toast') };
  ui.bPause.onclick = () => pause(true);
  ui.bSound.onclick = () => { state.sound = !state.sound; if (state.sound) sfx('click'); refreshBar(); };
  addEventListener('keydown', e => {
    if ((e.key === 'p' || e.key === 'з' || e.key === 'Escape') && state.inGame) pause(!state.paused);
  });
  showMenu(true);
}

function $(s) { return document.querySelector(s); }
function refreshBar() {
  ui.bPause.textContent = '⏸ ' + t('pause');
  ui.bSound.textContent = (state.sound ? '🔊 ' : '🔇 ') + (state.sound ? t('soundOn') : t('soundOff'));
}

function langRow() {
  return `<div class="grid">${['ru', 'en'].map(l => `<button class="opt ${state.lang === l ? 'on' : ''}" data-lang="${l}">${l.toUpperCase()}</button>`).join('')}</div>`;
}
function bindLang(rerender) {
  ui.card.querySelectorAll('[data-lang]').forEach(b => b.onclick = () => {
    state.lang = b.dataset.lang; store.set('mg_lang', state.lang); refreshBar();
    langListeners.forEach(f => f()); rerender();
  });
}

export function showMenu(loading = false) {
  state.inGame = false; state.paused = true; ui.bar.hidden = true;
  const how = cfg.how[state.lang] || [];
  ui.card.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:start;gap:10px"><div><h1>${cfg.title[state.lang]}</h1><p class="sub">${cfg.sub[state.lang]}</p></div>${langRow()}</div>
    <h3>${t('topic')}</h3><div class="grid">${TOPICS.map(k => `<button class="opt ${state.topic === k ? 'on' : ''}" data-topic="${k}">${t(k)}</button>`).join('')}</div>
    <h3>${t('level')}</h3><div class="grid">${['easy', 'medium', 'hard'].map(k => `<button class="opt ${state.diff === k ? 'on' : ''}" data-diff="${k}">${t(k)}</button>`).join('')}</div>
    <h3>${t('how')}</h3><ul>${how.map(x => `<li>${x}</li>`).join('')}</ul>
    <div class="row"><button class="btn main" id="bStart" ${loading && !cfg.ready() ? 'disabled' : ''}>${loading && !cfg.ready() ? t('loading') : '▶ ' + t('start')}</button>
    <button class="opt" id="bSnd">${state.sound ? '🔊 ' + t('soundOn') : '🔇 ' + t('soundOff')}</button></div>`;
  ui.card.querySelectorAll('[data-topic]').forEach(b => b.onclick = () => { state.topic = b.dataset.topic; sfx('click'); showMenu(); });
  ui.card.querySelectorAll('[data-diff]').forEach(b => b.onclick = () => { state.diff = b.dataset.diff; sfx('click'); showMenu(); });
  bindLang(() => showMenu());
  $('#bSnd').onclick = () => { state.sound = !state.sound; sfx('click'); showMenu(); };
  $('#bStart').onclick = () => {
    if (!cfg.ready()) return;
    ui.ov.hidden = true; ui.bar.hidden = false; refreshBar();
    state.inGame = true; state.paused = false;
    cfg.onStart(state.topic, state.diff);
  };
  ui.ov.hidden = false;
}
export function menuReady() { if (!state.inGame) showMenu(); }

export function pause(on) {
  if (!state.inGame) return;
  state.paused = on;
  cfg.onPause && cfg.onPause(on);
  if (!on) { ui.ov.hidden = true; return; }
  const render = () => {
    ui.card.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:start"><h1>⏸ ${t('pause')}</h1>${langRow()}</div>
      <p class="sub">${t(state.topic)} · ${t(state.diff)}</p>
      <div class="row"><button class="btn main" id="bRes">▶ ${t('resume')}</button><button class="opt" id="bMenu">${t('menu')}</button></div>`;
    bindLang(render);
    $('#bRes').onclick = () => pause(false);
    $('#bMenu').onclick = () => { cfg.onMenu && cfg.onMenu(); showMenu(); };
  };
  render();
  ui.ov.hidden = false;
}

let toastT = 0;
export function toast(text, ms = 1600, color = '#fff') {
  ui.toast.textContent = text; ui.toast.style.color = color; ui.toast.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => ui.toast.classList.remove('on'), ms);
}

// Текстура-надпись для 3D (canvas)
export function textCanvas(lines, { w = 512, h = 256, bg = null, fg = '#fff', font = 'system-ui,sans-serif', size = 110, stroke = '#000a', radius = 28, border = null } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  if (bg) {
    g.fillStyle = bg; g.beginPath(); g.roundRect(6, 6, w - 12, h - 12, radius); g.fill();
    if (border) { g.lineWidth = 10; g.strokeStyle = border; g.stroke(); }
  }
  const arr = Array.isArray(lines) ? lines : [lines];
  g.textAlign = 'center'; g.textBaseline = 'middle';
  arr.forEach((ln, i) => {
    let s = i === 0 ? size : size * 0.55;
    g.font = `900 ${s}px ${font}`;
    while (g.measureText(ln).width > w - 40 && s > 20) { s -= 4; g.font = `900 ${s}px ${font}`; }
    const y = arr.length === 1 ? h / 2 : h * (i === 0 ? 0.42 : 0.8);
    if (stroke) { g.lineWidth = Math.max(4, s / 9); g.strokeStyle = stroke; g.lineJoin = 'round'; g.strokeText(ln, w / 2, y); }
    g.fillStyle = fg; g.fillText(ln, w / 2, y);
  });
  return c;
}
