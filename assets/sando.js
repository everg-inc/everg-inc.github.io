// 海までまっすぐ延びる参道（ドット絵・奥行き）を canvas に描く。
// 神社の石段 → 鳥居 → 松ヶ枝餅の門前町 → 鳥居 → 瓦屋根の町並み → 松林 → 浜の鳥居 → 海。
//   const road = Sando.create(canvas, { stages, step, onCoin });
//   road.resize();          // { S, W, H, HZ } を返す
//   road.draw(camZ, t);     // camZ: 進んだ距離（0〜(stages-1)*step）。進むほど日が沈み、道と海が光る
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
  const WALLS = ['#d6cbb8', '#c9bba4', '#b7a58e', '#a8a2a6', '#cfc3b0', '#8e6e56'];
  const NOREN = ['#2e3d73', '#a8433a', '#2f5a46', '#6b4a2e', '#3a2f5c'];
  const hash = (n) => { n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); return (n ^ (n >>> 15)) >>> 0; };
  const smooth = (a, b, v) => { const x = Math.min(1, Math.max(0, (v - a) / (b - a))); return x * x * (3 - 2 * x); };
  const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const mix = (a, b, k) => { const A = hex(a), B = hex(b); return 'rgb(' + A.map((v, i) => Math.round(v + (B[i] - v) * k)).join(',') + ')'; };

  function create(cv, opt = {}) {
    const cx = cv.getContext('2d');
    const N = opt.stages || 6, STEP = opt.step || 12;
    const ZEND = (N - 1) * STEP;
    // 境内の石畳（〜ZS0）から石段を下り（〜ZS1）、門前町（〜ZSHOP）、鳥居（ZGATE）を抜けて車の通る道（ZTOWN〜）
    const ZS0 = 1.4, ZS1 = 6.2, SH = 2.2, SL = ZS1 - ZS0;
    const ZSHOP = 15.2, ZGATE = ZSHOP + 0.8, ZTOWN = ZGATE + 0.8;
    const ZPINE = ZEND - 22, ZTORII = ZEND - 4.5, ZROAD = ZTORII + 1.5, ZSEA = ZEND + 3;
    const RW = 1.4, SW = 0.55, HX = RW + SW + 0.8, HXS = 2.1, CAMH = 1.2, WIREH = 3.5;
    const CROSS = [ZTOWN + 0.2, 26.5, 33];
    const elev = (z) => (z <= ZS0 ? SH : z >= ZS1 ? 0 : SH * (ZS1 - z) / SL);
    let S, W, H, HZ, FOC, ch = CAMH;
    let frame = 0, lastZ = null, lastStep = 0;

    // 置く物（x: 横の位置、z: 奥への距離）。建物は道に面した壁を奥の端の距離で並べる
    const objs = [{ t: 'torii', x: 0, z: ZS1 + 0.15 }, { t: 'torii', x: 0, z: ZGATE }, { t: 'torii', x: 0, z: ZTORII }];
    for (const s of [-1, 1]) {
      for (let z = 0.2; z < ZS1; z += 0.3) objs.push({ t: 'post', x: s * 2.0, z });
      for (const z of [0.5, 2.6, 4.6, ZS1 + 0.2]) objs.push({ t: 'lantern', x: s * 2.5, z });
      [0.8, 2.4, 4.0, 5.2].forEach((z, i) => objs.push({ t: 'tree', x: s * (2.9 + (i % 2) * 0.6), z: z + (s > 0 ? 0.4 : 0), seed: i * 3 + (s > 0 ? 1 : 0), rope: i < 2 }));
      for (let z = 0.5; z < ZS1 - 0.2; z += 0.7) objs.push({ t: 'kentou', x: s * 1.75, z });

      let z = ZS1 + 0.2 + (s > 0 ? 0.5 : 0), k = 0;
      while (z < ZSHOP - 0.6) {
        const h = hash(k * 389 + (s > 0 ? 17 : 5)); k++;
        const len = Math.min(1.6 + (h % 9) / 10, ZSHOP - z);
        objs.push({ t: 'shop', s, z0: z, z: z + len, noren: NOREN[(h >>> 4) % NOREN.length], up: (h >>> 9) % 2 === 0 });
        objs.push({ t: 'chochin', x: s * (HXS - 0.3), z: z + len / 2 });
        z += len;
      }
      z = ZTOWN + (s > 0 ? 0.8 : 0.3); k = 0;
      while (z < ZPINE - 1.5) {
        const h = hash(k * 977 + (s > 0 ? 131 : 7)); k++;
        const len = Math.min(1.8 + (h % 12) / 10, ZPINE - 0.5 - z), gap = 0.35 + ((h >>> 15) % 8) / 10;
        objs.push({ t: 'house', s, z0: z, z: z + len, h: (h >>> 5) % 3 ? 1.95 : 1.15, wall: WALLS[(h >>> 9) % WALLS.length], lit: (h >>> 12) % 3 === 0 });
        objs.push({ t: 'hedge', s, z0: z + len, z: z + len + gap });
        z += len + gap;
      }
    }
    for (let z = ZS1 + 1.2, i = 0; z < ZSHOP - 0.5; z += 1.9, i++) for (const s of [-1, 1]) objs.push({ t: 'nobori', s, x: s * (HXS - 0.4), z: z + (s > 0 ? 0.9 : 0), c: (i + (s > 0 ? 1 : 0)) % 3 });
    objs.push({ t: 'stall', x: -(HXS - 0.55), z: 8.6 }, { t: 'stall', x: HXS - 0.55, z: 11.0 });
    const poles = { '-1': [], 1: [] };
    for (let z = ZTOWN + 1.5, i = 0; z < ZPINE - 1; z += 4.6, i++) for (const s of [-1, 1]) {
      const o = { t: 'pole', s, x: s * (RW + SW * 0.75), z: z + (s > 0 ? 2.3 : 0), lamp: i % 2 === (s > 0 ? 0 : 1), box: hash(i * 7 + s + 9) % 3 === 0 };
      objs.push(o); poles[s].push(o);
    }
    for (const s of [-1, 1]) poles[s].forEach((o, i) => { o.next = poles[s][i + 1]; });
    for (let z = ZPINE, i = 0; z < ZTORII + 1.2; z += 1.1, i++) for (const s of [-1, 1]) {
      const h = hash(i * 53 + (s > 0 ? 3 : 0));
      objs.push({ t: 'pine', x: s * (RW + 0.9 + (h % 10) / 12), z: z + ((h >>> 4) % 10) / 20, seed: h % 17 });
      objs.push({ t: 'pine', x: s * (RW + 2.4 + ((h >>> 8) % 16) / 10), z: z + 0.55, seed: (h >>> 3) % 17 });
    }
    for (let i = 1; i < N - 1; i++) objs.push({ t: 'sign', x: RW + 0.3, z: i * STEP + 2.4, n: i });
    for (let i = 0; i < N - 1; i++) for (let k = 0; k < 3; k++) objs.push({ t: 'coin', x: 0, z: i * STEP + 4 + k * 2.2, got: false });
    objs.sort((a, b) => b.z - a.z);

    const rect = (c, x, y, w, h) => { cx.fillStyle = c; cx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); };
    function line(c, x0, y0, x1, y1) {
      x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
      const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
      let e = dx + dy;
      cx.fillStyle = c;
      for (let n = 0; n < 1500; n++) {
        cx.fillRect(x0, y0, 1, 1);
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * e;
        if (e2 >= dy) { e += dy; x0 += sx; }
        if (e2 <= dx) { e += dx; y0 += sy; }
      }
    }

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
      const C = ['#232a66', '#2f3a7e', '#46508f', '#6a6198', '#97709a', '#c9809a', '#eb9a8c', '#f6b989', '#fbd49a', '#fde6b2'];
      const bh = Math.ceil(HZ / C.length);
      C.forEach((c, i) => rect(c, 0, i * bh, W, bh));
      for (const [x, y, w] of [[20, 0.14, 26], [140, 0.3, 18], [260, 0.1, 34], [380, 0.36, 22]]) {
        const sx = ((x + t * 0.004) % (W + 120)) - 60, sy = Math.round(HZ * y);
        rect('#f6c7a6', sx + 4, sy, w - 8, 2); rect('#f9dcc4', sx, sy + 2, w, 3); rect('#e9a993', sx + 2, sy + 5, w - 4, 1);
      }
      // 道の正面に沈む夕日
      const r = Math.round(HZ * 0.18), x0 = W / 2, y0 = HZ - r * 1.9 + r * 1.75 * g;
      for (const [R, a] of [[r + 14, 0.1], [r + 6, 0.18]]) for (let dy = -R; dy <= R; dy++) {
        const h = Math.floor(Math.sqrt(Math.max(0, R * R - dy * dy)));
        if (y0 + dy < HZ) rect(`rgba(255,226,160,${a})`, x0 - h, y0 + dy, h * 2, 1);
      }
      for (let dy = -r; dy <= r; dy++) {
        const h = Math.floor(Math.sqrt(r * r - dy * dy));
        if (y0 + dy < HZ) rect(dy > r * 0.3 ? '#fff0c4' : dy > -r * 0.4 ? '#ffe09a' : '#ffd27a', x0 - h, y0 + dy, h * 2, 1);
      }
      // 水平線の薄い雲と、平たく長い相島・遠くの岬
      for (const [x, w] of [[-0.48, 0.22], [-0.2, 0.14], [0.12, 0.2], [0.38, 0.16]]) rect('#b98a98', x0 + W * x, HZ - 3, W * w, 1);
      for (const [w, dx, k] of [[52, -14, 0], [48, -12, 1], [40, -8, 2], [14, -11, 3]]) rect('#4f3f6e', x0 + dx, HZ - k - 1, w, 1);
      const hx = x0 - Math.max(W * 0.44, 48);
      for (let k = 0; k < 7; k++) { const ww = 46 - k * 6; rect('#6a5a88', hx - ww / 2, HZ - k - 1, ww, 1); }
    }

    // 夕日の正面の照り返し（手前ほど広い。縁は行ごとに揺らす）。帯の半幅を返す
    function glowBand(y, f, t, lit) {
      const zone = W * (0.12 + 0.3 * Math.sqrt(f)) * (0.6 + 0.4 * lit), q = Math.floor(t / 260);
      [['#e0956e', 1, 0.5], ['#f5b866', 0.6, 0.75], ['#ffdc8e', 0.28, 0.9]].forEach(([c, m, a], i) => {
        const h = hash(y * 31 + i * 7919 + q), w = zone * m * (0.8 + (h % 100) / 250), off = ((h >>> 8) % 5 - 2) * 0.5;
        cx.globalAlpha = a * lit; rect(c, W / 2 - w + off, y, w * 2, 1);
      });
      cx.globalAlpha = 1;
      return zone;
    }

    // 画面の行 dy から見下ろした視線が地面に当たる奥行き（石畳 → 石段の斜面 → 平地の順に調べる）
    function hitZ(camZ, dy) {
      const m = dy / FOC;
      if (camZ < ZS0) { const z = camZ + (ch - SH) / m; if (z <= ZS0) return z; }
      if (camZ < ZS1 && Math.abs(SH / SL - m) > 1e-6) {
        const z = (SH * ZS1 / SL - ch - camZ * m) / (SH / SL - m);
        if (z >= Math.max(ZS0, camZ) && z <= ZS1) return z;
      }
      return camZ + ch / m;
    }
    // 境内の石畳と、下りの石段（上から見ると踏み面と、夕日の当たる段の縁）
    function shrine(y, wz, k, lit) {
      rect('#262836', 0, y, W, 1);
      if (wz > ZS0) {
        const pw = 1.9 * k, u = ((wz - ZS0) / 0.28) % 1;
        rect(u < 0.16 ? '#3f394c' : u > 0.86 ? mix('#c9c1cf', '#ffe2a8', lit * 0.5) : mix('#9b94a6', '#f0c890', lit * 0.3), W / 2 - pw, y, pw * 2, 1);
        return;
      }
      const pw = 2.3 * k, row = Math.floor(wz / 0.45) % 2;
      rect(mix(row ? '#7d7688' : '#857e90', '#f0c890', lit * 0.2), W / 2 - pw, y, pw * 2, 1);
      if (((wz / 0.45) % 1) < 0.12) rect('#5f586c', W / 2 - pw, y, pw * 2, 1);
      else for (let x = -2.3 + row * 0.3; x < 2.3; x += 0.6) rect('#5f586c', W / 2 + x * k, y, 1, 1);
    }
    // 門前町の石畳（奥ほど夕日を映す）
    function paving(y, wz, k, lit, far) {
      rect('#2e2a3a', 0, y, W, 1);
      const pw = HXS * k, gk = Math.min(1, lit * (0.1 + 0.7 * far * far)), row = Math.floor(wz / 0.5) % 2, jc = mix('#6a6276', '#c99a5e', gk);
      rect(mix(row ? '#8a8292' : '#938b9b', '#f6c46e', gk), W / 2 - pw, y, pw * 2, 1);
      if (((wz / 0.5) % 1) < 0.1) rect(jc, W / 2 - pw, y, pw * 2, 1);
      else for (let x = -HXS + row * 0.35; x < HXS; x += 0.7) rect(jc, W / 2 + x * k, y, 1, 1);
      cx.globalAlpha = Math.min(1, lit * (0.1 + 0.5 * far)); rect('#fff0c0', W / 2 - pw * 0.3, y, pw * 0.6, 1); cx.globalAlpha = 1;
    }

    // 地面を1行ずつ描く（奥ほど狭く、手前ほど広い）
    function ground(camZ, t, lit) {
      let prev = null;
      for (let y = HZ; y < H; y++) {
        const dy = y - HZ + 0.5, wz = hitZ(camZ, dy), dist = wz - camZ, k = FOC / dist, f = dy / (H - HZ);
        if (wz > ZSEA) {
          // 海: 夕日の正面が広く金色に照らされる
          rect(f < 0.03 ? '#d99a86' : f < 0.08 ? '#a27d98' : f < 0.2 ? '#5a5e9c' : '#3a4a8c', 0, y, W, 1);
          const zone = glowBand(y, f, t, lit);
          for (let i = 0; i < W / 9; i++) {
            const h = hash(y * 131 + i * 17 + Math.floor(t / 420) * 7);
            if (h % 3) continue;
            const x = h % (W + 10) - 5, d = Math.abs(x - W / 2) / zone;
            rect(d < 0.5 ? '#fff6da' : d < 1 ? '#ffe2a0' : f < 0.2 ? '#8aa3dc' : '#6f8fd0', x, y, 1 + (h >>> 5) % 3 + f * 4, 1);
          }
          prev = 'sea';
          continue;
        }
        if (wz > ZROAD) {
          if (prev === 'sea') { rect('#f4f0ff', 0, y - 1, W, 1); prev = 'sand'; }
          const wet = wz > ZSEA - 0.8;
          rect(mix(wet ? '#c9a07c' : Math.floor(wz * 3) % 2 ? '#e6c28c' : '#ddb883', '#ffd690', (wet ? 0.45 : 0.2) * lit), 0, y, W, 1);
          if (wet) glowBand(y, f, t, lit * 0.7);
          continue;
        }
        prev = 'land';
        if (wz < ZS1) { shrine(y, wz, k, lit); continue; }
        if (wz < ZTOWN) { paving(y, wz, k, lit, 1 - f); continue; }
        const town = wz < ZPINE, band = Math.floor(wz / 1.5) % 2;
        rect(town ? (band ? '#352e47' : '#3a3250') : (band ? '#2c3832' : '#324039'), 0, y, W, 1);
        if (town) rect(mix('#6a6178', '#d9a877', lit * 0.25), W / 2 - (RW + SW) * k, y, (RW + SW) * 2 * k, 1);
        else rect(mix('#5b5a4f', '#c9a173', lit * 0.2), W / 2 - (RW + 0.25) * k, y, (RW + 0.25) * 2 * k, 1);
        // 道: 奥ほど夕日を映して金色に光る
        const hw = RW * k, far = 1 - f, gk = Math.min(1, lit * (0.12 + 0.88 * far * far));
        rect(mix(band ? '#45405a' : '#4a4560', '#f6c46e', gk), W / 2 - hw, y, hw * 2, 1);
        cx.globalAlpha = Math.min(1, lit * (0.12 + 0.6 * far)); rect('#fff0c0', W / 2 - hw * 0.45, y, hw * 0.9, 1); cx.globalAlpha = 1;
        const lc = mix('#d9d4de', '#fff2cc', gk);
        if (town && CROSS.some((c) => wz > c && wz < c + 0.9)) {
          for (let x = -RW + 0.15; x < RW - 0.1; x += 0.42) rect(lc, W / 2 + x * k, y, 0.24 * k, 1);
        } else if (dist > 2.5 && Math.floor(wz / 0.9) % 2) rect(lc, W / 2 - 0.04 * k, y, 0.08 * k, 1);
        const ew = Math.max(1, 0.05 * k);
        rect(lc, W / 2 - hw + 0.06 * k, y, ew, 1); rect(lc, W / 2 + hw - 0.06 * k - ew, y, ew, 1);
      }
    }

    // 道に平行な面（横位置 X、奥行き za〜zb）を1列ずつ描く。col(sx, 奥行き, Y) の Y(h) は高さ h の画面の y
    function face(s, X, za, zb, camZ, col) {
      const a = Math.max(za - camZ, 0.6), b = zb - camZ;
      if (b <= a) return;
      const c0 = Math.floor(X * FOC / b), c1 = Math.min(Math.ceil(X * FOC / a), Math.ceil(W / 2) + 1);
      for (let c = c0; c < c1; c++) {
        const z = Math.min(b, Math.max(a, X * FOC / (c + 0.5))), k = FOC / z;
        col(s > 0 ? W / 2 + c : W / 2 - c - 1, z + camZ, (h) => HZ + (ch - h) * k);
      }
    }
    const vcol = (c, sx, Y, h0, h1) => { const top = Y(h1); rect(c, sx, top, 1, Y(h0) - top); };
    // 建物の手前の妻面（三角の破風つき）
    function gable(s, X, depth, zf, camZ, h, wallC, roofC) {
      const d = zf - camZ;
      if (d < 0.6) return;
      const k = FOC / d, Y = (hh) => HZ + (ch - hh) * k;
      const w = depth * k, L = s > 0 ? W / 2 + X * k : W / 2 - X * k - w;
      rect(wallC, L, Y(h), w, Y(0) - Y(h));
      const base = Y(h), top = Y(h + 0.6), n = Math.max(1, Math.round(base - top));
      for (let r = 0; r < n; r++) { const ww = w * (1 - r / n); rect(wallC, L + (w - ww) / 2, base - r - 1, ww, 1); }
      const ov = 0.3 * k;
      for (const o of [0, 1]) { line(roofC, L - ov, base - o, L + w / 2, top - o); line(roofC, L + w + ov, base - o, L + w / 2, top - o); }
    }
    // 瓦屋根の家（1階建て・2階建て。腰板、格子の窓、道に張り出した軒）
    function house(o, camZ, lit) {
      const wall = mix(o.wall, '#2a2238', 0.4 - lit * 0.12), wood = mix('#5a4034', '#2a2238', 0.3), roof = '#3c3850', edge = mix('#6e6478', '#f0c890', lit * 0.45);
      face(o.s, HX, o.z0, o.z, camZ, (sx, zw, Y) => {
        vcol(wall, sx, Y, 0, o.h);
        vcol(wood, sx, Y, 0, 0.38);
        const u = ((zw - o.z0) / 1.4) % 1;
        if (u > 0.25 && u < 0.62) {
          const lat = Math.floor(zw / 0.09) % 2;
          for (const [w0, w1] of o.h > 1.5 ? [[0.5, 0.92], [1.3, 1.65]] : [[0.5, 0.92]]) vcol(lat ? '#3a2e3a' : o.lit ? '#efc07a' : '#544a60', sx, Y, w0, w1);
        }
      });
      if (o.h > 1.5) face(o.s, HX - 0.2, o.z0, o.z, camZ, (sx, zw, Y) => { vcol(roof, sx, Y, 1.05, 1.17); vcol(edge, sx, Y, 1.05, 1.07); });
      face(o.s, HX - 0.3, o.z0 - 0.1, o.z + 0.1, camZ, (sx, zw, Y) => { vcol(roof, sx, Y, o.h - 0.02, o.h + 0.42); vcol('#2e2a3c', sx, Y, o.h + 0.18, o.h + 0.2); vcol(edge, sx, Y, o.h - 0.02, o.h + 0.01); });
      gable(o.s, HX, 2.2, o.z0, camZ, o.h, mix(o.wall, '#1d1830', 0.55), roof);
    }
    function hedge(o, camZ) {
      face(o.s, HX - 0.1, o.z0, o.z, camZ, (sx, zw, Y) => { vcol('#2c4536', sx, Y, 0, 0.55); vcol('#3d5c46', sx, Y, 0.5, 0.55); });
    }
    // 門前町の店（1階は明かりのついた店先と暖簾、2階は格子、瓦の庇と屋根）
    function shop(o, camZ, lit) {
      const len = o.z - o.z0, roof = '#3a3448', edge = mix('#7a6a7a', '#f0c890', lit * 0.45);
      face(o.s, HXS, o.z0, o.z, camZ, (sx, zw, Y) => {
        const u = (zw - o.z0) / len;
        if (u < 0.05 || u > 0.95) vcol('#3b2a22', sx, Y, 0, 1.05);
        else {
          vcol('#f2b866', sx, Y, 0.42, 1.0);
          vcol('#6e4a30', sx, Y, 0, 0.42);
          vcol('#efe2c4', sx, Y, 0.42, 0.47);
          if ((u * 7) % 1 > 0.12) vcol(o.noren, sx, Y, 0.74, 1.0);
          if (Math.abs(u - 0.5) < 0.05) vcol('#f4efe4', sx, Y, 0.82, 0.92);
        }
        vcol('#4e3628', sx, Y, 1.05, 1.9);
        if (u > 0.12 && u < 0.88) vcol(Math.floor(zw / 0.1) % 2 ? '#3a281e' : o.up ? '#e2ad62' : '#5a3d2c', sx, Y, 1.3, 1.72);
      });
      face(o.s, HXS - 0.32, o.z0, o.z, camZ, (sx, zw, Y) => { vcol(roof, sx, Y, 1.02, 1.16); vcol(edge, sx, Y, 1.02, 1.04); });
      face(o.s, HXS - 0.25, o.z0, o.z, camZ, (sx, zw, Y) => { vcol(roof, sx, Y, 1.88, 2.3); vcol('#2e2a3c', sx, Y, 2.06, 2.08); vcol(edge, sx, Y, 1.88, 1.91); });
      gable(o.s, HXS, 2.0, o.z0, camZ, 1.9, '#3f2c22', roof);
    }

    // 電柱から次の電柱へ垂れる電線（手前が画面の外に出ても途中から描く）
    function wire(p, q, camZ) {
      const f0 = Math.max(0, (camZ + 0.6 - p.z) / (q.z - p.z));
      if (f0 >= 1) return;
      for (const d of [-0.22, 0.22]) {
        let last = null;
        for (let i = 0; i <= 10; i++) {
          const fr = f0 + (1 - f0) * i / 10, z = p.z + (q.z - p.z) * fr - camZ, k = FOC / z;
          const x = p.x + (q.x - p.x) * fr + d, h = WIREH - Math.sin(fr * Math.PI) * 0.22;
          const pt = [W / 2 + x * k, HZ + (ch - h) * k];
          if (last) line('#2a2238', last[0], last[1], pt[0], pt[1]);
          last = pt;
        }
      }
    }
    function pole(o, sx, sy, u) {
      rect('#4d4560', sx - 0.06 * u, sy - 3.8 * u, 0.12 * u, 3.8 * u);
      rect('#3a3348', sx - 0.32 * u, sy - (WIREH + 0.04) * u, 0.64 * u, Math.max(1, 0.06 * u));
      if (o.box) rect('#6a6478', sx + 0.06 * u, sy - 3.05 * u, 0.2 * u, 0.32 * u);
      if (o.lamp) {
        const d = -o.s, len = 0.45 * u, ax = d > 0 ? sx : sx - len;
        rect('#4d4560', ax, sy - 2.95 * u, len, Math.max(1, 0.04 * u));
        const lx = sx + d * len;
        cx.globalAlpha = 0.25; rect('#ffe2a0', lx - 0.2 * u, sy - 2.95 * u, 0.4 * u, 0.3 * u); cx.globalAlpha = 1;
        rect('#ffe9b0', lx - 0.08 * u, sy - 2.93 * u, 0.16 * u, Math.max(1, 0.07 * u));
      }
    }
    // 石の鳥居（夕日を背にした影に、上の面だけ光が当たる）
    function torii(sx, sy, u) {
      const st = '#6e6676', dk = '#4f485c', rim = '#f0c890';
      for (const p of [-1.5, 1.5]) {
        for (let i = 0; i < 6; i++) { const y0 = i / 6 * 3.62, y1 = (i + 1) / 6 * 3.62, w = 0.34 - 0.06 * i / 5; rect(st, sx + p * u - w / 2 * u, sy - y1 * u, w * u, (y1 - y0) * u + 1); }
        rect(dk, sx + p * u + 0.05 * u, sy - 3.62 * u, 0.1 * u, 3.62 * u);
      }
      rect(st, sx - 2.05 * u, sy - 2.95 * u, 4.1 * u, 0.2 * u); rect(dk, sx - 2.05 * u, sy - 2.79 * u, 4.1 * u, 0.04 * u);
      rect(st, sx - 0.2 * u, sy - 3.42 * u, 0.4 * u, 0.47 * u); rect(dk, sx - 0.12 * u, sy - 3.36 * u, 0.24 * u, 0.32 * u);
      rect(st, sx - 2.1 * u, sy - 3.6 * u, 4.2 * u, 0.18 * u);
      rect(st, sx - 2.3 * u, sy - 3.85 * u, 4.6 * u, 0.25 * u);
      rect(st, sx - 2.5 * u, sy - 3.97 * u, 0.45 * u, 0.24 * u); rect(st, sx + 2.05 * u, sy - 3.97 * u, 0.45 * u, 0.24 * u);
      const rw = Math.max(1, 0.05 * u);
      rect(rim, sx - 2.05 * u, sy - 3.85 * u, 4.1 * u, rw); rect(rim, sx - 2.5 * u, sy - 3.97 * u, 0.45 * u, rw); rect(rim, sx + 2.05 * u, sy - 3.97 * u, 0.45 * u, rw);
      rect(rim, sx - 2.05 * u, sy - 2.95 * u, 4.1 * u, rw);
    }
    // 玉垣の石柱
    function post(sx, sy, u) {
      rect('#7f7890', sx - 0.07 * u, sy - 0.62 * u, 0.14 * u, 0.62 * u);
      rect('#b5a9a8', sx - 0.07 * u, sy - 0.62 * u, 0.14 * u, Math.max(1, 0.04 * u));
    }
    function lantern(sx, sy, u, t) {
      let y = sy;
      const part = (c, w, h) => { rect(c, sx - w * u / 2, y - h * u, w * u, h * u); y -= h * u; };
      part('#5c4f60', 0.6, 0.12); part('#7d6e7d', 0.4, 0.1); part('#6e5f70', 0.2, 0.55); part('#7d6e7d', 0.5, 0.08);
      const fy = y; part('#5c4f60', 0.46, 0.32);
      rect(Math.floor(t / 600) % 2 ? '#ffcf7a' : '#ffc065', sx - 0.14 * u, fy - 0.26 * u, 0.28 * u, 0.2 * u);
      part('#4e4252', 0.8, 0.08); part('#5c4f60', 0.56, 0.08); part('#4e4252', 0.14, 0.1);
    }
    // 石段の両脇に並ぶ献灯（白い提灯に赤い帯）
    function kentou(sx, sy, u, t) {
      rect('#4a3426', sx - 0.03 * u, sy - 1.35 * u, 0.06 * u, 1.35 * u);
      rect('#3a3448', sx - 0.14 * u, sy - 1.4 * u, 0.28 * u, 0.06 * u);
      const cy = sy - 1.1 * u;
      rect(Math.floor(t / 700 + sx) % 2 ? '#f7efe0' : '#fff5e6', sx - 0.1 * u, cy - 0.16 * u, 0.2 * u, 0.3 * u);
      rect('#c9453a', sx - 0.1 * u, cy + 0.06 * u, 0.2 * u, 0.06 * u);
      rect('#2a1f24', sx - 0.06 * u, cy - 0.19 * u, 0.12 * u, 0.03 * u);
    }
    // 境内の大木（夕日を背にした影。葉の縁はぎざぎざに）。手前の2本は注連縄と紙垂を巻く
    function tree(o, sx, sy, u) {
      const seed = o.seed, h = 4.6 + (seed % 3) * 0.5, side = sx < W / 2 ? -1 : 1;
      rect('#2a1e26', sx - 0.18 * u, sy - h * 0.62 * u, 0.36 * u, h * 0.62 * u);
      if (o.rope) {
        rect('#c8ad72', sx - 0.2 * u, sy - 1.5 * u, 0.4 * u, 0.1 * u);
        for (const dx of [-0.11, 0.05]) { rect('#f4f0e6', sx + dx * u, sy - 1.4 * u, 0.06 * u, 0.1 * u); rect('#f4f0e6', sx + (dx + 0.03) * u, sy - 1.3 * u, 0.06 * u, 0.1 * u); }
      }
      const disc = (x0, y0, r, c, n) => {
        for (let dy = -Math.round(r); dy <= Math.round(r); dy++) {
          const w = Math.sqrt(Math.max(0, r * r - dy * dy)) * (0.82 + (hash(dy * 7 + n * 131 + seed) % 100) / 550);
          rect(c, x0 - w, y0 + dy, w * 2, 1);
        }
      };
      [[0, 0.74, 1.5], [-0.9, 0.62, 1.1], [0.9, 0.66, 1.2], [-0.35, 0.93, 1.05], [0.5, 0.88, 1.0]].forEach(([dx, fy, r], n) => disc(sx + dx * side * u, sy - h * fy * u, r * u, n < 3 ? '#1d2a2a' : '#22322f', n));
      disc(sx - side * 0.5 * u, sy - h * 0.95 * u, 0.5 * u, '#3b4a3c', 9);
    }
    // 軒下の提灯
    function chochin(sx, sy, u) {
      const cy = sy - 0.88 * u, r = 0.11 * u;
      cx.globalAlpha = 0.16; rect('#ffb070', sx - 0.17 * u, cy - 0.2 * u, 0.34 * u, 0.4 * u); cx.globalAlpha = 1;
      rect('#2a1f24', sx - 0.06 * u, cy - 0.16 * u, 0.12 * u, 0.03 * u);
      rect('#d9553f', sx - r, cy - 0.13 * u, r * 2, 0.26 * u);
      rect('#ffb27a', sx - r * 0.5, cy - 0.1 * u, r, 0.2 * u);
      rect('#2a1f24', sx - 0.06 * u, cy + 0.13 * u, 0.12 * u, 0.03 * u);
    }
    // 店先ののぼり旗（白い印は文字のつもり）
    function nobori(o, sx, sy, u, t) {
      const [bg, fg] = [['#c9453a', '#fff4e6'], ['#2f6b4a', '#fff4e6'], ['#efe6d2', '#c9453a']][o.c];
      rect('#8a8494', sx - 0.02 * u, sy - 1.95 * u, 0.04 * u, 1.95 * u);
      const fx = sx + (o.s > 0 ? -0.3 : 0.02) * u + Math.sin(t / 500 + o.z) * 0.02 * u;
      rect('#8a8494', fx, sy - 1.88 * u, 0.3 * u, Math.max(1, 0.03 * u));
      rect(bg, fx, sy - 1.85 * u, 0.28 * u, 1.25 * u);
      for (let i = 0; i < 4; i++) rect(fg, fx + 0.09 * u, sy - (1.72 - i * 0.26) * u, 0.1 * u, 0.14 * u);
    }
    // 松ヶ枝餅を焼く出店（紅白の日よけと湯気）
    function stall(sx, sy, u, t) {
      rect('#5a3b2a', sx - 0.45 * u, sy - 0.6 * u, 0.9 * u, 0.6 * u);
      rect('#7a5236', sx - 0.48 * u, sy - 0.66 * u, 0.96 * u, 0.08 * u);
      rect('#2a2024', sx - 0.3 * u, sy - 0.72 * u, 0.6 * u, 0.06 * u);
      for (let i = 0; i < 4; i++) rect('#f1e4c6', sx - 0.26 * u + i * 0.14 * u, sy - 0.78 * u, 0.1 * u, 0.06 * u);
      rect('#4a3426', sx - 0.44 * u, sy - 1.3 * u, 0.05 * u, 0.64 * u); rect('#4a3426', sx + 0.39 * u, sy - 1.3 * u, 0.05 * u, 0.64 * u);
      for (let i = 0; i < 6; i++) rect(i % 2 ? '#f4efe4' : '#c9453a', sx - 0.55 * u + i * 0.183 * u, sy - 1.42 * u, 0.183 * u, 0.18 * u);
      for (let i = 0; i < 3; i++) {
        const ph = (t / 900 + i / 3) % 1;
        cx.globalAlpha = 0.5 * (1 - ph);
        rect('#ffffff', sx + (i - 1) * 0.14 * u + Math.sin(ph * 6 + i) * 0.03 * u, sy - (0.85 + ph * 0.38) * u, 0.07 * u, 0.07 * u);
      }
      cx.globalAlpha = 1;
    }
    function pine(sx, sy, u, seed) {
      const h = (3.4 + (seed % 4) * 0.3) * u, lean = (seed % 2 ? 1 : -1) * (0.3 + (seed % 5) * 0.08) * u, dir = seed % 2 ? 1 : -1;
      const tx = (yy) => sx + lean * Math.sin((yy / h) * 1.9);
      const steps = Math.max(1, Math.round(h));
      for (let k = 0; k < steps; k++) { const yy = k / steps * h, w = (yy < h * 0.4 ? 0.22 : 0.16) * u; rect('#3e2719', tx(yy) - w / 2, sy - yy - 1, w, Math.max(1, h / steps + 1)); }
      for (const [f, pw, dx] of [[0.6, 1.4, -0.5], [0.74, 1.7, 0.45], [0.86, 1.3, -0.3], [0.97, 0.9, 0.1]]) {
        const yy = h * f, cxp = tx(yy) + dx * dir * u, cy = sy - yy, ph = Math.max(1, 0.34 * u);
        [0.5, 0.85, 1, 0.9, 0.6].forEach((m, r) => rect(r < 2 ? '#3f7a4e' : r < 3 ? '#2d5e3f' : '#1f4630', cxp - pw * m * u / 2, cy - ph + r * ph / 5 * 2, pw * m * u, Math.max(1, ph / 2.5)));
      }
    }
    // ステージ番号の札（門前町は木の立て札、町からは青い案内標識）
    function sign(o, sx, sy, u) {
      const digit = (c, cy, p) => (DIG[o.n] || []).forEach((row, r) => { for (let i = 0; i < 3; i++) if (row[i] === '#') rect(c, sx - 1.5 * p + i * p, cy - 2.5 * p + r * p, p, p); });
      if (o.z < ZTOWN) {
        rect('#7a4a24', sx - 0.05 * u, sy - 0.75 * u, 0.1 * u, 0.75 * u);
        rect('#9a6332', sx - 0.4 * u, sy - 1.2 * u, 0.8 * u, 0.5 * u); rect('#c8894a', sx - 0.35 * u, sy - 1.16 * u, 0.7 * u, 0.42 * u);
        digit('#4a2a12', sy - 0.95 * u, Math.max(1, Math.floor(u * 0.07)));
        return;
      }
      rect('#8b8796', sx - 0.04 * u, sy - 1.9 * u, 0.08 * u, 1.9 * u);
      rect('#eef0f4', sx - 0.42 * u, sy - 2.55 * u, 0.84 * u, 0.66 * u); rect('#2156a8', sx - 0.38 * u, sy - 2.51 * u, 0.76 * u, 0.58 * u);
      digit('#ffffff', sy - 2.22 * u, Math.max(1, Math.floor(u * 0.08)));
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

    function draw(camZ, t) {
      if (lastZ === null) lastZ = camZ;
      const moving = Math.abs(camZ - lastZ) > 0.004;
      if (moving) { if (t - lastStep > 120) { frame = frame === 1 ? 2 : 1; lastStep = t; } } else frame = 0;
      lastZ = camZ;
      const g = Math.min(1, Math.max(0, camZ / ZEND)), lit = 0.55 + 0.45 * smooth(0, 1, g);
      ch = CAMH + elev(camZ);
      sky(t, g);
      ground(camZ, t, lit);
      for (const o of objs) {
        const dz = o.z - camZ;
        if (o.t === 'house') { house(o, camZ, lit); continue; }
        if (o.t === 'shop') { shop(o, camZ, lit); continue; }
        if (o.t === 'hedge') { hedge(o, camZ); continue; }
        if (o.t === 'coin' && !o.got && dz < 0.7) { o.got = true; opt.onCoin && opt.onCoin(); }
        if (o.t === 'pole' && o.next) wire(o, o.next, camZ);
        if (dz < 0.6 || (o.t === 'coin' && (o.got || dz > 7.5))) continue;
        const sc = FOC / dz, sx = W / 2 + o.x * sc, sy = HZ + (ch - elev(o.z)) * sc;
        if (sx < -6 * sc || sx > W + 6 * sc) continue;
        if (o.t === 'torii') torii(sx, sy, sc);
        else if (o.t === 'post') post(sx, sy, sc);
        else if (o.t === 'lantern') lantern(sx, sy, sc, t);
        else if (o.t === 'kentou') kentou(sx, sy, sc, t);
        else if (o.t === 'tree') tree(o, sx, sy, sc);
        else if (o.t === 'chochin') chochin(sx, sy, sc);
        else if (o.t === 'nobori') nobori(o, sx, sy, sc, t);
        else if (o.t === 'stall') stall(sx, sy, sc, t);
        else if (o.t === 'pole') pole(o, sx, sy, sc);
        else if (o.t === 'pine') pine(sx, sy, sc, o.seed);
        else if (o.t === 'sign') sign(o, sx, sy, sc);
        else coin(o, sx, sy, sc, t, 1 - smooth(4, 7.5, dz));
      }
      // 夕日を背にした主人公と、手前に伸びる影
      const hx = Math.round(W / 2 - 6), hy = H - 22;
      cx.globalAlpha = 0.3; rect('#2a1f3a', hx + 3, hy + 15, 6, H - hy - 15); cx.globalAlpha = 1;
      BACK.concat(LEGS[frame]).forEach((row, r) => { for (let c = 0; c < row.length; c++) if (row[c] !== '.') rect(PAL[row[c]], hx + c, hy + r, 1, 1); });
    }

    return { resize, draw };
  }

  return { create, smooth };
})();
