/* sp-fight.js: what happens in a battle around the punches (the boss round, 2027-01-02). Loaded after sp-boss.js, before sp-play.js.

   SP.Fight(api) -> F, one per battle screen. sp-play.js keeps the judging (when does a punch count); F does the rest:
     rounds         three of them, with a bell and a word from the corner (chart.acts)
     the boss       enters as a giant, throws his three-part attack (SP.SIGNATURE), then stands open in front of you. Dodge all three and every
                    punch on him counts double; if you didn't, he guards (single). After one guarded opening he is out of breath and opens by himself.
                    At zero: a finisher (punch as fast as you can), then he falls. The fourth territory of a land has a champion who does this once
     motion         snacks run down the path each in its own way and jump at you; what you hit flies off
     the land       its colour and its crowd come back while you are winning
     orders         the three chef's orders of the territory, counted live. SP.orderValue is goals.measure() on the server
   api: what the battle screen shares (see the call in sp-play.js). Everything is placed in F.root, which stands where the player stands. */
(function () {
  'use strict';
  var SP = window.SP, esc = UI.esc;
  var FAR = -15.5, MID = -7.2, NEAR = -1.5, WINDOW = { flat: 0.12, cam: 0.16, xr: 0.09 };
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function ease(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }

  /* How far a battle got with an order: the same rule as goals.measure() in server_code/goals.py. */
  SP.orderValue = function (o, st) {
    var f = st.facts;
    if (o.k === 'combo') return st.max_combo;
    if (o.k === 'flurry') return st.flurry;
    if (o.k === 'clean') return f.clean[o.what] || 0;
    if (o.k === 'kinds') return f.kinds[o.what] || 0;
    if (o.k === 'dodge') return f.body > 0 && !f.body_miss ? 1 : 0;
    return f[o.k] || 0;
  };
  SP.newFacts = function () { return { perfect: 0, gold: 0, vigor: 0, guard: 0, finish: 0, body: 0, body_miss: 0, clean: {}, kinds: {} }; };
  /* The orders as a list (the menu before a battle, the results, the journey). done: indexes already filled; st: a battle, to show how far it got. */
  SP.ordersHtml = function (orders, done, st) {
    return '<ul class="sf-orders">' + orders.map(function (o, i) {
      var ok = (done || []).indexOf(i) >= 0, v = st ? Math.min(o.n, SP.orderValue(o, st)) : 0;
      return '<li class="' + (ok ? 'done' : '') + '"><i aria-hidden="true">' + (ok ? '✓' : '') + '</i><span>' + esc(o.text) + '</span>' + (ok ? '<b class="sr-only">Done</b>' : st && o.n > 1 && o.n < 101 ? '<b>' + v + '/' + o.n + '</b>' : '') + '</li>';
    }).join('') + '</ul>';
  };

  SP.Fight = function (X) {
    var T = X.T, kit = X.kit, scene = X.scene, F = { boss: null }, sc = SP.Sculpt(T), root = new T.Group(), V = new T.Vector3(), V2 = new T.Vector3();
    var crew = null, scenery = null, B = null, acts = [], ai = 0, flying = [], rig = null, champ = false, sig = null, hz = {}, life = 0.3, exp = 1, finishing = null, koAt = 0, beatNow = 0, said = {}, sigFails = 0, openHits = 0, openAll = 0, intro = 0;
    var vo = { land: null, crew: null }, voWant = '', ringGeo = null, ringMat = null, sayT = 0;
    scene.add(root);
    function C() { return X.content(); }
    function says() { return rig && champ ? C().champion : (C().boss_says || {})[X.land().key] || {}; }

    /* ---------------- voices: one file per boss and one for the corner (tools/voice_boss.py); the words are on the screen either way */
    function loadVoice(key) {
      if (!SP.VO || !SP.VO[key] || !X.audio.decode || X.test()) return Promise.resolve(null);
      return fetch('_/theme/sp-vo-' + key + '.mp3?v=' + SP.VO.v).then(function (r) { if (!r.ok) throw new Error('voice file ' + key + ': ' + r.status); return r.arrayBuffer(); }).then(function (b) { return X.audio.decode(b); })
        .then(function (buf) { return { key: key, buf: buf }; }, function (e) { console.error('A voice could not be loaded, the words stay on screen:', e); return null; });
    }
    function voice(part, id) { var v = vo[part], at = v && SP.VO[v.key][id]; return at ? X.audio.voice(v.buf, at[0], at[1], part === 'crew' ? 1 : 1.15) : 0; }
    F.say = function (who, text, secs, id, part) {
      var s = (id && voice(part || 'land', id)) || secs || 2.2, el = X.$('[data-say]');
      el.innerHTML = '<b>' + esc(who) + '</b>' + esc(text); el.classList.add('on'); clearTimeout(sayT); sayT = setTimeout(function () { el.classList.remove('on'); }, (s + 0.5) * 1000);
      if (X.mode() !== 'flat') X.vrTip(who + '\n' + text, (s + 0.5) * 1000);
      return s;
    };
    function bossSay(id, secs) { var t = says()[id]; if (!t || !rig) return; rig.say(F.say(champ ? C().snacks[rig.key].name + ', the champion' : X.land().boss.name, t, secs, champ ? 'champ_' + id : id, champ ? 'crew' : 'land')); }
    function crewSay(id, always) {
      var c = C().crew && C().crew[id]; if (!c || !crew || (said[id] && !always)) return; said[id] = 1;
      var s = F.say(c[0] === 'pickles' ? 'Pickles' : 'Sir Broccolot', c[1], 2.4, id, 'crew'); crew.talk(c[0], s);
    }

    /* ---------------- the land around the fight */
    F.land = function (world, land, tier) {
      if (scenery) { scene.remove(scenery.group); scenery.dispose(); }
      scenery = SP.Scenery(T, kit, land, tier); scene.add(scenery.group); hz = {};
      sc.grain.value = tier === 'high' ? 70 : 0; sc.grain2.value = tier === 'high' ? 9 : 0; exp = world.look.exp * 0.88; F.fill(X.won() ? 1 : 0.12, true);
      if (!crew) { crew = SP.CornerCrew(T, kit); root.add(crew.group); }
    };
    F.xr = function (on, ar) { if (!scenery) return; scenery.xr(on); scenery.ar(ar); var w = X.world(); if (w.refl && w.refl.cobble) w.refl.cobble.value = on ? 0 : 1; if (on) { sc.grain.value = 0; sc.grain2.value = 0; } };
    F.fill = function (f, now) { life = f; if (scenery) scenery.fill(f, now); if (now) F._l = f; };
    F.look = function (dt) {   // colour strength: pale under the grease, full when the land is yours
      F._l += (life - F._l) * Math.min(1, dt * 1.5); X.renderer.toneMappingExposure = SP.exposure(exp, 0.98 + 0.36 * F._l);
      sc.time.value += dt; if (scenery) { scenery.beat(beatNow); scenery.update(dt); } if (crew) crew.update(dt, beatNow);
    };

    /* ---------------- a battle begins */
    F.start = function (b) {
      F.stop(); B = b; acts = B.chart.acts || []; ai = 0; said = {}; sigFails = 0; intro = 0; finishing = null; koAt = 0; sig = null; B.facts = SP.newFacts(); B.round = 1; B.openHit = 0;
      F.fill(0, true); var info = X.info(), c = X.cal(); root.position.set(c.x, 0, c.z);
      B.orders = info.t.orders && !info.daily && !B.follow && X.prog() ? info.t.orders : null; B.ordersDone = ((X.prog() && X.prog().terr[info.t.id]) || {}).orders || []; drawOrders(true); drawRounds();
      var need = info.t.boss && !B.bun ? X.land().key : ''; voWant = need;
      if (need && !(vo.land && vo.land.key === need)) { vo.land = null; loadVoice(need).then(function (v) { if (voWant === need) vo.land = v; }); }
      if (!vo.crew) loadVoice('crew').then(function (v) { vo.crew = v; });
      crew.group.visible = !B.bun;
      if (need) {
        rig = SP.BossRig(T, kit, need); champ = false; root.add(rig.group); rig.put(0, -11, 2.5); rig.dropIn(); hooks();
        B.bossHp = B.bossMax; B.boss = F.boss = { obj: rig.group, rig: rig, stage: 0 }; drawBar();
      }
      X.$('[data-bossbar]').hidden = !B.boss; X.$('[data-tname]').hidden = !!B.boss;   // his name is on his own bar
    };
    function hooks() {
      var r = rig;
      r.onland = function () { X.audio.boom(); var p = r.group.getWorldPosition(new T.Vector3()); p.y = 0.15; X.burst(p, r.colors, 40); if (scenery) scenery.cheer(0); };
      r.onfall = function () { X.audio.boom(); var p = r.group.getWorldPosition(new T.Vector3()); p.y = 0.3; X.burst(p, r.colors.concat('#ffd36a'), 90); for (var i = 0; i < 7; i++) if (scenery) scenery.splat(p.x + (Math.random() - 0.5) * 2.4, p.z - Math.random() * 1.5, r.colors[i % r.colors.length], 0.25 + Math.random() * 0.4); };
    }
    F.stop = function () {
      if (rig) { root.remove(rig.group); rig.dispose(); } rig = null; F.boss = null; flying.forEach(function (f) { scene.remove(f.o.obj); }); flying = []; B = null; F.fill(X.won() ? 1 : 0.12);
      ['[data-bossbar]', '[data-orders]'].forEach(function (s) { X.$(s).hidden = true; }); X.$('[data-say]').classList.remove('on');
    };
    F.destroy = function () { clearTimeout(sayT); if (scenery) scenery.dispose(); };

    /* ---------------- what the screen shows */
    function drawOrders(all) {
      var el = X.$('[data-orders]'); el.hidden = !B.orders; if (!B.orders) return;
      var st = { max_combo: B.maxCombo, flurry: B.flurry, facts: Object.assign({}, B.facts, { vigor: Math.round(100 * B.vigor / B.maxVigor) }) };
      if (all) el.innerHTML = B.orders.map(function (o) { return '<span><i aria-hidden="true"></i><em>' + esc(o.text) + '</em><b></b></span>'; }).join('');
      B.orders.forEach(function (o, i) {
        var s = el.children[i], v = Math.min(o.n, SP.orderValue(o, st)), soft = o.k === 'vigor' || o.k === 'dodge', was = B.ordersDone.indexOf(i) >= 0, ok = was || (v >= o.n && !soft), txt = was ? '' : o.k === 'dodge' ? (st.facts.body_miss ? 'missed' : '') : o.k === 'vigor' ? st.facts.vigor + '%' : o.n > 1 ? v + '/' + o.n : '';
        var key = txt + ok; if (s._k === key) return; var first = ok && !was && s._k != null && !s.classList.contains('ok'); s._k = key; s.classList.toggle('ok', ok); s.lastChild.textContent = txt; s.firstChild.textContent = ok ? '✓' : '';
        if (first) { X.audio.chime(); crewSay('order', true); if (crew) crew.jump(); }
      });
    }
    function drawRounds() { var el = X.$('[data-rounds]'); el.hidden = !acts.length; el.innerHTML = [1, 2, 3].map(function (n) { return '<i class="' + (n < B.round ? 'done' : n === B.round ? 'on' : '') + '"></i>'; }).join('') + '<span>Round ' + B.round + ' of 3</span>'; }
    function drawBar() { if (!B || !B.boss) return; X.$('[data-bossname]').textContent = X.land().boss.name; X.$('[data-bosshp]').style.width = Math.round(100 * B.bossHp / B.bossMax) + '%'; }

    /* ---------------- the acts: rounds, attacks, openings */
    function act(a) {
      var c = C(), says2 = c.calls || {}, info = X.info();
      if (a.act === 'break') {
        X.audio.bell(2); X.callout('End of round ' + a.n + '<small>Breathe out. Shoulders down.</small>', 1700); B.vigor = Math.min(B.maxVigor, B.vigor + 12); crewSay('corner' + (a.n === 2 ? 2 : 1 + 2 * (SP.hash(info.t.id) % 2)), true);
        if (rig && !champ) { rig.act(a.n === 1 ? 'taunt' : 'plead', 2.4); }
      } else if (a.act === 'round') { B.round = a.n; drawRounds(); X.audio.bell(1); X.callout(a.n === 3 ? 'Final round!' : 'Round ' + a.n, 1100); voice('crew', 'round' + a.n); }
      else if (a.act === 'ready') {
        sig = { clean: 0, all: B.chart.events.filter(function (e) { return e.sig === a.k; }).length };
        if (!rig && B.chart.champ) {
          var list = info.t.enemies || X.land().enemies; champ = true; rig = SP.BossRig(T, kit, list[list.length - 1]); root.add(rig.group); rig.put(0, MID, 1.0); rig.dropIn(); hooks();
          X.callout('Champion!', 1000); voice('crew', 'champ'); bossSay('enter');
        } else if (rig) { rig.to(0, MID, 1.25, 11); rig.act('taunt', 1); bossSay('sig', 1.4); }
      } else if (a.act === 'open' && rig) {
        var clean = sig && sig.all > 0 && sig.clean === sig.all, tired = !clean && sigFails > 0;
        B.open = { k: a.k, x2: clean || tired, hits: 0 }; openHits = openAll = 0;
        if (clean) { B.facts.guard++; crewSay('guard' + (1 + B.facts.guard % 2), false); } else sigFails++;
        if (tired) sigFails = 0;
        rig.to(0, NEAR, nearScale(), 12); rig.act(B.open.x2 ? 'dizzy' : 'guard', 99);
        X.callout(B.open.x2 ? (clean ? 'Wide open!' : 'Out of breath!') + (said.open ? '' : '<small>Hit the gold: every punch counts double</small>') : 'Guard up!' + (said.shut ? '' : '<small>Punch through it. Dodge all three next time for a real opening.</small>'), B.open.x2 ? 900 : 1300); said[B.open.x2 ? 'open' : 'shut'] = 1;
        if (B.open.x2) { voice('crew', 'open'); setTimeout(function () { if (B && B.open && rig) bossSay('open', 1.6); }, 1100); X.audio.cheer(0.8); if (scenery) scenery.cheer(0.7); if (crew) crew.jump(); }
      } else if (a.act === 'close' && rig) {
        var good = openAll && openHits / openAll >= 0.6; B.open = null;
        if (champ) { if (good) { rig.down(); bossSay('down'); X.audio.cheer(1); X.popup('CHAMPION DOWN!', rig.face().clone(), '#ffd36a', 1); } else { rig.act('laugh', 1.5); rig.to(0, FAR, 0.9, 13); } }
        else { rig.to(0, FAR, 1.7, 15); rig.act(B.open === null && good ? 'plead' : 'laugh', 1.6); }
      }
    }
    function nearScale() { return (X.cal().h - 0.1) / 2.05 * (champ ? 0.95 : 1); }

    /* ---------------- one thing that comes at you */
    F.spawn = function (o) {
      var ev = o.ev;
      if (ev.open != null) { o.still = true; o.obj.visible = false; openAll++; return; }
      if (SP.isBody(o.move)) {
        var key = champ && rig ? rig.key : X.land().key, k = key + o.move, boss = rig && !rig.gone() && !B.bossDown && (ev.sig != null || !champ);
        if (!hz[k]) hz[k] = SP.hazard(T, key, o.move, rig ? rig.colors : ['#d23a2a', '#8a1a10']);
        o.obj.add(hz[k].clone());
        var R = o.ring = new T.Mesh(ringGeo || (ringGeo = new T.TorusGeometry(0.3, 0.012, 10, 48)), ringMat || (ringMat = new T.MeshBasicMaterial({ color: new T.Color('#ffffff').multiplyScalar(1.6), fog: false, transparent: true }))); o.obj.add(R);
        if (boss) {   // he winds up where you can see it and lets go when there is just enough time left
          o.bossAttack = true; o.release = Math.min(o.t - 0.75, o.t - Math.abs(ev.sig != null ? MID : rig.pos.z) / B.speed); o.obj.visible = false;
        }
      }
    };
    /* Where it is now: z comes from the judging (straight in, in time); the way there is its own and is gone before it arrives. */
    F.move = function (o, t, z) {
      var left = o.t - t, ob = o.obj, c = X.cal();
      if (o.still) {   // a weak spot on the boss: a ring that closes
        ob.visible = left < 1.05; if (!ob.visible) return;
        if (!o.mk) {
          o.mk = kit.marker(o.move, o.hand, o.dirName, B.open && B.open.x2 ? true : 'grey'); ob.add(o.mk); o.ring = new T.Mesh(new T.TorusGeometry(0.2, 0.008, 8, 44), new T.MeshBasicMaterial({ color: new T.Color(B.open && B.open.x2 ? '#ffe27a' : '#c9d2da').multiplyScalar(1.7), fog: false, transparent: true })); ob.add(o.ring);
        }
        ob.position.set(o.x, o.y + 0.04, o.arrZ); var k = clamp(left / 0.95, 0, 1); o.ring.scale.setScalar(1 + k * 1.5); o.ring.material.opacity = 1 - k * 0.7; ob.scale.setScalar((o.big ? 1.25 : 1) * (left > 0.9 ? (1.05 - left) / 0.15 : 1)); return;
      }
      if (!o.food) {
        if (o.bossAttack) {
          if (!o.wound && t > o.release - 0.62) { o.wound = true; rig.attack(o.move, o.side || 0, Math.max(0.05, o.release - t)); X.popup(o.move === 'duck' ? 'DUCK!' : o.move === 'lean' ? 'LEAN!' : 'GUARD!', rig.face().clone().setY(rig.face().y + 0.5), '#ffffff', 1.1); X.audio.tick(); }
          ob.visible = t > o.release; if (!ob.visible) return; if (o.fromZ == null) o.fromZ = c.z + rig.pos.z + 0.6;
          var u = clamp((t - o.release) / (o.t - o.release), 0, 1.4), hy = 2.5 * rig.pos.s * 0.9; z = o.fromZ + (o.arrZ - o.fromZ) * u; ob.position.set(o.x + (o.side || 0) * 0.5 * (1 - Math.min(1, u)), o.y + (hy - o.y) * Math.pow(1 - Math.min(1, u), 1.5), z);
        } else ob.position.set(o.x, o.y, z);
        var kid = ob.children[ob.children.length - 2]; if (o.move !== 'duck') { kid.rotation.x = t * 5; } else kid.rotation.x = t * 7;
        var w = clamp(left / 0.9, 0, 1); o.ring.visible = left > -0.05 && left < 0.95; o.ring.scale.setScalar(1 + w * 2.2); return;
      }
      var kind = (C().snacks || {})[o.ev.enemy], walk = kind ? kind.walk : 'hop', s = o.big || 1, e = ease((left - 0.3) / 0.5), up = clamp((left - 0.26) / 0.72, 0, 1), air = Math.sin(clamp((left - 0.26) / 0.72, 0, 1) * Math.PI), q = o.ev.b * 1.7;
      var gy = 0.2 * s, x = o.x, rx = 0, ry = Math.sin(t * 2 + o.ev.b) * 0.18, rz = 0, st2 = Math.abs(Math.sin(t * 7 + q)), fl = 0;
      if (walk === 'march') { fl = st2 * 0.05; rz = Math.sin(t * 7 + q) * 0.1 * e; }
      else if (walk === 'hop') { fl = Math.abs(Math.sin(t * 5 + q)) * 0.34; rx = -0.15 * e; }
      else if (walk === 'roll') rz = -Math.max(0, left - 0.55) * 7 * (o.x < c.x ? -1 : 1);
      else if (walk === 'spin') { ry = Math.max(0, left - 0.5) * 9; fl = 0.06; }
      else if (walk === 'weave') { x += Math.sin(t * 3.4 + q) * 0.42 * e; rz = Math.cos(t * 3.4 + q) * -0.25 * e; }
      else if (walk === 'flutter') { gy = 1.0 + Math.sin(t * 3 + q) * 0.3; x += Math.sin(t * 2.1 + q) * 0.25 * e; fl = Math.sin(t * 19) * 0.02; }
      var y = o.y + (gy + fl - o.y) * ease(up) + air * 0.22 * (up < 1 ? 1 : 0);
      ob.position.set(x, y, z); o.food.rotation.set(rx - 0.3 * air * (up < 1 ? 1 : 0), ry, rz);
      var sq = up >= 1 ? (st2 - 0.5) * 0.08 : 0.14 * air; o.food.scale.set(1.05 * (1 - sq * 0.5), 1.05 * (1 + sq), 1.05 * (1 - sq * 0.5));
      if (o.mk) { var n = clamp((1.15 - left) / 0.3, 0.35, 1); o.mk.scale.setScalar(n); }   // the ring grows when it is time to get ready
      (o.food.userData.pupils || []).forEach(function (pp, n) { pp.position.x = pp.userData.base.x + Math.sin(t * 9 + n * 2 + o.ev.b) * 0.004; });
    };

    /* ---------------- what you did */
    F.timing = function (o) { var w = X.mode() !== 'flat' ? WINDOW.xr : B.cam ? WINDOW.cam : WINDOW.flat; return Math.abs(X.now() - o.t - (B.camLag || 0)) <= w; };
    F.hit = function (o, weak, power, perfect, dir) {
      var f = B.facts, snack = o.ev.enemy, p = o.obj.position;
      if (snack) f.kinds[snack] = (f.kinds[snack] || 0) + 1;
      if (!weak) f.clean[o.move] = (f.clean[o.move] || 0) + 1;
      if (perfect) { f.perfect++; if (f.perfect === 5) crewSay('perfect'); }
      if (o.ev.gold) { f.gold++; B.vigor = Math.min(B.maxVigor, B.vigor + 20); B.score += 500; X.popup('GOLDEN! +500', p.clone().setY(p.y + 0.3), '#ffe27a', 0.7); X.audio.chime(); crewSay('gold', true); if (scenery) { scenery.confetti(p.x, p.y, p.z - 0.5); scenery.cheer(0.8); } }
      if (o.mk) o.mk.visible = false;
      if (o.still) { if (o.ring) o.ring.visible = false; openHits++; if (rig) { rig.hit(weak ? 0.25 : power, (o.hand === 'L' ? 1 : -1)); X.burst(p, rig.colors, 10, [0, 0.3, 0.6], 0.3); if (champ && openHits % 3 === 0) X.audio.honk(); } damage(weak ? 1 : B.open && B.open.x2 ? 2 : 1); scene.remove(o.obj); return; }
      // it flies: at the boss when there is one, off the path otherwise
      var toBoss = rig && !champ && !B.bossDown && !weak, v = new T.Vector3();
      if (toBoss) { v.copy(rig.face()).sub(p).multiplyScalar(1 / 0.42); v.y += 1.6; } else v.set(dir[0] * 4 + (Math.random() - 0.5) * 2, 2.2 + dir[1] * 2.6 + power, -4.5 - power * 5);
      flying.push({ o: o, v: v, r: new T.Vector3(-8 - Math.random() * 8, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 12), t: 0, boss: toBoss, c: (o.food && o.food.userData.colors) || ['#ffd36a'] });
      damage(1); var cb = B.combo; if (cb === 15) crewSay('combo1'); if (cb === 40) crewSay('combo2'); if (crew && cb % 10 === 0) crew.jump(); if (scenery && cb >= 8) scenery.cheer(Math.min(0.9, cb / 50));
    };
    F.body = function (o) { B.facts.body++; if (o.ev.sig != null && sig) { sig.clean++; } };
    F.missed = function (o) {
      if (SP.isBody(o.move)) { B.facts.body_miss++; if (rig && o.bossAttack && !B.bossDown) rig.act('laugh', 0.7); } else if (o.still && o.ring) o.obj.visible = false;
      if (B.misses === 6) crewSay('down');
    };
    F.praise = function (o) { if (o.move === 'duck') return 'UNDER IT!'; if (o.move === 'lean') return 'SLIPPED IT!'; return 'GUARDED!'; };
    function damage(n) {
      if (!rig || champ || B.bossDown) return;
      B.bossHp = Math.max(0, B.bossHp - n); drawBar(); var k = B.bossHp / B.bossMax, st = k <= 0.33 ? 2 : k <= 0.66 ? 1 : 0;
      if (st > B.boss.stage && B.bossHp > 0) {
        B.boss.stage = st; rig.crack(st); rig.hit(1, 0); X.audio.boom(); X.audio.cheer(0.7); bossSay(st === 1 ? 'hurt' : 'low', 1.8); if (crew) crew.jump(); if (scenery) scenery.cheer(0.9);
        X.burst(rig.face(), rig.colors.concat('#ffd36a'), 40); if (rig.pos.z > -4) rig.act(B.open && B.open.x2 ? 'dizzy' : 'guard', 99); else rig.act('plead', 1.4);
      }
      if (B.bossHp === 0) finisher();
    }
    /* Zero: everything else stops, he sways in front of you, and every punch counts for five seconds. */
    function finisher() {
      B.bossDown = true; B.open = null; B.live.forEach(function (o) { if (!o.done) { o.done = true; o.missed = true; scene.remove(o.obj); } }); B.live = []; B.idx = B.chart.events.length; ai = acts.length;
      B.total = Math.max(1, B.hits + B.weak + B.misses);
      var c = X.cal(), g = new T.Group(); g.position.set(c.x, c.h - 0.2, c.z - 0.66); rig.to(0, NEAR, nearScale(), 16); rig.act('dizzy', 99); finishing = g;
      X.callout((C().calls || {}).finish + '<small>Punch as fast as you can!</small>', 1600); voice('crew', 'finish'); X.audio.bell(3); X.audio.level = 3; if (scenery) scenery.cheer(1);
      X.finisher(g, B.mode === 'stand' ? 5 : 4);
    }
    F.finishHit = function (n) { B.facts.finish++; if (rig) { rig.hit(0.8, n % 2 ? 1 : -1); var p = rig.face().clone(); p.x += (Math.random() - 0.5) * 0.6; p.y += (Math.random() - 0.5) * 0.5; X.burst(p, rig.colors, 8, [0, 0.4, 0.8], 0.4); } if (scenery) scenery.cheer(1); };
    F.knockout = function () {
      finishing = null; if (!rig) return 0; rig.down(); koAt = X.now(); bossSay('down', 2); X.audio.boom(); X.audio.cheer(1.3); if (crew) crew.jump(); F.fill(1);
      if (scenery) { var c = X.cal(); scenery.confetti(c.x, 2.2, c.z - 1.6); } X.callout((C().calls || {}).ko + '<small>' + esc(X.land().boss.name) + ' is beaten. ' + B.facts.finish + ' punches in the finish.</small>', 2200); return 2.1;
    };
    F.freed = function (x, y, z) { F.fill(1); X.audio.cheer(1); if (scenery) { scenery.confetti(x, y, z); scenery.cheer(1); } if (crew) crew.jump(); crewSay('free', true); };

    /* ---------------- every frame: also while paused (dt 0), after the last punch and in the results */
    F.step = function (dt, t, playing) {
      var c = X.cal(); root.position.set(c.x, 0, c.z);
      if (B) {
        var bt = (t - B.t0) / B.spb; beatNow = bt > 0 ? bt : 0;
        if (playing) {
          if (rig && !champ && !B.bossDown && !acts.done) {   // the entrance: a giant who sees you, then takes his place
            if (intro === 0 && bt > 0.6) { intro = 1; rig.act('point', 2.2); bossSay('enter', 2.4); } else if (intro === 1 && bt > 5) { intro = 2; rig.to(0, FAR, 1.7, 7); rig.act('laugh', 1.2); }
          }
          if (!said.bell && B.chart.acts && bt >= B.chart.intro - 0.5) { said.bell = 1; X.audio.bell(1); if (!rig) crewSay('warm'); }
          if (!said.fresh && B.chart.fresh && bt > 1.5) { said.fresh = 1; F.say('New snack!', C().snacks[B.chart.fresh].name + '. ' + C().snacks[B.chart.fresh].line, 3, 'new', 'crew'); }
          while (ai < acts.length && acts[ai].b <= bt) act(acts[ai++]);
          X.audio.level = B.bossDown || B.open ? 3 : B.combo >= 30 ? 3 : B.combo >= 16 ? 2 : B.combo >= 6 ? 1 : B.round > 1 ? 1 : 0;
          var judged = B.hits + B.weak + B.misses; F.fill(clamp(B.progress * 1.05, 0, 1) * (judged ? clamp((B.hits + B.weak * 0.5) / judged * 1.25, 0, 1) : 0.5)); if (B.orders) drawOrders();
        }
      }
      if (rig) { rig.update(dt, beatNow); if (rig.gone() && champ) { root.remove(rig.group); } }
      for (var i = flying.length - 1; i >= 0; i--) {
        var f = flying[i], o = f.o; f.t += dt; f.v.y -= (f.boss ? 7.6 : 9.5) * dt; o.obj.position.addScaledVector(f.v, dt); var u = o.food || o.obj; u.rotation.x += f.r.x * dt; u.rotation.y += f.r.y * dt; u.rotation.z += f.r.z * dt;
        var sq = f.t < 0.12 ? 1 - Math.sin(f.t / 0.12 * Math.PI) * 0.4 : 1; u.scale.set(1.05 * (2 - sq), 1.05 * (2 - sq), 1.05 * sq); var end = f.boss ? f.t > 0.42 : o.obj.position.y < 0.08 || f.t > 1.5; if (!end) continue;
        var P = o.obj.position; if (f.boss && rig) { rig.hit(0.35, f.v.x > 0 ? 1 : -1); X.burst(P, f.c, 12); } else if (P.y < 0.3 && scenery) { scenery.splat(P.x, P.z, f.c[0], 0.16 + Math.random() * 0.14); X.burst(P.setY(0.1), f.c, 8); X.audio.squish && X.audio.squish(); }
        scene.remove(o.obj); flying.splice(i, 1);
      }
      F.look(dt);
    };
    F.facts = function () { return Object.assign({}, B.facts, { vigor: Math.round(100 * B.vigor / B.maxVigor) }); };
    F.rig = function () { return rig; }; F.crew = function () { return crew; }; F.scenery = function () { return scenery; };
    return F;
  };
})();
