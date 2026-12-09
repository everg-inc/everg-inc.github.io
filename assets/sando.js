// 鳥居から海へまっすぐ下る参道（ドット絵・奥行き）を canvas に描く。
//   const road = Sando.create(canvas, { stages, step, onCoin });
//   road.resize();                 // { S, W, H, HZ } を返す
//   road.draw(camZ, t, glow);      // camZ: 進んだ距離（0〜(stages-1)*step） / glow: 0〜1（参道と海が金色に光る濃さ）
window.Sando = (() => {
  const PAL = { k: '#1a1a2e', s: '#f2c79b', g: '#2a9a5c', G: '#1f6b3a', b: '#2d3a6b', o: '#3b2a20' };
  // 主人公の後ろ姿
  const BACK = [
    '....kkkk....',
    '...kkkkkk...',
    '...kkkkkk...',
    '...kkkkkk...',
    '....kkkk....',
    '....ssss....',
    '...gGGGGg...',
    '..ggGGGGgg..',
    '..gggggggg..',
    '..sgggggggs.',
    '...gggggg...',
    '...bbbbbb...',
  ];
  const LEGS = [
    ['...bb..bb...', '...bb..bb...', '...oo..oo...', '...oo..oo...'],
    ['...bb..bb...', '...bb...bb..', '...oo...bb..', '.........oo.'],
    ['...bb..bb...', '..bb...bb...', '..bb...oo...', '.oo.........'],
  ];
  const DIG = {
    1: ['.#.', '##.', '.#.', '.#.', '###'], 2: ['##.', '..#', '.#.', '#..', '###'],
    3: ['##.', '..#', '.#.', '..#', '##.'], 4: ['#.#', '#.#', '###', '..#', '..#'],
  };
  const hash = (n) => { n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); return (n ^ (n >>> 15)) >>> 0; };
  const smooth = (a, b, v) => { const x = Math.min(1, Math.max(0, (v - a) / (b - a))); return x * x * (3 - 2 * x); };
  const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const mix = (a, b, k) => { const A = hex(a), B = hex(b); return 'rgb(' + A.map((v, i) => Math.round(v + (B[i] - v) * k)).join(',') + ')'; };

  function create(cv, opt = {}) {
    const cx = cv.getContext('2d');
    const N = opt.stages || 6, STEP = opt.step || 12;
    const ZEND = (N - 1) * STEP, ZROAD = ZEND - 1.5, ZSEA = ZEND + 3.5;
    const RW = 1.5, CAMH = 1.2;
    let S, W, H, HZ, FOC;
    let frame = 0, lastZ = null, lastStep = 0;

    // 道の両脇に置く物（x: 横の位置、z: 奥への距離）
    const objs = [{ t: 'torii', x: 0, z: 8 }, { t: 'torii', x: 0, z: STEP * 2 + 6 }];
    for (let z = 7; z < ZROAD - 1; z += 3.5) objs.push({ t: 'lantern', x: -(RW + 0.7), z }, { t: 'lantern', x: RW + 0.7, z });
    for (let z = 1; z < ZROAD - 1; z += 4.2) {
      const h = hash(Math.round(z * 10));
      objs.push({ t: 'pine', x: -(RW + 2.6 + (h % 10) / 8), z: z + ((h >>> 4) % 10) / 10, seed: h % 17 });
      objs.push({ t: 'pine', x: RW + 2.6 + ((h >>> 8) % 10) / 8, z: z + 2, seed: (h >>> 3) % 17 });
    }
    for (let i = 1; i < N - 1; i++) objs.push({ t: 'sign', x: RW + 0.45, z: i * STEP + 2.4, n: i });
    for (let i = 0; i < N - 1; i++) for (let k = 0; k < 3; k++) objs.push({ t: 'coin', x: 0, z: i * STEP + 4 + k * 2.2, got: false });
    objs.sort((a, b) => b.z - a.z);

    const rect = (c, x, y, w, h) => { cx.fillStyle = c; cx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); };

    function resize() {
      S = Math.max(2, Math.floor(innerHeight / 150));
      H = Math.ceil(innerHeight / S); W = Math.ceil(innerWidth / S);
      HZ = Math.round(H * 0.44); FOC = (H - HZ) * 1.0;
      cv.width = W; cv.height = H;
      cv.style.width = W * S + 'px'; cv.style.height = H * S + 'px';
      cv.style.left = Math.floor((innerWidth - W * S) / 2) + 'px';
      return { S, W, H, HZ };
    }

    function sky(t, g) {
      const C = ['#1b1f4b', '#262b66', '#3b3b80', '#5a4791', '#8a5294', '#c25f86', '#e8776c', '#f59a5c', '#f8bd6a'];
      const bh = Math.ceil(HZ / C.length);
      C.forEach((c, i) => rect(c, 0, i * bh, W, bh));
      for (const [x, y, w] of [[20, 0.14, 26], [140, 0.3, 18], [260, 0.1, 34], [380, 0.36, 22]]) {
        const sx = ((x + t * 0.004) % (W + 120)) - 60, sy = Math.round(HZ * y);
        rect('#f6c7a6', sx + 4, sy, w - 8, 2); rect('#f9dcc4', sx, sy + 2, w, 3); rect('#e9a993', sx + 2, sy + 5, w - 4, 1);
      }
      // 夕日（進むほど沈む）と、その下の島
      const r = Math.round(HZ * 0.2), x0 = W / 2, y0 = HZ - r * 1.9 + r * 1.75 * g;
      for (let dy = -r - 5; dy <= r + 5; dy++) { const R = r + 5, h = Math.floor(Math.sqrt(Math.max(0, R * R - dy * dy))); if (y0 + dy < HZ) rect('rgba(255,214,140,.16)', x0 - h, y0 + dy, h * 2, 1); }
      for (let dy = -r; dy <= r; dy++) { const h = Math.floor(Math.sqrt(r * r - dy * dy)); if (y0 + dy < HZ) rect(dy > r * 0.3 ? '#ffd27a' : dy > -r * 0.4 ? '#ffc56a' : '#ffb95c', x0 - h, y0 + dy, h * 2, 1); }
      for (const [w, k] of [[44, 0], [40, 1], [34, 2], [22, 3], [14, 4]]) rect('#46386f', x0 - w / 2, HZ - k - 1, w, 1);
      for (const [d, w, h] of [[-Math.max(W * 0.42, 44), 30, 6], [Math.max(W * 0.36, 44), 36, 8]]) for (let k = 0; k < h; k++) { const ww = w - k * Math.ceil(w / (h + 2)); rect('#4a3d78', x0 + d - ww / 2, HZ - k - 1, ww, 1); }
    }

    // 地面を1行ずつ描く（奥ほど狭く、手前ほど広い）
    function ground(camZ, t, glow) {
      let prev = null;
      for (let y = HZ; y < H; y++) {
        const dy = y - HZ + 0.5, dist = CAMH * FOC / dy, wz = camZ + dist, sc = FOC / dist;
        if (wz > ZSEA) {
          const f = dy / (H - HZ);
          rect(f < 0.05 ? '#5b6fb2' : f < 0.2 ? '#3d5aa0' : '#2c4b8e', 0, y, W, 1);
          for (let k = 0; k < W / 12; k++) {
            const h = hash(y * 131 + k * 17 + Math.floor(t / 420) * 7);
            if (h % 3) continue;
            rect(f < 0.2 ? '#8aa3dc' : '#6f93d6', h % (W + 10) - 5, y, 1 + (h >>> 5) % 3 + f * 4, 1);
          }
          const rw = Math.max(1, (0.35 + (wz - ZSEA) * 0.012) * sc) + ((y + Math.floor(t / 200)) % 3);
          rect('#f7a35b', W / 2 - rw / 2 + Math.sin(y + t / 300) * 1.2, y, rw, 1);
          if (glow > 0) {
            cx.globalAlpha = glow;
            const gw = Math.max(1, 0.9 * sc);
            rect(f < 0.3 ? '#ffe3a0' : '#ffd27a', W / 2 - gw / 2, y, gw, 1);
            if ((y + Math.floor(t / 160)) % 4 === 0) rect('#fff6d8', W / 2 - gw / 4 + Math.sin(y * 3 + t / 250) * gw / 4, y, Math.max(1, gw / 3), 1);
            cx.globalAlpha = 1;
          }
        } else if (wz > ZROAD) {
          if (prev === 'sea') rect('#e8f4ff', 0, y - 1, W, 1);
          rect(Math.floor(wz * 3) % 2 ? '#e9c98d' : '#e3c086', 0, y, W, 1);
          if (glow > 0) { cx.globalAlpha = glow * 0.9; const gw = RW * 2 * sc; rect('#f9dc98', W / 2 - gw / 2, y, gw, 1); cx.globalAlpha = 1; }
        } else {
          const band = Math.floor(wz / 1.5) % 2;
          rect(band ? '#3b2f4f' : '#43355a', 0, y, W, 1);
          const hw = RW * sc, cw = Math.max(1, 0.12 * sc);
          rect(mix('#a8899a', '#f3c977', glow), W / 2 - hw, y, hw * 2, 1);
          if (band) rect(mix('#9b7d90', '#e9b866', glow), W / 2 - hw, y, hw * 2, 1);
          const lw = Math.max(1, hw * 0.35);
          cx.globalAlpha = 0.35 + glow * 0.5; rect(mix('#d4b0b0', '#fff0c2', glow), W / 2 - lw / 2, y, lw, 1); cx.globalAlpha = 1;
          rect('#6d5a7a', W / 2 - hw - cw, y, cw, 1); rect('#6d5a7a', W / 2 + hw, y, cw, 1);
        }
        prev = wz > ZSEA ? 'sea' : 'land';
      }
    }

    function torii(sx, sy, sc) {
      const ink = '#2b1a2a', rim = '#6a2f35', u = sc;
      for (const px of [-1.3, 1.3]) { rect(ink, sx + px * u - 0.12 * u, sy - 3.0 * u, 0.24 * u, 3.0 * u); rect(rim, sx + px * u - 0.12 * u, sy - 3.0 * u, Math.max(1, 0.05 * u), 3.0 * u); }
      rect(ink, sx - 1.8 * u, sy - 3.25 * u, 3.6 * u, 0.2 * u);
      rect(ink, sx - 1.95 * u, sy - 3.32 * u, 0.3 * u, 0.12 * u); rect(ink, sx + 1.65 * u, sy - 3.32 * u, 0.3 * u, 0.12 * u);
      rect(ink, sx - 1.65 * u, sy - 3.05 * u, 3.3 * u, 0.12 * u);
      rect(ink, sx - 1.55 * u, sy - 2.45 * u, 3.1 * u, 0.16 * u);
      rect(ink, sx - 0.08 * u, sy - 2.95 * u, 0.16 * u, 0.5 * u);
    }
    function lantern(sx, sy, sc, t) {
      const u = sc; let y = sy;
      const part = (c, w, h) => { rect(c, sx - w * u / 2, y - h * u, w * u, h * u); y -= h * u; };
      part('#5c4f60', 0.6, 0.12); part('#7d6e7d', 0.4, 0.1); part('#6e5f70', 0.2, 0.55); part('#7d6e7d', 0.5, 0.08);
      const fy = y; part('#5c4f60', 0.46, 0.32);
      rect(Math.floor(t / 600) % 2 ? '#ffcf7a' : '#ffc065', sx - 0.14 * u, fy - 0.26 * u, 0.28 * u, 0.2 * u);
      part('#4e4252', 0.8, 0.08); part('#5c4f60', 0.56, 0.08); part('#4e4252', 0.14, 0.1);
    }
    function pine(sx, sy, sc, seed) {
      const u = sc, h = (3.4 + (seed % 4) * 0.3) * u, lean = (seed % 2 ? 1 : -1) * (0.4 + (seed % 5) * 0.1) * u, dir = seed % 2 ? 1 : -1;
      const tx = (yy) => sx + lean * Math.sin((yy / h) * 1.9);
      const steps = Math.max(1, Math.round(h));
      for (let k = 0; k < steps; k++) { const yy = k / steps * h, w = (yy < h * 0.4 ? 0.26 : 0.18) * u; rect('#3e2719', tx(yy) - w / 2, sy - yy - 1, w, Math.max(1, h / steps + 1)); }
      for (const [f, pw, dx] of [[0.58, 1.5, -0.55], [0.72, 1.8, 0.5], [0.85, 1.4, -0.35], [0.97, 1.0, 0.1]]) {
        const yy = h * f, cxp = tx(yy) + dx * dir * u, cy = sy - yy, ph = Math.max(1, 0.34 * u);
        [0.5, 0.85, 1, 0.9, 0.6].forEach((m, r) => rect(r < 2 ? '#3f7a4e' : r < 3 ? '#2d5e3f' : '#1f4630', cxp - pw * m * u / 2, cy - ph + r * ph / 5 * 2, pw * m * u, Math.max(1, ph / 2.5)));
      }
    }
    function sign(sx, sy, sc, n) {
      const u = sc;
      rect('#7a4a24', sx - 0.05 * u, sy - 0.75 * u, 0.1 * u, 0.75 * u);
      rect('#9a6332', sx - 0.4 * u, sy - 1.2 * u, 0.8 * u, 0.5 * u); rect('#c8894a', sx - 0.35 * u, sy - 1.16 * u, 0.7 * u, 0.42 * u);
      const p = Math.max(1, Math.floor(u * 0.07));
      (DIG[n] || []).forEach((row, r) => { for (let c = 0; c < 3; c++) if (row[c] === '#') rect('#4a2a12', sx - 1.5 * p + c * p, sy - 1.13 * u + r * p + (0.36 * u - 5 * p) / 2, p, p); });
    }
    // 回るコイン（横幅だけ伸び縮みさせる）
    function coin(o, sx, sy, sc, t, a) {
      const r = Math.max(1, 0.2 * sc), f = [1, 0.7, 0.25, 0.7][Math.floor(t / 140) % 4];
      const cy = sy - 0.6 * sc + Math.sin(t / 300 + o.z) * 0.04 * sc;
      cx.globalAlpha = a;
      for (let y = Math.round(cy - r); y < Math.round(cy + r); y++) {
        const v = (y + 0.5 - cy) / r, w = Math.max(0.5, Math.sqrt(Math.max(0, 1 - v * v)) * r * f), e = Math.max(1, r * 0.16);
        rect('#c98a00', sx - w, y, w * 2, 1);
        if (w > e * 1.5) rect('#ffd23f', sx - w + e, y, w * 2 - e * 2, 1);
        if (f > 0.5 && w > e * 3 && Math.abs(v) < 0.6) rect('#fff3a0', sx - w * 0.45, y, e, 1);
      }
      cx.globalAlpha = 1;
    }

    function draw(camZ, t, glow) {
      if (lastZ === null) lastZ = camZ;
      const moving = Math.abs(camZ - lastZ) > 0.004;
      if (moving) { if (t - lastStep > 120) { frame = frame === 1 ? 2 : 1; lastStep = t; } } else frame = 0;
      lastZ = camZ;
      const g = camZ / ZEND;
      sky(t, g);
      ground(camZ, t, glow);
      for (const o of objs) {
        const dz = o.z - camZ;
        if (o.t === 'coin' && !o.got && dz < 0.7) { o.got = true; opt.onCoin && opt.onCoin(); }
        if (dz < 0.6 || (o.t === 'coin' && (o.got || dz > 7.5))) continue;
        const sc = FOC / dz, sx = W / 2 + o.x * sc, sy = HZ + CAMH * sc;
        if (sx < -6 * sc || sx > W + 6 * sc) continue;
        if (o.t === 'torii') torii(sx, sy, sc);
        else if (o.t === 'lantern') lantern(sx, sy, sc, t);
        else if (o.t === 'pine') pine(sx, sy, sc, o.seed);
        else if (o.t === 'sign') sign(sx, sy, sc, o.n);
        else coin(o, sx, sy, sc, t, 1 - smooth(4, 7.5, dz));
      }
      const hx = Math.round(W / 2 - 6), hy = H - 22;
      rect('rgba(0,0,0,.2)', hx + 2, hy + 16, 8, 1);
      BACK.concat(LEGS[frame]).forEach((row, r) => { for (let c = 0; c < row.length; c++) if (row[c] !== '.') rect(PAL[row[c]], hx + c, hy + r, 1, 1); });
    }

    return { resize, draw };
  }

  return { create, smooth };
})();
