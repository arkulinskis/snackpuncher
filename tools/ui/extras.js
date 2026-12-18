/* The 2026-12-18 upgrades (python -I tools/ui_test.py --only extras.js): signs up a fresh member, then checks
   - the Daily Gauntlet: the Journey card with its 14-day calendar, the battle won by the test robot, the streak after;
   - Boss fights 2.0: a boss battle reaches both damage stages and the boss throws its attacks;
   - the phone as a punch sensor: the TV's pairing code, a pretend phone in this same page answers over real WebRTC,
     a punch arrives and the "hit" comes back; and the #remote page itself;
   - the coach voice checkbox and the combo milestones run without errors.
   Resolves to {ok, log}. */
(async function () {
  const log = [], bad = [], errors = [];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function until(fn, what, ms) {
    const end = Date.now() + (ms || 30000);
    while (Date.now() < end) { try { const v = fn(); if (v) return v; } catch (e) {} await sleep(100); }
    throw new Error('timed out waiting for: ' + what);
  }
  const $ = (s) => document.querySelector(s), $$ = (s) => Array.from(document.querySelectorAll(s));
  window.addEventListener('error', (e) => errors.push(String(e.message)));
  function type(el, v) { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
  async function go(hash, sel) {
    if (location.hash === hash) { window.UI_READY = false; location.hash = '#village'; await until(() => window.UI_READY && location.hash === '#village', 'a page in between', 60000); }
    window.UI_READY = false; location.hash = hash;
    await until(() => window.UI_READY && location.hash === hash && (!sel || $(sel)), hash, 60000);
  }
  try {
    // ---- a fresh member
    location.hash = '#auth/signup';
    const fields = () => $$('.au-card input[type=text], .au-card input[type=email], .au-card input[type=password]').filter((i) => i.offsetParent);
    await until(() => window.UI_READY && fields().length >= 3, 'sign-up form', 60000);
    const f = fields();
    type(f[0], 'Extras Tester'); type(f[1], 'extras' + Date.now() + '@example.com'); type(f[2], 'Hb-' + Math.random().toString(36).slice(2) + '-Kq7');
    const tick = $('.au-card input[type=checkbox]'); if (tick && !tick.checked) tick.click();
    $$('.anvil-role-btn-block button').find((b) => /Create account/.test(b.textContent)).click();
    await until(() => window.UI_READY && $('.ui-shell.signed-in'), 'signed in', 40000);

    // ---- the Daily Gauntlet
    await go('#journey', '.jr-daily');
    const dots = $$('.jr-days i');
    if (dots.length !== 14) bad.push('streak calendar has ' + dots.length + ' days'); else log.push('ok   Journey: Daily Gauntlet card, 14-day calendar');
    if (!/Today:/.test($('.jr-daily').textContent)) bad.push('daily card text: ' + $('.jr-daily').textContent.slice(0, 120));
    await go('#play/daily', '[data-flat]');
    if (!/Daily Gauntlet:/.test($('[data-menu-panel] h2').textContent)) bad.push('daily menu heading: ' + $('[data-menu-panel] h2').textContent);
    else log.push('ok   ' + $('[data-menu-panel] h2').textContent);
    if (!$('[data-coach]')) log.push('note no speech in this browser: coach checkbox hidden');
    else { $('[data-coach]').click(); $('[data-coach]').click(); log.push('ok   coach voice checkbox toggles'); }
    window.SP_TEST = { autoplay: true, speed: 10 };
    $('[data-flat]').click();
    await until(() => /result/.test(String(window.SP_GAME.state())) && $('[data-results]'), 'the daily battle to finish', 150000);
    const title = $('[data-results] h2').textContent;
    if (!/Daily Gauntlet cleared/.test(title)) bad.push('daily results title: ' + title); else log.push('ok   ' + title);
    if (!/streak/i.test($('[data-results]').textContent)) bad.push('no streak reward in the results');
    window.SP_TEST = null;
    await go('#journey', '.jr-daily');
    if (!/1-day streak/.test($('.jr-daily').textContent) || $$('.jr-days i.on').length !== 1) bad.push('streak after the gauntlet: ' + $('.jr-daily').textContent.slice(0, 160));
    else log.push('ok   Journey shows the 1-day streak and today done');

    // ---- Boss fights 2.0 (the territory is locked for a new member: open it in the browser only, the save won't count)
    SP.unlocked = function () { return true; };
    await go('#play/meadow-5', '[data-flat]');
    window.SP_TEST = { autoplay: true, speed: 6 };
    $('[data-flat]').click();
    let attacks = 0, maxStage = 0;
    const end = Date.now() + 150000;
    while (Date.now() < end && !/result|ending/.test(String(window.SP_GAME.state()))) {
      const B = window.SP_GAME.battle();
      if (B && B.boss) { maxStage = Math.max(maxStage, B.boss.stage); B.live.forEach((o) => { if (o.bossAttack && !o._seen) { o._seen = true; attacks++; } }); }
      await sleep(60);
    }
    if (maxStage < 2) bad.push('boss reached damage stage ' + maxStage + ' of 2'); else log.push('ok   boss cracked and crumbled (both damage stages)');
    if (!attacks) bad.push('the boss threw no attacks'); else log.push('ok   the boss threw ' + attacks + ' attacks');
    window.SP_TEST = null;
    await until(() => $('[data-results]'), 'boss results', 20000);

    // ---- the phone as a punch sensor: TV + a pretend phone in this page
    await go('#play/training', '[data-phone]');
    $('[data-phone]').click();
    const code = await until(() => { const t = ($('[data-phone-code]') || {}).textContent || ''; return /^[A-Z0-9]{6}$/.test(t) && t; }, 'a pairing code', 20000);
    log.push('ok   TV shows pairing code ' + code);
    const off = await UI.apiQuiet('phone_link_offer', code);
    const pc = new RTCPeerConnection({ iceServers: [] });
    let ch = null, hitsBack = 0;
    pc.ondatachannel = (e) => { ch = e.channel; ch.onmessage = (m) => { if (JSON.parse(m.data).t === 'hit') hitsBack++; }; };
    await pc.setRemoteDescription({ type: 'offer', sdp: off.offer });
    await pc.setLocalDescription(await pc.createAnswer());
    await until(() => pc.iceGatheringState === 'complete', 'phone candidates', 5000).catch(() => {});
    await UI.apiQuiet('phone_link_answer', code, pc.localDescription.sdp);
    await until(() => window.SP_GAME.phone() && window.SP_GAME.phone().connected && ch && ch.readyState === 'open', 'the phone to connect', 20000);
    log.push('ok   phone connected over WebRTC');
    ch.send(JSON.stringify({ t: 'p', power: 0.7 }));
    await until(() => /Got it/.test($('[data-phone-why]').textContent) && hitsBack > 0, 'the test punch to arrive', 5000);
    log.push('ok   test punch felt by the TV, hit sent back to the phone');
    pc.close();
    await go('#remote/ab-c12x', '[data-connect]');
    if ($('[data-code]').value !== 'ABC12X') bad.push('#remote code prefill: ' + $('[data-code]').value); else log.push('ok   #remote page with the code filled in');
    $('[data-code]').value = 'ABC';
    $('[data-connect]').click();
    await until(() => /6 letters/.test($('[data-why]').textContent), 'a short code to be refused', 3000);
    log.push('ok   #remote refuses a short code');
  } catch (e) { bad.push(String(e && e.message || e)); }
  window.SP_TEST = null;
  if (errors.length) bad.push('page errors: ' + errors.join(' / '));
  bad.forEach((b) => log.push('FAIL ' + b));
  return { ok: !bad.length, log: log };
})();
