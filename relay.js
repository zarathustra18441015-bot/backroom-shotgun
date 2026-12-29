'use strict';
// 예비 통로: 기기끼리 직접 이어지기 전이나 이어질 수 없을 때, 누구나 쓰는 공개 MQTT 중계소를 거쳐 소식을 전한다.
// 지나가는 내용은 방 코드로 만든 열쇠(AES-GCM)로 잠근다. 중계소 한 곳이 막혀도 다른 곳으로 이어진다.
const relay = (() => {
  const HUBS = [['wss://public.cloud.shiftr.io', 'public', 'public'], ['wss://broker.emqx.io:8084/mqtt'], ['wss://broker.hivemq.com:8884/mqtt']];
  const now = () => performance.now(), enc = new TextEncoder(), dec = new TextDecoder(), ok = !!(window.WebSocket && window.crypto?.subtle);
  const str = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
  const packet = (type, head, body) => { let n = head.length + (body?.length || 0); const L = []; do { let d = n & 127; n >>= 7; if (n) d |= 128; L.push(d); } while (n); const o = new Uint8Array(1 + L.length + head.length + (body?.length || 0)); o[0] = type; o.set(L, 1); o.set(head, 1 + L.length); if (body) o.set(body, 1 + L.length + head.length); return o; };

  function open(name, me, { up = () => { }, got = () => { } } = {}) {
    let shut = false, topic = '', keyP = null, timer = 0, resolve; const ready = new Promise(r => { resolve = r; }), short = id => id.slice(id.lastIndexOf('-') + 1);
    const hubs = HUBS.map(([url, user, pass], i) => ({ i, url, user, pass, ws: null, on: false, rtt: 300, at: 0, pingT: 0, fails: 0, since: 0 }));
    const prep = (async () => { // 방 코드에서 주제 이름과 열쇠를 만든다
      const k = await crypto.subtle.importKey('raw', enc.encode(name), 'PBKDF2', false, ['deriveBits']), b = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('backroom-shotgun-1'), iterations: 120000 }, k, 384));
      topic = 'bkr1/' + Array.from(b.slice(0, 16), v => v.toString(16).padStart(2, '0')).join(''); keyP = await crypto.subtle.importKey('raw', b.slice(16), 'AES-GCM', false, ['encrypt', 'decrypt']);
    })();
    const lockUp = async m => { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, keyP, enc.encode(JSON.stringify(m)))), o = new Uint8Array(12 + c.length); o.set(iv); o.set(c, 12); return o; };
    const put = (h, b) => { try { if (h.ws?.readyState === 1) h.ws.send(b); } catch { } };
    function dial(h) {
      if (shut || h.ws) return; let ws; try { ws = new WebSocket(h.url, 'mqtt'); } catch { h.fails++; return; } h.ws = ws; h.on = false; h.at = now(); h.pingT = 0; ws.binaryType = 'arraybuffer'; let buf = new Uint8Array(0);
      const end = () => { if (h.ws !== ws) return; h.ws = null; h.fails = h.on ? 0 : h.fails + 1; h.on = false; h.next = now() + min(30000, 1200 * 2 ** min(5, h.fails)); }; h.end = () => { try { ws.close(); } catch { } end(); }; ws.onclose = ws.onerror = end;
      ws.onopen = () => { ws.send(packet(0x10, [0, 4, 77, 81, 84, 84, 4, 2 | (h.user ? 0xc0 : 0), 0, 60, ...str('bkr' + short(me) + h.i + (Math.random() * 1e6 | 0)), ...(h.user ? [...str(h.user), ...str(h.pass)] : [])])); };
      ws.onmessage = e => {
        h.at = now(); const add = new Uint8Array(e.data), b = new Uint8Array(buf.length + add.length); b.set(buf); b.set(add, buf.length); let p = 0;
        for (; ;) { if (b.length - p < 2) break; let n = 0, k = 1, m = 1; for (; ;) { if (p + k >= b.length) { k = 0; break; } const d = b[p + k++]; n += (d & 127) * m; m *= 128; if (!(d & 128)) break; } if (!k || b.length - p < k + n) break; one(b[p] >> 4, b.subarray(p + k, p + k + n)); p += k + n; } buf = b.slice(p);
      };
      const one = (t, d) => {
        if (t === 2) { if (d[1]) return h.end(); ws.send(packet(0x82, [0, 1, ...str(topic + '/a'), 0, ...str(topic + '/' + short(me)), 0])); }
        else if (t === 9) { h.on = true; h.fails = 0; h.since = now(); h.pingT = now(); put(h, packet(0xc0, [])); resolve(true); up(h.i); }
        else if (t === 13) { if (h.pingT) { h.rtt = h.rtt === 300 ? now() - h.pingT : h.rtt * .6 + (now() - h.pingT) * .4; h.pingT = 0; } }
        else if (t === 3) { const n = d[0] << 8 | d[1], c = d.slice(2 + n); if (c.length < 29 || c.length > 20000) return; crypto.subtle.decrypt({ name: 'AES-GCM', iv: c.slice(0, 12) }, keyP, c.slice(12)).then(v => { if (!shut) got(h.i, JSON.parse(dec.decode(v))); }).catch(() => { }); }
      };
    }
    prep.then(() => { if (shut) return; hubs.forEach(dial); timer = setInterval(() => { for (const h of hubs) { if (h.ws) { if (!h.on && now() - h.at > 9000 || h.on && now() - h.at > 24000) h.end(); else if (h.on && !h.pingT && now() - h.at > 0 && (h.n = (h.n || 0) + 1) % 8 === 0) { h.pingT = now(); put(h, packet(0xc0, [])); } } else if (now() > (h.next || 0)) dial(h); } }, 1000); }).catch(() => { });
    return {
      ready, hubs, get any() { return hubs.some(h => h.on); }, get age() { const s = hubs.filter(h => h.on).map(h => now() - h.since); return s.length ? max(...s) : 0; }, rtts: () => hubs.map(h => h.on ? round(h.rtt) : 0),
      best(n) { let b = -1, s = 1e9; for (const h of hubs) if (h.on && now() - (n.w?.[h.i] || -1e9) < 14000) { const v = h.rtt + (n.r?.[h.i] || 400); if (v < s) { s = v; b = h.i; } } return b; }, // 둘 다 가까운 중계소
      async send(i, to, m) { if (shut || !keyP) return; const L = i < 0 ? hubs.filter(h => h.on) : hubs[i]?.on ? [hubs[i]] : []; if (!L.length) return; m.f = me; const b = await lockUp(m); for (const h of L) if (!((h.ws?.bufferedAmount || 0) > 60000)) put(h, packet(0x30, str(topic + '/' + (to ? short(to) : 'a')), b)); },
      async seal(m) { await prep; m.f = me; const b = await lockUp(m), t = str(topic + '/a'); return () => { for (const h of hubs) if (h.on) put(h, packet(0x30, t, b)); }; }, // 떠날 때 바로 보낼 수 있게 미리 잠가 둔다
      wake() { for (const h of hubs) { if (h.ws && now() - h.at > 11000) h.end(); if (!h.ws) { h.next = 0; h.fails = 0; dial(h); } } },
      close() { shut = true; clearInterval(timer); for (const h of hubs) { try { h.ws?.close(); } catch { } h.ws = null; h.on = false; } }
    };
  }
  return { ok, open };
})();
