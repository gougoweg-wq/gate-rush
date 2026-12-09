// Общая оболочка трёх игр: меню, итог раунда, пауза, звук, «сок» (тряска, стоп-кадр, всплывающие числа),
// качество графики, параметры URL и связь с платформой RTS. Внешний вид задаёт CSS каждой игры.
const TOPICS = ['add', 'sub', 'mul', 'div', 'mix', 'frac', 'pct', 'eq'];
const DIFFS = ['easy', 'medium', 'hard'];
const BASE = {
  ru: {
    add: 'Сложение', sub: 'Вычитание', mul: 'Умножение', div: 'Деление', mix: 'Всё вперемешку',
    frac: 'Дроби', pct: 'Проценты', eq: 'Уравнения',
    easy: 'Легко', medium: 'Средне', hard: 'Сложно',
    topic: 'Тема', level: 'Сложность', start: 'Играть', pause: 'Пауза', resume: 'Продолжить',
    menu: 'Меню', soundOn: 'Звук: вкл', soundOff: 'Звук: выкл', loading: 'Загрузка', how: 'Как играть',
    again: 'Ещё раунд', harder: 'Попробовать сложнее', best: 'Рекорд', record: 'Новый рекорд!', score: 'Очки',
    right: 'Верно', of: 'из', combo: 'Комбо', roundOf: 'Раунд', noGL: 'Этому браузеру не хватает 3D-графики (WebGL). Открой игру в свежем Chrome, Firefox, Edge или Safari, или включи аппаратное ускорение в настройках.',
  },
  en: {
    add: 'Addition', sub: 'Subtraction', mul: 'Multiplication', div: 'Division', mix: 'Mixed',
    frac: 'Fractions', pct: 'Percentages', eq: 'Equations',
    easy: 'Easy', medium: 'Medium', hard: 'Hard',
    topic: 'Topic', level: 'Difficulty', start: 'Play', pause: 'Pause', resume: 'Resume',
    menu: 'Menu', soundOn: 'Sound: on', soundOff: 'Sound: off', loading: 'Loading', how: 'How to play',
    again: 'Another round', harder: 'Try it harder', best: 'Best', record: 'New best!', score: 'Score',
    right: 'Correct', of: 'of', combo: 'Combo', roundOf: 'Round', noGL: 'This browser can’t show 3D graphics (WebGL). Open the game in an up-to-date Chrome, Firefox, Edge or Safari, or turn on hardware acceleration.',
  },
};

let ID = 'game';
const store = {
  get(k, d) { try { const v = localStorage.getItem(ID + ':' + k); return v ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(ID + ':' + k, v); } catch {} },
};

export const state = { lang: 'ru', topic: 'add', diff: 'easy', paused: true, inGame: false, sound: false };
let STR = BASE;
const langListeners = [];
export function t(k) { return (STR[state.lang] && STR[state.lang][k]) ?? k; }
export function onLang(fn) { langListeners.push(fn); }
export const fmt = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]);

// ---------- звук (WebAudio), по умолчанию выключен ----------
let ac = null;
export function sfx(kind, pitch = 1) {
  if (!state.sound) return;
  try {
    ac ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    const now = ac.currentTime;
    const seq = {
      good: [[660, 0, .08], [990, .07, .14]],
      bad: [[200, 0, .16], [150, .12, .22]],
      click: [[520, 0, .04]],
      pop: [[880, 0, .05], [440, .03, .09]],
      thud: [[120, 0, .12]],
      whoosh: [[300, 0, .12]],
      tick: [[1400, 0, .03]],
      win: [[523, 0, .12], [659, .12, .12], [784, .24, .12], [1046, .36, .32]],
    }[kind] || [[440, 0, .1]];
    for (const [f, st, dur] of seq) {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = kind === 'bad' || kind === 'thud' ? 'triangle' : 'sine';
      o.frequency.setValueAtTime(f * pitch, now + st);
      if (kind === 'whoosh') o.frequency.exponentialRampToValueAtTime(90, now + st + dur);
      g.gain.setValueAtTime(0.0001, now + st);
      g.gain.exponentialRampToValueAtTime(kind === 'thud' ? 0.3 : 0.16, now + st + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + st + dur);
      o.connect(g).connect(ac.destination);
      o.start(now + st); o.stop(now + st + dur + 0.02);
    }
  } catch {}
}

// ---------- «сок»: тряска камеры, стоп-кадр, всплывающие надписи ----------
const fx = { shake: 0, stop: 0, t: 0 };
export function shake(a = 0.3) { fx.shake = Math.min(1, Math.max(fx.shake, a)); }
export function hitstop(ms = 70) { fx.stop = Math.max(fx.stop, ms / 1000); }
// возвращает игровое dt (0 во время стоп-кадра) и сдвигает камеру тряской
export function stepFx(dt, camera, base) {
  fx.t += dt;
  if (camera && base) {
    const s = fx.shake * fx.shake * 0.35;
    camera.position.set(base.x + Math.sin(fx.t * 61) * s, base.y + Math.sin(fx.t * 47 + 1) * s, base.z);
  }
  fx.shake = Math.max(0, fx.shake - dt * 2.2);
  if (fx.stop > 0) { fx.stop -= dt; return 0; }
  return dt;
}
export function popText(x, y, text, cls = '') {
  const el = document.createElement('div');
  el.className = 'pop ' + cls; el.textContent = text;
  el.style.left = x + 'px'; el.style.top = y + 'px';
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1100);
}
// звёзды — SVG, не эмодзи
const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17.2 6.1 20.4l1.3-6.5L2.5 9.4l6.6-.8z"/></svg>';
export function starsHTML(n, max = 3) { return `<span class="stars" aria-label="${n}/${max}">${Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'on' : ''}">${STAR}</i>`).join('')}</span>`; }

// ---------- качество: DPR не выше 1.75, при FPS < 40 три секунды подряд — упрощаем ----------
export function qualityGuard(renderer, onLow) {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  let acc = 0, frames = 0, low = 0, done = false;
  return dt => {
    if (done || dt <= 0) return;
    acc += dt; frames++;
    if (acc >= 1) {
      const fps = frames / acc; acc = 0; frames = 0;
      low = fps < 40 ? low + 1 : 0;
      if (low >= 3) { done = true; renderer.setPixelRatio(1); onLow && onLow(); window.__lowQuality = true; }
    }
  };
}

// ---------- DOM ----------
let ui = {};
let cfg = null;
const params = (() => { try { return new URLSearchParams(location.search); } catch { return new URLSearchParams(); } })();
let autoStart = false;

export function initUI(c) {
  cfg = c; ID = c.id;
  STR = { ru: { ...BASE.ru, ...c.str.ru }, en: { ...BASE.en, ...c.str.en } };
  state.lang = store.get('lang', 'ru') === 'en' ? 'en' : 'ru';
  state.sound = store.get('sound', '0') === '1';
  state.topic = TOPICS.includes(store.get('topic')) ? store.get('topic') : 'add';
  state.diff = DIFFS.includes(store.get('diff')) ? store.get('diff') : 'easy';
  const pl = params.get('lang'), pt = params.get('topic'), pd = params.get('level');
  if (pl === 'ru' || pl === 'en') state.lang = pl;
  if (TOPICS.includes(pt)) { state.topic = pt; autoStart = true; }
  if (DIFFS.includes(pd)) { state.diff = pd; autoStart = true; }
  document.documentElement.lang = state.lang;
  document.body.insertAdjacentHTML('beforeend', `
    <div id="bar" hidden><button id="bPause" type="button"></button><button id="bSound" type="button"></button></div>
    <div id="toast" role="status"></div>
    <div id="ov"><div id="card"></div></div>`);
  ui = { bar: $('#bar'), bPause: $('#bPause'), bSound: $('#bSound'), ov: $('#ov'), card: $('#card'), toast: $('#toast') };
  ui.bPause.onclick = () => pause(true);
  ui.bSound.onclick = () => { setSound(!state.sound); refreshBar(); };
  addEventListener('keydown', e => {
    if ((e.key === 'p' || e.key === 'P' || e.key === 'з' || e.key === 'Escape') && state.inGame) pause(!state.paused);
  });
  addEventListener('blur', () => { if (state.inGame && !state.paused) pause(true); });
  showMenu(true);
  // прогресс загрузки
  const poll = setInterval(() => {
    if (state.inGame) { clearInterval(poll); return; }
    const p = Math.round((cfg.progress ? cfg.progress() : 0) * 100);
    const b = $('#bStart'); if (b && !cfg.ready()) { b.querySelector('.lbl').textContent = `${t('loading')} ${p}%`; b.style.setProperty('--p', p + '%'); }
    if (cfg.ready()) { clearInterval(poll); if (autoStart) startGame(); else showMenu(); }
  }, 150);
}

function $(s) { return document.querySelector(s); }
function setSound(on) { state.sound = on; store.set('sound', on ? '1' : '0'); if (on) sfx('click'); }
function refreshBar() {
  ui.bPause.textContent = t('pause');
  ui.bSound.textContent = state.sound ? t('soundOn') : t('soundOff');
  ui.bSound.setAttribute('aria-pressed', state.sound);
}

function langRow() {
  return `<div class="m-lang" role="group" aria-label="Language">${['ru', 'en'].map(l => `<button type="button" class="${state.lang === l ? 'on' : ''}" data-lang="${l}">${l.toUpperCase()}</button>`).join('')}</div>`;
}
function bindLang(rerender) {
  ui.card.querySelectorAll('[data-lang]').forEach(b => b.onclick = () => {
    state.lang = b.dataset.lang; store.set('lang', state.lang); document.documentElement.lang = state.lang; refreshBar();
    langListeners.forEach(f => f()); rerender();
  });
}

export function getBest(topic = state.topic, diff = state.diff) {
  try { return JSON.parse(store.get(`best:${topic}:${diff}`, 'null')) || { stars: 0, score: 0 }; } catch { return { stars: 0, score: 0 }; }
}

export function showMenu(loading = false) {
  state.inGame = false; state.paused = true; ui.bar.hidden = true;
  document.body.classList.remove('playing');
  const how = cfg.how[state.lang] || [];
  const rd = cfg.ready();
  ui.card.className = 'menu';
  ui.card.innerHTML = `
    <header class="m-head">${langRow()}<p class="m-kicker">${cfg.kicker ? cfg.kicker[state.lang] : ''}</p><h1 class="m-title">${cfg.title[state.lang]}</h1><p class="m-sub">${cfg.sub[state.lang]}</p></header>
    <div class="m-body">
      <section class="m-topics-wrap"><h2>${t('topic')}</h2>
        <ol class="m-topics">${TOPICS.map((k, i) => `<li><button type="button" class="${state.topic === k ? 'on' : ''}" data-topic="${k}"><span class="t-n">${i + 1}</span><span class="t-name">${t(k)}</span>${starsHTML(getBest(k).stars)}</button></li>`).join('')}</ol>
      </section>
      <section class="m-side">
        <h2>${t('level')}</h2>
        <div class="m-diffs">${DIFFS.map(k => `<button type="button" class="${state.diff === k ? 'on' : ''}" data-diff="${k}">${t(k)}</button>`).join('')}</div>
        <h2>${t('how')}</h2><ul class="m-how">${how.map(x => `<li>${x}</li>`).join('')}</ul>
        <div class="m-actions"><button type="button" class="m-go" id="bStart" ${rd ? '' : 'disabled'}><span class="lbl">${rd ? t('start') : t('loading')}</span></button>
        <button type="button" class="m-snd" id="bSnd" aria-pressed="${state.sound}">${state.sound ? t('soundOn') : t('soundOff')}</button></div>
      </section>
    </div>`;
  ui.card.querySelectorAll('[data-topic]').forEach(b => b.onclick = () => { state.topic = b.dataset.topic; store.set('topic', state.topic); sfx('click'); showMenu(); focusSel('[data-topic].on'); });
  ui.card.querySelectorAll('[data-diff]').forEach(b => b.onclick = () => { state.diff = b.dataset.diff; store.set('diff', state.diff); sfx('click'); showMenu(); focusSel('[data-diff].on'); });
  bindLang(() => showMenu());
  $('#bSnd').onclick = () => { setSound(!state.sound); showMenu(); focusSel('#bSnd'); };
  $('#bStart').onclick = startGame;
  ui.ov.hidden = false;
}
function focusSel(s) { const el = ui.card.querySelector(s); el && el.focus(); }
export function menuReady() { if (!state.inGame && ui.card && ui.card.classList.contains('menu')) showMenu(); }

function startGame() {
  if (!cfg.ready()) return;
  ui.ov.hidden = true; ui.bar.hidden = false; refreshBar();
  state.inGame = true; state.paused = false;
  document.body.classList.add('playing');
  sfx('click');
  cfg.onStart(state.topic, state.diff);
}

export function pause(on) {
  if (!state.inGame) return;
  state.paused = on;
  cfg.onPause && cfg.onPause(on);
  if (!on) { ui.ov.hidden = true; return; }
  const render = () => {
    ui.card.className = 'pausecard';
    ui.card.innerHTML = `<header class="m-head">${langRow()}<h1 class="m-title">${t('pause')}</h1><p class="m-sub">${t(state.topic)} · ${t(state.diff)}</p></header>
      <div class="m-actions"><button type="button" class="m-go" id="bRes"><span class="lbl">${t('resume')}</span></button><button type="button" class="m-snd" id="bMenu">${t('menu')}</button></div>`;
    bindLang(render);
    $('#bRes').onclick = () => pause(false);
    $('#bMenu').onclick = () => { cfg.onMenu && cfg.onMenu(); showMenu(); };
    $('#bRes').focus();
  };
  render();
  ui.ov.hidden = false;
}

// Итог раунда: звёзды, очки, рекорд, сообщение платформе
export function roundEnd({ correct, total, score, stars, lines = [] }) {
  const prev = getBest();
  const rec = score > prev.score;
  const best = { stars: Math.max(prev.stars, stars), score: Math.max(prev.score, score) };
  store.set(`best:${state.topic}:${state.diff}`, JSON.stringify(best));
  try { window.parent.postMessage({ type: 'rts-game-result', game: ID, topic: state.topic, level: state.diff, correct, total, stars }, '*'); } catch {}
  state.paused = true; ui.bar.hidden = true;
  sfx(stars >= 2 ? 'win' : 'good');
  const nextDiff = DIFFS[DIFFS.indexOf(state.diff) + 1];
  ui.card.className = 'result';
  ui.card.innerHTML = `
    <header class="m-head"><p class="m-kicker">${t(state.topic)} · ${t(state.diff)}</p><h1 class="m-title">${cfg.resultTitle ? cfg.resultTitle[state.lang][stars] : ''}</h1></header>
    <div class="r-stars">${starsHTML(stars)}</div>
    <dl class="r-stats"><div><dt>${t('right')}</dt><dd>${correct} ${t('of')} ${total}</dd></div><div><dt>${t('score')}</dt><dd>${score}</dd></div><div><dt>${t('best')}</dt><dd>${best.score}${rec ? ` <em>${t('record')}</em>` : ''}</dd></div></dl>
    ${lines.length ? `<ul class="m-how">${lines.map(l => `<li>${l}</li>`).join('')}</ul>` : ''}
    <div class="m-actions"><button type="button" class="m-go" id="bAgain"><span class="lbl">${t('again')}</span></button>
    ${nextDiff && stars >= 2 ? `<button type="button" class="m-snd" id="bHarder">${t('harder')}</button>` : ''}
    <button type="button" class="m-snd" id="bMenu2">${t('menu')}</button></div>`;
  ui.ov.hidden = false;
  $('#bAgain').onclick = () => { ui.ov.hidden = true; ui.bar.hidden = false; state.paused = false; sfx('click'); cfg.onStart(state.topic, state.diff); };
  const h = $('#bHarder'); if (h) h.onclick = () => { state.diff = nextDiff; store.set('diff', state.diff); ui.ov.hidden = true; ui.bar.hidden = false; state.paused = false; sfx('click'); cfg.onStart(state.topic, state.diff); };
  $('#bMenu2').onclick = () => { cfg.onMenu && cfg.onMenu(); showMenu(); };
  $('#bAgain').focus();
}

let toastT = 0;
export function toast(text, ms = 1600, cls = '') {
  ui.toast.textContent = text; ui.toast.className = 'on ' + cls;
  clearTimeout(toastT); toastT = setTimeout(() => ui.toast.className = '', ms);
}

// Текстура-надпись для 3D (canvas)
export function textCanvas(lines, { w = 512, h = 256, bg = null, fg = '#fff', font = 'sans-serif', weight = 900, size = 110, stroke = '#000a', radius = 28, border = null, italic = false } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  if (bg) {
    g.fillStyle = bg; g.beginPath();
    if (g.roundRect) g.roundRect(6, 6, w - 12, h - 12, radius); else g.rect(6, 6, w - 12, h - 12);
    g.fill();
    if (border) { g.lineWidth = 10; g.strokeStyle = border; g.stroke(); }
  }
  const arr = Array.isArray(lines) ? lines : [lines];
  g.textAlign = 'center'; g.textBaseline = 'middle';
  arr.forEach((ln, i) => {
    let s = i === 0 ? size : size * 0.55;
    const f = sz => `${italic ? 'italic ' : ''}${weight} ${sz}px ${font}`;
    g.font = f(s);
    while (g.measureText(ln).width > w - 40 && s > 20) { s -= 4; g.font = f(s); }
    const y = arr.length === 1 ? h / 2 : h * (i === 0 ? 0.4 : 0.78);
    if (stroke) { g.lineWidth = Math.max(4, s / 9); g.strokeStyle = stroke; g.lineJoin = 'round'; g.strokeText(ln, w / 2, y); }
    g.fillStyle = fg; g.fillText(ln, w / 2, y);
  });
  return c;
}
