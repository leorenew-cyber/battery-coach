// 짧은 동네 주행과 긴 주차 — 약한 셀만 계속 처집니다
// 결정적(deterministic) 3D 모션그래픽: window.renderFrame(f) 로 f번째 프레임을 그린다.
import * as THREE from 'three';

export const FPS = 30, DUR = 35, FRAMES = FPS * DUR;
const COLS = 12, ROWS = 6, NC = COLS * ROWS;
const WEAK = 5 * COLS + 7;            // 카메라 쪽 앞줄, 오른쪽에서 5번째

// ───────────────────────── 타임라인 (초) ─────────────────────────
const T = { drive1: 4.5, park1: 10, drive2: 18, cyc: 24.5, outro: 30.5 };

// ───────────────────────── 시뮬레이션 사전 계산 ─────────────────────────
function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rand = rng(72);
const selfDis = Array.from({ length: NC }, () => 1.2 + 2.4 * rand());   // 주차 1회당 자가방전 %p (셀마다 다름)
const soc = [], st = [];
{
  let s = Array.from({ length: NC }, () => 60 + (rand() - .5) * 1.2);
  let days = 0, flowAcc = 0, spin = 0, ground = 0, dim = 0, beam = 0, cycles = 0;
  const dt = 1 / FPS;
  for (let f = 0; f < FRAMES; f++) {
    const t = f / FPS;
    let mode = 'idle', bms = true, flow = 0, rateAll = 0, parkLoss = 0, weakLoss = 0, bleed = false;
    if (t < T.drive1) { mode = 'idle'; }
    else if (t < T.park1) { mode = 'drive'; flow = 1; rateAll = -22 / (T.park1 - T.drive1); }
    else if (t < T.drive2) { mode = 'park'; bms = false; parkLoss = 1 / 8; weakLoss = 16 / 8; days += 21 / (8 * FPS); }
    else if (t < T.cyc) {
      mode = 'drive';
      if (t < 19.2) { flow = 1; rateAll = -2 / 1.2; }
      else if (t < 24) { flow = -1; rateAll = 9 / 4.8; bleed = true; }
      else { mode = 'park'; bms = false; }
    } else if (t < T.outro) {
      const u = (t - T.cyc) % 2;
      cycles = Math.min(3, Math.floor((t - T.cyc) / 2) + 1);
      if (u < 1.3) { mode = 'park'; bms = false; parkLoss = .9 / 1.3; weakLoss = 9 / 1.3; days += 14 / (1.3 * FPS); }
      else { mode = 'drive'; flow = -1; rateAll = 3.2 / .7; bleed = true; }
    } else { mode = 'park'; bms = false; }

    const min = Math.min(...s);
    for (let i = 0; i < NC; i++) {
      let d = rateAll;                                        // 직렬 연결 → 모든 셀이 같은 양만큼 충·방전
      if (i === WEAK) d -= weakLoss; else d -= parkLoss * selfDis[i];
      if (bleed && i !== WEAK) d -= (s[i] - min) * .035;      // 패시브 밸런싱: 높은 셀을 조금씩 깎아 맞춤
      s[i] += d * dt;
    }
    flowAcc += flow * dt; if (mode === 'drive') { spin += dt * 9; ground += dt * 7; }
    dim += ((mode === 'park' ? 1 : 0) - dim) * .08;
    beam += ((bleed ? 1 : 0) - beam) * .12;
    soc.push(Float32Array.from(s));
    st.push({ mode, bms, flow, days, flowAcc, spin, ground, dim, beam, cycles });
  }
}
const avgOf = f => { let a = 0; for (let i = 0; i < NC; i++) if (i !== WEAK) a += soc[f][i]; return a / (NC - 1); };
const AVG = soc.map((_, f) => avgOf(f));

// ───────────────────────── 3D 장면 ─────────────────────────
const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setSize(1920, 1080, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const BG = new THREE.Color('#060a12');
const scene = new THREE.Scene();
scene.background = BG; scene.fog = new THREE.Fog(BG, 30, 62);
const camera = new THREE.PerspectiveCamera(33, 16 / 9, .1, 200);

const hemi = new THREE.HemisphereLight('#bcd7ff', '#0a1220', 1.1); scene.add(hemi);
const key = new THREE.DirectionalLight('#ffffff', 2.2); key.position.set(8, 16, 10); scene.add(key);
const rim = new THREE.DirectionalLight('#3b82f6', 1.2); rim.position.set(-12, 6, -10); scene.add(rim);

// 바닥
const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: '#0a111d', roughness: .85, metalness: .2 }));
floor.rotation.x = -Math.PI / 2; floor.position.y = -.6; scene.add(floor);
const grid = new THREE.GridHelper(200, 100, '#1c3552', '#12233a'); grid.position.y = -.59; scene.add(grid);

// 팩 트레이
const CW = .86, CD = .5, CH = 2.2, SX = 1.12, SZ = 1.3;
const PW = COLS * SX + .6, PD = ROWS * SZ + .5;
const metal = new THREE.MeshStandardMaterial({ color: '#1a2638', roughness: .45, metalness: .7 });
const tray = new THREE.Mesh(new THREE.BoxGeometry(PW, .45, PD), metal); tray.position.y = -.33; scene.add(tray);
const lip = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(PW, .45, PD)), new THREE.LineBasicMaterial({ color: '#3d5a80' }));
lip.position.copy(tray.position); scene.add(lip);

// 셀 72개
const caseGeo = new THREE.BoxGeometry(CW, CH, CD);
const edgeGeo = new THREE.EdgesGeometry(caseGeo);
const fillGeo = new THREE.BoxGeometry(CW * .84, 1, CD * .66);
const tabGeo = new THREE.BoxGeometry(.16, .14, .1);
const caseMat = new THREE.MeshStandardMaterial({ color: '#8fb4e0', transparent: true, opacity: .1, roughness: .2, depthWrite: false });
const tabMat = new THREE.MeshStandardMaterial({ color: '#b8c4d4', metalness: .9, roughness: .3 });
const cells = [];
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
  const i = r * COLS + c, x = (c - (COLS - 1) / 2) * SX, z = (r - (ROWS - 1) / 2) * SZ;
  const g = new THREE.Group(); g.position.set(x, 0, z);
  const fillMat = new THREE.MeshStandardMaterial({ color: '#2dd4bf', emissive: '#2dd4bf', emissiveIntensity: .32, roughness: .5 });
  const fill = new THREE.Mesh(fillGeo, fillMat);
  const edgeMat = new THREE.LineBasicMaterial({ color: '#5f86b3', transparent: true, opacity: .55 });
  const edges = new THREE.LineSegments(edgeGeo, edgeMat); edges.position.y = CH / 2 - .1;
  const shell = new THREE.Mesh(caseGeo, caseMat); shell.position.y = CH / 2 - .1; shell.renderOrder = 2;
  for (const dx of [-.22, .22]) { const tab = new THREE.Mesh(tabGeo, tabMat); tab.position.set(dx, CH - .03, 0); g.add(tab); }
  g.add(fill, edges, shell); scene.add(g);
  cells.push({ g, fill, fillMat, edgeMat, x, z });
}
const weakPos = new THREE.Vector3(cells[WEAK].x, 0, cells[WEAK].z);
const weakLight = new THREE.PointLight('#ff3b3b', 0, 9, 1.6); weakLight.position.set(weakPos.x, 1.2, weakPos.z + .9); scene.add(weakLight);
// 약한 셀 바닥 링
const ring = new THREE.Mesh(new THREE.RingGeometry(.62, .74, 48), new THREE.MeshBasicMaterial({ color: '#ef4444', transparent: true, opacity: 0, side: THREE.DoubleSide }));
ring.rotation.x = -Math.PI / 2; ring.position.set(weakPos.x, CH + .25, weakPos.z); scene.add(ring);

// BMS 모듈 (왼쪽)
const bmsPos = new THREE.Vector3(-PW / 2 - 1.7, .35, 0);
const bmsBox = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.4, 3), metal); bmsBox.position.copy(bmsPos); scene.add(bmsBox);
const bmsEdge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.5, 1.4, 3)), new THREE.LineBasicMaterial({ color: '#3d5a80' })); bmsEdge.position.copy(bmsPos); scene.add(bmsEdge);
const ledMat = new THREE.MeshBasicMaterial({ color: '#2dd4bf' });
const led = new THREE.Mesh(new THREE.BoxGeometry(.9, .08, .35), ledMat); led.position.set(bmsPos.x, bmsPos.y + .74, 1); scene.add(led);
const bmsLight = new THREE.PointLight('#2dd4bf', 0, 6, 2); bmsLight.position.set(bmsPos.x, 1.6, 1); scene.add(bmsLight);
// 밸런싱 배선 (BMS → 각 셀 상단)
const beamPts = [];
for (const c of cells) { beamPts.push(bmsPos.x, 1.1, 0, c.x, CH + .1, c.z); }
const beamGeo = new THREE.BufferGeometry(); beamGeo.setAttribute('position', new THREE.Float32BufferAttribute(beamPts, 3));
const beamMat = new THREE.LineBasicMaterial({ color: '#67e8f9', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
scene.add(new THREE.LineSegments(beamGeo, beamMat));

// 전기 모터 (오른쪽) + 고전압 케이블 + 에너지 입자
const motorPos = new THREE.Vector3(PW / 2 + 4.2, .9, 0);
const motor = new THREE.Group(); motor.position.copy(motorPos); scene.add(motor);
const housing = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 1.7, 40), metal); housing.rotation.x = Math.PI / 2; motor.add(housing);
const rotor = new THREE.Group(); rotor.position.z = .9; motor.add(rotor);
rotor.add(new THREE.Mesh(new THREE.TorusGeometry(.95, .09, 12, 48), new THREE.MeshStandardMaterial({ color: '#fbbf24', emissive: '#fbbf24', emissiveIntensity: .5 })));
for (let k = 0; k < 6; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(.1, .9, .06), tabMat); sp.rotation.z = k * Math.PI / 3; sp.position.set(-Math.sin(k * Math.PI / 3) * .45, Math.cos(k * Math.PI / 3) * .45, 0); rotor.add(sp); }
const cableA = new THREE.Vector3(PW / 2, .5, 0), cableB = new THREE.Vector3(motorPos.x - 1.35, .5, 0);
const cable = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, cableB.x - cableA.x, 12), new THREE.MeshStandardMaterial({ color: '#f97316', roughness: .5 }));
cable.rotation.z = Math.PI / 2; cable.position.set((cableA.x + cableB.x) / 2, .5, 0); scene.add(cable);
const NP = 14, dots = [];
const dotMat = new THREE.MeshBasicMaterial({ color: '#f59e0b' });
for (let k = 0; k < NP; k++) { const d = new THREE.Mesh(new THREE.SphereGeometry(.15, 12, 12), dotMat); scene.add(d); dots.push(d); }

// ───────────────────────── 유틸 ─────────────────────────
const $ = id => document.getElementById(id);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const ease = x => 1 - Math.pow(1 - clamp(x), 3);
const span = (t, a, b, fade = .45) => smooth((t - a) / fade) * (1 - smooth((t - (b - fade)) / fade));
const cTeal = new THREE.Color('#2dd4bf'), cAmber = new THREE.Color('#fbbf24'), cRed = new THREE.Color('#ef4444'), tmp = new THREE.Color();
// 색은 '평균보다 얼마나 처졌는가'로 정한다: 정상 = 청록, 처지기 시작 = 주황, 크게 처짐 = 빨강
function devColor(dev) {
  if (dev < 11) return tmp.copy(cTeal).lerp(cAmber, smooth((dev - 6) / 5));
  return tmp.copy(cAmber).lerp(cRed, smooth((dev - 11) / 9));
}
const v = new THREE.Vector3();
function place(el, p, opacity) {
  v.copy(p).project(camera);
  el.style.opacity = opacity;
  el.style.transform = `translate(${((v.x + 1) / 2 * 1920).toFixed(1)}px,${((1 - v.y) / 2 * 1080).toFixed(1)}px)`;
}
function show(el, a, slide = 26) { el.style.opacity = a; el.style.transform = `translateY(${((1 - a) * slide).toFixed(1)}px)`; }

// 미니 차트
const cv = $('chart'), cx = cv.getContext('2d');
function drawChart(f) {
  const W = cv.width, H = cv.height, x = i => i / (FRAMES - 1) * W, y = s => H - 8 - (s / 65) * (H - 16);
  cx.clearRect(0, 0, W, H);
  const band = (a, b) => { cx.fillStyle = 'rgba(129,140,248,.13)'; cx.fillRect(x(a * FPS), 0, x(b * FPS) - x(a * FPS), H); };
  band(T.park1, T.drive2); for (let k = 0; k < 3; k++) band(T.cyc + k * 2, T.cyc + k * 2 + 1.3);
  cx.strokeStyle = '#1e2d42'; cx.lineWidth = 2;
  for (const s of [20, 40, 60]) { cx.beginPath(); cx.moveTo(0, y(s)); cx.lineTo(W, y(s)); cx.stroke(); }
  const line = (get, col) => {
    cx.strokeStyle = col; cx.lineWidth = 6; cx.lineJoin = 'round'; cx.beginPath();
    for (let i = 0; i <= f; i += 2) cx[i ? 'lineTo' : 'moveTo'](x(i), y(get(i)));
    cx.lineTo(x(f), y(get(f))); cx.stroke();
    cx.fillStyle = col; cx.beginPath(); cx.arc(x(f), y(get(f)), 9, 0, 7); cx.fill();
  };
  line(i => AVG[i], '#2dd4bf'); line(i => soc[i][WEAK], '#f87171');
}

// ───────────────────────── 프레임 렌더 ─────────────────────────
const camPos = new THREE.Vector3(), camTo = new THREE.Vector3(), look = new THREE.Vector3();
window.FRAMES = FRAMES; window.FPS = FPS;
window.renderFrame = f => {
  f = Math.max(0, Math.min(FRAMES - 1, f | 0));
  const t = f / FPS, S = st[f], s = soc[f];
  const weakS = s[WEAK], avg = AVG[f], gap = avg - weakS, alarm = smooth((gap - 3) / 9);
  const pulse = .5 + .5 * Math.sin(t * 5.5);

  // 셀
  for (let i = 0; i < NC; i++) {
    const c = cells[i], h = Math.max(.02, s[i] / 100 * (CH - .2));
    c.fill.scale.y = h; c.fill.position.y = -.08 + h / 2;
    const col = devColor(avg - s[i]); c.fillMat.color.copy(col); c.fillMat.emissive.copy(col);
    c.fillMat.emissiveIntensity = (i === WEAK ? .4 + .6 * alarm * (.6 + .4 * pulse) : .32) * (1 - .3 * S.dim);
  }
  cells[WEAK].edgeMat.color.set('#5f86b3').lerp(cRed, alarm); cells[WEAK].edgeMat.opacity = .55 + .45 * alarm;
  weakLight.intensity = alarm * (5 + 4 * pulse);
  ring.material.opacity = alarm * (.45 + .4 * pulse); ring.scale.setScalar(1 + .12 * pulse);

  // 조명: 주차 중엔 어둡고 푸르게
  hemi.intensity = 1.1 - .6 * S.dim; key.intensity = 2.2 - 1.5 * S.dim; rim.intensity = 1.2 + .6 * S.dim;

  // BMS
  ledMat.color.set(S.bms ? '#2dd4bf' : '#334155'); bmsLight.intensity = S.bms ? 3 : 0;
  beamMat.opacity = S.beam * (.22 + .2 * Math.sin(t * 9) ** 2);

  // 모터 / 에너지 흐름 / 지면
  rotor.rotation.z = -S.spin;
  grid.position.x = -(S.ground % 2);
  dotMat.color.set(S.flow < 0 ? '#22c55e' : '#f59e0b');
  for (let k = 0; k < 7; k++) dots[k + 7].visible = false;
  for (let k = 0; k < 7; k++) {
    const u = (((k / 7 + S.flowAcc * .7) % 1) + 1) % 1;
    dots[k].position.lerpVectors(cableA, cableB, u); dots[k].visible = S.flow !== 0;
  }
  cable.material.emissive.set(S.flow ? (S.flow < 0 ? '#16a34a' : '#f97316') : '#000000');

  // 카메라: 느린 공전 → 마지막에 약한 셀로 접근
  const ang = -.5 + .95 * smooth(t / T.outro), R = 31, pan = 4.6;
  camPos.set(pan + Math.sin(ang) * R, 14.5 - 1.5 * smooth(t / 12), Math.cos(ang) * R);
  look.set(pan - .2, .2, 0);
  const push = ease((t - T.outro) / 3.6);
  camTo.set(weakPos.x + 3.5, 6.6, weakPos.z + 14);
  camPos.lerp(camTo, push); look.lerp(v.set(weakPos.x, 2.7, weakPos.z - .8), push);
  const intro = 1 - ease(t / 3.5); camPos.multiplyScalar(1 + .22 * intro); camPos.y += 3 * intro;
  camera.position.copy(camPos); camera.lookAt(look);
  renderer.render(scene, camera);

  // ── 오버레이 ──
  show($('intro'), span(t, .3, 4.3));
  const cu = ease((t - .5) / 1.6);
  $('km').textContent = Math.round(40000 * cu).toLocaleString('en-US');
  $('kmy').textContent = Math.round(3000 * ease((t - 1.3) / 1.4)).toLocaleString('en-US');
  show($('cap1'), span(t, T.drive1 + .1, T.park1 - .1));
  show($('cap2'), span(t, T.park1 + .1, T.drive2 - .1));
  show($('cap3'), span(t, T.drive2 + .1, T.cyc - .1));
  show($('cap4'), span(t, T.cyc + .1, T.outro - .1));
  show($('outro'), smooth((t - T.outro - .5) / .6), -20);

  $('hud').style.opacity = smooth((t - 3.8) / .6);
  const chip = $('chip');
  chip.className = S.mode === 'park' ? 'park' : '';
  $('chipT').textContent = S.mode === 'park' ? `주차 ${Math.max(1, Math.round(S.days))}일째`
    : S.mode === 'idle' ? '시동 ON' : S.flow < 0 ? '주행 중 · 충전' : '주행 중 · EV 모드';
  const b = $('bms'); b.textContent = S.bms ? 'ON' : 'OFF'; b.className = S.bms ? 'on' : 'off';
  $('avg').textContent = Math.round(avg) + '%';
  $('weak').textContent = Math.round(weakS) + '%';
  $('gap').textContent = Math.max(0, Math.round(gap)) + '%p';
  $('gap').className = gap > 6 ? 'bad' : '';
  drawChart(f);

  const tagA = smooth((t - 4.4) / .5) * (1 - push);
  place($('tagBms'), v.set(bmsPos.x, 1.5, 0), tagA);
  place($('tagMotor'), v.set(motorPos.x, 2.6, 0), tagA);
  place($('tagWeak'), v.set(weakPos.x, CH + 1.0, weakPos.z), smooth((gap - 4) / 4));
};

await document.fonts.ready;
await Promise.all(['400', '600', '800'].map(w => document.fonts.load(`${w} 20px Pretendard`, '가')));
window.renderFrame(0);
window.ready = true;
// 브라우저에서 직접 열면 실시간 미리보기
if (!navigator.webdriver) { const t0 = performance.now(); (function loop() { window.renderFrame(((performance.now() - t0) / 1000 * FPS) % FRAMES); requestAnimationFrame(loop); })(); }
