'use strict';
// 레벨 7 생명체의 내부(stage 8): 대장처럼 구불구불한 장기의 미로. 여왕이 고치를 낳고, 고치는 달려와 자폭해 독을 남긴다
// 다른 레벨의 벽은 네모난 칸이지만 여기서는 칸을 부드럽게 이은 곡면(fld)을 벽으로 쓴다. 0은 빈 곳, 1은 살이고 0.5가 벽면이다
const GUT = {
  wall: 92, club: 26,          // 벽 체력, 개머리판 한 번에 깎이는 양
  fold: .36, wave: 1.1, ridge: .4, vault: .62,         // 벽 주름의 깊이와 폭(칸), 천장 주름의 깊이, 천장이 벽 쪽으로 휘어 내려오는 정도
  route: [82, 230],            // 시작점에서 출구까지의 길이(칸, 한 명 기준)
  queens: 5, brood: 3,         // 여왕 수, 처음부터 데리고 있는 고치 수
  near: 15, every: 1.5, keep: 14, strays: 20, // 여왕이 사람을 알아채는 거리, 고치를 낳는 간격(초), 곁에 살아 있을 수 있는 수, 여왕과 상관없이 맵 곳곳에 있는 고치 수
  fuse: .85, blast: 2.7, me: 34, foe: 72, // 고치: 터지기까지의 시간, 폭발 반경, 나와 적에게 주는 최대 피해
  pool: 1.6, life: 12, tick: .4, tox: 3, toxFoe: 9, // 독: 반경, 남는 시간, 피해 간격, 한 번의 피해(나, 적)
  bile: .62, tide: [4.5, 9, 4.5], roll: 15, luck: .16, slow: .55, burn: 3, // 소화액: 수면 높이(허리), 차오르고 머물고 빠지는 시간(초), 몇 초마다 어떤 확률로 시작되는지, 걸음 배율, 초당 피해
  food: .25, more: [.6, .9], mimic: .08,       // 상자를 부쉈을 때 음식이 나올 확률, 음식이 한 개·두 개까지일 누적 확률(나머지는 세 개), 속이는 자가 나올 확률
  walls: 15, loose: 26         // 바리케이드 수, 흩어진 상자 수
};
CROWD.gut = [9, 10, 10, 11, 11, 12]; // 인원수별 마디 수
TYPES.push(
  { name: '여왕', intro: '사람들을 고치로 만든 여왕이다. 살려 두면 고치를 쉬지 않고 낳는다.', hp: 620, r: .82, h: 1.8, sp: 0, dmg: 0, range: 0, wind: .45, rec: 0, heal: 30, drop: 1, n: 7, ppu: 54, pre: 'qu', dead: 3 },
  { name: '고치', intro: '고치 안에 사람이 갇혀 있다! 거미 다리에 끌려와 자폭한다. 터지기 전에 쏘면 독이 나오지 않는다.', hp: 46, r: .42, h: 1.35, sp: 5.8, dmg: 0, range: 1.3, wind: GUT.fuse, rec: 0, heal: 2, drop: .5, n: 2, ppu: 50, pre: 'co', dead: 3 }
);
{ // 여왕과 고치의 그림
  const z = atob(BROOD_DATA), o1 = new Uint8Array(BROOD_META.reduce((s, m) => s + m[1] * m[2], 0)); let o = 0, i = 0;
  while (i < z.length) { const c = z.charCodeAt(i++); if (c < 128) for (let k = 0; k <= c; k++) o1[o++] = z.charCodeAt(i++); else { let n = c - 128 + 3, b = z.charCodeAt(i) | z.charCodeAt(i + 1) << 8; i += 2; while (n--) { o1[o] = o1[o - b]; o++; } } }
  o = 0; for (const [n, w, h] of BROOD_META) SPR[n] = { w, h, d: o1.subarray(o, o += w * h) };
}

/* ===== 색: 붉은색과 분홍색 ===== */
{
  const p = PALS[8] = PAL0.slice(), set = (n, a, b, d) => { const [k, c] = base[n]; for (let i = 0; i < c; i++) { const t = i / (c - 1), [q, w, u] = t < .5 ? [a, b, t * 2] : [b, d, t * 2 - 1]; for (let j = 0; j < 3; j++) p[(k + i) * 3 + j] = q[j] + (w[j] - q[j]) * u; } };
  set('wall', [44, 8, 16], [206, 92, 104], [255, 206, 204]); set('floor', [24, 4, 14], [122, 30, 58], [214, 104, 118]); set('stain', [16, 4, 13], [104, 32, 68], [218, 118, 152]); set('wood', [44, 24, 14], [164, 108, 60], [238, 194, 134]); set('skin', [52, 14, 16], [196, 106, 92], [255, 214, 190]); set('red', [36, 2, 6], [172, 20, 26], [255, 112, 104]); set('pale', [40, 24, 20], [186, 160, 128], [252, 242, 220]); set('glow', [120, 40, 40], [255, 172, 140], [255, 246, 224]);
}
const cellF = (x, y, s, per, sd = 0) => { // 거품처럼 맞붙은 세포 무늬. [가장 가까운 점까지의 거리, 경계까지의 여유]
  x /= s; y /= s; const p = per / s, X = floor(x), Y = floor(y); let a = 9, b = 9; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const u = X + i, v = Y + j, q = ((u % p) + p) % p, w = ((v % p) + p) % p, d = hypot(u + .15 + .7 * hash(q, w, 31 + sd) - x, v + .15 + .7 * hash(q, w, 57 + sd) - y); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return [a, b - a];
};
// 벽: 폭 256(여덟 칸)짜리 한 장을 이어 쓴다. 세로 우선
const FLESH = new Uint8Array(256 * 64), GORE = new Uint8Array(256 * 64), RIP = new Uint8Array(256 * 64);
for (let u = 0; u < 256; u++) for (let v = 0; v < 64; v++) {
  const o = u * 64 + v, a = vnoise(u, v, 16, 256), b = vnoise(u + 90, v + 40, 8, 256), c = vnoise(u, v, 4, 256), [f, e] = cellF(u, v * .8, 16, 256), vein = abs(vnoise(u + 9, v + 7, 32, 256) * .62 + b * .26 + c * .12 - .5), ring = abs(v - 20 - 5 * sin(u * TAU / 64)) < 2.2 || abs(v - 43 + 4 * sin(u * TAU / 128)) < 2;
  let t = .5 + (a - .5) * .3 + (b - .5) * .22 + (c - .5) * .14 + (.42 - f) * .34 + (ring ? .1 : 0) + (hash(u, v) - .5) * .05 - (v < 7 ? (7 - v) * .03 : 0), k = 'wall'; if (e < .1) { t -= .2; k = 'floor'; t += .26; } else if (e < .2) t -= .08;
  if (a > .66 && e > .12) { k = 'red'; t = .42 + (b - .5) * .5 + (.4 - f) * .3; } if (vein < .013) { k = 'red'; t = .2 + c * .2; } else if (vein < .024) t += .1; if (f < .2 && c > .52 && e > .3) t += .3;
  const cr = 50 - 15 * vnoise(u, 5, 16, 256) - 5 * vnoise(u + 60, 9, 8, 256) + (b - .5) * 8; if (v > cr) { k = 'stain'; t = v < cr + 1.6 ? .82 : .5 + (.42 - f) * .6 + (b - .5) * .3 + (hash(u, v, 3) > .93 ? .3 : 0); } // 바닥에서 기어오르는 점막
  FLESH[o] = shade(k, t, u, v);
  const m = sin(v * .55 + 3 * vnoise(u, v, 16, 256) + u * .09), r = vnoise(u + 30, v, 8, 256); GORE[o] = r > .74 ? shade('pale', .55 + c * .4, u, v) : r < .27 ? shade('red', .04 + c * .1, u, v) : shade('red', .34 + m * .16 + (b - .5) * .34 + (hash(u, v, 5) > .95 ? .35 : 0), u, v);
  RIP[o] = clamp((b * .5 + c * .3 + (.5 - abs(v - 32) / 90) * .2 + f * .15 - .22) / .62) * 250 + 3; // 다칠수록 이 값이 작은 곳부터 벗겨진다
}
const sheet8 = f => { const d = Array.from({ length: 16 }, () => new Uint8Array(1024)); for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) d[(y >> 5) * 4 + (x >> 5)][(y & 31) * 32 + (x & 31)] = f(x, y); return d; };
const CREEP = sheet8((x, y) => { // 점막이 덮인 바닥
  const [f, e] = cellF(x, y, 16, 128, 4), [g, h] = cellF(x + 5, y + 9, 8, 128, 9), a = vnoise(x, y, 32, 128), b = vnoise(x, y, 8, 128), vein = abs(vnoise(x + 3, y, 32, 128) * .7 + b * .3 - .5), wet = f < .24 && b > .5; if (vein < .02) return shade('red', .34 + b * .3, x, y);
  const t = .36 + (.4 - f) * .42 + (.4 - g) * .16 + (b - .5) * .24 + (e < .1 ? .22 : e < .2 ? .08 : 0) + (wet ? .24 : 0) + (hash(x, y) - .5) * .06; return shade(a > .56 ? 'floor' : 'stain', a > .56 ? t * .92 : t, x, y);
}), ROOF = sheet8((x, y) => { // 천장: 주름진 분홍 살
  const [f, e] = cellF(x, y, 16, 128, 12), a = vnoise(x, y, 32, 128), b = vnoise(x, y, 8, 128), rib = abs(sin((y + 6 * sin(x * TAU / 64)) * TAU / 32 / 2)), vein = abs(vnoise(x + 7, y + 50, 32, 128) * .7 + b * .3 - .5); if (vein < .017) return shade('red', .3, x, y);
  return shade(rib < .22 || e < .07 ? 'floor' : 'wall', .24 + rib * .24 + (.42 - f) * .24 + (a - .5) * .18 + (b - .5) * .18, x, y);
}), GOREF = sheet8((x, y) => { const b = vnoise(x, y, 8, 128), c = vnoise(x, y, 4, 128), a = vnoise(x, y, 16, 128); return b > .76 ? shade('pale', .4 + c * .4, x, y) : shade('red', .12 + a * .3 + (b - .5) * .4 + (c > .8 ? .3 : 0), x, y); });
const LAMP8 = [true, false].map(on => pad32((x, y) => { const r = hypot(x - 15.5, y - 15.5) + (vnoise(x, y, 8, 32) - .5) * 5; if (r < 7.5) return on ? shade('glow', 1 - r * .06, x, y) : shade('floor', .4 - r * .02, x, y); if (r < 10.5) return shade(on ? 'glow' : 'floor', on ? .34 : .3, x, y); if (r < 13) return shade('red', .5 - (r - 10.5) * .12, x, y); return ROOF[5][y * 32 + x]; }));
LOOK[8] = { amb: .36, att: .0055, near: .2, reach: .15, pow: .86, floor: slab, ceil: ROOF[0], on: LAMP8[0], off: LAMP8[1], jag: T.jag, stud: T.stud, rubble: GOREF[0], rim: ['red', .85], deb: ['red', 'wall', 'red'], map: [214, 96, 110] };
const ARR8 = [-1, 1].map(s => addTex(makeTex((u, v) => { // 살아남은 사람이 칠해 둔 화살표
  const x = s > 0 ? u : 31 - u, y = v - 28, on = x > 3 && x < 25 && abs(y) < 2.6 || x >= 15 && x < 29 && abs(abs(y) - (27 - x)) < 2.7, run = v > 30 && v < 34 + 14 * hash(u, 7) && hash(u, 8) > .72 && x > 5 && x < 24; return on && hash(u, v) > .05 ? shade('grey', .9 + hash(u, v, 2) * .1) : run ? shade('grey', .78) : 0;
}), true));
const flat8 = (a, b, s, k) => { for (const q of [-1, 1]) { const c = (b + DY[k] * q) * N + a + DX[k] * q; if (!meat(c) || meat(c - DX[s] - DY[s] * N)) return false; } return true; }; // 화살표는 평평한 벽에만 그린다
const gutMark = right => ARR8[right ? 1 : 0];

/* ===== 곡면으로 된 벽 ===== */
const FR = 8, cls = new Uint8Array(NN), foldA = new Float32Array(NN), raw8 = new Uint8Array(NN), poolAt = new Uint8Array(NN), tall8 = new Uint8Array(NN); // cls 0: 빈 칸 1: 벽면이 지나는 칸 2: 살 / 주름 정도 / 찢긴 자국 / 독이 있는 칸 / 시야를 막는 바리케이드
let FN = 0, fld = new Float32Array(1), gX = 0, gY = 0; const meat = c => { const g = grid[c]; return g > 0 && g !== 4 ? 1 : 0; }, sn8 = v => SN[v * 162.97466 & 1023];
function fsm(x, y) { // 칸을 부드럽게 이은 값. 기울기는 gX, gY에 남긴다
  const X = floor(x), Y = floor(y), a = x - X - .5, b = y - Y - .5; let v = 0; gX = gY = 0;
  for (let j = -1; j <= 1; j++) { const wy = j < 0 ? .5 * (.5 - b) * (.5 - b) : j ? .5 * (.5 + b) * (.5 + b) : .75 - b * b, dy = j < 0 ? b - .5 : j ? b + .5 : -2 * b, yy = Y + j; for (let i = -1; i <= 1; i++) { const xx = X + i; if (xx >= 0 && yy >= 0 && xx < N && yy < N && !meat(yy * N + xx)) continue; const wx = i < 0 ? .5 * (.5 - a) * (.5 - a) : i ? .5 * (.5 + a) * (.5 + a) : .75 - a * a; v += wx * wy; gX += (i < 0 ? a - .5 : i ? a + .5 : -2 * a) * wy; gY += wx * dy; } } return v;
}
const foldX = (x, y) => abs(sn8(PI * (x / GUT.wave + .2 * sn8(y * 1.7)))), foldY = (x, y) => abs(sn8(PI * (y / GUT.wave + .2 * sn8(x * 1.7 + 1)))); // 대장의 불룩한 마디와 그 사이의 골
function buildField(x0 = 0, y0 = 0, x1 = N - 1, y1 = N - 1) {
  if (FN !== N * FR || fld.length < FN * FN) { FN = N * FR; if (fld.length < FN * FN) fld = new Float32Array(FN * FN); }
  for (let cy = max(0, y0); cy <= min(N - 1, y1); cy++) for (let cx = max(0, x0); cx <= min(N - 1, x1); cx++) {
    let n = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const x = cx + i, y = cy + j; n += x < 0 || y < 0 || x >= N || y >= N ? 1 : meat(y * N + x); } const c = cy * N + cx, o0 = cy * FR * FN + cx * FR; cls[c] = n === 0 ? 0 : n === 9 ? 2 : 1;
    if (n === 0 || n === 9) { for (let j = 0; j < FR; j++) fld.fill(n ? 1 : 0, o0 + j * FN, o0 + j * FN + FR); continue; }
    for (let j = 0; j < FR; j++) for (let i = 0; i < FR; i++) { const x = cx + (i + .5) / FR, y = cy + (j + .5) / FR; let v = fsm(x, y); if (v > .03 && v < .97) { const A = GUT.fold * mixAt(foldA, x, y); const ax = abs(gX), ay = abs(gY); v += A * ((ay * foldX(x, y) + ax * foldY(x, y)) / (ax + ay + 1e-6) - .64) * -4 * v * (1 - v); } fld[o0 + j * FN + i] = v; }
  }
}
const mixAt = (A, x, y) => { const X = x - .5, Y = y - .5, i = clamp(floor(X), 0, N - 2), j = clamp(floor(Y), 0, N - 2), a = X - i, b = Y - j, o = j * N + i; return (A[o] * (1 - a) + A[o + 1] * a) * (1 - b) + (A[o + N] * (1 - a) + A[o + N + 1] * a) * b; };
let axW = new Float32Array(NN), rdg = new Float32Array(1), drp = new Float32Array(1); // 굴이 뻗은 방향(1: 가로), 고리 모양 주름(0~1), 천장이 내려온 높이
function axes8() { // 칸마다 굴이 가로로 뻗었는지 세로로 뻗었는지
  const run = (c, k) => { let n = 0; for (let q = c + DX[k] + DY[k] * N; n < 5 && !meat(q); q += DX[k] + DY[k] * N) n++; return n; }, a = new Float32Array(N * N).fill(.5); for (let c = 0; c < N * N; c++) if (!meat(c) && c % N > 0 && c % N < N - 1 && c >= N && c < N * N - N) { const h = 1 + run(c, 0) + run(c, 1), v = 1 + run(c, 2) + run(c, 3); a[c] = h * h * h / (h * h * h + v * v * v); }
  axW.fill(.5); for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { let s = 0, n = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const c = (y + j) * N + x + i; if (!meat(c)) { s += a[c]; n++; } } if (n) axW[y * N + x] = s / n; }
}
function buildRoof(x0 = 0, y0 = 0, x1 = N - 1, y1 = N - 1) { // 천장은 고리 모양 주름이 늘어진 곡면이다
  if (rdg.length < FN * FN) { rdg = new Float32Array(FN * FN); drp = new Float32Array(FN * FN); }
  for (let cy = max(1, y0); cy <= min(N - 2, y1); cy++) for (let cx = max(1, x0); cx <= min(N - 2, x1); cx++) { const c = cy * N + cx; if (cls[c] === 2) continue; const l = lampAt[c]; for (let j = 0; j < FR; j++) for (let i = 0; i < FR; i++) {
    const x = cx + (i + .5) / FR, y = cy + (j + .5) / FR, o = (cy * FR + j) * FN + cx * FR + i, w = mixAt(axW, x, y), F0 = mixAt(foldA, x, y), p = 1 - (w * foldX(x, y) + (1 - w) * foldY(x, y)), f = cls[c] ? min(1, fsm(x, y) * 2) : 0; rdg[o] = p * F0; let d = GUT.ridge * p * (.5 + .5 * p) * (.35 + .65 * F0) + GUT.vault * f * f * min(1, F0 * 1.6); if (l) { const q = hypot(x - cx - .5, y - cy - .5) / .46; if (q < 1) d = d * q + .2 * (1 - q * q); } drp[o] = min(d, .95); } }
}
function sagAt(x, y) { const X = x * 8 - .5, Y = y * 8 - .5, i = X | 0, j = Y | 0, a = X - i, b = Y - j, o = j * FN + i, p = drp[o], q = drp[o + FN]; return (p + (drp[o + 1] - p) * a) * (1 - b) + (q + (drp[o + FN + 1] - q) * a) * b; }
function fat(x, y) { const X = x * 8 - .5, Y = y * 8 - .5, i = X | 0, j = Y | 0, a = X - i, b = Y - j, o = j * FN + i, p = fld[o], q = fld[o + FN]; return (p + (fld[o + 1] - p) * a) * (1 - b) + (q + (fld[o + FN + 1] - q) * a) * b; }
const gutSolid = (x, y) => { if (x === (x | 0) && y === (y | 0)) return meat(y * N + x) === 1; return x < .1 || y < .1 || x > N - .1 || y > N - .1 || fat(x, y) > .5; }; // 정수는 칸 번호로 본다
function march(ox, oy, dx, dy, far, th, mark) { // 곡면에 닿을 때까지 나아간다. 닿지 않으면 -1
  const L = 1 / sqrt(dx * dx + dy * dy); let t = 0, t0 = 0;
  for (let n = 0; n < 420; n++) {
    const x = ox + dx * t, y = oy + dy * t, X = x | 0, Y = y | 0, c = Y * N + X, k = cls[c]; if (mark) vis[c] = stamp;
    if (k === 0) { const tx = dx > 0 ? (X + 1 - x) / dx : dx < 0 ? (X - x) / dx : 1e9, ty = dy > 0 ? (Y + 1 - y) / dy : dy < 0 ? (Y - y) / dy : 1e9; t0 = t; t += (tx < ty ? tx : ty) + 1e-4; if (t > far) return -1; continue; }
    const f = k === 2 ? 1 : fat(x, y); if (f >= th) { let a = t0, b = t; for (let i = 0; i < 6; i++) { const m = (a + b) * .5; if (fat(ox + dx * m, oy + dy * m) >= th) b = m; else a = m; } return b; }
    const d = (.86 - sqrt(2 * f)) * .8; t0 = t; t += (d > .05 ? d : .05) * L; if (t > far) return -1;
  } return -1;
}
let mX = 0, mY = 0; const slope = (x, y) => { const e = .1; mX = fat(x - e, y) - fat(x + e, y); mY = fat(x, y - e) - fat(x, y + e); const l = sqrt(mX * mX + mY * mY) || 1; mX /= l; mY /= l; }; // 벽면이 바라보는 방향
function castGut(ox, oy, oz, a, sl) { // 산탄 한 알의 경로
  const dx = cos(a), dy = sin(a), t = march(ox, oy, dx, dy, 90, .5, false), T0 = t < 0 ? 99 : t, z = oz + sl * T0; if (z < 0) return { t: -oz / sl, z: 0, c: -1 }; if (z > HC) return { t: (HC - oz) / sl, z: HC, c: -1 }; if (t < 0) return { t: 99, z: oz, c: -1 };
  const x = ox + dx * t, y = oy + dy * t; slope(x, y); let c = -1; for (const q of [.3, .55, .8]) { const k = (y - mY * q | 0) * N + (x - mX * q | 0); if (meat(k)) { c = k; break; } } return { t, z, c, s: 0, u: 0, v: 0, g: c < 0 ? 0 : grid[c] };
}
function gutSlide(o, dx, dy, r) { // 곡면을 따라 미끄러진다
  const T1 = .5 * (1 - r) * (1 - r) + .02, l = hypot(dx, dy), k = l > .3 ? .3 / l : 1; let x = o.x + dx * k, y = o.y + dy * k;
  for (let n = 0; n < 5; n++) { const f = fsm(x, y); if (f <= T1) break; const m = hypot(gX, gY); if (m < 1e-3) break; const p = min(.14, (f - T1) / max(m, .3)); x -= gX / m * p; y -= gY / m * p; }
  if (fsm(x, y) < .46) { o.x = x; o.y = y; } else if (fsm(o.x, o.y) > .46) { let b = 9, bx = 0, by = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const X = (o.x | 0) + i, Y = (o.y | 0) + j; if (X < 1 || Y < 1 || X > N - 2 || Y > N - 2 || meat(Y * N + X)) continue; const d = hypot(X + .5 - o.x, Y + .5 - o.y); if (d < b) { b = d; bx = X + .5; by = Y + .5; } } if (b < 9) { o.x += (bx - o.x) * .25; o.y += (by - o.y) * .25; } }
}

/* ===== 나무 상자와 판자 ===== */
const plankP = (sd, t = .62) => (s, u, v, w, h) => { const L = w > h ? u : v, q = w > h ? v : u, k = grain(L, q, sd); return shade('wood', t + k * .8 + (q === 0 ? .16 : q >= min(w, h) - 1 ? -.2 : 0) + ((L === 2 || L === max(w, h) - 3) && q === (min(w, h) >> 1) ? -.34 : 0) + (hash(L, q, sd) > .985 ? -.3 : 0), u, v); };
const crateP = sd => (s, u, v, w, h) => { const e = min(u, v, w - 1 - u, h - 1 - v), d = abs(u * h / w - v); if (s === 'u') return shade('wood', .1); if (e < 3) return shade('wood', e === 0 ? .3 : e === 2 ? .34 : .78 + grain(u < 3 || u > w - 4 ? v : u, e, sd) * .7, u, v); if (s !== 't' && d < 2.2) return shade('wood', d > 1.5 ? .4 : .76 + grain(u, v, sd) * .5, u, v); return shade('wood', (v % 6 === 0 ? .2 : .55) + grain(u, v / 6 | 0, sd + 3) * .8 + (s === 't' ? .1 : 0) + (hash(u >> 1, v, sd) > .985 ? .2 : 0) + (vnoise(u, v, 8) > .74 ? -.16 : 0), u, v); };
Object.assign(KIND, {
  gcrate: [F => solidBox(F, -.38, -.4, 0, .38, .4, .74, crateP(3)), 40, 0, 'wood'],
  gstack: [F => { solidBox(F, -.38, -.4, 0, .38, .4, .74, crateP(5)); solidBox(F, -.33, -.3, .74, .29, .34, 1.36, crateP(6)); }, 68, 0, 'wood'],
  gplank: [F => { for (const y of [-.4, .36]) solidBox(F, -.07, y, 0, -.01, y + .07, 1.52, plankP(7, .46)); for (const [z, y0, y1, k] of [[.1, -.5, .5, 1], [.44, -.47, .52, 2], [.8, -.52, .46, 3], [1.14, -.49, .5, 4]]) solidBox(F, -.01, y0, z, .045, y1, z + .23, plankP(k * 9, .56 + k * .035), ''); }, 34, 0, 'wood'],
  gbox: [F => solidBox(F, -.24, -.26, 0, .24, .26, .44, crateP(8)), 26, 0, 'wood']
});
function crateFood(f) { // 한 개에서 세 개까지, 많을수록 드물다. 여러 개면 둘레로 흩어진다
  const q = random(), n = q < GUT.more[0] ? 1 : q < GUT.more[1] ? 2 : 3, a = random() * TAU, k = random() * 8 | 0;
  for (let i = 0; i < n; i++) { let x = f.x, y = f.y; if (n > 1) for (const R of [.42, .28, .14]) { const u = f.x + cos(a + i * TAU / n) * R, v = f.y + sin(a + i * TAU / n) * R; if (fat(u, v) < .35) { x = u; y = v; break; } } dropFood((k + i * 3) % 8, x, y); }
  if (!G.told.boxF) { G.told.boxF = 1; say('상자에서 음식이 나왔다. 다른 상자에도 들어 있을 수 있다.', 3.5); }
}
function crateDrop(f) { // 부서진 상자에서 무언가 나온다. 사람이 이 맵에서 처음 부순 상자에는 반드시 음식이 있다
  if (net.apply || f.k === 'gplank') return; const first = !G.foeHit && G.told.box !== G.seed, q = random(); if (first) G.told.box = G.seed; if (first || q < GUT.food) return crateFood(f); if (q > GUT.food + GUT.mimic) return;
  spawn(4, f.x, f.y, 'chase'); goo(G.en[G.en.length - 1], f.x, f.y, .8, 26); sfx.scrape(f.x, f.y); G.shake = max(G.shake, .3); say('상자 안에 속이는 자가 숨어 있었다!', 3.5);
}

/* ===== 장기의 미로 ===== */
function gut(seed) { for (let t = 0; ; t++) { const m = digGut((seed + t * 6151) ^ 0x7e57, t > 30); if (m) return m; } }
function digGut(sd, any) {
  const R = seeded(sd), ri = n => floor(R() * n), K = CROWD.gut[clamp(crowd, 1, 6) - 1], big = K / 9, at = (x, y) => y * N + x, id = (i, j) => j * K + i; grid.fill(1); blk.fill(0); hint.fill(0); foldA.fill(1); raw8.fill(0); poolAt.fill(0); tall8.fill(0); lamps = []; lampAt.fill(0); floorT = none(); ceilC = none(); wetT = none(); wallHp.fill(GUT.wall);
  const disc = (x, y, r) => { for (let b = max(2, floor(y - r)); b <= min(N - 3, y + r); b++) for (let a = max(2, floor(x - r)); a <= min(N - 3, x + r); a++) if ((a + .5 - x) * (a + .5 - x) + (b + .5 - y) * (b + .5 - y) < r * r) grid[at(a, b)] = 0; };
  const P = []; for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) P.push([6.5 + 10 * i + (R() - .5) * 3.6, 6.5 + 10 * j + (R() - .5) * 3.6]);
  const bends = [], tunnel = (a, b) => { // 구불구불한 굴: 가운데 매듭들을 좌우로 흔들고 매끄럽게 잇는다
    const [x0, y0] = P[a], [x1, y1] = P[b], L = hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / L, ny = (x1 - x0) / L, s0 = R() < .5 ? 1 : -1, kn = [0, s0 * (1.3 + R() * 1.7), -s0 * (1.1 + R() * 1.9), s0 * (R() * 1.6), 0], w0 = 1.2 + R() * .32, path = []; let px = x0, py = y0;
    for (let m = 0; m <= 40; m++) { const t = m / 40, q = t * 4, k = min(3, floor(q)), f = q - k, e = f * f * (3 - 2 * f), o = kn[k] + (kn[k + 1] - kn[k]) * e, x = x0 + (x1 - x0) * t + nx * o, y = y0 + (y1 - y0) * t + ny * o, w = w0 + .22 * (((m * 7) % 10) / 10 - .5); disc(x, y, w); path.push([x, y, x - px, y - py]); px = x; py = y; } bends.push({ a, b, path });
  };
  const st = [], vis0 = new Set(), adj = P.map(() => []), link = (a, b) => { if (adj[a].includes(b)) return; adj[a].push(b); adj[b].push(a); tunnel(a, b); }, corner = ri(4), si = corner & 1 ? K - 1 : 0, sj = corner & 2 ? K - 1 : 0, s0 = id(si, sj); st.push([si, sj]); vis0.add(s0);
  while (st.length) { const [i, j] = st[st.length - 1], c = []; for (let k = 0; k < 4; k++) { const a = i + DX[k], b = j + DY[k]; if (a >= 0 && b >= 0 && a < K && b < K && !vis0.has(id(a, b))) c.push([a, b]); } if (!c.length) { st.pop(); continue; } const n = c[ri(c.length)]; vis0.add(id(...n)); link(id(i, j), id(...n)); st.push(n); if (R() < .16) st.splice(0, 0, st.pop()); }
  for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) if (R() < (adj[id(i, j)].length === 1 ? .34 : .09)) { const k = ri(4), a = i + DX[k], b = j + DY[k]; if (a >= 0 && b >= 0 && a < K && b < K) link(id(i, j), id(a, b)); }
  P.forEach(([x, y], n) => disc(x, y, 1.5 + R() * (adj[n].length === 1 ? 1.5 : .8))); const [sx0, sy0] = P[s0], sx = floor(sx0) + .5, sy = floor(sy0) + .5; disc(sx, sy, 2.3);
  // 출구: 바깥 벽에 난 문. 시작점에서 멀수록 좋다
  bfs(flow, sx | 0, sy | 0); let best = -1, ex = null, exN = 0; for (let n = 0; n < K * K; n++) { const i = n % K, j = floor(n / K), sides = [[i === 0, 1, 0], [i === K - 1, 0, 1], [j === 0, 3, 2], [j === K - 1, 2, 3]].filter(s => s[0]); if (!sides.length || n === s0) continue; const [x, y] = P[n], f = flow[at(x | 0, y | 0)] + R() * 9; if (f > best && f < GUT.route[1] * big) { best = f; exN = n; const d = sides[ri(sides.length)][1], hx = x | 0, hy = y | 0; ex = d === 1 ? { cx: 1, cy: hy, dx: 0, dy: hy } : d === 0 ? { cx: N - 2, cy: hy, dx: N - 1, dy: hy } : d === 3 ? { cx: hx, cy: 1, dx: hx, dy: 0 } : { cx: hx, cy: N - 2, dx: hx, dy: N - 1 }; } }
  if (!ex || best < GUT.route[0] * big && !any) return null; { const [x, y] = P[exN], n = 12; for (let k = 0; k <= n; k++) disc(x + (ex.cx + .5 - x) * k / n, y + (ex.cy + .5 - y) * k / n, 1.35); for (let o = -1; o <= 1; o++) grid[at(ex.cx + (ex.dx === ex.cx ? o : 0), ex.cy + (ex.dy === ex.cy ? o : 0))] = 0; }
  // 여왕의 방: 막다른 쪽 벽에 붙어 산다. 적어도 둘은 출구로 가는 길목에 있다
  bfs(flow, ex.cx, ex.cy); const toEx = flow.slice(0, N * N), way = new Set(); { let x = sx | 0, y = sy | 0; for (let g = 0; g < 4000 && toEx[at(x, y)] > 0; g++) { way.add(at(x, y)); let b = toEx[at(x, y)], k = -1; for (let q = 0; q < 4; q++) { const v = toEx[at(x + DX[q], y + DY[q])]; if (v >= 0 && v < b) { b = v; k = q; } } if (k < 0) break; x += DX[k]; y += DY[k]; } } bfs(flow, sx | 0, sy | 0);
  const onWay = n => { const [x, y] = P[n]; for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) if (way.has(at((x | 0) + a, (y | 0) + b))) return true; return false; }, queens = [], want = round(GUT.queens * (1 + .16 * (crowd - 1)));
  for (let pass = 0; pass < 2; pass++) for (let g = 0; g < 500 && queens.length < (pass ? want : 2); g++) {
    const n = ri(K * K), [x, y] = P[n]; if (n === s0 || n === exN || !pass && !onWay(n) || flow[at(x | 0, y | 0)] < 24 || queens.some(q => hypot(q.nx - x, q.ny - y) < (g > 300 ? 13 : 19)) || x < 6 || y < 6 || x > N - 6 || y > N - 6) continue;
    disc(x, y, 3.7); let ba = 0, bs = -1; for (let k = 0; k < 16; k++) { const a = k * TAU / 16; let s = 9; for (const m of adj[n]) { const [u, v] = P[m]; s = min(s, abs(wrap(atan2(v - y, u - x) - a))); } if (n === exN) s = 0; if (s > bs) { bs = s; ba = a; } } const c8 = round(cos(ba) * 2.1 * 64) / 64, s8 = round(sin(ba) * 2.1 * 64) / 64; queens.push({ nx: x, ny: y, x: x + c8, y: y + s8, n });
  }
  for (let k = 0; k < N; k++) grid[k] = grid[(N - 1) * N + k] = grid[k * N] = grid[k * N + N - 1] = 2; grid[at(ex.dx, ex.dy)] = 3;
  // 화살표, 주름, 곡면
  face.fill(0); for (let s = 0; s < 4; s++) face[at(ex.dx, ex.dy) * 4 + s] = T.trueDoor; markWay(sx, sy, ex, R); for (let c = 0; c < N * N; c++) if (hint[c] || grid[c] === 3) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q = c + i + j * N; if (q >= 0 && q < N * N) foldA[q] = grid[c] === 3 ? 0 : min(foldA[q], .25); } buildField(); axes8();
  for (let c = 0; c < N * N; c++) { const x = c % N, y = floor(c / N), k = (y & 3) * 4 + (x & 3); if (!grid[c]) { floorT[c] = CREEP[k]; ceilC[c] = ROOF[k]; } }
  // 빛나는 혹
  const hung = [], lampOK = (x, y, r) => !grid[at(x, y)] && !hung.some(h => hypot(h[0] - x, h[1] - y) < r), put8 = (x, y, k, p) => { hung.push([x, y]); hangLamp(x, y, k, R, true, p); }; put8(sx | 0, sy | 0, 0, .9); put8(ex.cx + (ex.dx < 1 ? 1 : ex.dx === N - 1 ? -1 : 0), ex.cy + (ex.dy < 1 ? 1 : ex.dy === N - 1 ? -1 : 0), 0, 1.15); for (const q of queens) put8(q.nx | 0, q.ny | 0, 1, 1.05);
  for (const { path } of bends) for (const m of [6 + ri(6), 26 + ri(8)]) { const x = path[m][0] | 0, y = path[m][1] | 0, q = R(); if (lampOK(x, y, 5.5)) put8(x, y, q < .42 ? 0 : q < .74 ? 1 : 2, .72 + R() * .2); } for (const [x, y] of P) if (R() < .5 && lampOK(x | 0, y | 0, 4.5)) put8(x | 0, y | 0, R() < .6 ? 0 : 1, .8); lightAll();
  buildRoof();
  // 핏자국과 점액 웅덩이
  const open = []; for (let c = 0; c < N * N; c++) if (!grid[c] && flow[c] >= 0) open.push(c); const spot = () => { const c = open[ri(open.length)]; return [c % N + R(), floor(c / N) + R(), c]; };
  for (let k = 0; k < 70 * big * big; k++) { const [x, y] = spot(); splat(x, y, .4 + R() * .8, R() < .6 ? 'red' : 'stain', .1 + R() * .12, R); } for (let k = 0; k < 85 * big * big; k++) { const [x, y] = k ? spot() : [sx + 1, sy]; puddle(x, y, .4 + R() * .95, .7 + R() * .6, null, (c, a, b) => shade('red', .16 + hash(a, b) * .06, a, b), (c, a, b) => shade('stain', .5 + hash(a, b) * .16, a, b)); }
  // 바리케이드: 굴을 가로질러 상자를 쌓거나 판자를 세웠다
  const fu = [], put = (k, x, y, a, cells = null) => { const m = mesh(k), f = { id: fu.length, k, m, x, y, a, c: cos(a), s: sin(a), z: 0, rx: 0, ry: 0, hx: m.hx, hy: m.hy, hh: m.hh, r: max(.3, (m.hx + m.hy) * .5), hp: KIND[k][1], flo: false, dk: 0, hit: 0, kn: 0, cells }; fu.push(f); return f; }, clearOf = (x, y, r) => hypot(x - sx, y - sy) > r && hypot(x - ex.cx - .5, y - ex.cy - .5) > r && queens.every(q => hypot(x - q.x, y - q.y) > 2.6);
  let main = 0; const bars = []; for (let g = 0; g < 700 && bars.length < round(GUT.walls * big * big); g++) {
    const { path } = bends[ri(bends.length)], [x, y, dx, dy] = path[9 + ri(23)], l = hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, w = way.has(at(x | 0, y | 0)); if (!clearOf(x, y, 8) || bars.some(b => hypot(b[0] - x, b[1] - y) < 7.5) || w && main >= 2) continue; const a1 = march(x, y, -uy, ux, 4, .5, false), a2 = march(x, y, uy, -ux, 4, .5, false); if (a1 < 0 || a2 < 0 || a1 + a2 > 4.6 || a1 + a2 < 1.4) continue;
    let bad = false; for (let q = -a2; q <= a1; q += .3) for (const e of [-.5, 0, .5]) { const c = at(x - uy * q + ux * e | 0, y + ux * q + uy * e | 0); if (hint[c] || lampAt[c] && 0) bad = true; } if (bad) continue; if (w) main++; bars.push([x, y]);
    const W0 = a1 + a2, n = max(2, ceil(W0 / .8)), wall = R() < .45, F = []; for (let k = 0; k < n; k++) { const q = -a2 + W0 * (k + .5) / n, kk = wall ? 'gplank' : R() < .4 ? 'gstack' : 'gcrate'; F.push([put(kk, x - uy * q + ux * (R() - .5) * .12, y + ux * q + uy * (R() - .5) * .12, atan2(uy, ux) + (R() - .5) * .22 + (R() < .5 ? PI : 0), []), q]); }
    for (let q = -a2 - .3; q <= a1 + .3; q += .2) for (const e of [-.36, 0, .36]) { const c = at(x - uy * q + ux * e | 0, y + ux * q + uy * e | 0); if (grid[c] || blk[c]) continue; let b = null, bd = 9; for (const [f, p] of F) if (abs(p - q) < bd) { bd = abs(p - q); b = f; } blk[c] = 1; if (b.k !== 'gcrate') tall8[c] = 1; b.cells.push(c); }
  }
  for (let k = 0, m = 0; k < 900 && m < round(GUT.loose * big * big); k++) { const [x, y] = spot(); if (!clearOf(x, y, 3) || fsm(x, y) < .1 || fsm(x, y) > .16 || fu.some(f => hypot(f.x - x, f.y - y) < 1.1)) continue; put(R() < .5 ? 'gbox' : 'gcrate', x, y, R() * TAU); m++; } // 벽가에 흩어진 상자
  for (const q of queens) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const X = (q.x | 0) + a, Y = (q.y | 0) + b; if (hypot(X + .5 - q.x, Y + .5 - q.y) < .95 && !grid[at(X, Y)]) blk[at(X, Y)] = 1; }
  // 산탄: 막힌 곳에 조금 더 있다
  bfs(flow, sx | 0, sy | 0); const loot = [], food = [], shut = open.filter(c => flow[c] < 0 && !blk[c]); for (let k = 0; k < 3000 && loot.length < mob(17); k++) { const src = shut.length && R() < .4 ? shut : open, c = src[ri(src.length)], x = c % N + .5, y = floor(c / N) + .5; if (blk[c] || !clearOf(x, y, 7) || loot.some(l => hypot(l[0] - x, l[1] - y) < 8)) continue; loot.push([x, y]); } for (let k = 0; k < 400 && food.length < 5 && shut.length; k++) { const c = shut[ri(shut.length)], x = c % N + .5, y = floor(c / N) + .5; if ([...loot, ...food].some(l => hypot(l[0] - x, l[1] - y) < 2)) continue; food.push([x, y, ri(8)]); }
  let sa = 0, bl = 0; for (let k = 0; k < 24; k++) { const a = k * TAU / 24 + .02, t = march(sx, sy, cos(a), sin(a), 20, .5, false); if (t > bl) { bl = t; sa = a; } }
  return { sx, sy, sa, gun: null, ex, fu, loot, food, queens };
}
function brood(_, at) { // 여왕과 고치, 망령, 속이는 자
  const B = blk.slice(0, N * N); blk.fill(0); bfs(flow, G.x | 0, G.y | 0); blk.set(B); flowCell = -1; const pool = []; for (let c = 0; c < N * N; c++) if (!grid[c] && !blk[c] && flow[c] > 18) pool.push(c); const pickC = () => pool[floor(random() * pool.length)]; // 바리케이드 너머에도 있다
  for (const q of G.queens) { spawn(7, q.x, q.y); for (let k = 0, m = 0; k < 60 && m < GUT.brood; k++) { const a = random() * TAU, r = 1.3 + random() * 1.7, x = q.x + cos(a) * r, y = q.y + sin(a) * r, c = floor(y) * N + floor(x); if (grid[c] || blk[c] || fsm(x, y) > .2) continue; spawn(8, x, y); G.en[G.en.length - 1].guard = 1; m++; } }
  const far = () => { for (let k = 0; k < 40; k++) { const p = at(pickC()); if (G.queens.every(q => hypot(q.x - p[0], q.y - p[1]) > 5)) return p; } return at(pickC()); }; for (let k = 0; k < mob(15); k++) spawn(0, ...far()); for (let k = 0; k < mob(7); k++) spawn(4, ...far()); for (let k = 0; k < mob(GUT.strays); k++) { const [x, y] = far(); spawn(8, x, y); const u = x + rr(-.4, .4), v = y + rr(-.4, .4); if (random() < .35 && fsm(u, v) < .25) spawn(8, u, v); } spawnNear(0, 13, 24);
}

/* ===== 살을 찢는다 ===== */
const bleed = (x, y, z, n, a, v = 1) => { for (let k = 0; k < n; k++) { const s = a === undefined ? random() * TAU : a + PI + rr(-1.1, 1.1), q = rr(.4, 3.2) * v; part(x, y, z + rr(-.05, .05), cos(s) * q, sin(s) * q, rr(-.3, 2.6) * v, rr(.6, 1.8), shade('red', rr(.12, .72)), rr(.025, .08), 9, .05); } };
function hurtFlesh(c, d) { if (c < 0 || grid[c] !== 1 || hint[c]) { if (c >= 0 && hint[c]) tellHint(); return; } if ((wallHp[c] -= d) <= 0) breakWall(c); else if (!G.told.flesh) { G.told.flesh = 1; say('벽이 살로 되어 있다. 계속 쏘면 찢어서 지나갈 수 있다.', 3.5); } }
function tearFlesh(c, silent) { // 벽이 찢어지며 피가 튀고 바닥이 살짝 들썩인다
  if (!silent) net.did('w', c); grid[c] = 4; const x = c % N, y = floor(c / N); for (let k = 0; k < 4; k++) { const n = c + DX[k] + DY[k] * N; raw8[n] = 1; } raw8[c] = 1; buildField(x - 2, y - 2, x + 2, y + 2); buildRoof(x - 2, y - 2, x + 2, y + 2); floorT[c] = GOREF[(y & 3) * 4 + (x & 3)]; ceilC[c] = GOREF[(x & 3) * 4 + (y & 3)];
  for (const l of lamps) if (l.kind < 2 && hypot(l.x - x - .5, l.y - y - .5) < LR + 1) { if (!l.kind) addLamp(lmS, l, -1); lightLamp(l); if (!l.kind) addLamp(lmS, l, 1); } G.broken.push(c); if (silent) return;
  const X = x + .5, Y = y + .5; for (let k = 0; k < 95; k++) { const a = random() * TAU, v = rr(.6, 4.6); part(X + rr(-.4, .4), Y + rr(-.4, .4), rr(.2, 1.8), cos(a) * v, sin(a) * v, rr(-.2, 3.2), rr(.8, 2.6), shade(random() < .8 ? 'red' : 'wall', rr(.1, .8)), rr(.03, .13), 9, .06); } for (let k = 0; k < 16; k++) part(X + rr(-.4, .4), Y + rr(-.4, .4), rr(.4, 1.5), rr(-.6, .6), rr(-.6, .6), rr(-.1, .5), rr(.4, 1), shade('red', rr(.2, .5)), rr(.15, .34), .4, 0, 1);
  for (let k = 0; k < 5; k++) splat(X + rr(-1.6, 1.6), Y + rr(-1.6, 1.6), rr(.35, .9), 'red', rr(.1, .3)); heave(X, Y, 1); sfx.tear(X, Y); G.shake = max(G.shake, .22); G.stats.walls++; flowCell = -1; if (G.stats.walls === 1 || !G.told.torn) { G.told.torn = 1; say('살점이 찢어졌다. 틈으로 지나갈 수 있다.'); }
}
function clubGut() { // 총으로 후려치기
  const h = castGut(G.x, G.y, 1, G.a, -.1); for (const f of G.near) { const t = rayBox(f, G.x, G.y, clamp(1, f.z + .02, f.z + f.hh - .02), G.a, 0); if (t < 1.5 && t < h.t) { hurtFu(f, 34); return 1; } } if (h.c < 0 || h.t > 1.5) return 0; if (hint[h.c]) { tellHint(); return 0; } if (grid[h.c] !== 1) return 0;
  const x = G.x + cos(G.a) * (h.t - .08), y = G.y + sin(G.a) * (h.t - .08); bleed(x, y, 1, 12, G.a); sfx.squish(x, y); hurtFlesh(h.c, GUT.club); return 1;
}
// 바닥의 들썩임: 찢어진 자리에서 낮은 물결이 퍼진다
function heave(x, y, k) { if (hypot(x - G.x, y - G.y) < 16) { G.quake.push({ x, y, t: 0, k }); if (G.quake.length > 4) G.quake.shift(); } }
function heaveAt(x, y) { let z = 0; for (const q of G.quake) { const d = hypot(x - q.x, y - q.y), t = q.t - d * .07; if (t > 0 && d < 10) z += q.k * .11 * Math.exp(-t * 3) * sin(t * 11) * (1 - d / 10); } return CALM ? z * .3 : z; }

/* ===== 여왕과 고치의 행동 ===== */
function queenTick(e, dt, dead) {
  const d = hypot(G.x - e.x, G.y - e.y); e.vx = e.vy = 0; e.an += dt * (e.st === 'idle' ? 1.5 : 2.6); if ((e.say -= dt) < 0) { e.say = rr(4, 8); if (d < 17) sfx.queen(e.x, e.y, 1); }
  if (!dead && (d < GUT.near && sees(e) || d < 4)) e.spot = 1.5; else if (e.spot > 0) e.spot -= dt; /* 놓친 뒤에도 잠깐은 계속 낳는다 */ if (e.bT > 0) e.bT -= dt;
  if (e.st === 'pain') { if ((e.t -= dt) < 0) e.st = 'chase'; return; }
  if (e.st === 'wind') { if ((e.t -= dt) < 0) { e.st = 'hit'; e.t = .3; sfx.birth(e.x, e.y); bleed(e.x, e.y, .5, 14, undefined, .8); birth(e); } return; }
  if (e.st === 'hit') { if ((e.t -= dt) < 0) e.st = 'chase'; return; }
  const on = e.spot > 0 && !dead; e.st = on || e.wake ? 'chase' : 'idle'; e.wake = 0; if (!on) { e.bT = max(e.bT || 0, .3); return; } if (!G.told.m7 && sees(e)) { G.told.m7 = 1; say(TYPES[7].intro, 4.5); sfx.queen(e.x, e.y, 1.35); }
  if (!(e.bT > 0)) { let n = 0, all = 0; for (const o of G.en) if (o.k === 8 && o.hp > 0) { all++; if (hypot(o.x - e.x, o.y - e.y) < 16) n++; } if (n < GUT.keep && all < mob(75)) { e.st = 'wind'; e.t = TYPES[7].wind; e.bT = GUT.every; } else e.bT = .5; }
}
function birth(e) { // 고치 하나를 낳는다
  let bx = e.x, by = e.y, bs = -1; for (let k = 0; k < 12; k++) { const a = random() * TAU, x = e.x + cos(a) * 1.35, y = e.y + sin(a) * 1.35, c = (y | 0) * N + (x | 0); if (meat(c) || fsm(x, y) > .25) continue; const s = (blk[c] ? 0 : 2) + random() - hypot(x - G.x, y - G.y) * .2; if (s > bs) { bs = s; bx = x; by = y; } } spawn(8, bx, by, 'chase'); const o = G.en[G.en.length - 1]; o.st = 'pain'; o.t = .4; bleed(bx, by, .3, 14);
}
// 고치 속에는 아직 살아 있는 사람이 있다. 밖의 소리를 겨우 듣고 살려 달라고, 도망치라고 외치지만 몸은 거미 다리에 끌려간다
const PODSAY = { hear: ['some', 'help', 'some'], plead: ['help', 'out', 'run', 'cant', 'away', 'plz', 'help'], end: ['no', 'r1', 'sorry'] }; let podV = [];
function podCry(e, how) { // 사람마다 목소리가 다르다. 한꺼번에 두 명까지만 말하고, 터지기 직전의 외침은 언제나 들린다
  podV = podV.filter(h => h.on); if (how !== 'end' && (podV.length > 1 || G.t - (G.cryT ?? -9) < .5)) return; if (how === 'end' && podV.length > 3) return; e.vo = e.vo || 'abc'[random() * 3 | 0]; const L = PODSAY[how].filter(k => VOICES[`pod_${e.vo}_${k}`]); e.vr = e.vr || rr(.95, 1.05); let k = L[random() * L.length | 0]; if (k === G.podW) k = L[random() * L.length | 0]; G.podW = k; G.cryT = G.t; e.voc?.stop(.05); e.voc = sfx.plead(`pod_${e.vo}_${k}`, e.x, e.y, e.vr); if (e.voc) podV.push(e.voc);
}
function podNoise(e, mv, dt, d) { // 다리 긁는 소리와 갇힌 사람의 목소리
  if ((e.leg = (e.leg || 0) + mv) > .8) { e.leg = 0; if (d < 7) sfx.skitter(e.x, e.y); } if (e.voc?.on) e.voc.move(e.x, e.y);
  const run = e.st !== 'idle'; if (run !== !!e.ran) { e.ran = run; e.say = run ? rr(0, .25) : rr(.5, 4); } /* 알아챈 순간 바로 외친다 */ if (d > 14 || e.st === 'wind' || G.dieT || (e.say -= dt) >= 0) return; if (run) { e.say = rr(2.8, 4.8); podCry(e, 'plead'); } else { e.say = rr(4, 8); if (d < 12 && hypot(G.vx, G.vy) > 1) podCry(e, 'hear'); }
}
function podTick(e, dt, dead) {
  const T0 = TYPES[8], dx = G.x - e.x, dy = G.y - e.y, d = hypot(dx, dy) || 1e-3, see = d < 20 && sees(e); let mx = 0, my = 0, sp = T0.sp; if (see && d < 13 && e.st !== 'idle' && !G.told.m8) { G.told.m8 = 1; say(T0.intro, 5); }
  if (dead) { if (e.st !== 'idle') e.st = 'idle'; }
  if (e.st === 'idle') { if (e.wake && (e.wake -= dt) <= 0) e.st = 'chase'; if (!dead && see && d < (G.cr > .5 ? 7 : 16)) { e.st = 'chase'; e.say = 0; for (const o of G.en) if (o.k === 8 && o.st === 'idle' && !o.wake && hypot(o.x - e.x, o.y - e.y) < 4) o.wake = rr(.15, .7); } if ((e.t -= dt) < 0) { e.t = rr(1.5, 5); e.dir = random() * TAU; e.go = random() < .35; } if (e.go) { mx = cos(e.dir); my = sin(e.dir); sp = .8; } }
  else if (e.st === 'pain') { if ((e.t -= dt) < 0) e.st = 'chase'; }
  else if (e.st === 'wind') { mx = dx / d; my = dy / d; sp = d > .8 ? 1.5 : 0; if (random() < dt * 26) part(e.x + rr(-.3, .3), e.y + rr(-.3, .3), rr(.3, 1), rr(-.4, .4), rr(-.4, .4), rr(.4, 1.2), rr(.3, .6), shade('green', rr(.4, 1)), rr(.03, .07), -.5); if ((e.t -= dt) < 0) return podPop(e); }
  else if (see && d < T0.range) { e.st = 'wind'; e.t = GUT.fuse; podCry(e, 'end'); sfx.swell(e.x, e.y); }
  else { const c = (e.y | 0) * N + (e.x | 0); if (see && wayClear(e.x, e.y, G.x, G.y, .3)) { mx = dx / d; my = dy / d; const w = sin(e.an * 1.1) * min(.55, d * .11); [mx, my] = [mx - my * w, my + mx * w]; } else { let b = flow[c] < 0 ? 9999 : flow[c], tx = dx, ty = dy; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { if (!i && !j) continue; const f = flow[c + i + j * N]; if (f < 0 || f >= b || i && j && (meat(c + i) || meat(c + j * N))) continue; b = f; tx = (e.x | 0) + i + .5 - e.x; ty = (e.y | 0) + j + .5 - e.y; } const l = hypot(tx, ty) || 1; mx = tx / l; my = ty / l; } if (d > 40) sp *= .5; }
  for (const o of G.en) if (o !== e && o.hp > 0 && o.k !== 7) { const ax = e.x - o.x, ay = e.y - o.y, q = ax * ax + ay * ay; if (q < .7 && q > 1e-5) { const l = sqrt(q); mx += ax / l * (.84 - l) * 1.3; my += ay / l * (.84 - l) * 1.3; } }
  const x0 = e.x, y0 = e.y; gutSlide(e, (mx * sp + e.vx) * dt, (my * sp + e.vy) * dt, .3); carPush(e, .3); const mv = hypot(e.x - x0, e.y - y0); e.an += mv * 4.4 + dt * .6; podNoise(e, mv, dt, d);
}
function queenFell(e, mine) { bleed(e.x, e.y, .9, 90, undefined, 1.5); heave(e.x, e.y, 1.2); if (mine || !net.on) say('여왕이 쓰러졌다. 이 방에서는 더 이상 고치가 나오지 않는다.', 4); }
function podPop(e) { e.voc?.stop(.03); e.hp = 0; e.st = 'die'; e.t = 99; e.gone = true; net.popped(e); podBurst(e.x, e.y); }
function podBurst(x, y) { // 자폭: 살점과 독을 뿌린다
  const D = hypot(x - G.x, y - G.y); sfx.pop(x, y); G.shake = max(G.shake, 1.1 / (1 + D * .18)); heave(x, y, .8); for (let k = 0; k < 70; k++) { const a = random() * TAU, v = rr(.8, 6); part(x + rr(-.2, .2), y + rr(-.2, .2), rr(.3, 1.1), cos(a) * v, sin(a) * v, rr(.4, 4.6), rr(.7, 2.2), k % 3 ? shade('green', rr(.2, 1)) : shade(k & 1 ? 'grey' : 'red', rr(.2, .9)), rr(.03, .12), 9, .05); } for (let k = 0; k < 18; k++) part(x + rr(-.6, .6), y + rr(-.6, .6), rr(.3, 1.2), rr(-.8, .8), rr(-.8, .8), rr(.1, .8), rr(.6, 1.6), shade('green', rr(.1, .4)), rr(.2, .45), -.1, 0, 1); splat(x, y, 1.1, 'red', .14);
  G.pools.push({ x, y, r: GUT.pool, t: GUT.life, a: 0, ph: random() * 9 }); poolMap(); const near = o => { const d = hypot(o.x - x, o.y - y); return d < GUT.blast && clearLine(x, y, o.x, o.y) ? 1 - d / GUT.blast : 0; }, src = { x, y };
  for (const o of G.en) if (o.hp > 0 && (net.apply ? o.own === net.me : net.mine(o))) { const q = near(o); if (q) hurt(o, GUT.foe * (.4 + .6 * q), 1, src); } G.foeHit = 1; if (!net.apply) for (const f of G.near.slice()) { const q = near(f); if (q && !f.gone) hurtFu(f, GUT.foe * (.5 + q), true); } G.foeHit = 0;
  const q = near(G); if (q && !G.dieT) { G.by = 'pod'; hurtMe(GUT.me * (.4 + .6 * q), src); if (G.hp > 0) G.by = ''; }
}
const bileUp = () => stage === 8 && G.wl > .1; // 소화액이 발목 위로 찼는지
function bileTurn(st) { // 0: 없음 1: 차오름 2: 가득 3: 빠짐
  G.bileT = G.bileT ?? .5; G.fl.st = st; G.fl.t = st ? GUT.tide[st - 1] : 40; if (st === 1) { sfx.gurgle(); sfx.bowel(); sfx.bowel(); heave(G.x, G.y, 1.6); G.shake = max(G.shake, .5); say('소화액이 차오른다! 느려지고 계속 다친다. 빠질 때까지 버티자.', 4.5); } else if (st === 3) { sfx.gurgle(); say('소화액이 빠지기 시작한다.'); }
}
function bileClock(st, t) { st = clamp(st | 0, 0, 3); if (G.fl.st !== st) { bileTurn(st); G.fl.t = t; } else if (abs(G.fl.t - t) > .8) G.fl.t = t; } // 여럿이면 번호가 가장 빠른 사람의 시계를 따른다
function bileTick(dt) { // 소화액은 사람에게만 해롭다
  const F = G.fl; if ((F.t -= dt) < 0) { if (F.st) bileTurn((F.st + 1) % 4); else if (!net.lead()) F.t = 1; else if (random() < GUT.luck) bileTurn(1); else F.t = GUT.roll; }
  const e = q => q * q * (3 - 2 * q), q = F.st === 1 ? e(clamp(1 - F.t / GUT.tide[0])) : F.st === 2 ? 1 : F.st === 3 ? e(clamp(F.t / GUT.tide[2])) : 0; G.wl = GUT.bile * q; if (G.wl < .02) { G.bileT = .5; return; }
  if (random() < dt * 26 * q) { const a = random() * TAU, d = rr(.6, 8), x = G.x + cos(a) * d, y = G.y + sin(a) * d; if (!solid(x, y)) part(x, y, G.wl + .02, 0, 0, rr(.3, 1), rr(.3, .7), shade('brass', rr(.5, 1)), rr(.02, .07), 2, 0); } // 거품
  if (bileUp() && G.z < G.wl && !G.dieT && (G.bileT -= dt) < 0) { G.bileT = 1; G.hp -= GUT.burn; G.pain = min(1, G.pain + .2); sfx.acid(); if (G.hp <= 0) { G.by = 'bile'; G.hp = .01; hurtMe(1); } }
}
function poolMap() { poolAt.fill(0); for (const p of G.pools) for (let b = floor(p.y - p.r); b <= p.y + p.r; b++) for (let a = floor(p.x - p.r); a <= p.x + p.r; a++) if (a > 0 && b > 0 && a < N && b < N) poolAt[b * N + a] = 1; }
const inPool = (x, y) => poolAt[(y | 0) * N + (x | 0)] && G.pools.some(p => p.t > .4 && hypot(p.x - x, p.y - y) < p.r * .9 * min(1, p.a * 4));

function freeQueen(q) { q.off = 1; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const X = (q.x | 0) + a, Y = (q.y | 0) + b; if (hypot(X + .5 - q.x, Y + .5 - q.y) < 1.6 && X > 0 && Y > 0 && X < N && Y < N && !tall8[Y * N + X]) blk[Y * N + X] = 0; } flowCell = -1; } // 여왕이 있던 자리로 지나갈 수 있다
function gutTick(dt) {
  bileTick(dt);
  if ((G.nearT -= dt) < 0) { G.nearT = .25; for (const q of G.queens) if (!q.off && !G.en.some(e => e.k === 7 && e.hp > 0 && hypot(e.x - q.x, e.y - q.y) < 1)) freeQueen(q); G.near = G.fu.filter(f => !f.gone && abs(f.x - G.x) < 19 && abs(f.y - G.y) < 19); G.hard = G.near; } if (G.en.some(e => e.gone)) G.en = G.en.filter(e => !e.gone);
  for (const f of G.near) { f.hit = max(0, f.hit - dt); f.z = G.quake.length ? max(0, heaveAt(f.x, f.y)) : 0; } for (const q of G.quake) q.t += dt; if (G.quake.length) G.quake = G.quake.filter(q => q.t < 2.2);
  // 독: 닿으면 나도 적도 계속 다친다
  if (G.pools.length) { let gone = false; for (const p of G.pools) { p.t -= dt; p.a += dt; if (p.t <= 0) gone = true; if (random() < dt * 5 && hypot(p.x - G.x, p.y - G.y) < 16) { const a = random() * TAU, r = random() * p.r * .8; part(p.x + cos(a) * r, p.y + sin(a) * r, .05, 0, 0, rr(.3, .9), rr(.5, 1.2), shade('green', rr(.3, .9)), rr(.03, .09), -.2); } } if (gone) { G.pools = G.pools.filter(p => p.t > 0); poolMap(); }
    if ((G.toxT -= dt) <= 0) { G.toxT = GUT.tick; if (!G.dieT && G.z < .15 && inPool(G.x, G.y)) { G.tox = 1; sfx.acid(); if (!G.told.tox) { G.told.tox = 1; say('독이다! 밟고 있으면 계속 다친다. 적도 마찬가지다.', 3.5); } G.hp -= GUT.tox; G.pain = min(1, G.pain + .12); if (G.hp <= 0) { G.by = 'tox'; G.hp = .01; hurtMe(1); } }
      for (const e of G.en) if (e.hp > 0 && (!net.on || e.own === net.me) && inPool(e.x, e.y)) { e.hitT = .06; if (e.st === 'idle') e.st = 'chase'; e.hp -= GUT.toxFoe * (e.k === 7 ? .6 : 1); if (e.hp <= 0) kill(e); } } } G.tox = max(0, G.tox - dt * 1.8);
  // 여왕의 몸은 지나갈 수 없다
  for (const q of G.en) if (q.k === 7 && q.hp > 0 && abs(q.x - G.x) < 20) { const push = (o, R0) => { const dx = o.x - q.x, dy = o.y - q.y, d = hypot(dx, dy); if (d < R0 && d > 1e-3) gutSlide(o, dx / d * (R0 - d), dy / d * (R0 - d), .28); }; if (G.z < 1.4) push(G, 1.02); for (const e of G.en) if (e !== q && e.hp > 0 && (!net.on || e.own === net.me)) push(e, .98); }
  // 막힌 적은 바리케이드를 두드린다
  if ((G.bangT -= dt) < 0) { G.bangT = .55; for (const e of G.en) if (e.hp > 0 && e.st === 'chase' && e.k !== 7 && (!net.on || e.own === net.me) && flow[(e.y | 0) * N + (e.x | 0)] < 0) { const f = G.near.find(f => !f.gone && hypot(f.x - e.x, f.y - e.y) < .95); if (f) { G.foeHit = 1; hurtFu(f, 8); G.foeHit = 0; } } }
  if (!G.told.bar) for (const f of G.near) if (f.cells?.length && hypot(f.x - G.x, f.y - G.y) < 3.4 && clearLine(G.x, G.y, f.x - (f.x - G.x) * .3, f.y - (f.y - G.y) * .3)) { G.told.bar = 1; say('나무로 막은 바리케이드다. 부수면 상자에서 음식이 나오기도 한다.', 4); break; }
  // 거대한 심장 소리, 꾸르륵거리는 소리, 떨어지는 점액
  G.pulse = max(0, G.pulse - dt * 2.4); if ((G.hbT -= dt) < 0) { G.hbT = 2.5; G.pulse = 1; sfx.heart(podV.some(h => h.on) ? .35 : 1); } { const v = podV.some(h => h.on); if (v !== G.podD) { G.podD = v; sfx.duck(v); } } if ((G.gurT -= dt) < 0) { G.gurT = rr(9, 20); sfx.bowel(); } if ((G.wetA = (G.wetA || 0) - dt) < 0) { G.wetA = rr(2, 3.2); sfx.wet('gulp' + (random() * 6 | 0), rr(.3, .5), rr(-.8, .8), rr(.78, 1.08), 2400); } if ((G.wetB = (G.wetB ?? 1) - dt) < 0) { G.wetB = rr(1.3, 3.2); sfx.wet('slime' + (random() * 6 | 0), rr(.22, .42), rr(-.9, .9), rr(.8, 1.15), 3800); } if (random() < dt * 5) { const a = random() * TAU, d = rr(.8, 7), x = G.x + cos(a) * d, y = G.y + sin(a) * d; if (!solid(x, y)) part(x, y, HC - .06, 0, 0, 0, 1.2, shade(random() < .5 ? 'red' : 'wall', rr(.3, .8)), .03, 8, 0); }
  if (!G.dieT && (G.spawnT -= dt) < 0) { G.spawnT = rr(7, 12) * net.slow(); let n = 0; for (const e of G.en) if (e.hp > 0 && e.st !== 'idle' && e.k !== 7 && (!net.on || e.own === net.me)) n++; if (n < 6) { const q = random(); spawnNear(q < .42 ? 0 : q < .62 ? 4 : 8, 10, 22); } }
}

/* ===== 화면 ===== */
const KV = Float32Array.of(0, .05, .12, .22, .36, .64, .78, .88, .95, 1), KB8 = KV.map(v => { const q = max(0, (abs(v * 2 - 1) - .24) / .76); return v < .5 ? 0 : .16 * q * q; }), KL = Float32Array.of(.8, .8, .84, .93, 1, .98, .9, .84, .8), KY = new Float32Array(10), KD = new Float32Array(10); // 벽을 세로로 휘게 한다: 높이마다 앞으로 나온 정도와 밝기
function gutWalls(cam, dirx, diry, plx, ply, att, fl) {
  const px = cam.x, py = cam.y, cz = cam.z, hor = cam.hor, gl = cam.gl, th = .5 - .02 * sn8(G.t * 1.3) - .03 * G.pulse; // 벽이 숨을 쉰다
  for (let x = 0; x < W; x++) {
    const k = (x + .5) / W * 2 - 1, rx = dirx + plx * k, ry = diry + ply * k; let t = march(px, py, rx, ry, 62, th, true); if (t < 0) { colD[x] = 60; topY[x] = botY[x] = hor; continue; } if (t < .12) t = .12; colD[x] = t;
    const hx = px + rx * t, hy = py + ry * t; slope(hx, hy); const nx = mX, ny = mY, ax = abs(nx) > abs(ny), s = ax ? (nx < 0 ? 0 : 1) : ny < 0 ? 2 : 3, fc = (hy + ny * .35 | 0) * N + (hx + nx * .35 | 0), wc = fc + DX[s] + DY[s] * N; let sc = (hy - ny * .3 | 0) * N + (hx - nx * .3 | 0); if (!meat(sc)) sc = wc; if (t < 18) { seen[sc] = 1; seen[wc] = 1; }
    const cs = abs(nx * rx + ny * ry), wv = ax ? foldY(hx, hy) : foldX(hx, hy), fo = foldA[sc], cr = .6 + .5 * (1 - wv) + .4 * (1 - fo) * wv, li = ((hy + ny * .14) * LS | 0) * LN + ((hx + nx * .14) * LS | 0), Lb = min(1.12, lm[li] || 0) * gl * (.72 + .32 * min(1, cs)) * cr, wu = ax ? hy : hx, g = grid[wc]; let fu = wu - floor(wu); if (s === 1 || s === 2) fu = 1 - fu; const ou = min(31, fu * 32 | 0) * 64, door = g === 3;
    const ov = door ? texs[T.trueDoor] : hint[wc] && face[wc * 4 + s] ? texs[face[wc * 4 + s]] : null, uo = (wu * 32 & 255) * 64; let dk = grid[sc] === 1 ? 1 - wallHp[sc] / GUT.wall : 0; if (raw8[sc] && dk < .5) dk = .5; const ic = 1 / max(.34, cs), lim = min(.8, t * .42);
    for (let i = 0; i < 10; i++) { let q = door ? 0 : KB8[i] * ic; if (q > lim) q = lim; const d = t - q; KD[i] = d; KY[i] = hor + (cz - (1 - KV[i]) * HC) * focal / d; }
    topY[x] = max(0, ceil(KY[0] - .5)); botY[x] = min(H, ceil(KY[9] - .5)); for (let i = 0; i < 9; i++) { const d = (KD[i] + KD[i + 1]) * .5; gutSeg(x, KY[i], KY[i + 1], KV[i] * 64, KV[i + 1] * 64, d, (Lb * att(d) + fl(d) * cr) * LV * (door ? 1 : KL[i]), uo, ov, ou, door, dk * 255 | 0); }
    if (!door || t > 1.6) gutVault(x, rx, ry, t, px, py, cz, hor, gl, att, fl);
  }
}
function gutVault(x, rx, ry, far, px, py, cz, hor, gl, att, fl) { // 천장을 앞에서부터 훑으며 늘어진 주름을 그린다
  if (hor < 1) return; let d0 = max(.12, (HC - .95 - cz) * focal / hor), z0 = HC - sagAt(px + rx * d0, py + ry * d0), yb = 0, y0 = hor - (z0 - cz) * focal / d0;
  for (let n = 0; n < 130 && d0 < far; n++) {
    let d1 = d0 + .035 + d0 * .062; if (d1 > far) d1 = far; const x1 = px + rx * d1, y1 = py + ry * d1, z1 = HC - sagAt(x1, y1), s1 = hor - (z1 - cz) * focal / d1;
    if (s1 > yb + .5) { const c = (y1 | 0) * N + (x1 | 0), li = (y1 * LS | 0) * LN + (x1 * LS | 0), sl = (z0 - z1) / (d1 - d0), k = .72 + (HC - z1) * .5 + (sl > 0 ? min(.5, sl * .5) : max(-.4, sl * .5)); yb = vaultRow(x, yb, s1, y0, d0, d1, px, py, rx, ry, (min(1.12, lm[li] || 0) * gl * att(d1) * k + fl(d1) * k) * LV); }
    d0 = d1; z0 = z1; y0 = s1;
  }
}
function vaultRow(x, yb, s1, y0, d0, d1, px, py, rx, ry, L) {
  const w = W, ye = min(H, ceil(s1 - .5)), st = s1 - y0 > .01 ? (d1 - d0) / (s1 - y0) : 0; let d = d0 + (yb + .5 - y0) * st; if (d < d0) d = d0;
  for (let y = yb, o = yb * w + x; y < ye; y++, o += w, d += st) { const e = d > d1 ? d1 : d, wx = px + rx * e, wy = py + ry * e, c = (wy | 0) * N + (wx | 0), q = lampAt[c], t = q ? glandTex(q) : ceilC[c], p = t ? t[((wy * 32 & 31) << 5) + (wx * 32 & 31)] : 0, l = L + BAY[(x & 3) + ((y & 3) << 2)] | 0; out[o] = cmap[(p > 0 && p >= GL0 && p < GL1 ? LV : l > LV ? LV : l < 0 ? 0 : l) * 256 + (p || FL0)]; zb[o] = e; } return ye > yb ? ye : yb;
}
const glandTex = q => { const l = lamps[q - 1]; return l && l.kind < 2 && l.v > .3 ? LAMP8[0] : LAMP8[1]; }, GL0 = base.glow[0], GL1 = GL0 + base.glow[1], FL0 = base.floor[0] + 6;
function gutSeg(x, y0, y1, v0, v1, d, L, uo, ov, ou, door, dk) { // 벽의 한 토막
  const ys = max(0, ceil(y0 - .5)), ye = min(H, ceil(y1 - .5)); if (ye <= ys) return; const st = (v1 - v0) / (y1 - y0), w = W; let v = v0 + (ys + .5 - y0) * st;
  for (let y = ys, o = ys * w + x; y < ye; y++, o += w, v += st) { const q = v < 0 ? 0 : v > 63 ? 63 : v | 0; let c = door ? ov[ou + q] : dk > 0 && RIP[uo + q] < dk ? GORE[uo + q] : FLESH[uo + q]; if (ov !== null && !door) { const a = ov[ou + q]; if (a) c = a; } const l = L + BAY[(x & 3) + ((y & 3) << 2)] | 0; out[o] = cmap[(l > LV ? LV : l) * 256 + (c || 1)]; zb[o] = d; }
}
function gutFloor(cam, dirx, diry, plx, ply, att, fl) {
  const hor = cam.hor, cz = cam.z, W1 = 1 - 1 / W, qk = G.quake.length > 0, w1 = G.t * 90, w2 = -G.t * 70; for (let y = max(0, floor(hor)); y < H; y++) {
    if (y + .5 <= hor) continue; const d = cz * focal / (y + .5 - hor); if (d > 60) continue; const wx = cam.x + d * (dirx - plx * W1), wy = cam.y + d * (diry - ply * W1), ix = d * plx * 2 / W, iy = d * ply * 2 / W, A = att(d) * cam.gl * LV, F = fl(d) * LV;
    creepRow(y, d, wx, wy, ix, iy, A, F, cam, w1, w2, qk);
  }
}
function creepRow(y, d, wx, wy, ix, iy, A, F, cam, w1, w2, qk) {
  const br = (y & 3) << 2, w = W, cz = cam.z, hor = cam.hor, rk = 1.6 / (1 + d * .16); for (let x = 0, o = y * w; x < w; x++, o++, wx += ix, wy += iy) {
    if (zb[o] < 1e8 || y < botY[x]) continue; const c = (wy | 0) * N + (wx | 0), t = floorT[c], ti = ((wy * 32 & 31) << 5) + (wx * 32 & 31), p = t ? t[ti] : 1; if (poolAt[c]) { const q = toxic(wx, wy); if (q) { out[o] = cmap[LV * 256 + q]; continue; } }
    let L = (lm[(wy * LS | 0) * LN + (wx * LS | 0)] || 0) * A + F; L *= 1.12 - .5 * rdg[(wy * 8 | 0) * FN + (wx * 8 | 0)]; if (qk) L *= 1 + ripple(wx, wy); const wt = wetT[c]; if (wt && wt[ti]) { out[o] = mirror(x, y, d, SN[wx * 900 + w1 & 1023] * SN[wy * 1100 + w2 & 1023] * rk, p || 1, L, cz, hor); pb[o] = 1; continue; } const l = L + BAY[(x & 3) + br] | 0; out[o] = cmap[(l > LV ? LV : l) * 256 + (p || 1)];
  }
}
function toxic(x, y) { // 부글거리는 독
  for (let i = 0; i < G.pools.length; i++) { const p = G.pools[i], dx = x - p.x, dy = y - p.y, q = dx * dx + dy * dy; if (q > p.r * p.r) continue; const tm = G.t * 9, n = WN[(x * 22 + p.ph * 9 & 127) + ((y * 22 & 127) << 7)], g = min(1, p.a * 4) * min(1, p.t * .7), d = sqrt(q) / p.r + (n - .5) * .55; if (d > g * .86) continue; const b = WN[(x * 40 + tm & 127) + ((y * 40 - tm * .7 & 127) << 7)]; return GR8 + (d > g * .74 ? 2 : b > .72 ? 10 : b > .5 ? 7 : 4 + (n * 2 | 0)); } return 0;
}
const GR8 = base.green[0]; function ripple(x, y) { let s = 0; for (let i = 0; i < G.quake.length; i++) { const q = G.quake[i], d = sqrt((x - q.x) * (x - q.x) + (y - q.y) * (y - q.y)), t = q.t - d * .07; if (t > 0 && d < 10) s += q.k * .5 * EXP[min(1023, t * 192 | 0)] * SN[(t * 11 + 1.2) * 162.97 & 1023] * (1 - d * .1); } return s; }
function gutBack(cam, dirx, diry, plx, ply, att, fl) { gutWalls(cam, dirx, diry, plx, ply, att, fl); gutFloor(cam, dirx, diry, plx, ply, att, fl); }


const arrows = () => { // 점검용(#test): 화살표가 붙은 벽과 실제 출구 방향
  const r = [], D = new Int16Array(N * N); bfs(D, G.ex.cx, G.ex.cy);
  for (let c = 0; c < N * N; c++) for (let s = 0; s < 4; s++) { const f = face[c * 4 + s]; if (![T.arrowL, T.arrowR, T.arrowBL, T.arrowBR, T.arrowPL, T.arrowPR].includes(f)) continue; const lf = [T.arrowL, T.arrowBL, T.arrowPL].includes(f); const x = c % N - DX[s], y = floor(c / N) - DY[s], L = D[(y - DX[s]) * N + x + DY[s]] , R = D[(y + DX[s]) * N + x - DY[s]]; r.push({ x: x + .5 - DX[s] * .9, y: y + .5 - DY[s] * .9, a: atan2(DY[s], DX[s]), want: `왼쪽 ${L} 오른쪽 ${R}, 여기 ${D[y * N + x]}, 그림 ${lf ? '왼쪽' : '오른쪽'}` }); }
  return r;
};
if (location.hash === '#test') window.backroom = { net, talk, get crowd() { return crowd; }, set crowd(v) { crowd = v; }, arrows, breakWall, fell, scareNear, breakRack, hurtRack, ignite, hurtFu, reveal, houseTick, clearLine, explode, hurtCar, blk, wetAt, get stage() { return stage; }, get g() { return G; }, get mode() { return mode; }, set mode(m) { mode = m; }, grid, get N() { return N; }, flow, step: update, draw, start, spawn, swarm, lamps, buf: () => out, size: () => [W, H], win, newGame, solid, save, keys };
net.wire(); window.claude?.hot?.snapshot?.(save);
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data);
