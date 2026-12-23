// SI units only. No rendering code here.
export const G = 6.6743e-11, AU = 1.495978707e11, DAY = 86400, C = 299792458;
export const MSUN = 1.98847e30, MEARTH = 5.9722e24, RSUN = 6.957e8, REARTH = 6.371e6;

const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
const len = v => Math.hypot(...v);

function accelerations(bodies) {
  const acc = bodies.map(() => [0, 0, 0]);
  for (let i = 0; i < bodies.length; i++)
    for (let j = i + 1; j < bodies.length; j++) {
      const d = sub(bodies[j].p, bodies[i].p), k = G / len(d) ** 3;
      for (let x = 0; x < 3; x++) {
        acc[i][x] += k * bodies[j].m * d[x];
        acc[j][x] -= k * bodies[i].m * d[x];
      }
    }
  return acc;
}

// Velocity Verlet
export function step(bodies, dt) {
  let a = accelerations(bodies);
  bodies.forEach((b, i) => { for (let x = 0; x < 3; x++) { b.v[x] += a[i][x]*dt/2; b.p[x] += b.v[x]*dt; } });
  a = accelerations(bodies);
  bodies.forEach((b, i) => { for (let x = 0; x < 3; x++) b.v[x] += a[i][x]*dt/2; });
}

export function safeStep(bodies, max = DAY / 4) {
  let h = max;
  for (let i = 0; i < bodies.length; i++)
    for (let j = i + 1; j < bodies.length; j++) {
      const r = len(sub(bodies[i].p, bodies[j].p));
      h = Math.min(h, 0.02 * Math.sqrt(r ** 3 / (G * (bodies[i].m + bodies[j].m))));
    }
  return h;
}

// Perfectly inelastic merge: conserves momentum, not kinetic energy. Returns true if merged.
export function collide(bodies) {
  for (let i = 0; i < bodies.length; i++)
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i], b = bodies[j];
      if (len(sub(a.p, b.p)) > a.r + b.r) continue;
      const [big, small] = a.m >= b.m ? [a, b] : [b, a], m = a.m + b.m;
      for (let x = 0; x < 3; x++) {
        big.p[x] = (a.p[x]*a.m + b.p[x]*b.m) / m;
        big.v[x] = (a.v[x]*a.m + b.v[x]*b.m) / m;
      }
      big.r = big.type === 'blackhole' ? 2*G*m/C**2 : Math.cbrt(a.r**3 + b.r**3);
      big.m = m;
      bodies.splice(bodies.indexOf(small), 1);
      return true;
    }
  return false;
}

export function invariants(bodies) {
  let E = 0; const L = [0, 0, 0];
  bodies.forEach((a, i) => {
    E += 0.5 * a.m * len(a.v) ** 2;
    const [x, y, z] = a.p, [u, v, w] = a.v;
    L[0] += a.m*(y*w - z*v); L[1] += a.m*(z*u - x*w); L[2] += a.m*(x*v - y*u);
    for (const b of bodies.slice(i + 1)) E -= G*a.m*b.m / len(sub(a.p, b.p));
  });
  return { E, L: len(L) };
}

// Two-body osculating elements of b relative to a
export function orbit(a, b) {
  const r = sub(b.p, a.p), v = sub(b.v, a.v), mu = G*(a.m + b.m), R = len(r), V2 = len(v)**2;
  const rv = r[0]*v[0] + r[1]*v[1] + r[2]*v[2];
  const e = len(r.map((x, i) => ((V2 - mu/R)*x - rv*v[i]) / mu));
  const sma = 1 / (2/R - V2/mu);
  return { e, a: sma, bound: sma > 0, period: sma > 0 ? 2*Math.PI*Math.sqrt(sma**3/mu) : null, speed: Math.sqrt(V2) };
}

// Give b a circular orbit around a, in the horizontal plane
export function circularize(a, b) {
  const r = sub(b.p, a.p); r[1] = 0;
  const R = len(r); if (!R) return;
  const s = Math.sqrt(G*(a.m + b.m)/R);
  b.p[1] = a.p[1];
  b.v = [a.v[0] + s*r[2]/R, a.v[1], a.v[2] - s*r[0]/R];
}
