'use strict';
// 음성채팅. 기기끼리 직접 이어져 있으면(link.js) 고음질 통화로 보내고, 그럴 수 없으면 8kHz 4비트(IMA ADPCM)로 줄여 게임 상태와 함께 보낸다.
const talk = (() => {
  const RATE = 8000, FR = 640, KEEP = 3, GATE = .011; // 한 조각은 0.08초. 빠진 조각을 메우도록 최근 세 조각을 함께 보낸다
  const STEP_T = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767], IDX = [-1, -1, -1, -1, 2, 4, 6, 8];
  let ac = null, stream = null, nodes = [], buf = [], ring = [], seq = 0, hang = 0, last = 0, busy = false, P = 0, I = 0;
  const self = { mic: false, ear: true, err: '', get live() { return self.mic && performance.now() - last < 300; } };
  const prime = () => { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch { } }; for (const k of ['pointerdown', 'keydown']) addEventListener(k, () => { if (ac || net.on || net.open) prime(); }, true);
  function encode(s) {
    const out = new Uint8Array(3 + FR / 2); out[0] = P & 255; out[1] = P >> 8 & 255; out[2] = I;
    for (let i = 0; i < FR; i++) { const x = max(-32768, min(32767, s[i] * 32767 | 0)), st = STEP_T[I]; let d = x - P, c = 0; if (d < 0) { c = 8; d = -d; } let q = st >> 3; if (d >= st) { c |= 4; d -= st; q += st; } if (d >= st >> 1) { c |= 2; d -= st >> 1; q += st >> 1; } if (d >= st >> 2) { c |= 1; q += st >> 2; } P = max(-32768, min(32767, c & 8 ? P - q : P + q)); I = max(0, min(88, I + IDX[c & 7])); out[3 + (i >> 1)] |= i & 1 ? c << 4 : c; }
    let b = ''; for (const v of out) b += String.fromCharCode(v); return btoa(b);
  }
  function decode(t) {
    let b; try { b = atob(t); } catch { return null; } if (b.length !== 3 + FR / 2) return null; let p = b.charCodeAt(0) | b.charCodeAt(1) << 8, i = min(88, b.charCodeAt(2)); if (p > 32767) p -= 65536; const o = new Float32Array(FR);
    for (let k = 0; k < FR; k++) { const v = b.charCodeAt(3 + (k >> 1)), c = k & 1 ? v >> 4 : v & 15, st = STEP_T[i]; let q = st >> 3; if (c & 4) q += st; if (c & 2) q += st >> 1; if (c & 1) q += st >> 2; p = max(-32768, min(32767, c & 8 ? p - q : p + q)); i = max(0, min(88, i + IDX[c & 7])); o[k] = p / 32768; } return o;
  }
  function feed(x, rate) { // 마이크 소리를 8kHz로 줄여 조각낸다
    const k = rate / RATE; let pos = feed.p || 0; while (pos + k <= x.length) { let s = 0, n = 0; for (let i = pos | 0; i < pos + k && i < x.length; i++) { s += x[i]; n++; } buf.push(s / max(1, n)); pos += k; } feed.p = max(0, pos - x.length);
    while (buf.length >= FR) { const f = buf.splice(0, FR); let e = 0; for (const v of f) e += v * v; if (sqrt(e / FR) > GATE) hang = 5; if (hang > 0) { hang--; ring.push(encode(f)); seq++; if (ring.length > KEEP) ring.shift(); last = performance.now(); } else { ring.length = 0; P = I = 0; } }
  }
  function halt() { net.voice(null); for (const n of nodes) try { n.disconnect(); } catch { } nodes = []; stream?.getTracks().forEach(t => t.stop()); stream = null; ring = []; buf = []; hang = 0; self.mic = false; }
  async function toggleMic() {
    if (busy) return; if (self.mic) { halt(); return net.refresh(); } busy = true; self.err = ''; prime(); net.putTicket(); // 처음 허용하면 페이지가 새로 열린다
    try {
      if (!navigator.mediaDevices?.getUserMedia || !ac) throw { name: 'NotFoundError' }; stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      const s = ac.createMediaStreamSource(stream), h = ac.createBiquadFilter(), l = ac.createBiquadFilter(), p = ac.createScriptProcessor(2048, 1, 1), z = ac.createGain(); h.type = 'highpass'; h.frequency.value = 110; l.type = 'lowpass'; l.frequency.value = 3500; z.gain.value = 0; p.onaudioprocess = e => { if (self.mic) feed(e.inputBuffer.getChannelData(0), ac.sampleRate); }; s.connect(h); h.connect(l); l.connect(p); p.connect(z); z.connect(ac.destination); nodes = [s, h, l, p, z]; stream.getAudioTracks()[0].onended = () => { halt(); net.refresh(); }; self.mic = true; net.voice(stream);
    } catch (e) { halt(); self.err = e?.name === 'NotFoundError' ? '연결된 마이크를 찾지 못했다.' : '마이크를 쓸 수 없다. 허용하지 않았거나, 마이크를 지원하지 않는 앱이다. 듣기는 그대로 된다.'; if (!net.open) say(self.err, 4); }
    busy = false; net.refresh();
  }
  function toggleEar() { prime(); self.ear = !self.ear; net.earTo(self.ear); net.refresh(); }
  function hear(m, a, calling) { // [첫 조각 번호, 조각, 조각, 조각]
    const s0 = a[0], n = a.length - 1; if (typeof s0 !== 'number' || n < 1 || n > KEEP) return; if (m.ap == null || s0 + n - 1 < m.ap - 50) m.ap = s0 + n - 2;
    for (let i = 0; i < n; i++) { if (s0 + i <= m.ap) continue; m.ap = s0 + i; m.voice = performance.now() + 420; if (calling || !self.ear || !ac || typeof a[i + 1] !== 'string') continue; const d = decode(a[i + 1]); if (d) play(m, d); }
  }
  function play(m, d) {
    if (ac.state !== 'running') return; const t = ac.currentTime; if (!m.out) { const f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'lowpass'; f.frequency.value = 3700; g.gain.value = 1.5; f.connect(g); g.connect(ac.destination); m.out = f; } if (!(m.pt > t)) m.pt = t + .13; if (m.pt - t > .7) return;
    const b = ac.createBuffer(1, FR * 3, RATE * 3), o = b.getChannelData(0); let p = m.tail || 0; for (let i = 0; i < FR; i++) { const v = d[i]; o[i * 3] = p + (v - p) / 3; o[i * 3 + 1] = p + (v - p) * 2 / 3; o[i * 3 + 2] = v; p = v; } m.tail = p; const s = ac.createBufferSource(); s.buffer = b; s.connect(m.out); s.start(m.pt); m.pt += FR / RATE; self.played = (self.played || 0) + 1;
  }
  return Object.assign(self, { prime, toggleMic, toggleEar, hear, encode, decode, feed, packet: () => self.mic && ring.length && performance.now() - last < 260 ? [seq - ring.length, ...ring] : null, stop: halt, gone(m) { try { m.out?.disconnect(); } catch { } } });
})();
