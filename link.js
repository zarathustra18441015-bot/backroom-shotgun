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

  async function join(name, { make = false } = {}) {
    if (typeof Peer === 'undefined' || !window.RTCPeerConnection) throw say1('old', '이 브라우저는 함께하기를 지원하지 않는다.'); room?.leave();
    let guide = null, list = []; const key = PRE + name; if (make) guide = await openPeer(key); // 방을 만든 사람이 첫 안내인
    let me; try { me = await openPeer(key + '-' + rid()); } catch (e) { guide?.destroy(); throw e; }
    const ME = me.id, t0 = Date.now(), nodes = new Map(), hs = []; let pres = {}, seq = 0, left = false, stream = null, guiding = false, timer = 0; // nodes: id → { c 직접 연결, have 이어진 사람들, at 소식, p 상태, seq }
    const node = id => { let n = nodes.get(id); if (!n) nodes.set(id, n = { id, c: null, have: [], at: now(), p: null, seq: -1, j: 1e15, call: null, el: null, tries: 0, via: false, dir: false }); return n; };
    const wrap = n => ({ peer: n.id, by: null, isMe: false, sameTab: false, kind: 'viewer', guest: false, presence: n.p, updatedAt: Date.now() }), self = () => ({ peer: ME, by: null, isMe: true, sameTab: true, kind: 'viewer', guest: false, presence: pres, updatedAt: Date.now() });
    const peers = () => [self(), ...[...nodes.values()].filter(n => n.p).map(wrap)], tell = c => { const o = { peers: peers(), joined: [], updated: [], left: [], ...c }; for (const h of [...hs]) h(o); };
    const live = n => !!n.c?.open, send = (n, m) => { try { if (live(n) && !((n.c.dataChannel?.bufferedAmount || 0) > 90000 && m.t === 'p')) n.c.send(m); } catch { } };
    const drop = n => { if (!nodes.has(n.id)) return; nodes.delete(n.id); try { n.c?.close(); } catch { } hang(n); if (n.p) tell({ left: [wrap(n)] }); };

    /* 이어 주기 */
    function attach(c) { // 양쪽에서 같은 일을 한다
      const n = node(c.peer); c.on('open', () => { if (left) return c.close(); if (n.c && n.c !== c && n.c.open) { if (c.peer < ME) { const o = n.c; n.c = c; setTimeout(() => { try { o.close(); } catch { } }, 400); } } else n.c = c; n.at = now(); n.via = false; send(n, { t: 'hi', j: t0 }); send(n, { t: 'p', n: seq, d: pres }); have(); if (stream) call(n); });
      c.on('data', m => got(n, m)); c.on('close', () => { if (n.c === c) { n.c = null; n.lost = now(); } }); c.on('error', () => { });
    }
    function dial(id) { const n = node(id); if (live(n) || n.dialT > now() - 9000 || id === ME) return; n.dialT = now(); n.tries++; attach(me.connect(id, { serialization: 'json', reliable: false })); }
    function got(n, m) {
      if (left || !m || typeof m !== 'object') return; n.at = now();
      if (m.t === 'p') take(n, m); else if (m.t === 'f' && typeof m.f === 'string' && m.f !== ME && m.f.startsWith(key)) { const q = node(m.f); q.at = now(); if (!live(q)) q.via = true; take(q, m); } // 대신 전해 준 소식
      else if (m.t === 'hi') n.j = +m.j || 1e15; else if (m.t === 'have' && Array.isArray(m.l)) { n.have = m.l.filter(x => typeof x === 'string').slice(0, 12); n.dir = !!m.g; for (const id of n.have) if (id !== ME && id.startsWith(key) && !nodes.has(id) && nodes.size < 12) { if (ME > id) dial(id); else node(id); } } else if (m.t === 'bye') drop(n);
    }
    function take(n, m) { if (!m.d || typeof m.d !== 'object' || !(m.n > n.seq)) return; n.seq = m.n; const first = !n.p; n.p = m.d; tell(first ? { joined: [wrap(n)] } : { updated: [wrap(n)] }); if (!m.f) for (const q of nodes.values()) if (q !== n && live(q) && mustPass(n, q)) send(q, { t: 'f', f: n.id, n: m.n, d: m.d }); }
    const mustPass = (from, to) => { if (to.have.includes(from.id)) return false; for (const r of nodes.values()) if (r !== from && r !== to && r.id < ME && live(r) && r.have.includes(from.id) && r.have.includes(to.id)) return false; return !!to.met; }; // 둘과 모두 이어진 사람 가운데 이름이 빠른 한 명만 전한다
    const have = () => { const l = [...nodes.values()].filter(live).map(n => n.id); for (const n of nodes.values()) send(n, { t: 'have', l, g: guiding ? 1 : 0 }); };

    /* 안내인: 방 코드로 찾아온 사람에게 명단을 준다 */
    function guideWith(g) { guide = g; guiding = true; g.on('connection', c => { c.on('open', () => { try { c.send({ t: 'list', ids: [ME, ...[...nodes.values()].filter(live).map(n => n.id)] }); } catch { } setTimeout(() => { try { c.close(); } catch { } }, 4000); }); }); g.on('close', () => { if (guide === g) { guide = null; guiding = false; } }); }
    let trying = false; async function succeed() { if (guiding || trying || left) return; for (const n of nodes.values()) if (live(n) && (n.dir || n.j < t0 || n.j === t0 && n.id < ME)) return; trying = true; try { const g = await openPeer(key); if (left) g.destroy(); else { guideWith(g); have(); } } catch { } trying = false; }

    me.on('connection', c => { if (left || nodes.size > 11) return c.close(); attach(c); });
    me.on('call', c => { const n = node(c.peer); c.answer(); c.on('stream', s => { hang(n, true); n.call2 = c; const a = n.el = new Audio(); a.autoplay = true; a.playsInline = true; a.srcObject = s; a.muted = !api.ear; a.play().catch(() => { api.mute.add(a); }); }); c.on('close', () => { if (n.call2 === c) hang(n, true); }); });
    function call(n) { if (!live(n) || !stream) return; try { n.call?.close(); } catch { } const c = n.call = me.call(n.id, stream); c?.on('error', () => { }); }
    function hang(n, inOnly) { if (n.el) { try { n.el.pause(); n.el.srcObject = null; } catch { } api.mute.delete(n.el); n.el = null; } if (!inOnly) { try { n.call?.close(); } catch { } n.call = null; } }

    if (guide) guideWith(guide); else { // 안내인에게 명단을 받아 모두와 잇는다
      list = await new Promise((ok, no) => { let c; const t = setTimeout(() => no(say1('net', '방은 있지만 기기를 이을 수 없었다. 다른 와이파이나 데이터로 바꿔 다시 해 보자.')), 14000), bad = e => { if (e.type === 'peer-unavailable') { clearTimeout(t); no(say1('none', '그 코드의 방을 찾지 못했다. 코드를 다시 확인하자.')); } }; me.on('error', bad); c = me.connect(key, { serialization: 'json', reliable: true }); c.on('data', m => { if (m?.t === 'list' && Array.isArray(m.ids)) { clearTimeout(t); ok(m.ids.filter(x => typeof x === 'string' && x.startsWith(key)).slice(0, 11)); setTimeout(() => { try { c.close(); } catch { } }, 200); } }); }).catch(e => { left = true; me.destroy(); throw e; });
      for (const id of list) dial(id);
    }
    me.on('error', () => { }); let step = 0;
    timer = setInterval(() => { // 1초마다: 명단을 나누고, 끊긴 곳을 다시 잇고, 사라진 사람을 지운다
      if (left) return; step++; have(); for (const n of [...nodes.values()]) { if (live(n)) n.met = n.met || now(); if (now() - n.at > (n.p ? 9000 : 16000)) drop(n); else if (!live(n) && (ME > n.id || n.tries) && n.tries < 6) dial(n.id); } if (step % 3 === 0) succeed();
    }, 1000);
    const bye = () => r.leave(); addEventListener('pagehide', bye);
    const r = {
      name, presence: async patch => { for (const k in patch) if (patch[k] == null) delete pres[k]; else pres[k] = patch[k]; seq++; const m = { t: 'p', n: seq, d: pres }; for (const n of nodes.values()) send(n, m); }, peers, onPeers: h => { hs.push(h); setTimeout(() => h({ peers: peers(), joined: peers(), updated: [], left: [] }), 0); return () => { const i = hs.indexOf(h); if (i >= 0) hs.splice(i, 1); }; }, connected: () => true, onConnection: () => () => { },
      leave: async () => { if (left) return; for (const n of nodes.values()) send(n, { t: 'bye' }); left = true; clearInterval(timer); removeEventListener('pagehide', bye); if (room === r) room = null; for (const n of nodes.values()) hang(n); setTimeout(() => { me.destroy(); guide?.destroy(); }, 150); },
      talk(s) { stream = s; for (const n of nodes.values()) { if (s) call(n); else { try { n.call?.close(); } catch { } n.call = null; } } }, ear(v) { for (const n of nodes.values()) if (n.el) n.el.muted = !v; }, get relayed() { return [...nodes.values()].some(n => n.p && !live(n)); }, hears: id => !!nodes.get(id)?.el, info: () => [...nodes.values()].map(n => ({ id: n.id.slice(-4), live: live(n), via: n.via, have: n.have.length, dir: n.dir, el: !!n.el, tries: n.tries })), get guiding() { return guiding; }, cut(id) { const n = [...nodes.values()].find(n => n.id.endsWith(id)); if (n) { n.tries = 99; n.c?.close(); } }
    }; room = r; return r;
  }
  const api = { direct: true, tick: 50, ear: true, mute: new Set(), join, connected: () => true, onConnection: () => () => { }, talk: s => room?.talk(s), hear(v) { api.ear = v; room?.ear(v); }, get relayed() { return !!room?.relayed; }, hears: id => !!room?.hears(id), get room() { return room; } };
  addEventListener('pointerdown', () => { for (const a of api.mute) a.play().then(() => api.mute.delete(a)).catch(() => { }); }, true); return api; // 자동 재생이 막힌 소리는 화면을 누를 때 켠다
})();
