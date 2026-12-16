/*
 * sky.js：书后面那片低低的天
 *
 * “半丈天高”就是天很低：云和星星都用线吊着，伸手就能碰到，鼠标扫过去会晃。
 * 合上书是几朵云；翻开书，云收上去，星星、月亮和 logo 里的圆环球放下来，像换布景。
 * 诗写得越多，亮起来的越多；擦掉就一个个暗下去。
 * 每样东西都能拖走，也会被黑洞吸走（见 hole.js），吸走以后这里只剩一截断线。
 *
 * 每样东西只画一次，之后整根线升降、摇摆；没有东西在动时就停下，不费电。
 */
(function () {
  'use strict';

  const stage = document.getElementById('stage');
  const sky = document.querySelector('.backdrop__sky');
  if (!stage || !sky || !window.Shapes) return;

  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

  /* 颜色：[rgb, 纸纹凹坑的不透明度, 实处的不透明度] */
  const PENCIL = [[70, 68, 80], 70, 150], CHALK = [[226, 229, 222], 90, 170], WARM = [[244, 214, 150], 120, 190];

  /* 线系在图案的哪里：相对图案中心，以图案大小为 1 */
  const KNOT = { star: [0, -0.44], spark: [0, -0.36], moon: [0.12, -0.44], globe: [0, -0.43], cloud: [-0.12, -0.26], cloudlet: [-0.09, -0.17] };

  let things = [];
  let open = 0;                        // 书翻开了多少
  let level = 1;                       // 亮了多少
  let arrived = calm.matches ? 1 : 0;  // 刚打开网页时，布景从上面放下来

  /* ───────── 挂上去 ───────── */

  /*
   * 画一样东西：x, y 是它的中心在窗口里的位置。
   * dawn：亮到多少时它才亮；云没有这一项。
   */
  function hang(name, x, y, size, dawn) {
    const night = dawn != null, warm = name === 'moon' || name === 'globe', random = window.Hand.rng(Math.round(x * 3 + y * 7 + size));
    const [ax, ay] = KNOT[name], cx = -ax * size, string = y + ay * size;       // 以线的顶端为原点
    const half = size * 0.58 + 2, weight = Math.min(2, 1.15 + size * 0.009);
    const strokes = window.Shapes[name].flatMap((src, i) =>                     // 线条以图案中心为原点
      window.Hand.line(src, { x: -size / 2, y: -size / 2, scale: size / 100, weight, unit: size / 24, wobble: size * 0.004, seed: 5 + i }));
    const shape = (ctx, ox, oy) => {
      ctx.save();
      ctx.translate(ox, oy);
      strokes.forEach(s => window.Hand.ribbon(ctx, s));
      ctx.restore();
    };
    const layer = (cls, left, top, width, height) => {
      const canvas = document.createElement('canvas');
      canvas.className = cls;
      canvas.style.left = left + 'px';
      canvas.style.top = top + 'px';
      el.appendChild(canvas);
      return window.Hand.fit(canvas, width, height);
    };

    const el = document.createElement('div');
    el.className = 'hang';
    const x0 = Math.min(-14, cx - half), x1 = Math.max(6, cx + half);
    const base = layer('', x0, 0, x1 - x0, y + half);
    base.fillStyle = window.Hand.grain(base, ...(night ? CHALK : PENCIL));

    /* 离黑洞近的，线朝它微微弯过去 */
    const { x: hx, y: hy, r: hr } = window.Hole || { x: 0, y: 0, r: 0 };
    const pull = hr ? Math.sign(hx - x) * clamp(1 - Math.hypot(hx - x, hy - y) / (hr * 16), 0, 1) : 0;
    const bow = (random() - 0.5) * 3;
    function dress(torn) {
      const end = torn ? string * 0.86 : string, curl = torn && string > 60;    // 断了的线短一截，线头打卷
      base.clearRect(0, 0, x1 - x0, y + half);
      base.globalAlpha = night ? 0.45 : 0.55;
      window.Hand.line(`0,-6 ${bow},${end * 0.5} ${bow * 0.5 - pull * 5},${end * 0.8} ` + (curl ? `-3,${end - 22} -9,${end - 12} -3,${end - 5} -9,${end + 2}` : `0,${end}`),
        { x: -x0, weight: 0.95, unit: 60, wobble: 0.5, seed: 2 }).forEach(s => window.Hand.ribbon(base, s));
      if (torn) return;
      base.globalAlpha = night ? 0.4 : 0.95;
      shape(base, cx - x0, y);
    }
    dress(false);

    /* 亮起来的样子单独一层，只改它的透明度 */
    let lit = null, halo = null;
    if (night) {
      const r = size * (warm ? 1.3 : 1.5);
      const ctx = layer('hang__lit', cx - r, y - r, r * 2, r * 2);
      if (name !== 'spark') {
        halo = { r, rgb: warm ? '244,214,150' : '238,236,222' };
        const glow = ctx.createRadialGradient(r, r, 0, r, r, r);
        glow.addColorStop(0, `rgba(${halo.rgb},.17)`);
        glow.addColorStop(1, `rgba(${halo.rgb},0)`);
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, r * 2, r * 2);
      }
      ctx.fillStyle = window.Hand.grain(ctx, ...(warm ? WARM : CHALK));
      shape(ctx, r, r);
      lit = ctx.canvas;
    }
    sky.appendChild(el);

    const period = 1.1 + y / 420;                                              // 线越长，晃得越慢
    const it = {
      el, lit, night, dawn, x: x + ax * size, y, size,
      travel: y + size * 0.7 + 8, up: -1, lag: random(), on: -1,
      a: 0, v: 0, rest: pull * 11 / Math.max(y, 60), pace: 2 * Math.PI / period, turn: random() < 0.5 ? -1 : 1
    };
    things.push(it);

    /* 交给 hole.js 拖来拖去的样子，约定见 hole.js 开头 */
    const body = window.Hand.bounds([{ strokes }]);
    it.thing = {
      away: '',
      home() {
        const t = it.a + it.rest;
        return it.up < 0.02 ? { x: it.x + cx * Math.cos(t) + y * Math.sin(t), y: y * Math.cos(t) - cx * Math.sin(t), angle: -t } : null;
      },
      art: () => ({
        ...body, cx: 0, cy: 0, layers: [{ strokes, warm, alpha: night ? 0.4 + 0.55 * it.on : 0.95 }],
        halo: halo && it.on > 0 ? { ...halo, alpha: 0.17 * it.on } : null,
        string: { x: it.x, length: string, knot: [ax * size, ay * size], alpha: night ? 0.45 : 0.55 }
      }),
      take(away) {
        if ((away === 'gone') !== (this.away === 'gone')) {
          dress(away === 'gone');
          if (lit) lit.style.display = away === 'gone' ? 'none' : '';
        }
        this.away = away;
        el.classList.toggle('is-away', away === 'held');
      },
      push: speed => nudge(it, speed),
      stowed: () => it.up === 1
    };
  }

  /* 看窗口里还剩多少地方，决定挂什么、挂在哪 */
  function arrange(w, h, spread) {
    const vw = stage.clientWidth, vh = stage.clientHeight;
    sky.textContent = '';
    things = [];

    /* 夜里：翻开的书左右、上面各剩多少。数字是：离窗口边多远、多高、多大、第几个亮 */
    const side = (vw - (spread ? 2 * w : w)) / 2 - 10, top = (vh - h) / 2 - 8;
    const night = [], roomy = side >= 84;
    if (roomy) {
      const k = Math.min(side / 146, vh / 620, 1.5);
      const left = (name, fx, fy, size, order) => { if (spread) night.push([order, name, side * fx, vh * fy, size * k]); };   // 单页时左边是上一页，会挡住
      const right = (name, fx, fy, size, order) => night.push([order, name, vw - side * fx, vh * fy, size * k]);
      left('star', 0.28, 0.262, 46, 1);
      left('spark', 0.93, 0.142, 17, 5);
      left('star', 0.8, 0.522, 28, 8);
      left('globe', 0.53, 0.742, 66, 12);
      right('spark', 0.4, 0.105, 17, 3);
      right('moon', 0.58, 0.229, 78, 6);
      right('star', 0.91, 0.48, 26, 2);
      if (spread) right('star', 0.21, 0.62, 40, 10); else right('globe', 0.28, 0.66, 62, 12);
      if (side > 300) {                                                        // 很宽的屏幕，再添几颗
        left('spark', 0.14, 0.55, 15, 11);
        left('star', 0.66, 0.35, 20, 4);
        right('spark', 0.74, 0.72, 16, 9);
        right('star', 0.33, 0.44, 18, 7);
      }
    }
    if (top >= 16) {
      const strip = (name, fx, size, order) => night.push([order, name, vw * fx, top * 0.55, size]);
      const star = clamp(top * 0.42, 12, 34), spark = clamp(top * 0.3, 9, 20), large = clamp(top * 0.66, 15, 70);
      strip('spark', 0.29, spark, 1.5);
      strip('star', 0.41, star, 4.5);
      strip('spark', 0.585, spark, 7.5);
      strip('star', 0.7, star, 9.5);
      if (!roomy) {                                                            // 两边挂不下，月亮和圆环球也挂到上面
        strip('moon', 0.13, large, 6);
        strip('globe', 0.87, large * 0.92, 12);
      }
    }
    night.sort((a, b) => a[0] - b[0]).forEach(([, name, x, y, size], i) => hang(name, x, y, size, 0.03 + 0.92 * i / Math.max(1, night.length - 1)));

    /* 白天：合着的书两边 */
    const wide = (vw - w) / 2;
    if (wide >= 150) {
      const k = Math.min(wide / 438, vh / 700, 1.35);
      hang('cloud', wide * 0.39, vh * 0.367, 164 * k);
      hang('cloudlet', wide * 0.8, vh * 0.218, 104 * k);
      hang('cloud', wide * 0.68, vh * 0.629, 82 * k);
      hang('cloudlet', vw - wide * 0.66, vh * 0.291, 130 * k);
      hang('cloud', vw - wide * 0.25, vh * 0.54, 150 * k);
      hang('cloud', vw - wide * 0.92, vh * 0.115, 66 * k);
    } else {
      const k = Math.min(vw / 390, vh / 664);
      hang('cloud', vw * 0.17, vh * 0.07, 58 * k);
      hang('cloudlet', vw * 0.47, vh * 0.05, 46 * k);
      hang('cloud', vw * 0.82, vh * 0.034, 36 * k);
    }
    settle();
    shine();
  }

  /* ───────── 升降 ───────── */

  function settle() {
    for (const it of things) {
      const down = it.night ? smooth((open - 0.3 - it.lag * 0.2) / 0.5) : 1 - smooth((open - 0.04 - it.lag * 0.12) / 0.5);
      const up = 1 - down * (1 - Math.pow(1 - clamp(arrived * 1.35 - it.lag * 0.35, 0, 1), 3));
      if (up === it.up) continue;
      const moved = it.up < 0 ? 0 : Math.abs(up - it.up);
      it.up = up;
      it.el.style.visibility = up < 1 ? 'visible' : 'hidden';
      if (calm.matches) it.el.style.opacity = 1 - up;
      else if (moved) nudge(it, it.turn * 13 * it.pace * moved);               // 放下来时带着一点晃
      put(it);
    }
  }
  function put(it) {
    const y = calm.matches ? 0 : -it.up * it.travel;
    it.el.style.transform = `translate3d(${it.x.toFixed(1)}px,${y.toFixed(1)}px,0) rotate(${(-it.a - it.rest).toFixed(4)}rad)`;
  }

  function arrive(dt) {
    arrived = Math.min(1, arrived + dt / 1200);
    settle();
    return arrived < 1;
  }

  /* ───────── 摇摆 ───────── */

  /* 推一下：speed 是图案被推出去的速度，像素 / 秒，向右为正 */
  function nudge(it, speed) {
    if (calm.matches || it.up === 1) return;
    it.v += speed / Math.max(it.y, 60);
    window.Book.run(swing);
  }
  function swing(dt) {
    const s = dt / 1000;
    let busy = false;
    for (const it of things) {
      if (!it.a && !it.v) continue;
      it.v -= (it.pace * it.pace * it.a + 1.5 * it.v) * s;
      it.a += it.v * s;
      if (it.up === 1 || Math.abs(it.a) * it.y < 0.25 && Math.abs(it.v) * it.y < 1.2) it.a = it.v = 0; else busy = true;   // 晃得看不出来了就停
      put(it);
    }
    return busy;
  }

  /* 鼠标或手指扫过，把它带着走 */
  let lastX = 0, lastAt = 0;
  window.addEventListener('pointermove', e => {
    const dt = e.timeStamp - lastAt, speed = dt > 0 && dt < 120 ? clamp((e.clientX - lastX) / dt * 320, -110, 110) : 0;
    lastX = e.clientX;
    lastAt = e.timeStamp;
    if (!speed || e.buttons && e.pointerType === 'mouse') return;
    for (const it of things) {
      if (it.up > 0.02) continue;
      const reach = Math.max(16, it.size * 0.55), now = it.v * it.y;
      if (Math.abs(e.clientX - it.x - it.a * it.y) > reach || Math.abs(e.clientY - it.y) > reach) continue;
      if (Math.abs(speed) > Math.abs(now) || speed * now < 0) nudge(it, (speed - now) * 0.35);
    }
  }, { passive: true });

  /* ───────── 亮 ───────── */

  function shine() {
    for (const it of things) {
      if (!it.lit) continue;
      const on = smooth((level - it.dawn) / 0.05);
      if (on !== it.on) it.lit.style.opacity = it.on = on;
    }
  }

  /* ───────── 跟着书走 ───────── */

  stage.addEventListener('book:layout', e => {
    arrange(e.detail.w, e.detail.h, e.detail.spread);
    if (arrived < 1) window.Book.run(arrive);
  });
  stage.addEventListener('book:open', e => { open = e.detail; settle(); });
  stage.addEventListener('book:light', e => { level = e.detail; shine(); });
  /* 翻页带起一点风 */
  stage.addEventListener('book:leave', e => { for (const it of things) nudge(it, -e.detail.dir * (5 + 5 * it.lag) * it.pace); });
  /* 黑洞吞下东西时，满天都朝它一晃 */
  stage.addEventListener('hole:gulp', () => {
    const { x, y, r } = window.Hole;
    for (const it of things) { const d = Math.hypot(x - it.x, y - it.y); nudge(it, Math.sign(x - it.x) * it.pace * 13 * Math.min(1, r * 14 / d)); }
  });

  window.Sky = { things: () => things.map(it => it.thing) };
})();
