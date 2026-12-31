// nev senkrov — bare-bones 3D WebGL nanobot showcase.
// Nanobots open scattered across the viewport. A copper ring wakes and launches
// them in one motion, assembling the first sculpture while the homepage fades in.

export const PROJECTS = [
  { id: 'sanctum', title: 'sanctum', host: 'sanctum.senkrov.com', url: 'https://sanctum.senkrov.com', scene: 'sanctum', active: true },
  { id: 'trade-frontier', title: 'trade frontier', host: 'tf.senkrov.com', url: 'https://tf.senkrov.com', scene: 'town', active: true },
  { id: 'sand', title: 'sand is cool', host: 'sand.senkrov.com', url: 'https://sand.senkrov.com', scene: 'sand', active: true },
  { id: 'arcade', title: 'arcade', host: 'arcade.senkrov.com', url: 'https://arcade.senkrov.com', scene: 'arcade', active: true },
  { id: 'learn', title: 'learn', host: 'learn.senkrov.com', url: 'https://learn.senkrov.com', scene: 'learn', active: true },
];

const activeProjects = PROJECTS.filter((p) => p.active !== false);

const cv = document.getElementById('bots');
const nav = document.querySelector('.index');

// Render active projects into .index so static HTML & dynamic catalog stay in lockstep
if (nav && activeProjects.length > 0) {
  nav.textContent = '';
  nav.classList.toggle('multi', activeProjects.length > 1);
  const pFrag = document.createDocumentFragment();
  for (const proj of activeProjects) {
    const a = document.createElement('a');
    a.href = proj.url;
    a.dataset.project = proj.id;
    const tSpan = document.createElement('span');
    tSpan.className = 't';
    tSpan.textContent = proj.title;
    const mSpan = document.createElement('span');
    mSpan.className = 'm';
    mSpan.textContent = proj.host;
    a.append(tSpan, mSpan);
    pFrag.appendChild(a);
  }
  nav.appendChild(pFrag);
}

const rows = [...document.querySelectorAll('.index a')];

const reduceMQ = matchMedia('(prefers-reduced-motion: reduce)');
let reduce = reduceMQ.matches;

function nextPaint() {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    requestAnimationFrame(() => requestAnimationFrame(finish));
    // Hidden tabs may never fire rAF. A short timeout would start WebGL
    // before the homepage has painted, so only skip the wait when hidden.
    setTimeout(finish, document.hidden ? 0 : 1000);
  });
}

// Let the hidden homepage paint before this module compiles shaders.
if (!reduce) await nextPaint();

const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, k) => a + (b - a) * k;

// Clockwork escapement indexer: holds mechanical detent, then snaps crisply to next tooth
function escapement(t, rate, stepRad, hold = 0.66) {
  const u = t * rate;
  const idx = Math.floor(u);
  const f = u - idx;
  if (f < hold) return idx * stepRad;
  const s = (f - hold) / (1 - hold);
  const snap = s * s * (3 - 2 * s) + Math.sin(s * Math.PI) * 0.09 * s;
  return (idx + snap) * stepRad;
}

// ---------------------------------------------------------------------------
// 1. Renderer — WebGL2 / WebGL1 instanced 3D-lit micro-spheres (+ Canvas2D fallback)
// ---------------------------------------------------------------------------
const VS_SRC = `
attribute vec2 aQuad;
attribute vec2 aPos;
attribute vec2 aSphere;
attribute vec2 aInfo;
uniform vec2 uRes;
uniform float uDpr;
uniform vec4 uFade;
varying vec2 vUv;
varying float vAa;
varying float vEnergy;
varying float vAlpha;
varying float vAccent;
varying float vFade;
void main() {
  float r = max(0.55, aSphere.x);
  float pad = 0.95 / uDpr;
  float ext = r + pad;
  vUv = aQuad * (ext / r);
  vAa = (0.68 / uDpr) / r;
  vEnergy = clamp(aSphere.y, 0.0, 1.0);
  vec2 p = aPos + aQuad * ext;
  vec2 ndc = (p / uRes) * 2.0 - 1.0;
  gl_Position = vec4(ndc.x, -ndc.y, 0.0, 1.0);
  vAlpha = aInfo.x;
  vAccent = aInfo.y;
  float fx = 1.0 - 0.76 * clamp((aPos.x - uFade.x) / max(1.0, uFade.y - uFade.x), 0.0, 1.0);
  float fy = 1.0 - 0.76 * clamp((aPos.y - uFade.z) / max(1.0, uFade.w - uFade.z), 0.0, 1.0);
  vFade = fx * fy;
}`;

const FS_SRC = `
precision mediump float;
varying vec2 vUv;
varying float vAa;
varying float vEnergy;
varying float vAlpha;
varying float vAccent;
varying float vFade;
void main() {
  float r2 = dot(vUv, vUv);
  float edge = 1.0 + vAa;
  if (r2 > edge * edge) discard;
  float dist = sqrt(r2);
  float mask = 1.0 - smoothstep(1.0 - vAa, edge, dist);
  float nz = sqrt(max(0.0, 1.0 - min(r2, 1.0)));
  vec3 norm = vec3(vUv.x, vUv.y, nz);
  float diff = max(dot(norm, vec3(-0.46, -0.52, 0.719)), 0.0);
  float spDot = max(dot(norm, vec3(-0.248, -0.281, 0.927)), 0.0);
  float sp2 = spDot * spDot;
  float sp4 = sp2 * sp2;
  float sp8 = sp4 * sp4;
  float spec = sp8 * sp4 * sp2;
  float rimT = 1.0 - nz;
  float rim = rimT * rimT * sqrt(rimT) * (0.14 + 0.28 * vEnergy);
  vec3 baseCol = mix(vec3(0.93, 0.926, 0.906), vec3(1.0, 0.353, 0.122), clamp(vAccent, 0.0, 1.0));
  vec3 col = baseCol * (0.34 + 0.78 * diff + rim) + vec3(1.0, 0.99, 0.96) * (spec * (0.48 + 0.26 * vEnergy));
  float flash = max(0.0, vAlpha - 1.0);
  col = mix(col, vec3(1.0, 0.99, 0.96), clamp(flash * 0.62, 0.0, 0.65));
  float alpha = clamp(vAlpha, 0.0, 1.0) * vFade * mask;
  gl_FragColor = vec4(col * alpha, alpha);
}`;

function initGL(canvas, count) {
  if (!canvas) return null;
  const opts = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' };
  let gl = canvas.getContext('webgl2', opts);
  let isGL2 = !!gl;
  let ext = null;
  if (!gl) {
    gl = canvas.getContext('webgl', opts) || canvas.getContext('experimental-webgl', opts);
    if (!gl) return null;
    ext = gl.getExtension('ANGLE_instanced_arrays');
    if (!ext) return null;
  }

  const instData = new Float32Array(count * 6);
  let instBuf = null;
  let uRes = null, uDpr = null, uFade = null;
  let lost = false;
  let lastW = 1, lastH = 1, lastDpr = 1;
  let fade0 = 1e9, fade1 = 1e9, fadeY0 = 1e9, fadeY1 = 1e9;

  function setupPipeline() {
    if (!isGL2) {
      ext = gl.getExtension('ANGLE_instanced_arrays');
      if (!ext) return false;
    }
    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) return null;
      return sh;
    };
    const vs = compile(gl.VERTEX_SHADER, VS_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, FS_SRC);
    if (!vs || !fs) return false;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);

    const quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const locQ = gl.getAttribLocation(prog, 'aQuad');
    gl.enableVertexAttribArray(locQ);
    gl.vertexAttribPointer(locQ, 2, gl.FLOAT, false, 0, 0);

    instBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
    gl.bufferData(gl.ARRAY_BUFFER, instData.byteLength, gl.STREAM_DRAW);

    const setDiv = (loc, d) => (isGL2 ? gl.vertexAttribDivisor(loc, d) : ext.vertexAttribDivisorANGLE(loc, d));
    const locP = gl.getAttribLocation(prog, 'aPos');
    const locD = gl.getAttribLocation(prog, 'aSphere');
    const locI = gl.getAttribLocation(prog, 'aInfo');
    gl.enableVertexAttribArray(locP);
    gl.vertexAttribPointer(locP, 2, gl.FLOAT, false, 24, 0);
    setDiv(locP, 1);
    gl.enableVertexAttribArray(locD);
    gl.vertexAttribPointer(locD, 2, gl.FLOAT, false, 24, 8);
    setDiv(locD, 1);
    gl.enableVertexAttribArray(locI);
    gl.vertexAttribPointer(locI, 2, gl.FLOAT, false, 24, 16);
    setDiv(locI, 1);

    uRes = gl.getUniformLocation(prog, 'uRes');
    uDpr = gl.getUniformLocation(prog, 'uDpr');
    uFade = gl.getUniformLocation(prog, 'uFade');
    gl.clearColor(0, 0, 0, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    return true;
  }

  if (!setupPipeline()) return null;

  const api = {
    gl,
    instData,
    resize(w, h, dpr) {
      lastW = w; lastH = h; lastDpr = dpr;
      if (lost) return;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uRes, w, h);
      gl.uniform1f(uDpr, dpr);
    },
    setFade(f0, f1, fy0, fy1) {
      fade0 = f0; fade1 = f1; fadeY0 = fy0; fadeY1 = fy1;
      if (lost) return;
      gl.uniform4f(uFade, f0, f1, fy0, fy1);
    },
    draw() {
      if (lost) return;
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, instData);
      if (isGL2) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      else ext.drawArraysInstancedANGLE(gl.TRIANGLE_STRIP, 0, 4, count);
    },
  };

  if (canvas.addEventListener) {
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      lost = true;
    });
    canvas.addEventListener('webglcontextrestored', () => {
      lost = !setupPipeline();
      if (!lost) {
        api.resize(lastW, lastH, lastDpr);
        api.setFade(fade0, fade1, fadeY0, fadeY1);
        api.draw();
      }
    });
  }

  return api;
}

const BOT_AREA_PER = 68;
const BOT_MIN = 4200;
const BOT_MAX = 20000;
const BOT_FALLBACK_MAX = 6500;
const BOT_CRUISE = 1.34;
const BOT_AGILITY = 1.40;
const rawN = clamp(Math.round((innerWidth * innerHeight) / BOT_AREA_PER), BOT_MIN, BOT_MAX);
// Start WebGL only after the navigation-anchored fade has begun. Shader
// compile and the opening frames can occupy the main thread; the CSS fade
// is already scheduled from navigation and must be allowed to paint first.
if (!reduce) {
  const root = document.documentElement;
  const waitUntil = performance.now() + 800;
  while (!root.classList.contains('ui-on') && performance.now() < waitUntil) {
    await new Promise((resolve) => setTimeout(resolve, 16));
  }
  await nextPaint();
}
const renderer = initGL(cv, rawN);
const ctx2d = !renderer && cv && cv.getContext ? cv.getContext('2d') : null;
const N = renderer ? rawN : Math.min(rawN, BOT_FALLBACK_MAX);

// ---------------------------------------------------------------------------
// 2. Bot state & spatial arrays
// ---------------------------------------------------------------------------
const px = new Float32Array(N), py = new Float32Array(N);
const hx = new Float32Array(N), hy = new Float32Array(N); // wake-up lattice home
const launched = new Uint8Array(N); // 1 once the copper ring has released this bot
const vx = new Float32Array(N), vy = new Float32Array(N);
const sz = new Float32Array(N); // physical 3D sphere radius (CSS px)
const al = new Float32Array(N), ac = new Float32Array(N);
const bank = new Float32Array(N); // transit arc curvature
const delay = new Float32Array(N); // angular wavefront launch stagger
const glint = new Float32Array(N); // docking shimmer on formation morphs
const alert = new Float32Array(N); // brief outer-rim accent on formation morphs
const disrupt = new Float32Array(N); // viscoelastic fluid wake relaxation (0..1)
const buoy = new Float32Array(N); // per-bot 3D depth buoyancy scale for volumetric parting
const slipBias = new Float32Array(N); // organic centerline streamline symmetry-breaker
const wasFar = new Uint8Array(N);
let farCount = 0;
const slot = new Int32Array(N);

// Active formation slots (every single bot 0..N-1 has a live physical slot)
const SX = new Float32Array(N), SY = new Float32Array(N);
const SA = new Float32Array(N), SC = new Float32Array(N);
const PSX = new Float32Array(N), PSY = new Float32Array(N);
const SVX = new Float32Array(N), SVY = new Float32Array(N);

// Hilbert + 2-pass 10-bit radix sort scratch buffers (zero GC)
const rKeys = new Uint32Array(N), rKeys2 = new Uint32Array(N);
const rIdx = new Int32Array(N), rIdx2 = new Int32Array(N);
const botOrd = new Int32Array(N), slotOrd = new Int32Array(N);
const rCnt = new Uint32Array(1024);

// Eulerian swarm intelligence grid (density + consensus flow for lookahead flocking)
const CELL = 22;
let gCols = 1, gRows = 1;
let gCnt = new Float32Array(1), gVx = new Float32Array(1), gVy = new Float32Array(1);

// ---------------------------------------------------------------------------
// 3. Layout
// ---------------------------------------------------------------------------
let W = 0, H = 0, DPR = 1;
const G = {
  cx: 0, cy: 0, S: 1, mobile: false, f0: 1e9, f1: 1e9, fy0: 1e9, fy1: 1e9,
};

let introOpen = true; // keep the opening scatter fully visible, including mobile menu fade zones

function syncFade() {
  if (!renderer) return;
  if (introOpen) renderer.setFade(1e9, 1e9, 1e9, 1e9);
  else renderer.setFade(G.f0, G.f1, G.fy0, G.fy1);
}

function layout() {
  const cr = cv.getBoundingClientRect();
  W = Math.round(cr.width) || document.documentElement.clientWidth || innerWidth;
  H = Math.round(cr.height) || document.documentElement.clientHeight || innerHeight;
  DPR = Math.min(2, devicePixelRatio || 1);
  cv.width = Math.round(W * DPR);
  cv.height = Math.round(H * DPR);
  G.mobile = W < 760 || W / H < 0.9;
  let left = W;
  for (const a of rows) left = Math.min(left, a.querySelector('.t').getBoundingClientRect().left);
  if (G.mobile) {
    const top = clamp(rows[0].getBoundingClientRect().top, H * 0.34, H * 0.62);
    G.cx = W * 0.5;
    G.cy = top * 0.5;
    G.S = Math.min(W * 0.43, top * 0.43);
    G.f0 = G.f1 = 1e9;
    G.fy0 = top - 56;
    G.fy1 = top + 60;
  } else {
    G.fy0 = G.fy1 = 1e9;
    G.cx = left * 0.5;
    G.cy = H * 0.5;
    G.S = Math.min(H * 0.41, left * 0.39);
    G.f0 = left - 44;
    G.f1 = left + 180;
  }

  if (renderer) {
    renderer.resize(W, H, DPR);
    syncFade();
  }
  gCols = Math.max(2, Math.ceil(W / CELL));
  gRows = Math.max(2, Math.ceil(H / CELL));
  const gc = gCols * gRows;
  if (gCnt.length !== gc) {
    gCnt = new Float32Array(gc);
    gVx = new Float32Array(gc);
    gVy = new Float32Array(gc);
  }
  sand.geoReady = false;
  traceCache.clear();
}

// ---------------------------------------------------------------------------
// 4. Geometry & Hilbert spatial congruence helpers
// ---------------------------------------------------------------------------
const traceCache = new Map();
let _traceLens = new Float32Array(128);

function traceInto(segs, count, start) {
  const m = segs.length;
  if (count <= 0 || !m) return start;
  if (m > _traceLens.length) _traceLens = new Float32Array(m * 2);
  const key = `${act}:${idleIdx}:${start}:${count}:${m}`;
  let cnts = traceCache.get(key);
  if (!cnts) {
    cnts = new Int32Array(m);
    let total = 0;
    for (let i = 0; i < m; i++) {
      const sg = segs[i];
      const dx = sg[2] - sg[0], dy = sg[3] - sg[1];
      const l = Math.sqrt(dx * dx + dy * dy) + 0.35;
      _traceLens[i] = l;
      total += l;
    }
    total = total || 1;
    let si = 0, base = 0;
    for (let j = 0; j < count; j++) {
      const d = ((j + 0.5) / count) * total;
      while (si < m - 1 && base + _traceLens[si] < d) base += _traceLens[si++];
      cnts[si]++;
    }
    traceCache.set(key, cnts);
  }
  let idx = start;
  for (let i = 0; i < m; i++) {
    const c = cnts[i];
    if (!c) continue;
    const sg = segs[i];
    const x0 = sg[0], y0 = sg[1], dx = sg[2] - x0, dy = sg[3] - y0, al0 = sg[4], c0 = sg[5];
    const invC = 1 / c;
    for (let k = 0; k < c; k++) {
      const u = (k + 0.5) * invC;
      SX[idx] = x0 + dx * u;
      SY[idx] = y0 + dy * u;
      SA[idx] = al0;
      SC[idx] = c0;
      idx++;
    }
  }
  return idx;
}

function fillRemainder(s) {
  const used = Math.max(1, s);
  for (let i = s; i < N; i++) {
    const k = i % used;
    SX[i] = SX[k];
    SY[i] = SY[k];
    SA[i] = SA[k];
    SC[i] = SC[k];
  }
}

function hilbert10(x, y) {
  let d = 0;
  for (let s = 512; s > 0; s >>= 1) {
    const rx = (x & s) ? 1 : 0;
    const ry = (y & s) ? 1 : 0;
    d += s * s * ((3 * rx) ^ ry);
    if (ry === 0) {
      if (rx === 1) { x = 1023 - x; y = 1023 - y; }
      const t = x; x = y; y = t;
    }
  }
  return d;
}

function hilbertOrder(xs, ys, out) {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (let i = 0; i < N; i++) {
    const x = xs[i], y = ys[i];
    if (x < x0) x0 = x; if (x > x1) x1 = x;
    if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  const ix = 1023 / Math.max(1, x1 - x0);
  const iy = 1023 / Math.max(1, y1 - y0);
  for (let i = 0; i < N; i++) {
    let qx = ((xs[i] - x0) * ix) | 0;
    if (qx < 0) qx = 0; else if (qx > 1023) qx = 1023;
    let qy = ((ys[i] - y0) * iy) | 0;
    if (qy < 0) qy = 0; else if (qy > 1023) qy = 1023;
    rKeys[i] = hilbert10(qx, qy);
    rIdx[i] = i;
  }
  // Pass 1: low 10 bits
  rCnt.fill(0);
  for (let i = 0; i < N; i++) rCnt[rKeys[i] & 1023]++;
  let sum = 0;
  for (let b = 0; b < 1024; b++) { const c = rCnt[b]; rCnt[b] = sum; sum += c; }
  for (let i = 0; i < N; i++) {
    const k = rKeys[i], dst = rCnt[k & 1023]++;
    rKeys2[dst] = k;
    rIdx2[dst] = rIdx[i];
  }
  // Pass 2: high 10 bits
  rCnt.fill(0);
  for (let i = 0; i < N; i++) rCnt[(rKeys2[i] >>> 10) & 1023]++;
  sum = 0;
  for (let b = 0; b < 1024; b++) { const c = rCnt[b]; rCnt[b] = sum; sum += c; }
  for (let i = 0; i < N; i++) {
    const dst = rCnt[(rKeys2[i] >>> 10) & 1023]++;
    out[dst] = rIdx2[i];
  }
}

// ---------------------------------------------------------------------------
// 5. IDLE GEOMETRIC & FLORAL FORMATIONS (10 complex animated 3D sculptures, 9s each)
// ---------------------------------------------------------------------------

let _cx = 0, _cy = 0, _S = 1, _persp = 3.6;
let _r00 = 1, _r01 = 0, _r02 = 0;
let _r10 = 0, _r11 = 1, _r12 = 0;
let _r20 = 0, _r21 = 0, _r22 = 1;

function setCam3D(cx, cy, S, yaw, pitch, roll = 0, persp = 3.6) {
  _cx = cx; _cy = cy; _S = S; _persp = persp;
  const cyw = Math.cos(yaw), syw = Math.sin(yaw);
  const cp = Math.cos(pitch), spn = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  _r00 = cyw * cr;
  _r01 = -cyw * sr;
  _r02 = syw;
  _r10 = spn * syw * cr + cp * sr;
  _r11 = -spn * syw * sr + cp * cr;
  _r12 = -spn * cyw;
  _r20 = -cp * syw * cr + spn * sr;
  _r21 = cp * syw * sr + spn * cr;
  _r22 = cp * cyw;
}

function put3D(s, x, y, z, baseAlpha, accent, depthK = 0.62) {
  if (s >= N) return s;
  const x1 = _r00 * x + _r01 * y + _r02 * z;
  const y1 = _r10 * x + _r11 * y + _r12 * z;
  const z1 = _r20 * x + _r21 * y + _r22 * z;
  const denom = _persp - z1 > 0.65 ? _persp - z1 : 0.65;
  const sc = (_persp / denom) * _S;
  let df = 0.54 + z1 * 0.50;
  if (df < 0.14) df = 0.14; else if (df > 1.08) df = 1.08;
  let a = baseAlpha * (1 - depthK + depthK * df);
  if (a < 0.10) a = 0.10; else if (a > 1.15) a = 1.15;
  SX[s] = _cx + x1 * sc;
  SY[s] = _cy - y1 * sc;
  SA[s] = a;
  SC[s] = accent;
  return s + 1;
}

function seg3D(s, count, ax, ay, az, bx, by, bz, alpha, accent, depthK = 0.62) {
  if (count <= 0 || s >= N) return s;
  const tx = bx - ax, ty = by - ay, tz = bz - az;
  const inv = 1 / count;
  for (let k = 0; k < count && s < N; k++) {
    const u = (k + 0.5) * inv;
    s = put3D(s, ax + tx * u, ay + ty * u, az + tz * u, alpha, accent, depthK);
  }
  return s;
}

function rotLocal(x, y, z, yaw, pitch, roll = 0) {
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const xr = x * cr - y * sr, yr = x * sr + y * cr;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const x1 = xr * cy + z * sy, z1 = -xr * sy + z * cy;
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  _lx = x1;
  _ly = yr * cp - z1 * sp;
  _lz = yr * sp + z1 * cp;
}
let _lx = 0, _ly = 0, _lz = 0;

// Precomputed Platonic Icosahedron + Dual Dodecahedron unit tables
const ICOSA = (() => {
  const phi = (1 + Math.sqrt(5)) * 0.5;
  const inv = 1 / Math.hypot(1, phi);
  const a = inv, b = phi * inv;
  const V = [
    [0, a, b], [0, -a, b], [0, a, -b], [0, -a, -b],
    [a, b, 0], [-a, b, 0], [a, -b, 0], [-a, -b, 0],
    [b, 0, a], [b, 0, -a], [-b, 0, a], [-b, 0, -a],
  ];
  const E = [];
  const adj = Array.from({ length: 12 }, () => new Set());
  for (let i = 0; i < 12; i++) {
    for (let j = i + 1; j < 12; j++) {
      const dx = V[i][0] - V[j][0], dy = V[i][1] - V[j][1], dz = V[i][2] - V[j][2];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > 1.0 && d2 < 1.25) {
        E.push([i, j]);
        adj[i].add(j);
        adj[j].add(i);
      }
    }
  }
  const F = [], DV = [];
  for (let i = 0; i < 12; i++) {
    for (let j = i + 1; j < 12; j++) {
      if (!adj[i].has(j)) continue;
      for (let k = j + 1; k < 12; k++) {
        if (adj[i].has(k) && adj[j].has(k)) {
          F.push([i, j, k]);
          const cx = V[i][0] + V[j][0] + V[k][0];
          const cy = V[i][1] + V[j][1] + V[k][1];
          const cz = V[i][2] + V[j][2] + V[k][2];
          const l = Math.hypot(cx, cy, cz) || 1;
          DV.push([cx / l, cy / l, cz / l]);
        }
      }
    }
  }
  const DE = [];
  for (let f1 = 0; f1 < F.length; f1++) {
    for (let f2 = f1 + 1; f2 < F.length; f2++) {
      const A = F[f1], B = F[f2];
      let sh = 0;
      if (A[0] === B[0] || A[0] === B[1] || A[0] === B[2]) sh++;
      if (A[1] === B[0] || A[1] === B[1] || A[1] === B[2]) sh++;
      if (A[2] === B[0] || A[2] === B[1] || A[2] === B[2]) sh++;
      if (sh === 2) DE.push([f1, f2]);
    }
  }
  return { V, E, F, DV, DE };
})();

// Precomputed 4D Hypercube (Tesseract) unit tables (16 vertices, 32 edges, 24 faces)
const TESS = (() => {
  const V = [];
  for (let i = 0; i < 16; i++) {
    V.push([(i & 1) ? 1 : -1, (i & 2) ? 1 : -1, (i & 4) ? 1 : -1, (i & 8) ? 1 : -1]);
  }
  const E = [];
  for (let i = 0; i < 16; i++) {
    for (let b = 0; b < 4; b++) {
      const j = i ^ (1 << b);
      if (i < j) E.push([i, j]);
    }
  }
  const F = [];
  const quad = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let a = 0; a < 4; a++) {
    for (let b = a + 1; b < 4; b++) {
      const fx = [];
      for (let d = 0; d < 4; d++) if (d !== a && d !== b) fx.push(d);
      for (let s0 = -1; s0 <= 1; s0 += 2) {
        for (let s1 = -1; s1 <= 1; s1 += 2) {
          F.push(quad.map(([ua, ub]) => {
            const p = [0, 0, 0, 0];
            p[a] = ua; p[b] = ub; p[fx[0]] = s0; p[fx[1]] = s1;
            return p;
          }));
        }
      }
    }
  }
  return { V, E, F };
})();

// Precomputed Stella Octangula + inner intersection Octahedron (12 + 12 = 24 edges)
const STELLA_EDGES = (() => {
  const T1 = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];
  const T2 = [[-1, -1, -1], [-1, 1, 1], [1, -1, 1], [1, 1, -1]];
  const OCT = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const inv = 1 / Math.sqrt(3);
  const out = [];
  for (const T of [T1, T2]) {
    for (let i = 0; i < 4; i++) {
      for (let j = i + 1; j < 4; j++) {
        out.push([
          T[i][0] * inv, T[i][1] * inv, T[i][2] * inv,
          T[j][0] * inv, T[j][1] * inv, T[j][2] * inv,
        ]);
      }
    }
  }
  for (let i = 0; i < 6; i++) {
    for (let j = i + 1; j < 6; j++) {
      // Orthogonal axis pairs (skip antipodal pairs whose sum is 0)
      if (OCT[i][0] + OCT[j][0] !== 0 || OCT[i][1] + OCT[j][1] !== 0 || OCT[i][2] + OCT[j][2] !== 0) {
        out.push([
          OCT[i][0] * inv, OCT[i][1] * inv, OCT[i][2] * inv,
          OCT[j][0] * inv, OCT[j][1] * inv, OCT[j][2] * inv,
        ]);
      }
    }
  }
  return out;
})();

// Idle 0 (Geometric) · Breathing Stellated Icosahedron & Counter-Rotating Dual Dodecahedron
function icosaDodecaSlots(t) {
  setCam3D(G.cx, G.cy, G.S, t * 0.23, 0.36 + Math.sin(t * 0.41) * 0.22, t * 0.09, 3.5);
  const R = 0.77;
  const nEdges = Math.round(N * 0.24);
  const nStell = Math.round(N * 0.40);
  const nDual = Math.round(N * 0.22);
  let s = 0;

  // 1. 30 twin-rail primary icosahedral beams
  const perRail = Math.max(2, Math.floor(nEdges / 60));
  for (let i = 0; i < 30; i++) {
    const [ia, ib] = ICOSA.E[i];
    const A = ICOSA.V[ia], B = ICOSA.V[ib];
    s = seg3D(s, perRail, A[0] * R, A[1] * R, A[2] * R, B[0] * R, B[1] * R, B[2] * R, 0.94, 0, 0.62);
    const r2 = R * 0.962;
    s = seg3D(s, perRail, A[0] * r2, A[1] * r2, A[2] * r2, B[0] * r2, B[1] * r2, B[2] * r2, 0.56, 0, 0.65);
  }

  // 2. 20 breathing stellated pyramid faces (3 apex ridges + 3 inset chevron contours per face)
  const perSeg = Math.max(2, Math.floor(nStell / 120));
  for (let f = 0; f < 20; f++) {
    const [i0, i1, i2] = ICOSA.F[f];
    const V0 = ICOSA.V[i0], V1 = ICOSA.V[i1], V2 = ICOSA.V[i2];
    const nm = ICOSA.DV[f];
    // Harmonic stellation wave: flares out to star peaks (1.02) and excavates inward (0.51)
    const wave = Math.sin(t * 1.18 - nm[1] * 1.35 + nm[0] * 0.45);
    const apexR = R * (0.98 + 0.33 * wave);
    const ax = nm[0] * apexR, ay = nm[1] * apexR, az = nm[2] * apexR;
    const tipAcc = clamp((wave - 0.52) * 1.9, 0, 0.88);
    const p0x = V0[0] * R, p0y = V0[1] * R, p0z = V0[2] * R;
    const p1x = V1[0] * R, p1y = V1[1] * R, p1z = V1[2] * R;
    const p2x = V2[0] * R, p2y = V2[1] * R, p2z = V2[2] * R;

    s = seg3D(s, perSeg, p0x, p0y, p0z, ax, ay, az, 0.82, tipAcc, 0.64);
    s = seg3D(s, perSeg, p1x, p1y, p1z, ax, ay, az, 0.82, tipAcc, 0.64);
    s = seg3D(s, perSeg, p2x, p2y, p2z, ax, ay, az, 0.82, tipAcc, 0.64);

    // Mid-slope triangular facet contour at 54% height
    const k = 0.54;
    const m0x = lerp(p0x, ax, k), m0y = lerp(p0y, ay, k), m0z = lerp(p0z, az, k);
    const m1x = lerp(p1x, ax, k), m1y = lerp(p1y, ay, k), m1z = lerp(p1z, az, k);
    const m2x = lerp(p2x, ax, k), m2y = lerp(p2y, ay, k), m2z = lerp(p2z, az, k);
    s = seg3D(s, perSeg, m0x, m0y, m0z, m1x, m1y, m1z, 0.42, tipAcc * 0.5, 0.66);
    s = seg3D(s, perSeg, m1x, m1y, m1z, m2x, m2y, m2z, 0.42, tipAcc * 0.5, 0.66);
    s = seg3D(s, perSeg, m2x, m2y, m2z, m0x, m0y, m0z, 0.42, tipAcc * 0.5, 0.66);
  }

  // 3. Inner counter-rotating copper-orange Dual Dodecahedron (30 pentagonal-cage edges)
  const rIn = 0.41 * (1 - 0.14 * Math.sin(t * 1.18));
  const ywIn = -t * 0.62, ptIn = -0.44 + Math.cos(t * 0.52) * 0.28, rlIn = -t * 0.24;
  const perDual = Math.max(3, Math.floor(nDual / 30));
  for (let e = 0; e < 30; e++) {
    const [fa, fb] = ICOSA.DE[e];
    const A = ICOSA.DV[fa], B = ICOSA.DV[fb];
    rotLocal(A[0] * rIn, A[1] * rIn, A[2] * rIn, ywIn, ptIn, rlIn);
    const ax = _lx, ay = _ly, az = _lz;
    rotLocal(B[0] * rIn, B[1] * rIn, B[2] * rIn, ywIn, ptIn, rlIn);
    s = seg3D(s, perDual, ax, ay, az, _lx, _ly, _lz, 0.98, 1, 0.36);
  }

  // 4. Two orthogonal precessing celestial gimbal rings with traveling copper beacons
  const rem = Math.max(0, N - s);
  const perRing = Math.floor(rem * 0.5);
  for (let rg = 0; rg < 2; rg++) {
    const cnt = rg === 0 ? perRing : N - s;
    const rG = rg === 0 ? 0.965 : 0.935;
    const gYaw = rg === 0 ? -t * 0.34 : t * 0.29 + 1.1;
    const gPitch = rg === 0 ? 0.52 : -0.98;
    const beacon = ((t * (rg === 0 ? 0.28 : -0.24)) % 1 + 1) % 1;
    for (let j = 0; j < cnt && s < N; j++) {
      const f = j / cnt;
      const th = f * TAU;
      const tick = (j % 18 === 0) ? 0.024 : 0;
      const lx = Math.cos(th) * (rG + tick), ly = Math.sin(th) * (rG + tick);
      rotLocal(lx, ly, 0, gYaw, gPitch, 0);
      let df = Math.abs(f - beacon);
      if (df > 0.5) df = 1 - df;
      const isPulse = df < 0.045 ? 1 : 0;
      s = put3D(s, _lx, _ly, _lz, isPulse ? 1.05 : (tick ? 0.72 : 0.38), isPulse, 0.62);
    }
  }
  fillRemainder(s);
}

// Idle 1 (Flower) · Sacred Pompon Dahlia — 5-tier cupped involute corolla (60 sculpted petals)
const DAHLIA_TIERS = [
  { count: 8, r0: 0.06, len: 0.26, w: 0.095, open: 0.30, cup: 0.92, share: 0.12, alpha: 0.98 },
  { count: 10, r0: 0.10, len: 0.42, w: 0.138, open: 0.54, cup: 0.84, share: 0.17, alpha: 0.92 },
  { count: 12, r0: 0.14, len: 0.57, w: 0.176, open: 0.78, cup: 0.76, share: 0.21, alpha: 0.84 },
  { count: 14, r0: 0.18, len: 0.70, w: 0.212, open: 1.00, cup: 0.66, share: 0.24, alpha: 0.74 },
  { count: 16, r0: 0.22, len: 0.79, w: 0.242, open: 1.21, cup: 0.56, share: 0.26, alpha: 0.62 },
];

function dahliaSlots(t) {
  setCam3D(G.cx, G.cy + G.S * 0.04, G.S, t * 0.14, 0.78 + Math.sin(t * 0.46) * 0.09, 0, 3.6);
  const tiers = DAHLIA_TIERS;
  const nBud = Math.round(N * 0.13);
  const nPetals = N - nBud;
  const pulseWave = ((t * 0.24) % 1 + 1) % 1;
  let s = 0;

  // Evaluate 3D point on a cupped boat-involute Dahlia petal
  let _dpx = 0, _dpy = 0, _dpz = 0;
  const evalPetal = (cph, sph, r0, len, wMax, sop, cop, cupK, f, v) => {
    const wf = wMax * Math.sin(Math.pow(f < 0 ? 0 : f > 1 ? 1 : f, 0.70) * Math.PI) * (1 - 0.18 * f);
    const lat = v * wf * (1 - 0.24 * v * v);
    const arch = Math.sin(f * Math.PI);
    const cupH = (v * v) * wMax * cupK * arch;
    const rad = r0 + f * len * sop + 0.07 * len * arch * cop - cupH * cop * 0.52;
    const y = -0.06 + f * len * cop + 0.09 * len * arch * sop + cupH * sop * 0.92;
    _dpx = cph * rad - sph * lat;
    _dpy = y;
    _dpz = sph * rad + cph * lat;
  };

  let allocated = 0;
  for (let ti = 0; ti < tiers.length; ti++) {
    const tr = tiers[ti];
    const tBudget = ti === tiers.length - 1 ? nPetals - allocated : Math.round(nPetals * tr.share);
    allocated += tBudget;
    const perP = Math.max(5, Math.floor(tBudget / tr.count));
    const bloomMod = Math.sin(t * 1.22 - ti * 0.52);
    const open = tr.open + (0.08 + ti * 0.018) * bloomMod;
    const sop = Math.sin(open), cop = Math.cos(open);
    const cupK = tr.cup * (1 - 0.12 * bloomMod);
    const tierNorm = (ti + 0.7) / tiers.length;
    let dp = Math.abs(tierNorm - pulseWave);
    if (dp > 0.5) dp = 1 - dp;
    const tipGlow = clamp(1 - dp / 0.14, 0, 1);

    for (let p = 0; p < tr.count; p++) {
      // Interleaved golden/alternating phyllotactic phase so petals nestle in tier valleys
      const phi = ((p + ti * 0.5 + (ti >= 2 ? 0.19 * ti : 0)) / tr.count) * TAU;
      const cph = Math.cos(phi), sph = Math.sin(phi);
      const cnt = (ti === tiers.length - 1 && p === tr.count - 1) ? Math.max(0, nPetals - s) : perP;
      const nRim = Math.max(2, Math.round(cnt * 0.68));
      const nVein = Math.max(0, cnt - nRim);
      const invHalfRim = 1 / Math.max(1, nRim >> 1);
      const invThirdVein = 1 / Math.max(1, Math.ceil(nVein / 3));

      // Crisp left & right curled involute margins
      for (let j = 0; j < nRim && s < nPetals; j++) {
        const side = (j & 1) ? 1 : -1;
        const f = ((j >> 1) + 0.5) * invHalfRim;
        evalPetal(cph, sph, tr.r0, tr.len, tr.w, sop, cop, cupK, f, side);
        const acc = f > 0.68 ? tipGlow * ((f - 0.68) / 0.32) * 0.9 : 0;
        s = put3D(s, _dpx, _dpy, _dpz, tr.alpha, acc, 0.58);
      }

      // 3 longitudinal scoop veins inside the petal trough
      for (let j = 0; j < nVein && s < nPetals; j++) {
        const v = ((j % 3) - 1) * 0.44;
        const f = (((j / 3) | 0) + 0.5) * invThirdVein;
        evalPetal(cph, sph, tr.r0, tr.len, tr.w, sop, cop, cupK, f, v);
        s = put3D(s, _dpx, _dpy, _dpz, tr.alpha * 0.44, 0, 0.62);
      }
    }
  }

  // Tightly spiraled copper-orange Fermat floret bud crown
  const rem = N - s;
  const invRem = 1 / Math.max(1, rem);
  for (let i = 0; i < rem; i++) {
    const u = (i + 0.5) * invRem;
    const r = Math.sqrt(u) * 0.17 * (1 + 0.06 * Math.sin(t * 2.2 - u * 5));
    const th = i * 2.39996323 + t * 0.25;
    const y = 0.14 * (1 - u * 0.62) + 0.018 * Math.cos(i * 0.9 + t * 2.8);
    s = put3D(s, Math.cos(th) * r, y, Math.sin(th) * r, 0.82 + 0.22 * (1 - u), 1, 0.34);
  }
  fillRemainder(s);
}

// Idle 2 (Geometric) · 4D Hypercube (Tesseract) Stereographic Clifford Double-Rotation
function tesseractSlots(t) {
  setCam3D(G.cx, G.cy, G.S, t * 0.19, 0.34 + Math.sin(t * 0.33) * 0.18, t * 0.07, 3.6);
  const aXW = t * 0.52, cXW = Math.cos(aXW), sXW = Math.sin(aXW);
  const aYZ = t * 0.33, cYZ = Math.cos(aYZ), sYZ = Math.sin(aYZ);
  const aZW = Math.sin(t * 0.39) * 0.46, cZW = Math.cos(aZW), sZW = Math.sin(aZW);

  let _tx3 = 0, _ty3 = 0, _tz3 = 0, _tw4 = 0;
  const map4D = (x, y, z, w) => {
    // Soft S^3 Clifford arch ballooning keeps inner/outer cell windows sculpturally bowed
    const r4 = Math.sqrt(x * x + y * y + z * z + w * w) || 1;
    const b = 0.64 + 0.72 / r4;
    const xb = x * b, yb = y * b, zb = z * b, wb = w * b;
    // XW 4D inversion + YZ Clifford rotation + ZW tilt
    const x1 = xb * cXW - wb * sXW;
    const w1 = xb * sXW + wb * cXW;
    const y1 = yb * cYZ - zb * sYZ;
    const z1 = yb * sYZ + zb * cYZ;
    const z2 = z1 * cZW - w1 * sZW;
    const w2 = z1 * sZW + w1 * cZW;
    const s4 = 1.36 / (3.55 - w2);
    _tx3 = x1 * s4;
    _ty3 = y1 * s4;
    _tz3 = z2 * s4;
    _tw4 = w2;
  };

  const nBeams = Math.round(N * 0.48);
  const nPanes = Math.round(N * 0.38);
  let s = 0;

  // 1. 32 twin-rail 4D structural beams (glow copper-orange through the +W 4D hyperslice)
  const perEdge = Math.max(4, Math.floor(nBeams / 32));
  const invHalfEdge = 1 / Math.max(1, perEdge >> 1);
  for (let e = 0; e < 32; e++) {
    const [ia, ib] = TESS.E[e];
    const A = TESS.V[ia], B = TESS.V[ib];
    const a0 = A[0], a1 = A[1], a2 = A[2], a3 = A[3];
    const d0 = B[0] - a0, d1 = B[1] - a1, d2 = B[2] - a2, d3 = B[3] - a3;
    for (let j = 0; j < perEdge && s < nBeams; j++) {
      const rail = (j & 1) ? 0.962 : 1.0;
      const u = ((j >> 1) + 0.5) * invHalfEdge;
      map4D((a0 + d0 * u) * rail, (a1 + d1 * u) * rail, (a2 + d2 * u) * rail, (a3 + d3 * u) * rail);
      const wRot = _tw4;
      const acc = clamp((wRot - 0.36) / 0.95, 0, 1);
      const al0 = (rail === 1.0 ? 0.95 : 0.58) * clamp(0.68 + wRot * 0.18, 0.38, 1.05);
      s = put3D(s, _tx3, _ty3, _tz3, al0, acc, 0.56);
    }
  }

  // 2. 24 recessed 4D square cell window frames (96 warped Clifford window edges)
  const perFrameEdge = Math.max(2, Math.floor(nPanes / 96));
  const invFE = 1 / perFrameEdge;
  const inset = 0.64;
  for (let f = 0; f < 24; f++) {
    const Q = TESS.F[f];
    const cx4 = (Q[0][0] + Q[2][0]) * 0.5;
    const cy4 = (Q[0][1] + Q[2][1]) * 0.5;
    const cz4 = (Q[0][2] + Q[2][2]) * 0.5;
    const cw4 = (Q[0][3] + Q[2][3]) * 0.5;
    for (let side = 0; side < 4; side++) {
      const C0 = Q[side], C1 = Q[(side + 1) & 3];
      const ax4 = lerp(cx4, C0[0], inset), ay4 = lerp(cy4, C0[1], inset), az4 = lerp(cz4, C0[2], inset), aw4 = lerp(cw4, C0[3], inset);
      const dx4 = lerp(cx4, C1[0], inset) - ax4, dy4 = lerp(cy4, C1[1], inset) - ay4, dz4 = lerp(cz4, C1[2], inset) - az4, dw4 = lerp(cw4, C1[3], inset) - aw4;
      for (let j = 0; j < perFrameEdge && s < nBeams + nPanes; j++) {
        const u = (j + 0.5) * invFE;
        map4D(ax4 + dx4 * u, ay4 + dy4 * u, az4 + dz4 * u, aw4 + dw4 * u);
        const acc = clamp((_tw4 - 0.62) / 0.85, 0, 0.85);
        s = put3D(s, _tx3, _ty3, _tz3, 0.36 + 0.16 * acc, acc, 0.64);
      }
    }
  }

  // 3. 16 precision 3D vertex gimbal micro-rings
  const rem = N - s;
  const perV = Math.max(4, Math.floor(rem / 16));
  for (let v = 0; v < 16; v++) {
    const P = TESS.V[v];
    map4D(P[0], P[1], P[2], P[3]);
    const vx0 = _tx3, vy0 = _ty3, vz0 = _tz3, wRot = _tw4;
    const rRing = 0.030 * clamp(0.85 + wRot * 0.18, 0.55, 1.25);
    const acc = clamp((wRot - 0.25) / 0.85, 0, 1);
    const cnt = v === 15 ? N - s : perV;
    const invCnt = TAU / Math.max(1, cnt);
    for (let j = 0; j < cnt && s < N; j++) {
      const th = j * invCnt + t * 1.4;
      const c = Math.cos(th), sn = Math.sin(th);
      const ox = (v & 1) ? c * rRing : c * rRing * 0.7;
      const oy = (v & 2) ? sn * rRing : c * rRing * 0.7;
      const oz = sn * rRing;
      s = put3D(s, vx0 + ox, vy0 + oy, vz0 + oz, 0.88, acc, 0.45);
    }
  }
  fillRemainder(s);
}

// Idle 3 (Flower) · Architectural Passionflower (Passiflora) — Star Perianth, 72-Ray Corona & Stamen Astrolabe
function passifloraSlots(t) {
  setCam3D(G.cx, G.cy + G.S * 0.05, G.S, t * 0.13, 0.74 + Math.sin(t * 0.44) * 0.09, 0, 3.6);
  const nPerianth = Math.round(N * 0.38);
  const nCorona = Math.round(N * 0.35);
  const nColumn = N - nPerianth - nCorona;
  let s = 0;

  // 1. 10-point star perianth: 5 outer awn-tipped sepals + 5 inner arched petals
  let _px0 = 0, _py0 = 0, _pz0 = 0;
  const evalTepal = (cph, sph, isPetal, sop, cop, f, v) => {
    const len = isPetal ? 0.84 : 0.92;
    const wMax = isPetal ? 0.195 : 0.175;
    const taper = isPetal ? Math.sin(Math.pow(f, 0.74) * Math.PI) : Math.sin(Math.pow(f, 0.66) * Math.PI) * (1 - 0.22 * f * f);
    const lat = v * wMax * taper;
    const arch = Math.sin(f * Math.PI);
    const keel = (1 - Math.abs(v)) * 0.028 * arch;
    const rad = 0.13 + f * len * sop + 0.06 * arch * cop;
    const y = -0.08 + f * len * cop + 0.08 * arch * sop + keel - (isPetal ? 0 : 0.03);
    _px0 = cph * rad - sph * lat;
    _py0 = y;
    _pz0 = sph * rad + cph * lat;
  };

  const perTepal = Math.floor(nPerianth / 10);
  const openPetal = 1.18 + 0.11 * Math.sin(t * 1.12 - 0.55);
  const openSepal = 1.28 + 0.10 * Math.sin(t * 1.12);
  const sopP = Math.sin(openPetal), copP = Math.cos(openPetal);
  const sopS = Math.sin(openSepal), copS = Math.cos(openSepal);

  for (let k = 0; k < 10; k++) {
    const isPetal = (k & 1) === 1;
    const phi = (k / 10) * TAU;
    const cph = Math.cos(phi), sph = Math.sin(phi);
    const sop = isPetal ? sopP : sopS, cop = isPetal ? copP : copS;
    const cnt = k === 9 ? nPerianth - s : perTepal;
    const nRim = Math.round(cnt * 0.66);
    const nVein = cnt - nRim;
    const baseAl = isPetal ? 0.86 : 0.68;
    const invHalfRim = 1 / Math.max(1, nRim >> 1);
    const invThirdVein = 1 / Math.max(1, Math.ceil(nVein / 3));

    for (let j = 0; j < nRim && s < nPerianth; j++) {
      const side = (j & 1) ? 1 : -1;
      const f = ((j >> 1) + 0.5) * invHalfRim;
      evalTepal(cph, sph, isPetal, sop, cop, f, side);
      s = put3D(s, _px0, _py0, _pz0, baseAl, 0, 0.60);
    }
    for (let j = 0; j < nVein && s < nPerianth; j++) {
      const v = ((j % 3) - 1) * 0.45;
      const f = (((j / 3) | 0) + 0.5) * invThirdVein;
      evalTepal(cph, sph, isPetal, sop, cop, f, v);
      s = put3D(s, _px0, _py0, _pz0, baseAl * 0.42, 0, 0.64);
    }
  }

  // 2. Iconic 72-ray wavy corona halo with banded luminosity & azimuthal wave
  const nRays = 72;
  const perRay = Math.max(4, Math.floor(nCorona / nRays));
  for (let r = 0; r < nRays; r++) {
    const phi0 = (r / nRays) * TAU;
    const cnt = r === nRays - 1 ? (nPerianth + nCorona - s) : perRay;
    const lenR = 0.50 + 0.04 * Math.sin(r * 2.0944);
    const invCnt = 1 / Math.max(1, cnt);
    const ph3 = phi0 * 3 - t * 2.6;
    const ph5 = phi0 * 5 - t * 1.9;
    for (let j = 0; j < cnt && s < nPerianth + nCorona; j++) {
      const f = (j + 0.5) * invCnt;
      const phi = phi0 + Math.sin(f * 13.5 + ph3) * 0.022 * f;
      const rad = 0.145 + f * lenR;
      const waveY = 0.03 + 0.065 * Math.sin(f * Math.PI) + 0.032 * Math.sin(ph5 + f * 3.2) * f;
      const cph = Math.cos(phi), sph = Math.sin(phi);
      const band = f < 0.16 ? 0.96 : (f < 0.42 ? 0.34 : (0.55 + 0.45 * f));
      const tipAcc = f > 0.86 ? (f - 0.86) * (0.65 / 0.14) : 0;
      s = put3D(s, cph * rad, waveY, sph * rad, band, tipAcc, 0.56);
    }
  }

  // 3. Central Androgynophore column + 5 orbiting copper-anther T-stamens + ovary + 3 club stigmas
  const nColShaft = Math.round(nColumn * 0.22);
  const nStamens = Math.round(nColumn * 0.40);
  const nOvary = Math.round(nColumn * 0.14);

  const invColRows = 1 / Math.max(1, Math.ceil(nColShaft / 6));
  for (let i = 0; i < nColShaft && s < N; i++) {
    const flute = i % 6;
    const f = (((i / 6) | 0) + 0.5) * invColRows;
    const phi = (flute / 6) * TAU + f * 0.8 + t * 0.35;
    const rad = 0.048 * (1 - 0.25 * Math.sin(f * Math.PI));
    s = put3D(s, Math.cos(phi) * rad, -0.02 + f * 0.32, Math.sin(phi) * rad, 0.84, f > 0.8 ? 0.6 : 0, 0.48);
  }

  const rotSt = t * 0.34;
  const perSt = Math.max(6, Math.floor(nStamens / 5));
  for (let k = 0; k < 5; k++) {
    const phi = (k / 5) * TAU + rotSt;
    const cph = Math.cos(phi), sph = Math.sin(phi);
    const nArm = Math.floor(perSt * 0.48);
    const nAnther = perSt - nArm;
    for (let j = 0; j < nArm && s < N; j++) {
      const f = (j + 0.5) / nArm;
      const rad = 0.045 + f * 0.29;
      const y = 0.25 + 0.045 * Math.sin(f * Math.PI) - 0.04 * f * f;
      s = put3D(s, cph * rad, y, sph * rad, 0.90, 0, 0.46);
    }
    const tipX = cph * 0.335, tipY = 0.21, tipZ = sph * 0.335;
    const tx = -sph, tz = cph;
    const tiltA = Math.sin(t * 1.8 + k * 1.25) * 0.22;
    const invHalfAn = 1 / Math.max(1, nAnther >> 1);
    for (let j = 0; j < nAnther && s < N; j++) {
      const rail = (j & 1) ? 0.014 : -0.014;
      const u = (((j >> 1) + 0.5) * invHalfAn) * 2 - 1;
      const bar = u * 0.088;
      s = put3D(s, tipX + tx * bar + cph * rail, tipY + bar * tiltA, tipZ + tz * bar + sph * rail, 1.0, 1, 0.30);
    }
  }

  const invOv = 1 / Math.max(1, nOvary);
  for (let i = 0; i < nOvary && s < N; i++) {
    const u = (i + 0.5) * invOv;
    const yLoc = 1 - 2 * u;
    const rSph = Math.sqrt(Math.max(0, 1 - yLoc * yLoc)) * 0.078;
    const th = i * 2.39996323 + t * 0.4;
    s = put3D(s, Math.cos(th) * rSph, 0.33 + yLoc * 0.078, Math.sin(th) * rSph, 0.86, 0.35, 0.44);
  }

  const rem = N - s;
  const perSg = Math.max(6, Math.floor(rem / 3));
  const rotSg = -t * 0.26 + 0.4;
  for (let k = 0; k < 3; k++) {
    const phi = (k / 3) * TAU + rotSg;
    const cph = Math.cos(phi), sph = Math.sin(phi);
    const cnt = k === 2 ? N - s : perSg;
    const nStem = Math.floor(cnt * 0.52);
    const nPad = cnt - nStem;
    for (let j = 0; j < nStem && s < N; j++) {
      const f = (j + 0.5) / Math.max(1, nStem);
      const rad = 0.03 + f * 0.23;
      const y = 0.38 + 0.11 * Math.sin(f * Math.PI * 0.72);
      s = put3D(s, cph * rad, y, sph * rad, 0.94, f * 0.6, 0.42);
    }
    const pxP = cph * 0.265, pyP = 0.465, pzP = sph * 0.265;
    const invPad = TAU / Math.max(1, nPad);
    for (let j = 0; j < nPad && s < N; j++) {
      const th = j * invPad;
      const rr = (j & 1) ? 0.044 : 0.024;
      const cth = Math.cos(th), sth = Math.sin(th);
      const ox = (-sph * cth + cph * sth * 0.5) * rr;
      const oy = sth * rr * 0.55;
      const oz = (cph * cth + sph * sth * 0.5) * rr;
      s = put3D(s, pxP + ox, pyP + oy, pzP + oz, 1.02, 1, 0.28);
    }
  }
  fillRemainder(s);
}

// Idle 4 (Geometric) · 3D Hopf Fibration — Nested Linked Villarceau Toroidal Circles
function hopfSlots(t) {
  setCam3D(G.cx, G.cy, G.S, t * 0.22, 0.52 + Math.sin(t * 0.37) * 0.24, Math.cos(t * 0.27) * 0.14, 3.6);
  const shells = [
    { fibers: 10, eta: 0.38 + 0.10 * Math.sin(t * 0.85), share: 0.20, alpha: 0.98, spd: 0.55 },
    { fibers: 18, eta: 0.77 + 0.09 * Math.sin(t * 0.85 - 0.85), share: 0.44, alpha: 0.82, spd: -0.38 },
    { fibers: 16, eta: 1.13 + 0.07 * Math.sin(t * 0.85 - 1.70), share: 0.36, alpha: 0.58, spd: 0.28 },
  ];
  const D = 1.60, SC_HOPF = 1.14;
  const wavePhi = ((t * 0.22) % 1 + 1) % 1;
  let s = 0, usedBudget = 0;

  for (let sh = 0; sh < shells.length; sh++) {
    const cfg = shells[sh];
    const budget = sh === shells.length - 1 ? N - usedBudget : Math.round(N * cfg.share);
    usedBudget += budget;
    const perFiber = Math.max(8, Math.floor(budget / cfg.fibers));
    const cEta = Math.cos(cfg.eta), sEta = Math.sin(cfg.eta);
    const phiDrift = t * 0.18 * (sh === 1 ? -1 : 1);
    const tSpd = t * cfg.spd;

    for (let f = 0; f < cfg.fibers; f++) {
      const fNorm = f / cfg.fibers;
      const phi = fNorm * TAU + phiDrift;
      const cnt = (sh === shells.length - 1 && f === cfg.fibers - 1) ? N - s : perFiber;
      let dPhi = Math.abs(fNorm - wavePhi);
      if (dPhi > 0.5) dPhi = 1 - dPhi;
      const isKeyFiber = (sh === 0 && f % 5 === 0) || dPhi < 0.065;
      const fiberAcc = sh === 0 && f % 5 === 0 ? 1 : clamp(1 - dPhi / 0.085, 0, 1);
      const baseAl = cfg.alpha * (isKeyFiber ? 1.08 : 1);
      const invCnt = 1 / Math.max(1, cnt);
      const fOff = f * 0.7 - t * 2.4;

      for (let j = 0; j < cnt && s < N; j++) {
        const u = j * invCnt;
        const psi = u * TAU + tSpd;
        const pp = phi + psi;
        const x1 = cEta * Math.cos(psi);
        const x2 = cEta * Math.sin(psi);
        const x3 = sEta * Math.cos(pp);
        const x4 = sEta * Math.sin(pp);
        const k = SC_HOPF / (D - x4);
        const pkt = 0.5 + 0.5 * Math.sin(u * TAU * 2 + fOff);
        const acc = Math.max(fiberAcc, sh === 1 && pkt > 0.93 ? (pkt - 0.93) * 14 : 0);
        s = put3D(s, x1 * k, x3 * k, x2 * k, baseAl * (0.72 + 0.28 * pkt), acc > 1 ? 1 : acc, 0.58);
      }
    }
  }
  fillRemainder(s);
}

// Idle 5 (Flower) · Japanese Spider Chrysanthemum (Kiku) — 64 Hook-Tipped Cascading Tubular Florets
const CHRY_WHORLS = [
  { count: 12, r0: 0.11, reach: 0.26, archH: 0.28, droop: -0.06, hookR: 0.046, curl: 3.3, share: 0.17, alpha: 0.98 },
  { count: 14, r0: 0.14, reach: 0.46, archH: 0.26, droop: 0.05, hookR: 0.054, curl: 3.1, share: 0.21, alpha: 0.90 },
  { count: 18, r0: 0.17, reach: 0.66, archH: 0.22, droop: 0.16, hookR: 0.060, curl: 2.9, share: 0.29, alpha: 0.80 },
  { count: 20, r0: 0.20, reach: 0.78, archH: 0.18, droop: 0.28, hookR: 0.066, curl: 2.8, share: 0.33, alpha: 0.68 },
];

function chrysanthemumSlots(t) {
  setCam3D(G.cx, G.cy + G.S * 0.04, G.S, t * 0.13, 0.62 + Math.sin(t * 0.43) * 0.10, 0, 3.6);
  const whorls = CHRY_WHORLS;
  const nDisc = Math.round(N * 0.15);
  const nRays = N - nDisc;
  const split = 0.78, invSplit = 1 / split, invTail = 1 / (1 - split);
  const kPi = Math.PI * 0.78;
  const sinKPi = Math.sin(kPi), cosKPi = Math.cos(kPi);
  const bloomPulse = ((t * 0.25) % 1 + 1) % 1;
  let s = 0, used = 0;

  for (let wi = 0; wi < whorls.length; wi++) {
    const wCfg = whorls[wi];
    const budget = wi === whorls.length - 1 ? nRays - used : Math.round(nRays * wCfg.share);
    used += budget;
    const perQ = Math.max(6, Math.floor(budget / wCfg.count));
    const curlBase = wCfg.curl + 0.52 * Math.sin(t * 1.25 - wi * 0.55);
    // Precompute whorl-constant J-hook join geometry
    const radEnd = wCfg.r0 + wCfg.reach;
    const yEnd = 0.02 + wCfg.archH * sinKPi - wCfg.droop;
    const dyDu = wCfg.archH * kPi * cosKPi - 2 * wCfg.droop;
    const ang0 = Math.atan2(dyDu, wCfg.reach);
    const sinA0 = Math.sin(ang0), cosA0 = Math.cos(ang0);

    for (let q = 0; q < wCfg.count; q++) {
      const phi = ((q + wi * 0.37) / wCfg.count) * TAU;
      const cph = Math.cos(phi), sph = Math.sin(phi);
      const swayPh = q * 1.3 + wi * 0.9;
      const curlLive = curlBase + 0.18 * Math.sin(t * 1.7 + q * 0.8);
      const cnt = (wi === whorls.length - 1 && q === wCfg.count - 1) ? Math.max(0, nRays - s) : perQ;
      const invHalfCnt = 1 / Math.max(1, cnt >> 1);
      const phS1 = t * 1.65 + swayPh, phS2 = t * 1.45 + swayPh;

      for (let j = 0; j < cnt && s < nRays; j++) {
        const side = (j & 1) ? 1 : -1;
        const f = ((j >> 1) + 0.5) * invHalfCnt;
        let rad, y;
        if (f <= split) {
          const u = f * invSplit;
          rad = wCfg.r0 + u * wCfg.reach;
          y = 0.02 + wCfg.archH * Math.sin(u * kPi) - wCfg.droop * u * u;
        } else {
          const ang = ang0 + (f - split) * invTail * curlLive;
          rad = radEnd + wCfg.hookR * (Math.sin(ang) - sinA0);
          y = yEnd + wCfg.hookR * (-Math.cos(ang) + cosA0);
        }
        const sway = Math.sin(phS1 - f * 3.2) * 0.024 * f;
        y += Math.cos(phS2 - f * 2.8) * 0.018 * f;
        const lat = side * 0.017 * (1 - 0.72 * f) + sway;

        let dp = Math.abs(((wi * 0.22 + f * 0.35) % 1) - bloomPulse);
        if (dp > 0.5) dp = 1 - dp;
        const hookAcc = f > 0.76 ? clamp(1 - dp / 0.16, 0, 1) * ((f - 0.76) * (1 / 0.24)) : 0;
        s = put3D(s, cph * rad - sph * lat, y, sph * rad + cph * lat, wCfg.alpha, hookAcc, 0.58);
      }
    }
  }

  // Convex central copper-orange Fermat-spiral tubular disc floret dome
  const rem = N - s;
  const invRem = 1 / Math.max(1, rem);
  for (let i = 0; i < rem; i++) {
    const u = (i + 0.5) * invRem;
    const r = Math.sqrt(u) * 0.185;
    const th = i * 2.39996323 - t * 0.22;
    const y = 0.13 * (1 - u * 0.75) + 0.015 * Math.sin(t * 2.5 + i * 0.7);
    s = put3D(s, Math.cos(th) * r, y, Math.sin(th) * r, 0.88 + 0.16 * (1 - u), 1, 0.34);
  }
  fillRemainder(s);
}

// Idle 6 (Geometric) · Celestial Armillary Astrolabe & Suspended Copper Stella Octangula Core
function armillarySlots(t) {
  setCam3D(G.cx, G.cy, G.S, t * 0.18, 0.34 + Math.sin(t * 0.35) * 0.16, -0.22, 3.6);
  const nMerid = Math.round(N * 0.23);
  const nEclip = Math.round(N * 0.25);
  const nColure = Math.round(N * 0.15);
  const nEquat = Math.round(N * 0.11);
  let s = 0;

  // 1. Outer Prime Meridian double ring (R = 0.925, 0.975) + 36 degree struts + Polar Axis Spindle
  const nSpindle = Math.round(nMerid * 0.22);
  const nStruts = Math.round(nMerid * 0.20);
  const nRails = nMerid - nSpindle - nStruts;
  const invHalfRails = TAU / Math.max(1, nRails >> 1);

  for (let i = 0; i < nRails && s < N; i++) {
    const outer = (i & 1) === 0;
    const r = outer ? 0.975 : 0.925;
    const th = (i >> 1) * invHalfRails;
    s = put3D(s, Math.cos(th) * r, Math.sin(th) * r, 0, outer ? 0.92 : 0.56, 0, 0.58);
  }
  const perStrut = Math.max(2, Math.floor(nStruts / 36));
  for (let k = 0; k < 36; k++) {
    const th = (k / 36) * TAU;
    const c = Math.cos(th), sn = Math.sin(th);
    const rIn = (k % 3 === 0) ? 0.895 : 0.925;
    s = seg3D(s, perStrut, c * rIn, sn * rIn, 0, c * 0.975, sn * 0.975, 0, k % 9 === 0 ? 0.96 : 0.55, k % 9 === 0 ? 0.8 : 0, 0.58);
  }
  const pulseY = Math.sin(t * 1.9) * 0.95;
  for (let i = 0; i < nSpindle && s < N; i++) {
    const u = ((i + 0.5) / nSpindle) * 2 - 1;
    const y = u * 1.03;
    const acc = clamp(1 - Math.abs(y - pulseY) / 0.16, 0, 1);
    s = put3D(s, 0, y, 0, 0.78 + 0.25 * acc, acc, 0.45);
  }

  // 2. Tilted Ecliptic Warren-Truss Band (R = 0.82, width ±0.066, 24 triangular truss bays)
  const ecYaw = t * 0.44, ecPitch = 0.41 + Math.sin(t * 0.5) * 0.18, ecRoll = t * 0.19;
  const nEcRails = Math.round(nEclip * 0.46);
  const nEcTruss = nEclip - nEcRails;
  const rEc = 0.815, hEc = 0.064;
  const invEcRails = TAU / Math.max(1, nEcRails >> 1);
  for (let i = 0; i < nEcRails && s < N; i++) {
    const side = (i & 1) ? hEc : -hEc;
    const th = (i >> 1) * invEcRails;
    rotLocal(Math.cos(th) * rEc, side, Math.sin(th) * rEc, ecYaw, ecPitch, ecRoll);
    s = put3D(s, _lx, _ly, _lz, 0.86, 0, 0.62);
  }
  const bays = 48;
  const perChord = Math.max(2, Math.floor(nEcTruss / bays));
  for (let b = 0; b < bays; b++) {
    const th0 = (b / bays) * TAU, th1 = ((b + 1) / bays) * TAU;
    const y0 = (b & 1) ? hEc : -hEc, y1 = -y0;
    rotLocal(Math.cos(th0) * rEc, y0, Math.sin(th0) * rEc, ecYaw, ecPitch, ecRoll);
    const ax = _lx, ay = _ly, az = _lz;
    rotLocal(Math.cos(th1) * rEc, y1, Math.sin(th1) * rEc, ecYaw, ecPitch, ecRoll);
    s = seg3D(s, perChord, ax, ay, az, _lx, _ly, _lz, 0.54, b % 12 === 0 ? 0.85 : 0, 0.64);
  }

  // 3. Orthogonal Gimbal Colure double-ring (R = 0.665)
  const colYaw = -t * 0.62, colPitch = 1.12 + Math.cos(t * 0.44) * 0.32, colRoll = -t * 0.28;
  const invCol = TAU / Math.max(1, nColure >> 1);
  for (let i = 0; i < nColure && s < N; i++) {
    const rail = (i & 1) ? 0.672 : 0.644;
    const th = (i >> 1) * invCol;
    const notch = (i % 32 < 2) ? 0.024 : 0;
    rotLocal(Math.cos(th) * (rail + notch), 0, Math.sin(th) * (rail + notch), colYaw, colPitch, colRoll);
    s = put3D(s, _lx, _ly, _lz, (i & 1) ? 0.84 : 0.46, 0, 0.62);
  }

  // 4. Fast inner Equatorial Vernier Ring (R = 0.51) with traveling copper arc
  const eqYaw = t * 0.88, eqPitch = -0.68 + Math.sin(t * 0.72) * 0.42, eqRoll = t * 0.51;
  const arcHead = ((t * 0.36) % 1 + 1) % 1;
  const invEq = 1 / nEquat;
  for (let i = 0; i < nEquat && s < N; i++) {
    const f = i * invEq;
    const th = f * TAU;
    rotLocal(Math.cos(th) * 0.515, 0, Math.sin(th) * 0.515, eqYaw, eqPitch, eqRoll);
    let df = Math.abs(f - arcHead);
    if (df > 0.5) df = 1 - df;
    const acc = clamp(1 - df / 0.14, 0, 1);
    s = put3D(s, _lx, _ly, _lz, 0.68 + 0.34 * acc, acc, 0.56);
  }

  // 5. Central suspended copper-orange Stella Octangula + Octahedron core (24 edges)
  const rem = N - s;
  const nStEdges = STELLA_EDGES.length;
  const perStEdge = Math.max(3, Math.floor(rem / nStEdges));
  const rCore = 0.355 * (1 + 0.08 * Math.sin(t * 1.7));
  const stYaw = -t * 0.76, stPitch = t * 0.48, stRoll = t * 0.33;
  for (let e = 0; e < nStEdges; e++) {
    const E = STELLA_EDGES[e];
    const cnt = e === nStEdges - 1 ? N - s : perStEdge;
    const isOct = e >= 12;
    rotLocal(E[0] * rCore, E[1] * rCore, E[2] * rCore, stYaw, stPitch, stRoll);
    const ax = _lx, ay = _ly, az = _lz;
    rotLocal(E[3] * rCore, E[4] * rCore, E[5] * rCore, stYaw, stPitch, stRoll);
    s = seg3D(s, cnt, ax, ay, az, _lx, _ly, _lz, isOct ? 0.68 : 1.0, 1, 0.32);
  }
  fillRemainder(s);
}

// Idle 7 (Flower) · Fibonacci Parastichy Capitulum & King Protea Geometric Crown (21×34 spirals)
function proteaSunflowerSlots(t) {
  setCam3D(G.cx, G.cy + G.S * 0.03, G.S, t * 0.11, 0.86 + Math.sin(t * 0.42) * 0.08, 0, 3.6);
  const nDome = Math.round(N * 0.50);
  const nPins = Math.round(N * 0.12);
  const nBracts = N - nDome - nPins;
  let s = 0;

  const M = 233, invM = 1 / M;
  const g = 2.399963229728653 + 0.0014 * Math.sin(t * 0.82);
  const step21 = 21 * g - 8 * TAU;
  const step34 = 34 * g - 13 * TAU;
  const nApex = Math.round(nDome * 0.07);
  const n21 = Math.round((nDome - nApex) * 0.46);
  const n34 = nDome - nApex - n21;
  const spiralPulse = ((t * 0.28) % 1 + 1) % 1;

  const invApex = 1 / Math.max(1, nApex);
  for (let i = 0; i < nApex && s < nDome; i++) {
    const u = (i + 0.5) * invApex;
    const r = Math.sqrt(u) * 0.082;
    const th = i * g;
    const y = 0.193 - u * 0.008 + 0.006 * Math.sin(t * 2.4 + i);
    s = put3D(s, Math.cos(th) * r, y, Math.sin(th) * r, 0.96, 1, 0.32);
  }

  // 21 Clockwise Fibonacci spiral ribs
  const per21 = Math.max(8, Math.floor(n21 / 21));
  for (let m = 0; m < 21; m++) {
    const maxP = (M - m) / 21;
    const cnt = m === 20 ? (nApex + n21 - s) : per21;
    const invCnt = 1 / Math.max(1, cnt);
    const armGlow = (m % 7 === 0) ? 1 : 0;
    const mG = m * g;
    for (let j = 0; j < cnt && s < nApex + n21; j++) {
      const f = (j + 0.5) * invCnt;
      const p = f * maxP;
      const u = clamp((m + 21 * p) * invM, 0.002, 1);
      const r = 0.038 + 0.512 * Math.sqrt(u);
      const y = 0.19 * (1 - u * 0.88) + 0.012 * Math.sin(u * 12 - t * 2.2);
      const th = mG + p * step21;
      let dp = Math.abs(f - spiralPulse);
      if (dp > 0.5) dp = 1 - dp;
      const waveAcc = clamp(1 - dp / 0.15, 0, 1);
      const acc = Math.max(armGlow * (0.45 + 0.55 * waveAcc), waveAcc * (f < 0.35 ? 1 : 0.65));
      s = put3D(s, Math.cos(th) * r, y, Math.sin(th) * r, 0.72 + 0.28 * acc, acc, 0.48);
    }
  }

  // 34 Counter-Clockwise intersecting Fibonacci spiral ribs
  const per34 = Math.max(6, Math.floor(n34 / 34));
  for (let n = 0; n < 34; n++) {
    const maxQ = (M - n) / 34;
    const cnt = n === 33 ? nDome - s : per34;
    const invCnt = 1 / Math.max(1, cnt);
    const nG = n * g;
    for (let j = 0; j < cnt && s < nDome; j++) {
      const f = (j + 0.5) * invCnt;
      const q = f * maxQ;
      const u = clamp((n + 34 * q) * invM, 0.002, 1);
      const r = 0.038 + 0.512 * Math.sqrt(u);
      const y = 0.19 * (1 - u * 0.88) + 0.012 * Math.sin(u * 12 - t * 2.2);
      const th = nG + q * step34;
      const coreAcc = f < 0.18 ? (1 - f / 0.18) * 0.9 : 0;
      s = put3D(s, Math.cos(th) * r, y, Math.sin(th) * r, 0.58 + 0.3 * (1 - f), coreAcc, 0.52);
    }
  }

  // 2. Palisade ring of 34 erect waving stamen pins
  const perPin = Math.max(3, Math.floor(nPins / 34));
  for (let p = 0; p < 34; p++) {
    const phi = (p / 34) * TAU;
    const cph = Math.cos(phi), sph = Math.sin(phi);
    const sway = 0.04 * Math.sin(t * 2.1 + p * 0.75);
    const cnt = p === 33 ? (nDome + nPins - s) : perPin;
    const invCnt = 1 / Math.max(1, cnt);
    for (let j = 0; j < cnt && s < nDome + nPins; j++) {
      const f = (j + 0.5) * invCnt;
      const rad = 0.565 + f * (0.04 + sway);
      const isTip = f > 0.66 ? 1 : 0;
      s = put3D(s, cph * rad, 0.02 + f * 0.175, sph * rad, isTip ? 1.0 : 0.68, isTip, 0.45);
    }
  }

  // 3. King Protea Geometric Crown Bracts
  const bractTiers = [
    { count: 13, r0: 0.555, len: 0.34, w: 0.115, open: 0.88 + 0.12 * Math.sin(t * 1.08), share: 0.38, alpha: 0.92 },
    { count: 21, r0: 0.585, len: 0.42, w: 0.122, open: 1.18 + 0.11 * Math.sin(t * 1.08 - 0.5), share: 0.62, alpha: 0.74 },
  ];
  const nInnerB = Math.round(nBracts * bractTiers[0].share);
  for (let ti = 0; ti < 2; ti++) {
    const tr = bractTiers[ti];
    const tBudget = ti === 0 ? nInnerB : (N - s);
    const perB = Math.max(6, Math.floor(tBudget / tr.count));
    const sop = Math.sin(tr.open), cop = Math.cos(tr.open);
    for (let b = 0; b < tr.count; b++) {
      const phi = ((b + ti * 0.38) / tr.count) * TAU;
      const cph = Math.cos(phi), sph = Math.sin(phi);
      const cnt = (ti === 1 && b === tr.count - 1) ? N - s : perB;
      const eachSeg = Math.max(2, Math.floor(cnt / 3));
      const bRad = tr.r0, bY = 0.01;
      const tipRad = tr.r0 + tr.len * sop, tipY = 0.01 + tr.len * cop;
      const lx = cph * bRad - sph * tr.w, lz = sph * bRad + cph * tr.w;
      const rx = cph * bRad + sph * tr.w, rz = sph * bRad - cph * tr.w;
      const tx = cph * tipRad, tz = sph * tipRad;
      const kx = cph * (bRad + 0.02), ky = bY + 0.025, kz = sph * (bRad + 0.02);
      s = seg3D(s, eachSeg, lx, bY, lz, tx, tipY, tz, tr.alpha, 0, 0.58);
      s = seg3D(s, eachSeg, rx, bY, rz, tx, tipY, tz, tr.alpha, 0, 0.58);
      s = seg3D(s, Math.max(1, cnt - eachSeg * 2), kx, ky, kz, tx, tipY, tz, tr.alpha * 0.52, ti === 0 ? 0.35 : 0, 0.60);
    }
  }
  fillRemainder(s);
}

// Idle 8 (Geometric) · 3D Twisting Umbilic Deltoid Torus & Counter-Rotating Star-Hexagram Core
const UMBILIC_STRANDS = [0.52, 0.82, 1.0472, 1.28, 1.57];

function umbilicTorusSlots(t) {
  setCam3D(G.cx, G.cy, G.S, t * 0.20, 0.56 + Math.sin(t * 0.38) * 0.22, Math.sin(t * 0.26) * 0.14, 3.6);
  const R = 0.645, A = 0.104;
  const twistPh = t * 0.58;
  const nEdge = Math.round(N * 0.26);
  const nRibs = Math.round(N * 0.44);
  const nSurf = Math.round(N * 0.16);
  let s = 0;

  let _ux = 0, _uy = 0, _uz = 0;
  const evalUmbilic = (u, dx, dy) => {
    const tau = u * (1 / 3) + twistPh;
    const ct = Math.cos(tau), st = Math.sin(tau);
    const rr = R + dx * ct - dy * st;
    _ux = rr * Math.cos(u);
    _uy = dx * st + dy * ct + 0.045 * Math.sin(3 * u - t * 1.4);
    _uz = rr * Math.sin(u);
  };

  // 1. Single continuous 6π razor-cusped ridge edge (phi = 0 => dx = 3*A, dy = 0)
  const pulseA = ((t * 0.19) % 1 + 1) % 1;
  const pulseB = (pulseA + 0.5) % 1;
  const dx0 = 3 * A;
  const invEdge = 1 / nEdge;
  for (let i = 0; i < nEdge && s < N; i++) {
    const f = i * invEdge;
    evalUmbilic(f * 3 * TAU, dx0, 0);
    let dA = Math.abs(f - pulseA); if (dA > 0.5) dA = 1 - dA;
    let dB = Math.abs(f - pulseB); if (dB > 0.5) dB = 1 - dB;
    const acc = clamp(1 - Math.min(dA, dB) / 0.055, 0, 1);
    s = put3D(s, _ux, _uy, _uz, 0.96 + 0.12 * acc, acc, 0.54);
  }

  // 2. 42 twisting concave 3-cusped deltoid cross-sectional rib frames
  const numRibs = 42;
  const perRib = Math.max(9, Math.floor(nRibs / numRibs));
  for (let r = 0; r < numRibs; r++) {
    const u = (r / numRibs) * TAU;
    const cu = Math.cos(u), su = Math.sin(u);
    const tau = u * (1 / 3) + twistPh;
    const ct = Math.cos(tau), st = Math.sin(tau);
    const yWave = 0.045 * Math.sin(3 * u - t * 1.4);
    const cnt = r === numRibs - 1 ? (nEdge + nRibs - s) : perRib;
    const invCnt = TAU / Math.max(1, cnt);
    const rAl = r % 3 === 0 ? 0.78 : 0.48;
    for (let j = 0; j < cnt && s < nEdge + nRibs; j++) {
      const phi = j * invCnt;
      const dx = A * (2 * Math.cos(phi) + Math.cos(2 * phi));
      const dy = A * (2 * Math.sin(phi) - Math.sin(2 * phi));
      const rr = R + dx * ct - dy * st;
      s = put3D(s, rr * cu, dx * st + dy * ct + yWave, rr * su, rAl, 0, 0.64);
    }
  }

  // 3. Ruled longitudinal surface filaments along the 3 concave valleys
  const perStrand = Math.max(12, Math.floor(nSurf / UMBILIC_STRANDS.length));
  for (let st = 0; st < UMBILIC_STRANDS.length; st++) {
    const phi0 = UMBILIC_STRANDS[st];
    const dxS = A * (2 * Math.cos(phi0) + Math.cos(2 * phi0));
    const dyS = A * (2 * Math.sin(phi0) - Math.sin(2 * phi0));
    const cnt = st === UMBILIC_STRANDS.length - 1 ? (nEdge + nRibs + nSurf - s) : perStrand;
    const invCnt = (3 * TAU) / Math.max(1, cnt);
    for (let j = 0; j < cnt && s < nEdge + nRibs + nSurf; j++) {
      evalUmbilic(j * invCnt, dxS, dyS);
      s = put3D(s, _ux, _uy, _uz, 0.30, 0, 0.66);
    }
  }

  // 4. Central aperture floating copper-orange 3D interlocked Star-Hexagram
  const rem = N - s;
  const rHex = 0.245 * (1 + 0.07 * Math.sin(t * 1.8));
  const hYaw = -t * 0.65, hPitch = 0.42 * Math.sin(t * 0.7);
  const perTriEdge = Math.max(3, Math.floor((rem * 0.72) / 6));
  for (let tri = 0; tri < 2; tri++) {
    const baseA = tri * (Math.PI / 3);
    const yOff = (tri ? 1 : -1) * 0.018;
    const tilt = (tri ? 1 : -1) * 0.34;
    for (let k = 0; k < 3; k++) {
      const a0 = baseA + (k / 3) * TAU, a1 = baseA + ((k + 1) / 3) * TAU;
      rotLocal(Math.cos(a0) * rHex, yOff, Math.sin(a0) * rHex, hYaw, hPitch, tilt);
      const ax = _lx, ay = _ly, az = _lz;
      rotLocal(Math.cos(a1) * rHex, yOff, Math.sin(a1) * rHex, hYaw, hPitch, tilt);
      s = seg3D(s, perTriEdge, ax, ay, az, _lx, _ly, _lz, 1.0, 1, 0.28);
    }
  }
  const ringLeft = N - s;
  const invRing = TAU / Math.max(1, ringLeft);
  const rInner = rHex * 0.56;
  for (let i = 0; i < ringLeft; i++) {
    const th = i * invRing;
    rotLocal(Math.cos(th) * rInner, 0, Math.sin(th) * rInner, -hYaw * 1.2, -hPitch, 0);
    s = put3D(s, _lx, _ly, _lz, 0.92, 1, 0.32);
  }
  fillRemainder(s);
}

// Idle 9 (Flower) · Crystalline Origami Rose — 6 Faceted Polygonal Spiral Whorls & 5-Point Star Calyx
const ROSE_WHORLS = [
  { count: 4, r0: 0.048, len: 0.25, w: 0.115, open: 0.22, flare: 0.08, share: 0.09, alpha: 1.00 },
  { count: 6, r0: 0.092, len: 0.37, w: 0.168, open: 0.42, flare: 0.11, share: 0.13, alpha: 0.95 },
  { count: 7, r0: 0.142, len: 0.50, w: 0.222, open: 0.64, flare: 0.14, share: 0.16, alpha: 0.88 },
  { count: 9, r0: 0.192, len: 0.62, w: 0.270, open: 0.86, flare: 0.17, share: 0.19, alpha: 0.80 },
  { count: 10, r0: 0.242, len: 0.74, w: 0.312, open: 1.06, flare: 0.20, share: 0.21, alpha: 0.72 },
  { count: 12, r0: 0.288, len: 0.82, w: 0.348, open: 1.23, flare: 0.23, share: 0.22, alpha: 0.64 },
];

function origamiRoseSlots(t) {
  setCam3D(G.cx, G.cy + G.S * 0.04, G.S, t * 0.15, 0.74 + Math.sin(t * 0.45) * 0.10, 0, 3.6);
  const whorls = ROSE_WHORLS;
  const nHeart = Math.round(N * 0.12);
  const nCalyx = Math.round(N * 0.09);
  const nPetals = N - nHeart - nCalyx;
  let s = 0, used = 0;

  // Map local origami vertex (f along blade, v across width, ridge elevation) to 3D world coords
  let _rx0 = 0, _ry0 = 0, _rz0 = 0;
  const vtxRose = (cph, sph, wCfg, sop, cop, f, v, ridge, reflex) => {
    const lat = v * wCfg.w;
    // Imbricate pinwheel tuck gives shingled spiral rose overlap
    const tuck = v * 0.045;
    const rad = wCfg.r0 + f * wCfg.len * sop + tuck + reflex * cop - ridge * cop * 0.55;
    const y = -0.07 + f * wCfg.len * cop - reflex * sop * 0.65 + ridge * sop;
    _rx0 = cph * rad - sph * lat;
    _ry0 = y;
    _rz0 = sph * rad + cph * lat;
  };

  for (let wi = 0; wi < whorls.length; wi++) {
    const wCfg = whorls[wi];
    const budget = wi === whorls.length - 1 ? nPetals - used : Math.round(nPetals * wCfg.share);
    used += budget;
    const perP = Math.max(14, Math.floor(budget / wCfg.count));
    const unfurl = Math.sin(t * 1.15 - wi * 0.48);
    const open = wCfg.open + (0.055 + wi * 0.018) * unfurl;
    const sop = Math.sin(open), cop = Math.cos(open);
    const scrollRot = t * (0.17 - wi * 0.025);
    const innerEmber = wi === 0 ? 0.92 : (wi === 1 ? 0.46 : 0);

    for (let p = 0; p < wCfg.count; p++) {
      const phi = ((p + wi * 0.618034) / wCfg.count) * TAU + scrollRot;
      const cph = Math.cos(phi), sph = Math.sin(phi);
      const cnt = (wi === whorls.length - 1 && p === wCfg.count - 1) ? Math.max(0, nPetals - s) : perP;

      // 6-vertex folded 3D origami petal facet:
      // BaseLeft(BL), BaseCenter(BC), BaseRight(BR), ShoulderLeft(SL), ShoulderRight(SR), PointedApex(AP)
      vtxRose(cph, sph, wCfg, sop, cop, 0.02, -0.46, 0.0, 0.0);
      const blX = _rx0, blY = _ry0, blZ = _rz0;
      vtxRose(cph, sph, wCfg, sop, cop, 0.00, 0.00, 0.032, 0.0);
      const bcX = _rx0, bcY = _ry0, bcZ = _rz0;
      vtxRose(cph, sph, wCfg, sop, cop, 0.02, 0.46, 0.0, 0.0);
      const brX = _rx0, brY = _ry0, brZ = _rz0;
      vtxRose(cph, sph, wCfg, sop, cop, 0.64, -1.00, 0.015, wCfg.flare * 0.45);
      const slX = _rx0, slY = _ry0, slZ = _rz0;
      vtxRose(cph, sph, wCfg, sop, cop, 0.64, 1.00, 0.015, wCfg.flare * 0.45);
      const srX = _rx0, srY = _ry0, srZ = _rz0;
      vtxRose(cph, sph, wCfg, sop, cop, 0.60, 0.00, 0.068, 0.0);
      const mcX = _rx0, mcY = _ry0, mcZ = _rz0;
      vtxRose(cph, sph, wCfg, sop, cop, 1.00, 0.00, 0.022, wCfg.flare);
      const apX = _rx0, apY = _ry0, apZ = _rz0;

      // 4 crisp outer polygonal edges (66% of petal bots) + 4 internal origami mountain/valley creases (34%)
      const nOut = Math.max(4, Math.floor((cnt * 0.66) / 4));
      const nIn = Math.max(1, Math.floor((cnt - nOut * 4) / 4));
      s = seg3D(s, nOut, blX, blY, blZ, slX, slY, slZ, wCfg.alpha * 0.88, innerEmber * 0.6, 0.58);
      s = seg3D(s, nOut, brX, brY, brZ, srX, srY, srZ, wCfg.alpha * 0.88, innerEmber * 0.6, 0.58);
      s = seg3D(s, nOut, slX, slY, slZ, apX, apY, apZ, wCfg.alpha, innerEmber, 0.54);
      s = seg3D(s, nOut, srX, srY, srZ, apX, apY, apZ, wCfg.alpha, innerEmber, 0.54);

      s = seg3D(s, nIn, bcX, bcY, bcZ, mcX, mcY, mcZ, wCfg.alpha * 0.50, innerEmber * 0.5, 0.60);
      s = seg3D(s, nIn, mcX, mcY, mcZ, apX, apY, apZ, wCfg.alpha * 0.58, innerEmber * 0.8, 0.58);
      s = seg3D(s, nIn, mcX, mcY, mcZ, slX, slY, slZ, wCfg.alpha * 0.42, innerEmber * 0.4, 0.62);
      s = seg3D(s, Math.max(1, cnt - nOut * 4 - nIn * 3), mcX, mcY, mcZ, srX, srY, srZ, wCfg.alpha * 0.42, innerEmber * 0.4, 0.62);
    }
  }

  // Tightly coiled logarithmic spiral copper-orange ember scroll heart
  for (let i = 0; i < nHeart && s < N - nCalyx; i++) {
    const f = (i + 0.5) / nHeart;
    const th = f * 3.4 * TAU + t * 0.42;
    const r = 0.012 + 0.088 * Math.pow(f, 0.82) * (1 + 0.08 * Math.sin(t * 2.1 - f * 5));
    const y = 0.02 + (1 - f * 0.45) * 0.165;
    s = put3D(s, Math.cos(th) * r, y, Math.sin(th) * r, 0.96, 1, 0.30);
  }

  // 5-pointed geometric triangular Star Calyx beneath the rose
  const rem = N - s;
  const perSepal = Math.max(6, Math.floor(rem / 5));
  for (let k = 0; k < 5; k++) {
    const phi = (k / 5) * TAU + 0.31;
    const cph = Math.cos(phi), sph = Math.sin(phi);
    const cnt = k === 4 ? N - s : perSepal;
    const each = Math.max(2, Math.floor(cnt / 3));
    const bRad = 0.30, bW = 0.145, bY = -0.11;
    const tipRad = 0.99 + 0.025 * Math.sin(t * 1.15), tipY = -0.15;
    const lx = cph * bRad - sph * bW, lz = sph * bRad + cph * bW;
    const rx = cph * bRad + sph * bW, rz = sph * bRad - cph * bW;
    const tx = cph * tipRad, tz = sph * tipRad;
    s = seg3D(s, each, lx, bY, lz, tx, tipY, tz, 0.58, 0, 0.64);
    s = seg3D(s, each, rx, bY, rz, tx, tipY, tz, 0.58, 0, 0.64);
    s = seg3D(s, Math.max(1, cnt - each * 2), cph * bRad, bY - 0.02, sph * bRad, tx, tipY, tz, 0.38, 0, 0.66);
  }
  fillRemainder(s);
}

const IDLE_FORMS = [
  icosaDodecaSlots,
  dahliaSlots,
  tesseractSlots,
  passifloraSlots,
  hopfSlots,
  chrysanthemumSlots,
  armillarySlots,
  proteaSunflowerSlots,
  umbilicTorusSlots,
  origamiRoseSlots,
];

// ---------------------------------------------------------------------------
// 6. PROJECT 1 · sand is cool (sand.senkrov.com)
// UI-free futuristic/steampunk kinetic sand automaton: flared rotary-gear hopper,
// Warren-trussed cascade chutes, clockwork diverter vane, toothed chromatic prism beams
// that transmute falling grains copper-orange, beveled crucibles, & pneumatic riser pipe
// ---------------------------------------------------------------------------
const SAND_WARM_STEPS = 440;
const sand = {
  simReady: false,
  geoReady: false,
  arraysReady: false,
  warmStep: 0,
  wallSegs: [],
  nWall: 0,
  nMech: 0,
  nDune: 0,
  nLive: 0,
  dunePts: null,
  u: null, v: null,
  vu: null, vv: null,
  st: null, // 0 = live ballistic sand, 1 = sub-deck & left pneumatic elevator pipe
  col: null,
  branch: null,
  railU0: null,
  railV0: null,
  railT: null,
  railLen: null,
};
const CRUCIBLE_WALLS = [-0.56, -0.30, 0.34, 0.60];
let _railU = 0, _railV = 0, _railNear = false;

// Architectural steampunk Warren-trussed chute (crisp upper sliding deck + lower chord + diagonal web struts)
function pushTrussChute(segs, toSc, pts, depth, al = 0.96, c = 0) {
  const up = [], dn = [];
  for (let i = 0; i < pts.length; i++) {
    const pPrev = pts[Math.max(0, i - 1)], pNext = pts[Math.min(pts.length - 1, i + 1)];
    const dx = pNext[0] - pPrev[0], dy = pNext[1] - pPrev[1];
    const len = Math.hypot(dx, dy) || 1;
    const nu = (-dy / len) * depth * 0.58, nv = (dx / len) * depth;
    up.push([pts[i][0], pts[i][1]]);
    dn.push([pts[i][0] - nu, pts[i][1] + Math.abs(nv)]);
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const a0 = toSc(up[i][0], up[i][1]), a1 = toSc(up[i + 1][0], up[i + 1][1]);
    const b0 = toSc(dn[i][0], dn[i][1]), b1 = toSc(dn[i + 1][0], dn[i + 1][1]);
    segs.push([a0[0], a0[1], a1[0], a1[1], al, c]);
    segs.push([b0[0], b0[1], b1[0], b1[1], al * 0.68, c]);
    // Warren truss diagonal web bracing
    const diagA = i % 2 === 0 ? a0 : b0;
    const diagB = i % 2 === 0 ? b1 : a1;
    segs.push([diagA[0], diagA[1], diagB[0], diagB[1], al * 0.48, c]);
  }
  const p0 = toSc(up[0][0], up[0][1]), p1 = toSc(dn[0][0], dn[0][1]);
  const q0 = toSc(up[up.length - 1][0], up[up.length - 1][1]), q1 = toSc(dn[dn.length - 1][0], dn[dn.length - 1][1]);
  segs.push([p0[0], p0[1], p1[0], p1[1], al * 0.85, c], [q0[0], q0[1], q1[0], q1[1], al * 0.85, c]);
}

function sandRampAV(u) {
  const f = clamp((u - -0.56) / 0.44, 0, 1);
  return lerp(-0.46, -0.16, f) + 0.024 * Math.sin(f * Math.PI * 1.45);
}

function sandRampBV(u) {
  const f = clamp((u - -0.04) / 0.31, 0, 1);
  return lerp(0.01, 0.20, f) + 0.012 * Math.sin(f * Math.PI);
}

function initSand() {
  const boxW = G.S * 1.90, boxH = G.S * 1.22;
  const toSc = (u, v) => [G.cx + u * boxW * 0.5, G.cy + v * boxH * 0.5];
  const segs = [];
  const L = (u0, v0, u1, v1, al = 0.86, c = 0) => {
    const p0 = toSc(u0, v0), p1 = toSc(u1, v1);
    segs.push([p0[0], p0[1], p1[0], p1[1], al, c]);
  };

  // 1. Overhead Steampunk Flared Hopper & Rotary Metering Valve Housing (centered at u = -0.44)
  L(-0.535, -0.80, -0.345, -0.80, 0.94, 0); // top chalice rim
  L(-0.535, -0.80, -0.490, -0.73, 0.92, 0);
  L(-0.345, -0.80, -0.390, -0.73, 0.92, 0);
  // Cylindrical gear-valve chamber + brass flange collars
  L(-0.498, -0.73, -0.382, -0.73, 0.78, 0);
  L(-0.490, -0.73, -0.490, -0.635, 0.90, 0);
  L(-0.390, -0.73, -0.390, -0.635, 0.90, 0);
  L(-0.498, -0.635, -0.382, -0.635, 0.78, 0);
  // Tapered pouring nozzle spout
  L(-0.482, -0.635, -0.464, -0.592, 0.96, 0);
  L(-0.398, -0.635, -0.416, -0.592, 0.96, 0);
  L(-0.468, -0.592, -0.412, -0.592, 1.0, 1); // glowing copper-orange nozzle lip

  // 2. Left-Side Pneumatic / Archimedes Elevator Riser Tube & Sub-Deck Manifold Pipe
  // Twin-wall vertical glass/brass riser at u = -0.78 (v: 0.84 -> -0.84) + overhead aqueduct arm
  L(-0.800, 0.85, -0.800, -0.84, 0.62, 0);
  L(-0.760, 0.83, -0.760, -0.80, 0.62, 0);
  // Brass pipe flange collars along the vertical riser
  for (const fv of [-0.60, -0.26, 0.08, 0.42, 0.72]) {
    L(-0.812, fv, -0.748, fv, 0.78, 0);
  }
  // Overhead cantilever feed pipe from riser top (-0.78, -0.83) to hopper mouth (-0.44, -0.83) + diagonal bracket
  L(-0.78, -0.855, -0.43, -0.855, 0.64, 0);
  L(-0.76, -0.815, -0.45, -0.815, 0.64, 0);
  L(-0.76, -0.64, -0.62, -0.815, 0.44, 0); // steampunk gusset strut
  L(-0.45, -0.815, -0.45, -0.80, 0.72, 0);
  L(-0.43, -0.855, -0.43, -0.80, 0.72, 0);

  // Sub-deck calibrated datum beam & collector manifold (v = 0.835 .. 0.875)
  L(-0.76, 0.835, 0.72, 0.835, 0.76, 0);
  L(-0.80, 0.875, 0.64, 0.875, 0.50, 0);
  L(0.64, 0.875, 0.72, 0.835, 0.65, 0);
  // Vernier calibration ruler ticks along the base balance beam
  for (let i = 0; i <= 22; i++) {
    const tu = lerp(-0.70, 0.68, i / 22);
    const tall = i % 4 === 0 ? 0.026 : 0.014;
    L(tu, 0.835, tu, 0.835 + tall, i % 4 === 0 ? 0.72 : 0.36, 0);
  }
  // Pipe flange collars along sub-deck return conduit
  for (const cu of [-0.56, -0.26, 0.04, 0.34]) {
    L(cu, 0.828, cu, 0.882, 0.62, 0);
  }

  // 3. Warren-Trussed Cascade Chutes & Diverter Splitter Blade
  const rampAPts = [];
  for (let i = 0; i <= 12; i++) {
    const u = lerp(-0.56, -0.12, i / 12);
    rampAPts.push([u, sandRampAV(u)]);
  }
  pushTrussChute(segs, toSc, rampAPts, 0.028, 0.98, 0);

  // Tapered mechanical diverter blade branching down-left from (-0.33, -0.295) to (-0.43, -0.03)
  L(-0.338, -0.295, -0.438, -0.03, 0.94, 0);
  L(-0.322, -0.288, -0.422, -0.025, 0.82, 0);
  L(-0.438, -0.03, -0.422, -0.025, 0.90, 0);

  // Lower launch trussed chute (-0.04, 0.01) -> (0.27, 0.20)
  const rampBPts = [];
  for (let i = 0; i <= 9; i++) {
    const u = lerp(-0.04, 0.27, i / 9);
    rampBPts.push([u, sandRampBV(u)]);
  }
  pushTrussChute(segs, toSc, rampBPts, 0.026, 0.96, 0);

  // 4. Chromatic Transmutation Resonator Beams (twin filaments between rotating gear-coils)
  // Left resonator beam (v = 0.08)
  L(-0.635, 0.074, -0.225, 0.074, 0.68, 0);
  L(-0.635, 0.086, -0.225, 0.086, 0.68, 0);
  // Right glowing copper-orange alchemical prism beam (v = 0.31)
  L(0.112, 0.304, 0.688, 0.304, 0.98, 1);
  L(0.112, 0.316, 0.688, 0.316, 0.98, 1);

  // 5. Central Steampunk Governor Mast / Fulcrum Spire between the twin crucibles (u = -0.02)
  L(-0.024, 0.31, -0.024, 0.835, 0.72, 0);
  L(-0.016, 0.31, -0.016, 0.835, 0.72, 0);
  // Diamond finial & collar rings on central mast
  L(-0.020, 0.255, -0.042, 0.285, 0.90, 1); L(-0.042, 0.285, -0.020, 0.315, 0.90, 1);
  L(-0.020, 0.255, 0.002, 0.285, 0.90, 1);  L(0.002, 0.285, -0.020, 0.315, 0.90, 1);
  L(-0.052, 0.835, -0.020, 0.77, 0.60, 0);  L(0.012, 0.835, -0.020, 0.77, 0.60, 0);

  // 6. Twin Beveled Alchemical Collection Crucibles (NO UI badges or % text boxes!)
  const crucible = (u0, u1, acc) => {
    const lip = 0.022, bev = 0.028;
    // Flared top rims -> vertical chamber walls -> chamfered bottom -> base plate
    L(u0 - lip, 0.47, u0, 0.505, 0.95, acc);
    L(u0, 0.505, u0, 0.795, 0.94, acc);
    L(u0, 0.795, u0 + bev, 0.832, 0.94, acc);
    L(u0 + bev, 0.832, u1 - bev, 0.832, 0.96, acc);
    L(u1 - bev, 0.832, u1, 0.795, 0.94, acc);
    L(u1, 0.795, u1, 0.505, 0.94, acc);
    L(u1, 0.505, u1 + lip, 0.47, 0.95, acc);
    // Double architectural waist bands + exterior sight-gauge ticks
    L(u0 - 0.008, 0.58, u0 + 0.018, 0.58, 0.60, acc);
    L(u1 - 0.018, 0.58, u1 + 0.008, 0.58, 0.60, acc);
    L(u0 - 0.008, 0.69, u0 + 0.018, 0.69, 0.60, acc);
    L(u1 - 0.018, 0.69, u1 + 0.008, 0.69, 0.60, acc);
  };
  crucible(-0.56, -0.30, 0);
  crucible(0.34, 0.60, 1);

  sand.wallSegs = segs;
  sand.nWall = Math.round(N * 0.39);
  sand.nMech = Math.round(N * 0.11);
  sand.nDune = Math.round(N * 0.13);
  sand.nLive = N - sand.nWall - sand.nMech - sand.nDune;

  // 7. Settled granular sand dunes inside both crucibles + natural spilled deck mounds
  const dunePts = (sand.dunePts && sand.dunePts.length === sand.nDune * 4)
    ? sand.dunePts
    : new Float32Array(sand.nDune * 4);
  let seedR = 90210;
  const rnd = () => ((seedR = (seedR * 1664525 + 1013904223) >>> 0) / 4294967296);
  const hw = boxW * 0.5, hh = boxH * 0.5;
  for (let i = 0; i < sand.nDune; i++) {
    let u, v, a, c;
    const f = i / sand.nDune;
    if (f < 0.36) {
      const t = rnd();
      u = lerp(-0.550, -0.310, t);
      const topV = 0.715 + 0.032 * Math.sin(t * Math.PI) - 0.026 * (1 - t);
      const isSurf = i % 4 === 0;
      v = isSurf ? topV : lerp(topV, 0.822, Math.pow(rnd(), 0.75));
      a = isSurf ? 0.92 : 0.48 + 0.34 * rnd();
      c = 0;
    } else if (f < 0.88) {
      const t = Math.pow(rnd(), 0.78);
      u = lerp(0.352, 0.590, t);
      const topV = lerp(0.822, 0.615, Math.pow(t, 1.15));
      const isSurf = i % 4 === 0;
      v = isSurf ? topV : lerp(topV, 0.822, Math.pow(rnd(), 0.75));
      a = isSurf ? 0.98 : 0.58 + 0.36 * rnd();
      c = 1;
    } else {
      const t = rnd();
      u = lerp(0.615, 0.78, t);
      const peak = Math.sin(t * Math.PI);
      const topV = 0.832 - 0.056 * peak * peak;
      const isSurf = i % 3 === 0;
      v = isSurf ? topV : lerp(topV, 0.833, rnd());
      a = isSurf ? 0.90 : 0.50 + 0.35 * rnd();
      c = u < 0.70 ? 1 : (i % 2);
    }
    const o = i * 4;
    dunePts[o] = G.cx + u * hw; dunePts[o + 1] = G.cy + v * hh; dunePts[o + 2] = a; dunePts[o + 3] = c;
  }
  sand.dunePts = dunePts;
  sand.geoReady = true;

  // 8. Live continuous ballistic falling-sand particles (allocated & seeded ONCE; normalized coords survive resizes!)
  if (!sand.arraysReady) {
    const nL = sand.nLive;
    sand.u = new Float32Array(nL);
    sand.v = new Float32Array(nL);
    sand.vu = new Float32Array(nL);
    sand.vv = new Float32Array(nL);
    sand.st = new Uint8Array(nL);
    sand.col = new Uint8Array(nL);
    sand.branch = new Uint8Array(nL);
    sand.railU0 = new Float32Array(nL);
    sand.railV0 = new Float32Array(nL);
    sand.railT = new Float32Array(nL);
    sand.railLen = new Float32Array(nL);

    for (let k = 0; k < nL; k++) {
      const br = k % 10 < 3 ? 0 : (k % 10 < 9 ? 1 : 2);
      sand.branch[k] = br;
      sandEnterRail(k, br === 0 ? -0.43 : 0.47, 0.855, k / Math.max(1, nL));
    }
    sand.arraysReady = true;
    sand.warmStep = 0;
  }
}

// Time-sliced pre-warm of 22s (440 steps @ 20 Hz) steady-state sand cascade; budgetMs <= 0 finishes synchronously
function pumpSandWarm(budgetMs) {
  if (!sand.geoReady) initSand();
  if (sand.simReady) return true;
  const deadline = budgetMs > 0 ? performance.now() + budgetMs : Infinity;
  while (sand.warmStep < SAND_WARM_STEPS) {
    const isFinal = sand.warmStep === SAND_WARM_STEPS - 1;
    stepSand(1 / 20, false, !isFinal);
    sand.warmStep++;
    if (sand.warmStep < SAND_WARM_STEPS && performance.now() >= deadline) return false;
  }
  sand.simReady = true;
  return true;
}

function sandSpawnEmitter(k) {
  const h1 = ((k * 73 + 19) % 101) / 100 - 0.5;
  const h2 = ((k * 137 + 43) % 97) / 96;
  const br = sand.branch[k];
  sand.st[k] = 0;
  sand.col[k] = 0;
  sand.u[k] = -0.44 + h1 * 0.044;
  sand.v[k] = -0.588 + h2 * 0.015;
  sand.vu[k] = br === 0 ? (-0.055 + h1 * 0.055) : (0.012 + (h1 + 0.5) * 0.076);
  sand.vv[k] = 0.11 + h2 * 0.08;
}

// Closed-loop C0-continuous pneumatic return: smooth percolation to sub-deck (v=0.855) -> left riser (u=-0.78) -> overhead arm (v=-0.835) -> hopper nozzle
const SAND_RC = 0.045;
const SAND_ARC_L = Math.PI * 0.5 * SAND_RC;
const SAND_D2 = (0.855 - -0.835) - SAND_RC * 2;
const SAND_D3 = (-0.44 - -0.78) - SAND_RC * 2;
const SAND_D4 = 0.205;
const SAND_U_END1 = -0.78 + SAND_RC;
const SAND_U_END3 = -0.44 - SAND_RC;

function evalSandRail(k) {
  const u0 = sand.railU0[k];
  const v0 = sand.railV0[k];
  const d0 = 0.855 - v0 > 0.002 ? 0.855 - v0 : 0.002;
  const d1 = (u0 + 0.78) - SAND_RC > 0.01 ? (u0 + 0.78) - SAND_RC : 0.01;
  let rt = sand.railT[k];
  if (rt < 0) rt = 0; else if (rt > 1) rt = 1;
  let d = rt * sand.railLen[k];

  if (d <= d0) {
    _railU = u0;
    _railV = v0 + (0.855 - v0) * (d / d0);
    _railNear = true;
    return;
  }
  d -= d0;
  if (d <= d1) {
    _railU = u0 + (SAND_U_END1 - u0) * (d / d1);
    _railV = 0.855;
    _railNear = d1 - d < 0.12;
    return;
  }
  d -= d1;
  if (d <= SAND_ARC_L) {
    const a = Math.PI * 0.5 + (d / SAND_ARC_L) * (Math.PI * 0.5);
    _railU = SAND_U_END1 + Math.cos(a) * SAND_RC;
    _railV = (0.855 - SAND_RC) + Math.sin(a) * SAND_RC;
    _railNear = true;
    return;
  }
  d -= SAND_ARC_L;
  if (d <= SAND_D2) {
    _railU = -0.78;
    _railV = (0.855 - SAND_RC) - d;
    _railNear = d < 0.09 || SAND_D2 - d < 0.13;
    return;
  }
  d -= SAND_D2;
  if (d <= SAND_ARC_L) {
    const a = Math.PI + (d / SAND_ARC_L) * (Math.PI * 0.5);
    _railU = SAND_U_END1 + Math.cos(a) * SAND_RC;
    _railV = (-0.835 + SAND_RC) + Math.sin(a) * SAND_RC;
    _railNear = true;
    return;
  }
  d -= SAND_ARC_L;
  if (d <= SAND_D3) {
    _railU = SAND_U_END1 + (SAND_U_END3 - SAND_U_END1) * (d / SAND_D3);
    _railV = -0.835;
    _railNear = d < 0.08 || SAND_D3 - d < 0.11;
    return;
  }
  d -= SAND_D3;
  if (d <= SAND_ARC_L) {
    const a = -Math.PI * 0.5 + (d / SAND_ARC_L) * (Math.PI * 0.5);
    _railU = SAND_U_END3 + Math.cos(a) * SAND_RC;
    _railV = (-0.835 + SAND_RC) + Math.sin(a) * SAND_RC;
    _railNear = true;
    return;
  }
  d -= SAND_ARC_L;
  const f4 = d / SAND_D4 > 1 ? 1 : (d < 0 ? 0 : d / SAND_D4);
  const h1 = ((k * 73 + 19) % 101) * 0.01 - 0.5;
  const h2 = ((k * 137 + 43) % 97) * (1 / 96);
  _railU = -0.44 + h1 * 0.044 * f4;
  _railV = (-0.835 + SAND_RC) + ((-0.588 + h2 * 0.015) - (-0.835 + SAND_RC)) * f4;
  _railNear = true;
}

function sandEnterRail(k, uStart, vStart = 0.855, t0 = 0) {
  const u0 = clamp(uStart, -0.68, 0.66);
  const v0 = clamp(vStart, 0.58, 0.855);
  const d0 = Math.max(0.002, 0.855 - v0);
  const d1 = Math.max(0.01, (u0 + 0.78) - SAND_RC);
  sand.st[k] = 1;
  sand.col[k] = 0;
  sand.railU0[k] = u0;
  sand.railV0[k] = v0;
  sand.railLen[k] = d0 + d1 + SAND_ARC_L * 3 + SAND_D2 + SAND_D3 + SAND_D4;
  sand.railT[k] = t0;
  evalSandRail(k);
  sand.u[k] = _railU;
  sand.v[k] = _railV;
}

function sandRailNear(k) {
  const u0 = sand.railU0[k], v0 = sand.railV0[k];
  const d0 = 0.855 - v0 > 0.002 ? 0.855 - v0 : 0.002;
  const d1 = (u0 + 0.78) - SAND_RC > 0.01 ? (u0 + 0.78) - SAND_RC : 0.01;
  let d = sand.railT[k] * sand.railLen[k];
  if (d <= d0) return true;
  d -= d0;
  if (d <= d1) return d1 - d < 0.12;
  d -= d1;
  if (d <= SAND_ARC_L) return true;
  d -= SAND_ARC_L;
  if (d <= SAND_D2) return d < 0.09 || SAND_D2 - d < 0.13;
  d -= SAND_D2;
  if (d <= SAND_ARC_L) return true;
  d -= SAND_ARC_L;
  if (d <= SAND_D3) return d < 0.08 || SAND_D3 - d < 0.11;
  return true;
}

function stepSand(dt, allowCursor, prewarm = false) {
  const nL = sand.nLive;
  const boxW = G.S * 1.90, boxH = G.S * 1.22;
  const suArr = sand.u, svArr = sand.v, svuArr = sand.vu, svvArr = sand.vv;
  const stArr = sand.st, colArr = sand.col, brArr = sand.branch;
  const rtArr = sand.railT, rlArr = sand.railLen;

  let hasCur = false, cu = 0, cv = 0, cvu = 0, cvv = 0;
  if (allowCursor && ptr.a > 0.25) {
    cu = (ptr.x - G.cx) / (boxW * 0.5);
    cv = (ptr.y - G.cy) / (boxH * 0.5);
    if (Math.abs(cu) < 1.15 && Math.abs(cv) < 1.15) {
      hasCur = true;
      cvu = clamp(ptr.vx / (boxW * 0.5), -1.2, 1.2);
      cvv = clamp(ptr.vy / (boxH * 0.5), -1.2, 1.2);
    }
  }
  const dragU = 1 - 0.05 * dt;
  const gravV = 0.28 * dt;

  for (let k = 0; k < nL; k++) {
    if (stArr[k] === 1) {
      const spd = (sandRailNear(k) ? 0.44 : 0.92) + (k % 13) * 0.012;
      const nextT = rtArr[k] + (spd * dt) / (rlArr[k] > 1 ? rlArr[k] : 1);
      if (nextT >= 1) {
        sandSpawnEmitter(k);
      } else {
        rtArr[k] = nextT;
        if (!prewarm) {
          evalSandRail(k);
          suArr[k] = _railU;
          svArr[k] = _railV;
        }
      }
      continue;
    }

    let u = suArr[k], v = svArr[k], vu = svuArr[k], vv = svvArr[k];
    const prevV = v;
    const br = brArr[k];
    const jitter = ((k * 29) % 31) * (1 / 30) - 0.5;

    vv += gravV;
    vu *= dragU;

    if (hasCur) {
      const du = u - cu, dv = v - cv;
      const d2 = du * du + dv * dv;
      if (d2 < 0.020 && d2 > 0.00002) {
        const d = Math.sqrt(d2);
        const f = 1 - d * (1 / 0.141);
        vu += (du / d) * f * 1.05 + cvu * f * 0.34;
        vv += (dv / d) * f * 0.88 - 0.20 * f + cvv * f * 0.34;
      }
    }

    u += vu * dt;
    v += vv * dt;

    // 1. Collide & slide along Upper Trussed Chute A: u in [-0.56, -0.12]
    if (u >= -0.565 && u <= -0.115) {
      const rv = sandRampAV(u) - 0.010;
      const alreadySplit = br === 0 && v > rv + 0.032;
      if (!alreadySplit && v >= rv && prevV <= rv + 0.050 && vv > -0.05) {
        if (br === 0 && u >= -0.345) {
          u = -0.338 + jitter * 0.012;
          v = rv + 0.062;
          vu = -0.058 + jitter * 0.045;
          vv = 0.18 + (k % 5) * 0.015;
        } else {
          v = rv;
          const acc = br === 2 ? 0.34 : 0.24;
          const curSpd = Math.sqrt(vu * vu + vv * vv) + acc * dt;
          const maxSpd = br === 2 ? 0.42 : 0.30;
          const spd = curSpd < 0.19 ? 0.19 : (curSpd > maxSpd ? maxSpd : curSpd);
          vu = 0.825 * spd;
          vv = 0.565 * spd + (u > -0.15 ? jitter * 0.032 : 0);
        }
      }
    }

    // 2. Slide along mechanical diverter blade (-0.33, -0.295) -> (-0.43, -0.03)
    if (br === 0 && v > -0.29 && v < -0.02) {
      const f = (v + 0.295) * (1 / 0.265);
      const su = -0.335 + (-0.435 - -0.335) * f - 0.010;
      if (u > su - 0.02 && u < su + 0.055) {
        u = su + jitter * 0.006;
        vu = -0.028 + jitter * 0.068;
        if (vv < 0.19) vv = 0.19;
      }
    }

    // 3. Collide & launch off Lower Trussed Chute B: u in [-0.04, 0.27]
    if (br !== 0 && u >= -0.045 && u <= 0.276) {
      const rv = sandRampBV(u) - 0.010;
      if (v >= rv && prevV <= rv + 0.055 && vv > 0) {
        v = rv;
        const spread = 0.22 + (((k * 53) % 41) * (1 / 40)) * 0.26;
        vu = 0.92 * spread;
        vv = 0.36 * spread - (u > 0.22 ? 0.085 - jitter * 0.055 : 0);
      }
    }

    // 4. Central governor mast bounce at u = -0.02, v >= 0.28
    if (v >= 0.28 && u > -0.038 && u < -0.002) {
      if (u < -0.02) { u = -0.038; vu = -Math.abs(vu) * 0.45; }
      else { u = -0.002; vu = Math.abs(vu) * 0.45; }
    }

    // 5. Right copper-orange alchemical prism beam (v = 0.31, u in [0.09, 0.71]) ignites sand orange!
    if (prevV < 0.31 && v >= 0.31 && u >= 0.085 && u <= 0.715) {
      colArr[k] = 1;
    }

    if (u < -0.73) { u = -0.73; vu = Math.abs(vu) * 0.4; }
    if (u > 0.82) { u = 0.82; vu = -Math.abs(vu) * 0.4; }

    if (v >= 0.48 && v < 0.83) {
      for (let wi = 0; wi < 4; wi++) {
        const cw = CRUCIBLE_WALLS[wi];
        if (Math.abs(u - cw) < 0.013) {
          u = u < cw ? cw - 0.013 : cw + 0.013;
          vu = -vu * 0.35;
        }
      }
    }

    let landed = false;
    if (u > -0.555 && u < -0.305) {
      const t = (u + 0.555) * 4;
      if (v >= 0.72 + 0.03 * Math.sin(t * Math.PI)) landed = true;
    } else if (u > 0.345 && u < 0.595) {
      let t = (u - 0.345) * 4;
      if (t < 0) t = 0; else if (t > 1) t = 1;
      if (v >= 0.822 + (0.62 - 0.822) * Math.pow(t, 1.15)) landed = true;
    } else if (v >= 0.832) {
      landed = true;
    }

    if (landed) {
      sandEnterRail(k, u, v, 0);
    } else {
      suArr[k] = u; svArr[k] = v;
      svuArr[k] = vu; svvArr[k] = vv;
    }
  }
}

function sandSlots(t) {
  if (!sand.geoReady || !sand.simReady) pumpSandWarm(0);
  let s = traceInto(sand.wallSegs, sand.nWall, 0);

  // Live steampunk clockwork gears, pulley wheels, & counter-rotating resonator coils (fixed slot count!)
  const boxW = G.S * 1.90, boxH = G.S * 1.22;
  const hw = boxW * 0.5, hh = boxH * 0.5;
  const gcx = G.cx, gcy = G.cy;
  const mechSegs = [];
  const ML = (u0, v0, u1, v1, al = 0.90, c = 0) => {
    mechSegs.push([gcx + u0 * hw, gcy + v0 * hh, gcx + u1 * hw, gcy + v1 * hh, al, c]);
  };
  const drawGear = (cu, cv, rad, teeth, rot, al, c) => {
    const ru = rad, rv = rad * (boxW / boxH);
    const steps = teeth * 2;
    for (let i = 0; i < steps; i++) {
      const a0 = rot + (i / steps) * TAU;
      const a1 = rot + ((i + 1) / steps) * TAU;
      const r0 = i % 2 === 0 ? 1.0 : 1.24;
      const r1 = i % 2 === 0 ? 1.24 : 1.0;
      ML(cu + Math.cos(a0) * ru * r0, cv + Math.sin(a0) * rv * r0,
         cu + Math.cos(a1) * ru * r1, cv + Math.sin(a1) * rv * r1, al, c);
    }
    for (let spk = 0; spk < 4; spk++) {
      const a = rot + (spk / 4) * Math.PI;
      ML(cu - Math.cos(a) * ru * 0.82, cv - Math.sin(a) * rv * 0.82,
         cu + Math.cos(a) * ru * 0.82, cv + Math.sin(a) * rv * 0.82, al * 0.65, c);
    }
  };

  const escAng = escapement(t, 3.4, TAU / 16);
  drawGear(-0.44, -0.682, 0.032, 8, escAng, 0.95, 1);
  drawGear(-0.33, -0.292, 0.022, 6, -escAng * 0.8, 0.92, 1);
  drawGear(0.274, 0.212, 0.020, 6, t * 2.6, 0.88, 0);
  drawGear(-0.78, 0.855, 0.024, 6, -t * 2.2, 0.78, 0);
  drawGear(-0.78, -0.835, 0.024, 6, -t * 2.2, 0.78, 0);

  const coilAng = escapement(t, 2.6, TAU / 12);
  drawGear(-0.660, 0.08, 0.021, 6, coilAng, 0.88, 0);
  drawGear(-0.200, 0.08, 0.021, 6, -coilAng, 0.88, 0);
  drawGear(0.086, 0.31, 0.023, 6, -coilAng, 1.0, 1);
  drawGear(0.714, 0.31, 0.023, 6, coilAng, 1.0, 1);

  s = traceInto(mechSegs, sand.nMech, s);

  // Settled crucible dunes & deck mound
  const dp = sand.dunePts;
  for (let i = 0; i < sand.nDune && s < N; i++) {
    const o = i * 4;
    SX[s] = dp[o]; SY[s] = dp[o + 1]; SA[s] = dp[o + 2]; SC[s] = dp[o + 3];
    s++;
  }

  // Live pouring sand cascade + visible grains rising smoothly inside the left pneumatic tube!
  const suArr = sand.u, svArr = sand.v, stArr = sand.st, colArr = sand.col;
  for (let k = 0; k < sand.nLive && s < N; k++) {
    SX[s] = gcx + suArr[k] * hw;
    SY[s] = gcy + svArr[k] * hh;
    if (stArr[k] === 1) {
      SA[s] = 0.42;
      SC[s] = (k % 9 === 0) ? 1 : 0;
    } else {
      const c = colArr[k];
      SA[s] = c ? 0.98 : (0.76 + (k % 7) * 0.034);
      SC[s] = c;
    }
    s++;
  }
  fillRemainder(s);
}

// ---------------------------------------------------------------------------
// 7. PROJECT 2 · arcade (arcade.senkrov.com)
// Freestanding 3D three-quarter upright retro arcade cabinet: sculpted T-molding side
// wings, illuminated vector marquee hood, louvered speaker soffit, recessed 22°-tilted
// convex 4:3 CRT playing a live vector starfighter & invader wave, live-actuating 3D
// ball-top joystick + 6 pushbuttons, and glowing dual coin-door slots
// ---------------------------------------------------------------------------
const ARC_INV_COLS = 4;
const ARC_INV_ROWS = 3;
const ARC_INV_N = ARC_INV_COLS * ARC_INV_ROWS;
const ARC_BOLT_N = 3;

const arcade = {
  shipX: 0,
  shipVx: 0,
  targetX: 0.24,
  joyX: 0,
  joyY: 0,
  btnFire: 0,
  btnAux: 0,
  fireCd: 0.12,
  waveT: 0,
  nextBolt: 0,
  bolts: Array.from({ length: ARC_BOLT_N }, () => ({ active: false, u: 0, v: -0.70 })),
  invHit: new Float32Array(ARC_INV_N),
};

// Map normalized CRT coordinates (u in [-1, 1], v in [-1, 1]) onto the recessed 22°-tilted convex CRT glass
let _crtX = 0, _crtY = 0, _crtZ = 0;
function evalArcadeCRT(u, v) {
  const bulge = 0.024 * Math.max(0, 1 - (u * u * 0.85 + v * v * 0.75));
  const tV = (v + 1) * 0.5;
  _crtX = u * 0.335;
  _crtY = 0.095 + tV * 0.455;
  _crtZ = 0.165 - tV * 0.165 + bulge;
}

// Map control-panel deck coordinates (u in [-1, 1] across width, d in [0, 1] front-to-back) + normal lift h
let _cpX = 0, _cpY = 0, _cpZ = 0;
function evalArcadeDeck(u, d, h = 0) {
  // Deck slopes from front lip (y=-0.03, z=0.49) back to monitor sill (y=0.055, z=0.19)
  // Unit normal to deck is approx (0, 0.96, 0.27)
  _cpX = u * 0.39;
  _cpY = -0.03 + d * 0.085 + h * 0.962;
  _cpZ = 0.49 - d * 0.30 + h * 0.272;
}

// Precomputed 3D upright arcade cabinet wireframe segments: [x0, y0, z0, x1, y1, z1, alpha, accent]
const ARCADE_CAB_3D = (() => {
  const segs = [];
  const L = (x0, y0, z0, x1, y1, z1, al = 0.86, c = 0) => {
    segs.push([x0, y0, z0, x1, y1, z1, al, c]);
  };

  const hw = 0.44;
  // Classic 11-vertex upright arcade side-wing silhouette (protruding cheeks framing recessed CRT)
  const prof = [
    [-0.90, -0.34], // 0: bottom rear heel
    [-0.90,  0.32], // 1: bottom front toe
    [-0.21,  0.32], // 2: front coin-door top / under-deck recess
    [-0.13,  0.50], // 3: control panel lower chin
    [-0.03,  0.50], // 4: control panel T-molding nose
    [ 0.06,  0.29], // 5: side-cheek lower monitor guard
    [ 0.56,  0.17], // 6: side-cheek upper monitor guard
    [ 0.63,  0.36], // 7: under-marquee speaker lip
    [ 0.84,  0.42], // 8: upper marquee brow
    [ 0.92,  0.12], // 9: top crown front
    [ 0.92, -0.34], // 10: top rear corner
  ];

  // 1. Left & Right sculpted side panels + inset T-molding trim + retro vector side-art chevrons
  for (const sx of [-hw, hw]) {
    for (let i = 0; i < prof.length; i++) {
      const a = prof[i], b = prof[(i + 1) % prof.length];
      const isFront = i >= 1 && i <= 8;
      L(sx, a[0], a[1], sx, b[0], b[1], isFront ? 0.94 : 0.54, 0);
    }
    // Inset parallel interior side-panel trim loop
    const ins = [
      [-0.84, -0.27], [-0.84, 0.26], [-0.24, 0.26], [-0.12, 0.42],
      [-0.04, 0.42], [0.06, 0.23], [0.56, 0.11], [0.64, 0.30],
      [0.81, 0.35], [0.86, 0.10], [0.86, -0.27],
    ];
    for (let i = 0; i < ins.length; i++) {
      const a = ins[i], b = ins[(i + 1) % ins.length];
      L(sx, a[0], a[1], sx, b[0], b[1], 0.34, 0);
    }
    // Retro geometric side-panel vector speed stripes
    L(sx, -0.52, -0.22, sx, -0.10, 0.36, 0.46, 1);
    L(sx, -0.58, -0.22, sx, -0.16, 0.36, 0.34, 0);
  }

  // 2. Transverse horizontal structural cross-beams connecting left & right wings
  for (const [py, pz, al, acc] of [
    [-0.90, -0.34, 0.36, 0],
    [-0.90,  0.32, 0.90, 0],
    [-0.21,  0.32, 0.72, 0],
    [-0.13,  0.50, 0.76, 0],
    [-0.03,  0.50, 0.96, 1], // glowing front control-deck T-molding bar
    [ 0.055, 0.19, 0.78, 0], // control-deck rear sill
    [ 0.63,  0.36, 0.92, 0], // lower marquee frame
    [ 0.84,  0.42, 0.94, 0], // upper marquee frame
    [ 0.92,  0.12, 0.76, 0],
    [ 0.92, -0.34, 0.38, 0],
  ]) {
    L(-hw, py, pz, hw, py, pz, al, acc);
  }

  // 3. Illuminated Upper Marquee Lightbox & Geometric Vector Arcade Emblem
  const mx = 0.405;
  L(-mx, 0.65, 0.366, mx, 0.65, 0.366, 0.96, 1);
  L(mx, 0.65, 0.366, mx, 0.82, 0.414, 0.96, 1);
  L(mx, 0.82, 0.414, -mx, 0.82, 0.414, 0.96, 1);
  L(-mx, 0.82, 0.414, -mx, 0.65, 0.366, 0.96, 1);
  // Geometric vector arcade wing-star crest inside marquee
  const mZ = (y) => 0.366 + ((y - 0.65) / 0.17) * 0.048 + 0.004;
  L(-0.31, 0.735, mZ(0.735), -0.11, 0.775, mZ(0.775), 0.95, 1);
  L(-0.27, 0.700, mZ(0.700), -0.09, 0.735, mZ(0.735), 0.82, 1);
  L( 0.31, 0.735, mZ(0.735),  0.11, 0.775, mZ(0.775), 0.95, 1);
  L( 0.27, 0.700, mZ(0.700),  0.09, 0.735, mZ(0.735), 0.82, 1);
  // Center diamond star core in marquee
  L(0, 0.795, mZ(0.795), 0.065, 0.735, mZ(0.735), 1.0, 1);
  L(0.065, 0.735, mZ(0.735), 0, 0.675, mZ(0.675), 1.0, 1);
  L(0, 0.675, mZ(0.675), -0.065, 0.735, mZ(0.735), 1.0, 1);
  L(-0.065, 0.735, mZ(0.735), 0, 0.795, mZ(0.795), 1.0, 1);

  // 4. Under-Marquee Speaker Soffit & Stereo Grille Louvers
  L(-hw, 0.57, 0.02, hw, 0.57, 0.02, 0.64, 0);
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    const lx = i * 0.095;
    L(lx - 0.028, 0.60, 0.19, lx + 0.028, 0.60, 0.19, 0.56, 0);
  }

  // 5. Recessed 4:3 Convex CRT Bezel Shroud & Curved Phosphor Frame
  // Shroud cheek-to-bezel bevels
  L(-hw, 0.06, 0.29, -0.355, 0.085, 0.172, 0.62, 0);
  L( hw, 0.06, 0.29,  0.355, 0.085, 0.172, 0.62, 0);
  L(-hw, 0.56, 0.17, -0.355, 0.558, 0.002, 0.62, 0);
  L( hw, 0.56, 0.17,  0.355, 0.558, 0.002, 0.62, 0);

  // Curved 4:3 CRT outer & inner phosphor glass border (10 subdivisions per edge)
  const crtSteps = 10;
  for (const sc of [1.0, 1.06]) {
    const al = sc === 1.0 ? 0.96 : 0.52;
    for (let i = 0; i < crtSteps; i++) {
      const t0 = (i / crtSteps) * 2 - 1;
      const t1 = ((i + 1) / crtSteps) * 2 - 1;
      evalArcadeCRT(t0 * sc, -sc); const bx0 = _crtX, by0 = _crtY, bz0 = _crtZ;
      evalArcadeCRT(t1 * sc, -sc); L(bx0, by0, bz0, _crtX, _crtY, _crtZ, al, 0);
      evalArcadeCRT(t0 * sc,  sc); const tx0 = _crtX, ty0 = _crtY, tz0 = _crtZ;
      evalArcadeCRT(t1 * sc,  sc); L(tx0, ty0, tz0, _crtX, _crtY, _crtZ, al, 0);
      evalArcadeCRT(-sc, t0 * sc); const lx0 = _crtX, ly0 = _crtY, lz0 = _crtZ;
      evalArcadeCRT(-sc, t1 * sc); L(lx0, ly0, lz0, _crtX, _crtY, _crtZ, al, 0);
      evalArcadeCRT( sc, t0 * sc); const rx0 = _crtX, ry0 = _crtY, rz0 = _crtZ;
      evalArcadeCRT( sc, t1 * sc); L(rx0, ry0, rz0, _crtX, _crtY, _crtZ, al, 0);
    }
  }

  // 6. Control Panel Surface Inset Overlay & 1P/2P Start Micro-Bezels
  evalArcadeDeck(-0.94, 0.08); const d0x = _cpX, d0y = _cpY, d0z = _cpZ;
  evalArcadeDeck( 0.94, 0.08); const d1x = _cpX, d1y = _cpY, d1z = _cpZ;
  evalArcadeDeck( 0.94, 0.92); const d2x = _cpX, d2y = _cpY, d2z = _cpZ;
  evalArcadeDeck(-0.94, 0.92); const d3x = _cpX, d3y = _cpY, d3z = _cpZ;
  L(d0x, d0y, d0z, d1x, d1y, d1z, 0.58, 0);
  L(d1x, d1y, d1z, d2x, d2y, d2z, 0.58, 0);
  L(d2x, d2y, d2z, d3x, d3y, d3z, 0.58, 0);
  L(d3x, d3y, d3z, d0x, d0y, d0z, 0.58, 0);

  // 7. Front Steel Coin Door + Twin Illuminated Amber Coin-Return Rejectors + Cash Vault
  const cdZ = 0.323;
  L(-0.23, -0.79, cdZ,  0.23, -0.79, cdZ, 0.84, 0);
  L( 0.23, -0.79, cdZ,  0.23, -0.29, cdZ, 0.84, 0);
  L( 0.23, -0.29, cdZ, -0.23, -0.29, cdZ, 0.84, 0);
  L(-0.23, -0.29, cdZ, -0.23, -0.79, cdZ, 0.84, 0);
  L(-0.23, -0.54, cdZ,  0.23, -0.54, cdZ, 0.62, 0); // divider between coin mechs & cash box
  L( 0.00, -0.54, cdZ,  0.00, -0.29, cdZ, 0.52, 0);
  // Twin glowing #ff5a1f 25c coin-return rejector bezels
  for (const cxSlot of [-0.11, 0.11]) {
    const x0 = cxSlot - 0.042, x1 = cxSlot + 0.042;
    const y0 = -0.47, y1 = -0.36;
    L(x0, y0, cdZ + 0.004, x1, y0, cdZ + 0.004, 0.98, 1);
    L(x1, y0, cdZ + 0.004, x1, y1, cdZ + 0.004, 0.98, 1);
    L(x1, y1, cdZ + 0.004, x0, y1, cdZ + 0.004, 0.98, 1);
    L(x0, y1, cdZ + 0.004, x0, y0, cdZ + 0.004, 0.98, 1);
    // Vertical coin insertion slit above rejector
    L(cxSlot, -0.345, cdZ + 0.005, cxSlot, -0.312, cdZ + 0.005, 1.0, 1);
  }
  // Lower cash vault door inset
  L(-0.15, -0.74, cdZ, 0.15, -0.74, cdZ, 0.54, 0);
  L( 0.15, -0.74, cdZ, 0.15, -0.58, cdZ, 0.54, 0);
  L( 0.15, -0.58, cdZ, -0.15, -0.58, cdZ, 0.54, 0);
  L(-0.15, -0.58, cdZ, -0.15, -0.74, cdZ, 0.54, 0);

  return segs;
})();

const _arcSegBuf = Array.from({ length: ARCADE_CAB_3D.length }, () => [0, 0, 0, 0, 0, 0]);

function stepArcade(dt) {
  arcade.waveT += dt;
  const waveX = Math.sin(arcade.waveT * 1.55) * 0.22;

  // Autonomous starfighter strafes smoothly across CRT bottom to line up with live invaders
  const targetCol = ((arcade.waveT * 1.15) | 0) % ARC_INV_COLS;
  const colBaseU = ((targetCol / (ARC_INV_COLS - 1)) * 2 - 1) * 0.54 + waveX;
  arcade.targetX = clamp(colBaseU + Math.sin(arcade.waveT * 3.7) * 0.12, -0.76, 0.76);

  const err = arcade.targetX - arcade.shipX;
  const steer = clamp(err * 9.5 - arcade.shipVx * 3.6, -6.5, 6.5);
  arcade.shipVx = clamp(arcade.shipVx + steer * dt, -1.55, 1.55);
  arcade.shipX = clamp(arcade.shipX + arcade.shipVx * dt, -0.80, 0.80);

  // Physical 3D ball-top joystick deflection mirrors starfighter velocity & aim
  const wantJoyX = clamp(arcade.shipVx * 0.85, -1, 1);
  const wantJoyY = Math.sin(arcade.waveT * 4.2) * 0.28;
  const kj = 1 - Math.exp(-dt * 18);
  arcade.joyX += (wantJoyX - arcade.joyX) * kj;
  arcade.joyY += (wantJoyY - arcade.joyY) * kj;

  // Decay pushbutton travel & invader burst rings
  arcade.btnFire = Math.max(0, arcade.btnFire - dt * 6.2);
  arcade.btnAux = Math.max(0, arcade.btnAux - dt * 4.8);
  for (let i = 0; i < ARC_INV_N; i++) {
    if (arcade.invHit[i] > 0) {
      arcade.invHit[i] = Math.max(0, arcade.invHit[i] - dt * 1.85);
    }
  }

  // Fire twin-linked plasma laser bolts upward along the tilted CRT glass
  arcade.fireCd -= dt;
  if (arcade.fireCd <= 0) {
    const b = arcade.bolts[arcade.nextBolt];
    if (!b.active) {
      b.active = true;
      b.u = arcade.shipX;
      b.v = -0.66;
      arcade.btnFire = 1;
      arcade.nextBolt = (arcade.nextBolt + 1) % ARC_BOLT_N;
      arcade.fireCd = 0.27;
    } else {
      arcade.fireCd = 0.06;
    }
  }

  // Advance laser bolts & check intercepts against the 3x4 vector invader formation
  for (let bi = 0; bi < ARC_BOLT_N; bi++) {
    const b = arcade.bolts[bi];
    if (!b.active) continue;
    b.v += dt * 2.55;
    if (b.v > 0.92) {
      b.active = false;
      continue;
    }
    for (let r = 0; r < ARC_INV_ROWS; r++) {
      const iv = 0.20 + r * 0.23 + Math.cos(arcade.waveT * 2.1 + r) * 0.02;
      if (Math.abs(b.v - iv) > 0.095) continue;
      for (let c = 0; c < ARC_INV_COLS; c++) {
        const idx = r * ARC_INV_COLS + c;
        if (arcade.invHit[idx] > 0.15) continue;
        const iu = ((c / (ARC_INV_COLS - 1)) * 2 - 1) * 0.54 + waveX;
        if (Math.abs(b.u - iu) < 0.115) {
          arcade.invHit[idx] = 1.0;
          arcade.btnAux = 1.0;
          b.active = false;
          break;
        }
      }
      if (!b.active) break;
    }
  }
}

function arcadeSlots(t) {
  const S = G.S * 0.84;
  const cx = G.cx, cy = G.cy + G.S * 0.02;
  const yaw = -0.32 + Math.sin(t * 0.40) * 0.22;
  const pitch = 0.21 + Math.sin(t * 0.29) * 0.035;
  const cyw = Math.cos(yaw), syw = Math.sin(yaw);
  const cp = Math.cos(pitch), spn = Math.sin(pitch);

  let _px = 0, _py = 0;
  const proj3 = (x, y, z) => {
    const x1 = x * cyw + z * syw;
    const z1 = -x * syw + z * cyw;
    const y2 = y * cp - z1 * spn;
    const z2 = y * spn + z1 * cp;
    const sc = (3.8 / Math.max(0.8, 3.8 - z2 * 0.55)) * S;
    _px = cx + x1 * sc;
    _py = cy - y2 * sc;
  };

  // 1. Project precomputed 3D upright arcade cabinet chassis (zero per-frame allocations)
  const cabLen = ARCADE_CAB_3D.length;
  for (let i = 0; i < cabLen; i++) {
    const sg = ARCADE_CAB_3D[i];
    const dst = _arcSegBuf[i];
    proj3(sg[0], sg[1], sg[2]);
    dst[0] = _px; dst[1] = _py;
    proj3(sg[3], sg[4], sg[5]);
    dst[2] = _px; dst[3] = _py;
    dst[4] = sg[6]; dst[5] = sg[7];
  }

  const nCab = Math.round(N * 0.665);
  const nControls = Math.round(N * 0.12);
  const nInvaders = Math.round(N * 0.14);
  const nShip = Math.round(N * 0.062);
  const nFx = Math.max(36, N - nCab - nControls - nInvaders - nShip);

  let s = traceInto(_arcSegBuf, nCab, 0);

  // 2. Live-Actuating 3D Ball-Top Joystick + 6 Tactile Arcade Pushbuttons on Control Deck
  const nJoy = Math.round(nControls * 0.46);
  const nBtns = nControls - nJoy;
  const joyU = -0.46, joyD = 0.50;
  evalArcadeDeck(joyU, joyD, 0.003);
  const jBaseX = _cpX, jBaseY = _cpY, jBaseZ = _cpZ;
  // Tilting joystick shaft normal + deflection
  const jTiltX = arcade.joyX * 0.042;
  const jTiltZ = -arcade.joyY * 0.032;
  const jTopX = jBaseX + jTiltX;
  const jTopY = jBaseY + 0.074 * 0.962;
  const jTopZ = jBaseZ + 0.074 * 0.272 + jTiltZ;

  const nWasher = Math.round(nJoy * 0.28);
  const nShaft = Math.round(nJoy * 0.20);
  const nBallTop = nJoy - nWasher - nShaft;

  for (let i = 0; i < nWasher; i++) {
    const th = (i / Math.max(1, nWasher)) * TAU;
    evalArcadeDeck(joyU + Math.cos(th) * 0.105, joyD + Math.sin(th) * 0.145, 0.003);
    proj3(_cpX, _cpY, _cpZ);
    SX[s] = _px; SY[s] = _py; SA[s] = 0.72; SC[s] = 0; s++;
  }
  for (let i = 0; i < nShaft; i++) {
    const f = (i + 0.5) / Math.max(1, nShaft);
    proj3(lerp(jBaseX, jTopX, f), lerp(jBaseY, jTopY, f), lerp(jBaseZ, jTopZ, f));
    SX[s] = _px; SY[s] = _py; SA[s] = 0.92; SC[s] = 0; s++;
  }
  // Glowing #ff5a1f 3D spherical arcade joystick ball-top
  for (let i = 0; i < nBallTop; i++) {
    const u = (i + 0.5) / Math.max(1, nBallTop);
    const ySph = 1 - 2 * u;
    const rSph = Math.sqrt(Math.max(0, 1 - ySph * ySph)) * 0.030;
    const th = i * 2.39996323 + t * 1.2;
    proj3(jTopX + Math.cos(th) * rSph, jTopY + ySph * 0.030, jTopZ + Math.sin(th) * rSph);
    SX[s] = _px; SY[s] = _py; SA[s] = 1.0; SC[s] = 1; s++;
  }

  // 6 ergonomic arcade action pushbuttons (2 rows x 3 cols on right half of control deck)
  const BTN_POS = [
    [0.14, 0.36], [0.34, 0.42], [0.54, 0.40],
    [0.18, 0.66], [0.38, 0.72], [0.58, 0.70],
  ];
  const perBtn = Math.max(4, Math.floor(nBtns / 6));
  for (let b = 0; b < 6; b++) {
    const cnt = b === 5 ? (nCab + nControls - s) : perBtn;
    const isFire = b === 0;
    const isAux = b === 1 || b === 3;
    const press = isFire ? arcade.btnFire : isAux ? arcade.btnAux : 0;
    const lift = 0.014 * (1 - press * 0.72);
    const hot = (isFire && (press > 0.25 || Math.sin(t * 5) > 0.6)) || (isAux && press > 0.35) ? 1 : 0;
    const [bu, bd] = BTN_POS[b];
    for (let j = 0; j < cnt && s < N; j++) {
      const th = (j / Math.max(1, cnt)) * TAU;
      const radScale = (j & 1) ? 1.0 : 0.62;
      evalArcadeDeck(bu + Math.cos(th) * 0.068 * radScale, bd + Math.sin(th) * 0.095 * radScale, lift);
      proj3(_cpX, _cpY, _cpZ);
      SX[s] = _px; SY[s] = _py; SA[s] = hot ? 1.0 : 0.84; SC[s] = hot; s++;
    }
  }

  // 3. 12 Animated Vector Space-Invaders on the Recessed Convex 4:3 CRT Glass
  const waveX = Math.sin(arcade.waveT * 1.55) * 0.22;
  const flap = Math.sin(escapement(t, 3.6, Math.PI)) > 0 ? 1 : -1;
  const perInv = Math.max(6, Math.floor(nInvaders / ARC_INV_N));
  const leadInv = ((t * 2.4) | 0) % ARC_INV_N;

  for (let idx = 0; idx < ARC_INV_N; idx++) {
    const r = (idx / ARC_INV_COLS) | 0;
    const c = idx % ARC_INV_COLS;
    const cnt = idx === ARC_INV_N - 1 ? (nCab + nControls + nInvaders - s) : perInv;
    const cu = ((c / (ARC_INV_COLS - 1)) * 2 - 1) * 0.54 + waveX;
    const cv = 0.20 + r * 0.23 + Math.cos(arcade.waveT * 2.1 + r) * 0.02;
    const hit = arcade.invHit[idx];
    const isHot = hit > 0.05 || idx === leadInv || r === ARC_INV_ROWS - 1 ? 1 : 0;

    for (let j = 0; j < cnt && s < N; j++) {
      const f = j / Math.max(1, cnt);
      let iu, iv, ial;
      if (hit > 0.05) {
        // Expanding #ff5a1f vector burst ring on CRT glass when intercepted by laser bolt
        const burstEnv = 1 - hit;
        const rad = 0.03 + burstEnv * 0.12 * ((j & 1) ? 1.0 : 0.62);
        const th = f * TAU + burstEnv * 2.4;
        iu = cu + Math.cos(th) * rad;
        iv = cv + Math.sin(th) * rad * 1.25;
        ial = clamp(hit * 1.25, 0.22, 1.0);
      } else if (f < 0.55) {
        // Crisp angular diamond invader core
        const g = (f / 0.55) * 4;
        const edge = g | 0;
        const k = g - edge;
        const rx = 0.068, ry = 0.052;
        const vx0 = edge === 0 ? 0 : edge === 1 ? rx : edge === 2 ? 0 : -rx;
        const vy0 = edge === 0 ? ry : edge === 1 ? 0 : edge === 2 ? -ry : 0;
        const vx1 = edge === 0 ? rx : edge === 1 ? 0 : edge === 2 ? -rx : 0;
        const vy1 = edge === 0 ? 0 : edge === 1 ? -ry : edge === 2 ? 0 : ry;
        iu = cu + lerp(vx0, vx1, k);
        iv = cv + lerp(vy0, vy1, k);
        ial = 0.94;
      } else {
        // Flapping vector invader side wings
        const side = (j & 1) ? 1 : -1;
        const wF = ((f - 0.55) / 0.45);
        iu = cu + side * (0.064 + wF * 0.048);
        iv = cv + flap * wF * 0.038;
        ial = 0.86;
      }
      evalArcadeCRT(clamp(iu, -0.96, 0.96), clamp(iv, -0.96, 0.96));
      proj3(_crtX, _crtY, _crtZ);
      SX[s] = _px; SY[s] = _py; SA[s] = ial; SC[s] = isHot; s++;
    }
  }

  // 4. Hero Vector Starfighter + Flickering Thruster Plume at CRT Bottom
  const su = arcade.shipX, sv = -0.76;
  const bankTilt = clamp(-arcade.shipVx * 0.025, -0.035, 0.035);
  const nHull = Math.round(nShip * 0.76);
  const nThrust = nShip - nHull;
  // Delta-wing vector starfighter perimeter: Nose -> Right Wingtip -> Right Tail -> Center Notch -> Left Tail -> Left Wingtip -> Nose
  const SHIP_PTS = [
    [0, 0.095],
    [0.105, -0.055],
    [0.045, -0.065],
    [0, -0.032],
    [-0.045, -0.065],
    [-0.105, -0.055],
  ];
  for (let i = 0; i < nHull && s < N; i++) {
    const g = (i / Math.max(1, nHull)) * SHIP_PTS.length;
    const ei = g | 0;
    const k = g - ei;
    const p0 = SHIP_PTS[ei % SHIP_PTS.length];
    const p1 = SHIP_PTS[(ei + 1) % SHIP_PTS.length];
    const du = lerp(p0[0], p1[0], k);
    const dv = lerp(p0[1], p1[1], k) + du * bankTilt * 4;
    evalArcadeCRT(clamp(su + du, -0.96, 0.96), clamp(sv + dv, -0.96, 0.96));
    proj3(_crtX, _crtY, _crtZ);
    SX[s] = _px; SY[s] = _py; SA[s] = 0.98; SC[s] = ei === 0 || ei === 5 ? 1 : 0; s++;
  }
  for (let i = 0; i < nThrust && s < N; i++) {
    const f = (i + 0.5) / Math.max(1, nThrust);
    const flicker = 0.045 + 0.035 * (0.5 + 0.5 * Math.sin(t * 28 + i));
    const spread = ((i % 3) - 1) * 0.016 * (1 - f * 0.6);
    evalArcadeCRT(clamp(su + spread, -0.96, 0.96), clamp(sv - 0.045 - f * flicker, -0.96, 0.96));
    proj3(_crtX, _crtY, _crtZ);
    SX[s] = _px; SY[s] = _py; SA[s] = 1.0 - f * 0.35; SC[s] = 1; s++;
  }

  // 5. 3 Live Plasma Laser Bolts + Scrolling CRT Vector Starfield
  const nBoltsTotal = Math.round(nFx * 0.45);
  const perBolt = Math.max(4, Math.floor(nBoltsTotal / ARC_BOLT_N));
  for (let bi = 0; bi < ARC_BOLT_N; bi++) {
    const b = arcade.bolts[bi];
    const cnt = bi === ARC_BOLT_N - 1 ? (nBoltsTotal - perBolt * (ARC_BOLT_N - 1)) : perBolt;
    for (let j = 0; j < cnt && s < N; j++) {
      const f = (j + 0.5) / Math.max(1, cnt);
      // Inactive bolt bots stay docked inside the starfighter nose cannon so firing launches them continuously
      const bu = b.active ? b.u : su;
      const bv = b.active ? (b.v + (f - 0.5) * 0.115) : (sv + 0.04 + f * 0.045);
      evalArcadeCRT(clamp(bu, -0.95, 0.95), clamp(bv, -0.95, 0.95));
      proj3(_crtX, _crtY, _crtZ);
      SX[s] = _px; SY[s] = _py; SA[s] = b.active ? 1.0 : 0.72; SC[s] = 1; s++;
    }
  }

  // Scrolling parallax CRT starfield + top HUD score/lives bar pips
  const rem = N - s;
  for (let i = 0; i < rem; i++) {
    if (i < 18) {
      // Top CRT HUD telemetry pips
      const hu = -0.82 + (i / 17) * 1.64;
      evalArcadeCRT(hu, 0.88);
      proj3(_crtX, _crtY, _crtZ);
      SX[s] = _px; SY[s] = _py; SA[s] = 0.70; SC[s] = i < 4 ? 1 : 0; s++;
    } else {
      let h = (i + 17) >>> 0;
      h ^= h >>> 16;
      h = Math.imul(h, 0x7feb352d) >>> 0;
      h ^= h >>> 15;
      h = Math.imul(h, 0x846ca68b) >>> 0;
      h ^= h >>> 16;
      const starU = (((h & 1023) / 1023) * 2 - 1) * 0.86;
      const spd = 0.20 + ((h >>> 10) & 7) * 0.04;
      const baseV = (((h >>> 13) & 1023) / 1023);
      const starV = 0.82 - (((baseV + t * spd) % 1) * 1.66);
      evalArcadeCRT(starU, starV);
      proj3(_crtX, _crtY, _crtZ);
      SX[s] = _px; SY[s] = _py; SA[s] = 0.24 + ((h & 3) * 0.06); SC[s] = 0; s++;
    }
  }
  fillRemainder(s);
}

// ---------------------------------------------------------------------------
// 8. PROJECT 3 · trade frontier (tf.senkrov.com)
// Steampunk/frontier 3D isometric diorama on a graduated survey plinth: half-timbered
// Clocktower Guildhall w/ escapement-ticking clock hands & exterior balance gear,
// rotating 6-blade wind-sawmill workshop, central pond square, A-frame pioneer tents,
// quarry jib-crane pasture, post-and-rail fence, & rolling spoked-wheel trade wagon
// ---------------------------------------------------------------------------
function townSlots(t) {
  const S = G.S * 0.73, cx = G.cx - G.S * 0.01, cy = G.cy + G.S * 0.14;
  const yaw = Math.PI * 0.25 + Math.sin(t * 0.34) * 0.13;
  const pitch = 0.56;
  const cyw = Math.cos(yaw), syw = Math.sin(yaw);
  const cp = Math.cos(pitch), spn = Math.sin(pitch);

  const P = (x, y, z) => {
    const x1 = x * cyw + z * syw;
    const z1 = -x * syw + z * cyw;
    const y2 = y * cp - z1 * spn;
    const z2 = y * spn + z1 * cp;
    const sc = 4.8 / (4.8 - z2 * 0.50);
    return [cx + x1 * S * sc, cy - y2 * S * sc];
  };
  const segs = [];
  const L = (a, b, al = 0.88, c = 0) => {
    segs.push([a[0], a[1], b[0], b[1], al, c]);
  };
  const boxWalls = (x0, x1, z0, z1, y0, y1, al = 0.84, c = 0, baseAl = 0.44) => {
    const b0 = P(x0, y0, z0), b1 = P(x1, y0, z0), b2 = P(x1, y0, z1), b3 = P(x0, y0, z1);
    const t0 = P(x0, y1, z0), t1 = P(x1, y1, z0), t2 = P(x1, y1, z1), t3 = P(x0, y1, z1);
    L(b0, b1, baseAl, c); L(b1, b2, baseAl * 1.25, c); L(b2, b3, baseAl * 1.25, c); L(b3, b0, baseAl, c);
    L(t0, t1, al, c);     L(t1, t2, al, c);            L(t2, t3, al, c);            L(t3, t0, al, c);
    L(b0, t0, al * 0.75, c); L(b1, t1, al, c); L(b2, t2, al, c); L(b3, t3, al * 0.9, c);
  };
  const gableRoof = (x0, x1, z0, z1, yBase, yPeak, axisX, al = 0.96, c = 0) => {
    if (axisX) {
      const zm = (z0 + z1) * 0.5;
      const e0 = P(x0, yBase, z0), e1 = P(x1, yBase, z0), e2 = P(x1, yBase, z1), e3 = P(x0, yBase, z1);
      const r0 = P(x0, yPeak, zm), r1 = P(x1, yPeak, zm);
      L(r0, r1, 1, c);
      L(e0, e1, al, c); L(e3, e2, al, c);
      L(e0, r0, al, c); L(r0, e3, al, c);
      L(e1, r1, al, c); L(r1, e2, al, c);
      const xm = (x0 + x1) * 0.5;
      const rm = P(xm, yPeak, zm);
      L(P(xm, yBase, z0), rm, al * 0.55, c);
      L(rm, P(xm, yBase, z1), al * 0.55, c);
    } else {
      const xm = (x0 + x1) * 0.5;
      const e0 = P(x0, yBase, z0), e1 = P(x1, yBase, z0), e2 = P(x1, yBase, z1), e3 = P(x0, yBase, z1);
      const r0 = P(xm, yPeak, z0), r1 = P(xm, yPeak, z1);
      L(r0, r1, 1, c);
      L(e0, e3, al, c); L(e1, e2, al, c);
      L(e0, r0, al, c); L(r0, e1, al, c);
      L(e3, r1, al, c); L(r1, e2, al, c);
      const zm = (z0 + z1) * 0.5;
      const rm = P(xm, yPeak, zm);
      L(P(x0, yBase, zm), rm, al * 0.55, c);
      L(rm, P(x1, yBase, zm), al * 0.55, c);
    }
  };

  // --- 1. 3D Beveled Steampunk Survey Plinth & Cobblestone Cross-Avenues ---
  const pl = 1.04, pyB = -0.075;
  L(P(-pl, 0, -pl), P(pl, 0, -pl), 0.26);
  L(P(pl, 0, -pl), P(pl, 0, pl), 0.26);
  L(P(-pl, 0, -pl), P(-pl, 0, pl), 0.52);
  L(P(-pl, 0, pl), P(pl, 0, pl), 0.52);
  // Lower beveled tabletop plinth rim + Vernier survey ticks along front faces
  L(P(-pl, pyB, -pl), P(-pl, pyB, pl), 0.64);
  L(P(-pl, pyB, pl), P(pl, pyB, pl), 0.64);
  L(P(-pl, 0, -pl), P(-pl, pyB, -pl), 0.55);
  L(P(-pl, 0, pl), P(-pl, pyB, pl), 0.85, 1);
  L(P(pl, 0, pl), P(pl, pyB, pl), 0.55);
  for (let i = 1; i < 12; i++) {
    const u = lerp(-pl, pl, i / 12);
    const yTick = i % 3 === 0 ? pyB : pyB * 0.55;
    L(P(-pl, 0, u), P(-pl, yTick, u), i % 3 === 0 ? 0.60 : 0.30);
    L(P(u, 0, pl), P(u, yTick, pl), i % 3 === 0 ? 0.60 : 0.30);
  }

  // Cobblestone cross-avenues framing the central pond square ([-0.27, 0.27])
  for (const r of [-0.27, 0.27]) {
    L(P(-1.0, 0, r), P(-0.27, 0, r), 0.36);
    L(P(0.27, 0, r), P(1.0, 0, r), 0.36);
    L(P(r, 0, -1.0), P(r, 0, -0.27), 0.36);
    L(P(r, 0, 0.27), P(r, 0, 1.0), 0.36);
  }
  L(P(-0.27, 0, -0.27), P(0.27, 0, -0.27), 0.48);
  L(P(0.27, 0, -0.27), P(0.27, 0, 0.27), 0.48);
  L(P(0.27, 0, 0.27), P(-0.27, 0, 0.27), 0.48);
  L(P(-0.27, 0, 0.27), P(-0.27, 0, -0.27), 0.48);

  // Wooden post-and-rail perimeter fence along front-left (x=-1) & front-right (z=+1) edges
  const fenceSpan = (ax, fixed, a0, a1) => {
    L(ax === 'x' ? P(a0, 0.048, fixed) : P(fixed, 0.048, a0), ax === 'x' ? P(a1, 0.048, fixed) : P(fixed, 0.048, a1), 0.56);
    L(ax === 'x' ? P(a0, 0.098, fixed) : P(fixed, 0.098, a0), ax === 'x' ? P(a1, 0.098, fixed) : P(fixed, 0.098, a1), 0.70);
    const posts = Math.max(2, Math.round(Math.abs(a1 - a0) / 0.19));
    for (let i = 0; i <= posts; i++) {
      const u = lerp(a0, a1, i / posts);
      L(ax === 'x' ? P(u, 0, fixed) : P(fixed, 0, u), ax === 'x' ? P(u, 0.118, fixed) : P(fixed, 0.118, u), 0.74);
    }
  };
  fenceSpan('z', -1.0, -1.0, 1.0);
  fenceSpan('x', 1.0, -1.0, -0.24);
  fenceSpan('x', 1.0, 0.24, 1.0);

  // 4 Wrought-iron gas/arc streetlamps around the central pond square
  for (const [lx, lz] of [[-0.23, -0.23], [0.23, -0.23], [0.23, 0.23], [-0.23, 0.23]]) {
    L(P(lx, 0, lz), P(lx, 0.17, lz), 0.72);
    L(P(lx - 0.018, 0.17, lz), P(lx + 0.018, 0.17, lz), 0.98, 1);
  }

  // --- 2. Hero Structure: Half-Timbered Clocktower Guildhall (upper-left block) ---
  boxWalls(-0.88, -0.36, -0.84, -0.38, 0, 0.40, 0.90, 0, 0.46);
  // Half-timber mid-story beam + diagonal X timber cross-bracing on facade
  L(P(-0.88, 0.20, -0.38), P(-0.36, 0.20, -0.38), 0.62);
  L(P(-0.36, 0.20, -0.84), P(-0.36, 0.20, -0.38), 0.62);
  L(P(-0.86, 0.21, -0.38), P(-0.69, 0.39, -0.38), 0.46);
  L(P(-0.69, 0.21, -0.38), P(-0.86, 0.39, -0.38), 0.46);
  L(P(-0.55, 0.21, -0.38), P(-0.38, 0.39, -0.38), 0.46);
  L(P(-0.38, 0.21, -0.38), P(-0.55, 0.39, -0.38), 0.46);
  boxWalls(-0.67, -0.57, -0.38, -0.35, 0, 0.16, 0.78, 0, 0.36);

  // Steep pitched terracotta-orange gable roof (acc = 1)
  gableRoof(-0.91, -0.33, -0.87, -0.35, 0.40, 0.69, true, 0.98, 1);

  // Square Clocktower Belfry + Steep Pyramidal Spire + Weathervane Finial
  boxWalls(-0.71, -0.53, -0.70, -0.52, 0.56, 0.89, 0.94, 0, 0.50);
  const pyrApex = P(-0.62, 1.12, -0.61);
  const ct0 = P(-0.73, 0.89, -0.72), ct1 = P(-0.51, 0.89, -0.72), ct2 = P(-0.51, 0.89, -0.50), ct3 = P(-0.73, 0.89, -0.50);
  L(ct0, ct1, 0.98, 1); L(ct1, ct2, 0.98, 1); L(ct2, ct3, 0.98, 1); L(ct3, ct0, 0.98, 1);
  L(ct0, pyrApex, 0.96, 1); L(ct1, pyrApex, 0.98, 1); L(ct2, pyrApex, 1.0, 1); L(ct3, pyrApex, 0.98, 1);
  L(pyrApex, P(-0.62, 1.22, -0.61), 0.96, 1); // brass weathervane mast
  L(P(-0.66, 1.19, -0.61), P(-0.58, 1.19, -0.61), 0.92, 1);
  // Twin circular clock dials on the two visible tower walls
  for (let side = 0; side < 2; side++) {
    for (let k = 0; k < 12; k++) {
      const a0 = (k / 12) * TAU, a1 = ((k + 1) / 12) * TAU;
      const r = 0.056;
      const p0 = side === 0
        ? P(-0.62 + Math.cos(a0) * r, 0.76 + Math.sin(a0) * r, -0.515)
        : P(-0.525, 0.76 + Math.sin(a0) * r, -0.61 + Math.cos(a0) * r);
      const p1 = side === 0
        ? P(-0.62 + Math.cos(a1) * r, 0.76 + Math.sin(a1) * r, -0.515)
        : P(-0.525, 0.76 + Math.sin(a1) * r, -0.61 + Math.cos(a1) * r);
      L(p0, p1, 0.94, 0);
    }
  }
  // Brick chimney stack
  boxWalls(-0.39, -0.33, -0.55, -0.49, 0.39, 0.76, 0.84, 0, 0.40);

  // --- 3. Pioneer A-Frame Canvas Tents & Campfire Pavilion (front-left block) ---
  const aFrameTent = (x0, x1, z0, z1, h) => {
    const xm = (x0 + x1) * 0.5;
    const c0 = P(x0, 0, z0), c1 = P(x1, 0, z0), c2 = P(x1, 0, z1), c3 = P(x0, 0, z1);
    const r0 = P(xm, h, z0), r1 = P(xm, h, z1);
    L(r0, r1, 0.98, 0);
    L(c0, c3, 0.72, 0); L(c1, c2, 0.80, 0);
    L(c0, r0, 0.86, 0); L(r0, c1, 0.86, 0);
    L(c3, r1, 0.95, 0); L(r1, c2, 0.95, 0);
    L(P(lerp(x0, xm, 0.35), 0, z1), r1, 0.55, 0);
    L(P(lerp(x1, xm, 0.35), 0, z1), r1, 0.55, 0);
  };
  aFrameTent(-0.89, -0.64, 0.35, 0.58, 0.28);
  aFrameTent(-0.87, -0.62, 0.65, 0.88, 0.27);

  L(P(-0.55, 0, 0.46), P(-0.55, 0.22, 0.46), 0.75);
  L(P(-0.34, 0, 0.46), P(-0.34, 0.22, 0.46), 0.75);
  L(P(-0.55, 0, 0.68), P(-0.55, 0.14, 0.68), 0.80);
  L(P(-0.34, 0, 0.68), P(-0.34, 0.14, 0.68), 0.80);
  L(P(-0.57, 0.22, 0.45), P(-0.32, 0.22, 0.45), 0.88);
  L(P(-0.57, 0.14, 0.69), P(-0.32, 0.14, 0.69), 0.92);
  L(P(-0.57, 0.22, 0.45), P(-0.57, 0.14, 0.69), 0.88);
  L(P(-0.32, 0.22, 0.45), P(-0.32, 0.14, 0.69), 0.88);
  for (let k = 0; k < 6; k++) {
    const a0 = (k / 6) * TAU, a1 = ((k + 1) / 6) * TAU;
    L(P(-0.45 + Math.cos(a0) * 0.055, 0.02, 0.81 + Math.sin(a0) * 0.055),
      P(-0.45 + Math.cos(a1) * 0.055, 0.02, 0.81 + Math.sin(a1) * 0.055), 0.98, 1);
  }
  L(P(-0.49, 0.01, 0.81), P(-0.45, 0.095, 0.81), 1.0, 1);
  L(P(-0.41, 0.01, 0.81), P(-0.45, 0.095, 0.81), 1.0, 1);

  // --- 4. Wind-Sawmill Timber Workshop & Stone Workyard (upper-right block) ---
  boxWalls(0.38, 0.85, -0.85, -0.48, 0, 0.28, 0.86, 0, 0.42);
  gableRoof(0.35, 0.88, -0.88, -0.45, 0.28, 0.50, false, 0.94, 0);
  boxWalls(0.40, 0.83, -0.48, -0.32, 0, 0.11, 0.64, 0, 0.34);

  // --- 5. Walled Pasture, Barn Shelter & Wooden Quarry Jib-Crane (front-right block) ---
  boxWalls(0.36, 0.86, 0.36, 0.84, 0, 0.10, 0.74, 0, 0.38);
  boxWalls(0.39, 0.60, 0.39, 0.56, 0.10, 0.21, 0.80, 0, 0.35);
  gableRoof(0.37, 0.62, 0.37, 0.58, 0.21, 0.32, true, 0.92, 0);
  // Compact steampunk jib-crane mast + boom + hanging hook inside right workyard
  L(P(0.77, 0, 0.44), P(0.77, 0.36, 0.44), 0.86, 0);
  L(P(0.77, 0.34, 0.44), P(0.61, 0.42, 0.58), 0.88, 1);
  L(P(0.77, 0.24, 0.44), P(0.67, 0.39, 0.53), 0.66, 0);
  L(P(0.61, 0.42, 0.58), P(0.61, 0.26, 0.58), 0.78, 1);
  for (const [sx0, sz0] of [[0.66, 0.66], [0.53, 0.72]]) {
    for (let k = 0; k < 6; k++) {
      const a0 = (k / 6) * TAU, a1 = ((k + 1) / 6) * TAU;
      L(P(sx0 + Math.cos(a0) * 0.042, 0.035, sz0 + Math.sin(a0) * 0.032),
        P(sx0 + Math.cos(a1) * 0.042, 0.035, sz0 + Math.sin(a1) * 0.032), 0.72, 0);
    }
  }

  // --- 6. Back-Ridge Stylized Forest Pines ---
  const treeCoords = [
    [0.08, -1.17, 0.38], [0.46, -1.19, 0.44], [0.84, -1.15, 0.39],
    [1.14, -0.78, 0.42], [1.16, -0.32, 0.38], [1.14, 0.18, 0.42], [1.13, 0.64, 0.36],
  ];
  for (const [tx, tz, th] of treeCoords) {
    L(P(tx, 0, tz), P(tx, th * 0.26, tz), 0.46);
    for (let tier = 0; tier < 2; tier++) {
      const yb = th * (0.24 + tier * 0.32);
      const yt = th * (0.70 + tier * 0.30);
      const rad = (0.122 - tier * 0.032) * (th / 0.40);
      const apex = P(tx, yt, tz);
      const c0 = P(tx - rad, yb, tz), c2 = P(tx + rad, yb, tz), c3 = P(tx, yb, tz + rad);
      L(c0, c3, 0.52); L(c3, c2, 0.52);
      L(c0, apex, 0.50); L(c2, apex, 0.50); L(c3, apex, 0.56);
    }
  }

  // --- 7. Dynamic Clockwork Slice: Escapement Clock Hands, Exterior Balance Gear, 6-Blade Windmill & Rolling Wagon ---
  const dynSegs = [];
  const DL = (a, b, al = 0.92, c = 0) => dynSegs.push([a[0], a[1], b[0], b[1], al, c]);

  // Escapement-ticking Clocktower hands + exterior brass balance-gear wheel on left tower wall!
  const minAng = escapement(t, 2.8, TAU / 12);
  const hrAng = minAng * 0.25 + 1.1;
  DL(P(-0.62, 0.76, -0.512), P(-0.62 + Math.cos(minAng) * 0.045, 0.76 + Math.sin(minAng) * 0.045, -0.512), 1.0, 1);
  DL(P(-0.62, 0.76, -0.512), P(-0.62 + Math.cos(hrAng) * 0.028, 0.76 + Math.sin(hrAng) * 0.028, -0.512), 0.95, 0);
  DL(P(-0.522, 0.76, -0.61), P(-0.522, 0.76 + Math.sin(minAng) * 0.045, -0.61 + Math.cos(minAng) * 0.045), 1.0, 1);
  // Exterior toothed brass balance wheel on left belfry wall (x = -0.715)
  const gRot = escapement(t, 3.6, -TAU / 16);
  for (let k = 0; k < 16; k++) {
    const a0 = gRot + (k / 16) * TAU, a1 = gRot + ((k + 1) / 16) * TAU;
    const r0 = k % 2 === 0 ? 0.068 : 0.084, r1 = k % 2 === 0 ? 0.084 : 0.068;
    DL(P(-0.718, 0.72 + Math.sin(a0) * r0, -0.61 + Math.cos(a0) * r0),
       P(-0.718, 0.72 + Math.sin(a1) * r1, -0.61 + Math.cos(a1) * r1), 0.90, 1);
  }

  // Rotating 6-Blade Steampunk Wind-Sawmill Turbine on Workshop Front Gable (0.615, 0.42, -0.44)
  const wRot = t * 1.65;
  const wHub = P(0.615, 0.42, -0.435);
  for (let b = 0; b < 6; b++) {
    const a = wRot + (b / 6) * TAU;
    const tip = P(0.615 + Math.cos(a) * 0.21, 0.42 + Math.sin(a) * 0.21, -0.435);
    const vane = P(0.615 + Math.cos(a + 0.16) * 0.18, 0.42 + Math.sin(a + 0.16) * 0.18, -0.435);
    DL(wHub, tip, 0.94, b % 2 === 0 ? 1 : 0);
    DL(tip, vane, 0.82, 0);
    DL(vane, P(0.615 + Math.cos(a) * 0.08, 0.42 + Math.sin(a) * 0.08, -0.435), 0.68, 0);
  }

  // Rolling 3D Covered Merchant Wagon w/ Rotating Spoked Wheels
  const wPhase = Math.sin(t * 0.44) * 0.64;
  const wx = wPhase, wz = 1.16;
  const wb0 = P(wx - 0.13, 0.055, wz - 0.075), wb1 = P(wx + 0.13, 0.055, wz - 0.075);
  const wb2 = P(wx + 0.13, 0.055, wz + 0.075), wb3 = P(wx - 0.13, 0.055, wz + 0.075);
  const wt0 = P(wx - 0.13, 0.115, wz - 0.075), wt1 = P(wx + 0.13, 0.115, wz - 0.075);
  const wt2 = P(wx + 0.13, 0.115, wz + 0.075), wt3 = P(wx - 0.13, 0.115, wz + 0.075);
  DL(wb0, wb1, 0.55); DL(wb1, wb2, 0.72); DL(wb2, wb3, 0.78); DL(wb3, wb0, 0.55);
  DL(wt0, wt1, 0.88); DL(wt1, wt2, 0.92); DL(wt2, wt3, 0.94); DL(wt3, wt0, 0.88);
  DL(wb0, wt0, 0.75); DL(wb1, wt1, 0.85); DL(wb2, wt2, 0.90); DL(wb3, wt3, 0.85);
  const hoopXs = [wx - 0.115, wx, wx + 0.115];
  const hoopTops = [];
  for (const hx of hoopXs) {
    let prev = null;
    for (let k = 0; k <= 6; k++) {
      const a = (k / 6) * Math.PI;
      const cur = P(hx, 0.115 + Math.sin(a) * 0.105, wz - Math.cos(a) * 0.078);
      if (prev) DL(prev, cur, 0.98, 1);
      prev = cur;
      if (k === 3) hoopTops.push(cur);
    }
  }
  DL(hoopTops[0], hoopTops[2], 1.0, 1);
  const spinW = -wPhase * 16;
  for (const [whx, whz] of [[wx - 0.088, wz + 0.082], [wx + 0.088, wz + 0.082], [wx - 0.088, wz - 0.082], [wx + 0.088, wz - 0.082]]) {
    for (let k = 0; k < 8; k++) {
      const a0 = spinW + (k / 8) * TAU, a1 = spinW + ((k + 1) / 8) * TAU;
      DL(P(whx + Math.cos(a0) * 0.048, 0.05 + Math.sin(a0) * 0.048, whz),
         P(whx + Math.cos(a1) * 0.048, 0.05 + Math.sin(a1) * 0.048, whz), 0.88, 0);
    }
    // 2 crossed wheel spokes
    for (let spk = 0; spk < 2; spk++) {
      const a = spinW + spk * Math.PI * 0.5;
      DL(P(whx - Math.cos(a) * 0.046, 0.05 - Math.sin(a) * 0.046, whz),
         P(whx + Math.cos(a) * 0.046, 0.05 + Math.sin(a) * 0.046, whz), 0.58, 0);
    }
  }

  const nArch = Math.round(N * 0.76);
  const nDyn = Math.round(N * 0.14);
  const nPond = Math.round(N * 0.08);
  const nWisp = N - nArch - nDyn - nPond;
  let s = traceInto(segs, nArch, 0);
  s = traceInto(dynSegs, nDyn, s);

  // --- 8. Central Circular Pond + Breathing Concentric Water Ripples ---
  const nRimP = Math.round(nPond * 0.56);
  const nRipP = nPond - nRimP;
  const invRimP = TAU / Math.max(1, nRimP);
  for (let i = 0; i < nRimP; i++) {
    const th = i * invRimP;
    const x = Math.cos(th) * 0.195, z = Math.sin(th) * 0.195;
    const x1 = x * cyw + z * syw, z1 = -x * syw + z * cyw;
    const y2 = 0.005 * cp - z1 * spn, z2 = 0.005 * spn + z1 * cp;
    const sc = (4.8 / (4.8 - z2 * 0.50)) * S;
    SX[s] = cx + x1 * sc; SY[s] = cy - y2 * sc; SA[s] = 0.92; SC[s] = 0; s++;
  }
  const invRipP = TAU / Math.max(1, nRipP);
  for (let i = 0; i < nRipP && s < N; i++) {
    const ring = i & 1;
    const rr = (ring ? 0.125 : 0.068) + Math.sin(t * 1.8 - ring * 1.4) * 0.016;
    const th = i * invRipP + t * 0.15;
    const x = Math.cos(th) * rr, z = Math.sin(th) * rr;
    const x1 = x * cyw + z * syw, z1 = -x * syw + z * cyw;
    const y2 = 0.004 * cp - z1 * spn, z2 = 0.004 * spn + z1 * cp;
    const sc = (4.8 / (4.8 - z2 * 0.50)) * S;
    SX[s] = cx + x1 * sc; SY[s] = cy - y2 * sc; SA[s] = ring ? 0.44 : 0.65; SC[s] = 0; s++;
  }

  // --- 9. Non-wrapping Chimney & Campfire Steam/Smoke Curls ---
  const invWisp = 1 / Math.max(1, nWisp);
  for (let i = 0; i < nWisp && s < N; i++) {
    const isCamp = i % 3 === 0;
    const f = (i + 0.5) * invWisp;
    const bx = isCamp ? -0.45 : -0.36;
    const bz = isCamp ? 0.81 : -0.52;
    const by = (isCamp ? 0.10 : 0.77) + f * (isCamp ? 0.20 : 0.28);
    const x = bx + Math.sin(f * 6 - t * 2.8 + (isCamp ? 1.5 : 0)) * 0.032 * (0.25 + f) + f * 0.05;
    const z = bz + Math.cos(f * 4 - t * 2.2) * 0.02 * f;
    const x1 = x * cyw + z * syw, z1 = -x * syw + z * cyw;
    const y2 = by * cp - z1 * spn, z2 = by * spn + z1 * cp;
    const sc = (4.8 / (4.8 - z2 * 0.50)) * S;
    SX[s] = cx + x1 * sc; SY[s] = cy - y2 * sc; SA[s] = (1 - f * 0.78) * 0.54; SC[s] = isCamp && f < 0.28 ? 1 : 0; s++;
  }
  fillRemainder(s);
}

// ---------------------------------------------------------------------------
// 8b. PROJECT 1 · sanctum (sanctum.senkrov.com)
// 3D eclipsed blood crescent moon overhanging a circular ritual arena inscribed
// with sacred octagram & rune-ring sigil geometry, while a curved katana carves
// blazing #ff5a1f Blood Sweep crescent slash arcs and parries incoming phantom
// orbs with expanding 3D shockwave rings
// ---------------------------------------------------------------------------
const BC_ORB_N = 4;
const BC_PARRY_N = 3;

const BC_MOON = (() => {
  const R1 = 0.375;
  const R2 = 0.323;
  const d = 0.127;
  const alpha = 0.48;
  const cosTh = clamp((R1 * R1 + d * d - R2 * R2) / (2 * R1 * d), -0.999, 0.999);
  const thCusp = Math.acos(cosTh);
  const cosPh = clamp((R1 * cosTh - d) / R2, -0.999, 0.999);
  const phCusp = Math.acos(cosPh);
  return {
    mx: -0.06,
    my: 0.60,
    mz: -0.26,
    R1,
    R2,
    ox: d * Math.cos(alpha),
    oy: d * Math.sin(alpha),
    alpha,
    thCusp,
    phCusp,
    span1: TAU - 2 * thCusp,
    span2: TAU - 2 * phCusp,
  };
})();

const bcState = {
  clock: 0,
  bladeAng: 0.82,
  slashStart: -1.42,
  slashEnd: 0.92,
  slashProg: 0.92,
  slashFade: 0.94,
  slashDir: 1,
  slashTilt: 0.19,
  slashCd: 0.14,
  spawnAngle: 2.15,
  nextParry: 1,
  orbs: [
    { ang: 1.95, r: 0.44, vr: -0.46, spin: 0.34, yOff: 0.03, state: 0, flash: 0 },
    { ang: 3.68, r: 0.63, vr: -0.44, spin: -0.30, yOff: -0.02, state: 0, flash: 0 },
    { ang: 5.24, r: 0.81, vr: -0.45, spin: 0.28, yOff: 0.04, state: 0, flash: 0 },
    { ang: 0.56, r: 0.54, vr: 1.38, spin: -0.55, yOff: 0.01, state: 1, flash: 0.78 },
  ],
  parries: [
    { x: Math.cos(0.56) * 0.31, y: -0.17, z: Math.sin(0.56) * 0.31, r: 0.11, life: 0.74, ang: 0.56, tilt: 0.19 },
    { x: -0.25, y: -0.35, z: 0, r: 0.04, life: 0, ang: 2.6, tilt: -0.18 },
    { x: 0, y: -0.35, z: 0.25, r: 0.04, life: 0, ang: 4.7, tilt: 0.16 },
  ],
};

const BC_ARENA_3D = (() => {
  const segs = [];
  const L = (x0, y0, z0, x1, y1, z1, al = 0.82, acc = 0) => {
    segs.push([x0, y0, z0, x1, y1, z1, al, acc]);
  };
  const yF = -0.35;
  const yP = -0.405;
  const rOut = 0.88;
  const rPlinth = 0.905;
  const rMid = 0.77;
  const rSig = 0.55;
  const rIn = 0.25;

  // 1. Outer circular stone ritual arena ring + stepped plinth skirt
  const nOut = 64;
  for (let i = 0; i < nOut; i++) {
    const a0 = (i / nOut) * TAU, a1 = ((i + 1) / nOut) * TAU;
    L(Math.cos(a0) * rOut, yF, Math.sin(a0) * rOut, Math.cos(a1) * rOut, yF, Math.sin(a1) * rOut, 0.90, 0);
    if ((i & 1) === 0) {
      const a2 = ((i + 2) / nOut) * TAU;
      L(Math.cos(a0) * rPlinth, yP, Math.sin(a0) * rPlinth, Math.cos(a2) * rPlinth, yP, Math.sin(a2) * rPlinth, 0.42, 0);
    }
    if ((i & 3) === 0) {
      L(Math.cos(a0) * rOut, yF, Math.sin(a0) * rOut, Math.cos(a0) * rPlinth, yP, Math.sin(a0) * rPlinth, 0.52, 0);
    }
  }

  // 2. Inner rune-track boundary circle (R = 0.77) + 16 inscribed geometric rune glyphs
  const nMid = 56;
  for (let i = 0; i < nMid; i++) {
    const a0 = (i / nMid) * TAU, a1 = ((i + 1) / nMid) * TAU;
    L(Math.cos(a0) * rMid, yF, Math.sin(a0) * rMid, Math.cos(a1) * rMid, yF, Math.sin(a1) * rMid, 0.62, 0);
  }
  for (let g = 0; g < 16; g++) {
    const a = (g / 16) * TAU;
    const isCard = (g & 3) === 0;
    const acc = isCard ? 1 : 0;
    const al = isCard ? 0.92 : 0.58;
    const rA = 0.79, rB = 0.858, rM = 0.824;
    const da = 0.042;
    if ((g & 1) === 0) {
      // Diamond / elder bind-rune seal
      L(Math.cos(a) * rA, yF, Math.sin(a) * rA, Math.cos(a + da) * rM, yF, Math.sin(a + da) * rM, al, acc);
      L(Math.cos(a + da) * rM, yF, Math.sin(a + da) * rM, Math.cos(a) * rB, yF, Math.sin(a) * rB, al, acc);
      L(Math.cos(a) * rB, yF, Math.sin(a) * rB, Math.cos(a - da) * rM, yF, Math.sin(a - da) * rM, al, acc);
      L(Math.cos(a - da) * rM, yF, Math.sin(a - da) * rM, Math.cos(a) * rA, yF, Math.sin(a) * rA, al, acc);
    } else {
      // Angular rune chevron + staff
      L(Math.cos(a) * rA, yF, Math.sin(a) * rA, Math.cos(a) * rB, yF, Math.sin(a) * rB, al, 0);
      L(Math.cos(a - da * 0.85) * rM, yF, Math.sin(a - da * 0.85) * rM, Math.cos(a) * rB, yF, Math.sin(a) * rB, al * 0.85, 0);
      L(Math.cos(a + da * 0.85) * rM, yF, Math.sin(a + da * 0.85) * rM, Math.cos(a) * rB, yF, Math.sin(a) * rB, al * 0.85, 0);
    }
  }

  // 3. Sacred Octagram Ritual Sigil (twin counter-rotated inscribed squares) + 8 radial ley channels
  for (let sq = 0; sq < 2; sq++) {
    const off = sq * (Math.PI * 0.25);
    for (let k = 0; k < 4; k++) {
      const a0 = off + k * (Math.PI * 0.5);
      const a1 = off + (k + 1) * (Math.PI * 0.5);
      L(Math.cos(a0) * rSig, yF, Math.sin(a0) * rSig, Math.cos(a1) * rSig, yF, Math.sin(a1) * rSig, 0.48, 0);
    }
  }
  for (let k = 0; k < 8; k++) {
    const a = k * (Math.PI * 0.25);
    const ca = Math.cos(a), sa = Math.sin(a);
    L(ca * rIn, yF, sa * rIn, ca * rMid, yF, sa * rMid, (k & 1) === 0 ? 0.50 : 0.34, 0);
  }

  // 4. Inner Duelist Sanctuary Circle (R = 0.25) + Inscribed Floor Blood-Crescent Crest
  const nIn = 36;
  for (let i = 0; i < nIn; i++) {
    const a0 = (i / nIn) * TAU, a1 = ((i + 1) / nIn) * TAU;
    L(Math.cos(a0) * rIn, yF, Math.sin(a0) * rIn, Math.cos(a1) * rIn, yF, Math.sin(a1) * rIn, 0.78, 0);
  }
  const nCrest = 14;
  for (let i = 0; i < nCrest; i++) {
    const u0 = i / nCrest, u1 = (i + 1) / nCrest;
    const a0 = -2.15 + u0 * 4.30, a1 = -2.15 + u1 * 4.30;
    L(Math.cos(a0) * 0.16, yF, Math.sin(a0) * 0.16, Math.cos(a1) * 0.16, yF, Math.sin(a1) * 0.16, 0.84, 1);
    const b0 = -1.75 + u0 * 3.50, b1 = -1.75 + u1 * 3.50;
    L(0.048 + Math.cos(b0) * 0.128, yF, Math.sin(b0) * 0.128, 0.048 + Math.cos(b1) * 0.128, yF, Math.sin(b1) * 0.128, 0.72, 1);
  }

  // 5. Four Flanking Ritual Boundary Monoliths framing the rear crescent horizon
  for (const [mAng, mH] of [[-2.68, 0.24], [-2.14, 0.24], [-1.00, 0.24], [-0.46, 0.24]]) {
    const mx = Math.cos(mAng) * 0.89, mz = Math.sin(mAng) * 0.89;
    const tx = -Math.sin(mAng) * 0.032, tz = Math.cos(mAng) * 0.032;
    const rx = Math.cos(mAng) * 0.024, rz = Math.sin(mAng) * 0.024;
    const yTop = yF + mH;
    // Tapered monolith edges
    L(mx - tx - rx, yF, mz - tz - rz, mx - tx * 0.62 - rx * 0.62, yTop, mz - tz * 0.62 - rz * 0.62, 0.70, 0);
    L(mx + tx - rx, yF, mz + tz - rz, mx + tx * 0.62 - rx * 0.62, yTop, mz + tz * 0.62 - rz * 0.62, 0.70, 0);
    L(mx + tx + rx, yF, mz + tz + rz, mx + tx * 0.62 + rx * 0.62, yTop, mz + tz * 0.62 + rz * 0.62, 0.56, 0);
    L(mx - tx * 0.62 - rx * 0.62, yTop, mz - tz * 0.62 - rz * 0.62, mx, yTop + 0.055, mz, 0.86, 0);
    L(mx + tx * 0.62 - rx * 0.62, yTop, mz + tz * 0.62 - rz * 0.62, mx, yTop + 0.055, mz, 0.86, 0);
    // Floating #ff5a1f blood-rune crystal above monolith apex
    const cy0 = yTop + 0.085, cy1 = yTop + 0.145, cyM = yTop + 0.115;
    L(mx, cy0, mz, mx + tx * 0.55, cyM, mz + tz * 0.55, 0.96, 1);
    L(mx + tx * 0.55, cyM, mz + tz * 0.55, mx, cy1, mz, 0.96, 1);
    L(mx, cy1, mz, mx - tx * 0.55, cyM, mz - tz * 0.55, 0.96, 1);
    L(mx - tx * 0.55, cyM, mz - tz * 0.55, mx, cy0, mz, 0.96, 1);
  }

  return segs;
})();

const _bcSegBuf = Array.from({ length: BC_ARENA_3D.length }, () => [0, 0, 0, 0, 0, 0]);

function triggerBloodSlash(impactAng, yHit, rHit, spawnParry) {
  bcState.slashDir = -bcState.slashDir;
  const sweepSpan = 2.38;
  bcState.slashStart = impactAng - bcState.slashDir * (sweepSpan * 0.56);
  bcState.slashEnd = impactAng + bcState.slashDir * (sweepSpan * 0.44);
  bcState.slashProg = 0.18;
  bcState.slashFade = 1.0;
  bcState.slashTilt = bcState.slashDir * (0.16 + 0.06 * Math.sin(bcState.clock * 1.7));
  bcState.slashCd = 0.24;

  if (spawnParry) {
    const p = bcState.parries[bcState.nextParry];
    bcState.nextParry = (bcState.nextParry + 1) % BC_PARRY_N;
    p.x = Math.cos(impactAng) * rHit;
    p.y = yHit;
    p.z = Math.sin(impactAng) * rHit;
    p.r = 0.038;
    p.life = 1.0;
    p.ang = impactAng;
    p.tilt = bcState.slashTilt;
  }
}

function stepSanctum(dt) {
  bcState.clock += dt;
  bcState.slashCd = Math.max(0, bcState.slashCd - dt);

  // Advance katana swing progress & lingering blood-crescent trail
  if (bcState.slashProg < 1) {
    bcState.slashProg = Math.min(1, bcState.slashProg + dt * 4.4);
  } else {
    bcState.slashFade = Math.max(0.46, bcState.slashFade - dt * 0.85);
  }
  const eased = 1 - Math.pow(1 - bcState.slashProg, 3);
  bcState.bladeAng = lerp(bcState.slashStart, bcState.slashEnd, eased);

  // Advance expanding 3D parry shockwave rings
  for (let i = 0; i < BC_PARRY_N; i++) {
    const p = bcState.parries[i];
    if (p.life > 0) {
      p.r += dt * (0.46 * p.life + 0.14);
      p.life = Math.max(0, p.life - dt * 1.55);
    }
  }

  // Advance incoming & deflected phantom orbs
  let parriedThisStep = false;
  for (let i = 0; i < BC_ORB_N; i++) {
    const o = bcState.orbs[i];
    if (o.state === 0) {
      o.r += o.vr * dt;
      o.ang += o.spin * dt;
      if (!parriedThisStep && o.r <= 0.33 && bcState.slashCd <= 0) {
        parriedThisStep = true;
        const yHit = -0.18 + o.yOff;
        triggerBloodSlash(o.ang, yHit, o.r, true);
        o.state = 1;
        o.vr = 1.42;
        o.spin = -o.spin * 1.75;
        o.flash = 1.0;
      } else if (o.r < 0.24) {
        // Fallback auto-deflect if two orbs arrive simultaneously during slash cooldown
        const yHit = -0.18 + o.yOff;
        triggerBloodSlash(o.ang, yHit, 0.28, true);
        o.r = 0.29;
        o.state = 1;
        o.vr = 1.36;
        o.flash = 1.0;
      }
    } else {
      o.r += o.vr * dt;
      o.ang += o.spin * dt;
      o.flash = Math.max(0.25, o.flash - dt * 1.4);
      if (o.r >= 0.94) {
        bcState.spawnAngle = (bcState.spawnAngle + 2.39996323) % TAU;
        o.ang = bcState.spawnAngle;
        o.r = 0.90;
        o.vr = -(0.41 + (i & 1) * 0.06);
        o.spin = ((i & 1) ? 1 : -1) * (0.26 + (i % 3) * 0.05);
        o.yOff = ((i % 3) - 1) * 0.032;
        o.state = 0;
        o.flash = 0;
      }
    }
  }
}

function sanctumSlots(t) {
  const S = G.S * 0.85;
  const cx = G.cx, cy = G.cy + G.S * 0.035;
  const yaw = Math.sin(t * 0.24) * 0.16;
  const pitch = 0.45 + Math.sin(t * 0.29) * 0.025;
  const cyw = Math.cos(yaw), syw = Math.sin(yaw);
  const cp = Math.cos(pitch), spn = Math.sin(pitch);

  let _px = 0, _py = 0;
  const proj3 = (x, y, z) => {
    const x1 = x * cyw + z * syw;
    const z1 = -x * syw + z * cyw;
    const y2 = y * cp - z1 * spn;
    const z2 = y * spn + z1 * cp;
    const sc = (4.2 / Math.max(0.9, 4.2 - z2 * 0.54)) * S;
    _px = cx + x1 * sc;
    _py = cy - y2 * sc;
  };

  const nArena = Math.round(N * 0.43);
  const nMoon = Math.round(N * 0.24);
  const nBlade = Math.round(N * 0.08);
  const nSlash = Math.round(N * 0.14);
  const nFx = Math.max(64, N - nArena - nMoon - nBlade - nSlash);

  // 1. Project precomputed 3D circular ritual arena, rune track, octagram sigil & monoliths
  const arLen = BC_ARENA_3D.length;
  for (let i = 0; i < arLen; i++) {
    const sg = BC_ARENA_3D[i];
    const dst = _bcSegBuf[i];
    proj3(sg[0], sg[1], sg[2]);
    dst[0] = _px; dst[1] = _py;
    proj3(sg[3], sg[4], sg[5]);
    dst[2] = _px; dst[3] = _py;
    dst[4] = sg[6]; dst[5] = sg[7];
  }
  let s = traceInto(_bcSegBuf, nArena, 0);

  // 2. Overhanging 3D Eclipsed Blood Crescent Moon
  const { mx, my, mz, R1, R2, ox, oy, alpha, thCusp, phCusp, span1, span2 } = BC_MOON;
  const moonBob = Math.sin(t * 0.72) * 0.012;
  const nInnerRim = Math.round(nMoon * 0.33);
  const nOuterRim = Math.round(nMoon * 0.26);
  const nBody = Math.round(nMoon * 0.29);
  const nCorona = nMoon - nInnerRim - nOuterRim - nBody;

  // Blazing #ff5a1f inner blood-eclipse terminator arc from horn to horn
  for (let i = 0; i < nInnerRim && s < N; i++) {
    const u = i / Math.max(1, nInnerRim - 1);
    const a2 = alpha + phCusp + u * span2;
    const lx = ox + Math.cos(a2) * R2;
    const ly = oy + Math.sin(a2) * R2;
    const dz = Math.sqrt(Math.max(0, R1 * R1 - lx * lx - ly * ly)) * 0.42;
    proj3(mx + lx, my + moonBob + ly, mz + dz);
    SX[s] = _px; SY[s] = _py; SA[s] = 1.0; SC[s] = 1; s++;
  }

  // Crisp outer lunar limb (bone-white belly tapering into blazing #ff5a1f crescent horns)
  for (let i = 0; i < nOuterRim && s < N; i++) {
    const u = i / Math.max(1, nOuterRim - 1);
    const a1 = alpha + thCusp + u * span1;
    const lx = Math.cos(a1) * R1;
    const ly = Math.sin(a1) * R1;
    const hornTip = u < 0.15 || u > 0.85 ? 1 : 0;
    proj3(mx + lx, my + moonBob + ly, mz);
    SX[s] = _px; SY[s] = _py; SA[s] = 0.98; SC[s] = hornTip; s++;
  }

  // Volumetric 3D spherical crescent surface contour ribs
  for (let i = 0; i < nBody && s < N; i++) {
    const u = (i + 0.5) / Math.max(1, nBody);
    // Bias density slightly toward the sculpted crescent belly while still reaching both horns
    const a1 = alpha + thCusp + u * span1;
    const a2 = alpha + phCusp + u * span2;
    const outX = Math.cos(a1) * R1, outY = Math.sin(a1) * R1;
    const inX = ox + Math.cos(a2) * R2, inY = oy + Math.sin(a2) * R2;
    const w = 0.12 + 0.78 * (((i * 7) % 11) / 10);
    const lx = lerp(inX, outX, w);
    const ly = lerp(inY, outY, w);
    const dz = Math.sqrt(Math.max(0, R1 * R1 - lx * lx - ly * ly)) * 0.48;
    const penumbra = w < 0.30 ? 1 : 0;
    proj3(mx + lx, my + moonBob + ly, mz + dz);
    SX[s] = _px; SY[s] = _py; SA[s] = penumbra ? 0.88 : 0.62; SC[s] = penumbra; s++;
  }

  // Whisper-faint occulted dark-limb silhouette + rising blood-eclipse ember motes
  const nOccLimb = Math.round(nCorona * 0.58);
  const nEmbers = nCorona - nOccLimb;
  const darkSpan = 2 * thCusp;
  for (let i = 0; i < nOccLimb && s < N; i++) {
    const u = (i + 0.5) / Math.max(1, nOccLimb);
    const aDark = alpha - thCusp + u * darkSpan;
    proj3(mx + Math.cos(aDark) * R1, my + moonBob + Math.sin(aDark) * R1, mz - 0.02);
    SX[s] = _px; SY[s] = _py; SA[s] = 0.19; SC[s] = 0; s++;
  }
  for (let i = 0; i < nEmbers && s < N; i++) {
    const h = Math.imul(i + 31, 0x7feb352d) >>> 0;
    const rise = (((h & 1023) / 1023) + t * (0.14 + ((h >>> 10) & 3) * 0.03)) % 1;
    const angE = ((h >>> 14) / 262144) * TAU + t * 0.18;
    const radE = lerp(0.54, 0.28, rise);
    const ex = lerp(0, mx, rise * 0.72) + Math.cos(angE) * radE;
    const ez = lerp(0, mz, rise * 0.72) + Math.sin(angE) * radE * 0.65;
    const ey = lerp(-0.30, my - 0.16, rise);
    proj3(ex, ey, ez);
    SX[s] = _px; SY[s] = _py; SA[s] = 0.78 * Math.sin(rise * Math.PI); SC[s] = 1; s++;
  }

  // 3. Curved 3D Katana / Crescent Blade at Center Duelist Locus
  const bAng = bcState.bladeAng;
  const sTilt = bcState.slashTilt;
  const dirS = bcState.slashDir;
  const slashPlaneY = (ang, rad) => -0.17 + Math.sin(ang - bcState.slashStart) * sTilt * rad;

  const cB = Math.cos(bAng), sB = Math.sin(bAng);
  const tBx = -sB * dirS, tBz = cB * dirS; // cutting direction tangent
  const pivR = 0.09, tipR = 0.57;

  const nEdge = Math.round(nBlade * 0.36);
  const nSpine = Math.round(nBlade * 0.24);
  const nFuller = Math.round(nBlade * 0.22);
  const nHilt = nBlade - nEdge - nSpine - nFuller;

  // Curved honed steel cutting edge (ha) with authentic sori camber
  for (let i = 0; i < nEdge && s < N; i++) {
    const f = i / Math.max(1, nEdge - 1);
    const r = lerp(pivR, tipR, f);
    const sori = 0.058 * f * f;
    const wx = cB * r + tBx * (0.014 + sori);
    const wz = sB * r + tBz * (0.014 + sori);
    proj3(wx, slashPlaneY(bAng, r), wz);
    SX[s] = _px; SY[s] = _py; SA[s] = 1.0; SC[s] = 0; s++;
  }
  // Curved spine (mune) meeting the edge at kissaki tip
  for (let i = 0; i < nSpine && s < N; i++) {
    const f = i / Math.max(1, nSpine - 1);
    const r = lerp(pivR, tipR, f);
    const taper = f > 0.86 ? (1 - (f - 0.86) / 0.14) : 1;
    const sori = 0.058 * f * f - 0.016 * taper;
    const wx = cB * r + tBx * sori;
    const wz = sB * r + tBz * sori;
    proj3(wx, slashPlaneY(bAng, r) + 0.005, wz);
    SX[s] = _px; SY[s] = _py; SA[s] = 0.84; SC[s] = 0; s++;
  }
  // Glowing #ff5a1f blood-infused blade fuller (bo-hi)
  for (let i = 0; i < nFuller && s < N; i++) {
    const f = (i + 0.5) / Math.max(1, nFuller) * 0.90;
    const r = lerp(pivR + 0.02, tipR, f);
    const sori = 0.058 * f * f + 0.004;
    proj3(cB * r + tBx * sori, slashPlaneY(bAng, r) + 0.002, sB * r + tBz * sori);
    SX[s] = _px; SY[s] = _py; SA[s] = 1.0; SC[s] = 1; s++;
  }
  // Circular tsuba handguard + two-handed wrapped tsuka hilt
  const nTsuba = Math.round(nHilt * 0.48);
  const nGrip = nHilt - nTsuba;
  const gY = slashPlaneY(bAng, pivR);
  for (let i = 0; i < nTsuba && s < N; i++) {
    const th = (i / Math.max(1, nTsuba)) * TAU;
    const gx = cB * pivR + tBx * Math.cos(th) * 0.038;
    const gz = sB * pivR + tBz * Math.cos(th) * 0.038;
    const gy = gY + Math.sin(th) * 0.038;
    proj3(gx, gy, gz);
    SX[s] = _px; SY[s] = _py; SA[s] = 0.96; SC[s] = 1; s++;
  }
  for (let i = 0; i < nGrip && s < N; i++) {
    const f = (i + 0.5) / Math.max(1, nGrip);
    const r = lerp(pivR, -0.075, f);
    proj3(cB * r, slashPlaneY(bAng, r), sB * r);
    SX[s] = _px; SY[s] = _py; SA[s] = 0.90; SC[s] = f > 0.86 ? 1 : 0; s++;
  }

  // 4. Live #ff5a1f Blood Sweep Crescent Slash Arc
  const headAng = bcState.bladeAng;
  const rawSpan = headAng - bcState.slashStart;
  const activeSpan = Math.abs(rawSpan) < 0.35 ? bcState.slashDir * 1.65 : rawSpan;
  const tailAng = headAng - activeSpan;
  const fade = bcState.slashFade;

  const nArcRim = Math.round(nSlash * 0.38);
  const nArcRibs = Math.round(nSlash * 0.46);
  const nArcSparks = nSlash - nArcRim - nArcRibs;

  // Razor-sharp outer crescent slash cutting edge
  for (let i = 0; i < nArcRim && s < N; i++) {
    const u = i / Math.max(1, nArcRim - 1); // 0 = trailing tail -> 1 = leading katana tip
    const ang = lerp(tailAng, headAng, u);
    const rOutS = 0.575 - (1 - u) * 0.055;
    const al = clamp((0.28 + 0.72 * Math.pow(u, 0.55)) * fade, 0.20, 1.0);
    proj3(Math.cos(ang) * rOutS, slashPlaneY(ang, rOutS), Math.sin(ang) * rOutS);
    // Searing white-hot flash at the very leading edge (u > 0.91), blazing #ff5a1f across the blood crescent
    SX[s] = _px; SY[s] = _py; SA[s] = al; SC[s] = u > 0.91 && bcState.slashProg < 0.95 ? 0 : 1; s++;
  }

  // Multi-filament crescent-tapered blood ribbon body (tapers to needle cusps at u=0 and u=1)
  const nLanes = 5;
  for (let i = 0; i < nArcRibs && s < N; i++) {
    const lane = i % nLanes;
    const rank = (i / nLanes) | 0;
    const perLane = Math.max(1, Math.ceil(nArcRibs / nLanes));
    const u = (rank + 0.5) / perLane;
    const ang = lerp(tailAng, headAng, u);
    const crescentWidth = 0.19 * Math.sin(Math.pow(u, 0.72) * Math.PI);
    const rOutS = 0.572 - (1 - u) * 0.055;
    const v = (lane + 1) / (nLanes + 1);
    const rad = rOutS - v * crescentWidth;
    const al = clamp((0.22 + 0.72 * u) * (1.05 - v * 0.42) * fade, 0.18, 0.98);
    proj3(Math.cos(ang) * rad, slashPlaneY(ang, rad), Math.sin(ang) * rad);
    SX[s] = _px; SY[s] = _py; SA[s] = al; SC[s] = 1; s++;
  }

  // Centrifugal #ff5a1f blood-ember droplets peeling off the outer slash wake
  for (let i = 0; i < nArcSparks && s < N; i++) {
    const u = (i + 0.5) / Math.max(1, nArcSparks) * 0.88;
    const ang = lerp(tailAng, headAng, u);
    const fling = 0.025 + ((i * 5) % 9) * 0.011 + (1 - u) * 0.045;
    const rad = 0.575 + fling;
    proj3(Math.cos(ang) * rad, slashPlaneY(ang, rad) + ((i & 1) ? 0.014 : -0.014), Math.sin(ang) * rad);
    SX[s] = _px; SY[s] = _py; SA[s] = clamp(0.75 * fade * (0.35 + 0.65 * u), 0.18, 0.92); SC[s] = 1; s++;
  }

  // 5. Incoming Phantom Orbs (bone-white w/ comet tails) + Expanding #ff5a1f Parry Shockwave Rings
  const nOrbsTotal = Math.round(nFx * 0.46);
  const nParryTotal = nFx - nOrbsTotal;
  const perOrb = Math.max(8, Math.floor(nOrbsTotal / BC_ORB_N));

  for (let oi = 0; oi < BC_ORB_N; oi++) {
    const o = bcState.orbs[oi];
    const cnt = oi === BC_ORB_N - 1 ? (nOrbsTotal - perOrb * (BC_ORB_N - 1)) : perOrb;
    const oxW = Math.cos(o.ang) * o.r;
    const ozW = Math.sin(o.ang) * o.r;
    const oyW = -0.18 + o.yOff;
    const isDeflected = o.state === 1 ? 1 : 0;
    // Unit velocity direction for streaming phantom wisp tail
    const vxO = Math.cos(o.ang) * o.vr - Math.sin(o.ang) * o.r * o.spin;
    const vzO = Math.sin(o.ang) * o.vr + Math.cos(o.ang) * o.r * o.spin;
    const vMag = Math.max(0.01, Math.hypot(vxO, vzO));
    const txO = -vxO / vMag, tzO = -vzO / vMag;

    const nCore = Math.round(cnt * 0.58);
    const nTail = cnt - nCore;
    for (let j = 0; j < nCore && s < N; j++) {
      const u = (j + 0.5) / Math.max(1, nCore);
      const ySph = 1 - 2 * u;
      const rSph = Math.sqrt(Math.max(0, 1 - ySph * ySph)) * 0.036;
      const th = j * 2.39996323 + t * 3.2;
      proj3(oxW + Math.cos(th) * rSph, oyW + ySph * 0.036, ozW + Math.sin(th) * rSph);
      SX[s] = _px; SY[s] = _py; SA[s] = isDeflected ? 1.0 : 0.95; SC[s] = isDeflected; s++;
    }
    for (let j = 0; j < nTail && s < N; j++) {
      const f = (j + 0.5) / Math.max(1, nTail);
      const dTail = 0.03 + f * (isDeflected ? 0.16 : 0.11);
      const spread = ((j & 1) ? 1 : -1) * 0.012 * (1 - f * 0.5);
      proj3(oxW + txO * dTail - tzO * spread, oyW, ozW + tzO * dTail + txO * spread);
      SX[s] = _px; SY[s] = _py; SA[s] = (1 - f * 0.72) * 0.82; SC[s] = isDeflected; s++;
    }
  }

  // Expanding 3D #ff5a1f Parry Shockwave Rings (idle slots rest seamlessly as inner sanctuary blood-runes)
  const perParry = Math.max(12, Math.floor(nParryTotal / BC_PARRY_N));
  for (let pi = 0; pi < BC_PARRY_N; pi++) {
    const p = bcState.parries[pi];
    const cnt = pi === BC_PARRY_N - 1 ? (N - s) : perParry;
    if (p.life > 0.02) {
      const nRingP = Math.round(cnt * 0.78);
      const nSparksP = cnt - nRingP;
      const alP = clamp(p.life * 1.25, 0.24, 1.0);
      for (let j = 0; j < nRingP && s < N; j++) {
        const th = (j / Math.max(1, nRingP)) * TAU;
        const rad = p.r * ((j & 1) ? 1.0 : 0.76);
        const dx = Math.cos(th) * rad;
        const dz = Math.sin(th) * rad;
        const dy = Math.sin(th - p.ang) * rad * (0.55 + Math.abs(p.tilt));
        proj3(p.x + dx, p.y + dy, p.z + dz);
        SX[s] = _px; SY[s] = _py; SA[s] = (j & 1) ? alP : alP * 0.78; SC[s] = 1; s++;
      }
      for (let j = 0; j < nSparksP && s < N; j++) {
        const ray = j & 3;
        const f = ((j >> 2) + 0.5) / Math.max(1, Math.ceil(nSparksP * 0.25));
        const rayAng = p.ang + (ray - 1.5) * 0.58;
        const dRay = p.r * (0.85 + f * 0.65);
        proj3(p.x + Math.cos(rayAng) * dRay, p.y + (ray - 1.5) * 0.022 * dRay * 4, p.z + Math.sin(rayAng) * dRay);
        SX[s] = _px; SY[s] = _py; SA[s] = alP * (1 - f * 0.45); SC[s] = j % 5 === 0 ? 0 : 1; s++;
      }
    } else {
      // Dormant parry particles orbit the inner ritual sanctuary circle as #ff5a1f blood-seal nodes
      const baseA = (pi / BC_PARRY_N) * TAU + t * 0.35;
      for (let j = 0; j < cnt && s < N; j++) {
        const a = baseA + (j / Math.max(1, cnt)) * (TAU / BC_PARRY_N);
        proj3(Math.cos(a) * 0.25, -0.348, Math.sin(a) * 0.25);
        SX[s] = _px; SY[s] = _py; SA[s] = 0.56; SC[s] = (j & 3) === 0 ? 1 : 0; s++;
      }
    }
  }
  fillRemainder(s);
}

// ---------------------------------------------------------------------------
// 8c. PROJECT 5 · learn (learn.senkrov.com)
// 3D Bayesian calibration observatory & exponential phase-space manifold:
// Vernier-graduated 3D coordinate stage, upright circular Bayesian bifurcation
// lens filtering live evidence packets into signal (#ff5a1f exponential cliff)
// vs. baseline drag, sliding 3D caliper ring w/ gap plumb-lines, and rear
// Boltzmann softmax probability distribution columns
// ---------------------------------------------------------------------------
const LEARN_EXP_DENOM = Math.exp(2.55) - 1;
const LEARN_LOGITS = [2.35, 1.58, 0.94, 0.38, -0.18];
const LEARN_ORB_N = 8;
const _learnProbs = new Float32Array(5);

function learnRealY(u, v, t) {
  const expU = (Math.exp(u * 2.55) - 1) / LEARN_EXP_DENOM;
  const ridge = 1 - 0.34 * v * v;
  return -0.32 + 0.90 * expU * ridge + 0.026 * Math.sin(u * 4.8 - t * 1.4 + v * 1.5) * (0.35 + 0.65 * u);
}

function learnBaseY(u) {
  return -0.32 + 0.31 * u;
}

const learnState = {
  clock: 0,
  scrubU: 0.68,
  lensPulse: 0.72,
  orbs: Array.from({ length: LEARN_ORB_N }, (_, i) => ({
    u: i / LEARN_ORB_N,
    kind: (i & 1) === 0 ? 1 : 0, // 1 = true signal (exponential), 0 = false alarm / linear drag
    lat: (((i * 3) % 5) - 2) * 0.032,
    spd: 0.25 + (i % 3) * 0.018,
  })),
};

const LEARN_STAGE_3D = (() => {
  const segs = [];
  const L = (x0, y0, z0, x1, y1, z1, al = 0.80, acc = 0) => {
    segs.push([x0, y0, z0, x1, y1, z1, al, acc]);
  };
  const yF = -0.39;
  const yP = -0.432;
  const xMin = -0.82, xMax = 0.82;
  const zMin = -0.48, zMax = 0.48;

  // 1. Beveled 3D calibration datum plane & stepped instrument plinth
  L(xMin, yF, zMin, xMax, yF, zMin, 0.74, 0);
  L(xMax, yF, zMin, xMax, yF, zMax, 0.82, 0);
  L(xMax, yF, zMax, xMin, yF, zMax, 0.90, 0);
  L(xMin, yF, zMax, xMin, yF, zMin, 0.82, 0);

  L(xMin - 0.02, yP, zMin - 0.02, xMax + 0.02, yP, zMin - 0.02, 0.34, 0);
  L(xMax + 0.02, yP, zMin - 0.02, xMax + 0.02, yP, zMax + 0.02, 0.40, 0);
  L(xMax + 0.02, yP, zMax + 0.02, xMin - 0.02, yP, zMax + 0.02, 0.48, 0);
  L(xMin - 0.02, yP, zMax + 0.02, xMin - 0.02, yP, zMin - 0.02, 0.40, 0);

  for (const [cx, cz] of [[xMin, zMin], [xMax, zMin], [xMax, zMax], [xMin, zMax]]) {
    const ox = cx < 0 ? cx - 0.02 : cx + 0.02;
    const oz = cz < 0 ? cz - 0.02 : cz + 0.02;
    L(cx, yF, cz, ox, yP, oz, 0.56, 0);
  }

  // Interior coordinate floor grid
  for (let i = 1; i <= 5; i++) {
    const gz = lerp(zMin, zMax, i / 6);
    L(xMin, yF, gz, xMax, yF, gz, i === 3 ? 0.42 : 0.24, 0);
  }
  for (let i = 1; i <= 7; i++) {
    const gx = lerp(xMin, xMax, i / 8);
    L(gx, yF, zMin, gx, yF, zMax, i === 4 ? 0.42 : 0.24, 0);
  }

  // Front & right Vernier calibration ticks
  for (let i = 0; i <= 24; i++) {
    const tx = lerp(xMin, xMax, i / 24);
    const major = i % 6 === 0;
    const len = major ? 0.052 : 0.026;
    const hot = i === 11 || i === 24 ? 1 : 0;
    L(tx, yF, zMax, tx, yF, zMax + len, major ? 0.86 : 0.42, hot);
  }
  for (let i = 0; i <= 12; i++) {
    const tz = lerp(zMin, zMax, i / 12);
    const major = i % 3 === 0;
    L(xMax, yF, tz, xMax + (major ? 0.044 : 0.022), yF, tz, major ? 0.72 : 0.36, 0);
  }

  // 2. Left Vertical Elevation Mast, Astrolabe Finial & Rear Horizon Datum Frame
  const mX = xMin, mZ = zMin;
  L(mX, yF, mZ, mX, 0.62, mZ, 0.88, 0);
  L(mX + 0.034, yF, mZ, mX + 0.034, 0.58, mZ, 0.52, 0);
  for (let i = 1; i <= 10; i++) {
    const ty = lerp(yF, 0.58, i / 10);
    const major = i % 5 === 0;
    L(mX, ty, mZ, mX + (major ? 0.056 : 0.034), ty, mZ, major ? 0.86 : 0.44, major ? 1 : 0);
  }
  // Glowing #ff5a1f diamond astrolabe finial atop elevation mast
  L(mX, 0.62, mZ, mX + 0.032, 0.665, mZ, 0.96, 1);
  L(mX + 0.032, 0.665, mZ, mX, 0.71, mZ, 0.96, 1);
  L(mX, 0.71, mZ, mX - 0.032, 0.665, mZ, 0.96, 1);
  L(mX - 0.032, 0.665, mZ, mX, 0.62, mZ, 0.96, 1);

  // Rear upper calibration datum bar & probability station drop-guides
  L(mX + 0.034, 0.58, mZ, xMax, 0.58, mZ, 0.36, 0);
  L(xMax, yF, mZ, xMax, 0.58, mZ, 0.44, 0);
  for (let k = 0; k < 5; k++) {
    const sx = lerp(0.08, 0.68, k / 4);
    L(sx, 0.555, mZ, sx, 0.58, mZ, 0.66, k === 0 ? 1 : 0);
  }

  // 3. Center Upright 3D Circular Bayesian Bifurcation Lens Gate (Y-Z plane at x = -0.10)
  const xL = -0.10, yL = -0.175, zL = 0.05;
  const rOut = 0.205, rIn = 0.128;
  // Twin trunnion pedestal struts anchoring lens to calibration deck
  L(xL, yF, zL - 0.23, xL, yL - 0.04, zL - rOut * 0.96, 0.74, 0);
  L(xL, yF, zL + 0.23, xL, yL - 0.04, zL + rOut * 0.96, 0.74, 0);
  L(xL - 0.04, yF, zL - 0.23, xL + 0.04, yF, zL - 0.23, 0.68, 0);
  L(xL - 0.04, yF, zL + 0.23, xL + 0.04, yF, zL + 0.23, 0.68, 0);

  const nLensOut = 32;
  for (let i = 0; i < nLensOut; i++) {
    const a0 = (i / nLensOut) * TAU, a1 = ((i + 1) / nLensOut) * TAU;
    L(xL, yL + Math.sin(a0) * rOut, zL + Math.cos(a0) * rOut,
      xL, yL + Math.sin(a1) * rOut, zL + Math.cos(a1) * rOut, 0.86, 0);
  }
  const nLensIn = 24;
  for (let i = 0; i < nLensIn; i++) {
    const a0 = (i / nLensIn) * TAU, a1 = ((i + 1) / nLensIn) * TAU;
    L(xL, yL + Math.sin(a0) * rIn, zL + Math.cos(a0) * rIn,
      xL, yL + Math.sin(a1) * rIn, zL + Math.cos(a1) * rIn, 0.98, 1);
  }
  for (let q = 0; q < 8; q++) {
    const a = (q / 8) * TAU;
    const card = (q & 1) === 0;
    const r0 = card ? rIn * 0.82 : rIn * 1.06;
    const r1 = card ? rOut * 1.08 : rOut * 0.98;
    L(xL, yL + Math.sin(a) * r0, zL + Math.cos(a) * r0,
      xL, yL + Math.sin(a) * r1, zL + Math.cos(a) * r1, card ? 0.88 : 0.48, card ? 1 : 0);
  }

  return segs;
})();

const _learnSegBuf = Array.from({ length: LEARN_STAGE_3D.length }, () => [0, 0, 0, 0, 0, 0]);

function stepLearn(dt) {
  learnState.clock += dt;
  learnState.scrubU = 0.57 + 0.36 * Math.sin(learnState.clock * 0.64);
  learnState.lensPulse = Math.max(0, learnState.lensPulse - dt * 1.25);

  for (let i = 0; i < LEARN_ORB_N; i++) {
    const o = learnState.orbs[i];
    const prevU = o.u;
    let nextU = prevU + o.spd * dt;
    if (o.kind === 1 && prevU < 0.434 && nextU >= 0.434) {
      learnState.lensPulse = 1.0;
    }
    if (nextU >= 1) {
      nextU -= 1;
    }
    o.u = nextU;
  }
}

function learnSlots(t) {
  const S = G.S * 0.86;
  const cx = G.cx, cy = G.cy + G.S * 0.04;
  const yaw = -0.24 + Math.sin(t * 0.22) * 0.14;
  const pitch = 0.40 + Math.sin(t * 0.28) * 0.028;
  const cyw = Math.cos(yaw), syw = Math.sin(yaw);
  const cp = Math.cos(pitch), spn = Math.sin(pitch);

  let _px = 0, _py = 0;
  const proj3 = (x, y, z) => {
    const x1 = x * cyw + z * syw;
    const z1 = -x * syw + z * cyw;
    const y2 = y * cp - z1 * spn;
    const z2 = y * spn + z1 * cp;
    const sc = (4.2 / Math.max(0.9, 4.2 - z2 * 0.54)) * S;
    _px = cx + x1 * sc;
    _py = cy - y2 * sc;
  };

  const nStage = Math.round(N * 0.33);
  const nManifold = Math.round(N * 0.30);
  const nCaliper = Math.round(N * 0.10);
  const nTowers = Math.round(N * 0.14);
  const nOrbs = Math.max(64, N - nStage - nManifold - nCaliper - nTowers);

  // 1. Project precomputed 3D Vernier calibration deck, elevation mast & Bayesian lens gate
  const stLen = LEARN_STAGE_3D.length;
  for (let i = 0; i < stLen; i++) {
    const sg = LEARN_STAGE_3D[i];
    const dst = _learnSegBuf[i];
    proj3(sg[0], sg[1], sg[2]);
    dst[0] = _px; dst[1] = _py;
    proj3(sg[3], sg[4], sg[5]);
    dst[2] = _px; dst[3] = _py;
    dst[4] = sg[6]; dst[5] = sg[7];
  }
  let s = traceInto(_learnSegBuf, nStage, 0);

  // 2. 3D Exponential Phase-Space Manifold, Blazing #ff5a1f Reality Crest, Baseline Drag & Gap Plumb-Lines
  const xU0 = -0.76, xU1 = 0.76;
  const zCenter = 0.05, zHalf = 0.23;
  const nHeroCurve = Math.round(nManifold * 0.24);
  const nBaseCurve = Math.round(nManifold * 0.11);
  const nGapLines = Math.round(nManifold * 0.13);
  const nLongRibs = Math.round(nManifold * 0.32);
  const nCrossRibs = nManifold - nHeroCurve - nBaseCurve - nGapLines - nLongRibs;

  // Twin-filament blazing #ff5a1f reality exponential cliff curve along center ridge (v = 0)
  for (let i = 0; i < nHeroCurve && s < N; i++) {
    const u = ((i >> 1) + 0.5) / Math.max(1, nHeroCurve >> 1);
    const x = lerp(xU0, xU1, u);
    const zOff = (i & 1) ? 0.008 : -0.008;
    const y = learnRealY(u, 0, t) + ((i & 1) ? 0.004 : 0);
    proj3(x, y, zCenter + zOff);
    SX[s] = _px; SY[s] = _py; SA[s] = u > 0.43 ? 1.0 : 0.86; SC[s] = 1; s++;
  }

  // Bone-white linear intuition / silent-drag baseline curve
  for (let i = 0; i < nBaseCurve && s < N; i++) {
    const u = (i + 0.5) / Math.max(1, nBaseCurve);
    proj3(lerp(xU0, xU1, u), learnBaseY(u), zCenter);
    SX[s] = _px; SY[s] = _py; SA[s] = 0.78; SC[s] = 0; s++;
  }

  // 9 Vertical #ff5a1f calibration-gap plumb-lines X-raying the compounding divergence
  const nPlumbs = 9;
  const perPlumb = Math.max(4, Math.floor(nGapLines / nPlumbs));
  for (let p = 0; p < nPlumbs; p++) {
    const cnt = p === nPlumbs - 1 ? (nGapLines - perPlumb * (nPlumbs - 1)) : perPlumb;
    const u = lerp(0.47, 0.98, p / (nPlumbs - 1));
    const x = lerp(xU0, xU1, u);
    const y0 = learnBaseY(u), y1 = learnRealY(u, 0, t);
    for (let j = 0; j < cnt && s < N; j++) {
      const f = (j + 0.5) / Math.max(1, cnt);
      proj3(x, lerp(y0, y1, f), zCenter);
      SX[s] = _px; SY[s] = _py; SA[s] = 0.42 + 0.50 * f; SC[s] = f > 0.18 ? 1 : 0; s++;
    }
  }

  // 6 Longitudinal 3D manifold filaments flanking the central exponential crest
  const vLanes = [-1.0, -0.64, -0.32, 0.32, 0.64, 1.0];
  const perLane = Math.max(8, Math.floor(nLongRibs / vLanes.length));
  for (let li = 0; li < vLanes.length; li++) {
    const v = vLanes[li];
    const cnt = li === vLanes.length - 1 ? (nLongRibs - perLane * (vLanes.length - 1)) : perLane;
    const alLane = 0.66 - Math.abs(v) * 0.24;
    const z = zCenter + v * zHalf;
    for (let j = 0; j < cnt && s < N; j++) {
      const u = (j + 0.5) / Math.max(1, cnt);
      proj3(lerp(xU0, xU1, u), learnRealY(u, v, t), z);
      SX[s] = _px; SY[s] = _py; SA[s] = alLane; SC[s] = 0; s++;
    }
  }

  // 10 Transverse iso-scale cross-ribs sculpting the 3D surface curvature
  const nCross = 10;
  const perCross = Math.max(6, Math.floor(nCrossRibs / nCross));
  for (let ci = 0; ci < nCross; ci++) {
    const u = lerp(0.08, 0.98, ci / (nCross - 1));
    const cnt = ci === nCross - 1 ? (nCrossRibs - perCross * (nCross - 1)) : perCross;
    const x = lerp(xU0, xU1, u);
    const hotRib = Math.abs(u - learnState.scrubU) < 0.055 ? 1 : 0;
    for (let j = 0; j < cnt && s < N; j++) {
      const v = ((j + 0.5) / Math.max(1, cnt)) * 2 - 1;
      proj3(x, learnRealY(u, v, t), zCenter + v * zHalf);
      SX[s] = _px; SY[s] = _py; SA[s] = hotRib ? 0.88 : 0.46; SC[s] = hotRib && Math.abs(v) < 0.35 ? 1 : 0; s++;
    }
  }

  // 3. Sliding 3D Vernier Caliper Target Ring, Vertical Plumb-Line & Floor Coordinate Ripple
  const su = learnState.scrubU;
  const sxW = lerp(xU0, xU1, su);
  const syReal = learnRealY(su, 0, t);
  const yF = -0.39;
  const nCalRing = Math.round(nCaliper * 0.42);
  const nCalPlumb = Math.round(nCaliper * 0.24);
  const nFloorRing = nCaliper - nCalRing - nCalPlumb;
  const calSpin = escapement(t, 2.8, TAU / 16);

  for (let i = 0; i < nCalRing && s < N; i++) {
    const th = calSpin + (i / Math.max(1, nCalRing)) * TAU;
    const rad = (i % 6 === 0) ? 0.072 : 0.056;
    proj3(sxW + Math.cos(th) * rad * 0.35, syReal + Math.sin(th) * rad, zCenter + Math.cos(th) * rad * 0.94);
    SX[s] = _px; SY[s] = _py; SA[s] = 0.98; SC[s] = 1; s++;
  }
  for (let i = 0; i < nCalPlumb && s < N; i++) {
    const f = (i + 0.5) / Math.max(1, nCalPlumb);
    proj3(sxW, lerp(yF, syReal, f), zCenter);
    SX[s] = _px; SY[s] = _py; SA[s] = 0.88; SC[s] = 1; s++;
  }
  const ripple = 0.052 + 0.032 * (0.5 + 0.5 * Math.sin(t * 3.8));
  for (let i = 0; i < nFloorRing && s < N; i++) {
    const inner = (i & 1) === 0;
    const th = ((i >> 1) / Math.max(1, nFloorRing >> 1)) * TAU;
    const rr = inner ? 0.034 : ripple;
    proj3(sxW + Math.cos(th) * rr, yF + 0.002, zCenter + Math.sin(th) * rr);
    SX[s] = _px; SY[s] = _py; SA[s] = inner ? 0.96 : 0.72; SC[s] = 1; s++;
  }

  // 4. Rear-Right 3D Boltzmann Softmax Probability Spectrum Columns (live temperature wave)
  const temp = 0.50 + 0.46 * (0.5 + 0.5 * Math.sin(t * 0.78));
  let sumExp = 0;
  for (let k = 0; k < 5; k++) {
    const e = Math.exp(LEARN_LOGITS[k] / temp);
    _learnProbs[k] = e;
    sumExp += e;
  }
  for (let k = 0; k < 5; k++) _learnProbs[k] /= (sumExp || 1);

  const perTower = Math.max(16, Math.floor(nTowers / 5));
  const zT = -0.35, hwT = 0.034, hdT = 0.034;
  for (let k = 0; k < 5; k++) {
    const cnt = k === 4 ? (nTowers - perTower * 4) : perTower;
    const tx = lerp(0.08, 0.68, k / 4);
    const hT = 0.065 + _learnProbs[k] * 1.15;
    const yTop = yF + hT;
    const isPeak = k === 0 ? 1 : 0;
    const nCap = Math.round(cnt * 0.34);
    const nPillars = cnt - nCap;

    // 4 glowing 3D top-cap bevel edges
    for (let j = 0; j < nCap && s < N; j++) {
      const side = j & 3;
      const u = ((j >> 2) + 0.5) / Math.max(1, Math.ceil(nCap * 0.25));
      const f = u * 2 - 1;
      let pxT = tx, pzT = zT;
      if (side === 0) { pxT += f * hwT; pzT -= hdT; }
      else if (side === 1) { pxT += hwT; pzT += f * hdT; }
      else if (side === 2) { pxT -= f * hwT; pzT += hdT; }
      else { pxT -= hwT; pzT -= f * hdT; }
      proj3(pxT, yTop, pzT);
      SX[s] = _px; SY[s] = _py; SA[s] = isPeak ? 1.0 : 0.88; SC[s] = isPeak; s++;
    }
    // 4 vertical 3D prism edges rising from yF to yTop
    for (let j = 0; j < nPillars && s < N; j++) {
      const corner = j & 3;
      const f = ((j >> 2) + 0.5) / Math.max(1, Math.ceil(nPillars * 0.25));
      const cxT = tx + ((corner & 1) ? hwT : -hwT);
      const czT = zT + ((corner & 2) ? hdT : -hdT);
      proj3(cxT, lerp(yF, yTop, f), czT);
      SX[s] = _px; SY[s] = _py; SA[s] = (isPeak ? 0.88 : 0.62) * (0.45 + 0.55 * f); SC[s] = isPeak && f > 0.72 ? 1 : 0; s++;
    }
  }

  // 5. Live 3D Bayesian Evidence Orbs Filtering Through the Aperture + Lens Resonance Pulse
  const nPulseRing = Math.round(nOrbs * 0.16);
  const nOrbPool = Math.max(8, nOrbs - nPulseRing);
  const pLife = learnState.lensPulse;
  const rPulse = 0.128 + (1 - pLife) * 0.082;
  for (let i = 0; i < nPulseRing && s < N; i++) {
    const th = (i / Math.max(1, nPulseRing)) * TAU + t * 0.9;
    const rad = pLife > 0.03 ? rPulse : 0.128;
    const alP = pLife > 0.03 ? clamp(pLife * 1.15, 0.28, 1.0) : 0.42;
    proj3(-0.10, -0.175 + Math.sin(th) * rad, zCenter + Math.cos(th) * rad);
    SX[s] = _px; SY[s] = _py; SA[s] = alP; SC[s] = 1; s++;
  }

  const perOrb = Math.max(6, Math.floor(nOrbPool / LEARN_ORB_N));
  for (let oi = 0; oi < LEARN_ORB_N; oi++) {
    const o = learnState.orbs[oi];
    const cnt = oi === LEARN_ORB_N - 1 ? Math.max(0, N - s) : perOrb;
    const u = o.u;
    const passed = u >= 0.434;
    const isHot = o.kind === 1 && passed ? 1 : 0;

    // Smoothly converge into lens aperture at u=0.434, then bifurcate onto signal vs. baseline track
    const lensFunnel = Math.exp(-Math.pow((u - 0.434) / 0.14, 2));
    const ozW = zCenter + o.lat * (1 - 0.85 * lensFunnel);
    const oxW = lerp(xU0, xU1, u);
    const oyW = (!passed || o.kind === 1)
      ? learnRealY(u, 0, t)
      : lerp(learnRealY(0.434, 0, t), learnBaseY(u), clamp((u - 0.434) / 0.09, 0, 1));

    const nCore = Math.max(2, Math.round(cnt * 0.58));
    const nTail = Math.max(0, cnt - nCore);
    for (let j = 0; j < nCore && s < N; j++) {
      const f = (j + 0.5) / nCore;
      const ySph = 1 - 2 * f;
      const rSph = Math.sqrt(Math.max(0, 1 - ySph * ySph)) * 0.028;
      const th = j * 2.39996323 + t * 3.4;
      proj3(oxW + Math.cos(th) * rSph, oyW + ySph * 0.028, ozW + Math.sin(th) * rSph);
      SX[s] = _px; SY[s] = _py; SA[s] = isHot ? 1.0 : 0.92; SC[s] = isHot; s++;
    }
    for (let j = 0; j < nTail && s < N; j++) {
      const f = (j + 0.5) / Math.max(1, nTail);
      const uBack = Math.max(0, u - f * 0.075);
      const bxW = lerp(xU0, xU1, uBack);
      const byW = (uBack < 0.434 || o.kind === 1)
        ? learnRealY(uBack, 0, t)
        : lerp(learnRealY(0.434, 0, t), learnBaseY(uBack), clamp((uBack - 0.434) / 0.09, 0, 1));
      proj3(bxW, byW, ozW);
      SX[s] = _px; SY[s] = _py; SA[s] = (1 - f * 0.74) * 0.84; SC[s] = isHot; s++;
    }
  }
  fillRemainder(s);
}

const SCENE_BUILDERS = {
  sanctum: sanctumSlots,
  town: townSlots,
  sand: sandSlots,
  arcade: arcadeSlots,
  learn: learnSlots,
};
const PROJECT_FORMS = activeProjects.map((p) => SCENE_BUILDERS[p.scene] || townSlots);

// ---------------------------------------------------------------------------
// 11. Formation switching & congruent Hilbert assignment
// ---------------------------------------------------------------------------
let act = 0; // 0 = idle gallery, 1..5 = hovered/focused project
let idleIdx = 0;
const IDLE_DUR = 9.0;
let idleEpochMs = performance.now();
let morphCount = 0;

// 9s idle-shape clock. Pauses during project previews so leaving hover does not
// immediately jump to whichever sculpture the wall clock reached meanwhile.
function syncIdleClock(nowMs = performance.now(), allowMorph = true) {
  if (act !== 0) return false;
  // Hold the idle clock until the opening scatter has finished assembling.
  if (introOpen || (wakeStartMs && introElapsed() < INTRO_CATCHUP)) {
    idleEpochMs = nowMs;
    return false;
  }
  const elapsed = Math.max(0, (nowMs - idleEpochMs) * 0.001);
  const nextIdx = Math.floor(elapsed / IDLE_DUR) % IDLE_FORMS.length;
  if (nextIdx !== idleIdx) {
    idleIdx = nextIdx;
    if (allowMorph && !reduce && act === 0) {
      assign(t, true);
    }
    return true;
  }
  return false;
}

function computeSlots(t, dt) {
  if (act === 0) IDLE_FORMS[idleIdx](t);
  else PROJECT_FORMS[act - 1](t);

  if (dt > 0) {
    const inv = 1 / dt;
    for (let s = 0; s < N; s++) {
      SVX[s] = clamp((SX[s] - PSX[s]) * inv, -1900, 1900);
      SVY[s] = clamp((SY[s] - PSY[s]) * inv, -1900, 1900);
    }
  } else {
    SVX.fill(0);
    SVY.fill(0);
  }
  PSX.set(SX);
  PSY.set(SY);
}

const OPT_STRIDES = [1597, 610, 233, 89, 34, 13, 5, 2, 1, 13, 5, 2, 1];

function assign(t, wave = true) {
  computeSlots(t, 0);
  hilbertOrder(px, py, botOrd);
  hilbertOrder(SX, SY, slotOrd);
  for (let k = 0; k < N; k++) {
    slot[botOrd[k]] = slotOrd[k];
  }

  // Multi-scale coarse-to-fine 2-Opt optimal-transport solver: eliminates Hilbert seam crossings in O(N)
  for (let si = 0; si < OPT_STRIDES.length; si++) {
    const st = OPT_STRIDES[si];
    const lim = N - st;
    for (let k = 0; k < lim; k++) {
      const a = botOrd[k], b = botOrd[k + st];
      const sa = slot[a], sb = slot[b];
      const gain = (px[b] - px[a]) * (SX[sa] - SX[sb]) + (py[b] - py[a]) * (SY[sa] - SY[sb]);
      if (gain > 6) {
        slot[a] = sb;
        slot[b] = sa;
      }
    }
  }

  morphCount++;
  const sign = (morphCount & 1) ? 1 : -1;
  const cx = G.cx;
  const cy = G.cy;
  const refS = G.S * 1.6;
  const invR = 1 / Math.max(120, refS);
  farCount = 0;

  for (let k = 0; k < N; k++) {
    const b = botOrd[k], s = slot[b];
    const dx = SX[s] - px[b], dy = SY[s] - py[b];
    const dist2 = dx * dx + dy * dy;

    const ux = px[b] - cx, uy = py[b] - cy;
    const tx = SX[s] - cx, ty = SY[s] - cy;
    const cross = ux * ty - uy * tx;
    const ang = Math.atan2(cross, ux * tx + uy * ty);
    const rad = Math.sqrt(ux * ux + uy * uy) * invR;
    // One shared orbital handedness; arc grows when the bot must travel around the form.
    bank[b] = sign * (0.16 + 0.46 * clamp(Math.abs(ang) / Math.PI, 0, 1)) * (0.72 + 0.28 * clamp(rad, 0, 1.25));

    const sweep = (Math.atan2(uy, ux) + Math.PI) / TAU;
    delay[b] = !wave ? 0 : clamp(sweep * 0.026 + (1 - clamp(rad, 0, 1.15) / 1.15) * 0.008, 0, 0.036);
    if (dist2 > 900) {
      wasFar[b] = 1;
      farCount++;
      if (wave && dist2 > 3364 && rad > 0.82 && alert[b] < 0.28) {
        alert[b] = 0.28;
      }
    } else {
      wasFar[b] = 0;
    }
  }
}

// ---------------------------------------------------------------------------
// 12. Physics & Intelligent Swarm Simulation
// ---------------------------------------------------------------------------
const ptr = {
  x: -1e4, y: -1e4,
  px: -1e4, py: -1e4,
  tx: -1e4, ty: -1e4,
  vx: 0, vy: 0,
  hx: 1, hy: 0,
  swirl: 0,
  a: 0, ta: 0,
  wake: 0,
  down: false, downAt: 0,
};
const pulses = [];
// One wall-clock intro: the copper ring reaches the far corners at 360ms and
// launches each bot as it passes. boot.js fades the homepage in from 300ms
// after navigation, overlapping this sweep, and the UI is fully visible by 1s.
const INTRO_RING = 0.36;
const INTRO_SETTLE = 1.32;
const INTRO_CATCHUP = 1.55;
let introSettleTimer = 0;
let wakeStartMs = 0;
let uiRevealed = false;
let ringMarked = false;
let introSim = 0;
let simMarked = false;

function introElapsed() {
  return wakeStartMs ? (performance.now() - wakeStartMs) * 0.001 : 0;
}

function markIntro(name) {
  try { performance.mark(name); } catch (e) {}
}

function revealUi() {
  if (uiRevealed) return;
  uiRevealed = true;
  const root = document.documentElement;
  if (!root.classList.contains('ui-on')) {
    markIntro('nanobot-ui-reveal');
    root.classList.add('ui-on');
  }
}

function finishIntroSettle() {
  introSettleTimer = 0;
  if (!introOpen) return;
  introOpen = false;
  syncFade();
}

function introRing(elapsed) {
  const cx = W * 0.5, cy = H * 0.5;
  const rMax = Math.hypot(W, H) * 0.5 || 1;
  const pulseR = clamp(elapsed / INTRO_RING, 0, 1) * rMax;
  const band = Math.max(34, rMax * 0.075);
  return { cx, cy, rMax, pulseR, band };
}

function lightWaitingBot(i, ring, elapsed) {
  const dx = hx[i] - ring.cx, dy = hy[i] - ring.cy;
  const r = Math.sqrt(dx * dx + dy * dy) || 1;
  const dPulse = Math.abs(r - ring.pulseR);
  const pulse = dPulse < ring.band ? 0.5 + 0.5 * Math.cos((dPulse / ring.band) * Math.PI) : 0;
  const core = Math.max(0, 1 - elapsed / 0.16) * Math.max(0, 1 - r / (ring.band * 1.8));
  const spark = Math.max(pulse, core);
  const lit = r <= ring.pulseR;
  px[i] = hx[i];
  py[i] = hy[i];
  vx[i] = 0;
  vy[i] = 0;
  al[i] = (lit ? 0.62 : 0.16) + spark * 0.5;
  ac[i] = spark;
  glint[i] = spark;
  alert[i] = spark * 0.7;
  return { dx, dy, r };
}

function launchBot(i, dx, dy, r) {
  launched[i] = 1;
  // The ring gives a short outward flick, then the bot flies into the sculpture.
  const flick = Math.min(140, 48 + r * 0.1);
  vx[i] = (dx / r) * flick;
  vy[i] = (dy / r) * flick;
  px[i] = hx[i];
  py[i] = hy[i];
  al[i] = 0.8;
  ac[i] = 0.85;
  glint[i] = 0.9;
  alert[i] = 0.62;
  wasFar[i] = 1;
}

function hash01(i, salt) {
  let x = (i + 1) * 374761393 + salt * 668265263;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

function seed() {
  // Even, mirror-symmetric lattice covering the whole viewport, including edges and corners.
  const margin = 11;
  const innerW = Math.max(1, W - margin * 2);
  const innerH = Math.max(1, H - margin * 2);
  const cols = Math.max(2, Math.round(Math.sqrt(N * (innerW / innerH))));
  const rows = Math.max(2, Math.ceil(N / cols));
  const cells = cols * rows;
  const cellW = innerW / cols;
  const cellH = innerH / rows;
  const midC = (cols - 1) * 0.5;
  const midR = (rows - 1) * 0.5;
  const last = Math.max(1, N - 1);

  for (let i = 0; i < N; i++) {
    const cell = Math.min(cells - 1, Math.round((i * (cells - 1)) / last));
    const col = cell % cols;
    const row = (cell / cols) | 0;
    const mCol = Math.min(col, cols - 1 - col);
    const mRow = Math.min(row, rows - 1 - row);
    const jx = (hash01(mCol + mRow * 131, 17) - 0.5) * 0.62;
    const jy = (hash01(mCol + mRow * 131, 91) - 0.5) * 0.62;
    const sx = col < midC ? 1 : col > midC ? -1 : 0;
    const sy = row < midR ? 1 : row > midR ? -1 : 0;
    px[i] = margin + (col + 0.5 + jx * sx) * cellW;
    py[i] = margin + (row + 0.5 + jy * sy) * cellH;
    hx[i] = px[i];
    hy[i] = py[i];
    launched[i] = 0;
    vx[i] = 0;
    vy[i] = 0;
    al[i] = 0.16;
    ac[i] = 0;
    glint[i] = 0;
    alert[i] = 0;
    buoy[i] = 0.84 + hash01(i, 7) * 0.32;
    slipBias[i] = (hash01(i, 11) - 0.5) * 8.0;

    // Shared cruise speed so the swarm arrives as one coordinated field; size still varies slightly.
    const tone = hash01(i, 3);
    sz[i] = 0.94 + tone * 0.24;
  }
}

function step(t, dt, allowUpload = true) {
  // Advance interactive project sub-simulations when active
  const activeScene = act > 0 && activeProjects[act - 1] ? activeProjects[act - 1].scene : '';
  if (activeScene === 'sand') stepSand(dt, true);
  else if (activeScene === 'arcade') stepArcade(dt);
  else if (activeScene === 'sanctum') stepSanctum(dt);
  else if (activeScene === 'learn') stepLearn(dt);

  computeSlots(t, dt);

  // Advance fluid click/tap surface-tension ripples
  for (const p of pulses) p.r += dt * 520;
  while (pulses.length && pulses[0].r > 760) pulses.shift();
  const hasPulses = pulses.length > 0;
  const ptrStrength = ptr.a * ptr.wake;
  const hasPtr = ptrStrength > 0.008;
  const ptrX = ptr.x, ptrY = ptr.y, p0x = ptr.px, p0y = ptr.py;
  const ptrVx = ptr.vx, ptrVy = ptr.vy;
  const ptrSpd = Math.sqrt(ptrVx * ptrVx + ptrVy * ptrVy);
  const ptrHx = ptr.hx, ptrHy = ptr.hy;
  const ptrNx = -ptrHy, ptrNy = ptrHx;
  const segDx = ptrX - p0x, segDy = ptrY - p0y;
  const segLen2 = segDx * segDx + segDy * segDy;
  const baseR = ptr.down ? 172 : (98 + (ptrSpd * 0.052 < 62 ? ptrSpd * 0.052 : 62));
  const maxPtrR = baseR * 1.26;
  const ptrMinX = (p0x < ptrX ? p0x : ptrX) - maxPtrR;
  const ptrMaxX = (p0x > ptrX ? p0x : ptrX) + maxPtrR;
  const ptrMinY = (p0y < ptrY ? p0y : ptrY) - maxPtrR;
  const ptrMaxY = (p0y > ptrY ? p0y : ptrY) + maxPtrR;
  const spdK = clamp(ptrSpd / 520, 0.10, 1.35);
  const swirlBias = ptr.swirl;

  // Pass 1: Deposit Eulerian swarm grid whenever morphing or recovering from fluid wake (farCount > 0)
  const cols = gCols, rowsG = gRows, invCell = 1 / CELL;
  const elapsed = introElapsed();
  if (introOpen && wakeStartMs && elapsed >= INTRO_SETTLE) finishIntroSettle();
  if (wakeStartMs && !ringMarked && elapsed >= INTRO_RING) {
    ringMarked = true;
    markIntro('nanobot-ring-complete');
  }
  const waking = Boolean(wakeStartMs) && elapsed < INTRO_CATCHUP;
  const ring = waking ? introRing(elapsed) : null;
  if (farCount > 0 || introOpen || waking) {
    gCnt.fill(0);
    gVx.fill(0);
    gVy.fill(0);
    const maxC = cols - 1, maxR = rowsG - 1;
    for (let i = 0; i < N; i++) {
      let cx = (px[i] * invCell) | 0;
      if (cx < 0) cx = 0; else if (cx > maxC) cx = maxC;
      let cy = (py[i] * invCell) | 0;
      if (cy < 0) cy = 0; else if (cy > maxR) cy = maxR;
      const c = cy * cols + cx;
      gCnt[c] += 1;
      gVx[c] += vx[i];
      gVy[c] += vy[i];
    }
    const totalCells = cols * rowsG;
    for (let c = 0; c < totalCells; c++) {
      const cnt = gCnt[c];
      if (cnt > 0) {
        const inv = 1 / cnt;
        gVx[c] *= inv;
        gVy[c] *= inv;
      }
    }
  }

  // Pass 2: Hydrodynamic Cursor Slipstream + Viscoelastic Flocking Recovery + 3D Sphere Upload
  const inst = renderer && allowUpload ? renderer.instData : null;
  const ka = 1 - Math.exp(-dt * 11.5);
  const kg = Math.exp(-dt * 7.8);
  const kal = Math.exp(-dt * 6.8);
  const invDt = 1 / (dt > 1e-4 ? dt : 1e-4);
  let nextFar = 0;
  const maxC2 = cols - 2, maxR2 = rowsG - 2;
  const wLim = W - 10, hLim = H - 10;

  for (let i = 0; i < N; i++) {
    const s = slot[i];
    let x = px[i], y = py[i], vxi = vx[i], vyi = vy[i];
    let ax = 0, ay = 0;
    let dist = 0;
    let dsr = disrupt[i];

    if (!launched[i] && ring) {
      const home = lightWaitingBot(i, ring, elapsed);
      const launchAt = (home.r / ring.rMax) * INTRO_RING;
      if (elapsed < launchAt) {
        nextFar++;
        if (inst) {
          const gl = glint[i];
          const off = i * 6;
          inst[off] = px[i];
          inst[off + 1] = py[i];
          inst[off + 2] = sz[i] + gl * 0.16;
          inst[off + 3] = gl * 0.55 > 1 ? 1 : gl * 0.55;
          inst[off + 4] = al[i] + gl * 0.5;
          inst[off + 5] = ac[i] > alert[i] ? ac[i] : alert[i];
        }
        continue;
      }
      launchBot(i, home.dx, home.dy, home.r);
      x = px[i];
      y = py[i];
      vxi = vx[i];
      vyi = vy[i];
    }

    // 1. Continuous Hydrodynamic Cursor Wake (capsule-swept streamline parting + Kármán curl eddies)
    if (hasPtr && x >= ptrMinX && x <= ptrMaxX && y >= ptrMinY && y <= ptrMaxY) {
      let tSeg = 1;
      if (segLen2 > 0.25) {
        tSeg = ((x - p0x) * segDx + (y - p0y) * segDy) / segLen2;
        if (tSeg < 0) tSeg = 0; else if (tSeg > 1) tSeg = 1;
      }
      const cxP = p0x + segDx * tSeg;
      const cyP = p0y + segDy * tSeg;
      const cdx = x - cxP, cdy = y - cyP;
      const cd2 = cdx * cdx + cdy * cdy;
      const rBot = baseR * buoy[i];

      if (cd2 < rBot * rBot) {
        const cd = cd2 > 1e-4 ? Math.sqrt(cd2) : 0.01;
        const u = cd / rBot;
        const m = 1 - u;
        // C2-smooth quintic falloff: zero hard boundary or cookie-cutter ring
        const w = m * m * m * (1 + 3 * u) * ptrStrength;
        const rx = cdx / cd, ry = cdy / cd;

        const along = (x - ptrX) * ptrHx + (y - ptrY) * ptrHy;
        const cross = (x - ptrX) * ptrNx + (y - ptrY) * ptrNy + slipBias[i];
        const lat = cross / Math.sqrt(cross * cross + 529);

        if (ptr.down) {
          // Silky laminar eddy current while holding pointer down
          const swirlSign = swirlBias >= -0.05 ? 1 : -1;
          const rOrb = 44 * buoy[i];
          const radEase = (rOrb - cd) * 24;
          const tang = 1850 * swirlSign;
          ax += ((-ry * tang + rx * radEase) + (ptrVx - vxi) * 5.2) * w;
          ay += ((rx * tang + ry * radEase) + (ptrVy - vyi) * 5.2) * w;
        } else {
          // Streamline bow-wave lateral parting + Stokes viscous slipstream entrainment
          const latPush = (960 + 2100 * spdK) * w;
          const radCushion = (460 + 760 * spdK) * w * m;
          const visc = (3.8 + 4.4 * m) * w;
          ax += ptrNx * lat * latPush + rx * radCushion + (ptrVx - vxi) * visc;
          ay += ptrNy * lat * latPush + ry * radCushion + (ptrVy - vyi) * visc;

          // Trailing Kármán vortex curl behind the moving cursor
          if (along < -6) {
            const wakeU = (-along - 6) / (rBot * 0.85);
            const wf = (wakeU < 1 ? wakeU : 1) * w;
            const curlIn = (1150 + 1650 * spdK) * wf;
            ax += (-ptrNx * lat + ptrHx * 0.28) * curlIn;
            ay += (-ptrNy * lat + ptrHy * 0.28) * curlIn;
          }
        }

        const kick = clamp(w * (0.62 + 0.38 * spdK + (ptr.down ? 0.34 : 0)), 0, 0.96);
        if (kick > dsr) dsr = kick;
        bank[i] = (lat >= 0 ? 1 : -1) * (0.28 + 0.22 * BOT_CRUISE);
        const shim = w * spdK * 0.42;
        if (shim > 0.10 && glint[i] < shim) glint[i] = shim;
      }
    }

    // 2. Fluid click/tap surface-tension wave
    if (hasPulses) {
      for (let pi = 0; pi < pulses.length; pi++) {
        const p = pulses[pi];
        const pdx = x - p.x, pdy = y - p.y;
        const pd = Math.sqrt(pdx * pdx + pdy * pdy);
        const band = Math.abs(pd - p.r);
        if (band < 76 && pd > 0.5) {
          const crest = 0.5 + 0.5 * Math.cos(((pd - p.r) * (1 / 76)) * Math.PI);
          const env = crest * Math.max(0, 1 - p.r * (1 / 760));
          const uxP = pdx / pd, uyP = pdy / pd;
          const waveAcc = env * 3200;
          ax += (uxP + -uyP * 0.22) * waveAcc;
          ay += (uyP + uxP * 0.22) * waveAcc;
          if (env * 0.52 > dsr) dsr = env * 0.52;
          if (env * 0.48 > glint[i]) glint[i] = env * 0.48;
        }
      }
    }

    if (dsr > 0.002) {
      dsr *= 1 - dt * (1.78 + 0.72 * BOT_AGILITY);
      if (dsr < 0.002) dsr = 0;
      disrupt[i] = dsr;
      if (dsr > 0.05) wasFar[i] = 1;
    }

    if (delay[i] > 0) {
      delay[i] -= dt;
      ax += -vxi * 2.2;
      ay += -vyi * 2.2;
    } else {
      const sxT = SX[s], syT = SY[s];
      const rawDx = sxT - x, rawDy = syT - y;
      dist = Math.sqrt(rawDx * rawDx + rawDy * rawDy);


      let isFar = wasFar[i];
      if (isFar) {
        if (dist < 7.5 && dsr < 0.06) {
          wasFar[i] = 0;
          isFar = 0;
          if (glint[i] < 0.65) glint[i] = 0.65;
        } else {
          nextFar++;
        }
      }

      const tr = isFar ? (dist <= 4.5 ? 0 : dist >= 54.5 ? 1 : (dist - 4.5) * 0.02) : 0;

      // Proportional-navigation lead prediction during shape-to-shape morph transitions
      const tLead = tr > 0.01 ? (dist * 0.00062 < 0.105 ? dist * 0.00062 : 0.105) * tr : 0;
      const dx = rawDx + SVX[s] * tLead;
      const dy = rawDy + SVY[s] * tLead;
      const leadDist = tLead > 0 ? Math.sqrt(dx * dx + dy * dy) : dist;

      const vmax = 1520 * BOT_CRUISE * (wakeStartMs && introElapsed() < INTRO_CATCHUP ? 2.15 : 1);
      const desSpd = leadDist * 14.5 < vmax ? leadDist * 14.5 : vmax;
      const invD = leadDist > 0.001 ? 1 / leadDist : 0;
      const nx = dx * invD, ny = dy * invD;
      let dvx = SVX[s] + nx * desSpd;
      let dvy = SVY[s] + ny * desSpd;

      // Coordinated flight: far bots spiral around the sculpture, nearby morphs keep a shared arc
      if (tr > 0.01) {
        const rx = x - G.cx, ry = y - G.cy;
        const rl = Math.sqrt(rx * rx + ry * ry);
        const inbound = rl > G.S * 1.18;
        if (inbound && rl > 8) {
          const orbit = bank[i] * tr * desSpd * (wakeStartMs && introElapsed() < INTRO_CATCHUP ? 0.14 : (0.46 + 0.12 * dsr));
          const invRl = 1 / rl;
          dvx += -ry * invRl * orbit;
          dvy += rx * invRl * orbit;
        } else {
          const arc = bank[i] * tr * (96 + 28 * dsr);
          dvx += -ny * arc;
          dvy += nx * arc;
        }

        if (dist < 44 && dist > 6) {
          const mergeW = (1 - Math.abs(dist - 25) * (1 / 19)) * 0.16 * tr;
          const sP = s > 0 ? s - 1 : s, sN = s + 1 < N ? s + 1 : s;
          const tdx = SX[sN] - SX[sP], tdy = SY[sN] - SY[sP];
          const tl = Math.sqrt(tdx * tdx + tdy * tdy);
          if (tl > 0.01 && tl < 90) {
            const thx = tdx / tl, thy = tdy / tl;
            const sgn = (thx * nx + thy * ny) >= 0 ? 1 : -1;
            dvx += thx * sgn * desSpd * mergeW;
            dvy += thy * sgn * desSpd * mergeW;
          }
        }

        if (farCount > 0) {
          let lx = ((x + vxi * 0.034) * invCell) | 0;
          if (lx < 1) lx = 1; else if (lx > maxC2) lx = maxC2;
          let ly = ((y + vyi * 0.034) * invCell) | 0;
          if (ly < 1) ly = 1; else if (ly > maxR2) ly = maxR2;
          const gcA = ly * cols + lx;
          const alignK = (0.10 + 0.08 * dsr) * tr;
          dvx += (gVx[gcA] - dvx) * alignK;
          dvy += (gVy[gcA] - dvy) * alignK;
          const gxGrad = gCnt[gcA + 1] - gCnt[gcA - 1];
          const gyGrad = gCnt[gcA + cols] - gCnt[gcA - cols];
          const sepK = (16 + 8 * dsr) * tr;
          ax -= gxGrad * sepK;
          ay -= gyGrad * sepK;
        }
      }

      // Viscoelastic tether relaxation: temporarily yields to fluid wake, then curves smoothly home
      const tether = dsr > 0 ? (1 - dsr) * (1 - 0.74 * dsr) : 1;
      if (dsr > 0) {
        ax -= vxi * 2.5 * dsr;
        ay -= vyi * 2.5 * dsr;
      }

      const xE = dt * (18.0 + 10.5 * (1 - tr)) * BOT_AGILITY;
      const gain = (1 - 1 / (1 + xE * (1 + xE * (0.5 + xE * (0.1666667 + 0.0416667 * xE))))) * invDt * tether;
      ax += (dvx - vxi) * gain;
      ay += (dvy - vyi) * gain;

      const fCap = 25000 * BOT_AGILITY;
      const f2 = ax * ax + ay * ay;
      if (f2 > fCap * fCap) {
        const sc = fCap / Math.sqrt(f2);
        ax *= sc; ay *= sc;
      }
    }

    // Soft viewport containment (never teleport across edges!)
    if (x < 10) ax += (10 - x) * 180;
    else if (x > wLim) ax += (wLim - x) * 180;
    if (y < 10) ay += (10 - y) * 180;
    else if (y > hLim) ay += (hLim - y) * 180;

    vxi += ax * dt;
    vyi += ay * dt;
    x += vxi * dt;
    y += vyi * dt;

    if (dist < 3.2 && dsr < 0.05 && delay[i] <= 0) {
      vxi = lerp(vxi, SVX[s], 0.42);
      vyi = lerp(vyi, SVY[s], 0.42);
    }

    px[i] = x; py[i] = y;
    vx[i] = vxi; vy[i] = vyi;

    al[i] += (SA[s] - al[i]) * ka;
    ac[i] += (SC[s] - ac[i]) * ka;
    const gl = (glint[i] *= kg);
    const alrt = (alert[i] *= kal);

    if (inst) {
      const off = i * 6;
      inst[off] = x;
      inst[off + 1] = y;
      inst[off + 2] = sz[i] + gl * 0.12;
      inst[off + 3] = gl * 0.45 > 1 ? 1 : gl * 0.45;
      inst[off + 4] = al[i] + gl * 0.48;
      inst[off + 5] = ac[i] > alrt ? ac[i] : alrt;
    }
  }
  farCount = nextFar;
}

// Canvas 2D fallback renderer (only used if WebGL is unavailable) — single-pass bucketed spherical dots
const _b2d = Array.from({ length: 20 }, () => []);
function draw2D() {
  ctx2d.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx2d.clearRect(0, 0, W, H);
  ctx2d.lineWidth = 2.15;
  ctx2d.lineCap = 'round';
  const LV = 10;
  const invFx = 1 / Math.max(1, G.f1 - G.f0);
  const invFy = 1 / Math.max(1, G.fy1 - G.fy0);
  for (let b = 0; b < 20; b++) _b2d[b].length = 0;
  for (let i = 0; i < N; i++) {
    let a = al[i];
    if (!introOpen) {
      if (px[i] > G.f0) a *= 1 - 0.76 * clamp((px[i] - G.f0) * invFx, 0, 1);
      if (py[i] > G.fy0) a *= 1 - 0.76 * clamp((py[i] - G.fy0) * invFy, 0, 1);
    }
    const lv = clamp(Math.ceil(a * LV), 1, LV) - 1;
    const pass = (ac[i] > 0.5 || alert[i] > 0.5) ? 10 : 0;
    _b2d[pass + lv].push(i);
  }
  for (let pass = 0; pass < 2; pass++) {
    for (let lv = 0; lv < LV; lv++) {
      const bucket = _b2d[pass * 10 + lv];
      const len = bucket.length;
      if (!len) continue;
      ctx2d.beginPath();
      for (let k = 0; k < len; k++) {
        const idx = bucket[k];
        const x = px[idx], y = py[idx];
        ctx2d.moveTo(x, y);
        ctx2d.lineTo(x + 0.01, y);
      }
      const alpha = ((lv + 1) / LV).toFixed(2);
      ctx2d.strokeStyle = pass ? `rgba(255,90,31,${alpha})` : `rgba(236,235,230,${alpha})`;
      ctx2d.stroke();
    }
  }
}

function render() {
  if (renderer) renderer.draw();
  else if (ctx2d) draw2D();
}

// ---------------------------------------------------------------------------
// 13. Loop & Interaction
// ---------------------------------------------------------------------------
let raf = 0, last = 0, t = 0, leaveTimer = 0;

function advanceFrame(dt, now, lastStep) {
  if (wakeStartMs && introSim < INTRO_SETTLE) {
    introSim += dt;
    if (introSim >= INTRO_SETTLE && !simMarked) {
      simMarked = true;
      markIntro('nanobot-sim-settled');
    }
  }
  t += dt;
  const kp = 1 - Math.exp(-dt * 18);
  ptr.px = ptr.x;
  ptr.py = ptr.y;
  ptr.x += (ptr.tx - ptr.x) * kp;
  ptr.y += (ptr.ty - ptr.y) * kp;
  ptr.vx = clamp((ptr.x - ptr.px) / dt, -1800, 1800);
  ptr.vy = clamp((ptr.y - ptr.py) / dt, -1800, 1800);
  const pSpd = Math.sqrt(ptr.vx * ptr.vx + ptr.vy * ptr.vy);
  if (pSpd > 12) {
    const invS = 1 / pSpd;
    const vxN = ptr.vx * invS, vyN = ptr.vy * invS;
    const crossTurn = ptr.hx * vyN - ptr.hy * vxN;
    ptr.swirl = clamp(ptr.swirl + crossTurn * 2.2, -1.2, 1.2) * Math.exp(-dt * 1.5);
    const kh = 1 - Math.exp(-dt * 16);
    const nhx = ptr.hx + (vxN - ptr.hx) * kh;
    const nhy = ptr.hy + (vyN - ptr.hy) * kh;
    const nl = Math.sqrt(nhx * nhx + nhy * nhy) || 1;
    ptr.hx = nhx / nl;
    ptr.hy = nhy / nl;
  } else {
    ptr.swirl *= Math.exp(-dt * 2.0);
  }
  ptr.a += (ptr.ta - ptr.a) * (1 - Math.exp(-dt * 6));
  const wakeTarget = ptr.ta > 0.01 ? (ptr.down ? 1.0 : clamp(pSpd / 75, 0, 1)) : 0;
  const kw = wakeTarget > ptr.wake ? (1 - Math.exp(-dt * 22)) : (1 - Math.exp(-dt * 2.3));
  ptr.wake += (wakeTarget - ptr.wake) * kw;

  syncIdleClock(now, true);
  step(t, dt, lastStep);
}

function frame(now) {
  raf = 0;
  // Cap rawDt and subSteps to prevent slow-device / software-WebGL physics spiral of death.
  // During the intro, catch simulation time up to the wall clock so a slow frame
  // cannot leave the sculpture unfinished when the timed UI reveal fires.
  // Absorb a short hitch during the opening flight without blocking the
  // timed UI reveal. Longer software-WebGL stalls are reported separately.
  const introCatchUp = wakeStartMs && introSim < INTRO_SETTLE;
  const rawDt = last ? Math.max(1 / 240, (now - last) / 1000) : 1 / 60;
  last = now;
  if (introCatchUp) {
    let remain = Math.min(rawDt, 0.12);
    let guard = 0;
    while (remain > 1e-4 && guard < 8) {
      const dt = Math.min(1 / 60, remain);
      remain -= dt;
      guard++;
      advanceFrame(dt, now, remain <= 1e-4 || guard === 8);
    }
  } else {
    const capped = Math.min(0.050, rawDt);
    const subSteps = capped > 1 / 28 ? 2 : 1;
    const dt = capped / subSteps;
    for (let sub = 0; sub < subSteps; sub++) {
      advanceFrame(dt, now - (subSteps - 1 - sub) * dt * 1000, sub === subSteps - 1);
    }
  }
  render();
  if (!document.hidden) raf = requestAnimationFrame(frame);
}

function still() {
  introOpen = false;
  wakeStartMs = 0;
  introSim = 0;
  if (introSettleTimer) {
    clearTimeout(introSettleTimer);
    introSettleTimer = 0;
  }
  revealUi();
  syncFade();
  computeSlots(t, 0);
  const inst = renderer ? renderer.instData : null;
  for (let i = 0; i < N; i++) {
    const s = slot[i];
    px[i] = SX[s]; py[i] = SY[s];
    vx[i] = vy[i] = 0;
    al[i] = SA[s]; ac[i] = SC[s];
    if (inst) {
      const off = i * 6;
      inst[off] = px[i]; inst[off + 1] = py[i];
      inst[off + 2] = sz[i]; inst[off + 3] = 0;
      inst[off + 4] = al[i]; inst[off + 5] = ac[i];
    }
  }
  render();
  cv.classList.add('ready');
}

function setAct(i) {
  clearTimeout(leaveTimer);
  if (i === act) return;
  const leavingPreview = act !== 0 && i === 0;
  act = i;
  if (leavingPreview) {
    idleEpochMs = performance.now() - idleIdx * IDLE_DUR * 1000;
  } else {
    syncIdleClock(performance.now(), false);
  }
  nav.classList.toggle('lit', i > 0);
  rows.forEach((a, k) => a.classList.toggle('on', k + 1 === i));
  assign(t, true);
  if (reduce) still();
}

let introArmed = false;

function start() {
  if (!reduce && !introArmed) return;
  if (reduce) return still();
  if (!wakeStartMs) {
    wakeStartMs = performance.now();
    markIntro('nanobot-intro-start');
    introSettleTimer = setTimeout(finishIntroSettle, INTRO_SETTLE * 1000);
  }
  cv.classList.add('ready');
  if (!raf && !document.hidden) {
    last = 0;
    raf = requestAnimationFrame(frame);
  }
}

if ((renderer || ctx2d) && nav && rows.length >= 1) {
  layout();
  seed();
  assign(0, false);

  rows.forEach((a, i) => {
    const enter = () => setAct(i + 1);
    const leave = () => {
      clearTimeout(leaveTimer);
      leaveTimer = setTimeout(() => {
        if (document.activeElement !== a) setAct(0);
      }, 140);
    };
    a.addEventListener('focus', enter);
    a.addEventListener('blur', leave);
    a.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') enter(); });
    a.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') leave(); });
  });

  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' && !ptr.down) return;
    if (ptr.ta === 0) { ptr.x = ptr.px = e.clientX; ptr.y = ptr.py = e.clientY; }
    ptr.tx = e.clientX;
    ptr.ty = e.clientY;
    ptr.ta = 1;
  }, { passive: true });

  addEventListener('pointerdown', (e) => {
    if (
      reduce ||
      (e.target instanceof Element && e.target.closest('a, button, input'))
    ) {
      return;
    }
    ptr.down = true;
    ptr.downAt = performance.now();
    ptr.x = ptr.px = ptr.tx = e.clientX;
    ptr.y = ptr.py = ptr.ty = e.clientY;
    ptr.ta = 1;
  });

  const releasePtr = (e) => {
    if (e && e.pointerType !== 'mouse') ptr.ta = 0;
    if (!ptr.down) return;
    const held = performance.now() - ptr.downAt;
    ptr.down = false;
    if (held < 240 && e && typeof e.clientX === 'number') {
      pulses.push({ x: e.clientX, y: e.clientY, r: 0 });
    }
  };
  addEventListener('pointerup', releasePtr);
  addEventListener('pointercancel', releasePtr);
  addEventListener('blur', () => {
    ptr.down = false;
    ptr.ta = 0;
  });

  document.documentElement.addEventListener('pointerleave', () => { ptr.down = false; ptr.ta = 0; });
  const onResize = () => {
    const cr = cv.getBoundingClientRect();
    const nw = Math.round(cr.width) || innerWidth;
    const nh = Math.round(cr.height) || innerHeight;
    if (nw === W && nh === H) return;
    layout();
    // Keep the current bot-to-slot mapping so a resize rescales the sculpture
    // instead of scrambling every assignment.
    if (introOpen) {
      seed();
      assign(t, false);
    } else {
      computeSlots(t, 0);
    }
    if (reduce) still();
  };
  addEventListener('resize', onResize);
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(onResize).observe(cv);
  }
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', onResize);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
    } else {
      start();
    }
  });
  addEventListener('pageshow', (e) => {
    if (e.persisted) setAct(0);
  });

  if (reduceMQ.addEventListener) {
    reduceMQ.addEventListener('change', (e) => {
      reduce = e.matches;
      if (reduce) {
        cancelAnimationFrame(raf);
        raf = 0;
        still();
      } else {
        start();
      }
    });
  }

  // Incremental background pre-warming for sand diorama
  const needSandWarm = activeProjects.some((p) => p.scene === 'sand');
  const hasRIC = typeof requestIdleCallback === 'function';
  let warmStage = needSandWarm ? 0 : 2;
  function runWarmSlice(deadline) {
    if (warmStage >= 2) return;
    if (document.hidden || farCount > 0 || !cv.classList.contains('ready')) {
      setTimeout(queueWarm, 180);
      return;
    }
    const rem = deadline && typeof deadline.timeRemaining === 'function' ? deadline.timeRemaining() : 6;
    if (rem < 4.5) {
      queueWarm();
      return;
    }
    const budget = Math.min(2.2, rem - 2.5);
    if (warmStage === 0) {
      if (!sand.geoReady) initSand();
      warmStage = 1;
    } else if (warmStage === 1) {
      if (pumpSandWarm(budget)) {
        warmStage = 2;
        return;
      }
    }
    queueWarm();
  }
  function queueWarm() {
    if (warmStage >= 2) return;
    if (hasRIC) requestIdleCallback(runWarmSlice);
    else setTimeout(() => runWarmSlice(null), 40);
  }
  if (warmStage < 2) setTimeout(queueWarm, 400);

  if (reduce) {
    introArmed = true;
    render();
    start();
  } else {
    // Setup has finished after the fade started. Paint once more, then wake
    // the bots so the copper sweep overlaps the rest of the homepage fade.
    await nextPaint();
    introArmed = true;
    render();
    start();
  }
} else {
  revealUi();
}
