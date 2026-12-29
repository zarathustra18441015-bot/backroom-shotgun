'use strict';
// 레벨 4 낙원(stage 5): 안개 낀 붉은 숲. 밤 90초와 낮 30초가 번갈아 온다
const CYCLE = { night: 90, day: 30 };              // 밤과 낮의 길이(초)
const TREE = { hp: 20, thick: 20, club: 12, near: 3.4, mid: 8.5 };     // 나무 체력 = hp + 굵기 × thick, 개머리판 한 번에 깎이는 양. 샷건은 near칸 안에서 1발, mid칸 안에서 2발이면 쓰러뜨린다
const MIST = { night: .118, day: .094 };          // 안개 농도: 낮에는 아주 조금 걷힌다
const FAIRY = { max: 3, gap: 26, lose: 19 };        // 팅커벨: 숲 전체의 최대 수, 서로 떨어지는 거리, 쫓다가 포기하는 거리
const HINT = { path: 20, block: 30 };              // 화살표 간격: 길을 따라, 길 밖에서
const SPIDER = { start: 4, max: 6, chance: .16 };   // 스파이더: 처음 무리 수, 최대 수, 새로 나올 확률
const MUSH = { n: 42, heal: .45, near: 1.7, r: 2.7, life: 10, up: 2, down: 4 }; // 버섯: 수, 회복버섯 비율, 반응 거리, 포자 반경(칸), 유지 시간(초), 초당 회복, 초당 피해
const SCARE = { start: 8, max: 11, chance: .42, view: 14.5, viewDay: 20 }; // 허수아비: 처음 수, 밤에 새로 나올 확률, 알아보는 거리

/* ===== 색과 텍스처 ===== */
{
  const p = PALS[5] = PAL0.slice(), set = (n, a, b, d) => { const [k, c] = base[n]; for (let i = 0; i < c; i++) { const t = i / (c - 1), [q, w, u] = t < .5 ? [a, b, t * 2] : [b, d, t * 2 - 1]; for (let j = 0; j < 3; j++) p[(k + i) * 3 + j] = q[j] + (w[j] - q[j]) * u; } };
  set('brass', [70, 40, 4], [226, 170, 26], [255, 240, 120]); set('stain', [24, 6, 40], [122, 38, 176], [226, 150, 255]); // 노란 버섯, 보라 버섯
  set('wall', [34, 3, 14], [168, 22, 44], [255, 128, 74]); set('floor', [9, 5, 16], [46, 22, 50], [126, 70, 96]); // 붉은 풀잎, 검보라 나무껍질
}
const leafT = new Uint8Array(4096), stubT = new Uint8Array(1024), BARK = [], ARROW = new Uint8Array(2048);
for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const a = hash(x, y, 11), b = hash(x >> 1, y >> 1, 12), n = vnoise(x, y, 16, 64); leafT[y * 64 + x] = b > .9 ? shade('wall', .74 + a * .24, x, y) : a > .86 ? shade('floor', .12, x, y) : shade('wall', .2 + n * .22 + b * .26 + (a - .5) * .16, x, y); }
for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) stubT[y * 32 + x] = shade('floor', .3 + hash(x, y) * .2, x, y);
for (let k = 0; k < 3; k++) { const d = new Uint8Array(4096); for (let u = 0; u < 64; u++) for (let v = 0; v < 64; v++) { const q = u + vnoise(v, u, 16, 64) * 5, rg = vnoise(q * 3 + k * 40, v, 8, 192), cr = vnoise(q * 4 + k * 90, v * .5, 4) > .7; d[u * 64 + v] = shade('floor', cr ? .06 : .24 + rg * .34 + (hash(u, v, k) - .5) * .12, u, v); } BARK.push(d); }
for (let u = 0; u < 32; u++) for (let v = 0; v < 64; v++) { const y = v - 27; ARROW[u * 64 + v] = (u > 3 && u < 25 && abs(y) < 2.6 || u >= 16 && u < 29 && abs(abs(y) - (27 - u)) < 2.7 || u > 6 && u < 24 && hash(u, 9) > .7 && y > 0 && y < 4 + hash(u, 4) * 13) && hash(u, v) > .07 && vnoise(u + 60, v, 8, 64) > .3 ? shade('grey', .44 + hash(u, v, 2) * .22) : 0; } // 바랜 페인트
LOOK[5] = { amb: .5, att: 0, near: .1, reach: .2, pow: 1, floor: leafT, ceil: ceilT, on: lampOn, off: lampOff, jag: T.jag, stud: T.stud, rubble, rim: ['wood', .8], deb: ['wood', 'floor', 'wood'], map: [150, 74, 104], beacon: 44 };
const pic = (w, h, f) => { const d = new Uint8Array(w * h); f((x, y, c) => { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < w && y < h) d[y * w + x] = c; }); return { w, h, d }; };
const TUFT = [0, 1, 2, 3].map(k => pic(26, 17, put => { for (let b = 0; b < 13; b++) { const x0 = 4 + hash(b, k, 1) * 18, L = 6 + hash(b, k, 2) * 10, lean = (hash(b, k, 3) - .5) * 9, t0 = .25 + hash(b, k, 4) * .5; for (let i = 0; i < L; i++) { const t = i / L; put(x0 + lean * t * t, 16 - i, shade('wall', t0 + t * .3, b, i)); } } }));
const BUSH = [0, 1, 2].map(k => pic(70, 100, put => { const br = (x, y, a, L, w, n) => { for (let i = 0; i < L; i++) { a += (hash(i + n * 31, k * 7 + (x | 0), 5) - .5) * .22; x += cos(a); y += sin(a); for (let q = 0; q < w; q++) put(x + q, y, shade('floor', .12 + .16 * hash(x | 0, y | 0))); if (n < 5 && i > L * .25 && hash(i, n * 13 + k, 8) > .86) br(x, y, a + (hash(i, k, n) > .5 ? 1 : -1) * (.45 + hash(i, n, k) * .5), (L - i) * .8, max(1, w - 1), n + 1); } }; br(35, 99, -PI / 2, 74, 3, 0); br(33, 99, -PI / 2 - .28, 54, 2, 1); if (k) br(37, 99, -PI / 2 + .34, 48, 2, 2); }));

/* ===== 나무: 칸 안에 선 둥근 줄기 ===== */
const TX = new Float32Array(NN), TY = new Float32Array(NN), TR = new Float32Array(NN), TF = new Float32Array(NN), TD = new Int8Array(NN), THP = new Float32Array(NN); // 중심, 반지름, 화살표가 향한 각, 화살표 방향, 처음 체력
const inTrunk = (c, x, y) => (x - TX[c]) ** 2 + (y - TY[c]) ** 2 < TR[c] * TR[c];
const trunkCross = (c, x0, y0, x1, y1) => { const dx = x1 - x0, dy = y1 - y0, l = dx * dx + dy * dy || 1e-9, t = clamp(((TX[c] - x0) * dx + (TY[c] - y0) * dy) / l); return inTrunk(c, x0 + dx * t, y0 + dy * t); };
function rayTrunk(c, ox, oy, dx, dy, R = TR[c]) { const px = ox - TX[c], py = oy - TY[c], A = dx * dx + dy * dy, b = px * dx + py * dy, D = b * b - A * (px * px + py * py - R * R); if (D < 0) return -1; const t = (-b - sqrt(D)) / A; return t > 0 ? t : -1; }
function woodSlide(o, dx, dy, r) { // 둥근 나무를 따라 미끄러진다
  o.x = clamp(o.x + dx, 1.6, N - 1.6); o.y = clamp(o.y + dy, 1.6, N - 1.6);
  for (let k = 0; k < 2; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const c = ((o.y | 0) + j) * N + (o.x | 0) + i; if (grid[c] !== 6) continue; const x = o.x - TX[c], y = o.y - TY[c], m = TR[c] + r, q = x * x + y * y; if (q < m * m) { const l = sqrt(q) || .01; o.x = TX[c] + x / l * m; o.y = TY[c] + y / l * m; } }
}
const gateMesh = () => { const F = [], s = enamel(.78); solidBox(F, -.7, -1.5, -.1, .9, 1.5, .06, enamel(.5)); solidBox(F, -.18, -1.15, .05, .18, -.8, 2.5, s); solidBox(F, -.18, .8, .05, .18, 1.15, 2.5, s); solidBox(F, -.2, -1.15, 2.5, .2, 1.15, 3.1, (q, u, v, w, h) => q === 'f' || q === 'b' ? (u < 2 || v < 2 || u > w - 3 || v > h - 3 ? shade('steel', .3) : glyph('EXIT', (u - w / 2 + 24) / 3 | 0, (v - 2) / 3 | 0) ? shade('green', 1) : shade('green', .3, u, v)) : s(q, u, v, w, h), ''); quad(F, [[0, -.8, 2.5], [0, .8, 2.5], [0, .8, .06], [0, -.8, .06]], [-1, 0, 0], (q, u, v, w, h) => shade('glow', .86 + .14 * (1 - abs(u - w / 2) / w * 2) + (hash(u, v) - .5) * .06, u, v), 24, true); return { F }; };
const LOGS = {};
function logMesh(r) { // 쓰러지는 통나무
  const k = round(r * 12); if (LOGS[k]) return LOGS[k]; const F = [], n = 8, P = (i, z) => [cos(i * TAU / n) * r, sin(i * TAU / n) * r, z]; for (let i = 0; i < n; i++) { const q = (i + .5) * TAU / n; quad(F, [P(i + 1, 14), P(i, 14), P(i, .5), P(i + 1, .5)], [cos(q), sin(q), 0], (s, u, v) => BARK[k % 3][((u * 3 + i * 9) & 63) * 64 + (v * 3 & 63)], 10); } quad(F, [[-r, -r, .5], [r, -r, .5], [r, r, .5], [-r, r, .5]], [0, 0, -1], (s, u, v) => shade('wood', .5 + hash(u, v) * .3), 16); return LOGS[k] = { F };
}
const stump = r => { const F = []; const q = r * .86; solidBox(F, -q, -q, -.02, q, q, .46, (s, u, v, w, h) => s === 't' ? shade('wood', .72 + (round(hypot(u - w / 2, v - h / 2)) % 3 ? .12 : -.14) + hash(u, v) * .12) : v < 2 + hash(u, 5) * 5 ? shade('wood', .8 + hash(u, v) * .15) : shade('floor', .2 + hash(u, v >> 1) * .3, u, v)); return { F }; };
function woods(seed) {
  let S = seed; for (let tries = 0; ; tries++) {
    const R = seeded((S + tries * 7919) ^ 0x7a11ad), ri = n => floor(R() * n), fx = R() < .5, fy = R() < .5, sx = fx ? N - 8.5 : 8.5, sy = fy ? N - 8.5 : 8.5, ex = { dx: (fx ? 8 : N - 9) + ri(5) * (fx ? 1 : -1), dy: (fy ? 8 : N - 9) + ri(9) * (fy ? 1 : -1) }; ex.cx = ex.dx + (fx ? 1 : -1); ex.cy = ex.dy;
    grid.fill(0); hint.fill(0); const bush = [], set = (c, x, y, r, h) => { grid[c] = 6; TX[c] = x; TY[c] = y; TR[c] = r; hint[c] = h; TD[c] = 0; TF[c] = R() * TAU; wallHp[c] = THP[c] = TREE.hp + r * TREE.thick; };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const c = y * N + x, q = R(), t = R(), u = R(), v = R(); if (x < 2 || y < 2 || x > N - 3 || y > N - 3) { set(c, x + .5, y + .5, x < 1 || y < 1 || x > N - 2 || y > N - 2 ? .502 : .46, 2); continue; }
      if (hypot(x + .5 - sx, y + .5 - sy) < 2.7 || hypot(x - ex.dx, y - ex.dy) < 3.4) continue; let near = 0, side = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (grid[c + i + j * N] === 6 && x + i > 1 && y + j > 1) { near++; if (!i || !j) side++; } if (side || near && R() > .4) continue;
      if (q > .13 + .26 * vnoise(x + S % 97, y, 9)) { if (q > .985) bush.push({ wd: 2, x: x + u, y: y + v, v: ri(3), fl: R() < .5 }); continue; }
      const r = t < .56 ? .16 + u * .1 : t < .88 ? .26 + u * .12 : .39 + u * .07, j = (.49 - r) * 2; set(c, x + .5 + (u - .5) * j, y + .5 + (v - .5) * j, r, 0);
    }
    bfs(flow, sx | 0, sy | 0); if (flow[ex.cy * N + ex.cx] < 0 && tries < 30) continue;
    // 하얀 화살표: 길가의 나무에 그린다
    bfs(flow, ex.cx, ex.cy); const way = []; { let c = (sy | 0) * N + (sx | 0); while (flow[c] > 0) { way.push(c); let b = c; for (const n of R() < .5 ? [c + 1, c - 1, c + N, c - N] : [c - N, c + N, c - 1, c + 1]) if (flow[n] >= 0 && flow[n] < flow[b]) b = n; if (b === c) break; c = b; } }
    let since = HINT.path - 5; for (let i = 0; i < way.length - 5; i++) { if (++since < HINT.path) continue; const x = way[i] % N + .5, y = floor(way[i] / N) + .5, to = way[min(way.length - 1, i + 7)], ang = atan2(floor(to / N) + .5 - y, to % N + .5 - x); let best = 1e9, bc = -1, bd = 0;
      for (let j = -5; j <= 5; j++) for (let k = -5; k <= 5; k++) { const c = (y + j | 0) * N + (x + k | 0); if (grid[c] !== 6 || hint[c]) continue; const dx = TX[c] - x, dy = TY[c] - y, d = hypot(dx, dy), f = atan2(dy, dx), side = wrap(f - ang); if (d < 1 || d > 5.2 || abs(side) < .5 || abs(side) > 1.75) continue; const gx = grid[c]; grid[c] = 0; const ok = clearLine(x, y, TX[c], TY[c]); grid[c] = gx; const w = d + abs(abs(side) - 1) * 2 - TR[c] * 5; if (ok && w < best) { best = w; bc = c; bd = side; } }
      if (bc >= 0) { hint[bc] = 1; TR[bc] = max(TR[bc], .33); TX[bc] = clamp(TX[bc], floor(TX[bc]) + .34, floor(TX[bc]) + .66); TY[bc] = clamp(TY[bc], floor(TY[bc]) + .34, floor(TY[bc]) + .66); TF[bc] = atan2(y - TY[bc], x - TX[bc]); TD[bc] = bd > 0 ? -1 : 1; since = 0; } }
    // 길에서 벗어난 곳에도 드문드문: 그림 앞에 선 사람에게 출구로 가는 옆 방향을 가리킨다
    const B = HINT.block; for (let j = 3; j < N - 3; j += B) for (let i = 3; i < N - 3; i += B) { let near = false; for (let y = max(2, j); y < min(N - 2, j + B) && !near; y++) for (let x = max(2, i); x < min(N - 2, i + B); x++) if (hint[y * N + x] === 1) { near = true; break; } if (near) continue; let best = .9, bc = -1, bf = 0, bd = 0;
      for (let y = j; y < min(N - 3, j + B); y++) for (let x = i; x < min(N - 3, i + B); x++) { const c = y * N + x; if (grid[c] !== 6 || TR[c] < .22) continue; for (let k = 0; k < 8; k++) { const F = k * PI / 4, vx = TX[c] + cos(F) * 1.7, vy = TY[c] + sin(F) * 1.7; let q = (vy | 0) * N + (vx | 0); if (grid[q] || flow[q] < 9) continue; for (let n = 0; n < 7; n++) { let b = q; for (const m of [q + 1, q - 1, q + N, q - N]) if (flow[m] >= 0 && flow[m] < flow[b]) b = m; q = b; } const rel = wrap(atan2(floor(q / N) + .5 - vy, q % N + .5 - vx) - F - PI), w = abs(abs(rel) - PI / 2) + R() * .2; if (w < best) { best = w; bc = c; bf = F; bd = rel > 0 ? 1 : -1; } } }
      if (bc >= 0) { hint[bc] = 1; TR[bc] = max(TR[bc], .33); TX[bc] = clamp(TX[bc], floor(TX[bc]) + .34, floor(TX[bc]) + .66); TY[bc] = clamp(TY[bc], floor(TY[bc]) + .34, floor(TY[bc]) + .66); TF[bc] = bf; TD[bc] = bd; } }
    lmS.fill(0); { const X = ex.dx + .5, Y = ex.dy + .5, r = 13; for (let y = max(0, (Y - r) * LS | 0); y < min(LN, (Y + r) * LS); y++) for (let x = max(0, (X - r) * LS | 0); x < min(LN, (X + r) * LS); x++) { const d = hypot((x + .5) / LS - X, (y + .5) / LS - Y); if (d < r) lmS[y * LN + x] = 1.1 * (1 - d / r) ** 1.6; } }
    const ga = atan2(sy - ex.dy - .5, sx - ex.dx - .5), gate = { m: gateMesh(), x: ex.dx + .5, y: ex.dy + .5, a: ga, c: cos(ga), s: sin(ga), z: 0, hh: 0, r: 2 };
    for (let k = 0; k < 30; k++) splat(4 + R() * (N - 8), 4 + R() * (N - 8), .7 + R() * 1.4, 'floor', .1, R);
    // 버섯: 바닥에 붙어 자란다
    const mush = []; for (let k = 0; k < 900 && mush.length < mob(MUSH.n); k++) { const x = 4 + R() * (N - 8), y = 4 + R() * (N - 8), c = (y | 0) * N + (x | 0); if (grid[c] || flow[c] < 0 || hypot(x - sx, y - sy) < 7 || hypot(x - ex.dx, y - ex.dy) < 5 || mush.some(m => hypot(m.x - x, m.y - y) < 5.5)) continue; let ok = true; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const n = c + i + j * N; if (grid[n] === 6 && hypot(TX[n] - x, TY[n] - y) < TR[n] + .34) ok = false; } if (ok) mush.push({ wd: 4, x, y, k: R() < MUSH.heal ? 0 : 1, st: 0, t: 0, fl: R() < .5 }); }
    const loot = []; for (let k = 0; k < 400 && loot.length < mob(7); k++) { const x = 4 + R() * (N - 8), y = 4 + R() * (N - 8), c = (y | 0) * N + (x | 0); if (!grid[c] && flow[c] >= 0 && hypot(x - sx, y - sy) > 12 && loot.every(l => hypot(l[0] - x, l[1] - y) > 17)) loot.push([(x | 0) + .5, (y | 0) + .5]); }
    return { mush, loot, sx, sy, sa: atan2(way.length ? floor(way[min(way.length - 1, 8)] / N) + .5 - sy : 0, way.length ? way[min(way.length - 1, 8)] % N + .5 - sx : 1), gun: null, ex, bush, gate };
  }
}
function chop(c, d) { // 나무 찍기
  if (grid[c] !== 6) return; if (hint[c]) { if (hint[c] === 2) { if (!G.told.edge) { G.told.edge = 1; say('나무가 너무 빽빽하다. 이쪽으로는 더 갈 수 없다.'); } } else tellHint(); return; }
  if ((wallHp[c] -= d) <= 0) fell(c); else if (!G.told.chop) { G.told.chop = 1; say('나무가 파였다. 계속 쏘면 쓰러진다.'); }
}
function fell(c, silent) { // 쓰러뜨리기
  if (!silent) net.did('w', c);
  const x = TX[c], y = TY[c], r = TR[c], a = silent ? 0 : atan2(y - G.y, x - G.x) + rr(-.5, .5); grid[c] = 0; G.broken.push(c); G.logs.push({ m: stump(r), x, y, a: TF[c], c: cos(TF[c]), s: sin(TF[c]), z: 0, hh: 0, r: .6, stump: 1 }); if (silent) return; flowCell = -1; G.stats.trees = (G.stats.trees || 0) + 1;
  G.logs.push({ m: logMesh(r), x, y, a, c: cos(a), s: sin(a), z: 0, hh: 0, ry: .02, r: 15, t: 0, vr: .06, half: r }); sfx.timber(x, y); G.shake = max(G.shake, .3);
  for (let k = 0; k < 46; k++) part(x + rr(-r, r), y + rr(-r, r), rr(.5, 1.5), rr(-2.6, 2.6), rr(-2.6, 2.6), rr(.2, 3.2), rr(1.5, 5), shade(random() < .6 ? 'wood' : 'floor', rr(.25, .85)), rr(.03, .12), 9, .3);
}
const axe = (c, T) => max(T.d, T.n < (T.t < TREE.near ? 4 : 2) ? 0 : THP[c] * (T.t < TREE.near ? 1.01 : T.t < TREE.mid ? .51 : .34)); // 거리에 따라 몇 발에 쓰러질지 정한다
function clubTree() { const h = castWall(G.x, G.y, 1, G.a, -.08); if (h.g !== 6 || h.t > 1.5) return 0; if (hint[h.c]) { chop(h.c, 0); return 0; } sfx.thud(TX[h.c], TY[h.c]); const X = G.x + cos(G.a) * h.t, Y = G.y + sin(G.a) * h.t; for (let k = 0; k < 10; k++) part(X, Y, rr(.8, 1.2), -cos(G.a) * rr(.4, 2) + rr(-1, 1), -sin(G.a) * rr(.4, 2) + rr(-1, 1), rr(-.2, 2), rr(.5, 1.5), shade('wood', rr(.3, .8)), rr(.025, .07)); chop(h.c, TREE.club); return 1; }
const kickLeaves = (x, y, n) => { for (let k = 0; k < n; k++) part(x + rr(-.4, .4), y + rr(-.4, .4), .06, rr(-.7, .7), rr(-.7, .7), rr(.5, 1.5), rr(.6, 1.4), shade('wall', rr(.4, .95)), rr(.025, .05), 2.6, 0); };

/* ===== 버섯과 포자 ===== */
const SP = ['brass', 'stain'];
function burst(m) { // 포자를 뿜는다. 한 번 뿜으면 쪼그라든다
  if (m.st) return; net.did('b', G.mush.indexOf(m)); m.st = 1; m.t = .5; sfx.puff(m.x, m.y); const b = []; for (let k = 0; k < 15; k++) { const q = random() * TAU, d = sqrt(random()) * MUSH.r * .86; b.push({ wd: 5, dx: cos(q) * d, dy: sin(q) * d, dz: rr(.25, 1.75), s: rr(.55, 1.05), p: random() * TAU, v: random() * 3 | 0, x: 0, y: 0, z: 0, k: m.k, a: 0 }); }
  G.spore.push({ x: m.x, y: m.y, k: m.k, t: 0, b }); for (let k = 0; k < 40; k++) part(m.x, m.y, rr(.2, .5), rr(-2.6, 2.6), rr(-2.6, 2.6), rr(.4, 3), rr(.8, 2), shade(SP[m.k], rr(.6, 1)), rr(.02, .045), 2.2, 0);
}
function sporeTick(dt) {
  if (!G.dieT) for (const m of G.mush) if (!m.st && hypot(m.x - G.x, m.y - G.y) < MUSH.near) burst(m); for (const m of G.mush) if (m.st === 1 && (m.t -= dt) < 0) m.st = 2;
  const on = [false, false]; for (const s of G.spore) { s.t += dt; const g = 1 - Math.exp(-s.t * 4), f = clamp((MUSH.life - s.t) / 1.2); for (const o of s.b) { const w = G.t * .35 + o.p; o.x = s.x + o.dx * g + sin(w) * .22; o.y = s.y + o.dy * g + cos(w * 1.3) * .22; o.z = .15 + o.dz * g + sin(w * 1.7) * .12; o.a = f * (.35 + .65 * g); } if (random() < dt * 34 * f) { const q = random() * TAU, d = sqrt(random()) * MUSH.r * g; part(s.x + cos(q) * d, s.y + sin(q) * d, rr(.1, 1.8), rr(-.25, .25), rr(-.25, .25), rr(-.05, .3), rr(1, 2.2), shade(SP[s.k], rr(.7, 1)), rr(.016, .034), .02, 0); } if (s.t < MUSH.life && hypot(s.x - G.x, s.y - G.y) < MUSH.r * max(.4, g) + .15) on[s.k] = true; } G.spore = G.spore.filter(s => s.t < MUSH.life);
  for (let k = 0; k < 2; k++) G.sporeT[k] += ((on[k] ? 1 : 0) - G.sporeT[k]) * min(1, dt * 5); if (G.dieT || !on[0] && !on[1]) { G.sporeN = 0; return; }
  for (let k = 0; k < 2; k++) if (on[k] && !G.told['sp' + k]) { G.told['sp' + k] = 1; say(k ? '보라색 포자다. 안에 있으면 체력이 깎인다.' : '노란색 포자다. 안에 있으면 체력이 회복된다.', 4); }
  if ((G.sporeN += dt) < .5) return; G.sporeN -= .5; // 0.5초마다 절반씩
  if (on[0] && G.hp < 100) { G.hp = min(100, G.hp + MUSH.up / 2); G.heal = max(G.heal, .75); G.healN = 0; sfx.spore(false); } if (on[1]) { G.by = 'spore'; sfx.spore(true); G.hp -= MUSH.down / 2; if (G.hp <= 0) { G.hp = .01; hurtMe(1); } G.by = G.dieT ? 'spore' : ''; }
}
const BLOB = [0, 1].map(k => [0, 1, 2].map(v => pic(46, 46, put => { for (let y = 0; y < 46; y++) for (let x = 0; x < 46; x++) { const d = hypot(x - 22.5, y - 22.5) / 23, n = vnoise(x + v * 40, y + k * 70, 11); if (d < 1 && (1 - d) * 1.7 + (n - .55) * 1.1 > .12 + hash(x, y, v) * .8) put(x, y, shade(SP[k], .48 + n * .42 - (y / 46) * .16, x, y)); } })));

/* ===== 낮과 밤, 숲의 기척 ===== */
const fallFairy = dt => { for (const e of G.en) if (e.k === 6 && e.st === 'die') e.z = max((stage === 6 ? shelfTop(e.x, e.y) : 0) + .3, e.z - dt * 3.2); };
function woodsTick(dt) {
  const D = G.dn; if (!G.dieT) D.t -= dt; if (D.t <= 0) { D.night = !D.night; D.t = D.night ? CYCLE.night : CYCLE.day; if (D.night) { sfx.dusk(); say('밤이 온다. 허수아비가 움직이기 시작한다.', 4); } else { sfx.dawn(); say('날이 밝는다. 허수아비가 멈춰 선다.', 4); } } G.dk = clamp(G.dk + (D.night ? -1 : 1) * dt / 5);
  fallFairy(dt);
  for (const l of G.logs) if (l.t !== undefined) { l.t += dt; if (l.ry < PI / 2) { l.vr += dt * (.35 + 2.6 * sin(l.ry)); l.ry = min(PI / 2, l.ry + l.vr * dt); if (l.ry >= PI / 2) { l.z = l.half; const d = hypot(l.x + l.c * 6 - G.x, l.y + l.s * 6 - G.y); sfx.crash(l.x + l.c * 5, l.y + l.s * 5); G.shake = max(G.shake, 1.1 / (1 + d * .12)); for (let k = 0; k < 60; k++) { const q = rr(.5, 13); part(l.x + l.c * q + rr(-.6, .6), l.y + l.s * q + rr(-.6, .6), .1, rr(-1.6, 1.6), rr(-1.6, 1.6), rr(.8, 3.4), rr(.8, 2.2), shade('wall', rr(.3, .95)), rr(.03, .07), 3.4, 0); } } } else if (l.t > 16) l.z -= dt * .16; } G.logs = G.logs.filter(l => l.stump || l.t < 20);
  sporeTick(dt);
  if ((G.farT -= dt) < 0) { G.farT = rr(7, 17) * (D.night ? 1 : 1.5); sfx.faraway(); } // 안개 너머의 소리
  if (random() < dt * 9) part(G.x + rr(-7, 7), G.y + rr(-7, 7), rr(3, 4.5), rr(-.4, .4), rr(-.4, .4), -.3, rr(4, 7), shade('wall', rr(.4, .9)), rr(.025, .045), .12, 0); // 떨어지는 붉은 잎
  // 안개 끝에 잠깐 서 있다 사라지는 그림자
  if (G.ghost) { const g = G.ghost; g.t -= dt; if (g.t < 0 || hypot(g.x - G.x, g.y - G.y) < 8.5) G.ghost = null; } else if ((G.ghostT -= dt) < 0) { G.ghostT = rr(17, 38); for (let k = 0; k < 12; k++) { const a = G.a + rr(-.55, .55), d = rr(11.5, 15), x = G.x + cos(a) * d, y = G.y + sin(a) * d; if (x < 3 || y < 3 || x > N - 3 || y > N - 3 || solid(x, y) || !clearLine(G.x, G.y, x, y)) continue; G.ghost = { wd: 3, x, y, t: rr(1.1, 2.2), T: 2.2 }; break; } }
  if (G.gate && random() < dt * 7) part(G.gate.x + rr(-1, 1), G.gate.y + rr(-1, 1), rr(.1, 1.6), rr(-.1, .1), rr(-.1, .1), rr(.1, .5), rr(1, 2.4), shade('glow', 1), .02, -.05, 0);
  if (!G.dieT && (G.spawnT -= dt) < 0) { G.spawnT = rr(7, 12) * net.slow(); const n = [0, 0, 0, 0, 0, 0, 0]; for (const e of G.en) if (e.hp > 0) n[e.k]++; const q = random(); if (q < SPIDER.chance && n[1] < mob(SPIDER.max)) spawnNear(1, 13, 24); else if (q > .88 && n[6] < mob(FAIRY.max)) fairyNear(); if (D.night && n[5] < mob(SCARE.max) && random() < SCARE.chance) scareNear(); }
}
function wild(pickC, at) { for (let k = 0; k < mob(SPIDER.start); k++) { const [x, y] = at(pickC()); spawn(1, x, y); if (random() < .3) spawn(1, x + .2, y + .2); } const put = []; for (let k = 0; k < 200 && put.length < mob(FAIRY.max); k++) { const [x, y] = at(pickC()); if (put.every(p => hypot(p[0] - x, p[1] - y) > FAIRY.gap)) { put.push([x, y]); spawn(6, x, y); } } for (let k = 0, n = 0; k < 300 && n < mob(SCARE.start); k++) { const [x, y] = at(pickC()); if (hypot(x - G.x, y - G.y) > 20 && G.en.every(e => e.k !== 5 || hypot(e.x - x, e.y - y) > 14)) { spawn(5, x, y); n++; } } }
function hiddenCell(a, b) { for (let k = 0; k < 60; k++) { const q = random() * TAU, d = rr(a, b), x = G.x + cos(q) * d, y = G.y + sin(q) * d; if (x < 4 || y < 4 || x > N - 4 || y > N - 4 || grid[(y | 0) * N + (x | 0)] || blk[(y | 0) * N + (x | 0)]) continue; if (abs(wrap(q - G.a)) < .95 && d < 24 && clearLine(G.x, G.y, x, y)) continue; return [(x | 0) + .5, (y | 0) + .5]; } return null; }
function fairyNear() { const p = hiddenCell(18, 30); if (p && G.en.every(e => e.k !== 6 || e.hp <= 0 || hypot(e.x - p[0], e.y - p[1]) > FAIRY.gap)) spawn(6, ...p); }
function scareNear() { const p = hiddenCell(22, 34); if (p) spawn(5, ...p); }
function pathStep(e, see, r) { // 바로 보이면 곧장, 아니면 길을 따라 멀리 보이는 곳으로
  if ((e.plan = (e.plan || 0) - .016) > 0) return; e.plan = .2; if (see && wayClear(e.x, e.y, G.x, G.y, r)) { e.tx = G.x; e.ty = G.y; return; } let cx = e.x | 0, cy = e.y | 0; e.tx = G.x; e.ty = G.y;
  for (let n = 0; n < 12; n++) { const c = cy * N + cx; let b = flow[c] < 0 ? 9999 : flow[c], nx = -1, ny = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const f = flow[c + i + j * N]; if (!i && !j || f < 0 || f >= b) continue; b = f; nx = cx + i; ny = cy + j; } if (nx < 0 || n && !wayClear(e.x, e.y, nx + .5, ny + .5, r)) break; cx = nx; cy = ny; e.tx = cx + .5; e.ty = cy + .5; }
}
const seesIt = (e, d) => d < (G.dk < .5 ? SCARE.view : SCARE.viewDay) && abs(wrap(atan2(e.y - G.y, e.x - G.x) - G.a)) < Math.atan(W / 2 / focal) * .94 && sees(e);
const cry = e => { e.v = e.v || rr(.9, 1.12); sfx.cry(e.x, e.y, floor(random() * 3), e.v * rr(.95, 1.05)); };
function scarecrow(e, dt, dead) { // 내 눈에 들어와야 나를 알아챈다. 낮에는 꼼짝하지 않는다
  const T0 = TYPES[5], dx = G.x - e.x, dy = G.y - e.y, d = hypot(dx, dy) || .01, day = G.dk > .5, inView = !dead && seesIt(e, d); e.vt = inView ? (e.vt || 0) + dt : 0;
  if (!e.seen && e.vt > .3) { e.seen = true; if (!G.told.m5) { G.told.m5 = 1; say(day ? '허수아비다. 낮에는 움직이지 않지만, 밤이 되면 달려온다.' : stage === 6 ? '허수아비다. 여기는 밤이 없다. 눈이 마주치면 소리를 지르며 달려온다.' : T0.intro, 4.5); } }
  e.frozen = day || !e.seen && !e.go; if (day) { e.z = 0; if (e.st !== 'idle') e.st = 'idle'; return; }
  if (!e.seen || dead) { if ((e.t -= dt) < 0) { e.t = rr(2, 6); e.go = random() < .4; e.dir = random() * TAU; } if (e.go) { slide(e, cos(e.dir) * dt * .9, sin(e.dir) * dt * .9, .3); e.an += dt * 1.5; } return; } // 아직 못 봤을 때는 어슬렁거리기만 한다
  if (e.st === 'idle') { e.st = 'rage'; e.t = .85; e.an = 0; e.cry = rr(1.5, 2.4); cry(e); G.shake = max(G.shake, .5 * clamp(1.2 - d / 16)); } // 나를 알아본 순간
  if (e.st === 'rage') { if ((e.t -= dt) < 0) e.st = 'chase'; e.x += rr(-.012, .012); e.y += rr(-.012, .012); return; }
  if ((e.cry -= dt) < 0) { e.cry = rr(1.6, 3); cry(e); }
  if (e.st === 'pain') { if ((e.t -= dt) < 0) e.st = 'chase'; slide(e, e.vx * dt, e.vy * dt, .3); return; }
  if (e.st === 'wind') { if ((e.t -= dt) < 0) { e.st = 'hit'; e.t = .25; if (d < T0.range + .45 && !aloft(e) && sees(e)) hurtMe(T0.dmg, e); } return; }
  if (e.st === 'hit') { if ((e.t -= dt) < 0) { e.st = 'rec'; e.t = T0.rec; } return; }
  if (e.st === 'rec') { e.z = 0; if ((e.t -= dt) < 0) e.st = 'chase'; return; }
  const see = d < 30 && sees(e), behind = abs(wrap(atan2(-dy, -dx) - G.a)) > 1.25;
  if (see && d < 3.4 && behind) { e.loom = (e.loom || 0) + dt; if (e.loom < 1.7) { if (!e.warn) { e.warn = 1; sfx.breath(e.x, e.y); sfx.stomp(e.x, e.y); } e.z = 0; return; } } else if (d > 5) { e.loom = 0; e.warn = 0; } // 등 뒤에서는 덮치지 않고 멈춰 숨을 몰아쉰다
  if (see && d < T0.range && !aloft(e)) { e.st = 'wind'; e.t = T0.wind; e.z = 0; cry(e); return; }
  if (aloft(e) && d < 2.6) { if (stage === 6 && random() < dt) sfx.stomp(e.x, e.y); e.z = 0; return; } pathStep(e, see, .3); const a = atan2(e.ty - e.y, e.tx - e.x), ph0 = floor(e.an / PI); e.an += dt * 6.4; const st = abs(sin(e.an)), sp = T0.sp * (.5 + .78 * st); e.z = st * .34; slide(e, (cos(a) * sp + e.vx) * dt, (sin(a) * sp + e.vy) * dt, .3); // 성큼성큼 뛰는 걸음
  if (floor(e.an / PI) !== ph0) { sfx.stomp(e.x, e.y); if (stage === 5) kickLeaves(e.x, e.y, 5); if (d < 7) G.shake = max(G.shake, .24 * (1 - d / 8)); }
}
const rival = e => G.en.some(o => o !== e && o.k === 6 && o.hp > 0 && o.st !== 'idle'); // 이미 다른 한 마리가 나를 쫓고 있나
const hover = () => stage === 6 ? max(3.1, G.gz + 2.5) : 2.7; // 맴도는 높이
function tinker(e, dt, dead) { // 높이 맴돌다가 눈높이로 내리꽂힌다. 무리 짓지 않고, 한 번에 한 마리만 덤빈다
  const T0 = TYPES[6], dx = G.x - e.x, dy = G.y - e.y, d = hypot(dx, dy) || .01, eye = eyeZ(); if (!e.z) { e.z = G.gz + rr(2.3, 3); e.oa = random() * TAU; e.od = random() < .5 ? 1 : -1; e.dt = rr(1.4, 3); } e.an += dt * (e.md === 'dive' ? 6 : 13); let tx, ty, tz, sp = T0.sp;
  if (e.st === 'pain') { e.z = max(G.gz + .6, e.z - dt * 1.6); if ((e.t -= dt) < 0) { e.st = 'chase'; e.md = 'rise'; e.dt = 1; } airSlide(e, e.vx * dt, e.vy * dt, .34); return; }
  if (e.st === 'idle') { e.oa += dt * .5 * e.od; tx = e.x + cos(e.oa) * 2; ty = e.y + sin(e.oa) * 2; tz = hover() + sin(G.t * .8 + e.dir) * .35; sp = 1; if (!dead && (d < 13 && sees(e) || e.wake && (e.wake -= dt) <= 0) && !rival(e)) { e.st = 'chase'; e.md = 'fly'; sfx.chime(e.x, e.y); } }
  else if (e.md === 'dive') { tx = G.x; ty = G.y; tz = eye; sp = 7.6; e.dt -= dt; if (d < T0.range + .1 && abs(e.z - eye) < .6 && !dead) { hurtMe(T0.dmg, e); sfx.flutter(e.x, e.y); e.md = 'rise'; e.dt = 1.3; } else if (e.dt < 0) { e.md = 'rise'; e.dt = 1.1; } }
  else if (e.md === 'rise') { tx = e.x - dx / d * 4; ty = e.y - dy / d * 4; tz = hover() + .2; sp = 4.4; if ((e.dt -= dt) < 0) { e.md = 'fly'; e.dt = rr(1.7, 3.6); } }
  else { const R = 5.2 + sin(e.dir) * .5; e.oa += dt * .75 * e.od; tx = G.x + cos(e.oa) * R; ty = G.y + sin(e.oa) * R; tz = hover() - .1 + sin(G.t * 1.7 + e.dir) * .25; if (d > 9) { tx = G.x; ty = G.y; sp = 4; if (d > FAIRY.lose) e.st = 'idle'; } if (!dead && d < 7.5 && (e.dt -= dt) < 0 && G.t - G.diveT > .9 && sees(e)) { e.md = 'dive'; e.dt = 1.5; G.diveT = G.t; sfx.chime(e.x, e.y, 1.25); sfx.flutter(e.x, e.y); } if (d < 11 && !G.told.m6 && sees(e)) { G.told.m6 = 1; say(T0.intro, 4); } }
  let mx = tx - e.x, my = ty - e.y; const l = hypot(mx, my) || 1, k = min(1, l * 1.5); mx = mx / l * k; my = my / l * k; for (const o of G.en) if (o !== e && o.k === 6 && o.hp > 0) { const ax = e.x - o.x, ay = e.y - o.y, q = hypot(ax, ay); if (q < FAIRY.gap && q > .01 && e.st === 'idle') { const f = min(1, (1 - q / FAIRY.gap) * 3) * 5.5; mx += (ax - ay * .5 * e.od) / q * f; my += (ay + ax * .5 * e.od) / q * f; if (q < 15 && d > 15 && !(abs(wrap(atan2(-dy, -dx) - G.a)) < .95 && sees(e))) { const p = hiddenCell(24, 46); if (p && G.en.every(n => n === e || n.k !== 6 || n.hp <= 0 || hypot(n.x - p[0], n.y - p[1]) > FAIRY.gap)) { e.x = p[0]; e.y = p[1]; return; } } } }
  airSlide(e, (mx * sp + e.vx) * dt, (my * sp + e.vy) * dt, .34); e.z += clamp(tz - e.z, -dt * (e.md === 'dive' ? 5.2 : 2), dt * 2.2); if ((e.say -= dt) < 0) { e.say = rr(2, 5); if (d < 12) random() < .5 ? sfx.chime(e.x, e.y) : sfx.flutter(e.x, e.y); }
}

/* ===== 화면 ===== */
const mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const AIR = { night: { low: [92, 46, 88], cool: [24, 28, 84], top: [13, 12, 44], ground: [66, 18, 46] }, day: { low: [226, 164, 164], cool: [158, 146, 190], top: [150, 142, 192], ground: [196, 104, 110] } };
let WL = null, WLk = -1, WLs = null; const woodLight = () => { const amb = lerp(.5, 1, G.dk); if (!WL || WL.length !== lmS.length || WLs !== G || abs(amb - WLk) > .006) { if (!WL || WL.length !== lmS.length) WL = new Float32Array(lmS.length); for (let i = 0; i < WL.length; i++) WL[i] = lmS[i] + amb; WLk = amb; WLs = G; } return WL; }; // 낮밤의 밝기를 더한 빛 지도
function woodsBack(cam, dirx, diry, fl) { // 나무줄기와 풀밭
  const { x: px, y: py, z: cz, hor } = cam, pw = W / 2 / focal, plx = -diry * pw, ply = dirx * pw, amb = lerp(.5, 1, G.dk); const flare = [];
  for (let x = 0; x < W; x++) {
    const k = (x + .5) / W * 2 - 1, rx = dirx + plx * k, ry = diry + ply * k; let cx = px | 0, cy = py | 0; const sx = rx > 0 ? 1 : -1, sy = ry > 0 ? 1 : -1, ax = min(1e9, abs(1 / rx)), ay = min(1e9, abs(1 / ry)); let tx = (sx > 0 ? cx + 1 - px : px - cx) * ax, ty = (sy > 0 ? cy + 1 - py : py - cy) * ay, hit = -1, hc = 0; flare.length = 0;
    for (let g = 0, t = 0; g < 90 && t < 46; g++) {
      const c = cy * N + cx; if (cx < 0 || cy < 0 || cx >= N || cy >= N) break; if (grid[c] === 6) { const q = rayTrunk(c, px, py, rx, ry); if (q > .02) { hit = q; hc = c; if (q < 16) seen[c] = 1; break; } const f = rayTrunk(c, px, py, rx, ry, TR[c] * 1.32); if (f > .02 && flare.length < 8) { const ox = TX[c] - px, oy = TY[c] - py, A = rx * rx + ry * ry, m = abs(ox * ry - oy * rx) / sqrt(A), at = (ox * rx + oy * ry) / A; flare.push(at, c, Math.log(.32 / max(.004, m / TR[c] - 1)) / 5.5); } } else vis[c] = stamp;
      if (tx < ty) { t = tx; tx += ax; cx += sx; } else { t = ty; ty += ay; cy += sy; }
    }
    if (hit > 0) trunk(x, hit, hc, px + rx * hit, py + ry * hit, 1e9, cam, fl); for (let i = flare.length - 3; i >= 0; i -= 3) if (flare[i] > .1 && flare[i + 2] > 0) trunk(x, flare[i], flare[i + 1], px + rx * flare[i], py + ry * flare[i], flare[i + 2], cam, fl); // 밑동은 살짝 벌어진다
  }
  for (let y = max(0, ceil(hor)); y < H; y++) {
    const d = cz * focal / (y + .5 - hor); if (d > 60) continue; let wx = px + d * (dirx - plx * (1 - 1 / W)), wy = py + d * (diry - ply * (1 - 1 / W)); const ix = d * plx * 2 / W, iy = d * ply * 2 / W, F = fl(d) * LV, br = (y & 3) << 2;
    for (let x = 0, o = y * W; x < W; x++, o++, wx += ix, wy += iy) { if (zb[o] < 1e8) continue; if (wx < 0 || wy < 0 || wx >= N || wy >= N) { out[o] = 0xff000000; continue; } const f = floorT[(wy | 0) * N + (wx | 0)], p = f ? f[((wy * 32 & 31) << 5) + (wx * 32 & 31)] : leafT[((wy * 32 & 63) << 6) + (wx * 32 & 63)]; let l = lm[(wy * LS | 0) * LN + (wx * LS | 0)] * LV * .95 + F + BAY[(x & 3) + br] | 0; out[o] = cmap[(l > LV ? LV : l) * 256 + p]; }
  }
  G.gate && drawMesh(G.gate, cam, dirx, diry, LV * lerp(.8, 1, G.dk), true); for (const l of G.logs) { const dx = l.x - px, dy = l.y - py; if (dx * dirx + dy * diry > -l.r && hypot(dx, dy) < 34) drawMesh(l, cam, dirx, diry, LV * amb * .8, true); }
}
function trunk(x, d, c, X, Y, top, cam, fl) { // 세로 한 줄. top 높이까지만 그린다
  const { z: cz, hor } = cam, r = TR[c], th = atan2(Y - TY[c], X - TX[c]), y0 = top < 1e8 ? max(0, ceil(hor + (cz - top) * focal / d)) : 0, y1 = min(H, ceil(hor + cz * focal / d - .5)), tex = BARK[c % 3], uo = ((th * r * 32 * 1.5 + c * 7 | 0) & 63) * 64, face1 = cos(wrap(th - cam.a - PI)), rim = .34 + .66 * max(0, face1), L = (lm[(clamp(Y, 0, N - .1) * LS | 0) * LN + (clamp(X, 0, N - .1) * LS | 0)] * rim + fl(d) * 1.3) * LV, zs = d / focal, ds = 1 - wallHp[c] / THP[c]; let ar = -1; if (hint[c] === 1) { const q = wrap(th - TF[c]), u = 16 - sin(q) * 16; if (abs(q) < 1.5 && u >= 0 && u < 32) ar = (TD[c] > 0 ? u : 31.9 - u) | 0; }
  const cut = ds > .02 ? ds * .34 * (.55 + hash(uo >> 7, c, 3) * .8) : 0; for (let y = y0, o = y0 * W + x; y < y1; y++, o += W) {
    if (zb[o] <= d) continue; const z = cz + (hor - y - .5) * zs; let q = tex[uo + ((8192 - z * 32 | 0) & 63)]; if (ar >= 0 && z < 2 && z > 0) { const a = ARROW[ar * 64 + (64 - z * 32 | 0)]; if (a) q = a; } if (cut && abs(z - 1) < cut) q = shade('wood', .62 - abs(z - 1) * .5 + hash(uo >> 6, y, 1) * .14); const l = L + BAY[(x & 3) + ((y & 3) << 2)] | 0; out[o] = cmap[(l > LV ? LV : l < 0 ? 0 : l) * 256 + q]; zb[o] = d;
  }
}
function woodsPush(L, px, py, dx, dy) { // 풀포기, 마른 가지, 안개 속 그림자
  const X = px | 0, Y = py | 0, R = 8; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const x = X + i, y = Y + j; if (x < 2 || y < 2 || x > N - 3 || y > N - 3) continue; const c = y * N + x; if (grid[c]) continue; for (let k = 0; k < 2; k++) { const h = hash(x, y, k + 40); if (h > .8) continue; const gx = x + hash(x, y, k + 50), gy = y + hash(x, y, k + 60), d = (gx - px) * dx + (gy - py) * dy; if (d > .45 && d < 8.5) L.push({ o: { wd: 1, x: gx, y: gy, v: h * 5 & 3, p: h * 40 }, d, s: -(gx - px) * dy + (gy - py) * dx, g: 0 }); } }
  const put = o => { const d = (o.x - px) * dx + (o.y - py) * dy; if (d > .4 && d < 24) L.push({ o, d, s: -(o.x - px) * dy + (o.y - py) * dx, g: 0 }); }; for (const m of G.mush) put(m); for (const s of G.spore) for (const o of s.b) put(o);
  for (const o of G.ghost ? [...G.bush, G.ghost] : G.bush) { const d = (o.x - px) * dx + (o.y - py) * dy; if (d > 1.1 && d < 26) L.push({ o, d, s: -(o.x - px) * dy + (o.y - py) * dx, g: 0 }); }
}
function woodsSprite(o, sx, d, l, cz, hor) {
  const by = hor + cz * focal / d; if (o.wd === 4) { haze = .85; const sw = o.st === 1 ? 1 + .12 * sin(o.t * 40) : 1 + .02 * sin(G.t * 2 + o.x); drawSprite(SPR['ms_' + (o.k ? 'v' : 'h') + o.st], sx, by + focal / d * .02, focal / d / 104 * sw, o.st === 2 ? l : max(l, 17), d); haze = 1; return; }
  if (o.wd === 5) { if (d < .9) return; const k = focal / d / 46 * o.s * 1.6; haze = .8; drawSprite(BLOB[o.k][o.v], sx, hor + (cz - o.z) * focal / d + 23 * k, k, 25, d, .05 + .42 * o.a); haze = 1; return; }
  if (o.wd === 1) drawSprite(TUFT[o.v], sx + sin(G.t * 1.4 + o.p) * 1.2 * min(1, 2 / d), by + focal / d * .03, focal / d / 38, l, d); else if (o.wd === 2) drawSprite(BUSH[o.v], sx, by, focal / d / 34, l * .8, d); else drawSprite(SPR.sc_s, sx, by, focal / d / 35, 2, d, .1 + .75 * clamp(min(o.t, o.T - o.t) * 2.2 + .12));
}
function fogPass(cam, dirx, diry) {
  const { x: px, y: py, z: cz, hor, flash } = cam, dk = G.dk * G.dk * (3 - 2 * G.dk), A = AIR.night, B = AIR.day, low = mixc(A.low, B.low, dk), cool = mixc(A.cool, B.cool, dk), top = mixc(A.top, B.top, dk), grd = mixc(A.ground, B.ground, dk), k0 = lerp(MIST.night, MIST.day, dk) * 128, tm = G.t, pw = W / 2 / focal, [tY, tP] = G.sporeT;
  let gx = 0, gy = 0, gi = 0, gr = 1, gd = 99; if (G.gate) { const dx = G.gate.x - px, dy = G.gate.y - py, d = dx * dirx + dy * diry, D = hypot(dx, dy); if (d > .3 && D < 44) { gx = W / 2 + (-dx * diry + dy * dirx) * focal / d; gy = hor + (cz - 1.4) * focal / d; gi = 260 * Math.exp(-D * .052) * lerp(1, .45, dk); gr = 1 / (focal * 1.7 / d + 14); gd = D; } }
  const C = fogCols(4); for (let x = 0; x < W; x++) { const k = (x + .5) / W * 2 - 1, yaw = cam.a + Math.atan(k * pw), m = .5 + .5 * sin(yaw * 2 + 1.3) * .8, w1 = WN[((yaw * 34 + tm * 1.6 | 0) & 127) + (((tm * .9 | 0) & 127) << 7)], w2 = WN[((yaw * 34 + tm * 1.6 + 1 | 0) & 127) + (((tm * .9 | 0) & 127) << 7)], fr = (yaw * 34 + tm * 1.6) % 1; C[0][x] = k0 * (.72 + .56 * lerp(w1, w2, fr < 0 ? fr + 1 : fr)); for (let i = 0; i < 3; i++) C[i + 1][x] = low[i] + (cool[i] - low[i]) * m; }
  const Dn = C[0], L0 = C[1], L1 = C[2], L2 = C[3], fl = flash > .05, gl = gi > 3, sp = tP > .02 || tY > .02;
  for (let y = 0, o = 0; y < H; y++) {
    const q = hor - y - .5, sky = q > 0, t = sky ? min(1, q / (H * .62)) : min(1, -q / (H * .3)), s = sky ? t * (2 - t) : t, E = sky ? top : grd, e0 = E[0], e1 = E[1], e2 = E[2], gz = sky ? 1e9 : cz * focal / -q, br = (y & 3) << 2, ge = (y - gy) * gr, ey = (y / H - .5) ** 2;
    for (let x = 0; x < W; x++, o++) {
      let z = zb[o]; if (z > 1e8) z = gz; const a0 = L0[x], a1 = L1[x], a2 = L2[x], r = a0 + (e0 - a0) * s, g = a1 + (e1 - a1) * s, b = a2 + (e2 - a2) * s, di = (BAY[(x & 3) + br] - .5) * 9; let f = 0, R = r + di, Q = g + di, U = b + di; if (z <= 60) { const k = z * Dn[x] | 0; f = EXP[k > 1023 ? 1023 : k]; const c = out[o]; R += ((c & 255) - r) * f; Q += ((c >> 8 & 255) - g) * f; U += ((c >> 16 & 255) - b) * f; }
      if (fl) { const h = flash * 46 * (1 - f) * Math.exp(-z * .1); R += h * 1.5; Q += h; U += h * .6; } if (gl) { const a = (x - gx) * gr, h = gi / (1 + (a * a + ge * ge) * 2.2) * (z < gd ? min(1, z / gd) * .5 : 1); R += h; Q += h * .97; U += h * .86; }
      if (sp) { const ed = ((x / W - .5) ** 2 + ey) * 3.4; if (tP > .02) { const h = tP * (.16 + .1 * ed); R += (150 - R) * h; Q += (40 - Q) * h; U += (205 - U) * h; } if (tY > .02) { const h = tY * (.12 + .09 * ed); R += (255 - R) * h; Q += (205 - Q) * h; U += (60 - U) * h; } }
      out[o] = (0xff000000 | (U > 255 ? 255 : U < 0 ? 0 : U) << 16 | (Q > 255 ? 255 : Q < 0 ? 0 : Q) << 8 | (R > 255 ? 255 : R < 0 ? 0 : R)) >>> 0;
    }
  }
}
let fogC = []; const fogCols = n => { if (fogC.length < n || fogC[0].length !== W) fogC = Array.from({ length: max(4, n) }, () => new Float32Array(W)); return fogC; }; // 세로줄마다의 값
function skyClock(y) { // 해와 달, 다음 바뀜까지 남은 시간
  const x = 23, n = G.dn.night, c = n ? rgb(214, 222, 246) : rgb(255, 226, 120); dimRect(x - 17, y - 3, 34, 19); for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) if (i * i + j * j < 22 && (!n || (i - 2.4) ** 2 + (j + 1.4) ** 2 > 17)) rect(x + i, y + 4 + j, 1, 1, c); if (!n) for (let k = 0; k < 8; k++) rect(round(x + cos(k * PI / 4) * 6.4), round(y + 4 + sin(k * PI / 4) * 6.4), 1, 1, c); rect(x - 13, y + 12, 26, 2, C.ink); rect(x - 13, y + 12, round(26 * G.dn.t / (n ? CYCLE.night : CYCLE.day)), 2, c);
}
