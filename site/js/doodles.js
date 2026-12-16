/*
 * doodles.js：书页上的铅笔画。线条都在 shapes.js，用的是和诗同一支铅笔（hand.js）
 *
 * 第 1 页手写的标题、第 3 页的三个图标，还有页脚的涂鸦：
 *   <section class="page" data-sketch="…">，可以写 candle（蜡烛）、walk（走路的小人）、balls（台球）、sit（坐着的小人）。
 *   最后一页不用写，小人会自己坐在那里等；以后加了新页，它就挪到新的最后一页。
 */
(function () {
  'use strict';

  const stage = document.getElementById('stage');
  if (!stage || !window.Shapes) return;

  /* ───────── 手写标题：<p data-hand="…"> ───────── */

  const texts = Array.from(document.querySelectorAll('[data-hand]'), el => {
    const lines = Array.from(el.childNodes).filter(n => n.nodeType === Node.TEXT_NODE).map(n => n.textContent.trim()).filter(Boolean);
    const words = document.createElement('span');
    words.className = 'sr-only';
    words.textContent = lines.join(' ');
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    el.replaceChildren(words, canvas);
    el.classList.add('hand-text');
    return { el, lines, canvas };
  });

  function inscribe({ el, lines, canvas }, k) {
    const style = getComputedStyle(el);
    const size = parseFloat(style.fontSize), lead = parseFloat(style.lineHeight);
    const width = el.clientWidth;
    const widest = Math.max(...lines.map(t => Hand.measure(t, 0.35)));
    const unit = Math.min(size * 0.064, width / (widest + 4));           // 窄屏上缩一点，保证写得下
    const ctx = Hand.fit(canvas, width, Math.ceil(lead * lines.length + size * 0.2));
    lines.forEach((words, i) => {
      Hand.draw(ctx, Hand.layout(words, { x: unit, y: lead * i + lead * 0.78, unit, weight: unit * 0.92 + 0.15, seed: 40 + k * 9 + i, loose: 0.9 }));
    });
  }

  /* ───────── 第 3 页的图标：<a data-doodle="…"> ───────── */

  const doodles = Array.from(document.querySelectorAll('[data-doodle]'), el => {
    const label = el.querySelector('span');
    label.classList.add('sr-only');
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.display = 'block';
    el.append(canvas);
    const it = { el, name: el.dataset.doodle, label: label.textContent, canvas, strokes: [], length: 0, t: 1 };
    /* 指到它时重新画一遍 */
    const redraw = () => { if (it.t >= 1 && window.Book && Book.still()) { it.t = 0; Book.run(dt => sketch(it, dt)); } };
    el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') redraw(); });
    el.addEventListener('focus', () => { if (el.matches(':focus-visible')) redraw(); });
    return it;
  });

  function setup(it, w, h) {
    const size = Math.round(Math.min(w * 0.31, h * 0.205));
    const unit = size * 0.0118, labelW = Hand.measure(it.label, 0.5) * unit;
    const width = Math.ceil(Math.max(size, labelW) + unit * 8), height = Math.ceil(size * 1.31);
    const weight = Math.max(1.7, size * 0.0165);
    it.ctx = Hand.fit(it.canvas, width, height);
    it.strokes = [
      ...window.Shapes[it.name].flatMap((src, i) => Hand.line(src, { x: (width - size) / 2, y: 2, scale: size / 100, weight, unit: size / 24, wobble: size * 0.0042, seed: 20 + i * 3 + it.name.length })),
      ...Hand.layout(it.label, { x: (width - labelW) / 2, y: size * 1.215, unit, weight: unit * 1.02, spacing: 0.5, seed: 60 + it.name.length })
    ];
    it.length = it.strokes.reduce((n, s) => n + s.length, 0);
    it.w = width;
    it.h = height;
    it.t = 1;
    show(it);
  }

  function show(it) {
    const c = it.ctx;
    c.clearRect(0, 0, it.w, it.h);
    c.fillStyle = Hand.graphite(c);
    let left = it.t >= 1 ? Infinity : it.t * it.length;
    for (const s of it.strokes) {
      if (left <= 0) break;
      Hand.ribbon(c, s, left < s.length ? left : null);
      left -= s.length;
    }
  }

  function sketch(it, dt) {
    it.t = Math.min(1, it.t + dt / 620);
    show(it);
    return it.t < 1;
  }

  /* ───────── 页脚的涂鸦 ───────── */

  /*
   * x、size 按 564 × 784 的书页算，窗口小时一起缩小。
   * box 是画布要盖住的范围 [左, 右, 上]，和 shapes.js 里的格子同一个单位；ledge 是小人坐着的那条线，一直画到书页边上。
   * 蜡烛在标题右下方的空处，不用给它腾地方（beside）。
   */
  const SKETCH = {
    candle: { x: 370, size: 138, box: [4, 106, -22], beside: true },
    walk: { x: 338, size: 116, box: [12, 90, -3] },
    balls: { x: 284, size: 148, box: [-12, 126, 10] },
    sit: { x: 327, size: 118, box: [-9, 92, -3], ledge: 71 }
  };
  const BALL = '#ef7f1a';              // 小人手里握着的球，纯橙色

  const pages = Array.from(document.querySelectorAll('.page'));
  const last = pages[pages.length - 1];
  if (last && !last.dataset.sketch) last.dataset.sketch = 'sit';

  /* 一幅画里能单独拿走的：小人和他的球、一颗颗台球；别的整幅算一样 */
  const keysOf = ({ ball, pieces }) => ball ? ['ball', 'person'] : pieces ? pieces.map((_, i) => 'piece' + i) : ['whole'];

  const sketches = pages.filter(page => SKETCH[page.dataset.sketch] && page.querySelector('.page__body')).map(page => {
    /* 正文包一层：短的时候涂鸦贴着页脚，长的时候跟在文字后面，不会压住字 */
    const body = page.querySelector('.page__body'), flow = document.createElement('div'), el = document.createElement('div');
    flow.className = 'flow';
    flow.append(...body.childNodes);
    el.className = 'sketch';
    el.setAttribute('aria-hidden', 'true');
    el.appendChild(document.createElement('canvas'));
    flow.appendChild(el);
    body.appendChild(flow);
    const it = { name: page.dataset.sketch, page, body, flow, el, canvas: el.firstChild, away: {}, parts: {}, still: [] };
    it.things = keysOf(window.Shapes[it.name]).map(key => thing(it, key));
    return it;
  });

  /* 交给 hole.js 拖来拖去的样子，约定见 hole.js 开头 */
  function thing(it, key) {
    return {
      page: it.page,
      tossed: key === 'ball',
      climbs: key === 'person',
      above: () => key === 'piece0' || key === 'piece1' ? it.things[2] : null,
      holds: () => key === 'person' ? it.things[0] : null,
      get away() { return it.away[key] || ''; },
      home() {
        const part = it.parts[key];
        if (!part || !it.page.classList.contains('is-shown') || !window.Book.still() || key === 'ball' && it.away.person) return null;
        const at = it.canvas.getBoundingClientRect(), view = it.body.getBoundingClientRect();
        const x = at.left + it.ox + part.cx, y = at.top + it.oy + part.cy;
        return y - part.hh > view.top - 6 && y + part.hh < view.bottom + 6 ? { x, y, angle: 0 } : null;     // 长文章里可能滚到外面去了
      },
      art: () => it.parts[key],
      take(away) {
        it.away[key] = away;
        compose(it);
        sketchPage(it);
      }
    };
  }

  let flame = 1;                       // 烛火有多旺：诗写了多少

  function place(it, w, h) {
    const { x, size, box, ledge, beside } = SKETCH[it.name];
    const k = Math.min(w / 564, h / 784, 1.25), s = it.size = size * Math.max(k, 0.68);
    const left = beside ? (x + size) / 564 * w - s : x / 564 * w;              // 蜡烛按右边对齐
    const x0 = left + box[0] / 100 * s;
    it.w = ledge ? w - x0 : (box[1] - box[0]) / 100 * s;
    it.h = (99 - box[2]) / 100 * s;
    it.ox = -box[0] / 100 * s;
    it.oy = -box[2] / 100 * s;
    it.ctx = window.Hand.fit(it.canvas, it.w, it.h);
    it.el.style.left = x0 - 0.13 * w + 'px';                                   // 0.13：正文的左边距，和 css 里一致
    it.flow.style.paddingBottom = beside ? 0 : it.h + 0.02 * h + 'px';
    it.ledge = ledge;
    it.away = {};
    compose(it);
    sketchPage(it);
  }

  /* 把一幅画拆成一样样东西，线条以格子的左上角为原点 */
  function compose(it) {
    const { size, ledge } = it, u = size / 118, shape = window.Shapes[it.name];
    const pen = (src, weight, seed, unit = size / 26, wobble = 0.0028) => window.Hand.line(src, { scale: size / 100, weight, unit, wobble: size * wobble, seed });
    const plain = list => list.flatMap((src, i) => pen(src, 1.75 * u + 0.2, 5 + i));
    const part = (key, layers) => { it.parts[key] = { layers, ...window.Hand.bounds(layers) }; };
    it.still = [];

    if (shape.ball) {
      const k = Math.max(u, 0.8), bold = (src, weight) => pen(src, weight * k, 5, size / 24, 0.004), fine = src => pen(src, 1.5 * k, 5, size / 60, 0.001);
      const body = shape.lines.flatMap(([weight, src]) => bold(src, weight)), ball = { disc: shape.ball.map(v => v / 100 * size), color: BALL };
      part('ball', [ball]);
      part('person', it.away.ball ? [{ strokes: [...body, ...fine(shape.open)] }] : [{ strokes: [...body, ...bold(shape.palm, 1.9)] }, ball, { strokes: fine(shape.grip) }]);
    } else if (shape.pieces) {
      shape.pieces.forEach((list, i) => part('piece' + i, [{ strokes: plain(list) }]));
      /* 下面哪颗被吸走了，上面那颗就滚到它的位置 */
      const gap = [0, 1].find(i => it.away['piece' + i] === 'gone');
      if (gap != null) {
        const { piece2: top, ['piece' + gap]: below } = it.parts, dx = below.cx - top.cx, dy = below.cy - top.cy;
        for (const s of top.layers[0].strokes) for (let i = 0; i < s.x.length; i++) { s.x[i] += dx; s.y[i] += dy; }
        top.cx += dx;
        top.cy += dy;
      }
      it.still = plain(shape.still);
    } else {
      part('whole', it.name === 'candle' ? [{ strokes: plain(shape) }, { strokes: burn(pen, u), warm: true }] : [{ strokes: plain(shape) }]);
    }
    if (ledge) {
      const y = ledge / 100 * size, x0 = -it.ox, at = t => x0 + it.w * t;
      it.still.push(...window.Hand.line(`${x0},${y} ${at(0.3)},${y + 1.5} ${at(0.7)},${y - 1} ${at(1) + 6},${y}`, { weight: 1.7 * u, unit: 8, wobble: 0.6, seed: 4 }));
    }
  }

  function sketchPage(it) {
    const { ctx } = it, graphite = window.Hand.graphite(ctx);
    ctx.clearRect(0, 0, it.w, it.h);
    ctx.save();
    ctx.translate(it.ox, it.oy);
    ctx.fillStyle = graphite;
    it.still.forEach(s => window.Hand.ribbon(ctx, s));
    for (const key in it.parts) {
      if (it.away[key] || key === 'ball') continue;                            // 手里的球跟着小人一起画
      for (const { strokes, disc, color } of it.parts[key].layers) {
        if (disc) {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(...disc, 0, 2 * Math.PI);
          ctx.fill();
          ctx.fillStyle = graphite;
        } else strokes.forEach(s => window.Hand.ribbon(ctx, s));
      }
    }
    ctx.restore();
  }

  /* 火苗从烛芯往上长，光芒一道道亮出来；写字的时候轻轻晃 */
  function burn(pen, u) {
    const k = 0.34 + 0.66 * flame, lean = flame < 1 ? 2.6 * Math.sin(flame * 210) : 0;
    const p = (x, y) => (50 + x * k + lean * k * (34 - y) / 34).toFixed(1) + ',' + (34 - (34 - y) * k).toFixed(1);
    return [
      ...pen(`${p(0, 34)} ${p(-8, 24)} ${p(-5, 12)} ${p(1, 0)}! ${p(8, 14)} ${p(9, 26)} ${p(0, 34)}`, 1.75 * u + 0.2, 31),
      ...window.Shapes.rays(50, 34 - 16 * k, 25 * (0.6 + 0.4 * k), 36 * (0.55 + 0.45 * k), -200, 20, 8).flatMap((src, i) =>
        flame > 0.12 + 0.82 * [4, 2, 5, 0, 1, 6, 3, 7][i] / 8 ? pen(src, 1.5 * u + 0.15, 40 + i, 2) : [])
    ];
  }

  stage.addEventListener('poem:progress', e => {
    if (e.detail === flame) return;
    flame = e.detail;
    for (const it of sketches) if (it.name === 'candle' && it.ctx) { compose(it); sketchPage(it); }
  });

  stage.addEventListener('book:layout', e => {
    texts.forEach(inscribe);
    doodles.forEach(it => setup(it, e.detail.w, e.detail.h));
    sketches.forEach(it => place(it, e.detail.w, e.detail.h));
  });

  window.Doodles = { things: sketches.flatMap(it => it.things) };
})();
