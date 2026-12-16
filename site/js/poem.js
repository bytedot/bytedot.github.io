/*
 * poem.js：第 2 页的诗
 *
 * 手机（含平板）：直接显示整首诗。
 * 电脑：滚轮向下，铅笔一笔一笔写出来；滚轮向上，橡皮从后往前擦掉。
 * 写到闪电、海浪、太阳、流星的那几节，铅笔会顺手在旁边画一个小图，也一样能擦掉。
 *
 * 整首诗被排成一条时间线：每一笔是一段，笔尖离开纸面移动也是一段。
 * now 是当前写到时间线的哪里，滚轮只是在推 want，now 跟着它走。
 */
(function () {
  'use strict';

  const page = document.getElementById('poem');
  const stage = document.getElementById('stage');
  if (!page || !window.Shapes) return;

  const WHEEL_TOTAL = 5200;       // 写完整首诗大约要滚多少（一格滚轮约 100）
  const FASTEST = 9500;           // 滚得再快，写完全诗也至少要这么多毫秒，不然看不清笔在写
  const SOFT = 58;                // 橡皮前面有多长一段是半擦掉的
  const ASIDES = { 1: 'bolt', 2: 'wave', 3: 'sun', 4: 'meteor' };     // 第几节（从 0 数）旁边画什么，线条在 shapes.js

  const body = page.querySelector('.page__body');
  const source = page.querySelector('.poem');

  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  /* 是手机还是电脑？ */
  function isPhone() {
    const ua = navigator.userAgent;
    if (navigator.userAgentData && navigator.userAgentData.mobile) return true;
    if (/Android|iPhone|iPad|iPod|HarmonyOS|Mobile/i.test(ua)) return true;
    return /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;      // 新款 iPad 自称是 Mac
  }
  const phone = isPhone();

  /* 诗的文字留在页面里给读屏和搜索引擎，眼睛看到的是画布 */
  const stanzas = Array.from(source.querySelectorAll('p'), p =>
    Array.from(p.childNodes).filter(n => n.nodeType === Node.TEXT_NODE).map(n => n.textContent.trim()).filter(Boolean));
  const text = document.createElement('div');
  text.className = 'sr-only';
  text.append(...source.childNodes);
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  source.append(text, canvas);
  if (!phone) page.style.touchAction = body.style.touchAction = 'none';

  let ctx = null, w = 0, h = 0, unit = 1;
  let bands = [];                  // 每行诗一张小画布，旁边的小图也各占一张
  let line = [];                   // 时间线
  let total = 1, now = 0, want = 0;
  let erasing = false, rub = 0, soft = 0;
  let idle = 0, active = false;

  /* ───────── 排版 ───────── */

  function build(detail) {
    const done = total > 1 ? now / total : 0;
    w = detail.w;
    h = detail.h;
    const spacing = 0.35, gap = 0.6;
    const rows = stanzas.flat(), breaks = stanzas.length - 1;
    const left = w * (detail.spread ? 0.125 : 0.085), right = w * (detail.spread ? 0.085 : 0.05);
    const top = h * (phone && h < 460 ? 0.06 : 0.07), bottom = h * 0.075;
    const widest = Math.max(...rows.map(t => Hand.measure(t, spacing)));
    const steps = rows.length - 1 + breaks * gap;
    unit = Math.min((w - left - right) / widest, 1.5);
    let pitch = ((h - top - bottom) / unit - 24) / steps;
    if (pitch < 21.5) {
      pitch = 21.5;
      if (!phone) unit = (h - top - bottom) / (24 + steps * pitch);    // 电脑上滚轮要用来写字，所以必须一页放得下
    }
    pitch = Math.min(pitch, 29);
    const tall = (24 + steps * pitch) * unit;
    const height = Math.max(h, Math.ceil(top + tall + bottom));
    const y0 = top + 16.5 * unit + Math.max(0, (height - top - bottom - tall) * 0.4);

    ctx = Hand.fit(canvas, w, height);
    bands = [];
    line = [];
    let at = 0, px = 0, py = 0, row = 0;
    const weight = Math.max(1.05, unit * 1.02);

    /* 把几笔接到时间线后面 */
    function add(strokes, top, height) {
      const band = { top: Math.floor(top), height: Math.ceil(height), strokes: [], state: 'empty' };
      strokes.forEach((stroke, i) => {
        const far = Math.hypot(stroke.x[0] - px, stroke.y[0] - py) / unit;
        if (line.length) {
          const cost = i ? 1 + far * 0.36 : 9 + far * 0.2;             // 抬笔移动比写字快；换行时笔要回到行首
          line.push({ from: at, to: at += cost, ax: px, ay: py, bx: stroke.x[0], by: stroke.y[0], hop: clamp(far / 12, 0.25, 1) });
        }
        const item = { from: at, to: at += stroke.length / unit, stroke };
        line.push(item);
        band.strokes.push(item);
        px = stroke.x[stroke.x.length - 1];
        py = stroke.y[stroke.y.length - 1];
      });
      bands.push(band);
    }

    /* 小图排在每节最短的末行后面，上下对齐成一列 */
    const size = 30 * unit;
    const aside = left + (10 + Math.max(...stanzas.filter((_, g) => ASIDES[g]).map(s => Hand.measure(s[s.length - 1], spacing)))) * unit;
    stanzas.forEach((stanza, g) => {
      let y = 0;
      for (const words of stanza) {
        y = y0 + (row + g * gap) * pitch * unit;
        add(Hand.layout(words, { x: left, y, unit, weight, spacing, seed: 1951 + row * 7 }), y - 20 * unit, 30 * unit);
        row++;
      }
      if (!ASIDES[g]) return;
      y -= 16 * unit;
      add(window.Shapes[ASIDES[g]].flatMap((src, i) => Hand.line(src, { x: aside, y, scale: size / 100, weight, unit: size / 24, wobble: size * 0.004, seed: 4 + g + i })), y - 4, size + 8);
    });
    total = at;
    if (phone) {
      Hand.draw(ctx, bands.flatMap(b => b.strokes.map(s => s.stroke)));
      bands = [];
      return;
    }
    for (const band of bands) {
      band.canvas = document.createElement('canvas');
      band.ctx = Hand.fit(band.canvas, w, band.height);
      band.ctx.translate(0, -band.top);
      band.ctx.fillStyle = Hand.graphite(band.ctx);
    }
    now = want = done * total;
    crumbs.length = 0;
    paint();
    shine();
  }

  /* 诗写得越多，周围越亮，第 1 页的烛火也越旺 */
  function shine() {
    window.Book.light(now / total);
    stage.dispatchEvent(new CustomEvent('poem:progress', { detail: now / total }));
  }

  /* ───────── 画 ───────── */

  function paintBand(band, full) {
    const c = band.ctx;
    c.clearRect(0, band.top, w, band.height);
    for (const item of band.strokes) {
      if (!full && item.from >= now) break;
      const near = soft > 0.02 ? clamp((now - (item.from + item.to) / 2) / (SOFT * soft), 0, 1) : 1;
      c.globalAlpha = full ? 1 : near;
      Hand.ribbon(c, item.stroke, full || item.to <= now ? null : (now - item.from) * unit);
    }
    c.globalAlpha = 1;
  }

  function paint() {
    const reach = now - SOFT * soft;
    ctx.clearRect(0, 0, w, canvas.height);
    for (const band of bands) {
      const a = band.strokes[0].from, b = band.strokes[band.strokes.length - 1].to;
      const state = now <= a ? 'empty' : reach >= b ? 'full' : 'part';
      if (state === 'part' || state !== band.state) paintBand(band, state === 'full');
      band.state = state;
      if (state !== 'empty') ctx.drawImage(band.canvas, 0, band.top, w, band.height);
    }
    drawCrumbs();
  }

  /* 橡皮屑 */
  const crumbs = [];
  function shed(x, y, random) {
    crumbs.push({
      x: x + (random() - 0.5) * 16 * unit, y: y + (random() - 0.2) * 9 * unit,
      vx: (random() - 0.25) * 0.09, vy: (0.2 + random()) * 0.05,
      a: random() * 6.28, r: (1.1 + random() * 1.5) * unit, age: 0, life: 1100 + random() * 900
    });
    if (crumbs.length > 70) crumbs.shift();
  }
  function moveCrumbs(dt) {
    for (const c of crumbs) {
      c.age += dt;
      const k = Math.exp(-c.age / 130);
      c.x += c.vx * dt * k * 3;
      c.y += c.vy * dt * k * 3;
    }
    while (crumbs.length && crumbs[0].age > crumbs[0].life) crumbs.shift();
  }
  function drawCrumbs() {
    if (!crumbs.length) return;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#6f6b79';
    for (const c of crumbs) {
      ctx.globalAlpha = 0.75 * clamp((c.life - c.age) / 450, 0, 1);
      ctx.lineWidth = 0.95 * unit;
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, c.a, c.a + 1.7);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /* 笔尖此刻在哪：{x, y, up}，up 是抬起的程度 */
  function tip(t) {
    let lo = 0, hi = line.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (line[mid].to < t) lo = mid + 1; else hi = mid; }
    const it = line[lo];
    const f = clamp((t - it.from) / (it.to - it.from || 1), 0, 1);
    if (!it.stroke) {
      const e = f * f * (3 - 2 * f);
      return { x: it.ax + (it.bx - it.ax) * e, y: it.ay + (it.by - it.ay) * e, up: it.hop * Math.sin(Math.PI * f) };
    }
    const s = it.stroke, d = f * s.length;
    let i = 1;
    while (i < s.at.length - 1 && s.at[i] < d) i++;
    const g = clamp((d - s.at[i - 1]) / (s.at[i] - s.at[i - 1] || 1), 0, 1);
    return { x: s.x[i - 1] + (s.x[i] - s.x[i - 1]) * g, y: s.y[i - 1] + (s.y[i] - s.y[i - 1]) * g, up: 0 };
  }

  /* ───────── 铅笔和橡皮 ───────── */

  let tools = null, pencil, eraser;
  const hold = { x: 0, y: 0, up: 1, swap: 0 };      // swap：0 = 拿着铅笔，1 = 拿着橡皮
  if (!phone) {
    tools = document.createElement('div');
    tools.className = 'tools';
    tools.setAttribute('aria-hidden', 'true');
    const tool = (name, w, h) => {
      const el = document.createElement('div');
      el.className = 'tool tool--' + name;
      el.innerHTML = `<i></i><img src="img/${name}.svg" width="${w}" height="${h}" alt="">`;
      tools.appendChild(el);
      return el;
    };
    pencil = tool('pencil', 236, 20);
    eraser = tool('eraser', 104, 42);
    document.body.appendChild(tools);
  }

  function moveTools(dt, snap) {
    const o = window.Book.origin(page), p = tip(now);
    const k = snap ? 1 : 1 - Math.exp(-dt / (erasing ? 55 : 22));
    hold.x += (p.x - hold.x) * k;
    hold.y += (p.y - hold.y) * k;
    const resting = idle > 500 ? 1 : 0;
    hold.up += (Math.max(p.up, resting * 0.8) - hold.up) * (1 - Math.exp(-dt / 70));
    hold.swap += ((erasing ? 1 : 0) - hold.swap) * (1 - Math.exp(-dt / 85));

    const size = clamp(unit / 1.2, 0.72, 1.15);
    const off = hold.swap, on = 1 - off;
    /* 写字时笔杆会跟着手轻轻摆 */
    const swing = 3.2 * Math.sin(now * 0.21) + 1.6 * Math.sin(now * 0.083);
    const lift = hold.up * 6 + off * 46;
    place(pencil, o.x + hold.x + off * 30, o.y + hold.y - lift * 0.55, swing * 0.8, size, on, lift);

    /* 橡皮一边来回蹭，一边往回退 */
    const sweep = Math.sin(rub) * 9 * unit * (1 - hold.up * 0.8);
    const lift2 = hold.up * 5 + on * 46;
    place(eraser, o.x + hold.x + sweep * 0.86 + on * 30, o.y + hold.y * 0.35 + (hold.lineY || hold.y) * 0.65 - sweep * 0.5 - lift2 * 0.55, Math.cos(rub) * 3.5, size, off, lift2);
  }
  function place(el, x, y, turn, size, alpha, lift) {
    el.style.opacity = alpha.toFixed(3);
    el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) rotate(${turn.toFixed(2)}deg) scale(${size.toFixed(3)})`;
    el.firstChild.style.transform = `translate(${(lift * 0.45).toFixed(1)}px,${(lift * 0.75).toFixed(1)}px) rotate(${el === pencil ? -28 : -19}deg)`;
  }

  const random = window.Hand.rng(7);
  let shedAt = 0;

  function tick(dt) {
    if (!active) return false;
    const before = now, gap = want - now;
    let step = gap * (1 - Math.exp(-dt / 110));
    const cap = total / FASTEST * dt;
    step = clamp(step, -cap * 1.5, cap);
    if (Math.abs(gap) < 0.05) step = gap;
    now = clamp(now + step, 0, total);

    const moved = now - before;
    idle = Math.abs(moved) > 0.01 ? 0 : idle + dt;
    if (moved > 0.001) erasing = false;
    else if (moved < -0.001) erasing = true;
    else if (now <= 0 && idle > 350) erasing = false;                  // 全擦完了，换回铅笔等着
    soft += ((erasing ? 1 : 0) - soft) * (1 - Math.exp(-dt / 90));
    if (soft < 0.02 && !erasing) soft = 0;
    if (erasing) {
      rub += Math.min(Math.abs(moved) * 0.2, dt * 0.034);
      shedAt += Math.abs(moved);
      while (shedAt > 9) { shedAt -= 9; const p = tip(now); if (now > 0) shed(p.x, p.y, random); }
    }
    const b = bands.find(q => q.strokes[q.strokes.length - 1].to >= now) || bands[bands.length - 1];
    if (b) { const y = b.top + 15 * unit; hold.lineY = hold.lineY == null ? y : hold.lineY + (y - hold.lineY) * (1 - Math.exp(-dt / 60)); }

    moveCrumbs(dt);
    paint();
    moveTools(dt);
    shine();
    return Math.abs(want - now) > 0.04 || crumbs.length > 0 || idle < 1400 || soft > 0;
  }

  /* ───────── 滚轮 ───────── */

  function push(px) {
    if (!active) return false;
    const d = px / WHEEL_TOTAL * total;
    if ((want - now) * d < 0) want = now;                              // 换方向时立刻掉头，不用等它写完
    want = clamp(want + d, 0, total);
    idle = 0;
    window.Book.run(tick);
    return true;
  }

  if (!phone) {
    stage.addEventListener('wheel', e => {
      if (e.ctrlKey || !active) return;
      e.preventDefault();
      push(e.deltaY * (e.deltaMode === 1 ? 34 : e.deltaMode === 2 ? 600 : 1));
    }, { passive: false });

    document.addEventListener('keydown', e => {
      if (!active || e.altKey || e.ctrlKey || e.metaKey) return;
      const d = { ArrowDown: 100, ArrowUp: -100, PageDown: 700, PageUp: -700 }[e.key];
      if (d && push(d)) e.preventDefault();
    });

    /* 带触摸屏的电脑：在这一页上下划，当作滚轮 */
    let finger = null;
    page.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') finger = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
    window.addEventListener('pointermove', e => {
      if (!finger || e.pointerId !== finger.id) return;
      const dy = finger.y - e.clientY;
      if (Math.abs(dy) > Math.abs(e.clientX - finger.x)) push(dy * 3);
      finger.x = e.clientX;
      finger.y = e.clientY;
    });
    for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, () => { finger = null; });
  }

  /* ───────── 跟着书走 ───────── */

  stage.addEventListener('book:layout', e => { build(e.detail); });
  stage.addEventListener('book:leave', () => {
    if (phone) return;
    active = false;
    want = now;
    tools.classList.remove('is-on');
  });
  stage.addEventListener('book:rest', e => {
    if (phone || !e.detail.shown.includes(page)) { if (!phone && e.detail.view > 1) window.Book.light(1); return; }
    active = true;
    idle = 0;
    hold.up = 1;
    moveTools(16, true);
    tools.classList.add('is-on');
    window.Book.run(tick);
  });
})();
