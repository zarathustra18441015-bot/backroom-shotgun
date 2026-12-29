'use strict';
// 로그인 없이 함께하기: 방 안의 기기들을 WebRTC로 서로 직접 잇는다. (net.js가 쓰는 방 기능과 모양이 같다)
// 서로를 처음 찾을 때만 PeerJS의 공개 중개 서버를 쓰고, 그 뒤의 게임 신호와 목소리는 기기끼리 오간다.
// 방 코드로 된 주소를 가진 '안내인'이 새로 온 사람에게 명단을 준다. 안내인이 나가면 남은 사람이 이어받는다.
// 어떤 둘이 직접 이어지지 않으면 둘 다와 이어진 사람이 대신 전해 준다.
const link = (() => {
  const PRE = 'backroom-shotgun-1-', ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }, { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' }], sdpSemantics: 'unified-plan' };
  const OPT = { debug: 0, config: ICE }, now = () => performance.now(), wait = ms => new Promise(r => setTimeout(r, ms)), rid = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => b.toString(36).padStart(2, '0')).join('');
  const say1 = (code, say) => Object.assign(new Error(say), { code, say }); let room = null; const listeners = [];
  const openPeer = id => new Promise((ok, no) => { // 중개 서버에 이름을 올린다
    let done = false; const p = id ? new Peer(id, OPT) : new Peer(OPT), end = (f, v) => { if (!done) { done = true; clearTimeout(t); f(v); } }, t = setTimeout(() => { p.destroy(); end(no, say1('server', '연결 서버가 답하지 않는다. 인터넷 연결을 확인하고 잠시 뒤 다시 해 보자.')); }, 12000);
    p.on('open', () => end(ok, p)); p.on('error', e => { if (done) return; p.destroy(); end(no, e.type === 'unavailable-id' ? say1('taken', '이미 쓰이는 코드다.') : e.type === 'browser-incompatible' ? say1('old', '이 브라우저는 함께하기를 지원하지 않는다.') : say1('server', '연결 서버에 닿지 못했다. 잠시 뒤 다시 해 보자.')); });
    p.on('disconnected', () => { if (!p.destroyed) setTimeout(() => { if (!p.destroyed && p.disconnected) try { p.reconnect(); } catch { } }, 1500); });
  });

  async function join(name, { make = false, onWait = () => { }, stop = () => false } = {}) {
    if (typeof Peer === 'undefined' || !window.RTCPeerConnection) throw say1('old', '이 브라우저는 함께하기를 지원하지 않는다.'); room?.leave();
    let guide = null, list = []; const key = PRE + name; if (make) guide = await openPeer(key); // 방을 만든 사람이 첫 안내인
    let me; try { me = await openPeer(key + '-' + rid()); } catch (e) { guide?.destroy(); throw e; }
    const ME = me.id, t0 = Date.now(), nodes = new Map(), hs = []; let pres = {}, seq = 0, left = false, stream = null, guiding = false, timer = 0; const known = new Map(), gone = new Set(); // known: 끊겼어도 다시 이어 볼 사람들, gone: 스스로 나간 사람들. nodes: id → { c 직접 연결, cs 열린 연결들, have 이어진 사람들, at 소식, p 상태, seq }
    const node = id => { let n = nodes.get(id); if (!n) nodes.set(id, n = { id, c: null, cs: new Set(), have: [], at: now(), p: null, seq: -1, j: 1e15, call: null, el: null, tries: 0, via: false, dir: false }); return n; };
    const wrap = n => ({ peer: n.id, by: null, isMe: false, sameTab: false, kind: 'viewer', guest: false, presence: n.p, updatedAt: Date.now() }), self = () => ({ peer: ME, by: null, isMe: true, sameTab: true, kind: 'viewer', guest: false, presence: pres, updatedAt: Date.now() });
    const peers = () => [self(), ...[...nodes.values()].filter(n => n.p).map(wrap)], tell = c => { const o = { peers: peers(), joined: [], updated: [], left: [], ...c }; for (const h of [...hs]) h(o); };
    const live = n => !!n.c?.open, send = (n, m) => { try { if (live(n) && !((n.c.dataChannel?.bufferedAmount || 0) > 90000 && m.t === 'p')) n.c.send(m); } catch { } };
    const pick = n => { n.c = null; for (const c of n.cs) if (c.open) n.c = c; else n.cs.delete(c); }, shut = n => { for (const c of n.cs) try { c.close(); } catch { } n.cs.clear(); n.c = null; };
    const drop = (n, bye) => { if (!nodes.has(n.id)) return; nodes.delete(n.id); if (bye) { gone.add(n.id); known.delete(n.id); } else if (n.met) known.set(n.id, now() + 240000); shut(n); hang(n); if (n.p) tell({ left: [wrap(n)] }); };

    /* 이어 주기 */
    function attach(c) { // 양쪽에서 같은 일을 한다
      const id = c.peer; c.on('open', () => { if (left || gone.has(id)) return c.close(); const n = node(id); n.cs.add(c); pick(n); n.at = now(); n.via = false; n.tries = 0; n.met = n.met || now(); send(n, { t: 'hi', j: t0 }); send(n, { t: 'p', n: seq, d: pres }); have(); if (stream) call(n); });
      c.on('data', m => { const n = nodes.get(id) || (gone.has(id) ? null : node(id)); if (n) { if (!n.cs.has(c) && c.open) { n.cs.add(c); pick(n); } got(n, m); } }); c.on('close', () => { const n = nodes.get(id); if (n) { n.cs.delete(c); pick(n); if (!n.c) n.lost = now(); } }); c.on('error', () => { });
    }
    function dial(id) { const n = node(id); if (live(n) || id === ME || gone.has(id) || me.disconnected || now() - (n.dialT || -1e9) < min(16000, 3500 * 1.4 ** n.tries)) return; n.dialT = now(); n.tries++; const c = me.connect(id, { serialization: 'json', reliable: false }); if (c) attach(c); }
    function got(n, m) {
      if (left || !m || typeof m !== 'object') return; n.at = now();
      if (m.t === 'p') take(n, m); else if (m.t === 'f' && typeof m.f === 'string' && m.f !== ME && m.f.startsWith(key) && !gone.has(m.f)) { const q = node(m.f); q.at = now(); if (!live(q)) q.via = true; take(q, m); } // 대신 전해 준 소식
      else if (m.t === 'hi') n.j = +m.j || 1e15; else if (m.t === 'have' && Array.isArray(m.l)) { n.have = m.l.filter(x => typeof x === 'string').slice(0, 12); n.dir = !!m.g; for (const id of n.have) if (id !== ME && id.startsWith(key) && !nodes.has(id) && !gone.has(id) && nodes.size < 12) { if (ME > id) dial(id); else node(id); } } else if (m.t === 'bye') drop(n, true);
    }
    function take(n, m) { if (!m.d || typeof m.d !== 'object' || !(m.n > n.seq)) return; n.seq = m.n; const first = !n.p; n.p = m.d; tell(first ? { joined: [wrap(n)] } : { updated: [wrap(n)] }); if (!m.f) for (const q of nodes.values()) if (q !== n && live(q) && mustPass(n, q)) send(q, { t: 'f', f: n.id, n: m.n, d: m.d }); }
    const mustPass = (from, to) => { if (to.have.includes(from.id)) return false; for (const r of nodes.values()) if (r !== from && r !== to && r.id < ME && live(r) && r.have.includes(from.id) && r.have.includes(to.id)) return false; return !!to.met; }; // 둘과 모두 이어진 사람 가운데 이름이 빠른 한 명만 전한다
    const have = () => { const l = [...nodes.values()].filter(live).map(n => n.id); for (const n of nodes.values()) send(n, { t: 'have', l, g: guiding ? 1 : 0 }); };

    /* 안내인: 방 코드로 찾아온 사람에게 명단을 준다 */
    function guideWith(g) { guide = g; guiding = true; g.on('connection', c => { c.on('open', () => { try { c.send({ t: 'list', ids: [ME, ...[...nodes.values()].filter(live).map(n => n.id)] }); } catch { } setTimeout(() => { try { c.close(); } catch { } }, 4000); }); }); g.on('error', e => { if (e.type === 'unavailable-id') g.destroy(); }); g.on('close', () => { if (guide === g) { guide = null; guiding = false; } }); }
    let trying = false; async function succeed() { if (guiding || trying || left) return; for (const n of nodes.values()) if (live(n) && (n.dir || n.j < t0 || n.j === t0 && n.id < ME)) return; trying = true; try { const g = await openPeer(key); if (left) g.destroy(); else { guideWith(g); have(); } } catch { } trying = false; }

    me.on('connection', c => { if (left || nodes.size > 11) return c.close(); attach(c); });
    me.on('call', c => { const n = node(c.peer); c.answer(); c.on('stream', s => { hang(n, true); n.call2 = c; const a = n.el = new Audio(); a.autoplay = true; a.playsInline = true; a.srcObject = s; a.muted = !api.ear; a.play().catch(() => { api.mute.add(a); }); }); c.on('close', () => { if (n.call2 === c) hang(n, true); }); });
    function call(n) { if (!live(n) || !stream) return; try { n.call?.close(); } catch { } const c = n.call = me.call(n.id, stream); c?.on('error', () => { }); }
    function hang(n, inOnly) { if (n.el) { try { n.el.pause(); n.el.srcObject = null; } catch { } api.mute.delete(n.el); n.el = null; } if (!inOnly) { try { n.call?.close(); } catch { } n.call = null; } }

    // 안내인에게 명단을 묻는다: 받으면 명단, 그런 방이 없으면 null, 대답이 없으면 undefined
    const ask = ms => new Promise(ok => { let c = null; const bad = e => { if (e.type === 'peer-unavailable' && String(e.message).trim().endsWith(key)) end(null); }, end = v => { clearTimeout(t); me.off('error', bad); ok(v); setTimeout(() => { try { c?.close(); } catch { } }, 300); }, t = setTimeout(() => end(undefined), ms); me.on('error', bad); try { c = me.connect(key, { serialization: 'json', reliable: true }); c.on('data', m => { if (m?.t === 'list' && Array.isArray(m.ids)) end(m.ids.filter(x => typeof x === 'string' && x.startsWith(key + '-') && x !== ME).slice(0, 11)); }); } catch { end(undefined); } });
    me.on('error', () => { }); if (guide) guideWith(guide); else { // 방장 기기가 잠들어 있으면(다른 앱에 가 있으면) 돌아올 때까지 기다린다
      const T0 = now(); let none = 0, slept = false; for (; ;) {
        const v = me.disconnected ? undefined : await ask(slept ? 6000 : none ? 4000 : 7000); if (stop()) { left = true; me.destroy(); throw say1('stop', ''); } if (v) { list = v; break; }
        if (!slept && (v === null || none) && ++none >= 2) { // 중개 서버는 같은 물음에 두 번째부터 늦게 답하기도 한다
          left = true; me.destroy(); throw say1('none', '그 코드의 방을 찾지 못했다. 코드가 맞다면 방장이 게임 화면을 열고 있는지 확인하자.'); } if (v === undefined && !none) slept = true; if (slept) onWait(); if (now() - T0 > 120000) { left = true; me.destroy(); throw say1('net', '방장 기기와 이어지지 않았다. 방장이 게임 화면을 열고 있는데도 그렇다면, 한쪽이 다른 와이파이나 데이터로 바꿔 보자.'); } await wait(v === null ? 1500 : 400);
      }
      for (const id of list) dial(id);
    }
    let step = 0, beat = now(), lone = 0; const revive = p => { if (!p || p.destroyed) return; try { if (p.disconnected) p.reconnect(); else { p.disconnect(); setTimeout(() => { if (!p.destroyed && p.disconnected) try { p.reconnect(); } catch { } }, 250); } } catch { } };
    function wake() { if (left) return; for (const n of nodes.values()) { n.at = now(); n.dialT = -1e9; n.tries = 0; } for (const id of known.keys()) known.set(id, now() + 240000); revive(me); revive(guide); beat = now(); setTimeout(have, 900); } // 잠들었다 깨어나면 연결을 새로 확인한다
    let hidT = 0; const seen = () => { if (document.hidden) hidT = now(); else if (hidT && now() - hidT > 5000) wake(); }; document.addEventListener('visibilitychange', seen);
    timer = setInterval(async () => { // 1초마다: 명단을 나누고, 끊긴 곳을 다시 잇고, 사라진 사람을 지운다
      if (left) return; const gap = now() - beat; beat = now(); if (gap > 5000) wake(); step++; have();
      for (const n of [...nodes.values()]) { if (live(n) && now() - n.at > 5000) { shut(n); n.dialT = -1e9; } if (now() - n.at > (n.p ? 15000 : 20000)) { drop(n); continue; } if (!live(n) && (ME > n.id || n.met && now() - (n.lost || 0) > 6000 || n.tries)) dial(n.id); }
      for (const [id, t] of known) { if (now() > t || gone.has(id)) known.delete(id); else if (!nodes.has(id)) { dial(id); const n = nodes.get(id); if (n) n.met = 1; } } if (step % 3 === 0) succeed();
      if (![...nodes.values()].some(live) && !guiding && !trying) { if (++lone % 6 === 0 && !me.disconnected) { const v = await ask(5000); if (v && !left) for (const id of v) dial(id); } } else lone = 0; // 혼자 남았는데 안내인도 아니면 방을 다시 찾아간다
    }, 1000);
    const bye = () => r.leave(); addEventListener('pagehide', bye);
    const r = {
      name, presence: async patch => { for (const k in patch) if (patch[k] == null) delete pres[k]; else pres[k] = patch[k]; seq++; const m = { t: 'p', n: seq, d: pres }; for (const n of nodes.values()) send(n, m); }, peers, onPeers: h => { hs.push(h); setTimeout(() => h({ peers: peers(), joined: peers(), updated: [], left: [] }), 0); return () => { const i = hs.indexOf(h); if (i >= 0) hs.splice(i, 1); }; }, connected: () => true, onConnection: () => () => { },
      leave: async () => { if (left) return; for (const n of nodes.values()) send(n, { t: 'bye' }); left = true; clearInterval(timer); removeEventListener('pagehide', bye); document.removeEventListener('visibilitychange', seen); if (room === r) room = null; for (const n of nodes.values()) hang(n); setTimeout(() => { me.destroy(); guide?.destroy(); }, 150); },
      talk(s) { stream = s; for (const n of nodes.values()) { if (s) call(n); else { try { n.call?.close(); } catch { } n.call = null; } } }, ear(v) { for (const n of nodes.values()) if (n.el) n.el.muted = !v; }, get relayed() { return [...nodes.values()].some(n => n.p && !live(n)); }, hears: id => !!nodes.get(id)?.el, info: () => [...nodes.values()].map(n => ({ id: n.id.slice(-4), live: live(n), via: n.via, have: n.have.length, dir: n.dir, el: !!n.el, tries: n.tries })), get guiding() { return guiding; }, cut(id) { const n = [...nodes.values()].find(n => n.id.endsWith(id)); if (n) { n.tries = 40; n.dialT = now(); shut(n); } }, kill() { for (const n of nodes.values()) shut(n); try { me.socket?._socket?.close(); guide?.socket?._socket?.close(); } catch { } }
    }; room = r; return r;
  }
  const api = { direct: true, tick: 50, ear: true, mute: new Set(), join, connected: () => true, onConnection: () => () => { }, talk: s => room?.talk(s), hear(v) { api.ear = v; room?.ear(v); }, get relayed() { return !!room?.relayed; }, hears: id => !!room?.hears(id), get room() { return room; } };
  addEventListener('pointerdown', () => { for (const a of api.mute) a.play().then(() => api.mute.delete(a)).catch(() => { }); }, true); return api; // 자동 재생이 막힌 소리는 화면을 누를 때 켠다
})();
