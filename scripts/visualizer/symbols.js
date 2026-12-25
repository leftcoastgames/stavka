/*
 * STAVKA tactical map symbols: shared geometry. Plain script, no dependencies,
 * no assets. It sets one global, STAVKA_SYMBOLS, so the same file runs in Node
 * (bible and visualizer builds) and inside the single-file visualizer.
 *
 * Every drawing is authored in millimetres on the sheet at the drafting scale
 * of 1 : 20 000 (1 mm = 20 m). The symbol bible prints them at that size; the
 * visualizer multiplies by 20 to place them on a map measured in metres.
 *
 * Shapes come from the sources graded in the bible. Sizes in millimetres are
 * STAVKA drafting constants (grade S): the period plates print the signs at
 * book size and no opened source fixes their size on a map.
 */
(function (root) {
  'use strict';

  const n = (v) => Math.round(v * 100) / 100;

  /** Line weights in millimetres: pencil for unit frames, pen for detail. */
  const MM = { frame: 0.5, line: 0.35, heavy: 0.9, thin: 0.25 };
  const PAPER = { scale: 20000, mPerMm: 20, pxPerMm: 3.78, a4: [210, 297] };

  /**
   * Stroke options. k scales line weights (the visualizer uses it to turn
   * paper weights into screen pixels), dk scales dash patterns, dash forces a
   * dashed line, cls adds a class.
   */
  function attrs(o, w, dash) {
    const k = o.k ?? 1;
    const d = dash ?? o.dash;
    const dk = o.dk ?? 1;
    const cls = 'ln' + (o.cls ? ' ' + o.cls : '');
    let out = ` class="${cls}" stroke-width="${n(w * k)}"`;
    if (d) out += ` stroke-dasharray="${d.split(' ').map((x) => n(+x * dk)).join(' ')}"`;
    return out;
  }

  const line = (x1, y1, x2, y2, o = {}, w = MM.line, dash) =>
    `<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}"${attrs(o, w, dash)}/>`;
  const path = (d, o = {}, w = MM.line, dash) => `<path d="${d}"${attrs(o, w, dash)}/>`;
  const poly = (pts, o = {}, w = MM.line, close = false) =>
    `<${close ? 'polygon' : 'polyline'} points="${pts.map((p) => n(p[0]) + ',' + n(p[1])).join(' ')}"${attrs(o, w)}/>`;
  const circle = (cx, cy, r, o = {}, w = MM.line) =>
    `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}"${attrs(o, w)}/>`;
  const ellipse = (cx, cy, rx, ry, o = {}, w = MM.frame) =>
    `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(ry)}"${attrs(o, w)}/>`;
  const rect = (x, y, w, h, o = {}, sw = MM.line) =>
    `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}"${attrs(o, sw)}/>`;
  const disc = (cx, cy, r) => `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" class="fl"/>`;
  const shape = (pts) => `<polygon points="${pts.map((p) => n(p[0]) + ',' + n(p[1])).join(' ')}" class="fl"/>`;
  const boxf = (x, y, w, h) => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" class="fl"/>`;
  const fpath = (d) => `<path d="${d}" class="fl"/>`;
  const text = (x, y, s, size, o = {}) =>
    `<text x="${n(x)}" y="${n(y)}" font-size="${n(size * (o.tk ?? 1))}" text-anchor="middle" dominant-baseline="central"${o.cls ? ` class="${o.cls}"` : ''}>${s}</text>`;

  /** Filled arrowhead: tip at (x, y), pointing along ang (radians, 0 = right). */
  function head(x, y, ang, len, wid) {
    const c = Math.cos(ang), s = Math.sin(ang);
    const bx = x - len * c, by = y - len * s;
    const px = (-wid / 2) * s, py = (wid / 2) * c;
    return shape([[x, y], [bx + px, by + py], [bx - px, by - py]]);
  }
  /** Open arrowhead: two strokes meeting at the tip. */
  function vhead(x, y, ang, len, o = {}, w = MM.line) {
    const c = Math.cos(ang), s = Math.sin(ang);
    const bx = x - len * c, by = y - len * s;
    const px = (-len * 0.6) * s, py = (len * 0.6) * c;
    return line(bx + px, by + py, x, y, o, w) + line(bx - px, by - py, x, y, o, w);
  }
  const crossX = (cx, cy, a, o = {}, w = MM.line) =>
    line(cx - a, cy - a, cx + a, cy + a, o, w) + line(cx - a, cy + a, cx + a, cy - a, o, w);

  /* ---------------------------------------------------------------- RKKA units */

  const gun = (o = {}, k = 1) =>
    line(0, -1.6 * k, 0, 1.6 * k, o, MM.line) +
    line(-0.95 * k, 1.5 * k, -0.65 * k, -1.0 * k, o, MM.line) +
    line(0.95 * k, 1.5 * k, 0.65 * k, -1.0 * k, o, MM.line);

  /** The period abbreviations, as Gerasimov's rule 5 asks (black, shortened). */
  const RKKA = {
    rifle: (o) => ellipse(0, 0, 6, 3.5, o, MM.frame),
    tank: (o) => poly([[0, -3], [5, 0], [0, 3], [-5, 0]], o, MM.frame, true),
    artillery: (o) => circle(0, 0, 3.4, o, MM.frame) + gun(o, 0.85),
    hq: (o) => line(0, 3.6, 0, -4.4, o, MM.frame) + shape([[0, -4.4], [4.2, -3.1], [0, -1.8]]),
    op: (o) => poly([[0, -2.6], [2.5, 1.45], [-2.5, 1.45]], o, MM.frame, true),
    patrol: (o) => circle(0, 0, 1.5, o, MM.frame),
    column: (o) =>
      path('M-12 0q2.75 -2.6 5.5 0t5.5 0t5.5 0t5.5 0', o, MM.frame) +
      head(13.2, 0, 0, 3.2, 3.8),
    attack: (o) => line(-12, 0, 10.2, 0, o, MM.frame) + head(13.2, 0, 0, 3, 4.2),
    front: (o) => line(-12, 0, 12, 0, o, MM.heavy),
    trenchline: (o) =>
      poly([[-12, 0], [-9, -1.6], [-6, 0], [-3, -1.6], [0, 0], [3, -1.6], [6, 0], [9, -1.6], [12, 0]], o, MM.frame),
    runner: (o) => circle(0, 0, 1.2, o, MM.line),
  };
  const RKKA_BOX = {
    rifle: [12, 7], tank: [10, 6], artillery: [6.8, 6.8], hq: [4.2, 8], op: [5, 4.05], patrol: [3, 3],
    column: [26, 5], attack: [26, 4.2], front: [24, 1], trenchline: [24, 3.2], runner: [2.4, 2.4],
  };

  /** Overlay: the cross a staff officer puts over a destroyed enemy object. */
  const crossOver = (w, h, o = {}) => line(-w / 2 - 1, -h / 2 - 1, w / 2 + 1, h / 2 + 1, o, MM.frame) +
    line(-w / 2 - 1, h / 2 + 1, w / 2 + 1, -h / 2 - 1, o, MM.frame);

  /* ------------------------------------------------- RKKA fieldworks (Pril. 3) */

  const demolitionAt = (x, o) =>
    circle(x, 0.55, 0.6, o, MM.line) +
    line(x - 0.16, 0, x - 0.75, -1.1, o, MM.line) + line(x + 0.16, 0, x + 0.75, -1.1, o, MM.line);

  const FIELD = {
    trench: (o) => {
      // An arc of trench with its ticks on the inner side, and a short traverse arc.
      let s = path('M-4 1.3A7.6 7.6 0 0 1 4 1.3', o, MM.line);
      for (let i = 0; i < 9; i++) {
        const t = (-28 + i * 7) * (Math.PI / 180);
        const cx = 0, cy = 7.76, r = 7.6;
        const x1 = cx + r * Math.sin(t), y1 = cy - r * Math.cos(t);
        const x2 = cx + (r - 0.85) * Math.sin(t), y2 = cy - (r - 0.85) * Math.cos(t);
        s += line(x1, y1, x2, y2, o, MM.thin);
      }
      s += path('M4.3 2.6A2.9 2.9 0 0 1 6.4 4.9', o, MM.line);
      return s;
    },
    sap: (o) => poly([[-3.5, 0.6], [-1.8, -0.6], [0, 0.6], [1.8, -0.6], [3.5, 0.6]], o, MM.line),
    slit: (o) => line(-1.4, -0.3, 1.4, -0.3, o, MM.line) + line(-1.4, 0.5, 1.4, 0.5, o, MM.line) + line(0, -1.25, 0, -0.7, o, MM.thin),
    shelter: (o) =>
      path('M-1.6 -0.6L-1.6 0.9L1.6 0.9L1.6 -0.6L0.85 -0.6', o, MM.line) +
      path('M0.85 -0.6A0.45 0.45 0 0 0 -0.05 -0.6', o, MM.line) +
      path('M-0.05 -0.6L-0.05 -1.15L-1.1 -1.15', o, MM.thin),
    op: RKKA.op,
    hmg: (o) => line(0, -1.7, 0, 1.5, o, MM.line) + path('M-1.5 1A1.7 1.7 0 0 1 1.5 1', o, MM.line),
    lmg: (o) => line(2.4, 0, -1.3, 0, o, MM.line) + shape([[-2.5, 0], [-1.1, -0.8], [-1.1, 0.8]]),
    aamg: (o) => circle(0, 0, 1.6, o, MM.line) + line(0, -1.05, 0, 0.95, o, MM.line),
    mortar: (o) =>
      line(-2.7, -1.6, 1.2, 0.35, o, MM.line) + line(-2.7, 0.7, 0.9, 1.75, o, MM.line) +
      path('M1.2 0.35A1 1 0 0 1 0.9 1.75', o, MM.line) + disc(1.55, 1.0, 0.55),
    atgun: (o) =>
      line(-2.4, 0, 2.1, 0, o, MM.line) + disc(2.45, 0, 0.55) +
      line(-0.3, 0.7, 0.5, -0.7, o, MM.thin) + line(-2.1, 0.95, -1.3, 0.3, o, MM.thin),
    gun: (o) => gun(o),
    battery: (o) => circle(0, 0, 3.2, o, MM.frame) + gun(o),
    aabattery: (o) => circle(0, 0, 3.2, o, MM.frame) + gun(o),
    gunposition: (o) =>
      line(-7, 1.7, 7, 1.7, o, MM.line) +
      path('M-5.4 1.7A2.6 2.6 0 0 1 -0.2 1.7', o, MM.line) + path('M0.2 1.7A2.6 2.6 0 0 1 5.4 1.7', o, MM.line) +
      `<g transform="translate(-2.8 0.2)">${gun(o, 0.8)}</g><g transform="translate(2.8 0.2)">${gun(o, 0.8)}</g>`,
    firemain: (o) => line(11, 0, -10, 0, o, MM.line) + head(-13, 0, Math.PI, 3, 2.4),
    fireaux: (o) => line(11, 0, -10, 0, o, MM.line, '2.2 1.6') + head(-13, 0, Math.PI, 3, 2.4),
    dot: (o) =>
      circle(0.7, 0, 1.5, o, MM.line) +
      line(-0.6, -0.6, -3.2, -1.4, o, MM.line) + vhead(-3.6, -1.5, Math.PI, 1.1, o, MM.thin) +
      line(-0.6, 0.6, -3.2, 1.4, o, MM.line) + vhead(-3.6, 1.5, Math.PI, 1.1, o, MM.thin),
    dzot: (o) =>
      circle(0.7, 0, 1.5, o, MM.line) + disc(0.7, 0, 0.35) + line(-0.8, 0, -3.3, 0, o, MM.line) + vhead(-3.7, 0, Math.PI, 1.1, o, MM.thin),
    dugtank: (o) =>
      path('M-1.6 1.2A1.6 2.4 0 0 1 1.6 1.2', o, MM.line) + line(0, -1.2, 0, -2.3, o, MM.line) +
      disc(0, -2.65, 0.35) + ellipse(0, 0.15, 0.45, 0.7, o, MM.thin),
    wire: (o) => line(-4.5, 0, 4.5, 0, o, MM.line) + [-2.6, 0, 2.6].map((x) => crossX(x, 0, 0.7, o, MM.thin) + circle(x, 0, 0.3, o, MM.thin)).join(''),
    rogatki: (o) => line(-5, 0, 5, 0, o, MM.line) + [-2.6, 0, 2.6].map((x) => crossX(x, 0, 0.75, o, MM.thin)).join(''),
    abatis: (o) => {
      const branch = (x0, y0, x1, y1, side) => {
        let s = line(x0, y0, x1, y1, o, MM.thin);
        for (let i = 1; i <= 5; i++) {
          const t = i / 6, px = x0 + (x1 - x0) * t, py = y0 + (y1 - y0) * t;
          // a short twig at right angles to the spine, on the given side
          const dx = (y1 - y0), dy = -(x1 - x0), L = Math.hypot(dx, dy);
          s += line(px, py, px + (dx / L) * 0.9 * side, py + (dy / L) * 0.9 * side, o, MM.thin);
        }
        return s;
      };
      return branch(-4.8, 0.8, -1.5, -0.7, 1) + branch(0.7, -0.7, 4.0, 0.8, -1);
    },
    escarp: (o) =>
      poly([[-5, 0], [-3.7, 0], [-3.0, -1.0], [-2.0, 0], [-1.3, -1.0], [-0.3, 0], [0.4, -1.0], [1.4, 0], [2.1, -1.0], [3.1, 0], [5, 0]], o, MM.line),
    atditch: (o) => line(-6, -0.7, 6, -0.7, o, MM.line) + line(-6, 0.7, 6, 0.7, o, MM.line) + line(-6, 0, 6, 0, o, MM.thin, '1.6 1.1'),
    atobst: (o) => {
      let s = [-2.4, -0.8, 0.8, 2.4].map((x) => shape([[x, -1.3], [x + 0.65, -0.2], [x - 0.65, -0.2]])).join('');
      for (let i = 0; i < 8; i++) s += line(-3.0 + i * 0.82, 0.3, -2.35 + i * 0.82, 1.3, o, MM.thin);
      return s;
    },
    demolition: (o) => demolitionAt(-1.6, o) + demolitionAt(1.6, o),
    airfield: (o) =>
      rect(-3.7, -1.7, 3.4, 3.4, o, MM.line) + text(-2.0, 0.1, 'А', 3, o) +
      circle(2.6, 0, 1.7, o, MM.line) + text(2.6, 0.1, 'А', 3, o),
    doubtful: (o) => demolitionAt(-1.0, o) + text(1.4, 0.3, '?', 3.2, o),
    ruins: (o) => rect(-1.5, -1.5, 3, 3, o, MM.line) + line(-2.2, -2.2, 2.2, 2.2, o, MM.line) + line(-2.2, 2.2, 2.2, -2.2, o, MM.line),
    dummy: (o) => circle(-2.0, 0, 1.5, o, MM.line) + text(2.2, 0.2, 'ложн.', 2.2, o),
  };
  const FIELD_BOX = {
    trench: [12.5, 6.5], sap: [7, 1.2], slit: [2.8, 1.95], shelter: [3.2, 2.05], op: [5, 4.05], hmg: [3, 3.2], lmg: [4.9, 1.6],
    aamg: [3.2, 3.2], mortar: [4.9, 3.35], atgun: [5.4, 1.9], gun: [1.9, 3.2], battery: [6.4, 6.4], aabattery: [6.4, 6.4],
    gunposition: [14, 4.9], firemain: [24, 2.4], fireaux: [24, 2.4], dot: [5.1, 3], dzot: [5.4, 3], dugtank: [3.2, 5.3],
    wire: [9, 1.4], rogatki: [10, 1.5], abatis: [9.5, 2.6], escarp: [10, 1], atditch: [12, 1.4], atobst: [6.6, 2.6],
    demolition: [5.4, 1.7], airfield: [8, 3.4], doubtful: [4.6, 1.7], ruins: [4.4, 4.4], dummy: [7.4, 3],
  };

  /* ------------------------------------- German Army as the Red Army drew it */

  const GER = {
    bombproof: () => fpath('M0 -1.15Q0.32 -0.32 1.15 0Q0.32 0.32 0 1.15Q-0.32 0.32 -1.15 0Q-0.32 -0.32 0 -1.15Z'),
    shellproof: () => boxf(-0.55, -0.55, 1.1, 1.1),
    splinterproof: () => disc(0, 0, 0.62),
    cupolaBombproof: (o) => circle(0, 0, 1.3, o, MM.line) + `<g transform="scale(0.62)">${GER.bombproof()}</g>`,
    cupolaShellproof: (o) => circle(0, 0, 1.3, o, MM.line) + boxf(-0.35, -0.35, 0.7, 0.7),
    smallWork: (o) => poly([[0, -1.05], [0.9, 0.55], [-0.9, 0.55]], o, MM.line, true),
    smallWorkPlanned: () => shape([[0, -1.05], [0.9, 0.55], [-0.9, 0.55]]),
    unknownWork: (o) => circle(0, 0, 1.3, o, MM.line) + shape([[0, -0.6], [0.52, 0.32], [-0.52, 0.32]]),
    sapSlit: (o) =>
      path('M-3.8 0.5Q0 -1.6 3.8 0.5', o, MM.line) +
      path('M-3.8 1.25' + 'a0.475 0.475 0 0 1 0.95 0'.repeat(8), o, MM.line),
    rifleTrench: (o) => path('M-2.5 0q0.83 -0.9 1.67 0t1.67 0t1.67 0', o, MM.line),
    rifleTrenchEq: (o) => line(-2.5, -0.4, 2.5, -0.4, o, 0.7) + line(-2.5, 0.4, 2.5, 0.4, o, MM.thin),
    rifleFirePoint: (o) => path('M-1.4 0.6A1.4 1.4 0 0 1 1.4 0.6', o, MM.line) +
      line(-0.7, 0.35, -0.7, 0.75, o, MM.thin) + line(0, 0.15, 0, 0.7, o, MM.thin) + line(0.7, 0.35, 0.7, 0.75, o, MM.thin),
    cp: (o) => line(0, 2.3, 0, -2.3, o, 0.4) + shape([[0, -2.3], [2.3, -1.55], [0, -0.8]]),
    opArmoured: (o) => disc(0, -2.45, 0.28) + line(0, -2.2, 0, -1.45, o, MM.line) + fpath('M-1.15 0A1.15 1.15 0 0 1 1.15 0Z'),
    opOpen: (o) => disc(0, -2.5, 0.24) + line(0, -2.35, 0, -1.6, o, MM.line) + poly([[0, -1.6], [1.0, 0.25], [-1.0, 0.25]], o, MM.line, true),
    tower: (o) => poly([[-1.05, 0.35], [0, -1.35], [1.05, 0.35]], o, MM.line) + line(0, -1.35, 0, 1.0, o, MM.line),
    dutyQuarters: (o) => line(-3.5, 0, -2.7, 0, o, 0.3) + boxf(-2.3, -0.5, 1.6, 1.0) + boxf(0.2, -0.5, 1.6, 1.0),
    atgunPos: () => shape([[-2.3, -1.35], [-2.3, 0.75], [1.2, 0.75]]),
    lightBatteryPos: () => GER.atgunPos() + fpath('M-2.1 -1.3A0.65 0.65 0 0 1 -0.8 -1.3Z'),
    atgunArmouredPos: (o) => path('M-2.5 0.95L-2.05 -0.2L2.05 -0.2L2.5 0.95', o, 0.9),
    heavyBatteryPos: (o) => path('M-3.1 1.15L-2.45 -0.3L2.45 -0.3L3.1 1.15', o, 1.1),
    casemate: (o) => path('M-2.7 1.05L-2.2 -0.25L2.2 -0.25L2.7 1.05', o, 1.0) + fpath('M-0.65 -0.45A0.65 0.65 0 0 1 0.65 -0.45Z'),
    rovingBattery: (o) => GER.heavyBatteryPos(o) + circle(-3.1, 1.6, 0.45, o, MM.thin) + circle(3.1, 1.6, 0.45, o, MM.thin),
    dummyBattery: (o) => path('M-3.1 1.15L-2.45 -0.3L2.45 -0.3L3.1 1.15', { ...o, dash: o.dash ?? '0.9 0.7' }, 1.1),
    buriedTank: (o) => circle(0, 0, 1.55, o, MM.line) + disc(0, 0, 0.35),
    tank: (o) => poly([[-2.3, -0.85], [2.3, -0.85], [1.45, 0.85], [-3.15, 0.85]], o, MM.line, true) +
      shape([[-1.15, -0.35], [-0.25, -0.35], [-0.25, -0.08], [-0.88, -0.08], [-0.88, 0.42], [-1.15, 0.42]]),
    airfield: () => shape([[0, -2.3], [0.42, -0.6], [2.3, 0.05], [2.3, 0.5], [0.5, 0.38], [0.42, 1.75], [1.05, 2.15], [1.05, 2.35], [-1.05, 2.35], [-1.05, 2.15], [-0.42, 1.75], [-0.5, 0.38], [-2.3, 0.5], [-2.3, 0.05], [-0.42, -0.6]]),
    balloons: (o) => ellipse(0, -1.2, 1.0, 1.25, o, MM.line) + line(-0.6, -0.15, -0.85, 1.0, o, MM.line) +
      line(0.6, -0.15, 0.85, 1.0, o, MM.line) + line(-0.85, 1.0, 0.85, 1.0, o, MM.line),
    wire: (o) => [-2.3, 0, 2.3].map((x) => crossX(x, 0, 0.55, o, MM.thin)).join(''),
    wireNet: (o) => [-2.3, 0, 2.3].map((x) => {
      let s = '';
      for (let i = 0; i < 3; i++) { const a = (i * 60) * (Math.PI / 180); s += line(x - 0.62 * Math.cos(a), -0.62 * Math.sin(a), x + 0.62 * Math.cos(a), 0.62 * Math.sin(a), o, MM.thin); }
      return s;
    }).join(''),
    wireElectrified: (o) => [-2.7, -1.0, 2.7].map((x) => crossX(x, 0, 0.55, o, MM.thin)).join('') +
      path('M0.3 -0.75L1.0 -0.1L0.55 -0.1L1.25 0.75', o, MM.thin),
    minefield: (o) => [[-2.0, 0.35], [0, -0.4], [2.0, 0.35]].map(([x, y]) => line(x - 0.55, y, x + 0.55, y, o, MM.thin) + line(x, y - 0.55, x, y + 0.55, o, MM.thin)).join(''),
    atobst: () => [-1.8, -0.6, 0.6, 1.8].map((x) => disc(x, 0, 0.32)).join(''),
    atditch: (o) => line(-3, -0.75, 3, -0.75, o, MM.line) + line(-3, 0, 3, 0, o, 0.5) + line(-3, 0.75, 3, 0.75, o, MM.line),
    barracks: (o) => rect(-2.6, -0.95, 5.2, 1.9, o, MM.line) +
      [0, 1, 2, 3].map((i) => line(-2.0 + i * 1.3, 0.8, -1.25 + i * 1.3, -0.8, o, MM.thin)).join(''),
    huts: (o) => rect(-1.35, -0.75, 2.7, 1.5, o, MM.line) + line(0, -0.75, 0, 0.75, o, MM.thin) +
      line(-1.35, -0.75, 0, 0, o, MM.thin) + line(1.35, -0.75, 0, 0, o, MM.thin),
    ammoStore: (o) => rect(-1.8, -0.75, 3.6, 1.5, o, MM.line) + boxf(-1.8, 0, 3.6, 0.75),
    foodStore: (o) => rect(-1.8, -0.75, 3.6, 1.5, o, MM.line) + line(-1.8, -0.75, 1.8, 0.75, o, MM.thin) + line(-1.8, 0.75, 1.8, -0.75, o, MM.thin),
    lmg: (o) => line(0, -1.25, 0, 0.6, o, MM.line) + disc(-0.48, -0.32, 0.2) + disc(0.48, -0.32, 0.2),
    hmg: (o) => disc(0, -1.4, 0.25) + line(0, -1.2, 0, 0.65, o, MM.line) + line(0, -0.8, -0.85, 0.45, o, MM.line) + line(0, -0.8, 0.85, 0.45, o, MM.line),
    aamg: (o) => line(-1.25, -2.0, 1.25, -2.0, o, MM.line) + line(0, -2.0, 0, -0.35, o, MM.line) + disc(-0.42, -1.2, 0.2) + disc(0.42, -1.2, 0.2) + circle(0, 0.05, 0.4, o, MM.thin),
    mgFirePoint: (o) => line(-1.25, -2.0, 1.25, -2.0, o, MM.line) + line(0, -2.0, 0, -0.45, o, MM.line) + disc(-0.42, -1.25, 0.2) + disc(0.42, -1.25, 0.2) +
      line(0, -0.45, -0.75, 0.7, o, MM.line) + line(0, -0.45, 0.75, 0.7, o, MM.line),
    mortarL: (o) => line(-1.9, 0.85, 1.9, 0.85, o, MM.line) + poly([[0.0, 0.85], [0.75, -0.8], [1.5, 0.85]], o, MM.line) + line(0.75, -0.45, 0.75, 0.85, o, MM.thin),
    mortarH: (o) => line(-3.0, 0.45, 3.0, 0.45, o, MM.line) + line(-3.0, 1.0, 3.0, 1.0, o, MM.line) +
      poly([[-1.3, 0.45], [-1.45, -1.05], [1.0, -0.65], [1.1, 0.45]], o, MM.line, true),
    infGunL: (o) => line(0, 1.45, 0, -1.25, o, MM.line) + head(0, -1.95, -Math.PI / 2, 0.7, 0.9) +
      line(-0.95, -0.4, -0.32, -0.9, o, MM.thin) + line(0.95, -0.4, 0.32, -0.9, o, MM.thin) +
      line(-0.95, 0.25, -0.32, -0.25, o, MM.thin) + line(0.95, 0.25, 0.32, -0.25, o, MM.thin) + line(-1.35, 1.45, 1.35, 1.45, o, MM.line),
    aaGun: (o) => line(0, 0.2, 0, -2.05, o, MM.line) + head(0, -2.9, -Math.PI / 2, 0.85, 1.15) + circle(0, 2.0, 1.8, o, MM.line),
    aaGunH: (o) => line(-2.5, -2.7, 2.5, -2.7, o, MM.line) + line(0, -2.7, 0, -0.45, o, MM.line) + head(0, -2.2, -Math.PI / 2, 0.5, 0.7) +
      circle(0, 0.85, 1.3, o, MM.line) + disc(0, 1.75, 0.26),
    aaGunL: (o) => line(-2.5, -2.7, 2.5, -2.7, o, MM.line) + line(0, -2.7, 0, -0.45, o, MM.line) +
      line(-1.05, -2.25, -0.42, -1.65, o, MM.thin) + line(1.05, -2.25, 0.42, -1.65, o, MM.thin) +
      line(-1.05, -1.5, -0.42, -0.9, o, MM.thin) + line(1.05, -1.5, 0.42, -0.9, o, MM.thin) + circle(0, 0.85, 1.3, o, MM.line) + disc(0, 1.75, 0.26),
    atGun: (o) => line(0, 1.45, 0, -1.65, o, MM.line) + head(0, -2.35, -Math.PI / 2, 0.7, 0.95) +
      line(-0.95, -1.15, -0.32, -1.55, o, MM.thin) + line(0.95, -1.15, 0.32, -1.55, o, MM.thin) +
      line(0, 1.45, -1.5, 2.9, o, MM.line) + line(0, 1.45, 1.5, 2.9, o, MM.line),
    howBatteryL: (o) => line(0, 2.3, 0, -2.0, o, MM.line) + head(0, -2.8, -Math.PI / 2, 0.8, 1.1) +
      line(-0.95, 0.25, -0.32, -0.3, o, MM.thin) + line(0.95, 0.25, 0.32, -0.3, o, MM.thin) + fpath('M-0.5 2.85A0.5 0.62 0 1 1 0.5 2.85A0.5 0.62 0 1 1 -0.5 2.85Z'),
    howBatteryH: (o) => line(0, 0.5, 0, -1.6, o, MM.line) + head(0, -2.3, -Math.PI / 2, 0.7, 0.95) + circle(0, 1.95, 1.4, o, 0.9) + line(0, 3.35, 0, 3.9, o, MM.line),
    gunBattery10: () => boxf(-0.5, -1.2, 1.0, 4.4) + shape([[0, -3.1], [-1.25, -1.1], [1.25, -1.1]]),
    atditchWater: (o) => line(-4.0, -0.5, -2.6, -0.5, o, MM.line) + line(-4.0, 0.45, -2.6, 0.45, o, MM.line) +
      poly([[-1.6, -0.75], [-0.8, 0.75], [0, -0.75], [0.8, 0.75], [1.6, -0.75]], o, MM.line) +
      line(2.6, -0.5, 4.0, -0.5, o, MM.line) + line(2.6, 0.45, 4.0, 0.45, o, MM.line),
    barricade: (o) => line(-0.3, -1.7, -0.3, 1.7, o, 0.45) + line(0.3, -1.7, 0.3, 1.7, o, 0.45),
    forestAbatis: (o) => rect(-2.7, -1.35, 5.4, 2.7, { ...o, dash: '0.01 0.85' }, 0.55) +
      [-1.4, 0, 1.4].map((x) => line(x - 1.1, 1.35, x + 1.1, -1.35, o, MM.thin) + line(x - 1.1, -1.35, x + 1.1, 1.35, o, MM.thin)).join(''),
    landingBar: (o) => rect(-2.8, -1.3, 5.6, 2.6, o, MM.line) + [-0.95, 0.95].map((x) => line(x, -1.3, x, 1.3, o, MM.line)).join(''),
    dam: (o) => path('M2.0 -1.4Q1.75 -1.4 1.75 -1.1L1.75 1.1Q1.75 1.4 2.0 1.4', o, MM.line) +
      [[-2.6, -1.0, -1.2], [-0.6, -1.0, 0.7], [-2.9, -0.3, -1.7], [-1.2, -0.3, 0.9], [-2.4, 0.4, -0.9], [-0.3, 0.4, 0.9], [-2.0, 1.1, -0.6], [0.0, 1.1, 1.0]]
        .map(([x0, y, x1]) => line(x0, y, x1, y, o, 0.45)).join(''),
    radio: (o) => path('M-0.95 -2.5L-0.1 -2.5L-0.6 -1.85L0.4 -1.85L-0.05 -1.25', o, 0.6) + line(0, -1.25, 0, -0.9, o, MM.line) + disc(0, 0, 0.9),
    searchlight: (o) => shape([[-0.65, -2.95], [0.65, -2.45], [-0.65, -1.95]]) + line(-1.05, -3.3, -0.45, -2.7, o, MM.thin) + line(0, -1.95, 0, -0.65, o, MM.line) + circle(0, 0.1, 0.75, o, MM.line),
    lightPost: (o) => line(-1.05, -2.55, 1.05, -2.55, o, MM.line) + disc(0, -2.8, 0.2) + line(0, -2.55, 0, -1.65, o, MM.line) + circle(0, -0.75, 0.9, o, MM.line) +
      path('M0.25 -0.5A0.38 0.38 0 1 1 0.25 -1.05', o, MM.thin),
    soundPost: (o) => line(-1.05, -2.55, 1.05, -2.55, o, MM.line) + disc(0, -2.8, 0.2) + line(0, -2.55, 0, -1.65, o, MM.line) + circle(0, -0.75, 0.9, o, MM.line) + text(0, -0.7, 'S', 1.6, o),
    undergroundCable: (o) => line(-2.6, 0, -1.3, 0, o, MM.line) + circle(0.2, 0, 0.6, o, MM.line) + line(0.72, -0.48, 1.35, -0.9, o, MM.thin) + line(0.72, 0.48, 1.35, 0.9, o, MM.thin),
    surfaceLine: (o) => line(-3.2, 0, 3.2, 0, o, MM.line) + vhead(-0.6, 0, 0, 0.9, o, MM.thin) + vhead(1.9, 0, 0, 0.9, o, MM.thin),
    opticalSignal: (o) => circle(-3.6, 0, 0.75, o, MM.line) + line(-2.6, 0, 2.3, 0, o, MM.line, '1.1 0.9') + vhead(3.2, 0, 0, 1.0, o, MM.thin) + circle(4.1, 0, 0.75, o, MM.line),
    fieldRailway: (o) => line(-3.5, 0, 3.5, 0, o, MM.line) + [-2.4, -1.2, 0, 1.2, 2.4].map((x) => line(x, 0, x, 1.25, o, MM.thin)).join(''),
    unknownFort: (o) => ellipse(0, 0, 2.2, 1.35, { ...o, dash: '1.0 0.8' }, MM.line) + text(0, 0.1, '?', 2.5, o),
    unknownStructure: (o) => circle(0, 0, 1.35, o, MM.line),
    preparedDemolition: (o) => circle(0, 0, 1.35, o, MM.line) + line(0, -1.35, 0, 1.35, o, MM.line),
    destroyed: (o) => circle(0, 0, 1.6, o, MM.line) + line(-2.1, -2.1, 2.1, 2.1, o, MM.line) + line(-2.1, 2.1, 2.1, -2.1, o, MM.line),
    boundaryRegt: (o) => line(-6.5, 0, -1.7, 0, o, 0.45) + line(1.7, 0, 6.5, 0, o, 0.45) + disc(-0.5, 0, 0.22) + disc(0.5, 0, 0.22),
    boundaryBn: (o) => line(-6.5, 0, -2.1, 0, o, 0.4) + line(2.1, 0, 6.5, 0, o, 0.4) + disc(-0.85, 0, 0.2) + disc(0, 0, 0.2) + disc(0.85, 0, 0.2),
    boundaryCoy: (o) => line(-6.5, 0, 6.5, 0, o, 0.4, '1.5 1.2'),
    doubtful: (o) => rect(-3.6, -0.95, 1.9, 1.9, o, MM.line) + disc(-0.6, 0, 0.95) + text(2.0, 0.2, '?', 3, o),
  };
  const GER_BOX = {
    bombproof: [2.3, 2.3], shellproof: [1.1, 1.1], splinterproof: [1.24, 1.24], cupolaBombproof: [2.6, 2.6], cupolaShellproof: [2.6, 2.6],
    smallWork: [1.8, 1.6], smallWorkPlanned: [1.8, 1.6], unknownWork: [2.6, 2.6], sapSlit: [7.6, 2.4], rifleTrench: [5, 0.9],
    rifleTrenchEq: [5, 0.8], rifleFirePoint: [2.8, 2], cp: [2.3, 4.6], opArmoured: [2.3, 3.3], opOpen: [2, 3.3], tower: [2.1, 2.35],
    dutyQuarters: [5, 1], atgunPos: [3.5, 2.1], lightBatteryPos: [3.5, 2.7], atgunArmouredPos: [5, 1.15], heavyBatteryPos: [6.2, 1.45],
    casemate: [5.4, 2.2], rovingBattery: [7.1, 2.5], dummyBattery: [6.2, 1.45], buriedTank: [3.1, 3.1], tank: [5.45, 1.7],
    airfield: [4.6, 4.65], balloons: [2, 2.5], wire: [5.7, 1.1], wireNet: [5.9, 1.24], wireElectrified: [6.5, 1.1], minefield: [5.1, 1.5],
    atobst: [4.24, 0.64], atditch: [6, 1.5], barracks: [5.2, 1.9], huts: [2.7, 1.5], ammoStore: [3.6, 1.5], foodStore: [3.6, 1.5],
    lmg: [1.36, 1.85], hmg: [1.7, 2.1], aamg: [2.5, 2.8], mgFirePoint: [2.5, 2.7], mortarL: [3.8, 1.65], mortarH: [6, 2.05],
    infGunL: [2.7, 3.4], aaGun: [3.6, 5.6], aaGunH: [5, 4.7], aaGunL: [5, 4.7], atGun: [3, 5.25], howBatteryL: [2.2, 5.9],
    howBatteryH: [2.8, 6.2], gunBattery10: [2.5, 4.2], atditchWater: [8, 1.5], barricade: [0.9, 3.4], forestAbatis: [5.4, 2.7],
    landingBar: [5.6, 2.6], dam: [5.2, 2.8], radio: [1.8, 3.4], searchlight: [2.1, 3.95], lightPost: [2.1, 3.75], soundPost: [2.1, 3.75],
    undergroundCable: [4.1, 1.2], surfaceLine: [6.4, 1.08], opticalSignal: [9.1, 1.5], fieldRailway: [7, 1.25], unknownFort: [4.4, 2.7],
    unknownStructure: [2.7, 2.7], preparedDemolition: [2.7, 2.7], destroyed: [4.2, 4.2], boundaryRegt: [13, 0.9], boundaryBn: [13, 0.8],
    boundaryCoy: [13, 0.8], doubtful: [6.6, 1.9],
  };

  /* ---------------------------------------------------------------------- NATO */

  const NATO = { w: 15, h: 10 };
  const ECHELON = {
    squad: { dots: 1 }, section: { dots: 2 }, platoon: { dots: 3 },
    company: { bars: 1 }, battalion: { bars: 2 }, regiment: { bars: 3 },
    brigade: { x: 1 }, division: { x: 2 },
  };
  /** Icons are drawn for the friendly frame (15 x 10 mm); other frames scale them. */
  const ICON = {
    infantry: (o) => line(-NATO.w / 2, -NATO.h / 2, NATO.w / 2, NATO.h / 2, o, MM.line) + line(-NATO.w / 2, NATO.h / 2, NATO.w / 2, -NATO.h / 2, o, MM.line),
    armour: (o) => ellipse(0, 0, 4.6, 2.1, o, MM.line),
    artillery: () => disc(0, 0, 1.25),
    recon: (o) => line(-NATO.w / 2, NATO.h / 2, NATO.w / 2, -NATO.h / 2, o, MM.line),
    cavalry: (o) => line(-NATO.w / 2, NATO.h / 2, NATO.w / 2, -NATO.h / 2, o, MM.line),
    engineer: (o) => line(-3.2, -NATO.h / 2, -3.2, NATO.h / 2, o, MM.line) +
      line(-3.2, -NATO.h / 2, 2.9, -NATO.h / 2, o, MM.line) + line(-3.2, 0, 2.9, 0, o, MM.line) + line(-3.2, NATO.h / 2, 2.9, NATO.h / 2, o, MM.line),
    signal: (o) => poly([[-2.6, -NATO.h / 2], [0.2, -1.0], [-1.2, -1.0], [1.8, NATO.h / 2], [-0.6, 0.9], [0.8, 0.9]], o, MM.line, true),
    medical: (o) => line(-1.8, -NATO.h / 2, -1.8, NATO.h / 2, o, MM.line) + line(-NATO.w / 2, 0, NATO.w / 2, 0, o, MM.line),
    ada: (o) => path('M-4.6 4.4A4.9 4.9 0 0 1 4.6 4.4', o, MM.line),
  };
  const ECH_NAME = {
    squad: 'squad (•)', section: 'section (••)', platoon: 'platoon (•••)', company: 'company (I)', battalion: 'battalion (II)',
    regiment: 'regiment (III)', brigade: 'brigade (X)', division: 'division (XX)',
  };

  function frame(kind, o) {
    const hw = NATO.w / 2, hh = NATO.h / 2, s = 5.25;
    if (kind === 'friendly') return rect(-hw, -hh, NATO.w, NATO.h, o, MM.line);
    if (kind === 'hostile') return poly([[0, -hh], [hw, 0], [0, hh], [-hw, 0]], o, MM.line, true);
    // Frame extents and anchors follow milsymbol 3.0.7, src/ms/symbolgeometries.js (its units / 10
    // give millimetres for a 15 x 10 friendly frame): hostile diamond 14.4 square, neutral square
    // 11, unknown quatrefoil 16 (lobes on the axes), all centred on the friendly frame's centre.
    if (kind === 'hostile') return poly([[0, -7.2], [7.2, 0], [0, 7.2], [-7.2, 0]], o, MM.line, true);
    if (kind === 'neutral') return rect(-5.5, -5.5, 11, 11, o, MM.line);
    return path('M-3.7 -3.7C-3.7 -8 3.7 -8 3.7 -3.7C8 -3.7 8 3.7 3.7 3.7C3.7 8 -3.7 8 -3.7 3.7C-8 3.7 -8 -3.7 -3.7 -3.7Z', o, MM.line);
  }
  const FRAME_SCALE = { friendly: 1, hostile: 0.56, neutral: 0.7, unknown: 0.6 };
  const FRAME_TOP = { friendly: 5, hostile: 7.2, neutral: 5.5, unknown: 8 };
  const FRAME_STAFF = { friendly: [-7.5, 5], hostile: [-7.2, 0], neutral: [-5.5, 5.5], unknown: [-3.7, 3.7] };

  /**
   * One NATO unit symbol: { frame, icon, echelon, hq, planned }. The frame centre
   * is the anchor; the echelon mark sits above the frame, the headquarters staff
   * hangs from the lower left corner. Echelon marks are upright ticks (I, II, III),
   * dots and X marks, as map.army and the Wikipedia article draw them.
   */
  function nato(c, o = {}) {
    const oo = c.planned ? { ...o, dash: o.dash ?? '1.8 1.2' } : o;
    const kind = c.frame ?? 'friendly';
    let s = `<g${c.cls ? ` class="${c.cls}"` : ''}>`;
    s += frame(kind, oo);
    if (c.icon && ICON[c.icon]) {
      const k = FRAME_SCALE[kind];
      s += k === 1 ? ICON[c.icon](oo) : `<g transform="scale(${k})">${ICON[c.icon](oo)}</g>`;
    }
    const e = ECHELON[c.echelon];
    const top = -FRAME_TOP[kind];
    if (e?.dots) {
      const sp = 1.5, x0 = -((e.dots - 1) * sp) / 2;
      for (let i = 0; i < e.dots; i++) s += disc(x0 + i * sp, top - 2.1, 0.5);
    }
    if (e?.bars) {
      const sp = 2.3, x0 = -((e.bars - 1) * sp) / 2;
      for (let i = 0; i < e.bars; i++) s += line(x0 + i * sp, top, x0 + i * sp, top - 3.4, oo, 0.9);
    }
    if (e?.x) {
      const sp = 3.6, x0 = -((e.x - 1) * sp) / 2;
      for (let i = 0; i < e.x; i++) s += crossX(x0 + i * sp, top - 2.9, 1.3, oo, MM.line);
    }
    if (c.hq) {
      const [sx, sy] = FRAME_STAFF[kind];
      s += line(sx, sy, sx, sy + 12, oo, MM.line);
    }
    return s + '</g>';
  }

  /* --------------------------------------------------------------- Terrain bits */

  /** Conifer: a trunk with two upward pairs of branches (Gerasimov, Tabl. 6). */
  const treeConifer = (x, y, s, o = {}) =>
    `<g transform="translate(${n(x)} ${n(y)}) scale(${n(s)})">` +
    line(0, 1.4, 0, -1.5, o, MM.thin) + poly([[-0.95, 0.1], [0, -0.75], [0.95, 0.1]], o, MM.thin) + poly([[-0.65, -0.8], [0, -1.5], [0.65, -0.8]], o, MM.thin) +
    '</g>';
  /** Deciduous: a round crown on a trunk. */
  const treeDeciduous = (x, y, s, o = {}) =>
    `<g transform="translate(${n(x)} ${n(y)}) scale(${n(s)})">` + circle(0, -0.55, 0.85, o, MM.thin) + line(0, 0.3, 0, 1.4, o, MM.thin) + '</g>';

  const TER = {
    // Settlement: a plan with double-line streets and hatched quarters.
    settlement: (o) => {
      let s = rect(-8, -5, 16, 10, o, MM.thin);
      const q = [[-7.4, -4.4, 5.6, 3.6], [0.6, -4.4, 7.4, 3.6], [-7.4, 1.0, 5.6, 3.4], [0.6, 1.0, 7.4, 3.4], [-1.2, -4.4, 1.2, 8.8]];
      for (const [x, y, w, h] of q) s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" class="qtr"/>`;
      return s + line(-8, 0, 8, 0, o, MM.thin) + line(-0.6, -5, -0.6, 5, o, MM.thin) + line(0.6, -5, 0.6, 5, o, MM.thin);
    },
    roadHighway: (o) => roadBand('M-20 0H20', o, 1.5, 'roadHwy'),
    roadImproved: (o) => roadBand('M-20 0H20', o, 1.2, 'roadImp'),
    roadPaved: (o) => roadBand('M-20 0H20', o, 0.9, 'roadImp'),
    roadMainDirt: (o) => path('M-20 0H20', o, 0.8),
    roadDirt: (o) => path('M-20 0H20', o, 0.35),
    roadField: (o) => path('M-20 0H20', o, 0.35, '2.4 1.6'),
    path_: (o) => path('M-20 0H20', o, 0.35, '3.2 1.4 0.5 1.4'),
    roadWinter: (o) => path('M-20 0H20', o, 0.6, '0.05 1.5'),
    stream: (o) => path('M-20 0q2.5 -1.8 5 0t5 0t5 0t5 0t5 0t5 0t5 0t5 0', o, 0.5),
    clearing: (o) => path('M-20 -0.6H20', o, 0.3, '1.8 1.2') + path('M-20 0.6H20', o, 0.3, '1.8 1.2'),
    forest: (o) => {
      let s = path('M-14 -6L6 -7.5L15 -1L12 7L-5 8L-15 2Z', { ...o, dash: '0.05 2.2' }, 0.45);
      const dots = [[-14, -6], [6, -7.5], [15, -1], [12, 7], [-5, 8], [-15, 2], [-4, -6.75], [10.5, -4.25], [13.5, 3], [3.5, 7.5], [-10, 5], [-14.5, -2]];
      for (const [x, y] of dots) s += circle(x, y, 0.32, o, MM.thin);
      const trees = [[-9, -3, 'c'], [-4, -3.5, 'd'], [1, -4, 'c'], [6, -3.5, 'd'], [-11, 1.5, 'd'], [-6, 0.5, 'c'], [-1, -0.5, 'c'], [4, -0.5, 'd'], [9, 0.5, 'c'], [-7, 5, 'c'], [-2, 4, 'd'], [3, 4, 'c'], [8, 3.5, 'd']];
      for (const [x, y, k] of trees) s += (k === 'c' ? treeConifer(x, y, 1, o) : treeDeciduous(x, y, 1, o));
      return s;
    },
    swamp: (o) => {
      let s = '';
      for (let r = 0; r < 4; r++) for (let i = 0; i < 5; i++) s += line(-8 + i * 3.4 + (r % 2) * 1.2, -4 + r * 2.6, -6 + i * 3.4 + (r % 2) * 1.2, -4 + r * 2.6, o, 0.35);
      return s;
    },
    relief: (o) => path('M-18 4C-12 -3 -6 6 0 0S12 -3 18 3', o, 0.3) + path('M-13 3C-9 -1 -5 4 -1 0S7 -1 11 2', o, 0.3) + path('M-8 2C-6 0 -4 2.5 -2 0.8S2 0 4 1.6', o, 0.3) + text(3.4, 1.5, '142,3', 2.2, o),
    bridgeWide: (o) =>
      path('M-4 -10q1.5 2.4 0 4.8t0 3.8', o, 0.4) + path('M4 -10q-1.5 2.4 0 4.8t0 3.8', o, 0.4) +
      path('M-4 10q1.5 -2.4 0 -4.8t0 -3.8', o, 0.4) + path('M4 10q-1.5 -2.4 0 -4.8t0 -3.8', o, 0.4) +
      roadBand('M-20 0H20', o, 1.2, 'roadImp') +
      line(-5.2, -1.5, -5.2, 1.5, o, 0.4) + line(5.2, -1.5, 5.2, 1.5, o, 0.4),
    bridgeLong: (o) => path('M-3 -10q1.5 3.5 0 7t0 7t0 6', o, 0.5) + path('M5 -10q-1.5 3.5 0 7t0 7t0 6', o, 0.5) +
      line(-12, 0, 12, 0, o, 0.5) + line(-4, -1.2, -4, 1.2, o, 0.4) + line(6, -1.2, 6, 1.2, o, 0.4) + text(1, -2.6, '15/6', 2.2, o),
  };
  const TER_BOX = {
    settlement: [16, 10], roadHighway: [40, 3], roadImproved: [40, 3], roadPaved: [40, 3], roadMainDirt: [40, 1], roadDirt: [40, 0.5],
    roadField: [40, 0.5], path_: [40, 0.5], roadWinter: [40, 1], stream: [40, 2], clearing: [40, 2], forest: [30.6, 15.5], swamp: [16.8, 9.6],
    relief: [36, 8], bridgeWide: [40, 20], bridgeLong: [24, 20],
  };

  /** A road drawn with two lines: the outer stroke is ink, the inner one is the fill. */
  function roadBand(d, o, width, cls) {
    const k = o.k ?? 1;
    return path(d, o, width + 0.7) + `<path d="${d}" class="${cls}" stroke-width="${n(width * k)}" fill="none"/>`;
  }
  /** Pattern definitions the terrain signs refer to; inline once per document. */
  const DEFS = `<pattern id="stavkaQuarters" width="1.2" height="1.2" patternUnits="userSpaceOnUse"><rect width="1.2" height="1.2" fill="#e9a56b"/><path d="M-0.3 1.5L1.5 -0.3M-0.3 0.3L0.3 -0.3M0.9 1.5L1.5 0.9" stroke="#2b2320" stroke-width="0.18"/></pattern>`;
  /** Patterns and classes the terrain signs need; inline once per document. */
  const STYLE = `
.ln{fill:none;stroke:currentColor;stroke-linecap:round;stroke-linejoin:round}
.fl{fill:currentColor;stroke:none}
.tx{fill:currentColor;stroke:none;font-family:"Liberation Serif","Noto Serif","Times New Roman",Georgia,serif}
.qtr{fill:url(#stavkaQuarters);stroke:none}
.roadImp{stroke:#d98a5c}
.roadHwy{stroke:#e9b98f}`;

  const SETS = { rkka: RKKA, field: FIELD, ger: GER, ter: TER };
  const BOXES = { rkka: RKKA_BOX, field: FIELD_BOX, ger: GER_BOX, ter: TER_BOX };

  /** Geometry of one sign of a set, centred on (0, 0) in millimetres. */
  function draw(set, key, o = {}) {
    const fn = SETS[set]?.[key];
    if (!fn) throw new Error(`unknown symbol ${set}.${key}`);
    return fn(o);
  }
  /** Bounding size in millimetres, or null for an unknown sign. */
  function box(set, key) {
    return BOXES[set]?.[key] ?? null;
  }
  /** A standalone SVG of one sign at true size, for the bible (1 unit = 1 mm). */
  function svg(set, key, o = {}, pad = 1.6, extra = '') {
    const [w, h] = box(set, key);
    const W = w + 2 * pad, H = h + 2 * pad;
    return `<svg xmlns="http://www.w3.org/2000/svg" class="sym" width="${n(W * PAPER.pxPerMm)}" height="${n(H * PAPER.pxPerMm)}" viewBox="${n(-W / 2)} ${n(-H / 2)} ${n(W)} ${n(H)}">${extra}${draw(set, key, o)}</svg>`;
  }

  /** Vertices of a pointy-top hexagon with edge a, in the caller's units. */
  function hexPoints(cx, cy, a) {
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const t = Math.PI / 180 * (60 * i + 30);
      pts.push([cx + a * Math.cos(t), cy + a * Math.sin(t)]);
    }
    return pts;
  }
  const hexPath = (cx, cy, a) => 'M' + hexPoints(cx, cy, a).map((p) => `${n(p[0] * 100) / 100} ${n(p[1] * 100) / 100}`).join('L') + 'Z';

  const api = {
    MM, PAPER, NATO, ECHELON, ECH_NAME, ICON, FRAME_SCALE, STYLE, DEFS,
    draw, box, svg, nato, crossOver, head, vhead, line, path, poly, circle, disc, shape, text, treeConifer, treeDeciduous, hexPoints, hexPath, roadBand,
    keys: (set) => Object.keys(SETS[set] ?? {}),
  };
  root.STAVKA_SYMBOLS = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
