import * as THREE from 'three';
import { ARButton } from 'three/addons/webxr/ARButton.js';
import * as P from './physics.js';
import { STR } from './i18n.js';

const SCALE = 0.5 / P.AU;
let lang = 'ar'; try { lang = localStorage.getItem('lang') || 'ar'; } catch {}
let bodies = [], selected = null, paused = false, speed = 20, base, dirty = true;
const t = k => STR[lang][k];

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(innerWidth, innerHeight);
renderer.xr.enabled = true;
document.body.append(renderer.domElement, ARButton.createButton(renderer, { optionalFeatures: ['local-floor', 'hand-tracking'] }));

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, innerWidth/innerHeight, 0.05, 100);
camera.position.set(0, 1.9, 0.9); camera.lookAt(0, 1.1, -1.2);
scene.add(new THREE.AmbientLight(0xffffff, 0.8));
const world = new THREE.Group(); world.position.set(0, 1.1, -1.4); scene.add(world);

// bodies
const make = (name, type, m, r, T, pos, color, src = 'hyp') =>
  ({ name, type, m, r, T, color, src, p: pos.map(x => x*P.AU), v: [0,0,0] });

function addBody(b) {
  const size = b.type === 'planet' ? 0.025 : b.type === 'star' ? 0.06 : 0.04;
  b.mesh = new THREE.Mesh(new THREE.SphereGeometry(size, 24, 16),
    b.type === 'planet' ? new THREE.MeshStandardMaterial({ color: b.color }) : new THREE.MeshBasicMaterial({ color: b.color }));
  if (b.type === 'blackhole') b.mesh.add(new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.006, 8, 48), new THREE.MeshBasicMaterial({ color: 0xffa040 })));
  b.mesh.userData.body = b;
  b.pts = [];
  b.trail = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: b.type === 'blackhole' ? 0xffa040 : b.color }));
  b.trail.frustumCulled = false;
  world.add(b.mesh, b.trail); bodies.push(b);
}
function drop(b) { world.remove(b.mesh, b.trail); b.mesh.geometry.dispose(); b.trail.geometry.dispose(); }
function reset() { base = P.invariants(bodies); bodies.forEach(b => b.pts.length = 0); dirty = true; }
function clear() { bodies.forEach(drop); bodies = []; selected = null; }
const heaviest = not => bodies.filter(b => b !== not).sort((a, b) => b.m - a.m)[0];
function balance() { // zero total momentum so the system stays in the room
  const M = bodies.reduce((s, b) => s + b.m, 0);
  for (let x = 0; x < 3; x++) { const vx = bodies.reduce((s, b) => s + b.m*b.v[x], 0)/M; bodies.forEach(b => b.v[x] -= vx); }
}
const sun = pos => make('Sun', 'star', P.MSUN, P.RSUN, 5772, pos, 0xffd27a, 'nasa');

function solar() {
  clear(); addBody(sun([0,0,0]));
  addBody(make('Earth', 'planet', P.MEARTH, P.REARTH, 288, [1,0,0], 0x4f9dff, 'nasa'));
  addBody(make('Jupiter', 'planet', 1.898e27, 6.9911e7, 165, [-1.8,0,0], 0xd9a066, 'nasa')); // distance is hypothetical (real: 5.2 AU)
  bodies[2].src = 'hyp';
  bodies.slice(1).forEach(b => P.circularize(bodies[0], b)); balance(); reset();
}
function binary() {
  clear();
  addBody(make('Star', 'star', P.MSUN, P.RSUN, 5772, [-0.5,0,0], 0xffd27a));
  addBody(make('Star', 'star', 0.5*P.MSUN, 0.5*P.RSUN, 3800, [0.5,0,0], 0xff7a50));
  P.circularize(bodies[0], bodies[1]); balance(); reset();
}
function add(kind) {
  if (bodies.length >= 12) return;
  const ang = Math.random()*Math.PI*2, d = 0.7 + Math.random(), pos = [d*Math.cos(ang), 0, d*Math.sin(ang)];
  const b = kind === 'star' ? make('Star', 'star', 0.2*P.MSUN, 0.22*P.RSUN, 3200, pos, 0xff6a4a)
    : kind === 'planet' ? make('Planet', 'planet', P.MEARTH, P.REARTH, 255, pos, 0x66ddaa)
    : make('BH', 'blackhole', 10*P.MSUN, 2*P.G*10*P.MSUN/P.C**2, 0, pos, 0x000000);
  const c = heaviest(); addBody(b); if (c) P.circularize(c, b); selected = b; reset();
}

// panels (canvas text: the browser shapes Arabic and handles right-to-left)
function panel(w, h, x) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w/1000, h/1000), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
  mesh.position.set(x, 1.25, -1.1); mesh.rotation.y = -Math.sign(x)*0.5; scene.add(mesh);
  return { c, g: c.getContext('2d'), tex, mesh };
}
const menu = panel(560, 720, -0.85), info = panel(620, 720, 0.85);
const actions = {
  solar, binary, star: () => add('star'), planet: () => add('planet'), bh: () => add('bh'),
  pause: () => paused = !paused, slower: () => speed = Math.max(1, speed/2), faster: () => speed = Math.min(640, speed*2),
  massUp: () => mass(1.25), massDown: () => mass(0.8), velUp: () => vel(1.1), velDown: () => vel(0.9),
  circ: () => { const c = selected && heaviest(selected); if (c) { P.circularize(c, selected); reset(); } },
  del: () => { if (!selected) return; drop(selected); bodies.splice(bodies.indexOf(selected), 1); selected = null; reset(); },
  lang: () => { lang = lang === 'ar' ? 'en' : 'ar'; try { localStorage.setItem('lang', lang); } catch {} dirty = true; }
};
function mass(f) { if (!selected) return; selected.m *= f; if (selected.type === 'blackhole') selected.r *= f; selected.src = 'hyp'; reset(); }
function vel(f) { if (!selected) return; selected.v = selected.v.map(x => x*f); reset(); }
const keys = Object.keys(actions);

function frame(p, title) {
  const { g, c } = p, rtl = lang === 'ar';
  g.clearRect(0, 0, c.width, c.height);
  g.fillStyle = 'rgba(14,22,48,0.9)'; g.beginPath(); g.roundRect(0, 0, c.width, c.height, 28); g.fill();
  g.direction = rtl ? 'rtl' : 'ltr'; g.textAlign = rtl ? 'right' : 'left';
  text(p, title, 70, 38, '#ffd27a');
}
function text(p, s, y, size = 26, color = '#eef2ff') {
  p.g.font = `500 ${size}px "IBM Plex Sans Arabic", sans-serif`; p.g.fillStyle = color;
  p.g.fillText(s, lang === 'ar' ? p.c.width - 30 : 30, y, p.c.width - 60);
}
function draw() {
  const g = menu.g; frame(menu, t('title'));
  keys.forEach((k, i) => {
    const col = (i % 2) ^ (lang === 'ar' ? 1 : 0), x = 20 + col*265, y = 105 + Math.floor(i/2)*74;
    g.fillStyle = k === 'lang' ? '#8a5a12' : '#26355f'; g.beginPath(); g.roundRect(x, y, 255, 62, 14); g.fill();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '500 25px "IBM Plex Sans Arabic", sans-serif';
    g.fillText(t(k === 'pause' && paused ? 'play' : k), x + 127, y + 40, 240);
  });
  menu.tex.needsUpdate = true;

  const s = selected;
  frame(info, s ? t(s.name) : t('title'));
  const now = P.invariants(bodies), pct = (a, b) => b ? (Math.abs((a-b)/b)*100).toExponential(1) + '%' : '0';
  const rows = [];
  if (!s) rows.push(t('none'));
  else {
    const n = x => x.toExponential(3), iso = x => `\u2066${x}\u2069`;
    rows.push(`${t('mass')}: ${iso(n(s.m) + ' kg')}`, `${t('radius')}: ${iso(n(s.r) + ' m')}`,
      `${t('density')}: ${iso(s.type === 'blackhole' ? '—' : (s.m/(4/3*Math.PI*s.r**3)).toFixed(0) + ' kg/m³')}`,
      `${t('temp')}: ${iso(s.T ? s.T + ' K' : '—')}`);
    const c = heaviest(s);
    if (c) {
      const o = P.orbit(c, s);
      rows.push(`${t('vel')}: ${iso((o.speed/1000).toFixed(2) + ' km/s')}`, `${t('ecc')}: ${iso(o.e.toFixed(3))}`);
      if (o.bound) rows.push(`${t('sma')}: ${iso((o.a/P.AU).toFixed(3))}`, `${t('period')}: ${iso((o.period/P.DAY).toFixed(1))}`);
      else rows.push(t('unbound'));
    }
    rows.push(`${t('src')}: ${t(s.src)}`, iso('F = G·m₁·m₂ / r²'));
  }
  rows.forEach((r, i) => text(info, r, 135 + i*42));
  text(info, `${t('speed')}: ${speed}`, 620, 24, '#9fb4ff');
  text(info, `${t('drift')}: \u2066${pct(now.E, base.E)}\u2069   ${t('ldrift')}: \u2066${pct(now.L, base.L)}\u2069`, 655, 22, '#9fb4ff');
  text(info, t('scale'), 690, 20, '#9fb4ff');
  info.tex.needsUpdate = true;
}

// input: hands (pinch), controllers (trigger) and mouse share one path
const ray = new THREE.Raycaster(), grabs = new Map(), tmp = new THREE.Vector3();
function press(id) {
  const hit = ray.intersectObjects([menu.mesh, ...bodies.map(b => b.mesh)], false)[0];
  if (!hit) return grabs.set(id, { empty: true });
  if (hit.object === menu.mesh) {
    const x = hit.uv.x*560, y = (1 - hit.uv.y)*720;
    let col = x < 280 ? 0 : 1; if (lang === 'ar') col = 1 - col;
    const k = keys[Math.floor((y - 105)/74)*2 + col];
    if (y >= 105 && k) { actions[k](); dirty = true; }
    return;
  }
  selected = hit.object.userData.body; dirty = true;
  grabs.set(id, { body: selected, dist: hit.distance });
}
function release(id) { if (grabs.get(id)?.body) reset(); grabs.delete(id); }

const hands = [0, 1].map(i => {
  const c = renderer.xr.getController(i); scene.add(c);
  c.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0,0,-1.5)]),
    new THREE.LineBasicMaterial({ color: 0x9fb4ff })));
  c.addEventListener('selectstart', () => { aim(c); press(i); });
  c.addEventListener('selectend', () => release(i));
  return c;
});
function aim(c) {
  c.updateMatrixWorld();
  ray.ray.origin.setFromMatrixPosition(c.matrixWorld);
  ray.ray.direction.set(0, 0, -1).transformDirection(c.matrixWorld);
}
const mouse = e => ray.setFromCamera(new THREE.Vector2(e.clientX/innerWidth*2 - 1, 1 - e.clientY/innerHeight*2), camera);
renderer.domElement.onpointerdown = e => { mouse(e); press('m'); };
renderer.domElement.onpointermove = e => { const g = grabs.get('m'); if (g?.body) { mouse(e); move(g); } };
renderer.domElement.onpointerup = () => release('m');
function move(g) {
  ray.ray.at(g.dist, tmp); world.worldToLocal(tmp);
  g.body.p = [tmp.x/SCALE, tmp.y/SCALE, tmp.z/SCALE]; g.body.pts.length = 0; dirty = true;
}

let pinch = null;
let last = 0, tick = 0;
renderer.setAnimationLoop(time => {
  const dt = Math.min((time - last)/1000, 0.05); last = time;
  for (const [id, g] of grabs) if (g.body && id !== 'm') { aim(hands[id]); move(g); }
  // two empty pinches: scale the view (physics is unchanged)
  if (grabs.get(0)?.empty && grabs.get(1)?.empty) {
    const d = hands[0].position.distanceTo(hands[1].position);
    pinch ??= d / world.scale.x;
    world.scale.setScalar(THREE.MathUtils.clamp(d / pinch, 0.3, 3));
  } else pinch = null;

  if (!paused && ![...grabs.values()].some(g => g.body)) {
    let left = speed*P.DAY*dt;
    for (let n = 0; left > 0 && n < 600; n++) {
      const h = Math.min(left, P.safeStep(bodies)); P.step(bodies, h); left -= h;
      if (P.collide(bodies)) {
        world.children.filter(o => o.isMesh && !bodies.includes(o.userData.body)).forEach(o => drop(o.userData.body));
        if (!bodies.includes(selected)) selected = null;
        reset();
      }
    }
  }
  const moving = !paused && tick % 3 === 0;
  for (const b of bodies) {
    b.mesh.position.set(...b.p).multiplyScalar(SCALE);
    if (moving) { b.pts.push(b.mesh.position.clone()); if (b.pts.length > 300) b.pts.shift(); b.trail.geometry.dispose(); b.trail.geometry = new THREE.BufferGeometry().setFromPoints(b.pts); }
    b.mesh.scale.setScalar(b === selected ? 1.3 : 1);
  }
  if (dirty || tick % 30 === 0) { draw(); dirty = false; }
  tick++;
  renderer.render(scene, camera);
});

addEventListener('resize', () => { camera.aspect = innerWidth/innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
solar();
document.fonts.load('500 26px "IBM Plex Sans Arabic"', 'عربي Abc').finally(() => dirty = true);
