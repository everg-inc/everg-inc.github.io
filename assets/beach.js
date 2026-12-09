// 夕焼けの浜辺（ドット絵）を canvas に描く。トップと実績紹介で共有する。
//   const beach = Beach.create(canvas, { stages, step, coins, signs, torii, onCoin });
//   beach.resize();                    // 画面の大きさが変わったら呼ぶ。{ S, W, H, GY, HZ } を返す
//   beach.draw(cam, t, sunPos, road);  // cam: 進んだ距離 / sunPos: 0〜1（1で夕日が沈みきる） / road: 0〜1（光の道の濃さ）
window.Beach = (() => {
  // 主人公（右向き。'.' は透明）
  const PAL = { k: '#1a1a2e', s: '#f2c79b', g: '#2a9a5c', G: '#1f6b3a', b: '#2d3a6b', o: '#3b2a20' };
  const TOP = [
    '....kkkk....',
    '...kkkkkk...',
    '...kksssss..',
    '...kskkskk..',
    '...ksssss...',
    '....ssss....',
    '...gggggg...',
    '..gggggggg..',
    '..gGggggGg..',
    '..sGggggGs..',
    '...gggggg...',
    '...bbbbbb...',
  ];
  const LEGS = [
    ['...bb..bb...', '...bb..bb...', '...oo..oo...', '..ooo..ooo..'],
    ['..bb....bb..', '.bb......bb.', '.oo......oo.', '............'],
    ['....bbbb....', '....bbbb....', '....oooo....', '...ooo......'],
  ];
  const DIG = {
    1: ['.#.', '##.', '.#.', '.#.', '###'], 2: ['##.', '..#', '.#.', '#..', '###'],
    3: ['##.', '..#', '.#.', '..#', '##.'], 4: ['#.#', '#.#', '###', '..#', '..#'],
  };
  const mod = (a, n) => ((a % n) + n) % n;
  const hash = (n) => { n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); return (n ^ (n >>> 15)) >>> 0; };
  const ease = (g) => g * g * (3 - 2 * g);
  const smooth = (a, b, v) => { const x = Math.min(1, Math.max(0, (v - a) / (b - a))); return x * x * (3 - 2 * x); };

  function create(cv, opt = {}) {
    const cx = cv.getContext('2d');
    const N = opt.stages || 2, STEP = opt.step || 300;
    let S, W, H, GY, HZ;
    let frame = 0, lastCam = null, lastStep = 0, face = 1;

    const coins = [];
    if (opt.coins) for (let i = 0; i < N - 1; i++) for (let k = 0; k < 5; k++) coins.push({ t: i * STEP + 70 + k * 30, h: [22, 30, 34, 30, 22][k], got: false });
    const clouds = [[20, 18, 26], [140, 34, 18], [260, 12, 34], [380, 40, 22], [520, 22, 28]];
    const isles = [[60, 26, 7], [250, 40, 9], [470, 18, 5], [700, 34, 8]];
    const PINES = [[-150, 7], [-108, 3], [-72, 11]];
    for (let i = 0; i < N - 1; i++) PINES.push([i * STEP + 112, 5 + i], [i * STEP + 205, 9 + i * 3]);
    PINES.push([(N - 1) * STEP + 118, 13], [(N - 1) * STEP + 165, 4]);

    const rect = (c, x, y, w, h) => { cx.fillStyle = c; cx.fillRect(Math.round(x), Math.round(y), w, h); };

    function resize() {
      S = Math.max(2, Math.floor(innerHeight / 150));
      H = Math.ceil(innerHeight / S); W = Math.ceil(innerWidth / S);
      GY = H - 30; HZ = H - 74;
      cv.width = W; cv.height = H;
      cv.style.width = W * S + 'px'; cv.style.height = H * S + 'px';
      cv.style.left = Math.floor((innerWidth - W * S) / 2) + 'px';
      return { S, W, H, GY, HZ };
    }

    function sky() {
      const C = ['#1b1f4b', '#262b66', '#3b3b80', '#5a4791', '#8a5294', '#c25f86', '#e8776c', '#f59a5c', '#f8bd6a'];
      const bh = Math.ceil(HZ / C.length);
      C.forEach((c, i) => rect(c, 0, i * bh, W, bh));
    }
    // 夕日：sunPos が進むほど沈み、1 で画面の中心（主人公の正面）に来る
    function sun(g) {
      const r = 15, hc = W / 2;
      const x0 = W * 0.72 + (hc - W * 0.72) * ease(g), y0 = HZ - 46 + 40 * g;
      for (let dy = -r - 6; dy <= r + 6; dy++) { const R = r + 6, h = Math.floor(Math.sqrt(Math.max(0, R * R - dy * dy))); rect('rgba(255,214,140,.16)', x0 - h, y0 + dy, h * 2, 1); }
      for (let dy = -r; dy <= r; dy++) { const h = Math.floor(Math.sqrt(r * r - dy * dy)); rect(dy > 4 ? '#ffd27a' : dy > -6 ? '#ffc56a' : '#ffb95c', x0 - h, y0 + dy, h * 2, 1); }
      return x0;
    }
    // 夕日が沈む先の平たい島
    function aishima(x0) {
      for (const [w, k] of [[44, 0], [40, 1], [34, 2], [22, 3], [14, 4]]) rect('#46386f', x0 - w / 2, HZ - k - 1, w, 1);
    }
    function cloud(cam, t) {
      const span = W + 120;
      for (const [x, y, w] of clouds) {
        const sx = mod(x - cam * 0.12 + t * 0.004, span) - 60;
        rect('#f6c7a6', sx + 4, y, w - 8, 2); rect('#f9dcc4', sx, y + 2, w, 3); rect('#e9a993', sx + 2, y + 5, w - 4, 1);
      }
    }
    function islands(cam) {
      const span = Math.max(W + 200, 900);
      for (const [x, w, h] of isles) {
        const sx = mod(x - cam * 0.25, span) - 100;
        for (let k = 0; k < h; k++) { const ww = w - k * Math.ceil(w / (h + 2)); rect('#4a3d78', sx + (w - ww) / 2, HZ - k - 1, ww, 1); }
      }
    }
    function sea(cam, t, sunX, road) {
      rect('#5b6fb2', 0, HZ, W, 3); rect('#3d5aa0', 0, HZ + 3, W, 12); rect('#2c4b8e', 0, HZ + 15, W, GY - HZ - 15);
      for (let y = HZ + 2; y < GY - 2; y += 3) {
        const pf = 0.3 + 0.7 * (y - HZ) / (GY - HZ);
        for (let k = 0; k < W / 18 + 2; k++) {
          if ((k + Math.floor(t / 450) + y) % 3 === 0) continue;
          const x = mod(hash(k * 131 + y * 7) % (W + 40) - cam * pf, W + 40) - 20;
          rect(y < HZ + 15 ? '#8aa3dc' : '#6f93d6', x, y, 2 + (k % 3), 1);
        }
      }
      // 照り返し：手前ほど広がり、road が濃くなると一本の道になる
      for (let y = HZ + 1; y < GY - 1; y += 2) {
        const w = 3 + (y - HZ) * 0.32 + ((y + Math.floor(t / 200)) % 3);
        rect('#f7a35b', sunX - w / 2 + Math.sin(y + t / 300) * 1.5, y, w, 1);
      }
      if (road > 0) {
        cx.globalAlpha = road;
        for (let y = HZ; y < GY; y++) {
          const w = 4 + (y - HZ) * 0.62, f = (y - HZ) / (GY - HZ);
          rect(f < 0.35 ? '#ffe3a0' : f < 0.7 ? '#ffd27a' : '#f8bd6a', sunX - w / 2, y, w, 1);
          if ((y + Math.floor(t / 160)) % 4 === 0) rect('#fff6d8', sunX - w / 4 + Math.sin(y * 3 + t / 250) * w / 4, y, Math.max(1, w / 3), 1);
        }
        cx.globalAlpha = 1;
      }
      for (let x = -4; x < W + 4; x += 6) { const o = Math.sin((x + cam) / 9 + t / 500) * 2; rect('#e8f4ff', x + o, GY - 1, 4, 1); }
    }
    function sand(cam, sunX, road) {
      rect('#e9c98d', 0, GY, W, H - GY); rect('#f3dba8', 0, GY, W, 2);
      if (road > 0) {
        cx.globalAlpha = road * 0.9;
        for (let y = GY; y < H; y++) { const w = 4 + (GY - HZ) * 0.62 + (y - GY) * 1.6; rect(y - GY < 6 ? '#fff0c2' : '#f9dc98', sunX - w / 2, y, w, 1); }
        cx.globalAlpha = 1;
      }
      const s0 = Math.floor(cam / 5) - 1;
      for (let i = s0; i < s0 + W / 5 + 2; i++) {
        const h = hash(i);
        if (h % 3) continue;
        rect('#d2ae6e', i * 5 - cam, GY + 4 + (h >>> 4) % (H - GY - 6), 1 + (h >>> 8) % 2, 1);
      }
    }
    function sprite(rows, x, y, flip) {
      rows.forEach((row, r) => { for (let c = 0; c < row.length; c++) { const ch = row[flip ? row.length - 1 - c : c]; if (ch !== '.') rect(PAL[ch], x + c, y + r, 1, 1); } });
    }
    function digit(d, x, y) { (DIG[d] || []).forEach((row, r) => { for (let c = 0; c < 3; c++) if (row[c] === '#') rect('#4a2a12', x + c, y + r, 1, 1); }); }
    function signs(cam) {
      for (let i = 1; i < N - 1; i++) {
        const x = W / 2 + i * STEP + 16 - cam;
        if (x < -20 || x > W + 20) continue;
        rect('#7a4a24', x + 6, GY - 14, 2, 14);
        rect('#9a6332', x, GY - 22, 14, 9); rect('#c8894a', x + 1, GY - 21, 12, 7);
        digit(i, x + 5, GY - 20);
      }
    }
    // 夕日を背にした鳥居。最後の地点で主人公をまたぐ
    function torii(cam) {
      const c = W / 2 + (N - 1) * STEP - cam;
      if (c < -40 || c > W + 40) return;
      const ink = '#2b1a2a', top = HZ - 32;
      rect(ink, c - 22, top + 6, 4, H - top - 6); rect(ink, c + 18, top + 6, 4, H - top - 6);
      rect('#5a2e34', c - 22, top + 6, 1, H - top - 6); rect('#5a2e34', c + 18, top + 6, 1, H - top - 6);
      rect(ink, c - 30, top, 60, 3); rect(ink, c - 32, top - 1, 4, 2); rect(ink, c + 28, top - 1, 4, 2);
      rect(ink, c - 27, top + 3, 54, 2);
      rect(ink, c - 26, top + 11, 52, 3);
      rect(ink, c - 1, top + 5, 3, 6);
    }
    function drawCoins(cam, t) {
      const f = [5, 3, 1, 3][Math.floor(t / 140) % 4];
      for (const c of coins) {
        const x = W / 2 + c.t - cam;
        if (!c.got && cam >= c.t) { c.got = true; opt.onCoin && opt.onCoin(); }
        if (c.got || x < -6 || x > W + 6) continue;
        const y = GY - c.h + Math.round(Math.sin(t / 300 + c.t) * 1);
        rect('#e0a400', x - f / 2, y, f, 6); if (f > 1) rect('#ffd23f', x - f / 2 + 1, y + 1, f - 2 || 1, 4); rect('#fff3a0', x - f / 2, y + 1, 1, 2);
      }
    }
    // 黒松（手前の層。少し速く流れる）
    function pine(x, seed) {
      const h = (H - HZ) + 26 + seed % 4 * 7, lean = (seed % 2 ? 1 : -1) * (6 + seed % 5), dir = seed % 2 ? 1 : -1;
      const tx = (yy) => x + lean * Math.sin((yy / h) * 1.9);
      for (let yy = 0; yy < h; yy++) {
        const w = yy < h * 0.3 ? 4 : yy < h * 0.7 ? 3 : 2, X = tx(yy);
        rect('#3e2719', X, H - yy, w, 1); rect('#6e4632', X, H - yy, 1, 1);
      }
      for (const [f, pw, dx] of [[0.6, 26, -10], [0.73, 30, 9], [0.85, 24, -6], [0.96, 17, 2]]) {
        const yy = h * f, X = tx(yy), cxp = X + dx * dir, cy = H - yy;
        for (let k = 0; k < Math.abs(dx); k++) rect('#3e2719', X + (dx * dir > 0 ? k : -k), cy + 1, 1, 1);
        [0.5, 0.82, 1, 1, 0.86, 0.56].forEach((m, r) => {
          const w = Math.round(pw * m);
          rect(r < 2 ? '#3f7a4e' : r < 4 ? '#2d5e3f' : '#1f4630', cxp - w / 2, cy - 4 + r, w, 1);
        });
        for (let k = 0; k < 4; k++) { const hh = hash(seed * 97 + k + Math.round(f * 100)); rect('#5a9a62', cxp - pw / 2 + 2 + hh % (pw - 4), cy - 3 + (hh >>> 6) % 2, 2, 1); }
      }
    }
    function pines(cam) {
      for (const [pos, seed] of PINES) {
        const x = W / 2 + (pos - cam) * 1.2;
        if (x < -50 || x > W + 50) continue;
        pine(x, seed);
      }
    }

    function draw(cam, t, sunPos, road) {
      if (lastCam === null) lastCam = cam;
      const moving = Math.abs(cam - lastCam) > 0.15;
      if (moving) { face = cam > lastCam ? 1 : -1; if (t - lastStep > 110) { frame = frame === 1 ? 2 : 1; lastStep = t; } } else frame = 0;
      lastCam = cam;

      sky(); const sx = sun(sunPos); cloud(cam, t); islands(cam); aishima(sx);
      sea(cam, t, sx, road); sand(cam, sx, road);
      if (opt.signs) signs(cam);
      if (opt.coins) drawCoins(cam, t);
      const heroX = Math.round(W / 2 - 6);
      rect('rgba(0,0,0,.18)', heroX + 2, GY + 1, 8, 1);
      sprite(TOP.concat(LEGS[frame]), heroX, GY - 16, face < 0);
      if (opt.torii) torii(cam);
      pines(cam);
    }

    return { resize, draw };
  }

  return { create, smooth };
})();
