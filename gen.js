// Генератор забегов: старт, ряды ворот-операций, цель. Работает и в браузере, и в node.
export const R = (a, b, rnd = Math.random) => a + Math.floor(rnd() * (b - a + 1));
export const pick = (arr, rnd = Math.random) => arr[Math.floor(rnd() * arr.length)];

export function applyGate(x, g) {
  switch (g.op) {
    case '+': return x + g.v;
    case '-': return x - g.v;
    case '*': return x * g.v;
    case '/': return x / g.v;
    case 'of': return x * g.n / g.d;
    case 'pct': return x * (100 + g.p) / 100;
  }
  throw new Error('bad op ' + g.op);
}

export function gateLabel(g, lang = 'ru') {
  switch (g.op) {
    case '+': return '+' + g.v;
    case '-': return '−' + g.v;
    case '*': return '×' + g.v;
    case '/': return '÷' + g.v;
    case 'of': return `${g.n}/${g.d} ${lang === 'ru' ? 'от' : 'of'}`;
    case 'pct': return (g.p > 0 ? '+' : '−') + Math.abs(g.p) + '%';
  }
}

const D = { easy: 0, medium: 1, hard: 2 };
const by = (diff, arr) => arr[D[diff]];
const rng = (lo, hi) => rnd => R(lo, hi, rnd);

// Набор ворот по теме: список [вес, фабрика ворот]
function gateMaker(topic, diff) {
  const plus = by(diff, [[1, 5], [3, 15], [8, 45]]);
  const minus = plus;
  const mulV = by(diff, [[2, 3], [2, 5], [2, 9]]);
  const divV = by(diff, [[2, 3], [2, 5], [2, 9]]);
  const G = {
    '+': r => ({ op: '+', v: R(...plus, r) }),
    '-': r => ({ op: '-', v: R(...minus, r) }),
    '+s': r => ({ op: '+', v: R(1, by(diff, [5, 10, 20]), r) }),
    '-s': r => ({ op: '-', v: R(1, by(diff, [3, 10, 20]), r) }),
    '*': r => ({ op: '*', v: R(...mulV, r) }),
    '/': r => ({ op: '/', v: R(...divV, r) }),
    of: r => { const [n, d] = pick(by(diff, [[[1, 2], [1, 3], [1, 4]], [[1, 2], [1, 3], [1, 4], [3, 4], [2, 3]], [[2, 5], [3, 4], [5, 6], [3, 8], [2, 3], [4, 5]]]), r); return { op: 'of', n, d }; },
    pct: r => ({ op: 'pct', p: pick(by(diff, [[50, -50, 100], [10, -10, 25, -25, 50, -50, 100], [5, -5, 15, -15, 20, -20, 30, -40, 75]]), r) }),
  };
  const W = {
    add: [[1, '+']], sub: [[1, '-']],
    mul: [[6, '*'], [4, '+s']], div: [[6, '/'], [4, '-s']],
    mix: [[3, '+s'], [3, '-s'], [2, '*'], [2, '/']],
    frac: [[6, 'of'], [4, '+s']], pct: [[6, 'pct'], [4, '+s']],
    eq: [[5, '+s'], [3, '*'], [2, '-s']],
  }[topic];
  const roll = (r, list) => { const tot = list.reduce((s, w) => s + w[0], 0); let x = r() * tot; for (const [w, k] of list) { if ((x -= w) < 0) return G[k](r); } return G[list[0][1]](r); };
  // в дробях, процентах и делении «+/−» только в последнем ряду, иначе дроби не делятся нацело
  const early = topic === 'frac' ? [[1, 'of']] : topic === 'pct' ? [[1, 'pct']] : topic === 'div' ? [[1, '/']] : W;
  return (r, last) => roll(r, last ? W : early);
}

function startFor(topic, diff, r) {
  const comp = by(diff, [[12, 16, 18, 24, 30, 36, 40, 48], [36, 48, 60, 72, 90, 96, 120, 144], [120, 144, 180, 240, 360, 420, 480, 720]]);
  switch (topic) {
    case 'add': return R(...by(diff, [[0, 5], [5, 20], [10, 50]]), r);
    case 'sub': return R(...by(diff, [[15, 25], [50, 90], [150, 300]]), r);
    case 'mul': case 'eq': return R(...by(diff, [[1, 4], [1, 6], [2, 9]]), r);
    case 'pct': return pick(by(diff, [[10, 20, 40, 60, 80, 100], [20, 40, 60, 80, 100, 120, 200], [100, 200, 400, 500, 800, 1000, 1200]]), r);
    default: return pick(comp, r);
  }
}

export function allPaths(level) {
  let paths = [{ idx: [], vals: [level.start] }];
  for (const row of level.rows) {
    const nx = [];
    for (const p of paths) row.forEach((g, i) => nx.push({ idx: [...p.idx, i], vals: [...p.vals, applyGate(p.vals.at(-1), g)] }));
    paths = nx;
  }
  return paths;
}

export function makeEquation(T, diff, r = Math.random) {
  const kinds = by(diff, [['add', 'sub'], ['mul', 'lin'], ['linm', 'par', 'divx']]);
  for (let i = 0; i < 100; i++) {
    const k = pick(kinds, r);
    const a = R(2, by(diff, [9, 9, 6]), r), b = R(1, by(diff, [9, 20, 12]), r);
    if (k === 'add') return { k, a: b, c: T + b };
    if (k === 'sub' && T - b >= 0 && T > b) return { k, a: b, c: T - b };
    if (k === 'mul') return { k, a, c: a * T };
    if (k === 'lin') return { k, a, b, c: a * T + b };
    if (k === 'linm' && a * T - b >= 0) return { k, a, b, c: a * T - b };
    if (k === 'par') return { k, a, b, c: a * (T + b) };
    if (k === 'divx' && T % a === 0) return { k, a, b, c: T / a + b };
  }
  return { k: 'add', a: 3, c: T + 3 };
}
export function eqText(e) {
  switch (e.k) {
    case 'add': return `x + ${e.a} = ${e.c}`;
    case 'sub': return `x − ${e.a} = ${e.c}`;
    case 'mul': return `${e.a}x = ${e.c}`;
    case 'lin': return `${e.a}x + ${e.b} = ${e.c}`;
    case 'linm': return `${e.a}x − ${e.b} = ${e.c}`;
    case 'par': return `${e.a}(x + ${e.b}) = ${e.c}`;
    case 'divx': return `x / ${e.a} + ${e.b} = ${e.c}`;
  }
}

const sameGate = (a, b) => gateLabel(a) === gateLabel(b);

export const baseRows = (topic, diff) => topic === 'pct' ? 3 : by(diff, [3, 4, 5]) - (['mul', 'div', 'eq', 'frac'].includes(topic) && diff !== 'easy' ? 1 : 0);
// opts.ramp: 0 — разминка (на ряд меньше), 1 — полный уровень
export function makeLevel(topic, diff, r = Math.random, opts = {}) {
  const rows = opts.ramp === 0 ? Math.max(2, baseRows(topic, diff) - 1) : baseRows(topic, diff);
  const cap = topic === 'eq' ? by(diff, [30, 60, 100]) : by(diff, [100, 400, 1500]);
  const mk = gateMaker(topic, diff);
  const okOn = (vals, g) => vals.every(v => { const y = applyGate(v, g); return Number.isInteger(y) && y >= 0 && y <= cap; });
  for (let tries = 0; tries < 5000; tries++) {
    const start = startFor(topic, diff, r);
    const lv = { topic, diff, start, rows: [] };
    let reach = [start];
    for (let i = 0; i < rows; i++) {
      const last = i === rows - 1;
      let pair = null;
      for (let k = 0; k < 300 && !pair; k++) {
        const a = mk(r, last), b = mk(r, last);
        if (!sameGate(a, b) && okOn(reach, a) && okOn(reach, b)) pair = [a, b];
      }
      if (!pair) break;
      lv.rows.push(pair);
      reach = reach.flatMap(v => pair.map(g => applyGate(v, g)));
    }
    if (lv.rows.length !== rows) continue;
    const paths = allPaths(lv);
    const sol = pick(paths, r);
    const target = sol.vals.at(-1);
    if (target === start) continue;
    const hits = paths.filter(p => p.vals.at(-1) === target).length;
    if (hits > paths.length / 4 && paths.length >= 8) continue;
    if (hits > 1 && paths.length < 8) continue;
    lv.target = target; lv.solution = sol.idx; lv.solVals = sol.vals;
    if (topic === 'eq') lv.eq = makeEquation(target, diff, r);
    return lv;
  }
  throw new Error('no level for ' + topic + ' ' + diff);
}
