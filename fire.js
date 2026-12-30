'use strict';
// 화염방사기와 화상, 그리고 허수아비의 괴성
// tick: 화상 피해 간격(초), jolt·push: 그때마다 움찔하는 시간과 뒤로 밀리는 힘
// fuel: 연료(초), 한 번 누르면 1초 동안 나가고 누르고 있으면 이어진다. reach: 닿는 거리, wide: 퍼짐(라디안), dps: 불길에 닿은 적의 초당 피해, burn·dot: 화상이 남는 시간과 초당 피해, wall: 벽에 주는 초당 피해, drop: 적을 잡았을 때 나올 확률
const FLAME = { fuel: 30, reach: 6.4, wide: .2, dps: 78, burn: 5, dot: 20.8, wall: 65, tick: .5, jolt: .26, push: 2.6, drop: .013, wormDrop: .003 };

function flameOn() { // 방아쇠: 1초 단위로 연료를 쓴다
  if (G.fOn > 0) return; if (G.under) { G.cool = .5; sfx.fizz(); if (!G.told.wetF) { G.told.wetF = 1; say('물속에서는 불이 붙지 않는다.'); } return; }
  G.ft--; G.fOn = 1; G.fT = 0; G.fHit = false; G.stats.shots++; sfx.ignite(); sfx.flame(true);
}
function flameTick(dt, dead) {
  if (!(G.fOn > 0)) return; G.fOn -= dt;
  if (dead || G.under || !live()) { G.fOn = 0; sfx.flame(false); return; }
  if (G.fOn <= 0) { // 1초가 끝났다: 계속 누르고 있으면 이어서 나간다
    if (G.fHit) G.stats.hits++;
    if (G.ft > 0 && (mouseDown || fireBtn || keys.has('KeyP') || G.buf > 0)) { G.ft--; G.fOn += 1; G.buf = 0; G.fHit = false; G.stats.shots++; } else { G.fOn = 0; sfx.flame(false); G.cool = .12; if (!G.ft) tossFt(); return; }
  }
  const oz = EYE - .1 - DUCK * G.cr + G.z, ca = cos(G.a), sa = sin(G.a); let sl = 0, bd = FLAME.reach + .5;
  for (const e of G.en) { if (e.hp <= 0) continue; const d = hypot(e.x - G.x, e.y - G.y), a = abs(wrap(atan2(e.y - G.y, e.x - G.x) - G.a)); if (d < bd && a < .16 + .35 / d && sees(e)) { bd = d; sl = ((flying(e) ? e.z : min(1.1, TYPES[e.k].h * .55)) - oz) / max(d, .5); } }
  G.fSl = (G.fSl || 0) + (clamp(sl, -2.4, 1.6) - (G.fSl || 0)) * min(1, dt * 14); sl = G.fSl; G.shake = max(G.shake, .07); G.vx -= ca * dt * 3; G.vy -= sa * dt * 3;
  // 불길
  for (let n = dt * 150 + random(); n >= 1; n--) { const a = G.a + rr(-1, 1) * FLAME.wide * rr(.3, 1), v = rr(8.6, 11.5), t = random() * dt, z = sl + rr(-.09, .1); part(G.x + ca * (.62 + v * t), G.y + sa * (.62 + v * t), oz - .02, cos(a) * v + G.vx * .6, sin(a) * v + G.vy * .6, z * v, rr(.42, .66), 1, rr(.05, .1), -1.6, .1, rr(4, 7)); parts[parts.length - 1].hot = 1; }
  if ((G.fT -= dt) > 0) return; G.fT += .1; if (G.fT < 0) G.fT = 0;
  /* 0.1초마다 닿은 것을 태운다 */
  const q = .1, melt = d => clamp(1.25 - d / FLAME.reach * .8, .3, 1);
  for (const e of G.en) { if (e.hp <= 0) continue; const d = hypot(e.x - G.x, e.y - G.y); if (d > FLAME.reach) continue; const a = abs(wrap(atan2(e.y - G.y, e.x - G.x) - G.a)); if (a > FLAME.wide + .3 / max(d, .5) || !sees(e)) continue; const z = oz + sl * d, lo = flying(e) ? e.z - .3 : 0, hi = flying(e) ? e.z + .3 : TYPES[e.k].h; if (z < lo - .3 - d * .1 || z > hi + .3 + d * .1) continue; ignite(e, FLAME.dps * q * melt(d)); G.fHit = true; G.mark = .16; }
  const walls = new Map(), seenF = new Set();
  for (const w of [-.17, -.085, 0, .085, .17]) {
    const a = G.a + w, s = sl + rr(-.12, .1), h = castWall(G.x, G.y, oz, a, s); let t = h.t, f0 = null;
    for (const f of G.near) { const u = rayBox(f, G.x, G.y, clamp(oz + s, f.z + .02, f.z + f.hh - .02), a, 0); if (u < t) { t = u; f0 = f; } } for (const c of G.cars) { const u = rayCar(c, G.x, G.y, .5, a, 0); if (!c.dead && u < t) { t = u; f0 = c; } } if (t > FLAME.reach) continue;
    const X = G.x + cos(a) * (t - .1), Y = G.y + sin(a) * (t - .1), Z = max(.05, oz + s * t); for (let n = 0; n < 2; n++) { part(X + rr(-.12, .12), Y + rr(-.12, .12), Z + rr(-.3, .3), rr(-.5, .5), rr(-.5, .5), rr(.6, 1.8), rr(.35, .8), 1, rr(.07, .16), -.6, 0, 1.5); parts[parts.length - 1].hot = 1; }
    if (f0) { if (!seenF.has(f0)) { seenF.add(f0); if (f0.m) hurtFu(f0, FLAME.dps * 1.5 * q, true); else hurtCar(f0, FLAME.dps * 1.3 * q); } continue; }
    if (stage === 5) for (const m of G.mush) if (!m.st && hypot(m.x - X, m.y - Y) < .8) burst(m);
    if (h.c < 0) continue; const p = walls.get(h.c) || { d: 0, h }; p.d += FLAME.wall * q * melt(t) / 3; walls.set(h.c, p);
  }
  if (stage === 5) for (const m of G.mush) if (!m.st) { const d = hypot(m.x - G.x, m.y - G.y); if (d < FLAME.reach && abs(wrap(atan2(m.y - G.y, m.x - G.x) - G.a)) < FLAME.wide) burst(m); }
  for (const [c, { d, h }] of walls) {
    if (stage === 8) hurtFlesh(c, d); else if (h.g === 6) chop(c, d * .5); else if (h.g === 7) hurtRack(c, d * .55, true);
    else if (doorish(c)) { let w; for (let n = 0; n < 2; n++) w = wound(c, h.s, clamp(h.u + rr(-9, 9) | 0, 0, 31), clamp(h.v + rr(-13, 13) | 0, 0, 63), .5); for (let n = 0; n < 26; n++) { const u = clamp(h.u + rr(-11, 11) | 0, 0, 31), v = clamp(h.v + rr(-15, 15) | 0, 0, 63); w.ck[u * TH + v] = 1; } repaint(w); if ((wallHp[c] -= d) <= 0) breakWall(c); }
    else if (hint[c]) tellHint();
  }
}
function ignite(e, d, a = atan2(e.y - G.y, e.x - G.x)) { // 불이 붙는다. a: 불길이 온 방향
  if (net.on && !net.mine(e)) return net.hit(e, d, null);
  if (e.k === 5 && G.dk > .5) return hurt(e, d, 0); // 낮의 허수아비는 타지 않는다
  e.ba = a; if (!(e.burn > 0)) { e.bt = FLAME.tick; if (e.st === 'idle') { e.st = 'chase'; e.wake = 0; } voice(e, 1.5); if (!G.told.burn) { G.told.burn = 1; say('불이 붙었다. 타는 동안 계속 다치고, 그때마다 움찔한다.'); } } e.burn = FLAME.burn; e.hitT = max(e.hitT, .03); if ((e.hp -= d) <= 0) kill(e);
}
function burnTick(e, dt) { // 화상: 시간이 지나며 계속 피해를 입는다
  e.burn -= dt; const T0 = TYPES[e.k], dying = e.st === 'die', h = flying(e) ? .3 : T0.h * (dying ? .4 : 1);
  if (hypot(e.x - G.x, e.y - G.y) < 22) for (let n = dt * (dying ? 16 : 34) + random(); n >= 1; n--) { part(e.x + rr(-.8, .8) * T0.r, e.y + rr(-.8, .8) * T0.r, (flying(e) ? e.z - .1 : 0) + random() * h, rr(-.2, .2), rr(-.2, .2), rr(.7, 1.7), rr(.3, .75), 1, rr(.05, .13), -.4, 0, 1); parts[parts.length - 1].hot = 1; }
  if (dying) { if (e.t > 1.6) e.burn = 0; return; } if (net.on && e.own !== net.me) return; if ((e.bt = (e.bt || 0) + dt) < FLAME.tick) return; e.bt -= FLAME.tick; if ((e.hp -= FLAME.dot * FLAME.tick) <= 0) return kill(e); flinch(e);
}
function flinch(e) { // 화상 틱: 붉게 번쩍이고 움찔하며 뒤로 밀린다. 하던 공격과 가속도 끊긴다
  seared(e); if (e.k === 7 || e.k === 8 && e.st === 'wind') return; // 여왕은 바닥에 붙어 있고, 터지기 시작한 고치는 멈추지 않는다
  const a = e.ba ?? atan2(e.y - G.y, e.x - G.x); e.sk = e.run = 0; e.vx += cos(a) * FLAME.push; e.vy += sin(a) * FLAME.push; e.st = 'pain'; e.t = FLAME.jolt;
}
function seared(e) { e.tk = FLAME.jolt; if (hypot(e.x - G.x, e.y - G.y) < 18) { sfx.sear(e.x, e.y); if (random() < .3) voice(e, 1.35); } }
let redMap = null, redOf = 0; function redCmap() { // 움찔하는 순간에 쓰는 붉은 색 표
  if (redMap && redOf === stage) return redMap; redMap = new Uint32Array(cmap.length); redOf = stage; const p = PALS[stage] || PAL0; for (let i = 0; i < 256; i++) { const v = (p[i * 3] * .3 + p[i * 3 + 1] * .5 + p[i * 3 + 2] * .2) / 255, R = 120 + 135 * v, Q = 14 + 120 * v * v, B = 10 + 96 * v * v; for (let l = 0; l <= LV; l++) redMap[l * 256 + i] = (0xff000000 | B << 16 | Q << 8 | R) >>> 0; } return redMap;
}
function flameLight() { // 불길이 주위를 밝힌다
  const glow = (x, y, R, p) => { const x0 = max(0, (x - R) * LS | 0), x1 = min(LN - 1, (x + R) * LS | 0), y0 = max(0, (y - R) * LS | 0), y1 = min(LN - 1, (y + R) * LS | 0); for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const q = hypot((i + .5) / LS - x, (j + .5) / LS - y); if (q < R) lm[j * LN + i] += p * (1 - q / R); } };
  if (G.fOn > 0) for (const [d, R, p] of [[1, 3, .5], [3.4, 4.6, .8]]) glow(G.x + cos(G.a) * d, G.y + sin(G.a) * d, R, p * (.85 + .15 * sin(G.t * 37)));
  let n = 0; for (const e of G.en) if (e.burn > 0 && hypot(e.x - G.x, e.y - G.y) < 16 && n++ < 8) glow(e.x, e.y, 2.4, .5 + .12 * sin(G.t * 23 + e.dir));
}
function tossFt() { // 연료가 떨어지면 버린다
  const c = cos(G.a), n = sin(G.a); G.act = 'swap'; G.actT = 0; G.cool = .62; G.buf = 0; G.it.push({ k: 'junk', ft: 1, x: G.x + c * .5, y: G.y + n * .5, z: G.z + .9, vz: 1.6, vx: c * 2.6 - n * .9, vy: n * 2.6 + c * .9, t: 0 }); sfx.toss(); say('화염방사기의 연료가 떨어졌다. 다시 샷건을 든다.');
}

/* ===== 괴성: 고라니 울음처럼 갑자기 치솟았다 갈라지는 거친 비명을 계산으로 만든다 ===== */
function cryWave(sr, k) {
  const L = [1.05, .8, 1.3][k % 3], n = sr * L | 0, d = new Float32Array(n), { sin, tanh, random, min, max, PI } = Math; let ph = 0, ps = 0, j = 0, slow = 0, top = 0;
  const F = [[[880, 3.2, 1], [1750, 4.5, .9], [3050, 5, .75]], [[1020, 3.4, 1], [2100, 4.5, 1], [3500, 5, .7]], [[760, 3, 1], [1600, 4, .9], [2700, 5, .8]]][k % 3].map(([f, q, g]) => { const w = 2 * PI * f / sr, a = sin(w) / (2 * q), b0 = a / (1 + a); return { b0, a1: -2 * Math.cos(w) / (1 + a), a2: (1 - a) / (1 + a), g, x1: 0, x2: 0, y1: 0, y2: 0 }; });
  const base = [430, 520, 360][k % 3], peak = [860, 980, 740][k % 3];
  for (let i = 0; i < n; i++) {
    const t = i / sr, u = t / L; j += ((random() * 2 - 1) - j) * .02; slow += ((random() * 2 - 1) - slow) * .0012; // 떨림과 갈라짐
    const up = 1 - Math.exp(-t * 26), fall = u > .62 ? (u - .62) / .38 : 0, f = (base + (peak - base) * up) * (1 - fall * fall * .52) * (1 + j * .9 + slow * 2);
    ph += f / sr; ps += f * .5 / sr; const chaos = min(1, max(0, slow * 9 + .45 + fall)), saw = 2 * (ph % 1) - 1, sub = 2 * (ps % 1) - 1, ns = random() * 2 - 1, rough = 1 - .62 * (.5 + .5 * sin(2 * PI * (58 + 26 * u) * t + sin(t * 31) * 1.4));
    const src = tanh((saw * .75 + sub * .7 * chaos + ns * (.45 + .35 * chaos)) * rough * 2.6); let y = src * .1;
    for (const q of F) { const o = q.b0 * (src - q.x2) - q.a1 * q.y1 - q.a2 * q.y2; q.x2 = q.x1; q.x1 = src; q.y2 = q.y1; q.y1 = o; y += o * q.g; }
    d[i] = tanh(y * 1.5) * min(1, t * 45) * min(1, (L - t) * 7); top = max(top, Math.abs(d[i]));
  }
  for (let i = 0; i < n; i++) d[i] *= .92 / top; return d;
}
