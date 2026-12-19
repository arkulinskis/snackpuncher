/* sp-phone.js: the phone as a punch sensor (2026-12-18).
   Hold your phone while you box in front of the TV (or computer); its motion sensors feel each punch and send it
   straight to the TV over WebRTC (a direct data channel, no server in between). The server only passes the two
   connection notes once, under a 6-character pairing code (server_code/Phone.py).

   TV side:    SP.PhoneLink(onState) -> {open(): Promise<code>, punches(), hit(), close(), connected, count}
   Phone side: UI.page('remote') -> #remote or #remote/CODE: type the code, allow motion, box.

   Punches carry only timing and strength, not which hand or which way, so the battle counts a phone punch on the snack
   due nearest in time. Body moves (duck, lean, block) stay on the keys, the touch pad or the camera. */
(function () {
  'use strict';
  var SP = window.SP, esc = UI.esc;
  var ICE = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
  var GATHER_MS = 2500;   // wait this long at most for the connection candidates before sending the note

  /* All candidates in one note (no trickle), so the server passes exactly two messages. */
  function gathered(pc) {
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise(function (res) {
      var t = setTimeout(res, GATHER_MS);
      pc.addEventListener('icegatheringstatechange', function () { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } });
    });
  }
  function api(fn) {   // quiet: no busy spinner (the TV asks every 1.5 s while it waits for the phone)
    var args = [].slice.call(arguments, 1);
    return UI.apiQuiet.apply(UI, [fn].concat(args)).then(function (r) {
      if (!r || r.ok === false) throw new Error((r && r.error) || 'The pairing server didn\'t answer.');
      return r;
    });
  }
  SP.phoneSupported = function () { return !!window.RTCPeerConnection; };

  /* ---------------------------------------------------------------- the TV end */
  SP.PhoneLink = function (onState) {
    var pc = null, ch = null, pollT = 0, queue = [], closed = false;
    var link = { connected: false, count: 0, code: null };
    function state(s, msg) { link.state = s; if (onState) onState(s, msg); }
    function poll(code, until) {
      if (closed) return;
      if (Date.now() > until) return state('error', 'The code ran out before a phone joined. Try again.');
      pollT = setTimeout(function () {
        api('phone_link_poll', code).then(function (r) {
          if (closed) return;
          if (!r.answer) return poll(code, until);
          state('joining', 'Your phone answered. Connecting…');
          return pc.setRemoteDescription({ type: 'answer', sdp: r.answer });
        }).catch(function (e) { if (!closed) state('error', e.message); });
      }, 1500);
    }
    link.open = function () {
      if (!SP.phoneSupported()) return Promise.reject(new Error('This browser can\'t talk to a phone directly.'));
      pc = new RTCPeerConnection({ iceServers: ICE });
      ch = pc.createDataChannel('punch', { ordered: false, maxRetransmits: 0 });
      ch.onopen = function () { link.connected = true; state('connected', 'Phone connected'); };
      ch.onclose = function () { if (!closed) { link.connected = false; state('lost', 'The phone disconnected.'); } };
      ch.onmessage = function (e) {
        var m; try { m = JSON.parse(e.data); } catch (err) { return; }
        if (m && m.t === 'p') { queue.push({ power: Math.max(0, Math.min(1, +m.power || 0.5)), at: performance.now() }); link.count++; }
      };
      pc.onconnectionstatechange = function () {
        if (pc && (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') && !closed) {
          link.connected = false;
          state('lost', pc.connectionState === 'failed' ? 'Couldn\'t reach the phone. Are both on the same Wi-Fi?' : 'The phone disconnected.');
        }
      };
      state('making', 'Making a pairing code…');
      return pc.createOffer().then(function (o) { return pc.setLocalDescription(o); })
        .then(function () { return gathered(pc); })
        .then(function () { return api('phone_link_open', pc.localDescription.sdp); })
        .then(function (r) {
          link.code = r.code;
          state('waiting', 'Waiting for your phone…');
          poll(r.code, Date.now() + r.seconds * 1000);
          return r.code;
        });
    };
    link.punches = function () { var q = queue; queue = []; return q; };
    link.hit = function (power) { if (ch && ch.readyState === 'open') { try { ch.send(JSON.stringify({ t: 'hit', power: power })); } catch (e) {} } };
    link.close = function () {
      closed = true; clearTimeout(pollT); link.connected = false;
      try { if (ch) ch.close(); } catch (e) {}
      try { if (pc) pc.close(); } catch (e) {}
      pc = ch = null;
    };
    return link;
  };

  /* ---------------------------------------------------------------- the phone end
     A punch = a sharp jolt of the phone: the acceleration (gravity removed) jumps past PEAK, and the reading is sent
     at its strongest moment. A short cooldown stops one punch counting twice (the stop at the end is a jolt too). */
  var PEAK = 15, REARM = 6, COOL_MS = 230;
  SP.MotionPunch = function (onPunch) {
    var grav = null, armed = true, peak = 0, last = 0;
    function mag(e) {
      var a = e.acceleration;
      if (a && a.x != null) return Math.hypot(a.x, a.y, a.z);
      var g = e.accelerationIncludingGravity;   // some phones only give this: take the gravity out with a slow average
      if (!g || g.x == null) return 0;
      if (!grav) grav = { x: g.x, y: g.y, z: g.z };
      grav.x += (g.x - grav.x) * 0.08; grav.y += (g.y - grav.y) * 0.08; grav.z += (g.z - grav.z) * 0.08;
      return Math.hypot(g.x - grav.x, g.y - grav.y, g.z - grav.z);
    }
    function onMotion(e) {
      var m = mag(e), now = performance.now();
      if (!armed) { if (m < REARM) armed = true; return; }
      if (m >= PEAK && now - last > COOL_MS) { peak = Math.max(peak, m); return; }
      if (peak) {
        var p = peak; peak = 0; armed = false; last = now;
        onPunch(Math.min(1, (p - PEAK) / 25 + 0.35));
      }
    }
    return {
      start: function () { window.addEventListener('devicemotion', onMotion); },
      stop: function () { window.removeEventListener('devicemotion', onMotion); },
      feed: onMotion   // tests
    };
  };
  function askMotion() {   // iPhone asks for permission (must come from a tap); others just allow it
    var D = window.DeviceMotionEvent;
    if (!D) return Promise.reject(new Error('This device has no motion sensors the browser can read.'));
    if (typeof D.requestPermission === 'function') {
      return D.requestPermission().then(function (s) { if (s !== 'granted') throw new Error('Motion access was refused. Allow it in Settings > Safari > Motion & Orientation Access, then try again.'); });
    }
    return Promise.resolve();
  }

  UI.page('remote', { title: function () { return 'Phone sensor'; }, chrome: false }, function (view, ctx) {
    var pc = null, ch = null, motion = null, wake = null, alive = true, sent = 0, hits = 0;
    var preset = String(ctx.args[0] || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    view.innerHTML = '<div class="ph" data-phone>' +
      '<div class="ph-card" data-pair><h1>📱 Phone punch sensor</h1>' +
      '<p class="muted">Hold your phone firmly in your punching hand and box in front of the TV. The TV shows a 6-letter code: type it here.</p>' +
      '<label class="ui-field"><span>Pairing code</span><input data-code inputmode="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="6" value="' + esc(preset) + '" aria-describedby="ph-why"></label>' +
      '<button type="button" class="ui-btn primary lg" data-connect>Connect</button>' +
      '<p class="ph-why" id="ph-why" data-why role="status" aria-live="polite"></p>' +
      '<p class="pl-note">🛡️ Use a wrist strap or a firm grip, and keep clear of the TV and anyone nearby. Nothing you do here is uploaded: punches go straight to your TV.</p></div>' +
      '<div class="ph-live" data-live hidden><div class="ph-big" data-big aria-live="polite">🥊</div>' +
      '<p class="ph-count"><b data-sent>0</b> punches sent · <b data-hits>0</b> hits</p>' +
      '<p class="muted" data-livewhy>Connected. Start the battle on the TV and punch!</p>' +
      '<button type="button" class="ui-btn ghost" data-test-punch>Test: send a punch</button>' +
      '<button type="button" class="ui-btn ghost" data-disconnect>Disconnect</button></div></div>';
    var $ = function (s) { return view.querySelector(s); };
    function why(t, bad) { var el = $('[data-why]'); el.textContent = t || ''; el.classList.toggle('bad', !!bad); }
    function live(on) { $('[data-pair]').hidden = on; $('[data-live]').hidden = !on; }
    function send(power) {
      if (!ch || ch.readyState !== 'open') return;
      try { ch.send(JSON.stringify({ t: 'p', power: power })); } catch (e) { return; }
      sent++; $('[data-sent]').textContent = String(sent);
      var b = $('[data-big]'); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
    }
    function stopAll() {
      if (motion) { motion.stop(); motion = null; }
      try { if (wake) wake.release(); } catch (e) {}
      wake = null;
      try { if (ch) ch.close(); } catch (e) {}
      try { if (pc) pc.close(); } catch (e) {}
      pc = ch = null;
    }
    function connect() {
      var code = $('[data-code]').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (code.length !== 6) { why('The code has 6 letters and numbers.', true); $('[data-code]').focus(); return; }
      if (!SP.phoneSupported()) { why('This browser can\'t connect to the TV directly. Try Chrome or Safari.', true); return; }
      var btn = $('[data-connect]'); btn.disabled = true;
      why('Asking for the motion sensors…');
      askMotion().then(function () {
        why('Finding your TV…');
        return api('phone_link_offer', code);
      }).then(function (r) {
        stopAll();
        pc = new RTCPeerConnection({ iceServers: ICE });
        pc.ondatachannel = function (e) {
          ch = e.channel;
          ch.onopen = function () {
            if (!alive) return;
            live(true);
            motion = SP.MotionPunch(send); motion.start();
            if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (w) { wake = w; }, function () {});
          };
          ch.onmessage = function (m) {
            var d; try { d = JSON.parse(m.data); } catch (err) { return; }
            if (d && d.t === 'hit') { hits++; $('[data-hits]').textContent = String(hits); if (navigator.vibrate) navigator.vibrate(25 + Math.round((d.power || 0.5) * 30)); }
          };
          ch.onclose = function () { if (alive) { live(false); why('Disconnected from the TV. Ask it for a new code to pair again.', true); btn.disabled = false; } };
        };
        pc.onconnectionstatechange = function () {
          if (alive && pc && pc.connectionState === 'failed') { live(false); why('Couldn\'t reach the TV. Make sure the phone and TV are on the same Wi-Fi, then ask for a new code.', true); btn.disabled = false; }
        };
        return pc.setRemoteDescription({ type: 'offer', sdp: r.offer })
          .then(function () { return pc.createAnswer(); })
          .then(function (a) { return pc.setLocalDescription(a); })
          .then(function () { return gathered(pc); })
          .then(function () { why('Connecting…'); return api('phone_link_answer', code, pc.localDescription.sdp); });
      }).catch(function (e) {
        btn.disabled = false;
        why(e.message || 'Couldn\'t connect.', true);
      });
    }
    function onClick(e) {
      var t = e.target.closest('[data-connect],[data-disconnect],[data-test-punch]');
      if (!t) return;
      if (t.hasAttribute('data-connect')) connect();
      else if (t.hasAttribute('data-test-punch')) send(0.6);
      else { stopAll(); live(false); why('Disconnected.'); $('[data-connect]').disabled = false; }
    }
    function onKey(e) { if (e.key === 'Enter' && e.target.matches('[data-code]')) connect(); }
    view.addEventListener('click', onClick);
    view.addEventListener('keydown', onKey);
    window.SP_PHONE = { send: send, connected: function () { return !!(ch && ch.readyState === 'open'); }, sent: function () { return sent; } };
    return {
      ready: Promise.resolve(),
      destroy: function () { alive = false; stopAll(); view.removeEventListener('click', onClick); view.removeEventListener('keydown', onKey); }
    };
  });
})();
