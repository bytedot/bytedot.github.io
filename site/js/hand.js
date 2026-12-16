/*
 * hand.js：铅笔字
 *
 * 每个字母都是“骨架线”，也就是笔尖真正走过的路线，所以可以一笔一笔写出来。
 * 不依赖任何字体文件。
 *
 * 坐标：基线 y = 0，向上为负；小写字母高 10，上伸部约 17，下伸部约 7。
 * 一笔 = 一串经过点 "x,y x,y ..."；点后面加 ! 表示折角；用 | 隔开下一笔。
 */
(function () {
  'use strict';

  const GLYPHS = {
    a: [8.1, '6.4,-8.7 4.2,-9.8 1.8,-7.9 .8,-4.2 1.9,-.5 4.2,-1 6,-4.8 6.8,-9.5! 6.3,-4 6.6,-.7 8.3,-1.2'],
    b: [7.6, '1.9,-17.2 1.3,-9 1,-1.4! 1.5,-5.6 3.7,-9.5 6.1,-8.4 6.4,-4.4 4.5,-.5 2.3,-.2 .9,-1.9'],
    c: [6.4, '6,-8.5 4.2,-9.8 1.8,-7.8 .9,-3.9 2.4,-.3 4.8,-.7 6.6,-2.5'],
    d: [8.3, '6.2,-8.8 4.1,-9.7 1.7,-7.6 .8,-3.9 2,-.4 4.3,-1.1 6.1,-5 7.2,-17.3! 6.5,-5 6.8,-.7 8.5,-1.3'],
    e: [6.6, '1.2,-4.7 4,-5.5 5.8,-7.7 4.5,-9.8 2.2,-8.6 .9,-4.8 2.1,-.5 4.4,-.6 6.5,-2.6'],
    f: [5.4, '7,-16 5.6,-17.2 3.9,-15.4 3,-9 2.5,-2 2,1.6|.6,-9.3 3.2,-9.8 5.8,-10.1'],
    g: [8, '6.2,-8.7 4.1,-9.8 1.8,-7.8 .8,-4.4 1.9,-1 4.1,-1.5 6,-5.2 6.7,-9.4! 6.3,-2 5.6,3.8 3.6,6.8 1.2,6.3 .4,4.8'],
    h: [7.7, '2,-17.2 1.4,-8 .9,0! 1.5,-4.8 3.8,-9.2 5.7,-8.7 5.9,-5 5.8,-1 7.6,-1.2'],
    i: [3.3, '1.5,-9.5 1.1,-4.4 1.3,-.8 3,-1.4|2.2,-13.7 2.5,-13.2'],
    j: [3.6, '2.2,-9.5 2,-1 1.4,4.8 -.6,6.8 -2.2,5.8|2.8,-13.7 3.1,-13.2'],
    k: [7.1, '1.9,-17.2 1.3,-8 .9,0|5.9,-9.5 3.5,-6.5 1.4,-5.1! 3.7,-4 5.6,-.9 7.3,-.9'],
    l: [3.4, '2,-17.2 1.3,-8 1.3,-1 3.1,-1.5'],
    m: [11, '1.2,-9.4 1.2,-5 .9,0! 1.5,-5 3.4,-9.2 4.9,-8.5 5,-4.5 4.7,0! 5.3,-5 7.2,-9.2 8.9,-8.5 9.1,-4.5 9.1,-.9 10.9,-1.2'],
    n: [7.7, '1.2,-9.4 1.2,-5 .9,0! 1.5,-4.9 3.7,-9.3 5.7,-8.7 5.9,-5 5.8,-1 7.6,-1.2'],
    o: [7.2, '4.2,-9.7 1.9,-8.1 .8,-4.4 2.1,-.4 4.5,-.7 6.3,-4.2 5.9,-8.1 4,-9.8 3,-9.3'],
    p: [7.5, '1.3,-9.4 1.1,-2 .6,6.9! 1.4,-4.4 3.6,-9.4 6,-8.3 6.4,-4.4 4.6,-.5 2.4,-.4 1.1,-2.2'],
    q: [7.9, '6.2,-8.7 4.1,-9.8 1.8,-7.8 .8,-4.4 1.9,-.6 4.1,-1.3 6,-5.2 6.7,-9.4! 6.2,0 5.8,6.9 7.6,5'],
    r: [5.5, '1.2,-9.4 1.2,-5 .9,0! 1.6,-4.6 3.2,-8.6 4.9,-9.4 5.7,-8.6'],
    s: [6, '5.3,-8.7 3.6,-9.8 1.8,-8.4 2.5,-6.3 4.6,-4.4 5,-2 3.2,-.2 .8,-1'],
    t: [5.2, '3.2,-14.6 2.5,-7 2.4,-1.5 3.6,-.3 5.2,-1.6|.5,-9.5 2.9,-9.9 5.7,-10.1'],
    u: [8, '1.3,-9.4 1,-4.4 1.8,-.6 3.9,-1 5.9,-5 6.6,-9.4! 6.1,-4 6.4,-.8 8.1,-1.3'],
    v: [6.8, '1,-9.4 2.2,-4.4 3.3,-.4! 4.9,-4.8 6.6,-9.4'],
    w: [9.8, '1,-9.4 1.7,-4.4 2.7,-.4! 4.2,-4.8 5.1,-8.4! 5.7,-4 6.8,-.4! 8.4,-4.8 9.6,-9.4'],
    x: [7, '1.2,-9.2 3.3,-4.8 5.4,-.5 6.8,-1|6.3,-9.4 3.5,-4.8 .6,-.2'],
    y: [7.7, '1.3,-9.4 1.1,-4.9 2,-1.5 4,-1.8 5.9,-5.2 6.5,-9.4! 6,-1.6 5.2,3.8 3.1,6.8 .8,6'],
    z: [6.8, '1.1,-8.9 3.4,-9.4 5.8,-9.1! 3.4,-4.7 .8,-.4! 3.4,-.7 6.4,-.5'],

    A: [10, '.2,.1 3.2,-7.4 6.1,-15.6! 7.6,-8 9,-.1|1.9,-5.3 5,-5.8 8.5,-5.9'],
    B: [9.6, '2,-15.3 1.6,-8 1.2,-.2|.3,-14.2 4.4,-15.6 7.3,-13.6 6.2,-9.8 2.6,-8.3! 6.6,-7.9 8.5,-4.9 6.5,-1 2.8,.1 .4,-.5'],
    C: [10, '9.6,-12.9 7.1,-15.5 3.4,-13.2 1,-7.6 2.5,-1.4 6.2,0 9.6,-2.6'],
    D: [11.6, '2,-15.2 1.6,-8 1.2,-.2|-.3,-14.2 4.4,-15.5 9,-13 10.3,-7.8 7.5,-1.9 2.8,.1 -.2,-.4'],
    E: [8.6, '8,-15 4.8,-15.5 2,-15.1! 1.6,-8 1.2,-.2! 4.4,-.1 8,-.8|1.7,-8 4.2,-8.2 6.6,-8.5'],
    F: [8, '2,-15.2 1.6,-8 1.2,.1|.4,-14.9 4.6,-15.4 8.8,-15.5|1.7,-8 4.2,-8.2 6.6,-8.5'],
    G: [11.4, '9.8,-12.8 7.3,-15.5 3.4,-13.3 1,-7.6 2.4,-1.5 5.9,-.1 8.8,-2.4 9.3,-6.3!|5.9,-6.4 8.4,-6.6 10.9,-6.8'],
    H: [11.4, '2,-15.3 1.6,-8 1.2,0|9.8,-15.4 9.3,-8 8.9,-.1|1.6,-7.6 5.4,-8 9.3,-8.1'],
    I: [4, '2.2,-15.3 1.7,-8 1.4,0'],
    J: [7.4, '6.2,-15.3 5.9,-7 5,-1.4 2.6,.1 .6,-2'],
    K: [9.8, '2,-15.3 1.6,-8 1.2,0|8.8,-15.3 5,-10.4 1.8,-7.6! 5.2,-5.2 7.6,-1.2 9.8,-.5'],
    L: [8, '2,-15.3 1.6,-8 1.2,-.2! 4.4,0 8,-.8'],
    M: [13.8, '1.2,0 2,-8 2.9,-15.3! 4.8,-9 6.8,-4.2! 9.2,-9.6 11.6,-15.3! 12,-8 12.4,-.2'],
    N: [11.8, '1.2,0 1.6,-8 2.2,-15.3! 5.6,-8 9.2,-.2! 9.7,-8 10.4,-15.4'],
    O: [12.2, '7,-15.4 3.2,-13.5 1,-7.8 2.4,-1.6 6,.1 9.8,-2.8 11.1,-8.8 9.2,-14 6.2,-15.5 4.6,-14.9'],
    P: [9, '2,-15.2 1.6,-8 1.2,.1|.3,-14.2 4.6,-15.6 8,-13.2 7.2,-9 4.2,-7.2 2,-7.4'],
    Q: [12.2, '7,-15.4 3.2,-13.5 1,-7.8 2.4,-1.6 6,.1 9.8,-2.8 11.1,-8.8 9.2,-14 6.2,-15.5|6.8,-3.6 9,-1.2 12,1.4'],
    R: [9.8, '2,-15.2 1.6,-8 1.2,.1|.3,-14.2 4.5,-15.6 7.8,-13.4 7.1,-9.6 4.2,-7.7 2.1,-7.5! 5,-5 7.6,-1.2 9.9,-.6'],
    S: [8.6, '8,-13.2 5.7,-15.4 2.7,-13.5 3.1,-10 6.3,-7.2 7.4,-3.6 4.8,-.1 .9,-1.7'],
    T: [9, '-.2,-14.7 4.8,-15.1 10.2,-15.6|5.3,-15 4.8,-8 4.4,.1'],
    U: [11, '2,-15.3 1.4,-7 2.8,-1 6,-.2 8.6,-3.6 9.8,-15.4'],
    V: [10, '.8,-15.3 2.8,-7 4.6,-.2! 7.2,-7.6 10,-15.4'],
    W: [14.4, '.4,-15.2 1.7,-7 3.2,-.3! 5.4,-7 7.1,-13! 8.4,-6 9.8,-.3! 12.2,-7.6 14.2,-15.4'],
    X: [9.8, '1,-15.3 5,-7.8 9,-.2|9.2,-15.4 5,-7.8 .6,0'],
    Y: [9.4, '1,-15.3 3,-10 5,-7.6|9.4,-15.4 6.4,-9.6 4.4,-5 3.4,.1'],
    Z: [9.6, '1.2,-14.8 5,-15.4 9,-15.2! 5,-7.6 .8,-.4! 5,-.5 9.2,-.6'],

    0: [9, '5,-14.8 2.2,-12.6 1.1,-7.2 2.2,-1.4 4.6,0 7.2,-3 8,-8.4 6.8,-13.4 4.6,-14.9'],
    1: [5.4, '1,-11.8 3,-13.6 4.2,-15.2! 3.6,-7 3.2,0'],
    2: [8.6, '1.4,-12 3.6,-14.8 6.6,-13.4 6.2,-9.4 3.2,-4.6 .9,-.5! 4,-.6 8,-.8'],
    3: [8.2, '1.4,-13.2 4,-14.9 6.6,-13 5.8,-9.6 3.2,-8.2! 6.2,-7.6 7.2,-4.4 5,-.6 2.2,-.1 .6,-1.8'],
    4: [8.6, '5.6,-15 3.2,-9.4 .8,-5! 4.4,-5 8.2,-5.4|6.4,-9.6 5.8,-4.6 5.4,.3'],
    5: [8.2, '7.2,-14.8 4.6,-14.7 2.4,-14.3! 1.9,-11 1.6,-8.4! 4.4,-9.4 7,-7 6.6,-2.6 3.8,-.1 .8,-1.2'],
    6: [8.4, '6.8,-14.6 3.4,-11 1.2,-5.4 2.2,-.8 5,-.4 7.2,-3.6 6.2,-7 3.6,-7.2 1.4,-4.6'],
    7: [7.8, '.8,-14.2 4,-14.8 7.4,-14.6! 5.2,-8.6 3,.1'],
    8: [8.4, '6.6,-13 4.2,-14.9 2,-13 3,-9.4 6,-6.4 6.8,-2.6 4.2,0 1.4,-2.2 2.4,-6 5.6,-9.2 6.8,-12.6 6,-14'],
    9: [8.4, '7,-12.2 4.6,-14.8 1.8,-12.8 1.4,-8.8 3.6,-7.2 6,-9.2 7,-13! 6.4,-6 5.2,.1'],

    ',': [3.2, '1.7,-.9 1.9,.6 .7,3'],
    ';': [3.4, '2.2,-7 2.5,-6.5|1.7,-.9 1.9,.6 .7,3'],
    ':': [3.2, '2,-7 2.3,-6.5|1.4,-.6 1.7,-.1'],
    '.': [3, '1.3,-.5 1.6,0'],
    '!': [3.6, '2.2,-15.6 1.8,-9 1.5,-4.4|1.3,-.5 1.6,0'],
    '?': [7, '1.2,-12.6 3.2,-15 6,-13.6 5.4,-10.2 3.2,-7.6 2.9,-4.4|2.6,-.5 2.9,0'],
    "'": [2.6, '1.9,-16.4 1.4,-13.4'],
    '-': [6, '1,-5 5,-5.2'],
    '/': [6.4, '6,-16 .4,1.4'],
    '@': [13, '9,-8 7,-9.4 4.8,-6.8 5,-3.8 7,-3.6 8.8,-7.8! 8.5,-4 10.2,-3.4 12,-6.6 11.2,-11.4 7.4,-13.6 3,-11.4 1,-5.8 2.8,.6 7,2.6 10.6,1.4']
  };
  const SPACE = 4.6;

  /* 固定种子的随机数：同一段字每次写出来都一样 */
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* "x,y x,y! ..." → 以折角分段的控制点 */
  function parse(src) {
    return src.split('|').map(stroke => {
      const runs = [[]];
      const pts = stroke.trim().split(/\s+/);
      pts.forEach((token, i) => {
        const corner = token.endsWith('!');
        const [x, y] = (corner ? token.slice(0, -1) : token).split(',').map(Number);
        runs[runs.length - 1].push([x, y]);
        if (corner && i < pts.length - 1) runs.push([[x, y]]);
      });
      return runs;
    });
  }
  const parsed = {};
  for (const key in GLYPHS) parsed[key] = { adv: GLYPHS[key][0], strokes: parse(GLYPHS[key][1]) };

  /* 向心 Catmull-Rom：平滑经过每个控制点 */
  function spline(points, step) {
    if (points.length < 2) return points.slice();
    if (points.length === 2) {
      const [a, b] = points;
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
      return Array.from({ length: n + 1 }, (_, i) => [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]);
    }
    const mirror = (a, b) => [2 * a[0] - b[0], 2 * a[1] - b[1]];
    const last = points.length - 1;
    const P = [mirror(points[0], points[1]), ...points, mirror(points[last], points[last - 1])];
    const out = [points[0].slice()];
    for (let i = 1; i < P.length - 2; i++) {
      const [p0, p1, p2, p3] = [P[i - 1], P[i], P[i + 1], P[i + 2]];
      const knot = (a, b) => Math.max(1e-4, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])));
      const t1 = knot(p0, p1), t2 = t1 + knot(p1, p2), t3 = t2 + knot(p2, p3);
      const n = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
      for (let k = 1; k <= n; k++) {
        const t = t1 + (t2 - t1) * k / n;
        const at = d => {
          const a1 = (t1 - t) / t1 * p0[d] + t / t1 * p1[d];
          const a2 = (t2 - t) / (t2 - t1) * p1[d] + (t - t1) / (t2 - t1) * p2[d];
          const a3 = (t3 - t) / (t3 - t2) * p2[d] + (t - t2) / (t3 - t2) * p3[d];
          const b1 = (t2 - t) / t2 * a1 + t / t2 * a2;
          const b2 = (t3 - t) / (t3 - t1) * a2 + (t - t1) / (t3 - t1) * a3;
          return (t2 - t) / (t2 - t1) * b1 + (t - t1) / (t2 - t1) * b2;
        };
        out.push([at(0), at(1)]);
      }
    }
    return out;
  }

  /* 一笔：采样点 + 每个点的粗细 + 累计长度（都已换算成像素） */
  function makeStroke(points, unit, weight, random) {
    const n = points.length;
    const x = new Float32Array(n), y = new Float32Array(n), w = new Float32Array(n), at = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      x[i] = points[i][0]; y[i] = points[i][1];
      at[i] = i ? at[i - 1] + Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]) : 0;
    }
    const length = at[n - 1] || 0.01;
    const drift = random() * 6.28, drift2 = random() * 6.28;
    for (let i = 0; i < n; i++) {
      const j = Math.min(i + 1, n - 1), k = Math.max(i - 1, 0);
      const dx = x[j] - x[k], dy = y[j] - y[k], d = Math.hypot(dx, dy) || 1;
      const press = 1 + 0.2 * (dy / d) - 0.06 * Math.abs(dx / d);              // 向下的笔画重一点
      const u = at[i] / unit;
      const wobble = 1 + 0.09 * Math.sin(u * 0.9 + drift) + 0.06 * Math.sin(u * 2.3 + drift2);
      const head = Math.min(1, 0.62 + at[i] / (unit * 2.4));
      const tail = Math.min(1, 0.42 + (length - at[i]) / (unit * 3.4));
      w[i] = length < unit * 1.4 ? weight * 1.45 : weight * press * wobble * Math.min(head, tail);   // 点要按实
    }
    return { x, y, w, at, length };
  }

  function measure(text, spacing) {
    let x = 0;
    for (const ch of text) x += ch === ' ' ? SPACE : (parsed[ch] ? parsed[ch].adv + spacing : SPACE);
    return x;
  }

  /*
   * 把一行字排成笔画。
   * opt: x, y（基线）, unit（每单位多少像素，字高 = 10 * unit）, weight, slant, spacing, seed, loose
   */
  function layout(text, opt) {
    const { x: x0, y: y0, unit } = opt;
    const weight = opt.weight || unit * 1.05;
    const slant = opt.slant == null ? 0.13 : opt.slant;
    const spacing = opt.spacing == null ? 0.35 : opt.spacing;
    const loose = opt.loose == null ? 1 : opt.loose;
    const random = rng(opt.seed || 1);
    const phase = random() * 6.28;
    const jit = a => (random() - 0.5) * 2 * a * loose;
    const strokes = [];
    let pen = 0;
    for (const ch of text) {
      const glyph = parsed[ch];
      if (!glyph) { pen += SPACE + jit(0.35); continue; }
      const gx = pen + jit(0.22);
      const gy = jit(0.28) + 0.42 * loose * Math.sin(pen * 0.021 + phase);      // 基线微微起伏
      const scale = 1 + jit(0.035), lean = slant + jit(0.025);
      for (const runs of glyph.strokes) {
        const pts = [];
        let shared = null;
        for (const run of runs) {
          const moved = run.map(([px, py], i) => {
            if (i === 0 && shared) return shared;
            return [px + jit(0.2), py + jit(0.2)];
          });
          shared = moved[moved.length - 1];
          const s = spline(moved, 0.55);
          pts.push(...(pts.length ? s.slice(1) : s));
        }
        strokes.push(makeStroke(
          pts.map(([px, py]) => [x0 + (gx + px * scale - py * scale * lean) * unit, y0 + (gy + py * scale) * unit]),
          unit, weight, random
        ));
      }
      pen += glyph.adv + spacing;
    }
    return strokes;
  }

  /* 自由线条（简笔画用）：points 为已是像素坐标的控制点串 */
  function line(src, opt) {
    const random = rng(opt.seed || 7);
    const k = opt.scale || 1, wob = opt.wobble == null ? 0.9 : opt.wobble;
    return parse(src).map(runs => {
      const pts = [];
      for (const run of runs) {
        const s = spline(run.map(([x, y]) => [x * k, y * k]), 2.2);
        pts.push(...(pts.length ? s.slice(1) : s));
      }
      const p1 = random() * 6.28, p2 = random() * 6.28;
      pts.forEach((p, i) => {
        p[0] += wob * Math.sin(i * 0.13 + p1) + (opt.x || 0);
        p[1] += wob * Math.sin(i * 0.11 + p2) + (opt.y || 0);
      });
      return makeStroke(pts, opt.unit || 4, opt.weight || 2.2, random);
    });
  }

  /* 笔画 → 变宽的带状多边形。to：只画到这个长度（写到一半时用） */
  function ribbon(ctx, s, to) {
    const n = s.x.length;
    let last = n - 1, ex = s.x[last], ey = s.y[last], ew = s.w[last];
    if (to != null && to < s.length) {
      if (to <= 0) return;
      last = 1;
      while (last < n - 1 && s.at[last] < to) last++;
      const seg = s.at[last] - s.at[last - 1] || 1, f = Math.min(1, Math.max(0, (to - s.at[last - 1]) / seg));
      ex = s.x[last - 1] + (s.x[last] - s.x[last - 1]) * f;
      ey = s.y[last - 1] + (s.y[last] - s.y[last - 1]) * f;
      ew = s.w[last];
    }
    const L = [], R = [];
    for (let i = 0; i <= last; i++) {
      const cx = i === last ? ex : s.x[i], cy = i === last ? ey : s.y[i], hw = (i === last ? ew : s.w[i]) / 2;
      const a = Math.max(0, i - 1), b = Math.min(last, i + 1);
      const bx = b === last ? ex : s.x[b], by = b === last ? ey : s.y[b];
      let tx = bx - s.x[a], ty = by - s.y[a];
      const d = Math.hypot(tx, ty) || 1; tx /= d; ty /= d;
      L.push(cx - ty * hw, cy + tx * hw);
      R.push(cx + ty * hw, cy - tx * hw);
    }
    ctx.beginPath();
    ctx.moveTo(L[0], L[1]);
    for (let i = 2; i < L.length; i += 2) ctx.lineTo(L[i], L[i + 1]);
    ctx.arc(ex, ey, ew / 2, Math.atan2(L[L.length - 1] - ey, L[L.length - 2] - ex), Math.atan2(R[R.length - 1] - ey, R[R.length - 2] - ex), true);
    for (let i = R.length - 2; i >= 0; i -= 2) ctx.lineTo(R[i], R[i + 1]);
    ctx.arc(s.x[0], s.y[0], s.w[0] / 2, Math.atan2(R[1] - s.y[0], R[0] - s.x[0]), Math.atan2(L[1] - s.y[0], L[0] - s.x[0]), true);
    ctx.closePath();
    ctx.fill();
  }

  /* 带纸纹颗粒的填充图案。faint 是纸的凹坑（没蹭到多少颜色）有多浓，solid 是实处有多浓，满格 255 */
  const tiles = {};
  function grain(ctx, rgb, faint, solid) {
    const key = [rgb, faint, solid].join();
    if (!tiles[key]) {
      const n = 128, random = rng(52), tile = document.createElement('canvas');
      tile.width = tile.height = n;
      const g = tile.getContext('2d'), img = g.createImageData(n, n);
      for (let i = 0; i < n * n; i++) {
        const tooth = random() + random() * 0.6;
        img.data.set([...rgb, tooth < 0.22 ? faint : solid + random() * 62], i * 4);
      }
      g.putImageData(img, 0, 0);
      tiles[key] = tile;
    }
    return ctx.createPattern(tiles[key], 'repeat');
  }
  const graphite = ctx => grain(ctx, [47, 44, 54], 96, 178);                   // 石墨

  /* 一组线条和色块占多大地方：中心 cx, cy，半宽 hw，半高 hh */
  function bounds(layers) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const grow = (x, y, r) => { x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); y0 = Math.min(y0, y - r); y1 = Math.max(y1, y + r); };
    for (const { strokes, disc } of layers) {
      if (disc) grow(...disc);
      for (const s of strokes || []) for (let i = 0; i < s.x.length; i++) grow(s.x[i], s.y[i], 0);
    }
    return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, hw: (x1 - x0) / 2, hh: (y1 - y0) / 2 };
  }

  /* 建一张与 CSS 尺寸对应的高分屏画布 */
  function fit(canvas, width, height) {
    const dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  function draw(ctx, strokes) {
    ctx.fillStyle = graphite(ctx);
    for (const s of strokes) ribbon(ctx, s);
  }

  window.Hand = { layout, line, measure, ribbon, grain, graphite, bounds, fit, draw, rng };
})();
