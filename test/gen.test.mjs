// node test/gen.test.mjs — независимая проверка генератора
import { makeLevel, gateLabel, eqText } from '../gen.js';
const topics = ['add','sub','mul','div','mix','frac','pct','eq'], diffs = ['easy','medium','hard'];
// независимый вычислитель: применяет ворота по их ТЕКСТУ
function evalLabel(x, s) {
  let m;
  if ((m = s.match(/^\+(\d+)$/))) return x + +m[1];
  if ((m = s.match(/^−(\d+)$/))) return x - +m[1];
  if ((m = s.match(/^×(\d+)$/))) return x * +m[1];
  if ((m = s.match(/^÷(\d+)$/))) return x / +m[1];
  if ((m = s.match(/^(\d+)\/(\d+) от$/))) return x * +m[1] / +m[2];
  if ((m = s.match(/^([+−])(\d+)%$/))) return x + (m[1] === '+' ? 1 : -1) * x * +m[2] / 100;
  throw new Error('label? ' + s);
}
function solveEq(s) { // подставляем x=0..5000 и ищем единственный корень
  const f = s.replace(/−/g, '-').replace(/(\d)x/g, '$1*x').replace(/(\d)\(/g, '$1*(');
  const [l, r] = f.split('=');
  const roots = [];
  for (let x = 0; x <= 5000; x++) if (Math.abs(eval(l) - eval(r)) < 1e-9) roots.push(x);
  return roots;
}
let n = 0, fails = 0;
for (const t of topics) for (const d of diffs) {
  const t0 = Date.now(); let maxV = 0;
  for (let i = 0; i < 400; i++) {
    const lv = makeLevel(t, d, Math.random, { ramp: i % 2 }); n++;
    let x = lv.start;
    lv.solution.forEach((ci, ri) => { x = evalLabel(x, gateLabel(lv.rows[ri][ci], 'ru')); if (!Number.isInteger(x) || x < 0) { fails++; console.log('non-int', t, d, JSON.stringify(lv)); } });
    if (x !== lv.target) { fails++; console.log('target mismatch', t, d, x, lv.target); }
    // все пути — целые неотрицательные
    const walk = (v, ri) => { if (ri === lv.rows.length) return; for (const g of lv.rows[ri]) { const y = evalLabel(v, gateLabel(g, 'ru')); if (!Number.isInteger(y) || y < 0) { fails++; console.log('bad branch', t, d); } walk(y, ri + 1); } };
    walk(lv.start, 0);
    maxV = Math.max(maxV, lv.target);
    if (t === 'eq') { const roots = solveEq(eqText(lv.eq)); if (roots.length !== 1 || roots[0] !== lv.target) { fails++; console.log('eq', eqText(lv.eq), lv.target, roots); } }
  }
  const ex = makeLevel(t, d);
  console.log(t.padEnd(5), d.padEnd(6), `${Date.now() - t0}ms`, 'maxTarget', maxV, '| e.g. start', ex.start, ex.rows.map(r => r.map(g => gateLabel(g)).join(' / ')).join(' | '), '→', ex.target, ex.eq ? eqText(ex.eq) : '');
}
console.log(fails ? `FAIL ${fails}` : `OK ${n} levels`);
process.exit(fails ? 1 : 0);
