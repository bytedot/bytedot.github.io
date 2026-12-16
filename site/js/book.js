/*
 * book.js：翻书
 *
 * 书有几页，全看 index.html 里有几个 <section class="page">，这里不写死页数。
 *
 * “view” 是当前翻到哪里：0 = 合上；
 *   电脑（双页）：1 = 第 1、2 页，2 = 第 3、4 页 ……
 *   手机（单页）：1 = 第 1 页，2 = 第 2 页 ……
 *
 * 正在翻的那张纸叫 leaf。leaf.v 表示它夹在 view v 和 v + 1 之间，
 * leaf.psi 是翻起的角度：0 = 平放在右边，π = 平放在左边。
 * 内页切成若干竖条，每条转的角度略有不同，合起来就是一张弯的纸；封面是硬壳，不弯。
 */
(function () {
  'use strict';

  const PI = Math.PI;
  const BEND = 1.35;          // 纸有多软，0 = 硬纸板
  const RATIO = 0.72;         // 书页宽 : 高
  const LAP = 0.8;            // 竖条之间稍微搭一点，避免露缝
  const PEEK = 0.17;          // 鼠标靠近书页边缘时，纸翘起多少
  const LIP = 7;              // 封皮比内页多出来的边，和 css 里的 --lip 一致
  const THICK = 38;           // 合上时书有多厚
  const EYE = 2600;           // 眼睛离书多远，和 css 里 .stage 的 perspective 一致

  const root = document.documentElement;
  const stage = document.getElementById('stage');
  const book = document.getElementById('book');
  const cover = document.getElementById('cover');
  const pages = Array.from(book.querySelectorAll('.page'));
  /* "#某页" 是第几页（从 0 数），不是就返回 -1。id 可以用中文 */
  const indexOfHash = hash => hash.length > 1 ? pages.findIndex(p => p.id && [p.id, encodeURIComponent(p.id)].includes(hash.slice(1))) : -1;
  const night = document.querySelector('.backdrop__night');
  const glow = document.querySelector('.backdrop__glow');
  const foil = document.getElementById('foil');
  const whereEl = document.getElementById('where');
  const themeColor = document.querySelector('meta[name="theme-color"]');
  const title = document.title;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const make = (cls, parent, tag) => {
    const el = document.createElement(tag || 'div');
    el.className = cls;
    if (parent) parent.appendChild(el);
    return el;
  };

  /* ───────── 共用的动画循环：没有东西在动就停下 ───────── */

  const tasks = new Set();
  let raf = 0, last = 0;
  function frame(now) {
    raf = 0;
    const dt = clamp(now - last, 1, 120);
    last = now;
    for (const task of Array.from(tasks)) if (task(dt, now) === false) tasks.delete(task);
    if (tasks.size && !raf) raf = requestAnimationFrame(frame);
  }
  function run(task) {
    tasks.add(task);
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
  }

  /* ───────── 书的零件 ───────── */

  const ground = make('ground');
  const board = make('board');
  make('board__fore', board);
  make('board__foot', board);
  const fore = make('block__fore'), foot = make('block__foot'), spine = make('spine');
  book.prepend(ground, board, spine, fore, foot);
  const stackR = make('stack stack--right', book);
  const stackL = make('stack stack--left', book);
  const blanks = {
    left: make('page page--blank', book),
    right: make('page page--blank', book)
  };
  blanks.left.dataset.side = 'left';
  blanks.right.dataset.side = 'right';
  const castR = make('', make('cast cast--right', book), 'i');
  const castL = make('', make('cast cast--left', book), 'i');

  /* 封面也是一张 leaf，只是硬的，而且一直都在 */
  const lidEl = make('lid', book);
  lidEl.appendChild(cover);
  const inside = make('lid__inside', lidEl);
  inside.inert = true;
  make('lid__fore', lidEl);
  make('lid__foot', lidEl);
  const lid = { v: 0, hard: true, el: lidEl, psi: 0, bend: 0, strips: [] };

  for (const el of [ground, board, spine, fore, foot, stackR, stackL, blanks.left, blanks.right, inside]) el.setAttribute('aria-hidden', 'true');
  pages.forEach((page, i) => { page.dataset.folio = i + 1; });
  book.querySelectorAll('.toc a[href^="#"]').forEach(a => {
    const i = indexOfHash(a.hash);
    if (i >= 0) a.dataset.page = i + 1;
  });

  /* ───────── 状态 ───────── */

  let W = 0, H = 0, cx = 0, cy = 0;    // 书页大小；书脊顶端在窗口里的位置
  let spread = true;                   // 双页还是单页
  let view = 0;
  const leaves = [];                   // 正在空中的纸，按 v 从小到大
  let away = false;                    // 正在真正翻页（纸边只是翘起来看看，不算）
  let queued = null;                   // 翻到一半时又点了别处：[去哪个 view, 到了以后做什么]
  let glowLevel = 1;

  const lastView = () => spread ? Math.ceil(pages.length / 2) : pages.length;
  const viewOf = i => spread ? Math.floor(i / 2) + 1 : i + 1;
  const leftOf = v => v < 1 ? null : spread ? pages[2 * v - 2] || blanks.left : blanks.left;
  const rightOf = v => v < 1 ? null : spread ? pages[2 * v - 1] || blanks.right : pages[v - 1];
  /* 空中的纸都落下以后会停在哪里 */
  const heading = () => leaves.length ? leaves[0].v + leaves.filter(l => l.goal === PI).length : view;
  const can = dir => dir > 0 ? heading() < lastView() : heading() > 0;

  const say = (name, detail) => stage.dispatchEvent(new CustomEvent(name, { detail }));

  /* ───────── 尺寸 ───────── */

  let vw = 0, vh = 0;                  // 窗口大小

  function layout() {
    vw = stage.clientWidth;
    vh = stage.clientHeight;
    const firstPage = currentPage();
    while (leaves.length) drop(leaves.pop());
    grab = null;
    stage.classList.remove('is-dragging');

    spread = vw >= 760 && vh >= 460 && vw / vh >= 1.05;
    if (spread) {
      const padY = clamp(vh * 0.065, 34, 76);
      H = Math.min(vh - 2 * padY, (vw - 96) / 2 / RATIO, 980);
      W = Math.round(H * RATIO / 12) * 12;
      H = 2 * Math.round(H / 2);
      cy = Math.round((vh - H) / 2);
    } else {
      W = Math.floor(Math.min(vw - 26, 620) / 8) * 8;
      H = 2 * Math.round(Math.min(vh - (vh < 460 ? 24 : 62), W * 1.78) / 2);
      cy = Math.round((vh - H) / 2);
    }
    cx = spread ? Math.round(vw / 2) : Math.round((vw - W) / 2) + 1;

    root.style.setProperty('--w', W + 'px');
    root.style.setProperty('--h', H + 'px');
    root.style.setProperty('--fs', clamp(W * (spread ? 0.0315 : 0.0445), 14, 20).toFixed(2) + 'px');
    book.style.transformOrigin = `${W / 2}px ${H / 2}px`;
    pages.forEach((page, i) => { page.dataset.side = spread && i % 2 === 0 ? 'left' : 'right'; });

    view = firstPage < 0 ? 0 : viewOf(firstPage);
    lid.psi = view ? PI : 0;
    place();
    say('book:layout', { w: W, h: H, spread });
    dressLid();
    scene();
    pose(lid);
    cast();
  }

  /* 当前看到的第一页（从 0 数）；合上时是 -1 */
  function currentPage() {
    const v = heading();
    return v === 0 ? -1 : spread ? 2 * v - 2 : v - 1;
  }

  /* ───────── 纸 ───────── */

  /* 给翻动的纸做一份页面的替身：样子一样，但不能点、读屏也看不见 */
  function template(page, side) {
    const copy = page ? page.cloneNode(true) : make('page');
    copy.removeAttribute('id');
    copy.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
    copy.querySelectorAll('canvas').forEach(c => { c.width = c.height = 0; });
    copy.classList.add('is-shown');
    copy.dataset.side = side;
    copy.style.left = '0';
    return copy;
  }

  /* 画布不会跟着 cloneNode 走，把画面按竖条切过去 */
  function stamp(page, faces, from, width) {
    if (!page) return;
    const scroller = page.querySelector('.page__body') || page;
    const scrolled = scroller.scrollTop;
    if (scrolled) faces.forEach(face => { face.querySelector('.page__body').scrollTop = scrolled; });
    for (const src of page.querySelectorAll('canvas')) {
      const sw = src.offsetWidth, sh = src.offsetHeight;
      if (!sw || !src.width) continue;
      let x = 0, y = -scrolled;
      for (let n = src; n && n !== page; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
      const k = src.width / sw;
      const top = Math.max(y, scroller.offsetTop), bottom = Math.min(y + sh, scroller.offsetTop + scroller.clientHeight);   // 滚出去的部分不画
      if (bottom - top < 0.5) continue;
      const high = Math.ceil((bottom - top) * k);
      faces.forEach((face, i) => {
        const a = Math.max(from(i), x), b = Math.min(from(i) + width(i), x + sw);
        if (b - a < 0.5) return;
        const c = document.createElement('canvas');
        c.width = Math.ceil((b - a) * k);
        c.height = high;
        c.getContext('2d').drawImage(src, (a - x) * k, (top - y) * k, c.width, high, 0, 0, c.width, high);
        c.style.cssText = `position:absolute;left:${a}px;top:${top}px;width:${c.width / k}px;height:${high / k}px`;
        face.firstChild.appendChild(c);
      });
    }
  }

  function paper(v, many) {
    const n = many ? 6 : W > 420 ? 12 : 8;
    const w = W / n;
    const front = rightOf(v), back = spread ? leftOf(v + 1) : null;
    const leaf = { v, hard: false, el: make('leaf'), w, strips: [], psi: 0, bend: 1 };
    leaf.el.setAttribute('aria-hidden', 'true');
    leaf.el.inert = true;
    const tf = template(front, 'right'), tb = template(back, 'left');
    const lap = i => i < n - 1 ? LAP : 0;
    for (let i = 0; i < n; i++) {
      const strip = make('strip', leaf.el);
      strip.style.width = w + lap(i) + 'px';
      const f = make('face', strip), b = make('face face--back', strip);
      const cf = tf.cloneNode(true), cb = tb.cloneNode(true);
      cf.style.left = -i * w + 'px';
      cb.style.left = -(W - (i + 1) * w - lap(i)) + 'px';
      f.appendChild(cf);
      b.appendChild(cb);
      leaf.strips.push({ el: strip, f, b, fs: shader(f), bs: shader(b) });
    }
    book.appendChild(leaf.el);
    stamp(front, leaf.strips.map(s => s.f), i => i * w, i => w + lap(i));
    stamp(back === blanks.left ? null : back, leaf.strips.map(s => s.b), i => W - (i + 1) * w - lap(i), i => w + lap(i));
    return leaf;
  }

  /* 竖条上的明暗：左端暗 a、右端暗 b，中间线性过渡。
     拆成“均匀一层 + 朝更暗那头的渐变一层”，动画时只改透明度，不用重画 */
  function shader(face) {
    const flat = make('sh', face), l = make('sh sh--a', face), r = make('sh sh--b', face);
    return (a, b) => {
      const low = Math.min(a, b), more = (Math.max(a, b) - low) / (1 - low);
      flat.style.opacity = low.toFixed(3);
      l.style.opacity = a > b ? more.toFixed(3) : 0;
      r.style.opacity = b > a ? more.toFixed(3) : 0;
    };
  }

  /* 封面的背面就是第 1 页 */
  function dressLid() {
    inside.textContent = '';
    const first = spread ? pages[0] : null;
    const copy = inside.appendChild(template(first, 'left'));
    copy.style.left = copy.style.top = LIP + 'px';
    stamp(first, [inside], () => 0, () => W);
  }

  /*
   * 一块平面的正面是否朝着观众。(x, z) 是它上面的一点，a 是它翻起的角度。
   * 不单靠 css 的 backface-visibility：Safari 里画布有自己的图层，背过去以后仍可能透出来。
   */
  const stance = { rx: 0, ry: 0, x: 0, z: 0 };         // 书此刻的姿态，由 scene() 更新
  function facing(x, z, a) {
    const { rx, ry } = stance, dx = x - W / 2;
    const sy = Math.sin(ry), cosy = Math.cos(ry), sx = Math.sin(rx), cosx = Math.cos(rx);
    const nx = -Math.sin(a) * cosy + Math.cos(a) * sy, nz = Math.sin(a) * sy + Math.cos(a) * cosy;
    const px = dx * cosy + z * sy, pz = -dx * sy + z * cosy;
    const eye = [vw / 2 - (stance.x + W / 2 + px), vh / 2 - (cy + H / 2 - pz * sx), EYE - (stance.z + pz * cosx)];
    return nx * eye[0] - nz * sx * eye[1] + nz * cosx * eye[2] > 0;
  }
  const reveal = (el, on) => { el.style.visibility = on ? 'inherit' : 'hidden'; };

  /* 光从左上方来：一小块纸朝向角度 a 时有多暗 */
  const dimF = a => clamp(0.42 * (0.894 - (0.447 * Math.sin(a) + 0.894 * Math.cos(a))), 0, 0.5);
  const dimB = a => clamp(0.42 * (0.894 + (0.447 * Math.sin(a) + 0.894 * Math.cos(a))), 0, 0.5);

  function pose(leaf) {
    const psi = leaf.psi;
    if (leaf.hard) {
      const open = psi > PI - 1e-3;
      leaf.el.style.transform = `translateZ(${open ? -1 : 0.6}px) rotateY(${-psi}rad)`;
      leaf.tipX = W * Math.cos(psi);
      leaf.tipZ = W * Math.sin(psi);
      const front = facing(0, 0, psi);
      reveal(cover, front);
      reveal(inside, !front);
      return;
    }
    const n = leaf.strips.length;
    const bend = calm.matches ? 0 : BEND * Math.sin(psi) * leaf.bend;
    const k = leaves.indexOf(leaf), count = leaves.length;
    const lift = 0.6 + 0.5 * (k * (1 - Math.cos(psi)) / 2 + (count - 1 - k) * (1 + Math.cos(psi)) / 2);
    const base = psi - bend / 2;
    let x = 0, z = lift;
    for (let i = 0; i < n; i++) {
      const a0 = base + bend * i / n, a1 = base + bend * (i + 1) / n, a = (a0 + a1) / 2;
      const s = leaf.strips[i];
      s.el.style.transform = `translate3d(${x.toFixed(2)}px,0,${z.toFixed(2)}px) rotateY(${(-a).toFixed(4)}rad)`;
      const front = facing(x, z, a);
      reveal(s.f, front);
      reveal(s.b, !front);
      if (front) s.fs(dimF(a0), dimF(a1)); else s.bs(dimB(a1), dimB(a0));
      x += leaf.w * Math.cos(a);
      z += leaf.w * Math.sin(a);
    }
    leaf.tipX = x;
    leaf.tipZ = z;
  }

  /* 纸下面该露出哪两页 */
  function place() {
    const low = leaves.length ? leaves[0].v : view;
    const high = leaves.length ? leaves[leaves.length - 1].v + 1 : view;
    const L = leftOf(low), R = rightOf(high);
    /* 纸边只是翘起来看看时，眼前这页还是它：让真正的那页隐形地留在最上面，上面的链接照样能点 */
    const lifted = !away && leaves.length && !leaves[0].hard ? leaves[0] : null;
    const ghost = lifted && (lifted.goal === 0 ? R && rightOf(low) : L && leftOf(high));
    const under = lifted && (lifted.goal === 0 ? R : L);
    for (const page of [...pages, blanks.left, blanks.right]) {
      const on = page === L || page === R;
      page.classList.toggle('is-shown', on);
      page.classList.toggle('is-ghost', page === ghost);
      page.inert = page === under || !(on || page === ghost);
    }
    cover.inert = heading() > 0;
    lidEl.classList.toggle('is-open', low > 0);
    /* 左右两叠纸随着翻动此消彼长。后面还有没写的空白页，所以右边总有一点厚度 */
    const p = low / Math.max(1, lastView());
    stackL.style.transform = `translateZ(-1px) scaleX(${low ? 0.25 + 0.5 * p : 0})`;
    stackR.style.transform = `translateZ(-1px) scaleX(${1 - 0.45 * p})`;
  }

  function cast() {
    const r = leaves[leaves.length - 1], l = leaves[0];
    let reach = 0, dark = 0;
    if (r) {
      reach = clamp((r.tipX + r.tipZ * 0.55) / W, 0, 1.15);
      dark = reach > 0 ? 0.4 * clamp(r.tipZ / (W * 0.3), 0, 1) : 0;
    }
    castR.style.transform = `scaleX(${Math.max(0.001, reach).toFixed(3)})`;
    castR.style.opacity = dark.toFixed(3);
    dark = 0;
    if (l && !l.hard && l.tipX < 0) {
      const k = 0.16 + l.tipZ / W;
      castL.style.transform = `translateX(${(W + l.tipX - 120).toFixed(1)}px) scaleX(${k.toFixed(3)})`;
      dark = 0.5 * clamp(1 - l.tipZ / (W * 1.05), 0, 1) * clamp(l.tipZ / 14, 0, 1);
    }
    castL.style.opacity = dark.toFixed(3);
  }

  /* ───────── 书的姿态、天色 ───────── */

  const aim = { x: 0, y: 0 }, tilt = { x: 0, y: 0 };      // 鼠标位置（-1..1）和跟过去的倾斜

  let opened = 0;                                        // 翻开了多少：0 = 合着，1 = 摊平
  function scene() {
    const open = (1 - Math.cos(lid.psi)) / 2, shut = 1 - open;
    if (open !== opened) say('book:open', opened = open);
    const shift = spread ? -W / 2 * shut : 0;
    if (shut < 1e-4) {
      book.style.transform = `translate3d(${cx}px,${cy}px,0)`;
      Object.assign(stance, { rx: 0, ry: 0, x: cx, z: 0 });
    } else {
      const rx = (15 - tilt.y * 5) * shut, ry = (-21 + tilt.x * 8) * shut, rz = 1.2 * shut;
      book.style.transform = `translate3d(${(cx + shift).toFixed(2)}px,${cy}px,${(-330 * shut).toFixed(1)}px) rotateX(${rx.toFixed(3)}deg) rotateY(${ry.toFixed(3)}deg) rotateZ(${rz.toFixed(3)}deg)`;
      Object.assign(stance, { rx: rx * PI / 180, ry: ry * PI / 180, x: cx + shift, z: -330 * shut });
      foil.setAttribute('cx', (170 + tilt.x * 420).toFixed(0));
      foil.setAttribute('cy', (40 + tilt.y * 300).toFixed(0));
    }
    const thick = 2 + (THICK - 2) * shut;
    board.style.transform = `translateZ(${-thick}px)`;
    fore.style.transform = `translateZ(${-thick / 2}px) rotateY(90deg) scaleX(${thick / 40})`;
    foot.style.transform = `translateZ(${-thick / 2}px) rotateX(-90deg) scaleY(${thick / 40})`;
    spine.style.transform = `translateZ(${(5 - thick) / 2}px) rotateY(-90deg) scaleX(${(thick + 10) / 40})`;
    ground.style.transform = `translateZ(${-thick - 8}px) translate(${6 + 14 * shut}px, ${8 + 16 * shut}px) scaleX(${0.5 + (spread ? 0.5 * open * open : 0)})`;
    night.style.opacity = open.toFixed(3);
    glow.style.opacity = (open * glowLevel).toFixed(3);
  }

  function sway(dt) {
    const k = 1 - Math.exp(-dt / 160);
    tilt.x += (aim.x - tilt.x) * k;
    tilt.y += (aim.y - tilt.y) * k;
    scene();
    return Math.abs(aim.x - tilt.x) + Math.abs(aim.y - tilt.y) > 0.002;
  }

  /* ───────── 翻 ───────── */

  const soft = t => t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t);
  const settleDown = t => 1 - Math.pow(1 - t, 3);

  function launch(v, psi, many) {
    say('book:lift');                                    // 纸要翻起来了：页面上的东西先放回原处，好一起印到纸上
    if (v === 0 && psi) dressLid();                      // 要合上书：封面背后换上第 1 页此刻的样子
    const leaf = v === 0 ? lid : paper(v, many);
    leaf.psi = psi;
    leaf.goal = psi;
    leaf.bend = psi ? -1 : 1;
    leaf.tween = leaf.want = null;
    leaf.peek = leaf.done = false;
    if (psi) leaves.unshift(leaf); else leaves.push(leaf);
    place();
    leaves.forEach(pose);
    cast();
    run(tick);
    return leaf;
  }

  /* dir：往后翻是 1，往前翻是 -1 */
  function depart(dir) {
    if (away) return;
    away = true;
    place();
    say('book:leave', { dir });
  }

  function drop(leaf) {
    if (!leaf.hard) leaf.el.remove();
    else { leaf.tween = leaf.want = null; leaf.peek = false; }
  }

  /* 找到该翻的那张纸：先看空中有没有能接着翻的，没有再从书上掀起一张 */
  function pick(dir, many) {
    if (dir > 0) {
      const back = leaves.find(l => l.goal !== PI);
      if (back) return back;
      const v = leaves.length ? leaves[leaves.length - 1].v + 1 : view;
      return v < lastView() ? launch(v, 0, many) : null;
    }
    const ahead = leaves.filter(l => l.goal !== 0).pop();
    if (ahead) return ahead;
    const v = (leaves.length ? leaves[0].v : view) - 1;
    return v >= 0 ? launch(v, PI, many) : null;
  }

  function fly(leaf, to, opt) {
    const o = opt || {};
    const full = leaf.hard ? 1150 : 880;
    const part = Math.sqrt(Math.abs(to - leaf.psi) / PI);
    leaf.want = null;
    leaf.peek = !!o.peek;
    leaf.done = false;
    if (!o.peek) leaf.goal = to;
    if (!o.peek && !o.back) depart(to ? 1 : -1);
    leaf.tween = {
      from: leaf.psi, to, t: -(o.delay || 0),
      dur: calm.matches ? 160 : Math.max(220, (o.full || full) * part),
      ease: o.ease || soft
    };
    run(tick);
  }

  function turn(dir) {
    const leaf = pick(dir);
    if (!leaf) return false;
    fly(leaf, dir > 0 ? PI : 0);
    return true;
  }

  function tick(dt) {
    for (const leaf of leaves) {
      const before = leaf.psi;
      if (leaf.want != null) {
        leaf.psi += (leaf.want - leaf.psi) * (1 - Math.exp(-dt / 38));
      } else if (leaf.tween) {
        const w = leaf.tween;
        w.t += dt;
        const u = clamp(w.t / w.dur, 0, 1);
        leaf.psi = w.from + (w.to - w.from) * w.ease(u);
        if (u === 1) { leaf.psi = w.to; leaf.tween = null; leaf.done = !leaf.peek; }
      }
      /* 纸边总是走在前面，所以弯的方向跟着运动方向 */
      const moved = leaf.psi - before;
      const lean = Math.abs(moved) > 2e-4 ? Math.sign(moved) : Math.sign(leaf.bend) || 1;
      leaf.bend += (lean - leaf.bend) * (1 - Math.exp(-dt / 130));
    }
    scene();
    leaves.forEach(pose);
    cast();
    const before = leaves.length;
    while (leaves.length && leaves[0].done && leaves[0].goal === PI) { view = leaves[0].v + 1; drop(leaves.shift()); }
    while (leaves.length && leaves[leaves.length - 1].done && leaves[leaves.length - 1].goal === 0) { view = leaves[leaves.length - 1].v; drop(leaves.pop()); }
    if (leaves.length !== before) {
      place();
      pose(lid);
      if (!leaves.length) { cast(); if (away) rest(); }
    }
    return leaves.some(l => l.tween || l.want != null);
  }

  /* 停稳了 */
  function rest() {
    away = false;
    if (queued) {
      const next = queued;
      queued = null;
      goTo(...next);
      if (leaves.length) return;
    }
    const shown = view === 0 ? [] : [leftOf(view), rightOf(view)].filter(p => pages.includes(p));
    if (themeColor) themeColor.content = view ? '#1c1a22' : '#cdd1ce';
    whereEl.textContent = view === 0 ? '书已合上' : '第 ' + shown.map(p => p.dataset.folio).join('、') + ' 页';
    const linked = indexOfHash(location.hash);
    if (linked >= 0 && !shown.includes(pages[linked])) {                     // 已经翻离链接指向的那页，地址也跟着复原
      history.replaceState({ page: currentPage() }, '', location.pathname + location.search);
      document.title = title;
    }
    say('book:rest', { view, shown });
  }

  /* 一口气翻到某一处；跳得很远时只掀起其中几张 */
  function goTo(target, then) {
    target = clamp(target, 0, lastView());
    if (leaves.length) {                               // 空中还有纸：记下来，等它们落下再翻
      queued = [target, then];
      unpeek();
      depart(target > view ? 1 : -1);
      return;
    }
    if (target === view) { if (then) then(); return; }
    if (then) stage.addEventListener('book:rest', () => { if (view === target) then(); }, { once: true });
    const dir = target > view ? 1 : -1;
    const path = [];
    for (let v = view; v !== target; v += dir) path.push(dir > 0 ? v : v - 1);
    const chosen = path.length > 5 ? [...path.slice(0, 2), ...path.slice(-3)] : path;
    chosen.forEach((v, i) => {
      const leaf = launch(v, dir > 0 ? 0 : PI, chosen.length > 2);
      fly(leaf, dir > 0 ? PI : 0, { delay: i * 110, full: 820 });
    });
  }

  /* ───────── 鼠标靠近边缘时，纸先翘起来一点 ───────── */

  function unpeek() {
    for (const leaf of leaves) if (leaf.peek) fly(leaf, leaf.goal, { ease: settleDown, back: true });
  }
  /* 开始滚动时立刻放平，不然看不见正在写的字 */
  function flatten() {
    for (const leaf of leaves) if (leaf.peek) { leaf.peek = false; leaf.tween = { from: leaf.goal, to: leaf.goal, t: 0, dur: 1, ease: soft }; }
    if (leaves.length) run(tick);
  }
  function peek(dir) {
    if (calm.matches || leaves.length) return;
    const leaf = pick(dir);
    if (leaf) fly(leaf, leaf.goal === 0 ? PEEK * (leaf.hard ? 1.5 : 1) : PI - PEEK, { peek: true, ease: settleDown, full: 900 });
  }

  /* ───────── 手势：点、拖 ───────── */

  let grab = null, swallowClick = false;
  let busy = false;                    // 手正拿着别的东西（见 hole.js），纸别跟着翘

  const local = e => ({ x: e.clientX - cx, y: e.clientY - cy });

  /* 在这里点一下会往哪边翻：1 往后，-1 往前，0 不翻 */
  function side(e) {
    if (heading() === 0) return lidEl.contains(e.target) || (leaves.length && book.contains(e.target)) ? 1 : 0;
    const { x, y } = local(e);
    if (y < -LIP || y > H + LIP || x > W + LIP || x < (spread ? -W - LIP : -cx)) return 0;
    const dir = spread ? (x >= 0 ? 1 : -1) : (x < W * 0.26 ? -1 : 1);
    return can(dir) ? dir : 0;
  }

  stage.addEventListener('pointerdown', begin);
  function begin(e) {
    if (!e.isPrimary || e.button !== 0) return;
    swallowClick = false;
    if (e.target.closest('input, textarea, select')) return;
    const { x, y } = local(e);
    const onBook = heading() === 0 ? book.contains(e.target) : y > -LIP && y < H + LIP && x < W + LIP && x > (spread ? -W - LIP : -cx);
    if (!onBook) return;
    grab = { id: e.pointerId, x0: e.clientX, y0: e.clientY, at: x, dir: side(e), link: e.target.closest('a, button'), trail: [], leaf: null };
  }

  window.addEventListener('pointermove', e => {
    if (!grab) { if (!busy) hover(e); return; }
    if (e.pointerId !== grab.id) return;
    const dx = e.clientX - grab.x0, dy = e.clientY - grab.y0;
    if (!grab.leaf) {
      if (grab.dead || Math.hypot(dx, dy) < 7) return;
      const dir = dx < 0 ? 1 : -1;
      const wrongSide = spread && heading() > 0 && dir !== (grab.at >= 0 ? 1 : -1);
      if (Math.abs(dy) > Math.abs(dx) * 1.2 || wrongSide || !can(dir)) {
        grab.dead = true;                              // 不是翻页的动作；松手时也不算点击
        swallowClick = !!grab.link;
        return;
      }
      const leaf = pick(dir);
      if (!leaf) { grab.dead = true; return; }
      leaf.peek = false;
      leaf.tween = null;
      depart(dir);
      grab.leaf = leaf;
      grab.turn = dir;
      grab.e0 = Math.cos(leaf.psi);
      /* 手指捏着纸上的哪一点，那一点就跟着手指走 */
      const radius = spread || dir > 0 ? Math.max(Math.abs(grab.at), W * 0.45) : W * 0.5;
      grab.reach = leaf.hard && spread ? Math.max(W * 0.3, radius - W / 4) : radius;
      swallowClick = true;
      stage.classList.add('is-dragging');
      try { stage.setPointerCapture(e.pointerId); } catch (_) { /* 指针已经离开 */ }
    }
    grab.trail.push([e.timeStamp, e.clientX]);
    while (grab.trail.length > 2 && e.timeStamp - grab.trail[0][0] > 90) grab.trail.shift();
    grab.leaf.want = Math.acos(clamp(grab.e0 + dx / grab.reach, -1, 1));
    run(tick);
  });

  function release(e) {
    if (!grab || e.pointerId !== grab.id) return;
    const g = grab;
    grab = null;
    stage.classList.remove('is-dragging');
    if (g.leaf) {
      const a = g.trail[0], b = g.trail[g.trail.length - 1];
      const moving = a && b && b[0] > a[0] && e.timeStamp - b[0] < 80;      // 停住了再松手，不算甩
      const speed = moving ? (b[1] - a[1]) / (b[0] - a[0]) : 0;
      const past = g.turn > 0 ? g.leaf.want > PI * 0.28 : g.leaf.want > PI * 0.72;   // 掀起约 50° 就算要翻
      const left = e.type === 'pointercancel' ? g.turn < 0 : speed < -0.35 ? true : speed > 0.35 ? false : past;
      fly(g.leaf, left ? PI : 0, { ease: settleDown, full: g.leaf.hard ? 1000 : 760 });
      setTimeout(() => { swallowClick = false; }, 60);
    } else if (e.type === 'pointerup' && !g.dead && !g.link && g.dir) {
      turn(g.dir);
    }
  }
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  stage.addEventListener('dragstart', e => e.preventDefault());

  function hover(e) {
    if (e.pointerType !== 'mouse') return;
    aim.x = clamp(e.clientX / stage.clientWidth * 2 - 1, -1, 1);
    aim.y = clamp(e.clientY / stage.clientHeight * 2 - 1, -1, 1);
    if (heading() === 0 && !calm.matches) run(sway);
    const dir = side(e);
    const link = e.target.closest && e.target.closest('a, button');
    stage.style.cursor = dir && !link ? (heading() === 0 ? 'pointer' : 'grab') : '';
    const { x } = local(e);
    const nearEdge = heading() === 0 ? dir === 1 : dir !== 0 && !link && Math.abs(x) > W * 0.88;
    const peeking = leaves.find(l => l.peek);
    if (peeking) {
      if (!nearEdge) unpeek();
    } else if (nearEdge && !leaves.length) {
      peek(dir);
    }
  }
  root.addEventListener('mouseleave', () => { aim.x = aim.y = 0; if (heading() === 0) run(sway); unpeek(); });
  stage.addEventListener('wheel', flatten, { passive: true });

  /* 拖完松手时，别把它当成点了链接 */
  stage.addEventListener('click', e => {
    if (swallowClick) { e.preventDefault(); e.stopPropagation(); swallowClick = false; }
  }, true);

  /* ───────── 键盘 ───────── */

  document.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowRight') turn(1);
    else if (e.key === 'ArrowLeft') turn(-1);
    else if (e.key === 'Home') goTo(0);
    else if (e.key === 'End') goTo(lastView());
    else return;
    e.preventDefault();
  });
  document.querySelectorAll('[data-turn]').forEach(b => b.addEventListener('click', () => turn(Number(b.dataset.turn))));

  /* ───────── 站内链接 #某页：翻过去 ───────── */

  function openPage(i, focus) {
    goTo(i < 0 ? 0 : viewOf(i), () => {
      const heading = i >= 0 && pages[i].querySelector('h2');
      document.title = heading ? heading.textContent + ' | ' + title : title;
      if (focus && heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
    });
  }

  stage.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const i = indexOfHash(a.hash);
    if (i < 0) return;
    e.preventDefault();
    history.replaceState({ page: currentPage() }, '');
    history.pushState({ page: i }, '', a.hash);
    openPage(i, e.detail === 0);
  });
  window.addEventListener('popstate', e => {
    openPage(e.state && e.state.page != null ? e.state.page : indexOfHash(location.hash));
  });

  /* ───────── 开始 ───────── */

  window.Book = {
    run,
    /* 某一页左上角在窗口里的位置 */
    origin: page => ({ x: cx - (page.dataset.side === 'left' ? W : 0), y: cy }),
    still: () => !leaves.length,
    hold(on) { busy = on; if (on) { unpeek(); stage.style.cursor = ''; } },
    /* 在这里轻点一下：和点书页一样；begin：从这里开始拖书页 */
    tap(e) { const dir = side(e); if (dir) turn(dir); },
    begin,
    /* 书此刻在窗口里的轮廓：翻开时是书页，合上时是封面 */
    outline() {
      if (view) { const left = spread ? cx - W : -9; return [[left, cy], [cx + W, cy], [cx + W, cy + H], [left, cy + H]]; }
      const m = new DOMMatrix(book.style.transform);
      return [[0, -LIP], [W + LIP, -LIP], [W + LIP, H + LIP], [0, H + LIP]].map(([x, y]) => {
        const p = m.transformPoint(new DOMPoint(x - W / 2, y - H / 2, 5)), k = EYE / (EYE - p.z);
        return [vw / 2 + (p.x + W / 2 - vw / 2) * k, vh / 2 + (p.y + H / 2 - vh / 2) * k];
      });
    },
    /* 诗写了多少（0 到 1），四周就亮多少 */
    light(level) {
      glowLevel = 0.42 + 0.58 * level;
      if (view && !leaves.length) scene();
      say('book:light', level);
    }
  };

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { if (stage.clientWidth !== vw || stage.clientHeight !== vh) { layout(); rest(); } }, 120);
  });

  const first = indexOfHash(location.hash);
  layout();
  if (first >= 0) {                                  // 从别处链接到某一页：直接翻开在那里
    view = viewOf(first);
    lid.psi = PI;
    place();
    scene();
    pose(lid);
    const heading = pages[first].querySelector('h2');
    if (heading) document.title = heading.textContent + ' | ' + title;
  } else if (!calm.matches) {
    stage.animate([{ opacity: 0, transform: 'translateY(26px)' }, { opacity: 1, transform: 'none' }], { duration: 800, easing: 'cubic-bezier(.2, .7, .2, 1)' });
  }
  rest();
  root.classList.add('is-ready');
})();
