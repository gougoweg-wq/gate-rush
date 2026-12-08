import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { initUI, state, t, sfx, textCanvas, onLang, menuReady } from './common.js';
import { makeLevel, applyGate, gateLabel, eqText } from './gen.js';

const STR = {
  ru: {
    target: 'Цель', now: 'Твоё число', where: 'x, где', route: 'Маршрут', run: '▶ Бежать (пробел)',
    exact: '🎯 Точно в цель!', almost: 'Почти! Получилось {a}, а цель {b}', again: '↺ Ещё раз этот', next: 'Следующий забег ▶',
    score: 'В цель: {a} из {b}', solShown: 'Зелёным подсвечен один верный путь', plan: 'Старт {s} → цель {g}. Спланируй путь!',
    finish: 'ФИНИШ', xIs: 'x = {x}',
  },
  en: {
    target: 'Target', now: 'Your number', where: 'x, where', route: 'Route', run: '▶ Run (space)',
    exact: '🎯 Bullseye!', almost: 'Close! You got {a}, the target is {b}', again: '↺ Retry this one', next: 'Next run ▶',
    score: 'On target: {a} of {b}', solShown: 'One correct route is shown in green', plan: 'Start {s} → target {g}. Plan your route!',
    finish: 'FINISH', xIs: 'x = {x}',
  },
};
const fmt = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]);

// ---------------- three.js ----------------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xcfdcec, 70, 190);
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 400);
camera.position.set(0, 4.6, 8.5);
camera.lookAt(0, 1.4, -10);
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

const sun = new THREE.DirectionalLight(0xfff2dd, 2.2);
sun.position.set(6, 12, 6); sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 40 });
scene.add(sun, new THREE.HemisphereLight(0xcfe4ff, 0x4a5a2a, 0.5));

let loaded = 0; const NEED = 6;
const done = () => { if (++loaded === NEED) menuReady(); };
const texL = new THREE.TextureLoader();
const L = 400;
function tex(url, rep, srgb = true) {
  const tx = texL.load(url, done);
  tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(...rep);
  if (srgb) tx.colorSpace = THREE.SRGBColorSpace;
  tx.anisotropy = 4;
  return tx;
}
new RGBELoader().load('assets/kloofendal_48d_partly_cloudy_puresky.hdr', hdr => {
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = hdr; scene.background = hdr; scene.backgroundIntensity = 1; scene.environmentIntensity = 0.8;
  done();
});
const roadMap = tex('assets/asphalt_02_Diffuse.jpg', [2, 100]);
const roadNor = tex('assets/asphalt_02_nor_gl.jpg', [2, 100], false);
const road = new THREE.Mesh(new THREE.PlaneGeometry(7.4, L), new THREE.MeshStandardMaterial({ map: roadMap, normalMap: roadNor, roughness: 0.95 }));
road.rotation.x = -Math.PI / 2; road.position.set(0, 0.01, -L / 2 + 20); road.receiveShadow = true; scene.add(road);
const grassMap = tex('assets/aerial_grass_rock_Diffuse.jpg', [30, 60]);
const grass = new THREE.Mesh(new THREE.PlaneGeometry(200, L), new THREE.MeshStandardMaterial({ map: grassMap, roughness: 1 }));
grass.rotation.x = -Math.PI / 2; grass.position.set(0, 0, -L / 2 + 20); scene.add(grass);
// белые полосы разметки
const lineMat = new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.6 });
const dashes = [];
for (let i = 0; i < 40; i++) {
  const d = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 2.2), lineMat);
  d.rotation.x = -Math.PI / 2; d.position.set(0, 0.02, -i * 5); scene.add(d); dashes.push(d);
}
for (const x of [-3.55, 3.55]) {
  const e = new THREE.Mesh(new THREE.PlaneGeometry(0.15, L), lineMat);
  e.rotation.x = -Math.PI / 2; e.position.set(x, 0.02, -L / 2 + 20); scene.add(e);
}

// декорации по краям (Poly Haven CC0)
const props = [];
const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
function propLoad(url, scale, xs, step) {
  gltf.load(url, g => {
    g.scene.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
    for (let i = 0; i < 9; i++) for (const x of xs) {
      const m = g.scene.clone(); m.scale.setScalar(scale);
      m.position.set(x + (Math.random() - .5) * 0.6, 0, -i * step - Math.random() * 6);
      m.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2;
      scene.add(m); props.push(m);
    }
    done();
  });
}
propLoad('assets/concrete_road_barrier.glb', 1, [-4.4, 4.4], 22);
propLoad('assets/barrel_03.glb', 1, [-6.2, 6.5], 22);

// бегун
let runner = null, mixer = null, acts = {};
const runnerBox = new THREE.Group(); scene.add(runnerBox);
gltf.load('assets/Soldier.glb', g => {
  runner = g.scene; runner.scale.setScalar(1.05);
  runner.traverse(o => { if (o.isMesh) o.castShadow = true; });
  runnerBox.add(runner);
  mixer = new THREE.AnimationMixer(runner);
  for (const c of g.animations) acts[c.name] = mixer.clipAction(c);
  acts.Idle.play();
  done();
});
// табличка с числом над головой
const signCanvas = document.createElement('canvas'); signCanvas.width = 512; signCanvas.height = 256;
const signTex = new THREE.CanvasTexture(signCanvas); signTex.colorSpace = THREE.SRGBColorSpace;
const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: signTex, depthTest: false }));
sign.scale.set(2.2, 1.1, 1); sign.position.y = 2.75; sign.renderOrder = 10; runnerBox.add(sign);
function drawSign(n) {
  const c = textCanvas(String(n), { w: 512, h: 256, bg: '#0d1626ee', fg: '#9fe6ff', border: '#5ad1ff', size: 150 });
  const sg = signCanvas.getContext('2d'); sg.clearRect(0, 0, 512, 256); sg.drawImage(c, 0, 0);
  signTex.needsUpdate = true;
}

// ---------------- ворота ----------------
const COL = { '+': '#2fbf71', '-': '#ff8a3d', '*': '#3d8bff', '/': '#a067ff', of: '#16b8b0', pct: '#ff4fa0' };
const LANES = [-1.8, 1.8];
const postMat = new THREE.MeshStandardMaterial({ color: 0xdfe5ee, metalness: 0.85, roughness: 0.3 });
const postGeo = new THREE.CylinderGeometry(0.09, 0.09, 3.6, 12);
const fieldGeo = new THREE.PlaneGeometry(3.3, 2.9);
const bannerGeo = new THREE.PlaneGeometry(3.3, 1.25);
function makeGate(g) {
  const grp = new THREE.Group();
  for (const x of [-1.68, 1.68]) { const p = new THREE.Mesh(postGeo, postMat); p.position.set(x, 1.8, 0); p.castShadow = true; grp.add(p); }
  const col = new THREE.Color(COL[g.op]);
  const field = new THREE.Mesh(fieldGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }));
  field.position.y = 1.45; grp.add(field);
  const bm = new THREE.MeshBasicMaterial({ transparent: true });
  const banner = new THREE.Mesh(bannerGeo, bm); banner.position.y = 3.55; grp.add(banner);
  grp.userData = { g, field, banner };
  paintGate(grp);
  return grp;
}
function paintGate(grp) {
  const { g, banner } = grp.userData;
  const c = textCanvas(gateLabel(g, state.lang), { w: 512, h: 196, bg: COL[g.op], fg: '#fff', size: 120, stroke: '#0006', border: '#ffffffaa' });
  banner.material.map?.dispose();
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
  banner.material.map = tx; banner.material.needsUpdate = true;
}
// финишная арка
const finish = new THREE.Group(); scene.add(finish); finish.visible = false;
for (const x of [-3.7, 3.7]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 4.6, 12), postMat); p.position.set(x, 2.3, 0); finish.add(p); }
const finBanner = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 1.4), new THREE.MeshBasicMaterial({ transparent: true }));
finBanner.position.y = 4.4; finish.add(finBanner);
const checker = document.createElement('canvas'); checker.width = 64; checker.height = 8;
{ const g = checker.getContext('2d'); for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#111' : '#fff'; g.fillRect(i * 4, j * 4, 4, 4); } }
const chk = new THREE.CanvasTexture(checker); chk.magFilter = THREE.NearestFilter; chk.colorSpace = THREE.SRGBColorSpace;
const finLine = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 0.9), new THREE.MeshBasicMaterial({ map: chk }));
finLine.rotation.x = -Math.PI / 2; finLine.position.y = 0.03; finish.add(finLine);
function paintFinish() {
  if (!lv) return;
  const goal = lv.eq ? '?' : lv.target;
  const c = textCanvas(`${t('finish')} · ${goal}`, { w: 1024, h: 192, bg: '#ffc531', fg: '#1b1406', stroke: null, size: 110 });
  finBanner.material.map?.dispose();
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; finBanner.material.map = tx; finBanner.material.needsUpdate = true;
}

// конфетти
const CONF = 160;
const confMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.12, 0.2), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), CONF);
confMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); confMesh.frustumCulled = false; scene.add(confMesh);
const confP = Array.from({ length: CONF }, () => ({ p: new THREE.Vector3(0, -50, 0), v: new THREE.Vector3(), r: new THREE.Euler(), life: 0 }));
const palette = ['#ffc531', '#ff4fa0', '#5ad1ff', '#7dff8a', '#ffffff', '#ff8a3d'];
confP.forEach((c, i) => confMesh.setColorAt(i, new THREE.Color(palette[i % palette.length])));
function burst(at) {
  for (const c of confP) {
    c.p.copy(at); c.v.set((Math.random() - .5) * 8, 5 + Math.random() * 6, (Math.random() - .5) * 6);
    c.r.set(Math.random() * 6, Math.random() * 6, 0); c.life = 3;
  }
}
const dummy = new THREE.Object3D();
function updConf(dt) {
  confP.forEach((c, i) => {
    if (c.life > 0) { c.life -= dt; c.v.y -= 9 * dt; c.p.addScaledVector(c.v, dt); c.r.x += dt * 5; c.r.y += dt * 3; }
    dummy.position.copy(c.life > 0 ? c.p : new THREE.Vector3(0, -50, 0)); dummy.rotation.copy(c.r); dummy.updateMatrix();
    confMesh.setMatrixAt(i, dummy.matrix);
  });
  confMesh.instanceMatrix.needsUpdate = true;
}

// ---------------- игра ----------------
const SPACING = 46, FIRST = 34;
let lv = null, gates = [], cur = 0, rowIdx = 0, took = [], vals = [], phase = 'idle', lane = 0, laneX = LANES[0];
let speed = 7, runs = 0, hits = 0, bump = 0;
const hud = { root: q('#hud'), goal: q('#goal'), now: q('#now'), route: q('#route'), score: q('#score'), ready: q('#ready') };
function q(s) { return document.querySelector(s); }

function clearGates() { for (const row of gates) for (const g of row) { scene.remove(g); g.userData.banner.material.map?.dispose(); } gates = []; }

function startRun(level) {
  lv = level; clearGates();
  lv.rows.forEach((row, i) => {
    gates.push(row.map((g, k) => { const m = makeGate(g); m.position.set(LANES[k], 0, -(FIRST + i * SPACING)); scene.add(m); return m; }));
  });
  finish.visible = true; finish.position.z = -(FIRST + lv.rows.length * SPACING + 10); paintFinish();
  for (const c of confP) c.life = 0;
  cur = lv.start; rowIdx = 0; took = []; vals = [lv.start]; phase = 'plan';
  speed = { easy: 6.5, medium: 7.5, hard: 8.5 }[lv.diff];
  drawSign(cur); renderHUD();
  if (acts.Run) { acts.Run.stop(); acts.Idle.reset().play(); }
}
function go() {
  if (phase !== 'plan' || state.paused) return;
  phase = 'run'; sfx('whoosh');
  if (acts.Run) { acts.Idle.fadeOut(0.3); acts.Run.reset().fadeIn(0.3).play(); }
  renderHUD();
}
function setLane(k) { if (phase === 'done' || state.paused) return; if (lane !== k) { lane = k; sfx('click'); renderHUD(); } }

function renderHUD() {
  if (!lv) return;
  hud.goal.innerHTML = lv.eq
    ? `<div class="lbl">${t('target')}</div><div class="eq">${t('where')} ${eqText(lv.eq)}</div>`
    : `<div class="lbl">${t('target')}</div><div class="big">${lv.target}</div>`;
  hud.now.innerHTML = `<div class="lbl" style="color:#5ad1ff;font-weight:800;font-size:14px;text-transform:uppercase">${t('now')}</div><div class="big">${cur}</div>`;
  hud.score.textContent = fmt(t('score'), { a: hits, b: runs }) + ` · ${t(state.topic)} · ${t(state.diff)}`;
  hud.route.innerHTML = `<h4>${t('route')}</h4>` + lv.rows.map((row, i) => {
    const cells = row.map((g, k) => {
      let cls = 'g';
      if (i < rowIdx) cls += took[i] === k ? ' took' : ' done';
      else if (i === rowIdx && phase !== 'done' && k === lane) cls += ' sel';
      if (phase === 'done' && !lastHit && lv.solution[i] === k) cls += ' sol';
      return `<div class="${cls}">${gateLabel(g, state.lang)}</div>`;
    }).join('');
    return `<div class="rr"><span class="n">${i + 1}</span>${cells}<span class="v">${i < rowIdx ? '= ' + vals[i + 1] : ''}</span></div>`;
  }).join('');
  if (phase === 'plan') {
    hud.ready.innerHTML = `<div class="msg">${fmt(t('plan'), { s: lv.start, g: lv.eq ? 'x' : lv.target })}</div><button class="btn main" id="bGo">${t('run')}</button>`;
    q('#bGo').onclick = go;
  } else if (phase === 'done') {
    const msg = lastHit ? t('exact') + (lv.eq ? ' ' + fmt(t('xIs'), { x: lv.target }) : '') : fmt(t('almost'), { a: cur, b: lv.target }) + '<br><small>' + t('solShown') + '</small>';
    hud.ready.innerHTML = `<div class="msg">${msg}</div><button class="opt" id="bAgain">${t('again')}</button><button class="btn main" id="bNext">${t('next')}</button>`;
    q('#bAgain').onclick = () => { sfx('click'); startRun(lv); };
    q('#bNext').onclick = () => { sfx('click'); startRun(makeLevel(state.topic, state.diff)); };
  } else hud.ready.innerHTML = '';
}

let lastHit = false;
function passRow() {
  const k = laneX < 0 ? 0 : 1;
  const g = lv.rows[rowIdx][k];
  cur = applyGate(cur, g); took[rowIdx] = k; vals.push(cur);
  const m = gates[rowIdx][k]; m.userData.field.material.opacity = 0.75;
  rowIdx++; bump = 1; drawSign(cur); sfx('pop'); renderHUD();
}
function finishRun() {
  phase = 'done'; runs++;
  lastHit = cur === lv.target;
  if (lastHit) { hits++; sfx('win'); burst(new THREE.Vector3(0, 2, -2)); }
  else { sfx('bad'); }
  if (acts.Run) { acts.Run.fadeOut(0.4); acts.Idle.reset().fadeIn(0.4).play(); }
  renderHUD();
}

addEventListener('keydown', e => {
  if (!state.inGame) return;
  const k = e.key.toLowerCase();
  if (k === 'arrowleft' || k === 'a' || k === 'ф') setLane(0);
  if (k === 'arrowright' || k === 'd' || k === 'в') setLane(1);
  if (k === ' ' || k === 'enter') { e.preventDefault(); if (phase === 'plan') go(); }
});
renderer.domElement.addEventListener('pointerdown', e => { if (state.inGame) setLane(e.clientX < innerWidth / 2 ? 0 : 1); });

onLang(() => { for (const row of gates) for (const g of row) paintGate(g); paintFinish(); renderHUD(); });

initUI({
  str: STR,
  title: { ru: 'Числовой забег', en: 'Number Rush' },
  sub: { ru: 'Веди бегуна через ворота, чтобы на финише твоё число стало равно цели', en: 'Steer the runner through gates so your number equals the target at the finish' },
  how: {
    ru: ['← → или A / D — сменить дорожку (или клик по левой / правой половине экрана)', 'Каждые ворота меняют твоё число: +5, ×2, 1/2 от, −25%…', 'Посмотри маршрут справа и спланируй путь, пока бегун стоит', 'Нажми «Бежать», когда готов. Пауза — ⏸ или P. Не попал — просто попробуй ещё раз'],
    en: ['← → or A / D — change lane (or click the left / right half of the screen)', 'Every gate changes your number: +5, ×2, 1/2 of, −25%…', 'Study the route on the right and plan while the runner waits', 'Press “Run” when ready. Pause — ⏸ or P. Missed? Just try again'],
  },
  ready: () => loaded >= NEED,
  onStart: () => { runs = 0; hits = 0; hud.root.hidden = false; lane = 0; laneX = LANES[0]; startRun(makeLevel(state.topic, state.diff)); },
  onMenu: () => { hud.root.hidden = true; clearGates(); finish.visible = false; phase = 'idle'; },
});

// ---------------- цикл ----------------
const clock = new THREE.Clock();
function tick() {
  requestAnimationFrame(tick);
  const dt = Math.min(clock.getDelta(), 0.05);
  const live = state.inGame && !state.paused;
  if (live) {
    laneX += (LANES[lane] - laneX) * Math.min(1, dt * 7);
    runnerBox.position.x = laneX;
    if (runner) runner.rotation.y = (LANES[lane] - laneX) * -0.25;
    if (phase === 'run') {
      const dz = speed * dt;
      for (const row of gates) for (const g of row) g.position.z += dz;
      finish.position.z += dz;
      for (const p of props) { p.position.z += dz; if (p.position.z > 12) p.position.z -= 198; }
      for (const d of dashes) { d.position.z += dz; if (d.position.z > 12) d.position.z -= 200; }
      roadMap.offset.y += dz * 100 / L; roadNor.offset.y = roadMap.offset.y;
      grassMap.offset.y += dz * 60 / L;
      if (rowIdx < gates.length && gates[rowIdx][0].position.z >= 0) passRow();
      if (rowIdx === gates.length && finish.position.z >= 0) finishRun();
    }
    if (mixer) mixer.update(dt);
    bump = Math.max(0, bump - dt * 3);
    sign.scale.set(2.2 * (1 + bump * 0.35), 1.1 * (1 + bump * 0.35), 1);
    updConf(dt);
  }
  renderer.render(scene, camera);
}
tick();
// для автотестов
window.__game = { get phase() { return phase; }, get lv() { return lv; }, get cur() { return cur; }, setLane, go, get hits() { return hits; } };
