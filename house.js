'use strict';
// 레벨 3 수중 공포증: 물에 잠긴 집(stage 3)과 집 밖의 바다(stage 4)
const WATER = .5;                    // 평소 수면 높이 (천장은 2)
const FLOOD = { every: 20, chance: .12, rise: 7, hold: 5.5, fall: 5, air: 5, dmg: 4 }; // 완전 침수: 20초마다 12% 확률, 숨 참는 시간, 0.8초마다 받는 피해
const ABYSS = { near: 10, far: 12.5, dim: .06 }; // 쳐다보는 자가 잠긴 깊이(다리 곁, 먼 곳), 물속에서 흐려지는 정도
const GAZE = { edge: 1.1, side: 7, pull: .24, splash: 8, base: 8, more: 9 }; // 쳐다보는 자: 다리 끝에서 홀리기 시작하는 폭, 노래가 닿는 거리, 끌어당기는 빠르기(초당 칸), 물에 빠질 때와 물속에서 초당 받는 피해
const WALL3 = { hp: 56, club: 14 };   // 집 벽: 체력(레벨 1은 100), 개머리판 한 번에 깎이는 양
const DOOR_HP = 52, MIMIC = .1;      // 잠긴 문 체력 / 가구가 속이는 자일 확률

/* ===== 색과 텍스처 ===== */
{ // 레벨 3에서는 노란 벽지 색을 바랜 초록으로, 카펫 색을 젖은 마루색으로 바꾼다
  const p = PALS[3] = PAL0.slice(), set = (n, a, b, d) => { const [k, c] = base[n]; for (let i = 0; i < c; i++) { const t = i / (c - 1), [q, w, u] = t < .5 ? [a, b, t * 2] : [b, d, t * 2 - 1]; for (let j = 0; j < 3; j++) p[(k + i) * 3 + j] = q[j] + (w[j] - q[j]) * u; } };
  set('wall', [12, 20, 15], [88, 108, 82], [196, 206, 160]); set('floor', [12, 14, 12], [70, 62, 44], [146, 132, 98]);
}
const grain = (u, v, sd = 0) => (vnoise(u + sd * 31, v * 5 + sd * 17, 9) - .5) * .3 + (hash(u, v, sd) - .5) * .05;
const damp = v => v > 45 ? -.16 : v > 40 ? -.05 : 0; // 수면 근처의 젖은 띠
const slime = (u, v) => v > 43 && v < 50 && hash(u, v, 3) > .55 + abs(v - 47) * .12;
const WALLS = {
  living(u, v, s) { if (slime(u, v)) return shade('wall', .22); if (v > 37) { const p = u % 16; return shade('wood', (v === 38 ? .7 : p < 2 || v === 41 ? .2 : .42) + grain(v, u, 3) * .6 + damp(v), u, v); } const a = abs(u % 16 - 8), b = abs(v % 16 - 8), m = a + b; return shade('wall', .6 + (m === 7 || m === 3 ? .13 : a < 1 && b < 1 ? .2 : 0) + (vnoise(u, v, 8, 32) - .5) * .16 + (hash(u, v, s) - .5) * .05 - (v < 3 ? .3 : 0), u, v); },
  kitchen(u, v, s) { if (slime(u, v)) return shade('wall', .25); if (v > 23) return shade('grey', (u % 8 === 0 || v % 8 === 0 ? .42 : .8 + (hash(u >> 3, v >> 3, s) - .5) * .1) + damp(v), u, v); return shade('pale', v > 21 ? .4 : .74 + (vnoise(u, v, 8, 32) - .5) * .2 - (v < 2 ? .3 : 0), u, v); },
  bed(u, v, s) { if (slime(u, v)) return shade('wall', .22); if (v > 57) return shade('wood', .36, u, v); const x = u % 16, y = (v + (u >> 4) * 8) % 16, f = (x - 8) ** 2 + (y - 8) ** 2; return f < 3 ? shade('red', .62 + damp(v)) : f < 6 && hash(u, v) > .4 ? shade('wall', .4) : shade('blue', (u % 8 < 4 ? .5 : .43) + (vnoise(u, v, 8, 32) - .5) * .16 + damp(v), u, v); },
  bath(u, v, s) { if (slime(u, v)) return shade('wall', .3); const g = u % 4 === 0 || v % 4 === 0; if (v > 22 && v < 28) return shade('blue', g ? .3 : .62, u, v); return shade('grey', (g ? .5 : .82 + (hash(u >> 2, v >> 2, s) - .5) * .12) - (vnoise(u, v, 7, 32) > .7 ? .22 : 0) + damp(v), u, v); },
  hall(u, v, s) { if (slime(u, v)) return shade('wall', .2); return shade('wood', (u % 8 === 0 ? .12 : v === 30 || v < 3 ? .6 : .36) + grain(v, u, s) + damp(v) * .7, u, v); },
  store(u, v, s) { if (slime(u, v)) return shade('wall', .25); return shade('grey', .46 + (vnoise(u, v, 8, 32) - .5) * .26 + (hash(u, v, s) - .5) * .06 + damp(v), u, v); }
};
const picture = (f, k) => (u, v) => { if (u > 6 && u < 26 && v > 11 && v < 27) { if (u < 8 || u > 24 || v < 13 || v > 25) return shade(k ? 'brass' : 'wood', u < 8 || v < 13 ? .75 : .4); const y = v - 13, x = u - 8; return k ? (y > 7 + sin(x * .7) ? shade('blue', .22 + y * .02, u, v) : shade('pale', .5 - y * .02, u, v)) : ((x - 8) ** 2 + (y - 5) ** 2 < 9 ? shade('pale', .5) : y > 7 && abs(x - 8) < 5 ? shade('steel', .15) : shade('floor', .4, u, v)); } return f(u, v, 5); };
const curtain = f => (u, v) => u > 3 && u < 29 && v > 6 && v < 40 ? (v < 9 ? shade('brass', v === 7 ? .8 : .4) : abs(u - 16) < 1 ? shade('steel', .1) : shade('red', .36 + .22 * sin(u * 1.5) + (hash(u, v) - .5) * .06 - (v > 36 ? .1 : 0), u, v)) : f(u, v, 6);
const leak = f => (u, v) => { const k = blot(u, v, 14, 8, 12, 26, 0); const c = f(u, v, 7); return k < .62 && v < 44 ? shade('floor', .3 + k * .3 + (hash(u, v) - .5) * .06, u, v) : c; };
const W3 = {}, WAY3 = {}, FRAME3 = addTex(makeTex((u, v) => v < 11 || u < 3 || u > 28 ? shade('wood', (v < 11 ? (v < 2 ? .2 : v === 9 ? .75 : v === 10 ? .2 : .5) : u === 0 || u === 31 ? .2 : .52) + grain(u, v, 2) * .5, u, v) : 0), true);
for (const k in WALLS) { const f = WALLS[k]; W3[k] = { base: [addTex(makeTex((u, v) => f(u, v, 0))), addTex(makeTex((u, v) => f(u, v, 1)))], leak: addTex(makeTex(leak(f))), pic: [addTex(makeTex(picture(f, 0))), addTex(makeTex(picture(f, 1)))], win: addTex(makeTex(curtain(f))) }; WAY3[k] = [arrow(-1, (u, v) => f(u, v, 9)), arrow(1, (u, v) => f(u, v, 9))]; }
const panel = (u, v, w, h) => { const p = (a, b, c, d) => u >= a && u < b && v >= c && v < d ? (u === a || v === c ? .22 : u === b - 1 || v === d - 1 ? .72 : .4) : -1; const m = w >> 1, q = h >> 1; let t = p(3, m - 1, 4, q - 3); if (t < 0) t = p(m + 1, w - 3, 4, q - 3); if (t < 0) t = p(3, m - 1, q + 1, h - 4); if (t < 0) t = p(m + 1, w - 3, q + 1, h - 4); return t < 0 ? .52 : t; };
T.locked = [0, 1].map(s => addTex(makeTex((u, v) => {
  if (v < 11 || u < 3 || u > 28) return texs[FRAME3][u * TH + v] || shade('wood', .4);
  if (u > 20 && u < 27 && v > 31 && v < 41) { if (v < 35) return abs(u - 23.5) > 1 && abs(u - 23.5) < 3 || v === 32 ? shade('steel', .7) : shade('wood', .3); return u === 23 && v > 36 && v < 39 ? shade('steel', .05) : shade('brass', v === 35 || u === 21 ? .9 : .55); } // 자물쇠
  if (abs(v - 33 - sin(u * .9) * 1.2) < 1.1 && u < 22) return shade('steel', (u + (v & 1)) % 3 ? .62 : .2); // 사슬
  return shade(s ? 'wood' : 'pale', (s ? 0 : -.08) + panel(u - 3, v - 11, 26, 53) + grain(v, u, 5) * .4 + (v > 46 ? -.2 : 0), u, v);
})));
T.doorJag = addTex(makeTex((u, v) => { if (v < 11 || u < 3 || u > 28) return texs[FRAME3][u * TH + v]; const e = min(u - 3 - hash(v >> 2, 1) * 6 * (hash(v >> 3, 4) > .5), 28 - u - hash(v >> 2, 2) * 7 * (hash(v >> 3, 5) > .4), v - 11 - hash(u >> 1, 3) * 4, 63 - v - hash(u >> 1, 6) * 9); return e > .5 ? 0 : shade('wood', .35 + hash(u, v) * .3, u, v); }), true);
T.front = addTex(makeTex((u, v) => { if (v < 8 || u < 3 || u > 28) return shade('wood', .55 + grain(u, v, 2) * .5 - (u === 2 || u === 29 || v === 7 ? .3 : 0), u, v); const y = v - 8; return shade('glow', y < 27 ? .86 + y * .004 : y === 27 ? .6 : .74 + (hash(u, v) - .5) * .12, u, v); })); // 활짝 열린 현관문: 바깥의 빛
T.jag3 = [0, 1, 2].map(s => addTex(makeTex((u, v) => { const n = vnoise(u + s * 40, v, 6) * 7 + vnoise(u, v + s * 50, 3) * 2.5, e = min(u - n * .7, 31 - u - n * .7, v * 1.1 - n * 1.2, 63 - v - n * .5 - 1.2); return e > .5 ? 0 : e > -1.6 ? shade(hash(v >> 1, s) > .5 ? 'wood' : 'grey', .62 + (hash(u, v) - .5) * .2, u, v) : WALLS.living(u, v, s); }), true));
const plank = new Uint8Array(4096), tileF = new Uint8Array(1024), rugF = new Uint8Array(1024), ceil3 = new Uint8Array(1024), ceilB = new Uint8Array(1024), dome1 = new Uint8Array(1024), dome0 = new Uint8Array(1024), rubble3 = new Uint8Array(1024);
for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) plank[y * 64 + x] = shade('floor', (y % 8 === 0 || (x + (y >> 3) * 23) % 64 === 0 ? .16 : .52) + grain(x, y, y >> 3) * .7, x, y);
for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
  const i = y * 32 + x, r2 = (x - 15.5) ** 2 + (y - 15.5) ** 2; tileF[i] = shade('grey', x % 16 === 0 || y % 16 === 0 ? .2 : ((x >> 4) + (y >> 4)) & 1 ? .66 : .3, x, y); rugF[i] = shade('red', .3 + (hash(x, y) - .5) * .16 + (abs(x % 16 - 8) + abs(y % 16 - 8) === 6 ? .16 : 0), x, y);
  ceil3[i] = shade('grey', .52 + (vnoise(x, y, 8, 32) - .5) * .22 + (hash(x, y, 4) - .5) * .05, x, y); ceilB[i] = y < 7 ? shade('wood', (y === 0 || y === 6 ? .12 : .36) + grain(x, y, 6) * .6, x, y) : ceil3[i];
  dome1[i] = r2 < 64 ? shade('glow', r2 < 30 ? 1 : .8) : r2 < 90 ? shade('brass', .6) : ceil3[i]; dome0[i] = r2 < 64 ? shade('grey', .3 + (x < 14 && y < 14 ? .15 : 0)) : r2 < 90 ? shade('brass', .3) : ceil3[i];
  rubble3[i] = hash(x >> 2, y >> 1, 9) > .5 ? shade('wood', .3 + hash(x >> 2, y >> 1) * .4, x, y) : shade('grey', .4, x, y);
}
const FLOOR3 = { living: null, hall: null, bed: rugF, kitchen: tileF, bath: tileF, store: null };
LOOK[3] = { amb: .17, att: .006, near: .16, reach: .12, pow: 1.02, floor: plank, ceil: ceil3, on: dome1, off: dome0, jag: T.jag3, stud: T.stud, rubble: rubble3, rim: ['grey', .9], deb: ['grey', 'wall', 'wood'], map: [150, 192, 164], beacon: 100 }; // beacon: 출구 신호음이 들리는 거리
LOOK[4] = { ...LOOK[3], amb: 1, att: 0, near: 0, reach: 0, beacon: 0 };
const DAYLIGHT = 95; // 현관문으로 들어온 바깥 빛이 번지는 길이(칸)

/* ===== 상자를 쌓아 만드는 가구 모형 =====  x 앞쪽, y 좌우, z 위 */
const SIDES = { // 바깥에서 볼 때 왼쪽위, 오른쪽위, 오른쪽아래, 왼쪽아래
  f: (a, b, c, d, e, g) => [[d, e, g], [d, b, g], [d, b, c], [d, e, c], [1, 0, 0]], b: (a, b, c, d, e, g) => [[a, b, g], [a, e, g], [a, e, c], [a, b, c], [-1, 0, 0]],
  l: (a, b, c, d, e, g) => [[a, e, g], [d, e, g], [d, e, c], [a, e, c], [0, 1, 0]], r: (a, b, c, d, e, g) => [[d, b, g], [a, b, g], [a, b, c], [d, b, c], [0, -1, 0]],
  t: (a, b, c, d, e, g) => [[a, e, g], [a, b, g], [d, b, g], [d, e, g], [0, 0, 1]], u: (a, b, c, d, e, g) => [[d, e, c], [d, b, c], [a, b, c], [a, e, c], [0, 0, -1]]
};
const dist3 = (p, q) => hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
function quad(F, p, n, paint, res = 32, both = false, side = 'f') { const w = max(1, round(dist3(p[0], p[1]) * res)), h = max(1, round(max(dist3(p[0], p[3]), dist3(p[1], p[2])) * res)), d = new Uint8Array(w * h); for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) d[v * w + u] = paint(side, u, v, w, h); F.push({ p, n, both, t: { w, h, d }, c: [0, 1, 2].map(i => (p[0][i] + p[1][i] + p[2][i] + p[3][i]) / 4) }); }
function solidBox(F, a, b, c, d, e, g, paint, skip = 'u', res) { for (const s in SIDES) if (!skip.includes(s)) { const q = SIDES[s](a, b, c, d, e, g); quad(F, q.slice(0, 4), q[4], paint, res, false, s); } }
const wood = (t, sd = 0, rp = 'wood') => (s, u, v, w, h) => shade(rp, t + grain(w > h ? u : v, w > h ? v : u, sd) + (s === 't' ? .1 : 0) - (u === 0 || v === h - 1 ? .12 : 0), u, v);
const cloth = (rp, t) => (s, u, v, w, h) => shade(rp, t + (hash(u, v, 2) - .5) * .1 + (s === 't' ? .08 : 0) - (u === 0 || u === w - 1 || v === h - 1 ? .14 : 0), u, v);
const enamel = (t = .8) => (s, u, v, w, h) => shade('grey', t + (hash(u >> 1, v >> 1) - .5) * .05 + (s === 't' ? .06 : 0) - (u === 0 || u === w - 1 || v === h - 1 ? .16 : 0) - (hash(u, v, 5) > .985 ? .4 : 0), u, v);
const front = (base, f) => (s, u, v, w, h) => (s === 'f' && f(u, v, w, h)) || base(s, u, v, w, h);
const drawers = (n, t, sd) => front(wood(t, sd), (u, v, w, h) => { const q = h / n, y = v % q | 0; if (u < 2 || u > w - 3) return 0; if (y === 0) return shade('wood', .1); if (y === 1) return shade('wood', t + .25); if (abs(y - q / 2) < 1.2 && (abs(u - w * .24 | 0) < 2 || abs(u - w * .76 | 0) < 2)) return shade('brass', y < q / 2 ? .9 : .45); });
const legs = (F, x, y, h, t, k = .03) => { for (const a of [-1, 1]) for (const b of [-1, 1]) solidBox(F, a * x - k, b * y - k, 0, a * x + k, b * y + k, h, wood(t, 1), 'ut'); };
const KIND = { // [모형, 체력, 뜨는가, 파편 색]
  dresser: [F => { solidBox(F, -.23, -.46, 0, .22, .46, .74, drawers(4, .44, 1)); solidBox(F, -.25, -.49, .74, .25, .49, .78, wood(.55, 2), 'u'); }, 46, 1, 'wood'],
  dresser2: [F => { solidBox(F, -.2, -.36, 0, .19, .36, .56, drawers(3, .3, 4), ''); solidBox(F, -.22, -.39, .56, .22, .39, .6, wood(.38, 5), 'u'); }, 40, 1, 'wood'],
  drawer: [F => { const p = drawers(1, .5, 7); solidBox(F, .16, -.34, 0, .2, .34, .17, p, ''); solidBox(F, -.2, -.34, 0, -.16, .34, .15, wood(.42, 7), ''); solidBox(F, -.16, .3, 0, .16, .34, .15, wood(.42, 8), 'fb'); solidBox(F, -.16, -.34, 0, .16, -.3, .15, wood(.42, 8), 'fb'); solidBox(F, -.16, -.3, 0, .16, .3, .03, wood(.3, 9), 'fblr'); }, 16, 1, 'wood'],
  chair: [F => { legs(F, .16, .16, .42, .4); solidBox(F, -.2, -.2, .42, .2, .2, .47, wood(.5, 3), ''); solidBox(F, -.2, -.19, .47, -.16, -.14, .88, wood(.42, 3)); solidBox(F, -.2, .14, .47, -.16, .19, .88, wood(.42, 3)); solidBox(F, -.195, -.14, .74, -.165, .14, .86, wood(.5, 3), ''); solidBox(F, -.195, -.14, .56, -.165, .14, .64, wood(.5, 3), ''); }, 22, 1, 'wood'],
  table: [F => { legs(F, .27, .46, .52, .34, .04); solidBox(F, -.34, -.55, .52, .34, .55, .58, wood(.46, 6), ''); solidBox(F, -.27, -.47, .43, .27, .47, .52, wood(.3, 6), 'tu'); }, 38, 1, 'wood'],
  night: [F => { solidBox(F, -.17, -.2, .06, .16, .2, .44, drawers(2, .5, 11)); solidBox(F, -.19, -.22, .44, .19, .22, .47, wood(.6, 11)); }, 26, 1, 'wood'],
  crate: [F => solidBox(F, -.22, -.22, 0, .22, .22, .42, (s, u, v, w, h) => u < 2 || v < 2 || u > w - 3 || v > h - 3 || abs(u - v) < 2 ? shade('wood', .62 + grain(u, v, 8) * .4, u, v) : v % 4 === 0 ? shade('wood', .16) : shade('wood', .42 + grain(u, v, 9), u, v), ''), 26, 1, 'wood'],
  tv: [F => { solidBox(F, -.2, -.29, 0, .18, .29, .46, front(wood(.24, 12), (u, v, w, h) => { const a = u > 2 && u < w - 6 && v > 2 && v < h - 3; if (!a) return u > w - 6 && (v === 4 || v === 8) ? shade('brass', .8) : 0; const g = (u - v) % 9; return shade('steel', .16 + (g < 2 ? .16 : 0) + hash(u, v) * .05, u, v); })); solidBox(F, -.02, -.02, .46, 0, 0, .74, enamel(.6)); }, 24, 1, 'steel'],
  plant: [F => { solidBox(F, -.13, -.13, 0, .13, .13, .26, cloth('red', .46)); const leaf = sd => (s, u, v, w, h) => { let c = 0; for (let k = 0; k < 9; k++) { const a = -PI / 2 + (k - 4) * .36 + hash(k, sd) * .2, L = h * (.6 + hash(k, sd, 1) * .38), x = u - w / 2, y = v - h, t = -(-x * cos(a) - y * sin(a)), e = abs(-x * sin(a) + y * cos(a)); if (t > 0 && t < L && e < 2.3 * sin(PI * min(1, t / L + .08)) + .4) c = shade('wall', .36 + .4 * hash(k, sd, 2) + (e < .6 ? .16 : 0) - (1 - t / L) * .1); if (hash(k, sd, 3) > .5 && (x - cos(a) * L * .92) ** 2 + (y - sin(a) * L * .92) ** 2 < 5) c = shade('red', .75 + hash(u, v) * .2); } return c; }; for (const [x, y] of [[1, 0], [0, 1], [.7, .7]]) quad(F, [[-x * .36, -y * .36, .98], [x * .36, y * .36, .98], [x * .36, y * .36, .24], [-x * .36, -y * .36, .24]], [y, -x, 0], leaf(x * 7 + y * 3 | 0), 32, true); }, 14, 1, 'wall'],
  sofa: [F => { const c = cloth('red', .4); solidBox(F, -.38, -.86, 0, .36, .86, .38, front(c, (u, v, w) => v < 7 && (u === (w >> 1) || v === 6) ? shade('red', .12) : 0)); solidBox(F, -.38, -.86, .38, -.16, .86, .78, c); solidBox(F, -.16, .66, .38, .36, .86, .56, c); solidBox(F, -.16, -.86, .38, .36, -.66, .56, c); solidBox(F, -.12, -.6, .38, .14, -.24, .5, cloth('brass', .4)); }, 80, 0, 'red'],
  bed: [F => { solidBox(F, -.78, -.56, .1, .74, .56, .3, wood(.3, 14)); solidBox(F, -.76, -.54, .3, .72, .54, .5, cloth('pale', .7)); solidBox(F, -.1, -.56, .28, .75, .56, .53, (s, u, v) => shade('blue', .4 + ((u >> 3) + (v >> 3) & 1 ? .12 : 0) + (hash(u, v) - .5) * .06, u, v)); solidBox(F, -.7, -.42, .5, -.4, -.04, .6, cloth('grey', .84)); solidBox(F, -.7, .04, .5, -.4, .42, .6, cloth('grey', .84)); solidBox(F, -.84, -.6, 0, -.76, .6, .96, front(wood(.36, 15), (u, v, w, h) => (v === 3 || u === 3 || u === w - 4) ? shade('wood', .62) : 0)); }, 90, 0, 'wood'],
  wardrobe: [F => { solidBox(F, -.26, -.52, 0, .25, .52, 1.6, front(wood(.32, 16), (u, v, w, h) => { const m = w >> 1; if (u === m || u === m - 1) return shade('wood', .06); const x = u < m ? u : u - m, t = panel(x, v, m, h); if (abs(u - m + .5) < 4 && abs(v - h * .52) < 2) return shade('brass', .85); return shade('wood', t * .72 + grain(v, u, 16) * .5, u, v); })); solidBox(F, -.28, -.55, 1.6, .28, .55, 1.66, wood(.46, 17)); }, 95, 0, 'wood'],
  shelf: [F => solidBox(F, -.17, -.46, 0, .16, .46, 1.62, front(wood(.34, 18), (u, v, w, h) => { if (u < 2 || u > w - 3) return 0; const r = v % 13; if (r < 2) return shade('wood', r ? .2 : .6); const b = hash(u >> 1, v / 13 | 0, 7), top = 3 + b * 4; if (b > .93 || r < top) return shade('steel', .05); return shade(['red', 'blue', 'wall', 'brass', 'floor'][b * 50 % 5 | 0], .3 + b * .4 + (u & 1 ? .1 : 0)); })), 70, 0, 'wood'],
  clock: [F => { solidBox(F, -.16, -.2, 0, .15, .2, 1.44, front(wood(.3, 19), (u, v, w, h) => { const x = u - w / 2 + .5, y = v - 9, r = x * x + y * y; if (r < 20) return r > 14 ? shade('brass', .7) : (x === 0 || abs(x) < 1) && y < 1 || y === 0 && x > 0 ? shade('steel', .05) : shade('pale', .85); if (v > 18 && v < h - 8 && abs(x) < 3.5) return abs(x) < 1 && v < h - 14 ? shade('brass', .6) : (x * x + (v - h + 14) ** 2 < 7) ? shade('brass', .85) : shade('steel', .08); })); solidBox(F, -.18, -.23, 1.44, .18, .23, 1.52, wood(.42, 19)); }, 60, 0, 'wood'],
  fridge: [F => solidBox(F, -.28, -.3, 0, .28, .3, 1.36, front(enamel(.82), (u, v, w, h) => v === 14 || v === 15 ? shade('steel', .1) : u > w - 5 && u < w - 2 && (v > 6 && v < 13 || v > 18 && v < 30) ? shade('steel', .7) : 0)), 110, 0, 'grey'],
  stove: [F => solidBox(F, -.26, -.3, 0, .26, .3, .7, (s, u, v, w, h) => { if (s === 't') { const x = abs(u - w / 2 + .5) - w / 4, y = abs(v - h / 2 + .5) - h / 4, r = x * x + y * y; return r < 9 && r > 3 ? shade('steel', .08) : shade('steel', .3); } if (s === 'f') { if (v < 5) return u % 4 === 1 && v === 2 ? shade('grey', .9) : shade('steel', .3); if (v === 7 && u > 2 && u < w - 3) return shade('grey', .95); if (u > 3 && u < w - 4 && v > 9 && v < 18) return shade('steel', .06 + ((u + v) % 7 < 2 ? .1 : 0)); } return enamel(.74)(s, u, v, w, h); }), 100, 0, 'grey'],
  counter: [F => { solidBox(F, -.26, -.62, 0, .24, .62, .64, front(wood(.52, 20), (u, v, w, h) => { const m = u % (w / 3 | 0); return m === 0 ? shade('wood', .12) : v === 6 ? shade('wood', .2) : m === 4 && v > 8 && v < 12 ? shade('steel', .8) : 0; })); solidBox(F, -.28, -.64, .64, .28, .64, .69, (s, u, v, w, h) => s === 't' && u > w * .55 && u < w * .85 && v > 4 && v < h - 4 ? shade('steel', u < w * .57 || v < 6 ? .2 : .42) : shade('grey', .6 + (hash(u, v) - .5) * .2, u, v)); solidBox(F, -.2, -.28, .69, -.16, -.24, .88, enamel(.7)); solidBox(F, -.2, -.28, .84, -.02, -.24, .88, enamel(.7), ''); }, 80, 0, 'wood'],
  tub: [F => { const e = enamel(.86); solidBox(F, .24, -.64, 0, .32, .64, .46, e); solidBox(F, -.32, -.64, 0, -.24, .64, .46, e); solidBox(F, -.24, .56, 0, .24, .64, .46, e); solidBox(F, -.24, -.64, 0, .24, -.56, .46, e); solidBox(F, -.24, -.56, 0, .24, .56, .12, e, 'fblru'); solidBox(F, -.3, -.02, .46, -.26, .02, .62, cloth('brass', .6)); }, 100, 0, 'grey'],
  toilet: [F => { const e = enamel(.88); solidBox(F, -.24, -.2, .28, -.08, .2, .66, e); solidBox(F, -.14, -.1, 0, .14, .1, .26, e); solidBox(F, -.08, -.17, .26, .24, .17, .34, e, ''); solidBox(F, -.08, -.18, .34, .25, .18, .37, cloth('grey', .7)); }, 50, 0, 'grey'],
  basin: [F => { const e = enamel(.86); solidBox(F, -.08, -.08, 0, .08, .08, .56, e); solidBox(F, -.18, -.28, .56, .2, .28, .7, (s, u, v, w, h) => s === 't' && u > 3 && v > 3 && u < w - 4 && v < h - 3 ? shade('grey', .45, u, v) : e(s, u, v, w, h), ''); solidBox(F, -.16, -.02, .7, -.04, .02, .78, cloth('steel', .7)); solidBox(F, -.2, -.24, .95, -.18, .24, 1.5, (s, u, v, w, h) => u < 1 || v < 1 || u > w - 2 || v > h - 2 ? shade('wood', .5) : shade('steel', .34 + ((u + v) % 11 < 3 ? .2 : 0), u, v)); }, 45, 0, 'grey'],
  leaf: [F => solidBox(F, -.03, 0, .02, .03, .84, 1.62, (s, u, v, w, h) => (s === 'f' || s === 'b') ? (abs((s === 'f' ? u : w - u) - 4) < 1.5 && abs(v - h * .54) < 1.5 ? shade('brass', .9) : shade('wood', panel(u, v, w, h) * .9 + grain(v, u, 21) * .4, u, v)) : shade('wood', .5)), 1e9, 0, 'wood']
};
const MESH = {};
function mesh(k) { if (MESH[k]) return MESH[k]; const F = []; KIND[k][0](F); let hx = 0, hy = 0, hh = 0; for (const f of F) for (const p of f.p) { hx = max(hx, abs(p[0])); hy = max(hy, abs(p[1])); hh = max(hh, p[2]); } return MESH[k] = { F, hx, hy, hh }; }

/* ===== 물에 잠긴 집: 방들이 얽힌 미로 ===== */
const SETS = {
  living: [['sofa', 'shelf', 'clock', 'sofa'], ['table', 'tv', 'plant', 'chair', 'dresser', 'plant']], kitchen: [['counter', 'stove', 'fridge', 'counter'], ['table', 'chair', 'chair', 'crate']],
  bed: [['bed', 'wardrobe', 'bed'], ['night', 'dresser2', 'chair', 'plant', 'drawer']], bath: [['tub', 'toilet', 'basin'], ['drawer', 'plant']],
  hall: [['clock', 'shelf'], ['plant', 'drawer', 'crate', 'chair', 'dresser2']], store: [['shelf', 'wardrobe'], ['crate', 'crate', 'drawer', 'dresser', 'chair']]
};
let roomAt = null, roomsIn = [];
function house(seed) {
  const R = seeded(seed ^ 0x3a7e12), ri = n => floor(R() * n), own = new Int16Array(NODES * NODES).fill(-1), rs = [], at = (i, j) => own[j * NODES + i];
  wallHp.fill(WALL3.hp);
  // 1) 크고 작은 방으로 집을 채운다
  for (let j = 0; j < NODES; j++) for (let i = 0; i < NODES; i++) {
    if (at(i, j) >= 0) continue; let q = R(), [w, h] = q < .2 ? [1, 1] : q < .36 ? [2, 1] : q < .52 ? [1, 2] : q < .74 ? [2, 2] : q < .81 ? [3, 2] : q < .88 ? [2, 3] : q < .92 ? [4, 1] : q < .96 ? [1, 4] : [3, 3];
    const fits = () => { for (let b = j; b < j + h; b++) for (let a = i; a < i + w; a++) if (a >= NODES || b >= NODES || at(a, b) >= 0) return false; return true; }; while (!fits()) { if (w > 1 && (w >= h || h === 1)) w--; else h--; }
    for (let b = j; b < j + h; b++) for (let a = i; a < i + w; a++) own[b * NODES + a] = rs.length; rs.push({ i, j, w, h, A: w * h, id: rs.length, adj: new Map(), doors: 0, x0: i * STEP + 1, y0: j * STEP + 1, x1: (i + w) * STEP - 1, y1: (j + h) * STEP - 1 });
  }
  for (const r of rs) { const q = R(); r.t = r.A === 1 ? (q < .5 ? 'bath' : q < .75 ? 'bed' : 'store') : r.w > 2 && r.h === 1 || r.h > 2 && r.w === 1 ? 'hall' : r.A === 2 ? (q < .3 ? 'kitchen' : q < .62 ? 'bed' : q < .85 ? 'hall' : 'bath') : q < .42 ? 'living' : q < .7 ? 'kitchen' : 'bed'; }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (x % STEP === 0 || y % STEP === 0) { const i = x / STEP, j = y / STEP, a = floor(i), b = floor(j); if (!x || !y || x === N - 1 || y === N - 1) { grid[y * N + x] = 2; continue; } const me = at(min(a, NODES - 1), min(b, NODES - 1)); let same = true; if (x % STEP === 0 && at(a - 1, b) !== me) same = false; if (y % STEP === 0 && at(a, b - 1) !== me) same = false; if (x % STEP === 0 && y % STEP === 0 && at(a - 1, b - 1) !== me) same = false; if (!same) grid[y * N + x] = 1; }
  roomAt = new Int16Array(N * N).fill(-1); roomsIn = rs; for (const r of rs) for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) roomAt[y * N + x] = r.id;
  // 2) 맞닿은 방 사이의 문 자리
  for (let j = 0; j < NODES; j++) for (let i = 0; i < NODES; i++) for (const [a, b, v] of [[i + 1, j, 0], [i, j + 1, 1]]) { if (a >= NODES || b >= NODES || at(a, b) === at(i, j)) continue; const p = rs[at(i, j)], q = rs[at(a, b)]; for (const [m, n] of [[p, q], [q, p]]) { if (!m.adj.has(n.id)) m.adj.set(n.id, []); m.adj.get(n.id).push([i, j, v]); } }
  const doors = [], cut = (p, q, lock) => { const L = p.adj.get(q.id), [i, j, v] = L[ri(L.length)], o = 2 + ri(2), x = v ? i * STEP + o : (i + 1) * STEP, y = v ? (j + 1) * STEP : j * STEP + o; grid[y * N + x] = lock ? 5 : 4; if (lock) wallHp[y * N + x] = DOOR_HP; p.doors++; q.doors++; doors.push({ x, y, v, lock, a: p, b: q }); };
  const s0 = rs[at([0, NODES - 1][ri(2)], [0, NODES - 1][ri(2)])], got = new Set([s0.id]), st = [s0], used = new Set(), pairs = [];
  while (st.length) { const p = st[st.length - 1], c = [...p.adj.keys()].filter(k => !got.has(k)); if (!c.length) { st.pop(); continue; } const q = rs[c[ri(c.length)]]; got.add(q.id); used.add(min(p.id, q.id) + ',' + max(p.id, q.id)); pairs.push([p, q]); p.n = (p.n || 0) + 1; q.n = (q.n || 0) + 1; st.push(q); if (R() < .16) st.splice(0, st.length - 1 - ri(3), ...[]); if (!st.length) break; }
  for (const r of rs) if (!got.has(r.id)) { const k = [...r.adj.keys()].find(k => got.has(k)); if (k !== undefined) { got.add(r.id); pairs.push([rs[k], r]); used.add(min(k, r.id) + ',' + max(k, r.id)); rs[k].n = (rs[k].n || 0) + 1; r.n = 1; } }
  for (const [p, q] of pairs) { const end = q.n === 1 && q !== s0 ? q : p.n === 1 && p !== s0 ? p : null, lock = !!end && R() < .5; if (lock) end.shut = true; cut(p, q, lock); }
  for (const p of rs) for (const k of p.adj.keys()) if (k > p.id && !used.has(p.id + ',' + k) && !p.shut && !rs[k].shut && R() < .26) cut(p, rs[k], R() < .55);
  if (s0.t === 'bath' || s0.t === 'store') s0.t = 'bed'; const sx = (s0.x0 + s0.x1 + 1) / 2 + .03, sy = (s0.y0 + s0.y1 + 1) / 2 + .03, ex = pickExit(sx, sy, R), exR = rs[roomAt[ex.cy * N + ex.cx]]; exR.t = exR.t === 'bath' || exR.t === 'store' ? 'hall' : exR.t;
  // 3) 벽지, 바닥, 천장
  for (let c = 0; c < N * N; c++) {
    const x = c % N, y = floor(c / N), g = grid[c], rm = roomAt[c]; if (rm >= 0) { floorT[c] = FLOOR3[rs[rm].t]; if (y % 5 === 1 && rs[rm].t !== 'bath') ceilC[c] = ceilB; } if (!g) continue;
    for (let s = 0; s < 4; s++) { const n = (y - DY[s]) * N + x - DX[s], rr2 = x - DX[s] >= 0 && x - DX[s] < N && y - DY[s] >= 0 && y - DY[s] < N ? roomAt[n] : -1, k = rr2 >= 0 ? rs[rr2].t : 'hall', q = R(), w = W3[k]; face[c * 4 + s] = g === 3 ? T.front : g === 4 ? FRAME3 : g === 5 ? T.locked[(x + y) & 1] : g === 2 && q < .2 && k !== 'store' ? w.win : q < .78 ? w.base[(x + y) & 1] : q < .88 ? w.leak : q < .95 && k !== 'bath' ? w.pic[q < .915 ? 0 : 1] : w.base[0]; }
  }
  markWay(sx, sy, ex, R);
  // 4) 불빛: 대부분 꺼졌고, 현관에서만 바깥의 빛이 들어온다
  for (const r of rs) { const cx = (r.x0 + r.x1) >> 1, cy = (r.y0 + r.y1) >> 1, q = R(); if (grid[cy * N + cx]) continue; hangLamp(cx, cy, r === s0 ? 0 : q < .28 ? 0 : q < .5 ? 1 : 2, R, true); if (r.A > 5) { const c2 = r.w > r.h ? [cx + 5, cy] : [cx, cy + 5]; if (roomAt[c2[1] * N + c2[0]] === r.id && !grid[c2[1] * N + c2[0]]) hangLamp(c2[0], c2[1], R() < .3 ? 1 : 2, R, true); } }
  { const l = { x: ex.cx + .5, y: ex.cy + .5, kind: 0, p: 2.1, v: 1, t: 0, ph: 0 }; l.ox = round(l.x * LS) - LR * LS; l.oy = round(l.y * LS) - LR * LS; lamps.push(l); }
  lightAll();
  // 현관에서 열린 문을 따라 집 안 깊숙이 번지는 빛: 가까울수록 밝아져 길잡이가 된다
  const shut = []; for (let c = 0; c < N * N; c++) if (grid[c] === 5) { shut.push(c); grid[c] = 4; } bfs(flow, ex.cx, ex.cy); for (const c of shut) grid[c] = 5; // 잠긴 문틈으로도 빛은 샌다
  for (let c = 0; c < N * N; c++) { const d = flow[c]; if (d < 0) continue; const x = c % N, y = floor(c / N), v = .62 * clamp(1 - d / DAYLIGHT) ** 1.1 + .5 * clamp(1 - hypot(x - ex.cx, y - ex.cy) / 32) + .5 * clamp(1 - d / 16); if (v > 0) for (let j = 0; j < LS; j++) for (let i = 0; i < LS; i++) lmS[(y * LS + j) * LN + x * LS + i] += v; }
  // 5) 가구
  const fu = [], keep = new Set(), put = (k, x, y, a, o = {}) => { const m = mesh(k), K = KIND[k], f = { id: fu.length, k, m, x, y, a, c: cos(a), s: sin(a), z: 0, rx: 0, ry: 0, hx: m.hx, hy: m.hy, hh: m.hh, r: max(.24, (m.hx + m.hy) * .5), hp: K[1], flo: !!K[2], vx: 0, vy: 0, va: 0, ph: R() * 9, dk: 0, hit: 0, kn: 0, tw: 4 + R() * 9, ...o }; fu.push(f); return f; };
  for (const d of doors) for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (abs(a) + abs(b) < 3) keep.add((d.y + b) * N + d.x + a);
  for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { keep.add((ex.cy + b) * N + ex.cx + a); keep.add((floor(sy) + b) * N + floor(sx) + a); }
  const ringOk = S => { // 놓아도 주변이 끊어지지 않는가
    let x0 = 99, y0 = 99, x1 = 0, y1 = 0; for (const c of S) { const x = c % N, y = floor(c / N); x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y); } const set = new Set(); for (let y = y0 - 1; y <= y1 + 1; y++) for (let x = x0 - 1; x <= x1 + 1; x++) { const c = y * N + x; if (!S.includes(c) && !grid[c] && !blk[c]) set.add(c); } if (!set.size) return false;
    const q = [set.values().next().value]; set.delete(q[0]); while (q.length) { const c = q.pop(); for (const n of [c + 1, c - 1, c + N, c - N]) if (set.delete(n)) q.push(n); } return !set.size;
  };
  for (const r of rs) {
    const [H, L] = SETS[r.t], nh = r.t === 'bath' ? 3 : min(9, 1 + round(r.A * .9)), nf = round(.8 + r.A * .95) + (r === s0 ? 4 : 0);
    for (let k = 0; k < nh; k++) {
      const kd = H[k % H.length], m = mesh(kd), dc = ceil(m.hx * 2 - .12), wc = ceil(m.hy * 2 - .12);
      for (let tr = 0; tr < 9; tr++) { const sd = ri(4), hz = sd > 1, len = (hz ? r.x1 - r.x0 : r.y1 - r.y0) + 1; if (len < wc) continue; const p = (hz ? r.x0 : r.y0) + ri(len - wc + 1), S = []; let ok = true;
        for (let a = 0; a < wc && ok; a++) { const bx = hz ? p + a : sd ? r.x1 + 1 : r.x0 - 1, by = hz ? (sd === 3 ? r.y1 + 1 : r.y0 - 1) : p + a, g = grid[by * N + bx]; if (g !== 1 && g !== 2) ok = false; for (let b = 1; b <= dc; b++) { const c = hz ? (by + (sd === 3 ? -b : b)) * N + bx : by * N + bx + (sd ? -b : b); if (grid[c] || blk[c] || keep.has(c)) ok = false; S.push(c); } }
        if (!ok || !ringOk(S)) continue; const e = m.hx + .02, mid = p + wc / 2, x = hz ? mid : sd ? r.x1 + 1 - e : r.x0 + e, y = hz ? (sd === 3 ? r.y1 + 1 - e : r.y0 + e) : mid; for (const c of S) blk[c] = 1;
        put(kd, x, y, [0, PI, PI / 2, -PI / 2][sd], { cells: S, mim: r !== s0 && R() < MIMIC }); break; }
    }
    for (let k = 0; k < nf; k++) { const kd = L[ri(L.length)], x = r.x0 + .6 + R() * (r.x1 - r.x0 - .2), y = r.y0 + .6 + R() * (r.y1 - r.y0 - .2), c = floor(y) * N + floor(x); if (grid[c] || blk[c] || hypot(x - sx, y - sy) < 1.6) continue; const tip = R(); put(kd, x, y, R() * TAU, { mim: r !== s0 && R() < MIMIC, tx: kd === 'plant' ? 0 : (R() - .5) * (tip < .3 ? 1.1 : .35), ty: kd === 'plant' ? 0 : (R() - .5) * (tip < .3 ? .9 : .3) }); }
  }
  for (const d of doors) if (!d.lock) { const w = R() < .5 ? 1 : -1; put('leaf', d.v ? d.x + (w > 0 ? .08 : .92) : d.x + (w > 0 ? 1.02 : -.02), d.v ? d.y + (w > 0 ? 1.02 : -.02) : d.y + (w > 0 ? .08 : .92), (d.v ? (w > 0 ? 0 : PI) : (w > 0 ? -PI / 2 : PI / 2)) + (R() - .5) * .5, { leaf: true }); }
  const loot = rs.filter(r => r.shut).map(r => [(r.x0 + r.x1 + 1) / 2, (r.y0 + r.y1 + 1) / 2]).filter(([x, y]) => !solid(x, y) && !blk[(y | 0) * N + (x | 0)]);
  let sa = 0, bl = 0; for (let k = 0; k < 16; k++) { const a = k * TAU / 16 + .02; let t = 0; while (t < 12 && !solid(sx + cos(a) * t, sy + sin(a) * t)) t += .3; if (t > bl) { bl = t; sa = a; } }
  return { sx, sy, sa, gun: null, ex, fu, loot };
}
const wayMark = (c, s, right) => { const n = c - DX[s] - DY[s] * N, r = roomAt[n]; return WAY3[r >= 0 ? roomsIn[r].t : 'hall'][right ? 1 : 0]; };
function haunt(pickC, at) { // 집 안의 적 배치
  for (let k = 0; k < mob(15); k++) spawn(0, ...at(pickC())); for (let k = 0; k < mob(8); k++) swarm(...at(pickC()), 7 + floor(random() * 4)); spawnNear(0, 14, 26);
}

/* ===== 가구: 맞추기, 부수기, 떠다니기 ===== */
function rayBox(f, ox, oy, oz, a, sl) {
  if (f.leaf || f.gone) return 1e9; const [x, y] = toCar(f, ox, oy), ca = cos(a), sa = sin(a), dx = ca * f.c + sa * f.s, dy = -ca * f.s + sa * f.c; let t0 = 0, t1 = 1e9;
  for (const [o, d, lo, hi] of [[x, dx, -f.hx, f.hx], [y, dy, -f.hy, f.hy], [oz, sl, f.z, f.z + f.hh]]) { if (abs(d) < 1e-9) { if (o < lo || o > hi) return 1e9; continue; } const p = (lo - o) / d, q = (hi - o) / d; t0 = max(t0, min(p, q)); t1 = min(t1, max(p, q)); } return t0 < t1 && t0 > 0 ? t0 : 1e9;
}
const chips = (f, x, y, z, a, n) => { for (let k = 0; k < n; k++) part(x, y, z, -cos(a) * rr(.5, 2.5) + rr(-1, 1), -sin(a) * rr(.5, 2.5) + rr(-1, 1), rr(-.3, 2), rr(.5, 1.6), f.mim ? shade('stain', rr(0, .15)) : shade(KIND[f.k][3], rr(.3, .8)), rr(.025, .06)); };
const bubble = (x, y, z) => part(x, y, z, rr(-.1, .1), rr(-.1, .1), rr(.3, .7), rr(.5, 1.5), shade('glow', rr(.3, .8)), rr(.02, .05), -.4, 0);
const wake = (x, y) => { for (let k = 0; k < 3; k++) part(x + rr(-.3, .3), y + rr(-.3, .3), G.wl + .02, rr(-.6, .6), rr(-.6, .6), rr(.5, 1.2), rr(.2, .45), shade(stage === 8 ? 'brass' : 'glow', rr(.2, .7)), rr(.015, .03), 7, 0); };
function dropFu(f) { if (!f.gone && !f.rev) net.did('f', f.id); f.gone = true; if (f.cells) { for (const c of f.cells) { blk[c] = 0; if (stage === 8) tall8[c] = 0; } flowCell = -1; } G.near = G.near.filter(o => o !== f); G.hard = G.hard.filter(o => o !== f); }
function hurtFu(f, d, quiet) {
  if (f.gone || f.leaf) return; if (f.pipe) return hitPipe(f, d, quiet); if (f.mim) return reveal(f); f.hp -= d; f.hit = .1; if (!quiet) sfx.knock(f.x, f.y, .8); if (f.flo) { f.vx += cos(G.a) * d * .022; f.vy += sin(G.a) * d * .022; f.va += rr(-1, 1) * d * .02; }
  if (f.hp > 0) return; dropFu(f); G.stats.fu = (G.stats.fu || 0) + 1; sfx.crack(f.x, f.y); G.shake = max(G.shake, .2);
  for (let k = 0; k < 26 + f.r * 50; k++) part(f.x + rr(-f.r, f.r), f.y + rr(-f.r, f.r), f.z + random() * f.hh, rr(-2, 2), rr(-2, 2), rr(.2, 3), rr(1.5, 5), shade(random() < .75 ? KIND[f.k][3] : 'wood', rr(.2, .85)), rr(.03, .12), 9, .3);
  if (stage === 6) foodDrop(f.x, f.y, KIND[f.k][4]); if (stage === 8) crateDrop(f);
}
function reveal(f) { // 가구인 척하던 것이 검게 물든다
  if (f.rev || f.gone) return; net.did('u', f.id); f.guest = net.apply; f.rev = .85; sfx.scrape(f.x, f.y, .8); G.shake = max(G.shake, .3); if (!G.told.m4) { G.told.m4 = 1; say(TYPES[4].intro, 4); }
}
function burstDoor(x, y) { for (let k = 0; k < 60; k++) part(x + random(), y + random(), rr(.1, 1.6), rr(-2.4, 2.4), rr(-2.4, 2.4), rr(-.2, 2.6), rr(1.5, 5), shade(random() < .8 ? 'wood' : 'steel', rr(.25, .8)), rr(.03, .12), 9, .3); sfx.crack(x + .5, y + .5); sfx.crumble(x + .5, y + .5); G.shake = max(G.shake, .4); if (!G.told.door) { G.told.door = 1; say('잠긴 문을 부쉈다.'); } }
function clubHouse() { // 총으로 후려쳐 가구, 문, 벽 부수기
  const w0 = castWall(G.x, G.y, 1, G.a, -.1), w = thru.length ? { c: thru[0], t: thru[1], s: thru[2], u: thru[3], v: thru[4] } : w0; // 이미 구멍이 났으면 그 가장자리를 친다
  for (const f of G.near) { const t = rayBox(f, G.x, G.y, clamp(1, f.z + .02, f.z + f.hh - .02), G.a, 0); if (t < 1.5 && t < w.t) { hurtFu(f, 34); return 1; } }
  const c = w.c; if (c < 0 || w.t > 1.5) return 0; if (hint[c]) { tellHint(); return 0; } if (!doorish(c)) return 0; const door = grid[c] === 5; let m;
  for (let k = 0; k < 4; k++) m = wound(c, w.s, clamp(w.u + (k ? rr(-8, 8) : 0) | 0, 0, 31), clamp(w.v + (k ? rr(-11, 11) : 0) | 0, 0, 63), door ? 1.5 : 1.15); repaint(m);
  const x = c % N + .5, y = floor(c / N) + .5; sfx.thud(x, y); sfx.wall(x, y, false); for (let k = 0; k < 9; k++) part(G.x + cos(G.a) * (w.t - .1), G.y + sin(G.a) * (w.t - .1), rr(.7, 1.2), -cos(G.a) * rr(.4, 2) + rr(-1, 1), -sin(G.a) * rr(.4, 2) + rr(-1, 1), rr(-.3, 2), rr(.5, 1.4), shade(door ? 'wood' : random() < .6 ? 'grey' : 'wall', rr(.4, .9)), rr(.025, .07));
  if ((wallHp[c] -= door ? 34 : stage === 7 ? CELLAR.club : WALL3.club) <= 0) breakWall(c); return 1;
}
const eyeZ = () => EYE - DUCK * G.cr + G.z - G.sink;
function houseTick(dt) {
  if ((G.nearT -= dt) < 0) { G.nearT = .25; G.near = G.fu.filter(f => !f.gone && abs(f.x - G.x) < 21 && abs(f.y - G.y) < 21); G.hard = G.near.filter(f => !f.flo && !f.leaf); }
  /* 완전 침수 */
  const F = G.fl; F.t -= dt;
  if (F.t < 0) {
    if (F.st === 0) { if (!net.lead()) F.t = 1; else if (random() < FLOOD.chance) { F.st = 1; F.t = FLOOD.rise; sfx.gurgle(); G.shake = max(G.shake, .5); say('물이 차오른다! 숨을 참아야 한다.', 4.5); } else F.t = FLOOD.every; }
    else if (F.st === 1) { F.st = 2; F.t = FLOOD.hold; } else if (F.st === 2) { F.st = 3; F.t = FLOOD.fall; sfx.gurgle(); say('물이 빠지기 시작한다.'); } else { F.st = 0; F.t = 45; }
  }
  const e = q => q * q * (3 - 2 * q), q = F.st === 1 ? e(clamp(1 - F.t / FLOOD.rise)) : F.st === 2 ? 1 : F.st === 3 ? e(clamp(F.t / FLOOD.fall)) : 0; G.wl = lerp(WATER, 2.3, q);
  const under = G.wl > eyeZ() + .02; if (under !== G.under) { G.under = under; sfx.muffle(under); if (!under) sfx.slosh(1.4); }
  if (under && !G.dieT) { G.air = max(0, G.air - dt / FLOOD.air); if (random() < dt * 5) bubble(G.x + cos(G.a) * .5 + rr(-.3, .3), G.y + sin(G.a) * .5 + rr(-.3, .3), eyeZ() - .2); if (!G.air && (G.chokeT -= dt) < 0) { G.chokeT = .8; hurtMe(FLOOD.dmg); sfx.choke(); if (!G.told.choke) { G.told.choke = 1; say('숨이 막힌다. 물이 빠질 때까지 버티자.'); } } } else G.air = min(1, G.air + dt * .6);
  /* 물결과 떠다니는 가구 */
  let push = 0, pa = 0; if ((G.waveT -= dt) < 0) { G.waveT = rr(2.6, 6.5); push = rr(.35, .9); pa = random() * TAU; sfx.slosh(rr(.5, 1)); if (random() < .5) sfx.drop(); }
  const A = G.near.filter(f => !f.leaf && abs(f.x - G.x) < 14 && abs(f.y - G.y) < 14);
  for (const f of A) {
    f.hit = max(0, f.hit - dt); f.kn = max(0, f.kn - dt); const d = hypot(f.x - G.x, f.y - G.y);
    if (f.rev) { f.rev -= dt; f.dk = clamp(1 - f.rev / .85); f.x += rr(-.02, .02); f.y += rr(-.02, .02); if (random() < .6) part(f.x + rr(-f.r, f.r), f.y + rr(-f.r, f.r), f.z + random() * f.hh, 0, 0, rr(.2, .7), rr(.4, 1), shade('stain', rr(0, .1)), rr(.1, .25), -.2, 0, 1); if (f.rev <= 0) { dropFu(f); if (f.guest) continue; spawn(4, f.x, f.y, 'chase'); goo(G.en[G.en.length - 1], f.x, f.y, .8, 26); sfx.scrape(f.x, f.y); } continue; }
    if (f.mim) { if (d < f.r + .5 && !G.dieT) { reveal(f); continue; } if ((f.tw -= dt) < 0) { f.tw = rr(5, 13); f.va += rr(-1, 1) * .5; f.hit = .04; } } // 가끔 혼자 움찔거린다
    if (!f.flo) continue;
    f.vx += (sin(G.t * .33 + f.ph) * .05 + cos(pa) * push * rr(.4, 1)) * (push ? 1 : dt); f.vy += (cos(G.t * .27 + f.ph * 1.7) * .05 + sin(pa) * push * rr(.4, 1)) * (push ? 1 : dt); if (push) f.va += rr(-.5, .5); const k = Math.exp(-dt * .55); f.vx *= k; f.vy *= k; f.va *= k;
    if (d < f.r + .34 && d > .01) { const nx = (f.x - G.x) / d, ny = (f.y - G.y) / d, o = f.r + .34 - d; f.vx += nx * o * 9 * dt * 6; f.vy += ny * o * 9 * dt * 6; f.va += rr(-1, 1) * dt * 3; slide(G, -nx * o * .35, -ny * o * .35, PLAYER.r); if (!f.kn && hypot(G.vx, G.vy) > 1.4) { f.kn = .9; sfx.knock(f.x, f.y, .7); } }
    const r = max(.2, f.r * .8), nx = f.x + f.vx * dt, ny = f.y + f.vy * dt, hitX = solid(nx + Math.sign(f.vx) * r, f.y) || blk[(f.y | 0) * N + (nx + Math.sign(f.vx) * r * .5 | 0)], hitY = solid(f.x, ny + Math.sign(f.vy) * r) || blk[(ny + Math.sign(f.vy) * r * .5 | 0) * N + (f.x | 0)];
    if (hitX || hitY) { const v = hypot(f.vx, f.vy); if (v > .1 && !f.kn) { f.kn = .7; sfx.knock(f.x, f.y, min(1.2, .35 + v)); } if (hitX) f.vx *= -.55; if (hitY) f.vy *= -.55; f.va += rr(-1, 1) * v; } if (!hitX) f.x = nx; if (!hitY) f.y = ny;
    f.a += f.va * dt; f.c = cos(f.a); f.s = sin(f.a); const bob = sin(G.t * 1.3 + f.ph) * .018, tz = min(G.wl - f.hh * .42 + bob, HC - f.hh - .03); f.z += (tz - f.z) * (f.z ? min(1, dt * 5) : 1); f.rx = (f.tx || 0) + sin(G.t * .9 + f.ph) * .05; f.ry = (f.ty || 0) + cos(G.t * .8 + f.ph * 2) * .05;
  }
  for (let i = 0; i < A.length; i++) { const f = A[i]; if (!f.flo || f.gone) continue; for (let j = i + 1; j < A.length; j++) { const o = A[j]; if (!o.flo || o.gone) continue; const dx = o.x - f.x, dy = o.y - f.y, R = (f.r + o.r) * .86, d2 = dx * dx + dy * dy; if (d2 > R * R || d2 < 1e-5) continue; const d = sqrt(d2), nx = dx / d, ny = dy / d, v = (f.vx - o.vx) * nx + (f.vy - o.vy) * ny, p = (R - d) * .5 * min(1, dt * 6); if (!solid(f.x - nx * p, f.y - ny * p)) { f.x -= nx * p; f.y -= ny * p; } if (!solid(o.x + nx * p, o.y + ny * p)) { o.x += nx * p; o.y += ny * p; } if (v > 0) { f.vx -= nx * v * .9; f.vy -= ny * v * .9; o.vx += nx * v * .9; o.vy += ny * v * .9; if (v > .07 && !f.kn && !o.kn) { f.kn = o.kn = .5; sfx.knock((f.x + o.x) / 2, (f.y + o.y) / 2, min(1.3, .4 + v * 1.4)); } } } }
  for (const w of G.en) if (w.k === 3 && w.st === 'die') { w.z += (G.wl - .05 - w.t * .03 - w.z) * dt * 4; w.seg[0][2] = w.z; for (let i = 1; i < w.seg.length; i++) { const s = w.seg[i]; s[2] += (w.z - s[2]) * dt * 3; s[0] += sin(i + w.ph) * dt * .05 * max(0, 1 - w.t); } }
}

/* ===== 벌레: 마디진 띠가 떼 지어 기어 온다 ===== */
let swarmId = 0;
function wormInit(e) { e.n = 10 + floor(random() * 7); e.w = rr(.036, .054); e.pref = floor(random() * 3); e.z = e.pref === 2 && random() < .7 ? HC - .05 : WATER; e.hz = rr(.85, 1.6); e.cd = rr(0, 1.6); e.ph = random() * 9; e.lx = e.ly = e.lz = 0; e.sid = swarmId; const a = random() * TAU; e.seg = Array.from({ length: e.n }, (_, i) => [e.x - cos(a) * i * .07, e.y - sin(a) * i * .07, e.z]); }
function swarm(x, y, n, st = 'idle') { swarmId++; for (let k = 0; k < n; k++) { const a = random() * TAU, r = random() * .9, X = x + cos(a) * r, Y = y + sin(a) * r; spawn(3, solid(X, Y) ? x : X, solid(X, Y) ? y : Y, st); } }
function swarmNear() { if (net.on && net.pop || G.en.filter(e => e.k === 3 && e.hp > 0).length > mob(70)) return; const p = []; for (let c = 0; c < N * N; c++) if (!grid[c] && !blk[c] && flow[c] >= 11 && flow[c] <= 24 && !clearLine(G.x, G.y, c % N + .5, floor(c / N) + .5)) p.push(c); if (p.length) { const c = p[floor(random() * p.length)]; swarm(c % N + .5, floor(c / N) + .5, 6 + floor(random() * 4), 'chase'); } }
function worm(e, dt, dead) {
  if (stage === 6) return crawl(e, dt, dead);
  const T0 = TYPES[3], dx = G.x - e.x, dy = G.y - e.y, d = hypot(dx, dy); if (d > 28 && e.st === 'idle') return; const see = d < 16 && sees(e), flood = G.wl > 1.7, eye = eyeZ(); e.cd -= dt; e.ph += dt * (e.st === 'idle' ? 2.4 : 5.5); let sp = T0.sp, ang = 0, tz = G.wl + .015;
  if (e.st === 'idle') { sp = .35; e.dir += rr(-2, 2) * dt; ang = e.dir + sin(e.ph) * .7; if (e.pref === 2 && e.z > 1.5) tz = HC - .05; if (!dead && (see && d < (G.cr > .5 ? 4.5 : 9) || e.wake && (e.wake -= dt) <= 0)) { for (const o of G.en) if (o.k === 3 && o.sid === e.sid && o.st === 'idle') o.st = 'chase'; sfx.squelch(e.x, e.y); if (!G.told.m3 && see) { G.told.m3 = 1; say(T0.intro, 4.5); } } }
  else if (e.st === 'pain') { sp = 0; if ((e.t -= dt) < 0) e.st = 'chase'; }
  else if (e.st === 'leap') { // 벽이나 천장, 물 위에서 떨어져 달려든다
    e.t -= dt; if (!flood) e.lz -= 6.2 * dt; slide(e, e.lx * dt, e.ly * dt, .1); e.z = clamp(e.z + e.lz * dt, G.wl, HC - .04);
    if (!e.bit && d < .52 && abs(e.z - eye) < .95 && !dead) { e.bit = 1; if (G.t - (G.biteT || 0) > .3) { G.biteT = G.t; hurtMe(T0.dmg); sfx.hurt(); } sfx.squelch(e.x, e.y); e.lx *= -.25; e.ly *= -.25; } if (e.z <= G.wl + .001 || e.t < 0) { e.st = 'chase'; e.cd = rr(1.2, 2.4); e.bit = 0; if (!flood && d < 10) wake(e.x, e.y); } return wormBody(e);
  } else {
    if (see) ang = atan2(dy, dx); else { const cx = e.x | 0, cy = e.y | 0, c = cy * N + cx; let b = flow[c] < 0 ? 9999 : flow[c], tx = 0, ty = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { if (!i && !j) continue; const f = flow[c + i + j * N]; if (f < 0 || f >= b || i && j && (solid(cx + i, cy) || solid(cx, cy + j))) continue; b = f; tx = cx + i + .5 - e.x; ty = cy + j + .5 - e.y; } ang = atan2(ty, tx); }
    if (see && d < T0.range && e.cd <= 0 && !dead) { e.st = 'leap'; e.t = 1.3; const v = 3.3 / max(.3, d); e.lx = dx * v; e.ly = dy * v; e.lz = flood ? (eye - e.z) * 2 : e.z > 1.2 ? .3 : 2.95; sfx.squelch(e.x, e.y); return wormBody(e); }
    if (see && d < 1.5) { ang += 1.6 * (e.sid + e.n & 1 ? 1 : -1); sp *= .7; } // 둘러싸고 맴돈다
    const c = (e.y | 0) * N + (e.x | 0), low = grid[c] === 4 ? 1.55 : HC - .05; let near = 9, nx = 0, ny = 0; for (let k = 0; k < 4; k++) for (let t = .1; t < 1.4; t += .15) if (solid(e.x + DX[k] * t, e.y + DY[k] * t)) { if (t < near) { near = t; nx = DX[k]; ny = DY[k]; } break; }
    if (flood) tz = clamp(eye + sin(e.ph * .6 + e.hz * 9) * .4, .1, HC - .1); else if (e.pref === 2) { if (e.z > 1.3 || near < .4) tz = low; else if (near < 1.4) { ang = atan2(ny, nx); } } else if (e.pref === 1 && near < 1.4) { tz = min(low, e.hz); if (near > .2) ang = atan2(sin(ang) + ny * .9, cos(ang) + nx * .9); }
    ang += sin(e.ph) * .65;
  }
  let mx = cos(ang) * sp + e.vx, my = sin(ang) * sp + e.vy; for (const o of G.en) if (o.k === 3 && o !== e && o.hp > 0 && o.sid === e.sid) { const ax = e.x - o.x, ay = e.y - o.y, q = ax * ax + ay * ay; if (q < .09 && q > 1e-6 && abs(o.z - e.z) < .3) { const l = sqrt(q); mx += ax / l * (.3 - l) * 3; my += ay / l * (.3 - l) * 3; } }
  slide(e, mx * dt, my * dt, .1); e.z += clamp(tz - e.z, -2.2 * dt, 1.1 * dt); if ((e.say -= dt) < 0) { e.say = rr(1.5, 5); if (d < 7) sfx.squelch(e.x, e.y); } wormBody(e);
}
function wormBody(e) { const S = e.seg; S[0][0] = e.x; S[0][1] = e.y; S[0][2] = e.z; for (let i = 1; i < S.length; i++) { const p = S[i - 1], q = S[i], x = q[0] - p[0], y = q[1] - p[1], z = q[2] - p[2], l = sqrt(x * x + y * y + z * z) || 1, k = .085 / l; if (l > .085) { q[0] = p[0] + x * k; q[1] = p[1] + y * k; q[2] = p[2] + z * k; } } }
function wormPush(e, L, px, py, dx, dy) { if (abs(e.x - px) > 15 || abs(e.y - py) > 15 || e.st === 'die' && e.t > 9) return; const c = (e.y | 0) * N + (e.x | 0); if (vis[c] !== stamp && vis[c + 1] !== stamp && vis[c - 1] !== stamp && vis[c + N] !== stamp && vis[c - N] !== stamp) return; for (let i = 0; i < e.n; i++) { const X = e.seg[i][0] - px, Y = e.seg[i][1] - py, d = X * dx + Y * dy; if (d > .16) L.push({ o: e, d, s: -X * dy + Y * dx, i, g: 0 }); } }
function wormDraw(e, i, d, l) { // 납작한 마디 하나: 폭이 길이보다 넓고, 마디 사이가 어둡다
  const v = VW, P = q => { const X = q[0] - v.x, Y = q[1] - v.y, D = max(.12, X * v.dx + Y * v.dy); return [W / 2 + (-X * v.dy + Y * v.dx) * focal / D, v.hor + (v.z - q[2]) * focal / D]; }, a = P(e.seg[i]), b = P(e.seg[i ? i - 1 : 1]); let ux = b[0] - a[0], uy = b[1] - a[1], L = hypot(ux, uy); if (i === 0) { ux = -ux; uy = -uy; } if (L > 60) return; const pr = i / (e.n - 1), head = i === 0, hw = max(.6, e.w * (head ? .95 : .55 + 1.05 * sin(PI * min(1, .16 + pr * .8))) * focal / d), hl = max(hw * (head ? 1.1 : .55), L * .56 + .3); if (L < .01) { ux = 1; uy = 0; L = 1; } ux /= L; uy /= L; l = max(l, 5) + (e.hitT > 0 ? 12 : 0);
  const R = ceil(hypot(hw, hl)), cx = a[0], cy = a[1]; for (let y = max(0, floor(cy - R)); y <= min(H - 1, cy + R); y++) for (let x = max(0, floor(cx - R)); x <= min(W - 1, cx + R); x++) {
    const X = x + .5 - cx, Y = y + .5 - cy, m = abs(X * ux + Y * uy) / hl, n = (-X * uy + Y * ux) / hw, an = abs(n); if (m > 1 || an > 1 || head && m * m + an * an > 1.05) continue; const o = y * W + x; if (zb[o] <= d) continue;
    let c; if (head && hw > 2 && (abs(an - .5) < .22 && abs(m - .35) < .3)) c = shade('red', .1); else if (!head && m > .8 && hl > 1.7) c = shade('skin', .16 + (1 - an) * .16); else c = shade('pale', .92 - an * an * .5 - (n > 0 ? .1 : 0) - (an < .16 && hw > 2.4 ? .22 : 0) + (e.st === 'die' ? -.25 : 0), x, y);
    out[o] = cmap[clamp(l + BAY[(x & 3) + ((y & 3) << 2)] | 0, 0, LV) * 256 + c]; zb[o] = d;
  }
}

/* ===== 다각형 그리기 ===== */
let sA = 0, sB = -1; // 가로줄에서 세모 안쪽이 시작하고 끝나는 칸
function span(b, d, bx, dx, n) { // b + bx·i, d + dx·i, 1 - 둘의 합이 모두 0 이상인 i의 범위
  const e = 1e-4; let lo = 0, hi = n, v = b + e; if (bx > 1e-9) lo = max(lo, -v / bx); else if (bx < -1e-9) hi = min(hi, -v / bx); else if (v < 0) hi = -1;
  v = d + e; if (dx > 1e-9) lo = max(lo, -v / dx); else if (dx < -1e-9) hi = min(hi, -v / dx); else if (v < 0) hi = -1;
  v = 1 + e - b - d; const q = -bx - dx; if (q > 1e-9) lo = max(lo, -v / q); else if (q < -1e-9) hi = min(hi, -v / q); else if (v < 0) hi = -1; sA = ceil(lo); sB = floor(hi);
}
function drawMesh(f, cam, dirx, diry, lev, sun) {
  if (!sun) { const c = (f.y | 0) * N + (f.x | 0); if (vis[c] !== stamp && vis[c + 1] !== stamp && vis[c - 1] !== stamp && vis[c + N] !== stamp && vis[c - N] !== stamp && vis[c + N + 1] !== stamp && vis[c - N - 1] !== stamp && vis[c + N - 1] !== stamp && vis[c - N + 1] !== stamp) return; }
  const { x: px, y: py, z: cz, hor } = cam, tilt = f.rx || f.ry, c1 = cos(f.rx || 0), s1 = sin(f.rx || 0), c2 = cos(f.ry || 0), s2 = sin(f.ry || 0), pv = f.hh * .45, fz = f.z, fc = f.c, fs = f.s, tr = (p, n) => { let [x, y, z] = p; if (tilt) { if (!n) z -= pv; const y2 = y * c1 - z * s1, z2 = y * s1 + z * c1; y = y2; const x2 = x * c2 + z2 * s2; z = -x * s2 + z2 * c2; x = x2; if (!n) z += pv; } return n ? [x * fc - y * fs, x * fs + y * fc, z] : [f.x + x * fc - y * fs, f.y + x * fs + y * fc, fz + z]; };
  if (f.hit) lev = min(LV, lev + 7);
  for (const q of f.m.F) {
    const v0 = tr(q.p[0]), n = tr(q.n, 1), fa = (px - v0[0]) * n[0] + (py - v0[1]) * n[1] + (cz - v0[2]) * n[2]; if (fa <= 0 && !q.both) continue; const sh = sun ? .5 + .62 * max(0, n[0] * .86 + n[1] * .2 + n[2] * .46) : .66 + .34 * max(0, n[2]) + .1 * abs(n[1]) - (n[2] < -.3 ? .2 : 0), t = q.t, V = [v0, tr(q.p[1]), tr(q.p[2]), tr(q.p[3])];
    let P = V.map((p, i) => { const dx = p[0] - px, dy = p[1] - py; return [dx * dirx + dy * diry, -dx * diry + dy * dirx, p[2], i === 1 || i === 2 ? t.w : 0, i > 1 ? t.h : 0]; }); if (P.every(p => p[0] < .07)) continue;
    if (P.some(p => p[0] < .07)) { const Q = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if (a[0] >= .07) Q.push(a); if (a[0] >= .07 !== b[0] >= .07) { const k = (.07 - a[0]) / (b[0] - a[0]); Q.push(a.map((v, j) => v + (b[j] - v) * k)); } } P = Q; }
    const S = P.map(p => { const z = 1 / p[0]; return [W / 2 + p[1] * focal * z, hor + (cz - p[2]) * focal * z, z, p[3] * z, p[4] * z]; }); for (let i = 1; i < S.length - 1; i++) tri(S[0], S[i], S[i + 1], t, lev * sh, f.dk || 0);
  }
}
function tri(A, B, D, t, l, dk) {
  const ar = (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]); if (abs(ar) < 1e-5) return; const iv = 1 / ar, x0 = max(0, floor(min(A[0], B[0], D[0]) - .5)), x1 = min(W - 1, ceil(max(A[0], B[0], D[0]))), y0 = max(0, floor(min(A[1], B[1], D[1]) - .5)), y1 = min(H - 1, ceil(max(A[1], B[1], D[1]))); if (x1 < x0 || y1 < y0) return;
  const bx = (D[1] - A[1]) * iv, by = -(D[0] - A[0]) * iv, dx = -(B[1] - A[1]) * iv, dy = (B[0] - A[0]) * iv, z1 = B[2] - A[2], z2 = D[2] - A[2], u1 = B[3] - A[3], u2 = D[3] - A[3], v1 = B[4] - A[4], v2 = D[4] - A[4], tw = t.w, th = t.h, td = t.d, ink = base.stain[0];
  for (let y = y0; y <= y1; y++) {
    let b = (x0 + .5 - A[0]) * bx + (y + .5 - A[1]) * by, d = (x0 + .5 - A[0]) * dx + (y + .5 - A[1]) * dy; const br = (y & 3) << 2; span(b, d, bx, dx, x1 - x0); if (sB < sA) continue; b += bx * sA; d += dx * sA;
    for (let x = x0 + sA, o = y * W + x, e = x0 + sB; x <= e; x++, o++, b += bx, d += dx) {
      const z = 1 / (A[2] + b * z1 + d * z2); if (z >= zb[o]) continue; let u = (A[3] + b * u1 + d * u2) * z | 0, v = (A[4] + b * v1 + d * v2) * z | 0; if (u < 0) u = 0; else if (u >= tw) u = tw - 1; if (v < 0) v = 0; else if (v >= th) v = th - 1;
      let c = td[v * tw + u]; if (!c) continue; const by4 = BAY[(x & 3) + br]; if (dk && by4 < dk * 1.05) c = ink + (hash(u, v) * 3 | 0); let q = l + by4 | 0; if (q > LV) q = LV; else if (q < 0) q = 0; out[o] = cmap[q * 256 + c]; zb[o] = z;
    }
  }
}

/* ===== 수면 ===== */
const SN = Float32Array.from({ length: 1024 }, (_, i) => sin(i / 1024 * TAU)), WN = new Float32Array(16384), EXP = new Float32Array(1024), RD = new Float32Array(4096); let buf2 = new Uint32Array(1);
for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) WN[y * 128 + x] = vnoise(x, y, 16, 128) * .5 + vnoise(x, y, 8, 128) * .32 + vnoise(x + 7, y + 3, 4, 128) * .18; for (let i = 0; i < 1024; i++) EXP[i] = Math.exp(-i / 128);
let UP = new Int16Array(1); // 이 점이나 그 위로 처음 만나는 물체의 줄(없으면 -1)
function waterPass(cam, dirx, diry) {
  const { x: px, y: py, z: cz, hor, gl, flash } = cam, tm = G.t, w = G.wl + sin(tm * .9) * .01, h = cz - w, open = stage === 4, bile = stage === 8, pools = bile && G.pools.length > 0; if (h < .025) return drown(cam);
  const pw = W / 2 / focal, plx = -diry * pw, ply = dirx * pw, LK = LOOK[stage]; for (let y = 0; y < hor && y < H; y++) RD[y] = open ? 1e9 : (HC - cz) * focal / (hor - y - .5);
  const cr = bile ? 232 : open ? 10 : 50, cg = bile ? 172 : open ? 44 : 74, cb = bile ? 40 : open ? 56 : 58, k2 = 2 * h * focal, sunX = open ? W / 2 + Math.tan(clamp(wrap(SUN[0] - cam.a), -1.4, 1.4)) * focal : 0, sunOn = open && abs(wrap(SUN[0] - cam.a)) < 1.35;
  if (open) { if (UP.length !== W * H) UP = new Int16Array(W * H); for (let x = 0; x < W; x++) UP[x] = zb[x] < 1e8 ? 0 : -1; for (let y = 1, o = W; y < H; y++) for (let x = 0; x < W; x++, o++) UP[o] = zb[o] < 1e8 ? y : UP[o - W]; }
  for (let y = max(0, ceil(hor)); y < H; y++) {
    const yy0 = y + .5 - hor; if (yy0 < .3) continue; const dw = h * focal / yy0; if (!open && dw > 60) continue; const fd = open ? 1e9 : cz * focal / yy0, A = gl / (1 + LK.att * dw * dw), F = (flash * .85 / (1 + .05 * dw * dw) + LK.near / (1 + LK.reach * dw * dw)), amp = (open ? 9 : 5) / (1 + dw * .22), cosg = 1 - h / sqrt(h * h + dw * dw), fr = open ? .07 + .68 * cosg ** 7 : .2 + .42 * cosg ** 2, lim = max(-1, 2 * hor - y - 1), step = 2 + ((y - hor) >> 5), sc = dw > 14 ? .4 : 1;
    let wx = px + dw * (dirx - plx * (1 - 1 / W)), wy = py + dw * (diry - ply * (1 - 1 / W)); const ix = dw * plx * 2 / W, iy = dw * ply * 2 / W, t1 = tm * 5, t2 = tm * 3.4, t3 = tm * 2.6, t4 = tm * 3.7, s1 = 15 * sc, s2 = 6 * sc; let ry = -9, rx = 0;
    for (let x = 0, o = y * W; x < W; x++, o++, wx += ix, wy += iy) {
      const zo = zb[o], s = zo < fd ? zo : fd; if (s <= dw) { ry = -9; continue; } if (pools && poolAt[(wy | 0) * N + (wx | 0)]) { const p = toxic(wx, wy); if (p) { out[o] = cmap[LV * 256 + p]; continue; } } /* 독은 소화액 위에 떠 있다 */
      const n = WN[((wx * s1 + t1 | 0) & 127) + (((wy * s1 - t2 | 0) & 127) << 7)] + WN[((wx * s2 - t3 | 0) & 127) + (((wy * s2 + t4 | 0) & 127) << 7)] - 1; let q, yy;
      if (x & 1 && ry >= 0) { yy = ry; q = rx < W - 1 ? rx + 1 : rx; } else {
        q = x + n * amp * 2 | 0; if (q < 0) q = 0; else if (q >= W) q = W - 1; yy = y - 1 + (n * amp | 0); if (yy >= y) yy = y - 1;
        while (yy > lim) { if (open && (yy = UP[yy * W + q]) <= lim) { yy = lim; break; } const b = yy + y + 1 - 2 * hor; if (b <= 0) break; const i = yy * W + q; let z = zb[i]; if (yy < hor && RD[yy] < z) z = RD[yy]; if (z > dw * .97 && k2 / b >= z) break; yy -= step; } if (yy < 0) yy = 0; else if (yy <= lim) yy = max(0, ceil(lim)); ry = yy; rx = q;
      }
      const ri = yy * W + q, r = zb[ri] < dw * .97 ? (open ? 0xffdcdccc : 0xff20241c) : out[ri], c = out[o]; let L = open ? 1 : (lm[(wy * LS | 0) * LN + (wx * LS | 0)] || 0) * A + F; if (L > 1.15) L = 1.15; const dp = s - dw, tr = open && s > 1e8 ? 1 : EXP[min(1023, dp * (open ? 90 : 260)) | 0], a = tr * (1 - fr), m = (1 - tr) * (1 - fr) * L;
      let hi = dp < .05 && dp > 0 ? 38 * L : n > .5 ? (n - .5) * 150 * L : 0; if (sunOn && n > .16) { const g = (x - sunX) / (14 + yy0 * .55); if (g > -2 && g < 2) hi += 235 * (n - .16) * 2.6 * Math.exp(-g * g * 1.6); }
      let R = (c & 255) * a + cr * m + (r & 255) * fr + hi, Gc = (c >> 8 & 255) * a + cg * m + (r >> 8 & 255) * fr + hi, B = (c >> 16 & 255) * a + cb * m + (r >> 16 & 255) * fr + hi; const di = (BAY[(x & 3) + ((y & 3) << 2)] - .5) * 7; R += di; Gc += di; B += di; out[o] = (0xff000000 | (B > 255 ? 255 : B < 0 ? 0 : B) << 16 | (Gc > 255 ? 255 : Gc < 0 ? 0 : Gc) << 8 | (R > 255 ? 255 : R < 0 ? 0 : R)) >>> 0;
    }
  }
}
function drown(cam) { // 물속: 일렁이고, 멀수록 탁하게 사라진다
  if (buf2.length !== out.length) buf2 = new Uint32Array(out.length); buf2.set(out); const { z: cz, hor } = cam, tm = G.t, open = stage === 4, dk = .55 + .45 * G.air, bile = stage === 8, fr = (bile ? 150 : open ? 6 : 14) * dk, fg = (bile ? 98 : open ? 46 : 60) * dk, fb = (bile ? 18 : open ? 70 : 56) * dk;
  for (let y = 0; y < H; y++) { const q = y + .5 - hor, fd = open ? 1e9 : q > 0 ? cz * focal / q : (HC - cz) * focal / -q, off = sin(y * .09 + tm * 2.4) * 2.2 + sin(y * .031 - tm * 1.3) * 2.4; for (let x = 0; x < W; x++) { const o = y * W + x, X = clamp(x + off + sin(x * .05 + tm * 1.7) * 1.4 | 0, 0, W - 1), i = y * W + X, s = min(zb[i], fd), f = EXP[min(1023, s * 46) | 0] * dk, c = buf2[i], ca = 1 + (WN[((x + tm * 20 | 0) & 127) + ((y * 2 + tm * 14 & 127) << 7)] - .5) * .5, n = (1 - f / dk) * ca; out[o] = (0xff000000 | min(255, (c >> 16 & 255) * f * .95 + fb * n) << 16 | min(255, (c >> 8 & 255) * f * .95 + fg * n) << 8 | min(255, (c & 255) * f * .62 + fr * n)) >>> 0; } }
}

/* ===== 집 밖: 하늘, 다리, 심연 ===== */
const SUN = [.2, .36], CY = 50.5, DECK = { x0: 10, x1: 94, hw: 3.3 }; let SKY = null; // 태양의 방향과 높이
function buildSky() {
  SKY = new Uint32Array(1024 * 200); const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], n1 = new Float32Array(1024), n2 = new Float32Array(1024), n3 = new Float32Array(1024);
  for (let y = 0; y < 200; y++) { noiseRow(n1, 0, 0, 1024, y * 3.4, 64, 1024); noiseRow(n2, 0, 0, 1024, y * 3.4 + 90, 32, 1024); noiseRow(n3, 0, 0, 1024, y * 3.4 + 30, 16, 1024); for (let x = 0; x < 1024; x++) {
    const el = y / 200, yaw = x / 1024 * TAU, dy = wrap(yaw - SUN[0]) * .94, r = hypot(dy, el * 1.05 - SUN[1]); let c = el < .16 ? mix3([236, 240, 226], [186, 218, 230], el / .16) : mix3([186, 218, 230], [84, 152, 206], min(1, (el - .16) / .62));
    const cl = n1[x] * .55 + n2[x] * .3 + n3[x] * .15, k = clamp((cl - .55) * 5) * clamp(el * 7) * .75; c = mix3(c, [252, 252, 246], k); c = mix3(c, [255, 250, 224], clamp(.62 * Math.exp(-r * 5) + .5 * Math.exp(-r * 16))); if (r < .062) c = [255, 255, 246];
    const d = (BAY[(x & 3) + ((y & 3) << 2)] - .5) * 9; const [R, Gr, B] = c.map(v => clamp(round((v + d) / 7) * 7, 0, 255)); SKY[y * 1024 + x] = (0xff000000 | B << 16 | Gr << 8 | R) >>> 0;
  } }
}
const deckT = new Uint8Array(4096); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const al = vnoise(x, y, 16, 64); deckT[y * 64 + x] = x === 0 || x === 32 && y % 3 ? shade('steel', .14) : al > .64 ? shade('floor', .4 + (hash(x, y) - .5) * .2, x, y) : shade('grey', .56 + (hash(x, y) - .5) * .12 + (vnoise(x, y, 8, 64) - .5) * .22, x, y); }
function inset(x, up) { let k = hash(floor(x / 1.5), up ? 1 : 0, 77) > .8 ? .8 : .08; for (const e of G ? G.eyes : []) if (e.br && (e.y > CY) === up) { const q = abs(x - e.x); if (q < 2.4) k = max(k, 1.45 - q * .3); } return k; } // 부서진 다리 가장자리
function deckAt(x, y) { if (!G.edge) G.edge = [false, true].map(up => Float32Array.from({ length: 1100 }, (_, i) => DECK.hw - inset(i / 10 + .05, up))); return x >= DECK.x0 && x <= DECK.x1 && abs(y - CY) < G.edge[y > CY ? 1 : 0][x * 10 | 0]; }
const RL = 2.8; let RAILS = [];
function sea(seed) {
  const R = seeded(seed ^ 0x51ea), fu = [], eyes = [], add = (F, x, y, a = 0) => { let r = 0; for (const f of F) for (const p of f.p) r = max(r, hypot(p[0], p[1])); fu.push({ id: fu.length, m: { F }, x, y, a, c: cos(a), s: sin(a), z: 0, hh: 1, r }); };
  lmS.fill(1);
  // 작은 단독주택
  { const F = [], sd = (s, u, v, w, h) => { const t = s === 'b' ? .5 : .66; if (v > h - 14) return shade('grey', .4 + (hash(u, v) - .5) * .1 - (v > h - 6 ? .15 : 0), u, v); if (s === 'f') { const m = w / 2; if (abs(u - m) < 17 && v > h - 74) { if (abs(u - m) > 14 || v < h - 71) return shade('wood', .7, u, v); return shade('stain', clamp((h - v) / 74 * .16), u, v); } } for (const c of s === 'f' ? [.2, .8] : [.3, .7]) { const x = u - w * c, y = v - h * .42; if (abs(x) < 17 && abs(y) < 14) { if (abs(x) > 14 || abs(y) > 11 || abs(x) < 1 || abs(y) < 1) return shade('grey', .92); return shade('blue', .3 + (((x - y) % 13 + 13) % 13 < 4 ? .2 : 0) + (x < -8 || x > 8 ? .28 : 0), u, v); } } return shade('pale', (v % 6 === 0 ? .5 : .82) + (hash(u, v) - .5) * .06 - (s === 'b' ? .15 : 0), u, v); }, rf = (s, u, v, w, h) => shade('red', (v % 7 === 0 ? .24 : (u + (v / 7 | 0) * 5) % 10 === 0 ? .3 : .48) + (hash(u, v) - .5) * .1, u, v), gb = (s, u, v, w, h) => { if (abs(u - w / 2) > v / h * w / 2 + .5) return 0; const r = (u - w / 2) ** 2 + (v - h * .6) ** 2; return r < 50 ? shade(r > 30 ? 'grey' : 'blue', r > 30 ? .9 : .3) : shade('pale', (v % 6 === 0 ? .5 : .8) + (hash(u, v) - .5) * .06, u, v); };
    solidBox(F, -2.5, -3, -.6, 2.5, 3, 2.5, sd, 'ut'); const e = .35, z = 2.4, t = 4.3; quad(F, [[2.5 + e, 0, t], [-2.5 - e, 0, t], [-2.5 - e, -3 - e, z], [2.5 + e, -3 - e, z]], [0, -.5, .87], rf, 24); quad(F, [[-2.5 - e, 0, t], [2.5 + e, 0, t], [2.5 + e, 3 + e, z], [-2.5 - e, 3 + e, z]], [0, .5, .87], rf, 24);
    quad(F, [[2.5, 3, t - .15], [2.5, -3, t - .15], [2.5, -3, 2.5], [2.5, 3, 2.5]], [1, 0, 0], gb, 24); quad(F, [[-2.5, -3, t - .15], [-2.5, 3, t - .15], [-2.5, 3, 2.5], [-2.5, -3, 2.5]], [-1, 0, 0], gb, 24);
    solidBox(F, -1.2, 1.1, 3, -.6, 1.7, 4.9, (s, u, v) => shade('red', v % 5 === 0 || (u + (v / 5 | 0) * 4) % 8 === 0 ? .2 : .42, u, v), 'u', 24); solidBox(F, 2.5, -.75, -.3, 3.1, .75, .16, enamel(.62)); add(F, 7.4, CY); }
  // 탈출구: 바다 위에 홀로 선 문
  { const F = [], s = enamel(.78); solidBox(F, -.7, -1.5, -.5, .9, 1.5, .14, enamel(.5)); solidBox(F, -.18, -1.15, .1, .18, -.8, 2.5, s); solidBox(F, -.18, .8, .1, .18, 1.15, 2.5, s); solidBox(F, -.2, -1.15, 2.5, .2, 1.15, 3.1, (q, u, v, w, h) => q === 'f' || q === 'b' ? (u < 2 || v < 2 || u > w - 3 || v > h - 3 ? shade('steel', .3) : glyph('EXIT', (u - w / 2 + 24) / 3 | 0, (v - 2) / 3 | 0) ? shade('green', 1) : shade('green', .3, u, v)) : s(q, u, v, w, h), ''); quad(F, [[0, -.8, 2.5], [0, .8, 2.5], [0, .8, .12], [0, -.8, .12]], [-1, 0, 0], (q, u, v, w, h) => shade('glow', .86 + .14 * (1 - abs(u - w / 2) / w * 2) + (hash(u, v) - .5) * .06, u, v), 24, true); add(F, 92.4, CY, 0); }
  // 쳐다보는 자: 다리 곁의 것과 먼 심연의 것
  const eye = (x, y, r, br) => eyes.push({ x, y, r, z: -(r + (br ? ABYSS.near + R() * 1.2 : ABYSS.far + R() * 6)), br, hue: ri3(R), g: [0, 0, 1], lid: 1, bl: 2 + R() * 7, pu: .3 }), ri3 = q => floor(q() * 4); let up = R() < .5;
  for (let x = 21; x < 85; x += 5.7 + R() * 1.1) { eye(x, CY + (up ? 1 : -1) * (3.4 + R() * .6), 3 + R() * .5, true); if (R() < .78) up = !up; } for (let k = 0; k < 46; k++) { const v = 10 + R() * 34; eye(4 + R() * 104, CY + (R() < .5 ? 1 : -1) * v, 2 + R() * R() * 6 + v * .05, false); }
  // 난간: 눈이 있는 쪽은 무너져 있다
  RAILS = [];
  for (let i = 0; i < floor((DECK.x1 - DECK.x0 - 2) / RL); i++) for (const up of [true, false]) { const F = [], x = DECK.x0 + 1 + i * RL, lean = hash(i, up ? 1 : 2, 9), ok = hash(i, up ? 5 : 6, 31) > .42 && !eyes.some(e => e.br && e.y > CY === up && abs(e.x - x - RL / 2) < 3.6), p = enamel(.7), h = lean > .2 ? .82 : .3; solidBox(F, -.06, -.06, -1.6, .06, .06, h, p); RAILS[i * 2 + (up ? 1 : 0)] = ok; if (ok) { solidBox(F, .06, -.035, .7, RL - .06, .035, .78, p, ''); solidBox(F, .06, -.025, .38, RL - .06, .025, .43, p, ''); } else if (lean > .55) solidBox(F, .06, -.035, .7, .9, .035, .78, p, ''); add(F, x, CY + (up ? 1 : -1) * (DECK.hw - .16)); }
  return { sx: 11.4, sy: CY, sa: 0, gun: null, ex: { cx: 91, cy: 50, dx: 92, dy: 50 }, fu, eyes };
}
function seaWalk(dt) { // 다리 위 걷기와 추락
  G.x = max(G.x, 10.75); const v = G.y - CY, up = v > 0, i = floor((G.x - DECK.x0 - 1) / RL); if (!G.sink && RAILS[i * 2 + (up ? 1 : 0)] && abs(v) > DECK.hw - .42 && abs(v) < DECK.hw + .3 && G.x > DECK.x0 + 1 && G.x < DECK.x1 - 1.5) G.y = CY + Math.sign(v) * (DECK.hw - .42);
  if (deckAt(G.x, G.y)) { if (G.sink > 0) G.sink = max(0, G.sink - dt * 2.6); } else if (!G.z) { if (!G.sink) { sfx.slosh(1.5); if (!G.told.sink) { G.told.sink = 1; say('물에 빠졌다! 쳐다보는 자가 다가오기 전에 다리로 올라가자.'); } if (!G.dieT) { hurtMe(GAZE.splash); G.gazeT = .5; } } G.sink += dt * .72; G.vx *= Math.exp(-dt * 2); G.vy *= Math.exp(-dt * 2); if (G.sink > 2.3 && !G.dieT) { G.hp = 0; G.dieT = .001; sfx.lose(); } }
}
function seaTick(dt) {
  const under = G.wl > eyeZ() + .02; if (under !== G.under) { G.under = under; sfx.muffle(under); } if (under && random() < dt * 6) bubble(G.x + cos(G.a) * .6 + rr(-.3, .3), G.y + sin(G.a) * .6 + rr(-.3, .3), eyeZ() - .1);
  if ((G.waveT -= dt) < 0) { G.waveT = rr(3, 7); sfx.slosh(rr(.6, 1.1)); } G.gazeT -= dt; const wet = G.sink > .05 && !G.dieT, v = G.y - CY, gap = deckAt(G.x, G.y) ? G.edge[v > 0 ? 1 : 0][G.x * 10 | 0] - abs(v) : 0, brim = wet ? 1 : clamp(1 - gap / GAZE.edge); let near = null, nd = 1e9;
  for (const e of G.eyes) {
    const dx = G.x - e.x, dy = G.y - e.y, d2 = hypot(dx, dy); if (d2 > 60) continue; const l = hypot(d2, 1 - e.z), k = min(1, dt * 3.2); e.g[0] += (dx / l - e.g[0]) * k; e.g[1] += (dy / l - e.g[1]) * k; e.g[2] += ((1 - e.z) / l - e.g[2]) * k; const m = hypot(e.g[0], e.g[1], e.g[2]) || 1; e.g[0] /= m; e.g[1] /= m; e.g[2] /= m;
    if (e.br && d2 < nd) { nd = d2; near = e; } const wide = e.br && d2 < GAZE.side, hot = wide && brim > .05; e.pu += ((hot ? .12 : wide ? .2 : .32) - e.pu) * min(1, dt * 5); e.bl -= dt; if (e.bl < 0 && !wide) { if (e.bl < -.32) e.bl = rr(3, 10); } else if (wide) e.bl = max(e.bl, 1); e.lid = e.bl < 0 ? abs(e.bl + .16) / .16 : 1;
    if (wide && !G.told.gaze) { G.told.gaze = 1; say('저 아래에서 쳐다보는 자가 노래한다. 다리 끝으로 가면 홀린다. 가운데로 걷자.', 4.5); }
  }
  // 사이렌: 다리 끝에 서면 어지럽고, 노랫소리가 나는 쪽으로 아주 조금씩 끌려간다. 멀어지면 사라진다
  const close = near ? clamp(1 - (nd - 3) / (GAZE.side - 3)) : 0, song = brim * close; G.siren += ((G.dieT ? 0 : song) - G.siren) * min(1, dt * 3); if (G.siren < .004) G.siren = 0;
  if (song > 0 && !G.dieT && G.z < .05) { const p = GAZE.pull * song * dt / max(nd, .5); G.x += (near.x - G.x) * p * .5; G.y += (near.y - G.y) * p; } if ((G.sirT -= dt) < 0 && close > .1 && !G.dieT) { G.sirT = rr(1.5, 2.3); sfx.siren(.16 * close + .84 * song, near.x, near.y); }
  if (wet && G.gazeT <= 0) { G.gazeT = .4; hurtMe((GAZE.base + GAZE.more * close) * .4); G.shake = max(G.shake, .8); sfx.gaze(.5 + close * .5); }
}
let rowB = new Uint32Array(1); function reel(k) { // 어지러움: 가로줄이 물결치고 둘로 겹쳐 보인다
  const a = CALM ? k * .25 : k, t = G.t; if (rowB.length !== W) rowB = new Uint32Array(W); const g = round(W * .02 * a * (1 + .6 * sin(t * 1.7)));
  for (let y = 0; y < H; y++) { const s = round((sin(y / H * 9 + t * 2.1) * .016 + sin(y / H * 4 - t * 1.3) * .012) * W * a), o = y * W; if (!s && !g) continue; rowB.set(out.subarray(o, o + W)); for (let x = 0; x < W; x++) { let p = x - s, q = p + g; p = p < 0 ? 0 : p >= W ? W - 1 : p; q = q < 0 ? 0 : q >= W ? W - 1 : q; out[o + x] = (0xff000000 | (rowB[p] >>> 1 & 0x7f7f7f) + (rowB[q] >>> 1 & 0x7f7f7f)) >>> 0; } }
}
const EC = [0, 0, 0];
function eyeCol(e, nx, ny, nz) { // 눈동자 표면의 한 점: 흰자, 핏발, 홍채, 동공, 눈꺼풀
  const g = nx * e.g[0] + ny * e.g[1] + nz * e.g[2], a = nx * e.sx + ny * e.sy, b = nx * e.ux + ny * e.uy + nz * e.uz, sh = .52 + .5 * max(0, nz), lid = (.66 - .3 * a * a) * e.lid; let r, q, c;
  if (g < 0 || abs(b) > lid) { const f = (.5 + (WN[(a * 90 & 127) + ((b * 60 & 127) << 7)] - .5) * .8) * (abs(b) < lid + .06 && g > 0 ? 1.5 : 1); r = 74 * f; q = 58 * f; c = 56 * f; }
  else { const an = sqrt(max(0, 1 - g * g)), th = atan2(b, a), fb = WN[(th * 41 & 127) + ((an * 22 & 127) << 7)]; if (an < e.pu * .62) r = q = c = 3; else if (an < .5) { const I = IRIS[e.hue], f = (.55 + fb * .9) * (an > .45 ? .3 : 1); r = I[0] * f; q = I[1] * f; c = I[2] * f; } else { const v = abs(sin(th * 17 + fb * 9)) < .24 * (an - .42); r = v ? 190 : 226; q = v ? 52 : 214; c = v ? 44 : 190; } if ((a + .2) ** 2 + (b - .24) ** 2 < .006 && g > .3) r = q = c = 255; }
  EC[0] = r * sh; EC[1] = q * sh; EC[2] = c * sh;
}
function abyss(cam, act, plx, ply) { // 다리에서 떨어져 물속에서 본 심연
  const { x: px, y: py, z: cz, hor, dx: dirx, dy: diry } = cam, dk = 1 - clamp((G.sink - 1) * .35);
  for (let x = 0; x < W; x++) { const k = (x + .5) / W * 2 - 1, rx = dirx + plx * k, ry = diry + ply * k; for (let y = 0, o = x; y < H; y++, o += W) {
    const rz = (hor - y - .5) / focal, l = 1 / sqrt(rx * rx + ry * ry + rz * rz), dx = rx * l, dy = ry * l, dz = rz * l; let best = 1e9, be = null; for (const e of act) { const ox = px - e.x, oy = py - e.y, oz = cz - e.z, b = ox * dx + oy * dy + oz * dz, D = b * b - (ox * ox + oy * oy + oz * oz - e.r * e.r); if (D > 0) { const t = -b - sqrt(D); if (t > .05 && t < best) { best = t; be = e; } } }
    let R = 4, Q = 26 + 26 * max(0, dz), B = 40 + 34 * max(0, dz); if (dz > .02) { const t = (G.wl - cz) / dz, s = Math.exp(-t * .3), X = px + dx * t, Y = py + dy * t, c = .75 + WN[(X * 14 + G.t * 9 & 127) + ((Y * 14 & 127) << 7)] * .6; if (abs(Y - CY) < DECK.hw && X > DECK.x0) { R = 3; Q = 14; B = 20; } else { R += 120 * s * c; Q += 170 * s * c; B += 170 * s * c; } }
    if (be) { eyeCol(be, (px + dx * best - be.x) / be.r, (py + dy * best - be.y) / be.r, (cz + dz * best - be.z) / be.r); const a = Math.exp(-best * .07); R = R * (1 - a) + EC[0] * .75 * a; Q = Q * (1 - a) + EC[1] * .95 * a; B = B * (1 - a) + EC[2] * a; }
    const di = (BAY[(x & 3) + ((y & 3) << 2)] - .5) * 9; R = clamp(R * dk + di, 0, 255); Q = clamp(Q * dk + di, 0, 255); B = clamp(B * dk + di, 0, 255); out[o] = (0xff000000 | B << 16 | Q << 8 | R) >>> 0;
  } }
}
const IRIS = [[206, 150, 40], [96, 150, 176], [120, 142, 78], [170, 54, 40]];
function seaRows(px, py, cz, hor, w, h, act, dirx, diry, plx, ply) { // 하늘, 다리, 물속
  for (let x = 0; x < W; x++) {
    const k = (x + .5) / W * 2 - 1, rx = dirx + plx * k, ry = diry + ply * k, nk = hypot(rx, ry), ux = rx / nk, uy = ry / nk, u = ((atan2(ry, rx) / TAU + 1) % 1 * 1024 | 0) & 1023, iv = 200 / focal / nk, near = act.filter(e => abs((e.x - px) * uy - (e.y - py) * ux) < e.r * 1.02 + .02);
    for (let y = 0, o = x; y < H; y++, o += W) {
      const q = hor - y - .5; if (q > 0) { const v = q * iv | 0; out[o] = SKY[(v > 199 ? 199 : v) * 1024 + u]; continue; }
      const df = cz * focal / -q, fx = px + rx * df, fy = py + ry * df; if (fx > DECK.x0 && fx < DECK.x1 && abs(fy - CY) < DECK.hw && deckAt(fx, fy + (WN[(fx * 20 & 127) + ((fy * 20 & 127) << 7)] - .5) * .5)) { const e = DECK.hw - abs(fy - CY); out[o] = cmap[((e < .16 ? LV * .62 : LV * .86) | 0) * 256 + deckT[((fy * 26 & 63) << 6) + (fx * 26 & 63)]]; zb[o] = df; continue; }
      // 수면에서 꺾여 심연으로 내려가는 시선
      const dw = h * focal / -q, X = px + rx * dw, Y = py + ry * dw, L = dw * nk, si = L / sqrt(L * L + h * h) / 1.33, dz = -sqrt(1 - si * si), dx = ux * si, dy = uy * si; let best = 1e9, be = null;
      for (let i = 0; i < near.length; i++) { const e = near[i], ox = X - e.x, oy = Y - e.y; if (ox * ox + oy * oy > e.reach * e.reach) continue; const oz = w - e.z, b = ox * dx + oy * dy + oz * dz, c = ox * ox + oy * oy + oz * oz - e.r * e.r, D = b * b - c; if (D > 0) { const t = -b - sqrt(D); if (t > 0 && t < best) { best = t; be = e; } } }
      let R = 7, Gc = 30, B = 40; const t9 = (w + 10) / -dz, tx = X + dx * t9, ty = Y + dy * t9, hs = hash(floor(tx / 7), floor(ty / 6), 3), lx = ((tx / 7) % 1 + 1) % 1, ly = ((ty / 6) % 1 + 1) % 1; if (hs > .35 && lx > .16 && lx < .84 && ly > .18 && ly < .82) { const s = ly < .5 ? 10 : 4; R += s * .7; Gc += s; B += s; } // 까마득히 가라앉은 지붕들
      if (be) {
        eyeCol(be, (X + dx * best - be.x) / be.r, (Y + dy * best - be.y) / be.r, (w + dz * best - be.z) / be.r);
        const at = Math.exp(-best * ABYSS.dim); R = R * (1 - at) + EC[0] * at; Gc = Gc * (1 - at) + EC[1] * at; B = B * (1 - at) + EC[2] * at;
      }
      const di = (BAY[(x & 3) + ((y & 3) << 2)] - .5) * 9; R += di; Gc += di; B += di; out[o] = (0xff000000 | (B < 0 ? 0 : B > 255 ? 255 : B) << 16 | (Gc < 0 ? 0 : Gc > 255 ? 255 : Gc) << 8 | (R < 0 ? 0 : R > 255 ? 255 : R)) >>> 0;
    }
  }
}
function seaScene(cam, dirx, diry) {
  if (!SKY) buildSky(); const { x: px, y: py, z: cz, hor } = cam, tm = G.t, w = G.wl, h = max(.03, cz - w), pw = W / 2 / focal, plx = -diry * pw, ply = dirx * pw; zb.fill(1e9);
  const act = G.eyes.filter(e => { const dx = e.x - px, dy = e.y - py; return dx * dirx + dy * diry > -e.r - 2 && hypot(dx, dy) < 46; }).sort((a, b) => hypot(a.x - px, a.y - py) - hypot(b.x - px, b.y - py)).slice(0, 13);
  for (const e of act) { const [gx, gy, gz] = e.g, m = hypot(gx, gy) || 1; e.sx = -gy / m; e.sy = gx / m; e.ux = -gz * gx / m; e.uy = -gz * gy / m; e.uz = m; e.reach = e.r + (-e.z) * 1.15; }
  if (cz < w + .025) return abyss(cam, act, plx, ply);
  seaRows(px, py, cz, hor, w, h, act, dirx, diry, plx, ply);
  for (const f of G.fu) { const dx = f.x - px, dy = f.y - py, d = dx * dirx + dy * diry; if (d > -f.r - .5 && d < 90) drawMesh(f, cam, dirx, diry, LV * .94, true); }
  if (net.on) for (const o of net.here()) { const dx = o.x - px, dy = o.y - py, d = dx * dirx + dy * diry; if (d > .3 && d < 80) net.paint(o, W / 2 + (-dx * diry + dy * dirx) * focal / d, d, LV * .92, cz, hor, px, py, false); }
  for (const p of parts) { const dx = p.x - px, dy = p.y - py, d = dx * dirx + dy * diry; if (d < .12) continue; const s = max(1, round(p.s * focal / d)), X = round(W / 2 + (-dx * diry + dy * dirx) * focal / d - s / 2), Y = round(hor + (cz - p.z) * focal / d - s / 2); for (let j = max(0, Y); j < min(H, Y + s); j++) for (let i = max(0, X); i < min(W, X + s); i++) if (zb[j * W + i] > d && (!p.st || BAY[(i & 3) + ((j & 3) << 2)] < p.t / p.life * .7)) { out[j * W + i] = cmap[(LV * .9 | 0) * 256 + p.c]; zb[j * W + i] = d; } }
  waterPass(cam, dirx, diry);
}
