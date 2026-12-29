'use strict';
// 레벨 6 지하실(stage 7): 파이프 미로에서 시작해 하수도를 지나 붉은 문의 미로에서 끝난다
const CELLAR = {
  foul: 1, depth: .3,          // 폐수에 있을 때 초당 피해, 수로의 깊이
  wall: 150, club: 20,         // 벽 체력, 개머리판 한 번에 깎이는 양
  shut: .13, extra: 22, door: 52, alarm: .3, // 붉은 문: 길을 막는 비율, 벽에 난 지름길 문의 수, 체력, 부쉈을 때 적이 몰려올 확률
  route: [130, 225],           // 시작점에서 출구까지의 길이(칸)
  steam: 40, vent: 7, reach: 2.9, me: 10, foe: 32, // 증기 파이프 수, 뿜는 시간(초), 닿는 거리, 초당 피해(나, 적)
  rat: [4, 12]                 // 쥐 울음 간격(초)
};
const canal = new Uint8Array(NN), area = new Int8Array(NN); // 수로와 흐르는 방향(1:+x 2:-x 3:+y 4:-y) / 구역(0: 하수도, 1: 붉은 문, 2: 파이프)

/* ===== 색: 갈색과 초록색 ===== */
{
  const p = PALS[7] = PAL0.slice(), set = (n, a, b, d) => { const [k, c] = base[n]; for (let i = 0; i < c; i++) { const t = i / (c - 1), [q, w, u] = t < .5 ? [a, b, t * 2] : [b, d, t * 2 - 1]; for (let j = 0; j < 3; j++) p[(k + i) * 3 + j] = q[j] + (w[j] - q[j]) * u; } };
  set('wall', [10, 14, 6], [70, 88, 44], [166, 178, 112]); set('floor', [16, 10, 5], [88, 60, 34], [168, 130, 84]); set('brass', [40, 16, 6], [142, 70, 30], [222, 150, 82]); set('grey', [12, 12, 9], [124, 122, 106], [242, 241, 226]);
}
const brickS = (u, v, sd = 0) => { // 하수도 벽돌
  const r = v / 6 | 0, x = (u + (r & 1) * 6) % 12, m = v % 6 === 0 || x === 0, n = (hash(u, v, sd) - .5) * .1, drip = hash(u >> 1, 3, sd) > .8 && v < 20 + 40 * hash(u >> 1, 4, sd), low = v > 46 + 5 * sin(u * .4 + sd) - 4; if (v < 3) return shade('floor', .12);
  if (low) return shade('wall', (m ? .16 : .34 + hash(r, (u + (r & 1) * 6) / 12 | 0, sd) * .16) + n + (v > 60 ? -.12 : 0), u, v); if (drip) return shade('wall', .3 + n, u, v); return shade('floor', (m ? .16 : .42 + (hash(r, (u + (r & 1) * 6) / 12 | 0, sd) - .5) * .24) + n, u, v);
};
const tileW7 = (u, v, sd = 0) => { // 화장실 타일
  const i = u >> 3, j = v >> 3, g = u % 8 === 0 || v % 8 === 0, q = hash(i, j, sd), dirt = vnoise(u, v + sd * 30, 9, 32), run = hash(u, 5, sd) > .92 && v < 58 * hash(u, 6, sd); if (v < 2) return shade('grey', .3);
  if (q > .955) return shade('floor', .26 + (hash(u, v) - .5) * .14, u, v); if (v > 56 - dirt * 12 && dirt > .5) return shade(dirt > .62 ? 'wall' : 'floor', (g ? .3 : .55) + (hash(u, v, sd) - .5) * .1, u, v); if (g) return shade('floor', .46); if (j === 2) return shade('wall', .5 + (u % 8 === 1 ? .12 : 0)); if (run) return shade('floor', .62, u, v); const crack = q > .86 && abs((u % 8) - (v % 8) * (q > .91 ? 1 : .5) - 1) < .8; return shade('grey', crack ? .4 : .86 + (q - .5) * .1 + (u % 8 === 1 || v % 8 === 1 ? .06 : 0) - (dirt > .66 ? .12 : 0), u, v);
};
const rod = (d, w) => sqrt(max(0, 1 - ((d - w / 2 + .5) / (w / 2)) ** 2)); // 둥근 관의 음영
const pipeW = (u, v, sd = 0) => { // 녹슨 파이프가 덮인 벽
  const H1 = [[8, 6], [26, 9], [44, 5]][sd % 3], H2 = [[50, 7], [12, 4], [30, 6]][sd % 3], rust = vnoise(u + sd * 20, v, 7), paintP = (d, w, L, k) => { const f = L % 21 < 3, t = .12 + .62 * rod(d, w) + (f ? .14 : 0) + (hash(u, v, k) - .5) * .1; return shade(rust > .52 ? 'brass' : k & 1 ? 'steel' : 'floor', t * (rust > .7 ? .8 : 1), u, v); };
  for (const [a, w] of [H1, H2]) if (v >= a && v < a + w) return paintP(v - a, w, u + sd * 7, a); for (const [a, w] of [[[2, 6], [13, 4], [22, 8]], [[5, 9], [19, 3], [25, 5]], [[1, 4], [8, 7], [20, 9]]][sd % 3]) if (u >= a && u < a + w) return paintP(u - a, w, v + a * 5, a + 1); return shade('floor', .12 + rust * .14 + (hash(u, v, sd) - .5) * .06, u, v);
};
const AREAW = [brickS, tileW7, pipeW], W7 = AREAW.map(f => [0, 1, 2].map(s => addTex(makeTex((u, v) => f(u, v, s)))));
const outlet = addTex(makeTex((u, v) => { const r = hypot(u - 15.5, (v - 26)); return r < 8 ? shade('floor', r > 6.6 ? .1 : .04) : r < 10.5 ? shade('steel', .3 + (26 - v) * .02) : v > 26 && abs(u - 15.5) < 6 - (v > 50 ? 1 : 0) ? shade('wall', .3 + .2 * hash(u, v >> 2) + (abs(u - 15.5) < 2 ? .15 : 0), u, v) : brickS(u, v, 1); }));
const arrowG = (s, f) => addTex(makeTex((u, v) => { const x = s > 0 ? u : 31 - u, y = v - 27, on = x > 4 && x < 25 && abs(y) < 2.4 || x >= 16 && x < 28 && abs(abs(y) - (26 - x)) < 2.4; return on && hash(u, v) > .12 && vnoise(u, v, 5) > .24 ? shade('green', .2 + hash(u, v, 2) * .16) : f(u, v, 2); })), ARR7 = AREAW.map(f => [arrowG(-1, f), arrowG(1, f)]);
const doorT = (lit) => (u, v) => { // 붉은 문
  if (v >= 2 && v < 12 && u > 4 && u < 27) { if (u === 5 || u === 26 || v === 2 || v === 11) return shade('steel', .2); return lit ? (glyph('EXIT', u - 8, v - 4) ? shade('fire', .5) : shade('fire', .02)) : glyph('EXIT', u - 8, v - 4) ? shade('red', .3) : shade('steel', .1); }
  if (v < 13 || u < 3 || u > 28) return tileW7(u, v, 1); if (v === 13 || u === 3 || u === 28) return shade('red', .2); if (!lit) return brickS(u, v * 1.3 | 0, 2); if (u > 21 && u < 26 && v > 37 && v < 42) return shade('brass', v === 38 ? 1 : .55); const p = panel(u - 3, v - 13, 26, 51); return shade('red', p * 1.02 + (hash(u, v) - .5) * .07 - (v > 56 ? .14 : 0), u, v);
};
T.redDoor = addTex(makeTex(doorT(true))); T.redJag = addTex(makeTex((u, v) => { if (v < 13 || u < 3 || u > 28) return doorT(false)(u, v); const e = min(u - 3 - hash(v >> 2, 1) * 5 * (hash(v >> 3, 4) > .5), 28 - u - hash(v >> 2, 2) * 6 * (hash(v >> 3, 5) > .4), v - 13 - hash(u >> 1, 3) * 5, 63 - v - hash(u >> 1, 6) * 8); return e > .5 ? 0 : shade('red', .24 + hash(u, v) * .3, u, v); }), true);
T.trueDoor = addTex(makeTex((u, v) => { if (v >= 2 && v < 13) return u < 2 || u > 29 || v === 2 || v === 12 ? shade('grey', .95) : shade('green', glyph('EXIT', u - 8, v - 5) ? 1 : .34, u, v); if (v < 15 || u < 3 || u > 28) return shade('green', u === 0 || u === 31 ? .1 : .24, u, v); if (v === 15 || u === 3 || u === 28) return shade('green', .06); if (v > 38 && v < 43 && u > 6 && u < 26) return shade('green', v === 39 ? .7 : .4); if (u > 9 && u < 22 && v > 19 && v < 31) return shade('glow', .8 + (31 - v) * .015); return shade('glow', .62 + (hash(u, v) - .5) * .05 - (v > 57 ? .12 : 0), u, v); }));
const JAG7 = AREAW.map(f => [0, 1, 2].map(s => addTex(makeTex((u, v) => { const row = v / 6 | 0, n = hash(row, s, 1) * 6 + vnoise(u, v + s * 50, 3) * 1.8, m = hash(row, s, 2) * 6 + vnoise(u + 9, v, 3) * 1.8, e = min(u - n, 31 - u - m, v - 2 - hash(u >> 3, s) * 8, 63 - v - hash(u >> 2, s, 3) * 5); return e > .5 ? 0 : e > -1.3 ? shade('floor', .62 + (hash(u, v) - .5) * .2, u, v) : f(u, v, s); }), true)));
const areaOf = (c, s) => { const n = c - DX[s] - DY[s] * N; return n >= 0 && n < N * N ? max(0, area[n]) : 0; }, cellarMark = (c, s, right) => ARR7[areaOf(c, s)][right ? 1 : 0], cellarJag = c => JAG7[max(0, max(area[c + 1], area[c - 1], area[c + N] || 0, area[c - N] || 0))][floor(hash(c, 5) * 3)];
const pad32 = f => { const d = new Uint8Array(1024); for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) d[y * 32 + x] = f(x, y); return d; };
const FLOOR7 = [pad32((x, y) => shade(vnoise(x, y, 8, 32) > .62 ? 'wall' : 'floor', .3 + (vnoise(x, y, 16, 32) - .5) * .2 + (hash(x, y) - .5) * .12 - (x % 32 === 0 ? .1 : 0), x, y)), pad32((x, y) => { const g = x % 16 === 0 || y % 16 === 0, k = vnoise(x + 5, y, 8, 32); return g ? shade('floor', .34) : k > .78 ? shade('floor', .46 + (hash(x, y) - .5) * .1, x, y) : shade('grey', .74 + (hash(x >> 4, y >> 4) - .5) * .08 + (hash(x, y) - .5) * .05 - (k > .68 ? .12 : 0), x, y); }), pad32((x, y) => { const k = vnoise(x, y, 8, 32); return x % 16 === 0 || y % 16 === 0 ? shade('steel', .08) : (x % 16 === 3 || x % 16 === 13) && (y % 16 === 3 || y % 16 === 13) ? shade('brass', .7) : shade(k > .5 ? 'brass' : 'steel', .16 + k * .16 + (hash(x, y) - .5) * .1, x, y); })];
const grateF = pad32((x, y) => x < 2 || x > 29 ? shade('brass', .5) : y % 5 < 2 ? shade('steel', y % 5 ? .5 : .75, x, y) : (x % 10 < 2) ? shade('steel', .4) : shade('wall', .08));
const CEIL7 = [pad32((x, y) => { const r = y / 6 | 0, q = (x + (r & 1) * 6) % 12; return shade('floor', (y % 6 === 0 || q === 0 ? .08 : .24) + (hash(x, y) - .5) * .06 + (vnoise(x, y, 8, 32) > .66 ? -.08 : 0), x, y); }), pad32((x, y) => x % 16 === 0 || y % 16 === 0 ? shade('floor', .3) : vnoise(x, y + 7, 8, 32) > .8 ? shade('floor', .5, x, y) : shade('grey', .66 + (hash(x, y) - .5) * .06, x, y)), pad32((x, y) => { for (const [a, w, k] of [[2, 7, 'brass'], [12, 4, 'steel'], [20, 9, 'floor']]) if (y >= a && y < a + w) return shade(vnoise(x, y, 7, 32) > .55 ? 'brass' : k, .1 + .55 * rod(y - a, w) + (x % 16 < 2 ? .12 : 0), x, y); return shade('floor', .08); })];
const LAMP7 = CEIL7.map((t, k) => [true, false].map(on => pad32((x, y) => { const tube = k === 1, i = tube ? abs(y - 15.5) < 5 && abs(x - 15.5) < 14 : hypot(x - 15.5, y - 15.5) < 7.5, core = tube ? abs(y - 15.5) < 2.6 && abs(x - 15.5) < 12.5 : hypot(x - 15.5, y - 15.5) < 5.2; if (core) return on ? shade('glow', tube ? 1 : (x + y) % 5 === 0 ? .4 : .9) : shade('steel', .22); if (i) return shade(tube ? 'grey' : 'steel', tube ? .7 : .34); return t[y * 32 + x]; })));
LOOK[7] = { amb: .035, att: .011, near: .15, reach: .2, pow: .86, floor: slab, ceil: CEIL7[0], on: LAMP7[0][0], off: LAMP7[0][1], jag: JAG7[0], stud: T.stud2, rubble: rubble2, rim: ['floor', .85], deb: ['floor', 'grey', 'brass'], map: [138, 116, 72] };

/* ===== 파이프 모형 ===== */
function tube(F, a, b, r, paint, n = 8) { // 두 점을 잇는 둥근 관
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = hypot(...d), k = d.map(v => v / L), h = abs(k[2]) > .9 ? [1, 0, 0] : [0, 0, 1]; let e = [k[1] * h[2] - k[2] * h[1], k[2] * h[0] - k[0] * h[2], k[0] * h[1] - k[1] * h[0]]; const m = hypot(...e); e = e.map(v => v / m); const g = [k[1] * e[2] - k[2] * e[1], k[2] * e[0] - k[0] * e[2], k[0] * e[1] - k[1] * e[0]], P = (i, o) => { const q = i * TAU / n; return o.map((v, j) => v + (e[j] * cos(q) + g[j] * sin(q)) * r); };
  for (let i = 0; i < n; i++) { const q = (i + .5) * TAU / n; quad(F, [P(i + 1, b), P(i, b), P(i, a), P(i + 1, a)], e.map((v, j) => v * cos(q) + g[j] * sin(q)), (s, u, v, w, h) => paint(u + i * 5, v, h), 32); }
}
const rust7 = (sd, c = 'steel') => (u, v, h) => { const k = vnoise(u + sd * 13, v + sd * 7, 6); return shade(k > .5 ? 'brass' : c, .3 + k * .34 + (hash(u, v, sd) - .5) * .14, u, v); }, flange = (u, v) => shade('steel', .4 + (u % 3 ? 0 : .3)), hazard = (u, v) => shade(v % 9 < 4 ? 'red' : 'grey', v % 9 < 4 ? .55 : .86, u, v), hole = (s, u, v, w, h) => { const r = hypot(u - w / 2 + .5, v - h / 2 + .5) / (w / 2); return r > 1 ? 0 : r > .74 ? shade('brass', .55) : shade('steel', .03); };
const PIPES = { // 이름: [모형, 벽에서 떨어진 거리]
  pv1: [F => { tube(F, [0, 0, 0], [0, 0, 1.84], .09, rust7(1)); for (const z of [.3, 1.3]) tube(F, [0, 0, z], [0, 0, z + .06], .13, flange); }, .14], pv2: [F => { tube(F, [0, 0, 0], [0, 0, 1.84], .17, rust7(2, 'floor'), 10); tube(F, [0, 0, .8], [0, 0, .9], .22, flange, 10); }, .22], pv3: [F => { tube(F, [0, -.15, 0], [0, -.15, 1.84], .07, rust7(3)); tube(F, [0, .02, 0], [0, .02, 1.84], .06, rust7(4, 'wall')); tube(F, [0, .2, 0], [0, .2, 1.1], .1, rust7(5)); tube(F, [0, .2, 1.1], [-.16, .2, 1.25], .1, rust7(5)); }, .14],
  ph1: [F => { tube(F, [0, -.52, .1], [0, .52, .1], .1, rust7(6)); tube(F, [0, .1, .1], [0, .17, .1], .14, flange); }, .14], ph2: [F => { tube(F, [0, -.52, .17], [0, .52, .17], .17, rust7(7, 'floor'), 10); tube(F, [0, -.2, .17], [0, -.1, .17], .22, flange, 10); }, .22],
  el1: [F => { tube(F, [0, 0, 0], [0, 0, .62], .13, rust7(8), 9); tube(F, [0, 0, .62], [-.3, 0, .8], .13, rust7(8), 9); tube(F, [0, 0, .5], [0, 0, .57], .18, flange, 9); }, .3], el2: [F => { tube(F, [0, 0, 1.84], [0, 0, 1.1], .12, rust7(9, 'wall'), 9); tube(F, [0, 0, 1.1], [-.3, 0, .95], .12, rust7(9, 'wall'), 9); tube(F, [0, 0, 1.2], [0, 0, 1.28], .17, flange, 9); }, .3],
  sb1: [F => { tube(F, [-.24, 0, .13], [.2, 0, .13], .13, rust7(10), 9); tube(F, [.14, 0, .13], [.2, 0, .13], .17, flange, 9); quad(F, [[.205, .16, .29], [.205, -.16, .29], [.205, -.16, -.03], [.205, .16, -.03]], [1, 0, 0], hole, 32); }, .22], sb2: [F => { tube(F, [0, 0, -.1], [0, 0, .42], .14, rust7(11), 9); quad(F, [[-.16, .16, .425], [.16, .16, .425], [.16, -.16, .425], [-.16, -.16, .425]], [0, 0, 1], hole, 32, true); }, .19],
  steam: [F => { tube(F, [0, 0, 0], [0, 0, 1.84], .13, rust7(12, 'grey'), 10); tube(F, [0, 0, .74], [0, 0, 1.3], .137, hazard, 10); tube(F, [0, 0, .68], [0, 0, .74], .18, flange, 10); tube(F, [0, 0, 1.3], [0, 0, 1.36], .18, flange, 10); tube(F, [.1, 0, 1.02], [.2, 0, 1.02], .04, flange, 6); quad(F, [[.21, .13, 1.15], [.21, -.13, 1.15], [.21, -.13, .89], [.21, .13, .89]], [1, 0, 0], (s, u, v, w, h) => { const r = hypot(u - w / 2 + .5, v - h / 2 + .5); return r > 3.9 ? 0 : r > 2.7 || r < 1 || abs(u - w / 2 + .5) < .8 || abs(v - h / 2 + .5) < .8 ? shade('red', .66) : 0; }, 32, true); }, .17]
};
for (const k in PIPES) KIND[k] = [PIPES[k][0], 1e9, 0, 'brass'];

/* ===== 배치 ===== */
function cellar(seed) { for (let tries = 0; ; tries++) { const m = digCellar((seed + tries * 7331) ^ 0x6a11); if (m || tries > 40) return m; } }
function digCellar(sd) {
  const R = seeded(sd), ri = n => floor(R() * n), fx = R() < .5, fy = R() < .5, at = (x, y) => y * N + x; grid.fill(1); canal.fill(0); area.fill(-1); blk.fill(0); hint.fill(0); lamps = []; lampAt.fill(0); floorT = none(); ceilC = none(); wetT = none(); dmg = new Map(); wallHp.fill(CELLAR.wall); const deck = new Set(), gates = [], Hd = (N - 1) / 3, Wd = 9 + floor((Hd - 27) / 3), X1 = 3 * Wd, X2 = N - 1 - 3 * Wd, big = Hd / 27; // 미로의 세로·가로 칸 수, 하수도가 시작하고 끝나는 곳
  const open = (x, y, a) => { grid[at(x, y)] = 0; if (area[at(x, y)] < 0) area[at(x, y)] = a; };
  // 1) 하수도: 꺾이고 갈라지는 굴. 가운데로 폐수가 흐르고 양옆에 좁은 통로가 있다
  const SL = [0, 1, 2, 3].map(i => X1 + 2 + round(i * (X2 - X1 - 9) / 3)), Bn = round((N - 8) / 12.4), br = Bn === 6 && N === 82 ? [2, 15, 28, 41, 54, 67, 76] : Array.from({ length: Bn + 1 }, (_, i) => 2 + round(i * (N - 8) / Bn)), act = []; for (let i = 0; i < Bn; i++) { const p = i ? act[i - 1] : [2 + ri(2)], a = new Set([ri(4)]); if (R() < .62) a.add(ri(4)); if (i && [...a].every(q => p.includes(q))) a.add((p[0] + 1 + ri(3)) % 4); act.push([...a]); }
  for (let i = 0; i < Bn; i++) for (const q of act[i]) for (let y = br[i]; y <= br[i + 1] + 3; y++) for (let k = 0; k < 5; k++) open(SL[q] + k, y, 0);
  for (let i = 0; i <= Bn; i++) { const q = [...(act[i - 1] || []), ...(act[i] || [])], a = SL[min(...q)], b = SL[max(...q)] + 4; for (let y = br[i]; y < br[i] + 4; y++) for (let x = a; x <= b; x++) open(x, y, 0); const d = R() < .5 ? 1 : 2; for (let x = a + 1; x < b; x++) for (const y of [br[i] + 1, br[i] + 2]) canal[at(x, y)] = d; if (b - a > 6) for (const y of [1, 2]) { const m = a + 3 + ri(b - a - 5); canal[at(m, br[i] + y)] = 0; deck.add(at(m, br[i] + y)); if (y === 2) { canal[at(m, br[i] + 1)] = 0; deck.add(at(m, br[i] + 1)); } } }
  for (let i = 0; i < Bn; i++) for (const q of act[i]) { const mid = br[i] + 7 + ri(4), d = 3; for (let y = br[i] + 3; y <= br[i + 1]; y++) for (let k = 1; k < 4; k++) { const c = at(SL[q] + k, y); if (y === br[i] + 3 || y === br[i + 1] || y === mid) { canal[c] = 0; deck.add(c); } else canal[c] = d; } }
  // 2) 두 칸 너비의 좁은 미로: 왼쪽은 붉은 문, 오른쪽은 파이프
  const gate = (x0, i, j, k) => { const x = x0 + 3 * i, y = 3 * j, n = 1 + ri(2), c = k === 0 ? at(x + 3, y + n) : k === 1 ? at(x, y + n) : k === 2 ? at(x + n, y + 3) : at(x + n, y); if (grid[c] !== 1 || gates.includes(c)) return false; gates.push(c); grid[c] = 4; area[c] = 1; return true; };
  const maze = (x0, a, braid, extra, shut = 0) => {
    const id = (i, j) => j * Wd + i, vis0 = new Set([0]), st = [[0, 0]], deg = new Uint8Array(Wd * Hd), L = new Set(), link = (i, j, k) => { const x = x0 + 3 * i, y = 3 * j, q = id(i, j) * 4 + k; if (L.has(q)) return; L.add(q); L.add(id(i + DX[k], j + DY[k]) * 4 + (k ^ 1)); deg[id(i, j)]++; deg[id(i + DX[k], j + DY[k])]++; if (R() < shut) { gate(x0, i, j, k); return; } for (let n = 1; n < 3; n++) { if (k === 0) open(x + 3, y + n, a); else if (k === 1) open(x, y + n, a); else if (k === 2) open(x + n, y + 3, a); else open(x + n, y, a); } }, inb = (i, j) => i >= 0 && j >= 0 && i < Wd && j < Hd;
    for (let j = 0; j < Hd; j++) for (let i = 0; i < Wd; i++) for (let b = 1; b < 3; b++) for (let c = 1; c < 3; c++) open(x0 + 3 * i + c, 3 * j + b, a);
    while (st.length) { const [i, j] = st[st.length - 1], c = []; for (let k = 0; k < 4; k++) if (inb(i + DX[k], j + DY[k]) && !vis0.has(id(i + DX[k], j + DY[k]))) c.push(k); if (!c.length) { st.pop(); continue; } const k = c[ri(c.length)]; vis0.add(id(i + DX[k], j + DY[k])); link(i, j, k); st.push([i + DX[k], j + DY[k]]); if (R() < .1) st.splice(0, 0, st.pop()); }
    for (let j = 0; j < Hd; j++) for (let i = 0; i < Wd; i++) { if (deg[id(i, j)] === 1 && R() < braid || R() < extra) { const k = ri(4); if (inb(i + DX[k], j + DY[k])) link(i, j, k); } } return deg;
  };
  maze(0, 1, .4, .04, CELLAR.shut); maze(X2, 2, .75, .13);
  for (let k = 0, n = 0; k < 900 && n < round(CELLAR.extra * big * big); k++) { const i = ri(Wd), j = ri(Hd), q = ri(4), a = i + DX[q], b = j + DY[q]; if (a < 0 || b < 0 || a >= Wd || b >= Hd) continue; const x = 3 * i, y = 3 * j, w = [1, 2].map(m => q === 0 ? at(x + 3, y + m) : q === 1 ? at(x, y + m) : q === 2 ? at(x + m, y + 3) : at(x + m, y)); if (w.some(c => grid[c] !== 1) || gates.some(g => hypot(g % N - w[0] % N, floor(g / N) - floor(w[0] / N)) < 5)) continue; if (gate(0, i, j, q)) n++; } // 벽에 난 지름길 문
  const pass = (j, left) => { for (const y of [3 * j + 1, 3 * j + 2]) { if (left) for (let x = X1; x < X2 && grid[at(x, y)]; x++) open(x, y, 0); else for (let x = X2; x > X1 && grid[at(x, y)]; x--) open(x, y, 0); } };
  for (const [j, l] of [[17, true], [22, true], [7, false], [14, false]]) pass(round(j * big) + ri(3), l); // 파이프 미로 → 하수도 → 붉은 문 미로
  for (let k = 0; k < N; k++) grid[k] = grid[(N - 1) * N + k] = grid[k * N] = grid[k * N + N - 1] = 2;
  // 뒤집기
  const g2 = grid.slice(0, N * N), c2 = canal.slice(0, N * N), a2 = area.slice(0, N * N), dk = new Set(); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const c = at(fx ? N - 1 - x : x, fy ? N - 1 - y : y), o = at(x, y); grid[c] = g2[o]; area[c] = a2[o]; const w = c2[o]; canal[c] = w && (w < 3 ? (fx ? 3 - w : w) : fy ? 7 - w : w); if (deck.has(o)) dk.add(c); } const flip = o => { const x = o % N, y = floor(o / N); return at(fx ? N - 1 - x : x, fy ? N - 1 - y : y); };
  const s0 = flip(at(X2 + 3 * (Wd - 2 + ri(2)) + 1, 3 * ri(3) + 1)), sx = s0 % N + .5, sy = floor(s0 / N) + .5;
  // 3) 진짜 출구: 붉은 문 미로의 외벽. 하수도에서 들어온 자리에서 멀수록 좋다
  bfs(flow, sx | 0, sy | 0); let best = -1, ex = null; for (let k = 1; k < N - 1; k++) for (const [dx, dy, d] of [[0, k, 1], [N - 1, k, 0], [k, 0, 3], [k, N - 1, 2]]) { const cx = dx - DX[d], cy = dy - DY[d], c = at(cx, cy); if (area[c] !== 1 || flow[c] < 0) continue; const f = flow[c] + R() * 8; if (f > best && f < CELLAR.route[1] * big) { best = f; ex = { cx, cy, dx, dy }; } } if (!ex || best < CELLAR.route[0] * big) return null; grid[at(ex.dx, ex.dy)] = 3;
  // 4) 벽, 바닥, 천장
  for (let c = 0; c < N * N; c++) { const g = grid[c], a = max(0, area[c]); if (!g || g === 4) { floorT[c] = dk.has(c) ? grateF : FLOOR7[a]; ceilC[c] = CEIL7[a]; } else for (let s = 0; s < 4; s++) { const q = R(), k = areaOf(c, s); face[c * 4 + s] = g === 3 ? T.trueDoor : k === 0 && q > .94 ? outlet : W7[k][q * 30 % 3 | 0]; } }
  markWay(sx, sy, ex, R);
  // 5) 붉은 문: 바깥으로 나가는 문처럼 보이지만 미로의 다른 곳으로 이어진다. 부수면 지나갈 수 있다
  const reach = flow.slice(), fake = gates.map((o, id) => { const c = flip(o); grid[c] = 5; wallHp[c] = CELLAR.door; for (let s = 0; s < 4; s++) face[c * 4 + s] = T.redDoor; return { id, c, x: c % N + .5, y: floor(c / N) + .5, open: false }; });
  // 6) 불빛: 하수도는 드문드문, 붉은 문 미로는 깜빡이고, 파이프 미로는 거의 없다
  const hung = []; for (let c = 0; c < N * N; c++) { if (grid[c] || area[c] < 0) continue; const a = area[c], x = c % N, y = floor(c / N), q = R(); if (q > [.09, .16, .035][a] && hypot(x + .5 - sx, y + .5 - sy) > 1.2 || hung.some(h => hypot(h[0] - x, h[1] - y) < [5, 3.2, 6][a])) continue; hung.push([x, y]); const k = R(), near = hypot(x + .5 - sx, y + .5 - sy) < 4; hangLamp(x, y, near ? 0 : a === 1 ? (k < .72 ? 1 : k < .82 ? 0 : 2) : a ? (k < .5 ? 1 : 2) : k < .3 ? 0 : k < .6 ? 1 : 2, R, true, [.8, .95, .6][a]); const l = lamps[lamps.length - 1]; [l.on, l.off] = LAMP7[a]; }
  { const l = { x: ex.cx + .5, y: ex.cy + .5, kind: 0, p: 1.1, v: 1, t: 0, ph: 0 }; l.ox = round(l.x * LS) - LR * LS; l.oy = round(l.y * LS) - LR * LS; lamps.push(l); } lightAll();
  for (let c = 0; c < N * N; c++) { const v = [.045, .12, 0][area[c]]; if (v) for (let j = 0; j < LS; j++) for (let i = 0; i < LS; i++) lmS[(floor(c / N) * LS + j) * LN + (c % N) * LS + i] += v; }
  // 7) 웅덩이: 바닥이 온통 젖어 있다
  for (let k = 0; k < 210 * big * big; k++) { const x = k ? 2 + R() * (N - 4) : sx + 1, y = k ? 2 + R() * (N - 4) : sy, r = .5 + R() * 1.3, e = .7 + R() * .7; texels(x - r * 1.3, y - r * 1.3, x + r * 1.3, y + r * 1.3, (c, i, wx, wy, a, b) => { if (canal[c] || dk.has(c)) return; const q = hypot((wx - x) * e, wy - y) / r + (vnoise(wx * 32, wy * 32, 13) - .5) * .85 + (vnoise(wx * 32, wy * 32, 5) - .5) * .2; if (q > .84) return; if (!floorT[c]?.own) ownFloor(c); if (q < .72) { (wetT[c] || (wetT[c] = new Uint8Array(1024)))[i] = 1; floorT[c][i] = shade(area[c] === 1 ? 'wall' : 'floor', area[c] === 1 ? .3 : .1 + hash(a, b) * .04, a, b); } else floorT[c][i] = shade('floor', .2 + hash(a, b) * .05, a, b); }); }
  // 8) 파이프
  const fu = [], put = (k, x, y, z, a, o = {}) => { const m = mesh(k), f = { id: fu.length, k, m, x, y, a, c: cos(a), s: sin(a), z, rx: 0, ry: 0, hx: m.hx, hy: m.hy, hh: m.hh, r: max(.24, (m.hx + m.hy) * .5), hp: 1e9, flo: false, dk: 0, hit: 0, kn: 0, pipe: true, px: k[0] === 'p' && k[1] === 'h' ? 0 : .13, ...o }; fu.push(f); return f; }, sides = c => [0, 1, 2, 3].filter(s => grid[c + DX[s] + DY[s] * N] === 1 || grid[c + DX[s] + DY[s] * N] === 2);
  const atDoor = (x, y) => fake.some(f => hypot(f.x - x, f.y - y) < 1.9); // 붉은 문 앞은 비워 둔다
  const wallAt = (k, c, s, z, o) => { const w = c + DX[s] + DY[s] * N; if (area[c] && k !== 'ph1' && (c % N % 3 === 0 || floor(c / N) % 3 === 0)) return null; /* 통로 입구는 비워 둔다 */ if (hint[w] || atDoor(c % N + .5, floor(c / N) + .5) || o?.steam && hypot(c % N + .5 - sx, floor(c / N) + .5 - sy) < 3) return null; const g = PIPES[k][1], j = (R() - .5) * .5; return put(k, c % N + .5 + DX[s] * (.5 - g) + DY[s] * j, floor(c / N) + .5 + DY[s] * (.5 - g) + DX[s] * j, z, atan2(-DY[s], -DX[s]), o); };
  const cells = [[], [], []]; for (let c = 0; c < N * N; c++) if (!grid[c] && area[c] >= 0 && !canal[c] && reach[c] >= 0) cells[area[c]].push(c); const dist = (c, x, y) => hypot(c % N + .5 - x, floor(c / N) + .5 - y);
  const jets = []; for (const [a, n] of [[2, .62], [0, .24], [1, .14]]) for (let k = 0, m = 0; k < 900 && m < CELLAR.steam * n * big * big; k++) { const c = cells[a][ri(cells[a].length)], q = sides(c); if (!q.length || jets.some(j => dist(c, j.x, j.y) < 4.5)) continue; const f = wallAt('steam', c, q[ri(q.length)], 0, { steam: true }); if (f) { jets.push(f); m++; } }
  for (const [a, p] of [[2, .62], [0, .13], [1, .03]]) for (const c of cells[a]) { const q = sides(c); if (q.length && R() < p && !jets.some(j => dist(c, j.x, j.y) < 1)) { const s = q[ri(q.length)], t = R(); if (t < .3) wallAt(['pv1', 'pv2', 'pv3'][ri(3)], c, s, 0); else if (t < .52) wallAt('ph1', c, s, R() * 1.5); else if (t < .64) wallAt('ph2', c, s, R() < .5 ? 0 : 1 + R() * .4); else if (t < .8) wallAt(R() < .5 ? 'el1' : 'el2', c, s, 0); else if (t < .93) wallAt('sb1', c, s, .2 + R() * 1.2); else wallAt('sb2', c, s, 0, { rx: (R() - .5) * .8, ry: (R() - .5) * .8 }); } if (R() < p * .34 && !atDoor(c % N + .5, floor(c / N) + .5)) { const v = R() < .5; put(R() < .6 ? 'ph1' : 'ph2', c % N + .5 + (R() - .5) * .6, floor(c / N) + .5 + (R() - .5) * .6, 1.42 + R() * .1, v ? 0 : PI / 2, { air: true }); } }
  // 산탄: 파이프 미로에 많다
  const loot = []; for (let k = 0; k < 3000 && loot.length < mob(17); k++) { const a = R() < .6 ? 2 : ri(3), c = cells[a][ri(cells[a].length)]; if (dist(c, sx, sy) > 8 && loot.every(l => dist(c, ...l) > 9)) loot.push([c % N + .5, floor(c / N) + .5]); }
  let sa = 0, bl = 0; for (let k = 0; k < 16; k++) { const a = k * TAU / 16 + .02; let t = 0; while (t < 14 && !solid(sx + cos(a) * t, sy + sin(a) * t)) t += .3; if (t > bl) { bl = t; sa = a; } }
  return { sx, sy, sa, gun: null, ex, fu, loot, fake };
}
function lurk(pickC, at) { // 구역마다 다른 것이 기다린다
  const all = [[], [], []]; for (let c = 0; c < N * N; c++) if (!grid[c] && !canal[c] && area[c] >= 0 && hypot(c % N + .5 - G.x, floor(c / N) + .5 - G.y) > 13) all[area[c]].push(c); const by = a => at(all[a][random() * all[a].length | 0]);
  for (const [k, a, n] of [[0, 0, 6], [0, 1, 4], [0, 2, 8], [2, 1, 9], [2, 2, 3], [2, 0, 2]]) for (let i = 0; i < mob(n); i++) spawn(k, ...by(a)); for (const [a, n] of [[0, 5], [2, 6], [1, 1]]) for (let i = 0; i < mob(n); i++) swarm(...by(a), 5 + floor(random() * 4));
}

/* ===== 증기, 폐수, 가짜 문 ===== */
function hitPipe(f, d, quiet) { f.hit = .08; if (!quiet) sfx.metal(f.x, f.y); if (f.steam) return ventSteam(f); if (!quiet && !G.told.pipe) { G.told.pipe = 1; say('녹슨 파이프는 부서지지 않는다. 빨간 줄무늬 파이프는 조심하자.'); } }
function ventSteam(f) { // 증기 파이프가 터진다
  const v = G.vents.find(v => v.f === f); if (v) { if (v.t < CELLAR.vent - 1) net.did('v', f.id); v.t = CELLAR.vent; return; } net.did('v', f.id); G.vents.push({ f, x: f.x + f.c * .2, y: f.y + f.s * .2, z: 1.02, dx: f.c, dy: f.s, t: CELLAR.vent, tk: 0, snd: 0 }); sfx.burst(f.x, f.y); G.shake = max(G.shake, .35); if (!G.told.vent) { G.told.vent = 1; say('증기 파이프가 터졌다! 증기는 나와 적 모두를 다치게 한다.', 4); }
}
function burstRed(c, x, y) { // 붉은 문이 부서진다
  for (let k = 0; k < 64; k++) part(x + random(), y + random(), rr(.1, 1.5), rr(-2.4, 2.4), rr(-2.4, 2.4), rr(-.2, 2.6), rr(1.5, 5), shade(random() < .78 ? 'red' : 'wood', rr(.2, .75)), rr(.03, .12), 9, .3); sfx.crack(x + .5, y + .5); sfx.crumble(x + .5, y + .5); G.shake = max(G.shake, .4); G.stats.fake = (G.stats.fake || 0) + 1;
  if (net.apply) return; if (random() < CELLAR.alarm) { spawnNear(random() < .6 ? 2 : 0, 7, 18); say('붉은 문을 부쉈다! 소리를 듣고 무언가 다가온다.', 3.5); } else if (!G.told.redOut) { G.told.redOut = 1; say('붉은 문을 부쉈다. 문 너머로 지나갈 수 있다.', 3.5); }
}
const foulSplash = () => { for (let k = 0; k < 5; k++) part(G.x + rr(-.35, .35), G.y + rr(-.35, .35), .04, rr(-.8, .8), rr(-.8, .8), rr(.8, 1.9), rr(.25, .5), shade('wall', rr(.3, .8)), rr(.02, .045), 9, 0); }, clubCellar = () => clubHouse();
function cellarTick(dt) {
  if ((G.nearT -= dt) < 0) { G.nearT = .25; G.near = G.fu.filter(f => abs(f.x - G.x) < 15 && abs(f.y - G.y) < 15); G.hard = G.near.filter(f => !f.air); } for (const f of G.near) f.hit = max(0, f.hit - dt);
  for (const e of G.en) if (e.k === 3 && e.st === 'die') { e.z = max(.02, e.z - dt * 4); for (const s of e.seg) s[2] += (e.z - s[2]) * min(1, dt * 5); }
  // 폐수
  const inC = !!canal[(G.y | 0) * N + (G.x | 0)] && G.z < .05; if (inC && !G.pit) { sfx.splash(); foulSplash(); } G.pit = inC ? 1 : 0; G.sink += ((inC ? .42 : 0) - G.sink) * min(1, dt * 9); if (G.sink < .004) G.sink = 0;
  if (inC && !G.dieT) { if (!G.told.foul) { G.told.foul = 1; say('폐수다. 안에 있으면 체력이 계속 줄어든다.', 3.5); } if ((G.foulT += dt) >= 1) { G.foulT -= 1; G.hp -= CELLAR.foul; sfx.fizz(); if (G.hp <= 0) { G.by = 'foul'; G.hp = .01; hurtMe(1); } } } else G.foulT = 0;
  // 물소리는 수로에 가까울수록 커진다
  if ((G.farT -= dt) < 0) { G.farT = .4; let b = 9; const X = G.x | 0, Y = G.y | 0; for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) { const c = (Y + j) * N + X + i; if (X + i > 0 && Y + j > 0 && X + i < N && Y + j < N && canal[c]) b = min(b, hypot(i, j)); } sfx.flowing(lerp(.62, .14, clamp(b / 9))); }
  if ((G.ratT -= dt) < 0) { G.ratT = rr(...CELLAR.rat); const a = random() * TAU, d = rr(2.5, 9); sfx.rat(G.x + cos(a) * d, G.y + sin(a) * d); }
  if (random() < dt * 6) { const a = random() * TAU, d = rr(.8, 7), x = G.x + cos(a) * d, y = G.y + sin(a) * d; if (!solid(x, y)) part(x, y, HC - .05, 0, 0, 0, 1.2, shade('glow', .4), .02, 9, 0); } // 천장에서 떨어지는 물방울
  // 증기
  for (const v of G.vents) {
    v.t -= dt; if ((v.snd -= dt) < 0) { v.snd = .55; sfx.steam(v.x, v.y); } if (hypot(v.x - G.x, v.y - G.y) < 20) for (let n = dt * 62 + random(); n >= 1; n--) { const s = rr(2.6, 4.6); part(v.x, v.y, v.z + rr(-.05, .05), v.dx * s + rr(-.7, .7), v.dy * s + rr(-.7, .7), rr(-.5, .9), rr(.45, .9), shade('grey', rr(.72, 1)), rr(.07, .13), -1, 0, rr(2.4, 4.4)); }
    if ((v.tk -= dt) > 0) continue; v.tk = .2; const inJet = (x, y, r) => { const a = (x - v.x) * v.dx + (y - v.y) * v.dy, b = abs(-(x - v.x) * v.dy + (y - v.y) * v.dx); return a > -.3 && a < CELLAR.reach && b < .32 + a * .24 + r; };
    if (!G.dieT && inJet(G.x, G.y, .12) && clearLine(v.x, v.y, G.x, G.y)) { G.by = 'steam'; hurtMe(CELLAR.me * .2); if (!G.dieT) G.by = ''; } for (const e of G.en) if (e.hp > 0 && (!net.on || e.own === net.me) && inJet(e.x, e.y, TYPES[e.k].r * .5) && clearLine(v.x, v.y, e.x, e.y)) { if (!(e.scald > G.t)) voice(e, 1.4); e.scald = G.t + .7; e.hitT = .06; if (e.st === 'idle') e.st = 'chase'; if ((e.hp -= CELLAR.foe * .2) <= 0) kill(e); }
  } G.vents = G.vents.filter(v => v.t > 0);
  for (const f of G.fake) if (!f.open && abs(f.x - G.x) < 1.15 && abs(f.y - G.y) < 1.15 && !G.dieT && grid[f.c] === 5) { f.open = true; sfx.rattle(f.x, f.y); if (!G.told.red) { G.told.red = 1; say('붉은 문은 잠겨 있다. 쏘거나 후려쳐서 부수면 지나갈 수 있다.', 4.5); } }
  { // 부서진 문틀에 걸리면 문 가운데로 미끄러진다
    const v = hypot(G.vx, G.vy); if (v > .4) { const hx = abs(G.vx) > abs(G.vy), cx = (hx ? G.x + Math.sign(G.vx) * .8 : G.x) | 0, cy = (hx ? G.y : G.y + Math.sign(G.vy) * .8) | 0; let best = null; for (const m of [0, 1, -1]) { const x = cx + (hx ? 0 : m), y = cy + (hx ? m : 0), o = hx ? y + .5 - G.y : x + .5 - G.x; if (grid[y * N + x] === 4 && abs(o) < .75 && (!best || abs(o) < abs(best))) best = o; } if (best && abs(best) > .04) { const d = Math.sign(best) * min(abs(best), 2.4 * dt); slide(G, hx ? 0 : d, hx ? d : 0, PLAYER.r); } } }
  const zn = area[(G.y | 0) * N + (G.x | 0)]; if (zn >= 0 && !G.told['zone' + zn] && G.t > 1) { G.told['zone' + zn] = 1; if (zn === 0) say('하수도다. 폐수를 피해 가장자리로 걷자.', 4); else if (zn === 1) say('붉은 문 미로다. 진짜 출구는 흰색과 초록색 문 하나뿐이다.', 4.5); }
  if (!G.dieT && (G.spawnT -= dt) < 0) { G.spawnT = rr(7, 12) * net.slow(); let n = 0; for (const e of G.en) if (e.hp > 0 && e.st !== 'idle' && (!net.on || e.own === net.me)) n += e.k === 3 ? .15 : 1; if (n < 5) { const a = area[(G.y | 0) * N + (G.x | 0)], q = random(); if (a === 1) spawnNear(q < .6 ? 2 : 0, 9, 22); else if (q < .45) swarmNear(); else spawnNear(a === 2 && q > .85 ? 2 : 0, 9, 22); } }
}

/* ===== 화면: 바닥보다 낮은 수로와 흐르는 폐수 ===== */
function foulWater(x, y, o, d, wx, wy, px, py, cz, hor, A, F, tm) {
  const k = 1 + CELLAR.depth / max(.2, cz), X = px + (wx - px) * k, Y = py + (wy - py) * k, c = canal[(Y | 0) * N + (X | 0)], by = BAY[(x & 3) + ((y & 3) << 2)];
  if (!c) { // 수로 옆벽
    let lo = 1, hi = k; for (let i = 0; i < 5; i++) { const m = (lo + hi) / 2; if (canal[(py + (wy - py) * m | 0) * N + (px + (wx - px) * m | 0)]) lo = m; else hi = m; } const v = (hi - 1) / (k - 1), u = (px + (wx - px) * hi + py + (wy - py) * hi) * 32 | 0, l = (lm[(wy * LS | 0) * LN + (wx * LS | 0)] * A + F) * (1 - .35 * v) + by | 0, p = v < .14 ? shade('grey', .5, x, y) : v > .6 ? shade('wall', .3 + hash(u, v * 8 | 0) * .16, x, y) : shade('floor', (u % 12 === 0 || (v * 10 | 0) === 4 ? .14 : .36) + hash(u >> 2, v * 8 | 0) * .08, x, y); return cmap[(l > LV ? LV : l < 0 ? 0 : l) * 256 + p];
  }
  const t = tm * 1.15, fx = c === 1 ? -t : c === 2 ? t : 0, fy = c === 3 ? -t : c === 4 ? t : 0, n = WN[((X + fx) * 24 & 127) + (((Y + fy) * 24 & 127) << 7)] * .62 + WN[((X + fx * 1.7) * 9 + 31 & 127) + (((Y + fy * 1.7) * 9 & 127) << 7)] * .72 - .67, L = min(1.1, (lm[(Y * LS | 0) * LN + (X * LS | 0)] * A + F) / LV), d2 = d * k, q = clamp(x + n * 9 / (1 + d * .16) | 0, 0, W - 1), D = colD[q], zr = cz * (D - d2) / d2, yr = clamp((zr < HC ? hor + (cz - max(0, zr)) * focal / D : hor - (HC - cz) * focal / (d2 * (1 + HC / cz))) + n * 4 | 0, 0, y - 1), m = out[yr * W + q], foam = n > .2 ? (n - .2) * 330 * L : 0, di = (by - .5) * 7;
  const R = 58 * L + foam * .74 + (m & 255) * .36 + di, Q = 70 * L + foam * .84 + (m >> 8 & 255) * .4 + di, B = 24 * L + foam * .42 + (m >> 16 & 255) * .3 + di; return (0xff000000 | (B > 255 ? 255 : B < 0 ? 0 : B) << 16 | (Q > 255 ? 255 : Q < 0 ? 0 : Q) << 8 | (R > 255 ? 255 : R < 0 ? 0 : R)) >>> 0;
}

const arrows = () => { // 점검용(#test): 화살표가 붙은 벽과 실제 출구 방향
  const r = [], D = new Int16Array(N * N); bfs(D, G.ex.cx, G.ex.cy);
  for (let c = 0; c < N * N; c++) for (let s = 0; s < 4; s++) { const f = face[c * 4 + s]; if (![T.arrowL, T.arrowR, T.arrowBL, T.arrowBR, T.arrowPL, T.arrowPR].includes(f)) continue; const lf = [T.arrowL, T.arrowBL, T.arrowPL].includes(f); const x = c % N - DX[s], y = floor(c / N) - DY[s], L = D[(y - DX[s]) * N + x + DY[s]] , R = D[(y + DX[s]) * N + x - DY[s]]; r.push({ x: x + .5 - DX[s] * .9, y: y + .5 - DY[s] * .9, a: atan2(DY[s], DX[s]), want: `왼쪽 ${L} 오른쪽 ${R}, 여기 ${D[y * N + x]}, 그림 ${lf ? '왼쪽' : '오른쪽'}` }); }
  return r;
};
if (location.hash === '#test') window.backroom = { net, talk, get crowd() { return crowd; }, set crowd(v) { crowd = v; }, arrows, breakWall, fell, scareNear, breakRack, hurtRack, ignite, hurtFu, reveal, houseTick, clearLine, explode, hurtCar, blk, wetAt, get stage() { return stage; }, get g() { return G; }, get mode() { return mode; }, set mode(m) { mode = m; }, grid, get N() { return N; }, flow, step: update, draw, start, spawn, swarm, lamps, buf: () => out, size: () => [W, H], win, newGame, solid, save, keys };
net.wire(); window.claude?.hot?.snapshot?.(save);
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data);
