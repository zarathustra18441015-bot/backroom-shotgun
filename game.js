'use strict';
// 엔진과 레벨 1(백룸), 레벨 2(지하 주차장). 레벨 3(수중 공포증)은 house.js, 레벨 4(낙원)는 woods.js, 레벨 5(안전한 마트)는 mart.js, 레벨 6(지하실)은 cellar.js, 레벨 7(생명체의 내부)은 gut.js, 화염방사기는 fire.js, 함께하기는 net.js와 talk.js에 있다.
/* ===== 조절하기 쉬운 값 ===== */
const MAG = 7;                 // 탄창
const PELLETS = 20;             // 한 발에 나가는 산탄 수
const PELLET_DMG = 5.85;         // 산탄 한 알의 최대 피해
const WALL_HP = 100, WALL_PELLET = 1.305; // 벽 내구도 / 산탄 한 알이 벽에 주는 피해 (코앞에서 약 5발)
// AK-47: 한 발이 샷건 초근접 피해(산탄 전부 명중)의 0.7배. 연사되고, 60발을 다 쓰면 버린다. spread는 표적까지의 거리에 따른 탄퍼짐(라디안)
const AK = { mag: 60, cool: .1, dmg: PELLETS * PELLET_DMG * .7, wall: PELLETS * WALL_PELLET * .7, drop: .05, wormDrop: .01, spread: d => .008 + .0085 * d };
const falloff = d => clamp(1.06 - d * .062, .16, 1); // 멀수록 약해짐
// 산탄의 퍼짐(라디안): core발은 가운데로 모이고 나머지는 넓게 흩어진다. 위아래는 flat배로 눌러 옆으로 넓게
const SPREAD = { core: 9, tight: .048, wide: .2, flat: .5 };
const PLAYER = { speed: 4.6, r: .3, melee: 36, reach: 1.9, turn: 2.8, jump: 3.35, crouch: .5 }; // turn: A·D 회전 속도, jump: 뛰는 힘, crouch: 앉았을 때 속도 배율
const EYE = 1.04, DUCK = .5; // 눈높이 / 앉으면 낮아지는 높이
const TYPES = [
  { name: '망령', intro: '망령이다. 느리지만 튼튼하다.', hp: 100, r: .38, h: 1.75, sp: 1.95, dmg: 14, range: 1.35, wind: .45, rec: .75, heal: 10, drop: .9, n: 3, ppu: 42, pre: 'st', dead: 4 },
  { name: '스파이더', intro: '스파이더다. 작고 빠르다.', hp: 32, r: .34, h: .75, sp: 5.3, dmg: 7, range: 1.15, wind: .2, rec: .6, heal: 6, drop: .75, n: 2, ppu: 46, pre: 'la', dead: 3 },
  { name: '페이스 리스', intro: '페이스 리스다. 목소리가 들리면 가까이 왔다는 뜻이다. 기둥을 끼고 돌자.', hp: 85, r: .5, h: 1.62, sp: 3.1, dmg: 10, range: 1.1, wind: .1, rec: .8, heal: 10, drop: .9, n: 3, ppu: 45, pre: 'fa', dead: 4 },
  { name: '벌레', intro: '벌레 떼다. 물 위와 벽, 천장을 타고 오다가 떨어져 달려든다.', hp: 13, r: .24, h: .3, sp: 1.6, dmg: 4, range: 1.7, wind: 0, rec: 1.7, heal: 2, drop: .22, n: 1, ppu: 40, pre: '', dead: 1 },
  { name: '속이는 자', intro: '속이는 자다. 가구인 척하고 있었다.', hp: 130, r: .36, h: 1.7, sp: 3.5, dmg: 17, range: 1.35, wind: .3, rec: .6, heal: 14, drop: 1, n: 4, ppu: 43, pre: 'sh', dead: 4 },
  { name: '허수아비', intro: '허수아비다. 밤에만 움직이고, 눈에 띄면 달려온다.', hp: 200, r: .34, h: 3.2, sp: 5.2, dmg: 24, range: 1.7, wind: .38, rec: 1.1, heal: 20, drop: 1, n: 5, ppu: 35, pre: 'sc', dead: 4 },
  { name: '팅커벨', intro: '팅커벨이다. 높이 날다가 눈앞으로 내려온다.', hp: 18, r: .56, h: 1.1, sp: 3.3, dmg: 8, range: .8, wind: 0, rec: 1, heal: 5, drop: .6, n: 2, ppu: 62, pre: 'tk', dead: 3 }
];
const flying = e => e.k === 3 || e.k === 6; // 벌레와 팅커벨은 높이(z)를 가진다
// 페이스 리스의 중첩 가속: every초 동안 곧게 가면 한 겹씩 쌓이고, 겹마다 속도 +add, 들이받는 피해 +hit. 방향을 꺾거나 총에 맞거나 부딪히면 사라진다
const RUSH = { every: .32, add: .8, max: 8, hit: 2 };
// 페이스 리스의 말: reach칸 안으로 쫓아오면 말하기 시작하고 가까울수록 자주 말한다. 말한 뒤 warn초가 지나기 전에는 공격하지 못한다
const TALK = { reach: 15, warn: .75, far: ['help', 'hello', 'hollow', 'helpme'], mid: ['please', 'hollow', 'wait', 'helpme'], near: ['run', 'please', 'run', 'help'] };
const CARS = { chance: .06, hp: 160, radius: 5.5, enemy: 190, me: 72 }; // 자동차: 칸마다 있을 확률, 체력, 폭발 반경, 적/나에게 주는 최대 피해
let stage = 1; // 1: 백룸, 2: 지하 주차장, 3: 수중 공포증(집 안), 4: 수중 공포증(집 밖), 5: 레벨 4 낙원, 6: 레벨 5 안전한 마트, 7: 레벨 6 지하실, 8: 레벨 7 생명체의 내부
const withFu = () => stage === 3 || stage === 6 || stage === 7 || stage === 8; // 쏘고 부딪힐 수 있는 기물이 있는 레벨

/* ===== 수학 ===== */
const { min, max, abs, sin, cos, sqrt, floor, ceil, atan2, PI } = Math, TAU = PI * 2;
const hypot = (a, b, c = 0) => sqrt(a * a + b * b + c * c); // 어느 브라우저에서나 같은 값이 나와야 같은 맵이 만들어진다
let random = Math.random; // 함께할 때는 맵을 만드는 동안 씨앗이 있는 난수로 바꿔 끼운다
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const wrap = a => { while (a > PI) a -= TAU; while (a < -PI) a += TAU; return a; };
const rr = (a, b) => a + random() * (b - a);
const seeded = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const hash = (x, y, z = 0) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ h >>> 13, 1103515245); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const vnoise = (x, y, s, per = 1e9) => { // 부드러운 잡음 (per 칸마다 반복)
  x /= s; y /= s; const X = floor(x), Y = floor(y), fx = x - X, fy = y - Y, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), p = per / s, m = (a, b) => hash(((a % p) + p) % p | 0, ((b % p) + p) % p | 0, s);
  return lerp(lerp(m(X, Y), m(X + 1, Y), u), lerp(m(X, Y + 1), m(X + 1, Y + 1), u), v);
};
function noiseRow(dst, o, x0, n, y, s, per = 1e9) { // dst[o + i] = vnoise(x0 + i, y, s, per)
  const p = per / s, w = v => ((v % p) + p) % p | 0, Y = floor(y / s), fy = y / s - Y, v = fy * fy * (3 - 2 * fy), ya = w(Y), yb = w(Y + 1); let X = NaN, a = 0, b = 0;
  for (let i = 0; i < n; i++) { const x = (x0 + i) / s, q = floor(x); if (q !== X) { const n1 = w(q + 1), l = hash(n1, ya, s); if (q === X + 1) a = b; else { const n0 = w(q), k = hash(n0, ya, s); a = k + (hash(n0, yb, s) - k) * v; } b = l + (hash(n1, yb, s) - l) * v; X = q; } const f = x - q; dst[o + i] = a + (b - a) * f * f * (3 - 2 * f); }
}
const cellNoise = (() => { const keep = new Map(); return (a, b, s) => { // 바닥 한 칸(32×32)의 잡음. 겹치는 웅덩이가 다시 쓰도록 조금 간직한다
  const k = (b * 512 + a) * 32 + s; let d = keep.get(k); if (d) return d; if (keep.size > 260) keep.clear(); d = new Float32Array(1024); for (let j = 0; j < 32; j++) noiseRow(d, j * 32, a * 32 + .5, 32, b * 32 + j + .5, s); keep.set(k, d); return d; }; })();
const BAY = Float32Array.from([0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], v => (v + .5) / 16);
const CALM = matchMedia('(prefers-reduced-motion:reduce)').matches;

/* ===== 팔레트: 256색 + 밝기 32단계 ===== */
const base = {}, PAL0 = new Float32Array(768), full = new Uint8Array(256);
{ let k = 1; for (const [n, c, a, b, d, f] of RAMPS) { base[n] = [k, c]; for (let i = 0; i < c; i++, k++) { const t = i / (c - 1), [p, q, u] = t < .5 ? [a, b, t * 2] : [b, d, t * 2 - 1]; for (let j = 0; j < 3; j++) PAL0[k * 3 + j] = p[j] + (q[j] - p[j]) * u; full[k] = f; } } }
const PALS = {}; // 레벨마다 바꿔 쓰는 색 (house.js에서 채움)
const LV = 32, cmap = new Uint32Array((LV + 1) * 256);
let tintKey = '';
function buildCmap(r, g, b, a) {
  const key = stage + ',' + r + ',' + g + ',' + b + ',' + (a = Math.round(a * 14) / 14); if (key === tintKey) return; tintKey = key; const pal = PALS[stage] || PAL0;
  for (let l = 0; l <= LV; l++) for (let i = 1; i < 256; i++) {
    const f = full[i] ? 1 : l / LV, w = 1 - f;
    let R, G, B; // 1층은 누렇게, 주차장은 푸르스름하게 어두워진다
    if (stage === 8) { R = pal[i * 3] * f * (.9 + .1 * f) + 11 * w; G = pal[i * 3 + 1] * f * (.82 + .18 * f) + 2 * w; B = pal[i * 3 + 2] * f * (.86 + .14 * f) + 5 * w; }
    else if (stage === 7) { R = pal[i * 3] * f + 5 * w; G = pal[i * 3 + 1] * f * (.95 + .05 * f) + 6 * w; B = pal[i * 3 + 2] * f * (.86 + .14 * f) + 4 * w; }
    else if (stage === 1) { R = pal[i * 3] * f + 8 * w; G = pal[i * 3 + 1] * f * (.94 + .06 * f) + 6 * w; B = pal[i * 3 + 2] * f * (.78 + .22 * f) + 3 * w; }
    else if (stage === 3) { R = pal[i * 3] * f * (.74 + .26 * f) + 3 * w; G = pal[i * 3 + 1] * f + 8 * w; B = pal[i * 3 + 2] * f * (.93 + .07 * f) + 8 * w; }
    else { R = pal[i * 3] * f * (.8 + .2 * f) + 3 * w; G = pal[i * 3 + 1] * f * (.93 + .07 * f) + 5 * w; B = pal[i * 3 + 2] * f + 7 * w; }
    R += (r - R) * a; G += (g - G) * a; B += (b - B) * a;
    cmap[l * 256 + i] = 0xff000000 | B << 16 | G << 8 | R;
  }
}
const shade = (n, t, x = 0, y = 0) => { const [b, c] = base[n]; return b + clamp(Math.round(clamp(t) * (c - 1) + (BAY[(x & 3) + (y & 3) * 4] - .5) * .9), 0, c - 1); };

/* ===== 스프라이트 풀기 ===== */
const SPR = {};
{
  const z = atob(SPR_DATA), out = new Uint8Array(SPR_META.reduce((s, m) => s + m[1] * m[2], 0)); let o = 0, i = 0;
  while (i < z.length) { const c = z.charCodeAt(i++); if (c < 128) for (let k = 0; k <= c; k++) out[o++] = z.charCodeAt(i++); else { let n = c - 128 + 3, b = z.charCodeAt(i) | z.charCodeAt(i + 1) << 8; i += 2; while (n--) { out[o] = out[o - b]; o++; } } }
  o = 0; for (const [n, w, h] of SPR_META) { SPR[n] = { w, h, d: out.subarray(o, o += w * h) }; }
}

/* ===== 텍스처 (벽은 폭 32 × 높이 64, 세로 우선) ===== */
const TW = 32, TH = 64, texs = [], holed = [];
const addTex = (d, h = false) => (texs.push(d), holed.push(h), texs.length - 1);
const makeTex = f => { const d = new Uint8Array(TW * TH); for (let u = 0; u < TW; u++) for (let v = 0; v < TH; v++) d[u * TH + v] = f(u, v); return d; };
const FONT = { A: '010101111101101', B: '110101110101110', C: '011100100100011', P: '110101110100100', E: '111100110100111', X: '101101010101101', I: '111010010010111', T: '111010010010010', 0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001', 5: '111100111001111', 6: '111100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001111', '+': '000010111010000' };
const glyph = (s, x, y) => { const c = floor(x / 4), g = FONT[s[c]]; return x >= 0 && y >= 0 && y < 5 && x % 4 < 3 && !!g && g[y * 3 + x % 4] === '1'; };
const paper = (u, v, sd = 0) => {
  let t = .71 + (hash(u, v, sd) - .5) * .06 + (vnoise(u, v, 8, 32) - .5) * .09;
  const c = abs(u % 8 - 3.5); if ((v + floor(c)) % 8 < 1) t -= .17; else if ((v + floor(c)) % 8 < 2) t += .05;
  if (u % 16 === 0) t -= .1;
  if (v < 2) return shade('wall', .38, u, v); if (v === 2) t -= .22;
  if (v >= 58) return shade('wall', v === 58 ? .9 : v === 63 ? .22 : .56 - (v - 58) * .02 + (hash(u, v) - .5) * .05, u, v);
  return shade('wall', t - max(0, v - 44) * .008, u, v);
};
const blot = (u, v, cx, cy, rx, ry, s) => hypot((u - cx) / rx, (v - cy) / ry) + (vnoise(u, v, 5) - .5) * .7 + s;
const T = {};
T.paper = [0, 1, 2].map(s => addTex(makeTex((u, v) => paper(u, v, s))));
T.damp = [[16, 6, 12, 20], [15, 52, 13, 17]].map(([a, b, c, e], s) => addTex(makeTex((u, v) => { const k = blot(u, v, a, b, c, e, 0), p = paper(u, v, 3 + s); if (v >= 58 || v < 2) return p; return k < .75 ? shade('floor', .4 + k * .22 + (hash(u, v) - .5) * .06, u, v) : k < .9 ? shade('floor', .36, u, v) : p; })));
T.peel = addTex(makeTex((u, v) => { const k = blot(u, v, 17, 22, 9, 17, 0); if (v >= 58) return paper(u, v); return k < .72 ? shade('grey', .56 + (hash(u, v) - .5) * .12 - (k < .3 ? .06 : 0), u, v) : k < .86 ? shade('wall', u < 17 ? .98 : .3, u, v) : paper(u, v, 6); }));
T.outlet = addTex(makeTex((u, v) => u > 11 && u < 20 && v > 45 && v < 55 ? (u === 12 || v === 46 ? shade('grey', .95) : u === 19 || v === 54 ? shade('grey', .5) : (u === 14 || u === 17) && (v === 48 || v === 49 || v === 51 || v === 52) ? shade('grey', .08) : shade('grey', .84)) : paper(u, v, 7)));
T.vent = addTex(makeTex((u, v) => u > 6 && u < 25 && v > 5 && v < 17 ? (u === 7 || u === 24 || v === 6 || v === 16 ? shade('grey', .74) : v % 3 === 0 ? shade('grey', .6) : shade('grey', .06)) : v > 16 && v < 30 && u > 9 && u < 22 && hash(u, 1) > v / 32 ? shade('floor', .42, u, v) : paper(u, v, 8)));
const arrow = (s, back = (u, v) => paper(u, v, 9)) => addTex(makeTex((u, v) => {
  const x = s > 0 ? u : 31 - u, y = v - 27 + round(sin(x * .5));
  const on = x > 4 && x < 26 && abs(y) < 2 || x >= 17 && x < 28 && abs(abs(y) - (27 - x)) < 2 || x > 6 && x < 24 && hash(x, 9) > .72 && y > 0 && y < 4 + hash(x, 4) * 12;
  return on && hash(u, v) > .06 ? shade('red', .34 + hash(u, v, 2) * .12) : back(u, v);
}));
const round = Math.round;
T.arrowR = arrow(1); T.arrowL = arrow(-1);
T.conc = [0, 1].map(s => addTex(makeTex((u, v) => {
  let t = .47 + (hash(u, v, s) - .5) * .1 + (vnoise(u, v, 8, 32) - .5) * .2; if (v % 21 === 0) t -= .17; if (v % 21 === 1) t += .07;
  if (s && (v % 21 === 10) && (u === 8 || u === 24)) t = .1; if (v > 50) t -= (v - 50) * .012; return shade('grey', t, u, v);
})));
T.door = addTex(makeTex((u, v) => {
  if (v >= 2 && v < 13) { if (u < 3 || u > 28 || v === 2 || v === 12) return shade('grey', .2); const g = glyph('EXIT', u - 8, v - 5); return shade('green', g ? 1 : .36, u, v); }
  if (v < 15 || u < 2 || u > 29) return shade('steel', .32 + (hash(u, v) - .5) * .06, u, v);
  if (v === 15 || u === 2 || u === 29) return shade('steel', .1);
  if (v > 38 && v < 43 && u > 5 && u < 27) return shade('steel', v === 39 ? .98 : v === 42 ? .3 : .75);
  if (u > 9 && u < 22 && v > 19 && v < 32) return u === 10 || v === 20 ? shade('steel', .16) : shade('glow', .55 + (31 - v) * .03 + (u + v) % 7 * .02, u, v);
  return shade('red', .5 + (hash(u, v) - .5) * .07 - (u === 3 ? -.15 : 0) - (v > 56 ? .12 : 0), u, v);
}));
T.stud = addTex(makeTex((u, v) => { const s = u % 16; return s > 5 && s < 10 ? shade('wood', .5 - (s - 6) * .08 + (hash(u >> 1, v >> 3) - .5) * .12, u, v) : u < 2 || u > 29 ? shade('grey', .66, u, v) : shade('floor', .13 + vnoise(u, v, 4) * .14, u, v); }));
T.jag = [0, 1, 2].map(s => addTex(makeTex((u, v) => {
  const n = vnoise(u + s * 40, v, 6) * 6 + vnoise(u, v + s * 50, 3) * 2.5, e = min(u - n * .75, 31 - u - n * .75, v * 1.15 - n * 1.2, (63 - v) - n * .42 - 1.2);
  return e > .5 ? 0 : e > -1.3 ? shade('grey', .74 + (hash(u, v) - .5) * .2, u, v) : paper(u, v, s);
}), true));
// 지하 주차장: 블록 벽, 기둥, 바닥, 천장
const block = (u, v, sd = 0) => {
  const row = v >> 3, x = (u + (row & 1) * 8) & 15, seam = v % 8 === 0 || x === 0, n = (hash(u, v, sd) - .5) * .07 + (vnoise(u, v, 8, 32) - .5) * .14, low = v > 37;
  if (v === 37 || v === 38) return shade('grey', .8 + n, u, v);
  return shade(low ? 'blue' : 'grey', (low ? .4 : .58) + n - (seam ? .2 : v % 8 === 1 ? -.07 : 0) - max(0, v - 52) * .014, u, v);
};
const pillar = (u, v, sd, tag) => {
  const n = (hash(u, v, sd) - .5) * .1 + (vnoise(u + sd * 9, v, 7) - .5) * .22;
  if (v > 42 && v < 62) return ((u + v) >> 3) & 1 ? shade('wall', .7 + n - (v - 42) * .01, u, v) : shade('steel', .1 + n * .5, u, v);
  if (tag && u > 5 && u < 26 && v > 13 && v < 28) return glyph(tag, (u - 9) >> 1, (v - 16) >> 1) ? shade('grey', .95) : shade('red', .42 + n * .5, u, v);
  return shade('grey', .5 + n - (hash(u >> 1, 7, sd) > .86 && v < 40 * hash(u >> 1, 8, sd) ? .16 : 0) - (u === 0 || u === 31 ? .1 : 0), u, v);
};
T.block = [0, 1, 2].map(s => addTex(makeTex((u, v) => s < 2 ? block(u, v, s) : (k => k < .7 && v < 58 ? shade('steel', .24 + k * .2 + hash(u, v) * .05, u, v) : block(u, v, 4))(blot(u, v, 15, 14, 9, 26, 0)))));
T.pillar = ['', '', 'A3', 'B7', 'C5', 'P2'].map((t, s) => addTex(makeTex((u, v) => pillar(u, v, s, t))));
T.arrowBR = arrow(1, (u, v) => block(u, v, 5)); T.arrowBL = arrow(-1, (u, v) => block(u, v, 5));
T.arrowPR = arrow(1, (u, v) => pillar(u, v, 6, '')); T.arrowPL = arrow(-1, (u, v) => pillar(u, v, 6, ''));
T.stud2 = addTex(makeTex((u, v) => { const x = (u + ((v >> 3) & 1) * 8) & 15; return v % 8 === 0 || x < 2 ? shade('grey', .5 + (hash(u, v) - .5) * .1, u, v) : x === 8 && u % 16 > 4 ? shade('wood', .4, u, v) : shade('steel', .08 + vnoise(u, v, 4) * .12, u, v); }));
T.jag2 = [0, 1, 2].map(s => addTex(makeTex((u, v) => {
  const row = v >> 3, n = hash(row, s, 1) * 6 + vnoise(u, v + s * 50, 3) * 1.6, m = hash(row, s, 2) * 6 + vnoise(u + 9, v, 3) * 1.6, e = min(u - n, 31 - u - m, v - 2 - hash(u >> 3, s) * 7, 63 - v - hash(u >> 2, s, 3) * 5);
  return e > .5 ? 0 : e > -1.3 ? shade('grey', .66 + (hash(u, v) - .5) * .2, u, v) : block(u, v, s);
}), true));
const slab = new Uint8Array(4096), ceil2 = new Uint8Array(1024), pipeT = new Uint8Array(1024), lampOn2 = new Uint8Array(1024), lampOff2 = new Uint8Array(1024), rubble2 = new Uint8Array(1024);
for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) slab[y * 64 + x] = shade('grey', x === 0 || y === 0 ? .2 : .36 + (hash(x, y, 1) - .5) * .1 + (vnoise(x, y, 16, 64) - .5) * .16, x, y);
for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
  const i = y * 32 + x, n = (hash(x, y, 3) - .5) * .07 + (vnoise(x, y, 8, 32) - .5) * .12; ceil2[i] = shade('grey', .36 + n - (y === 0 ? .14 : y === 1 ? -.06 : 0), x, y);
  const p = y - 9, q = y - 21; pipeT[i] = p >= 0 && p < 6 ? shade('red', x < 3 ? .3 : [.35, .62, .8, .6, .4, .22][p], x, y) : q >= 0 && q < 3 ? shade('steel', [.5, .8, .3][q], x, y) : p === 6 || p === 7 || q === 3 ? shade('grey', .12) : ceil2[i];
  const box = y > 10 && y < 21, tube = y > 13 && y < 18; lampOn2[i] = tube ? shade('glow', y === 14 || y === 17 ? .8 : 1) : box ? shade('grey', .72) : ceil2[i]; lampOff2[i] = tube ? shade('grey', .3) : box ? shade('steel', .4) : ceil2[i];
  const h = hash(x >> 2, y >> 1, 9); rubble2[i] = h > .55 ? shade('grey', .3 + h * .5 + n, x, y) : shade('grey', .2 + n, x, y);
}
const carpet = new Uint8Array(4096), ceilT = new Uint8Array(1024), lampOn = new Uint8Array(1024), lampOff = new Uint8Array(1024), rubble = new Uint8Array(1024);
for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) carpet[y * 64 + x] = shade('floor', .5 + (hash(x, y) - .5) * .24 + (vnoise(x, y, 16, 64) - .5) * .22 + ((x + y) % 4 === 0 ? -.05 : 0), x, y);
for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
  const i = y * 32 + x, e = x % 16 === 0 || y % 16 === 0;
  ceilT[i] = e ? shade('wall', .5) : shade('wall', .77 + (hash(x, y) > .87 ? -.17 : 0) + (hash(x, y, 2) - .5) * .05, x, y);
  const fr = y < 5 || y > 26, rim = y === 5 || y === 26, tube = abs(y - 11) < 2 || abs(y - 20) < 2;
  lampOn[i] = fr ? ceilT[i] : rim ? shade('grey', .7) : shade('glow', tube ? 1 : .84, x, y);
  lampOff[i] = fr ? ceilT[i] : rim ? shade('grey', .5) : shade('grey', tube ? .42 : .24 + hash(x, y) * .05, x, y);
  const h = hash(x >> 1, y >> 1, 5); rubble[i] = h > .62 ? shade('grey', .45 + hash(x >> 1, y >> 1, 6) * .4, x, y) : h > .5 ? shade('wall', .7, x, y) : h > .42 ? shade('wood', .4, x, y) : shade('floor', .28 + hash(x, y) * .15, x, y);
}

/* ===== 지도 ===== */
let NODES = 14, N = 71, HC = 2; const STEP = 5, NMAX = 241; // 칸 0:빈칸 1:벽 2:부서지지 않는 벽 3:출구 4:뚫린 벽이나 문틀(통과) 5:잠긴 문 6:나무(칸 안의 둥근 줄기) 7:높이가 있는 선반(mart.js의 hgt)
const NN = NMAX * NMAX, grid = new Uint8Array(NN), face = new Uint16Array(NN * 4), wallHp = new Float32Array(NN), seen = new Uint8Array(NN), trail = new Uint8Array(NN), lampAt = new Int16Array(NN), flow = new Int16Array(NN);
let crowd = 1; // 함께하는 사람 수. 많을수록 맵이 넓어지고 적이 늘어난다
const CROWD = { mob: .17, nodes: [0, 1, 2, 3, 4, 5], mart: [9, 10, 10, 11, 11, 12], cellar: [27, 28, 30, 31, 33, 34] }; // 한 사람마다 늘어나는 적의 비율 / 인원수별 맵 크기(마트는 매장 줄 수, 지하실은 미로 세로 칸)
const mob = n => round(n * (1 + CROWD.mob * (crowd - 1)));
const DX = [1, -1, 0, 0], DY = [0, 0, 1, -1]; // 진행 방향 k로 들어가면 면 k에 닿는다
let floorT = [], dmg = new Map(), lamps = [], G = null;
const solid = (x, y) => { if (stage === 8) return gutSolid(x, y); const g = grid[(y | 0) * N + (x | 0)]; return g > 0 && g !== 4 && (g !== 6 || inTrunk((y | 0) * N + (x | 0), x, y)); };
const blk = new Uint8Array(NN), hint = new Uint8Array(NN); // hint: 화살표가 그려진 벽. 절대 부서지지 않는다
const tellHint = () => { if (!G.told.hint) { G.told.hint = 1; say(stage === 5 ? '화살표가 그려진 나무는 쓰러지지 않는다.' : '화살표가 그려진 벽은 부서지지 않는다.'); } };
let ceilC = [], wetT = []; // 자동차가 막은 칸 / 칸별 천장 무늬 / 물웅덩이
const wetAt = (x, y) => { const w = wetT[(y | 0) * N + (x | 0)]; return w ? w[((y * 32 & 31) << 5) + (x * 32 & 31)] : 0; };
const LOOK = {
  1: { amb: .155, att: .0074, near: .09, reach: .3, pow: .84, floor: carpet, ceil: ceilT, on: lampOn, off: lampOff, jag: T.jag, stud: T.stud, rubble, rim: ['wall', .97], deb: ['grey', 'wall', 'wood'], map: [214, 186, 92] },
  2: { amb: .062, att: .0098, near: .17, reach: .13, pow: .72, floor: slab, ceil: ceil2, on: lampOn2, off: lampOff2, jag: T.jag2, stud: T.stud2, rubble: rubble2, rim: ['grey', .92], deb: ['grey', 'steel', 'blue'], map: [126, 150, 186] }
};
const LS = 6, LR = 6, LB = LR * 2 * LS, LMS = new Float32Array(NN * LS * LS), LMD = new Float32Array(NN * LS * LS); let LN = N * LS, lmS = LMS.subarray(0, LN * LN), lm = LMD.subarray(0, LN * LN);
const setSize = st => { const q = clamp(crowd, 1, 6) - 1; NODES = (st === 6 ? CROWD.mart[q] * 4 : st === 5 ? 17 : st === 7 ? 16 : st >= 3 ? 20 : 14) + (st === 4 || st >= 6 ? 0 : CROWD.nodes[q]); N = st === 8 ? CROWD.gut[q] * 10 + 3 : st === 7 ? CROWD.cellar[q] * 3 + 1 : NODES * STEP + 1; HC = st === 7 ? 1.84 : 2; // 레벨 5는 레벨 3의 세 배 넓이, 레벨 6은 천장이 낮다
  LN = N * LS; lmS = LMS.subarray(0, LN * LN); lm = LMD.subarray(0, LN * LN); };

const eZ = e => flying(e) ? e.z : min(TYPES[e.k].h * .85, 2.7), sees = e => clearLine(G.x, G.y, e.x, e.y, eyeZ(), eZ(e)); // 적과 내가 서로 보이는가
const aloft = e => stage === 6 && G.z > (e.k === 5 ? 1.75 : 1.15); // 선반 위로 올라가 손이 닿지 않는가
function clearLine(x0, y0, x1, y1, z0, z1) { // 두 점 사이가 벽에 막히지 않았는가. z는 레벨 5에서만 쓴다
  if (stage === 6) return martLine(x0, y0, x1, y1, z0, z1);
  let cx = x0 | 0, cy = y0 | 0; const ex = x1 | 0, ey = y1 | 0, dx = x1 - x0, dy = y1 - y0, sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, ax = min(1e9, abs(1 / dx)), ay = min(1e9, abs(1 / dy));
  let tx = (sx > 0 ? cx + 1 - x0 : x0 - cx) * ax, ty = (sy > 0 ? cy + 1 - y0 : y0 - cy) * ay;
  for (let n = 0; n < 90; n++) { if (cx === ex && cy === ey) return true; if (tx < ty) { tx += ax; cx += sx; } else { ty += ay; cy += sy; } const g = grid[cy * N + cx]; if (stage === 8 && tall8[cy * N + cx]) return false; if (g > 0 && g !== 4 && (g !== 6 || trunkCross(cy * N + cx, x0, y0, x1, y1))) return false; }
  return false;
}
function lightLamp(l) {
  const a = l.map || (l.map = new Float32Array(LB * LB));
  for (let j = 0; j < LB; j++) for (let i = 0; i < LB; i++) {
    const x = (l.ox + i + .5) / LS, y = (l.oy + j + .5) / LS, dx = x - l.x, dy = y - l.y, d2 = dx * dx + dy * dy; let v = 0;
    if (d2 < LR * LR && x > 0 && y > 0 && x < N && y < N && !solid(x, y) && clearLine(l.x, l.y, x, y)) { const q = 1 - d2 / (LR * LR); v = (l.p || LOOK[stage].pow) / (1 + .13 * d2) * q * (2 - q); }
    a[j * LB + i] = v;
  }
}
function addLamp(dst, l, k) { for (let j = 0; j < LB; j++) { const y = l.oy + j; if (y < 0 || y >= LN) continue; for (let i = 0, o = y * LN + l.ox, s = j * LB; i < LB; i++) { const x = l.ox + i; if (x >= 0 && x < LN) dst[o + i] += l.map[s + i] * k; } } }

function bfs(dst, sx, sy, lim = 9999) {
  dst.fill(-1); const q = [sy * N + sx]; dst[q[0]] = 0;
  for (let h = 0; h < q.length; h++) { const c = q[h], d = dst[c] + 1; if (d > lim) break; for (let k = 0; k < 4; k++) { const n = c + DX[k] + DY[k] * N; if (n >= 0 && n < N * N && dst[n] < 0 && (grid[n] === 0 || grid[n] === 4) && !blk[n]) { dst[n] = d; q.push(n); } } }
}

const none = () => new Array(N * N).fill(null);
function generate(seed) {
  setSize(stage); grid.fill(0); seen.fill(0); trail.fill(0); lampAt.fill(0); blk.fill(0); hint.fill(0); wallHp.fill(WALL_HP); floorT = none(); ceilC = none(); wetT = none(); dmg = new Map(); lamps = []; texs.length = holed.length = BASE_TEX;
  return stage === 8 ? gut(seed) : stage === 7 ? cellar(seed) : stage === 6 ? mart(seed) : stage === 5 ? woods(seed) : stage === 4 ? sea(seed) : stage === 3 ? house(seed) : stage === 2 ? garage(seed) : rooms(seed);
}
function pickExit(sx, sy, R) { // 가장 먼 외벽 구역에 출구
  bfs(flow, sx | 0, sy | 0);
  let best = -1, ex = null;
  for (let k = 0; k < NODES; k++) for (const [i, j, d] of [[0, k, 1], [NODES - 1, k, 0], [k, 0, 3], [k, NODES - 1, 2]]) {
    const cx = d === 1 ? 1 : d === 0 ? N - 2 : i * STEP + 2, cy = d === 3 ? 1 : d === 2 ? N - 2 : j * STEP + 2, f = flow[cy * N + cx] + R() * 6;
    if (flow[cy * N + cx] > 0 && f > best) { best = f; ex = { cx, cy, dx: cx + DX[d], dy: cy + DY[d] }; }
  }
  grid[ex.dy * N + ex.dx] = 3; return ex;
}
function markWay(sx, sy, ex, R) { // 출구 방향 화살표 낙서
  bfs(flow, ex.cx, ex.cy); const far = flow.slice(); let x = sx | 0, y = sy | 0, since = -4;
  while (far[y * N + x] > 0) {
    let k = 0; for (let q = 0; q < 4; q++) { const n = far[(y + DY[q]) * N + x + DX[q]]; if (n >= 0 && n < far[y * N + x]) { k = q; if (R() < .6) break; } }
    if (++since > 9) for (const s of R() < .5 ? [0, 1, 2, 3] : [3, 2, 1, 0]) {
      if (DX[s] * DX[k] + DY[s] * DY[k]) continue; let a = x, b = y, n = 0; while (n++ < 4 && !solid(a, b)) { a += DX[s]; b += DY[s]; }
      const g = grid[b * N + a], inner = a > 0 && b > 0 && a < N - 1 && b < N - 1; if (!(g === 1 || g === 2 && inner)) continue; if (stage === 8 && !flat8(a, b, s, k)) continue;
      { const w = (b - DY[s]) * N + a - DX[s], q = DX[k] + DY[k] * N; if (!(far[w + q] >= 0 && far[w + q] < far[w])) continue; }
      const right = -DY[s] * DX[k] + DX[s] * DY[k] > 0; face[(b * N + a) * 4 + s] = stage === 8 ? gutMark(right) : stage === 7 ? cellarMark(b * N + a, s, right) : stage === 3 ? wayMark(b * N + a, s, right) : stage === 1 ? (right ? T.arrowR : T.arrowL) : g === 1 ? (right ? T.arrowBR : T.arrowBL) : right ? T.arrowPR : T.arrowPL; hint[b * N + a] = 1; since = -floor(R() * 5); break;
    }
    x += DX[k]; y += DY[k];
  }
}
function hangLamp(cx, cy, kind, R, one, p) {
  const l = { x: cx + (one ? .5 : 1), y: cy + .5, kind, p, v: 1, t: R() * 5, ph: R() * 9 }; l.ox = round(l.x * LS) - LR * LS; l.oy = round(l.y * LS) - LR * LS;
  lamps.push(l); lampAt[cy * N + cx] = lamps.length; if (!one) lampAt[cy * N + cx + 1] = lamps.length;
}
const lightAll = () => { lmS.fill(LOOK[stage].amb); for (const l of lamps) if (l.kind < 2) { lightLamp(l); if (!l.kind) addLamp(lmS, l, 1); } };
function rooms(seed) {
  const R = seeded(seed), ri = n => floor(R() * n), id = (i, j) => j * NODES + i, open = new Set();
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (x % STEP === 0 || y % STEP === 0) grid[y * N + x] = 1;
  const link = (i, j, v, fl) => { // v=0: 오른쪽 칸과, v=1: 아래 칸과 연결
    const key = id(i, j) * 2 + v; if (open.has(key)) return; open.add(key);
    const a = fl ? 1 : 1 + ri(3), n = fl ? 4 : 2;
    for (let k = 0; k < n; k++) grid[v ? (j + 1) * STEP * N + i * STEP + a + k : (j * STEP + a + k) * N + (i + 1) * STEP] = 0;
  };
  const room = (x, y, w, h, pillars) => {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { if (i < x + w - 1) link(i, j, 0, 1); if (j < y + h - 1) link(i, j, 1, 1); if (!pillars && i < x + w - 1 && j < y + h - 1) grid[(j + 1) * STEP * N + (i + 1) * STEP] = 0; }
  };
  room(1, 1, 3, 2, true);
  for (let k = 0; k < 8; k++) { const w = 2 + ri(3), h = 2 + ri(2); room(ri(NODES - w + 1), ri(NODES - h + 1), w, h, R() < .7); }
  const vis = new Set([id(1, 1)]), st = [[1, 1]];
  while (st.length) {
    const [i, j] = st[st.length - 1], c = [];
    for (let k = 0; k < 4; k++) { const a = i + DX[k], b = j + DY[k]; if (a >= 0 && b >= 0 && a < NODES && b < NODES && !vis.has(id(a, b))) c.push([a, b, k]); }
    if (!c.length) { st.pop(); continue; }
    const [a, b, k] = c[ri(c.length)]; vis.add(id(a, b)); st.push([a, b]); link(k === 1 ? a : i, k === 3 ? b : j, k > 1 ? 1 : 0, R() < .3);
  }
  for (let j = 0; j < NODES; j++) for (let i = 0; i < NODES; i++) { if (i < NODES - 1 && R() < .11) link(i, j, 0, 0); if (j < NODES - 1 && R() < .11) link(i, j, 1, 0); if (R() < .1 && !(i < 4 && j < 3)) grid[(j * STEP + (R() < .5 ? 1 : 4)) * N + i * STEP + (R() < .5 ? 1 : 4)] = 1; }
  for (let k = 0; k < N; k++) grid[k] = grid[(N - 1) * N + k] = grid[k * N] = grid[k * N + N - 1] = 2;
  // 시작 위치가 매번 달라지도록 뒤집기
  let sx = 6.6, sy = 7.5, sa = 0; const gx0 = 10.2;
  const fx = R() < .5, fy = R() < .5, sw = R() < .5, g2 = grid.slice();
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let a = fx ? N - 1 - x : x, b = fy ? N - 1 - y : y; if (sw) [a, b] = [b, a]; grid[b * N + a] = g2[y * N + x]; }
  const tf = (x, y) => { let a = fx ? N - x : x, b = fy ? N - y : y; return sw ? [b, a] : [a, b]; };
  const gun = tf(gx0, 7.5); [sx, sy] = tf(sx, sy); sa = atan2(gun[1] - sy, gun[0] - sx);
  const ex = pickExit(sx, sy, R);
  // 벽면 무늬
  for (let c = 0; c < N * N; c++) for (let s = 0; s < 4; s++) {
    const r = R(), g = grid[c];
    face[c * 4 + s] = g === 2 ? T.conc[r < .7 ? 0 : 1] : g === 3 ? T.door : r < .8 ? T.paper[floor(r * 30) % 3] : r < .9 ? T.damp[r < .85 ? 0 : 1] : r < .945 ? T.peel : r < .975 ? T.outlet : T.vent;
  }
  markWay(sx, sy, ex, R);
  // 형광등: 절반은 꺼져 있다
  for (let j = 0; j < NODES; j++) for (let i = 0; i < NODES; i++) {
    let cx = i * STEP + 2, cy = j * STEP + 2; const near = hypot(cx + 1 - sx, cy + .5 - sy) < 5 || hypot(cx + 1 - ex.cx, cy + .5 - ex.cy) < 6, r = R();
    if (grid[cy * N + cx] || grid[cy * N + cx + 1]) continue;
    hangLamp(cx, cy, near || r < .33 ? 0 : r < .49 ? 1 : 2, R);
  }
  lightAll();
  for (let k = 0; k < 40; k++) { const c = ri(N * N); if (!grid[c]) splat(c % N + R(), floor(c / N) + R(), .5 + R() * .7, 'floor', .16, R); }
  return { sx, sy, sa, gun, ex };
}
/* ===== 지하 주차장 ===== */
const bayTile = new Map();
function bayFloor(x, y) { // 주차선이 지나가는 칸의 바닥 (같은 무늬는 한 번만 그린다)
  const i = floor(x / STEP), ty = y % 15, key = (x % 5) + ',' + ty + ',' + (x & 1) + (y & 1) + (i % 5 === 4 ? 'L' : i % 5 === 3 ? 'E' : i % 5 === 0 ? 'S' : '') + (i % 4 === 1 && ty < 5 ? 'A' : '');
  let t = bayTile.get(key); if (t !== undefined) return t;
  const d = new Uint8Array(1024), lane = i % 5 === 4; let any = false;
  for (let b = 0; b < 32; b++) for (let a = 0; a < 32; a++) {
    const u = x % 5 + (a + .5) / 32, v = ty + (b + .5) / 32; let on = false;
    if (v > 5.4 && v < 14.6 && !(lane && u > .56)) on = abs(u - .5) < .06 || abs(u - 3) < .06 || abs(v - 10) < .06 && (!lane || u < .56);
    if (key.endsWith('A') && abs(v - 2.7) < .75) { const q = v - 2.7; on = u > 1.2 && u < 3 && abs(q) < .11 || u >= 2.7 && u < 3.9 && abs(q) < (3.9 - u) * .5; }
    if (on && hash(a, b, 7) > .16 && vnoise(a + x * 7, b + y * 5, 6) > .24) { any = true; d[b * 32 + a] = shade('grey', .74 + (hash(a, b) - .5) * .16, a, b); }
    else d[b * 32 + a] = slab[((y * 32 + b) & 63) * 64 + ((x * 32 + a) & 63)];
  }
  t = any ? d : null; bayTile.set(key, t); return t;
}
const ownFloor = c => { const x = c % N, y = floor(c / N), f = new Uint8Array(1024), o = floorT[c], q = LOOK[stage].floor; if (o) f.set(o); else for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) f[j * 32 + i] = q[((y * 32 + j) & 63) * 64 + ((x * 32 + i) & 63)]; f.own = true; return floorT[c] = f; };
const texels = (x0, y0, x1, y1, fn) => { for (let b = max(1, floor(y0)); b <= min(N - 2, floor(y1)); b++) for (let a = max(1, floor(x0)); a <= min(N - 2, floor(x1)); a++) { const c = b * N + a; if (solid(a, b)) continue; for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) fn(c, j * 32 + i, a + (i + .5) / 32, b + (j + .5) / 32, i, j); } };
function puddle(x, y, r, e, dry, wetC, rimC) { // 물웅덩이 하나. dry: 젖지 않는 칸
  const R0 = r * 1.3; for (let b = max(1, floor(y - R0)); b <= min(N - 2, floor(y + R0)); b++) for (let a = max(1, floor(x - R0)); a <= min(N - 2, floor(x + R0)); a++) {
    const c = b * N + a; if (solid(a, b) || dry && dry(c)) continue; const dx0 = max(0, a - x, x - a - 1) * e, dy0 = max(0, b - y, y - b - 1); if (hypot(dx0, dy0) / r > 1.37) continue; const A = cellNoise(a, b, 13), B = cellNoise(a, b, 5); let f = floorT[c]?.own ? floorT[c] : null, w = wetT[c];
    for (let j = 0, i = 0; j < 32; j++) { const wy = b + (j + .5) / 32 - y; for (let k = 0; k < 32; k++, i++) { const q = hypot((a + (k + .5) / 32 - x) * e, wy) / r + (A[i] - .5) * .85 + (B[i] - .5) * .2; if (q > .84) continue; if (!f) f = ownFloor(c); if (q < .72) { if (!w) w = wetT[c] = new Uint8Array(1024); w[i] = 1; f[i] = wetC(c, k, j); } else f[i] = rimC(c, k, j); } }
  }
}
function garage(seed) {
  const R = seeded(seed ^ 0x9a7a6e), ri = n => floor(R() * n), id = (i, j) => j * NODES + i, tree = new Set();
  const left = R() < .5, si = left ? 0 : NODES - 1, sj = R() < .5 ? 0 : 12, sx = left ? 2.5 : N - 2.5, sy = sj * STEP + 2.6, sa = left ? 0 : PI;
  { const vis = new Set([id(si, sj)]), st = [[si, sj]]; // 모든 구역이 이어지게 하는 길
    while (st.length) {
      const [i, j] = st[st.length - 1], c = []; for (let k = 0; k < 4; k++) { const a = i + DX[k], b = j + DY[k]; if (a >= 0 && b >= 0 && a < NODES && b < NODES && !vis.has(id(a, b))) c.push([a, b, k]); }
      if (!c.length) { st.pop(); continue; } const [a, b, k] = c[ri(c.length)]; vis.add(id(a, b)); st.push([a, b]); tree.add(id(k === 1 ? a : i, k === 3 ? b : j) * 2 + (k > 1 ? 1 : 0));
    } }
  for (let j = 0; j < NODES; j++) for (let i = 0; i < NODES; i++) for (let v = 0; v < 2; v++) {
    if (v ? j === NODES - 1 : i === NODES - 1) continue; const lane = v ? (j + 1) % 3 !== 2 : j % 3 === 0, key = tree.has(id(i, j) * 2 + v), q = R(), gap = 1 + ri(2), home = !v && j === sj && (left ? i < 3 : i > NODES - 5);
    if (home || q > (key ? .2 : lane ? .34 : .68)) continue;
    for (let k = 0; k <= STEP; k++) if (!key || k < gap || k > gap + 2) grid[v ? (j + 1) * STEP * N + i * STEP + k : (j * STEP + k) * N + (i + 1) * STEP] = 1;
  }
  for (let k = 0; k < N; k++) grid[k] = grid[(N - 1) * N + k] = grid[k * N] = grid[k * N + N - 1] = 2;
  for (let c = 0; c < N * N; c++) { const x = c % N, y = floor(c / N); if (!grid[c]) { floorT[c] = bayFloor(x, y); if (y % 10 === 6) ceilC[c] = pipeT; } }
  // 자동차: 빈 주차 칸에 드물게 서 있다
  const cars = [];
  for (let j = 0; j < NODES; j++) for (let i = 0; i < NODES; i++) for (const o of [1.9, 4.1]) {
    if (j % 3 === 0 || i % 5 === 4 || R() > CARS.chance) continue; const x = i * STEP + o + (R() - .5) * .1, y = j * STEP + 2.85 + (R() - .5) * .16, a = (R() < .5 ? 1 : -1) * PI / 2 + (R() - .5) * .16; let ok = x < N - 2 && hypot(x - sx, y - sy) > 7;
    for (let b = y - 1.76; b <= y + 1.76 && ok; b += .352) for (let q = x - .75; q <= x + .75; q += .375) if (q < 1 || q >= N - 1 || solid(q, b)) ok = false;
    if (ok) cars.push({ x, y, a, c: cos(a), s: sin(a), hp: CARS.hp, col: ['red', 'blue', 'grey', 'steel', 'pale'][ri(5)], dead: false, t: 0, fuse: 0, holes: [], hitT: 0 });
  }
  const park = () => { blk.fill(0); for (const k of cars) for (let b = floor(k.y - 2); b <= k.y + 2; b++) for (let a = floor(k.x - 2); a <= k.x + 2; a++) { const [u, v] = toCar(k, a + .5, b + .5); if (abs(u) < 1.95 && abs(v) < .95) blk[b * N + a] = 1; } };
  park();
  // 크기도 자리도 제각각인 기둥. 둘레 한 칸은 비워 길이 막히지 않게 한다
  for (let j = 0; j < NODES; j++) for (let i = 0; i < NODES; i++) for (let m = R() < .3 ? 2 : 1; m--;) for (let tr = 0; tr < 5; tr++) {
    const q = R(), w = q < .5 ? 1 : q < .68 ? 2 : q < .86 ? 1 : 2, h = q < .5 ? 1 : q < .68 ? 1 : 2, x = i * STEP + ri(STEP + 1), y = j * STEP + ri(STEP + 1); let ok = hypot(x + .5 - sx, y + .5 - sy) > 3.2 && !(abs(y + .5 - sy) < 1.8 && abs(x - sx) < 9);
    for (let b = y - 1; b <= y + h && ok; b++) for (let a = x - 1; a <= x + w; a++) if (a < 0 || b < 0 || a >= N || b >= N || grid[b * N + a] || blk[b * N + a]) { ok = false; break; }
    if (!ok) continue; for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) grid[b * N + a] = 2; break;
  }
  let ex = null; for (;;) { try { ex = pickExit(sx, sy, () => .5); } catch { ex = null; } let room = 0, reach = 0; for (let c = 0; c < N * N; c++) if (!grid[c] && !blk[c]) { room++; if (flow[c] >= 0) reach++; } if (ex && reach > room * .97 || !cars.length) break; if (ex) grid[ex.dy * N + ex.dx] = 2; cars.pop(); park(); }
  for (let c = 0; c < N * N; c++) { const g = grid[c], x = c % N, y = floor(c / N), rim = !x || !y || x === N - 1 || y === N - 1, tag = hash(x >> 1, y >> 1, seed | 0); for (let s = 0; s < 4; s++) { const q = R(); face[c * 4 + s] = g === 3 ? T.door : g === 2 ? (rim ? T.conc[q < .6 ? 0 : 1] : T.pillar[tag < .45 ? (tag * 10 | 0) & 1 : 2 + (tag * 97 | 0) % 4]) : T.block[q < .42 ? 0 : q < .84 ? 1 : 2]; } }
  markWay(sx, sy, ex, R);
  for (let j = 0; j < NODES; j++) for (let i = 0; i < NODES; i++) { const cx = i * STEP + 2, cy = j * STEP + 2, q = R(), near = i === si && j === sj || hypot(cx + 1 - ex.cx, cy + .5 - ex.cy) < 5; if (!grid[cy * N + cx] && !grid[cy * N + cx + 1]) hangLamp(cx, cy, near || q < .2 ? 0 : q < .4 ? 1 : 2, R); }
  lightAll();
  // 기름 얼룩, 물웅덩이, 자동차 그림자
  for (let k = 0; k < 34; k++) splat(1 + R() * (N - 2), 1 + R() * (N - 2), .4 + R() * .6, 'stain', .12, R);
  for (let k = 0; k < 64; k++) {
    const x = k ? 2 + R() * (N - 4) : sx + (left ? 5.5 : -5.5), y = k ? 2 + R() * (N - 4) : sy + .4, r = .9 + R() * 1.7, e = .7 + R() * .7;
    puddle(x, y, r, e, null, (c, a, b) => shade('steel', .1 + hash(a, b) * .04, a, b), (c, a, b) => shade('steel', .22 + hash(a, b) * .05, a, b));
  }
  for (const k of cars) texels(k.x - 2, k.y - 2, k.x + 2, k.y + 2, (c, i, wx, wy, a, b) => { const [u, v] = toCar(k, wx, wy), q = max(abs(u) - 1.7, abs(v) - .64); if (q > .16 || q > 0 && BAY[(a & 3) + ((b & 3) << 2)] < q * 6) return; if (!floorT[c]?.own) ownFloor(c); floorT[c][i] = shade('steel', .03); if (wetT[c]) wetT[c][i] = 0; });
  return { sx, sy, sa, gun: null, ex, cars };
}
/* ===== 자동차 ===== */
const toCar = (k, x, y) => { const dx = x - k.x, dy = y - k.y; return [dx * k.c + dy * k.s, -dx * k.s + dy * k.c]; };
function rayCar(k, ox, oy, oz, a, sl) { // 차체와 지붕, 두 상자로 판정
  const [x, y] = toCar(k, ox, oy), ca = cos(a), sa = sin(a), dx = ca * k.c + sa * k.s, dy = -ca * k.s + sa * k.c; let best = 1e9;
  for (const [x0, x1, w, z0, z1] of [[-1.75, 1.75, .69, .1, .73], [-1.05, .45, .56, .7, 1.12]]) {
    let t0 = 0, t1 = 1e9; for (const [o, d, lo, hi] of [[x, dx, x0, x1], [y, dy, -w, w], [oz, sl, z0, z1]]) { if (abs(d) < 1e-9) { if (o < lo || o > hi) t1 = -1; continue; } const p = (lo - o) / d, q = (hi - o) / d; t0 = max(t0, min(p, q)); t1 = min(t1, max(p, q)); }
    if (t0 < t1 && t0 > 0) best = min(best, t0);
  }
  return best;
}
function carPush(o, r) { // 차에 겹치면 밀어낸다
  const list = withFu() ? G.hard : G.cars; if (!list.length || o === G && stage === 6 && G.z > 1) return null; let hit = null;
  for (const k of list) {
    const HX = k.px || k.hx || 1.76, HY = k.px || k.hy || .71;
    if (abs(k.x - o.x) > 3 || abs(k.y - o.y) > 3) continue; const [u, v] = toCar(k, o.x, o.y), cu = clamp(u, -HX, HX), cv2 = clamp(v, -HY, HY); let du = u - cu, dv = v - cv2, d = hypot(du, dv);
    if (d >= r) continue; hit = k; if (d < 1e-4) { if (HX - abs(u) < HY - abs(v)) du = Math.sign(u) || 1; else dv = Math.sign(v) || 1; d = 1; const m = du ? HX - abs(u) + r : HY - abs(v) + r; const p = min(m, .12); slide(o, (du * k.c - dv * k.s) * p, (du * k.s + dv * k.c) * p, r * .9); continue; }
    const p = (r - d) / d; slide(o, (du * k.c - dv * k.s) * p, (du * k.s + dv * k.c) * p, r * .9);
  }
  return hit;
}
function hurtCar(k, d, pts) {
  if (k.dead) return; k.hp -= d; k.hitT = .12; if (pts) for (const p of pts) { if (k.holes.length > 24) k.holes.shift(); k.holes.push(p); }
  if (!G.told.car) { G.told.car = 1; say('자동차가 연기를 내기 시작하면 떨어지자. 터지면 나도 다친다.', 4.5); }
  if (k.hp <= 0 && !k.fuse) k.fuse = .06;
}
function explode(k) {
  if (k.dead) return; net.did('c', G.cars.indexOf(k)); k.dead = true; k.hp = 0; k.t = 0; G.stats.cars++; const { x, y } = k, R = CARS.radius; sfx.boom(x, y); G.shake = max(G.shake, 1.5 / (1 + hypot(x - G.x, y - G.y) * .12)); G.fx.push({ fx: 1, x, y, z: .8, t: 0 });
  const l = { x, y, p: 1.5 }; l.ox = round(x * LS) - LR * LS; l.oy = round(y * LS) - LR * LS; lightLamp(l); G.glow.push({ l, t: 0 });
  for (let n = 0; n < 60; n++) { const a = random() * TAU, v = rr(1, 7); part(x + rr(-.8, .8), y + rr(-.8, .8), rr(.3, 1.1), cos(a) * v, sin(a) * v, rr(1, 6), rr(.4, 1.3), shade('fire', rr(.3, 1)), rr(.05, .16), 7, .3); }
  for (let n = 0; n < 34; n++) { const a = random() * TAU, v = rr(1, 6); part(x + rr(-.6, .6), y + rr(-.6, .6), rr(.4, 1), cos(a) * v, sin(a) * v, rr(2, 6), rr(3, 9), shade(random() < .5 ? 'steel' : k.col, rr(.1, .6)), rr(.04, .15), 9, .35); }
  for (let n = 0; n < 24; n++) part(x + rr(-1, 1), y + rr(-1, 1), rr(.5, 1.6), rr(-1, 1), rr(-1, 1), rr(0, .5), rr(1.2, 3), shade('grey', rr(.06, .25)), rr(.3, .7), -.1, 0, 1);
  splat(x, y, 2.6, 'stain', .05);
  const near = o => { const d = hypot(o.x - x, o.y - y); return d < R && clearLine(x, y, o.x, o.y) ? 1 - d / R : 0; };
  for (const e of G.en) if (e.hp > 0 && (net.apply ? e.own === net.me : net.mine(e))) { const q = near(e); if (q) hurt(e, CARS.enemy * q, 1.3, k); }
  for (const o of G.cars) if (o !== k && !o.dead) { const q = near(o); if (q) { o.hp -= 300 * q; if (o.hp <= 0 && !o.fuse) o.fuse = rr(.15, .4); } } // 연쇄 폭발
  const q = near(G); if (q && !G.dieT) { hurtMe(CARS.me * q, k); G.vx += (G.x - x) * q * 2.4; G.vy += (G.y - y) * q * 2.4; }
  for (let b = floor(y - 3); b <= y + 3; b++) for (let a = floor(x - 3); a <= x + 3; a++) if (a > 0 && b > 0 && a < N && b < N && grid[b * N + a] === 1 && !hint[b * N + a] && hypot(a + .5 - x, b + .5 - y) < 2.7) breakWall(b * N + a);
}
function splat(x, y, r, ramp, t, R = random) {
  for (let b = floor(y - r); b <= floor(y + r); b++) for (let a = floor(x - r); a <= floor(x + r); a++) {
    const c = b * N + a; if (a < 0 || b < 0 || a >= N || b >= N || solid(a, b)) continue;
    const f = floorT[c]?.own ? floorT[c] : ownFloor(c);
    const nz = cellNoise(a, b, 5); for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) { const wx = a + (i + .5) / 32, wy = b + (j + .5) / 32, d = hypot(wx - x, wy - y) / r + (nz[j * 32 + i] - .5) * .9; if (d < .72) f[j * 32 + i] = shade(ramp, t + (hash(i, j) - .5) * .1 + (d > .6 ? .06 : 0), i, j); }
  }
}
let BASE_TEX = 0; // 모든 고정 텍스처를 만든 뒤 boot에서 정한다

/* ===== 벽 파괴 ===== */
function wound(c, s, u, v, k) { // 벽면에 산탄 자국 누적
  const key = c * 4 + s; let w = dmg.get(key);
  if (!w) { const from = texs[face[key]]; w = { f: new Float32Array(TW * TH), ck: new Uint8Array(TW * TH), from }; w.id = addTex(from.slice()); w.door = grid[c] === 5; face[key] = w.id; dmg.set(key, w); }
  const R = 8; for (let a = max(0, u - R); a <= min(TW - 1, u + R); a++) for (let b = max(0, v - R); b <= min(TH - 1, v + R); b++) { const d2 = (a - u) ** 2 + (b - v) ** 2; w.f[a * TH + b] += k * (.27 * Math.exp(-d2 / 4) + .085 * Math.exp(-d2 / 26)); }
  for (let q = 0; q < 4; q++) { const a = min(TW - 1, (u | 0) + (q & 1)), b = min(TH - 1, (v | 0) + (q >> 1)); w.ck[a * TH + b] = 1; } // 알갱이가 박힌 구멍
  if (random() < .16) { let a = u, b = v, h = random() * TAU; for (let n = 0; n < 6 + random() * 12; n++) { h += rr(-.7, .7); a += cos(h); b += sin(h); const p = (a | 0) * TH + (b | 0); if (a >= 0 && b >= 0 && a < TW && b < TH) w.ck[p] = 1; } }
  return w;
}
function repaint(w) {
  const d = texs[w.id], LK = LOOK[stage]; let h = false;
  for (let u = 0; u < TW; u++) for (let v = 0; v < TH; v++) {
    const i = u * TH + v, g = w.f[i] + (hash(u, v, 3) - .5) * .14;
    let c = w.from[i]; if (w.door) { d[i] = g > .5 ? 0 : g > .36 ? shade('wood', .22 + hash(u, v) * .1, u, v) : g > .12 ? shade('wood', .8 - g + (hash(u >> 1, v >> 3) - .5) * .2, u, v) : c; if (!d[i]) h = true; continue; }
    if (g > .13) c = g < .22 ? shade(LK.rim[0], LK.rim[1], u, v) : g < .55 ? (w.ck[i] ? shade('grey', .2) : shade('grey', .82 - (g - .2) * .5 + (hash(u, v, 4) - .5) * .12, u, v)) : g < .98 ? texs[LK.stud][i] : 0;
    else if (w.ck[i]) c = shade('floor', .14);
    if (!c) h = true; d[i] = c;
  }
  holed[w.id] = h;
}
function breakWall(c, silent) {
  if (grid[c] === 7) return breakRack(c, silent);
  if (grid[c] === 6) return fell(c, silent); if (stage === 8) return tearFlesh(c, silent);
  if (!silent) net.did('w', c); const door = grid[c] === 5; grid[c] = 4; const x = c % N, y = floor(c / N), LK = LOOK[stage], j = door ? (stage === 7 ? T.redJag : T.doorJag) : stage === 7 ? cellarJag(c) : LK.jag[floor(hash(x, y) * 3)];
  for (let s = 0; s < 4; s++) { face[c * 4 + s] = j; const n = c + DX[s] + DY[s] * N; if (grid[n] === 1 && !(door && stage === 7)) face[n * 4 + s] = LK.stud; }
  if (!door) floorT[c] = LK.rubble;
  for (const l of lamps) if (l.kind < 2 && hypot(l.x - x - .5, l.y - y - .5) < LR + 1) { if (!l.kind) addLamp(lmS, l, -1); lightLamp(l); if (!l.kind) addLamp(lmS, l, 1); }
  G.broken.push(c); if (silent) return; if (door) { flowCell = -1; return stage === 7 ? burstRed(c, x, y) : burstDoor(x, y); }
  for (let k = 0; k < 90; k++) { const r = random(), col = shade(LK.deb[r < .4 ? 0 : r < .75 ? 1 : 2], rr(.35, .9)); part(x + random(), y + random(), rr(.1, 1.9), rr(-2, 2), rr(-2, 2), rr(-.5, 3), rr(1.5, 5), col, rr(.03, .13), 9, .3); }
  for (let k = 0; k < 26; k++) part(x + random(), y + random(), rr(.1, 1.7), rr(-.7, .7), rr(-.7, .7), rr(0, .4), rr(.6, 1.6), shade('grey', rr(.5, .8)), rr(.2, .4), -.05, 0, 1);
  sfx.crumble(x + .5, y + .5); G.shake = max(G.shake, .5); G.stats.walls++; flowCell = -1;
  if (G.stats.walls === 1) say('벽이 뚫렸다. 지름길을 만들 수 있겠다.');
}

/* ===== 입자 ===== */
const parts = [];
function part(x, y, z, vx, vy, vz, life, c, s, g = 9, b = .3, st = 0) { if (parts.length > 520) parts.splice(0, 40); parts.push({ x, y, z, vx, vy, vz, life, t: life, c, s, g, b, st }); }

/* ===== 소리 (모두 합성) ===== */
const sfx = (() => {
  let bed = null, ac, out, nb, hum, muf, sea, blaze, on = true; const said = {}, cries = []; // said: 풀어 둔 목소리
  const init = () => {
    if (ac) { ac.resume?.(); return; }
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)(); const cp = ac.createDynamicsCompressor(); cp.threshold.value = -14; out = ac.createGain(); out.gain.value = on ? .8 : 0; muf = ac.createBiquadFilter(); muf.type = 'lowpass'; muf.frequency.value = 20000; out.connect(muf); muf.connect(cp); cp.connect(ac.destination);
      nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = random() * 2 - 1;
      for (const k in VOICES) { const z = atob(VOICES[k]), b = new Uint8Array(z.length); for (let i = 0; i < z.length; i++) b[i] = z.charCodeAt(i); ac.decodeAudioData(b.buffer, q => { said[k] = q; }, () => { }); }
      hum = ac.createGain(); hum.gain.value = .02; const bp = ac.createBiquadFilter(); bp.type = 'lowpass'; bp.frequency.value = 620; hum.connect(bp); bp.connect(out);
      for (const [f, g] of [[120, .5], [240.5, .3], [361, .16]]) { const o = ac.createOscillator(), k = ac.createGain(); o.type = 'sawtooth'; o.frequency.value = f; k.gain.value = g; o.connect(k); k.connect(hum); o.start(); }
      // 물결: 천천히 부풀었다 꺼지는 잡음 두 겹
      sea = ac.createGain(); sea.gain.value = 0; sea.connect(out);
      for (const [f, q, sp, dp] of [[340, .7, .13, .55], [900, .9, .31, .3], [190, .6, .07, .8]]) { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain(); s.buffer = nb; s.loop = true; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.value = dp; l.frequency.value = sp; lg.gain.value = dp * .8; l.connect(lg); lg.connect(g.gain); s.connect(b); b.connect(g); g.connect(sea); s.start(0, random()); l.start(); }
      // 화염방사기의 불길
      blaze = ac.createGain(); blaze.gain.value = 0; blaze.connect(out); for (const [ty, f, q, g] of [['bandpass', 310, .7, 1.1], ['lowpass', 150, .8, 1.5], ['highpass', 3400, .5, .1]]) { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), k = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain(); s.buffer = nb; s.loop = true; s.playbackRate.value = .8; b.type = ty; b.frequency.value = f; b.Q.value = q; k.gain.value = g; l.frequency.value = 7 + f / 90; lg.gain.value = g * .3; l.connect(lg); lg.connect(k.gain); s.connect(b); b.connect(k); k.connect(blaze); s.start(0, random()); l.start(); }
      setTimeout(() => { for (let k = 0; k < 3; k++) { const d = cryWave(22050, k), b = ac.createBuffer(1, d.length, 22050); b.getChannelData(0).set(d); cries[k] = b; } }, 300);
    } catch { ac = null; }
  };
  const place = (x, y) => { // 거리와 방향
    if (x === undefined || !G) return [1, 0]; const dx = x - G.x, dy = y - G.y, d = hypot(dx, dy), a = wrap(atan2(dy, dx) - G.a); let g = 1 / (1 + d * d * .035); if (d > 1.5 && !clearLine(G.x, G.y, x, y)) g *= .5; return [g, sin(a) * min(1, d / 2) * .75];
  };
  let skits = null; const legWave = ac => { const sr = ac.sampleRate, n = sr * .19 | 0, b = ac.createBuffer(1, n, sr), d = b.getChannelData(0); for (let q = 0; q < 6; q++) { const o = (q * .021 + random() * .008) * sr | 0, f = rr(2100, 4700), w = TAU * f / sr, v = TAU * f * .3 / sr; let z = 0; for (let i = 0; i + o < n && i < sr * .05; i++) { const t = i / sr, e = Math.exp(-t * 210) * min(1, i / 40); z += ((random() * 2 - 1) - z) * .55; d[i + o] += e * (sin(w * i) * z * 1.5 + z * .34 + (q & 1 ? Math.sign(sin(v * i)) * .07 : 0)); } } return b; };
  const chain = (g, p) => { const a = ac.createGain(), s = ac.createStereoPanner?.(); if (s) { s.pan.value = p; a.connect(s); s.connect(out); } else a.connect(out); a.gain.value = g; return a; };
  const nz = (t, dur, type, f0, f1, q, g, pan = 0, at = .002) => { if (!ac) return; const t0 = ac.currentTime + t, s = ac.createBufferSource(), f = ac.createBiquadFilter(), e = ac.createGain(); s.buffer = nb; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(max(20, f1), t0 + dur); e.gain.setValueAtTime(0, t0); e.gain.linearRampToValueAtTime(g, t0 + at); e.gain.exponentialRampToValueAtTime(.0005, t0 + dur); s.connect(f); f.connect(e); e.connect(chain(1, pan)); s.start(t0, random()); s.stop(t0 + dur + .02); };
  const tn = (t, dur, type, f0, f1, g, pan = 0, at = .004) => { if (!ac) return; const t0 = ac.currentTime + t, o = ac.createOscillator(), e = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(max(15, f1), t0 + dur); e.gain.setValueAtTime(0, t0); e.gain.linearRampToValueAtTime(g, t0 + at); e.gain.exponentialRampToValueAtTime(.0005, t0 + dur); o.connect(e); e.connect(chain(1, pan)); o.start(t0); o.stop(t0 + dur + .02); };
  const P = (x, y, f) => { if (!ac || !on) return; const [g, p] = place(x, y); if (g > .012) f(g, p); };
  return {
    init, get on() { return on; }, toggle(v = !on) { on = v; if (out) out.gain.value = on ? .8 : 0; }, pause(v) { if (ac) v ? ac.suspend() : ac.resume(); },
    shot() { P(undefined, 0, () => { nz(0, .4, 'lowpass', 7000, 260, .6, 1.1); nz(0, .06, 'highpass', 2500, 1500, .5, .7); tn(0, .28, 'sine', 150, 34, 1.1); nz(.04, 1.1, 'lowpass', 900, 120, .4, .28, 0, .03); }); },
    rifle() { P(undefined, 0, () => { nz(0, .15, 'lowpass', 5600, 420, .7, .8); nz(0, .045, 'highpass', 3000, 2000, .5, .5); tn(0, .11, 'sine', 190, 55, .65); nz(.02, .42, 'lowpass', 900, 160, .4, .1, 0, .02); }); },
    toss() { P(undefined, 0, () => { nz(0, .03, 'bandpass', 3200, 2600, 6, .5); nz(.42, .08, 'bandpass', 1500, 700, 3, .5); tn(.42, .16, 'triangle', 520, 300, .14); nz(.56, .06, 'bandpass', 1900, 900, 3, .25); }); },
    gun(x, y, ak) { P(x, y, (g, p) => { const v = min(1, g * 1.6); nz(0, ak ? .14 : .34, 'lowpass', 4200, 240, .6, .95 * v, p); tn(0, ak ? .1 : .24, 'sine', 150, 36, .8 * v, p); nz(.05, .8, 'lowpass', 700, 120, .4, .22 * v, p, .03); }); }, // 팀원의 총소리
    pump() { P(undefined, 0, () => { nz(0, .07, 'bandpass', 1500, 900, 3, .5); nz(.015, .05, 'bandpass', 3600, 2600, 6, .28); nz(.17, .06, 'bandpass', 2100, 1500, 3, .55); nz(.18, .05, 'bandpass', 4300, 3300, 7, .3); }); },
    swing() { P(undefined, 0, () => nz(0, .2, 'bandpass', 380, 1500, 1.4, .42, 0, .06)); },
    thud(x, y) { P(x, y, (g, p) => { nz(0, .12, 'lowpass', 1300, 200, 1, .9 * g, p); tn(0, .14, 'sine', 130, 48, .8 * g, p); }); },
    clang() { P(undefined, 0, () => { nz(0, .1, 'bandpass', 900, 500, 2, .5); tn(0, .2, 'triangle', 420, 330, .16); }); },
    empty() { P(undefined, 0, () => nz(0, .03, 'bandpass', 3000, 2400, 5, .4)); },
    wall(x, y, c) { P(x, y, (g, p) => { nz(.02, .16, 'bandpass', c ? 3200 : 800, c ? 1800 : 260, 1.3, .55 * g, p); if (c) tn(.02, .12, 'triangle', rr(1700, 2600), 900, .07 * g, p); }); },
    crumble(x, y) { P(x, y, (g, p) => { nz(0, .9, 'lowpass', 1500, 120, .7, 1.1 * g, p); tn(0, .5, 'sine', 80, 28, .8 * g, p); for (let k = 0; k < 9; k++) nz(.1 + random() * .7, .06, 'bandpass', rr(300, 1400), 240, 3, .5 * g, p); }); },
    step() { P(undefined, 0, () => nz(0, .1, 'lowpass', rr(420, 620), 130, 1, .16, rr(-.15, .15), .015)); },
    jump() { P(undefined, 0, () => nz(0, .13, 'bandpass', 420, 900, 1.2, .2, 0, .03)); },
    land() { P(undefined, 0, () => { nz(0, .13, 'lowpass', 700, 110, 1, .4); tn(0, .1, 'sine', 95, 45, .35); }); },
    pick() { P(undefined, 0, () => { nz(0, .04, 'bandpass', 2600, 2000, 4, .4); tn(.02, .08, 'square', 520, 520, .08); tn(.09, .12, 'square', 780, 780, .08); }); },
    heal() { P(undefined, 0, () => { tn(0, .12, 'triangle', 440, 660, .13); tn(.08, .2, 'triangle', 660, 880, .11); }); },
    hurt() { P(undefined, 0, () => { nz(0, .18, 'lowpass', 900, 200, 1, .8); tn(0, .25, 'sawtooth', 190, 90, .22); }); },
    beat() { P(undefined, 0, () => { tn(0, .13, 'sine', 62, 40, .6); tn(.19, .14, 'sine', 55, 36, .45); }); },
    growl(x, y, k = 1) { P(x, y, (g, p) => { tn(0, .7, 'sawtooth', 74 * k, 46 * k, .3 * g, p, .08); tn(.03, .65, 'square', 51 * k, 38 * k, .16 * g, p, .1); nz(0, .6, 'bandpass', 420, 190, 2, .45 * g, p, .1); }); },
    zap(x, y) { P(x, y, (g, p) => { for (let k = 0; k < 4; k++) { const t = k * .05 + random() * .02; tn(t, .035, 'square', rr(1500, 3400), rr(900, 2000), .09 * g, p); nz(t, .03, 'highpass', 4000, 3000, 1, .2 * g, p); } }); },
    die(x, y, t) { P(x, y, (g, p) => { if (t === 7) { g = min(1, g * 1.6); tn(0, 2.6, 'sawtooth', 130, 26, .34 * g, p, .05); tn(.05, 2.3, 'square', 88, 20, .16 * g, p, .1); nz(0, 2.4, 'bandpass', 900, 120, 2, 1.3 * g, p, .06); for (let k = 0; k < 9; k++) nz(.2 + k * .2, .16, 'bandpass', rr(300, 900), 160, 3, .8 * g, p, .02); } else if (t === 8) { nz(0, .3, 'lowpass', 1500, 160, 1, .9 * g, p); for (let k = 0; k < 5; k++) nz(.05 + k * .07, .07, 'bandpass', rr(400, 1100), 220, 4, .55 * g, p, .01); } else if (t === 5) { tn(0, 1.6, 'sawtooth', 380, 48, .26 * g, p, .03); nz(0, 1.5, 'bandpass', 1700, 240, 3, 1.3 * g, p, .05); } else if (t === 6) { for (let k = 0; k < 6; k++) { const f = rr(1800, 4200); tn(k * .05, .5, 'sine', f, f * .6, .1 * g, p); } nz(0, .2, 'highpass', 3000, 1600, 1, .3 * g, p); } else if (t >= 3) { if (t === 3) nz(0, .16, 'bandpass', 900, 300, 2, .5 * g, p); else { for (let i = 0; i < 4; i++) nz(i * .12, .4, 'bandpass', rr(1800, 3200), rr(500, 900), 12, 1.6 * g, p, .04); nz(0, .9, 'lowpass', 700, 60, 1, .8 * g, p); } } else if (stage === 3) nz(0, .7, 'lowpass', 800, 110, 1, .6 * g, p, .08); else if (t === 2) { tn(0, 1.3, 'triangle', 190, 48, .4 * g, p, .02); tn(.05, 1.2, 'sine', 95, 30, .3 * g, p, .05); nz(0, .6, 'lowpass', 1200, 140, 1, .7 * g, p); } else if (t) { nz(0, .3, 'highpass', 5200, 2400, 1, .55 * g, p); for (let k = 0; k < 7; k++) tn(.02 + random() * .3, .07, 'triangle', rr(2200, 5200), rr(1800, 3000), .1 * g, p); } else { tn(0, .9, 'sawtooth', 120, 26, .3 * g, p, .03); nz(.1, .8, 'lowpass', 900, 90, 3, .8 * g, p, .1); } }); },
    beacon(x, y, reach) { // reach가 있으면 벽을 넘어 멀리까지 들린다
      if (reach) { if (!ac || !on) return; const dx = x - G.x, dy = y - G.y, d = hypot(dx, dy), a = wrap(atan2(dy, dx) - G.a), g = .05 + .3 * clamp(1 - d / reach) ** 1.4, p = sin(a) * .85, far = abs(a) > 1.9 ? .7 : 1; tn(0, .55, 'sine', 880, 878, g * far, p, .02); tn(.16, .8, 'sine', 1174, 1172, g * .8 * far, p, .02); tn(.02, .5, 'triangle', 440, 439, g * .4 * far, p, .03); tn(.62, .9, 'sine', 1174, 1172, g * .22 * far, p, .05); return; }
      P(x, y, (g, p) => { tn(0, .5, 'sine', 880, 878, .2 * g, p, .02); tn(.16, .6, 'sine', 1174, 1172, .15 * g, p, .02); }); },
    dark() { P(undefined, 0, () => { tn(0, 1.6, 'sawtooth', 58, 24, .35, 0, .05); nz(0, .5, 'highpass', 3000, 1500, 1, .22); }); },
    win() { P(undefined, 0, () => { [392, 523, 659, 784].forEach((f, k) => tn(k * .13, 1.1, 'triangle', f, f, .15, 0, .02)); nz(0, 1.6, 'lowpass', 300, 2600, .5, .22, 0, .8); }); },
    moan(x, y, k = 1) { P(x, y, (g, p) => { tn(0, 1.1, 'triangle', 104 * k, 97 * k, .3 * g, p, .2); tn(.02, 1, 'sine', 208 * k, 193 * k, .12 * g, p, .25); nz(0, .9, 'bandpass', 520, 420, 5, .3 * g, p, .3); }); },
    say(k, x, y, rate = 1) { // 목소리: 방향은 머리 전달 함수로, 뒤나 벽 너머는 먹먹하게
      if (!ac || !on || !said[k]) return; const dx = x - G.x, dy = y - G.y, d = hypot(dx, dy), a = wrap(atan2(dy, dx) - G.a), back = abs(a) > 1.9, wall = !clearLine(G.x, G.y, x, y), s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createPanner();
      s.buffer = said[k]; s.playbackRate.value = rate; f.type = 'lowpass'; f.frequency.value = wall ? 1900 : back ? 3200 : 8000; g.gain.value = clamp(1 - d / 21, .34, .95) * (wall ? .8 : 1);
      p.panningModel = 'HRTF'; p.distanceModel = 'linear'; p.rolloffFactor = 0; const X = sin(a), Z = -cos(a); if (p.positionX) { p.positionX.value = X; p.positionY.value = 0; p.positionZ.value = Z; } else p.setPosition(X, 0, Z);
      s.connect(f); f.connect(g); g.connect(p); p.connect(out); s.start();
    },
    rush(x, y, n) { P(x, y, (g, p) => { tn(0, .26, 'triangle', 70 + n * 26, 95 + n * 40, .3 * g, p, .04); nz(0, .3, 'bandpass', 260 + n * 130, 420 + n * 200, 1.6, .45 * g, p, .08); }); },
    metal(x, y) { P(x, y, (g, p) => { nz(0, .09, 'bandpass', 2600, 1500, 2.5, .7 * g, p); tn(0, .22, 'triangle', rr(430, 760), rr(300, 420), .22 * g, p); tn(0, .12, 'square', rr(1300, 1900), 900, .05 * g, p); }); },
    boom(x, y) { P(x, y, (g, p) => { g = min(1, g * 1.8); nz(0, 1.9, 'lowpass', 3200, 50, .5, 1.6 * g, p); tn(0, 1.1, 'sine', 95, 22, 1.4 * g, p); nz(0, .12, 'highpass', 1800, 900, .5, .8 * g, p); for (let k = 0; k < 9; k++) tn(.35 + random() * 1.2, .12, 'triangle', rr(500, 1600), rr(300, 700), .08 * g, p); }); },
    splash() { P(undefined, 0, () => { nz(0, .17, 'bandpass', rr(900, 1500), 420, 1.2, .3, rr(-.2, .2), .012); nz(.05, .1, 'highpass', 3000, 2200, 1, .06); }); },
    drip() { P(undefined, 0, () => { const q = rr(-.8, .8), f = rr(1100, 1900); tn(0, .05, 'sine', f * .7, f, .06, q); tn(.16, .05, 'sine', f * .7, f, .025, -q); tn(.33, .05, 'sine', f * .7, f, .012, q); }); },
    scene(st) { if (hum) { hum.gain.value = [0, .02, .009, 0, 0, 0, .016, .012, 0][st]; sea.gain.setTargetAtTime([0, 0, 0, .34, .5, .2, .05, .3, 0][st], ac.currentTime, .05); this.flame(false); } this.muffle(false); },
    muffle(v) { if (muf) muf.frequency.setTargetAtTime(v ? 420 : 20000, ac.currentTime, .12); },
    knock(x, y, k = 1) { P(x, y, (g, p) => { const f = rr(.8, 1.25); g *= 1.5 * k; tn(0, .13, 'sine', 210 * f, 92 * f, .5 * g, p); nz(0, .06, 'bandpass', 720 * f, 330, 2.4, .75 * g, p); if (random() < .45) { const t = rr(.09, .22); tn(t, .1, 'sine', 170 * f, 80 * f, .22 * g, p); nz(t, .05, 'bandpass', 600 * f, 300, 2.4, .3 * g, p); } }); },
    slosh(k = 1) { P(undefined, 0, () => { const q = rr(-.7, .7); nz(0, 1.5, 'lowpass', 260, 760, .8, .3 * k, q, .5); nz(.5, 1.3, 'bandpass', 700, 280, .7, .2 * k, -q * .6, .4); }); },
    drop() { P(undefined, 0, () => { const q = rr(-.8, .8), f = rr(500, 1100); tn(0, .07, 'sine', f, f * 1.9, .07, q); tn(.12, .06, 'sine', f * 1.2, f * 2, .03, q); }); },
    wade() { P(undefined, 0, () => { nz(0, .34, 'bandpass', rr(420, 620), rr(900, 1300), .9, .26, rr(-.2, .2), .1); nz(.16, .22, 'lowpass', 900, 260, .8, .12, 0, .05); }); },
    squelch(x, y) { P(x, y, (g, p) => { nz(0, .12, 'bandpass', rr(900, 1500), 380, 3, .4 * g, p, .02); nz(.07, .1, 'bandpass', rr(500, 800), 1300, 4, .3 * g, p, .02); }); },
    scrape(x, y, k = 1) { P(x, y, (g, p) => { for (let i = 0; i < 3; i++) { const t = i * rr(.12, .22), f = rr(1500, 2700) * k; nz(t, .34, 'bandpass', f, f * rr(1.25, 1.9), 16, 1.5 * g, p, .05); tn(t, .32, 'sawtooth', f * .5, f * rr(.62, .85), .045 * g, p, .06); tn(t + .01, .3, 'square', f * 1.013, f * rr(1.2, 1.6), .03 * g, p, .06); } }); },
    crack(x, y) { P(x, y, (g, p) => { for (let i = 0; i < 5; i++) nz(i * .035, .07, 'bandpass', rr(700, 2200), 400, 2, .8 * g, p); tn(0, .18, 'triangle', 190, 70, .4 * g, p); nz(.08, .4, 'bandpass', 900, 350, 1, .35 * g, p, .05); }); },
    gurgle() { P(undefined, 0, () => { nz(0, 6.5, 'lowpass', 180, 900, 1.2, .7, 0, 3); tn(0, 6, 'sine', 44, 62, .4, 0, 2); for (let i = 0; i < 22; i++) { const f = rr(180, 520); tn(1 + random() * 5, .09, 'sine', f, f * 1.8, .1, rr(-.8, .8)); } }); },
    choke() { P(undefined, 0, () => { for (let i = 0; i < 6; i++) { const f = rr(160, 420); tn(i * .05, .08, 'sine', f, f * 2, .22, rr(-.4, .4)); } tn(0, .3, 'sine', 90, 50, .35); }); },
    puff(x, y) { P(x, y, (g, p) => { g = min(1, g * 1.5); nz(0, .5, 'lowpass', 900, 240, 1, 1.1 * g, p, .02); nz(.04, .9, 'highpass', 2400, 5200, .8, .22 * g, p, .1); tn(0, .16, 'sine', 210, 70, .5 * g, p); }); },
    spore(bad) { P(undefined, 0, () => { if (bad) { nz(0, .13, 'bandpass', 620, 380, 3, .5, 0, .02); nz(.17, .1, 'bandpass', 540, 330, 3, .35, 0, .02); } else { const f = [784, 988, 1175][random() * 3 | 0]; tn(0, .5, 'sine', f, f * 1.004, .07, rr(-.3, .3), .04); } }); },
    flame(v) { if (blaze) blaze.gain.setTargetAtTime(v ? .55 : 0, ac.currentTime, v ? .03 : .09); },
    ignite() { P(undefined, 0, () => { nz(0, .035, 'highpass', 4200, 3000, 1, .3); nz(.02, .42, 'lowpass', 300, 1700, .8, .75, 0, .05); tn(.02, .3, 'sine', 70, 48, .5); }); },
    fizz() { P(undefined, 0, () => nz(0, .3, 'highpass', 5200, 2600, 1, .22)); },
    cry(x, y, k, rate = 1) { // 허수아비의 괴성: 멀리서도 들린다
      if (!ac || !on || !cries[k]) return; const dx = x - G.x, dy = y - G.y, d = hypot(dx, dy), a = wrap(atan2(dy, dx) - G.a), s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createPanner(); s.buffer = cries[k]; s.playbackRate.value = rate; f.type = 'lowpass'; f.frequency.value = lerp(9500, 2400, clamp(d / 30)) * (abs(a) > 1.9 ? .6 : 1); g.gain.value = clamp(1.05 - d / 34, .16, .95);
      p.panningModel = 'HRTF'; p.distanceModel = 'linear'; p.rolloffFactor = 0; const X = sin(a), Z = -cos(a); if (p.positionX) { p.positionX.value = X; p.positionY.value = 0; p.positionZ.value = Z; } else p.setPosition(X, 0, Z); s.connect(f); f.connect(g); g.connect(p); p.connect(out); s.start();
      const e = ac.createDelay(1), eg = ac.createGain(), ef = ac.createBiquadFilter(); e.delayTime.value = .19 + d * .004; eg.gain.value = g.gain.value * .28; ef.type = 'lowpass'; ef.frequency.value = 1500; s.connect(e); e.connect(ef); ef.connect(eg); eg.connect(out); // 되울림
    },
    eat(k) { P(undefined, 0, () => { if (k === 1 || k === 7) { nz(0, .05, 'highpass', 3000, 5000, 2, .3); for (let i = 0; i < 3; i++) tn(.12 + i * .13, .09, 'sine', 260 + i * 30, 170, .3); } else for (let i = 0; i < 4; i++) nz(i * .11, .07, 'bandpass', rr(900, 2300), rr(400, 900), 2.2, .5, rr(-.1, .1), .006); tn(.42, .16, 'triangle', 660, 880, .07); }); },
    rung() { P(undefined, 0, () => { nz(0, .05, 'bandpass', 1900, 1300, 5, .35); tn(0, .16, 'triangle', rr(520, 600), 480, .1); }); },
    clatter(x, y) { P(x, y, (g, p) => { nz(0, .5, 'lowpass', 2100, 200, .8, 1 * g, p); tn(0, .25, 'sine', 110, 45, .6 * g, p); for (let i = 0; i < 9; i++) { const t = random() * .55; nz(t, .05, 'bandpass', rr(900, 3600), 700, 5, .55 * g, p); if (i & 1) tn(t, .1, 'triangle', rr(700, 1900), rr(400, 700), .07 * g, p); } }); },
    pa() { // 매장 방송: 딩동댕, 그리고 알아들을 수 없는 웅얼거림
      P(undefined, 0, () => { [784, 659, 523, 659].forEach((f, i) => { tn(i * .42, 1.3, 'sine', f, f, .1, -.2, .01); tn(i * .42, .9, 'sine', f * 2.01, f * 2, .025, .2, .01); }); let t = 2.3; for (let i = 0; i < 17; i++) { const l = rr(.09, .24), f = rr(420, 900); nz(t, l, 'bandpass', f, f * rr(.7, 1.5), 7, .3, rr(-.2, .2), .03); tn(t, l, 'sawtooth', rr(105, 135), rr(95, 120), .022, 0, .03); t += l + (random() < .25 ? rr(.2, .5) : .03); } }); },
    flowing(v) { if (sea) sea.gain.setTargetAtTime(v, ac.currentTime, .5); },
    boing(v) { P(undefined, 0, () => { const f = 90 + v * 14; tn(0, .34, 'sine', f, f * 2.3, .5); tn(.02, .3, 'triangle', f * 2, f * 3.1, .12); nz(0, .08, 'lowpass', 900, 300, 1, .3); }); },
    balls() { P(undefined, 0, () => { for (let i = 0; i < 6; i++) { const t = random() * .2, f = rr(420, 980); tn(t, .05, 'sine', f, f * .7, .09, rr(-.3, .3)); nz(t, .03, 'bandpass', f * 2.4, f, 4, .2, rr(-.3, .3)); } }); },
    rat(x, y) { P(x, y, (g, p) => { let t = 0; for (let i = 0; i < 3 + random() * 5; i++) { const f = rr(2700, 4300), l = rr(.035, .1); tn(t, l, 'sine', f, f * rr(1.1, 1.5), .16 * g, p, .006); tn(t, l, 'triangle', f * 1.98, f * 2.4, .05 * g, p, .006); t += l + rr(.02, .13); } nz(t * .3, .2, 'highpass', 4600, 3000, 1, .05 * g, p, .03); }); },
    steam(x, y) { P(x, y, (g, p) => { g = min(1, g * 1.5); nz(0, .75, 'highpass', 2600, 2100, .7, .5 * g, p, .05); nz(0, .75, 'bandpass', 900, 700, .8, .35 * g, p, .05); }); },
    burst(x, y) { P(x, y, (g, p) => { nz(0, .5, 'highpass', 1600, 3600, .7, 1 * g, p); tn(0, .3, 'triangle', 640, 1500, .2 * g, p); nz(0, .09, 'bandpass', 2500, 1200, 3, .8 * g, p); }); },
    rattle(x, y) { P(x, y, (g, p) => { for (let i = 0; i < 5; i++) { nz(i * .09, .05, 'bandpass', rr(700, 1500), 500, 4, 1 * g, p); tn(i * .09, .07, 'triangle', rr(220, 340), 160, .18 * g, p); } tn(.6, 1.5, 'sawtooth', 98, 62, .1 * g, p, .3); nz(.6, 1.3, 'bandpass', 380, 210, 4, .4 * g, p, .3); }); },
    leaf() { P(undefined, 0, () => { for (let i = 0; i < 4; i++) nz(i * .028 + random() * .02, .05, 'highpass', rr(2200, 4200), 1800, .8, .1, rr(-.2, .2)); nz(0, .09, 'lowpass', 500, 140, 1, .12); }); },
    twig(x, y) { P(x, y, (g, p) => { nz(0, .03, 'bandpass', rr(1500, 2600), 900, 4, 1.1 * g, p); nz(rr(.08, .2), .03, 'bandpass', rr(1200, 2000), 800, 4, .7 * g, p); }); },
    stomp(x, y) { P(x, y, (g, p) => { g = min(1, g * 1.7); tn(0, .2, 'sine', 92, 34, .9 * g, p); nz(0, .12, 'lowpass', 900, 160, 1, .7 * g, p); nz(.02, .1, 'highpass', 2600, 1800, .8, .16 * g, p); }); },
    scream(x, y) { P(x, y, (g, p) => { g = min(1, g * 2.4 + .06); nz(0, 1.5, 'bandpass', 620, 1750, 5, 1.4 * g, p, .25); nz(.1, 1.3, 'bandpass', 1250, 2700, 7, .9 * g, p, .3); tn(0, 1.4, 'sawtooth', 150, 420, .16 * g, p, .3); tn(.04, 1.35, 'sawtooth', 157, 398, .12 * g, p, .3); }); },
    breath(x, y) { P(x, y, (g, p) => { nz(0, .8, 'bandpass', 480, 900, 3, .8 * g, p, .35); nz(.9, .9, 'bandpass', 800, 380, 3, .7 * g, p, .2); }); },
    chime(x, y, k = 1) { P(x, y, (g, p) => { for (let i = 0; i < 4; i++) { const f = [2093, 2637, 3136, 3951][random() * 4 | 0] * k * rr(.99, 1.01); tn(i * .07, .4, 'sine', f, f * .995, .09 * g, p); } }); },
    flutter(x, y) { P(x, y, (g, p) => { for (let i = 0; i < 9; i++) nz(i * .038, .032, 'bandpass', rr(500, 900), 420, 1.5, .5 * g, p); }); },
    timber(x, y) { P(x, y, (g, p) => { for (let i = 0; i < 6; i++) nz(i * .05 + random() * .04, .06, 'bandpass', rr(600, 1900), 400, 3, .9 * g, p); tn(.1, 1.3, 'sawtooth', 70, 130, .14 * g, p, .4); nz(.2, 1.4, 'bandpass', 300, 1100, 2, .5 * g, p, .7); }); },
    crash(x, y) { P(x, y, (g, p) => { g = min(1, g * 1.4); tn(0, .7, 'sine', 74, 24, 1.1 * g, p); nz(0, .9, 'lowpass', 1300, 90, .7, 1.1 * g, p); for (let i = 0; i < 6; i++) nz(.05 + random() * .5, .06, 'highpass', 2600, 1600, 1, .25 * g, p); }); },
    dawn() { P(undefined, 0, () => { [262, 392, 523].forEach((f, i) => tn(i * .35, 3.2, 'sine', f, f * 1.003, .07, rr(-.4, .4), 1.1)); nz(0, 4, 'lowpass', 400, 1900, .6, .14, 0, 2); }); },
    dusk() { P(undefined, 0, () => { tn(0, 4, 'sawtooth', 66, 49, .12, 0, 1.4); tn(.1, 3.8, 'sine', 98, 73, .22, 0, 1.4); nz(0, 4, 'lowpass', 700, 160, .7, .3, 0, 1.5); }); },
    faraway() { P(undefined, 0, () => { const q = rr(-.9, .9), f = rr(170, 300), w = random(); if (w < .4) { tn(0, 2.6, 'triangle', f, f * .62, .05, q, .8); nz(0, 2.4, 'bandpass', f * 2.4, f * 1.5, 6, .12, q, .9); } else if (w < .75) for (let i = 0; i < 4; i++) { tn(i * .42, .18, 'sine', 80, 36, .16, q); nz(i * .42, .08, 'lowpass', 500, 140, 1, .1, q); } else { nz(0, .03, 'bandpass', 1900, 1100, 4, .22, q); nz(.13, .03, 'bandpass', 1500, 900, 4, .14, q); } }); },
    siren(k, x, y) { // 홀리는 노랫소리: 톱니파를 사람 목소리의 울림 대역으로 거른다
      if (!ac || !on || k < .02) return; const t = ac.currentTime, L = rr(2.4, 3.3), F = [392, 440, 494, 523, 587, 659], f = F[random() * F.length | 0], f2 = f * [1, 1.125, .889, 1.2][random() * 4 | 0], g = ac.createGain(), m = ac.createGain(), v = ac.createOscillator(), vg = ac.createGain(), pan = ac.createStereoPanner?.(); v.frequency.value = rr(4.6, 5.6); vg.gain.value = f * .011; v.connect(vg); v.start(t); v.stop(t + L);
      for (const c of [-5, 4]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.detune.value = c; o.frequency.setValueAtTime(f * .97, t); o.frequency.linearRampToValueAtTime(f, t + .35); o.frequency.setValueAtTime(f, t + L * .45); o.frequency.linearRampToValueAtTime(f2, t + L * .62); vg.connect(o.frequency); o.connect(m); o.start(t); o.stop(t + L); }
      for (const [b, Q, w] of [[620, 5, 1], [1080, 8, .55], [2700, 11, .16]]) { const e = ac.createBiquadFilter(), eg = ac.createGain(); e.type = 'bandpass'; e.frequency.value = b; e.Q.value = Q; eg.gain.value = w; m.connect(e); e.connect(eg); eg.connect(g); }
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.3 * k, t + .8); g.gain.setValueAtTime(.3 * k, t + L * .55); g.gain.linearRampToValueAtTime(0, t + L); if (pan) { pan.pan.value = sin(wrap(atan2(y - G.y, x - G.x) - G.a)) * .7; g.connect(pan); pan.connect(out); } else g.connect(out);
    },
    sear(x, y) { if (ac && ac.currentTime - (this.srT || -1) < .045) return; if (ac) this.srT = ac.currentTime; P(x, y, (g, p) => { g = min(1.2, g * 1.7); tn(0, .11, 'square', rr(210, 260), 70, .2 * g, p); nz(0, .09, 'lowpass', 1300, 260, 1.4, .8 * g, p); nz(.02, .26, 'highpass', 2600, 5200, 1, .34 * g, p, .01); }); },
    squish(x, y) { P(x, y, (g, p) => { nz(0, .15, 'lowpass', 1700, 240, 1.6, .85 * g, p); nz(.03, .13, 'bandpass', rr(500, 900), 1500, 4, .45 * g, p, .02); tn(0, .1, 'sine', 150, 60, .4 * g, p); }); },
    tear(x, y) { P(x, y, (g, p) => { g = min(1, g * 1.4); nz(0, .8, 'bandpass', 700, 2100, 1.3, .8 * g, p, .2); nz(.1, 1, 'lowpass', 1500, 120, .8, 1.1 * g, p, .05); tn(0, .7, 'sine', 74, 26, 1 * g, p); for (let i = 0; i < 9; i++) nz(.1 + random() * .8, .08, 'bandpass', rr(300, 1100), 200, 4, .7 * g, p, .01); }); },
    tread() { P(undefined, 0, () => { const q = rr(-.15, .15); nz(0, .13, 'lowpass', rr(500, 760), 150, 1.4, .34, q, .02); nz(.07, .09, 'bandpass', rr(700, 1100), 1700, 5, .14, q, .02); }); },
    skitter(x, y, k = 1) { // 여섯 다리가 긁는 소리. 가까이에서만 작게 들린다
      if (!ac || !on || ac.currentTime - (this.skT || -1) < .08) return; const d = hypot(x - G.x, y - G.y), v = .36 * Math.pow(max(0, 1 - d / 7), 1.7) * (d > 1.5 && !clearLine(G.x, G.y, x, y) ? .3 : 1) * k; if (v < .006) return; this.skT = ac.currentTime; if (!skits) skits = [0, 1, 2, 3, 4].map(() => legWave(ac));
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(); s.buffer = skits[random() * 5 | 0]; s.playbackRate.value = rr(.72, .94); f.type = 'lowpass'; f.frequency.value = lerp(5200, 1500, clamp(d / 7)); s.connect(f); f.connect(chain(v, place(x, y)[1])); s.start(); },
    plead(k, x, y, rate = 1) { // 고치 속의 목소리: 움직이는 고치를 따라가고, 언제든 끊을 수 있다
      if (!ac || !on || !said[k]) return null; const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createPanner(), h = { on: true, move(x, y) {
        const d = hypot(x - G.x, y - G.y), a = wrap(atan2(y - G.y, x - G.x) - G.a), wall = d > 1.5 && !clearLine(G.x, G.y, x, y), X = sin(a), Z = -cos(a), t = ac.currentTime; g.gain.setTargetAtTime(1.4 * max(0, 1 - d / 14) * (wall ? .45 : 1), t, .06); f.frequency.setTargetAtTime(wall ? 1100 : lerp(7000, 1800, clamp(d / 14)) * (abs(a) > 1.9 ? .6 : 1), t, .06); if (p.positionX) { p.positionX.setTargetAtTime(X, t, .05); p.positionZ.setTargetAtTime(Z, t, .05); } else p.setPosition(X, 0, Z); }, stop(t = .06) { if (!this.on) return; this.on = false; g.gain.cancelScheduledValues(ac.currentTime); g.gain.setTargetAtTime(0, ac.currentTime, t / 3); try { s.stop(ac.currentTime + t * 2); } catch { } } };
      s.buffer = said[k]; s.playbackRate.value = rate; f.type = 'lowpass'; g.gain.value = 0; p.panningModel = 'HRTF'; p.distanceModel = 'linear'; p.rolloffFactor = 0; s.connect(f); f.connect(g); g.connect(p); p.connect(out); s.onended = () => { h.on = false; }; h.move(x, y); s.start(); return h; },
    queen(x, y, k = 1) { P(x, y, (g, p) => { g = min(1, g * 1.5); tn(0, 1.5, 'sawtooth', 62 * k, 41 * k, .3 * g, p, .2); tn(.04, 1.4, 'sawtooth', 65.5 * k, 39 * k, .22 * g, p, .25); nz(0, 1.5, 'bandpass', 330 * k, 180, 5, 1.2 * g, p, .3); for (let i = 0; i < 6; i++) { const t = .15 + random(), f = rr(120, 300) * k; tn(t, .1, 'sine', f, f * 1.7, .18 * g, p, .01); } }); },
    birth(x, y) { P(x, y, (g, p) => { g = min(1, g * 1.4); nz(0, .5, 'bandpass', 380, 1500, 3, 1 * g, p, .12); nz(.42, .22, 'lowpass', 1800, 160, 1.5, 1.2 * g, p); tn(.42, .2, 'sine', 170, 48, .7 * g, p); for (let i = 0; i < 5; i++) nz(.5 + i * .07, .05, 'bandpass', rr(500, 1300), 300, 4, .6 * g, p, .01); }); },
    swell(x, y) { P(x, y, (g, p) => { g = min(1, g * 1.5); for (let i = 0; i < 9; i++) { const f = 160 + i * 52; tn(i * .085, .1, 'sine', f * .6, f, .05 * g, p, .01); nz(i * .085, .06, 'bandpass', f * 2, f * 3, 4, .12 * g, p, .01); } }); },
    pop(x, y) { P(x, y, (g, p) => { g = min(1, g * 1.9); nz(0, .7, 'lowpass', 2600, 90, .8, 1.5 * g, p); tn(0, .5, 'sine', 120, 28, 1.2 * g, p); nz(.02, .3, 'bandpass', 1300, 300, 2, .9 * g, p, .01); nz(.15, 1.6, 'highpass', 3600, 5600, .8, .24 * g, p, .1); for (let i = 0; i < 8; i++) nz(.12 + random() * .7, .07, 'bandpass', rr(400, 1300), 220, 4, .6 * g, p, .01); }); },
    acid() { P(undefined, 0, () => { nz(0, .34, 'highpass', 3800, 6200, 1, .26, 0, .02); nz(0, .2, 'bandpass', 900, 500, 3, .2); }); },
    heart(k = 1) { P(undefined, 0, () => { tn(0, .34, 'sine', 52, 30, .5 * k, -.1, .03); nz(0, .3, 'lowpass', 160, 60, 1, .5 * k, -.1, .04); tn(.34, .42, 'sine', 44, 26, .38 * k, .1, .03); nz(.34, .34, 'lowpass', 130, 50, 1, .36 * k, .1, .04); }); },
    wet(k, v, pan = 0, rate = 1, cut = 6000) { // 몸속에서 꿀렁이고 미끌거리는 소리 한 토막
      if (!ac || !on || !said[k]) return; const s = ac.createBufferSource(), f = ac.createBiquadFilter(); s.buffer = said[k]; s.playbackRate.value = rate; f.type = 'lowpass'; f.frequency.value = cut; if (!bed) { bed = ac.createGain(); bed.connect(out); } const g = ac.createGain(), p = ac.createStereoPanner?.(); g.gain.value = v; s.connect(f); f.connect(g); if (p) { p.pan.value = pan; g.connect(p); p.connect(bed); } else g.connect(bed); s.start(); },
    duck(v) { bed?.gain.setTargetAtTime(v ? .28 : 1, ac.currentTime, v ? .07 : .5); }, /* 사람 목소리가 들리는 동안 배경음을 낮춘다 */
    bowel() { this.wet('gulp' + (random() * 6 | 0), .95, rr(-.5, .5), rr(.58, .7), 1500); this.wet('gulp' + (random() * 6 | 0), .6, rr(-.8, .8), rr(.75, .9), 2200); },
    gaze(k) { P(undefined, 0, () => { tn(0, .5, 'sawtooth', 38 + 14 * k, 30, .35 * k, 0, .12); tn(0, .5, 'sine', 56, 41, .5 * k, 0, .1); nz(0, .4, 'lowpass', 300, 90, 1, .6 * k, 0, .1); }); },
    lose() { P(undefined, 0, () => { tn(0, 1.8, 'sawtooth', 140, 22, .3, 0, .02); nz(0, 1.4, 'lowpass', 700, 60, 1, .6); }); }
  };
})();

function speak(e, d) { // 거리에 맞는 말을 고른다. 등 뒤에서 다가오면 그렇다고 알려 주기도 한다
  const back = abs(wrap(atan2(e.y - G.y, e.x - G.x) - G.a)) > 1.9, L = back && d < 8 && random() < .4 ? ['behind'] : d > 9 ? TALK.far : d > 4.5 ? TALK.mid : TALK.near; let k = L[floor(random() * L.length)]; if (k === G.word && L.length > 1) k = L[(L.indexOf(k) + 1) % L.length];
  e.vr = e.vr || rr(.88, 1.02); G.word = k; G.spoke = e.spoke = G.t; e.talk = lerp(1.25, 3.4, clamp(d / TALK.reach)) + random() * .5; sfx.say(k, e.x, e.y, e.vr);
}
const voice = (e, k = 1) => e.k === 7 ? sfx.queen(e.x, e.y, k) : e.k === 8 ? sfx.skitter(e.x, e.y, 1) : e.k === 5 ? sfx.breath(e.x, e.y) : e.k === 6 ? sfx.chime(e.x, e.y, k > 1.4 ? 1.3 : 1) : e.k === 4 ? sfx.scrape(e.x, e.y, k) : e.k === 3 ? sfx.squelch(e.x, e.y) : stage === 3 ? 0 : e.k === 2 ? sfx.moan(e.x, e.y, k) : e.k ? sfx.zap(e.x, e.y) : sfx.growl(e.x, e.y, k);

/* ===== 게임 상태 ===== */
const $ = i => document.getElementById(i), cv = $('c'), cx2 = cv.getContext('2d', { alpha: false });
let mode = 'title', W = 320, H = 180, img, out, zb, pb, topY, botY, colD, focal = 180, scale = 4, safeT = 0, showMap = false, flowCell = -1, touch = false;
const store = { get(k, d) { try { return localStorage.getItem('br-' + k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('br-' + k, v); } catch { } } };
let sens = +store.get('sens', 5) || 5;
let msgT = 0; const say = (t, s = 3.2) => { if (net.apply) return; $('msg').textContent = t; $('msg').classList.add('on'); msgT = s; };

function newGame(seed = floor(random() * 2 ** 31), st = 1, carry) { // carry: 앞 층에서 가져오는 것
  if (!net.on) crowd = 1; net.pop = true; if (net.on) random = seeded(seed ^ 0x51f3); stage = st; let m; try { m = generate(seed); } finally { random = Math.random; } parts.length = 0; flowCell = -1;
  G = { seed, x: m.sx, y: m.sy, a: m.sa, vx: 0, vy: 0, hp: 100, ammo: 0, armed: false, t: 0, bob: 0, cool: 0, act: '', actT: 0, hitDone: false, kick: 0, flash: 0, flashK: 0, shake: 0, pain: 0, gold: 0, heal: 0, healN: 0, mark: 0, dieT: 0, black: 0, spawnT: 14, beatT: 0, beaconT: 0, stepD: 0, buf: 0, z: 0, vz: 0, land: 0, jb: 0, cr: 0, tv: 0, ex: m.ex, en: [], it: m.gun ? [{ k: 'gun', x: m.gun[0], y: m.gun[1], z: 0, vz: 0, t: 0 }] : [], broken: [], cars: m.cars || [], fx: [], glow: [], fu: m.fu || [], near: [], hard: [], nearT: 0, eyes: m.eyes || [], wl: stage === 3 ? WATER : stage === 4 ? .1 : stage >= 7 ? 0 : -9, fl: { st: 0, t: 26 }, ak: 0, air: 1, chokeT: 0, under: false, waveT: 3, siren: 0, sirT: 0, gazeT: 0, sink: 0, dripT: 2, spoke: -99, word: '', ft: 0, fOn: 0, fT: 0, gz: 0, lad: m.lad || [], deco: m.deco || [], paT: 25, dept: -1, dn: { t: CYCLE.night, night: true }, dk: 0, logs: m.logs || [], bush: m.bush || [], mush: m.mush || [], spore: [], sporeT: [0, 0], sporeN: 0, by: '', gate: m.gate || null, bars: m.bars || [], climb: null, pit: 0, fake: m.fake || [], vents: [], foulT: 0, ratT: 4, queens: m.queens || [], pools: [], quake: [], toxT: 0, tox: 0, hbT: 1, pulse: 0, gurT: 3, bangT: 0, fSl: 0, ghost: null, ghostT: 16, diveT: 0, farT: 6, eid: 0, run: st === 1, stats: { kills: 0, shots: 0, hits: 0, walls: 0, cars: 0 }, told: {} };
  if (st >= 2) { G.armed = true; G.ammo = MAG; if (carry) { G.ammo = carry.ammo; G.ak = carry.ak || 0; G.ft = carry.ft || 0; G.t = carry.t; G.stats = carry.stats; G.told = carry.told; G.run = carry.run; if (G.ammo < MAG && st !== 4) G.it.push({ k: 'shell', n: MAG, x: G.x + cos(G.a) * 1.6, y: G.y + sin(G.a) * 1.6, z: 0, vz: 0, t: 0 }); }
    for (const c of m.loot || []) G.it.push({ k: 'shell', n: 5, x: c[0], y: c[1], z: 0, vz: 0, t: random() * 9 }); for (const c of m.food || []) G.it.push({ k: 'food', n: c[2], x: c[0], y: c[1], z: 0, vz: 0, t: random() * 9 }); }
  if (net.on) { random = seeded(seed ^ 0x2b7e); try { populate(); } finally { random = Math.random; } } else if (st >= 2) populate(); net.pop = false; if (net.on) net.arrive(); if (img) repace();
}
const spawn = (k, x, y, st = 'idle') => { const T0 = TYPES[k]; G.en.push({ id: net.nid(), own: net.pop ? 0 : net.me, ox: x, oy: y, k, x, y, hp: T0.hp, st, t: 0, an: random() * 9, dir: random() * TAU, vx: 0, vy: 0, say: rr(1, 6), hitT: 0, z: 0, wake: 0, hd: 0, sk: 0, run: 0, spoke: -99, plan: 0, tx: x, ty: y, tr: [] }); if (k === 3) wormInit(G.en[G.en.length - 1]); };
function populate() {
  bfs(flow, G.x | 0, G.y | 0); flowCell = -1; const pool = [];
  for (let c = 0; c < N * N; c++) if (!grid[c] && !blk[c] && flow[c] > (stage === 2 ? 16 : 20)) pool.push(c);
  const pickC = () => pool[floor(random() * pool.length)], at = c => [c % N + .5, floor(c / N) + .5];
  if (stage >= 3) return stage === 3 ? haunt(pickC, at) : stage === 5 ? wild(pickC, at) : stage === 6 ? stock(pickC, at) : stage === 7 ? lurk(pickC, at) : stage === 8 ? brood(pickC, at) : 0;
  if (stage === 2) { for (let k = 0; k < mob(22); k++) spawn(2, ...at(pickC())); spawnNear(2, 14, 24); return; }
  for (let k = 0; k < mob(25); k++) spawn(0, ...at(pickC()));
  for (let k = 0; k < mob(10); k++) { const c = pickC(), [x, y] = at(c); for (let n = 0; n < 1 + random() * 2; n++) spawn(1, x + rr(-.1, .1), y + rr(-.1, .1)); }
  spawnNear(0, 11, 18);
}
function spawnNear(k, a = 13, b = 24) { // 보이지 않는 곳에서 추격 시작
  if (net.on && net.pop) return;
  if (flowCell < 0) { bfs(flow, G.x | 0, G.y | 0); } const p = [];
  for (let c = 0; c < N * N; c++) if (grid[c] === 0 && !blk[c] && flow[c] >= a && flow[c] <= b && !clearLine(G.x, G.y, c % N + .5, floor(c / N) + .5)) p.push(c);
  if (!p.length) return; const c = p[floor(random() * p.length)]; spawn(k, c % N + .5, floor(c / N) + .5, 'chase');
}

/* ===== 조작 ===== */
const keys = new Set(), KO = { 'ㅈ': 'KeyW', 'ㅁ': 'KeyA', 'ㄴ': 'KeyS', 'ㅇ': 'KeyD', 'ㅔ': 'KeyP', w: 'KeyW', a: 'KeyA', s: 'KeyS', d: 'KeyD', p: 'KeyP', m: 'KeyM', q: 'KeyQ', e: 'KeyE', c: 'KeyC', h: 'KeyH', v: 'KeyV', b: 'KeyB', 'ㅗ': 'KeyH', 'ㅍ': 'KeyV', 'ㅠ': 'KeyB', 'ㅂ': 'KeyQ', 'ㄷ': 'KeyE', 'ㅊ': 'KeyC', 'ㅡ': 'KeyM', ' ': 'Space', shift: 'ShiftLeft' };
const code = e => e.code || KO[e.key?.toLowerCase()] || e.key;
let mouseDown = false, locked = false, noLock = false, lookDX = 0, edge = 0; const joy = { x: 0, y: 0 }; let fireBtn = false, duckBtn = false;
addEventListener('keydown', e => {
  const k = code(e); if (/^(INPUT|SELECT)$/.test(e.target.tagName) && e.target.type !== 'range') return; if (net.on && net.key(k, e)) return; if (net.open) return;
  if (mode === 'title' || mode === 'end') { if ((k === 'Enter' || k === 'NumpadEnter') && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); start(); } return; }
  if (k === 'Escape') { e.preventDefault(); if (mode === 'play') pause(); else if (mode === 'pause') resume(); return; }
  if (mode !== 'play') return;
  if (/^(Key[WASDPMQEC]|Arrow|Space|Shift|Tab)/.test(k) && !e.ctrlKey && !e.metaKey) e.preventDefault();
  if (e.repeat) return; keys.add(k);
  if (k === 'KeyP') G.buf = .22; if (k === 'Space') G.jb = .14; if (k === 'KeyM' || k === 'Tab') toggleMap();
});
addEventListener('keyup', e => keys.delete(code(e)));
addEventListener('blur', () => { keys.clear(); mouseDown = false; if (mode === 'play' && !document.hasFocus()) pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play') pause(); });
const toggleMap = (v = !showMap) => { showMap = v; document.body.classList.toggle('map', v); };
function lock() { if (touch || noLock || !cv.requestPointerLock) { if (!touch) noLock = true; return; } try { const p = cv.requestPointerLock(); p?.catch?.(() => { failLock(); }); } catch { failLock(); } }
let lockTry = 0; const failLock = () => { if (++lockTry > 1) noLock = true; };
document.addEventListener('pointerlockchange', () => { const was = locked; locked = document.pointerLockElement === cv; if (locked) lockTry = 0; if (was && !locked && mode === 'play') pause(); });
document.addEventListener('pointerlockerror', failLock);
cv.addEventListener('mousedown', e => { if (mode !== 'play' || touch) return; e.preventDefault(); cv.focus(); if (!locked && !noLock) lock(); if (e.button === 0) { mouseDown = true; G.buf = .22; } });
addEventListener('mouseup', () => { mouseDown = false; });
addEventListener('mousemove', e => { if (mode !== 'play' || touch) return; lookDX += clamp(e.movementX || 0, -160, 160); if (!locked) { const u = e.clientX / innerWidth * 2 - 1; edge = abs(u) > .62 ? Math.sign(u) * (abs(u) - .62) / .38 : 0; } else edge = 0; });
document.addEventListener('mouseleave', () => { edge = 0; });
cv.addEventListener('contextmenu', e => e.preventDefault());
// 터치: 왼쪽은 이동 스틱, 오른쪽은 시선, 짧게 두드리면 공격
const ptr = new Map();
const useTouch = () => { if (!touch) { touch = true; document.body.classList.add('touch'); } };
addEventListener('pointerdown', e => { if (e.pointerType === 'touch') useTouch(); }, true);
cv.addEventListener('pointerdown', e => {
  if (e.pointerType !== 'touch' || mode !== 'play') return; e.preventDefault(); cv.setPointerCapture?.(e.pointerId);
  const mv = e.clientX < innerWidth * .45 && ![...ptr.values()].some(p => p.r === 'm');
  ptr.set(e.pointerId, { r: mv ? 'm' : 'l', x0: e.clientX, y0: e.clientY, x: e.clientX, t: performance.now(), far: 0 });
  if (mv) { const s = $('stick'); s.style.left = e.clientX + 'px'; s.style.top = e.clientY + 'px'; s.classList.add('on'); }
});
const ptrMove = e => {
  const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x0, dy = e.clientY - p.y0; p.far = max(p.far, hypot(dx, dy));
  if (p.r === 'm') { const l = hypot(dx, dy) || 1, k = min(1, l / 46) / l; joy.x = dx * k; joy.y = dy * k; $('knob').style.transform = `translate(${joy.x * 38}px,${joy.y * 38}px)`; }
  else { lookDX += (e.clientX - p.x) * 2.1; p.x = e.clientX; }
};
const ptrUp = e => { const p = ptr.get(e.pointerId); if (!p) return; ptr.delete(e.pointerId); if (p.r === 'm') { joy.x = joy.y = 0; $('stick').classList.remove('on'); } if (p.r === 'f') fireBtn = false; else if (p.far < 12 && performance.now() - p.t < 280 && mode === 'play') G.buf = .22; };
addEventListener('pointermove', ptrMove); addEventListener('pointerup', ptrUp); addEventListener('pointercancel', ptrUp);
$('fire').addEventListener('pointerdown', e => { e.preventDefault(); $('fire').setPointerCapture?.(e.pointerId); fireBtn = true; if (G) G.buf = .22; ptr.set(e.pointerId, { r: 'f', x0: e.clientX, y0: e.clientY, x: e.clientX, t: 0, far: 99 }); });

/* ===== 공격 ===== */
function attack() {
  if (!G.armed || G.cool > 0) return; if (G.ft > 0 || G.fOn > 0) return flameOn();
  if (G.ak > 0 || G.ammo > 0) shoot(); else { G.act = 'melee'; G.actT = 0; G.cool = .54; G.hitDone = false; sfx.swing(); if (!G.told.melee) { G.told.melee = 1; say('탄약이 없다. 총으로 후려치자! 적을 잡으면 탄약이 나온다.', 4.5); } }
}
const thru = [];
const doorish = c => (grid[c] === 1 || grid[c] === 5) && !hint[c];
function castWall(ox, oy, oz, a, sl) { // 산탄 한 알의 경로
  thru.length = 0; if (stage === 8) return castGut(ox, oy, oz, a, sl);
  const dx = cos(a), dy = sin(a); let cx = ox | 0, cy = oy | 0; const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, ax = min(1e9, abs(1 / dx)), ay = min(1e9, abs(1 / dy));
  let tx = (sx > 0 ? cx + 1 - ox : ox - cx) * ax, ty = (sy > 0 ? cy + 1 - oy : oy - cy) * ay;
  if (stage === 6 && grid[cy * N + cx] === 7) { const h = hgt[cy * N + cx]; if (oz + sl * min(tx, ty) < h) return { t: (h - oz) / sl, z: h, c: cy * N + cx, s: 0, u: 0, v: 0, g: 7 }; } // 딛고 선 선반의 윗면
  for (let n = 0; n < 130; n++) {
    let t, s; if (tx < ty) { t = tx; tx += ax; cx += sx; s = dx > 0 ? 0 : 1; } else { t = ty; ty += ay; cy += sy; s = dy > 0 ? 2 : 3; }
    const z = oz + sl * t; if (z < 0) return { t: -oz / sl, z: 0, c: -1 }; if (z > HC && (stage < 5 || stage === 7)) return { t: (HC - oz) / sl, z: HC, c: -1 };
    const c = cy * N + cx, g = grid[c]; if (!g || g === 4) continue; if (g === 6) { const q = rayTrunk(c, ox, oy, dx, dy); if (q < 0) continue; const h = oz + sl * q; return h < 0 ? { t: -oz / sl, z: 0, c: -1 } : { t: q, z: h, c, s: 0, u: 0, v: 0, g }; }
    if (g === 7) { const h = hgt[c]; if (z < h) return { t, z, c, s, u: 0, v: 0, g }; if (oz + sl * min(tx, ty) < h) return { t: (h - oz) / sl, z: h, c, s, u: 0, v: 0, g }; continue; }
    if (stage === 6) return { t, z, c, s, u: 0, v: 0, g };
    const hx = ox + dx * t, hy = oy + dy * t, fx = hx - floor(hx), fy = hy - floor(hy), u = min(31, (s === 0 ? fy : s === 1 ? 1 - fy : s === 2 ? 1 - fx : fx) * 32 | 0), v = min(63, (1 - z / HC) * 64 | 0);
    if (!texs[face[c * 4 + s]][u * TH + v]) { thru.push(c, t, s, u, v); continue; } // 이미 뚫린 구멍은 통과하며 가장자리를 깎는다
    return { t, z, c, s, u, v, g };
  }
  return { t: 99, z: oz, c: -1 };
}
function shoot() {
  const ak = G.ak > 0, DM = ak ? AK.dmg : PELLET_DMG, WP = ak ? AK.wall : WALL_PELLET, fo = ak ? () => 1 : falloff; G.actT = 0; G.stats.shots++; net.shot();
  if (ak) { G.ak--; G.act = 'ak'; G.cool = AK.cool; G.flash = .85; G.flashK = random() * 3 | 0; G.kick = min(1, G.kick + .34); G.shake = max(G.shake, .13); G.a += rr(-1, 1) * .006; sfx.rifle(); part(G.x + cos(G.a) * .4 - sin(G.a) * .22, G.y + sin(G.a) * .4 + cos(G.a) * .22, .84 - DUCK * G.cr + G.z, -sin(G.a) * rr(1.2, 2), cos(G.a) * rr(1.2, 2), rr(1, 2), 5, shade('brass', .8), .03, 8, .35); }
  else { G.ammo--; G.act = 'fire'; G.cool = .82; G.pumped = false; G.flash = 1; G.flashK = random() * 2 | 0; G.kick = 1; G.shake = max(G.shake, .28); sfx.shot(); }
  const wet = G.under, far = wet ? 4.5 : 99, pow = wet ? .35 : 1; // 물속에서는 사거리와 위력이 크게 준다
  G.vx -= cos(G.a) * (ak ? .3 : 1.5); G.vy -= sin(G.a) * (ak ? .3 : 1.5); // 뒤로 살짝 밀림
  let sl = 0, bd = 99; const oz = EYE - .02 - DUCK * G.cr + G.z;
  for (const e of G.en) { if (e.hp <= 0) continue; const d = hypot(e.x - G.x, e.y - G.y), a = abs(wrap(atan2(e.y - G.y, e.x - G.x) - G.a)); if (a < .13 + .3 / d && d < bd && sees(e)) { bd = d; sl = ((flying(e) ? e.z : min(1.5, TYPES[e.k].h * .58)) - oz) / max(d, .5); } }
  if (bd === 99 && withFu() && G.z < 1) for (const f of G.near) { if (f.air) continue; const t = rayBox(f, G.x, G.y, clamp(oz, f.z + .02, f.z + f.hh - .02), G.a, 0); if (t < bd && t < 9 && clearLine(G.x, G.y, G.x + cos(G.a) * t, G.y + sin(G.a) * t)) { bd = t; sl = (f.z + f.hh * .6 - oz) / max(t, .4); } }
  if (bd === 99) for (const k of G.cars) { const t = rayCar(k, G.x, G.y, .5, G.a, 0); if (!k.dead && t < bd && t < 16 && clearLine(G.x, G.y, G.x + cos(G.a) * t, G.y + sin(G.a) * t)) { bd = t; sl = (.6 - oz) / t; } }
  if (bd === 99 && stage === 5) for (const m of G.mush) { const d = hypot(m.x - G.x, m.y - G.y); if (!m.st && d < bd && d < 18 && abs(wrap(atan2(m.y - G.y, m.x - G.x) - G.a)) < .03 + .26 / d && clearLine(G.x, G.y, m.x, m.y)) { bd = d; sl = (.28 - oz) / max(d, .5); } }
  const carHit = new Map(), fuHit = new Map(), mushHit = new Set(), racks = new Map(); sl = stage === 6 ? clamp(sl, -3, 1.6) : clamp(sl, -.9, .9);
  const flesh = new Map(), timber = new Map(), hurtE = new Map(), touched = new Set(), broke = new Set(); let near = null;
  const wide = ak ? AK.spread(min(30, bd < 99 ? bd : castWall(G.x, G.y, oz, G.a, sl).t)) : 0;
  for (let k = 0; k < (ak ? 1 : PELLETS); k++) {
    const q = ak ? sqrt(random()) * wide : k < SPREAD.core ? sqrt((k + .5) / SPREAD.core) * SPREAD.tight : SPREAD.tight + (SPREAD.wide - SPREAD.tight) * sqrt((k - SPREAD.core + random()) / (PELLETS - SPREAD.core)), w = ak ? random() * TAU : k * 2.4 + random() * .7, a = G.a + cos(w) * q, s = sl + sin(w) * q * (ak ? 1 : SPREAD.flat), h = castWall(G.x, G.y, oz, a, s);
    let hit = null, ht = h.t;
    for (let i = 0; i < thru.length; i += 5) { const [c, t, s0, u, v] = thru.slice(i, i + 5), f = fo(t), w = random() * TAU, r = rr(5, 13); if (!doorish(c) || t > far) continue; if ((wallHp[c] -= WP * f * .85 * pow) <= 0) broke.add(c); touched.add(wound(c, s0, clamp(u + cos(w) * r | 0, 0, 31), clamp(v + sin(w) * r * 1.3 | 0, 0, 63), .9 * f * (ak ? 1.8 : .55))); }
    for (const e of G.en) { if (e.hp <= 0) continue; const dx = e.x - G.x, dy = e.y - G.y, t = dx * cos(a) + dy * sin(a), p = abs(-dx * sin(a) + dy * cos(a)); if (t > 0 && t < ht && p < TYPES[e.k].r) { const z = oz + s * t; if (flying(e) ? abs(z - e.z) < (e.k === 6 ? .5 : .3) : z > 0 && z < TYPES[e.k].h) { hit = e; ht = t; } } }
    let ck = null; for (const c of G.cars) { const t = rayCar(c, G.x, G.y, oz, a, s); if (t < ht) { ck = c; ht = t; hit = null; } }
    let fk = null; for (const f of G.near) { const t = rayBox(f, G.x, G.y, oz, a, s); if (t < ht) { fk = f; ht = t; hit = null; } }
    let mk = null; if (stage === 5) for (const m of G.mush) { if (m.st) continue; const dx = m.x - G.x, dy = m.y - G.y, t = dx * cos(a) + dy * sin(a); if (t > 0 && t < ht && abs(-dx * sin(a) + dy * cos(a)) < .3 && abs(oz + s * t - .28) < .32) { mk = m; ht = t; hit = null; } }
    if (mk) mushHit.add(mk);
    if (wet) { for (let n = 0; n < 2; n++) { const t = random() * min(ht, far); bubble(G.x + cos(a) * t, G.y + sin(a) * t, oz + s * t); } if (ht > far) continue; }
    const X = G.x + cos(a) * ht, Y = G.y + sin(a) * ht, Z = oz + s * ht, few = ak ? 3 : 1;
    if (!wet && !ak) part(G.x + cos(a) * .55, G.y + sin(a) * .55, oz - .1 + s * .55, cos(a) * 30, sin(a) * 30, s * 30 + .1 * 30 / max(ht, 1), clamp((ht - .6) / 30, .02, .3), shade('fire', rr(.6, 1)), .022, 0); // 흩어지는 산탄의 궤적
    if (hit) { hurtE.set(hit, (hurtE.get(hit) || 0) + DM * fo(ht) * pow); goo(hit, X, Y, Z, ak ? 3 : 1); }
    else if (mk) { for (let n = 0; n < few; n++) part(X, Y, Z, rr(-1.5, 1.5), rr(-1.5, 1.5), rr(.3, 2.2), rr(.5, 1.3), shade(mk.k ? 'stain' : 'brass', rr(.5, .9)), rr(.025, .06), 7); }
    else if (fk) { fuHit.set(fk, (fuHit.get(fk) || 0) + DM * fo(ht) * pow); chips(fk, X - cos(a) * .05, Y - sin(a) * .05, Z, a, few); }
    else if (ck) { // 자동차
      const [u, v] = toCar(ck, X, Y), q = carHit.get(ck) || { d: 0, p: [] }; q.d += DM * fo(ht); q.p.push([u, v, Z]); carHit.set(ck, q);
      for (let n = 0; n < few; n++) part(X - cos(a) * .05, Y - sin(a) * .05, Z, -cos(a) * rr(1, 4) + rr(-2, 2), -sin(a) * rr(1, 4) + rr(-2, 2), rr(-1, 3), rr(.15, .45), shade('fire', rr(.5, 1)), .025, 7);
    } else if (h.c >= 0) {
      const bx = X - cos(a) * .06, by = Y - sin(a) * .06; near = near || [X, Y, h.g];
      if (stage === 8) { flesh.set(h.c, (flesh.get(h.c) || 0) + WP * fo(h.t) * pow); bleed(bx, by, Z, few + 1, a, .8); }
      else if (h.g === 6) { const T = timber.get(h.c) || { d: 0, n: 0, t: h.t }; T.d += WP * fo(h.t) * pow; T.n++; timber.set(h.c, T); for (let n = 0; n < few + 1; n++) part(bx, by, Z, -cos(a) * rr(.5, 2.6) + rr(-1, 1), -sin(a) * rr(.5, 2.6) + rr(-1, 1), rr(-.3, 2), rr(.5, 1.5), shade(random() < .5 ? 'floor' : 'wood', rr(.3, .8)), rr(.025, .06)); }
      else if (h.g === 7) { racks.set(h.c, (racks.get(h.c) || 0) + WP * fo(h.t) * pow); rackChips(h.c, bx, by, Z, a, few + 1); }
      else if (doorish(h.c)) { const f = fo(h.t) * pow; touched.add(wound(h.c, h.s, h.u, h.v, (.35 + f * .65) * (.7 + random() * .5) * (ak ? 1.9 : .55))); wallHp[h.c] -= WP * f; if (wallHp[h.c] <= 0) broke.add(h.c); for (let n = 0; n < few; n++) part(bx, by, Z, -cos(a) * rr(.5, 2.4) + rr(-1, 1), -sin(a) * rr(.5, 2.4) + rr(-1, 1), rr(-.5, 2), rr(.4, 1.2), shade(h.g === 5 ? 'wood' : random() < .5 ? 'grey' : 'wall', rr(.5, .95)), rr(.025, .06)); if (ak || random() < .5) part(bx, by, Z, 0, 0, .15, rr(.3, .7), shade('grey', .75), .13, 0, 0, 1); }
      else { if (h.g === 2 && !G.told.conc) { G.told.conc = 1; say(stage === 2 ? '기둥과 외벽은 부서지지 않는다. 몸을 숨기기 좋다.' : '콘크리트 외벽은 부서지지 않는다.'); } for (let n = 0; n < few; n++) part(bx, by, Z, -cos(a) * rr(1, 4) + rr(-2, 2), -sin(a) * rr(1, 4) + rr(-2, 2), rr(-1, 3), rr(.15, .45), hint[h.c] ? shade('grey', rr(.5, .9)) : shade('fire', rr(.5, 1)), .025, 7); if (hint[h.c]) { tellHint(); near[2] = 2; } }
    } else if (h.t < 40) part(X, Y, stage === 6 ? max(Z, .03) : clamp(Z, .03, HC - .05), rr(-.4, .4), rr(-.4, .4), rr(-.2, .6), .5, shade('floor', .6), .07, 3);
  }
  for (const w of touched) repaint(w); if (near) stage === 8 ? sfx.squish(near[0], near[1]) : sfx.wall(near[0], near[1], near[2] === 2); for (const [c, d] of flesh) hurtFlesh(c, d);
  if (touched.size && !broke.size && !hurtE.size && !G.told.wall) { G.told.wall = 1; say([...touched].some(w => w.door) ? (stage === 7 ? '붉은 문이 부서지고 있다. 조금만 더 쏘자.' : '잠긴 문이다. 몇 번 더 쏘면 부서진다.') : '벽이 패였다. 가까이서 계속 쏘면 뚫을 수 있다.'); }
  for (const c of broke) breakWall(c);
  for (const [c, T] of timber) chop(c, ak ? T.d : axe(c, T)); for (const m of mushHit) burst(m); for (const [c, d] of racks) hurtRack(c, d);
  for (const [f, d] of fuHit) hurtFu(f, d);
  for (const [c, q] of carHit) { sfx.metal(c.x, c.y); hurtCar(c, q.d, q.p); }
  if (hurtE.size || carHit.size || fuHit.size) { G.stats.hits++; G.mark = .16; } for (const [e, d] of hurtE) hurt(e, d, 1);
  if (flowCell < 0) reflow(); for (const e of G.en) if (e.st === 'idle' && !e.wake && flow[(e.y | 0) * N + (e.x | 0)] < (e.guard ? 8 : stage === 6 ? 14 : 19)) e.wake = rr(.2, 1.2); // 총소리에 반응
  if (ak && !G.ak) tossAk();
}
function tossAk() { // 빈 AK는 던져 버리고 다시 샷건을 든다
  const c = cos(G.a), n = sin(G.a); G.act = 'swap'; G.actT = 0; G.cool = .62; G.buf = 0; G.it.push({ k: 'junk', x: G.x + c * .5, y: G.y + n * .5, z: .9, vz: 1.6, vx: c * 2.6 - n * .9, vy: n * 2.6 + c * .9, t: 0 }); sfx.toss(); say('AK-47의 총알이 떨어졌다. 다시 샷건을 든다.');
}
function goo(e, x, y, z, n) { for (let k = 0; k < n; k++) e.k >= 7 ? part(x + rr(-.15, .15), y + rr(-.15, .15), z + rr(-.2, .2), rr(-1.9, 1.9), rr(-1.9, 1.9), rr(-.2, 2.6), rr(.6, 1.7), e.k === 8 && random() < .5 ? shade('grey', rr(.5, 1)) : shade(random() < .75 ? 'red' : 'wall', rr(.1, .8)), rr(.03, .09), 8, .05) : e.k >= 5 ? part(x, y, z, rr(-1.6, 1.6), rr(-1.6, 1.6), rr(-.3, 2.4), rr(.6, 1.6), e.k === 5 ? shade(random() < .5 ? 'red' : 'wood', rr(.05, .4)) : shade('grey', rr(.75, 1)), rr(.02, .06), e.k === 5 ? 8 : 2, .1) : e.k === 4 ? part(x + rr(-.2, .2), y + rr(-.2, .2), z + rr(-.3, .3), rr(-.7, .7), rr(-.7, .7), rr(-.1, .7), rr(.5, 1.3), shade('stain', rr(.02, .12)), rr(.08, .2), -.2, 0, 1) : e.k === 2 || e.k === 3 ? part(x, y, z, rr(-1.6, 1.6), rr(-1.6, 1.6), rr(0, 2.6), rr(.5, 1.5), shade(random() < .5 ? 'pale' : 'stain', rr(.1, .7)), rr(.03, .09), 8, .1) : e.k ? part(x, y, z, rr(-2, 2), rr(-2, 2), rr(0, 3), rr(.3, .9), random() < .5 ? shade('glow', rr(.6, 1)) : shade('fire', rr(.4, 1)), rr(.02, .05), 8, .4) : part(x, y, z, rr(-1.4, 1.4), rr(-1.4, 1.4), rr(0, 2.4), rr(.6, 1.6), shade('stain', rr(.05, .5)), rr(.03, .08), 8, 0); }
function hurt(e, d, kb, src = G) {
  if (net.on && !net.mine(e)) return net.hit(e, d, src);
  if (e.k === 5 && G.dk > .5) { e.hitT = .05; sfx.thud(e.x, e.y); if (!G.told.daySc) { G.told.daySc = 1; say('낮의 허수아비는 상처를 입지 않는다.'); } return; }
  const T0 = TYPES[e.k], a = atan2(e.y - src.y, e.x - src.x); if (d > 18) { e.sk = 0; e.run = 0; } e.hp -= d; e.hitT = .1; e.vx += cos(a) * kb * d * .055; e.vy += sin(a) * kb * d * .055; if (e.k === 7) e.vx = e.vy = 0;
  if (e.hp > 0) { if (e.k === 8 && e.st === 'wind' || e.k === 7 && (e.st === 'wind' || e.st === 'hit')) return; if (d > 16 || e.k && e.k < 4 || e.k === 6) { e.st = 'pain'; e.t = e.k ? .3 : .26; } else if (e.st === 'idle') e.st = 'chase'; voice(e, 1.5); return; }
  kill(e);
}
function kill(e) {
  const T0 = TYPES[e.k], luck = stage === 6 ? MART.special : e.k === 7 ? 9 : 1, by = net.on ? net.by || e.by || net.me : 0; // 특수 총기: 마트에서는 조금 더 잘 나온다
  const n = random() < T0.drop ? T0.n : 0, sp = random() < (e.k === 3 ? AK.wormDrop : AK.drop) * luck ? 'ak' : stage !== 7 && random() < (e.k === 3 ? FLAME.wormDrop : FLAME.drop) * luck ? 'ft' : ''; if (net.on) net.killed(e, by, n, sp); fallen(e, by === net.me || !net.on, n, sp);
}
function fallen(e, mine, n, sp) { // 쓰러진 적. 떨어진 물건은 사람마다 따로 줍는다
  const T0 = TYPES[e.k]; e.hp = min(e.hp, 0); e.st = 'die'; e.t = 0; sfx.die(e.x, e.y, e.k); goo(e, e.x, e.y, flying(e) ? e.z : T0.h * .6, flying(e) ? 7 : 22); if (e.k === 7) queenFell(e, mine); if (e.k === 8) e.voc?.stop(.12); if ((stage < 3 || stage >= 5) && e.k !== 6) splat(e.x, e.y, e.k === 1 ? .45 : e.k === 7 ? 1.7 : .8, e.k === 1 ? 'steel' : e.k > 6 ? 'red' : 'stain', e.k === 1 ? .12 : .1);
  if (mine) { G.stats.kills++; const h0 = G.hp; G.hp = min(100, G.hp + T0.heal); G.healN = round(G.hp - h0); if (G.healN > 0) { G.heal = 1; sfx.heal(); } }
  if (n || (G.ammo === 0 && !G.it.some(i => i.k === 'shell'))) G.it.push({ k: 'shell', n: n || T0.n, x: e.x, y: e.y, z: .5, vz: 2.4, t: random() * 9 });
  if (sp && !G.it.some(i => i.k === sp)) G.it.push({ k: sp, x: e.x, y: e.y, z: .5, vz: 3, t: 0 });
}
function hurtMe(d, from) {
  if (G.hp <= 0) return; if (!from) { G.hp -= d; G.pain = min(1, G.pain + .22 + d * .03); if (G.hp <= 0) { G.hp = 0; G.dieT = .001; sfx.lose(); } return; } G.hp -= d; G.pain = min(1, G.pain + .35 + d * .03); G.shake = max(G.shake, .4); const a = atan2(G.y - from.y, G.x - from.x); G.vx += cos(a) * 3.4; G.vy += sin(a) * 3.4; sfx.hurt();
  if (G.hp <= 0) { G.hp = 0; G.dieT = .001; sfx.lose(); }
}

/* ===== 갱신 ===== */
function reflow() { flowCell = (G.y | 0) * N + (G.x | 0); bfs(flow, G.x | 0, G.y | 0); }
function wayClear(x0, y0, x1, y1, r = .4) { // 몸통 폭만큼 비어 있는 직선 길인가
  const d = hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / d * r, ny = (x1 - x0) / d * r; if (!clearLine(x0 + nx, y0 + ny, x1 + nx, y1 + ny, 0, 0) || !clearLine(x0 - nx, y0 - ny, x1 - nx, y1 - ny, 0, 0)) return false;
  for (let t = .4; t < d - .3; t += .5) if (blk[(y0 + (y1 - y0) * t / d | 0) * N + (x0 + (x1 - x0) * t / d | 0)]) return false; return true;
}
function chaseFace(e, dt, see, d) { // 페이스 리스: 곧게 갈수록 겹겹이 빨라지고, 빠를수록 잘 꺾지 못한다
  if ((e.plan -= dt) < 0) {
    e.plan = .14;
    if (see && wayClear(e.x, e.y, G.x, G.y)) { e.tx = G.x; e.ty = G.y; }
    else { // 길을 따라 가장 멀리 곧게 갈 수 있는 곳
      let cx = e.x | 0, cy = e.y | 0; e.tx = G.x; e.ty = G.y;
      for (let n = 0; n < 16; n++) {
        const c = cy * N + cx; let b = flow[c] < 0 ? 9999 : flow[c], nx = -1, ny = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { if (!i && !j) continue; const f = flow[c + i + j * N]; if (f < 0 || f >= b || i && j && (solid(cx + i, cy) || solid(cx, cy + j) || blk[c + i] || blk[c + j * N])) continue; b = f; nx = cx + i; ny = cy + j; }
        if (nx < 0 || n && !wayClear(e.x, e.y, nx + .5, ny + .5)) break; cx = nx; cy = ny; e.tx = cx + .5; e.ty = cy + .5;
      }
    }
  }
  const diff = wrap(atan2(e.ty - e.y, e.tx - e.x) - e.hd), tr = 6.5 / (1 + e.sk * .5); e.hd = wrap(e.hd + clamp(diff, -tr * dt, tr * dt));
  if (abs(diff) < .14) { if ((e.run += dt) > RUSH.every && e.sk < RUSH.max) { e.run = 0; e.sk = floor(e.sk) + 1; if (e.sk > 1) sfx.rush(e.x, e.y, e.sk); } }
  else if (abs(diff) > .34) { e.run = 0; e.sk = max(0, e.sk - dt * 6); }
  return TYPES[2].sp + floor(e.sk) * RUSH.add;
}
function slide(o, dx, dy, r) {
  if (stage === 8) return gutSlide(o, dx, dy, r); if (stage === 5) return woodSlide(o, dx, dy, r); if (stage === 6 && o === G) return martSlide(dx, dy, r);
  const ok = (x, y) => !(solid(x - r, y - r) || solid(x + r, y - r) || solid(x - r, y + r) || solid(x + r, y + r));
  if (!ok(o.x, o.y)) { o.x += ((o.x | 0) + .5 - o.x) * .2; o.y += ((o.y | 0) + .5 - o.y) * .2; return; } // 벽에 끼면 칸 가운데로
  if (ok(o.x + dx, o.y)) o.x += dx; if (ok(o.x, o.y + dy)) o.y += dy;
}
function splashAt(n) { sfx.splash(); for (let k = 0; k < n; k++) part(G.x + cos(G.a) * .5 + rr(-.3, .3), G.y + sin(G.a) * .5 + rr(-.3, .3), max(.03, stage === 8 ? G.wl : 0), rr(-1, 1), rr(-1, 1), rr(1, 2.4), rr(.25, .5), shade(bileUp() ? 'brass' : stage === 8 ? 'red' : 'steel', rr(.5, .95)), rr(.02, .04), 9, 0); }
function update(dt) {
  G.t += dt; const dead = G.dieT > 0;
  for (const k of ['cool', 'buf', 'mark', 'jb']) G[k] = max(0, G[k] - dt);
  G.flash = max(0, G.flash - dt * 9); G.kick = max(0, G.kick - dt * 4.2); G.shake = max(0, G.shake - dt * 1.9); G.pain = max(0, G.pain - dt * 1.7); G.gold = max(0, G.gold - dt * 3); G.heal = max(0, G.heal - dt * .9); G.black = max(0, G.black - dt);
  /* 플레이어 */
  if (!dead) {
    let f = 0, s = 0; if (keys.has('KeyW') || keys.has('ArrowUp')) f++; if (keys.has('KeyS') || keys.has('ArrowDown')) f--; if (keys.has('KeyE')) s++; if (keys.has('KeyQ')) s--; f -= joy.y;
    const l = hypot(f, s); if (l > 1) { f /= l; s /= l; }
    // A·D와 스틱 좌우는 시선 회전. 짧게 누르면 조금만 돌도록 서서히 빨라진다
    let turn = 0; if (keys.has('ArrowRight') || keys.has('KeyD')) turn++; if (keys.has('ArrowLeft') || keys.has('KeyA')) turn--; turn = clamp(turn, -1, 1) + (abs(joy.x) > .22 ? Math.sign(joy.x) * (abs(joy.x) - .22) / .78 : 0);
    G.tv += (turn * PLAYER.turn * (.6 + sens * .08) - G.tv) * (1 - Math.exp(-dt * (turn ? 9 : 22)));
    // 점프와 앉기
    const duck = (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyC') || duckBtn) && !(stage === 8 && G.wl > .3); /* 소화액 속에서는 앉을 수 없다 */ G.cr += ((duck ? 1 : 0) - G.cr) * (1 - Math.exp(-dt * 13)); G.land = max(0, G.land - dt * 5);
    if (duck && !G.told.duck) { G.told.duck = 1; say('앉으면 느려지지만 적이 늦게 알아챈다.'); }
    if (stage === 6) martGround(dt, f); const air = G.z > G.gz;
    if (G.jb > 0 && !air) { G.jb = 0; G.vz = PLAYER.jump * (bileUp() ? .7 : 1); G.z = G.gz + .001; if (stage === 6 && onTramp()) boing(MART.spring); else sfx.jump(); if (!G.told.jump) { G.told.jump = 1; say('뛰어오르면 스파이더의 낮은 공격을 피할 수 있다.'); } }
    if (G.z > G.gz && !G.climb) { G.vz -= 11 * dt; G.z += G.vz * dt; if (G.z <= G.gz) { if (G.vz < -5) G.shake = max(G.shake, .4); G.z = G.gz; G.vz = 0; G.land = 1; if (stage === 6 && onTramp()) boing(keys.has('Space') || jumpHold ? MART.spring : MART.bounce); else stage === 3 || stage === 4 || bileUp() || wetAt(G.x, G.y) ? splashAt(14) : (stage === 5 && sfx.leaf(), sfx.land()); } }
    G.a = wrap(G.a + lookDX * .00055 * (1 + sens * .62) + G.tv * dt + (locked ? 0 : edge * 3 * dt)); lookDX = 0;
    const c = cos(G.a), n = sin(G.a), k = 1 - Math.exp(-dt * 11); const sp = PLAYER.speed * (stage < 3 || stage > 4 ? 1 : G.under ? .62 : stage === 3 ? .84 : .92) * (air ? 1 : lerp(1, PLAYER.crouch, G.cr) * (G.pit ? .62 : 1)) * (bileUp() ? lerp(1, GUT.slow, clamp(G.wl / GUT.bile * 1.5)) : 1); G.vx += ((c * f - n * s) * sp - G.vx) * k; G.vy += ((n * f + c * s) * sp - G.vy) * k;
    const x0 = G.x, y0 = G.y; slide(G, G.vx * dt, G.vy * dt, PLAYER.r); carPush(G, PLAYER.r); if (stage === 4) seaWalk(dt); const mv = hypot(G.x - x0, G.y - y0); if (G.z <= G.gz && !G.climb) { G.bob += mv * 2.05; G.stepD += mv; if (G.stepD > 1.55) { G.stepD = 0; if (stage === 5) { if (G.cr < .5) sfx.leaf(); if (random() < .6) kickLeaves(G.x, G.y, 3); } else if (stage === 3 || stage === 4 || bileUp()) { if (!G.under) { G.cr < .5 && sfx.wade(); wake(G.x, G.y); } } else if (G.pit) { stage === 6 ? (sfx.balls(), scatter(G.x, G.y, 6)) : (G.cr < .5 && sfx.wade(), foulSplash()); } else if (wetAt(G.x, G.y)) splashAt(G.cr < .5 ? 6 : 2); else if (G.cr < .5) stage === 8 ? sfx.tread() : sfx.step(); } }
    trail[(G.y | 0) * N + (G.x | 0)] = 1;
    if (mouseDown || fireBtn || keys.has('KeyP') || G.buf > 0) { if (G.cool <= 0 && G.armed) { G.buf = 0; attack(); } else if (!G.armed && G.buf > 0) { G.buf = 0; if (!G.told.bare) { G.told.bare = 1; say('맨손이다. 앞에 샷건이 떨어져 있다.'); } } }
    if (hypot(G.ex.dx + .5 - G.x, G.ex.dy + .5 - G.y) < 1.12 && G.z < 1) return stage === 8 ? (net.on ? net.escape() : win()) : descend();
    if (G.hp < 30 && (G.beatT -= dt) < 0) { G.beatT = .95; sfx.beat(); }
    if (stage !== 4 && (G.beaconT -= dt) < 0) { const R = LOOK[stage].beacon, d = hypot(G.ex.cx - G.x, G.ex.cy - G.y); G.beaconT = R ? lerp(1.5, 3, clamp(d / R)) : 2.6; if (d < (R || 17)) { sfx.beacon(G.ex.cx + .5, G.ex.cy + .5, R); if (!G.told.exit) { G.told.exit = 1; say(R ? '멀리서 신호음이 들린다. 소리가 커지는 쪽에 출구가 있다.' : '어디선가 신호음이 들린다. 출구가 가깝다.', 4.5); } } }
  } else { G.dieT += dt; if (net.on) net.watch(dt); else if (G.dieT > 1.7) return lose(); }
  if (stage !== 4 && (G.y | 0) * N + (G.x | 0) !== flowCell) reflow();
  if (stage === 3) houseTick(dt); else if (stage === 4) seaTick(dt); else if (stage === 5) woodsTick(dt); else if (stage === 6) martTick(dt); else if (stage === 7) cellarTick(dt); else if (stage === 8) gutTick(dt); flameTick(dt, dead); if (!live()) return;
  /* 무기 동작 */
  if (G.act) {
    G.actT += dt; const t = G.actT;
    if (G.act === 'fire') { if (t > .3 && !G.pumped) { G.pumped = true; sfx.pump(); const c = cos(G.a), n = sin(G.a); part(G.x + c * .5 - n * .2, G.y + n * .5 + c * .2, .86 - DUCK * G.cr + G.z, -n * 1.6 + c * .3, c * 1.6 + n * .3, 1.7, 9, shade('red', .7), .045, 8, .35); } if (t > .66) G.act = ''; }
    else if (G.act === 'melee') {
      if (t > .15 && !G.hitDone) {
        G.hitDone = true; let n = 0; for (const e of G.en) { if (e.hp <= 0) continue; const d = hypot(e.x - G.x, e.y - G.y), a = abs(wrap(atan2(e.y - G.y, e.x - G.x) - G.a)); if (d < PLAYER.reach + TYPES[e.k].r && a < .85 && (e.k !== 6 || abs(e.z - eyeZ()) < 1) && sees(e)) { n++; sfx.thud(e.x, e.y); goo(e, lerp(G.x, e.x, .8), lerp(G.y, e.y, .8), flying(e) ? e.z : min(1.3, TYPES[e.k].h * .7), 6); hurt(e, PLAYER.melee, 2.4); } }
        if (!n && stage === 3) n += clubHouse(); if (!n && stage === 5) n += clubTree(); if (!n && stage === 6) n += clubMart(); if (!n && stage === 7) n += clubCellar(); if (!n && stage === 8) n += clubGut();
        for (const c of G.cars) { const t = rayCar(c, G.x, G.y, .5, G.a, 0); if (t < 1.5 && !n) { n++; sfx.metal(c.x, c.y); hurtCar(c, PLAYER.melee); } }
        if (n) { G.mark = .16; G.shake = max(G.shake, .22); } else if (!(stage === 6 && G.z > 1) && solid(G.x + cos(G.a) * 1.1, G.y + sin(G.a) * 1.1)) { sfx.clang(); G.shake = max(G.shake, .16); }
      }
      if (t > .5) G.act = '';
    }
  }
  /* 아이템 */
  for (let i = G.it.length - 1; i >= 0; i--) {
    const it = G.it[i], fz = stage === 3 || stage === 8 ? clamp(G.wl - .04, 0, 1.7) : stage === 6 ? shelfTop(it.x, it.y) : 0; it.t += dt; if (it.z < fz) it.z = fz; if (it.z > fz || it.vz > 0) { it.vz -= 9 * dt; it.z = max(fz, it.z + it.vz * dt); if (it.z === fz) it.vz = it.vz < -1.4 ? -it.vz * .35 : 0; }
    if (it.k === 'junk') { if (it.vx || it.vy) { const nx = it.x + it.vx * dt, ny = it.y + it.vy * dt; if (solid(nx, it.y)) it.vx *= -.3; else it.x = nx; if (solid(it.x, ny)) it.vy *= -.3; else it.y = ny; if (it.z <= fz) { it.vx *= Math.exp(-dt * 9); it.vy *= Math.exp(-dt * 9); } } if (it.t > 40) G.it.splice(i, 1); continue; }
    if (dead || hypot(it.x - G.x, it.y - G.y) > .95 || stage === 6 && abs(it.z - G.z) > 1.1) continue;
    if (it.k === 'food') { eatFood(it); G.it.splice(i, 1); continue; }
    if ((it.k === 'ak' || it.k === 'ft') && (G.ak > 0 || G.ft > 0 || G.fOn > 0)) { if (!G.told.ak2) { G.told.ak2 = 1; say('이미 특수 총기를 들고 있다. 다 쓰고 나서 주울 수 있다.'); } continue; }
    if (it.k === 'ft') { G.it.splice(i, 1); G.ft = FLAME.fuel; G.act = 'raise'; G.actT = 0; G.cool = .4; G.gold = 1; sfx.pump(); sfx.pick(); say('화염방사기다! 누르고 있으면 계속 나간다. 연료는 30초.', 4.5); continue; }
    if (it.k === 'ak') { G.it.splice(i, 1); G.ak = AK.mag; G.act = 'raise'; G.actT = 0; G.cool = .4; G.gold = 1; sfx.pump(); sfx.pick(); say('AK-47이다! 60발을 연사할 수 있다. 다 쓰면 버린다.', 4); continue; }
    if (it.k === 'gun') { G.it.splice(i, 1); G.armed = true; G.ammo = MAG; G.act = 'raise'; G.actT = 0; G.cool = .5; G.gold = 1; G.black = 1.5; sfx.pump(); sfx.dark(); if (!net.on) populate(); say('샷건을 주웠다. 7발. 붉은 화살표를 따라 출구를 찾자.', 5); }
    else if (G.ammo < MAG) { const n = min(it.n, MAG - G.ammo); G.ammo += n; it.n -= n; if (!it.n) G.it.splice(i, 1); G.gold = .6; sfx.pick(); }
    else if (!G.told.full) { G.told.full = 1; say('탄창이 가득 찼다. 쏘고 나서 다시 오자.'); }
  }
  if (G.act === 'raise' && G.actT > .4 || G.act === 'swap' && G.actT > .6 || G.act === 'ak' && G.actT > .12) G.act = '';
  /* 적 */
  let hunting = 0, alive = 0;
  for (const e of G.en) {
    const T0 = TYPES[e.k]; if (e.hp > 0 && (e.k < 3 || e.k === 4)) alive++; e.hitT = max(0, e.hitT - dt); if (e.tk > 0) e.tk -= dt; e.vx *= Math.exp(-dt * 7); e.vy *= Math.exp(-dt * 7);
    if (stage > 5 && e.st === 'idle' && !e.wake && (!net.on || e.own === net.me) && (abs(e.x - G.x) > 34 || abs(e.y - G.y) > 34)) continue; // 넓은 맵에서 먼 적은 쉰다
    if (e.burn > 0) burnTick(e, dt);
    if (e.st === 'die') { e.t += dt; if (abs(e.vx) + abs(e.vy) > .05) slide(e, e.vx * dt, e.vy * dt, .2); continue; }
    if (net.on && e.own !== net.me) { net.puppet(e, dt); continue; }
    if (e.k === 3) { worm(e, dt, dead); if (e.st !== 'idle') hunting += .12; continue; }
    if (e.k >= 5) { if (e.hp > 0) (e.k === 5 ? scarecrow : e.k === 6 ? tinker : e.k === 7 ? queenTick : podTick)(e, dt, dead); continue; }
    const dx = G.x - e.x, dy = G.y - e.y, d = hypot(dx, dy), see = d < 22 && sees(e), up = aloft(e); if (e.st !== 'idle') hunting++;
    if ((e.say -= dt) < 0) { e.say = e.k === 4 ? rr(.7, 1.5) : rr(3, 8); if (d < 14 && e.k !== 2) voice(e, rr(.8, 1.1)); }
    if (e.k === 2 && e.st === 'chase' && !dead) { e.talk = (e.talk || 0) - dt; const pd = flow[(e.y | 0) * N + (e.x | 0)]; if (e.talk <= 0 && d < TALK.reach && pd >= 0 && pd < 26 && G.t - G.spoke > .5) speak(e, d); }
    if (see && d < 11 && e.st !== 'idle' && !G.told['m' + e.k]) { G.told['m' + e.k] = 1; say(stage === 8 && e.k === 4 ? '속이는 자다. 나무 상자 안에도 숨어 있다.' : T0.intro, 4); }
    let mx = 0, my = 0, sp = T0.sp;
    if (dead) { e.an += dt * 2; if (e.st !== 'idle') e.st = 'chase'; }
    else if (e.st === 'idle') {
      if (e.wake && (e.wake -= dt) <= 0) e.st = 'chase'; if (see && d < (G.cr > .5 ? 6 : 13)) { e.st = 'chase'; if (e.k !== 2) voice(e, 1.2); }
      e.t -= dt; if (e.t < 0) { e.t = rr(1.5, 4); e.dir = random() * TAU; e.go = random() < .5; } if (e.go) { mx = cos(e.dir); my = sin(e.dir); sp *= .35; } e.hd = atan2(dy, dx);
    } else if (e.st === 'pain') { if ((e.t -= dt) < 0) e.st = 'chase'; }
    else if (e.st === 'wind') { if (e.k === 1 && d > .7) { mx = dx / d; my = dy / d; sp *= .9; } if ((e.t -= dt) < 0) { e.st = 'hit'; e.t = .2; if (d < T0.range + .35 && see && !up && !(e.k === 1 && G.z - G.gz > .24)) hurtMe(T0.dmg, e); } }
    else if (e.st === 'hit') { if ((e.t -= dt) < 0) { e.st = 'rec'; e.t = T0.rec; } }
    else if (e.st === 'rec') { if ((e.k === 1 || e.k === 2) && d < 2.6) { mx = -dx / d; my = -dy / d; sp *= .55; } if ((e.t -= dt) < 0) e.st = 'chase'; }
    else if (e.k === 2) {
      e.hold = see && !up && d < T0.range + .25 && !(G.t - e.spoke >= TALK.warn && G.t - e.spoke < 5); // 말없이 덮치지 않는다: 코앞에서 멈춰 먼저 말을 건다
      if (e.hold) { if (!(G.t - e.spoke < 5)) speak(e, d); e.sk = e.run = 0; sp = 0; e.hd = atan2(dy, dx); }
      else if (see && !up && d < T0.range) { hurtMe(T0.dmg + floor(e.sk) * RUSH.hit, e); e.st = 'hit'; e.t = .2; e.vx -= dx / d * 3; e.vy -= dy / d * 3; e.sk = e.run = 0; }
      else { sp = chaseFace(e, dt, see, d); mx = cos(e.hd); my = sin(e.hd); }
    } else { // 추격
      if (see && !up && d < T0.range) { e.st = 'wind'; e.t = T0.wind; voice(e, 1.7); }
      else if (up && d < 2.4) { const w = e.hd > 0 ? 1 : -1; mx = -dy / d * w; my = dx / d * w; sp *= .45; } // 손이 닿지 않는 곳을 맴돈다
      else if (see && (stage !== 6 || wayClear(e.x, e.y, G.x, G.y, .3))) { mx = dx / d; my = dy / d; if (e.k === 1 && d > 1.6) { const w = sin(e.an * 1.7) * .75; [mx, my] = [mx - my * w, my + mx * w]; } }
      else {
        const cx = e.x | 0, cy = e.y | 0, c = cy * N + cx; let b = flow[c] < 0 ? 9999 : flow[c], tx = 0, ty = 0;
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { if (!i && !j) continue; const f = flow[c + i + j * N]; if (f < 0 || f >= b || i && j && (solid(cx + i, cy) || solid(cx, cy + j))) continue; b = f; tx = cx + i + .5 - e.x; ty = cy + j + .5 - e.y; }
        const l = hypot(tx, ty) || 1; mx = tx / l; my = ty / l;
      }
      if (d > 40) sp *= .5;
    }
    for (const o of G.en) if (o !== e && o.hp > 0) { const ax = e.x - o.x, ay = e.y - o.y, q = ax * ax + ay * ay; if (q < .6 && q > 1e-5) { const l = sqrt(q); mx += ax / l * (.78 - l) * 1.4; my += ay / l * (.78 - l) * 1.4; } }
    if (d < .62 && d > 0) { mx -= dx / d; my -= dy / d; }
    const x0 = e.x, y0 = e.y; slide(e, (mx * sp + e.vx) * dt, (my * sp + e.vy) * dt, T0.r * .8); const bump = carPush(e, T0.r * .8), gone = hypot(e.x - x0, e.y - y0); e.an += gone * (e.k === 2 ? 1.1 : e.k === 1 ? 3.6 : e.k === 4 ? 2.2 : 2.7) + dt * (e.k === 2 ? 1.2 : .4);
    if (e.k === 2 && e.st === 'chase') {
      if ((e.trT = (e.trT || 0) - dt) < 0) { e.trT = .055; e.tr.unshift([x0, y0]); e.tr.length = min(e.tr.length, 6); }
      if (!e.hold && gone < sp * dt * .3) { // 들이받으면 가속이 풀리고 잠깐 멈칫한다
        if (e.sk >= 3) { sfx.thud(e.x, e.y); if (d < 9) G.shake = max(G.shake, .22); if (bump) { if (bump.m) hurtFu(bump, floor(e.sk) * 5); else { sfx.metal(bump.x, bump.y); hurtCar(bump, floor(e.sk) * 7); } } e.st = 'pain'; e.t = .85; e.vx -= cos(e.hd) * 2; e.vy -= sin(e.hd) * 2; goo(e, e.x + cos(e.hd) * .5, e.y + sin(e.hd) * .5, .8, 5); } e.sk = e.run = 0;
      }
    }
    if (e.st === 'idle' && e.go && hypot(e.x - x0, e.y - y0) < sp * dt * .4) e.t = 0;
  }
  if (G.en.length > (stage === 6 ? 460 : stage === 3 || stage >= 7 ? 120 : 70) * (net.on ? 2 : 1)) { const i = G.en.findIndex(e => e.st === 'die' && e.t > (e.k === 3 ? 2 : 5) && hypot(e.x - G.x, e.y - G.y) > 8); if (i >= 0) G.en.splice(i, 1); }
  if (stage < 4 && G.armed && !dead && (G.spawnT -= dt) < 0) { G.spawnT = (stage === 2 ? rr(6, 11) : rr(9, 15)) * net.slow(); if (hunting < 4 && alive < mob(stage === 2 ? 32 : 46)) { if (stage === 3) { if (random() < .5) spawnNear(0, 12, 26); else swarmNear(); } else if (stage === 2) spawnNear(2); else if (random() < .55) spawnNear(0); else { spawnNear(1); if (random() < .5) spawnNear(1); } } }
  /* 자동차, 폭발, 물방울 */
  for (const k of G.cars) {
    k.hitT = max(0, k.hitT - dt); k.t += dt; if (k.fuse && !k.dead && (k.fuse -= dt) <= 0) explode(k);
    const q = k.hp / CARS.hp, fire = k.dead ? k.t < 16 : q < .3, smoke = k.dead ? k.t < 26 : q < .62; if (!smoke || hypot(k.x - G.x, k.y - G.y) > 24) continue; const h = k.dead ? rr(-1.2, 1.2) : rr(.8, 1.4), w = rr(-.4, .4), x = k.x + h * k.c - w * k.s, y = k.y + h * k.s + w * k.c;
    if (random() < dt * 9) part(x, y, .8, rr(-.2, .2), rr(-.2, .2), rr(.4, .9), rr(1, 2), shade('grey', rr(.1, .3)), rr(.16, .34), -.1, 0, 1);
    if (fire && random() < dt * 34) part(x, y, rr(.6, .85), rr(-.25, .25), rr(-.25, .25), rr(.7, 1.7), rr(.25, .6), shade('fire', rr(.25, 1)), rr(.05, .13), -.6);
  }
  for (const o of G.fx) o.t += dt; G.fx = G.fx.filter(o => o.t < .72); for (const o of G.glow) o.t += dt; G.glow = G.glow.filter(o => o.t < 16);
  if ((stage === 2 || stage >= 7) && (G.dripT -= dt) < 0) { G.dripT = rr(.8, stage >= 7 ? 2.2 : 4); sfx.drip(); }
  /* 입자 */
  for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; if ((p.t -= dt) < 0) { parts.splice(i, 1); continue; } p.vz -= p.g * dt; const nx = p.x + p.vx * dt, ny = p.y + p.vy * dt, mt = stage === 6, bk = p.hot ? -.05 : -.3; if (mt ? tall(nx, p.y) > p.z : solid(nx, p.y)) p.vx *= bk; else p.x = nx; if (mt ? tall(p.x, ny) > p.z : solid(p.x, ny)) p.vy *= bk; else p.y = ny; p.z += p.vz * dt; const fz = mt ? shelfTop(p.x, p.y) : 0; if (p.z < fz + p.s * .5 && stage !== 4) { p.z = fz + p.s * .5; if (p.vz < 0) { p.vz = abs(p.vz) > .5 ? -p.vz * p.b : 0; p.vx *= .55; p.vy *= .55; } } if (p.z > HC - .02 && (stage < 4 || stage >= 7)) { p.z = HC - .02; p.vz = 0; } if (p.st) p.s += dt * .25 * p.st; }
  /* 형광등 깜빡임 */
  if (stage === 8) { for (const l of lamps) if (l.kind === 1) l.v = .62 + .38 * sin(G.t * 1.7 + l.ph); } else for (const l of lamps) if (l.kind === 1 && (l.t -= dt) < 0) { l.v = l.v > .5 ? (random() < .5 ? .08 : .4) : 1; l.t = l.v > .5 ? (random() < .55 ? rr(.03, .14) : rr(.6, 3.5)) : rr(.03, .16); }
}

/* ===== 화면 그리기 ===== */
function resize() {
  const w = max(200, innerWidth), h = max(200, innerHeight); safeT = parseFloat(getComputedStyle($('safe')).paddingTop) || 0; { const dp = max(1, min(4, devicePixelRatio || 1)), k = sqrt(w * h / (matchMedia('(pointer: coarse)').matches ? 52000 : 62000)) * 1.17 ** coarse; scale = max(1, round(min(k, w / (coarse ? 146 : 164), h / (coarse ? 124 : 140)) * dp) / dp); } /* 픽셀 하나가 실제 화면 점의 정수배가 되게 */ W = ceil(w / scale); H = ceil(h / scale); { const st = document.documentElement.style, s = ceil(safeT / scale); st.setProperty('--hud', ceil((28 + s) * scale) + 'px'); st.setProperty('--hud2', ceil((51 + s) * scale) + 'px'); }
  cv.width = W; cv.height = H; cv.style.width = W * scale + 'px'; cv.style.height = H * scale + 'px'; img = cx2.createImageData(W, H); out = new Uint32Array(img.data.buffer); zb = new Float32Array(W * H); pb = new Uint8Array(W * H); colD = new Float32Array(W); topY = new Int16Array(W); botY = new Int16Array(W); focal = max(min(H * .92, W * .72), H * .5);
}
addEventListener('resize', () => { resize(); if (mode !== 'play') frame0(); });
let coarse = 0, workT = 6, slowT = 0, fastT = 0; const coarseOf = {}, backs = {}; // 한 화면을 만드는 데 걸리는 시간이 길면 굵은 픽셀로, 넉넉해지면 다시 곱게(레벨마다 따로 기억)
const setCoarse = k => { coarse = k; slowT = fastT = 0; workT = 8; resize(); };
function pace(ms, dt) {
  if (ms > 120 || dt <= 0) return; workT += (ms - workT) * .06; slowT = workT > 12.5 ? slowT + dt : max(0, slowT - dt * 2); fastT = coarse && workT < 5.5 ? fastT + dt : 0;
  if (slowT > 1.6 && coarse < 3) { coarseOf[stage] = coarse + 1; setCoarse(coarse + 1); } else if (fastT > 6 && (backs[stage] || 0) < 3) { backs[stage] = (backs[stage] || 0) + 1; coarseOf[stage] = coarse - 1; setCoarse(coarse - 1); }
}
const repace = () => { const k = coarseOf[stage] || 0; slowT = fastT = 0; workT = 6; if (k !== coarse) setCoarse(k); };
let VW = null, stamp = 0; const vis = new Int32Array(NN); // 이번 화면에서 광선이 지나간 칸
const hT = new Int32Array(8), hD = new Float32Array(8), hU = new Int32Array(8), hL = new Float32Array(8);
function wallPass(cam, dirx, diry, plx, ply, att, fl) { // 광선으로 벽 찾기
  const px = cam.x, py = cam.y, cz = cam.z, hor = cam.hor, gl = cam.gl;
  for (let x = 0; x < W; x++) {
    const k = (x + .5) / W * 2 - 1, rx = dirx + plx * k, ry = diry + ply * k; let cx = px | 0, cy = py | 0, prev = grid[cy * N + cx]; const sx = rx > 0 ? 1 : -1, sy = ry > 0 ? 1 : -1, ax = min(1e9, abs(1 / rx)), ay = min(1e9, abs(1 / ry));
    let tx = (sx > 0 ? cx + 1 - px : px - cx) * ax, ty = (sy > 0 ? cy + 1 - py : py - cy) * ay, n = 0;
    for (let g = 0; g < 140 && n < 7; g++) {
      let t, s; if (tx < ty) { t = tx; tx += ax; cx += sx; s = rx > 0 ? 0 : 1; } else { t = ty; ty += ay; cy += sy; s = ry > 0 ? 2 : 3; }
      const c = cy * N + cx, q = grid[c]; if (!q) { prev = 0; vis[c] = stamp; continue; } if (q === 4) { vis[c] = stamp; if (prev === 4) continue; } prev = q; if (t < 18) seen[c] = 1;
      const hx = px + rx * t, hy = py + ry * t, id = face[c * 4 + s]; let u = s < 2 ? hy - floor(hy) : hx - floor(hx); if (s === 1 || s === 2) u = 1 - u;
      const li = ((hy - (s > 1 ? sy * .09 : 0)) * LS | 0) * LN + ((hx - (s < 2 ? sx * .09 : 0)) * LS | 0);
      hT[n] = id; hD[n] = max(t, .02); hU[n] = min(31, u * 32 | 0) * TH; hL[n] = (min(1.12, lm[li] || 0) * gl * att(t) * (s > 1 ? .86 : 1) + fl(t)) * LV; n++; if (!holed[id]) break;
    }
    topY[x] = botY[x] = hor; colD[x] = n ? hD[n - 1] : 60;
    for (let i = n - 1; i >= 0; i--) {
      const d = hD[i], y0 = hor - (HC - cz) * focal / d, y1 = hor + cz * focal / d, st = TH / (y1 - y0), ys = max(0, ceil(y0 - .5)), ye = min(H, ceil(y1 - .5)), tex = texs[hT[i]], uo = hU[i], L = hL[i]; let v = (ys + .5 - y0) * st;
      if (i === n - 1) { topY[x] = ys; botY[x] = ye; }
      for (let y = ys, o = ys * W + x; y < ye; y++, o += W, v += st) { const c = tex[uo + (v | 0)]; if (!c) continue; const l = L + BAY[(x & 3) + ((y & 3) << 2)] | 0; out[o] = cmap[(l > LV ? LV : l) * 256 + c]; zb[o] = d; }
    }
  }
}
function floorPass(cam, dirx, diry, plx, ply, att, fl, wet) { // 바닥과 천장
  const hor = cam.hor, cz = cam.z, W1 = 1 - 1 / W, w1 = G.t * 228.2, w2 = -G.t * 179.3, foul = stage === 7;
  for (let y = 0; y < H; y++) {
    const fr = y + .5 > hor, d = fr ? cz * focal / (y + .5 - hor) : (HC - cz) * focal / (hor - y - .5); if (d > 60) continue;
    const wx = cam.x + d * (dirx - plx * W1), wy = cam.y + d * (diry - ply * W1), ix = d * plx * 2 / W, iy = d * ply * 2 / W, A = att(d) * cam.gl * LV, F = fl(d) * LV;
    if (!fr) ceilRow(y, wx, wy, ix, iy, A * .93, F, cam.gl, LOOK[stage]); else if (wet) wetRow(y, d, wx, wy, ix, iy, A, F, cam, LOOK[stage].floor, w1, w2, foul); else floorRow(y, wx, wy, ix, iy, A, F, LOOK[stage].floor);
  }
}
function floorRow(y, wx, wy, ix, iy, A, F, tex) {
  const br = (y & 3) << 2, w = W; for (let x = 0, o = y * w; x < w; x++, o++, wx += ix, wy += iy) {
    if (zb[o] < 1e8 || y < botY[x]) continue; const t = floorT[(wy | 0) * N + (wx | 0)], p = t ? t[((wy * 32 & 31) << 5) + (wx * 32 & 31)] : tex[((wy * 32 & 63) << 6) + (wx * 32 & 63)]; let l = (lm[(wy * LS | 0) * LN + (wx * LS | 0)] || 0) * A + F + BAY[(x & 3) + br] | 0; if (l > LV) l = LV; out[o] = cmap[l * 256 + (p || 1)];
  }
}
function ceilRow(y, wx, wy, ix, iy, A, F, gl, LK) {
  const br = (y & 3) << 2, w = W; for (let x = 0, o = y * w; x < w; x++, o++, wx += ix, wy += iy) {
    if (zb[o] < 1e8 || y >= topY[x]) continue; const c = (wy | 0) * N + (wx | 0), q = lampAt[c], p = (q ? lampTex(lamps[q - 1], gl, LK) : ceilC[c] || LK.ceil)[((wy * 32 & 31) << 5) + (wx * 32 & 31)]; let l = (lm[(wy * LS | 0) * LN + (wx * LS | 0)] || 0) * A + F + BAY[(x & 3) + br] | 0; if (l > LV) l = LV; out[o] = cmap[l * 256 + (p || 1)];
  }
}
const lampTex = (lp, gl, LK) => lp.kind < 2 && lp.v * gl > .3 ? lp.on || LK.on : lp.off || LK.off;
function wetRow(y, d, wx, wy, ix, iy, A, F, cam, tex, w1, w2, foul) { // 물웅덩이와 폐수가 있는 바닥
  const br = (y & 3) << 2, w = W, cz = cam.z, hor = cam.hor, rk = 2.2 / (1 + d * .16); for (let x = 0, o = y * w; x < w; x++, o++, wx += ix, wy += iy) {
    if (zb[o] < 1e8 || y < botY[x]) continue; const c = (wy | 0) * N + (wx | 0); if (foul && canal[c]) { out[o] = foulWater(x, y, o, d, wx, wy, cam.x, cam.y, cz, hor, A, F, G.t); continue; }
    const t = floorT[c], ti = ((wy * 32 & 31) << 5) + (wx * 32 & 31), p = t ? t[ti] : tex[((wy * 32 & 63) << 6) + (wx * 32 & 63)], L = (lm[(wy * LS | 0) * LN + (wx * LS | 0)] || 0) * A + F, wt = wetT[c]; if (wt && wt[ti]) { out[o] = mirror(x, y, d, SN[wx * 1466.8 + w1 & 1023] * SN[wy * 1792.7 + w2 & 1023] * rk, p, L, cz, hor); pb[o] = 1; continue; }
    let l = L + BAY[(x & 3) + br] | 0; if (l > LV) l = LV; out[o] = cmap[l * 256 + (p || 1)];
  }
}
function mirror(x, y, d, rp, p, L, cz, hor) { // 물웅덩이: 반사된 시선이 닿는 벽이나 천장의 화면 위치를 찾아 비춘다
  let q = x + rp | 0; if (q < 0) q = 0; else if (q >= W) q = W - 1; const D = colD[q], zr = cz * (D - d) / d; let yr = (zr < HC ? hor + (cz - (zr > 0 ? zr : 0)) * focal / D : hor - (HC - cz) * focal / (d * (1 + HC / cz))) + rp * .5 | 0; if (yr > y - 1) yr = y - 1; if (yr < 0) yr = 0;
  const m = out[yr * W + q] | 0, l = L | 0; return (0xff000000 | (m >>> 1 & 0x7f7f7f) + (m >>> 2 & 0x3f3f3f) + (cmap[(l > LV ? LV : l) * 256 + p] >>> 2 & 0x3f3f3f)) >>> 0;
}
function render(cam) {
  const { x: px, y: py, a, z: cz, hor, flash } = cam, dirx = cos(a), diry = sin(a), pw = W / 2 / focal, plx = -diry * pw, ply = dirx * pw, gl = cam.gl;
  cam.dx = dirx; cam.dy = diry; VW = cam; vis[(py | 0) * N + (px | 0)] = ++stamp;
  // 조명
  { const src = stage === 5 ? woodLight() : lmS, R = (stage === 6 ? 43 : 48) * LS, X0 = max(0, (px * LS | 0) - R), X1 = min(LN, (px * LS | 0) + R), Y1 = min(LN, (py * LS | 0) + R); for (let y = max(0, (py * LS | 0) - R); y < Y1; y++) lm.set(src.subarray(y * LN + X0, y * LN + X1), y * LN + X0); }
  if (stage === 4) return seaScene(cam, dirx, diry); for (const l of lamps) if (l.kind === 1 && l.v > .02 && abs(l.x - px) < 30 && abs(l.y - py) < 30) addLamp(lm, l, l.v);
  for (const { l, t } of G.glow) addLamp(lm, l, t < .6 ? .5 + 2.2 * (1 - t / .6) : (.34 + .16 * sin(t * 23) * sin(t * 9)) * clamp((16 - t) / 6));
  for (const e of G.en) if (e.k === 1 && e.hp > 0 && hypot(e.x - px, e.y - py) < 16) { const R = 2.3, f = .5 + .25 * sin(e.an * 9), x0 = max(0, (e.x - R) * LS | 0), x1 = min(LN - 1, (e.x + R) * LS | 0), y0 = max(0, (e.y - R) * LS | 0), y1 = min(LN - 1, (e.y + R) * LS | 0); for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const q = hypot((i + .5) / LS - e.x, (j + .5) / LS - e.y); if (q < R) lm[j * LN + i] += f * (1 - q / R); } }
  flameLight();
  const LK = LOOK[stage], att = d => 1 / (1 + LK.att * d * d), fl = d => flash * .85 / (1 + .05 * d * d) + LK.near / (1 + LK.reach * d * d), wet = stage === 2 || stage >= 7, tm = G.t;
  zb.fill(1e9); if (wet) pb.fill(0);
  if (stage === 8) gutBack(cam, dirx, diry, plx, ply, att, fl); else if (stage === 6) martBack(cam, dirx, diry, fl); else if (stage === 5) woodsBack(cam, dirx, diry, fl); else {
  wallPass(cam, dirx, diry, plx, ply, att, fl); floorPass(cam, dirx, diry, plx, ply, att, fl, wet);
  }
  if (G.cars.length) { const cl = []; for (const k of G.cars) { const d = (k.x - px) * dirx + (k.y - py) * diry; if (d > -2.2 && d < 36) { cl.push([k, d]); if (!k.seen && d > 0 && d < 15 && clearLine(px, py, k.x, k.y)) k.seen = true; } } cl.sort((a, b) => a[1] - b[1]); if (wet) for (let i = cl.length - 1; i >= 0; i--) if (cl[i][1] < 16) drawCar(cl[i][0], cam, dirx, diry, att, fl, true); for (const [k] of cl) drawCar(k, cam, dirx, diry, att, fl, false); }
  if (stage === 6) for (const f of G.deco) { const dx = f.x - px, dy = f.y - py, d = dx * dirx + dy * diry; if (d > -1.5 && d < 30) drawMesh(f, cam, dirx, diry, min(1.1, lm[(f.y * LS | 0) * LN + (f.x * LS | 0)] || 0) * LV); }
  if (withFu()) for (const f of G.near) { const dx = f.x - px, dy = f.y - py, d = dx * dirx + dy * diry; if (d > -1.2 && d < 24) drawMesh(f, cam, dirx, diry, (min(1.1, lm[(f.y * LS | 0) * LN + (f.x * LS | 0)] || 0) * gl * att(d) + fl(max(.4, d))) * LV); }
  // 3) 적·아이템·입자
  const L = []; const push = o => { const dx = o.x - px, dy = o.y - py, d = dx * dirx + dy * diry; if (d > .12 && d < 45) L.push({ o, d, s: -dx * diry + dy * dirx, g: 0 }); };
  for (const e of G.en) if (e.k === 2 && e.st === 'chase' && e.sk >= 2) for (let i = 1; i < min(e.tr.length, 1 + e.sk * .7); i++) { const dx = e.tr[i][0] - px, dy = e.tr[i][1] - py, d = dx * dirx + dy * diry; if (d > .6 && d < 45) L.push({ o: e, d: d + .02 * i, s: -dx * diry + dy * dirx, g: .5 - i * .08 }); } // 잔상
  G.fx.forEach(push);
  for (const e of G.en) if (e.k === 3) wormPush(e, L, px, py, dirx, diry); else push(e); G.it.forEach(push); if (net.on) net.here().forEach(push); if (stage === 5) woodsPush(L, px, py, dirx, diry); parts.forEach(push); L.sort((p, q) => q.d - p.d);
  for (const { o, d, s, g, i: si } of L) {
    const sx = W / 2 + s * focal / d, li = lm[(o.y * LS | 0) * LN + (o.x * LS | 0)] || 0; let l = (min(1.12, li) * gl * att(d) + fl(d)) * LV;
    if (o.wd) { woodsSprite(o, sx, d, l, cz, hor); continue; }
    if (o.mate) { net.paint(o, sx, d, l, cz, hor, px, py, wet); continue; }
    if (o.seg) { wormDraw(o, si, d, l); continue; }
    if (o.life) { // 입자
      if (o.hot) { const u = o.t / o.life; o.c = u > .3 ? shade('fire', (u - .2) * 1.3) : shade('grey', .06 + u * .4); l = LV; }
      const r = o.s * focal / d / 2, y = hor + (cz - o.z) * focal / d, x0 = max(0, round(sx - r)), x1 = min(W, max(round(sx + r), round(sx - r) + 1)), y0 = max(0, round(y - r)), y1 = min(H, max(round(y + r), round(y - r) + 1)), col = cmap[(clamp(l, 0, LV) | 0) * 256 + o.c], th = o.st ? o.t / o.life * (o.hot ? 1.35 : .7) : 2;
      for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const q = j * W + i; if (zb[q] > d && (!o.st || BAY[(i & 3) + ((j & 3) << 2)] < th && (i - sx) ** 2 + (j - y) ** 2 < r * r)) { out[q] = col; if (stage === 3 || stage >= 5) zb[q] = d; } } continue;
    }
    let sp, ppu, z = o.z || 0;
    if (o.fx) { drawSprite(SPR['ex' + min(6, floor(o.t / .1))], sx, hor + (cz - (z - 2.5)) * focal / d, focal / d / 16, LV * .5, max(.3, d - 2)); continue; }
    if (o.k === 'food') { sp = SPR['fd' + o.n]; ppu = 82; l = max(l, 20); z += .02 + (o.z > fallTo(o) ? 0 : .03 + .03 * sin(o.t * 2.6)); }
    else if (o.k === 'ak' || o.k === 'junk' || o.k === 'ft') { sp = o.k === 'ft' || o.ft ? SPR.ft : SPR.ak; ppu = 66; if (o.k !== 'junk') { l = max(l, (.75 + .25 * sin(o.t * 7)) * LV); z += .04 + .05 * sin(o.t * 3); } else z -= .05; }
    else if (o.k === 'gun') { sp = SPR.gun; ppu = 62; l = max(l, (.8 + .2 * sin(G.t * 4)) * LV); z = -.05; }
    else if (o.k === 'shell') { sp = SPR.shell; ppu = 46; l += (.22 + .22 * sin(o.t * 6)) * LV; z += .03 + (o.z ? 0 : .05 + .05 * sin(o.t * 3)); }
    else {
      const T0 = TYPES[o.k], p = T0.pre + '_'; ppu = T0.ppu; if (o.hitT > 0) l = LV;
      sp = SPR[p + (o.st === 'die' ? 'd' + min(T0.dead - 1, floor(o.t / .13)) : o.st === 'pain' ? 'p' : o.st === 'wind' || o.st === 'rage' ? 'a0' : o.st === 'hit' ? 'a1' : 'w' + (floor(o.an) & 3))]; z = -.04; if (o.burn > 0) l = max(l, 21 + 4 * sin(tm * 21 + o.dir)); if (o.k === 4 && !(o.hitT > 0)) l *= .6; if (o.k === 2) { l = max(l, (g ? 9 : 17) / (1 + d * .035)); // 어둠 속에서도 얼굴은 희끄무레하게 떠오른다
      if (o.st !== 'die') z = .03 + .05 * sin(tm * 2.1 + o.dir); }
    }
    if (stage === 7 && canal[(o.y | 0) * N + (o.x | 0)] && !flying(o)) z -= .3; if (o.k === 8) { l = max(l, 9); if (o.st === 'wind') { sp = SPR[(o.an + tm * 12 | 0) & 1 ? 'co_a1' : 'co_a0']; if (o.t < .35) sp = SPR.co_a1; l = max(l, 20); } else if (o.st === 'pain') sp = SPR.co_p; } else if (o.k === 7) l = max(l, 7); if (G.quake.length) z += heaveAt(o.x, o.y);
    if (o.k === 5) { z = -.04 + (o.st === 'die' ? 0 : o.z); if (o.frozen && o.st !== 'die') sp = SPR.sc_s; } else if (o.k === 6) { z = o.z - .64; l = max(l, 20); if (o.md === 'dive' && o.st === 'chase') sp = SPR.tk_a1; }
    if (o.k === 4 && o.st !== 'die' && random() < .3) goo(o, o.x, o.y, rr(.3, 1.5), 1);
    if (wet && !g) drawSprite(sp, sx, hor + (cz + z) * focal / d, focal / d / ppu, l, d, 0, true);
    haze = o.k >= 5 && !o.seg ? .76 : 1; if (o.tk > 0 && !g) { if (o.k !== 7) z += .1 * sin(clamp(o.tk / FLAME.jolt) * PI); if (o.tk > FLAME.jolt * .4) cmS = redCmap(); } drawSprite(sp, sx, hor + (cz - z) * focal / d, focal / d / ppu, l, d, g); haze = 1; cmS = cmap;
  }
  if (stage === 3 || stage === 8 && G.wl > .02) waterPass(cam, dirx, diry); else if (stage === 5) fogPass(cam, dirx, diry); else if (stage === 6) mistPass(cam, dirx, diry);
}
let cmS = cmap; // 스프라이트에 쓰는 색 표
let haze = 1; // 안개를 덜 받는 정도(허수아비와 팅커벨은 안개 속에서도 조금 더 또렷하다)
function drawSprite(sp, cx, by, k, l, d, gh = 0, mir = false) { // 바닥 기준, 배율 k. gh: 잔상 농도, mir: 물에 비친 모습
  const w = sp.w * k, h = sp.h * k, xl = cx - w / 2, yt = mir ? by : by - h, x0 = max(0, ceil(xl - .5)), x1 = min(W, ceil(xl + w - .5)), y0 = max(0, ceil(yt - .5)), y1 = min(H, ceil(yt + h - .5)), q = 1 / k;
  for (let y = y0; y < y1; y++) {
    let ry = min(sp.h - 1, (y + .5 - yt) * q | 0); if (mir) ry = sp.h - 1 - ry; const r = ry * sp.w, br = (y & 3) << 2;
    for (let x = x0, o = y * W + x0; x < x1; x++, o++) {
      if (mir ? !pb[o] : zb[o] <= d) continue; const by4 = BAY[(x & 3) + br]; if (gh && by4 > gh) continue; const c = sp.d[r + min(sp.w - 1, (x + .5 - xl) * q | 0)]; if (!c) continue;
      const v = cmS[clamp(l + by4 | 0, 0, LV) * 256 + c]; out[o] = mir ? (0xff000000 | (v >>> 1 & 0x7f7f7f) + (out[o] >>> 2 & 0x3f3f3f)) >>> 0 : v; if (stage > 2) zb[o] = d * haze;
    }
  }
}
/* 자동차: 다각형 모델을 픽셀 단위로 칠한다 (좌표는 차 기준 x 앞뒤, y 좌우, z 높이) */
const CAR = (() => {
  const F = [], face = (k, ...p) => { const [a, b, c] = p, u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]); let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = hypot(...n) || 1, m = p.reduce((s, q) => s.map((v, i) => v + q[i] / p.length), [0, 0, 0]); n = n.map(v => v / l); if (n[0] * m[0] + n[1] * m[1] + n[2] * (m[2] - .4) < 0) n = n.map(v => -v); F.push({ k, p, n, m }); };
  const S = [[-1.75, .57, .55], [-1.6, .67, .64], [-1.0, .72, .69], [.7, .71, .69], [1.4, .6, .65], [1.74, .47, .54]], z0 = .17, zm = .45;
  for (let i = 0; i < 5; i++) { const [xa, ta, wa] = S[i], [xb, tb, wb] = S[i + 1]; for (const s of [1, -1]) { face(0, [xa, s * wa, z0], [xb, s * wb, z0], [xb, s * wb, zm], [xa, s * wa, zm]); face(0, [xa, s * wa, zm], [xb, s * wb, zm], [xb, s * (wb - .06), tb], [xa, s * (wa - .06), ta]); } face(1, [xa, -(wa - .06), ta], [xb, -(wb - .06), tb], [xb, wb - .06, tb], [xa, wa - .06, ta]); }
  for (const [i, k] of [[5, 2], [0, 3]]) { const [x, t, w] = S[i]; face(k, [x, -w, z0], [x, w, z0], [x, w, zm], [x, w - .06, t], [x, -(w - .06), t], [x, -w, zm]); }
  const B = [-1.2, .72, .62, .71], O = [-.8, 0, .47, 1.12];
  for (const s of [1, -1]) face(4, [B[0], s * B[2], B[3]], [B[1], s * B[2], B[3]], [O[1], s * O[2], O[3]], [O[0], s * O[2], O[3]]);
  face(5, [B[1], -B[2], B[3]], [B[1], B[2], B[3]], [O[1], O[2], O[3]], [O[1], -O[2], O[3]]); face(6, [B[0], -B[2], B[3]], [B[0], B[2], B[3]], [O[0], O[2], O[3]], [O[0], -O[2], O[3]]); face(7, [O[0], -O[2], O[3]], [O[1], -O[2], O[3]], [O[1], O[2], O[3]], [O[0], O[2], O[3]]);
  for (const wx of [-1.08, 1.08]) for (const s of [1, -1]) { const ring = y => Array.from({ length: 10 }, (_, i) => [wx + cos(i * TAU / 10) * .29, s * y, .29 + sin(i * TAU / 10) * .29]), a = ring(.72), b = ring(.5); F.push({ k: 8, p: a, n: [0, s, 0], m: [wx, s * .72, .29] }); for (let i = 0; i < 10; i++) { const j = (i + 1) % 10, q = (i + .5) * TAU / 10; F.push({ k: 9, p: [a[i], a[j], b[j], b[i]], n: [cos(q), 0, sin(q)], m: [wx + cos(q) * .28, s * .6, .29 + sin(q) * .28] }); } }
  return F;
})();
let cR = 'grey', cT = 0;
function carPaint(k, x, y, z, c) {
  const n = hash(x * 30 | 0, y * 30 | 0, z * 30 | 0) - .5; cR = c.col; cT = c.col === 'grey' ? .7 : .56; const glass = () => { cR = 'steel'; cT = .17 + ((((x + y) * 2.2 + z * 3) % 1 + 1) % 1 < .24 ? .16 : 0); };
  if (k === 0) {
    const w = (abs(x) - 1.08) ** 2 + (z - .29) ** 2; if (w < .118) { cR = 'steel'; cT = .03; } else if (z < .235) { cR = 'steel'; cT = .15; }
    else if (x > 1.48 && z > .38 && z < .53) { cR = 'grey'; cT = .92; } else if (x < -1.58 && z > .44 && z < .6) { cR = 'red'; cT = .72; }
    else if (abs(x + .45) < .018 || abs(x - .42) < .018) cT = .14; else if (z > .54 && z < .575 && (x > -.36 && x < -.2 || x < -.52 && x > -.68)) { cR = 'grey'; cT = .85; } else if (z > .46 && z < .485) cT += .16;
  } else if (k === 1) { if (abs(x - .78) < .02 || abs(x + 1.27) < .02) cT = .14; else if (x > .78) cT += abs(y) < .3 ? .1 : .02; }
  else if (k === 2) { if (z < .27) { cR = abs(y) < .16 && z > .19 ? 'grey' : 'steel'; cT = cR === 'grey' ? .85 : .2; } else if (abs(y) > .31 && z > .31 && z < .43) { cR = 'grey'; cT = .95; } else if (abs(y) < .28 && z > .3 && z < .41) { cR = 'steel'; cT = z * 60 % 2 < 1 ? .06 : .4; } }
  else if (k === 3) { if (z < .29) { cR = 'steel'; cT = .2; } else if (abs(y) > .29 && z > .4 && z < .52) { cR = 'red'; cT = .75; } else if (abs(y) < .16 && z > .32 && z < .42) { cR = 'grey'; cT = .85; } }
  else if (k === 4) { const q = (z - .71) / .41, f = .72 - q * .72, b = -1.2 + q * .4; if (!(x > f - .1 || x < b + .12 || abs(x + .42) < .03 || z < .755 || z > 1.075)) glass(); }
  else if (k === 5 || k === 6) { const w = .62 - (z - .71) * .366; if (abs(y) < w - .06 && z > .74 && z < 1.09) glass(); }
  else if (k === 7) cT += .06;
  else if (k === 8) { const u = abs(x) - 1.08, v = z - .29, q = sqrt(u * u + v * v); if (q > .19) { cR = 'steel'; cT = .07; } else if (q > .165) cT = .05, cR = 'steel'; else { cR = 'grey'; cT = q < .045 ? .85 : cos(atan2(v, u) * 5) > .1 ? .62 : .1; } }
  else { cR = 'steel'; cT = .06; }
  if (c.dead) { const e = vnoise(x * 40 + 90, (y + z) * 40 + 90, 6); if (cR === 'steel' && cT > .16 && k > 3 && k < 7) cT = 0; else { cR = 'stain'; cT = .12 + (cT - .4) * .12; } if (c.t < 15 && e > .73) { cR = 'fire'; cT = (e - .66) * 2.6 * (1 - c.t / 15) * (.8 + .3 * sin(c.t * 11 + x * 5)); } }
  else { if (k < 8 && c.hp < CARS.hp * .45 && x > .5 && vnoise(x * 40 + 90, y * 40 + 90, 9) > .45) cT *= .4; for (const h of c.holes) { const d = (x - h[0]) ** 2 + (y - h[1]) ** 2 + (z - h[2]) ** 2; if (d < .0055) { if (d < .0024) { cR = 'steel'; cT = 0; } else { cR = 'grey'; cT = .8; } } } }
  cT += n * .05;
}
function carTri(A, B, D, f, c, mir, sh, hot, gl, att, fl) {
      const ar = (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]); if (abs(ar) < 1e-6) return; const x0 = max(0, floor(min(A[0], B[0], D[0]))), x1 = min(W - 1, ceil(max(A[0], B[0], D[0]))), y0 = max(0, floor(min(A[1], B[1], D[1]))), y1 = min(H - 1, ceil(max(A[1], B[1], D[1])));
      const bx = (D[1] - A[1]) / ar, by = -(D[0] - A[0]) / ar, ex2 = -(B[1] - A[1]) / ar, ey2 = (B[0] - A[0]) / ar;
      for (let y = y0; y <= y1; y++) { const b0 = (x0 + .5 - A[0]) * bx + (y + .5 - A[1]) * by, d0 = (x0 + .5 - A[0]) * ex2 + (y + .5 - A[1]) * ey2; span(b0, d0, bx, ex2, x1 - x0); for (let i = sA, x = x0 + i, o = y * W + x, e = sB; i <= e; i++, x++, o++) {
        if (mir && !pb[o]) continue; const b = b0 + bx * i, d = d0 + ex2 * i, a = 1 - b - d;
        const dp = 1 / (a * A[2] + b * B[2] + d * D[2]); if (!mir && dp >= zb[o]) continue; carPaint(f.k, (a * A[3] + b * B[3] + d * D[3]) * dp, (a * A[4] + b * B[4] + d * D[4]) * dp, (a * A[5] + b * B[5] + d * D[5]) * dp, c);
        const br = BAY[(x & 3) + ((y & 3) << 2)], bb = base[cR], bs = bb[0], bn = bb[1], ix = bs + clamp(round(clamp(cT * (cR === 'fire' ? 1 : sh) + hot) * (bn - 1) + (br - .5) * .9), 0, bn - 1), l = (min(1.12, (a * A[6] + b * B[6] + d * D[6]) * dp) * gl * att(dp) + fl(dp)) * LV + br | 0, v = cmap[clamp(l, 0, LV) * 256 + ix];
        if (mir) out[o] = (0xff000000 | (v >>> 1 & 0x7f7f7f) + (out[o] >>> 2 & 0x3f3f3f)) >>> 0; else { out[o] = v; zb[o] = dp; }
      } }
}
function drawCar(c, cam, dirx, diry, att, fl, mir) {
  const { x: px, y: py, z: cz, hor, gl } = cam, [ex, ey] = toCar(c, px, py), ez = mir ? -cz : cz, sg = mir ? -1 : 1, fs = [];
  for (const f of CAR) { const q = f.p[0]; if ((ex - q[0]) * f.n[0] + (ey - q[1]) * f.n[1] + (ez - q[2]) * f.n[2] <= 0) continue; const wx = c.x + f.m[0] * c.c - f.m[1] * c.s, wy = c.y + f.m[0] * c.s + f.m[1] * c.c; fs.push([f, (wx - px) * dirx + (wy - py) * diry]); }
  fs.sort((a, b) => mir ? b[1] - a[1] : a[1] - b[1]);
  for (const [f] of fs) {
    let P = f.p.map(([x, y, z]) => { const wx = c.x + x * c.c - y * c.s, wy = c.y + x * c.s + y * c.c, dx = wx - px, dy = wy - py; return [dx * dirx + dy * diry, -dx * diry + dy * dirx, x, y, z, lm[(wy * LS | 0) * LN + (wx * LS | 0)] || 0]; });
    if (P.some(p => p[0] < .08)) { const Q = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if (a[0] >= .08) Q.push(a); if (a[0] >= .08 !== b[0] >= .08) { const t = (.08 - a[0]) / (b[0] - a[0]); Q.push(a.map((v, j) => v + (b[j] - v) * t)); } } P = Q; } if (P.length < 3) continue;
    const V = P.map(p => [W / 2 + p[1] * focal / p[0], hor + (cz - sg * p[4]) * focal / p[0], 1 / p[0], ...p.slice(2).map(v => v / p[0])]), sh = .5 + .42 * max(0, f.n[2]) + .1 * abs(f.n[1]) + (f.n[2] < -.2 ? -.2 : 0), hot = c.hitT ? .25 : 0;
    for (let t = 1; t < V.length - 1; t++) carTri(V[0], V[t], V[t + 1], f, c, mir, sh, hot, gl, att, fl);
  }
}
function blit(sp, x, y, l = LV) { x = round(x); y = round(y); for (let j = max(0, -y); j < sp.h && y + j < H; j++) for (let i = max(0, -x); i < sp.w && x + i < W; i++) { const c = sp.d[j * sp.w + i]; if (c) out[(y + j) * W + x + i] = cmap[l * 256 + c]; } }
const rgb = (r, g, b) => (0xff000000 | b << 16 | g << 8 | r) >>> 0;
const C = { ink: rgb(20, 15, 5), cream: rgb(255, 243, 196), red: rgb(214, 52, 34), dim: rgb(92, 72, 30), green: rgb(88, 222, 130), wall: rgb(214, 186, 92), floor: rgb(122, 98, 44), stud: rgb(196, 110, 52) };
const rect = (x, y, w, h, c) => { for (let j = max(0, y); j < min(H, y + h); j++) for (let i = max(0, x); i < min(W, x + w); i++) out[j * W + i] = c; };
const dimRect = (x, y, w, h) => { for (let j = max(0, y); j < min(H, y + h); j++) for (let i = max(0, x); i < min(W, x + w); i++) { const o = j * W + i; out[o] = (0xff000000 | (out[o] >>> 2 & 0x3f3f3f)) >>> 0; } };
const text = (s, x, y, k, c) => { s = String(s); for (let j = 0; j < 5; j++) for (let i = 0; i < s.length * 4; i++) if (glyph(s, i, j)) rect(x + i * k, y + j * k, k, k, c); };
function weapon() {
  if (!G.armed || G.dieT > 0) return; const t = G.actT, l = clamp(((lm[(G.y * LS | 0) * LN + (G.x * LS | 0)] || 0) * .85 + (stage === 5 ? .12 : .2) + G.flash) * LV, 9, LV) | 0, mv = CALM ? .25 : 1;
  let f = 'g0', ox = cos(G.bob) * 5 * mv, oy = 5 + abs(sin(G.bob)) * 5 * mv;
  if (G.act === 'fire') { if (t < .1) { f = 'g1'; oy = 0; } else if (t < .3) oy += (1 - (t - .1) / .2) * -4; else if (t < .38 || t > .55) f = 'g2'; else f = 'g3'; }
  else if (G.act === 'melee') { f = t < .09 ? 'm0' : t < .16 ? 'm1' : t < .29 ? 'm2' : t < .4 ? 'm3' : 'g0'; if (t < .09) ox += 14; if (t > .4) oy += (1 - (t - .4) / .1) * 60; if (f === 'm2') ox -= (t - .16) * 160; }
  else if (G.act === 'raise') oy += max(0, 1 - t / .35) * 110;
  else if (G.act === 'swap') oy += max(0, 1 - max(0, t - .12) / .4) * 130;
  if (G.ak > 0) { f = G.act === 'ak' && t < .05 ? (G.flashK & 1 ? 'k1' : 'k2') : 'k0'; if (G.act === 'ak') ox += (G.flashK - 1) * 1.5; }
  if (G.ft > 0 || G.fOn > 0) { f = G.fOn > 0 ? 't' + (1 + (floor(G.t * 22) & 1)) : 't0'; if (G.fOn > 0) { ox += rr(-1, 1) * mv; oy += rr(0, 2) * mv; } }
  if (G.climb) oy += 26;
  oy += (G.z > G.gz && !G.climb ? clamp(5 + G.vz * 2.4, 0, 13) : 0) + G.land * 7 + G.cr * 3;
  if (G.flash > .3 && G.act === 'ak') blit(SPR['fk' + G.flashK], W / 2 - 110 + 108 - 27 + ox, H - 150 + 77 - 27 + oy); else if (G.flash > .3 && G.act === 'fire') blit(SPR['fl' + G.flashK], W / 2 - 40 + ox, H - 150 + 59 - 40 + oy); const s = SPR[f]; blit(s, W / 2 - s.w / 2 + ox, H - s.h + oy, l);
}
function hud() {
  const y = touch ? 8 + ceil(safeT / scale) : H - 24, low = G.hp < 30, blink = floor(G.t * 5) & 1;
  if (G.armed && !G.dieT) { const cx = W >> 1, cy = H >> 1, c = G.mark ? C.red : C.cream, g = 3 + (G.kick * 5 | 0); for (const [a, b] of [[g, 0], [-g, 0], [0, g], [0, -g]]) { rect(cx + a, cy + b, 1, 1, c); rect(cx + a + Math.sign(a), cy + b + Math.sign(b), 1, 1, c); } if (G.mark) for (const [a, b] of [[4, 4], [-4, 4], [4, -4], [-4, -4]]) rect(cx + a, cy + b, 1, 1, C.red); }
  if (G.armed && !G.dieT) for (const k of G.cars) { const t = rayCar(k, G.x, G.y, .5, G.a, 0); if (!k.dead && t < 13 && clearLine(G.x, G.y, G.x + cos(G.a) * t, G.y + sin(G.a) * t)) { const cx = (W >> 1) - 13, cy = (H >> 1) + 12; rect(cx, cy, 27, 4, C.ink); rect(cx + 1, cy + 1, ceil(25 * k.hp / CARS.hp), 2, k.hp < CARS.hp * .3 ? C.red : C.cream); } }
  dimRect(4, y - 4, 62, 24); const hc = low && blink ? C.cream : C.red; rect(12, y, 4, 12, hc); rect(8, y + 4, 12, 4, hc); text(ceil(G.hp), 25, y + 1, 2, low ? C.red : C.cream); rect(8, y + 15, 54, 2, C.ink); rect(8, y + 15, round(54 * G.hp / 100), 2, G.heal > .6 ? C.green : C.red);
  if (stage === 5) skyClock(touch ? 34 + ceil(safeT / scale) : net.on ? H - 62 : 6);
  if (G.air < 1) { const by = touch ? y + 26 : y - 12; dimRect(4, by - 2, 62, 9); for (let k = 0; k < 8; k++) { const on = k < ceil(G.air * 8); rect(8 + k * 7, by, 4, 5, on ? rgb(150, 220, 235) : blink ? C.red : C.dim); if (on) rect(9 + k * 7, by + 1, 1, 1, rgb(255, 255, 255)); } }
  if (G.heal > 0 && G.healN) text('+' + G.healN, 70, y + 1 - round((1 - G.heal) * 6), 2, C.green);
  if (G.armed) { const x = W - 8 - MAG * 9; dimRect(x - 4, y - 4, MAG * 9 + 7, 24); if (G.ft > 0 || G.fOn > 0) { const n = G.ft + (G.fOn > 0 ? 1 : 0), u = (G.ft + max(0, G.fOn)) / FLAME.fuel; blit(SPR.fuel, x + 2, y - 3); text(n, x + 60 - String(n).length * 8, y + 1, 2, n <= 5 && blink ? C.red : C.cream); rect(x + 1, y + 15, 61, 2, C.ink); rect(x + 1, y + 15, ceil(61 * u), 2, rgb(255, 150, 26)); } else if (G.ak > 0) { blit(SPR.round, x + 2, y - 2); blit(SPR.round, x + 9, y - 2); const q = String(G.ak); text(q, x + 60 - q.length * 8, y + 1, 2, G.ak <= 10 && blink ? C.red : C.cream); for (let k = 0; k < MAG; k++) rect(x + 1 + k * 9, y + 15, 7, 2, k < G.ammo ? C.red : C.dim); } else for (let k = 0; k < MAG; k++) if (k < G.ammo) blit(SPR.hud, x + k * 9, y - 1); else { const c = !G.ammo && blink ? C.red : C.dim; rect(x + k * 9 + 2, y + 2, 5, 1, c); rect(x + k * 9 + 2, y + 14, 5, 1, c); rect(x + k * 9 + 2, y + 2, 1, 12, c); rect(x + k * 9 + 6, y + 2, 1, 12, c); } }
}
function automap() { // 나를 가운데 둔 창. 넓은 집에서는 지도가 따라 움직인다
  if (stage === 4) return; const k = 2, S = min(W - 20, H - 44, N * k), half = S / k / 2, vx = N * k > S ? clamp(G.x - half, 0, N - S / k) : 0, vy = N * k > S ? clamp(G.y - half, 0, N - S / k) : 0;
  const X = (W - S) >> 1, Y = max(touch ? 60 : 6, (H - S) / 2 - 8 | 0), wc = rgb(...LOOK[stage].map); dimRect(X - 4, Y - 4, S + 8, S + 8);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const c = (vy + j / k | 0) * N + (vx + i / k | 0), g = grid[c]; if (!seen[c] && !trail[c]) continue; const o = (Y + j) * W + X + i; if (o < out.length) out[o] = !seen[c] ? C.floor : g === 3 ? C.green : g === 5 ? C.red : g === 4 ? C.stud : g === 2 ? rgb(150, 146, 136) : g === 7 ? rackCol(c) : stage === 7 && !g && canal[c] ? rgb(74, 104, 52) : stage === 8 && !g && tall8[c] + blk[c] ? rgb(150, 92, 48) : g ? wc : C.floor; }
  for (const c of G.cars) if (c.seen) rect(round(X + (c.x - .7) * k), round(Y + (c.y - 1.6) * k), round(1.4 * k), round(3.2 * k), c.dead ? C.dim : C.stud);
  const x = X + (G.x - vx) * k, y = Y + (G.y - vy) * k; for (let i = 0; i < 6; i++) rect(round(x + cos(G.a) * i) - (i < 2), round(y + sin(G.a) * i) - (i < 2), i < 2 ? 3 : 1, i < 2 ? 3 : 1, C.red);
}
function draw() {
  const r = G.dieT && !(net.on && net.eye) ? min(1, G.dieT / .8) : 0, mv = CALM ? .25 : 1, sk = CALM ? 0 : G.shake;
  let gl = 1; if (G.black > 0) gl = G.black > 1.1 ? .12 : (floor(G.black * 17) % 3 ? 1 : .15);
  if (G.pain > .03) buildCmap(190, 14, 0, G.pain * .4); else if (G.gold > .03) buildCmap(255, 214, 90, G.gold * .22); else if (stage === 7 && G.pit) buildCmap(74, 118, 30, .14); else if (G.tox > .06) buildCmap(96, 190, 30, G.tox * .24); else buildCmap(0, 0, 0, 0);
  const cam = { x: G.x, y: G.y, a: G.a + (sk ? rr(-1, 1) * sk * .02 : 0), z: lerp(EYE + sin(G.bob * 2) * .035 * mv - DUCK * G.cr + G.z - G.sink - G.land * G.land * .1 * mv, .28, r * r), hor: floor(H / 2 + G.kick * G.kick * H * .05 + (sk ? rr(-1, 1) * sk * 5 : 0) + r * 10), flash: G.flash, gl };
  if (mode === 'title') { cam.a += sin(performance.now() / 2600) * .045 * mv; cam.z += sin(performance.now() / 1700) * .015 * mv; }
  if (G.quake.length) cam.z += heaveAt(G.x, G.y); if (stage === 4 && G.siren) { const k = G.siren * mv, t = G.t; cam.a += (sin(t * 1.5) * .05 + sin(t * .83) * .045) * k; cam.hor += round((sin(t * 1.15) * .04 + sin(t * 2.3) * .012) * H * k); }
  render(cam); if (stage === 4 && G.siren > .03) reel(G.siren); if (mode !== 'title') { weapon(); if (showMap && !G.dieT) automap(); hud(); } cx2.putImageData(img, 0, 0); if (net.on) net.marks(cam);
}
const frame0 = () => { if (G && mode !== 'card') draw(); };

/* ===== 진행 ===== */
const show = id => { for (const s of ['title', 'pause', 'card', 'end', 'lobby', 'away']) $(s).hidden = s !== id; document.body.dataset.mode = mode; };
function start(st = 1) {
  sfx.init(); if (mode === 'end' || stage !== st) newGame(undefined, st); sfx.scene(st); enter(); lock();
  if (st > 1) say(HELLO[st], 5); else say(touch ? '왼쪽을 밀어 앞으로 가자. 샷건에 다가가면 주울 수 있다.' : '앞에 샷건이 있다. W로 다가가면 주울 수 있다.', 5);
}
function enter() { mode = 'play'; show(''); keys.clear(); mouseDown = false; lookDX = 0; toggleMap(false); setDuck(false); cv.focus(); }
const HELLO = { 2: '지하 주차장이다. 붉은 화살표를 따라 출구를 찾자.', 3: '집이 물에 잠겼다. 열린 현관문을 찾아 나가자.', 4: '밖이다. 다리 가운데로 걸어 탈출구로 가자.', 5: '밤이다. 드문드문 나무에 그려진 화살표를 찾아가자.', 6: '끝이 보이지 않는 마트다. 바닥의 화살표와 신호음을 따라 출구를 찾자.', 7: '파이프 미로다. 하수도를 지나 붉은 문 미로에서 진짜 출구를 찾자.', 8: '살아 있는 무언가의 배 속이다. 하얀 화살표를 따라 출구를 찾자.' };
const CARDS = { 2: ['레벨 2', '지하 주차장', '곧게 달려오는 얼굴은 기둥으로 따돌리자'], 3: ['레벨 3', '수중 공포증', '잠긴 문도, 가구도, 벽도 쏘면 부서진다'], 5: ['레벨 4', '낙원', '안개 너머에 무엇이 서 있는지 보지 마라'], 6: ['레벨 5', '안전한 마트', 'SCP-3008에서 모티브를 얻은 장소'], 7: ['레벨 6', '지하실', '붉은 문을 믿지 마라'], 8: ['레벨 7', '생명체의 내부', '비명이 다가오면 멈추지 말고 쏘자'] };
let cardN = 0; const levelNo = st => st > 4 ? st - 1 : st === 4 ? 3 : st;
const live = () => mode === 'play' || mode === 'test' || net.on && mode === 'pause'; // 함께할 때는 메뉴를 열어도 시간이 멈추지 않는다
function descend(to) { // 다음 레벨로. to: 구출 신호를 받아 건너뛸 레벨
  if (net.on) net.leave(); const { ammo, ak, ft, t, stats, told, run } = G, hp = to && G.dieT ? 100 : G.hp, st = to || stage + 1, carry = { ammo: to && G.dieT ? MAG : ammo, ak, ft, t, stats, told, run }; sfx.win(); fireBtn = false; ptr.clear(); joy.x = joy.y = 0; $('stick').classList.remove('on');
  if (st === 4) { // 현관문 밖: 눈부신 빛 속에서 바로 이어진다
    newGame(net.seed(4), 4, carry); G.hp = max(hp, 70); sfx.scene(4); const g = $('glare'); g.classList.remove('go'); void g.offsetWidth; g.classList.add('go'); enter(); say(HELLO[4], 5); return;
  }
  mode = 'card'; $('card').className = 'c' + st; ['cardA', 'cardB', 'cardC'].forEach((id, i) => { $(id).textContent = CARDS[st][i]; }); show('card');
  const turn = ++cardN; setTimeout(() => { if (turn !== cardN) return; newGame(net.seed(st), st, carry); sfx.scene(st); draw(); }, 60);
  setTimeout(() => { if (mode !== 'card' || turn !== cardN) return; enter(); if (st === 2) sfx.dark(); say(st > 4 ? HELLO[st] : '체력이 회복됐다. ' + (G.ammo < MAG ? '앞에 산탄도 떨어져 있다.' : HELLO[st]), 5); }, 2800);
}
function pause() { if (mode !== 'play') return; mode = 'pause'; keys.clear(); mouseDown = fireBtn = false; ptr.clear(); joy.x = joy.y = 0; $('stick').classList.remove('on'); $('pauseT').textContent = net.on ? '메뉴' : '잠시 멈춤'; show('pause'); if (document.pointerLockElement) document.exitPointerLock(); if (!net.on) sfx.pause(true); $('resume').focus(); }
function resume() { mode = 'play'; show(''); lookDX = 0; edge = 0; sfx.pause(false); cv.focus(); lock(); }
const clock = s => `${floor(s / 60)}:${String(floor(s % 60)).padStart(2, '0')}`;
function finish(won) {
  mode = 'end'; sfx.flame(false); if (document.pointerLockElement) document.exitPointerLock(); const s = G.stats, best = +store.get('best7', 0), rec = won && G.run && (!best || G.t < best);
  if (rec) store.set('best7', G.t);
  $('endT').textContent = won ? '탈출했다' : stage === 8 ? '소화되었다' : stage === 7 ? '지하실에 묻혔다' : stage === 6 ? '마트에 갇혔다' : stage === 5 ? '숲에 삼켜졌다' : stage === 4 ? '심연에 삼켜졌다' : stage === 3 ? '물에 삼켜졌다' : stage === 2 ? '어둠에 삼켜졌다' : '백룸에 삼켜졌다';
  $('endP').textContent = won ? '초록색 문을 열자 차가운 바깥 공기가 들어온다. 등 뒤에서 거대한 심장 소리가 멀어진다. ' + (rec ? '최고 기록이다!' : best ? `최고 기록은 ${clock(best)}.` : '레벨 1부터 한 번에 탈출하면 기록이 남는다.') : G.by === 'spore' ? '보라색 포자 안에 있으면 체력이 계속 깎인다. 뾰족한 보라색 버섯은 피해 가자.' : stage === 8 ? (G.by === 'bile' ? '소화액은 시간이 지나면 빠진다. 적을 잡아 체력을 채우며 버티자. 적은 소화액에 다치지 않는다.' : G.by === 'tox' ? '초록색 독은 시간이 지나면 사라진다. 적을 독으로 끌어들이면 적도 다친다.' : G.by === 'pod' ? '고치는 터지기 전에 쏘면 독을 남기지 않는다. 비명이 들리면 거리를 벌리고 먼저 쏘자.' : '여왕은 움직이지 못한다. 고치가 불어나기 전에 여왕부터 쓰러뜨리자.') : stage === 7 ? (G.by === 'steam' ? '줄무늬가 그려진 파이프는 증기 파이프다. 맞으면 터지니 떨어져서 쏘자.' : G.by === 'foul' ? '폐수에 들어가면 체력이 계속 줄어든다. 가장자리 통로와 철판 다리로 다니자.' : '붉은 문은 부수고 지나갈 수 있지만 바깥으로 이어지지 않는다. 진짜 출구는 흰색과 초록색 문이다.') : stage === 6 ? '높은 선반 위로는 벌레와 팅커벨만 따라온다. 사다리를 찾아 올라가 숨을 돌리자.' : stage === 5 ? '허수아비는 본 순간부터 달려온다. 날이 밝을 때까지 나무 사이로 피하자.' : stage === 4 ? '눈이 보이면 다리의 반대쪽으로 붙어서 지나가자.' : stage === 3 ? '가구를 조심하자. 물이 차오르면 숨이 막히기 전에 버틸 체력을 남겨 두자.' : stage === 2 ? '페이스 리스는 꺾는 순간 느려진다. 기둥을 끼고 돌며 쏘자.' : '탄약을 아끼고, 몰리면 벽을 뚫어 길을 만들어 보자.';
  $('endS').replaceChildren(...[['시간', clock(G.t)], ['처치', s.kills], ['뚫은 벽', s.walls], ...(stage === 2 ? [['터뜨린 차', s.cars || 0]] : stage === 5 ? [['쓰러뜨린 나무', s.trees || 0]] : stage === 7 ? [['부순 붉은 문', s.fake || 0]] : stage > 2 ? [[stage === 6 ? '부순 기물' : stage === 8 ? '부순 상자' : '부순 가구', s.fu || 0]] : []), ['명중률', s.shots ? round(s.hits / s.shots * 100) + '%' : '없음']].flatMap(([a, b]) => { const d = document.createElement('div'), t = document.createElement('dt'), v = document.createElement('dd'); t.textContent = a; v.textContent = b; d.append(t, v); return [d]; }));
  $('end').className = won ? 'won' : 'lost'; $('again').textContent = won || stage === 1 ? '다시 도전' : stage === 4 ? '다리에서 다시 도전' : `레벨 ${levelNo(stage)} 다시 도전`; $('first').hidden = won || stage === 1; show('end'); $('again').focus();
}
const win = () => { sfx.win(); finish(true); }, lose = () => finish(false);
$('start').onclick = () => start(1); $('start2').onclick = () => start(2); $('start3').onclick = () => start(3); $('start4').onclick = () => start(5); $('start5').onclick = () => start(6); $('start6').onclick = () => start(7); $('start7').onclick = () => start(8); $('first').onclick = () => start(1); $('again').onclick = () => start($('end').className === 'won' ? 1 : stage); $('resume').onclick = resume; $('restart').onclick = () => { sfx.pause(false); mode = 'end'; start(stage); };
let jumpHold = false; $('jump').addEventListener('pointerdown', e => { e.preventDefault(); jumpHold = true; if (G) G.jb = .14; }); for (const k of ['pointerup', 'pointercancel', 'pointerleave']) $('jump').addEventListener(k, () => { jumpHold = false; });
const setDuck = v => { duckBtn = v; $('duck').setAttribute('aria-pressed', v); };
$('duck').addEventListener('pointerdown', e => { e.preventDefault(); setDuck(!duckBtn); });
$('mapB').onclick = () => toggleMap(); $('pauseB').onclick = pause;
$('sens').value = sens; $('sens').oninput = e => { sens = +e.target.value; store.set('sens', sens); };
const snd = () => { $('sound').textContent = sfx.on ? '소리 끄기' : '소리 켜기'; }; sfx.toggle(store.get('sound', '1') === '1'); snd(); $('sound').onclick = () => { sfx.toggle(); store.set('sound', sfx.on ? '1' : '0'); snd(); };
if (matchMedia('(pointer:coarse)').matches) useTouch();
let last = 0;
function loop(now) {
  requestAnimationFrame(loop); if (now > last && now - last < (mode === 'title' ? 30 : 10.5)) return; const dt = min(.05, (now - last) / 1000 || 0); last = now; /* 120·144Hz 화면에서도 60~72번만 그린다 */
  if (net.on) net.frame(dt); if (msgT > 0 && (mode === 'play' || net.on) && (msgT -= dt) <= 0) $('msg').classList.remove('on');
  if (mode === 'play' || net.on && mode === 'pause') { const w0 = performance.now(); update(dt); if (mode !== 'card') draw(); pace(performance.now() - w0, dt); } else if (mode === 'title') { for (const l of lamps) if (l.kind === 1 && (l.t -= dt) < 0) { l.v = l.v > .5 ? .1 : 1; l.t = l.v > .5 ? rr(.1, 3) : rr(.03, .15); } G.t += dt; draw(); G.t = 0; }
}
// 새 버전이 게시돼 페이지가 다시 열려도 하던 판을 이어 간다
const save = () => net.on ? { rejoin: net.ticket() } : G && mode !== 'title' && mode !== 'lobby' && mode !== 'end' ? { stage, dn: [G.dn.t, G.dn.night], run: G.run, cars: G.cars.map(c => [c.hp, c.dead ? 1 : 0]), seed: G.seed, broken: G.broken, p: [G.x, G.y, G.a, G.hp, G.ammo, G.armed, G.t], st: G.stats, told: G.told, en: G.en.filter(e => e.hp > 0).map(e => [e.k, e.x, e.y, e.hp, e.st === 'idle' ? 'idle' : 'chase']), ak: G.ak, ft: G.ft, z: G.z, it: G.it.filter(i => i.k !== 'junk').map(i => [i.k, i.n || 0, i.x, i.y]), mu: G.mush.map(m => m.st ? 1 : 0), mv: MAPV[stage] || 1, fu: G.fu.filter(f => f.gone).map(f => f.id) } : {};
const MAPV = { 6: 2, 7: 2 }; // 맵 구조가 바뀐 레벨의 번호: 예전 구조로 저장된 판은 그 레벨의 처음부터 이어 간다
function boot(d) {
  BASE_TEX = texs.length; resize(); d = d || {};
  if (d.seed !== undefined && d.p && (d.mv || 1) !== (MAPV[d.stage] || 1)) { newGame(undefined, d.stage, { ammo: d.p[4], ak: d.ak || 0, ft: d.ft || 0, t: d.p[6], stats: d.st, told: d.told, run: d.run !== false }); G.hp = max(60, d.p[3]); sfx.scene(stage); mode = 'pause'; show('pause'); draw(); }
  else if (d.seed !== undefined && d.p) {
    newGame(d.seed, d.stage || 1); G.en.length = 0; for (const c of d.broken) breakWall(c, true); G.run = d.run !== false; if (d.dn) { G.dn = { t: d.dn[0], night: d.dn[1] }; G.dk = G.dn.night ? 0 : 1; } (d.mu || []).forEach((v, i) => { if (v && G.mush[i]) G.mush[i].st = 2; }); (d.cars || []).forEach(([hp, x], i) => { const c = G.cars[i]; if (c) { c.hp = hp; c.dead = !!x; c.t = 99; } }); for (const i of d.fu || []) if (G.fu[i]) dropFu(G.fu[i]); sfx.scene(stage); [G.x, G.y, G.a, G.hp, G.ammo, G.armed, G.t] = d.p; G.stats = d.st; G.told = d.told; G.ak = d.ak || 0; G.ft = d.ft || 0; G.z = G.gz = d.z || 0; for (const [k, x, y, hp, st] of d.en) { spawn(k, x, y, st); G.en[G.en.length - 1].hp = hp; } G.it = d.it.map(([k, n, x, y]) => ({ k, n, x, y, z: 0, vz: 0, t: 0 })); mode = 'pause'; show('pause'); draw();
  } else { newGame(); show('title'); net.boot(d.rejoin); }
  requestAnimationFrame(loop);
}
