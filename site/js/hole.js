/*
 * hole.js：右下角的小黑洞
 *
 * 天上吊着的东西、蜡烛、小人和他手里的球、一颗颗台球，都能拖。
 * 离黑洞近了会发抖、朝它歪过去；太近就从手里被扯走，拉长、绕着洞转进去。在别处松手，自己回原位。
 * 点一下黑洞，吃掉的全吐出来；合上书也会复原。小人被吸进去，过几秒会自己爬回来。
 *
 * 能拖的东西由 sky.js（Sky.things()）和 doodles.js（Doodles.things）提供，每样都有：
 *   home()      原位此刻在窗口里的哪里 { x, y, angle }；那一页没翻开、那样东西收上去了，就是 null
 *   away        '' 在原位，'held' 被拿起来了，'gone' 被吸走了
 *   take(away)  改变 away，原处跟着重画
 *   art()       它的样子 { layers, cx, cy, hw, hh, string, halo }：layers 里是线条 strokes 或色块 disc
 *   above()     （台球）压在它上面的那样东西，它被吸走以后会滚下来
 *   holds()     （小人）他手里的东西，拿起小人时一起拿走
 */
(function () {
  'use strict';

  const stage = document.getElementById('stage');
  if (!stage || !window.Shapes) return;

  const { ribbon, line, grain, fit, rng } = window.Hand;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const TAU = Math.PI * 2;

  const TILT = -14 * Math.PI / 180;    // 光环斜着
  const SPIN = 13;                     // 掉进去时绕着洞转多少
  const AWAKE = 2600;                  // 鼠标停下多久以后，光环也停下（毫秒）
  const CLIMB = 4000;                  // 小人被吸进去多久以后爬回来

  /* 铅笔在纸上是石墨，出了纸，落在夜里就是粉笔；白天的雾里还是铅笔 */
  const INK = {
    paper: { line: [[47, 44, 54], 96, 178], warm: [[168, 112, 24], 110, 180] },
    night: { line: [[226, 229, 222], 90, 170], warm: [[244, 214, 150], 120, 190] },
    day: { line: [[70, 68, 80], 70, 150], warm: [[168, 112, 24], 110, 180] }
  };

  /* ───────── 零件 ───────── */

  const make = (cls, parent, tag) => {
    const el = document.createElement(tag || 'div');
    el.className = cls;
    if (parent) parent.appendChild(el); else el.setAttribute('aria-hidden', 'true');
    return el;
  };
  /* 从下到上：光环的后半圈、空中的东西、黑球和光环的前半圈 */
  const back = make('hole'), air = make('air', null, 'canvas'), front = make('hole');
  const flash = make('hole__flash', back);
  const views = [[back, false], [back, true], [front, false], [front, true]].map(([el, night]) => ({ canvas: make('', el, 'canvas'), night, near: el === front }));
  const mouth = make('hole__mouth', front);
  stage.after(back, air, front);

  const hole = window.Hole = { x: 0, y: 0, r: 20 };
  let g = null, vw = 0, vh = 0, ink = null;                  // 空中那张画布

  /* ───────── 画黑洞：六帧轮着放，光环就像在转 ───────── */

  const FRAMES = 6;
  const RINGS = [[2.35, 0.5, 1.7, 'warm'], [2.02, 0.4, 1.9, 'orange'], [2.62, 0.6, 1.2, 'outer']];      // 长半径、短半径、粗细、颜色

  function drawHole(ctx, c, frame, night, near) {
    const R = hole.r, turn = frame / FRAMES * 120;
    const tone = {
      warm: grain(ctx, [244, 196, 112], 130, 190),
      orange: grain(ctx, [239, 140, 50], 130, 190)
    };
    tone.outer = night ? tone.warm : grain(ctx, [60, 57, 70], 80, 160);
    const arc = (rx, ry, tilt, from, sweep, seed) => {
      const random = rng(seed), n = Math.max(4, Math.round(sweep / 13)), cos = Math.cos(tilt), sin = Math.sin(tilt);
      return Array.from({ length: n + 1 }, (_, i) => {
        const a = (from + sweep * i / n) * Math.PI / 180, k = 1 + (random() - 0.5) * 0.02, x = Math.cos(a) * rx * k, y = Math.sin(a) * ry * k;
        return (c + x * cos - y * sin).toFixed(1) + ',' + (c + x * sin + y * cos).toFixed(1);
      }).join(' ');
    };
    const pen = (src, weight, seed) => line(src, { weight: Math.max(0.9, weight * R / 26), unit: R / 3, wobble: R * 0.01, seed }).forEach(s => ribbon(ctx, s));
    const ring = () => {                                                       // 光环只画后半圈或前半圈
      ctx.save();
      ctx.translate(c, c);
      ctx.rotate(TILT);
      ctx.beginPath();
      ctx.rect(-4 * R, near ? 0 : -4 * R, 8 * R, 4 * R);
      ctx.clip();
      ctx.rotate(-TILT);
      ctx.translate(-c, -c);
      RINGS.forEach(([rx, ry, weight, color], i) => {
        ctx.fillStyle = tone[color];
        for (let j = 0; j < 3; j++) pen(arc(R * rx, R * ry, TILT, turn + j * 120 + i * 41, 108, 11 + i * 5 + j), weight, 3 + i);
      });
      ctx.restore();
    };

    if (!near) {
      const glow = ctx.createRadialGradient(c, c, R * 0.9, c, c, R * 3.1), rgb = night ? '244,190,110' : '40,36,48';
      glow.addColorStop(0, `rgba(${rgb},.3)`);
      glow.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, c * 2, c * 2);
      ring();
      ctx.fillStyle = tone.warm;
      pen(arc(R * 1.24, R * 1.22, 0, frame * 60 - 200, 352, 4 + frame), 1.8, 4);
      ctx.fillStyle = tone.orange;
      pen(arc(R * 1.13, R * 1.12, 0, frame * 60 - 150, 352, 9 + frame), 1.5, 5);
      return;
    }
    ctx.fillStyle = night ? '#050407' : '#131118';
    ctx.beginPath();
    for (let i = 0; i <= 48; i++) { const a = i / 48 * TAU, k = R * (1 + Math.sin(a * 3 + 1) * 0.015); ctx.lineTo(c + Math.cos(a) * k, c + Math.sin(a) * k); }
    ctx.fill();
    ring();
  }

  let frame = 0;
  function show() {
    for (const v of views) {
      v.ctx.clearRect(0, 0, v.size, v.size);
      v.ctx.drawImage(v.frames[frame], 0, 0, v.size, v.size);
    }
  }

  /* 有人在动鼠标、有东西在飞，光环才转；看书的时候它不闹 */
  let timer = 0, awakeUntil = 0;
  function wake() {
    if (calm.matches) return;
    awakeUntil = performance.now() + AWAKE;
    if (!timer) timer = setInterval(step, 140);
  }
  function step() {
    if (performance.now() > awakeUntil && !flights.length) { clearInterval(timer); timer = 0; return; }
    frame = (frame + 1) % FRAMES;
    show();
  }

  /* ───────── 拿起来 ───────── */

  const flights = [];                  // 空中的东西
  const belly = [];                    // 吃掉的
  let press = null;                    // 手指或鼠标按着的 { id, flight, thing, x, y, dx, dy }
  let zone = null, flare = 0, climbing = 0;

  const things = () => [...(window.Doodles ? window.Doodles.things : []), ...(window.Sky ? window.Sky.things() : [])];

  /* 这一点上有什么能拿。小的优先，免得球被小人挡住 */
  function find(x, y, finger) {
    const pad = finger ? 9 : 3;
    let best = null, size = Infinity;
    const test = (at, art, thing, flight) => {
      const hw = Math.max(art.hw + pad, finger ? 20 : 12), hh = Math.max(art.hh + pad, finger ? 20 : 12);
      if (Math.abs(x - at.x) < hw && Math.abs(y - at.y) < hh && hw * hh < size) { size = hw * hh; best = { thing, flight, at }; }
    };
    for (const f of flights) if (f.mode === 'back' || f.mode === 'play') test({ x: f.px, y: f.py }, f.art, f.thing, f);
    for (const thing of things()) if (!thing.away) { const at = thing.home(); if (at) test(at, thing.art(), thing); }
    return best;
  }

  function lift(thing, mode) {
    const held = thing.holds && thing.holds(), loose = held && flights.find(f => f.thing === held && f.mode !== 'fall');
    if (loose) land(loose);                                                    // 球正抛在空中，先落回他手里
    const at = thing.home(), art = thing.art();
    const f = { thing, art, mode, at, x: at.x, y: at.y, px: at.x, py: at.y, vx: 0, vy: 0, angle: at.angle, scale: 1, t: 0, near: 0, fall: 0, swirl: 0.25, reach: 1 };
    thing.take('held');
    flights.push(f);
    window.Book.run(tick);
    return f;
  }
  function remove(f) { const i = flights.indexOf(f); if (i >= 0) flights.splice(i, 1); }
  function land(f) {
    remove(f);
    settleAbove(f.thing, '');
  }
  /* 放回或拿走一样东西；要是它上面还压着别的，那一样就滚下来，或者被顶回去 */
  function settleAbove(thing, away) {
    const top = thing.above && thing.above(), was = top && !top.away && top.home();
    thing.take(away);
    const now = was && top.home();
    if (!now || calm.matches || Math.hypot(now.x - was.x, now.y - was.y) < 1) return;
    const f = lift(top, 'back');
    Object.assign(f, { x: was.x, y: was.y, from: { x: was.x, y: was.y, angle: was.x < now.x ? -2.4 : 2.4, scale: 1 }, at: now, time: 360 });
  }
  function letGo() {
    if (press && press.flight && press.flight.mode === 'held') send(press.flight);
    press = null;
    stage.classList.remove('is-holding');
    window.Book.hold(false);
  }
  /* 送回原位。吊着的还带着松手时的那股劲 */
  function send(f) {
    const to = f.thing.home() || f.at;
    if (calm.matches) { land(f); return; }
    Object.assign(f, { mode: 'back', t: 0, near: 0, fall: 0, vx: clamp(f.vx * 300, -500, 500), vy: 0, from: { x: f.x, y: f.y, angle: f.angle, scale: f.scale }, at: to });
    f.time = clamp(Math.hypot(f.x - to.x, f.y - to.y) * 1.1, 240, 640);
  }

  stage.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || press || e.target.closest('a, button, input, textarea, select')) return;
    const hit = find(e.clientX, e.clientY, e.pointerType !== 'mouse');
    if (!hit) return;
    e.stopImmediatePropagation();                                              // 别让书以为要翻页；要是只点了一下，松手时再告诉它
    press = { id: e.pointerId, down: e, finger: e.pointerType !== 'mouse', thing: hit.thing, flight: hit.flight, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, dx: hit.at.x - e.clientX, dy: hit.at.y - e.clientY, moved: false };
    window.Book.hold(true);
  }, true);
  /* 拿着东西时，浏览器别去滚动、选中文字 */
  for (const type of ['touchstart', 'mousedown']) stage.addEventListener(type, e => { if (press) e.preventDefault(); }, { passive: false });

  window.addEventListener('pointermove', e => {
    wake();
    if (!press) { if (e.pointerType === 'mouse') hover(e); return; }
    if (e.pointerId !== press.id) return;
    press.x = e.clientX;
    press.y = e.clientY;
    const dx = e.clientX - press.x0, dy = e.clientY - press.y0;
    if (press.moved || Math.hypot(dx, dy) < (press.finger ? 8 : 5)) return;
    if (press.finger && e.timeStamp - press.down.timeStamp < 140 && Math.abs(dx) > Math.abs(dy) * 1.8) {       // 手指飞快地横着一划，是想翻页
      const { down } = press;
      letGo();
      window.Book.begin(down);
      return;
    }
    press.moved = true;
    const f = flights.includes(press.flight) ? press.flight : press.thing.away || !press.thing.home() ? null : lift(press.thing, 'held');
    if (!f) { letGo(); return; }
    Object.assign(f, { mode: 'held', t: 0 });
    press.flight = f;
    stage.classList.add('is-holding');
    try { stage.setPointerCapture(e.pointerId); } catch (_) { /* 指针已经离开 */ }
    window.Book.run(tick);
  });
  for (const type of ['pointerup', 'pointercancel']) {
    window.addEventListener(type, e => {
      if (!press || e.pointerId !== press.id) return;
      const tapped = type === 'pointerup' && !press.moved;
      letGo();
      if (tapped) window.Book.tap(e);
    });
  }

  /* 鼠标移上去：变成小手，页面上的东西还会动一下 */
  let over = null;
  function hover(e) {
    const hit = e.buttons || !stage.contains(e.target) || e.target.closest('a, button') ? null : find(e.clientX, e.clientY, false);
    stage.classList.toggle('is-over-thing', !!hit);
    const thing = hit && hit.thing;
    if (thing === over) return;
    over = thing;
    if (thing && thing.page && !calm.matches && !flights.some(f => f.thing.page === thing.page)) lift(thing, 'play');
  }

  /* ───────── 掉进去 ───────── */

  /*
   * 自由落体：线条上的每一点各掉各的，离得近的先到，越近转得越快，所以会被真的拉长。
   * k 是掉了多少（0 到 1），reach 是最远那一点的距离。结果放在 ox, oy；oz 是离洞的距离剩下几成。
   */
  let ox = 0, oy = 0, oz = 1;
  function drop(x, y, k, reach, swirl) {
    const dx = x - hole.x, dy = y - hole.y, d = Math.hypot(dx, dy) || 0.01;
    const rest = Math.pow(d, 1.5) - k * Math.pow(reach, 1.5), e = rest > 0 ? Math.pow(rest, 2 / 3) : 0;
    const a = Math.atan2(dy, dx) + swirl * SPIN * Math.sqrt(hole.r) * Math.max(0, 1 / Math.sqrt(Math.max(e, hole.r * 0.35)) - 1 / Math.sqrt(d));
    ox = hole.x + Math.cos(a) * e;
    oy = hole.y + Math.sin(a) * e;
    oz = e / d;
  }

  /* 这样东西朝黑洞的那一侧，离洞还有多远 */
  function gap(f) {
    const dx = hole.x - f.x, dy = hole.y - f.y, d = Math.hypot(dx, dy) || 1, hw = f.art.hw * f.scale, hh = f.art.hh * f.scale;
    const half = 1 / Math.hypot(dx / d / hw, dy / d / hh);
    f.reach = d + Math.hypot(hw, hh);
    return d - half * 0.7;
  }

  /* 线条加密：绕着洞急转弯的时候才不会变成折线 */
  function finer(s) {
    const n = s.x.length, m = (n - 1) * 5 + 1, out = { x: new Float32Array(m), y: new Float32Array(m), w: new Float32Array(m), at: null, length: s.length };
    for (let i = 0; i < m; i++) {
      const a = Math.min(n - 1, Math.floor(i / 5)), b = Math.min(n - 1, a + 1), t = i / 5 - a;
      for (const key of ['x', 'y', 'w']) out[key][i] = s[key][a] + (s[key][b] - s[key][a]) * t;
    }
    return out;
  }

  function swallow(f) {
    f.art = { ...f.art, layers: f.art.layers.map(l => l.strokes ? { ...l, strokes: l.strokes.map(finer) } : l) };
    Object.assign(f, { mode: 'fall', t: 0, from: f.fall, time: 1100 + Math.min(f.reach, 200) * 2, snapped: !f.art.string });
    if (f.snapped) settleAbove(f.thing, 'gone');
    if (press && press.flight === f) letGo();
  }
  function gulp(f) {
    remove(f);
    if (f.thing.away !== 'gone') f.thing.take('gone');
    belly.push(f.thing);
    if (f.thing.climbs) climbing = setTimeout(() => climb(f.thing), CLIMB);
    mouth.classList.add('is-full');
  }
  const forget = thing => { const i = belly.indexOf(thing); if (i >= 0) belly.splice(i, 1); mouth.classList.toggle('is-full', belly.length > 0); };

  /* ───────── 吐出来 ───────── */

  function spit() {
    clearTimeout(climbing);
    wake();
    /* 先吐小人，再吐他的球，球才有手可以回 */
    const list = belly.splice(0).sort((a, b) => (b.climbs || 0) - (a.climbs || 0));
    mouth.classList.remove('is-full');
    flare = Math.max(flare, list.length ? 1 : 0.45);
    list.forEach((thing, i) => {
      const at = thing.tossed ? null : thing.home();
      if (!at && !thing.tossed || calm.matches) { thing.take(''); return; }
      throwBack(thing, i * 120);
    });
    window.Book.run(tick);
  }
  function throwBack(thing, wait) {
    const at = thing.home() || null;
    const f = { thing, art: thing.art(), mode: 'out', at, x: hole.x, y: hole.y, px: hole.x, py: hole.y, vx: 0, vy: 0, angle: 0, scale: 0, t: -wait, near: 0, fall: 0, swirl: 0.25, reach: 1, side: flights.length % 2 ? 1 : -1 };
    flights.push(f);
  }
  mouth.addEventListener('click', spit);

  /* 小人自己爬回来 */
  function climb(thing) {
    climbing = 0;
    if (!belly.includes(thing)) return;
    forget(thing);
    const at = thing.home();
    if (!at || calm.matches) { thing.take(''); return; }
    flights.push({ thing, art: thing.art(), mode: 'climb', at, x: hole.x, y: hole.y, px: hole.x, py: hole.y, vx: 0, vy: 0, angle: 0, scale: 1, t: 0, near: 0, fall: 0, swirl: 0.25, reach: 1 });
    wake();
    window.Book.run(tick);
  }

  /* ───────── 每一帧 ───────── */

  function move(f, dt) {
    f.t += dt;
    const { art, at } = f, knot = art.string;

    if (f.mode === 'held') {
      const k = 1 - Math.exp(-dt / 26), x = press.x + press.dx, y = press.y + press.dy;
      const bigger = press.finger ? clamp(17 / Math.max(art.hw, art.hh), 1.15, 2) : 1.1;         // 用手指拿的放大一点，才不会全被挡住
      f.vx += ((x - f.x) / Math.max(dt, 8) - f.vx) * k;
      f.x += (x - f.x) * k;
      f.y += (y - f.y) * k;
      f.scale += (bigger - f.scale) * (1 - Math.exp(-dt / 80));
      /* 吊着的，朝线拉的方向转；别的，随着手的快慢微微歪 */
      const taut = knot ? Math.hypot(f.x - knot.x, f.y) / knot.length : 0;
      const toward = Math.sign(hole.x - f.x) * f.near * f.near * 0.45;          // 离洞近了，朝它歪过去
      const lean = knot ? clamp(Math.atan2(knot.x - f.x, f.y), -1.2, 1.2) * smooth((taut - 0.8) / 0.25) : clamp(f.vx * 0.16, -0.35, 0.35);
      f.angle += (lean + toward - f.angle) * (1 - Math.exp(-dt / 90));

      const left = gap(f), close = Math.max(hole.r * 1.7, 22), far = Math.max(hole.r * 5.2, 84);
      f.near = clamp((far - left) / (far - close), 0, 1);
      if (left < close) {
        swallow(f);
        if (!calm.matches) return true;
        flare = 1;
        gulp(f);
        return false;
      }
      const pull = f.near * f.near, shake = calm.matches ? 0 : pull * 4;
      f.px = f.x + (hole.x - f.x) * pull * 0.12 + (Math.random() - 0.5) * shake;
      f.py = f.y + (hole.y - f.y) * pull * 0.12 + (Math.random() - 0.5) * shake;
      f.fall = calm.matches ? 0 : pull * f.near * 0.15;
      f.swirl = 0.08;
      flare = Math.max(flare, pull * 0.45);
      return true;
    }

    if (f.mode === 'fall') {
      const u = Math.min(1, f.t / f.time);
      f.fall = f.from + (1.01 - f.from) * Math.pow(u, 1.6);
      f.swirl = 0.08 + 0.92 * smooth(f.t / 520);
      if (!f.snapped && u > 0.45) { f.snapped = true; f.thing.take('gone'); f.thing.push((hole.x > knot.x ? -1 : 1) * 46); }       // 线断了，剩下那截弹回去
      flare = Math.max(flare, smooth((u - 0.25) / 0.5));
      if (u > 0.62 && !f.felt) { f.felt = true; stage.dispatchEvent(new CustomEvent('hole:gulp')); }
      if (u < 1) return true;
      gulp(f);
      return false;
    }

    if (f.mode === 'back') {
      const { from } = f, u = Math.min(1, f.t / f.time);
      if (knot) {                                                              // 被线拽回去，过头一点再荡回来
        for (let left = dt / 1000; left > 0; left -= 0.016) {
          const s = Math.min(left, 0.016);
          f.vx += ((at.x - f.x) * 95 - f.vx * 11) * s;
          f.vy += ((at.y - f.y) * 95 - f.vy * 11) * s;
          f.x += f.vx * s;
          f.y += f.vy * s;
        }
        f.angle += (at.angle - f.angle) * (1 - Math.exp(-dt / 110));
        f.scale += (1 - f.scale) * (1 - Math.exp(-dt / 110));
        if (Math.hypot(f.x - at.x, f.y - at.y) < 0.8 && Math.hypot(f.vx, f.vy) < 14 || f.t > 1600) { land(f); return false; }
      } else {
        const e = smooth(u);
        f.x = from.x + (at.x - from.x) * e;
        f.y = from.y + (at.y - from.y) * e - Math.sin(Math.PI * e) * Math.min(46, f.time * 0.07);
        f.angle = from.angle * (1 - e);
        f.scale = from.scale + (1 - from.scale) * e;
        if (u === 1) { land(f); return false; }
      }
    }

    if (f.mode === 'play') {                                                   // 鼠标刚碰到：球往上抛一下，别的左右晃一晃
      const u = f.t / 560, home = f.thing.home() || at;
      if (u >= 1) { land(f); return false; }
      if (f.thing.tossed) { f.x = home.x; f.y = home.y - Math.sin(Math.PI * u) * art.hh * 2.4; } else {
        f.angle = 0.13 * Math.sin(f.t * 0.024) * Math.exp(-f.t / 190);
        f.x = home.x + Math.sin(f.angle) * art.hh;
        f.y = home.y;
      }
    }

    if (f.mode === 'out') {
      if (f.t < 0) { f.scale = 0; return true; }
      const to = f.thing.home() || f.at;
      if (!to) { if (f.t > 700) { land(f); return false; } f.scale = 0; return true; }                        // 球在等小人先回到页上
      const dist = Math.hypot(to.x - hole.x, to.y - hole.y), u = Math.min(1, f.t / (760 + dist * 0.6)), e = 1 - Math.pow(1 - u, 2.4);
      const mx = (hole.x + to.x) / 2, my = Math.min(hole.y, to.y) - dist * 0.22 - 40;                           // 抛物线的顶点
      f.x = (1 - e) * (1 - e) * hole.x + 2 * e * (1 - e) * mx + e * e * to.x;
      f.y = (1 - e) * (1 - e) * hole.y + 2 * e * (1 - e) * my + e * e * to.y;
      f.scale = smooth(u / 0.3);
      f.angle = to.angle + (1 - e) * (1 - e) * 7 * f.side;
      f.dash = u < 0.55 ? 1 - u / 0.55 : 0;
      if (u === 1) { land(f); if (f.thing.push) f.thing.push((to.x > hole.x ? 1 : -1) * 34); return false; }
    }

    if (f.mode === 'climb') {                                                  // 先露出头发和眼睛，左右看看，再爬出来
      const up = f.t < 600 ? 0.36 * smooth(f.t / 600) : f.t < 1500 ? 0.36 : 0.36 + 0.64 * smooth((f.t - 1500) / 620);
      f.flip = f.t > 850 && f.t < 1250;
      f.angle = f.t > 1500 ? Math.sin(f.t * 0.022) * 0.07 : 0;
      f.x = hole.x;
      f.y = hole.y + art.hh * (1 - 2 * up);
      if (f.t > 2140) Object.assign(f, { mode: 'hop', t: 0, flip: at.x < hole.x });
    }
    if (f.mode === 'hop') {                                                    // 一蹦一蹦走回去
      const to = f.thing.home() || at, y0 = hole.y - art.hh, dist = Math.hypot(to.x - hole.x, to.y - y0), n = clamp(Math.round(dist / 64), 2, 9), u = Math.min(1, f.t / (n * 270));
      f.x = hole.x + (to.x - hole.x) * u;
      f.y = y0 + (to.y - y0) * u - Math.abs(Math.sin(Math.PI * n * u)) * 17;
      f.angle = Math.sin(Math.PI * n * u) * 0.09;
      if (u === 1) { land(f); return false; }
    }

    f.px = f.x;
    f.py = f.y;
    return true;
  }

  function tick(dt) {
    if (!air.width) g = fit(air, vw, vh);                                      // 有东西飞起来才铺开这张大画布，用完就收
    zone = zones();
    flare *= Math.exp(-dt / 260);
    let top = false;
    g.clearRect(0, 0, vw, vh);
    for (const f of flights.slice()) if (move(f, dt)) { draw(f); top = top || f.mode === 'climb'; }
    air.style.zIndex = top ? 1 : '';                                           // 爬出来的时候，人在洞口前面
    flash.style.opacity = Math.min(1, flare).toFixed(3);
    back.style.scale = front.style.scale = 1 + flare * 0.1;
    if (flights.length) { air.style.display = 'block'; awakeUntil = Math.max(awakeUntil, performance.now() + 600); return true; }
    air.style.display = 'none';
    air.width = air.height = 0;
    if (flare > 0.01) return true;
    flare = 0;
    flash.style.opacity = 0;
    back.style.scale = front.style.scale = '';
    return false;
  }

  /* ───────── 画空中的东西 ───────── */

  /* 窗口分成两块：书的轮廓里和外面，两边用的笔不一样 */
  function zones() {
    const points = window.Book.outline(), inside = new Path2D(), outside = new Path2D(), open = night > 0.5;
    points.forEach(([x, y], i) => { inside[i ? 'lineTo' : 'moveTo'](x, y); outside[i ? 'lineTo' : 'moveTo'](x, y); });
    inside.closePath();
    outside.closePath();
    outside.rect(-50, -50, vw + 100, vh + 100);
    const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
    return { inside, outside, open, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], inner: open ? ink.paper : ink.night, outer: open ? ink.night : ink.day };
  }

  /* 一笔线条搬到空中：转、放大，近了还要被拉长 */
  function carry(s, f, place, box) {
    const n = s.x.length, out = s.out || (s.out = { x: new Float32Array(n), y: new Float32Array(n), w: new Float32Array(n), at: s.at, length: s.length });
    for (let i = 0; i < n; i++) {
      place(s.x[i], s.y[i]);
      out.x[i] = ox;
      out.y[i] = oy;
      out.w[i] = s.w[i] * Math.min(1.25, f.scale) * (0.35 + 0.65 * oz);
      if (ox < box[0]) box[0] = ox;
      if (ox > box[2]) box[2] = ox;
      if (oy < box[1]) box[1] = oy;
      if (oy > box[3]) box[3] = oy;
    }
    return out;
  }

  function draw(f) {
    if (f.scale < 0.02) return;
    const { art } = f, cos = Math.cos(f.angle) * f.scale, sin = Math.sin(f.angle) * f.scale, flip = f.flip ? -1 : 1, bent = f.fall > 0;
    const pull = (x, y) => { if (bent) drop(x, y, f.fall, f.reach, f.swirl); else { ox = x; oy = y; oz = 1; } };
    const place = (x, y) => { const dx = (x - art.cx) * flip, dy = y - art.cy; pull(f.px + dx * cos - dy * sin, f.py + dx * sin + dy * cos); };
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    const layers = [];

    if (art.string && !f.snapped && f.mode !== 'out') layers.push({ strokes: [carry(string(f, cos, sin), { scale: 1 }, pull, box)], alpha: art.string.alpha });
    for (const { strokes, disc, color, warm, alpha } of art.layers) {
      if (strokes) { layers.push({ strokes: strokes.map(s => carry(s, f, place, box)), warm, alpha }); continue; }
      const rim = [];
      for (let i = 0; i < 48; i++) {
        place(disc[0] + Math.cos(i / 48 * TAU) * disc[2], disc[1] + Math.sin(i / 48 * TAU) * disc[2]);
        rim.push(ox, oy);
        box[0] = Math.min(box[0], ox); box[1] = Math.min(box[1], oy); box[2] = Math.max(box[2], ox); box[3] = Math.max(box[3], oy);
      }
      layers.push({ rim, color });
    }
    if (f.dash > 0) layers.push({ strokes: dashes(f), alpha: 0.6 * f.dash });

    g.save();
    if (f.mode === 'climb') { g.beginPath(); g.rect(0, 0, vw, hole.y + 1); g.clip(); }
    const [x0, y0, x1, y1] = zone.box;
    if (box[2] > x0 && box[0] < x1 && box[3] > y0 && box[1] < y1) {
      g.save();
      g.clip(zone.inside);
      if (zone.open && f.mode !== 'play') { g.translate(3, 6); ply(layers, null, 0.1); g.translate(-3, -6); }       // 拿起来以后，纸上有一点影子
      ply(layers, zone.inner, 1);
      g.restore();
      g.clip(zone.outside, 'evenodd');
    }
    if (art.halo && zone.open) {
      const r = art.halo.r * f.scale, glow = g.createRadialGradient(f.px, f.py, 0, f.px, f.py, r), left = art.halo.alpha * (1 - f.fall);
      glow.addColorStop(0, `rgba(${art.halo.rgb},${Math.max(0, left).toFixed(3)})`);
      glow.addColorStop(1, `rgba(${art.halo.rgb},0)`);
      g.globalAlpha = 1;
      g.fillStyle = glow;
      g.fillRect(f.px - r, f.py - r, r * 2, r * 2);
    }
    ply(layers, zone.outer, 1);
    g.restore();
    g.globalAlpha = 1;
  }

  /* 用这一块地方的笔，把几层画上去；pens 为空时画的是影子 */
  function ply(layers, pens, strength) {
    for (const { strokes, rim, color, warm, alpha } of layers) {
      g.globalAlpha = (pens ? alpha == null ? 1 : alpha : 1) * strength;
      if (rim) {
        g.fillStyle = pens ? color : '#1b1823';
        g.beginPath();
        for (let i = 0; i < rim.length; i += 2) g.lineTo(rim[i], rim[i + 1]);
        g.fill();
      } else {
        g.fillStyle = pens ? (warm ? pens.warm : pens.line) : '#1b1823';
        for (const s of strokes) ribbon(g, s);
      }
    }
  }

  /* 吊着的线：拉直了是直的，松了就垂下来 */
  function string(f, cos, sin) {
    const { x, length, knot: [kx, ky] } = f.art.string, n = 70;
    const ex = f.px + kx * cos - ky * sin, ey = f.py + kx * sin + ky * cos, slack = Math.sqrt(Math.max(0, length * length - (ex - x) ** 2 - ey * ey)) * 0.55;
    const s = f.line || (f.line = { x: new Float32Array(n), y: new Float32Array(n), w: new Float32Array(n).fill(0.95), at: null, length: 1 });
    const mx = (x + ex) / 2, my = ey / 2 + slack;
    for (let i = 0; i < n; i++) {
      const q = (1 - i / (n - 1)) ** 3, t = 1 - q;                             // 靠近图案的那头点密一些，弯起来才顺
      s.x[i] = q * q * x + 2 * q * t * mx + t * t * ex;
      s.y[i] = q * q * -6 + 2 * q * t * my + t * t * ey;
    }
    return s;
  }

  /* 吐出来时身后的三道速度线 */
  function dashes(f) {
    const dx = f.x - (f.ox == null ? hole.x : f.ox), dy = f.y - (f.oy == null ? hole.y : f.oy), d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
    f.ox = f.x;
    f.oy = f.y;
    const size = Math.max(f.art.hw, f.art.hh) * f.scale;
    return [-1, 0, 1].flatMap(k => {
      const x = f.x - uy * k * size * 0.7, y = f.y + ux * k * size * 0.7, a = size * 1.3 + 4, b = a + (k ? 11 : 20);
      return line(`${x - ux * a},${y - uy * a} ${x - ux * b},${y - uy * b}`, { weight: 1.3, unit: 4, wobble: 0, seed: 3 });
    });
  }

  /* ───────── 跟着书走 ───────── */

  let night = 0;                       // 0 是合着书的白天，1 是翻开后的夜里
  function dusk() {
    views[0].canvas.style.opacity = 1 - night;
    views[1].canvas.style.opacity = views[3].canvas.style.opacity = night;
  }

  stage.addEventListener('book:layout', e => {
    const { w, h, spread } = e.detail;
    clearTimeout(climbing);
    flights.length = belly.length = 0;
    mouth.classList.remove('is-full');
    if (press) { press.flight = null; letGo(); }

    vw = stage.clientWidth;
    vh = stage.clientHeight;
    const side = (vw - (spread ? 2 * w : w)) / 2, foot = (vh - h) / 2;
    if (side >= 60) Object.assign(hole, { x: vw - side / 2, y: vh * 0.85, r: Math.min(30, 22 * Math.min(side / 146, 1.35)) });
    else { hole.r = clamp(foot * 0.34, 10, 20); hole.x = vw - hole.r * 3.2 - 10; hole.y = vh - foot / 2; }        // 两边挂不下，就待在书页下面的边上

    air.style.display = 'none';
    air.width = air.height = 0;
    const pen = air.getContext('2d');
    ink = {};
    for (const place in INK) ink[place] = { line: grain(pen, ...INK[place].line), warm: grain(pen, ...INK[place].warm) };

    const size = Math.ceil(hole.r * 6.4);
    for (const v of views) {
      v.size = size;
      v.ctx = fit(v.canvas, size, size);
      v.canvas.style.left = v.canvas.style.top = -size / 2 + 'px';
      v.frames = Array.from({ length: FRAMES }, (_, k) => {
        const canvas = document.createElement('canvas');
        drawHole(fit(canvas, size, size), size / 2, k, v.night, v.near);
        return canvas;
      });
    }
    back.style.translate = front.style.translate = `${hole.x}px ${hole.y}px`;
    flash.style.width = flash.style.height = hole.r * 8.6 + 'px';
    const reach = Math.max(hole.r * 1.9, 22);
    mouth.style.width = mouth.style.height = reach * 2 + 'px';
    show();
    dusk();
  });

  stage.addEventListener('book:open', e => {
    night = e.detail;
    dusk();
    if (night > 0.03 && night < 0.97) settle(f => !f.thing.page);
  });
  stage.addEventListener('book:lift', () => settle(f => f.thing.page));

  /* 书动了：空中的先放回去，正往洞里掉的不管 */
  function settle(which) {
    for (let f; (f = flights.find(it => it.mode !== 'fall' && which(it)));) {
      if (press && press.flight === f) { press.flight = null; letGo(); }
      land(f);
    }
  }

  /* 收上去看不见的、合上书以后的，悄悄复原 */
  stage.addEventListener('book:rest', e => {
    for (const thing of belly.slice()) if (thing.page ? !e.detail.view : thing.stowed()) { forget(thing); thing.take(''); }
    wake();
  });
})();
