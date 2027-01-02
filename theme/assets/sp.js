/* sp.js: window.SP, the shared game kit (data cache + lookups, battle charts, lazy three.js, the 3D snacks,
   the lands, procedural music). Moved unchanged from the JavaScript version's web/pages/_sp.html. */
(function () {
  'use strict';
  var SP = window.SP = {};
  var esc = UI.esc;

  /* ------------------------------------------------------------------ data */
  var cache = null, cacheFor = null, pending = null;
  SP.load = function (force) {
    var who = UI.me ? UI.me.id : 'guest';
    if (cache && cacheFor === who && !force) return Promise.resolve(cache);
    if (pending && cacheFor === who && !force) return pending;
    cacheFor = who;
    pending = UI.api('get_game').then(function (d) { cache = d; pending = null; index(d.content); return d; },
      function (e) { pending = null; throw e; });
    return pending;
  };
  SP.data = function () { return cache; };
  SP.setProgress = function (p) { if (cache && p) cache.progress = p; };
  SP.forget = function () { cache = null; };
  /* Python pages load the game themselves (client_code/sp.py) and hand it over, so the battle starts without a second call. */
  SP.prime = function (d) { cacheFor = UI.me ? UI.me.id : 'guest'; cache = d; pending = null; index(d.content); };
  var LANDS = {}, TERR = {};
  function index(c) {
    LANDS = {}; TERR = {};
    c.lands.forEach(function (L) { LANDS[L.key] = L; L.territories.forEach(function (t) { TERR[t.id] = { t: t, land: L }; }); });
  }
  SP.land = function (key) { return LANDS[key]; };
  SP.terr = function (tid) {
    if (tid === 'training') return { t: { id: 'training', n: 0, name: 'The Training Yard', boss: false, villager: null, items: [] }, land: LANDS.meadow, training: true };
    if (tid === 'daily') {   // the Daily Gauntlet (Game.daily_info): today's land + territory, the same for everyone
      var d = (cache && cache.progress && cache.progress.daily) || (SP.ghost && SP.ghost.daily), DL = d && LANDS[d.land];
      if (!DL) return null;
      return { t: { id: 'daily', n: d.n, name: 'Daily Gauntlet: ' + d.name, boss: false, villager: null, items: [] }, land: DL, daily: true, day: d.day };
    }
    if (tid === 'weekly') {   // the Move of the week in one fight (drills.weekly)
      var w = cache && cache.content.weekly, WL = w && LANDS[w.land];
      if (!WL) return null;
      return { t: { id: 'weekly', n: 1, name: w.name, boss: false, villager: null, items: [] }, land: WL, weekly: w, day: w.week, free: true };
    }
    if (/^combo:/.test(tid)) {
      var co = SP.combo(tid.slice(6));
      if (!co || !co.steps) return null;
      return { t: { id: tid, n: 1, name: 'Big Bun: ' + co.name, boss: true, villager: null, items: [] }, land: LANDS.salt, combo: co, free: true };
    }
    return TERR[tid] || null;
  };
  SP.order = function () { return cache ? [].concat.apply([], cache.content.lands.map(function (L) { return L.territories.map(function (t) { return t.id; }); })) : []; };
  SP.next = function (tid) {
    var r = SP.run();   // in a workout run, Next follows the plan (even after a battle that wasn't won)
    if (r && r.i > 0 && r.i < r.steps.length && r.steps[r.i - 1].tid === tid) return r.steps[r.i].tid;
    var o = SP.order(), i = o.indexOf(tid); return tid === 'training' ? o[0] : (i >= 0 && i < o.length - 1 ? o[i + 1] : null);
  };
  SP.prog = function () { return cache && cache.progress; };

  /* ------------------------------------------------------------------ workout runs
     Dialogs/RunPicker asks the server for a plan (Game.plan_run) and keeps it here, in the browser (UI.store), so a
     reload or a trip to the map keeps the run. run = {started (server time), minutes, seconds, breaks,
     steps: [{tid, name, emoji, land, why, seconds, boss, sweat}], i: the next step to play, finished, at}. */
  var RUN_KEY = 'sp_run', RUN_TTL = 3 * 3600 * 1000;
  SP.runAll = function () {
    var r = UI.store.get(RUN_KEY, null);
    if (!r || !r.steps || !r.steps.length) return null;
    if (Date.now() - (r.at || 0) > RUN_TTL) { UI.store.set(RUN_KEY, null); return null; }
    return r;
  };
  SP.run = function () { var r = SP.runAll(); return r && !r.finished ? r : null; };
  SP.setRun = function (r) { if (r) { r.i = r.i || 0; r.at = r.at || Date.now(); } UI.store.set(RUN_KEY, r || null); return r; };
  SP.endRun = function () { UI.store.set(RUN_KEY, null); };
  /* The run step this battle is, or null: {i, n, step, next, left (seconds still to go after this one)}. */
  SP.runStep = function (tid) {
    var r = SP.run();
    if (!r || (!UI.me && !r.guest) || r.steps[r.i].tid !== tid) return null;
    var left = 0;
    for (var k = r.i + 1; k < r.steps.length; k++) left += r.steps[k].seconds + 25;
    return { i: r.i, n: r.steps.length, step: r.steps[r.i], next: r.steps[r.i + 1] || null, left: left };
  };
  SP.battleSeconds = function (tid) {   // same formula as Game.battle_seconds
    var info = SP.terr(tid);
    if (!info || info.training) return 105;
    if (info.combo) return 120;
    var n = info.t.n;
    return 72 + info.land.index * 7 + (n - 1) * 4 + (info.t.boss ? 40 : 0) + (info.t.villager ? 8 : 2);
  };
  /* A run battle is over: move on. A "next on your journey" step you've just cleared becomes your new next territory. */
  SP.runFinished = function (tid) {
    var r = SP.run();
    if (!r || r.steps[r.i].tid !== tid) return null;
    r.i += 1;
    if (r.i >= r.steps.length) { r.finished = true; return SP.setRun(r); }
    var nx = r.steps[r.i], p = SP.prog();
    if (p && /^Next on your journey/.test(nx.why) && SP.starsOf(nx.tid) >= 1 && p.current && p.current !== tid) {
      var info = SP.terr(p.current);
      if (info) { nx.tid = p.current; nx.name = info.t.name; nx.emoji = info.land.emoji; nx.land = info.land.name; nx.boss = !!info.t.boss; nx.seconds = SP.battleSeconds(p.current); }
    }
    return SP.setRun(r);
  };
  /* Can this browser enter VR? (false on phones and desktops without a headset; Components/HeadsetHandoff, sp-play.js) */
  var xrP = null;
  SP.xrSupported = function () {
    if (window.SP_TEST && window.SP_TEST.xr != null) return Promise.resolve(!!window.SP_TEST.xr);
    if (!xrP) xrP = (navigator.xr && navigator.xr.isSessionSupported) ? navigator.xr.isSessionSupported('immersive-vr').then(function (v) { return !!v; }, function () { return false; }) : Promise.resolve(false);
    return xrP;
  };
  /* The same for Python callers, which would wait on a returned Promise: cb(supported) runs later, nothing is returned. */
  SP.whenXR = function (cb) { SP.xrSupported().then(function (v) { try { cb(v); } catch (e) { console.error(e); } }); };
  /* Put text on the clipboard (with an old-browser fallback). Resolves true when it worked. */
  SP.copy = function (text) {
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return ok;
      } catch (e) { return false; }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(function () { return true; }, fallback);
    return Promise.resolve(fallback());
  };
  /* Meta's Web Launch: opens a page on the player's Quest (they pick the headset after signing in to Meta). */
  SP.questLink = function (hash) {
    var url = location.origin + location.pathname + (hash || '');
    return { url: url, send: 'https://www.oculus.com/open_url/?url=' + encodeURIComponent(url), host: location.host };
  };
  SP.starsOf = function (tid) { var p = SP.prog(); return p && p.terr[tid] ? (p.terr[tid].stars || 0) : 0; };
  SP.unlocked = function (tid) { var p = SP.prog(); return tid === 'training' || tid === 'weekly' || /^combo:/.test(tid) || (SP.ghost && SP.ghost.tid === tid) || (tid === 'daily' && !!(p && p.daily)) || !!(p && p.unlocked.indexOf(tid) >= 0); };
  SP.GUEST_SETTINGS = { intensity: 'steady', seated: false, nofail: false, weight: null, music: 0.7, sfx: 0.9, skin: 'classic', passthrough: false, low: false, lead: 'L', listen: true, pace: 0 };
  SP.settings = function () {
    var p = SP.prog();
    return Object.assign({}, SP.GUEST_SETTINGS, p ? p.settings : UI.store.get('guest_settings', {}));
  };
  /* The settings a battle is fought with: a ghost's battle takes the ghost's intensity, so both of you meet the same snacks. */
  SP.fightSettings = function () { var s = SP.settings(); return SP.ghost ? Object.assign({}, s, { intensity: SP.ghost.rec.intensity || s.intensity }) : s; };
  /* The address of a battle: '#play/meadow-2', '#play/combo/one-two-hook', '#play/weekly'. */
  SP.battleHash = function (tid) { return '#play/' + (/^combo:/.test(tid) ? 'combo/' + encodeURIComponent(tid.slice(6)) : tid); };
  /* A 5-minute session for a guest, made here because nothing is stored for guests: warm-up, the Move of the week, Big Bun, cool-down. */
  SP.guestRun = function () {
    function s(tid, why) { var i = SP.terr(tid); return { tid: tid, name: i.t.name, emoji: tid === 'weekly' ? '🥊' : '🍔', land: i.land.name, why: why, seconds: SP.battleSeconds(tid), boss: false, sweat: false }; }
    return SP.setRun({ guest: true, minutes: 5, seconds: 300, breaks: 0, warm: 40, cool: 30, steps: [s('weekly', 'The Move of the week'), s('combo:one-two-hook', 'A real combination with Big Bun')] });
  };
  SP.stars = function (n, max) {
    max = max || 3; var s = '';
    for (var i = 0; i < max; i++) s += i < n ? '★' : '<span class="off">★</span>';
    return '<span class="sp-stars" aria-label="' + n + ' of ' + max + ' stars">' + s + '</span>';
  };
  SP.sprouts = function (n) { return '<span class="sp-sprouts" title="Sprouts">🌱 ' + Number(n || 0).toLocaleString() + '</span>'; };
  SP.who = function (key) { var c = cache && cache.content.cast[key]; return c || { name: key, emoji: '❔' }; };
  SP.sceneHtml = function (key) {
    var s = cache && cache.content.scenes[key];
    if (!s) return '';
    return '<div class="sp-scene">' + s.lines.map(function (l) {
      var c = SP.who(l[0]);
      return '<div class="sp-line ' + (l[0] === 'narrator' ? 'narrator' : l[0] === 'king' ? 'villain' : '') + '"><span class="sp-portrait" aria-hidden="true">' + c.emoji + '</span>' +
        '<div class="sp-bubble">' + (l[0] === 'narrator' ? '' : '<b>' + esc(c.name) + '</b>') + esc(l[1]) + '</div></div>';
    }).join('') + '</div>';
  };
  SP.markScene = function (key) {
    var p = SP.prog();
    if (!p || p.scenes.indexOf(key) >= 0) return;
    p.scenes.push(key);
    UI.apiQuiet('mark_scene', key).catch(function () {});
  };
  SP.muscleShares = function (moves) {
    var c = cache.content, out = {}, tot = 0;
    c.muscles.forEach(function (m) { out[m[0]] = 0; });
    Object.keys(moves || {}).forEach(function (k) {
      var mv = c.moves[k]; if (!mv) return;
      Object.keys(mv.muscles).forEach(function (m) { out[m] += moves[k] * mv.muscles[m]; tot += moves[k] * mv.muscles[m]; });
    });
    Object.keys(out).forEach(function (m) { out[m] = tot ? out[m] / tot : 0; });
    return out;
  };

  /* ------------------------------------------------------------------ randomness */
  SP.hash = function (s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  SP.rng = function (seed) {
    var a = seed >>> 0;
    return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  };

  /* ------------------------------------------------------------------ the battle pattern
     Beats are spread over warm-up, peak and cool-down, with a breather every 32 beats. Each move works certain
     muscles (content.moves); the generator keeps a decaying "load" per muscle and favours moves whose muscles
     are fresh, never repeats a move more than twice in a row, and alternates hands. */
  var BODY = { duck: 1, lean: 1, block: 1 };
  SP.isBody = function (m) { return !!BODY[m]; };
  /* How you play with your body: 'stand', 'low' (no squats, no lunges) or 'seated'. The same rule as Game.mode_of. */
  SP.bodyMode = function (st) { return st.seated ? 'seated' : st.low ? 'low' : 'stand'; };
  /* What to go easy on today (the shoulder check; this browser, until midnight): a muscle key or ''. */
  SP.today = function () { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  SP.sore = function (set) {
    if (set != null) UI.store.set('sp_sore', { day: SP.today(), m: set });
    var s = UI.store.get('sp_sore', null); return s && s.day === SP.today() ? s.m : '';
  };
  /* The pace of "difficulty that listens": 1 step = 5% quicker snacks and a little more (or less) to punch. Never the Daily,
     never the Training Yard; a friend's ghost brings the pace of its own battle (SP.ghostPace, sn-ghost.js). */
  SP.paceOf = function (tid, st) {
    if (tid === 'daily') return 0;
    if (SP.ghostPace != null) return SP.ghostPace;
    return tid === 'training' || st.listen === false ? 0 : Math.max(-4, Math.min(4, st.pace || 0));
  };
  /* After a battle: how the next one changes, and why. Returns {from, to, why} or null when it stays as it is.
     Only between battles, only for the player's own fights. */
  SP.listen = function (tid, st, res) {
    if (tid === 'daily' || tid === 'training' || st.listen === false || SP.ghostPace != null || !(res.total >= 10)) return null;
    var from = Math.max(-4, Math.min(4, st.pace || 0)), pct = Math.round(res.acc * 100), to = from;
    if (res.failed || pct < 50) to = from - 2; else if (pct < 70) to = from - 1; else if (pct >= 92 && res.weak <= res.total * 0.12) to = from + 1;
    to = Math.max(-4, Math.min(4, to));
    if (to === from) return null;
    var name = Math.abs(to - from) * 5 + '%';
    return { from: from, to: to, why: to > from ? 'You landed ' + pct + '% of the snacks, so the next battle is ' + name + ' quicker.'
      : (res.failed ? 'You ran out of vigor' : 'You landed ' + pct + '%') + ', so the next battle is ' + name + ' slower.' };
  };
  /* Big Bun's fight ('combo:<key>') is made while it runs (sp-play.js): here only its frame, for the menu. */
  SP.combo = function (key) {
    var c = cache && cache.content; if (!c || !c.combos) return null;
    return c.combos.concat((cache.progress && cache.progress.combos) || []).filter(function (x) { return x.key === key; })[0] || null;
  };
  SP.chart = function (tid, settings) {
    var c = cache.content, info = SP.terr(tid), land = info.land, isTraining = !!info.training;
    var inten = c.intensity[settings.intensity] || c.intensity.steady;
    var rnd = SP.rng(SP.hash(tid + (info.day ? '@' + info.day : '') + '|' + settings.intensity + '|' + ({ seated: 's', low: 'l' }[SP.bodyMode(settings)] || 'u')));
    var n = info.t.n || 1, li = land.index, boss = !!info.t.boss;
    var bpm = isTraining ? 92 : land.bpm + (n - 1) * 2;
    var secs = isTraining ? 84 : 72 + li * 7 + (n - 1) * 4 + (boss ? 40 : 0);
    var mode = SP.bodyMode(settings), pace = SP.paceOf(tid, settings), sore = info.daily ? '' : SP.sore();
    var leadS = inten.lead * (1 - 0.05 * pace), density = Math.min(1, inten.density * (1 + 0.05 * pace));
    if (info.combo) {
      var cs = SP.comboSteps(info.combo, settings.lead), cnt = [];
      cs.forEach(function (s) { cnt.push({ b: 0, move: s.move, hand: s.hand }); });
      return { bpm: c.combo_bpm, spb: 60 / c.combo_bpm, beats: 400, intro: 4, events: cnt, lead: Math.max(1.9, inten.lead), boss: false, combo: cs, secs: 60 / c.combo_bpm * (cs.length * 24 + 40) };
    }
    var spb = 60 / bpm, beats = Math.floor(secs / spb), intro = 8;
    var events = [];
    var allowed = (isTraining ? ['jab', 'duck', 'lean', 'uppercut', 'hook', 'hammer', 'lunge', 'block'] : land.moves).filter(function (m) {
      return !(mode !== 'stand' && (m === 'duck' || m === 'lunge'));
    });
    var walk = info.daily && TERR[land.key + '-' + n] ? TERR[land.key + '-' + n].t : info.t;   // who walks here (goals.ladder on the server)
    var enemies = walk.enemies || land.enemies, fresh = info.daily || info.training || info.weekly ? null : walk['new'] || null;
    function enemy() { if (fresh && rnd() < 0.34) return fresh; return enemies[Math.floor(rnd() * enemies.length)]; }
    var lastHand = 'R';
    function hand(m) {
      if (m === 'lunge' || m === 'hook' || BODY[m]) { lastHand = rnd() < 0.5 ? 'L' : 'R'; return lastHand; }
      if (rnd() < 0.12) return 'A';
      lastHand = rnd() < 0.82 ? (lastHand === 'L' ? 'R' : 'L') : lastHand;
      return lastHand;
    }
    function push(b, m, extra) {
      var e = { b: b, move: m, hand: hand(m), enemy: enemy() };
      if (extra) Object.keys(extra).forEach(function (k) { e[k] = extra[k]; });
      if (info.weekly && m === info.weekly.move && info.weekly.hand !== 'both') { var ld = settings.lead === 'R' ? 'R' : 'L'; e.hand = info.weekly.hand === 'lead' ? ld : ld === 'L' ? 'R' : 'L'; }
      events.push(e);
      return e;
    }

    if (isTraining) {  // a scripted lesson: each move on its own, then a little of everything
      var b = intro + 4;
      var lessons = [['jab', 8, 1], ['duck', 4, 2], ['lean', 4, 2], ['uppercut', 6, 1], ['hook', 6, 1], ['hammer', 6, 1], ['lunge', 4, 2], ['block', 3, 2]];
      lessons.forEach(function (L) {
        if (allowed.indexOf(L[0]) < 0) return;
        events.push({ b: b - 2, tip: L[0] });
        for (var i = 0; i < L[1]; i++) { push(b, L[0]); b += L[2] + (i % 2 ? 1 : 0); }
        b += 4;
      });
      events.push({ b: b - 2, tip: 'mix' });
      var mixMoves = allowed;
      for (var k = 0; k < 18 && b < beats - 2; k++) { var mm = mixMoves[k % mixMoves.length]; push(b, mm); b += BODY[mm] ? 2 : 1.5; }
      beats = Math.ceil(b + 4);
      return { bpm: bpm, spb: spb, beats: beats, intro: intro, events: events, lead: inten.lead + 0.2, boss: false, mode: mode, secs: beats * spb };
    }

    /* Three rounds with a breather between them. A boss ends every round with his attack (three body moves you can learn to read:
       SP.SIGNATURE) and then stands open for twelve beats: gold rings on his body, which are ordinary punches for the judging. The
       fourth territory of a land has a champion who does that once, at the end. Nothing else comes while that happens. */
    var acts = [], shut = [], span = beats - 3 - intro, champ = n === 4 && !info.weekly && !boss;
    var straight = allowed.filter(function (m) { return m === 'jab' || m === 'hook' || m === 'uppercut' || m === 'hammer'; });
    for (var rd = 0; rd < 3; rd++) {
      var endR = rd === 2 ? beats - 3 : intro + Math.round(span * (rd + 1) / 3 / 4) * 4;
      if (rd < 2) { shut.push([endR - 1, endR + 5]); acts.push({ b: endR, act: 'break', n: rd + 1 }, { b: endR + 3, act: 'round', n: rd + 2 }); }
      if (!boss && !(champ && rd === 2)) continue;
      var sg = endR - 24, sig = champ ? ['lean:L', 'duck', 'lean:R'] : SP.SIGNATURE[land.key], stp = settings.intensity === 'gentle' ? 2 : settings.intensity === 'beast' ? 1 : 1.5;
      shut.push([sg - 5, endR + 1]); acts.push({ b: sg - 5, act: 'ready', k: rd }, { b: sg + 7.5, act: 'open', k: rd }, { b: sg + 22, act: 'close', k: rd });
      sig.forEach(function (s, x) { var mv = s.split(':'), m = mv[0] === 'duck' && mode !== 'stand' ? 'lean' : mv[0]; events.push({ b: sg + x * 3, move: m, hand: mv[1] || (m === 'lean' ? (x % 2 ? 'L' : 'R') : 'A'), sig: rd }); });
      for (var ob = sg + 9.5, oi = 0; ob <= sg + 21; ob += stp, oi++) events.push({ b: ob, move: oi % 4 < 2 ? 'jab' : straight[oi % straight.length], hand: oi % 2 ? 'R' : 'L', open: rd });
    }
    function closed(b) { return shut.some(function (w) { return b >= w[0] && b < w[1]; }); }
    var load = {}; c.muscles.forEach(function (m) { load[m[0]] = 0; });
    var last = null, run = 0, lastB = -9, lastBody = -9;
    var base = { jab: 1.3, hook: 1.1, uppercut: 1.1, hammer: 1, lunge: 0.85, duck: 1.2, lean: 1.2, block: 0.8 };
    for (var bt = intro; bt < beats - 3; bt += 1) {
      Object.keys(load).forEach(function (m) { load[m] *= 0.9; });
      var ph = bt / beats;
      if ((bt - intro) % 32 >= 29 || closed(bt)) continue;          // a breather every 32 beats, and between rounds
      var dens = ph < 0.12 ? 0.5 : ph > 0.9 ? 0.45 : density;
      if (boss && ph > 0.4 && ph < 0.85) dens = Math.min(1, dens + 0.1);
      if (rnd() > dens) continue;
      if (bt - lastBody < 2) continue;                              // room around ducks, leans and blocks
      var weights = allowed.map(function (m) {
        var mv = c.moves[m], w = base[m] || 1;
        if (land.emphasis.indexOf(m) >= 0) w *= BODY[m] ? 3 : 2;
        var tired = 0; Object.keys(mv.muscles).forEach(function (mu) { tired += mv.muscles[mu] * load[mu]; });
        w /= 1 + 1.4 * tired;
        if (sore && mv.muscles[sore]) w *= Math.max(0.12, 1 - mv.muscles[sore] * 1.6);   // easy on what is sore today
        if (info.weekly) w *= m === info.weekly.move ? 7 : BODY[m] ? 0.6 : 1;
        if (m === last && run >= (info.weekly ? 4 : 2)) w = 0;
        if (BODY[m] && bt - lastB < 2) w = 0;
        if (ph < 0.12 && (m === 'lunge' || m === 'block')) w *= 0.3;
        return w;
      });
      var sum = weights.reduce(function (a, x) { return a + x; }, 0), r = rnd() * sum, pick = allowed[0];
      for (var i = 0; i < allowed.length; i++) { r -= weights[i]; if (r <= 0) { pick = allowed[i]; break; } }
      Object.keys(c.moves[pick].muscles).forEach(function (mu) { load[mu] += c.moves[pick].muscles[mu]; });
      run = pick === last ? run + 1 : 1; last = pick;
      var e = push(bt, pick);
      lastB = bt;
      if (BODY[pick]) { lastBody = bt; bt += 1; continue; }
      // rounds two and three: now and then a real combination (one, two, round the side)
      if (ph > 0.36 && ph < 0.88 && pick === 'jab' && e.hand !== 'A' && rnd() < inten.density * 0.16 && !closed(bt + 2)) {
        var o2 = e.hand === 'L' ? 'R' : 'L'; events.push({ b: bt + 0.5, move: 'jab', hand: o2, enemy: e.enemy });
        events.push({ b: bt + 1.5, move: straight[Math.floor(rnd() * straight.length)], hand: e.hand, enemy: enemy() }); bt += 2; lastB = bt; continue;
      }
      // a quick 1-2 with the other hand at the peak
      if ((pick === 'jab' || pick === 'uppercut' || pick === 'hook') && ph > 0.2 && ph < 0.85 && rnd() < inten.density * 0.35) {
        var other = e.hand === 'L' ? 'R' : 'L';
        events.push({ b: bt + 0.5, move: pick, hand: other, enemy: enemy() });
      }
    }
    var mid = events.filter(function (x) { return x.enemy && !BODY[x.move] && x.b > beats * 0.35 && x.b < beats * 0.75; });
    if (mid.length) mid[Math.floor(rnd() * mid.length)].gold = true;   // one golden snack a battle
    function early(a, b2) { return a.b - b2.b; }
    return { bpm: bpm, spb: spb, beats: beats, intro: intro, events: events.sort(early), acts: acts.sort(early), champ: champ, fresh: fresh, lead: leadS, boss: boss, mode: mode, pace: pace, secs: beats * spb };
  };

  /* ------------------------------------------------------------------ three.js on demand */
  var threeP = null;
  SP.three = function () {
    if (window.THREE) return Promise.resolve(window.THREE);
    if (threeP) return threeP;
    threeP = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = '_/theme/three.min.js'; s.async = true;
      s.onload = function () { window.THREE ? resolve(window.THREE) : reject(new Error('3D engine missing')); };
      s.onerror = function () { threeP = null; reject(new Error('Could not load the 3D engine. Check your connection.')); };
      document.head.appendChild(s);
    });
    return threeP;
  };

  /* The game's film look: ACES, then a little of the colour it washes out back (the storybook palette stays bright). */
  /* Exposure and colour strength in one number, because the tone curve only gets one: exposure + 10 x strength in hundredths. Plain
     exposures (under 10) keep the usual 1.22. A land under grease is paler; its colour comes back as you win (sp-play.js life()). */
  SP.exposure = function (e, strength) { return e + 10 * Math.round(strength * 100); };
  SP.tone = function (T, renderer) {
    if (!SP.toneReady) {
      T.ShaderChunk.tonemapping_pars_fragment = T.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',
        'vec3 CustomToneMapping( vec3 color ) { float k = floor( toneMappingExposure / 10.0 ), e = toneMappingExposure - k * 10.0; vec3 c = ACESFilmicToneMapping( color * ( e / toneMappingExposure ) ); float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); return clamp( mix( vec3( l ), c, k < 0.5 ? 1.22 : k / 100.0 ), 0.0, 1.0 ); }');
      SP.toneReady = true;
    }
    renderer.toneMapping = T.CustomToneMapping;
  };

  /* ------------------------------------------------------------------ canvas textures (signs, cards, labels) */
  SP.fontsReady = function () {
    try { return Promise.race([Promise.all([document.fonts.load('700 40px Cinzel'), document.fonts.load('700 30px "Alegreya Sans"')]), new Promise(function (r) { setTimeout(r, 1500); })]); }
    catch (e) { return Promise.resolve(); }
  };
  SP.wrap = function (ctx, text, maxW) {
    var words = String(text).split(/\s+/), lines = [], line = '';
    words.forEach(function (w) { var t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; });
    if (line) lines.push(line);
    return lines;
  };
  SP.parchment = function (ctx, w, h, opts) {
    opts = opts || {};
    var r = opts.r || 26;
    ctx.clearRect(0, 0, w, h);
    ctx.beginPath(); ctx.moveTo(r, 0); ctx.arcTo(w, 0, w, h, r); ctx.arcTo(w, h, 0, h, r); ctx.arcTo(0, h, 0, 0, r); ctx.arcTo(0, 0, w, 0, r); ctx.closePath();
    var g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, opts.top || '#fff6e2'); g.addColorStop(1, opts.bottom || '#efdcb4');
    ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = opts.line || 8; ctx.strokeStyle = opts.border || '#8a6a3c'; ctx.stroke();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(138,106,60,.45)';
    ctx.strokeRect(18, 18, w - 36, h - 36);
  };

  /* ------------------------------------------------------------------ the 3D kit: snacks, targets, gloves, cages */
  SP.Kit = function (T) {
    var mats = {}, geos = {};
    var kit = { shadows: true };   // new parts cast shadows (sp-play turns it off in the headset to keep the frame rate)
    /* Physically based materials (2026-12-18): roughness/metalness pick up the land's sky reflections (scene.environment)
       and the sun's shadows; still flat-shaded, so the storybook low-poly look stays. o may set roughness/metalness. */
    function mat(color, o) {
      var k = color + (o ? JSON.stringify(o) : '');
      if (!mats[k]) mats[k] = new T.MeshStandardMaterial(Object.assign({ color: color, flatShading: true, roughness: 0.6, metalness: 0 }, o || {}));
      return mats[k];
    }
    var GLOSS = { roughness: 0.22 }, METAL = { roughness: 0.28, metalness: 0.85 };
    function geo(k, make) { return geos[k] || (geos[k] = make()); }
    var G = {
      box: function (w, h, d) { return geo('b' + [w, h, d], function () { return new T.BoxGeometry(w, h, d); }); },
      cyl: function (a, b, h, s, open, ts, tl) { return geo('c' + [a, b, h, s, open, ts, tl], function () { return new T.CylinderGeometry(a, b, h, s || 10, 1, !!open, ts || 0, tl || Math.PI * 2); }); },
      sph: function (r, w, h) { return geo('s' + [r, w, h], function () { return new T.SphereGeometry(r, w || 12, h || 9); }); },
      hemi: function (r) { return geo('h' + r, function () { return new T.SphereGeometry(r, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2); }); },
      cone: function (r, h, s) { return geo('k' + [r, h, s], function () { return new T.ConeGeometry(r, h, s || 8); }); },
      tor: function (r, t, arc) { return geo('t' + [r, t, arc], function () { return new T.TorusGeometry(r, t, 8, 18, arc || Math.PI * 2); }); },
      cap: function (r, l) { return geo('p' + [r, l], function () { return new T.CapsuleGeometry(r, l, 4, 10); }); },
      ico: function (r, d) { return geo('i' + [r, d], function () { return new T.IcosahedronGeometry(r, d || 0); }); },
      dod: function (r) { return geo('d' + r, function () { return new T.DodecahedronGeometry(r, 0); }); },
      oct: function (r) { return geo('o' + r, function () { return new T.OctahedronGeometry(r, 0); }); },
      knot: function () { return geo('knot', function () { return new T.TorusKnotGeometry(0.075, 0.026, 56, 6, 2, 3); }); }
    };
    function add(g, geom, color, p, r, s, o) {
      var m = new T.Mesh(geom, typeof color === 'object' ? color : mat(color, o));
      m.castShadow = kit.shadows;
      if (p) m.position.set(p[0], p[1], p[2]);
      if (r) m.rotation.set(r[0], r[1], r[2]);
      if (s) m.scale.set(s[0], s[1], s[2]);
      g.add(m);
      return m;
    }
    // googly eyes + angry brows, facing +z (towards the player)
    function eyes(g, y, z, spread, size, opts) {
      opts = opts || {};
      size = size || 0.04; spread = spread || 0.055;
      g.userData.pupils = g.userData.pupils || [];
      [-1, 1].forEach(function (s) {
        var sz = opts.odd && s > 0 ? size * 1.35 : size;
        add(g, G.sph(sz, 10, 8), '#ffffff', [s * spread, y, z], null, [1, 1, 0.55], { roughness: 0.12 });
        var p = add(g, G.sph(sz * 0.52, 8, 6), opts.glow ? '#ff3b1f' : '#1b130c', [s * spread, y - sz * 0.1, z + sz * 0.42], null, null, opts.glow ? { emissive: '#ff2200', emissiveIntensity: 2.2 } : { roughness: 0.08 });
        p.userData.base = p.position.clone();
        g.userData.pupils.push(p);
        add(g, G.box(sz * 2.1, sz * 0.45, sz * 0.4), '#2b1d12', [s * spread * 1.05, y + sz * 1.25, z + 0.005], [0, 0, s * -0.42]);
      });
    }
    var FOOD = {
      fries: function (g) {
        add(g, G.cyl(0.13, 0.085, 0.19, 4), '#d23a2a', [0, -0.06, 0], [0, Math.PI / 4, 0]);
        add(g, G.box(0.13, 0.03, 0.005), '#ffd36a', [0, -0.02, 0.092]);
        for (var i = 0; i < 9; i++) add(g, G.box(0.026, 0.22, 0.026), '#f4c542', [-0.07 + (i % 5) * 0.035, 0.07 + (i % 3) * 0.02, -0.04 + Math.floor(i / 5) * 0.05], [0, 0, (i % 3 - 1) * 0.12]);
        eyes(g, -0.07, 0.09, 0.045, 0.032);
      },
      burger: function (g, dark) {
        add(g, G.cyl(0.15, 0.14, 0.05, 14), dark ? '#4a2e1a' : '#d79b52', [0, -0.08, 0]);
        add(g, G.cyl(0.158, 0.158, 0.045, 14), dark ? '#1e120b' : '#6b3a1f', [0, -0.035, 0]);
        add(g, G.box(0.24, 0.012, 0.24), dark ? '#7a6a2a' : '#ffc93c', [0, -0.008, 0], [0, Math.PI / 4, 0]);
        add(g, G.cyl(0.165, 0.165, 0.016, 14), dark ? '#3a4a20' : '#6fbf4a', [0, 0.006, 0]);
        add(g, G.hemi(0.15), dark ? '#5a3a22' : '#e0a458', [0, 0.012, 0], null, [1, 0.62, 1]);
        if (!dark) for (var i = 0; i < 7; i++) add(g, G.sph(0.012, 6, 4), '#fff6dc', [Math.cos(i * 2.4) * 0.07, 0.085 + (i % 2) * 0.006, Math.sin(i * 2.4) * 0.07], null, [1, 0.5, 1.6]);
        eyes(g, 0.055, 0.115, 0.05, 0.034, { glow: dark });
      },
      nugget: function (g) { add(g, G.dod(0.13), '#d9a441', null, [0.3, 0.4, 0], [1.2, 0.85, 0.75]); eyes(g, 0.02, 0.085, 0.05, 0.034); },
      wing: function (g) {
        add(g, G.sph(0.12, 10, 8), '#c5612a', [-0.03, 0, 0], null, [1.1, 0.85, 0.85]);
        add(g, G.cyl(0.024, 0.024, 0.13, 6), '#fff6e6', [0.13, 0, 0], [0, 0, Math.PI / 2]);
        add(g, G.sph(0.032, 6, 5), '#fff6e6', [0.2, 0.022, 0]); add(g, G.sph(0.032, 6, 5), '#fff6e6', [0.2, -0.022, 0]);
        eyes(g, 0.03, 0.09, 0.05, 0.034);
      },
      hotdog: function (g) {
        add(g, G.cap(0.068, 0.24), '#e0a458', [0, -0.02, 0], [0, 0, Math.PI / 2], [1, 1, 0.85]);
        add(g, G.cap(0.045, 0.3), '#b44a2c', [0, 0.035, 0.01], [0, 0, Math.PI / 2]);
        for (var i = 0; i < 4; i++) add(g, G.box(0.06, 0.012, 0.012), '#ffd23f', [-0.09 + i * 0.06, 0.082, 0.02], [0, 0, i % 2 ? 0.5 : -0.5]);
        eyes(g, 0.04, 0.06, 0.05, 0.03);
      },
      chip: function (g) { add(g, G.cyl(0.17, 0.17, 0.025, 3), '#e9b53a', null, [Math.PI / 2, 0, Math.PI / 2]); eyes(g, 0.0, 0.02, 0.05, 0.034); },
      shake: function (g) {
        add(g, G.cyl(0.11, 0.08, 0.22, 12), '#f4a6c0', [0, -0.04, 0], null, null, GLOSS);
        add(g, G.cyl(0.115, 0.115, 0.03, 12), '#fff6f0', [0, -0.13, 0]);
        add(g, G.sph(0.11, 10, 8), '#fffaf3', [0, 0.09, 0], null, [1, 0.7, 1]);
        add(g, G.sph(0.034, 8, 6), '#d2232a', [0, 0.17, 0], null, null, { roughness: 0.1 });
        add(g, G.cyl(0.012, 0.012, 0.22, 6), '#e94b4b', [0.05, 0.16, -0.02], [0, 0, -0.3]);
        eyes(g, -0.02, 0.1, 0.045, 0.032);
      },
      cone: function (g) {
        add(g, G.cone(0.085, 0.22, 10), '#d9a35c', [0, -0.08, 0], [Math.PI, 0, 0]);
        add(g, G.sph(0.11, 12, 9), '#9fe0c6', [0, 0.06, 0]);
        add(g, G.sph(0.05, 8, 6), '#ffe8f0', [0.03, 0.15, 0.02]);
        eyes(g, 0.06, 0.095, 0.045, 0.032);
      },
      slush: function (g) {
        add(g, G.cyl(0.1, 0.075, 0.22, 12), '#5aa7ef', [0, -0.03, 0], null, null, GLOSS);
        add(g, G.hemi(0.1), '#dff3ff', [0, 0.08, 0], null, [1, 0.6, 1], { transparent: true, opacity: 0.8, roughness: 0.05 });
        add(g, G.cyl(0.012, 0.012, 0.2, 6), '#ffffff', [-0.03, 0.15, 0], [0, 0, 0.25]);
        eyes(g, -0.01, 0.095, 0.042, 0.03);
      },
      fishstick: function (g) {
        add(g, G.box(0.3, 0.085, 0.1), '#d2913c', null, null, null);
        add(g, G.box(0.31, 0.02, 0.105), '#b9762a', [0, -0.03, 0]);
        eyes(g, 0.01, 0.055, 0.055, 0.03);
      },
      shrimp: function (g) {
        add(g, G.tor(0.085, 0.045, Math.PI * 1.35), '#f08a5d', null, [0, 0, 0.3]);
        add(g, G.cone(0.05, 0.08, 5), '#e0603a', [0.07, -0.09, 0], [0, 0, 2.4]);
        eyes(g, 0.07, 0.05, 0.04, 0.028);
      },
      pretzel: function (g) {
        add(g, G.knot(), '#8a5a2b', null, null, [1.1, 1.1, 0.8]);
        for (var i = 0; i < 6; i++) add(g, G.box(0.014, 0.014, 0.014), '#ffffff', [Math.cos(i) * 0.08, Math.sin(i * 1.7) * 0.07, 0.05]);
        eyes(g, 0.03, 0.07, 0.045, 0.03);
      },
      can: function (g) {
        add(g, G.cyl(0.08, 0.08, 0.25, 14), '#3a8fd9', null, null, null, { roughness: 0.3, metalness: 0.6 });
        add(g, G.cyl(0.081, 0.081, 0.06, 14), '#ffd23f', [0, -0.05, 0], null, null, { roughness: 0.3, metalness: 0.6 });
        add(g, G.cyl(0.07, 0.08, 0.02, 14), '#cfd6dd', [0, 0.135, 0], null, null, METAL);
        eyes(g, 0.05, 0.075, 0.035, 0.026);
      },
      cola: function (g) {
        add(g, G.cyl(0.11, 0.085, 0.24, 12), '#d23a2a', [0, -0.03, 0], null, null, GLOSS);
        add(g, G.cyl(0.115, 0.115, 0.02, 12), '#ffffff', [0, 0.095, 0]);
        add(g, G.cyl(0.011, 0.011, 0.2, 6), '#ffffff', [0.03, 0.18, 0], [0, 0, -0.2]);
        add(g, G.box(0.12, 0.03, 0.005), '#ffffff', [0, -0.06, 0.1]);
        eyes(g, 0.02, 0.1, 0.045, 0.03);
      },
      popcorn: function (g) {
        add(g, G.cyl(0.11, 0.08, 0.2, 8), '#d23a2a', [0, -0.05, 0]);
        add(g, G.cyl(0.112, 0.112, 0.04, 8), '#ffffff', [0, 0.02, 0]);
        for (var i = 0; i < 8; i++) add(g, G.ico(0.042, 0), '#fff4d6', [Math.cos(i * 0.8) * 0.06, 0.08 + (i % 3) * 0.03, Math.sin(i * 0.8) * 0.06]);
        eyes(g, -0.05, 0.1, 0.045, 0.03);
      },
      nacho: function (g) {
        add(g, G.cyl(0.17, 0.17, 0.025, 3), '#f2b632', null, [Math.PI / 2, 0, Math.PI / 2]);
        add(g, G.sph(0.06, 8, 6), '#ff9d1a', [0, 0.06, 0.01], null, [1.4, 0.6, 0.7], { roughness: 0.15 });
        eyes(g, -0.02, 0.025, 0.05, 0.034);
      },
      cheesewheel: function (g) {
        add(g, G.cyl(0.15, 0.15, 0.1, 14), '#f2c14e', null, [Math.PI / 2, 0, 0]);
        [[-0.07, -0.06], [0.08, -0.04], [0.02, -0.1], [-0.09, 0.05]].forEach(function (h) { add(g, G.cyl(0.02, 0.02, 0.01, 8), '#c99528', [h[0], h[1], 0.051], [Math.PI / 2, 0, 0]); });
        eyes(g, 0.04, 0.06, 0.05, 0.034);
      },
      quesadilla: function (g) {
        add(g, G.cyl(0.16, 0.16, 0.045, 12, false, 0, Math.PI), '#e7b864', null, [Math.PI / 2, 0, Math.PI / 2]);
        add(g, G.box(0.28, 0.02, 0.03), '#ffb21a', [0, 0, 0.012]);
        eyes(g, -0.05, 0.03, 0.045, 0.03);
      },
      donut: function (g) {
        add(g, G.tor(0.1, 0.05), '#d89a52');
        add(g, G.tor(0.1, 0.052), '#f48cb6', [0, 0, 0.014], null, [1, 1, 0.6], { roughness: 0.18 });
        for (var i = 0; i < 10; i++) add(g, G.box(0.022, 0.008, 0.008), ['#ffffff', '#5ad1ff', '#ffe04a', '#7ce06a'][i % 4], [Math.cos(i * 0.63) * 0.1, Math.sin(i * 0.63) * 0.1, 0.05], [0, 0, i]);
        eyes(g, 0.1, 0.05, 0.045, 0.03);
      },
      churro: function (g) { add(g, G.cyl(0.042, 0.042, 0.36, 8), '#c98a3a', null, [0, 0, 0.5]); eyes(g, 0.03, 0.04, 0.035, 0.026); },
      cotton: function (g) {
        add(g, G.cyl(0.01, 0.01, 0.22, 6), '#ffffff', [0, -0.13, 0]);
        add(g, G.ico(0.11, 1), '#f7a8d0', [0, 0.02, 0]); add(g, G.ico(0.07, 1), '#bfe3ff', [0.07, 0.07, -0.02]); add(g, G.ico(0.07, 1), '#f7a8d0', [-0.08, 0.06, 0]);
        eyes(g, 0.02, 0.09, 0.045, 0.03);
      },
      corndog: function (g) {
        add(g, G.cap(0.07, 0.17), '#d79a3c');
        add(g, G.cyl(0.01, 0.01, 0.16, 6), '#e9d4a8', [0, -0.19, 0]);
        eyes(g, 0.04, 0.06, 0.04, 0.03);
      },
      onionring: function (g) { add(g, G.tor(0.1, 0.045), '#e2b04a'); eyes(g, 0.1, 0.045, 0.045, 0.03); },
      mozz: function (g) {
        add(g, G.box(0.09, 0.27, 0.09), '#d9a441');
        add(g, G.box(0.07, 0.03, 0.07), '#fff6e6', [0, 0.145, 0]);
        eyes(g, 0.05, 0.05, 0.03, 0.024);
      },
      burnt: function (g) { FOOD.burger(g, true); },
      mystery: function (g) {
        add(g, G.dod(0.13), '#8a6f5f', null, [0.4, 0.2, 0.1], [1.1, 0.9, 0.8]);
        add(g, G.ico(0.06, 0), '#a2836e', [0.09, 0.07, 0.02]); add(g, G.ico(0.05, 0), '#6f5546', [-0.1, -0.05, 0.03]);
        eyes(g, 0.02, 0.095, 0.05, 0.032, { odd: true, glow: true });
      },
      taco: function (g) {
        add(g, G.cyl(0.15, 0.15, 0.08, 12, true, 0, Math.PI), new T.MeshStandardMaterial({ color: '#f0c04a', side: T.DoubleSide, flatShading: true, roughness: 0.7 }), [0, 0.04, 0], [Math.PI / 2, 0, Math.PI / 2]);
        add(g, G.box(0.2, 0.04, 0.05), '#6fbf4a', [0, 0.04, 0]);
        add(g, G.sph(0.03, 6, 5), '#d2232a', [-0.05, 0.07, 0.01]); add(g, G.sph(0.03, 6, 5), '#d2232a', [0.05, 0.07, 0.01]);
        eyes(g, -0.06, 0.045, 0.045, 0.03);
      },
      pizza: function (g) {
        add(g, G.cyl(0.24, 0.24, 0.025, 6, false, -Math.PI / 6, Math.PI / 3), '#f6c453', [0, -0.12, 0], [Math.PI / 2, 0, 0]);
        add(g, G.box(0.25, 0.04, 0.035), '#c98a3a', [0, 0.085, 0]);
        [[0, 0.0], [-0.04, 0.05], [0.045, 0.04]].forEach(function (p) { add(g, G.cyl(0.025, 0.025, 0.01, 10), '#c0392b', [p[0], p[1], 0.016], [Math.PI / 2, 0, 0]); });
        eyes(g, -0.06, 0.025, 0.035, 0.026);
      },
      king: function (g) {
        FOOD.burger(g);
        add(g, G.cyl(0.11, 0.11, 0.07, 10, true), new T.MeshStandardMaterial({ color: '#ffcc33', side: T.DoubleSide, flatShading: true, roughness: 0.25, metalness: 1 }), [0, 0.13, 0]);
        for (var i = 0; i < 6; i++) add(g, G.cone(0.025, 0.06, 4), '#ffcc33', [Math.cos(i) * 0.1, 0.19, Math.sin(i) * 0.1], null, null, { roughness: 0.25, metalness: 1 });
        add(g, G.sph(0.018, 6, 5), '#d2232a', [0, 0.14, 0.11], null, null, { roughness: 0.05, emissive: '#5a0000' });
      }
    };
    SP.FOODS = Object.keys(FOOD);
    /* A snack. In battle the parts are baked (2026-12-26): everything matt becomes one mesh with vertex colours, everything shiny another,
       so a snack costs about 4 draw calls instead of 10 to 17. The rolling pupils and see-through parts stay separate.
       raw = the separate parts (bosses lose their toppings one by one). */
    var baked = {}, bakeMat = null;
    function food(kind, raw) {
      var g = new T.Group();
      if (!raw) {
        var k = baked[kind] || (baked[kind] = bake(kind));
        k.meshes.forEach(function (m) { var c = m.clone(); c.castShadow = kit.shadows; g.add(c); });
        g.userData.pupils = k.pupils.map(function (m) { var c = m.clone(); c.userData = { base: m.userData.base.clone() }; g.add(c); return c; });
        g.userData.colors = k.colors;
      } else (FOOD[kind] || FOOD.burger)(g);
      g.userData.kind = kind;
      return g;
    }
    function bake(kind) {
      var src = new T.Group(); (FOOD[kind] || FOOD.burger)(src); src.updateMatrixWorld(true);
      if (!bakeMat) bakeMat = [new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.6 }), new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.16 })];
      var piles = [[], []], out = { meshes: [], pupils: src.userData.pupils || [], colors: [] };
      src.children.slice().forEach(function (m) {
        var c = m.material, hex = c.color ? '#' + c.color.getHexString() : '';
        if (hex && hex !== '#ffffff' && hex !== '#1b130c' && out.colors.length < 4 && out.colors.indexOf(hex) < 0) out.colors.push(hex);
        if (out.pupils.indexOf(m) >= 0) return;
        if (c.transparent || c.metalness > 0.3 || c.side === T.DoubleSide || (c.emissive && c.emissive.getHex())) { out.meshes.push(m); return; }
        piles[c.roughness < 0.3 ? 1 : 0].push(m);
      });
      piles.forEach(function (list, i) {
        if (!list.length) return;
        var parts = list.map(function (m) { m.updateMatrix(); var q = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()); q.applyMatrix4(m.matrix); return q; });
        var n = parts.reduce(function (a, q) { return a + q.attributes.position.count; }, 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), at = 0;
        parts.forEach(function (q, j) {
          var c = list[j].material.color, N = q.attributes.position.count;
          pos.set(q.attributes.position.array, at * 3); nor.set(q.attributes.normal.array, at * 3);
          for (var v = at; v < at + N; v++) { col[v * 3] = c.r; col[v * 3 + 1] = c.g; col[v * 3 + 2] = c.b; }
          at += N; q.dispose();
        });
        var ge = new T.BufferGeometry();
        ge.setAttribute('position', new T.BufferAttribute(pos, 3)); ge.setAttribute('normal', new T.BufferAttribute(nor, 3)); ge.setAttribute('color', new T.BufferAttribute(col, 3));
        out.meshes.push(new T.Mesh(ge, bakeMat[i]));
      });
      return out;
    }
    function boss(kind) {
      var g = food(kind, true);
      if (kind !== 'king') {  // horns and glowing eyes for every boss but the King (he has his crown)
        add(g, G.cone(0.03, 0.09, 5), '#3a2a1a', [-0.06, 0.16, 0], [0, 0, 0.4]);
        add(g, G.cone(0.03, 0.09, 5), '#3a2a1a', [0.06, 0.16, 0], [0, 0, -0.4]);
      }
      (g.userData.pupils || []).forEach(function (p) { p.material = mat('#ff3b1f', { emissive: '#ff2200', emissiveIntensity: 2.5 }); });
      return g;
    }
    var HAND = { L: '#4fb35f', R: '#e2483a', A: '#f2c14e' };
    // marker ring + arrow showing which glove and which way to punch
    function marker(move, hand, dir) {
      var g = new T.Group(), col = HAND[hand] || HAND.A;
      var big = move === 'lunge';
      add(g, G.tor(big ? 0.24 : 0.2, 0.014), col, null, null, null, { emissive: col, emissiveIntensity: 2.2 });
      if (dir) {
        var a = add(g, G.cone(0.06, 0.12, 4), '#fffaf0', [0, 0, 0.16], null, null, { emissive: '#ffffff', emissiveIntensity: 0.3 });
        var rz = { up: 0, down: Math.PI, right: -Math.PI / 2, left: Math.PI / 2 }[dir];
        a.rotation.set(0, 0, rz);
        var off = 0.24;
        a.position.set({ right: -off, left: off }[dir] || 0, { up: -off, down: off }[dir] || 0, 0.04);
      } else {
        add(g, G.sph(0.03, 8, 6), col, [0, 0, 0.16], null, null, { emissive: col, emissiveIntensity: 2.6 });
      }
      return g;
    }
    function glove(color, trim) {
      var g = new T.Group();
      var ck = 'glove' + color;
      if (!mats[ck]) mats[ck] = new T.MeshPhysicalMaterial({ color: color, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.16, emissive: color, emissiveIntensity: 0.06 });
      var c = mats[ck];
      add(g, G.sph(0.06, 14, 10), c, [0, 0, -0.02], null, [1, 0.92, 1.25]);
      add(g, G.sph(0.028, 8, 6), c, [0.045, -0.01, -0.035], null, [1, 1, 1.4]);
      add(g, G.cyl(0.045, 0.05, 0.08, 12), '#fffaf0', [0, 0, 0.07], [Math.PI / 2, 0, 0]);
      add(g, G.cyl(0.052, 0.052, 0.018, 12), trim || color, [0, 0, 0.11], [Math.PI / 2, 0, 0]);
      var tip = new T.Object3D(); tip.position.set(0, 0, -0.06); g.add(tip); g.userData.tip = tip;
      return g;
    }
    function cage() {
      var g = new T.Group();
      add(g, G.cyl(0.3, 0.3, 0.05, 12), '#6b4a2b', [0, -0.28, 0]);
      add(g, G.cyl(0.3, 0.3, 0.05, 12), '#6b4a2b', [0, 0.28, 0]);
      for (var i = 0; i < 10; i++) { var a = i / 10 * Math.PI * 2; add(g, G.cyl(0.012, 0.012, 0.56, 5), '#8a8f96', [Math.cos(a) * 0.28, 0, Math.sin(a) * 0.28], null, null, METAL); }
      add(g, G.cone(0.33, 0.18, 12), '#d23a2a', [0, 0.39, 0]);
      return g;
    }
    Object.assign(kit, { T: T, G: G, mat: mat, add: add, food: food, boss: boss, marker: marker, glove: glove, cage: cage, eyes: eyes, HAND: HAND });
    if (SP.Snacks) { kit.food = SP.Snacks(T, kit); kit.glove = SP.GloveModel(T, kit); kit.marker = SP.MarkerModel(T, kit); kit.cage = SP.CageModel(T, kit); }   // the sculpted models (sp-models.js, 2027-01-02)
    return kit;
  };

  /* ------------------------------------------------------------------ the land around you */
  /* Atmosphere per land (2026-12-18): where the sun (or moon) sits, how strong it is, clouds, stars, haze (FogExp2
     density), ground mist, light shafts, how wet and mirror-like the path is, and the exposure. sun = direction towards
     it (the lane runs to -z, so a sun ahead of you back-lights the snacks and throws their shadows towards you). */
  SP.LOOK = {
    meadow: { sun: [0.45, 0.32, -1], sunCol: '#ffe2b0', sunI: 2.6, disc: 1, glow: 1, clouds: 0.55, stars: 0, fog: 0.007, mist: '#fff6e0', mistAmt: 0.12, rays: 0.45, wet: 0.5, hemi: 0.4, exp: 0.88 },
    ember: { sun: [-0.3, 0.18, -1], sunCol: '#ff8a4a', sunI: 2.2, disc: 0.8, glow: 1.4, clouds: 0.2, stars: 0, fog: 0.019, mist: '#ff9a62', mistAmt: 0.26, rays: 0.7, wet: 0.65, hemi: 0.5, exp: 1.0 },
    frost: { sun: [-0.5, 0.22, -1], sunCol: '#f2f8ff', sunI: 2.8, disc: 1, glow: 0.9, clouds: 0.3, stars: 0, fog: 0.008, mist: '#ffffff', mistAmt: 0.12, rays: 0.35, wet: 0.85, hemi: 0.4, exp: 0.74 },
    salt: { sun: [0.7, 0.42, -1], sunCol: '#fff0d4', sunI: 2.8, disc: 1, glow: 1, clouds: 0.45, stars: 0, fog: 0.006, mist: '#f4fbf8', mistAmt: 0.1, rays: 0.4, wet: 0.7, hemi: 0.4, exp: 0.88 },
    storm: { sun: [0.2, 0.5, -1], sunCol: '#cfd6ff', sunI: 1.4, disc: 0, glow: 0.4, clouds: 0.9, stars: 0, fog: 0.017, mist: '#aab3d8', mistAmt: 0.25, rays: 0, wet: 0.72, hemi: 0.75, exp: 1.15 },
    cheddar: { sun: [0.1, 1, -0.35], sunCol: '#ffc870', sunI: 1.9, disc: 0, glow: 0.3, clouds: 0, stars: 0, fog: 0.03, mist: '#d9a75a', mistAmt: 0.3, rays: 0, wet: 0.75, hemi: 0.55, exp: 1.2 },
    sugar: { sun: [0.35, 0.5, -1], sunCol: '#fff0f6', sunI: 2.6, disc: 1, glow: 1.1, clouds: 0.5, stars: 0, fog: 0.006, mist: '#ffe6f2', mistAmt: 0.14, rays: 0.5, wet: 0.6, hemi: 0.42, exp: 0.82 },
    bog: { sun: [-0.35, 0.2, -1], sunCol: '#d8ec8a', sunI: 1.5, disc: 0.5, glow: 0.9, clouds: 0.35, stars: 0, fog: 0.026, mist: '#a9c060', mistAmt: 0.4, rays: 0.45, wet: 0.95, hemi: 0.55, exp: 1.15 },
    gloom: { sun: [0.25, 0.37, -0.93], sunCol: '#b7c2ff', sunI: 1.1, disc: 0, glow: 0.8, clouds: 0.15, stars: 1, fog: 0.022, mist: '#6a5d9a', mistAmt: 0.5, rays: 0.35, wet: 0.9, hemi: 0.45, exp: 1.3 },
    citadel: { sun: [-0.15, 0.12, -1], sunCol: '#ffb347', sunI: 2.4, disc: 1, glow: 1.5, clouds: 0.35, stars: 0, fog: 0.014, mist: '#ffcf8a', mistAmt: 0.2, rays: 0.6, wet: 0.7, hemi: 0.5, exp: 0.98 }
  };
  var SKY_V = 'varying vec3 vDir;\nvoid main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  var NOISE = 'float spH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\n' +
    'float spN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(spH(i), spH(i + vec2(1.0, 0.0)), f.x), mix(spH(i + vec2(0.0, 1.0)), spH(i + vec2(1.0, 1.0)), f.x), f.y); }\n' +
    'float spF(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * spN(p); p *= 2.03; a *= 0.5; } return s; }\n';
  SP.GLSL_NOISE = NOISE;
  var SKY_F = 'uniform vec3 top, hor, low, gnd, sunDir, sunCol; uniform float disc, glow, clouds, stars, time;\nvarying vec3 vDir;\n' + NOISE +
    'void main() {\n' +
    '  vec3 d = normalize(vDir); float h = d.y;\n' +
    '  vec3 col = mix(hor, top, smoothstep(0.0, 0.32, h));\n' +
    '  col = mix(low, col, smoothstep(-0.02, 0.16, h));\n' +
    '  float s = max(dot(d, sunDir), 0.0); float dsc = disc;\n' +
    '  col += sunCol * glow * (0.08 * pow(s, 3.0) + 0.3 * pow(s, 20.0) + 0.6 * pow(s, 200.0));\n' +
    '  if (clouds > 0.0 && h > 0.0) {\n' +
    '    vec2 uv = d.xz / (h + 0.14) * 0.85 + vec2(time * 0.006, time * 0.003);\n' +
    '    float c = smoothstep(0.46, 0.8, spF(uv * 1.7)) * clouds * smoothstep(0.0, 0.2, h);\n' +
    '    vec3 cc = mix(hor, vec3(1.0), 0.6) * (0.75 + 0.25 * smoothstep(0.0, 0.5, h)) + sunCol * 0.45 * pow(s, 5.0);\n' +
    '    col = mix(col, cc, c * 0.85); dsc *= 1.0 - c;\n' +
    '  }\n' +
    '  col += sunCol * dsc * smoothstep(0.99935, 0.9997, s) * 9.0;\n' +
    '  if (stars > 0.0 && h > 0.0) {\n' +
    '    vec3 q = d * 240.0; vec3 f = fract(q) - 0.5; float r = fract(sin(dot(floor(q), vec3(12.9898, 78.233, 37.719))) * 43758.5453);\n' +
    '    col += vec3(step(0.9972, r) * (1.0 - smoothstep(0.0, 0.32, length(f))) * stars * smoothstep(0.0, 0.25, h) * (0.7 + 0.5 * sin(time * 2.0 + r * 90.0)) * 1.6);\n' +
    '  }\n' +
    '  col = mix(col, gnd, 1.0 - smoothstep(-0.12, -0.01, h));\n' +
    '  gl_FragColor = vec4(col, 1.0);\n' +
    '  #include <tonemapping_fragment>\n  #include <colorspace_fragment>\n}';
  var MIST_V = 'varying vec3 vW; varying vec2 vUv;\nvoid main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
  var MIST_F = 'uniform vec3 color; uniform float amt, time, seed; varying vec3 vW; varying vec2 vUv;\n' + NOISE +
    'void main() {\n' +
    '  float n = spF(vW.xz * 0.06 + vec2(time * 0.012 + seed, time * 0.008)) * spF(vW.xz * 0.11 - vec2(time * 0.01, seed));\n' +
    '  float dist = length(vW.xz - cameraPosition.xz);\n' +
    '  float a = smoothstep(0.12, 0.42, n) * amt * smoothstep(5.0, 15.0, dist) * (1.0 - smoothstep(60.0, 115.0, dist));\n' +
    '  gl_FragColor = vec4(color, a);\n' +
    '  #include <tonemapping_fragment>\n  #include <colorspace_fragment>\n}';
  /* The wet path: a MeshStandardMaterial (so it keeps the sun, its shadows and the fog) with a planar reflection mixed
     in (SP.FX mirror fills tReflect; without it reflAmt is 0 and only the sky reflection remains). Puddles come from
     noise, ripples move the reflection a little. */
  function wetMaterial(T, color, look, U) {
    var m = new T.MeshStandardMaterial({ color: color, roughness: 0.32, metalness: 0.05 });
    m.onBeforeCompile = function (sh) {
      sh.uniforms.tReflect = U.tReflect; sh.uniforms.reflMatrix = U.reflMatrix; sh.uniforms.reflAmt = U.reflAmt; sh.uniforms.reflTime = U.time; sh.uniforms.cobble = U.cobble;
      sh.vertexShader = 'uniform mat4 reflMatrix;\nvarying vec4 vReflUv;\nvarying vec3 vWP;\n' + sh.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\n  vReflUv = reflMatrix * vec4(transformed, 1.0);\n  vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = 'uniform sampler2D tReflect;\nuniform float reflAmt, reflTime, cobble;\nvarying vec4 vReflUv;\nvarying vec3 vWP;\n' + NOISE +
        sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' +   // cobblestones: rounded stones, each its own shade, dark in the joints
          '  if (cobble > 0.5) { vec2 cq = vWP.xz * vec2(3.4, 2.7), cf = floor(cq); float d1 = 9.0, d2 = 9.0, sh1 = 0.0;\n' +
          '    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = cf + vec2(float(i), float(j)); vec2 o = vec2(spH(g), spH(g + 7.3)) * 0.62 + 0.19; float d = length(g + o - cq); if (d < d1) { d2 = d1; d1 = d; sh1 = spH(g + 3.1); } else if (d < d2) d2 = d; }\n' +
          '    float ed = smoothstep(0.03, 0.2, d2 - d1); diffuseColor.rgb *= mix(0.5, 1.0, ed) * (0.84 + 0.3 * sh1); }')
        .replace('#include <opaque_fragment>',
          '  float pud = smoothstep(0.42, 0.62, spF(vWP.xz * 0.5));\n' +
          '  vec2 rip = vec2(sin(vWP.z * 9.0 + reflTime * 2.1), cos(vWP.x * 11.0 + reflTime * 1.7)) * 0.0035 * (1.0 - 0.6 * pud);\n' +
          '  vec4 ru = vReflUv; ru.xy += rip * ru.w;\n' +
          '  vec3 rc = texture2DProj(tReflect, ru).rgb;\n' +
          '  vec3 vv = normalize(cameraPosition - vWP); float fres = 0.3 + 0.7 * pow(1.0 - max(vv.y, 0.0), 3.0);\n' +
          '  outgoingLight = mix(outgoingLight, rc, clamp(reflAmt * mix(0.3, 1.0, pud) * fres, 0.0, 0.92));\n' +
          '  #include <opaque_fragment>');
    };
    m.customProgramCacheKey = function () { return 'sp-wet'; };
    return m;
  }
  function groundMaterial(T, color, U) {   // patches of lighter and darker earth, so a field is not one flat colour
    var m = new T.MeshStandardMaterial({ color: color, roughness: 0.95 });
    m.onBeforeCompile = function (s) {
      s.vertexShader = 'varying vec3 vWP;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      s.fragmentShader = 'varying vec3 vWP;\n' + NOISE + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  { float a = spF(vWP.xz * 0.22), b = spN(vWP.xz * 3.1); diffuseColor.rgb *= 0.7 + 0.5 * a + 0.16 * b; diffuseColor.r *= 1.0 + 0.16 * (a - 0.5); }');
    };
    return m;
  }
  // a soft round dot for the drifting particles (squares before)
  var dotTex = null;
  function softDot(T) {
    if (dotTex) return dotTex;
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.8)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    dotTex = new T.CanvasTexture(c);
    return dotTex;
  }

  /* opts: renderer (for the sky reflections), tier ('high' | 'med' | 'xr', see sp-play.js quality()). */
  SP.World = function (T, kit, land, opts) {
    opts = opts || {};
    var tier = opts.tier || 'med';
    var look = SP.LOOK[land.props] || SP.LOOK.meadow;
    look = Object.assign({}, look, { rays: look.rays * 0.45, mistAmt: look.mistAmt * 0.35, glow: look.glow * 0.75 });   // clear air (2027-01-02: no haze over the fight)
    var G = kit.G, group = new T.Group(), rnd = SP.rng(SP.hash(land.key + '#world'));
    var sunDir = new T.Vector3(look.sun[0], look.sun[1], look.sun[2]).normalize();
    var U = { time: { value: 0 }, tReflect: { value: null }, reflMatrix: { value: new T.Matrix4() }, reflAmt: { value: 0 }, cobble: { value: 1 } };
    function skyMaterial() {
      return new T.ShaderMaterial({ vertexShader: SKY_V, fragmentShader: SKY_F, side: T.BackSide, depthWrite: false, fog: false,
        uniforms: { top: { value: new T.Color(land.sky[0]) }, hor: { value: new T.Color(land.sky[1]) }, low: { value: new T.Color(land.fog) },
          gnd: { value: new T.Color(land.ground).multiplyScalar(0.6) }, sunDir: { value: sunDir }, sunCol: { value: new T.Color(look.sunCol) },
          disc: { value: look.disc }, glow: { value: look.glow }, clouds: { value: tier === 'xr' ? look.clouds * 0.7 : look.clouds }, stars: { value: look.stars }, time: U.time } });
    }
    var sky = new T.Mesh(new T.SphereGeometry(160, 32, 16), skyMaterial());
    sky.renderOrder = -10;
    group.add(sky);
    // the sky, blurred, is what shiny things reflect (and a soft fill light from every side)
    var env = null;
    if (opts.renderer) {
      try {
        var envScene = new T.Scene();
        envScene.add(new T.Mesh(new T.SphereGeometry(50, 32, 16), skyMaterial()));
        var pm = new T.PMREMGenerator(opts.renderer);
        env = pm.fromScene(envScene, 0.02, 0.1, 100);
        pm.dispose(); envScene.children[0].geometry.dispose(); envScene.children[0].material.dispose();
      } catch (e) { console.error('Sky reflections are off:', e); env = null; }
    }
    var ground = new T.Mesh(new T.CircleGeometry(150, 48), groundMaterial(T, land.ground, U));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; group.add(ground);
    var path = new T.Mesh(new T.PlaneGeometry(2.6, 70), wetMaterial(T, land.path, look, U));
    path.rotation.x = -Math.PI / 2; path.position.set(0, 0.006, -34); path.receiveShadow = true; group.add(path);
    var stones = new T.InstancedMesh(G.cyl(0.18, 0.22, 0.08, 6), kit.mat('#a39074', { roughness: 0.4 }), 36), stM = new T.Matrix4();   // stepping stones along the path edges, one draw call
    for (var i = 0; i < 36; i++) stones.setMatrixAt(i, stM.makeTranslation((i % 2 ? 1 : -1) * 1.45, 0.03, -2 - Math.floor(i / 2) * 3.6));
    stones.receiveShadow = true; stones.frustumCulled = false; group.add(stones);
    var circle = new T.Mesh(new T.RingGeometry(0.42, 0.5, 40), new T.MeshBasicMaterial({ color: new T.Color(land.accent).multiplyScalar(1.6), transparent: true, opacity: 0.85 }));
    circle.rotation.x = -Math.PI / 2; circle.position.y = 0.012; group.add(circle);

    var hemi = new T.HemisphereLight(land.sky[1], land.ground, look.hemi);
    var sun = new T.DirectionalLight(look.sunCol, look.sunI);
    sun.target.position.set(0, 0, -6);
    sun.position.copy(sun.target.position).addScaledVector(sunDir, 40);
    if (tier !== 'low') {
      sun.castShadow = true;
      var sc = sun.shadow.camera, big = tier === 'high';
      sc.left = -9; sc.right = 9; sc.top = 12; sc.bottom = -12; sc.near = 5; sc.far = 90;
      sun.shadow.mapSize.set(big ? 2048 : 1024, big ? 2048 : 1024);
      sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.025; sun.shadow.radius = 3;
    }
    var fill = new T.DirectionalLight(land.sky[1], 0.35); fill.position.set(0, 3, 6);   // soft light on the snacks' faces
    group.add(hemi); group.add(sun); group.add(sun.target); group.add(fill);

    // props: each kind is a few parts; every part becomes one InstancedMesh (few draw calls for the Quest)
    var P = {
      tree: [[G.cyl(0.12, 0.18, 1.2, 6), '#7a5230', 0.6], [G.cone(0.95, 2.2, 7), '#4f8f3a', 2.0]],
      pine: [[G.cyl(0.1, 0.15, 0.8, 6), '#6b4a2b', 0.4], [G.cone(0.9, 1.6, 7), '#2f6d4a', 1.4], [G.cone(0.65, 1.3, 7), '#3f7f5a', 2.3], [G.cone(0.35, 0.6, 7), '#f4fbff', 3.0]],
      snowpine: [[G.cyl(0.1, 0.15, 0.8, 6), '#6b4a2b', 0.4], [G.cone(0.9, 1.6, 7), '#e8f4fb', 1.4], [G.cone(0.65, 1.3, 7), '#cfe6f2', 2.3]],
      bush: [[G.ico(0.7, 0), '#5f9e45', 0.35]],
      rock: [[G.dod(0.7), '#8f8a80', 0.25]],
      darkrock: [[G.dod(0.8), '#3b2a24', 0.3]],
      hay: [[G.cyl(0.7, 0.85, 0.9, 10), '#e4c15a', 0.45], [G.cone(0.72, 0.5, 10), '#d8b24a', 1.15]],
      hill: [[G.sph(7, 12, 6), '#6f9a4c', -2.5]],
      mountain: [[G.cone(12, 24, 7), '#7d8a99', 11]],
      snowmount: [[G.cone(12, 24, 7), '#c9dceb', 11], [G.cone(5.1, 10, 7), '#ffffff', 18.6]],
      volcano: [[G.cone(11, 16, 9), '#3a2620', 7.5], [G.cyl(2.2, 2.2, 0.4, 9), '#ff7a2f', 15.3, { emissive: '#ff5a1a', emissiveIntensity: 2.4 }]],
      lava: [[G.cyl(1.1, 1.1, 0.04, 12), '#ff7a2f', 0.02, { emissive: '#ff5a1a', emissiveIntensity: 2.2, roughness: 0.3 }]],
      deadtree: [[G.cyl(0.08, 0.2, 2.6, 5), '#3e2c22', 1.3], [G.cyl(0.04, 0.07, 1.2, 4), '#3e2c22', 2.1]],
      spike: [[G.cone(0.4, 2.6, 5), '#a9d8f5', 1.3, { emissive: '#7cc3ef', emissiveIntensity: 0.25, roughness: 0.08 }]],
      mound: [[G.sph(1.4, 10, 6), '#f4fbff', -0.6]],
      dune: [[G.sph(5, 12, 6), '#e3cf9f', -3.2]],
      stone: [[G.box(0.7, 2.6, 0.5), '#8a8a7a', 1.3]],
      tuft: [[G.cone(0.2, 0.7, 4), '#a6b06a', 0.35]],
      cloud: [[G.ico(3, 1), '#ffffff', 22, { transparent: true, opacity: 0.92, emissive: '#ffffff', emissiveIntensity: 0.35 }, 0, [1.8, 0.55, 1.2]]],
      stormcloud: [[G.ico(3.5, 1), '#5a5f86', 17, null, 0, [1.8, 0.5, 1.2]]],
      stalag: [[G.cone(0.6, 3.2, 6), '#7a6248', 1.6]],
      stalac: [[G.cone(0.7, 4, 6), '#5a4836', 12, null, Math.PI]],
      cheesecrystal: [[G.oct(0.6), '#ffcc33', 0.7, { emissive: '#f2a900', emissiveIntensity: 0.9, roughness: 0.12 }]],
      lolly: [[G.cyl(0.05, 0.05, 2.2, 6), '#ffffff', 1.1], [G.cyl(0.65, 0.65, 0.14, 18), '#ef6fa8', 2.4, null, Math.PI / 2]],
      candytree: [[G.cyl(0.06, 0.08, 1.6, 6), '#fff0f6', 0.8], [G.ico(0.9, 1), '#ffb3d6', 2.2]],
      island: [[G.cone(2.6, 4.5, 7), '#c9a6d8', 9, null, Math.PI], [G.cyl(2.6, 2.6, 0.5, 7), '#a8e0b4', 11.4]],
      pinkcloud: [[G.ico(2.6, 1), '#ffe3f1', 16, { transparent: true, opacity: 0.92, emissive: '#ffd6ea', emissiveIntensity: 0.3 }, 0, [1.8, 0.55, 1.2]]],
      lily: [[G.cyl(0.55, 0.55, 0.03, 10), '#5a8a3a', 0.03]],
      mushroom: [[G.cyl(0.08, 0.12, 0.5, 6), '#f3ead8', 0.25], [G.hemi(0.32), '#9b3fbf', 0.48]],
      grave: [[G.box(0.6, 0.85, 0.18), '#6f6a7a', 0.42]],
      lantern: [[G.cyl(0.04, 0.04, 1.6, 5), '#2a2230', 0.8], [G.box(0.2, 0.26, 0.2), '#ffcf6a', 1.7, { emissive: '#ffb33a', emissiveIntensity: 3 }]],
      gloomtree: [[G.cyl(0.1, 0.22, 2.2, 5), '#231c2c', 1.1], [G.cone(1.0, 2.8, 5), '#3a2f52', 2.9]],
      tower: [[G.cyl(1.6, 1.9, 10, 10), '#b9a07a', 5], [G.cone(2.2, 3.4, 10), '#c0392b', 11.7]],
      wall: [[G.box(9, 4.5, 1.2), '#a88e68', 2.25]],
      brazier: [[G.cyl(0.25, 0.12, 0.8, 8), '#5a4632', 0.4], [G.cone(0.25, 0.6, 6), '#ffcc33', 1.05, { emissive: '#ff9900', emissiveIntensity: 3 }]],
      reed: [[G.cyl(0.03, 0.03, 1.3, 4), '#6f7a3a', 0.65], [G.cap(0.06, 0.18), '#5a3a22', 1.35]]
    };
    if (SP.softProps) P = SP.softProps(T, P);   // rounded trees, clouds and hills (sp-models.js)
    var propShadows = tier === 'high';
    function scatter(kind, count, rmin, rmax, smin, smax, sector) {
      var parts = P[kind]; if (!parts) return;
      var spots = [];
      var tries = 0;
      while (spots.length < count && tries++ < count * 20) {
        var a = sector ? sector[0] + rnd() * (sector[1] - sector[0]) : rnd() * Math.PI * 2;
        var r = rmin + rnd() * (rmax - rmin);
        var x = Math.sin(a) * r, z = -Math.cos(a) * r;
        if (Math.abs(x) < 3.2 && z < 2.5 && z > -75) continue;   // keep the lane clear
        if (Math.abs(x) < 1.5 && Math.abs(z) < 1.5) continue;
        spots.push([x, z, smin + rnd() * (smax - smin), rnd() * Math.PI * 2]);
      }
      parts.forEach(function (pt) {
        var o = Object.assign({ color: pt[1], flatShading: true, roughness: 0.85 }, pt[3] || {});
        var im = new T.InstancedMesh(pt[0], new T.MeshStandardMaterial(o), spots.length);
        var m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler();
        spots.forEach(function (s, i) {
          e.set(pt[4] || 0, s[3], 0);
          q.setFromEuler(e);
          var k = pt[5] || [1, 1, 1];
          m4.compose(new T.Vector3(s[0], pt[2] * s[2], s[1]), q, new T.Vector3(s[2] * k[0], s[2] * k[1], s[2] * k[2]));
          im.setMatrixAt(i, m4);
        });
        im.instanceMatrix.needsUpdate = true;
        im.castShadow = propShadows && !o.transparent && pt[2] < 10; im.receiveShadow = tier === 'high';
        group.add(im);
      });
    }
    function water(color, x, z, w, d, op) {
      var m = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshStandardMaterial({ color: color, transparent: true, opacity: op || 0.9, roughness: 0.06, metalness: 0.1 }));
      m.rotation.x = -Math.PI / 2; m.position.set(x, 0.015, z); m.receiveShadow = true; group.add(m); return m;
    }
    var fx = { color: '#ffffff', size: 0.05, vy: 0, sway: 0.2, count: 220, glow: false };
    var flash = false;
    switch (land.props) {
      case 'meadow':
        scatter('hill', 12, 45, 90, 0.8, 1.5); scatter('tree', 36, 7, 40, 0.8, 1.4); scatter('bush', 30, 5, 30, 0.6, 1.2);
        scatter('hay', 8, 8, 25, 0.8, 1.1); scatter('rock', 10, 6, 30, 0.4, 0.9); scatter('cloud', 9, 60, 110, 0.8, 1.4);
        fx = { color: '#fff6a8', size: 0.04, vy: 0.05, sway: 0.4, count: 160, glow: true }; break;
      case 'ember':
        scatter('volcano', 6, 55, 100, 0.9, 1.4); scatter('darkrock', 40, 5, 40, 0.5, 1.4); scatter('lava', 14, 5, 30, 0.6, 1.4);
        scatter('deadtree', 18, 6, 35, 0.8, 1.3);
        fx = { color: '#ffab4a', size: 0.05, vy: 0.5, sway: 0.3, count: 260, glow: true }; break;
      case 'frost':
        scatter('snowmount', 12, 55, 100, 0.8, 1.4); scatter('pine', 20, 8, 40, 0.8, 1.4); scatter('snowpine', 26, 8, 40, 0.8, 1.3);
        scatter('spike', 22, 5, 30, 0.6, 1.5); scatter('mound', 18, 5, 30, 0.6, 1.3);
        fx = { color: '#ffffff', size: 0.05, vy: -0.6, sway: 0.5, count: 320 }; break;
      case 'salt':
        water('#2f9fb8', -60, -20, 100, 160, 0.92); scatter('dune', 14, 25, 70, 0.8, 1.3, [0.2, 2.9]); scatter('rock', 22, 5, 30, 0.5, 1.3);
        scatter('tuft', 50, 4, 20, 0.6, 1.2); scatter('cloud', 8, 60, 110, 0.8, 1.3);
        (function () { var lh = new T.Group(); kit.add(lh, G.cyl(0.8, 1.1, 7, 12), '#ffffff', [0, 3.5, 0]); kit.add(lh, G.cyl(0.85, 0.95, 1.2, 12), '#d23a2a', [0, 4.6, 0]); kit.add(lh, G.sph(0.7, 10, 8), '#ffe9a0', [0, 7.6, 0], null, null, { emissive: '#ffd36a', emissiveIntensity: 3 }); lh.position.set(-14, 0, -30); group.add(lh); })();
        fx = { color: '#ffffff', size: 0.035, vy: 0.08, sway: 0.6, count: 140 }; break;
      case 'storm':
        scatter('stone', 24, 6, 40, 0.7, 1.4); scatter('tuft', 90, 4, 30, 0.6, 1.4); scatter('stormcloud', 18, 30, 90, 0.8, 1.5);
        fx = { color: '#fff27a', size: 0.04, vy: 0.2, sway: 1.2, count: 160, glow: true }; flash = true; break;
      case 'cheddar':
        scatter('stalag', 60, 5, 45, 0.6, 1.6); scatter('stalac', 70, 5, 45, 0.6, 1.5); scatter('cheesecrystal', 22, 5, 30, 0.5, 1.4); scatter('rock', 25, 5, 35, 0.5, 1.4);
        fx = { color: '#ffd36a', size: 0.035, vy: 0.04, sway: 0.2, count: 160, glow: true }; break;
      case 'sugar':
        scatter('lolly', 20, 6, 35, 0.7, 1.3); scatter('candytree', 30, 6, 40, 0.7, 1.4); scatter('island', 10, 25, 70, 0.7, 1.4); scatter('pinkcloud', 14, 40, 100, 0.8, 1.5);
        fx = { color: '#ffffff', size: 0.04, vy: 0.1, sway: 0.8, count: 220, glow: true }; break;
      case 'bog':
        water('#4f5a30', 0, -20, 200, 200, 0.55); scatter('deadtree', 30, 6, 40, 0.8, 1.4); scatter('mushroom', 22, 4, 25, 0.8, 1.8);
        scatter('lily', 30, 4, 25, 0.6, 1.3); scatter('reed', 60, 4, 25, 0.7, 1.3);
        fx = { color: '#c9e06a', size: 0.06, vy: 0.3, sway: 0.15, count: 160 }; break;
      case 'gloom':
        scatter('gloomtree', 50, 6, 45, 0.8, 1.5); scatter('grave', 24, 4, 25, 0.8, 1.3); scatter('lantern', 12, 4, 22, 0.9, 1.2);
        (function () { var moon = new T.Mesh(G.sph(6, 16, 12), new T.MeshBasicMaterial({ color: new T.Color('#e9e4ff').multiplyScalar(2.2), fog: false })); moon.position.set(30, 45, -110); group.add(moon); })();
        fx = { color: '#d6ff7a', size: 0.05, vy: 0.05, sway: 0.7, count: 140, glow: true }; break;
      case 'citadel':
        scatter('tower', 12, 40, 55, 0.9, 1.2); scatter('wall', 22, 46, 50, 1, 1.2); scatter('brazier', 16, 5, 20, 0.9, 1.1); scatter('rock', 12, 6, 25, 0.5, 1);
        fx = { color: '#ffd36a', size: 0.04, vy: 0.15, sway: 0.4, count: 200, glow: true }; break;
    }
    // drifting particles around the player (snow, embers, fireflies...), soft round dots
    var N = fx.count, pos = new Float32Array(N * 3), seeds = new Float32Array(N);
    for (var k = 0; k < N; k++) { pos[k * 3] = (rnd() - 0.5) * 24; pos[k * 3 + 1] = rnd() * 6; pos[k * 3 + 2] = -rnd() * 26 + 4; seeds[k] = rnd() * 10; }
    var pg = new T.BufferGeometry(); pg.setAttribute('position', new T.BufferAttribute(pos, 3));
    var pcol = new T.Color(fx.color); if (fx.glow) pcol.multiplyScalar(2.2);
    var pts = new T.Points(pg, new T.PointsMaterial({ color: pcol, size: fx.size * 1.6, map: softDot(T), transparent: true, opacity: 0.95, depthWrite: false,
      blending: fx.glow ? T.AdditiveBlending : T.NormalBlending }));
    group.add(pts);

    // ground mist: a few slow, soft layers of haze between the trees (fades out near you, so the lane stays clear)
    var mists = [];
    (tier === 'xr' ? [0.5] : [0.35, 0.9, 1.6]).forEach(function (y, n) {
      var mm = new T.ShaderMaterial({ vertexShader: MIST_V, fragmentShader: MIST_F, transparent: true, depthWrite: false, fog: false,
        uniforms: { color: { value: new T.Color(look.mist) }, amt: { value: look.mistAmt * (n === 2 ? 0.6 : 1) }, time: U.time, seed: { value: n * 3.7 } } });
      var ms = new T.Mesh(new T.PlaneGeometry(240, 240), mm);
      ms.rotation.x = -Math.PI / 2; ms.position.y = y; ms.renderOrder = 2;
      group.add(ms); mists.push(ms);
    });

    var bossSpot = new T.Vector3(0, 0, -16);
    var flashT = 0;
    return {
      group: group, hemi: hemi, sun: sun, bossSpot: bossSpot, fog: land.fog, look: look, sunDir: sunDir, env: env ? env.texture : null,
      path: path, refl: U,
      setAR: function (on) {
        sky.visible = ground.visible = path.visible = !on;
        group.children.forEach(function (c) { if (c.isInstancedMesh || (c.isMesh && c !== circle && c !== sky)) c.visible = !on; });
      },
      update: function (dt, t) {
        U.time.value = t;
        var a = pg.attributes.position.array;
        for (var i = 0; i < N; i++) {
          var j = i * 3;
          a[j + 1] += fx.vy * dt;
          a[j] += Math.sin(t * 0.7 + seeds[i]) * fx.sway * dt;
          if (a[j + 1] > 6) a[j + 1] = 0; if (a[j + 1] < 0) a[j + 1] = 6;
        }
        pg.attributes.position.needsUpdate = true;
        if (flash) {   // lightning: a flicker of bright sky light
          if (flashT <= 0 && (Math.sin(t * 0.37) > 0.995 || Math.sin(t * 0.53 + 1) > 0.997)) flashT = 0.32;
          flashT = Math.max(0, flashT - dt);
          var f = flashT > 0 ? (Math.sin(flashT * 60) > 0 ? 1 : 0.4) * (flashT / 0.32) : 0;
          hemi.intensity = look.hemi + f * 3.2; sky.material.uniforms.glow.value = look.glow + f * 6;
        }
      },
      dispose: function () {
        if (env) env.dispose();   // (geometries are shared with the kit's cache, so they stay)
        [sky, path, ground].concat(mists).forEach(function (o) { o.material.dispose(); });
      }
    };
  };

  /* ------------------------------------------------------------------ music + sound */
  var SCALES = { major: [0, 2, 4, 7, 9], minor: [0, 3, 5, 7, 10], dorian: [0, 2, 3, 7, 9], phryg: [0, 1, 5, 7, 8], lydian: [0, 4, 6, 7, 11] };
  var LAND_MUSIC = {
    meadow: ['major', 57], ember: ['phryg', 52], frost: ['dorian', 59], salt: ['major', 55], storm: ['minor', 53],
    cheddar: ['dorian', 50], sugar: ['lydian', 60], bog: ['minor', 51], gloom: ['phryg', 49], citadel: ['minor', 55]
  };
  function hz(n) { return 440 * Math.pow(2, (n - 69) / 12); }
  /* ------------------------------------------------------------------ the coach voice
     Short spoken callouts ("Left jab!", "Duck!", "25 combo!") with the browser's own speech (speechSynthesis), for
     follow-along and camera mode, where your eyes are busy. On by default; the battle menu's checkbox turns it off
     (UI.store 'sp_coach'). Each new cue cuts off the one before, so the voice never falls behind the music. */
  SP.Coach = function () {
    var syn = window.speechSynthesis, voice = null;
    function pick() {
      if (!syn || voice) return;
      var vs = syn.getVoices().filter(function (v) { return /^en/i.test(v.lang); });
      voice = vs.filter(function (v) { return v.localService; })[0] || vs[0] || null;
    }
    if (syn && syn.addEventListener) syn.addEventListener('voiceschanged', pick);
    var c = {
      supported: !!(syn && window.SpeechSynthesisUtterance),
      on: function () { return c.supported && UI.store.get('sp_coach', true) !== false; },
      set: function (on) { UI.store.set('sp_coach', !!on); if (!on) c.stop(); },
      say: function (text, loud) {
        if (!c.on() || !text) return;
        pick();
        try {
          syn.cancel();
          var u = new SpeechSynthesisUtterance(text);
          if (voice) u.voice = voice;
          u.rate = loud ? 1.15 : 1.35; u.pitch = loud ? 1.15 : 1; u.volume = 1;
          syn.speak(u);
          c.last = text;
        } catch (e) { c.supported = false; }   // a browser without working speech: carry on silently, the text cues remain
      },
      stop: function () { try { if (syn) syn.cancel(); } catch (e) {} },
      last: ''
    };
    return c;
  };

  SP.Audio = function () {
    var A = this, ctx = null, master = null, musicBus = null, sfxBus = null, timer = null, noiseBuf = null;
    A.ok = false;
    A.init = function () {   // call from a click/tap (browsers only start audio after a gesture)
      if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { ctx = new AC(); } catch (e) { return; }
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
      master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
      musicBus = ctx.createGain(); musicBus.connect(master);
      sfxBus = ctx.createGain(); sfxBus.connect(master);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      A.ok = true;
      A.volumes(A._mv == null ? 0.7 : A._mv, A._sv == null ? 0.9 : A._sv);
    };
    A.volumes = function (m, s) { A._mv = m; A._sv = s; if (musicBus) { musicBus.gain.value = m * 0.55; sfxBus.gain.value = s * 0.8; } };
    A.now = function () { return ctx ? ctx.currentTime : performance.now() / 1000; };
    A.running = function () { return !!(ctx && ctx.state === 'running'); };
    A.tap = function () {   // the game's own generated music and hits as a stream, for a clip (sn-clip.js)
      if (!ctx || !ctx.createMediaStreamDestination) return null;
      if (!A._tap) { A._tap = ctx.createMediaStreamDestination(); master.connect(A._tap); }
      return A._tap.stream;
    };
    A.suspend = function () { if (ctx && ctx.state === 'running') ctx.suspend(); };
    A.resume = function () { if (ctx && ctx.state === 'suspended') ctx.resume(); };
    function env(node, t, a, d, peak) { node.gain.setValueAtTime(0.0001, t); node.gain.exponentialRampToValueAtTime(peak, t + a); node.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
    function tone(bus, type, f, t, a, d, peak, f2) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + a + d);
      env(g, t, a, d, peak); o.connect(g); g.connect(bus); o.start(t); o.stop(t + a + d + 0.05);
    }
    function noise(bus, t, d, peak, ftype, ffreq) {
      var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noiseBuf; f.type = ftype || 'highpass'; f.frequency.value = ffreq || 6000;
      env(g, t, 0.003, d, peak); s.connect(f); f.connect(g); g.connect(bus); s.start(t); s.stop(t + d + 0.05);
    }
    function pluck(f, t, peak) {  // a lute-ish pluck: sawtooth through a closing low-pass
      var o = ctx.createOscillator(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.value = f;
      fl.type = 'lowpass'; fl.frequency.setValueAtTime(f * 6, t); fl.frequency.exponentialRampToValueAtTime(f * 1.2, t + 0.35);
      env(g, t, 0.004, 0.42, peak); o.connect(fl); fl.connect(g); g.connect(musicBus); o.start(t); o.stop(t + 0.5);
    }
    /* The battle music, made on the beat of the snacks. Layers come in with A.level (0 calm .. 3 on fire, set from your combo): drums and
       bass first, then sixteenth hats and an arpeggio, then a lead and wide chords. A boss gets his own: minor, toms, low brass. */
    A.level = 0;
    function brass(f, t, d, peak) {
      var g = ctx.createGain(), fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(f * 2, t); fl.frequency.linearRampToValueAtTime(f * 7, t + 0.06); fl.frequency.exponentialRampToValueAtTime(f * 2.2, t + d);
      env(g, t, 0.02, d, peak); fl.connect(g); g.connect(musicBus); if (A._verb) g.connect(A._verb);
      [-6, 6].forEach(function (c) { var o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = c; o.connect(fl); o.start(t); o.stop(t + d + 0.1); });
    }
    function pad(f, t, d, peak) { var g = ctx.createGain(), fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 1100; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + d * 0.3); g.gain.linearRampToValueAtTime(0.0001, t + d); fl.connect(g); g.connect(musicBus);
      [-8, 7].forEach(function (c) { var o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = c; o.connect(fl); o.start(t); o.stop(t + d + 0.05); }); }
    A.startMusic = function (bpm, landKey, t0, beats, boss) {
      A.stopMusic(); A.level = 0;
      if (!ctx) return;
      if (!A._verb) {   // a small room, made from noise
        var len = ctx.sampleRate * 1.3 | 0, ir = ctx.createBuffer(2, len, ctx.sampleRate); for (var ch = 0; ch < 2; ch++) { var dd = ir.getChannelData(ch); for (var q = 0; q < len; q++) dd[q] = (Math.random() * 2 - 1) * Math.pow(1 - q / len, 3); }
        A._verb = ctx.createConvolver(); A._verb.buffer = ir; var vg = ctx.createGain(); vg.gain.value = 0.22; A._verb.connect(vg); vg.connect(musicBus);
      }
      var spb = 60 / bpm, mode = LAND_MUSIC[landKey] || LAND_MUSIC.meadow, sc = boss ? SCALES[mode[0] === 'phryg' ? 'phryg' : 'minor'] : SCALES[mode[0]], root = mode[1] - (boss ? 2 : 0);
      var r = SP.rng(SP.hash(landKey + bpm + (boss ? 'b' : ''))), hook = [], lead = [], i;
      function deg(n) { return sc[((n % sc.length) + sc.length) % sc.length] + 12 * Math.floor(n / sc.length); }
      for (i = 0; i < 8; i++) hook.push(r() < 0.78 ? Math.floor(r() * 6) : null); if (hook[0] == null) hook[0] = 0;
      for (i = 0; i < 16; i++) lead.push(i % 2 === 0 && r() < 0.62 ? Math.floor(r() * 7) + 2 : null); lead[0] = 4;
      var prog = boss ? [0, 0, 1, -1] : [0, 3, 1, 2], next = 0;   // next 16th step to schedule
      timer = setInterval(function () {
        var horizon = ctx.currentTime + 0.18;
        while (true) {
          var t = t0 + next * spb / 4;
          if (t > horizon) break;
          if (next / 4 > beats + 4) { A.stopMusic(); return; }
          if (t >= ctx.currentTime - 0.02) {
            var st = next % 16, beat = Math.floor(next / 4), q4 = next % 4, bar = Math.floor(next / 16), lv = A.level, ch0 = prog[bar % 4], fill = bar % 8 === 7 && st >= 8;
            if (q4 === 0 || (lv >= 2 && st === 10) || (boss && st === 7)) tone(musicBus, 'sine', 150, t, 0.002, 0.24, q4 === 0 ? 0.95 : 0.55, 40);
            if (st === 4 || st === 12) { noise(musicBus, t, 0.17, 0.4, 'bandpass', 1900); tone(musicBus, 'triangle', 200, t, 0.002, 0.09, 0.2, 115); if (lv >= 1) noise(musicBus, t + 0.012, 0.09, 0.24, 'bandpass', 1100); }
            if (fill && lv >= 1) noise(musicBus, t, 0.06, 0.1 + (st - 8) * 0.025, 'bandpass', 1700);
            if (boss && (st === 3 || st === 6 || st === 11 || st === 14)) tone(musicBus, 'sine', st < 8 ? 120 : 92, t, 0.003, 0.2, 0.42, 58);
            if (q4 === 2 || q4 === 0) noise(musicBus, t, q4 === 2 ? 0.06 : 0.03, q4 === 2 ? 0.13 : 0.07); else if (lv >= 1) noise(musicBus, t, 0.022, 0.05, 'highpass', 8000);
            if (next % 128 === 0 && beat > 0) noise(musicBus, t, 1.1, 0.16, 'highpass', 4800);
            if (q4 === 0 || q4 === 3 && lv >= 1 || q4 === 2) { var bn = hz(root - 24 + deg(ch0) + (st === 14 ? 7 : 0)), o = ctx.createOscillator(), fl = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = boss ? 'sawtooth' : 'square'; o.frequency.value = bn; fl.type = 'lowpass'; fl.Q.value = 5; fl.frequency.setValueAtTime(bn * (4 + lv * 2), t); fl.frequency.exponentialRampToValueAtTime(bn * 1.6, t + spb * 0.22); env(g, t, 0.004, spb * (q4 === 0 ? 0.3 : 0.18), 0.3); o.connect(fl); fl.connect(g); g.connect(musicBus); o.start(t); o.stop(t + spb * 0.5); }
            if (next % 2 === 0 && beat >= 4) { var m = hook[(next / 2) % 8]; if (m != null) pluck(hz(root + 12 + deg(m + ch0)), t, 0.15); }
            if (lv >= 1 && beat >= 8) { var ar = deg([0, 2, 4, 2][q4] + ch0); tone(musicBus, 'triangle', hz(root + 24 + ar), t, 0.003, 0.09, 0.05); }
            if (lv >= 2 && lead[(bar % 2) * 8 + (next >> 1) % 8] != null && next % 2 === 0) { var ln = lead[(bar % 2) * 8 + (next >> 1) % 8]; tone(musicBus, 'square', hz(root + 12 + deg(ln + ch0)), t, 0.01, spb * 0.42, 0.055); tone(A._verb, 'sawtooth', hz(root + 12 + deg(ln + ch0)), t, 0.01, spb * 0.42, 0.09); }
            if (st === 0) { [0, 2, 4].forEach(function (n) { pad(hz(root + deg(n + ch0)), t, spb * 4, 0.018 + lv * 0.008); }); if (boss) brass(hz(root - 12 + deg(ch0)), t, spb * 1.4, 0.16); }
            if (boss && lv >= 1 && (st === 6 || st === 8)) brass(hz(root + deg(ch0 + 2)), t, spb * 0.4, 0.09);
          }
          next++;
        }
      }, 25);
    };
    A.stopMusic = function () { if (timer) { clearInterval(timer); timer = null; } };
    /* A punch: the thud of the glove, then what it landed on (crunch: 'crisp', 'wet', 'slosh', 'tin', 'soft'), a ping when it was on the beat. */
    A.hit = function (power, weak, crunch, perfect) {
      if (!ctx) return; var t = ctx.currentTime, p = weak ? 0.25 : 0.4 + 0.6 * power;
      tone(sfxBus, 'sine', 170, t, 0.002, 0.13 + p * 0.06, 0.55 + 0.4 * p, 48); noise(sfxBus, t, 0.07, 0.34 + 0.4 * p, 'lowpass', weak ? 800 : 1500);
      if (crunch === 'crisp') for (var i = 0; i < 4; i++) noise(sfxBus, t + 0.008 + i * 0.017 * (0.7 + Math.random() * 0.6), 0.022, (0.42 - i * 0.07) * p, 'bandpass', 2600 + Math.random() * 2600);
      else if (crunch === 'wet' || crunch === 'slosh') { tone(sfxBus, 'sine', 420 + Math.random() * 120, t + 0.01, 0.004, 0.13, 0.28 * p, 95); noise(sfxBus, t + 0.015, crunch === 'slosh' ? 0.22 : 0.1, 0.3 * p, 'bandpass', crunch === 'slosh' ? 950 : 620); }
      else if (crunch === 'tin') [1, 2.76, 5.4].forEach(function (k, i) { tone(sfxBus, 'triangle', 540 * k, t, 0.001, 0.3 - i * 0.07, 0.15 * p / (i + 1)); });
      else if (crunch === 'soft') noise(sfxBus, t, 0.16, 0.24 * p, 'lowpass', 500);
      if (perfect) { tone(sfxBus, 'sine', 1318, t + 0.01, 0.003, 0.22, 0.13); tone(sfxBus, 'sine', 1976, t + 0.05, 0.003, 0.26, 0.1); }
    };
    A.bell = function (n) { if (!ctx) return; for (var i = 0; i < (n || 1); i++) [1, 2.01, 2.99, 4.21].forEach(function (k, j) { tone(sfxBus, 'sine', 830 * k, ctx.currentTime + i * 0.24, 0.002, 1.1 - j * 0.2, 0.26 / (j + 1)); }); };
    A.honk = function () { if (!ctx) return; var t = ctx.currentTime; [0, 0.2].forEach(function (d) { tone(sfxBus, 'sawtooth', 330, t + d, 0.01, 0.14, 0.18, 250); }); };
    A.cheer = function (k) { if (!ctx) return; var t = ctx.currentTime; for (var i = 0; i < 7; i++) noise(sfxBus, t + i * 0.05, 0.5 + Math.random() * 0.5, 0.06 * (k || 1), 'bandpass', 700 + Math.random() * 1500); for (var j = 0; j < 5; j++) tone(sfxBus, 'triangle', 380 + Math.random() * 320, t + Math.random() * 0.25, 0.06, 0.35, 0.035 * (k || 1), 700 + Math.random() * 300); };
    A.decode = function (buf) { return ctx ? ctx.decodeAudioData(buf) : Promise.reject(new Error('no audio')); };
    /* A spoken line: a piece of a decoded file; the music steps back while it plays. Returns its length in seconds. */
    A.voice = function (buffer, from, secs, vol) {
      if (!ctx || ctx.state !== 'running') return 0;
      if (A._vo) { try { A._vo.stop(); } catch (e) {} }
      var s = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime, m = (A._mv == null ? 0.7 : A._mv) * 0.55; s.buffer = buffer; g.gain.value = vol || 1; s.connect(g); g.connect(sfxBus); s.start(t, from, secs); A._vo = s;
      musicBus.gain.cancelScheduledValues(t); musicBus.gain.setTargetAtTime(m * 0.45, t, 0.05); musicBus.gain.setTargetAtTime(m, t + secs, 0.2);
      return secs;
    };
    A.squish = function () { if (!ctx) return; var t = ctx.currentTime; tone(sfxBus, 'sine', 600, t, 0.005, 0.18, 0.25, 90); };
    A.miss = function () { if (!ctx) return; var t = ctx.currentTime; tone(sfxBus, 'sawtooth', 160, t, 0.01, 0.25, 0.12, 70); };
    A.whoosh = function () { if (!ctx) return; noise(sfxBus, ctx.currentTime, 0.3, 0.25, 'bandpass', 900); };
    A.chime = function () {
      if (!ctx) return; var t = ctx.currentTime;
      [0, 4, 7, 12].forEach(function (n, i) { tone(sfxBus, 'triangle', hz(72 + n), t + i * 0.08, 0.005, 0.5, 0.22); });
    };
    A.boom = function () { if (!ctx) return; var t = ctx.currentTime; tone(sfxBus, 'sine', 90, t, 0.005, 0.6, 1, 30); noise(sfxBus, t, 0.5, 0.6, 'lowpass', 600); };
    A.tick = function () { if (!ctx) return; tone(sfxBus, 'triangle', 880, ctx.currentTime, 0.002, 0.08, 0.2); };
    A.close = function () { A.stopMusic(); if (ctx) { try { ctx.close(); } catch (e) {} ctx = null; A.ok = false; A._tap = null; } };
  };
})();
