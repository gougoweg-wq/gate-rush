import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initUI, state, t, fmt, sfx, toast, textCanvas, onLang, shake, hitstop, stepFx, popText, qualityGuard, roundEnd } from './common.js';
import { makeLevel, applyGate, gateLabel, eqText } from './gen.js';

const GAME = 'gate-rush';
const ROUND = 5; // забегов в раунде
const STR = {
  ru: {
    target: 'Цель', now: 'Твоё число', where: 'x, где', route: 'Маршрут', run: 'Старт', runKey: 'пробел',
    exact: 'В цель!', almost: 'Получилось {a}, а нужно {b}', next: 'Следующий забег', finishRound: 'Итоги',
    heat: 'Забег {a} из {b}', pts: 'Очки', combo: 'Серия',
    plan: 'Старт <b>{s}</b> → цель <b>{g}</b>. Выбери ворота в каждом ряду.', planEq: 'Старт <b>{s}</b> → финиш там, где {e}',
    finish: 'ФИНИШ', xIs: 'x = {x}', way: 'Верный путь: {w}',
  },
  en: {
    target: 'Target', now: 'Your number', where: 'x, where', route: 'Route', run: 'Go', runKey: 'space',
    exact: 'Bullseye!', almost: 'You got {a}, the target is {b}', next: 'Next heat', finishRound: 'Results',
    heat: 'Heat {a} of {b}', pts: 'Score', combo: 'Streak',
    plan: 'Start <b>{s}</b> → target <b>{g}</b>. Pick a gate in every row.', planEq: 'Start <b>{s}</b> → finish where {e}',
    finish: 'FINISH', xIs: 'x = {x}', way: 'A working route: {w}',
  },
};
const FONT = '"Fira Cond","Arial Narrow",sans-serif';

// ---------------- three.js ----------------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xc9d6e2, 60, 170);
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 400);
const CAM = new THREE.Vector3(0, 4.2, 8.2);
camera.position.copy(CAM); camera.lookAt(0, 1.6, -10);
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

const sun = new THREE.DirectionalLight(0xfff0d8, 2.4);
sun.position.set(6, 12, 6); sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 40 });
scene.add(sun, new THREE.HemisphereLight(0xdbe8ff, 0x51633a, 0.9));
const quality = qualityGuard(renderer, () => {
  sun.castShadow = false;
  scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
});

// загрузка: небо, трава, робот, шрифты
let loaded = 0; const NEED = 4;
const done = () => { loaded++; };
const texL = new THREE.TextureLoader();
const L = 400;
texL.load('assets/sky.jpg', tx => {
  tx.mapping = THREE.EquirectangularReflectionMapping; tx.colorSpace = THREE.SRGBColorSpace;
  scene.background = tx; scene.environment = tx; scene.environmentIntensity = 0.6; done();
});
const grassMap = texL.load('assets/grass.jpg', done);
grassMap.wrapS = grassMap.wrapT = THREE.RepeatWrapping; grassMap.repeat.set(40, 80); grassMap.colorSpace = THREE.SRGBColorSpace; grassMap.anisotropy = 4;
Promise.all([document.fonts.load(`italic 900 40px ${FONT}`, 'ФИНИШ 0123+−×÷%'), document.fonts.load(`italic 900 40px ${FONT}`, 'FINISH')]).then(done, done);

// беговая дорожка: красный тартан, рисуем на канвасе (своя текстура, без фото)
function trackTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#b63b27'; g.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 9000; i++) { // зерно покрытия
    const v = Math.random();
    g.fillStyle = v < .5 ? 'rgba(80,18,10,.18)' : 'rgba(255,170,140,.10)';
    g.fillRect(Math.random() * 256, Math.random() * 512, 1.5, 1.5);
  }
  g.fillStyle = '#f3efe6';
  g.fillRect(0, 0, 6, 512); g.fillRect(250, 0, 6, 512); g.fillRect(125, 0, 6, 512);
  const tx = new THREE.CanvasTexture(c);
  tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(1, 50); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
  return tx;
}
const trackMap = trackTexture();
const track = new THREE.Mesh(new THREE.PlaneGeometry(7.4, L), new THREE.MeshStandardMaterial({ map: trackMap, roughness: 0.9 }));
track.rotation.x = -Math.PI / 2; track.position.set(0, 0.01, -L / 2 + 20); track.receiveShadow = true; scene.add(track);
const grass = new THREE.Mesh(new THREE.PlaneGeometry(200, L), new THREE.MeshStandardMaterial({ map: grassMap, roughness: 1, color: 0x9fc489 }));
grass.rotation.x = -Math.PI / 2; grass.position.set(0, 0, -L / 2 + 20); grass.receiveShadow = true; scene.add(grass);
// бровка
const curbMat = new THREE.MeshStandardMaterial({ color: 0xf3efe6, roughness: 0.7 });
for (const x of [-3.85, 3.85]) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, L), curbMat); c.position.set(x, 0.06, -L / 2 + 20); c.receiveShadow = true; scene.add(c); }

// трибуны со зрителями: сегменты едут навстречу и переставляются вперёд
const SEG = 36, NSEG = 6;
const tierMat = new THREE.MeshStandardMaterial({ color: 0xc9c5bb, roughness: 0.95 });
const railMat = new THREE.MeshStandardMaterial({ color: 0x1f4e9c, roughness: 0.6 });
const bodyGeo = new THREE.CylinderGeometry(0.16, 0.2, 0.5, 8);
const headGeo = new THREE.SphereGeometry(0.13, 10, 8);
const crowdMat = new THREE.MeshStandardMaterial({ roughness: 0.85 });
const SHIRTS = [0xc3402a, 0xf4c430, 0x1f4e9c, 0xf3efe6, 0x2f7d3c, 0x121614, 0xd77a2b, 0x7a4fa0];
const SKIN = [0xf1c7a4, 0xd9a07a, 0xa86f4c, 0x6e452c, 0xf6d8bd];
const segments = [];
{
  const dmy = new THREE.Object3D(), col = new THREE.Color();
  for (const side of [-1, 1]) for (let s = 0; s < NSEG; s++) {
    const seg = new THREE.Group();
    const TI = 4, PER = 30, n = TI * PER;
    for (let k = 0; k < TI; k++) {
      const h = 0.35 + k * 0.5;
      const tier = new THREE.Mesh(new THREE.BoxGeometry(1.1, h, SEG - 0.4), tierMat);
      tier.position.set(side * (6.6 + k * 1.1), h / 2, 0); tier.receiveShadow = true; seg.add(tier);
    }
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.9, SEG - 0.4), railMat);
    rail.position.set(side * 6.0, 0.45, 0); seg.add(rail);
    const bodies = new THREE.InstancedMesh(bodyGeo, crowdMat, n), heads = new THREE.InstancedMesh(headGeo, crowdMat, n);
    let i = 0;
    for (let k = 0; k < TI; k++) for (let j = 0; j < PER; j++) {
      if (Math.random() < 0.12) { dmy.position.set(0, -20, 0); dmy.updateMatrix(); bodies.setMatrixAt(i, dmy.matrix); heads.setMatrixAt(i, dmy.matrix); bodies.setColorAt(i, col.setHex(0)); heads.setColorAt(i, col.setHex(0)); i++; continue; }
      const x = side * (6.6 + k * 1.1) + (Math.random() - .5) * .3, y = 0.35 + k * 0.5, z = -SEG / 2 + 0.7 + j * 1.15 + Math.random() * .3, sc = 0.85 + Math.random() * .3;
      dmy.position.set(x, y + 0.25 * sc, z); dmy.scale.setScalar(sc); dmy.updateMatrix(); bodies.setMatrixAt(i, dmy.matrix);
      dmy.position.set(x, y + 0.62 * sc, z); dmy.updateMatrix(); heads.setMatrixAt(i, dmy.matrix);
      bodies.setColorAt(i, col.setHex(SHIRTS[(Math.random() * SHIRTS.length) | 0])); heads.setColorAt(i, col.setHex(SKIN[(Math.random() * SKIN.length) | 0])); i++;
    }
    const crowd = new THREE.Group(); crowd.add(bodies, heads); seg.add(crowd);
    seg.position.z = -s * SEG + 10;
    seg.userData = { crowd, side, ph: Math.random() * 6 };
    scene.add(seg); segments.push(seg);
  }
}
let cheer = 0;

// бегун — робот (RobotExpressive, Tomás Laulhé, CC0)
let runner = null, mixer = null, acts = {}, curAct = null;
const runnerBox = new THREE.Group(); scene.add(runnerBox);
const gltf = new GLTFLoader();
gltf.load('assets/robot.glb', g => {
  runner = g.scene;
  const box = new THREE.Box3().setFromObject(runner), h = box.max.y - box.min.y;
  runner.scale.setScalar(1.75 / h); runner.rotation.y = Math.PI;
  runner.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
  runnerBox.add(runner);
  mixer = new THREE.AnimationMixer(runner);
  for (const c of g.animations) acts[c.name] = mixer.clipAction(c);
  for (const k of ['Jump', 'ThumbsUp', 'No', 'Wave', 'Yes']) if (acts[k]) { acts[k].setLoop(THREE.LoopOnce, 1); acts[k].clampWhenFinished = true; }
  mixer.addEventListener('finished', () => play(phase === 'run' ? 'Running' : phase === 'done' && lastHit ? 'Dance' : 'Idle', 0.25));
  play('Idle');
  done();
});
function play(name, fade = 0.2) {
  const a = acts[name]; if (!a || a === curAct) return;
  a.reset().fadeIn(fade).play();
  if (curAct) curAct.fadeOut(fade);
  curAct = a;
}
// табличка с числом над головой
const signCanvas = document.createElement('canvas'); signCanvas.width = 512; signCanvas.height = 256;
const signTex = new THREE.CanvasTexture(signCanvas); signTex.colorSpace = THREE.SRGBColorSpace;
const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: signTex, depthTest: false }));
sign.scale.set(2.2, 1.1, 1); sign.position.y = 2.65; sign.renderOrder = 10; runnerBox.add(sign);
function drawSign(n) {
  const c = textCanvas(String(n), { w: 512, h: 256, bg: '#121614', fg: '#f4c430', border: '#f5f2ea', size: 170, stroke: null, radius: 6, font: FONT, italic: true });
  const sg = signCanvas.getContext('2d'); sg.clearRect(0, 0, 512, 256); sg.drawImage(c, 0, 0);
  signTex.needsUpdate = true;
}

// ---------------- ворота ----------------
const COL = { '+': '#2f7d3c', '-': '#c3402a', '*': '#1f4e9c', '/': '#6b3fa0', of: '#0f6f6b', pct: '#a62d63' };
const LANES = [-1.8, 1.8];
const postMat = new THREE.MeshStandardMaterial({ color: 0xf3efe6, roughness: 0.5 });
const postGeo = new THREE.BoxGeometry(0.18, 3.6, 0.18);
const fieldGeo = new THREE.PlaneGeometry(3.2, 2.7);
const bannerGeo = new THREE.PlaneGeometry(3.4, 1.25);
function makeGate(g) {
  const grp = new THREE.Group();
  for (const x of [-1.68, 1.68]) { const p = new THREE.Mesh(postGeo, postMat); p.position.set(x, 1.8, 0); p.castShadow = true; grp.add(p); }
  const field = new THREE.Mesh(fieldGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(COL[g.op]), transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
  field.position.y = 1.4; grp.add(field);
  const banner = new THREE.Mesh(bannerGeo, new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false }));
  banner.position.y = 3.5; grp.add(banner);
  grp.userData = { g, field, banner, flash: 0, fo: 0.22 };
  paintGate(grp);
  return grp;
}
function paintGate(grp) {
  const { g, banner } = grp.userData;
  const c = textCanvas(gateLabel(g, state.lang), { w: 512, h: 188, bg: COL[g.op], fg: '#fff', size: 132, stroke: null, border: '#f5f2ea', radius: 4, font: FONT, italic: true });
  banner.material.map?.dispose();
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
  banner.material.map = tx; banner.material.needsUpdate = true;
}
// финишная арка
const finish = new THREE.Group(); scene.add(finish); finish.visible = false;
for (const x of [-3.8, 3.8]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.8, 0.3), postMat); p.position.set(x, 2.4, 0); finish.add(p); }
const finBanner = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 1.4), new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false }));
finBanner.position.y = 4.5; finish.add(finBanner);
const checker = document.createElement('canvas'); checker.width = 64; checker.height = 8;
{ const g = checker.getContext('2d'); for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#121614' : '#f5f2ea'; g.fillRect(i * 4, j * 4, 4, 4); } }
const chk = new THREE.CanvasTexture(checker); chk.magFilter = THREE.NearestFilter; chk.colorSpace = THREE.SRGBColorSpace;
const finLine = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 0.9), new THREE.MeshBasicMaterial({ map: chk }));
finLine.rotation.x = -Math.PI / 2; finLine.position.y = 0.03; finish.add(finLine);
function paintFinish() {
  if (!lv) return;
  const goal = lv.eq ? 'x' : lv.target;
  const c = textCanvas(`${t('finish')} · ${goal}`, { w: 1024, h: 188, bg: '#f4c430', fg: '#121614', stroke: null, size: 130, radius: 4, font: FONT, italic: true });
  finBanner.material.map?.dispose();
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; finBanner.material.map = tx; finBanner.material.needsUpdate = true;
}

// конфетти (без аллокаций в кадре)
const CONF = 160;
const confMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.14, 0.22), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), CONF);
confMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); confMesh.frustumCulled = false; scene.add(confMesh);
const confP = Array.from({ length: CONF }, () => ({ p: new THREE.Vector3(0, -50, 0), v: new THREE.Vector3(), r: new THREE.Euler(), life: 0 }));
const palette = ['#f4c430', '#c3402a', '#f5f2ea', '#1f4e9c', '#2f7d3c'];
confP.forEach((c, i) => confMesh.setColorAt(i, new THREE.Color(palette[i % palette.length])));
function burst(x, y, z, n = CONF) {
  for (let i = 0; i < n; i++) {
    const c = confP[i];
    c.p.set(x, y, z); c.v.set((Math.random() - .5) * 9, 4 + Math.random() * 7, (Math.random() - .5) * 6);
    c.r.set(Math.random() * 6, Math.random() * 6, 0); c.life = 3;
  }
}
const dummy = new THREE.Object3D();
let confLive = false;
function updConf(dt) {
  if (!confLive) return;
  let any = false;
  for (let i = 0; i < CONF; i++) {
    const c = confP[i];
    if (c.life > 0) { any = true; c.life -= dt; c.v.y -= 9 * dt; c.v.x *= 0.99; c.p.addScaledVector(c.v, dt); c.r.x += dt * 5; c.r.y += dt * 3; dummy.position.copy(c.p); }
    else dummy.position.set(0, -50, 0);
    dummy.rotation.copy(c.r); dummy.updateMatrix(); confMesh.setMatrixAt(i, dummy.matrix);
  }
  confMesh.instanceMatrix.needsUpdate = true;
  confLive = any;
}

// ---------------- игра ----------------
const SPACING = 30, FIRST = 26;
let lv = null, gates = [], cur = 0, rowIdx = 0, took = [], vals = [], phase = 'idle', lane = 0, laneX = LANES[0];
let coast = 0, speed = 8, heat = 0, hits = 0, score = 0, combo = 0, lastHit = false, bump = 0;
const hud = { root: q('#hud'), board: q('#board'), route: q('#route'), score: q('#score'), ready: q('#ready') };
function q(s) { return document.querySelector(s); }

function clearGates() { for (const row of gates) for (const g of row) { scene.remove(g); g.userData.banner.material.map?.dispose(); g.userData.banner.material.dispose(); g.userData.field.material.dispose(); } gates = []; }

function startRun(level) {
  lv = level; clearGates();
  lv.rows.forEach((row, i) => {
    gates.push(row.map((g, k) => { const m = makeGate(g); m.position.set(LANES[k], 0, -(FIRST + i * SPACING)); scene.add(m); return m; }));
  });
  finish.visible = true; finish.position.z = -(FIRST + lv.rows.length * SPACING + 8); paintFinish(); coast = 0;
  cur = lv.start; rowIdx = 0; took = []; vals = [lv.start]; phase = 'plan';
  speed = { easy: 7.5, medium: 8.5, hard: 9.5 }[lv.diff];
  heat++;
  drawSign(cur); renderHUD(); play('Idle');
}
function go() {
  if (phase !== 'plan' || state.paused) return;
  phase = 'run'; sfx('whoosh');
  play('Running', 0.3);
  renderHUD();
}
function setLane(k) { if (phase === 'done' || phase === 'idle' || state.paused) return; if (lane !== k) { lane = k; sfx('click'); renderHUD(); } }

function renderHUD() {
  if (!lv) return;
  const goal = lv.eq
    ? `<div class="cell goal"><div class="lbl">${t('target')}: ${t('where')}</div><div class="eq">${eqText(lv.eq)}</div></div>`
    : `<div class="cell goal"><div class="lbl">${t('target')}</div><div class="big">${lv.target}</div></div>`;
  hud.board.innerHTML = goal + `<div class="cell now"><div class="lbl">${t('now')}</div><div class="big">${cur}</div></div>` +
    (combo > 1 ? `<div class="cell combo"><div class="lbl">${t('combo')}</div><div class="big">×${combo}</div></div>` : '');
  hud.score.innerHTML = `${fmt(t('heat'), { a: heat, b: ROUND })} · ${t('pts')} <b>${score}</b>`;
  const showSol = phase === 'done' && !lastHit;
  hud.route.innerHTML = `<h4>${t('route')}</h4>` + lv.rows.map((row, i) => {
    const cells = row.map((g, k) => {
      let cls = 'g';
      if (i < rowIdx) cls += took[i] === k ? ' took' : ' done';
      else if (i === rowIdx && phase !== 'done' && k === lane) cls += ' sel';
      if (showSol && lv.solution[i] === k) cls += ' sol';
      return `<div class="${cls}">${gateLabel(g, state.lang)}</div>`;
    }).join('');
    return `<div class="rr"><span class="n">${i + 1}</span>${cells}<span class="v">${i < rowIdx ? '= ' + vals[i + 1] : ''}</span></div>`;
  }).join('') + (showSol ? `<div id="explain">${fmt(t('way'), { w: solutionChain() })}</div>` : '');
  if (phase === 'plan') {
    const plan = lv.eq ? fmt(t('planEq'), { s: lv.start, e: eqText(lv.eq) }) : fmt(t('plan'), { s: lv.start, g: lv.target });
    hud.ready.innerHTML = `<div class="msg">${plan}</div><button class="m-go" id="bGo" type="button"><span class="lbl">${t('run')}</span></button>`;
    q('#bGo').onclick = go;
  } else if (phase === 'done') {
    const msg = lastHit ? `<b>${t('exact')}</b>` + (lv.eq ? ' ' + fmt(t('xIs'), { x: lv.target }) : '') : fmt(t('almost'), { a: cur, b: lv.target });
    const last = heat >= ROUND;
    hud.ready.innerHTML = `<div class="msg">${msg}</div><button class="m-go" id="bNext" type="button"><span class="lbl">${last ? t('finishRound') : t('next')}</span></button>`;
    q('#bNext').onclick = nextRun;
  } else hud.ready.innerHTML = '';
}
function solutionChain() {
  let x = lv.start, s = String(x);
  lv.solution.forEach((k, i) => { const g = lv.rows[i][k]; x = applyGate(x, g); s += ` → ${gateLabel(g, state.lang)} = ${x}`; });
  return s;
}
function nextRun() {
  if (phase !== 'done') return;
  sfx('click');
  if (heat >= ROUND) {
    const stars = hits === ROUND ? 3 : hits >= ROUND - 2 ? 2 : hits > 0 ? 1 : 0;
    phase = 'idle'; hud.ready.innerHTML = '';
    roundEnd({ correct: hits, total: ROUND, score, stars, lines: [] });
    return;
  }
  startRun(makeLevel(state.topic, state.diff, Math.random, { ramp: heat < 2 ? 0 : 1 }));
}

const sv = new THREE.Vector3();
function screenOf(obj) { obj.getWorldPosition(sv); sv.project(camera); return [(sv.x + 1) / 2 * innerWidth, (1 - sv.y) / 2 * innerHeight]; }
function passRow() {
  const k = laneX < 0 ? 0 : 1;
  const g = lv.rows[rowIdx][k];
  cur = applyGate(cur, g); took[rowIdx] = k; vals.push(cur);
  const m = gates[rowIdx][k]; m.userData.fo = 0.7; m.userData.field.material.opacity = 0.7; m.userData.flash = 1;
  rowIdx++; bump = 1; drawSign(cur); score += 10;
  sfx('pop', 1 + rowIdx * 0.12); hitstop(60); shake(0.35);
  const [x, y] = screenOf(sign);
  popText(x, y - 40, `${gateLabel(g, state.lang)} → ${cur}`);
  if (acts.Jump && rowIdx < lv.rows.length) { play('Jump', 0.1); }
  renderHUD();
}
function finishRun() {
  phase = 'done'; coast = 1;
  lastHit = cur === lv.target;
  if (lastHit) {
    hits++; combo++; const pts = 100 * combo; score += pts;
    sfx('win'); burst(0, 2.5, -3); confLive = true; cheer = 2.5; hitstop(120); shake(0.5);
    toast(t('exact'), 1400);
    const [x, y] = screenOf(sign); popText(x, y - 70, '+' + pts, 'big');
    play('Dance', 0.3);
  } else {
    combo = 0; sfx('bad'); shake(0.6);
    play('No', 0.2);
  }
  renderHUD();
}

addEventListener('keydown', e => {
  if (!state.inGame || state.paused) return;
  const k = e.key.toLowerCase();
  if (k === 'arrowleft' || k === 'a' || k === 'ф') setLane(0);
  if (k === 'arrowright' || k === 'd' || k === 'в') setLane(1);
  if (k === ' ' || k === 'enter') {
    if (e.target && e.target.tagName === 'BUTTON') return;
    e.preventDefault(); if (phase === 'plan') go(); else if (phase === 'done') nextRun();
  }
});
renderer.domElement.addEventListener('pointerdown', e => { if (state.inGame) setLane(e.clientX < innerWidth / 2 ? 0 : 1); });

onLang(() => { for (const row of gates) for (const g of row) paintGate(g); paintFinish(); renderHUD(); });

initUI({
  id: GAME,
  str: STR,
  kicker: { ru: 'Спартакиада · математика', en: 'Sports day · maths' },
  title: { ru: 'Числовой забег', en: 'Number Rush' },
  sub: { ru: 'Робот бежит через ворота, и каждые ворота меняют его число. Выбери дорожки так, чтобы на финише вышла цель.', en: 'The robot runs through gates and every gate changes its number. Pick lanes so it crosses the line on the target.' },
  how: {
    ru: ['← → или A / D — сменить дорожку (или нажми на левую / правую половину экрана)', 'Справа маршрут: спланируй путь, пока робот стоит на старте', 'Пробел — старт. Дорожку можно менять и на бегу', 'Пять забегов в раунде. Промах — покажем верный путь. Пауза — P или Esc'],
    en: ['← → or A / D — change lane (or tap the left / right half of the screen)', 'The route is on the right: plan while the robot waits at the start', 'Space — go. You can still switch lanes while running', 'Five heats per round. Miss — we show a working route. Pause — P or Esc'],
  },
  resultTitle: { ru: ['Ещё тренировка', 'Есть результат', 'Отличный забег', 'Чемпион'], en: ['Keep training', 'On the board', 'Great running', 'Champion'] },
  ready: () => loaded >= NEED,
  progress: () => loaded / NEED,
  onStart: () => { heat = 0; hits = 0; score = 0; combo = 0; hud.root.hidden = false; lane = 0; laneX = LANES[0]; startRun(makeLevel(state.topic, state.diff, Math.random, { ramp: heat < 2 ? 0 : 1 })); },
  onMenu: () => { hud.root.hidden = true; clearGates(); finish.visible = false; phase = 'idle'; play('Wave'); },
});

// ---------------- цикл ----------------
const clock = new THREE.Clock();
let time = 0;
function tick() {
  requestAnimationFrame(tick);
  const raw = Math.min(clock.getDelta(), 0.1) * (window.__ts || 1);
  quality(raw);
  const live = state.inGame && !state.paused;
  const dt = live ? stepFx(raw, camera, CAM) : 0;
  time += raw;
  if (live) {
    laneX += (LANES[lane] - laneX) * Math.min(1, dt * 8);
    runnerBox.position.x = laneX;
    if (runner) runner.rotation.y = Math.PI + (LANES[lane] - laneX) * 0.25;
    if (phase === 'run' || coast > 0) {
      if (phase !== 'run') coast = Math.max(0, coast - dt);
      const dz = speed * dt * (phase === 'run' ? 1 : coast);
      for (const row of gates) for (const g of row) g.position.z += dz;
      finish.position.z += dz;
      for (const s of segments) { s.position.z += dz; if (s.position.z > SEG + 10) s.position.z -= SEG * NSEG; }
      trackMap.offset.y += dz * 50 / L;
      grassMap.offset.y += dz * 80 / L;
      if (phase === 'run' && rowIdx < gates.length && gates[rowIdx][0].position.z >= 0) passRow();
      if (phase === 'run' && rowIdx === gates.length && finish.position.z >= 0) finishRun();
    }
    // пройденные ворота плавно гаснут, чтобы камера не влетала в табло
    for (const row of gates) for (const g of row) {
      const z = g.position.z; if (z < 1.5) continue;
      const f = Math.max(0, Math.min(1, (4.5 - z) / 3)); const u = g.userData;
      u.banner.material.opacity = f; u.field.material.opacity = u.fo * f; g.visible = f > 0;
    }
    for (const row of gates) for (const g of row) if (g.userData.flash > 0) { g.userData.flash = Math.max(0, g.userData.flash - dt * 2); g.scale.setScalar(1 + g.userData.flash * 0.12); }
    bump = Math.max(0, bump - dt * 3);
    sign.scale.set(2.2 * (1 + bump * 0.35), 1.1 * (1 + bump * 0.12), 1);
    updConf(dt);
  }
  if (mixer) mixer.update(live || !state.inGame ? raw : 0);
  // зрители: подпрыгивают при попадании, в остальное время слегка качаются
  cheer = Math.max(0, cheer - raw * 0.8);
  for (const s of segments) s.userData.crowd.position.y = Math.max(0, Math.sin(time * 9 + s.userData.ph + s.position.z * 0.2)) * 0.35 * Math.min(1, cheer) + Math.sin(time * 1.5 + s.userData.ph) * 0.02;
  renderer.render(scene, camera);
}
tick();
// для автотестов
window.__game = { get phase() { return phase; }, get lv() { return lv; }, get cur() { return cur; }, setLane, go, nextRun, get hits() { return hits; }, get heat() { return heat; }, get rowIdx() { return rowIdx; } };
