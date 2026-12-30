'use strict';
// 함께하기: 방 코드, 최대 6명, 사람·적·맵의 동기화, 구출 신호
// 연결은 link.js가 있으면 기기끼리 직접 잇고(GitHub 판), 없으면 claude.ai의 room 기능을 쓴다. 방 안의 모두가 자기 상태를 한 덩어리로 계속 알리고(최대 4KB), 놓치면 안 되는 일은 번호를 붙여 상대가 받았다고 할 때까지 다시 보낸다.
// 적은 가장 가까운 사람의 기기가 움직인다. 그래서 혼자 할 때의 규칙이 그대로 쓰인다. 나머지 사람은 결과를 받아 그린다.
const MP = {
  max: 6, tick: 80,          // 한 방의 최대 인원, 상태를 보내는 간격(ms)
  room: 3950, log: 1500,     // 한 번에 보내는 글자 수의 한계: 전체, 놓치면 안 되는 일
  take: 26, give: .7,        // 이 거리(칸) 안의 적을 맡는다 / 다른 사람이 이 비율보다 가까우면 넘긴다
  stale: 3000,               // 맡은 사람에게서 이만큼(ms) 소식이 없는 적은 다시 주인을 찾는다
  ask: 25,                   // 구출 신호가 유지되는 시간(초)
  ver: 3
};
const COLORS = [['빨강', '#ff6a57'], ['주황', '#ffa033'], ['연두', '#a5e04a'], ['초록', '#3ddc84'], ['하늘', '#45d5f2'], ['파랑', '#7ba4ff'], ['보라', '#c493ff'], ['분홍', '#ff8ccf'], ['흰색', '#ffffff']];
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', D64 = {}; for (let i = 0; i < 64; i++) D64[B64[i]] = i;
const put64 = (v, n) => { let s = ''; v = max(0, v | 0); while (n--) { s = B64[v & 63] + s; v >>= 6; } return s; }, get64 = (s, i, n) => { let v = 0; while (n--) v = v * 64 + (D64[s[i++]] || 0); return v; };
const STS = ['idle', 'chase', 'pain', 'wind', 'hit', 'rec', 'rage', 'leap'], ELEN = 11;
const ENDST = 99; // 탈출한 사람이 있는 곳

/* ===== 방호복 스프라이트: 다섯 방향을 굽고 나머지는 뒤집어 쓴다 ===== */
{
  const z = atob(SUIT_DATA), o1 = new Uint8Array(SUIT_META.reduce((s, m) => s + m[1] * m[2], 0)); let o = 0, i = 0;
  while (i < z.length) { const c = z.charCodeAt(i++); if (c < 128) for (let k = 0; k <= c; k++) o1[o++] = z.charCodeAt(i++); else { let n = c - 128 + 3, b = z.charCodeAt(i) | z.charCodeAt(i + 1) << 8; i += 2; while (n--) { o1[o] = o1[o - b]; o++; } } }
  o = 0; for (const [n, w, h] of SUIT_META) { const d = o1.subarray(o, o += w * h), m = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) m[y * w + x] = d[y * w + w - 1 - x]; SPR[n] = { w, h, d }; SPR[n + 'm'] = { w, h, d: m }; }
}
const PALP = PAL0.slice(), cmapP = new Uint32Array((LV + 1) * 256); // 방호복의 노란색은 어느 레벨에서나 같다
{ const [k, c] = base.wall, A = [44, 36, 6], B = [196, 170, 34], D = [252, 238, 128]; for (let i = 0; i < c; i++) { const t = i / (c - 1), [p, q, u] = t < .5 ? [A, B, t * 2] : [B, D, t * 2 - 1]; for (let j = 0; j < 3; j++) PALP[(k + i) * 3 + j] = p[j] + (q[j] - p[j]) * u; } }
for (let l = 0; l <= LV; l++) for (let i = 1; i < 256; i++) { const f = full[i] ? 1 : l / LV, w = 1 - f; cmapP[l * 256 + i] = (0xff000000 | (PALP[i * 3 + 2] * f + 5 * w) << 16 | (PALP[i * 3 + 1] * f + 5 * w) << 8 | (PALP[i * 3] * f + 5 * w)) >>> 0; }

const net = (() => {
  let api = null, state = 'wait', rm = null, off = [], code = '', making = false, halt = false, waitMsg = ''; // state: wait 확인 중, ok 쓸 수 있음, no 쓸 수 없음
  const mates = new Map(), dead = new Set(), hits = new Map(); let ids = new Map(), log = [], born = [], seq = 0, dyn = 0, rot = 0, hidden = false, fresh = false;
  let status = 0, spot = ENDST, runKey = 0, need = 0, needT = 0, lastTick = 0, lastClaim = 0, lastHud = 0, shots = 0, ask = null, body = null, t0 = 0, picked = false, tickN = 0, lostT = 0, sentTo = {};
  let oldV = 0; const now = () => performance.now(), N1 = {}; // status: 0 대기실, 1 플레이, 2 쓰러짐, 3 탈출, 4 이동 중
  const self = {
    on: false, me: 1, by: 0, apply: false, pop: false, open: false, eye: null, g: [0, 0, 0, 1], nick: store.get('nick', ''), color: 0, get code() { return code; }, get state() { return state; }, get status() { return status; }, get log() { return log; }, get need() { return need; }, get direct() { return !!api?.direct; }, get api() { return api; }, get ask() { return ask; }, mates, dead, get key_() { return runKey; }
  };
  const list = () => [...mates.values()].filter(m => m.sl > 0).sort((a, b) => a.sl - b.sl), bySlot = n => list().find(m => m.sl === n);
  const host = () => { const L = list(); return !L.length || L[0].sl > self.me; };
  const same = m => m.key === runKey && m.ready, here = () => list().filter(m => same(m) && (m.status === 1 || m.status === 2) && m !== self.eye), alive = () => list().filter(m => same(m) && m.status === 1 && !m.hid);
  const up = () => status === 1 && !hidden && !(G && G.dieT > 0);
  const josa = (s, a, b) => s + ((s.charCodeAt(s.length - 1) - 44032) % 28 > 0 && s.charCodeAt(s.length - 1) >= 44032 && s.charCodeAt(s.length - 1) <= 55203 ? a : b);

  /* ===== 방 ===== */
  const letters = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', newCode = () => Array.from({ length: 5 }, () => letters[Math.random() * letters.length | 0]).join('');
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const direct = () => !!api?.direct;
  async function connect() {
    if (typeof link !== 'undefined') { api = link; state = 'ok'; return paintLobby(); }
    try { api = await window.claude?.use?.('room') ?? null; } catch { api = null; }
    if (!api) { state = 'no'; return paintLobby(); }
    state = 'ok'; paintLobby(); try { api.onConnection(() => { }, e => { if (/granted|revoked|disabled|removed/.test(e?.code)) { state = 'no'; if (self.on) quit('연결이 끊겨 방에서 나왔다.'); paintLobby(); } }); } catch { }
  }
  async function enterRoom(want, slot = 0, make = false) { // 방에 들어가 빈 번호를 받는다
    if (state !== 'ok') throw '지금은 함께하기를 쓸 수 없다.';
    code = want; let r; try { r = direct() ? await api.join(want.toLowerCase(), { make, stop: () => halt, onWait: k => { const t = k === 'link' ? '방을 찾았다. 방장 기기와 잇는 중이다.' : '방은 있는데 방장 기기가 아직 대답하지 않는다. 방장 화면이 꺼졌거나 다른 앱에 가 있는 것 같다. 게임 화면으로 돌아오면 바로 이어진다.'; if (t === waitMsg) return; waitMsg = t; lsig = ''; paintLobby(); } }) : await api.join('bk-' + want.toLowerCase()); } catch (e) { if (make && e?.code === 'taken') return false; throw e?.code === 'stop' ? '' : e?.say ? e.say : e?.code === 'not_permitted' || e?.code === 'not_granted' ? '초대받은 사람만 방에 들어갈 수 있다.' : '방에 연결하지 못했다. 잠시 뒤 다시 해 보자.'; }
    rm = r; mates.clear(); log = []; born = []; seq = Date.now() % 1e10; t0 = Date.now(); self.me = 0; fresh = false; self.g = [0, 0, 0, 1]; status = 0; spot = 0;
    off = [r.onPeers(c => { for (const p of c.left) gone(p); for (const p of c.joined) hear(p); for (const p of c.updated) hear(p); if (self.on) settle(); }, () => { if (rm === r) quit('방과의 연결이 끊겼다.'); })];
    r.presence({ v: MP.ver, nm: self.nick, cl: self.color, sl: 0, t0 }).catch(() => { });
    const end = now() + 4200; while (now() < end) { await wait(120); if (rm !== r) throw ''; if (list().length && now() > end - (direct() ? 3300 : 3000)) break; if (make && (direct() || now() > end - 2600)) break; }
    const L = list(); if (make && L.length) { drop(); return false; } if (!make && !L.length && oldV) { const o = oldV; drop(); oldV = 0; throw o > MP.ver ? '이 화면이 옛 버전이다. 페이지를 새로고침한 뒤 다시 들어가자.' : '방장의 화면이 옛 버전이다. 방장이 페이지를 새로고침하고 방을 다시 만들어야 한다.'; } if (!make && !L.length) { drop(); throw '그 코드의 방을 찾지 못했다. 방을 만든 사람이 아직 방 안에 있는지 확인하자.'; }
    if (L.length >= MP.max) { drop(); throw `방이 가득 찼다. 한 방에는 ${MP.max}명까지 들어갈 수 있다.`; }
    self.me = slot && !bySlot(slot) ? slot : [1, 2, 3, 4, 5, 6].find(n => !bySlot(n)); self.on = true; if (!picked || L.some(m => m.cl === self.color)) { const free = COLORS.map((_, i) => i).filter(i => !L.some(m => m.cl === i)); if (L.some(m => m.cl === self.color)) self.color = free[Math.random() * free.length | 0]; }
    const H = L[0]; if (H && H.g) { self.g = H.g.slice(); fresh = H.g[2] > 0; } tick(true); store.set('nick', self.nick); return true;
  }
  function settle() { // 같은 번호를 받은 사람이 있으면 늦게 온 쪽이 비켜 준다
    for (const m of mates.values()) if (m.sl === self.me && self.me && (m.t0 < t0 || m.t0 === t0 && m.peer < mySelf())) { const n = [1, 2, 3, 4, 5, 6].find(k => !bySlot(k)); if (!n) return quit('방이 가득 찼다.'); const old = self.me; self.me = n; if (G) for (const e of G.en) if (e.own === old) e.own = n; tick(true); }
  }
  const mySelf = () => (rm?.peers() || []).find(p => p.sameTab)?.peer || '';
  function drop() { const r = rm; rm = null; off.forEach(f => { try { f(); } catch { } }); off = []; mates.clear(); try { r?.leave?.().catch?.(() => { }); } catch { } }
  function quit(why) { // 방에서 나가 첫 화면으로
    if (self.on && G && status === 1) { flush(); handAll(); tick(true); } self.on = false; self.eye = null; ask = null; talk.stop(); cardN++; const r = rm; if (r) { try { r.presence({ sl: 0, a: null, e: null, q: null }).catch(() => { }); } catch { } } drop(); clearTicket(); status = 0; crowd = 1; $('squad').hidden = $('ask').hidden = true; $('marks').replaceChildren(); document.body.classList.remove('mp'); sfx.flame(false); if (document.pointerLockElement) document.exitPointerLock();
    newGame(); mode = 'title'; self.open = !!why; show(why ? 'lobby' : 'title'); view('gate', why || ''); draw();
  }

  /* ===== 이어 그리기: 소식이 들쭉날쭉 와도 보낸 쪽의 시계에 맞춰 조금 늦게 그리면 매끄럽다 ===== */
  function clockIn(m, tm) {
    const t = now(); if (typeof tm !== 'number' || !isFinite(tm)) { if (m.off === undefined) { m.off = 0; m.jit = 20; m.dly = 110; m.tm = t; m.raw = true; } return; }
    if (m.tm && tm > m.tm) m.iv = (m.iv || 66) + (min(tm - m.tm, 400) - (m.iv || 66)) * .1; const slow = (m.iv || 0) > 88;
    const off = t - tm; if (m.off === undefined || m.raw || abs(off - m.off) > 4000) { m.off = off; m.jit = 20; m.dly = 110; m.raw = false; m.low = off; m.cnt = 0; } else { m.off = off < m.off ? off : m.off + min((off - m.off) * .03, 3); m.jit += (min(off - m.off, 500) - m.jit) * .08; }
    m.low = min(m.low, off); if (++m.cnt >= 16) { if (m.low - m.off > 70) { m.off = m.low; m.jit = 40; } m.low = 1e15; m.cnt = 0; } /* 최근 소식이 모두 늦었다면 시계가 어긋난 것이다 */
    const want = slow ? clamp(m.iv * 1.35 + m.jit * 1.5, 120, 520) : clamp((api?.tick || MP.tick) * 1.5 + m.jit * 1.6, 75, 260); m.dly += (want - m.dly) * .05; m.tm = tm;
  }
  const put = (B, t, x, y, z, a) => { const l = B[B.length - 1]; if (l && t <= l.t) return; if (l && t - l.t > 420) B.push({ t: t - 260, x: l.x, y: l.y, z: l.z, a: l.a }); B.push({ t, x, y, z, a }); if (B.length > 10) B.splice(0, B.length - 10); };
  const S1 = { x: 0, y: 0, z: 0, a: 0 }; function sample(B, T) { // 시각 T의 자리. 소식이 늦으면 잠깐은 가던 대로 이어 간다
    const n = B.length, l = B[n - 1]; if (n < 2 || T <= B[0].t) { const b = n < 2 ? l : B[0]; S1.x = b.x; S1.y = b.y; S1.z = b.z; S1.a = b.a; return S1; } let i = n - 1; while (i > 1 && B[i - 1].t > T) i--; const p = B[i - 1], q = B[i], u = T <= q.t ? (T - p.t) / (q.t - p.t) : 1 + min(T - q.t, 110) / max(40, q.t - p.t); S1.x = p.x + (q.x - p.x) * u; S1.y = p.y + (q.y - p.y) * u; S1.z = p.z + (q.z - p.z) * u; S1.a = p.a + wrap(q.a - p.a) * min(u, 1.3); return S1;
  }
  let slots = []; // 번호 → 팀원 (매 화면 갱신)

  /* ===== 듣기 ===== */
  function hear(p) {
    if (p.sameTab || p.kind === 'agent') return; const s = p.presence; if (!s) return; if (s.v !== MP.ver) { if (typeof s.v === 'number') oldV = s.v; return; } let m = mates.get(p.peer);
    if (!m) { m = { mate: true, peer: p.peer, sl: 0, last: 0, x: 0, y: 0, a: 0, z: 0, cr: 0, an: 0, vx: 0, vy: 0, nx: 0, ny: 0, na: 0, nz: 0, key: -1, ready: false, status: 0, hp: 100, shots: 0, flash: 0, voice: 0, at: now() }; mates.set(p.peer, m); }
    const num = (v, a, b, d = 0) => typeof v === 'number' && isFinite(v) ? clamp(v, a, b) : d, was = m.sl;
    m.nm = cut20(s.nm) || '탐사자'; m.cl = num(s.cl, 0, COLORS.length - 1) | 0; m.t0 = num(s.t0, 0, 1e15); clockIn(m, s.tm); m.sl = num(s.sl, 0, MP.max) | 0; if (Array.isArray(s.g) && s.g.length === 4) m.g = s.g.map(v => num(v, 0, 2 ** 31) | 0);
    if (self.on && !was && m.sl) { note(josa(m.nm, '이', '가') + ' 들어왔다.'); paintLobby(); } if (self.on && was && !m.sl) gone(p, true);
    if (Array.isArray(s.k)) m.ack = num(s.k[self.me], 0, 1e13);
    if (Array.isArray(s.s)) {
      const [key, st, x, y, a, z, fl, hp, sh] = s.s, k0 = m.key, st0 = m.status, t = now(); m.key = num(key, 0, 1e9); m.status = num(st, 0, 4) | 0; m.st = m.key % 100; m.hp = num(hp, 0, 100); m.hid = !!(fl & 16);
      const X = num(x, 0, 1e5) / 64, Y = num(y, 0, 1e5) / 64, A = num(a, -1e3, 1e3) / 100, Z = num(z, -200, 400) / 40; if (k0 !== m.key || !m.ready || !m.buf || hypot(X - m.nx, Y - m.ny) > 3) { m.x = X; m.y = Y; m.z = Z; m.a = A; m.buf = []; }
      put(m.buf, m.tm, X, Y, Z, A); m.nx = X; m.ny = Y; m.duck = !!(fl & 1); m.fire = !!(fl & 4); m.ak = !!(fl & 8); m.at = t; m.ready = m.status === 1 || m.status === 2; const n = num(sh, 0, 4095) | 0; if (m.ready && k0 === m.key && n !== m.shots) { m.flash = .1; if (same(m) && G) shotBy(m); } m.shots = n;
      if (self.on && st0 !== m.status && k0 >= 0) { if (m.status === 2) note(josa(m.nm, '이', '가') + ' 쓰러졌다.' + (m.key === runKey ? ' 다음 맵으로 넘어가면 구출할 수 있다.' : canSave(m) ? ` ${m.sl}번을 눌러 구출 신호를 보내자.` : '')); if (m.status === 3) note(josa(m.nm, '이', '가') + ' 탈출했다!'); }
      if (self.on && k0 !== m.key && m.status === 4 && m.st > 1 && m.key > runKey && status && m.key / 100 >> 0 === self.g[0]) note(`${josa(m.nm, '이', '가')} 레벨 ${levelNo(m.st)}(으)로 넘어갔다.`);
    }
    if (!self.on) return; if (m.g && host() === false && list()[0] === m) follow(m.g); m.need = num(s.nd, 0, 1e9);
    if (Array.isArray(s.q)) for (const ev of s.q) if (Array.isArray(ev) && typeof ev[0] === 'number' && ev[0] > m.last) { m.last = ev[0]; try { handle(ev, m); } catch (e) { console.warn(e); } finally { self.apply = false; self.by = 0; } }
    if (typeof s.e === 'string' && same(m) && ready()) swarmFrom(s.e, m); if (Array.isArray(s.w) && same(m) && ready()) clockFrom(s.w, m); if (s.vo === 1) m.voice = now() + 420; if (Array.isArray(s.a)) talk.hear(m, s.a, direct() && api.hears(m.peer)); else m.ap = null;
  }
  function gone(p, soft) { const m = mates.get(p.peer); if (!m) return; if (!soft) mates.delete(p.peer); if (self.on && (m.sl || soft)) { note(josa(m.nm, '이', '가') + ' 나갔다.'); if (G) for (const e of G.en) if (e.own === m.sl) e.own = 0; paintLobby(); } if (self.eye === m) self.eye = null; talk.gone(m); }
  const cleanName = s => typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, '').trim() : '', cut20 = s => Array.from(cleanName(s)).slice(0, 20).join('');
  const ready = () => G && (status === 1 || status === 2 || status === 4) && runKey === self.g[0] * 100 + stage;
  const note = t => { if (mode === 'title' || self.open) return; say(t, 3.5); };

  /* ===== 말하기 ===== */
  function did(type, ...v) { if (!self.on || self.apply || self.pop || !status) return; emit(type, runKey, ...v); }
  const emit = (type, ...v) => { log.push([++seq, type, ...v]); born.push(now()); if (log.length > 400) { log.splice(0, 100); born.splice(0, 100); } };
  const enc = e => put64(e.id, 3) + B64[(e.k & 7) * 8 + max(0, STS.indexOf(e.st))] + put64(clamp(round(e.x * 16), 0, 4095), 2) + put64(clamp(round(e.y * 16), 0, 4095), 2) + B64[clamp(ceil(e.hp / TYPES[e.k].hp * 63), 1, 63)] + B64[clamp(e.k === 2 ? floor(e.sk) : round((e.z || 0) * 12), 0, 63)] + B64[(e.burn > 0 ? 1 : 0) | (e.frozen ? 2 : 0) | (e.md === 'dive' ? 4 : 0) | (e.seen ? 8 : 0) | (e.guard ? 16 : 0) | (e.k > 7 ? 32 : 0)];
  const near2 = e => { let b = 1e9; for (const m of here()) b = min(b, hypot(m.x - e.x, m.y - e.y)); return b; };
  function tick(force) {
    const t = now(); if (!rm || !force && t - lastTick < (api?.tick || MP.tick)) return; lastTick = t; tickN++; if (self.on) { flush(); if (t - lastClaim > 240) { lastClaim = t; claim(); } }
    if (need && t - needT > (needMax || (settled().length ? 6000 : alive().length ? 1300 : 700))) { need = 0; needMax = 0; } const L = list().filter(m => !m.hid && t - m.at < 2500); { const lo = L.length ? min(...L.map(m => m.ack || 0)) : 1e15; let n = 0; while (n < log.length && (log[n][0] <= lo || t - born[n] > 9000)) n++; if (n) { log.splice(0, n); born.splice(0, n); } }
    const P = { v: MP.ver, nm: self.nick, cl: self.color, sl: self.me, t0, g: self.g, k: Array.from({ length: 7 }, (_, i) => bySlot(i)?.last || 0), s: null, q: null, e: null, a: null, tm: round(t), vo: talk.live ? 1 : null, nd: need || null, w: null, n: tickN >> 3 & 1023 }; // n: 가만히 있어도 살아 있음을 알린다
    const B = body || G || N1; P.s = [status === 3 ? self.g[0] * 100 + ENDST : runKey, status, round((B.x || 0) * 64), round((B.y || 0) * 64), round((body ? 0 : G?.a || 0) * 100), round(((G?.z || 0) - (G?.sink || 0)) * 40 * (body ? 0 : 1)), (G?.cr > .5 ? 1 : 0) | (G?.fOn > 0 ? 4 : 0) | (G?.ak > 0 ? 8 : 0) | (hidden ? 16 : 0), max(0, ceil(G?.hp || 0)), shots & 4095];
    { let n = 0, len = 0; while (n < log.length && len < MP.log) { len += JSON.stringify(log[n]).length + 1; if (len > MP.log + 600 && n) break; n++; } if (n) P.q = log.slice(0, n); }
    const au = direct() && !api.relayed ? null : talk.packet(); if (au) P.a = au; if (status === 1 && lead() && (stage === 5 || stage === 3 || stage === 8)) P.w = stage === 5 ? [round(G.dn.t * 10), G.dn.night ? 1 : 0] : [G.fl.st, round(G.fl.t * 10)];
    if (up() && ready()) { // 내가 맡은 적: 움직이는 것부터, 가만히 있는 것은 돌아가며
      const room = max(0, (MP.room - JSON.stringify(P).length - utf(self.nick)) / ELEN | 0), A = [], I = []; for (const e of G.en) if (e.hp > 0 && e.own === self.me) (e.st === 'idle' && !e.burn ? I : A).push(e); if (A.length > room) A.sort((a, b) => near2(a) - near2(b)); let s = ''; const na = min(A.length, room); for (let i = 0; i < na; i++) s += enc(A[A.length > room && i > room * .6 ? (i + rot) % A.length : i]); const ni = min(I.length, room - na, 26); for (let i = 0; i < ni; i++) s += enc(I[(rot + i) % I.length]); rot += max(1, ni); if (s) P.e = s;
    }
    rm.presence(P).catch(() => { });
  }
  const utf = s => new TextEncoder().encode(s).length;
  function flush() { if (!hits.size) return; const L = []; for (const [id, h] of hits) L.push(id, round(h.d * 10), round(((h.a % TAU) + TAU) % TAU * 10), h.f); hits.clear(); for (let i = 0; i < L.length; i += 48) did('h', ...L.slice(i, i + 48)); }

  /* ===== 적의 주인 ===== */
  const byId = id => { let e = ids.get(id); if (!e) { e = G.en.find(o => o.id === id); if (e) ids.set(id, e); } return e; };
  const settled = () => alive().filter(m => m.need !== runKey), lead = () => { if (!self.on) return true; const L = settled(); return up() && !need && (!L.length || L[0].sl > self.me); };
  function take(e) { // 이제부터 내 기기가 움직인다
    e.own = self.me; if (e.st === 'leap') e.st = 'chase'; e.plan = 0; e.hd = e.hd || 0; if (e.k === 5) { e.seen = e.seen || e.st !== 'idle'; e.cry = e.cry > 0 ? e.cry : rr(.8, 2); } if (e.k === 6) { e.oa = e.oa ?? random() * TAU; e.od = e.od || 1; e.dt = e.dt > 0 ? e.dt : rr(1, 2); e.md = e.md || 'fly'; if (!e.z) e.z = 2.6; } if (e.k === 3) { e.lx = e.ly = e.lz = 0; e.bit = 0; } if (['pain', 'wind', 'hit', 'rec', 'rage'].includes(e.st)) e.t = min(max(e.t, .15), .5);
  }
  function claim() {
    if (!ready() || !up() || need) return; const P = alive(), give = new Map(), t = now();
    for (const e of G.en) {
      if (e.hp <= 0) continue; const d = hypot(e.x - G.x, e.y - G.y);
      if (e.own !== self.me) {
        if (e.own) { const o = P.find(m => m.sl === e.own); if (o && t - (e.seenT || 0) < MP.stale) continue; if (o && (e.seenT || 0) === 0) { e.seenT = t; continue; } e.own = 0; }
        if (d > (e.st === 'idle' ? MP.take : 70)) continue; let best = true; for (const m of P) if (hypot(m.x - e.x, m.y - e.y) < d - 1e-3) { best = false; break; } if (best) take(e); continue;
      }
      let q = null, qd = d * MP.give - 1; for (const m of P) { const k = hypot(m.x - e.x, m.y - e.y); if (k < qd) { qd = k; q = m; } } if (q && e.st !== 'wind' && e.st !== 'leap') { if (!give.has(q.sl)) give.set(q.sl, []); give.get(q.sl).push(e); }
    }
    for (const [sl, L] of give) hand(L, sl);
  }
  function hand(L, sl) { for (let i = 0; i < L.length; i += 40) { const C = L.slice(i, i + 40); did('o', sl, C.map(enc).join('')); for (const e of C) { e.own = sl; e.seenT = now(); aim(e, e.x, e.y); } } }
  function handAll() { if (!G) return; const P = alive(), by = new Map(); for (const e of G.en) if (e.hp > 0 && e.own === self.me) { let q = 0, b = 1e9; for (const m of P) { const d = hypot(m.x - e.x, m.y - e.y); if (d < b) { b = d; q = m.sl; } } if (!by.has(q)) by.set(q, []); by.get(q).push(e); } for (const [sl, L] of by) hand(L, sl); }
  const aim = (e, x, y) => { e.nx = x; e.ny = y; e.nz = e.z; e.nt = now(); e.buf = null; };
  function upsert(s, i, own, m = null) { // 전해 들은 적 하나. m: 이 적을 움직이는 사람(움직임을 이어 그릴 때)
    const id = get64(s, i, 3); if (dead.has(id)) return null; const ks = D64[s[i + 3]] || 0, k = ks >> 3 | ((D64[s[i + 10]] || 0) & 32 ? 8 : 0), st = STS[ks & 7], x = get64(s, i + 4, 2) / 16, y = get64(s, i + 6, 2) / 16, hp = (D64[s[i + 8]] || 1) / 63, z = D64[s[i + 9]] || 0, fl = D64[s[i + 10]] || 0; if (k >= TYPES.length || !(x > 0 && y > 0 && x < N && y < N)) return null;
    let e = byId(id); if (!e) { if (id < 8192 || G.en.length > 900) return null; spawn(k, x, y, st); e = G.en[G.en.length - 1]; e.id = id; ids.set(id, e); aim(e, x, y); } if (e.hp <= 0 || e.k !== k) return null;
    if (e.own === self.me && own !== self.me && own !== 0) { if (own > self.me) return null; } // 둘이 함께 맡았다면 번호가 빠른 쪽
    const t = now(); if (e.nx === undefined) aim(e, e.x, e.y); const far = hypot(x - e.x, y - e.y) > 4; if (far) { e.buf = null; const ox = x - e.x, oy = y - e.y; e.x = x; e.y = y; if (e.seg) for (const q of e.seg) { q[0] += ox; q[1] += oy; } }
    e.nx = x; e.ny = y; e.nt = t; e.seenT = t; e.own = own; const h1 = hp * TYPES[k].hp; if (h1 < e.hp - TYPES[k].hp * .03) e.hitT = max(e.hitT, .08); e.hp = h1; if (e.st !== st) { if (st === 'chase' && e.st === 'idle' && k !== 2 && hypot(x - G.x, y - G.y) < 16) voice(e, 1.1); if (st === 'rage') cry(e); if (k === 8 && st === 'wind' && hypot(x - G.x, y - G.y) < 20) { podCry(e, 'end'); sfx.swell(x, y); } if (k === 7 && st === 'hit' && hypot(x - G.x, y - G.y) < 20) { sfx.birth(x, y); bleed(x, y, .5, 16, undefined, .8); } if (st === 'pain' && fl & 1 && !(e.tk > 0)) seared(e); e.st = st; e.t = k === 8 && st === 'wind' ? GUT.fuse : .3; } if (k === 2) e.sk = z; else if (flying(e) || k === 5) e.nz = z / 12; if (m) { if (!e.buf || e.bufOf !== m) { e.buf = [{ t: m.tm - 90, x: e.x, y: e.y, z: e.z || 0, a: 0 }]; e.bufOf = m; } put(e.buf, m.tm, x, y, e.nz ?? e.z ?? 0, 0); } else e.buf = null; e.burn = fl & 1 ? max(e.burn || 0, .6) : 0; e.frozen = !!(fl & 2); if (k === 6) e.md = fl & 4 ? 'dive' : 'fly'; if (fl & 8) e.seen = true; if (fl & 16) e.guard = 1; return e;
  }
  function swarmFrom(s, m) { for (let i = 0; i + ELEN <= s.length; i += ELEN) upsert(s, i, m.sl, m); }
  function puppet(e, dt) { // 다른 사람의 기기가 움직이는 적을 따라 그린다
    if (e.nx === undefined || e.own === 0) { if (e.k === 3 && e.seg) wormBody(e); return; } const x0 = e.x, y0 = e.y, m = slots[e.own], zz = flying(e) || e.k === 5; if (e.buf && m && e.bufOf === m && m.T) { const s = sample(e.buf, m.T), k = 1 - Math.exp(-dt * 32); e.x += (s.x - e.x) * k; e.y += (s.y - e.y) * k; if (zz) e.z += (s.z - e.z) * k; } else { const k = 1 - Math.exp(-dt * 9); e.x += (e.nx - e.x) * k; e.y += (e.ny - e.y) * k; if (zz && e.nz !== undefined) e.z += (e.nz - e.z) * k; }
    const mv = hypot(e.x - x0, e.y - y0); e.an += mv * (e.k === 2 ? 1.1 : e.k === 1 ? 3.6 : e.k === 5 ? 1.6 : 2.7) + dt * (e.k === 6 ? 12 : .4); if (mv > .002) e.hd = atan2(e.y - y0, e.x - x0); if (e.k === 3) { e.ph += dt * 5; wormBody(e); }
    if (e.k === 2 && e.sk >= 2 && (e.trT = (e.trT || 0) - dt) < 0) { e.trT = .055; e.tr.unshift([x0, y0]); e.tr.length = min(e.tr.length, 6); } if (e.k === 8) { if (e.st === 'wind') e.t -= dt; podNoise(e, mv, dt, hypot(e.x - G.x, e.y - G.y)); } else if ((e.say -= dt) < 0) { e.say = rr(3, 8); if (e.st !== 'idle' && hypot(e.x - G.x, e.y - G.y) < 14) { if (e.k === 2 && stage !== 3 && random() < .6) sfx.say(TALK.far[random() * 4 | 0], e.x, e.y, 1); else voice(e, 1); } }
  }
  function mine(e) { if (!self.on) return true; if (e.own === 0) take(e); if (e.own !== self.me) return false; e.by = self.by || self.me; return true; }
  function hit(e, d, src) { e.hitT = .1; const h = hits.get(e.id) || { d: 0, a: 0, f: 0 }; h.d += d; h.a = src ? atan2(e.y - src.y, e.x - src.x) : atan2(e.y - G.y, e.x - G.x); if (!src) { h.f = 1; e.burn = max(e.burn || 0, .6); } hits.set(e.id, h); if (random() < .5) goo(e, e.x, e.y, flying(e) ? e.z : TYPES[e.k].h * .6, 2); }
  function popped(e) { if (!self.on) return; dead.add(e.id); did('p', e.id, round(e.x * 16), round(e.y * 16)); }
  function killed(e, by, n, sp) { dead.add(e.id); const a = self.apply; self.apply = false; try { did('k', e.id, e.k, round(e.x * 16), round(e.y * 16), by, n, sp); } finally { self.apply = a; } } // 전해 들은 폭발로 쓰러진 적도 알린다

  /* ===== 전해 들은 일 ===== */
  function handle(ev, m) {
    const [, type, key, ...v] = ev; if (type === 'r') return askFrom(m, key, v); if (key !== runKey || !ready()) return; if (type === 's') { if (v[0] === self.me) world(v[1], v[2]); return; }
    const quiet = f => { const s = { ...G.stats }; self.apply = true; try { f(); } finally { self.apply = false; Object.assign(G.stats, s); } }, int = i => typeof v[i] === 'number' ? v[i] | 0 : -1;
    if (type === 'w') { const c = int(0); if (c > 0 && c < N * N && [1, 5, 6, 7].includes(grid[c]) && !hint[c]) quiet(() => breakWall(c)); }
    else if (type === 'c') { const k = G.cars[int(0)]; if (k && !k.dead) quiet(() => explode(k)); }
    else if (type === 'f') { const f = G.fu[int(0)]; if (f && !f.gone && !f.pipe) quiet(() => { if (f.mim) dropFu(f); else { f.hp = 0; hurtFu(f, 1, true); } }); }
    else if (type === 'u') { const f = G.fu[int(0)]; if (f && !f.gone && !f.rev) quiet(() => { if (hypot(f.x - G.x, f.y - G.y) < 12) reveal(f); else dropFu(f); }); }
    else if (type === 'b') { const b = G.mush[int(0)]; if (b) quiet(() => burst(b)); }
    else if (type === 'p') { const id = int(0); if (dead.has(id)) return; dead.add(id); const e = byId(id); if (e) { e.voc?.stop(.03); e.hp = 0; e.st = 'die'; e.t = 99; e.gone = true; } if (stage === 8) quiet(() => podBurst(int(1) / 16, int(2) / 16)); }
    else if (type === 'v') { const f = G.fu[int(0)]; if (f?.steam) quiet(() => ventSteam(f)); }
    else if (type === 'i') G.it.push({ k: 'food', n: clamp(int(0), 0, 7), x: int(1) / 16, y: int(2) / 16, z: .6, vz: 2.6, t: random() * 9 });
    else if (type === 'k') { const id = int(0), k = clamp(int(1), 0, TYPES.length - 1); if (dead.has(id)) return; dead.add(id); let e = byId(id); if (!e) { spawn(k, int(2) / 16, int(3) / 16); e = G.en[G.en.length - 1]; e.id = id; } e.x = int(2) / 16; e.y = int(3) / 16; if (e.k === 3) wormBody(e); fallen(e, int(4) === self.me, clamp(int(5), 0, 9), v[6] === 'ak' || v[6] === 'ft' ? v[6] : ''); }
    else if (type === 'h') for (let i = 0; i + 3 < v.length; i += 4) { const e = byId(v[i]); if (!e || e.hp <= 0 || e.own !== self.me) continue; self.by = m.sl; const d = clamp(v[i + 1] / 10, 0, 1500), a = v[i + 2] / 10; if (v[i + 3]) ignite(e, d, a); else hurt(e, d, 1, { x: e.x - cos(a), y: e.y - sin(a) }); if (e.hp > 0 && e.k === 5 && !e.seen) e.seen = true; self.by = 0; }
    else if (type === 'o' && typeof v[1] === 'string') for (let i = 0; i + ELEN <= v[1].length; i += ELEN) { const id = get64(v[1], i, 3), e0 = byId(id); if (e0 && e0.own === self.me && v[0] !== self.me) continue; const e = upsert(v[1], i, v[0] | 0); if (e && v[0] === self.me) take(e); }
  }
  function clockFrom([a, b], m) { // 낮밤과 침수는 번호가 가장 빠른 사람의 시계를 따른다
    if (lead() || settled()[0] !== m || typeof a !== 'number' || typeof b !== 'number') return; if (stage === 5) { if (G.dn.night !== !!b) { G.dn.night = !!b; b ? sfx.dusk() : sfx.dawn(); say(b ? '밤이 온다. 허수아비가 움직이기 시작한다.' : '날이 밝는다. 허수아비가 멈춰 선다.', 4); G.dn.t = a / 10; } else if (abs(G.dn.t - a / 10) > .8) G.dn.t = a / 10; }
    else if (stage === 3) { const F = G.fl; if (F.st !== a) { F.st = clamp(a | 0, 0, 3); if (a === 1) { sfx.gurgle(); say('물이 차오른다! 숨을 참아야 한다.', 4.5); } F.t = b / 10; } else if (abs(F.t - b / 10) > .8) F.t = b / 10; } else if (stage === 8) bileClock(a, b / 10);
  }

  /* ===== 늦게 온 사람에게 맵의 지금 모습을 알린다 ===== */
  function brief() {
    if (!ready() || !lead()) return; for (const m of list()) {
      if (!m.need || m.need !== runKey || m.key !== runKey) { if (m.asked && m.need !== m.asked) m.asked = 0; continue; } if (m.asked === m.need) continue; if (!m.askT) { m.askT = now(); continue; } if (now() - m.askT < 600) continue; m.asked = m.need; m.askT = 0;
      const send = (t, s, n) => { for (let i = 0; i < s.length; i += n) emit('s', runKey, m.sl, t, s.slice(i, i + n)); }; send('w', G.broken.map(c => put64(c, 3)).join(''), 900); send('d', [...dead].map(c => put64(c, 3)).join(''), 900); send('f', G.fu.filter(f => f.gone).map(f => put64(f.id, 3)).join(''), 900); send('c', G.cars.map((c, i) => c.dead ? put64(i, 3) : '').join(''), 900); send('b', G.mush.map((c, i) => c.st ? put64(i, 3) : '').join(''), 900);
      send('e', G.en.filter(e => e.hp > 0 && (e.id >= 8192 || hypot(e.x - e.ox, e.y - e.oy) > 1 || e.hp < TYPES[e.k].hp)).map(enc).join(''), 80 * ELEN); emit('s', runKey, m.sl, 'z', '');
    }
  }
  function world(t, s) {
    if (typeof s !== 'string') return; if (t === 'z') { need = 0; needMax = 0; return; } self.apply = true; const L = []; if (t !== 'e') for (let i = 0; i + 3 <= s.length; i += 3) L.push(get64(s, i, 3));
    if (t === 'w') for (const c of L) { if (c > 0 && c < N * N && [1, 5, 6, 7].includes(grid[c]) && !hint[c]) breakWall(c, true); } if (t === 'd') for (const id of L) { dead.add(id); const e = byId(id); if (e && e.hp > 0) { e.hp = 0; G.en.splice(G.en.indexOf(e), 1); ids.delete(id); } } if (t === 'f') for (const i of L) if (G.fu[i] && !G.fu[i].gone) dropFu(G.fu[i]); if (t === 'c') for (const i of L) { const c = G.cars[i]; if (c) { c.dead = true; c.hp = 0; c.t = 99; } } if (t === 'b') for (const i of L) if (G.mush[i]) G.mush[i].st = 2;
    if (t === 'e') for (let i = 0; i + ELEN <= s.length; i += ELEN) { const e0 = byId(get64(s, i, 3)); if (e0 && (e0.own || e0.hp <= 0)) continue; upsert(s, i, 0); } flowCell = -1; self.apply = false;
  }

  /* ===== 판의 시작, 맵 이동, 사망, 탈출 ===== */
  const seedOf = st => self.on ? (Math.imul(self.g[1] ^ st * 0x5bd1e995, 0x9e3779b1) >>> 1) : undefined;
  function follow(g) { // 방장이 새 판을 열었다
    if (g[0] <= self.g[0] && !(g[0] === self.g[0] && g[2] !== self.g[2])) return; const late = fresh; self.g = g.slice(); fresh = false; if (g[2] > 0) { if (!late || g[0]) begin(g[2]); } else toLobby();
  }
  function open(st) { // 방장: 새 판
    self.g = [max(self.g[0], ...list().map(m => m.g?.[0] || 0)) + 1, Math.random() * 2 ** 30 | 0, st, clamp(list().length + 1, 1, MP.max)]; fresh = false; if (st) begin(st); else toLobby(); tick(true);
  }
  function begin(st) {
    sfx.init(); cardN++; crowd = clamp(self.g[3], 1, MP.max); self.open = false; self.eye = null; self.downed = false; body = null; ask = null; status = 1; newGame(seedOf(st), st); sfx.scene(st); document.body.classList.add('mp'); $('squad').hidden = false; enter(); if (navigator.userActivation?.isActive) lock();
    say(st > 1 ? HELLO[st] : touch ? '왼쪽을 밀어 앞으로 가자. 샷건은 한 사람에 하나씩 있다.' : '앞에 샷건이 있다. 한 사람에 하나씩 주울 수 있다.', 5); hud(true);
  }
  function toLobby() { status = 0; self.eye = null; self.downed = false; body = null; ask = null; mode = 'title'; self.open = true; sfx.flame(false); if (document.pointerLockElement) document.exitPointerLock(); $('squad').hidden = $('ask').hidden = true; $('marks').replaceChildren(); marks.length = 0; document.body.classList.remove('mp'); show('lobby'); view('room'); }
  function arrive() { ids = new Map(G.en.map(e => [e.id, e])); dead.clear(); hits.clear(); runKey = self.g[0] * 100 + stage; spot = stage; status = mode === 'card' ? 4 : 1; body = null; self.eye = null; self.downed = false; document.body.classList.toggle('dusk', stage === 5 || stage === 3); for (const m of mates.values()) m.asked = m.askT = 0; need = list().some(m => same(m) && m.status === 1) ? runKey : 0; needT = now(); needMax = 0; tick(true); }
  function leaveMap() { flush(); handAll(); tick(true); ask = null; $('ask').hidden = true; status = 4; self.eye = null; }
  function escape() { flush(); handAll(); status = 3; self.eye = null; body = null; ask = null; mode = 'end'; sfx.flame(false); sfx.win(); if (document.pointerLockElement) document.exitPointerLock(); tick(true); show('away'); hud(true); }
  function watch(dt) { // 쓰러진 뒤에는 같은 맵에 있는 팀원의 눈으로 지켜본다
    if (!self.downed) { self.downed = true; body = { x: G.x, y: G.y }; flush(); handAll(); status = 2; tick(true); say('쓰러졌다. 팀원이 다음 맵으로 넘어가 구출 신호를 보내면 다시 일어날 수 있다.', 7); }
    if (G.dieT < 2.4) return; const L = list().filter(m => same(m) && m.status === 1); if (!L.includes(self.eye)) { self.eye = L[0] || null; if (self.eye) say(self.eye.nm + '의 시점으로 지켜보는 중.', 3); } const e = self.eye; if (e) { G.x = e.x; G.y = e.y; G.a = e.a; G.z = max(0, e.z); G.gz = G.z; G.sink = 0; G.cr = e.cr; }
  }
  const canSave = m => { const mySt = status === 3 ? ENDST : status === 1 ? stage : 0; return mySt && m.status !== 3 && m.status !== 0 && m.status !== 4 && (m.key / 100 | 0) === self.g[0] && mySt > m.st; };
  function signal(n) { // 구출 신호 보내기
    if (n === self.me) return; const m = bySlot(n); if (!m) return tell(`${n}번 플레이어는 없다.`); if (m.status === 3) return tell(josa(m.nm, '은', '는') + ' 이미 탈출했다.'); if (status === 2) return tell('쓰러진 동안에는 구출 신호를 보낼 수 없다.');
    if (!canSave(m)) return tell(m.status === 4 ? josa(m.nm, '은', '는') + ' 이동 중이다.' : m.status === 0 ? josa(m.nm, '은', '는') + ' 아직 대기실에 있다.' : m.status === 2 && same(m) ? '다음 맵으로 넘어가야 구출 신호를 보낼 수 있다.' : m.st === stage ? josa(m.nm, '은', '는') + ' 같은 맵에 있다.' : josa(m.nm, '은', '는') + ' 더 앞선 맵에 있다.');
    if (sentTo[n] > now() - 1500) return; sentTo[n] = now(); emit('r', n, m.peer.slice(-6), status === 3 ? ENDST : stage, self.g[0]); tell(m.nm + '에게 구출 신호를 보냈다.'); sfx.pick(); tick(true);
  }
  const tell = t => { say(t, 3); if (mode === 'end') $('awayN').textContent = t; };
  function askFrom(m, n, [tail, st, g]) { if (n !== self.me || !mySelf().endsWith(tail) || g !== self.g[0] || typeof st !== 'number' || status !== 1 && status !== 2 || st <= stage || !(st === ENDST || st > 1 && st < 9)) return; ask = { m, st, until: now() + MP.ask * 1000 }; sfx.chime(G.x, G.y); hud(true); }
  function accept() { if (!ask || mode === 'card' || !(status === 1 || status === 2)) return; const { st, m } = ask; ask = null; $('ask').hidden = true; if (st === ENDST) return escape(); if (mode === 'pause') mode = 'play'; note(m.nm + '의 구출 신호를 받았다.'); descend(st); }

  /* ===== 매 화면 ===== */
  let lastF = 0, resync = false, needMax = 0; function frame(dt) {
    const T = now(), nap = T - lastF; if (lastF && nap > 2500) { for (const m of mates.values()) m.at += nap; if (nap > 6000) resync = true; } lastF = T; slots = []; // 잠들었다 깨어난 직후에 모두를 끊긴 사람으로 보지 않는다
    if (resync && status === 1 && alive().length) { resync = false; for (const m of mates.values()) m.asked = 0; need = runKey; needT = T; needMax = 20000; }
    for (const m of mates.values()) if (m.sl && now() - m.at > (direct() ? 16000 : 9000)) { const sl = m.sl; m.sl = 0; if (G) for (const e of G.en) if (e.own === sl) e.own = 0; gone({ peer: m.peer }, true); } // 소식이 끊긴 사람
    if (status === 4 && mode === 'play') { status = 1; tick(true); }
    for (const m of mates.values()) { if (!m.ready) continue; const k = 1 - Math.exp(-dt * 12), x0 = m.x, y0 = m.y; m.T = T - m.off - m.dly; if (m.sl) slots[m.sl] = m; if (m.buf?.length) { const s = sample(m.buf, m.T); m.x = s.x; m.y = s.y; m.z = s.z; m.a = wrap(s.a); } m.cr += ((m.duck ? 1 : 0) - m.cr) * k; m.mv = lerp(m.mv || 0, hypot(m.x - x0, m.y - y0) / max(dt, .001), .2); m.an += hypot(m.x - x0, m.y - y0) * 2.3; m.flash = max(0, m.flash - dt); if (m.fire && G && same(m) && m.status === 1) blaze(m, dt); }
    tick(); if (now() - lastHud > 200) { lastHud = now(); hud(); brief(); over(); } if (rm && api && !api.connected()) { if (!lostT) lostT = now(); else if (now() - lostT > 4000 && msgT <= 0) say('연결이 끊겼다. 다시 연결하는 중.', 3); } else lostT = 0;
  }
  function blaze(m, dt) { const oz = EYE - .1 - DUCK * m.cr + m.z; if (hypot(m.x - G.x, m.y - G.y) > 26) return; for (let n = dt * 90 + random(); n >= 1; n--) { const a = m.a + rr(-1, 1) * FLAME.wide * rr(.3, 1), v = rr(8.6, 11.5); part(m.x + cos(m.a) * .7, m.y + sin(m.a) * .7, oz - .1, cos(a) * v, sin(a) * v, rr(-.6, .8), rr(.42, .66), 1, rr(.05, .1), -1.6, .1, rr(4, 7)); parts[parts.length - 1].hot = 1; } }
  function shotBy(m) { sfx.gun(m.x, m.y, m.ak); const c = cos(m.a), s = sin(m.a); for (let k = 0; k < 7; k++) { const a = m.a + rr(-.16, .16); part(m.x + c * .75, m.y + s * .75, .92 - DUCK * m.cr + m.z, cos(a) * rr(9, 26), sin(a) * rr(9, 26), rr(-1.4, 1.4), rr(.05, .16), shade('fire', rr(.6, 1)), .035, 0); } }
  function paint(m, sx, d, l, cz, hor, px, py, wet) { // 방호복을 입은 팀원
    if (d < .35) return; const ppu = 56, z = (m.status === 2 ? 0 : m.z) - .03; let sp; if (m.status === 2) sp = SPR.sud; else { const th = wrap(m.a - atan2(py - m.y, px - m.x)), v = round(abs(th) / (PI / 4)), f = m.cr > .5 ? 'c' : m.mv > .5 ? 'w' + (floor(m.an) & 3) : 's'; sp = SPR['su' + v + f + (th < 0 ? 'm' : '')]; }
    if (m.flash > 0) l = LV; l = max(l, 5); cmS = cmapP; if (wet) drawSprite(sp, sx, hor + (cz + z) * focal / d, focal / d / ppu, l, d, 0, true); haze = .9; drawSprite(sp, sx, hor + (cz - z) * focal / d, focal / d / ppu, l, d); haze = 1; cmS = cmap;
  }

  /* ===== 화면에 얹는 것: 이름과 화살표, 팀원 목록, 구출 안내 ===== */
  const marks = [], el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s !== undefined) e.textContent = s; return e; };
  function drawMarks(cam) {
    const L = mode === 'play' || mode === 'pause' ? here().filter(m => m.status === 1) : [], c = cos(cam.a), s = sin(cam.a), IW = innerWidth, IH = innerHeight;
    while (marks.length < L.length) { const e = el('div', 'mark'), a = el('i'), n = el('b'); e.append(n, a); $('marks').append(e); marks.push({ e, a, n, t: '', w: -1 }); }
    marks.forEach((k, i) => {
      const m = L[i]; k.e.hidden = !m; if (!m) return; const col = COLORS[m.cl][1]; if (k.w !== m.cl) { k.w = m.cl; k.e.style.color = col; } if (k.t !== m.nm) k.n.textContent = k.t = m.nm; const dx = m.x - cam.x, dy = m.y - cam.y, d = dx * c + dy * s, r = -dx * s + dy * c, D = hypot(dx, dy); let X, Y, side = 0;
      if (d > .3) { X = (W / 2 + r * focal / d) * scale; Y = (cam.hor + (cam.z - (m.z + 1.62 - m.cr * .45)) * focal / d) * scale; if (X < 26) side = -1; else if (X > IW - 26) side = 1; } else side = r < 0 ? -1 : 1; if (side) { X = side < 0 ? 8 : IW - 8; Y = IH * .42 + i * 34 - 40; } else Y = clamp(Y, touch ? 130 : 46, IH - 130);
      const see = !side && D < 24 && clearLine(cam.x, cam.y, m.x, m.y), aimed = !side && abs(X - IW / 2) < 60; k.n.hidden = !(see || aimed || side && D < 9); k.a.className = side < 0 ? 'l' : side > 0 ? 'r' : ''; k.e.className = 'mark ' + k.a.className; k.e.style.opacity = see ? 1 : .78; k.e.style.transform = `translate(${round(X)}px,${round(Y)}px) translate(${side < 0 ? 0 : side > 0 ? -100 : -50}%,-100%)`;
    });
  }
  const wired = m => direct() && !!api.via?.(m.peer), where = m => m.status === 3 ? '탈출' : m.status === 0 ? '대기실' : m.status === 2 ? `레벨 ${levelNo(m.st)} 쓰러짐` : m.status === 4 ? '이동 중' : `레벨 ${levelNo(m.st)}`;
  let sig = ''; function hud(force) {
    if (!self.on || !status) return; const t = now(), sp = list().filter(m => m.voice > t), s1 = JSON.stringify([sp.map(m => [m.nm, m.cl]), list().map(m => [m.sl, m.nm, m.cl, where(m), ceil(m.hp / 10), canSave(m), wired(m)]), talk.mic, talk.ear, talk.live, ask && [ask.m.nm, ask.st], self.me, self.nick, self.color, status, mode === 'end', host()]);
    if (!force && s1 === sig) return; sig = s1; const Q = $('talkers'); Q.replaceChildren(...sp.map(m => { const e = el('li', '', m.nm); e.style.color = COLORS[m.cl][1]; return e; }));
    $('team').replaceChildren(...list().map(m => row(m, false))); $('micB').className = talk.mic ? 'on' : ''; $('micB').textContent = '마이크 ' + (talk.mic ? '켜짐' : '꺼짐'); $('earB').className = talk.ear ? 'on' : ''; $('earB').textContent = '헤드폰 ' + (talk.ear ? '켜짐' : '꺼짐');
    if (ask) { $('ask').hidden = false; $('askT').textContent = ask.st === ENDST ? `${ask.m.nm}의 구출 신호. 함께 탈출할까?` : `${ask.m.nm}의 구출 신호. 레벨 ${levelNo(ask.st)} 시작점으로 갈까?`; } else $('ask').hidden = true; if (mode === 'end') away(); paintLobby();
  }
  function row(m, big) { const li = el('li'), b = el('button'), n = el('span', 'no', m.sl), nm = el('span', 'nm', m.nm), w = el('span', 'wh', where(m) + (wired(m) ? ' (중계)' : '')); nm.style.color = COLORS[m.cl][1]; b.append(n, nm, w); if (canSave(m)) { b.className = 'save'; b.append(el('span', 'go1', big ? '구출 신호 보내기' : '구출')); } b.onclick = () => signal(m.sl); b.tabIndex = big ? 0 : -1; li.append(b); return li; }
  function over() { // 모두 쓰러졌거나 탈출했는지
    if (!status || mode === 'card') return; const L = list().filter(m => m.status), all = [status, ...L.map(m => m.status)]; if (ask && now() > ask.until) { ask = null; hud(true); }
    if (all.every(s => s === 2) && mode !== 'end' && G.dieT > 2.6) { mode = 'end'; self.wiped = true; if (document.pointerLockElement) document.exitPointerLock(); show('away'); away(); } else if (self.wiped && status === 2 && !all.every(s => s === 2) && mode === 'end') { self.wiped = false; mode = 'play'; show(''); }
  }
  function away() {
    const L = list().filter(m => m.status), all = [status, ...L.map(m => m.status)], wipe = all.every(s => s === 2), won = all.every(s => s === 3); if (!wipe) self.wiped = false; $('awayT').textContent = wipe ? '모두 쓰러졌다' : won ? '모두 탈출했다' : '탈출했다'; $('away').className = wipe ? 'lost' : 'won';
    $('awayP').textContent = wipe ? (host() ? '가장 멀리 간 레벨에서 다시 시작할 수 있다.' : '방장이 다시 시작하기를 기다리는 중.') : won ? '초록색 문 너머로 계단이 이어지고, 바깥 공기가 들어온다.' : '아직 안에 남은 팀원에게 구출 신호를 보내면 함께 나올 수 있다. 번호 키를 눌러도 된다.';
    $('awayL').replaceChildren(...L.map(m => row(m, true))); const done = wipe || won; $('againB').hidden = !(host() && done); $('againB').textContent = wipe ? `레벨 ${levelNo(top())} 다시 도전` : '레벨 1부터 다시'; $('backB').hidden = !(host() && done); if (!done) $('awayN').textContent = $('awayN').textContent; const s = G.stats; $('awayS').textContent = `처치 ${s.kills}, 뚫은 벽 ${s.walls}, 시간 ${clock(G.t)}`;
  }
  const top = () => max(1, stage, ...list().map(m => m.st < 9 && m.status ? m.st : 0));

  /* ===== 대기실 화면 ===== */
  let page = 'gate';
  function view(p, why) { page = p; if (why !== undefined) $('gateN').textContent = why; paintLobby(); }
  let lsig = ''; function paintLobby() {
    if (!self.open) return; const ok = state === 'ok', s = JSON.stringify([page, state, making, waitMsg, code, self.me, self.nick, self.color, talk.mic, talk.ear, talk.err, talk.live, list().map(m => [m.sl, m.nm, m.cl, m.status, m.voice > now(), wired(m)]), self.g, fresh, host()]); if (s === lsig) return; lsig = s; $('gate').hidden = page !== 'gate'; $('roomV').hidden = page !== 'room'; const where0 = page === 'gate' ? $('gateMe') : $('roomMe'); if ($('who').parentNode !== where0) where0.append($('who'));
    $('makeB').disabled = $('joinB').disabled = !ok || making; $('gateX').textContent = making ? '취소' : '돌아가기'; $('gateS').classList.toggle('wait', making); $('gateS').textContent = state === 'wait' ? '연결을 확인하는 중이다.' : state === 'no' ? '이 화면에서는 함께하기를 쓸 수 없다. Claude에 로그인한 뒤 이 페이지에 초대받은 계정으로 열어야 한다. 혼자 하기는 그대로 할 수 있다.' : making ? waitMsg || '방에 연결하는 중이다.' : direct() ? '로그인 없이 코드만으로 들어올 수 있다. 아는 사람에게만 코드를 알려 주자.' : '함께할 사람은 이 페이지에 초대받은 계정으로 로그인해야 한다.'; swatches();
    if (page !== 'room') return; $('codeV').textContent = code; const L = list(), me = { sl: self.me, nm: self.nick, cl: self.color, me: true }, A = [...L, me].sort((a, b) => a.sl - b.sl), hs = host(); $('count').textContent = `${A.length}/${MP.max}명`;
    $('people').replaceChildren(...[1, 2, 3, 4, 5, 6].map(n => { const m = A.find(q => q.sl === n), li = el('li', m ? '' : 'empty'); li.append(el('span', 'no', n), el('span', 'nm', m ? m.nm : '빈자리')); if (m) { li.children[1].style.color = COLORS[m.cl][1]; const t = [m.me ? '나' : '', A[0] === m ? '방장' : '', !m.me && m.status ? '게임 중' : '', !m.me && wired(m) ? '중계로 연결' : '', !m.me && m.voice > now() ? '말하는 중' : ''].filter(Boolean).join(', '); if (t) li.append(el('span', 'wh', t)); } return li; }));
    $('hostV').hidden = !hs || fresh; $('guestV').hidden = hs || fresh; $('lateV').hidden = !fresh; for (const [i, on, t] of [['micL', talk.mic, '마이크'], ['earL', talk.ear, '헤드폰']]) { $(i).textContent = `${t} ${on ? '끄기' : '켜기'}`; $(i).className = on ? 'on' : ''; } $('voiceN').textContent = talk.err || (talk.mic ? (talk.live ? '목소리가 전해지고 있다.' : '마이크가 켜져 있다.') : direct() ? '마이크를 켜면 브라우저가 한 번 허용을 묻는다.' : '마이크는 처음 한 번 허용해야 한다. 허용하면 페이지가 새로 열리고 이 방으로 돌아온다.'); $('linkB').hidden = $('codeN').hidden = !direct(); if (!/복사했|안 됨/.test($('linkB').textContent)) linkName();
  }
  function swatches() { const B = $('swatch'); if (!B.children.length) B.append(...COLORS.map(([n, c], i) => { const b = el('button'); b.type = 'button'; b.style.background = c; b.setAttribute('aria-label', n); b.onclick = () => { self.color = i; picked = true; if (self.on) tick(true); lsig = ''; paintLobby(); hud(true); swatches(); }; return b; })); [...B.children].forEach((b, i) => b.setAttribute('aria-pressed', i === self.color)); $('nick').style.color = COLORS[self.color][1]; }
  async function go(make) {
    if (making) return; self.nick = cut20($('nick').value) || '탐사자' + (10 + Math.random() * 90 | 0); $('nick').value = self.nick; const want = $('codeI').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (!make && want.length !== 5) return view('gate', '방 코드 다섯 글자를 입력하자.'); sfx.init(); talk.prime(); making = true; halt = false; waitMsg = ''; view('gate', '');
    try { if (make) { let ok = false; for (let i = 0; i < 4 && !ok; i++) ok = await enterRoom(newCode(), 1, true); if (!ok) throw '방을 만들지 못했다. 다시 해 보자.'; } else await enterRoom(want); making = false; view('room'); putTicket(); } catch (e) { making = false; view('gate', typeof e === 'string' ? e : '방에 연결하지 못했다. 잠시 뒤 다시 해 보자.'); }
  }
  /* 페이지가 새로 열려도(마이크 허용, 새 버전) 방으로 돌아온다 */
  const ticket = () => self.on ? { code, sl: self.me, cl: self.color, at: Date.now(), alone: !list().length } : null;
  const putTicket = () => { try { sessionStorage.setItem('br-room', JSON.stringify(ticket())); } catch { } }, clearTicket = () => { try { sessionStorage.removeItem('br-room'); } catch { } };
  async function boot(t) {
    try { t = t || JSON.parse(sessionStorage.getItem('br-room')); } catch { } self.color = Math.random() * COLORS.length | 0; $('nick').value = self.nick; clearTicket(); if (!t || typeof t.code !== 'string' || !(Date.now() - t.at < 90000)) { const h = /^#([A-Za-z0-9]{5})$/.exec(location.hash); await connect(); if (h && direct()) { $('codeI').value = h[1].toUpperCase(); self.open = true; show('lobby'); view('gate', ''); $('gateN').textContent = ''; } return; }
    self.color = clamp(t.cl | 0, 0, COLORS.length - 1); picked = true; self.open = true; making = true; halt = false; waitMsg = ''; show('lobby'); view('gate', ''); await connect(); if (state !== 'ok') { making = false; return view('gate', ''); }
    try { let ok = true; if (t.alone) { for (let i = 0; i < 3; i++) { ok = await enterRoom(t.code, t.sl, true); if (ok || !direct()) break; await wait(1500); } if (!ok) await enterRoom(t.code, t.sl); } else await enterRoom(t.code, t.sl).catch(async () => { await enterRoom(t.code, t.sl, true); }); making = false; view('room'); putTicket(); } catch (e) { making = false; view('gate', typeof e === 'string' ? e : ''); }
  }
  function key(k, e) { // 함께할 때만 쓰는 키
    if (self.open) return false; if (k === 'KeyV' && !e.repeat) { talk.toggleMic(); return true; } if (k === 'KeyB' && !e.repeat) { talk.toggleEar(); return true; } const n = /^(?:Digit|Numpad)([1-6])$/.exec(k) || /^([1-6])$/.exec(k); if (n && !e.repeat && (mode === 'play' || mode === 'end')) { signal(+n[1]); return true; } if (k === 'KeyH' && ask) { accept(); return true; } return mode === 'end' || mode === 'card';
  }
  const linkName = () => { $('linkB').textContent = touch && navigator.share ? '초대 링크 보내기' : '초대 링크 복사'; };
  let lockS = null, lockT = -1e9; function stayAwake() { // 방장이 기다리는 사이 화면이 저절로 꺼지면 아무도 들어올 수 없다
    if (!self.on) { try { lockS?.release(); } catch { } lockS = null; return; } if (lockS || document.hidden || !navigator.wakeLock || now() - lockT < 4000) return; lockT = now(); navigator.wakeLock.request('screen').then(l => { lockS = l; l.addEventListener('release', () => { if (lockS === l) lockS = null; }); }).catch(() => { });
  }
  function wire() {
    $('withB').onclick = () => { sfx.init(); self.open = true; show('lobby'); view(self.on ? 'room' : 'gate', ''); }; $('gateX').onclick = () => { if (making) { halt = true; $('gateX').textContent = '취소하는 중'; return; } self.open = false; show('title'); }; $('makeB').onclick = () => go(true); $('joinB').onclick = () => go(false); $('codeI').onkeydown = e => { if (e.key === 'Enter') go(false); }; $('codeI').oninput = e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5); };
    $('nick').oninput = () => { const v = cut20($('nick').value); if (v) { self.nick = v; if (self.on) { store.set('nick', v); tick(true); lsig = ''; paintLobby(); hud(true); } } }; $('nick').onblur = () => { if (self.nick) $('nick').value = self.nick; };
    $('copyB').onclick = async () => { try { await navigator.clipboard.writeText(code); $('copyB').textContent = '복사했다'; } catch { $('copyB').textContent = '복사 안 됨'; } setTimeout(() => { $('copyB').textContent = '코드 복사'; }, 1600); }; $('linkB').onclick = async () => { const u = location.href.split('#')[0] + '#' + code; if (touch && navigator.share) { try { await navigator.share({ title: '나는 백룸에 빠졌다, 샷건과 함께', text: '방 코드 ' + code, url: u }); return; } catch (e) { if (e?.name === 'AbortError') return; } } try { await navigator.clipboard.writeText(u); $('linkB').textContent = '복사했다'; } catch { $('linkB').textContent = '복사 안 됨'; } setTimeout(linkName, 1600); }; linkName(); $('goB').onclick = () => { open(+$('fromS').value); lock(); }; $('lateB').onclick = () => { fresh = false; const L = list().filter(m => m.status === 1 || m.status === 4).map(m => m.st), st = L.length ? min(...L) : list()[0]?.st || self.g[2]; begin(clamp(st, 1, 8)); lock(); };
    for (const i of ['leaveB', 'leaveP', 'leaveA']) $(i).onclick = () => quit(); $('micL').onclick = $('micB').onclick = $('micP').onclick = () => talk.toggleMic(); $('earL').onclick = $('earB').onclick = $('earP').onclick = () => talk.toggleEar(); $('askB').onclick = accept; $('againB').onclick = () => { open($('away').className === 'lost' ? top() : 1); lock(); }; $('backB').onclick = () => open(0); $('whoB').onclick = () => { const p = $('pauseMe'); p.hidden = !p.hidden; if (!p.hidden) { p.append($('who')); swatches(); } };
    document.addEventListener('visibilitychange', () => { if (!self.on) return; if (document.hidden) { if (status === 1 && G) { flush(); handAll(); } hidden = true; } else { hidden = false; if (status === 1 && ready()) { for (const m of mates.values()) m.asked = 0; need = alive().length ? runKey : 0; needT = now(); } } tick(true); }); /* 자리를 비운 사이에 바뀐 맵은 돌아와서 다시 받는다 */ setInterval(() => { stayAwake(); if (self.on && (document.hidden || mode === 'title')) { tick(); paintLobby(); } if (self.on) putTicket(); }, 400);
  }
  return Object.assign(self, { voice(s) { if (direct()) api.talk(s); }, earTo(v) { if (direct()) api.hear(v); }, list, here, alive, lead, mine, hit, killed, popped, did, puppet, seed: seedOf, arrive, leave: leaveMap, escape, watch, frame, paint, marks: drawMarks, key, boot, wire, ticket, signal, accept, refresh() { sig = lsig = ''; hud(true); paintLobby(); $('micP').textContent = `마이크 ${talk.mic ? '끄기' : '켜기'}`; $('earP').textContent = `헤드폰 ${talk.ear ? '끄기' : '켜기'}`; }, putTicket, shot() { shots++; }, slow: () => self.on ? 1 + .8 * alive().filter(m => hypot(m.x - G.x, m.y - G.y) < 25).length : 1, nid: () => !self.on ? 0 : self.pop ? G.eid++ : self.me * 8192 + (dyn++ & 8191), tick, quit });
})();
