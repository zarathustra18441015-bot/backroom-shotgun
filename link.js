'use strict';
// 로그인 없이 함께하기: 방 안의 기기들을 WebRTC로 서로 직접 잇는다. (net.js가 쓰는 방 기능과 모양이 같다)
// 서로를 찾는 길은 두 가지다. PeerJS의 공개 중개 서버와, relay.js의 공개 중계소. 어느 한쪽만 살아 있어도 방에 들어간다.
// 들어온 사람과는 먼저 중계소로 소식을 주고받고, 뒤에서 직접 연결을 만들어 되는 대로 갈아탄다. 끝내 직접 이어지지 않으면 중계소로 계속한다.
// 방 코드로 된 주소를 가진 '안내인'이 새로 온 사람에게 명단을 준다. 안내인이 나가면 남은 사람이 이어받는다.
const link = (() => {
  const PRE = 'backroom-shotgun-1-', ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }], sdpSemantics: 'unified-plan' };
  const OPT = { debug: 0, config: ICE }, now = () => performance.now(), wait = ms => new Promise(r => setTimeout(r, ms)), rid = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => b.toString(36).padStart(2, '0')).join('');
  const say1 = (code, say) => Object.assign(new Error(say), { code, say }); let room = null; const listeners = [];
  const openPeer = id => new Promise((ok, no) => { // 중개 서버에 이름을 올린다
    let done = false; const p = id ? new Peer(id, OPT) : new Peer(OPT), end = (f, v) => { if (!done) { done = true; clearTimeout(t); f(v); } }, t = setTimeout(() => { p.destroy(); end(no, say1('server', '연결 서버가 답하지 않는다. 인터넷 연결을 확인하고 잠시 뒤 다시 해 보자.')); }, 12000);
    p.on('open', () => end(ok, p)); p.on('error', e => { if (done) return; p.destroy(); end(no, e.type === 'unavailable-id' ? say1('taken', '이미 쓰이는 코드다.') : e.type === 'browser-incompatible' ? say1('old', '이 브라우저는 함께하기를 지원하지 않는다.') : say1('server', '연결 서버에 닿지 못했다. 잠시 뒤 다시 해 보자.')); });
    p.on('disconnected', () => { if (!p.destroyed) setTimeout(() => { if (!p.destroyed && p.disconnected) try { p.reconnect(); } catch { } }, 1500); });
  });

  async function join(name, { make = false, onWait = () => { }, stop = () => false } = {}) {
    const rtc = typeof Peer !== 'undefined' && !!window.RTCPeerConnection; if (!rtc && !relay.ok) throw say1('old', '이 브라우저는 함께하기를 지원하지 않는다.'); room?.leave();
    const key = PRE + name, ME = key + '-' + rid(), t0 = Date.now(), nodes = new Map(), hs = []; let guide = null, me = null, W = null, pres = {}, seq = 0, left = false, stream = null, guiding = false, timer = 0, byeW = null, found, wireT = -1e9; const known = new Map(), gone = new Set(), errs = new Set(), foundP = new Promise(r => { found = r; }); // known: 끊겼어도 다시 이어 볼 사람들, gone: 스스로 나간 사람들. nodes: id → { c 직접 연결, cs 열린 연결들, have 이어진 사람들, at 소식, ad 직접 온 소식, w 중계소마다 온 때, p 상태, seq }
    const node = id => { let n = nodes.get(id); if (!n) nodes.set(id, n = { id, c: null, cs: new Set(), have: [], at: now(), ad: 0, born: now(), w: [], r: null, p: null, seq: -1, j: 1e15, call: null, el: null, tries: 0, via: false, dir: false }); return n; };
    const wrap = n => ({ peer: n.id, by: null, isMe: false, sameTab: false, kind: 'viewer', guest: false, presence: n.p, updatedAt: Date.now() }), self = () => ({ peer: ME, by: null, isMe: true, sameTab: true, kind: 'viewer', guest: false, presence: pres, updatedAt: Date.now() });
    const peers = () => [self(), ...[...nodes.values()].filter(n => n.p).map(wrap)], tell = c => { const o = { peers: peers(), joined: [], updated: [], left: [], ...c }; for (const h of [...hs]) h(o); };
    const live = n => !!n.c?.open, send = (n, m) => { try { if (live(n) && !((n.c.dataChannel?.bufferedAmount || 0) > 90000 && m.t === 'p')) n.c.send(m); } catch { } };
    const pick = n => { n.c = null; for (const c of n.cs) if (c.open) n.c = c; else n.cs.delete(c); }, shut = n => { for (const c of n.cs) try { c.close(); } catch { } n.cs.clear(); n.c = null; };
    const drop = (n, bye) => { if (!nodes.has(n.id)) return; nodes.delete(n.id); if (bye) { gone.add(n.id); known.delete(n.id); } else if (n.met) known.set(n.id, now() + 240000); shut(n); hang(n); if (n.p) tell({ left: [wrap(n)] }); };

    /* 이어 주기 */
    function attach(c) { // 양쪽에서 같은 일을 한다
      const id = c.peer; c.on('open', () => { if (left || gone.has(id)) return c.close(); const n = node(id); n.cs.add(c); pick(n); n.at = n.ad = now(); n.via = false; n.tries = 0; n.met = n.met || now(); send(n, { t: 'hi', j: t0 }); send(n, { t: 'p', n: seq, d: pres }); have(); if (stream) call(n); });
      c.on('data', m => { const n = nodes.get(id) || (gone.has(id) ? null : node(id)); if (n) { if (!n.cs.has(c) && c.open) { n.cs.add(c); pick(n); } got(n, m); } }); c.on('close', () => { const n = nodes.get(id); if (n) { n.cs.delete(c); pick(n); if (!n.c) n.lost = now(); } }); c.on('error', () => { });
    }
    function dial(id) { const n = node(id); if (live(n) || id === ME || gone.has(id) || !upMe() || now() - (n.dialT || -1e9) < min(n.tries > 7 ? 45000 : 16000, 3500 * 1.4 ** n.tries)) return; n.dialT = now(); n.tries++; const c = me.connect(id, { serialization: 'json', reliable: false }); if (c) attach(c); }
    function got(n, m) {
      if (left || !m || typeof m !== 'object') return; n.at = n.ad = now();
      if (m.t === 'p') take(n, m); else if (m.t === 'f' && typeof m.f === 'string' && m.f !== ME && m.f.startsWith(key) && !gone.has(m.f)) { const q = node(m.f); q.at = now(); if (!live(q)) q.via = true; take(q, m); } // 대신 전해 준 소식
      else if (m.t === 'hi') n.j = +m.j || 1e15; else if (m.t === 'have' && Array.isArray(m.l)) { n.have = m.l.filter(x => typeof x === 'string').slice(0, 12); n.dir = !!m.g; for (const id of n.have) if (id !== ME && id.startsWith(key) && !nodes.has(id) && !gone.has(id) && nodes.size < 12) { if (ME > id) dial(id); else node(id); } } else if (m.t === 'bye') drop(n, true);
    }
    function take(n, m, wired) { if (!m.d || typeof m.d !== 'object' || !(m.n > n.seq)) return; n.seq = m.n; const first = !n.p; n.p = m.d; if (m.d.sl) found(true); tell(first ? { joined: [wrap(n)] } : { updated: [wrap(n)] }); if (!m.f && !wired) for (const q of nodes.values()) if (q !== n && live(q) && mustPass(n, q)) send(q, { t: 'f', f: n.id, n: m.n, d: m.d }); }
    const mustPass = (from, to) => { if (to.have.includes(from.id)) return false; for (const r of nodes.values()) if (r !== from && r !== to && r.id < ME && live(r) && r.have.includes(from.id) && r.have.includes(to.id)) return false; return !!to.met; }; // 둘과 모두 이어진 사람 가운데 이름이 빠른 한 명만 전한다
    const have = () => { const l = [...nodes.values()].filter(live).map(n => n.id); for (const n of nodes.values()) send(n, { t: 'have', l, g: guiding ? 1 : 0 }); };

    /* 중계소: 직접 이어지지 않은 사람에게만 쓴다 */
    const fresh = n => live(n) && now() - n.ad < 1800, need = n => { if (fresh(n)) return false; for (const r of nodes.values()) if (r !== n && fresh(r) && r.have.includes(n.id)) return false; return true; }; // 둘 다와 이어진 사람이 있으면 그 사람이 전해 준다
    function wireOut() { if (!W || now() - wireT < 105) return; const by = new Map(); for (const n of nodes.values()) if (need(n)) { const i = W.best(n); if (i >= 0) by.set(i, [...(by.get(i) || []), n]); } if (!by.size) return; wireT = now(); for (const [i, L] of by) W.send(i, L.length > 1 ? null : L[0].id, { t: 'p', n: seq, d: pres }); }
    const ids = () => [ME, ...[...nodes.values()].filter(n => n.p && now() - n.at < 6000).map(n => n.id)], hello = i => W.send(i, null, { t: 'join', j: t0, r: W.rtts() }), pulse = () => W?.send(-1, null, { t: 'h', j: t0, g: guiding ? 1 : 0, r: W.rtts() });
    function heard(i, m) {
      if (left || !m || typeof m.f !== 'string' || m.f === ME || !m.f.startsWith(key + '-') || gone.has(m.f) || !nodes.has(m.f) && nodes.size > 11) return; const n = node(m.f); n.at = now(); n.w[i] = now(); if (Array.isArray(m.r)) n.r = m.r.map(v => +v || 0); if (m.j) n.j = +m.j || 1e15; if ('g' in m) n.dir = !!m.g;
      if (m.t === 'join') W.send(i, n.id, { t: 'here', ids: ids(), n: seq, d: pres, j: t0, g: guiding ? 1 : 0, r: W.rtts() }); else if (m.t === 'bye') return drop(n, true);
      if (m.t === 'here' && Array.isArray(m.ids)) for (const id of m.ids) if (typeof id === 'string' && id !== ME && id.startsWith(key + '-') && !nodes.has(id) && !gone.has(id) && nodes.size < 12) { node(id); if (ME > id) dial(id); }
      if (m.t === 'here' || m.t === 'p') take(n, m, true); if (!live(n) && (ME > n.id || now() - n.born > 5000)) dial(n.id);
    }

    /* 안내인: 방 코드로 찾아온 사람에게 명단을 준다 */
    function guideWith(g) { guide = g; guiding = true; g.on('connection', c => { if (typeof c.peer === 'string' && c.peer.startsWith(key + '-') && c.peer !== ME && !gone.has(c.peer)) { dial(c.peer); for (const n of nodes.values()) send(n, { t: 'have', l: [...[...nodes.values()].filter(live).map(n => n.id), c.peer], g: 1 }); } /* 물어 온 사람에게 이쪽에서도 바로 연결을 건다 */ c.on('open', () => { try { c.send({ t: 'list', ids: [ME, ...[...nodes.values()].filter(live).map(n => n.id)] }); } catch { } setTimeout(() => { try { c.close(); } catch { } }, 4000); }); }); g.on('error', e => { if (e.type === 'unavailable-id') g.destroy(); }); g.on('close', () => { if (guide === g) { guide = null; guiding = false; } }); }
    let trying = false; async function succeed() { if (guiding || trying || left) return; if (!rtc) return; for (const n of nodes.values()) if ((live(n) || now() - n.at < 6000) && (n.dir || n.j < t0 || n.j === t0 && n.id < ME)) return; trying = true; try { const g = await openPeer(key); if (left) g.destroy(); else { guideWith(g); have(); } } catch { } trying = false; }

    const upMe = () => !!me && me.open && !me.disconnected && !me.destroyed;
    function startMe() { // 중개 서버에 이름을 올린다. 실패해도 계속 다시 해 본다
      if (left || !rtc) return; const p = me = new Peer(ME, OPT); p.on('connection', c => { if (left || nodes.size > 11 && !nodes.has(c.peer)) return c.close(); attach(c); });
      p.on('call', c => { const n = node(c.peer); c.answer(); c.on('stream', s => { hang(n, true); n.call2 = c; const a = n.el = new Audio(); a.autoplay = true; a.playsInline = true; a.srcObject = s; a.muted = !api.ear; a.play().catch(() => { api.mute.add(a); }); }); c.on('close', () => { if (n.call2 === c) hang(n, true); }); });
      p.on('error', e => { for (const f of [...errs]) f(e); }); p.on('close', () => { if (me === p && !left) setTimeout(() => { if (me === p) startMe(); }, 2500); }); p.on('disconnected', () => { if (!p.destroyed) setTimeout(() => { if (!p.destroyed && p.disconnected && !left) try { p.reconnect(); } catch { } }, 1500); });
    }
    function call(n) { if (!live(n) || !stream || !upMe()) return; try { n.call?.close(); } catch { } const c = n.call = me.call(n.id, stream); c?.on('error', () => { }); }
    function hang(n, inOnly) { if (n.el) { try { n.el.pause(); n.el.srcObject = null; } catch { } api.mute.delete(n.el); n.el = null; } if (!inOnly) { try { n.call?.close(); } catch { } n.call = null; } }

    // 안내인에게 명단을 묻는다: 받으면 명단, 그런 방이 없으면 null, 대답이 없으면 undefined
    const ask = ms => new Promise(ok => { let c = null; const bad = e => { if (e.type === 'peer-unavailable' && String(e.message).trim().endsWith(key)) end(null); }, end = v => { clearTimeout(t); errs.delete(bad); ok(v); setTimeout(() => { try { c?.close(); } catch { } }, 300); }, t = setTimeout(() => end(undefined), ms); errs.add(bad); try { c = me.connect(key, { serialization: 'json', reliable: true }); c.on('data', m => { if (m?.t === 'list' && Array.isArray(m.ids)) end(m.ids.filter(x => typeof x === 'string' && x.startsWith(key + '-') && x !== ME).slice(0, 11)); }); } catch { end(undefined); } });
    startMe(); if (relay.ok) { W = relay.open(name, ME, { up: i => hello(i), got: heard }); W.seal({ t: 'bye' }).then(f => { byeW = f; }).catch(() => { }); }
    const abort = e => { left = true; W?.close(); setTimeout(() => { me?.destroy(); guide?.destroy(); }, 50); throw e; };
    if (make) { // 코드가 겹치지 않는지는 중개 서버가 알려 준다. 중개 서버가 답하지 않으면 중계소만으로 방을 연다
      const g = rtc ? openPeer(key) : Promise.reject(say1('server', '')), W2 = W ? W.ready : new Promise(() => { }); let bad = null; g.then(v => { if (left) v.destroy(); else guideWith(v); }, () => { }); await Promise.race([g.catch(e => { bad = e; if (e.code !== 'taken') return Promise.race([W2, wait(9000).then(() => { throw e; })]); throw e; }), wait(4000).then(() => W2)]).catch(e => abort(bad || e));
    } else { // 방 안의 누구에게서든 소식이 오면 들어간다
      const T0 = now(); let none = 0, mute = 0, seen0 = false, T1 = T0; for (; ;) {
        const asked = upMe() && !seen0, v = await Promise.race([foundP, asked ? ask(6000) : wait(700)]); if (stop()) abort(say1('stop', '')); if (v === true) break; const t = now() - T0; if (t > 120000) abort(say1('net', '방장 기기와 이어지지 않았다. 양쪽 모두 페이지를 새로고침한 뒤 다시 해 보자.'));
        if (Array.isArray(v)) { seen0 = true; T1 = now(); for (const id of v) dial(id); } else if (asked) { if (v === null || none) none++; else mute++; } if (seen0 && now() - T1 > 9000) seen0 = false;
        if (W?.any && now() - T1 > 2600) { T1 = now(); hello(-1); } const quiet = W?.any ? W.age > 4500 : upMe() ? none > 2 : t > 12000; // 두 길 모두에서 그런 방이 없다고 할 때만 없는 방으로 본다
        if (t > 5500 && quiet && (!mute || mute < 2 && none > 3) && !seen0 && [...nodes.values()].every(n => !n.at || now() - n.at > 5000) && (none > 1 || !upMe())) abort(!rtc || upMe() || W?.any ? say1('none', '그 코드의 방을 찾지 못했다. 코드가 맞다면 방장이 게임 화면을 열고 있는지 확인하자.') : say1('server', '연결 서버에 닿지 못했다. 인터넷 연결을 확인하고 잠시 뒤 다시 해 보자.'));
        if (seen0 || nodes.size) onWait('link'); else if (mute > 1 || mute && W?.any) onWait('sleep'); if (v === null) await wait(1200);
      }
    }
    let step = 0, beat = now(), lone = 0; const revive = p => { if (!p || p.destroyed) return; try { if (p.disconnected) p.reconnect(); else { p.disconnect(); setTimeout(() => { if (!p.destroyed && p.disconnected) try { p.reconnect(); } catch { } }, 250); } } catch { } };
    function wake() { if (left) return; for (const n of nodes.values()) { n.at = now(); n.dialT = -1e9; n.tries = 0; } for (const id of known.keys()) known.set(id, now() + 240000); revive(me); revive(guide); W?.wake(); beat = now(); setTimeout(have, 900); } // 잠들었다 깨어나면 연결을 새로 확인한다
    let hidT = 0; const seen = () => { if (document.hidden) hidT = now(); else if (hidT && now() - hidT > 5000) wake(); }; document.addEventListener('visibilitychange', seen);
    timer = setInterval(async () => { // 1초마다: 명단을 나누고, 끊긴 곳을 다시 잇고, 사라진 사람을 지운다
      if (left) return; const gap = now() - beat; beat = now(); if (gap > 5000) wake(); step++; have(); if (step % 4 === 0 && nodes.size) pulse(); if (step % 5 === 0) echo();
      for (const n of [...nodes.values()]) { if (live(n) && now() - n.ad > 5000) { shut(n); n.dialT = -1e9; } if (now() - n.at > (n.p ? 15000 : 20000)) { drop(n); continue; } if (!live(n) && (ME > n.id || now() - max(n.born, n.lost || 0) > 6000 || n.tries)) dial(n.id); }
      for (const [id, t] of known) { if (now() > t || gone.has(id)) known.delete(id); else if (!nodes.has(id)) { dial(id); const n = nodes.get(id); if (n) n.met = 1; } } if (step % 3 === 0) succeed();
      if (![...nodes.values()].some(n => live(n) || n.p && now() - n.at < 8000) && !guiding && !trying) { if (++lone % 6 === 0 && upMe()) { const v = await ask(5000); if (v && !left) for (const id of v) dial(id); } } else lone = 0; // 혼자 남았는데 안내인도 아니면 방을 다시 찾아간다
    }, 1000);
    /* 중개 서버와의 줄이 소리 없이 끊겼는지 스스로에게 쪽지를 보내 확인한다 */
    const miss = new Map(); function echo() { if (!upMe()) return; for (const p of [me, guide]) { if (!p || p.destroyed || p.disconnected || !p.open) continue; const s = p.socket; if (!s) continue; if (p.eared !== s) { p.eared = s; s.on('message', m => { if (m?.type === 'CANDIDATE' && m.payload?.echo) miss.set(p, 0); }); } const k = miss.get(p) || 0; if (k >= 2) { miss.set(p, 0); revive(p); continue; } miss.set(p, k + 1); try { me.socket.send({ type: 'CANDIDATE', dst: p.id, payload: { echo: 1 } }); } catch { } } }
    const bye = () => r.leave(); addEventListener('pagehide', bye);
    const r = {
      name, presence: async patch => { for (const k in patch) if (patch[k] == null) delete pres[k]; else pres[k] = patch[k]; seq++; const m = { t: 'p', n: seq, d: pres }; for (const n of nodes.values()) send(n, m); wireOut(); }, peers, onPeers: h => { hs.push(h); setTimeout(() => h({ peers: peers(), joined: peers(), updated: [], left: [] }), 0); return () => { const i = hs.indexOf(h); if (i >= 0) hs.splice(i, 1); }; }, connected: () => true, onConnection: () => () => { },
      leave: async () => { if (left) return; for (const n of nodes.values()) send(n, { t: 'bye' }); try { byeW?.(); } catch { } left = true; clearInterval(timer); removeEventListener('pagehide', bye); document.removeEventListener('visibilitychange', seen); if (room === r) room = null; for (const n of nodes.values()) hang(n); setTimeout(() => { me?.destroy(); guide?.destroy(); W?.close(); }, 250); },
      talk(s) { stream = s; for (const n of nodes.values()) { if (s) call(n); else { try { n.call?.close(); } catch { } n.call = null; } } }, ear(v) { for (const n of nodes.values()) if (n.el) n.el.muted = !v; }, get relayed() { return [...nodes.values()].some(n => n.p && !live(n)); }, hears: id => !!nodes.get(id)?.el, info: () => [...nodes.values()].map(n => ({ id: n.id.slice(-4), live: live(n), via: n.via, wire: need(n), have: n.have.length, dir: n.dir, el: !!n.el, tries: n.tries })), get guiding() { return guiding; }, via: id => { const n = nodes.get(id); return !!n && n.p && !live(n); }, get hubs() { return W ? W.hubs.map(h => [h.on ? 1 : 0, round(h.rtt)]) : []; }, get me() { return me; }, get guide() { return guide; }, cut(id) { const n = [...nodes.values()].find(n => n.id.endsWith(id)); if (n) { n.tries = 40; n.dialT = now(); shut(n); } }, kill() { for (const n of nodes.values()) shut(n); try { me?.socket?._socket?.close(); guide?.socket?._socket?.close(); } catch { } }
    }; room = r; return r;
  }
  const api = { direct: true, tick: 50, ear: true, mute: new Set(), join, connected: () => true, onConnection: () => () => { }, talk: s => room?.talk(s), hear(v) { api.ear = v; room?.ear(v); }, get relayed() { return !!room?.relayed; }, hears: id => !!room?.hears(id), get room() { return room; }, via: id => !!room?.via(id) };
  addEventListener('pointerdown', () => { for (const a of api.mute) a.play().then(() => api.mute.delete(a)).catch(() => { }); }, true); return api; // 자동 재생이 막힌 소리는 화면을 누를 때 켠다
})();
