/* KORDON - rdzen: matematyka, losowosc, zapis.
   Caly kod gry to ES5 (bez let/const/=>), zeby dzialal w Safari od iOS 7 wzwyz (iPhone 4S). */
window.L = { VERSION: '27.1.1-317875', scenes: {} };
(function (L) {
  'use strict';
  L.TAU = Math.PI * 2;
  /* iOS 7 nie ma performance.now */
  L.now = (window.performance && performance.now) ? function () { return performance.now(); } : function () { return new Date().getTime(); };
  L.clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  L.lerp = function (a, b, t) { return a + (b - a) * t; };
  L.smooth = function (a, b, v) {
    var t = L.clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  /* wygladzanie niezalezne od liczby klatek */
  L.damp = function (a, b, k, dt) { return b + (a - b) * Math.exp(-k * dt); };
  L.rand = function (a, b) { return a + Math.random() * (b - a); };
  L.pick = function (arr, r) { return arr[Math.floor((r ? r() : Math.random()) * arr.length)]; };
  L.len = function (x, y, z) { return Math.sqrt(x * x + y * y + z * z); };
  L.rng = function (seed) {
    var s = (seed >>> 0) || 1;
    return function () {
      s ^= s << 13; s >>>= 0;
      s ^= s >>> 17;
      s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  };

  /* szum 3D (wartosciowy) do powierzchni planet i terenu */
  var perm = [];
  (function () {
    var r = L.rng(90210), i, j, t;
    for (i = 0; i < 256; i++) perm[i] = i;
    for (i = 255; i > 0; i--) { j = Math.floor(r() * (i + 1)); t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
    for (i = 0; i < 256; i++) perm[256 + i] = perm[i];
  })();
  L.noise3 = function (x, y, z) {
    var xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    var xf = x - xi, yf = y - yi, zf = z - zi;
    xi &= 255; yi &= 255; zi &= 255;
    var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
    var x1 = (xi + 1) & 255, y1 = (yi + 1) & 255, z1 = (zi + 1) & 255;
    var a = perm[perm[xi] + yi], b = perm[perm[x1] + yi], c = perm[perm[xi] + y1], d = perm[perm[x1] + y1];
    var p0 = perm[a + zi], p1 = perm[b + zi], p2 = perm[c + zi], p3 = perm[d + zi];
    var q0 = perm[a + z1], q1 = perm[b + z1], q2 = perm[c + z1], q3 = perm[d + z1];
    var e = p0 + (p1 - p0) * u, f = p2 + (p3 - p2) * u, g = q0 + (q1 - q0) * u, h = q2 + (q3 - q2) * u;
    var m = e + (f - e) * v, n = g + (h - g) * v;
    return (m + (n - m) * w) / 255;
  };
  L.fbm = function (x, y, z, oct) {
    var s = 0, a = 0.5, t = 0, i;
    for (i = 0; i < oct; i++) { s += a * L.noise3(x, y, z); t += a; a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 5.3; z = z * 2.03 + 9.7; }
    return s / t;
  };

  /* zapis: w trybie prywatnym starego Safari setItem rzuca wyjatek, wtedy trzymamy w pamieci */
  var mem = {};
  L.store = {
    get: function (k) {
      var s = null;
      try { s = window.localStorage.getItem('kordon.' + k); } catch (e) { s = null; }
      if (s === null || s === undefined) s = mem[k];
      if (!s) return null;
      try { return JSON.parse(s); } catch (e2) { return null; }
    },
    set: function (k, v) {
      var s = JSON.stringify(v);
      mem[k] = s;
      try { window.localStorage.setItem('kordon.' + k, s); return true; } catch (e) { return false; }
    },
    del: function (k) {
      delete mem[k];
      try { window.localStorage.removeItem('kordon.' + k); } catch (e) { /* brak dostepu */ }
    }
  };

  L.opt = { lang: '', music: 0.6, sfx: 0.9, invert: false, assist: true, quality: -1, engine: 'auto', mouse: true, tv: false, diff: 1, seen: {} };
  L.loadOpt = function () {
    var o = L.store.get('opt'), k;
    if (o) for (k in L.opt) if (o.hasOwnProperty(k) && typeof o[k] === typeof L.opt[k]) L.opt[k] = o[k];
    if (!L.opt.seen) L.opt.seen = {};
    if (!L.opt.lang) {
      var n = (window.navigator && (navigator.language || navigator.userLanguage)) || 'pl';
      L.opt.lang = /^pl/i.test(n) ? 'pl' : 'en';
    }
  };
  L.saveOpt = function () { L.store.set('opt', L.opt); };
})(window.L);

/* Grafika: plotno, jakosc adaptacyjna, poswiaty, planety, modele low-poly */
(function (L) {
  'use strict';
  var V = L.view = { W: 480, H: 320, s: 1, u: 1, f: 300, cx: 240, cy: 160, sl: 0, sr: 0, st: 0, sb: 0, portrait: false };
  var C = L.col = {
    bg: '#04070d', ink: '#e8f4fb', dim: '#93a9ba', acc: '#4fd2ff', ember: '#ff9a3c', en: '#ffd24a', city: '#ffc46b', fix: '#3fe0a0', sh: '#5f9dff',
    foe: '#ff7a4a', red: '#ff3b54', panel: 'rgba(8,14,24,0.84)', line: 'rgba(79,210,255,0.35)'
  };
  var canvas, ctx;

  /* poziomy jakosci: gestosc pikseli, gwiazdy, czasteczki, mglawice, komorki terenu;
     hi = geste modele z bliska, tex = poszycie i polysk, hp = rozdzielczosc szczegolowych planet,
     gp = rozdzielczosc terenu z niskiej orbity, gs = gestosc bufora, w ktorym powstaje jego perspektywa,
     city = wielkie miasta z city.js: 1 lzejsze, 2 z poswiata, sky = rozdzielczosc nieba z mglawicami (sky.js) */
  var LV = [
    { dpr: 0.75, stars: 90, parts: 60, neb: 0, gw: 10, gd: 13, od: 820 },
    { dpr: 1, stars: 130, parts: 90, neb: 2, gw: 12, gd: 15, od: 980 },
    { dpr: 1.5, stars: 200, parts: 150, neb: 4, gw: 14, gd: 18, od: 1300, hi: true, hp: 640, gp: 1024, gs: 0.5, city: 1 },
    { dpr: 2, stars: 260, parts: 220, neb: 5, gw: 16, gd: 22, od: 1300, hi: true, tex: true, hp: 1024, gp: 2048, gs: 0.75, city: 2, sky: 1024 }
  ];
  L.q = LV[3];
  L.qLevel = 3;
  L.setQuality = function (n) {
    L.qLevel = L.clamp(n, 0, 3);
    L.q = LV[L.qLevel];
    if (L.sky && !L.q.sky) L.sky.drop(); if (L.city && !L.q.city && !L.glOn()) L.city.drop(); /* slabszy poziom: oddajemy pamiec po obrazach miast */
    L.resize();
  };
  L.glOn = function () { var E = L.engine; return !!(E && E.on && E.umie.space); }; /* walke narysuje WebGL */
  L.glLevel = function () { return LV[L.opt.quality >= 0 ? L.opt.quality : 3]; }; /* z jaka jakoscia rysuje WebGL, takze wtedy, gdy biezacy ekran nalezy do Canvas */
  L.guessQuality = function () {
    var ua = navigator.userAgent || '', m = /OS (\d+)_\d/.exec(ua), small = window.screen && Math.min(screen.width, screen.height) <= 320;
    if (L.opt.quality >= 0) return L.opt.quality;
    if (L.engine.now === 'webgl') return 3; /* karta graficzna: zawsze pelne detale, w razie potrzeby spada tylko gestosc obrazu (L.engine.tune) */
    var saved = L.store.get('autoq');
    if (typeof saved === 'number') return saved;
    if (/iP(hone|od|ad)/.test(ua) && m && +m[1] <= 10) return +m[1] <= 7 ? 0 : 1;
    if (small) return 1;
    return 3;
  };
  /* pomiar plynnosci: gdy gra zwalnia, probuje nizszej rozdzielczosci. Jesli to nic nie daje
     (np. tryb oszczedzania baterii sam ogranicza obraz do 30 klatek), wraca do poprzedniej. */
  var acc = 0, cnt = 0, slow = 0, trial = 0, locked = false;
  L.tuneQuality = function (ms) {
    if (L.engine.now === 'webgl') { L.engine.tune(ms); return; }
    if (L.opt.quality >= 0 || locked || ms > 250) return;
    acc += ms; cnt++;
    if (cnt < 75) return;
    var avg = acc / cnt; acc = 0; cnt = 0;
    if (trial) {
      if (trial > 0) { trial = -trial; return; } /* pierwsze okno po zmianie pomijamy */
      if (avg > -trial * 0.9) { locked = true; L.setQuality(L.qLevel + 1); } else L.store.set('autoq', L.qLevel);
      trial = 0; slow = 0; return;
    }
    if (avg > 25) slow++; else slow = 0;
    if (slow >= 2 && L.qLevel > 0) { slow = 0; trial = avg; L.setQuality(L.qLevel - 1); }
  };

  L.initGfx = function (cv) { canvas = cv; ctx = L.ctx = cv.getContext('2d'); L.canvas = cv; if (L.engine) L.engine.init(cv, ctx); };
  L.G = null; /* szybkie sciezki WebGL; null = rysuje Canvas */
  L.setCtx = function (c) { ctx = L.ctx = c; };
  function inset(name) {
    var el = document.getElementById('safe'), v = 0;
    if (el && window.getComputedStyle) v = parseFloat(window.getComputedStyle(el)['padding' + name]) || 0;
    return v;
  }
  /* ile pikseli ma caly ekran na tym poziomie jakosci. Nie okno: pasek Safari i obrot nie moga zmieniac decyzji, bo nowy kontekst WebGL liczy wszystkie tekstury od nowa */
  L.pixels = function (n) { var s = window.screen || {}, d = Math.min(window.devicePixelRatio || 1, LV[n].dpr); return Math.min((s.width || window.innerWidth || 480) * (s.height || window.innerHeight || 320) * d * d, [260000, 420000, 1300000, 2600000][n]); };
  L.resize = function () {
    if (!canvas) return;
    var W = window.innerWidth || 480, H = window.innerHeight || 320;
    var dpr = Math.min(window.devicePixelRatio || 1, L.q.dpr), max = [260000, 420000, 1300000, 2600000][L.qLevel];
    if (L.engine && L.engine.now === 'webgl' && L.engine.den && L.opt.quality < 0) dpr = Math.min(dpr, L.engine.den);
    if (W * H * dpr * dpr > max) dpr = Math.sqrt(max / (W * H));
    V.W = W; V.H = H; V.s = dpr; V.portrait = H > W;
    canvas.width = Math.max(1, Math.round(W * dpr)); canvas.height = Math.max(1, Math.round(H * dpr));
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    V.u = L.clamp(Math.min(Math.min(W, H) / 320, Math.max(W, H) / 480), 0.8, 2.1);
    V.cx = W / 2; V.cy = H * (V.portrait ? 0.42 : 0.46);
    V.f = V.portrait ? W * 1.05 : Math.max(H * 0.92, W * 0.6);
    V.sl = inset('Left'); V.sr = inset('Right'); V.st = inset('Top'); V.sb = inset('Bottom');
    if (L.engine) L.engine.resize();
    L.onresize && L.onresize();
  };
  L.begin = function () { ctx.setTransform(V.s, 0, 0, V.s, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; };

  /* gotowe grafiki; gra dziala tez bez nich */
  L.art = { kokpit: null };
  L.loadArt = function () { if (typeof Image === 'undefined') return; var im = new Image(); im.onload = function () { if (im.width === 768) L.art.kokpit = im; }; im.src = 'img/kokpit.png'; };
  function mk(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  L.mk = mk;

  /* ---------- poswiaty ---------- */
  var glows = {};
  L.hex = function (h) { var n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  L.rgba = function (h, a) { var c = L.hex(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; };
  function glowSprite(col, soft) {
    var key = col + (soft ? 's' : ''), g = glows[key];
    if (g) return g;
    var n = soft ? 128 : 64, c = mk(n, n), x = c.getContext('2d'), gr = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    if (soft) { gr.addColorStop(0, L.rgba(col, 0.55)); gr.addColorStop(0.4, L.rgba(col, 0.2)); gr.addColorStop(1, L.rgba(col, 0)); }
    else { gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.16, L.rgba(col, 0.95)); gr.addColorStop(0.42, L.rgba(col, 0.32)); gr.addColorStop(1, L.rgba(col, 0)); }
    x.fillStyle = gr; x.fillRect(0, 0, n, n); if (soft && col !== '#ffffff') { c.tint = L.rgba(col, 1); c.base = glowSprite('#ffffff', true); } /* miekka plama ma jeden kolor, wiec WebGL barwi jedna biala (gl.js) zamiast trzymac na karcie osobna dla kazdego */
    glows[key] = c;
    return c;
  }
  L.glowSprite = glowSprite;
  L.glow = function (x, y, r, col, a, soft) {
    if (r < 0.4 || a <= 0.01) return;
    if (x + r < 0 || y + r < 0 || x - r > V.W || y - r > V.H) return;
    ctx.globalAlpha = a > 1 ? 1 : a;
    ctx.drawImage(glowSprite(col, soft), x - r, y - r, r * 2, r * 2);
  };
  L.add = function () { ctx.globalCompositeOperation = 'lighter'; };
  L.norm = function () { ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; };

  /* ---------- tekst ---------- */
  var FONT = '"Avenir Next","Segoe UI",Roboto,"Helvetica Neue",Helvetica,Arial,sans-serif';
  L.font = function (px, w) { return (w || 600) + ' ' + Math.max(8, px).toFixed(1) + 'px ' + FONT; };
  L.text = function (s, x, y, size, col, align, weight, alpha) {
    ctx.font = L.font(size * V.u, weight);
    ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
    ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    ctx.fillStyle = col || C.ink;
    ctx.fillText(s, x, y);
    ctx.globalAlpha = 1;
  };
  L.textW = function (s, size, weight) { ctx.font = L.font(size * V.u, weight); return ctx.measureText(s).width; };
  L.spaced = function (s, x, y, size, col, gap, weight, alpha) {
    ctx.font = L.font(size * V.u, weight || 700); ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    var w = 0, i, ws = [];
    for (i = 0; i < s.length; i++) { ws[i] = ctx.measureText(s.charAt(i)).width; w += ws[i] + (i < s.length - 1 ? gap * V.u : 0); }
    ctx.fillStyle = col; ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    var px = x - w / 2;
    for (i = 0; i < s.length; i++) { ctx.fillText(s.charAt(i), px, y); px += ws[i] + gap * V.u; }
    ctx.globalAlpha = 1;
    return w;
  };
  L.wrap = function (s, maxW, size, weight) {
    ctx.font = L.font(size * V.u, weight);
    var out = [], paras = String(s).split('\n'), p, words, line, i, t;
    for (p = 0; p < paras.length; p++) {
      words = paras[p].split(' '); line = '';
      for (i = 0; i < words.length; i++) {
        t = line ? line + ' ' + words[i] : words[i];
        if (line && ctx.measureText(t).width > maxW) { out.push(line); line = words[i]; } else line = t;
      }
      out.push(line);
    }
    return out;
  };
  L.rr = function (x, y, w, h, r) { /* prostokat ze scietymi rogami */
    r = Math.min(r, w / 2, h / 2) * 0.85;
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r * 0.35, y); ctx.lineTo(x + w, y + r * 0.35); ctx.lineTo(x + w, y + h - r); ctx.lineTo(x + w - r, y + h);
    ctx.lineTo(x + r * 0.35, y + h); ctx.lineTo(x, y + h - r * 0.35); ctx.lineTo(x, y + r); ctx.closePath();
  };
  L.poly = function (x, y, r, n, rot) { var i, a; ctx.beginPath(); for (i = 0; i < n; i++) { a = (rot || 0) + L.TAU * i / n; if (i) ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); else ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } ctx.closePath(); };
  L.panel = function (x, y, w, h, r, fill, stroke) {
    L.rr(x, y, w, h, r === undefined ? 10 * V.u : r);
    ctx.fillStyle = fill || C.panel; ctx.fill();
    if (stroke !== false) { ctx.strokeStyle = stroke || C.line; ctx.lineWidth = Math.max(1, V.u); ctx.stroke(); }
  };

  /* ---------- planety ---------- */
  var PAL = {
    oruna: { a: [66, 30, 24], b: [176, 92, 52], c: [236, 186, 128], atm: [255, 150, 90], f: 2.1 },
    sellen: { a: [32, 44, 66], b: [108, 132, 158], c: [226, 238, 244], atm: [150, 200, 255], f: 2.7 },
    talweg: { a: [8, 46, 62], b: [22, 112, 112], c: [196, 206, 150], atm: [110, 230, 210], f: 1.8 },
    karbon: { a: [22, 16, 20], b: [74, 42, 42], c: [255, 120, 44], atm: [255, 110, 60], f: 2.4 },
    baza: { a: [16, 20, 28], b: [66, 76, 92], c: [255, 104, 62], atm: [255, 120, 84], f: 3.4 }
  };
  var planets = {};
  L.PAL = PAL;
  L.planet = function (type, big) {
    var n = big ? 256 : 96, key = type + n;
    if (planets[key]) return planets[key];
    var c = mk(n, n), x = c.getContext('2d'), im = x.createImageData(n, n), d = im.data, p = PAL[type];
    var i, j, o = 0, off = type.length * 13.7, R = n / 2 - 1;
    var lx = -0.74, ly = 0.52, lz = 0.06, ll = Math.sqrt(lx * lx + ly * ly + lz * lz);
    lx /= ll; ly /= ll; lz /= ll;
    for (j = 0; j < n; j++) for (i = 0; i < n; i++, o += 4) {
      var dx = (i + 0.5 - n / 2) / R, dy = -(j + 0.5 - n / 2) / R, r2 = dx * dx + dy * dy;
      if (r2 >= 1) continue;
      var dz = Math.sqrt(1 - r2), y2 = dy * 0.92 - dz * 0.38, z2 = dy * 0.38 + dz * 0.92;
      var h;
      if (type === 'baza') { /* skala pokryta siecia rozgrzanych kanalow */
        h = 0.1 + L.fbm(dx * p.f + off, y2 * p.f, z2 * p.f, 4) * 0.42;
        var gu = Math.atan2(dx, z2) * 4.4 + 15, gv = Math.asin(L.clamp(y2, -1, 1)) * 4.8 + 15, cu = Math.floor(gu), cv = Math.floor(gv), on = L.noise3(cu * 3.7, cv * 5.1, 2.5);
        if (Math.min(gu - cu, (gv - cv) * 0.8) < 0.045 && on > 0.53) h = 1; else if (on > 0.66) h *= 0.55;
      } else if (type === 'karbon') {
        h = Math.abs(L.fbm(dx * p.f + off, y2 * p.f, z2 * p.f, 4) - 0.5) * 2;
        h = h < 0.05 ? 1 : 0.15 + h * 0.9; if (h !== 1) h = Math.min(h, 0.5);
      } else { h = L.fbm(dx * p.f + off, y2 * p.f * (type === 'oruna' ? 2.2 : 1), z2 * p.f, 5); h = L.smooth(0.28, 0.72, h + (L.noise3(dx * 17 + off, y2 * 17, z2 * 17) - 0.5) * 0.13 + (big ? (L.noise3(dx * 41, y2 * 41 + off, z2 * 41) - 0.5) * 0.08 : 0)); }
      var A, B, t;
      if (h < 0.5) { A = p.a; B = p.b; t = h * 2; } else { A = p.b; B = p.c; t = h * 2 - 1; }
      var nl = dx * lx + dy * ly + dz * lz, day = L.smooth(-0.08, 0.55, nl), rim = Math.pow(1 - dz, 2.6);
      var amb = 0.11, k = amb + day * 1.02, hot = (type === 'karbon' || type === 'baza') && h === 1 ? 0.75 : 0, ar = rim * (0.16 + day * 0.95);
      d[o] = Math.min(255, (A[0] + (B[0] - A[0]) * t) * Math.max(k, hot) + p.atm[0] * ar);
      d[o + 1] = Math.min(255, (A[1] + (B[1] - A[1]) * t) * Math.max(k, hot) + p.atm[1] * ar);
      d[o + 2] = Math.min(255, (A[2] + (B[2] - A[2]) * t) * Math.max(k, hot * 0.8) + p.atm[2] * ar + 5);
      d[o + 3] = Math.min(255, (1 - Math.sqrt(r2)) * R * 255);
    }
    x.putImageData(im, 0, 0);
    planets[key] = c;
    return c;
  };
  /* swiatla osad: stale rozrzucone punkty w ukladzie tarczy planety */
  var cities = {};
  function cityPts(k, hq) {
    if (hq) { /* geste miasto: ulice promieniste i obwodnice */
      if (cities['h' + k]) return cities['h' + k];
      var b = [], q = L.rng(5171 + k * 131), c0 = cityPts(k).ctr, z, gx, gy, an = k * 0.7 + 0.3, sub = [[0, 0, 1], [0.15, -0.07, 0.55], [-0.12, 0.1, 0.6], [0.06, 0.15, 0.4]], m;
      for (z = 0; z < 150; z++) { /* dzielnice z siatka ulic, gestsze w srodku */
        m = sub[z < 70 ? 0 : z % 4]; gx = (q() + q() + q() - 1.5) * 0.15 * m[2]; gy = (q() + q() + q() - 1.5) * 0.15 * m[2]; if (z % 2) gx = Math.round(gx / 0.021) * 0.021; else gy = Math.round(gy / 0.021) * 0.021;
        b.push([c0[0] + m[0] + gx * Math.cos(an) - gy * Math.sin(an), c0[1] + (m[1] + gx * Math.sin(an) + gy * Math.cos(an)) * 0.8, (z % 25 === 0 ? 0.62 : 0.2) + q() * 0.24]);
      }
      b.ctr = c0; return (cities['h' + k] = b);
    }
    if (cities[k]) return cities[k];
    var r = L.rng(771 + k * 97), ctr = [[0.28, -0.2], [0.5, 0.25], [-0.02, 0.42], [0.1, -0.58]][k % 4], a = [], i;
    for (i = 0; i < 26; i++) {
      var ang = r() * L.TAU, d = Math.pow(r(), 0.8) * 0.17;
      if (i % 3 === 0) { ang = Math.round(ang / 1.05) * 1.05; d *= 1.35; }
      a.push([ctr[0] + Math.cos(ang) * d, ctr[1] + Math.sin(ang) * d * 0.7, 0.5 + r() * 0.8]);
    }
    a.ctr = ctr; cities[k] = a;
    return a;
  }
  /* at: opcjonalne srodki miast na tarczy (np. gdy widac tylko jej gorny skraj) */
  L.drawPlanet = function (type, x, y, r, rot, lights, dimmed, t, big, at) {
    if (x + r * 1.2 < 0 || x - r * 1.2 > V.W || y + r * 1.2 < 0 || y - r * 1.2 > V.H) return;
    var p = PAL[type], i, k, q;
    L.add(); L.glow(x, y, r * 1.28, rgbHex(p.atm), 0.35, true); L.norm();
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    var hq = big && L.q.hp ? L.planetHQ(type, 7) : null;
    if (!hq || hq.a < 1) ctx.drawImage(L.planet(type, big), -r, -r, r * 2, r * 2);
    if (hq) { ctx.globalAlpha = hq.a; ctx.drawImage(hq.c, -r, -r, r * 2, r * 2); ctx.globalAlpha = 1; }
    if (lights) {
      ctx.globalCompositeOperation = 'lighter';
      for (k = 0; k < lights.length; k++) {
        var hp = lights[k] / 100, pts = cityPts(k, big && L.q.hp), gs = glowSprite(C.city, false), ss = glowSprite(C.city, true);
        if (hp <= 0) continue;
        var ct = at ? at[k] : pts.ctr, ax = ct[0] - pts.ctr[0], ay = ct[1] - pts.ctr[1];
        var web = big && L.q.city ? L.city.orb(type, k) : null, fl = hp < 0.6 ? 0.7 + 0.3 * Math.sin(t * 17 + k * 3) * Math.sin(t * 7.3) : 1, al = (0.35 + 0.65 * hp) * fl * (dimmed ? 0.16 : 1);
        if (web) { /* metropolia splaszczona tak, jak krzywizna kuli; przy zniszczeniach gasna warstwy od zewnatrz */
          var cx = ct[0], cy = ct[1], cr = Math.sqrt(cx * cx + cy * cy), ca = cx / cr, sa = cy / cr, sz = 0.27 * r, fz = Math.sqrt(1 - cr * cr);
          ctx.save(); ctx.transform(ca, sa, -sa, ca, cx * r, cy * r); ctx.scale(fz, 1); ctx.transform(ca, -sa, sa, ca, 0, 0);
          for (i = 0; i < 3; i++) { q = L.clamp(hp * 3.2 - i, 0, 1) * (0.92 + 0.08 * Math.sin(t * (1.3 + i * 0.7) + k * 2 + i)) * fl * (dimmed ? 0.16 : 1); if (q > 0.01) { ctx.globalAlpha = q; ctx.drawImage(web[i], -sz, -sz, sz * 2, sz * 2); } }
          ctx.restore(); continue;
        }
        ctx.globalAlpha = al * 0.75;
        ctx.drawImage(ss, (ct[0] - 0.34) * r, (ct[1] - 0.26) * r, 0.68 * r, 0.52 * r);
        ctx.globalAlpha = al;
        for (i = 0; i < pts.length; i++) {
          if (i / pts.length > hp + 0.08) break; if (at && Math.pow(pts[i][0] + ax, 2) + Math.pow(pts[i][1] + ay, 2) > 0.95) continue; /* swiatlo poza krawedzia kuli */
          q = Math.max(0.9, r * 0.021 * pts[i][2]);
          ctx.drawImage(gs, (pts[i][0] + ax) * r - q, (pts[i][1] + ay) * r - q, q * 2, q * 2);
        }
      }
    }
    ctx.restore(); L.norm();
  };
  function rgbHex(a) { return '#' + (16777216 + (a[0] << 16) + (a[1] << 8) + a[2]).toString(16).slice(1); }

  /* ---------- kamera i gwiazdy ---------- */
  /* baza kamery: r = prawo, u = gora, f = przod (wektory w swiecie) */
  L.cam = { x: 0, y: 0, z: 0, rx: 1, ry: 0, rz: 0, ux: 0, uy: 1, uz: 0, fx: 0, fy: 0, fz: 1 };
  var out = L.pt = { x: 0, y: 0, z: 0, sx: 0, sy: 0 };
  /* L.bend: funkcja wyginajaca swiat (nalot na baze). Dostaje punkt, a wygiety wpisuje do L.bp */
  var bp = L.bp = { x: 0, y: 0, z: 0 }; L.bend = null;
  L.toCam = function (x, y, z) {
    var c = L.cam; if (L.bend) { L.bend(x, y, z); x = bp.x; y = bp.y; z = bp.z; } x -= c.x; y -= c.y; z -= c.z;
    return L.dirCam(x, y, z);
  };
  L.dirCam = function (x, y, z) {
    var c = L.cam;
    out.x = x * c.rx + y * c.ry + z * c.rz; out.y = x * c.ux + y * c.uy + z * c.uz; out.z = x * c.fx + y * c.fy + z * c.fz;
    if (out.z > 0.01) { out.sx = V.cx + out.x / out.z * V.f; out.sy = V.cy - out.y / out.z * V.f; }
    return out;
  };
  var stars = null, nebs = [], full = '';
  function makeStars() {
    var r = L.rng(4242), i, a, z, q;
    stars = new Float32Array(260 * 4);
    for (i = 0; i < 260; i++) {
      a = r() * L.TAU; z = r() * 2 - 1;
      if (i % 2) z *= 0.45; /* pas gestszych gwiazd */
      q = Math.sqrt(1 - z * z);
      stars[i * 4] = Math.cos(a) * q; stars[i * 4 + 1] = z; stars[i * 4 + 2] = Math.sin(a) * q;
      stars[i * 4 + 3] = Math.pow(r(), 3);
    }
    var cols = ['#173a86', '#0f4d66', '#4c2148', '#1c4a92', '#123a4e'];
    for (i = 0; i < 5; i++) {
      a = r() * L.TAU; z = (r() - 0.5) * 0.9; q = Math.sqrt(1 - z * z);
      nebs.push([Math.cos(a) * q, z, Math.sin(a) * q, 0.7 + r() * 0.7, cols[i]]);
    }
  }
  /* kind, al, low: niebo z mglawicami na najmocniejszych urzadzeniach, patrz sky.js */
  L.drawSky = function (streak, kind, al, low) {
    if (!stars) makeStars(); if (L.q.sky && kind) { if (L.planetReady(L.G ? L.skyKey(kind) : 's:' + kind) && (al === undefined || al === 1) && full === kind) { L.sky.draw(kind, 1, low); return; } full = ''; }
    var i, p, n = L.q.stars, c = L.cam, W = V.W, H = V.H, b;
    ctx.globalAlpha = 1; ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
    L.add();
    for (i = 0; i < L.q.neb; i++) {
      p = L.dirCam(nebs[i][0], nebs[i][1], nebs[i][2]);
      if (p.z > 0.15) L.glow(p.sx, p.sy, nebs[i][3] * V.f, nebs[i][4], 0.75, true);
    }
    L.norm();
    var bw = Math.max(1, V.u * 0.9), last = '';
    for (i = 0; i < n; i++) {
      var x = stars[i * 4], y = stars[i * 4 + 1], z = stars[i * 4 + 2];
      var d = x * c.fx + y * c.fy + z * c.fz;
      if (d < 0.25) continue;
      var sx = V.cx + (x * c.rx + y * c.ry + z * c.rz) / d * V.f, sy = V.cy - (x * c.ux + y * c.uy + z * c.uz) / d * V.f;
      if (sx < 0 || sy < 0 || sx > W || sy > H) continue;
      b = stars[i * 4 + 3];
      var col = b > 0.6 ? '#f2f8ff' : b > 0.25 ? '#a4b8d8' : '#566a8c';
      if (col !== last) { ctx.fillStyle = col; last = col; }
      var s = bw * (0.9 + b * 1.3);
      if (streak > 0.02) {
        ctx.fillRect(sx, sy, s, s);
        ctx.globalAlpha = 0.35; ctx.fillRect(sx + (sx - V.cx) * streak * 0.5, sy + (sy - V.cy) * streak * 0.5, s, s); ctx.globalAlpha = 1;
      } else ctx.fillRect(sx, sy, s, s);
    }
    if (L.q.sky && kind && L.sky.draw(kind, al, low) >= 1) full = kind;
  };
  L.drawSun = function (dx, dy, dz, size, t, col) {
    if (L.q.sky) { L.sky.sun({ x: dx, y: dy, z: dz }, size, t, col); return; }
    var p = L.dirCam(dx, dy, dz);
    if (p.z < 0.05) return;
    var r = V.f * size;
    L.add();
    L.glow(p.sx, p.sy, r * 5.5, '#3f7cff', 0.5, true);
    L.glow(p.sx, p.sy, r * 2.1, '#8fc4ff', 0.9 + 0.08 * Math.sin(t * 1.7), false);
    L.glow(p.sx, p.sy, r * 1.1, '#f0f8ff', 1, false);
    L.norm();
  };

  /* ---------- modele low-poly ---------- */
  var SH = 24;
  L.shades = function (rgb) {
    var a = [], i, k; a.rgb = rgb;
    for (i = 0; i < SH; i++) {
      k = 0.22 + 0.9 * i / (SH - 1);
      a.push('rgb(' + Math.min(255, Math.round(rgb[0] * k + 6)) + ',' + Math.min(255, Math.round(rgb[1] * k + 6)) + ',' + Math.min(255, Math.round(rgb[2] * k + 14)) + ')');
    }
    return a;
  };
  var MV = L.MAXV = 4200, MF = L.MAXF = 1000; /* limity modelu; pilnuje ich test */
  var TX = new Float32Array(MV), TY = new Float32Array(MV), TZ = new Float32Array(MV), PX = new Float32Array(MV), PY = new Float32Array(MV);
  var order = [], depth = new Float32Array(MF);
  /* stan jednej sciany: swiatlo, blysk, poszycie */
  var lX, lY, lZ, hX, hY, hZ, fFl, fAl, fPa, fHi, fLw;
  function hidden(fc) { /* tylna scianka bryly: pomijamy */
    if (!fc.o) return false;
    var id = fc.i, a0 = id[0], b0 = id[1], d0 = id[2], e1 = TX[b0] - TX[a0], e2 = TY[b0] - TY[a0], e3 = TZ[b0] - TZ[a0], g1 = TX[d0] - TX[a0], g2 = TY[d0] - TY[a0], g3 = TZ[d0] - TZ[a0];
    return ((e2 * g3 - e3 * g2) * TX[a0] + (e3 * g1 - e1 * g3) * TY[a0] + (e1 * g2 - e2 * g1) * TZ[a0]) * fc.o > 0;
  }
  /* poszycie: gotowe linie i pola we wspolrzednych scianki. Celowo bez createPattern, ktory w Safari jest bardzo wolny. */
  function quads(a, x, y, px, py, rx, ry) { ctx.beginPath(); for (var i = 0; i < a.length; i += 8) { ctx.moveTo(x + a[i] * px + a[i + 1] * rx, y + a[i] * py + a[i + 1] * ry); ctx.lineTo(x + a[i + 2] * px + a[i + 3] * rx, y + a[i + 2] * py + a[i + 3] * ry); ctx.lineTo(x + a[i + 4] * px + a[i + 5] * rx, y + a[i + 4] * py + a[i + 5] * ry); ctx.lineTo(x + a[i + 6] * px + a[i + 7] * rx, y + a[i + 6] * py + a[i + 7] * ry); } ctx.fill(); }
  function plating(q, x, y, px, py, rx, ry) {
    var i, a = q.s, ar = Math.abs(px * ry - py * rx) * V.s * V.s; if (ar < 260) return; /* za male, zeby bylo cokolwiek widac */
    ctx.globalAlpha = fAl * fPa * Math.min(1, ar / 900);
    if (q.w) { ctx.fillStyle = 'rgba(255,255,255,0.13)'; quads(q.w, x, y, px, py, rx, ry); }
    ctx.strokeStyle = 'rgba(5,9,18,0.62)'; ctx.lineWidth = Math.max(0.55, Math.min(1.7, fLw * 0.0085)); ctx.beginPath();
    for (i = 0; i < a.length; i += 4) { ctx.moveTo(x + a[i] * px + a[i + 1] * rx, y + a[i] * py + a[i + 1] * ry); ctx.lineTo(x + a[i + 2] * px + a[i + 3] * rx, y + a[i + 2] * py + a[i + 3] * ry); } ctx.stroke();
    if (q.v && ar > 700) { ctx.fillStyle = 'rgba(4,7,15,0.7)'; quads(q.v, x, y, px, py, rx, ry); }
    ctx.globalAlpha = fAl;
  }
  function paint(fc) {
    var id = fc.i, A = id[0], B = id[1], D = id[2], j, s, q;
    if (fc.w) { /* pret: kreska o grubosci w jednostkach modelu */
      ctx.strokeStyle = fFl > 0.72 ? '#f2fbff' : fc.s[fc.e ? SH - 1 : 14]; ctx.lineWidth = Math.max(0.6, fc.w * fLw); ctx.beginPath(); ctx.moveTo(PX[A], PY[A]); ctx.lineTo(PX[B], PY[B]); ctx.stroke(); return;
    }
    if (fFl > 0.72) ctx.fillStyle = '#f2fbff';
    else if (fc.e) ctx.fillStyle = fc.s[SH - 1];
    else {
      var ux = TX[B] - TX[A], uy = TY[B] - TY[A], uz = TZ[B] - TZ[A], wx = TX[D] - TX[A], wy = TY[D] - TY[A], wz = TZ[D] - TZ[A];
      var nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      if (nx * TX[A] + ny * TY[A] + nz * TZ[A] > 0) nl = -nl; /* normalna zawsze w strone widza */
      nx /= nl; ny /= nl; nz /= nl;
      var dt = nx * lX + ny * lY + nz * lZ;
      s = 0.36 + 0.64 * Math.max(0, dt) + 0.14 * Math.abs(nz);
      if (fHi) { q = nx * hX + ny * hY + nz * hZ; s = s * 0.98 + 0.02; if (q > 0.8 && dt > 0) { q = (q - 0.8) * 5; s += q * q * q * 0.5; } } /* polysk metalu */
      s = Math.round(s * (SH - 1)); ctx.fillStyle = fc.s[s < 0 ? 0 : s >= SH ? SH - 1 : s];
    }
    ctx.beginPath(); ctx.moveTo(PX[A], PY[A]);
    for (j = 1; j < id.length; j++) ctx.lineTo(PX[id[j]], PY[id[j]]);
    ctx.closePath(); ctx.fill();
    if (fPa > 0 && fc.q && fFl <= 0.72) plating(fc.q, PX[A], PY[A], PX[B] - PX[A], PY[B] - PY[A], PX[D] - PX[A], PY[D] - PY[A]);
    if (fc.k && fFl <= 0.72) for (j = 0; j < fc.k.length; j++) if (!hidden(fc.k[j])) paint(fc.k[j]);
  }
  /* baza modelu w przestrzeni swiata; rysuje po przeksztalceniu do kamery */
  L.drawModel = function (m, x, y, z, b, sc, flap, flash, alpha, light) {
    var c = L.cam, p = L.toCam(x, y, z), ox = p.x, oy = p.y, oz = p.z;
    if (oz < sc * 0.6 + 2) return false;
    if (Math.abs(ox) - sc * 2.4 > oz * V.W / V.f || Math.abs(oy) - sc * 2.4 > oz * V.H / V.f) return false;
    fHi = !!L.q.hi && sc / oz * V.f > 9 * V.u; if (fHi && m.make) { m.hi = m.make(); m.make = null; } fHi = fHi && !!m.hi; if (fHi) m = m.hi; /* geste modele tylko z bliska */
    /* osie modelu w ukladzie kamery */
    var ax = (b.rx * c.rx + b.ry * c.ry + b.rz * c.rz) * sc, ay = (b.rx * c.ux + b.ry * c.uy + b.rz * c.uz) * sc, az = (b.rx * c.fx + b.ry * c.fy + b.rz * c.fz) * sc;
    var bx = (b.ux * c.rx + b.uy * c.ry + b.uz * c.rz) * sc, by = (b.ux * c.ux + b.uy * c.uy + b.uz * c.uz) * sc, bz = (b.ux * c.fx + b.uy * c.fy + b.uz * c.fz) * sc;
    var ex = (b.fx * c.rx + b.fy * c.ry + b.fz * c.rz) * sc, ey = (b.fx * c.ux + b.fy * c.uy + b.fz * c.uz) * sc, ez = (b.fx * c.fx + b.fy * c.fy + b.fz * c.fz) * sc;
    if (L.G) return L.G.model(m, ox, oy, oz, ax, ay, az, bx, by, bz, ex, ey, ez, sc, flap, flash, alpha, light, fHi);
    var v = m.v, n = v.length / 6, i, j, q;
    var lx = light.x, ly = light.y, lz = light.z;
    for (i = 0; i < n; i++) {
      q = i * 6; var vx = v[q] + v[q + 3] * flap, vy = v[q + 1] + v[q + 4] * flap, vz = v[q + 2] + v[q + 5] * flap;
      var X = ox + vx * ax + vy * bx + vz * ex, Y = oy + vx * ay + vy * by + vz * ey, Z = oz + vx * az + vy * bz + vz * ez;
      if (Z < 1) return false;
      TX[i] = X; TY[i] = Y; TZ[i] = Z; PX[i] = V.cx + X / Z * V.f; PY[i] = V.cy - Y / Z * V.f;
    }
    var f = m.f, nf = 0, id, s, k;
    lX = lx; lY = ly; lZ = lz; fFl = flash; fAl = alpha; fLw = sc / oz * V.f; fPa = 0;
    if (fHi) {
      q = Math.sqrt(ox * ox + oy * oy + oz * oz); hX = lx - ox / q; hY = ly - oy / q; hZ = lz - oz / q; q = Math.sqrt(hX * hX + hY * hY + hZ * hZ) || 1; hX /= q; hY /= q; hZ /= q;
      if (L.q.tex && m.tx) { fPa = L.clamp((fLw * V.s / m.tx - 0.16) / 0.3, 0, 1); }
    }
    for (k = 0; k < f.length; k++) {
      if (hidden(f[k])) continue;
      id = f[k].i; s = 0;
      for (j = 0; j < id.length; j++) s += TZ[id[j]];
      depth[k] = s / id.length - f[k].b * sc;
      q = nf - 1;
      while (q >= 0 && depth[order[q]] < depth[k]) { order[q + 1] = order[q]; q--; }
      order[q + 1] = k; nf++;
    }
    ctx.globalAlpha = alpha;
    for (i = 0; i < nf; i++) paint(f[order[i]]);
    if (m.l.length) {
      for (i = 0; i < m.l.length; i++) {
        s = m.l[i]; ctx.strokeStyle = s[2]; ctx.lineWidth = Math.max(0.7, s[3] * sc / oz * V.f);
        ctx.beginPath(); ctx.moveTo(PX[s[0]], PY[s[0]]); ctx.lineTo(PX[s[1]], PY[s[1]]); ctx.stroke();
      }
    }
    if (m.g.length) {
      L.add();
      for (i = 0; i < m.g.length; i++) { s = m.g[i]; if (s[3] && ez * s[3] > sc * 0.3) continue; L.glow(PX[s[0]], PY[s[0]], Math.max(1.6, s[1] * sc / TZ[s[0]] * V.f), s[2], alpha * 0.95, false); }
      L.norm();
    }
    ctx.globalAlpha = 1;
    return true;
  };
  var lc = { x: 0, y: 0, z: 0 };
  L.lightCam = function (d) { var p = L.dirCam(d.x, d.y, d.z); lc.x = p.x; lc.y = p.y; lc.z = p.z; return lc; };
})(window.L);

/* Szczegoly dla wysokiej jakosci: wzor poszycia statkow i planety z rzezba terenu.
   Wszystko liczone z kodu. Planety powstaja po kawalku, w tle, zeby nie zatrzymac gry. */
(function (L) {
  'use strict';
  function mk(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  /* ---------- planety ----------
     kit() jest samodzielna funkcja bez odwolan na zewnatrz: ten sam kod dziala w osobnym watku albo, gdy watkow brak, po kawalku w grze. */
  function kit(PAL, PERM, SKY) {
  'use strict';
  var floor = Math.floor, sqrt = Math.sqrt, abs = Math.abs, pm = new Uint8Array(1024), pi, cutO = 9; for (pi = 0; pi < 1024; pi++) pm[pi] = PERM[pi & 255];
  var L = { TAU: Math.PI * 2, clamp: function (v, a, b) { return v < a ? a : v > b ? b : v; } };
  L.smooth = function (a, b, v) { var t = (v - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
  L.rng = function (seed) { var s = (seed >>> 0) || 1; return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
  function noise3(x, y, z) {
    var xi = floor(x), yi = floor(y), zi = floor(z), u = x - xi, v = y - yi, w = z - zi; xi &= 255; yi &= 255; zi &= 255; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
    var A = pm[xi], B = pm[xi + 1], a = pm[A + yi] + zi, b = pm[B + yi] + zi, c = pm[A + yi + 1] + zi, d = pm[B + yi + 1] + zi;
    var p0 = pm[a], p2 = pm[c], q0 = pm[a + 1], q2 = pm[c + 1], e = p0 + (pm[b] - p0) * u, f = p2 + (pm[d] - p2) * u, g = q0 + (pm[b + 1] - q0) * u, h = q2 + (pm[d + 1] - q2) * u, m = e + (f - e) * v;
    return (m + (g + (h - g) * v - m) * w) * 0.00392156862745098;
  }
  function fbm(x, y, z, o) { var s = 0, a = 0.5, t = 0; if (o > cutO) o = cutO; while (o-- > 0) { s += a * noise3(x, y, z); t += a; a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 5.3; z = z * 2.03 + 9.7; } return s / t; }
  L.noise3 = noise3; L.fbm = fbm;
  function rnd(a, b, k) { var q = Math.sin(a * 127.1 + b * 311.7 + k * 74.7) * 43758.5453; return q - floor(q); }
  function ramp(p, t, o) { var i = 1, a, b, q; while (i < p.length - 1 && p[i][0] < t) i++; a = p[i - 1]; b = p[i]; q = L.clamp((t - a[0]) / (b[0] - a[0]), 0, 1); o.r = a[1] + (b[1] - a[1]) * q; o.g = a[2] + (b[2] - a[2]) * q; o.b = a[3] + (b[3] - a[3]) * q; }
  function mix(o, r, g, b, q) { o.r += (r - o.r) * q; o.g += (g - o.g) * q; o.b += (b - o.b) * q; }
  function holes(seed, n, r0, r1) { /* kratery na widocznej polkuli */
    var r = L.rng(seed), a = [], x, y, z, l, s; while (a.length < n) { x = r() * 2 - 1; y = r() * 2 - 1; z = r() * 2 - 1; l = sqrt(x * x + y * y + z * z); if (l > 1 || l < 0.1 || z * 0.92 - y * 0.38 < -0.1 * l) continue; s = r0 + (r1 - r0) * Math.pow(r(), 4); a.push([x / l, y / l, z / l, s, 1 - s * s / 2]); } return a;
  }
  /* zwraca zmiane wysokosci; o.q = glebokosc wnetrza krateru 0..1 */
  function crater(a, x, y, z, o) {
    var i, c, d, k, h = 0; o.q = 0;
    for (i = 0; i < a.length; i++) { c = a[i]; k = x * c[0] + y * c[1] + z * c[2]; if (k < c[4]) continue; d = sqrt(Math.max(0, 2 - 2 * k)) / c[3]; if (d >= 1) continue;
      if (d < 0.72) { h += (d * d * 1.93 - 0.72) * c[3] * 1.5; o.q = Math.max(o.q, 1 - d / 0.72); if (c[3] > 0.07 && d < 0.14) h += (0.14 - d) * c[3] * 5; } else h += L.smooth(1, 0.72, d) * 0.28 * c[3] * 1.5; }
    return h;
  }
  function ridge(x, y, z, n) { return 1 - abs(fbm(x, y, z, n) * 2 - 1); }
  var HO = {}, HP = { oruna: [411, 74, 0.014, 0.15], sellen: [97, 86, 0.012, 0.12], karbon: [733, 46, 0.014, 0.13], baza: [58, 60, 0.014, 0.12] };
  function hole(k) { return HO[k] || (HP[k] ? HO[k] = holes.apply(null, HP[k]) : null); }
  var SURF = {
    /* pustynia: wydmy, kaniony, kratery, pyl w atmosferze */
    oruna: function (x, y, z, o) {
      var w = fbm(x * 1.5 + 3, y * 1.9, z * 1.5, 3), h = fbm(x * 2.3 + w * 1.7 + 41, y * 3.6 + w, z * 2.3, 6), c = ridge(x * 1.9 + w, y * 2.6 + 9, z * 1.9 + w * 1.4, 4), k = L.smooth(0.93, 0.985, c), dn = noise3(x * 70 + w * 22, y * 19, z * 70);
      var cr = crater(HO.oruna || hole('oruna'), x, y, z, o);
      o.h = h * 0.9 + dn * 0.022 * (1 - k) - k * 0.1 + cr; ramp([[0.28, 58, 26, 22], [0.42, 122, 56, 34], [0.53, 178, 94, 52], [0.64, 214, 146, 88], [0.78, 240, 204, 154]], h + (dn - 0.5) * 0.08 + cr * 0.4, o);
      mix(o, 48, 20, 20, k * 0.62); mix(o, 62, 28, 24, o.q * 0.3);
      var cap = L.smooth(0.8, 0.9, abs(y) + (noise3(x * 9, y * 9, z * 9) - 0.5) * 0.16); mix(o, 242, 232, 222, cap * 0.9); o.c = L.smooth(0.58, 0.82, fbm(x * 1.7 + w * 2, y * 8 + 3, z * 1.7, 4)) * 0.34; o.cr = 236; o.cg = 190; o.cb = 140;
    },
    /* lodowy glob: pekniecia, grzbiety, jasne kratery */
    sellen: function (x, y, z, o) {
      var w = fbm(x * 1.8, y * 1.8 + 7, z * 1.8, 3), h = fbm(x * 3 + w + 13, y * 3, z * 3 + w, 6), a = ridge(x * 1.6 + w * 0.8, y * 1.6, z * 1.6 + 4, 3), b = ridge(x * 4.2 + 2, y * 4.2 + w, z * 4.2, 3);
      var k = L.smooth(0.965, 0.995, a), k2 = L.smooth(0.965, 0.995, b) * 0.6, cr = crater(HO.sellen || hole('sellen'), x, y, z, o);
      o.h = h * 0.75 + L.smooth(0.9, 0.965, a) * 0.045 - k * 0.07 - k2 * 0.04 + cr + noise3(x * 44, y * 44, z * 44) * 0.022; ramp([[0.3, 62, 88, 124], [0.45, 122, 152, 184], [0.55, 184, 206, 224], [0.7, 238, 246, 252]], h + cr * 0.5, o);
      mix(o, 30, 92, 138, k * 0.85); mix(o, 58, 116, 158, k2); mix(o, 244, 250, 255, o.q * 0.34); o.s = 0.25; o.c = 0;
    },
    /* ocean i kontynenty: szelf, plaze, lasy, snieg, chmury z cieniem */
    talweg: function (x, y, z, o) {
      var w = fbm(x * 1.3 + 5, y * 1.3, z * 1.3 + 2, 3), h = fbm(x * 1.75 + w * 1.5 + 21, y * 1.75 + w * 0.8, z * 1.75, 7), e = h - 0.515, lat = abs(y) + (noise3(x * 7, y * 7, z * 7) - 0.5) * 0.14;
      if (e < 0) { ramp([[-0.2, 4, 26, 48], [-0.07, 6, 54, 78], [-0.02, 16, 108, 118], [0, 74, 178, 166]], e, o); o.h = 0.5 + noise3(x * 90, y * 90, z * 90) * 0.006; o.s = 1; }
      else { var v = noise3(x * 26, y * 26 + 8, z * 26), m = ridge(x * 5 + w, y * 5, z * 5, 4) * L.smooth(0.03, 0.14, e); o.h = 0.5 + e * 0.9 + m * 0.11 + v * 0.02; ramp([[0, 208, 192, 140], [0.014, 116, 138, 82], [0.06, 48, 92, 62], [0.12, 98, 96, 68], [0.17, 148, 132, 112], [0.22, 238, 244, 248]], e + (v - 0.5) * 0.034 + m * 0.055 - 0.02, o); o.s = 0; }
      var ice = L.smooth(0.84, 0.9, lat); mix(o, 236, 246, 250, ice); if (ice > 0.5) o.s = 0.2;
      var cw = fbm(x * 2.1 + 31, y * 2.8, z * 2.1, 3), cl = fbm(x * 2.4 + cw * 2.6, y * 4 + cw * 1.3 + 17, z * 2.4 + cw, 6); o.c = L.smooth(0.52, 0.72, cl) * 0.92; o.cr = 240; o.cg = 248; o.cb = 250;
    },
    /* wulkaniczna skorupa: siec lawy o roznej szerokosci, kaldery */
    karbon: function (x, y, z, o) {
      var w = fbm(x * 1.7 + 11, y * 1.7, z * 1.7, 3), h = fbm(x * 3.1 + w, y * 3.1 + 6, z * 3.1, 6), a = ridge(x * 1.9 + w * 1.2, y * 1.9, z * 1.9 + 8, 4), b = ridge(x * 4.8, y * 4.8 + w * 2, z * 4.8 + 3, 3), act = L.smooth(0.4, 0.62, fbm(x * 1.4 + 50, y * 1.4, z * 1.4, 3));
      var cr = crater(HO.karbon || hole('karbon'), x, y, z, o), la = L.smooth(0.962 - act * 0.03, 0.995, a), lb = L.smooth(0.965, 0.997, b) * act;
      o.h = h * 0.95 + cr - la * 0.09 - lb * 0.05 + noise3(x * 52, y * 52, z * 52) * 0.03; ramp([[0.3, 24, 17, 20], [0.5, 62, 44, 44], [0.62, 92, 66, 60], [0.75, 128, 98, 86]], h + cr * 0.3, o);
      o.e = Math.max(la, lb * 0.85); if (o.q > 0.55 && act > 0.35) o.e = Math.max(o.e, (o.q - 0.55) * 2.2 * act); o.e2 = Math.max(L.smooth(0.86, 0.97, a) * 0.3, L.smooth(0.9, 0.97, b) * 0.16 * act); o.c = 0;
    },
    /* planeta przerabiana na baze: skala z kraterami, a na niej zagniezdzone plyty i rozgrzane kanaly */
    baza: function (x, y, z, o) {
      var w = fbm(x * 1.6 + 23, y * 1.6, z * 1.6, 4), h = fbm(x * 3.6 + w, y * 3.6, z * 3.6 + 12, 5), pl = L.smooth(0.44, 0.47, w + (h - 0.5) * 0.12), cr = crater(HO.baza || hole('baza'), x, y, z, o);
      ramp([[0.3, 34, 36, 44], [0.5, 66, 68, 78], [0.7, 112, 110, 114]], h + cr * 0.4, o); o.h = h * 0.9 + cr + noise3(x * 48, y * 48, z * 48) * 0.03; o.c = 0;
      if (pl <= 0) return;
      var la = Math.asin(L.clamp(y, -1, 1)), ring = Math.max(1, Math.round(Math.cos(Math.round(la * 4.5) / 4.5) * 26)), u = (Math.atan2(x, z) / L.TAU + 0.5) * ring, v = la * 4.5 + 20.5, cu = floor(u), cv = floor(v), fu = u - cu, fv = v - cv, r = rnd(cu, cv, 1), aspect = Math.cos(la) * L.TAU / ring * 4.5;
      var d1 = Math.min(Math.min(fu, 1 - fu) * aspect, Math.min(fv, 1 - fv)), d2 = 1, tone = r, i, nu, nv; nu = fu; nv = fv; var gu = cu, gv = cv, k = 1;
      for (i = 0; i < 3; i++) { /* podzialy plyty */
        var q = rnd(gu + i * 17, gv + i * 31, 2 + i); if (q < 0.22 && i) break; k *= 0.5; var hu = nu < 0.5 ? 0 : 1, hv = nv < 0.5 ? 0 : 1; if (q < 0.6) hv = 0; gu = gu * 2 + hu; gv = gv * 2 + hv;
        nu = nu * 2 - hu; if (q >= 0.6) nv = nv * 2 - hv; d2 = Math.min(d2, Math.min(nu, 1 - nu) * k * aspect, Math.min(nv, 1 - nv) * k); tone = tone * 0.5 + rnd(gu, gv, 7 + i) * 0.5;
      }
      var gr = L.smooth(0.05, 0.03, d1), g2 = L.smooth(0.02, 0.009, d2), t = 62 + tone * 74; mix(o, t * 0.92, t * 0.99, t * 1.14, pl); mix(o, 20, 24, 32, Math.max(gr, g2 * 0.7) * pl);
      o.h += (0.5 + tone * 0.06 - gr * 0.05 - g2 * 0.02 - o.h) * pl; o.s = 0.22 * pl;
      var hotU = rnd(cu + (fu > 0.5 ? 1 : 0), cv, 21) > 0.56 && Math.min(fu, 1 - fu) * aspect < Math.min(fv, 1 - fv), hotV = rnd(cu, cv + (fv > 0.5 ? 1 : 0), 33) > 0.56 && !hotU && Math.min(fv, 1 - fv) <= Math.min(fu, 1 - fu) * aspect;
      if (hotU || hotV) { o.e = L.smooth(0.026, 0.008, d1) * pl; o.e2 = L.smooth(0.16, 0, d1) * 0.26 * pl; }
      var su = u * 14 * Math.max(0.5, aspect), sv = v * 14, a = floor(su), b = floor(sv), du = su - a - 0.5, dv = sv - b - 0.5; if (rnd(a, b, 5) > 0.9 && rnd(cu, cv, 9) > 0.35 && d1 > 0.06) o.e = Math.max(o.e, L.smooth(0.34, 0.12, sqrt(du * du + dv * dv)) * 0.85 * pl); /* swiatla miast maszyn */
    }
  };
  var GLOW = { karbon: [255, 96, 22], baza: [255, 112, 62] };
  var lx = -0.816, ly = 0.573, lz = 0.066, hl = sqrt(lx * lx + ly * ly + (lz + 1) * (lz + 1)), hx = lx / hl, hy = ly / hl, hz = (lz + 1) / hl;
  function job(type, n) { var m = n * n; return { n: n, type: type, h: new Float32Array(m), al: new Uint8Array(m * 3), e: new Uint8Array(m * 2), s: new Uint8Array(m), cl: new Uint8Array(m) }; }
  function rowA(J, j) { /* wysokosc, kolor, zar, chmury */
    var n = J.n, R = n / 2 - 1, i, k = j * n, f = SURF[J.type], o = { c: 0, cr: 255, cg: 255, cb: 255 }, dy = -(j + 0.5 - n / 2) / R;
    for (i = 0; i < n; i++, k++) {
      var dx = (i + 0.5 - n / 2) / R, r2 = dx * dx + dy * dy; if (r2 >= 1) continue; var dz = sqrt(1 - r2), y = (dy * 0.92 - dz * 0.38) * 1.0046, z = (dy * 0.38 + dz * 0.92) * 1.0046;
      cutO = !GLOW[J.type] && dx * lx + dy * ly + dz * lz < -0.24 ? 3 : 9; /* noca widac tylko zarys */
      o.e = o.e2 = o.s = o.c = 0; f(dx, y, z, o); J.h[k] = o.h; J.al[k * 3] = o.r; J.al[k * 3 + 1] = o.g; J.al[k * 3 + 2] = o.b; J.e[k * 2] = Math.min(1, o.e) * 255; J.e[k * 2 + 1] = Math.min(1, o.e2) * 255; J.s[k] = o.s * 255; J.cl[k] = o.c * 255; J.cc = [o.cr, o.cg, o.cb];
    }
  }
  function rowB(J, j, d, base) { /* swiatlo, rzezba, blask oceanu, atmosfera */
    var n = J.n, R = n / 2 - 1, i, k = j * n, p = PAL[J.type], g = GLOW[J.type] || [0, 0, 0], dy = -(j + 0.5 - n / 2) / R, B = n * 0.0105, H = J.h, C = J.cl, air = J.type === 'baza' ? 0.45 : 1;
    for (i = 0; i < n; i++, k++) {
      var dx = (i + 0.5 - n / 2) / R, r2 = dx * dx + dy * dy, o = base + i * 4; if (r2 >= 1) { d[o + 3] = 0; continue; } var dz = sqrt(1 - r2);
      var edge = L.smooth(0.02, 0.2, dz), gx = (H[k + 1] - H[k - 1]) * B * edge, gy = (H[k + n] - H[k - n]) * B * edge; if (gx !== gx) gx = 0; if (gy !== gy) gy = 0; gx = L.clamp(gx, -0.9, 0.9); gy = L.clamp(gy, -0.9, 0.9);
      var nx = dx - gx, ny = dy + gy, l = sqrt(nx * nx + ny * ny + dz * dz), nb = dx * lx + dy * ly + dz * lz, nl = (nx * lx + ny * ly + dz * lz) / l, day = L.smooth(-0.1, 0.62, nl) * L.smooth(-0.16, 0.1, nb), lit = 0.075 + day * 1.08, c = C[k] / 255;
      var sh = c < 0.9 && i > 6 && j > 6 ? 1 - C[k - 5 - n * 4] / 255 * 0.42 * (1 - c) : 1; /* cien chmur */
      var r = J.al[k * 3] * lit * sh, gr = J.al[k * 3 + 1] * lit * sh, b = J.al[k * 3 + 2] * lit * sh, s = J.s[k] / 255;
      if (s) { var q = (nx * hx + ny * hy + dz * hz) / l; if (q > 0.7) { q = Math.pow(q, 46) * 0.85 + Math.pow(q, 9) * 0.16; q *= s * L.smooth(-0.05, 0.3, nb) * 255 * (1 - c); r += q * 0.92; gr += q; b += q; } }
      if (c) { var cd = 0.06 + L.smooth(-0.12, 0.6, nb + (nl - nb) * 0.25) * 1.02; r += (J.cc[0] * cd - r) * c; gr += (J.cc[1] * cd - gr) * c; b += (J.cc[2] * cd - b) * c; }
      var e = J.e[k * 2] / 255, e2 = J.e[k * 2 + 1] / 255; if (e || e2) { r += g[0] * (e * 0.95 + e2); gr += g[1] * (e * 0.95 + e2 * 0.8) + 120 * e * e; b += g[2] * (e + e2 * 0.6) + 50 * e * e; }
      var rim = Math.pow(1 - dz, 2.6) * air, ar = rim * (0.13 + L.smooth(-0.15, 0.55, nb) * 0.95), haze = (1 - dz) * 0.16 * L.smooth(-0.1, 0.5, nb) * air;
      d[o] = Math.min(255, r + p.atm[0] * (ar + haze)); d[o + 1] = Math.min(255, gr + p.atm[1] * (ar + haze)); d[o + 2] = Math.min(255, b + p.atm[2] * (ar + haze) + 4); d[o + 3] = Math.min(255, (1 - sqrt(r2)) * R * 255);
    }
  }
  /* ---------- teren widziany z niskiej orbity ----------
     kwadratowy wycinek tej samej planety z gory: os x w prawo, os z w gore obrazka. Dochodza drobne oktawy, bo patrzymy z bliska. */
  var GA = 0.62, SX = -0.66, SY = 0.42, SZ = 0.62;
  function gndA(J, j) {
    var n = J.n, i, k = j * n, f = SURF[J.type], o = {}, y = (1 - (j + 0.5) / n * 2) * GA, d, e, w;
    for (i = 0; i < n; i++, k++) {
      var x = ((i + 0.5) / n * 2 - 1) * GA, z = sqrt(1 - x * x - y * y); cutO = 9; o.e = o.e2 = o.s = o.c = 0; f(x, y, z, o);
      d = fbm(x * 46 + 3, y * 46, z * 46 + 8, 3); w = noise3(x * 330, y * 330, z * 330) - 0.5; e = o.s > 0.5 ? 0.12 : 1; o.h += ((d - 0.5) * 0.09 + w * 0.016) * e; d = 1 + ((d - 0.5) * 0.95 + w * 0.34) * e;
      J.h[k] = o.h; J.al[k * 3] = Math.min(255, o.r * d); J.al[k * 3 + 1] = Math.min(255, o.g * d); J.al[k * 3 + 2] = Math.min(255, o.b * d); J.e[k * 2] = Math.min(1, o.e) * 255; J.e[k * 2 + 1] = Math.min(1, o.e2) * 255; J.s[k] = o.s * 255; J.cl[k] = o.c * 255; J.cc = [o.cr, o.cg, o.cb];
    }
  }
  function gndB(J, j, d, base) {
    var n = J.n, i, k = j * n, g = GLOW[J.type] || [0, 0, 0], H = J.h, C = J.cl, B = n * 0.021, up = j > 0 ? n : 0, dn = j < n - 1 ? n : 0;
    for (i = 0; i < n; i++, k++) {
      var gx = (H[k + (i < n - 1 ? 1 : 0)] - H[k - (i > 0 ? 1 : 0)]) * B, gy = (H[k - up] - H[k + dn]) * B, l = sqrt(1 + gx * gx + gy * gy), nl = (SY - gx * SX - gy * SZ) / l, lit = L.clamp(nl / SY, 0.1, 2.1);
      var day = 0.5 + 0.2 * ((j / n - 0.5) * -1 + (i / n - 0.5) * -0.8), c = C[k] / 255, sh = i > 8 && j < n - 6 ? 1 - C[k + 7 - (j > 7 ? 7 * n : 0)] / 255 * 0.4 * (1 - c) : 1;
      var q = day * (0.3 + 0.7 * lit) * sh, r = J.al[k * 3] * q, gr = J.al[k * 3 + 1] * q, b = J.al[k * 3 + 2] * q * 1.06, o = base + i * 4;
      if (c) { var cd = day * 1.25; r += (J.cc[0] * cd - r) * c; gr += (J.cc[1] * cd - gr) * c; b += (J.cc[2] * cd - b) * c; }
      var e = J.e[k * 2] / 255, e2 = J.e[k * 2 + 1] / 255; if (e || e2) { r += g[0] * (e * 0.95 + e2); gr += g[1] * (e * 0.95 + e2 * 0.8) + 120 * e * e; b += g[2] * (e + e2 * 0.6) + 50 * e * e; }
      d[o] = Math.min(255, r); d[o + 1] = Math.min(255, gr); d[o + 2] = Math.min(255, b + 3); d[o + 3] = 255;
    }
  }
  /* ---------- niebo: pasy mglawic ----------
     obraz calej sfery (kolumna = azymut, wiersz = wysokosc). Szum liczony na kuli, wiec nie ma szwu. Jasnosc celowo ograniczona: na tym tle trzeba widziec wroga. */
  function skyA(J, j) {
    var n = J.n, i, k = j * n * 3, P = SKY[J.type], N = P.n, e = (0.5 - (j + 0.5) / n) * Math.PI, ce = Math.cos(e), y = Math.sin(e), O = P.o, W2 = P.w * P.w, q; cutO = 9;
    for (i = 0; i < n; i++, k += 3) {
      var a = (i + 0.5) / n * L.TAU, x = Math.sin(a) * ce, z = Math.cos(a) * ce, s0 = x * N[0] + y * N[1] + z * N[2] - P.h, w1 = fbm(x * 1.5 + O, y * 1.5, z * 1.5, 4) - 0.5, w2 = fbm(x * 1.9, y * 1.9 + O, z * 1.9 + 7, 3) - 0.5, s = s0 + w1 * 0.62;
      var u = 3.4 * s, px = x * 1.5 + N[0] * u + w2 * 1.3 + O, py = y * 1.5 + N[1] * u + w1, pz = z * 1.5 + N[2] * u - w2, f = fbm(px * 1.3, py * 1.3, pz * 1.3, 6), r = ridge(px * 1.7 + 9, py * 1.7, pz * 1.7, 5), ln = ridge(px * 0.9 + 31, py * 0.9 + 4, pz * 0.9, 5);
      var d = Math.exp(-s * s / W2), den = d * (0.16 + 1.25 * L.smooth(0.34, 0.74, f)), lane = L.smooth(0.8, 0.97, ln) * Math.exp(-(s - 0.05) * (s - 0.05) / (W2 * 0.5)); den *= 1 - 0.82 * lane; /* ciemne pasma pylu */
      var s2 = x * N[2] - y * 0.55 + z * N[0] + w2 * 0.8, d2 = Math.exp(-s2 * s2 / 0.06) * 0.6 * L.smooth(0.4, 0.75, f), t = L.clamp(0.5 + s / (2.1 * P.w) + (f - 0.5) * 1.1, 0, 1), A = t < 0.5 ? P.a : P.b, B = t < 0.5 ? P.b : P.c, m = t < 0.5 ? t * 2 : t * 2 - 1, fi = Math.pow(r, 7) * d * 0.5 * (1 - lane), hot = Math.pow(L.clamp(den, 0, 1.3), 3) * 0.3;
      for (q = 0; q < 3; q++) { var v = P.g[q] * (0.6 + f * 1.3) + (A[q] + (B[q] - A[q]) * m) * (den * 0.58 + fi * 0.55) + P.c[q] * d2 * 0.6 + P.b[q] * hot; J.al[k + q] = 255 * P.m * (1 - Math.exp(-v / 255 / P.m)); }
    }
  }
  function skyB(J, j, d, base) { for (var i = 0, n = J.n, k = j * n * 3, o = base; i < n; i++, k += 3, o += 4) { d[o] = J.al[k]; d[o + 1] = J.al[k + 1]; d[o + 2] = J.al[k + 2]; d[o + 3] = 255; } }
  return { job: job, rowA: rowA, rowB: rowB, gndA: gndA, gndB: gndB, skyA: skyA, skyB: skyB, hole: hole, point: function (t, x, y, z, o) { cutO = 9; o.e = o.e2 = o.s = o.c = o.q = 0; SURF[t](x, y, z, o); } };
  }

  /* palety nieba: a, c = barwy po obu stronach pasa, b = jego srodek, g = glebia, n = prostopadla do pasa, h = o ile pas lezy ponad horyzontem (wtedy widac go z kazdego kursu), w = szerokosc, m = gorna granica jasnosci */
  L.SKY = {
    pustka: { a: [56, 84, 232], b: [255, 184, 122], c: [206, 62, 150], g: [9, 13, 34], n: [0.3, 0.88, -0.37], h: 0.3, w: 0.3, m: 0.5, o: 3 },
    oruna: { a: [24, 138, 168], b: [255, 168, 92], c: [176, 44, 84], g: [11, 14, 32], n: [-0.4, 0.86, -0.32], h: 0.34, w: 0.28, m: 0.46, o: 11 },
    sellen: { a: [122, 70, 226], b: [170, 222, 255], c: [34, 104, 224], g: [8, 14, 38], n: [0.42, 0.87, -0.26], h: 0.36, w: 0.3, m: 0.44, o: 23 },
    talweg: { a: [224, 66, 168], b: [255, 196, 160], c: [26, 158, 170], g: [10, 12, 36], n: [-0.24, 0.87, -0.43], h: 0.34, w: 0.28, m: 0.46, o: 37 },
    karbon: { a: [116, 44, 190], b: [255, 124, 70], c: [38, 122, 150], g: [16, 10, 26], n: [0.34, 0.86, -0.38], h: 0.36, w: 0.27, m: 0.44, o: 53 },
    baza: { a: [204, 44, 70], b: [255, 138, 84], c: [96, 50, 196], g: [16, 9, 24], n: [-0.3, 0.9, -0.32], h: 0.34, w: 0.3, m: 0.44, o: 71 }
  };
  /* tablica permutacji szumu, wlasna i stala: planety wygladaja zawsze tak samo */
  var PERM = (function () { var a = [], r = L.rng(90210), i, j, t; for (i = 0; i < 256; i++) a.push(i); for (i = 255; i > 0; i--) { j = Math.floor(r() * (i + 1)); t = a[i]; a[i] = a[j]; a[j] = t; } return a; })();
  var jobs = {}, K = null, last = -1, wk = null, noWk = false, busy = false;
  /* watek dostaje po jednej planecie; pierwsza idzie ta, na ktora gracz wlasnie patrzy */
  function next() { var k, J, b = null; if (!wk || busy) return; for (k in jobs) { J = jobs[k]; if (J.w && !J.done && !J.sent && (!b || J.want > b.want)) b = J; } if (b) { b.sent = busy = true; wk.postMessage({ t: b.t, n: b.n }); } }
  function worker() {
    if (wk || noWk) return wk;
    try {
      if (!window.Worker || !window.Blob || !window.URL || !URL.createObjectURL) throw 0;
      var src = 'var K=(' + kit.toString() + ')(' + JSON.stringify(L.PAL) + ',' + JSON.stringify(PERM) + ',' + JSON.stringify(L.SKY) + ');onmessage=function(m){var t=m.data.t,n=m.data.n,p=t.charAt(1)===":"?t.charAt(0):"",J=K.job(p?t.slice(2):t,n),A=p==="g"?K.gndA:p==="s"?K.skyA:K.rowA,B=p==="g"?K.gndB:p==="s"?K.skyB:K.rowB,d=new Uint8ClampedArray(n*n*4),j;for(j=0;j<=n;j++){if(j<n)A(J,j);if(j>0)B(J,j-1,d,(j-1)*n*4);}postMessage({t:t,n:n,b:d.buffer},[d.buffer]);};';
      wk = new Worker(URL.createObjectURL(new Blob([src], { type: 'application/javascript' })));
      wk.onmessage = function (m) { var q = m.data, J = jobs[q.t], im; busy = false; next(); if (!J || J.n !== q.n || J.done) return; if (J.p === 'g' && glw()) { J.px = new Uint8Array(q.b); J.done = true; return; } /* teren idzie prosto na karte, bez plotna */ if (J.cv.width !== J.n) J.cv = mk(J.n, J.n); var x = J.cv.getContext('2d'); im = x.createImageData(q.n, q.n); im.data.set(new Uint8ClampedArray(q.b)); x.putImageData(im, 0, 0); J.done = true; };
      wk.onerror = function () { noWk = true; wk = null; busy = false; for (var k in jobs) if (!jobs[k].done) jobs[k].w = false; };
    } catch (e) { noWk = true; wk = null; }
    return wk;
  }
  /* czy w tym miejscu niskiej orbity da sie mieszkac: bez morza, lawy i gestych chmur. x, z jak w orbit.js */
  var LD = {}; function land(t, x, z) { K = K || kit(L.PAL, PERM, L.SKY); x *= 0.62 / 6400; z *= 0.62 / 6400; K.point(t, x, z, Math.sqrt(1 - x * x - z * z), LD); return LD.s < 0.5 && LD.c < 0.5 && LD.e < 0.2 && LD.e2 < 0.2; }
  L.planetKit = { land: land, perm: PERM, holes: function (k) { K = K || kit(L.PAL, PERM, L.SKY); return K.hole(k); } }; /* dla glgen.js */
  /* Gdy walke narysuje WebGL, teren i niebo liczy karta graficzna (glgen.js), i to juz na ekranach, ktore rysuje Canvas: dlatego rozmiar bierze sie z poziomu WebGL, a nie z biezacego */
  var glw = L.glOn;
  function card(p, ty) { var E = L.engine, g = glw() && E.gen && E.G && E.G.gen; return g && p && g.can(p, ty) ? g : null; }
  function size(p) { var q = L.q; if (p && glw()) q = L.glLevel(); return p === 'g' ? q.gp : p ? q.sky : L.q.hp; }
  function off(J) { if (J.cv) J.cv.width = J.cv.height = 1; if (J.tx || J.tl) L.engine.G.drop(J); if (J.g) J.g.drop(J); delete jobs[J.t]; }
  /* niebo do walki: z karty albo obraz na plotnie */
  L.skyKey = function (kind) { return (card('S', kind) && L.glLevel().sky ? 'S:' : 's:') + kind; };
  /* zleca planete; w watku liczy sie sama, bez watkow po kawalku przy kolejnych wywolaniach. Klucz 'g:nazwa' oznacza teren z niskiej orbity. */
  L.planetWarm = function (key, sun) { /* sun: slonce w miejscu walki, dla rzezby terenu */
    var pf = key.charAt(1) === ':' ? key.charAt(0) : '', g = pf === 'g', sk = pf === 's' || pf === 'S', ty = pf ? key.slice(2) : key, n = size(pf), J = jobs[key], k, o, cnt, c = pf === 's' ? null : card(pf, ty); if (!n || !(sk ? L.SKY : L.PAL)[ty]) return null;
    if (pf === 'S' && !c) return null; if (J && J.g && J.g !== c) { off(J); J = null; }
    if (!J || J.n !== n) {
      if (J) off(J);
      if (pf) { cnt = 0; o = null; for (k in jobs) if (jobs[k].p === pf && jobs[k].done && k !== key) { cnt++; if (!o || jobs[k].want < o.want) o = jobs[k]; } if (cnt > (glw() ? 1 : 2)) off(o); } /* teren i niebo zajmuja duzo pamieci: trzymamy najwyzej po trzy */
      if (c) { J = jobs[key] = { t: key, ty: ty, p: pf, g: c, want: 0, n: n, a: 0, done: false, sun: sun || L.orbit.sun }; c.add(J); return J; }
      J = jobs[key] = { t: key, ty: ty, p: pf, want: 0, sent: false, n: n, cv: g && glw() && worker() ? mk(1, 1) : mk(n, n), a: 0, j: 0, w: false, done: false }; if (worker()) { J.w = true; next(); }
    } else if (J.g && g && sun) J.g.sun(J, sun); /* to samo miejsce z innym sloncem: cienie od nowa */
    return J;
  };
  /* zwraca gotowa planete {c: plotno, a: krycie przy wejsciu} albo null, dopoki sie liczy; ms = ile czasu wolno zuzyc w tej klatce */
  L.planetHQ = function (type, ms) {
    var J = L.planetWarm(type), now = L.now(), t0 = now, cnt = 0, n, x, im; if (!J) return null; J.want = now;
    if (J.g && !L.G) return null; /* ten obraz lezy tylko na karcie */
    if (J.done) { if (J.p === 'g' && L.G && !L.G.load(J)) return null; if (J.a < 1) J.a = J.g && L.loading() ? 1 : Math.min(1, J.a + 0.035); J.c = J.cv; return J; }
    if (J.g || J.w || last === now) return null; last = now; n = J.n; if (J.cv.width !== n) J.cv = mk(n, n); K = K || kit(L.PAL, PERM, L.SKY); J.k = J.k || K.job(J.ty, n); x = J.cv.getContext('2d');
    while (J.j <= n && cnt < 40) { /* rowB potrzebuje sasiednich wierszy, wiec idzie krok za rowA */
      if (J.j < n) K[J.p === 'g' ? 'gndA' : J.p === 's' ? 'skyA' : 'rowA'](J.k, J.j); if (J.j > 0) { im = x.createImageData(n, 1); K[J.p === 'g' ? 'gndB' : J.p === 's' ? 'skyB' : 'rowB'](J.k, J.j - 1, im.data, 0); x.putImageData(im, 0, J.j - 1); }
      J.j++; cnt++; if (L.now() - t0 > ms) break;
    }
    if (J.j > n) { J.done = true; J.k = null; }
    return null;
  };
  L.planetDrop = function (pre) { for (var k in jobs) if (k.slice(0, pre.length) === pre) off(jobs[k]); }; /* zwalnia pamiec */
  L.planetForget = function (key) { if (jobs[key]) off(jobs[key]); }; /* karta nie dala rady: nastepne zlecenie dostanie watek */
  L.planetPart = function (key) { var J = jobs[key]; return !J || !J.g || J.done ? 1 : 0.95 * Math.min(1, (J.k || 0) / (J.p === 'S' ? 16 : 128)); }; /* ile gotowe; tego, co liczy watek, nie ma sensu oczekiwac */
  L.planetBusy = function () { return busy; }; /* watek wlasnie liczy i zabiera procesor */
  L.planetReady = function (type) { return !!(jobs[type] && jobs[type].done); };
})(window.L);

/* Niebo i slonce. Miejsce slonca zalezy od planety i misji na kazdym urzadzeniu;
   pasy mglawic, poswiata i oslepienie tylko tam, gdzie poziom jakosci ma pole sky (najmocniejsze). */
(function (L) {
  'use strict';
  var V = L.view, cam = L.cam, Y = L.sky = {}, NA = 48, NE = 24, DX = null, PX = [], PY = [], PZ = [], BU = null, ST = {}, sp = {}, last = 0;
  function frac(v) { return v - Math.floor(v); }
  Y.of = function (n) { return !n || n.t === 'dock' || n.t === 'void' ? 'pustka' : n.t === 'base' ? 'baza' : n.k; };
  /* kierunek do slonca: staly dla planety w danej misji, a kolejne miejsca sa od siebie daleko */
  Y.sunOf = function (n) {
    var i = n ? n.t === 'void' ? n.sid % 50 : n.id : 0, m = L.S ? L.S.night : 1, a = (frac(0.19 + i * 0.618 + m * 0.377) * 2 - 1) * 1.7, e = frac(0.43 + i * 0.381 + m * 0.271), w = n && n.t === 'world';
    if (Math.abs(a) < 0.16) a = a < 0 ? -0.16 : 0.16; /* nie na samym srodku w chwili przylotu */
    e = w ? 0.13 + 0.45 * e : 0.38 + 0.16 * e; return { x: Math.sin(a) * Math.cos(e), y: Math.sin(e), z: Math.cos(a) * Math.cos(e) };
  };
  /* swiatlo na statkach: z tej samej strony co slonce, ale zawsze troche od gracza, zeby wrog nie byl czarna plama */
  Y.lightOf = function (s) { var x = s.x * 0.85, y = 0.42 + 0.5 * s.y, z = -0.5, l = Math.sqrt(x * x + y * y + z * z); return { x: x / l, y: y / l, z: z / l }; };

  /* ---------- pasy mglawic ---------- */
  function dirs() { var i, j, a, e, k = 0; DX = new Float32Array((NA + 1) * (NE + 1) * 3); for (j = 0; j <= NE; j++) for (i = 0; i <= NA; i++) { e = (0.5 - j / NE) * Math.PI; a = i / NA * L.TAU; DX[k++] = Math.sin(a) * Math.cos(e); DX[k++] = Math.sin(e); DX[k++] = Math.cos(a) * Math.cos(e); } }
  /* gwiazdy ostre jak szpilki, gesciej wzdluz pasa */
  function starsOf(kind) {
    var s = ST[kind], r, p, i, x, y, z, l, d; if (s) return s; r = L.rng(kind.length * 7919 + kind.charCodeAt(0)); p = L.SKY[kind].n; s = ST[kind] = { p: new Float32Array(760 * 3), b: new Float32Array(760), g: [] };
    for (i = 0; i < 760;) { x = r() * 2 - 1; y = r() * 2 - 1; z = r() * 2 - 1; l = Math.sqrt(x * x + y * y + z * z); if (l > 1 || l < 0.1) continue; x /= l; y /= l; z /= l; d = x * p[0] + y * p[1] + z * p[2] - L.SKY[kind].h; if (r() > 0.3 + 0.7 * Math.exp(-d * d / 0.05)) continue; s.p[i * 3] = x; s.p[i * 3 + 1] = y; s.p[i * 3 + 2] = z; s.b[i] = Math.pow(r(), 3.2); if (s.g.length < 16 && s.b[i] > 0.72) s.g.push(i); i++; }
    return s;
  }
  function cross() { /* gwiazda z czterema promieniami */
    var c = sp.cross, x, i, g; if (c) return c; c = sp.cross = L.mk(96, 96); x = c.getContext('2d'); g = x.createRadialGradient(48, 48, 0, 48, 48, 20); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.15, 'rgba(200,225,255,0.75)'); g.addColorStop(1, 'rgba(120,160,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 96, 96);
    for (i = 0; i < 2; i++) { g = x.createLinearGradient(i ? 48 : 0, i ? 0 : 48, i ? 48 : 96, i ? 96 : 48); g.addColorStop(0, 'rgba(160,200,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(160,200,255,0)'); x.fillStyle = g; x.fillRect(i ? 47.2 : 0, i ? 0 : 47.2, i ? 1.6 : 96, i ? 96 : 1.6); } return c;
  }
  /* rysuje niebo; zwraca krycie 0..1 (0 = jeszcze sie liczy). low: nad planeta nie trzeba rysowac tego, co pod horyzontem */
  Y.draw = function (kind, al, low) {
    var J = L.planetHQ(L.G ? L.skyKey(kind) : 's:' + kind, 6), c = L.ctx, q = 0.5, W = Math.ceil(V.W * q), H = Math.ceil(V.H * q), x, i, j, k, n, N = NA + 1, a, b, z, e1x, e1y, e2x, e2y, ox, oy, w, h, h2, s, col, o; if (!J) return 0; al = (al === undefined ? 1 : al) * J.a; s = starsOf(kind);
    if (L.G) L.G.sky(J, al, low, kind, s, Math.max(0.8, V.u * 0.8)); else {
    if (!DX) dirs(); if (!BU || BU.canvas.width !== W || BU.canvas.height !== H) BU = L.mk(W, H).getContext('2d'); x = BU; n = J.c.width; w = n / NA; h = n / NE;
    for (i = k = 0; i < DX.length; i += 3, k++) { z = DX[i] * cam.fx + DX[i + 1] * cam.fy + DX[i + 2] * cam.fz; PZ[k] = z; if (z > 0.1) { PX[k] = (V.cx + (DX[i] * cam.rx + DX[i + 1] * cam.ry + DX[i + 2] * cam.rz) / z * V.f) * q; PY[k] = (V.cy - (DX[i] * cam.ux + DX[i + 1] * cam.uy + DX[i + 2] * cam.uz) / z * V.f) * q; } }
    /* bufora celowo nie czyscimy: w ewentualnej szparze miedzy polami zostaje niebo z poprzedniej klatki, a nie czarna kreska */
    for (j = 0; j < (low ? NE * 0.63 : NE); j++) for (i = 0; i < NA; i++) {
      k = j * N + i; if (PZ[k] < 0.1 || PZ[k + 1] < 0.1 || PZ[k + N] < 0.1 || PZ[k + N + 1] < 0.1) continue;
      e1x = (PX[k + 1] - PX[k] + PX[k + N + 1] - PX[k + N]) / 2; e1y = (PY[k + 1] - PY[k] + PY[k + N + 1] - PY[k + N]) / 2; e2x = (PX[k + N] - PX[k] + PX[k + N + 1] - PX[k + 1]) / 2; e2y = (PY[k + N] - PY[k] + PY[k + N + 1] - PY[k + 1]) / 2;
      ox = (PX[k] + PX[k + 1] + PX[k + N] + PX[k + N + 1]) / 4; oy = (PY[k] + PY[k + 1] + PY[k + N] + PY[k + N + 1]) / 4; a = (Math.abs(e1x) + Math.abs(e2x)) / 2 + 2; b = (Math.abs(e1y) + Math.abs(e2y)) / 2 + 2; if (ox + a < 0 || ox - a > W || oy + b < 0 || oy - b > H) continue;
      ox -= (e1x + e2x) / 2; oy -= (e1y + e2y) / 2; a = Math.round(i * w); b = Math.round(j * h); s = Math.round((i + 1) * w) - a; o = Math.round((j + 1) * h) - b; x.setTransform(e1x / s, e1y / s, e2x / o, e2y / o, ox, oy);
      z = i ? 1 : 0; h2 = j ? 1 : 0; s += z + (a + s < n ? 1 : 0); o += h2 + (b + o < n ? 1 : 0); x.drawImage(J.c, a - z, b - h2, s, o, -z, -h2, s, o); /* piksel zakladki z kazdej strony */
    }
    c.globalAlpha = al; c.drawImage(BU.canvas, 0, 0, W, H, 0, 0, W / q, H / q);
    s = starsOf(kind); b = Math.max(0.8, V.u * 0.8); col = ''; for (i = 0; i < 760; i++) { k = i * 3; if (low && s.p[k + 1] < -0.28) continue; z = s.p[k] * cam.fx + s.p[k + 1] * cam.fy + s.p[k + 2] * cam.fz; if (z < 0.3) continue; ox = V.cx + (s.p[k] * cam.rx + s.p[k + 1] * cam.ry + s.p[k + 2] * cam.rz) / z * V.f; oy = V.cy - (s.p[k] * cam.ux + s.p[k + 1] * cam.uy + s.p[k + 2] * cam.uz) / z * V.f; if (ox < 0 || oy < 0 || ox > V.W || oy > V.H) continue; a = s.b[i]; o = a > 0.5 ? '#fbfdff' : a > 0.16 ? '#b9cbe8' : '#7f93b8'; if (o !== col) c.fillStyle = col = o; a = b * (0.75 + a * 1.15); c.fillRect(ox, oy, a, a); } }
    L.add(); for (i = 0; i < s.g.length; i++) { k = s.g[i] * 3; if (low && s.p[k + 1] < -0.28) continue; o = L.dirCam(s.p[k], s.p[k + 1], s.p[k + 2]); if (o.z < 0.3) continue; a = (7 + 7 * ((i * 37) % 10) / 10) * V.u * (0.9 + 0.1 * Math.sin(L.now() / 700 + i * 2)); if (o.sx < -a || o.sy < -a || o.sx > V.W + a || o.sy > V.H + a) continue; c.globalAlpha = 0.85 * al; c.drawImage(cross(), o.sx - a, o.sy - a, a * 2, a * 2); } L.norm();
    return al;
  };
  Y.drop = function () { BU = null; if (!L.engine || !L.engine.on) L.planetDrop('s:'); };
  /* wszystko, co bedzie potrzebne w walce w tym miejscu. Wolane juz na mapie i w skoku */
  Y.warm = function (n) { if (!n) return; L.planetWarm(L.skyKey(Y.of(n))); if (n.t === 'world') L.planetWarm('g:' + n.k, Y.sunOf(n)); };

  /* ---------- slonce ---------- */
  function rays() { /* nieregularne promienie, jeden obrazek na cala gre */
    var c = sp.rays, x, g, i, r, a, l, w; if (c) return c; c = sp.rays = L.mk(512, 512); x = c.getContext('2d'); r = L.rng(611); x.translate(256, 256); x.globalCompositeOperation = 'lighter';
    for (i = 0; i < 46; i++) { a = r() * L.TAU; l = i < 8 ? 190 + r() * 60 : 70 + r() * 120; w = i < 8 ? 3.2 : 1.2 + r() * 2.6; x.save(); x.rotate(i < 8 ? i * L.TAU / 8 + 0.2 : a); g = x.createLinearGradient(0, 0, l, 0); g.addColorStop(0, 'rgba(255,255,255,' + (i < 8 ? 0.55 : 0.28) + ')'); g.addColorStop(0.35, 'rgba(210,230,255,' + (i < 8 ? 0.2 : 0.09) + ')'); g.addColorStop(1, 'rgba(160,200,255,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(0, -w); x.lineTo(l, 0); x.lineTo(0, w); x.closePath(); x.fill(); x.restore(); } return c;
  }
  function streak() { var c = sp.str, x, g; if (c) return c; c = sp.str = L.mk(512, 32); x = c.getContext('2d'); x.translate(256, 16); x.scale(16, 1); g = x.createRadialGradient(0, 0, 0, 0, 0, 16); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.2, 'rgba(150,205,255,0.4)'); g.addColorStop(1, 'rgba(70,130,255,0)'); x.fillStyle = g; x.fillRect(-16, -16, 32, 32); return c; }
  Y.parts = function (i) { return i ? streak() : rays(); };
  /* stan oslepienia: v = jak bardzo widac slonce, d = sila blasku, e = przyzwyczajenie oka */
  var Q = Y.q = { on: false, x: 0, y: 0, v: 0, d: 0, e: 0, c: 0, col: '#8fc4ff' };
  Y.sun = function (d, size, t, col) {
    var p = L.dirCam(d.x, d.y, d.z), c = L.ctx, r = V.f * size, a; Q.on = false; Q.c = p.z; if (p.z < 0.05) return; Q.x = p.sx; Q.y = p.sy; Q.col = col || '#8fc4ff'; Q.on = p.sx > -r * 3 && p.sx < V.W + r * 3 && p.sy > -r * 3 && p.sy < V.H + r * 3;
    if (p.sx < -r * 18 || p.sx > V.W + r * 18 || p.sy < -r * 18 || p.sy > V.H + r * 18) return; var px = p.sx, py = p.sy; L.add();
    L.glow(px, py, r * 17, Q.col, 0.5, true); L.glow(px, py, r * 7, Q.col, 0.75, true); L.glow(px, py, r * 3.4, '#cfe6ff', 0.85, false);
    a = r * (8.5 + 0.35 * Math.sin(t * 0.9)); c.save(); c.translate(px, py); c.rotate(Math.sin(t * 0.07) * 0.25); c.globalAlpha = 0.8; c.drawImage(rays(), -a, -a, a * 2, a * 2); c.restore();
    L.glow(px, py, r * 1.9, '#ffffff', 1, false); c.globalAlpha = 1; c.fillStyle = '#ffffff'; c.beginPath(); c.arc(px, py, r * 0.52, 0, L.TAU); c.fill(); L.norm();
  };
  /* blask na wierzchu sceny, pod przyrzadami. cov = zasloniete przez statek lub planete 0..1 */
  var GH = [[0.42, 0.06, '#6fb4ff', 0.2], [0.68, 0.025, '#ffc98a', 0.34], [1.28, 0.045, '#9a7bff', 0.2], [1.62, 0.09, '#4fd2ff', 0.13], [1.9, 0.03, '#ff9ab0', 0.26], [2.25, 0.15, '#7fb6ff', 0.09]];
  Y.flare = function (cov) {
    var c = L.ctx, now = L.now(), dt = L.clamp((now - last) / 1000, 0, 0.1), want = Q.on ? 1 - L.clamp(cov || 0, 0, 1) : 0, look = L.smooth(0.72, 0.995, Q.c), a, i, g, R = Math.max(V.W, V.H); last = now;
    Q.v = L.damp(Q.v, want, 14, dt); want = Q.v * look; Q.e = L.damp(Q.e, want, want > Q.e ? 0.9 : 0.5, dt); Q.d = L.damp(Q.d, want * (1 - 0.62 * Q.e), 9, dt); if (Q.v < 0.01 && Q.d < 0.01) return;
    L.add(); a = Q.v * (0.3 + 0.7 * look); c.globalAlpha = 0.5 * a; i = R * 0.62; c.drawImage(streak(), Q.x - i, Q.y - 9 * V.u, i * 2, 18 * V.u);
    for (i = 0; i < GH.length; i++) { g = GH[i]; L.glow(Q.x + (V.W / 2 - Q.x) * g[0], Q.y + (V.H / 2 - Q.y) * g[0], R * g[1], g[2], g[3] * a, i % 2 === 0); }
    L.glow(Q.x, Q.y, R * 0.8, '#dcecff', 0.6 * Q.d, true); c.globalAlpha = 0.11 * Q.d; c.fillStyle = '#e8f2ff'; c.fillRect(0, 0, V.W, V.H); L.norm();
  };
  /* ile tarczy slonca zakrywa kolo o srodku (x, y) i promieniu r na ekranie */
  Y.cover = function (x, y, r) { if (!Q.on || r < 1) return 0; var d = Math.sqrt((x - Q.x) * (x - Q.x) + (y - Q.y) * (y - Q.y)), s = V.f * 0.02; return L.clamp((r + s - d) / (2 * s), 0, 1); };
})(window.L);

/* Modele low-poly: flota Wektora (wrog), stacja orbitalna, obiekty bazy. Wszystko wlasne, budowane z kodu.
   Kazdy wierzcholek ma dwie pozycje: bazowa i przesuniecie, ktore rysowanie miesza (ruchome pancerze i skrzydla). */
(function (L) {
  'use strict';
  function B() { this.vv = []; this.f = []; this.l = []; this.g = []; }
  B.prototype.p = function (x, y, z, d) { this.vv.push(x, y, z, d ? d[0] : 0, d ? d[1] : 0, d ? d[2] : 0); return this.vv.length / 6 - 1; };
  B.prototype.face = function (ids, col, e, b) { this.f.push({ i: ids, s: col, e: !!e, b: b || 0 }); return this.f[this.f.length - 1]; };
  /* zapamietuje, po ktorej stronie scianki jest wnetrze bryly: tylnych scianek potem nie rysujemy */
  B.prototype.out = function (f, ring) {
    var v = this.vv, c = [0, 0, 0], m = [0, 0, 0], k, q, p = f.i;
    for (k = 0; k < ring.length; k++) for (q = 0; q < 3; q++) c[q] += v[ring[k] * 6 + q] / ring.length;
    for (k = 0; k < p.length; k++) for (q = 0; q < 3; q++) m[q] += v[p[k] * 6 + q] / p.length;
    function d(a, b) { return [v[p[b] * 6] - v[p[a] * 6], v[p[b] * 6 + 1] - v[p[a] * 6 + 1], v[p[b] * 6 + 2] - v[p[a] * 6 + 2]]; }
    var a = d(0, 1), b = d(0, 2), s = (a[1] * b[2] - a[2] * b[1]) * (m[0] - c[0]) + (a[2] * b[0] - a[0] * b[2]) * (m[1] - c[1]) + (a[0] * b[1] - a[1] * b[0]) * (m[2] - c[2]);
    f.o = s > 1e-7 ? 1 : s < -1e-7 ? -1 : 0;
  };
  /* bryla wypukla z punktow i scianek; cols/emis na scianke */
  B.prototype.solid = function (pts, faces, cols, emis, d) {
    var ids = [], i, j, f, r; for (i = 0; i < pts.length; i++) ids.push(this.p(pts[i][0], pts[i][1], pts[i][2], d));
    for (i = 0; i < faces.length; i++) { r = []; for (j = 0; j < faces[i].length; j++) r.push(ids[faces[i][j]]); f = this.face(r, cols[i % cols.length], emis && emis[i]); this.out(f, ids); }
    return ids;
  };
  B.prototype.box = function (x, y, z, hx, hy, hz, cols, emis) {
    return this.solid([[x - hx, y - hy, z - hz], [x + hx, y - hy, z - hz], [x + hx, y + hy, z - hz], [x - hx, y + hy, z - hz], [x - hx, y - hy, z + hz], [x + hx, y - hy, z + hz], [x + hx, y + hy, z + hz], [x - hx, y + hy, z + hz]],
      [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [3, 2, 6, 7], [0, 3, 7, 4], [1, 2, 6, 5]], cols, emis);
  };
  /* bryla obrotowa; os 2 = z (kadluby), os 1 = y (wieze). rings: [pozycja, promien] */
  B.prototype.lathe = function (axis, rings, n, cols, emis, ox, oy, oz) {
    var k, i, j, a, r, cur, prev = null, f, m, q; ox = ox || 0; oy = oy || 0; oz = oz || 0;
    for (k = 0; k < rings.length; k++) {
      r = rings[k]; cur = [];
      if (r[1] === 0) cur.push(axis === 2 ? this.p(ox, oy, oz + r[0]) : this.p(ox, oy + r[0], oz));
      else for (i = 0; i < n; i++) { a = L.TAU * (i + 0.5) / n; cur.push(axis === 2 ? this.p(ox + Math.cos(a) * r[1], oy + Math.sin(a) * r[1], oz + r[0]) : this.p(ox + Math.cos(a) * r[1], oy + r[0], oz + Math.sin(a) * r[1])); }
      if (prev) {
        m = Math.max(prev.length, cur.length);
        for (i = 0; i < m; i++) { j = (i + 1) % m; q = prev.length === 1 ? [prev[0], cur[i], cur[j]] : cur.length === 1 ? [prev[i], prev[j], cur[0]] : [prev[i], prev[j], cur[j], cur[i]]; f = this.face(q, cols[(k - 1) % cols.length], emis && emis[k - 1]); this.out(f, prev.concat(cur)); }
      }
      prev = cur;
    }
    return prev;
  };
  B.prototype.done = function () { return { v: new Float32Array(this.vv), f: this.f, l: this.l, g: this.g }; };
  L.ModelB = B;
  var S = L.shades, M = L.models = {};
  var HULL = S([164, 178, 198]), DARK = S([72, 84, 104]), EDGE = S([112, 126, 148]), PALE = S([206, 218, 230]), HOT = S([255, 120, 70]);
  /* poswiaty: [wierzcholek, promien, kolor, strona] strona 1 = widoczna od przodu, -1 = od tylu, 0 = zawsze */

  /* GROT: mysliwiec, dwa rozchylane ostrza i rdzen miedzy nimi */
  (function () {
    var b = new B(), s, k, d, r, col = '#ff6a4a';
    for (k = 0; k < 2; k++) {
      s = k ? 1 : -1; d = [s * 0.3, 0, -0.1];
      r = b.solid([[s * 0.26, 0, 1.35], [s * 0.84, -0.03, -0.66], [s * 0.2, 0, -0.5], [s * 0.44, 0.19, -0.2], [s * 0.44, -0.15, -0.25]], [[0, 1, 3], [1, 2, 3], [2, 0, 3], [0, 1, 4], [1, 2, 4], [2, 0, 4]], [HULL, EDGE, DARK], null, d);
      b.l.push([r[0], r[1], col, 0.05]); b.g.push([b.p(s * 0.5, 0, -0.62, d), 0.3, '#ff9a5a', -1]);
      b.face([b.p(0, 0.02, 0.12), b.p(s * 0.36, 0.02, 0.05, d), b.p(s * 0.36, 0.02, -0.3, d), b.p(0, 0.02, -0.3)], DARK);
    }
    b.lathe(2, [[0.52, 0], [0.3, 0.13], [-0.3, 0.19], [-0.6, 0.1], [-0.6, 0]], 4, [HOT, HULL, EDGE, DARK], [1, 0, 0, 0]);
    b.g.push([b.p(0, 0, 0.5), 0.26, col, 1]); M.grot = b.done();
  })();
  /* WIDMO: maszyna maskujaca sie, igla z trzema pletwami */
  (function () {
    var b = new B(), i, a, c, s, d, e, col = '#ff5ad0', A = S([88, 84, 118]), D = S([56, 52, 84]), p0, p1;
    b.lathe(2, [[1.75, 0], [0.6, 0.12], [-0.4, 0.19], [-0.95, 0.09], [-1, 0]], 3, [A, D, A, D]);
    for (i = 0; i < 3; i++) {
      a = L.TAU * i / 3 + Math.PI / 2; c = Math.cos(a); s = Math.sin(a); d = [-c * 0.42, -s * 0.42, -0.3]; e = [-c * 0.5, -s * 0.5, -0.4];
      p0 = b.p(c * 0.1, s * 0.1, 0.45); p1 = b.p(c * 1.02, s * 1.02, -0.7, d);
      b.face([p0, p1, b.p(c * 1.14, s * 1.14, -1.3, e), b.p(c * 0.14, s * 0.14, -0.72)], A); b.l.push([p0, p1, col, 0.045]); b.g.push([p1, 0.16, col, 0]);
    }
    b.g.push([b.p(0, 0, -1), 0.34, col, -1]); M.widmo = b.done();
  })();
  /* SIEWCA: stawiacz min, beben z zasobnikami */
  (function () {
    var b = new B(), k, s, Y = S([255, 196, 70]), col = '#ffd24a';
    b.lathe(2, [[1.1, 0], [0.92, 0.3], [0.6, 0.36], [0.55, 0.66], [0.14, 0.66], [0.08, 0.52], [-0.08, 0.52], [-0.14, 0.66], [-0.55, 0.66], [-0.6, 0.4], [-1.05, 0.3], [-1.1, 0]], 6, [PALE, HULL, EDGE, HULL, DARK, Y, DARK, HULL, EDGE, DARK, DARK], [0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]);
    for (k = 0; k < 2; k++) { s = k ? 1 : -1; b.box(s * 1.08, 0, -0.1, 0.15, 0.2, 0.6, [DARK, HOT, EDGE, HULL, EDGE, HULL]); b.face([b.p(s * 0.6, 0.02, 0.2), b.p(s * 0.95, 0.02, 0.1), b.p(s * 0.95, 0.02, -0.4), b.p(s * 0.6, 0.02, -0.4)], EDGE); b.g.push([b.p(s * 1.08, 0, -0.74), 0.3, '#ff9a5a', -1]); }
    /* cztery klapy na bebnie: rozchylaja sie, gdy Siewca wypuszcza mine */
    for (k = 0; k < 4; k++) { var a = L.TAU * k / 4 + Math.PI / 4, d = [Math.cos(a) * 0.4, Math.sin(a) * 0.4, -0.16], q = [], j, c; for (j = -1; j <= 1; j += 2) { c = a + j * 0.6; q.push(b.p(Math.cos(c) * 0.84, Math.sin(c) * 0.84, 0.56, d), b.p(Math.cos(c) * 0.84, Math.sin(c) * 0.84, -0.6, d)); }
      b.face([q[0], q[2], q[3], q[1]], k % 2 ? HULL : EDGE); b.l.push([q[0], q[2], col, 0.04]); } /* jedna plyta na klape: ten model rysuje iPhone 4s, a dokladne klapy sa w modelshq.js */
    b.g.push([b.p(0, 0, 1.05), 0.24, col, 1]); M.siewca = b.done();
  })();
  /* BASTION: krazownik, cztery plyty pancerza odslaniaja reaktor */
  (function () {
    var b = new B(), q, a, j, O = S([255, 150, 60]), P = S([150, 158, 168]), P2 = S([112, 122, 136]), col = '#ffa040', d, ids, w = 0.72;
    b.lathe(2, [[1.5, 0], [1.1, 0.16], [0.62, 0.3], [0.56, 0.42], [-0.34, 0.42], [-0.4, 0.34], [-1, 0.42], [-1.3, 0.28], [-1.3, 0]], 8, [HULL, EDGE, DARK, O, DARK, HULL, EDGE, DARK], [0, 0, 0, 1, 0, 0, 0, 0]);
    for (q = 0; q < 4; q++) {
      a = L.TAU * q / 4 + Math.PI / 4; d = [Math.cos(a) * 0.72, Math.sin(a) * 0.72, -0.3]; ids = [];
      for (j = -1; j <= 1; j++) { var c = Math.cos(a + j * w), s = Math.sin(a + j * w), r = j ? 0.56 : 0.68; ids.push([b.p(c * r * 0.42, s * r * 0.42, 1.34, d), b.p(c * r, s * r, 0.78, d), b.p(c * r, s * r, -0.62, d)]); }
      for (j = 0; j < 2; j++) { b.face([ids[j][0], ids[j + 1][0], ids[j + 1][1], ids[j][1]], P); b.face([ids[j][1], ids[j + 1][1], ids[j + 1][2], ids[j][2]], j ? P2 : P); }
      b.l.push([ids[1][0], ids[1][1], col, 0.04], [ids[1][1], ids[1][2], col, 0.04]);
    }
    b.g.push([b.p(0, 0, 1.4), 0.24, col, 1], [b.p(0, 0, -1.3), 0.6, '#ff9a5a', -1]); M.bastion = b.done();
  })();
  /* ZENIT: okret flagowy, rdzen i szesc rozsuwanych segmentow pierscienia */
  (function () {
    var b = new B(), q, a, j, d, pts, R = S([255, 70, 92]), P = S([104, 110, 130]), P2 = S([74, 80, 100]), col = '#ff4a6a', c, s, r, z;
    b.lathe(2, [[2.3, 0], [1.6, 0.13], [0.8, 0.22], [0.5, 0.48], [-0.24, 0.48], [-0.5, 0.3], [-1.25, 0.36], [-1.6, 0.22], [-1.6, 0]], 8, [PALE, HULL, EDGE, R, EDGE, HULL, EDGE, DARK], [0, 0, 0, 1, 0, 0, 0, 0]);
    for (q = 0; q < 6; q++) {
      a = L.TAU * q / 6; d = [Math.cos(a) * 0.62, Math.sin(a) * 0.62, -0.12]; pts = [];
      for (z = 0; z < 2; z++) for (r = 0; r < 2; r++) for (j = -1; j <= 1; j += 2) { c = a + j * 0.47; s = r ? 0.98 : 0.56; pts.push([Math.cos(c) * s, Math.sin(c) * s, z ? 0.62 - r * 0.2 : -0.4 + r * 0.12]); }
      var id = b.solid(pts, [[0, 1, 3, 2], [4, 5, 7, 6], [2, 3, 7, 6], [0, 1, 5, 4], [0, 2, 6, 4], [1, 3, 7, 5]], [P2, P, q % 2 ? P : P2, R, EDGE, EDGE], [0, 0, 0, 1, 0, 0], d);
      b.l.push([id[6], id[7], col, 0.03]);
    }
    for (q = 0; q < 3; q++) { a = L.TAU * q / 3 + Math.PI / 2; c = Math.cos(a) * 0.56; s = Math.sin(a) * 0.56; b.box(c, s, -1.3, 0.13, 0.13, 0.42, [DARK, EDGE, HULL, P, HULL, P]); b.g.push([b.p(c, s, -1.76), 0.34, '#ff9a5a', -1]); }
    b.g.push([b.p(0, 0, 2.2), 0.16, col, 1], [b.p(0, 0, -1.65), 0.5, '#ff9a5a', -1]); M.zenit = b.done();
  })();

  /* HETMAN: okret dowodzenia. Zlota kratownica: posrodku blok z fioletowym rdzeniem, po bokach ramy i zastrzaly, na wysiegnikach dwie gondole.
     Otwarcie pancerza rozsuwa klapy rdzenia i wypycha gondole na boki. */
  B.prototype.slab = function (x0, y0, z0, x1, y1, z1, cols, emis, d) { /* klocek od naroznika do naroznika, z ruchem */
    return this.solid([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [3, 2, 6, 7], [0, 3, 7, 4], [1, 2, 6, 5]], cols, emis, d);
  };
  (function () {
    var b = new B(), k, s, y, z, A = S([226, 168, 58]), A2 = S([176, 126, 42]), A3 = S([122, 86, 34]), R = S([206, 130, 255]), col = '#b98aff', GO = '#ffc858', d, g = [A3, A, A2, A, A3, A2], h = [A2, A, A3, A, A2, A2];
    b.slab(-0.34, -0.36, -0.62, 0.34, 0.36, 0.3, [DARK, DARK, A3, A2, A2, A2]); b.slab(-0.2, -0.2, 0.2, 0.2, 0.2, 0.44, [DARK, R, R, R, R, R], [0, 1, 1, 1, 1, 1]);
    b.slab(-0.46, 0.4, -0.5, 0.46, 0.5, 0.42, g); b.slab(-0.36, -0.5, -0.5, 0.36, -0.4, 0.42, g);
    for (k = 0; k < 2; k++) {
      s = k ? 1 : -1; d = [s * 0.3, 0, 0];
      b.slab(s * 0.01, -0.34, 0.46, s * 0.3, 0.34, 0.54, g, null, [s * 0.26, 0, -0.04]); /* klapa rdzenia */
      b.slab(s * 0.36, -0.44, -0.42, s * 0.5, 0.44, 0.48, h); b.slab(s * 0.7, -0.44, -0.4, s * 0.84, 0.44, 0.44, h);
      for (y = -1; y <= 1; y += 2) b.slab(s * 0.5, y * 0.44, -0.36, s * 1.72, y * 0.35, 0.4, g);
      b.slab(s * 1.64, -0.36, -0.36, s * 1.8, 0.36, 0.4, h);
      for (z = -1; z <= 1; z += 2) for (y = -1; y <= 1; y += 2) b.l.push([b.p(s * 0.86, 0, z * 0.34), b.p(s * 1.62, y * 0.34, z * 0.34), GO, 0.05]);
      b.slab(s * 1.3, -0.05, -0.1, s * 2.1, 0.05, 0.1, h, null, [s * 0.15, 0, 0]);
      for (y = -1; y <= 1; y += 2) b.slab(s * 2.02, y * 0.34, -0.4, s * 2.6, y * 0.22, 0.4, g, null, d); b.slab(s * 2.02, -0.24, -0.4, s * 2.16, 0.24, 0.4, h, null, d); b.slab(s * 2.46, -0.24, -0.4, s * 2.6, 0.24, 0.4, h, null, d); b.slab(s * 2.17, -0.16, -0.24, s * 2.45, 0.16, 0.24, [DARK, R, DARK, DARK, DARK, DARK], [0, 1, 0, 0, 0, 0], d);
      b.g.push([b.p(s * 2.31, 0, 0.3, d), 0.24, col, 1], [b.p(s * 2.31, 0, -0.46, d), 0.42, '#ff9a5a', -1]);
    }
    b.g.push([b.p(0, 0, 0.56), 0.3, col, 1], [b.p(0, 0, -0.72), 0.6, '#ff9a5a', -1]); M.hetman = b.done();
  })();

  /* stacja orbitalna: wieza, pierscien z doku i dwa skrzydla ogniw */
  (function () {
    var b = new B(), i, a, j, pts, W = S([214, 224, 234]), G = S([132, 146, 164]), BL = S([44, 84, 150]), LI = S([150, 226, 255]), c, k, s;
    b.lathe(1, [[-1.35, 0], [-1.25, 0.14], [-0.5, 0.2], [-0.42, 0.36], [-0.06, 0.38], [0.06, 0.38], [0.42, 0.36], [0.5, 0.2], [1.05, 0.14], [1.1, 0.05], [1.6, 0]], 8, [G, W, G, W, LI, W, G, W, G, G], [0, 0, 0, 0, 1, 0, 0, 0, 0, 0]);
    for (i = 0; i < 12; i++) {
      a = L.TAU * i / 12; pts = []; for (j = 0; j < 2; j++) for (k = 0; k < 2; k++) for (s = 0; s < 2; s++) { c = a + j * L.TAU / 12; pts.push([Math.cos(c) * (k ? 1.42 : 1.16), s ? 0.13 : -0.13, Math.sin(c) * (k ? 1.42 : 1.16)]); }
      b.solid(pts, [[2, 3, 7, 6], [0, 1, 5, 4], [1, 3, 7, 5], [0, 2, 6, 4]], [i % 3 === 1 ? LI : i % 2 ? W : G, G, i % 2 ? W : G, G], [i % 3 === 1, 0, 0, 0]);
    }
    for (i = 0; i < 4; i++) { a = L.TAU * i / 4 + L.TAU / 24; c = Math.cos(a); s = Math.sin(a); b.face([b.p(c * 0.34 - s * 0.05, 0, s * 0.34 + c * 0.05), b.p(c * 1.18 - s * 0.05, 0, s * 1.18 + c * 0.05), b.p(c * 1.18 + s * 0.05, 0, s * 1.18 - c * 0.05), b.p(c * 0.34 + s * 0.05, 0, s * 0.34 - c * 0.05)], G); }
    for (i = 0; i < 2; i++) { s = i ? 1 : -1; for (j = 0; j < 2; j++) b.face([b.p(s * (0.3 + j * 0.78), 0.98, 0.22), b.p(s * (1 + j * 0.78), 0.98, 0.22), b.p(s * (1 + j * 0.78), 0.78, -0.24), b.p(s * (0.3 + j * 0.78), 0.78, -0.24)], BL); b.l.push([b.p(0, 0.88, 0), b.p(s * 1.8, 0.88, 0), '#9fb4c8', 0.03]); }
    b.g.push([b.p(0, 1.6, 0), 0.16, '#ff5a5a', 0]); for (i = 0; i < 4; i++) { a = L.TAU * i / 4; b.g.push([b.p(Math.cos(a) * 1.44, 0.14, Math.sin(a) * 1.44), 0.12, '#4fd2ff', 0]); }
    M.stacja = b.done();
  })();
  /* obiekty bazy: reaktor, wieza, wrak, mina */
  (function () {
    var b = new B(), i, a, C2 = S([110, 120, 136]), O = S([255, 128, 62]);
    b.lathe(1, [[0, 0.95], [0.22, 0.95], [0.34, 0.55], [0.5, 0.5], [1.45, 0.5], [1.58, 0.68], [1.84, 0.62], [2.1, 0.3], [2.5, 0]], 8, [EDGE, DARK, C2, O, C2, HULL, EDGE, DARK], [0, 0, 0, 1, 0, 0, 0, 0]);
    for (i = 0; i < 4; i++) { a = L.TAU * i / 4 + 0.4; b.l.push([b.p(Math.cos(a) * 0.86, 0.1, Math.sin(a) * 0.86), b.p(Math.cos(a) * 0.74, 1.72, Math.sin(a) * 0.74), '#77879c', 0.12]); }
    b.g.push([b.p(0, 1, 0), 1.35, '#ff7a3c', 0]); M.reaktor = b.done();
    b = new B(); b.lathe(1, [[0, 0.72], [0.3, 0.6], [1.15, 0.36], [1.25, 0.64], [1.66, 0.56], [1.86, 0]], 6, [DARK, EDGE, DARK, HULL, EDGE]);
    for (i = -1; i <= 1; i += 2) { a = b.p(i * 0.24, 1.52, 1.35); b.l.push([b.p(i * 0.24, 1.45, 0.3), a, '#aab8c8', 0.14]); b.g.push([a, 0.3, '#ff5a5a', 0]); }
    M.wieza = b.done();
    b = new B(); b.lathe(1, [[0, 0.95], [0.25, 0.9], [0.5, 0.45], [0.3, 0]], 7, [S([54, 52, 58]), S([40, 36, 42]), O], [0, 0, 1]); b.g.push([b.p(0, 0.4, 0), 0.9, '#ff7a3c', 0]); M.wrak = b.done();
    b = new B(); b.lathe(1, [[-0.6, 0], [0, 0.56], [0.6, 0]], 6, [DARK, EDGE]); for (i = 0; i < 4; i++) { a = L.TAU * i / 4; b.l.push([b.p(0, 0, 0), b.p(Math.cos(a) * 1.1, Math.sin(a) * 1.1, 0), '#c9d4e0', 0.1]); } b.g.push([b.p(0, 0, 0), 1, '#ffd24a', 0]); M.mina = b.done();
  })();
})(window.L);

/* Geste modele na wysoka jakosc. Te same sylwetki i skala co w models.js, tylko z detalem: przekroje, dysze, lufy,
   anteny, plyty i swiatla osadzone na sciankach. Budowane dopiero przy pierwszym uzyciu, rysowane tylko z bliska. */
(function (L) {
  'use strict';
  var B = L.ModelB, M = L.models, S = L.shades, TAU = L.TAU;
  var HULL = S([172, 186, 206]), MID = S([138, 152, 174]), EDGE = S([108, 122, 144]), DARK = S([62, 72, 92]), PIT = S([26, 32, 44]), PALE = S([214, 224, 236]), STEEL = S([190, 200, 212]);
  var HOT = S([255, 150, 84]), WIN = S([176, 228, 255]), AMB = S([255, 196, 84]), RED = S([255, 84, 84]);

  /* bryla z kolejnych przekrojow (kazdy: lista punktow [x,y,z]); pierwszy i ostatni moze byc jednym punktem */
  B.prototype.loft = function (secs, cols, emis, d) {
    var k, i, j, cur, prev = null, q, f, n, t, first = this.f.length; 
    for (k = 0; k < secs.length; k++) {
      cur = []; for (i = 0; i < secs[k].length; i++) cur.push(this.p(secs[k][i][0], secs[k][i][1], secs[k][i][2], d));
      if (prev) { n = Math.max(prev.length, cur.length); for (i = 0; i < n; i++) { j = (i + 1) % n; q = prev.length === 1 ? [prev[0], cur[i], cur[j]] : cur.length === 1 ? [prev[i], prev[j], cur[0]] : [prev[i], prev[j], cur[j], cur[i]]; t = (k - 1) * 31 + i; f = this.face(q, typeof cols === 'function' ? cols(k - 1, i) : cols[t % cols.length], emis && emis(k - 1, i)); this.out(f, prev.concat(cur)); } }
      prev = cur;
    }
    if (prev.length > 2) { f = this.face(prev, typeof cols === 'function' ? cols(secs.length - 2, 0) : cols[0]); this.out(f, prev.concat(cur)); f.o = 0; }
    return first;
  };
  B.prototype.at = function (f, u, v, h) { /* punkt na sciance (dwuliniowo) uniesiony o h na zewnatrz; razem z ruchem pancerza */
    var id = f.i, a = id[0], b = id[1], c = id[2], e = id.length > 3 ? id[3] : id[2], w = [(1 - u) * (1 - v), u * (1 - v), u * v, (1 - u) * v], V = this.vv, r = [], k, n = f.n;
    for (k = 0; k < 6; k++) r.push(V[a * 6 + k] * w[0] + V[b * 6 + k] * w[1] + V[c * 6 + k] * w[2] + V[e * 6 + k] * w[3]);
    if (!n) { var ux = V[b * 6] - V[a * 6], uy = V[b * 6 + 1] - V[a * 6 + 1], uz = V[b * 6 + 2] - V[a * 6 + 2], vx = V[e * 6] - V[a * 6], vy = V[e * 6 + 1] - V[a * 6 + 1], vz = V[e * 6 + 2] - V[a * 6 + 2]; n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; k = (f.o < 0 ? -1 : 1) / (L.len(n[0], n[1], n[2]) || 1); f.n = n = [n[0] * k, n[1] * k, n[2] * k]; }
    return this.p(r[0] + n[0] * h, r[1] + n[1] * h, r[2] + n[2] * h, [r[3], r[4], r[5]]);
  };
  /* plyta na sciance: h = 0 naklejka, h > 0 wystajacy element */
  B.prototype.plate = function (f, u0, v0, u1, v1, h, col, emi, side) {
    var t = [this.at(f, u0, v0, h), this.at(f, u1, v0, h), this.at(f, u1, v1, h), this.at(f, u0, v1, h)], g, i, j, all, top = { i: t, s: col, e: !!emi, b: 0, o: f.o }; f.k = f.k || [];
    if (h > 0) { g = [this.at(f, u0, v0, 0), this.at(f, u1, v0, 0), this.at(f, u1, v1, 0), this.at(f, u0, v1, 0)]; all = t.concat(g); for (i = 0; i < 4; i++) { j = (i + 1) % 4; var q = { i: [g[i], g[j], t[j], t[i]], s: side || EDGE, e: false, b: 0 }; this.out(q, all); f.k.push(q); } }
    f.k.push(top); return top;
  };
  B.prototype.rod = function (a, b, w, col, emi, d, d2) { this.f.push({ i: [this.p(a[0], a[1], a[2], d), this.p(b[0], b[1], b[2], d2 || d), 0], s: col, e: !!emi, b: 0, w: w }); };
  /* swiecaca krawedz bryly z loft(): rysuje sie razem ze swoimi sciankami, wiec nie przebija przez kadlub.
     first = poczatek bryly, n = punktow w przekroju, c = numer punktu, k0..k1 = odcinki */
  B.prototype.edge = function (first, n, c, k0, k1, w, col) {
    var k, t, f, q; for (k = k0; k < k1; k++) for (t = 0; t < 2; t++) { f = this.f[first + k * n + (t ? (c + n - 1) % n : c)]; q = f.i; f.k = f.k || []; f.k.push({ i: q.length === 3 ? [q[0], t ? q[2] : q[1], 0] : t ? [q[1], q[2], 0] : [q[0], q[3], 0], s: col, e: true, b: 0, w: w }); }
  };
  B.prototype.size = function (f) { var V = this.vv, a = f.i[0] * 6, b = f.i[1] * 6, c = f.i[f.i.length - 1] * 6; return [L.len(V[a] - V[b], V[a + 1] - V[b + 1], V[a + 2] - V[b + 2]), L.len(V[a] - V[c], V[a + 1] - V[c + 1], V[a + 2] - V[c + 2])]; };
  /* rozsiewa detale na czworokatnych scianach od..do */
  B.prototype.deco = function (from, to, seed, o) {
    var r = L.rng(seed), i, f, z, k, n, u, v; o = o || {}; var h = o.h || 0.02, min = o.min || 0.1;
    for (i = from; i < to; i++) {
      f = this.f[i]; if (f.e || f.w || f.i.length !== 4 || !f.o) continue; z = this.size(f); if (z[0] < min || z[1] < min || r() > (o.p || 0.75)) continue; k = r();
      if (k < 0.34) { u = 0.14 + r() * 0.2; v = 0.14 + r() * 0.2; this.plate(f, u, v, u + 0.34 + r() * 0.24, v + 0.3 + r() * 0.3, h, r() < 0.5 ? HULL : MID); }
      else if (k < 0.56) { n = 3 + Math.floor(r() * 2); for (u = 0; u < n; u++) this.plate(f, 0.2 + u * 0.6 / n, 0.24, 0.2 + (u + 0.5) * 0.6 / n, 0.76, 0, PIT); }
      else if (k < 0.72) { this.plate(f, 0.18, 0.2, 0.82, 0.8, 0, DARK); this.plate(f, 0.3, 0.36, 0.56, 0.66, h * 1.4, MID); this.plate(f, 0.64, 0.4, 0.74, 0.6, 0, o.li || WIN, true); }
      else if (k < 0.88) { n = z[0] > z[1]; this.plate(f, n ? 0.12 : 0.42, n ? 0.42 : 0.12, n ? 0.88 : 0.58, n ? 0.58 : 0.88, h * 0.8, EDGE); }
      else { for (u = 0; u < 3; u++) this.plate(f, 0.2 + u * 0.22, 0.42, 0.31 + u * 0.22, 0.56, 0, o.li || WIN, true); }
    }
  };
  /* dysza: kielich, ciemny srodek i zar; os z, otwarta do tylu */
  B.prototype.nozzle = function (x, y, z, r, len, col, d) {
    var n = r > 0.16 ? 12 : 8, a, i, j, p = [], q = [], w = [], f;
    function ring(s, zz, rr, arr) { for (i = 0; i < n; i++) { a = TAU * (i + 0.5) / n; arr.push(s.p(x + Math.cos(a) * rr, y + Math.sin(a) * rr, zz, d)); } }
    ring(this, z, r * 0.72, p); ring(this, z - len, r, q); ring(this, z - len * 0.9, r * 0.78, w);
    for (i = 0; i < n; i++) { j = (i + 1) % n; f = this.face([p[i], p[j], q[j], q[i]], i % 2 ? EDGE : DARK); this.out(f, p.concat(q)); this.face([q[i], q[j], w[j], w[i]], STEEL).o = 0; }
    f = this.face(w, col || HOT, true, 0.02); f.o = 0; var c = []; for (i = 0; i < n; i++) { a = TAU * (i + 0.5) / n; c.push(this.p(x + Math.cos(a) * r * 0.42, y + Math.sin(a) * r * 0.42, z - len * 0.9, d)); } f.k = [{ i: c, s: PALE, e: true, b: 0, o: 0 }];
  };
  /* poszycie: podzial kazdej wiekszej sciany na plyty, ze szczelinami, kratkami, nitami i wlazami.
     Punkty zapisane jako (s, t), czyli A + s * (B - A) + t * (C - A), wiec rysowanie to same mnozenia. tx = gestosc wzoru. */
  B.prototype.skin = function (tx) {
    var V = this.vv, c = 0, m;
    function plating(f, seed) {
      var I = f.i, a = I[0] * 6, b = I[1] * 6, d = I[2] * 6, e = (I.length > 3 ? I[3] : I[2]) * 6, k, p = [], q = [], g = [], pp = 0, pq = 0, qq = 0, gp = 0, gq = 0, det, es, et, U = 0, W = 0, r = L.rng(seed * 7919 + 13), S0 = [], LT = [], DK = [];
      for (k = 0; k < 3; k++) { p.push(V[b + k] - V[a + k]); q.push(V[d + k] - V[a + k]); g.push(V[e + k] - V[a + k]); pp += p[k] * p[k]; pq += p[k] * q[k]; qq += q[k] * q[k]; gp += g[k] * p[k]; gq += g[k] * q[k]; U += p[k] * p[k]; W += g[k] * g[k]; }
      det = pp * qq - pq * pq; if (det < 1e-10) return null; es = (gp * qq - gq * pq) / det; et = (gq * pp - gp * pq) / det; U = Math.sqrt(U) * tx; W = Math.sqrt(W) * tx; if (Math.min(U, W) < 16 || Math.max(U, W) < 34) return null;
      function pt(o, u, v) { var w1 = u * (1 - v), w2 = u * v, w3 = (1 - u) * v; o.push(w1 + w3 * es, w2 + w3 * et); }
      function seg(u0, v0, u1, v1) { pt(S0, u0, v0); pt(S0, u1, v1); }
      function box(o, u0, v0, u1, v1) { pt(o, u0, v0); pt(o, u1, v0); pt(o, u1, v1); pt(o, u0, v1); }
      function cut(u0, v0, u1, v1, n) {
        var w = (u1 - u0) * U, h = (v1 - v0) * W, z, i, x, ku = 3.4 / U, kv = 3.4 / W;
        if (n < 6 && Math.max(w, h) > 42 + r() * 46) { z = 0.34 + r() * 0.32; if (w > h) { z = u0 + (u1 - u0) * z; seg(z, v0, z, v1); cut(u0, v0, z, v1, n + 1); cut(z, v0, u1, v1, n + 1); } else { z = v0 + (v1 - v0) * z; seg(u0, z, u1, z); cut(u0, v0, u1, z, n + 1); cut(u0, z, u1, v1, n + 1); } return; }
        if (w < 13 || h < 13) return; z = r(); x = u1 - u0; i = v1 - v0;
        if (z < 0.3) box(LT, u0, v0, u1, v1);
        else if (z < 0.42 && w > 20 && h > 20) { var s, c2 = 3 + Math.floor(r() * 3); for (s = 0; s < c2; s++) if (w > h) box(DK, u0 + x * (0.16 + s * 0.68 / c2), v0 + i * 0.2, u0 + x * (0.16 + (s + 0.5) * 0.68 / c2), v0 + i * 0.8); else box(DK, u0 + x * 0.2, v0 + i * (0.16 + s * 0.68 / c2), u0 + x * 0.8, v0 + i * (0.16 + (s + 0.5) * 0.68 / c2)); }
        else if (z < 0.58) { box(DK, u0 + ku, v0 + kv, u0 + ku * 1.7, v0 + kv * 1.7); box(DK, u1 - ku * 1.7, v0 + kv, u1 - ku, v0 + kv * 1.7); box(DK, u1 - ku * 1.7, v1 - kv * 1.7, u1 - ku, v1 - kv); box(DK, u0 + ku, v1 - kv * 1.7, u0 + ku * 1.7, v1 - kv); }
        else if (z < 0.68) { var U0 = u0 + x * 0.22, U1 = u1 - x * 0.22, V0 = v0 + i * 0.22, V1 = v1 - i * 0.22; seg(U0, V0, U1, V0); seg(U1, V0, U1, V1); seg(U1, V1, U0, V1); seg(U0, V1, U0, V0); box(LT, U0, V0, U1, V1); }
      }
      seg(0, 0, 1, 0); seg(0, 0, 0, 1); cut(0, 0, 1, 1, 0); return { s: S0, w: LT.length ? LT : null, v: DK.length ? DK : null };
    }
    function one(f) { c++; if (!f.e && !f.w && !f.nt && f.i.length < 5) { var q = plating(f, c); if (q) f.q = q; } if (f.k) f.k.forEach(one); }
    this.f.forEach(one); m = this.done(); m.tx = tx; return m;
  };
  function hex(x, y, z, w, h, k) { k = k === undefined ? 0.5 : k; return [[x - w, y, z], [x - w * k, y + h, z], [x + w * k, y + h, z], [x + w, y, z], [x + w * k, y - h, z], [x - w * k, y - h, z]]; }
  function two(a, b, c) { return function (k, i) { return i < 3 ? (k % 2 ? b : a) : c; }; }

  /* ---------- GROT ---------- */
  M.grot.make = function () {
    var b = new B(), q, s, d, f, n, col = '#ff6a4a', LI = S([255, 122, 84]);
    for (q = 0; q < 2; q++) {
      s = q ? 1 : -1; d = [s * 0.3, 0, -0.1];
      f = b.loft([[[s * 0.25, 0, 1.42]], hex(s * 0.3, 0, 1, 0.07, 0.045), hex(s * 0.4, 0.01, 0.45, 0.17, 0.1), hex(s * 0.49, 0.02, -0.1, 0.28, 0.16), hex(s * 0.5, 0.02, -0.45, 0.32, 0.15), hex(s * 0.47, 0.01, -0.68, 0.24, 0.1)], two(HULL, MID, EDGE), null, d); n = b.f.length; b.deco(f + 12, n, 31 + q, { h: 0.022, min: 0.12, p: 0.85, li: LI });
      /* zewnetrzna krawedz tnaca ze swiatlem */
      b.edge(f, 6, q ? 3 : 0, 0, 4, 0.04, LI);
      /* statecznik, lufa, dysza */
      b.loft([[[s * 0.6, 0.15, -0.1]], [[s * 0.58, 0.14, -0.28], [s * 0.66, 0.34, -0.5], [s * 0.62, 0.14, -0.3]], [[s * 0.58, 0.12, -0.66], [s * 0.7, 0.42, -0.84], [s * 0.62, 0.12, -0.66]]], [MID, EDGE, HULL], null, d);
      b.rod([s * 0.34, -0.12, 0.1], [s * 0.34, -0.12, 0.98], 0.045, STEEL, false, d); b.rod([s * 0.34, -0.12, 0.84], [s * 0.34, -0.12, 1], 0.07, DARK, false, d);
      b.nozzle(s * 0.48, 0.01, -0.66, 0.135, 0.17, HOT, d); b.g.push([b.p(s * 0.48, 0.01, -0.84, d), 0.34, '#ff9a5a', -1]);
      b.rod([0, 0.03, 0.14], [s * 0.36, 0.03, 0.06], 0.07, EDGE); b.rod([0, 0.03, -0.3], [s * 0.36, 0.03, -0.32], 0.09, DARK);
    }
    f = b.f.length; b.lathe(2, [[0.6, 0], [0.56, 0.06], [0.48, 0.1], [0.4, 0.15], [0.1, 0.2], [-0.25, 0.21], [-0.42, 0.17], [-0.64, 0.12]], 8, [LI, LI, DARK, HULL, MID, EDGE, DARK], [1, 1, 0, 0, 0, 0, 0]); b.deco(f, b.f.length, 7, { h: 0.02, min: 0.1, p: 0.6, li: LI });
    b.nozzle(0, 0, -0.6, 0.1, 0.12, HOT); b.rod([0, 0.2, -0.1], [0.02, 0.42, -0.3], 0.018, STEEL);
    b.g.push([b.p(0, 0, 0.58), 0.28, col, 1]); return b.skin(190);
  };
  /* ---------- WIDMO ---------- */
  M.widmo.make = function () {
    var b = new B(), i, a, c, s, d, f, col = '#ff5ad0', A = S([96, 92, 128]), D = S([60, 56, 88]), E = S([126, 120, 164]), LI = S([255, 112, 216]);
    f = b.f.length; b.lathe(2, [[1.8, 0], [1.3, 0.055], [0.75, 0.11], [0.7, 0.085], [0.62, 0.085], [0.56, 0.13], [0.05, 0.17], [-0.4, 0.19], [-0.46, 0.15], [-0.55, 0.15], [-0.62, 0.18], [-0.95, 0.11]], 9, [A, E, D, LI, D, A, E, D, LI, D, A], [0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0]); b.deco(f, b.f.length, 12, { h: 0.014, min: 0.1, p: 0.5, li: LI });
    for (i = 0; i < 3; i++) {
      a = TAU * i / 3 + Math.PI / 2; c = Math.cos(a); s = Math.sin(a); d = [-c * 0.42, -s * 0.42, -0.3];
      var P = function (r, z, t) { return [c * r - s * t, s * r + c * t, z]; };
      f = b.loft([[P(0.1, 0.5, 0), P(0.1, 0, 0.05), P(0.1, -0.72, 0), P(0.1, 0, -0.05)], [P(0.5, 0.02, 0), P(0.5, -0.3, 0.035), P(0.5, -0.86, 0), P(0.5, -0.3, -0.035)], [P(0.86, -0.46, 0), P(0.86, -0.72, 0.022), P(0.86, -1.12, 0), P(0.86, -0.72, -0.022)], [P(1.14, -0.92, 0), P(1.14, -1.02, 0.008), P(1.16, -1.34, 0), P(1.14, -1.02, -0.008)]], [A, D, E, A], null, d); b.deco(f, b.f.length, 40 + i, { h: 0.012, min: 0.16, p: 0.7, li: LI });
      b.edge(f, 4, 0, 0, 3, 0.034, LI);
      b.rod(P(0.13, 0.9, 0), P(0.34, 0.66, 0), 0.03, E); b.g.push([b.p(c * 1.14, s * 1.14, -0.94, d), 0.15, col, 0]);
    }
    b.nozzle(0, 0, -0.93, 0.13, 0.14, LI); b.g.push([b.p(0, 0, -1.08), 0.36, col, -1]); return b.skin(190);
  };
  /* ---------- SIEWCA ---------- */
  M.siewca.make = function () {
    var b = new B(), k, s, i, a, c, f, n, Y = S([255, 200, 78]);
    f = b.f.length; b.lathe(2, [[1.16, 0], [1.1, 0.14], [0.94, 0.28], [0.9, 0.34], [0.64, 0.37], [0.6, 0.6], [0.55, 0.66], [0.2, 0.67], [0.15, 0.55], [-0.06, 0.55], [-0.11, 0.67], [-0.5, 0.67], [-0.56, 0.58], [-0.6, 0.42], [-1.02, 0.34], [-1.06, 0.26]], 14, [WIN, PALE, DARK, HULL, EDGE, MID, HULL, DARK, Y, DARK, HULL, MID, EDGE, MID, DARK], [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]); n = b.f.length;
    for (i = f; i < n; i++) { k = Math.floor((i - f) / 14); if ((k === 6 || k === 10) && i % 2) { b.plate(b.f[i], 0.18, 0.16, 0.82, 0.84, 0, PIT); b.plate(b.f[i], 0.34, 0.34, 0.66, 0.66, 0.05, AMB, true, DARK); } else if (k === 6 || k === 10) b.plate(b.f[i], 0.15, 0.2, 0.85, 0.8, 0.025, MID); } /* komory na miny */
    b.deco(f + 42, f + 56, 5, { h: 0.02, min: 0.1, p: 0.7 }); b.deco(f + 13 * 14, n, 6, { h: 0.02, min: 0.1, p: 0.8 });
    for (i = 0; i < 6; i++) { a = TAU * (i + 0.5) / 6; c = Math.cos(a); s = Math.sin(a); b.rod([c * 0.44, s * 0.44, -0.62], [c * 0.44, s * 0.44, -1.12], 0.1, i % 2 ? STEEL : MID); b.rod([c * 0.44, s * 0.44, -0.7], [c * 0.44, s * 0.44, -0.78], 0.13, DARK); }
    for (k = 0; k < 2; k++) {
      s = k ? 1 : -1; f = b.f.length; b.loft([hex(s * 1.1, 0, 0.62, 0.09, 0.09, 0.6), hex(s * 1.1, 0, 0.4, 0.17, 0.19, 0.6), hex(s * 1.1, 0, -0.4, 0.18, 0.22, 0.6), hex(s * 1.1, 0, -0.66, 0.13, 0.15, 0.6)], two(HULL, MID, EDGE)); b.deco(f, b.f.length, 60 + k, { h: 0.024, min: 0.1, p: 0.95, li: AMB });
      f = b.f.length; b.box(s * 0.82, 0, -0.06, 0.16, 0.05, 0.26, [EDGE, EDGE, DARK, MID, EDGE, EDGE]); b.rod([s * 0.6, 0.12, 0.3], [s * 1, 0.1, 0.24], 0.04, STEEL); b.rod([s * 0.6, -0.12, 0.3], [s * 1, -0.1, 0.24], 0.04, STEEL);
      b.nozzle(s * 1.1, 0, -0.64, 0.16, 0.2, HOT); b.g.push([b.p(s * 1.1, 0, -0.86), 0.36, '#ff9a5a', -1]); b.rod([s * 1.1, 0, 0.6], [s * 1.1, 0, 0.84], 0.03, STEEL);
    }
    b.nozzle(0, 0, -1.04, 0.24, 0.16, HOT); b.rod([0, 0.34, 0.8], [0, 0.72, 0.74], 0.022, STEEL); b.rod([-0.1, 0.62, 0.75], [0.1, 0.62, 0.75], 0.02, STEEL);
    /* klapy pancerza: cztery wygiete plyty z gruboscia, na silownikach; otwarte odslaniaja komory z minami */
    for (k = 0; k < 4; k++) {
      a = TAU * k / 4 + Math.PI / 4; var d = [Math.cos(a) * 0.4, Math.sin(a) * 0.4, -0.16], Z = [0.72, 0.56, 0.2, -0.2, -0.6], R0 = [0.69, 0.77, 0.79, 0.79, 0.75], G = [], I = [], T = 4, j, m, h;
      for (i = 0; i < 5; i++) { G.push([]); I.push([]); for (j = 0; j <= T; j++) { m = a + (j / T * 2 - 1) * 0.58; c = Math.cos(m); s = Math.sin(m); G[i].push(b.p(c * R0[i], s * R0[i], Z[i], d)); I[i].push(b.p(c * (R0[i] - 0.05), s * (R0[i] - 0.05), Z[i], d)); } }
      for (i = 0; i < 4; i++) for (j = 0; j < T; j++) {
        f = b.face([G[i][j], G[i][j + 1], G[i + 1][j + 1], G[i + 1][j]], i === 2 && j % 3 ? Y : (i + j) % 2 ? HULL : MID); b.out(f, [I[i][j], I[i][j + 1], I[i + 1][j], I[i + 1][j + 1]].concat(f.i)); h = L.rng(k * 31 + i * 7 + j + 3)();
        if (i === 2 && j % 3) { b.plate(f, 0, 0.1, 1, 0.3, 0, PIT); b.plate(f, 0, 0.7, 1, 0.9, 0, PIT); } else if (i && h < 0.35) b.plate(f, 0.16, 0.16, 0.84, 0.84, 0.02, EDGE); else if (i && h < 0.55) { b.plate(f, 0.2, 0.2, 0.8, 0.36, 0, PIT); b.plate(f, 0.2, 0.5, 0.8, 0.66, 0, PIT); } else if (i && h < 0.7) b.plate(f, 0.3, 0.4, 0.7, 0.56, 0, AMB, true);
        f = b.face([I[i][j], I[i][j + 1], I[i + 1][j + 1], I[i + 1][j]], DARK); b.out(f, [G[i][j], G[i][j + 1], G[i + 1][j], G[i + 1][j + 1]].concat(f.i));
        if (!j) b.face([G[i][0], G[i + 1][0], I[i + 1][0], I[i][0]], EDGE); if (j === T - 1) b.face([G[i][T], G[i + 1][T], I[i + 1][T], I[i][T]], EDGE);
        if (!i) b.face([G[0][j], G[0][j + 1], I[0][j + 1], I[0][j]], Y); if (i === 3) b.face([G[4][j], G[4][j + 1], I[4][j + 1], I[4][j]], EDGE);
      }
      c = Math.cos(a); s = Math.sin(a); b.rod([c * 0.5, s * 0.5, 0.06], [c * 0.72, s * 0.72, 0.16], 0.05, STEEL, false, [0, 0, 0], d); b.rod([c * 0.5, s * 0.5, -0.02], [c * 0.72, s * 0.72, -0.3], 0.04, MID, false, [0, 0, 0], d);
    }
    b.g.push([b.p(0, 0, 1.14), 0.28, '#ffd24a', 1]); return b.skin(190);
  };
  /* ---------- BASTION ---------- */
  M.bastion.make = function () {
    var b = new B(), q, a, j, k, d, f, n, c, s, r, w = 0.72, O = S([255, 156, 70]), col = '#ffa040', P = S([166, 174, 186]), P2 = S([128, 138, 154]);
    f = b.f.length; b.lathe(2, [[1.56, 0], [1.46, 0.07], [1.16, 0.15], [1.12, 0.21], [0.7, 0.3], [0.66, 0.4], [0.58, 0.43], [0.36, 0.43], [0.32, 0.38], [0.12, 0.38], [0.08, 0.43], [-0.14, 0.43], [-0.18, 0.38], [-0.36, 0.38], [-0.42, 0.44], [-1, 0.45], [-1.08, 0.38], [-1.28, 0.33]], 14, [PALE, HULL, DARK, MID, EDGE, DARK, O, DARK, O, DARK, O, DARK, O, DARK, HULL, EDGE, DARK], [0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 1, 0, 1, 0, 0, 0, 0]); n = b.f.length; b.deco(f + 3 * 14, f + 5 * 14, 3, { h: 0.024, min: 0.08, p: 0.7, li: AMB }); b.deco(f + 14 * 14, n, 4, { h: 0.03, min: 0.1, p: 0.95, li: AMB });
    for (q = 0; q < 4; q++) {
      a = TAU * q / 4 + Math.PI / 4; d = [Math.cos(a) * 0.72, Math.sin(a) * 0.72, -0.3];
      /* plyta pancerza z gruboscia: wewnetrzna i zewnetrzna powloka */
      var Z = [1.36, 1.06, 0.78, 0.3, -0.2, -0.66], R0 = [0.24, 0.42, 0.57, 0.59, 0.59, 0.55], G = [], I = [], T = 4;
      for (k = 0; k < Z.length; k++) { G.push([]); I.push([]); for (j = 0; j <= T; j++) { var g = a + (j / T * 2 - 1) * w, bul = 1 + 0.16 * Math.cos((j / T * 2 - 1) * 1.5); c = Math.cos(g); s = Math.sin(g); r = R0[k] * bul; G[k].push(b.p(c * r, s * r, Z[k], d)); I[k].push(b.p(c * (r - 0.06), s * (r - 0.06), Z[k] - (k ? 0 : 0.05), d)); } }
      for (k = 0; k < Z.length - 1; k++) for (j = 0; j < T; j++) {
        f = b.face([G[k][j], G[k][j + 1], G[k + 1][j + 1], G[k + 1][j]], (k + j) % 2 ? P : P2); b.out(f, [I[k][j], I[k][j + 1], I[k + 1][j], I[k + 1][j + 1], f.i[0], f.i[1], f.i[2], f.i[3]]); f = b.face([I[k][j], I[k][j + 1], I[k + 1][j + 1], I[k + 1][j]], DARK); b.out(f, [G[k][j], G[k][j + 1], G[k + 1][j], G[k + 1][j + 1], f.i[0], f.i[1], f.i[2], f.i[3]]);
      }
      n = b.f.length; for (k = 1; k < Z.length - 1; k++) for (j = 0; j < T; j++) { f = b.f[n - (Z.length - 1 - k) * T * 2 + j * 2]; var h = L.rng(q * 97 + k * 13 + j + 5)(); if (h < 0.3) b.plate(f, 0.16, 0.14, 0.84, 0.86, 0.022, P2); else if (h < 0.5) { b.plate(f, 0.2, 0.2, 0.8, 0.34, 0, PIT); b.plate(f, 0.2, 0.44, 0.8, 0.58, 0, PIT); b.plate(f, 0.2, 0.68, 0.8, 0.82, 0, PIT); } else if (h < 0.62) b.plate(f, 0.3, 0.42, 0.7, 0.54, 0, AMB, true); else if (h < 0.8) { b.plate(f, 0.2, 0.2, 0.8, 0.8, 0, DARK); b.plate(f, 0.32, 0.32, 0.68, 0.68, 0.05, P); } }
      for (k = 0; k < Z.length - 1; k++) for (j = 0; j <= T; j += T) { f = b.face([G[k][j], G[k + 1][j], I[k + 1][j], I[k][j]], EDGE); f.k = [{ i: [G[k][j], G[k + 1][j], 0], s: O, e: true, b: 0, w: 0.03 }]; g = b.f[n - (Z.length - 1 - k) * T * 2 + (j ? j - 1 : 0) * 2]; g.k = g.k || []; g.k.push(f.k[0]); } for (j = 0; j < T; j++) { b.face([G[0][j], G[0][j + 1], I[0][j + 1], I[0][j]], EDGE); b.face([G[5][j], G[5][j + 1], I[5][j + 1], I[5][j]], EDGE); }
      c = Math.cos(a); s = Math.sin(a); b.rod([c * 0.36, s * 0.36, 0.22], [c * 0.56, s * 0.56, 0.3], 0.06, STEEL, false, [0, 0, 0], d); b.rod([c * 0.36, s * 0.36, -0.28], [c * 0.56, s * 0.56, -0.1], 0.04, MID, false, [0, 0, 0], d); b.rod([c * 0.66, s * 0.66, 0.5], [c * 0.72, s * 0.72, 1.22], 0.05, STEEL, false, d); b.rod([c * 0.71, s * 0.71, 1.08], [c * 0.725, s * 0.725, 1.24], 0.08, DARK, false, d);
      a += Math.PI / 4; c = Math.cos(a) * 0.3; s = Math.sin(a) * 0.3; b.nozzle(c, s, -1.24, 0.15, 0.2, HOT); b.g.push([b.p(c, s, -1.46), 0.34, '#ff9a5a', -1]);
    }
    b.nozzle(0, 0, -1.26, 0.17, 0.14, HOT); b.g.push([b.p(0, 0, 1.5), 0.24, col, 1]); return b.skin(230);
  };
  /* ---------- ZENIT ---------- */
  M.zenit.make = function () {
    var b = new B(), q, a, i, j, k, d, f, n, c, s, r, R = S([255, 84, 106]), P = S([122, 130, 152]), P2 = S([92, 100, 122]), P3 = S([148, 156, 176]), col = '#ff4a6a';
    f = b.f.length; b.lathe(2, [[2.36, 0], [2.1, 0.035], [1.95, 0.075], [1.92, 0.11], [1.6, 0.135], [1.56, 0.1], [1.48, 0.1], [1.44, 0.16], [0.96, 0.21], [0.9, 0.28], [0.8, 0.28], [0.74, 0.36], [0.56, 0.44], [0.5, 0.5], [0.36, 0.5], [0.32, 0.44], [0.2, 0.44], [0.16, 0.5], [-0.02, 0.5], [-0.06, 0.44], [-0.18, 0.44], [-0.24, 0.5], [-0.34, 0.42], [-0.56, 0.3], [-1.2, 0.37], [-1.3, 0.42], [-1.5, 0.36], [-1.62, 0.26]], 14,
      [PALE, STEEL, DARK, HULL, DARK, R, DARK, HULL, EDGE, DARK, MID, HULL, EDGE, R, DARK, R, DARK, R, DARK, R, DARK, MID, EDGE, HULL, MID, EDGE, DARK], [0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0]); n = b.f.length;
    b.deco(f + 7 * 14, f + 9 * 14, 8, { h: 0.016, min: 0.07, p: 0.8 }); b.deco(f + 11 * 14, f + 13 * 14, 9, { h: 0.016, min: 0.07, p: 0.7 }); for (i = f + 23 * 14; i < f + 24 * 14; i++) { for (k = 0; k < 4; k++) b.plate(b.f[i], 0.24, 0.1 + k * 0.2, 0.76, 0.15 + k * 0.2, 0, i % 3 ? WIN : AMB, true); if (i % 2) b.plate(b.f[i], 0.2, 0.86, 0.8, 0.96, 0.02, MID); }
    for (q = 0; q < 6; q++) {
      a = TAU * q / 6; d = [Math.cos(a) * 0.62, Math.sin(a) * 0.62, -0.12]; var T = 3, secs = [], zz = [0.66, 0.5, 0.12, -0.26, -0.4], ro = [0.82, 0.97, 1.02, 0.97, 0.84];
      for (k = 0; k < 5; k++) { r = []; for (j = 0; j <= T; j++) { c = a + (j / T - 0.5) * 0.94; r.push([Math.cos(c) * ro[k], Math.sin(c) * ro[k], zz[k]]); } for (j = T; j >= 0; j--) { c = a + (j / T - 0.5) * 0.94; r.push([Math.cos(c) * 0.57, Math.sin(c) * 0.57, zz[k] * 0.9]); } secs.push(r); }
      f = b.loft(secs, (function (q) { return function (k, i) { return i < 3 ? ((k + i + q) % 3 === 0 ? P3 : (k + i) % 2 ? P : P2) : i === 4 + 1 ? R : EDGE; }; })(q), function (k, i) { return i === 5; }, d); n = b.f.length;
      for (k = 0; k < 4; k++) for (j = 0; j < 3; j++) { var F = b.f[f + k * 8 + j], h = L.rng(q * 211 + k * 17 + j * 5 + 3)(); if (!F || F.i.length !== 4) continue;
        if (h < 0.28) { b.plate(F, 0.12, 0.14, 0.56, 0.86, 0.022, P3); b.plate(F, 0.64, 0.24, 0.84, 0.5, 0.034, P2); } else if (h < 0.5) for (i = 0; i < 4; i++) b.plate(F, 0.14 + i * 0.19, 0.2, 0.24 + i * 0.19, 0.8, 0, PIT); else if (h < 0.74) { b.plate(F, 0.1, 0.16, 0.9, 0.84, 0, PIT); for (i = 0; i < 5; i++) b.plate(F, 0.16 + i * 0.145, 0.3, 0.24 + i * 0.145, 0.42, 0, i % 4 ? WIN : AMB, true); b.plate(F, 0.2, 0.54, 0.7, 0.74, 0.03, P); } else if (h < 0.9) { b.plate(F, 0.28, 0.28, 0.72, 0.72, 0.045, P2); } }
      b.edge(f, 8, 0, 0, 4, 0.02, R); b.edge(f, 8, 3, 0, 4, 0.02, R);
      /* wiezyczka na segmencie i ramie laczace z rdzeniem */
      c = Math.cos(a); s = Math.sin(a); b.rod([c * 1, s * 1, 0.22], [c * 1.09, s * 1.09, 0.24], 0.09, P3, false, d); b.rod([c * 1.08 - s * 0.03, s * 1.08 + c * 0.03, 0.22], [c * 1.1 - s * 0.03, s * 1.1 + c * 0.03, 0.56], 0.02, STEEL, false, d); b.rod([c * 1.08 + s * 0.03, s * 1.08 - c * 0.03, 0.22], [c * 1.1 + s * 0.03, s * 1.1 - c * 0.03, 0.56], 0.02, STEEL, false, d);
      b.rod([c * 0.44, s * 0.44, 0.1], [c * 0.6, s * 0.6, 0.14], 0.05, STEEL, false, [0, 0, 0], d); b.rod([c * 0.4, s * 0.4, -0.3], [c * 0.6, s * 0.6, -0.16], 0.034, MID, false, [0, 0, 0], d);
    }
    for (q = 0; q < 3; q++) {
      a = TAU * q / 3 + Math.PI / 2; c = Math.cos(a) * 0.58; s = Math.sin(a) * 0.58; var O = function (z, k) { var o = [], m; for (m = 0; m < 8; m++) o.push([c + Math.cos(TAU * (m + 0.5) / 8) * k, s + Math.sin(TAU * (m + 0.5) / 8) * k, z]); return o; };
      f = b.loft([[[c, s, -0.72]], O(-0.9, 0.09), O(-1.05, 0.14), O(-1.55, 0.155), O(-1.68, 0.12)], [HULL, MID, EDGE, P3]); b.deco(f, b.f.length, 90 + q, { h: 0.016, min: 0.07, p: 0.9, li: RED });
      b.rod([c * 0.5, s * 0.5, -1.2], [c * 0.86, s * 0.86, -1.24], 0.08, EDGE); b.rod([c * 0.5, s * 0.5, -1.4], [c * 0.86, s * 0.86, -1.44], 0.06, DARK); b.nozzle(c, s, -1.66, 0.14, 0.18, HOT); b.g.push([b.p(c, s, -1.86), 0.36, '#ff9a5a', -1]);
      a += Math.PI / 3; c = Math.cos(a); s = Math.sin(a); b.rod([c * 0.36, s * 0.36, -1.2], [c * 0.78, s * 0.78, -1.5], 0.03, STEEL); b.rod([c * 0.13, s * 0.13, 1.7], [c * 0.26, s * 0.26, 1.42], 0.022, STEEL);
    }
    b.nozzle(0, 0, -1.6, 0.24, 0.16, HOT); b.g.push([b.p(0, 0, 2.28), 0.14, col, 1], [b.p(0, 0, -1.78), 0.5, '#ff9a5a', -1]); return b.skin(330);
  };
  /* ---------- HETMAN ---------- */
  M.hetman.make = function () {
    var b = new B(), i, k, s, y, z, f, n, d, h, A = S([212, 152, 52]), A1 = S([236, 188, 96]), A2 = S([124, 106, 96]), A3 = S([74, 68, 78]), K = S([44, 36, 44]), R = S([212, 140, 255]), R2 = S([244, 222, 255]), LI = S([255, 226, 150]), VI = S([190, 120, 255]), col = '#b98aff';
    /* belka o przekroju szesciokata wzdluz osi x: promienie h (w pionie) i w (w glab) */
    function bar(x0, x1, y, z, w, h, cols, d) { function q(x) { var o = [], m, a; for (m = 0; m < 6; m++) { a = TAU * m / 6; o.push([x, y + Math.sin(a) * h * 1.15, z + Math.cos(a) * w * 1.08]); } return o; } var f = b.f.length; b.loft([q(x0), q(x0 + (x1 - x0) * 0.35), q(x0 + (x1 - x0) * 0.65), q(x1)], cols || [A, A2, A, A3], null, d); return f; }
    /* ramka: cztery scianki ze skosem, w srodku pusto; przod ma obwodke swiatla, gdy li */
    function frame(x0, x1, hh, t, z0, z1, d, li, seed) {
      var xa = Math.min(x0, x1), xb = Math.max(x0, x1), e = 0.03, f = b.f.length, O = [], I = [], m, j, q, zz = [z1, z1 - e, z0 + e, z0], g = [e, 0, 0, e];
      for (m = 0; m < 4; m++) { O.push([[xa + g[m], -hh + g[m]], [xb - g[m], -hh + g[m]], [xb - g[m], hh - g[m]], [xa + g[m], hh - g[m]]].map(function (p) { return b.p(p[0], p[1], zz[m], d); })); I.push([[xa + t, -hh + t], [xb - t, -hh + t], [xb - t, hh - t], [xa + t, hh - t]].map(function (p) { return b.p(p[0], p[1], zz[m], d); })); }
      for (j = 0; j < 4; j++) { m = (j + 1) % 4; for (q = 0; q < 3; q++) { var F = b.face([O[q][j], O[q][m], O[q + 1][m], O[q + 1][j]], q === 1 ? j % 2 ? A : A2 : A1); b.out(F, O[0].concat(O[3])); F = b.face([I[q][j], I[q][m], I[q + 1][m], I[q + 1][j]], q === 1 ? K : A3); b.out(F, I[0].concat(I[3])); F.o = -F.o; }
        F = b.face([O[0][j], O[0][m], I[0][m], I[0][j]], A1); b.out(F, O[3]); if (li) b.plate(F, 0.16, 0.34, 0.84, 0.6, 0, li, true); else { b.plate(F, 0.1, 0.25, 0.42, 0.75, 0.012, A2); b.plate(F, 0.58, 0.25, 0.9, 0.75, 0.012, A2); } F = b.face([O[3][j], O[3][m], I[3][m], I[3][j]], A3); b.out(F, O[0]); }
      return f;
    }
    function crust(f, seed) { var i, r = L.rng(seed), q, F, Z; for (i = f; i < b.f.length; i++) { F = b.f[i]; if (F.i.length !== 4 || F.e || !F.o || F.k) continue; Z = b.size(F); if (Z[0] < 0.1 || Z[1] < 0.07) continue; q = r(); if (q < 0.3) b.plate(F, 0.12, 0.14, 0.88, 0.86, 0.014, q < 0.15 ? A1 : A2, false, A3); else if (q < 0.48) { b.plate(F, 0.16, 0.2, 0.84, 0.8, 0, K); b.plate(F, 0.26, 0.34, 0.5, 0.66, 0.018, A2, false, A3); b.plate(F, 0.62, 0.36, 0.76, 0.62, 0, LI, true); } else if (q < 0.64) for (k2 = 0; k2 < 3; k2++) b.plate(F, 0.18 + k2 * 0.23, 0.18, 0.3 + k2 * 0.23, 0.82, 0, K); else if (q < 0.74) b.plate(F, 0.24, 0.4, 0.76, 0.56, 0, LI, true); } }
    var k2;
    /* blok dowodzenia: kadlub, rdzen w gniezdzie, plaski mostek na gorze i kil na dole */
    function oct(w, h, z) { var c = 0.12; return [[-w, -h + c, z], [-w, h - c, z], [-w + c, h, z], [w - c, h, z], [w, h - c, z], [w, -h + c, z], [w - c, -h, z], [-w + c, -h, z]]; }
    f = b.f.length; b.loft([oct(0.33, 0.37, 0.28), oct(0.35, 0.39, 0.2), oct(0.35, 0.39, -0.18), oct(0.34, 0.37, -0.5), oct(0.24, 0.28, -0.68)], [A2, A, A3, A]); crust(f, 5);
    b.lathe(2, [[0.24, 0.31], [0.4, 0.3], [0.42, 0.26], [0.34, 0.24], [0.33, 0.2]], 16, [A3, A1, K, VI], [0, 0, 0, 1]); b.lathe(2, [[0.33, 0.2], [0.4, 0.18], [0.46, 0.12], [0.485, 0.05], [0.49, 0]], 16, [R, R, R2, R2], [1, 1, 1, 1]);
    f = b.f.length; b.slab(-0.5, 0.42, -0.46, 0.5, 0.48, 0.44, [A2, A1, A3, A, A, A]); b.slab(-0.34, 0.48, -0.34, 0.34, 0.56, 0.3, [A3, A2, A3, A1, A2, A2]); for (i = 0; i < 6; i++) b.slab(-0.29 + i * 0.1, 0.5, 0.3, -0.21 + i * 0.1, 0.54, 0.306, [LI, LI, LI, LI, LI, LI], [0, 1, 0, 0, 0, 0]); b.slab(-0.38, -0.5, -0.44, 0.38, -0.41, 0.4, [A2, A, A3, A2, A2, A2]); b.slab(-0.14, -0.6, -0.3, 0.14, -0.5, 0.16, [A3, A2, K, A3, A2, A2]);
    b.rod([0.1, 0.56, -0.1], [0.14, 0.94, -0.18], 0.022, STEEL); b.rod([0.05, 0.8, -0.15], [0.21, 0.8, -0.15], 0.016, STEEL); b.rod([-0.12, 0.56, 0.04], [-0.12, 0.72, 0.04], 0.03, A2); b.lathe(1, [[0.7, 0.02], [0.74, 0.09], [0.78, 0.12]], 8, [A1, A2], null, -0.12, 0, 0.04);
    for (k = 0; k < 2; k++) {
      s = k ? 1 : -1; d = [s * 0.3, 0, 0]; h = [s * 0.27, 0, -0.06];
      /* klapa rdzenia: gruba, z zebrami */
      f = b.f.length; b.loft([[[s * 0.005, -0.33, 0.5], [s * 0.005, 0.33, 0.5], [s * 0.005, 0.33, 0.56], [s * 0.005, -0.33, 0.56]], [[s * 0.2, -0.34, 0.5], [s * 0.2, 0.34, 0.5], [s * 0.2, 0.32, 0.58], [s * 0.2, -0.32, 0.58]], [[s * 0.33, -0.3, 0.46], [s * 0.33, 0.3, 0.46], [s * 0.33, 0.28, 0.53], [s * 0.33, -0.28, 0.53]]], [A3, A2, A1, A2], null, h); for (i = f; i < b.f.length; i++) if (b.f[i].i.length === 4 && b.f[i].o && (i - f) % 4 === 2) { b.plate(b.f[i], 0.1, 0.12, 0.9, 0.88, 0.012, A, false, A3); b.plate(b.f[i], 0.2, 0.44, 0.8, 0.56, 0.014, VI, true); }
      /* dwie pionowe ramy przy bloku */
      frame(s * 0.37, s * 0.68, 0.46, 0.09, -0.42, 0.46, null, null, 1); frame(s * 0.73, s * 0.86, 0.42, 0.04, -0.38, 0.42, null, null, 2);
      for (i = 0; i < 4; i++) b.rod([s * 0.5, -0.3 + i * 0.2, -0.2], [s * 0.5, -0.3 + i * 0.2, 0.3], 0.07, i % 2 ? VI : A3, i % 2 === 1);
      /* kratownica: cztery pasy, zastrzaly na krzyz, przewody w srodku */
      for (y = -1; y <= 1; y += 2) { for (z = -1; z <= 1; z += 2) { f = bar(s * 0.84, s * 1.68, y * 0.36, z * 0.3, 0.07, 0.055); for (i = f; i < b.f.length; i++) if ((i - f) % 6 === (y > 0 ? 1 : 4) && b.f[i].i.length === 4) b.plate(b.f[i], 0.1, 0.24, 0.9, 0.76, 0.01, i % 3 ? A1 : A2, false, A3); } f = b.f.length; b.slab(s * 0.88, y * 0.38, -0.24, s * 1.64, y * 0.33, 0.24, [A3, A2, K, A2, A3, A3]); crust(f, 20 + k * 4 + y); }
      for (z = -1; z <= 1; z += 2) { for (y = -1; y <= 1; y += 2) { b.rod([s * 0.88, 0, z * 0.3], [s * 1.26, y * 0.33, z * 0.3], 0.045, A1); b.rod([s * 1.26, y * 0.33, z * 0.3], [s * 1.64, 0, z * 0.3], 0.036, A2); } b.rod([s * 0.86, 0, z * 0.3], [s * 0.94, 0, z * 0.3], 0.11, A3); b.rod([s * 1.6, 0, z * 0.3], [s * 1.68, 0, z * 0.3], 0.1, A3); }
      b.rod([s * 0.34, 0, -0.02], [s * 1.7, 0, -0.02], 0.13, A3); for (i = 0; i < 5; i++) b.rod([s * (0.95 + i * 0.16), 0, -0.02], [s * (1 + i * 0.16), 0, -0.02], 0.18, i % 2 ? A2 : VI, i % 2 === 0); b.rod([s * 0.86, 0.16, -0.12], [s * 1.68, 0.16, -0.12], 0.04, STEEL); b.rod([s * 0.86, -0.16, 0.08], [s * 1.68, -0.16, 0.08], 0.04, STEEL);
      f = b.f.length; b.slab(s * 1.66, -0.4, -0.36, s * 1.82, 0.4, 0.38, [A2, A, A3, A1, A, A2]); crust(f, 40 + k); for (i = -1; i <= 1; i++) b.slab(s * 1.7, i * 0.2 - 0.05, 0.38, s * 1.78, i * 0.2 + 0.05, 0.386, [LI, LI, LI, LI, LI, LI], [0, 1, 0, 0, 0, 0]);
      /* wysiegnik: tuleja na stale, tloczyska wysuwaja sie z gondola */
      for (y = -1; y <= 1; y += 2) { b.rod([s * 1.8, y * 0.1, 0], [s * 1.94, y * 0.1, 0], 0.11, A3); b.rod([s * 1.72, y * 0.1, 0], [s * 2.06, y * 0.1, 0], 0.06, STEEL, false, [0, 0, 0], d); }
      /* gondola: rama z emiterem i silnikiem */
      f = frame(s * 2.04, s * 2.62, 0.33, 0.1, -0.44, 0.42, d, VI, 3); n = b.f.length; for (i = f; i < n; i++) if (b.f[i].i.length === 4 && !b.f[i].k && b.f[i].o) { z = b.size(b.f[i]); if (z[0] > 0.3 && z[1] > 0.3) { b.plate(b.f[i], 0.12, 0.2, 0.46, 0.8, 0.016, A2, false, A3); b.plate(b.f[i], 0.56, 0.24, 0.88, 0.5, 0, K); b.plate(b.f[i], 0.56, 0.6, 0.88, 0.74, 0, LI, true); } }
      n = b.vv.length / 6; b.lathe(2, [[-0.4, 0.17], [-0.3, 0.2], [0.14, 0.2], [0.18, 0.15], [0.24, 0.13], [0.3, 0.06], [0.31, 0]], 12, [A3, K, A2, VI, R, R2], [0, 0, 0, 1, 1, 1], s * 2.33, 0, 0); for (i = n * 6; i < b.vv.length; i += 6) b.vv[i + 3] = d[0]; for (i = 0; i < 4; i++) { z = TAU * (i + 0.5) / 4; b.rod([s * 2.33 + Math.cos(z) * 0.18, Math.sin(z) * 0.18, 0], [s * 2.33 + Math.cos(z) * 0.3, Math.sin(z) * 0.3, 0], 0.05, A3, false, d); }
      b.nozzle(s * 2.33, 0, -0.38, 0.19, 0.18, HOT, d); b.rod([s * 2.62, 0.2, -0.1], [s * 2.86, 0.26, -0.2], 0.02, STEEL, false, d); b.g.push([b.p(s * 2.33, 0, 0.36, d), 0.26, col, 1], [b.p(s * 2.33, 0, -0.6, d), 0.44, '#ff9a5a', -1], [b.p(s * 2.87, 0.26, -0.2, d), 0.08, '#ff5a5a', 0]);
      b.nozzle(s * 0.14, 0.02, -0.66, 0.12, 0.16, HOT);
    }
    b.g.push([b.p(0, 0, 0.56), 0.34, col, 1], [b.p(0, 0.02, -0.84), 0.55, '#ff9a5a', -1]); return b.skin(105);
  };
  /* ---------- STACJA ---------- */
  M.stacja.make = function () {
    var b = new B(), i, j, k, a, c, s, f, n, N = 28, W = S([222, 230, 240]), G = S([150, 164, 182]), G2 = S([184, 196, 212]), BL = S([38, 78, 148]), B2 = S([54, 100, 176]), LI = S([176, 232, 255]), P = [], A0;
    f = b.f.length; b.lathe(1, [[-1.38, 0], [-1.3, 0.05], [-1.26, 0.14], [-0.98, 0.16], [-0.94, 0.21], [-0.84, 0.21], [-0.8, 0.17], [-0.52, 0.2], [-0.46, 0.35], [-0.3, 0.38], [-0.26, 0.35], [-0.1, 0.35], [-0.06, 0.39], [0.06, 0.39], [0.1, 0.35], [0.26, 0.35], [0.3, 0.38], [0.44, 0.35], [0.5, 0.22], [0.72, 0.17], [0.76, 0.22], [0.86, 0.22], [0.9, 0.15], [1.08, 0.13], [1.12, 0.05]], 16,
      [RED, G, W, G, G2, G, W, G, W, G, G2, G, LI, G, G2, G, W, G, W, G, G2, G, W, G], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]); n = b.f.length;
    for (i = f; i < n; i++) { k = Math.floor((i - f) / 16); if (k === 10 || k === 14) { if (i % 2) b.plate(b.f[i], 0.2, 0.3, 0.8, 0.66, 0, (i * 7) % 5 ? LI : AMB, true); } else if (k === 2 || k === 6 || k === 18) { if (i % 3 === 0) for (j = 0; j < 3; j++) b.plate(b.f[i], 0.3, 0.16 + j * 0.27, 0.7, 0.28 + j * 0.27, 0, (i + j) % 4 ? LI : AMB, true); else if (i % 3 === 1) b.plate(b.f[i], 0.14, 0.2, 0.86, 0.8, 0.014, G2); } else if ((k === 9 || k === 16 || k === 20 || k === 4) && i % 2) b.plate(b.f[i], 0.16, 0.2, 0.84, 0.8, 0.02, G2); }
    /* pierscien z oknami i dokami */
    for (i = 0; i < N; i++) { a = TAU * i / N; c = Math.cos(a); s = Math.sin(a); P.push([[1.16, -0.1], [1.2, -0.14], [1.37, -0.14], [1.43, -0.08], [1.43, 0.08], [1.37, 0.14], [1.2, 0.14], [1.16, 0.1]].map(function (q) { return b.p(c * q[0], q[1], s * q[0]); })); }
    for (i = 0; i < N; i++) { j = (i + 1) % N; for (k = 0; k < 8; k++) { n = (k + 1) % 8; f = b.face([P[i][k], P[j][k], P[j][n], P[i][n]], k === 3 ? (i % 7 === 3 ? LI : G2) : k === 7 ? G : (i + k) % 2 ? W : G2, k === 3 && i % 7 === 3); b.out(f, P[i].concat(P[j]));
      if (k === 3 && i % 7 !== 3) { b.plate(f, 0.06, 0.16, 0.94, 0.84, 0, DARK); for (n = 0; n < 3; n++) b.plate(f, 0.14 + n * 0.28, 0.34, 0.32 + n * 0.28, 0.66, 0, (i * 5 + n) % 6 ? LI : AMB, true); } else if (k === 5 || k === 1) { if (i % 2) b.plate(f, 0.16, 0.2, 0.84, 0.8, 0.018, G); else { b.plate(f, 0.2, 0.3, 0.8, 0.42, 0, PIT); b.plate(f, 0.2, 0.56, 0.8, 0.68, 0, PIT); } } else if (k === 7 && i % 2) b.plate(f, 0.3, 0.35, 0.7, 0.65, 0, LI, true); } }
    for (i = 0; i < 4; i++) { /* szprychy: tunele z zebrami */
      a = TAU * i / 4 + TAU / 56; c = Math.cos(a); s = Math.sin(a); var Q = function (r, w) { return [[c * r - s * w, -w, s * r + c * w], [c * r - s * w, w, s * r + c * w], [c * r + s * w, w, s * r - c * w], [c * r + s * w, -w, s * r - c * w]]; }; f = b.loft([Q(0.33, 0.06), Q(0.5, 0.045), Q(0.74, 0.045), Q(0.98, 0.045), Q(1.18, 0.06)], [G2, W, G, W]); for (k = f; k < b.f.length; k++) if (b.f[k].i.length === 4 && b.f[k].o) b.plate(b.f[k], 0.3, 0.3, 0.7, 0.44, 0, k % 3 ? PIT : LI, !(k % 3));
      a += TAU / 8; c = Math.cos(a); s = Math.sin(a); b.rod([c * 1.42, 0, s * 1.42], [c * 1.62, 0, s * 1.62], 0.07, G2); b.rod([c * 1.58, 0, s * 1.58], [c * 1.66, 0, s * 1.66], 0.12, DARK); b.g.push([b.p(c * 1.68, 0, s * 1.68), 0.1, i % 2 ? '#5affa0' : '#ff5a5a', 0]); b.g.push([b.p(c * 1.4, 0.15, s * 1.4), 0.09, '#4fd2ff', 0]);
    }
    for (i = 0; i < 2; i++) { /* skrzydla ogniw: ramy i cele */
      s = i ? 1 : -1; b.rod([0, 0.88, 0], [s * 1.86, 0.88, 0], 0.035, STEEL);
      for (j = 0; j < 2; j++) { var x0 = 0.3 + j * 0.78, x1 = 1 + j * 0.78; f = b.face([b.p(s * x0, 1, 0.26), b.p(s * x1, 1, 0.26), b.p(s * x1, 0.76, -0.28), b.p(s * x0, 0.76, -0.28)], G); for (k = 0; k < 5; k++) for (n = 0; n < 4; n++) b.plate(f, 0.025 + k * 0.195, 0.03 + n * 0.243, 0.19 + k * 0.195, 0.243 + n * 0.243, 0, (k + n) % 2 ? BL : B2).nt = true; b.rod([s * (x0 + 0.35), 0.88, 0], [s * (x0 + 0.35), 0.72, 0], 0.03, STEEL); }
    }
    b.rod([0, 1.1, 0], [0, 1.66, 0], 0.028, STEEL); b.rod([-0.12, 1.3, 0], [0.12, 1.3, 0], 0.018, STEEL); b.rod([0, 1.42, -0.08], [0, 1.42, 0.08], 0.016, STEEL); b.rod([0.15, 0.98, 0.1], [0.34, 1.2, 0.24], 0.024, STEEL); b.lathe(1, [[1.18, 0.02], [1.22, 0.1], [1.27, 0.13]], 8, [W, G], null, 0.34, 0, 0.24);
    b.rod([0, -1.34, 0], [0, -1.6, 0], 0.03, STEEL); b.g.push([b.p(0, 1.68, 0), 0.17, '#ff5a5a', 0], [b.p(0, -1.62, 0), 0.1, '#4fd2ff', 0]); return b.skin(210);
  };
  /* ---------- baza: reaktor i wieza ---------- */
  M.reaktor.make = function () {
    var b = new B(), i, a, c, s, f, n, k, O = S([255, 136, 66]), C2 = S([128, 138, 156]);
    f = b.f.length; b.lathe(1, [[0, 1.02], [0.1, 1.02], [0.14, 0.94], [0.26, 0.92], [0.32, 0.64], [0.5, 0.58], [0.54, 0.5], [0.78, 0.5], [0.8, 0.55], [0.86, 0.55], [0.88, 0.5], [1.12, 0.5], [1.14, 0.55], [1.2, 0.55], [1.22, 0.5], [1.44, 0.5], [1.48, 0.6], [1.58, 0.72], [1.66, 0.72], [1.84, 0.64], [1.92, 0.5], [2.1, 0.34], [2.14, 0.16], [2.5, 0.05], [2.54, 0]], 12,
      [DARK, EDGE, C2, DARK, MID, DARK, O, DARK, EDGE, DARK, O, DARK, EDGE, DARK, O, DARK, C2, EDGE, HULL, EDGE, MID, DARK, STEEL, DARK], [0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]); n = b.f.length;
    for (i = f; i < n; i++) { k = Math.floor((i - f) / 12); if (k === 2) b.plate(b.f[i], 0.12, 0.25, 0.5, 0.75, 0, i % 2 ? AMB : PIT, i % 2); if (k === 4 && i % 2) b.plate(b.f[i], 0.2, 0.2, 0.8, 0.8, 0.04, C2); if (k === 18) { if (i % 2) b.plate(b.f[i], 0.2, 0.3, 0.8, 0.7, 0, PIT); else b.plate(b.f[i], 0.2, 0.2, 0.8, 0.8, 0.03, MID); } if (k === 20 && i % 3 === 0) b.plate(b.f[i], 0.3, 0.3, 0.7, 0.6, 0, AMB, true); }
    for (i = 0; i < 4; i++) { a = TAU * i / 4 + 0.4; c = Math.cos(a); s = Math.sin(a); b.rod([c * 0.92, 0.1, s * 0.92], [c * 0.84, 1.06, s * 0.84], 0.12, C2); b.rod([c * 0.84, 1.06, s * 0.84], [c * 0.7, 1.72, s * 0.7], 0.1, MID); b.rod([c * 0.845, 1, s * 0.845], [c * 0.52, 1, s * 0.52], 0.06, DARK); a += TAU / 8; c = Math.cos(a); s = Math.sin(a); b.rod([c * 1, 0.06, s * 1], [c * 1.34, 0.02, s * 1.34], 0.1, EDGE); }
    b.g.push([b.p(0, 1, 0), 1.35, '#ff7a3c', 0], [b.p(0, 2.56, 0), 0.16, '#ff5a5a', 0]); return b.skin(150);
  };
  M.wieza.make = function () {
    var b = new B(), i, a, f, n, k;
    f = b.f.length; b.lathe(1, [[0, 0.8], [0.1, 0.8], [0.14, 0.66], [0.34, 0.58], [0.38, 0.5], [0.9, 0.38], [0.94, 0.44], [1.04, 0.44], [1.08, 0.34], [1.16, 0.34]], 10, [DARK, EDGE, MID, DARK, EDGE, DARK, HULL, DARK, PIT], null); n = b.f.length; for (i = f; i < n; i++) { k = Math.floor((i - f) / 10); if (k === 4) { if (i % 2) b.plate(b.f[i], 0.2, 0.14, 0.8, 0.5, 0.03, MID); else for (a = 0; a < 3; a++) b.plate(b.f[i], 0.28, 0.2 + a * 0.2, 0.72, 0.28 + a * 0.2, 0, a === 1 ? RED : PIT, a === 1); } }
    f = b.loft([hex(0, 1.44, 0.62, 0.34, 0.16, 0.6), hex(0, 1.44, 0.3, 0.52, 0.26, 0.66), hex(0, 1.46, -0.36, 0.56, 0.28, 0.66), hex(0, 1.44, -0.66, 0.4, 0.2, 0.6)], two(HULL, MID, EDGE)); b.deco(f, b.f.length, 15, { h: 0.04, min: 0.14, p: 1, li: RED });
    for (i = -1; i <= 1; i += 2) { b.rod([i * 0.22, 1.44, 0.5], [i * 0.22, 1.5, 1.44], 0.11, STEEL); b.rod([i * 0.22, 1.455, 0.62], [i * 0.22, 1.47, 0.86], 0.17, DARK); b.rod([i * 0.22, 1.49, 1.28], [i * 0.22, 1.5, 1.46], 0.16, EDGE); b.g.push([b.p(i * 0.22, 1.5, 1.48), 0.26, '#ff5a5a', 0]); }
    b.rod([0.3, 1.7, -0.3], [0.34, 2.2, -0.4], 0.03, STEEL); return b.skin(150);
  };
})(window.L);

/* Dzwiek: wszystko syntezowane w kodzie (zero plikow), muzyka z wlasnego sekwencera */
(function (L) {
  'use strict';
  var AC = window.AudioContext || window.webkitAudioContext, ac = null, master, sfxBus, musBus, buf = {}, unlocked = false;
  var A = L.audio = { mood: 'menu' };

  function make(name, dur, fn) {
    var sr = 22050, n = Math.floor(sr * dur), b = ac.createBuffer(1, n, sr), d = b.getChannelData(0), i;
    for (i = 0; i < n; i++) d[i] = fn(i / sr, i / n);
    buf[name] = b;
  }
  function build() {
    var lp = 0, ph = 0, r = Math.random;
    function noise(k) { lp += (r() * 2 - 1 - lp) * k; return lp; }
    function osc(f) { ph += f / 22050; return Math.sin(ph * L.TAU); }
    make('lance', 0.15, function (t, q) { var w = osc(2100 * Math.pow(1 - q, 2.4) + 180); return (w * 0.45 + (w > 0 ? 0.16 : -0.16)) * Math.pow(1 - q, 1.5) * 0.55; }); ph = 0;
    make('hit', 0.12, function (t, q) { return (noise(0.5) * 0.9 + osc(420 - 240 * q) * 0.3) * Math.pow(1 - q, 2); }); ph = 0;
    make('boom', 0.9, function (t, q) { return (noise(0.24 * (1 - q) + 0.02) * 1.9 + osc(92 - 58 * q) * 0.5) * Math.pow(1 - q, 2.1); }); ph = 0;
    make('big', 2.2, function (t, q) { return (noise(0.16 * (1 - q) + 0.012) * 2.4 + osc(62 - 36 * q) * 0.6) * Math.pow(1 - q, 1.7); }); ph = 0;
    make('flare', 0.5, function (t, q) { return (osc(150 + 90 * Math.sin(t * 70)) * 0.35 + noise(0.45 * (1 - q) + 0.05) * 0.6) * Math.sin(Math.PI * Math.pow(q, 0.3)) * 0.85; }); ph = 0;
    make('hurt', 0.35, function (t, q) { return (noise(0.35) + osc(130 - 70 * q) * 0.7) * Math.pow(1 - q, 1.5) * 0.9; }); ph = 0;
    make('shield', 0.3, function (t, q) { return (osc(620 + 200 * Math.sin(t * 90)) * 0.35) * Math.pow(1 - q, 1.6); }); ph = 0;
    make('spit', 0.22, function (t, q) { return (osc(300 + 260 * Math.sin(t * 160)) * 0.4 + noise(0.2) * 0.3) * Math.pow(1 - q, 1.4) * 0.6; }); ph = 0;
    make('ui', 0.07, function (t, q) { return osc(880) * 0.3 * Math.pow(1 - q, 2); }); ph = 0;
    make('ok', 0.3, function (t, q) { return osc(q < 0.35 ? 587 : 880) * 0.28 * Math.pow(1 - (q < 0.35 ? q / 0.35 * 0.5 : (q - 0.35) / 0.65), 1.5); }); ph = 0;
    make('no', 0.2, function (t, q) { return (osc(170) > 0 ? 0.16 : -0.16) * (1 - q); }); ph = 0;
    make('alarm', 0.55, function (t, q) { return osc(q < 0.5 ? 740 : 554) * 0.26 * Math.pow(1 - (q % 0.5) * 2, 0.7); }); ph = 0;
    make('overheat', 0.6, function (t, q) { return noise(0.7) * 0.5 * Math.pow(1 - q, 1.3); }); ph = 0;
    make('jump', 1.6, function (t, q) { return (osc(60 + 540 * q * q * q) * 0.34 + noise(0.05 + 0.4 * q) * 0.45 * q) * Math.min(1, t * 6) * (q > 0.93 ? (1 - q) / 0.07 : 1); }); ph = 0;
    make('arrive', 0.8, function (t, q) { return (osc(520 - 420 * q) * 0.3 + noise(0.3 * (1 - q)) * 0.6) * Math.pow(1 - q, 1.8); }); ph = 0;
    make('beam', 0.6, function (t, q) { var w = osc(74 + 5 * Math.sin(t * 52)); return ((w > 0 ? 0.24 : -0.24) + w * 0.3 + noise(0.3) * 0.34) * Math.sin(Math.PI * Math.pow(q, 0.6)); }); ph = 0;
    make('tik', 0.09, function (t, q) { return (osc(1750 - 500 * q) * 0.5 + osc(310) * 0.3 + (r() * 2 - 1) * 0.3 * Math.pow(1 - q, 9)) * Math.pow(1 - q, 5); }); ph = 0;
    make('kick', 0.16, function (t, q) { return osc(120 - 84 * Math.sqrt(q)) * 0.8 * Math.pow(1 - q, 1.6); });
    make('hat', 0.05, function (t, q) { return (r() * 2 - 1) * 0.25 * Math.pow(1 - q, 3); });
    make('tom', 0.24, function (t, q) { return osc(190 - 90 * q) * 0.5 * Math.pow(1 - q, 2); });
  }
  /* dlugie, ciezkie dzwieki nalotu powstaja dopiero przy wejsciu do bazy, zeby nie opoznialy pierwszego dotkniecia */
  A.more = function () {
    if (!ac || buf.blast) return; var lp = 0, l2 = 0, ph = 0, r = Math.random;
    function low(name, dur, fn) { /* niskie dzwieki liczone co druga probke: dwa razy szybciej na starym telefonie */
      var n = Math.floor(22050 * dur), b = ac.createBuffer(1, n, 22050), d = b.getChannelData(0), i, v, p = 0; for (i = 0; i < n; i += 2) { v = fn(i / 22050, i / n); d[i] = (p + v) / 2; if (i + 1 < n) d[i + 1] = v; p = v; } buf[name] = b;
    }
    low('blast', 3.6, function (t, q) { var n = r() * 2 - 1, e = Math.pow(1 - q, 1.6); lp += (n - lp) * (0.5 * Math.exp(-t * 3.2) + 0.028); l2 += (lp - l2) * 0.5; ph += (24 + 62 * Math.exp(-t * 2.6)) / 11025; return Math.max(-0.95, Math.min(0.95, ((l2 * (2.6 + 1.6 * Math.exp(-t * 2)) * (0.8 + 0.2 * Math.sin(t * 23)) + Math.sin(ph * L.TAU) * 0.75) * e + n * 0.5 * Math.exp(-t * 26)) * Math.min(1, t * 400))); });
    lp = l2 = ph = 0;
    low('cofka', 1.8, function (t, q) { lp += (r() * 2 - 1 - lp) * (0.06 + 0.5 * q * q); ph += (70 + 900 * q * q + 60 * Math.sin(t * 34)) / 11025; return (Math.sin(ph * L.TAU) * 0.26 + lp * 0.8 * q) * Math.min(1, t * 5) * (q > 0.95 ? (1 - q) / 0.05 : 1); }); /* tasma puszczona wstecz */
    lp = l2 = ph = 0;
    low('rumble', 1.9, function (t, q) { lp += (r() * 2 - 1 - lp) * 0.07; ph += (37 + 5 * Math.sin(t * 9)) / 11025; return (lp * 2.9 * (0.75 + 0.25 * Math.sin(t * 31)) + Math.sin(ph * L.TAU) * 0.22) * Math.sin(Math.PI * Math.pow(q, 0.55)); });
  };
  A.start = function () {
    if (!AC) return;
    if (!ac) {
      try {
        ac = new AC(); master = ac.createGain(); sfxBus = ac.createGain(); musBus = ac.createGain();
        var comp = ac.createDynamicsCompressor ? ac.createDynamicsCompressor() : null;
        sfxBus.connect(master); musBus.connect(master);
        if (comp) { var lim = ac.createGain(); lim.gain.value = 0.88; master.connect(comp); comp.connect(lim); lim.connect(ac.destination); } else master.connect(ac.destination);
        A.vol(); build();
      } catch (e) { ac = null; AC = null; return; }
    }
    if (ac.state && ac.state !== 'running' && ac.resume) { try { var p = ac.resume(); if (p && p['catch']) p['catch'](function () {}); } catch (e2) { /* stare API */ } }
    if (!unlocked) { /* iOS wymaga odtworzenia czegos w obsludze dotyku */
      var s = ac.createBufferSource(); s.buffer = buf.ui; var g = ac.createGain(); g.gain.value = 0.0001; s.connect(g); g.connect(ac.destination); s.start(0);
      unlocked = true; next = ac.currentTime + 0.1;
    }
  };
  A.vol = function () { if (ac) { sfxBus.gain.value = L.opt.sfx; musBus.gain.value = L.opt.music * 0.5; master.gain.value = 0.81; } };
  A.pause = function (on) { if (!ac || !ac.suspend) { A.muted = on; return; } A.muted = on; try { var p = on ? ac.suspend() : ac.resume(); if (p && p['catch']) p['catch'](function () {}); } catch (e) { /* stare API */ } };
  var lastT = {};
  A.play = function (name, vol, rate) {
    if (!ac || !unlocked || A.muted || !buf[name] || L.opt.sfx <= 0) return;
    var t = ac.currentTime;
    if (lastT[name] && t - lastT[name] < 0.035) return;
    lastT[name] = t;
    var s = ac.createBufferSource(), g = ac.createGain();
    s.buffer = buf[name]; s.playbackRate.value = (rate || 1) * (0.96 + Math.random() * 0.08); g.gain.value = vol === undefined ? 1 : vol;
    s.connect(g); g.connect(sfxBus); s.start(0);
  };

  /* ---------- muzyka: wlasna kompozycja, generowana z ziarna ---------- */
  var MOOD = {
    menu: { bpm: 88, root: 33, ch: [[0, 7, 12, 19], [0, 5, 12, 17], [-4, 3, 8, 15], [-2, 5, 14, 17]], arp: 0.62, bass: 1, drum: 0, seed: 19, lead: 900 },
    won: { bpm: 112, root: 36, ch: [[0, 7, 12, 16], [5, 12, 17, 21], [-3, 4, 9, 16], [7, 14, 19, 23]], arp: 0.95, bass: 1, drum: 1, seed: 23, lead: 2100 },
    zegar: { bpm: 60, root: 29, ch: [[0, 7, 12, 15], [0, 6, 12, 15], [1, 8, 13, 16], [0, 7, 12, 14]], arp: 0.12, bass: 1, drum: 0, seed: 31, lead: 700 },
    map: { bpm: 100, root: 35, ch: [[0, 7, 14, 19], [3, 10, 15, 22], [1, 8, 13, 20], [-2, 5, 12, 17]], arp: 0.72, bass: 2, drum: 0, seed: 41, lead: 1200 },
    combat: { bpm: 134, root: 33, ch: [[0, 7, 12, 15], [0, 8, 13, 15], [3, 10, 12, 19], [-2, 6, 10, 17]], arp: 0.85, bass: 3, drum: 1, seed: 67, lead: 1900 },
    base: { bpm: 144, root: 31, ch: [[0, 7, 12, 18], [1, 8, 13, 16], [0, 6, 12, 15], [4, 11, 13, 16]], arp: 0.8, bass: 3, drum: 2, seed: 83, lead: 2300 }
  };
  var next = 0, step = 0, cur = 'menu', pat = null;
  function pattern(m) {
    var r = L.rng(MOOD[m].seed), a = [], i;
    for (i = 0; i < 32; i++) a.push(r() < MOOD[m].arp ? Math.floor(r() * 4) + (r() < 0.3 ? 4 : 0) : -1);
    return a;
  }
  function hz(n) { return 440 * Math.pow(2, (n - 69) / 12); }
  function note(type, n, t, dur, vol, cut) {
    var o = ac.createOscillator(), g = ac.createGain(), f = null;
    o.type = type; o.frequency.value = hz(n);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.9, dur * 0.25)); g.gain.linearRampToValueAtTime(0.0001, t + dur);
    if (cut) { f = ac.createBiquadFilter(); try { f.type = 'lowpass'; } catch (e) { f.type = 0; } f.frequency.value = cut; o.connect(f); f.connect(g); } else o.connect(g);
    g.connect(musBus); o.start(t); o.stop(t + dur + 0.05);
  }
  function pluck(n, t, vol, cut) { /* krotki syntezator z opadajacym filtrem */
    var o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
    o.type = 'square'; o.frequency.value = hz(n); try { f.type = 'lowpass'; } catch (e) { f.type = 0; } f.Q.value = 5;
    f.frequency.setValueAtTime(cut, t); f.frequency.exponentialRampToValueAtTime(220, t + 0.2);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    o.connect(f); f.connect(g); g.connect(musBus); o.start(t); o.stop(t + 0.3);
  }
  function drum(name, t, v) { var s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf[name]; g.gain.value = v; s.connect(g); g.connect(musBus); s.start(t); }
  A.tick = function () {
    if (!ac || !unlocked || A.muted || L.opt.music <= 0) return;
    if (ac.state && ac.state !== 'running') return;
    if (next < ac.currentTime - 0.3) next = ac.currentTime + 0.05;
    while (next < ac.currentTime + 0.25) {
      if (A.mood !== cur && step % 4 === 0) { cur = A.mood; pat = null; step = 0; }
      if (!pat) pat = pattern(cur);
      var m = MOOD[cur], d = 60 / m.bpm / 4, bar = Math.floor(step / 16) % m.ch.length, s16 = step % 16, c = m.ch[bar], i;
      if (s16 === 0) for (i = 0; i < 3; i++) note('sawtooth', m.root + 12 + c[i], next, d * 17, m.drum ? 0.045 : 0.085, cur === 'menu' ? 520 : 700);
      if (m.bass === 1 && s16 % 8 === 0) note('triangle', m.root + c[0], next, d * 6, 0.34);
      if (m.bass === 2 && s16 % 4 === 2) note('sawtooth', m.root + c[0], next, d * 1.6, 0.27, 300);
      if (m.bass === 3 && s16 % 4 !== 0) note('sawtooth', m.root + c[0] + (s16 === 11 ? 12 : 0), next, d * 0.95, 0.17, 420);
      var a = pat[step % 32];
      if (a >= 0) pluck(m.root + 24 + c[a % 4] + (a > 3 ? 12 : 0), next, m.drum ? 0.05 : 0.095, m.lead);
      if (m.drum) {
        if (s16 % 4 === 0 || (m.drum === 2 && s16 === 14)) drum('kick', next, 0.55);
        if (s16 % 4 === 2) drum('hat', next, 0.4);
        if (s16 === 4 || s16 === 12) drum('tom', next, 0.32);
      }
      step++; next += d;
    }
  };
})(window.L);

/* Sterowanie: dotyk (plywajacy drazek), klawiatura, mysz, pad. Jeden wspolny stan dla gry. */
(function (L) {
  'use strict';
  var I = L.inp = { x: 0, y: 0, fire: false, boost: false, flare: false, map: false, pause: false, target: false, ok: false, back: false, nav: 0, mode: 'touch', steer: false };
  var V = L.view, keys = {}, edges = {}, ptr = {}, stick = null, mouse = { x: 0, y: 0, on: false, l: false, r: false }, canvas = null, freed = false;
  var pads = { fire: 0, boost: 0 }, padPrev = {};
  I.stick = null; I.taps = []; I.zones = []; I.flight = false; I.held = {};

  function edge(n) { edges[n] = true; }
  function zoneAt(x, y) {
    var i, z, best = null, bd = 1e9, d;
    for (i = 0; i < I.zones.length; i++) {
      z = I.zones[i]; d = Math.sqrt((x - z.x) * (x - z.x) + (y - z.y) * (y - z.y));
      if (d < z.r * 1.3 && d / z.r < bd) { bd = d / z.r; best = z; }
    }
    return best;
  }
  function down(id, x, y, touch) {
    L.audio.start();
    var p = ptr[id] = { x: x, y: y, x0: x, y0: y, kind: 'ui', zone: null };
    if (L.ui.hit(x, y)) { L.ui.press = L.ui.hit(x, y); return; }
    if (I.flight) {
      var z = touch ? zoneAt(x, y) : null;
      if (z) { p.kind = 'zone'; p.zone = z.id; if (z.id === 'flare') edge('flare'); return; }
      if (touch && !stick && x < V.W * 0.62) { p.kind = 'stick'; stick = p; }
    }
  }
  function move(id, x, y) { var p = ptr[id]; if (p) { p.x = x; p.y = y; } if (L.ui.drag) L.ui.drag(id, x, y); }
  function up(id, x, y) {
    var p = ptr[id]; if (!p) return;
    delete ptr[id];
    if (p === stick) stick = null;
    if (p.kind === 'ui') { var a = L.ui.hit(x, y); if (a && a === L.ui.hit(p.x0, p.y0)) { if (a === 'full') { L.audio.play('ui'); FS.toggle(); } else L.ui.click(a); } L.ui.press = null; }
    L.audio.start();
  }
  /* Pelny ekran na komputerze: kursor nie wyjezdza z gry. Przegladarka zgadza sie tylko prosto z klikniecia, dlatego przycisk 'full'
     obsluguje up(), a nie klatka. W locie dochodzi zlapanie myszy (I.grab), zeby nie uciekla na drugi monitor ani na pasek menu. */
  var FS = I.full = {
    can: function () { var d = document; return !!(d.documentElement && (d.fullscreenEnabled || d.webkitFullscreenEnabled)) && !('ontouchstart' in window && navigator.standalone !== undefined); }, /* iPad: przeciagniecie palcem w dol zamyka pelny ekran, wiec tam go nie ma */
    on: function () { return !!(document.fullscreenElement || document.webkitFullscreenElement); },
    toggle: function () {
      var d = document, e = d.documentElement, f = FS.on() ? d.exitFullscreen || d.webkitExitFullscreen : e.requestFullscreen || e.webkitRequestFullscreen, r; if (!f) return;
      try { r = f.call(FS.on() ? d : e); if (r && r.then) r.then(null, function () {}); } catch (x) {}
    }
  };
  function held() { return !!canvas && document.pointerLockElement === canvas; }
  function wants() { return I.flight && !L.paused.on && L.opt.mouse && FS.on(); }
  function grab() { var r; if (!canvas.requestPointerLock || held() || !wants()) return; try { r = canvas.requestPointerLock(); if (r && r.then) r.then(null, function () {}); } catch (x) {} }
  I.grab = { on: held, off: function () { if (held()) { freed = true; document.exitPointerLock(); } },
    draw: function () { var c, u = V.u; if (!held()) return; c = L.ctx; c.globalAlpha = 0.9; c.strokeStyle = '#d8f6ff'; c.lineWidth = 1.6 * u; c.beginPath(); c.arc(mouse.x, mouse.y, 6 * u, 0, L.TAU); c.stroke(); c.fillStyle = '#d8f6ff'; c.fillRect(mouse.x - u, mouse.y - u, 2 * u, 2 * u); c.globalAlpha = 1; } }; /* system chowa kursor, wiec gra rysuje wlasny */
  function exits() { if (!FS.on() && L.playing && L.playing()) L.pause(); } /* Esc zamyka pelny ekran: gra staje */
  function locks() { if (!held() && !freed && L.playing && L.playing() && FS.on()) L.pause(); freed = false; }
  I.reset = function () { keys = {}; ptr = {}; stick = null; mouse.l = mouse.r = false; edges = {}; };

  I.init = function (cv) {
    var passive = false, opts;
    try { opts = Object.defineProperty({}, 'passive', { get: function () { passive = true; return false; } }); window.addEventListener('test', null, opts); window.removeEventListener('test', null, opts); } catch (e) { passive = false; }
    var o = passive ? { passive: false } : false;
    function t(fn) {
      return function (e) {
        var i, c = e.changedTouches; I.mode = 'touch'; lastTouch = L.now();
        for (i = 0; i < c.length; i++) fn('t' + c[i].identifier, c[i].clientX, c[i].clientY, true);
        if (e.cancelable !== false) e.preventDefault();
      };
    }
    var lastTouch = -9999; canvas = cv;
    document.addEventListener('fullscreenchange', exits, false); document.addEventListener('webkitfullscreenchange', exits, false); document.addEventListener('pointerlockchange', locks, false);
    cv.addEventListener('touchstart', t(down), o);
    cv.addEventListener('touchmove', t(move), o);
    cv.addEventListener('touchend', t(up), o);
    cv.addEventListener('touchcancel', t(up), o);
    document.addEventListener('touchmove', function (e) { if (e.cancelable !== false) e.preventDefault(); }, o);
    document.addEventListener('gesturestart', function (e) { e.preventDefault(); }, o);
    cv.addEventListener('mousedown', function (e) {
      if (L.now() - lastTouch < 900) return;
      I.mode = 'mouse'; if (!held()) { mouse.x = e.clientX; mouse.y = e.clientY; }
      if (e.button === 2) { mouse.r = true; edge('flare'); } else {
        var onUi = L.ui.hit(mouse.x, mouse.y); down('m', mouse.x, mouse.y, false);
        if (!onUi) { mouse.l = true; grab(); }
      }
      e.preventDefault();
    }, false);
    window.addEventListener('mousemove', function (e) {
      if (L.now() - lastTouch < 900) return;
      var h = held(), nx = h ? L.clamp(mouse.x + (e.movementX || 0), 0, V.W) : e.clientX, ny = h ? L.clamp(mouse.y + (e.movementY || 0), 0, V.H) : e.clientY, d = Math.abs(nx - mouse.x) + Math.abs(ny - mouse.y);
      mouse.x = nx; mouse.y = ny;
      if (d > 2) { mouse.on = true; if (I.mode !== 'mouse' && d > 5) I.mode = 'mouse'; }
      move('m', nx, ny); L.ui.hover(nx, ny);
    }, false);
    window.addEventListener('mouseup', function (e) { if (e.button === 2) mouse.r = false; else { mouse.l = false; up('m', held() ? mouse.x : e.clientX, held() ? mouse.y : e.clientY); } }, false);
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); }, false);
    window.addEventListener('keydown', function (e) {
      var k = e.keyCode; if (e.metaKey || e.ctrlKey || e.altKey) return;
      L.audio.start(); I.mode = 'key'; mouse.on = false;
      if (!keys[k]) {
        if (k === 70 || k === 88) edge('flare');
        if (k === 77) edge('map');
        if (k === 80 || k === 27) { edge('pause'); edge('back'); }
        if (k === 84 || k === 9) edge('target');
        if (k === 13 || k === 32) edge('ok');
        if (k === 13 || k === 69) edge('act');
        if (k === 37) edge('left'); if (k === 39) edge('right'); if (k === 38) edge('up'); if (k === 40) edge('down');
      }
      keys[k] = true;
      if (k === 32 || k === 9 || k === 27 || (k >= 37 && k <= 40)) e.preventDefault();
    }, false);
    window.addEventListener('keyup', function (e) { keys[e.keyCode] = false; }, false);
    window.addEventListener('blur', function () { I.reset(); }, false);
  };

  function pad() {
    var g = null, l, i;
    if (!navigator.getGamepads) return null;
    try { l = navigator.getGamepads(); } catch (e) { return null; }
    for (i = 0; l && i < l.length; i++) if (l[i] && l[i].connected && l[i].axes.length >= 2) { g = l[i]; break; }
    return g;
  }
  function dz(v) { var a = Math.abs(v); return a < 0.16 ? 0 : (v > 0 ? 1 : -1) * (a - 0.16) / 0.84; }

  /* wolane raz na klatke, przed logika sceny */
  I.update = function () {
    if (held() && !wants()) I.grab.off();
    var x = 0, y = 0, fire = false, boost = false, k, g, r, d, i, heldFire = false, heldBoost = false;
    if (stick) {
      r = 46 * V.u; x = (stick.x - stick.x0) / r; y = (stick.y - stick.y0) / r; d = Math.sqrt(x * x + y * y);
      if (d > 1) { /* podstawa drazka idzie za kciukiem */
        stick.x0 += (x - x / d) * r; stick.y0 += (y - y / d) * r; x /= d; y /= d;
      }
    }
    I.stick = stick;
    for (k in ptr) if (ptr[k].kind === 'zone') {
      if (ptr[k].zone === 'fire') heldFire = true;
      if (ptr[k].zone === 'boost') heldBoost = true;
    }
    fire = heldFire; boost = heldBoost; I.held.fire = heldFire; I.held.boost = heldBoost;
    if (keys[37] || keys[65]) x -= 1; if (keys[39] || keys[68]) x += 1;
    if (keys[38] || keys[87]) y -= 1; if (keys[40] || keys[83]) y += 1;
    if (keys[32]) fire = true; if (keys[16]) boost = true;
    if (I.mode === 'mouse' && L.opt.mouse && I.flight && mouse.on && !x && !y) {
      r = Math.min(V.W, V.H) * 0.38; x = (mouse.x - V.cx) / r; y = (mouse.y - V.cy) / r; d = Math.sqrt(x * x + y * y);
      if (d < 0.1) { x = y = 0; } else { var n = Math.min(1, (d - 0.1) / 0.9); x = x / d * n; y = y / d * n; }
      I.mx = mouse.x; I.my = mouse.y;
    }
    if (mouse.l && I.flight) fire = true;
    g = pad();
    if (g) {
      var b = function (q) { return !!(g.buttons[q] && (g.buttons[q].pressed || g.buttons[q].value > 0.4)); };
      var ax = dz(g.axes[0]), ay = dz(g.axes[1]), any = ax || ay, names = { 0: 'ok', 1: 'back', 2: 'flare', 3: 'map', 9: 'pause', 5: 'flare', 4: 'target', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
      for (i in names) { var p = b(i); if (p && !padPrev[i]) { edge(names[i]); if (+i === 12) edge('act'); any = true; } padPrev[i] = p; }
      if (b(0) || b(7)) { fire = true; any = true; } if (b(6) || b(1)) { boost = true; any = true; }
      if (any) { I.mode = 'pad'; L.audio.start(); }
      if (!x && !y) { x = ax; y = ay; }
      if (!I.flight) { /* drazek jako krzyzak w menu */
        var s = ay < -0.5 ? 'up' : ay > 0.5 ? 'down' : ax < -0.5 ? 'left' : ax > 0.5 ? 'right' : '';
        if (s && s !== padPrev.ax) edge(s); padPrev.ax = s;
      }
    }
    d = Math.sqrt(x * x + y * y); if (d > 1) { x /= d; y /= d; }
    I.x = x; I.y = L.opt.invert ? -y : y; I.fire = fire; I.boost = boost;
    I.flare = !!edges.flare; I.map = !!edges.map; I.pause = !!edges.pause; I.target = !!edges.target; I.ok = !!edges.ok; I.back = !!edges.back; I.act = !!edges.act;
    I.up = !!edges.up; I.down = !!edges.down; I.left = !!edges.left; I.right = !!edges.right;
    edges = {};
  };
  /* wejscie sztuczne dla testow */
  I.inject = function (n) { edge(n); };
})(window.L);

/* Teksty PL / EN */
(function (L) {
  'use strict';
  var D = {
    sub: ['Ostatnia linia obrony układu Tarnin', 'Last line of defence in the Tarnin system'],
    play: ['NOWA GRA', 'NEW GAME'], cont: ['KONTYNUUJ', 'CONTINUE'], settings: ['USTAWIENIA', 'SETTINGS'], help: ['JAK GRAĆ', 'HOW TO PLAY'],
    diff0: ['Rekrut', 'Cadet'], diff1: ['Pilot', 'Pilot'], diff2: ['Weteran', 'Veteran'], diff: ['Poziom', 'Level'],
    back: ['WRÓĆ', 'BACK'], music: ['Muzyka', 'Music'], sfx: ['Efekty', 'Effects'], invert: ['Odwróć pion', 'Invert vertical'], assist: ['Pomoc w celowaniu', 'Aim assist'],
    prep: ['Przygotowuję lot', 'Preparing the flight'], engine: ['Rysowanie', 'Renderer'], e_auto: ['Auto', 'Auto'], e_webgl: ['WebGL', 'WebGL'], e_canvas: ['Canvas', 'Canvas (legacy)'],
    quality: ['Grafika', 'Graphics'], q_1: ['Auto', 'Auto'], q0: ['Oszczędna', 'Saver'], q1: ['Niska', 'Low'], q2: ['Średnia', 'Medium'], q3: ['Wysoka', 'High'], lang: ['Język', 'Language'], mouse: ['Sterowanie myszą', 'Mouse steering'],
    on: ['TAK', 'ON'], off: ['NIE', 'OFF'], offline: ['Gotowe do gry bez internetu', 'Ready to play offline'], offlineWait: ['Zapisuję grę na urządzeniu…', 'Saving the game to this device…'], updLoad: ['Pobieram nową wersję', 'Downloading the new version'], updInst: ['Instaluję nową wersję…', 'Installing the new version…'], updFail: ['Aktualizacja przerwana. Spróbuję później', 'Update interrupted. I will try again later'], updDone: ['Zaktualizowano do wersji', 'Updated to version'],
    raidCurl: ['Baza zwija się w tunel!', 'The base is curling into a tunnel!'], updReady: ['NOWA WERSJA GOTOWA', 'NEW VERSION READY'], updAsk: ['Uruchom grę ponownie, żeby w nią zagrać. Zapis zostaje.', 'Restart the game to play it. Your save is kept.'], updGo: ['URUCHOM PONOWNIE', 'RESTART NOW'], updNew: ['NOWA WERSJA: RESTART', 'NEW VERSION: RESTART'], updLater: ['PÓŹNIEJ', 'LATER'],
    credit: ['Inspirowane starą grą z ZX Spectrum', 'Inspired by an old ZX Spectrum game'], creditT: ['O GRZE: Kordon to samodzielna gra z własną nazwą, kodem, grafiką i dźwiękiem. Powstała z sentymentu do starej gry kosmicznej z ZX Spectrum. Nie jest związana z jej twórcami ani wydawcami. Nazwa ZX Spectrum należy do jej właściciela.', 'ABOUT: Kordon is an independent game with its own name, code, graphics and sound. It was made out of fondness for an old ZX Spectrum space game. It is not affiliated with its authors or publishers. The ZX Spectrum name belongs to its owner.'],
    best: ['Rekord', 'Best'], paused: ['PAUZA', 'PAUSED'], resume: ['GRAJ DALEJ', 'RESUME'], quit: ['DO MENU', 'MAIN MENU'], newConfirm: ['Zacząć od nowa? Zapis przepadnie.', 'Start over? Your save will be lost.'], yes: ['TAK, OD NOWA', 'YES, RESTART'], no: ['NIE', 'NO'],
    story: ['Układ Tarnin. Dowodzisz kordonem: jednym myśliwcem i garstką stacji między planetami a flotą Wektora.\n\nWektor to maszyny bez załóg. Ich eskadry bombardują miasta z orbity i nie negocjują. Przechwytuj je, uzupełniaj energię na stacjach i zniszcz bazy, zanim padnie ostatnie miasto.\n\nW radiu słychać czasem tykanie. Nikt nie wie skąd.', 'The Tarnin system. You are the cordon: one fighter and a handful of stations between the planets and the Vector fleet.\n\nVector ships carry no crews. Their squadrons bomb cities from orbit and never negotiate. Intercept them, restore energy at the stations and destroy their bases before the last city falls.\n\nSometimes the radio ticks. Nobody knows why.'],
    start: ['START', 'LAUNCH'], night: ['MISJA', 'MISSION'], skip: ['POMIŃ', 'SKIP'],
    w0: ['Oruna', 'Oruna'], w1: ['Sellen', 'Sellen'], w2: ['Talweg', 'Talweg'], w3: ['Karbon', 'Karbon'], d0: ['Stacja Alfa', 'Station Alpha'], d1: ['Stacja Beta', 'Station Beta'], n: ['Baza', 'Base'],
    lights: ['Miasta', 'Cities'], oil: ['ENERGIA', 'ENERGY'], shield: ['TARCZA', 'SHIELD'], hull: ['KADŁUB', 'HULL'], flares: ['TORPEDY', 'TORPEDOES'], ships: ['Statki', 'Ships'], score: ['Punkty', 'Score'],
    jump: ['SKOK', 'JUMP'], drift: ['DRYF', 'DRIFT'], dimB: ['ZACIEMNIJ', 'BLACKOUT'], litB: ['WŁĄCZ PRĄD', 'POWER UP'], dock: ['DOKUJ', 'DOCK'], raid: ['NALOT', 'RAID'], cockpit: ['KABINA', 'COCKPIT'], map: ['MAPA', 'MAP'], here: ['Jesteś tutaj', 'You are here'], cost: ['Energia', 'Energy'],
    threatNone: ['Spokój', 'All quiet'], threatEta: ['Eskadra za', 'Squadron in'], threatNow: ['BOMBARDOWANIE MIAST', 'CITIES UNDER FIRE'], dimmed: ['Zaciemniona: niewidoczna dla czujników, ale miasta słabną', 'Blacked out: hidden from sensors, but cities weaken'], dark: ['Miasta zniszczone', 'Cities destroyed'], lost: ['Zniszczona', 'Destroyed'], guards: ['Eskorta', 'Escort'], burnt: ['Zniszczona', 'Destroyed'], raidReady: ['Bez eskorty: można atakować', 'No escort: ready to strike'], queenHere: ['OKRĘT FLAGOWY ZENIT', 'FLAGSHIP ZENITH'], safeDock: ['Energia, torpedy i naprawa', 'Energy, torpedoes and repairs'], sec: ['s', 's'],
    e_launch: ['Eskadra leci na cel:', 'Squadron inbound:'], e_arrive: ['Atak na cel:', 'Under attack:'], e_dark: ['Stracone miasto:', 'City lost:'], e_wdark: ['Planeta stracona:', 'Planet lost:'], e_dock: ['Utracona:', 'Lost:'], e_nest: ['Baza zniszczona!', 'Base destroyed!'], e_clear: ['Eskadra rozbita:', 'Squadron broken:'], e_queen: ['Nadlatuje okręt flagowy Zenit!', 'Flagship Zenith inbound!'], e_guard: ['Eskorta rozbita. Atakuj bazę!', 'Escort down. Strike the base!'],
    fixing: ['ODBUDOWA MIAST', 'REBUILDING'], fixingMap: ['Spokój, miasta się odbudowują', 'All quiet, cities are rebuilding'], st1: ['ETAP 1: OSŁONA', 'STAGE 1: ESCORT'], st2: ['ETAP 2: BASTION', 'STAGE 2: BASTION'], st2n: ['ETAP 2: BASTIONY ×#', 'STAGE 2: BASTIONS ×#'], wave: ['FALA # Z @', 'WAVE # OF @'], stage2: ['Bastion schodzi nad miasto!', 'Bastion moving in on a city!'], shut: ['Pancerz zamknięty. Otworzy się, gdy Bastion zacznie palić miasto', 'Armour closed. It opens when the Bastion burns a city'], sow: ['Siewca otwiera pancerz, gdy zrzuca minę', 'The Sower opens its armour to drop a mine'], beamCut: ['Promień przerwany!', 'Beam interrupted!'], opened: ['PANCERZ OTWARTY', 'ARMOUR OPEN'],
    void: ['Pusta przestrzeń', 'Open space'], squad: ['Eskadra Wektora', 'Vector squadron'], inter: ['PRZECHWYĆ', 'INTERCEPT'], sqTo: ['Leci na cel:', 'Inbound to:'], sqN: ['Statki:', 'Ships:'], sqCmd: [' + Hetman', ' + Hetman'], meetNow: ['ESKADRA ZATRZYMANA', 'SQUADRON HELD'],
    e_meet: ['Zniszcz Bastion, zanim wypuści fale!', 'Kill the Bastion before it launches!'], e_meet0: ['Eskadra przechwycona', 'Squadron intercepted'], e_cmd: ['OKRĘT DOWODZENIA HETMAN!', 'COMMAND SHIP HETMAN!'], cmdHop: ['Hetman odskoczył!', 'Hetman jumped clear!'], cmdRun: ['Hetman ucieka i zostawia eskortę!', 'Hetman runs and leaves an escort!'],
    e_cmdDead: ['Hetman zniszczony! Atak opóźniony', 'Hetman destroyed! Attack delayed'],
    e_late: ['Eskadra była szybsza. Broń planety!', 'The squadron was faster. Defend the planet!'], e_gone: ['Eskadra poleciała dalej', 'The squadron has moved on'], wirCut: ['Spirala przerwana!', 'Spiral interrupted!'], h_inter: ['Dotknij lecącej eskadry, żeby ją przechwycić', 'Tap a squadron in flight to intercept it'],
    clear: ['SEKTOR CZYSTY', 'SECTOR CLEAR'], overheat: ['PRZEGRZANIE', 'OVERHEATED'], noflare: ['Brak torped', 'No torpedoes'], charge: ['ŁADUJĘ NAPĘD SKOKOWY', 'CHARGING JUMP DRIVE'], noOil: ['Za mało energii', 'Not enough energy'], lowOil: ['Mało energii', 'Low energy'], closed: ['PANCERZ ZAMKNIĘTY', 'ARMOUR CLOSED'],
    tv: ['Obraz TV', 'TV picture'], full: ['Pełny ekran', 'Full screen'],
    fUnit: ['m', 'm'], fTrack: ['NAMIERZONY', 'TRACKING'], fOpen: ['PANCERZ OTWARTY', 'ARMOUR OPEN'], fShut: ['PANCERZ ZAMKNIĘTY', 'ARMOUR CLOSED'], fScan: ['NASŁUCH', 'LISTENING'], fAlien: ['OBCY SYGNAŁ', 'ALIEN SIGNAL'], fBase: ['DOWÓDZTWO', 'COMMAND'], fNo: ['BRAK SYGNAŁU', 'NO SIGNAL'],
    fc0: ['Tu Tarnin. Trzymaj linię.', 'Tarnin here. Hold the line.'], fc1: ['Słabo cię słychać. Powtórz.', 'You are breaking up. Say again.'], fc2: ['Miasta widzą twoje światła.', 'The cities can see your lights.'], fc3: ['Wektor zagłusza nasz kanał.', 'Vector is jamming our channel.'], fc4: ['Dok trzyma dla ciebie miejsce.', 'The dock is holding a berth.'], fc5: ['Zegary znów się rozjechały.', 'The clocks are drifting again.'],
    abT0: ['SKĄD SIĘ WZIĘŁA', 'WHERE IT CAME FROM'], abT1: ['WERSJA NA ZX SPECTRUM', 'THE ZX SPECTRUM VERSION'], abT2: ['JAK SIĘ W NIĄ GRAŁO', 'HOW IT PLAYED'], abT3: ['CO MAMY INNEGO', 'WHAT WE DO DIFFERENTLY'],
    ab0: ['Pierwsze Star Raiders napisał Doug Neubauer. Wyszło w 1980 roku na komputery Atari.\n\nDruga część z 1986 roku zaczynała jako gra do filmu „The Last Starfighter”. Związek z filmem się skończył, a gra dostała nazwę Star Raiders II. Programowali ją Gary Stark i Bruce Poehlman, dźwięk zrobił Robert Vieira.\n\nInną drugą część pisał Aric Wilmunder. Porzucono ją w 1984 roku, a jej kod pokazano dopiero w 2015.', 'Doug Neubauer wrote the first Star Raiders. It came out in 1980 for Atari computers.\n\nThe 1986 sequel began as a tie-in with the film The Last Starfighter. The link to the film ended and the game was named Star Raiders II. Gary Stark and Bruce Poehlman programmed it, with sound by Robert Vieira.\n\nAric Wilmunder had been writing a different sequel. It was shelved in 1984, and its code was only shown in 2015.'],
    ab1: ['Na ZX Spectrum grę wydało w 1987 roku Electric Dreams.\n\nPisma nie mogły się zgodzić. Crash dał jej 52%, Your Sinclair 8 na 10, a Sinclair User 5 gwiazdek na 5.\n\nSpectrum miał 256 na 192 punkty i tylko dwa kolory w każdym polu 8 na 8. Mimo to zmieściły się tam planety, miasta i cały kokpit.', 'Electric Dreams released the ZX Spectrum version in 1987.\n\nThe magazines could not agree. Crash gave it 52%, Your Sinclair 8 out of 10 and Sinclair User 5 stars out of 5.\n\nThe Spectrum had 256 by 192 pixels and only two colours in each 8 by 8 cell. It still fitted planets, cities and a whole cockpit.'],
    ab2: ['Broniło się miast na planetach. Najpierw myśliwce po 100 punktów, potem niszczyciele po 500. Niszczyciel palił miasto promieniem i wtedy opuszczał osłony: to był moment na strzał.\n\nW pobliżu czaił się okręt dowodzenia, wart 5000.\n\nMapa układu służyła do skoków, stacja do tankowania i napraw, a bazy wroga niszczyło się na powierzchni jego planet.', 'You defended cities on planets. Fighters came first, worth 100 points, then destroyers worth 500. A destroyer burned a city with its beam and dropped its shields to do it: that was the time to shoot.\n\nA command ship lurked nearby, worth 5000.\n\nYou warped from the system chart, refuelled and repaired at a station, and destroyed enemy bases on the surface of their planets.'],
    ab3: ['Metronom cofa czas. Po zwycięstwie budzisz się w kolejnej, trudniejszej wersji świata.\n\nTarnin, Wektor, statki i cała fabuła są nasze.\n\nCiężkie okręty naprawdę rozchylają pancerz, a Hetman ucieka i skacze, gdy siedzisz mu na ogonie.\n\nBaza wroga zwija się w tunel, z którego trzeba uciec.\n\nGra działa na dotyk, klawisze, mysz i pad, także bez internetu.', 'The Metronome turns back time. After a victory you wake up in another, harder version of the world.\n\nTarnin, Vector, the ships and the whole story are ours.\n\nHeavy ships really do open their armour, and the Hetman runs and jumps when you sit on its tail.\n\nThe enemy base curls into a tunnel that you have to escape.\n\nIt plays by touch, keys, mouse or gamepad, and without the internet.'],
    abC0: ['Star Raiders II na Atari: okręt dowodzenia', 'Star Raiders II on Atari: the command ship'], abC1: ['Gra na ZX Spectrum. Film: vallium, YouTube', 'The ZX Spectrum game. Video: vallium, YouTube'], abC2: ['Gra na Atari. Film: TechZonk, YouTube', 'The Atari game. Video: TechZonk, YouTube'], abC3: ['Hetman, okręt dowodzenia z Kordonu', 'The Hetman, Kordon\'s command ship'],
    abNet: ['Tu jest film z oryginalnej gry. Potrzebuje internetu i nowszej przeglądarki.', 'The original game on video goes here. It needs the internet and a newer browser.'], abShots: ['Zrzuty z gry', 'Screenshots'], abFilm: ['Film w YouTube', 'Video on YouTube'], abShotsP: ['Zrzuty', 'Shots'], abFilmP: ['Film', 'Video'],
    s0: ['CZUJNIKI', 'SENSORS'], s1: ['LASER', 'LASER'], s2: ['NAPĘD', 'DRIVE'],
    sys0: ['Radar uszkodzony', 'Radar damaged'], sys1: ['Laser uszkodzony', 'Laser damaged'], sys2: ['Napęd uszkodzony', 'Drive damaged'],
    m_grot: ['Grot', 'Dart'], m_widmo: ['Widmo', 'Wraith'], m_bastion: ['Bastion', 'Bastion'], m_siewca: ['Siewca min', 'Mine Sower'], m_zenit: ['Zenit', 'Zenith'], m_hetman: ['Hetman', 'Hetman'],
    tunnel: ['Utrzymaj kurs w pierścieniu', 'Hold course inside the ring'], accuracy: ['Celność skoku', 'Jump accuracy'], surprise: ['Zaskoczenie!', 'Ambush!'],
    docking: ['Uzupełnianie', 'Resupplying'], depart: ['ODLEĆ', 'DEPART'], ready: ['Gotowe do drogi', 'Ready to go'],
    cocoons: ['REAKTORY', 'REACTORS'], raidTip: ['Zrzucaj bomby na reaktory', 'Drop bombs on the reactors'], raidOut: ['Rdzeń bazy wybucha!', 'Base core going critical!'], run: ['UCIEKAJ!', 'GET OUT!'], raidTurbo: ['DOPALACZE! Lecimy do wylotu!', 'AFTERBURNERS! Heading for the exit!'], boomT: ['BAZA ZNISZCZONA', 'BASE DESTROYED'], abort: ['ODWRÓT', 'RETREAT'],
    died: ['Statek stracony', 'Ship lost'], respawn: ['Ruszasz kolejnym statkiem', 'You take the next ship'],
    won: ['ZWYCIĘSTWO', 'VICTORY'], wonSub: ['Wszystkie bazy Wektora zniszczone. Ten Tarnin jest ocalony.', 'Every Vector base is destroyed. This Tarnin is saved.'], lostT: ['KLĘSKA', 'DEFEAT'], lostShips: ['Kordon stracił ostatni myśliwiec', 'The cordon lost its last fighter'], lostDark: ['Padło ostatnie miasto', 'The last city has fallen'], again: ['JESZCZE RAZ', 'TRY AGAIN'], choose: ['Wybierz ulepszenie', 'Choose an upgrade'], bonus: ['Premia za miasta', 'City bonus'], kills: ['Zestrzelenia', 'Kills'], fin: ['Zenit zniszczony, ostatnia baza padła. Metronom zamilkł.', 'Zenith is destroyed and the last base has fallen. The Metronome is silent.'], record: ['Nowy rekord!', 'New best!'],
    /* fabula: Metronom i kolejne wersje Tarninu (story.js); | dzieli kwestie */
    next: ['DALEJ', 'NEXT'],
    saved: ['Ocalone wersje Tarninu', 'Saved versions of Tarnin'],
    savedC: ['Ocalone miasta', 'Cities saved'],
    lastBase: ['To była ostatnia baza!', 'That was the last base!'],
    take: ['CO ZABIERASZ ZE SOBĄ?', 'WHAT WILL YOU TAKE WITH YOU?'],
    takeSub: ['Czas się cofa. Statek zdoła ocalić jedno ulepszenie.', 'Time is running back. Your ship can save one upgrade.'],
    kept: ['Zabrane ze sobą', 'Brought with you'],
    goalB: ['Bazy do zniszczenia', 'Bases to destroy'],
    goalP: ['Planety do obrony', 'Planets to defend'],
    mtUnk: ['NIEZNANY SYGNAŁ', 'UNKNOWN SIGNAL'],
    mtName: ['METRONOM', 'THE METRONOME'],
    mtLost: ['„Ta wersja mi się podoba. Zostaje.”', '“I like this version. It stays.”'],
    mt1: ['To było dla ciebie zbyt proste, pilocie.|Jestem Metronom. Wektor rusza, gdy ja tykam.|Cofam czas. Sprawdźmy, czy poradzisz sobie tutaj.', 'That was too easy for you, pilot.|I am the Metronome. Vector moves when I tick.|I am turning back time. Let\'s see how you do here.'],
    mt2: ['Znowu ty.|W tysiącu wersji kordon pada. W tej też miał paść.|Dam Wektorowi jeszcze jedną bazę.', 'You again.|In a thousand versions the cordon falls. It should have fallen here too.|I will give Vector one more base.'],
    mt3: ['Uczysz się. Ja też.|Im więcej planet, tym więcej do stracenia.|Zobaczymy, czego nie zdążysz obronić.', 'You are learning. So am I.|The more planets, the more there is to lose.|Let\'s see what you fail to defend in time.'],
    mt4: ['Dość prób.|W następnej wersji czeka Zenit, moje wahadło.|Wyjdzie z ostatniej bazy.', 'Enough rehearsals.|In the next version Zenith is waiting. It is my pendulum.|It will rise from the last base.'],
    mt5: ['Wahadło… pękło…|Słyszysz tę ciszę? Ciesz się nią. Potrwa chwilę.|Nakręcam zegar od nowa. Szybciej.', 'The pendulum… is broken…|Do you hear the silence? Enjoy it. It will last a moment.|I am winding the clock again. Faster.'],
    mt6: ['Ten sam pilot, ten sam upór.|Tym razem dam Wektorowi silniejsze eskorty.', 'The same pilot, the same stubbornness.|This time Vector gets stronger escorts.'],
    mt7: ['Cztery bazy. Jeden myśliwiec.|Lubię takie rachunki.', 'Four bases. One fighter.|I like that kind of arithmetic.'],
    mt8: ['Ile razy można ratować to samo miasto?|Sprawdźmy.', 'How many times can you save the same city?|Let\'s find out.'],
    mt9: ['Pękło jedno wahadło, więc zrobiłem drugie.|Czeka w ostatniej bazie.', 'You broke one pendulum, so I made another.|It is waiting in the last base.'],
    mtB: ['Następne wahadło już się kołysze.|Czeka w ostatniej bazie.', 'The next pendulum is already swinging.|It is waiting in the last base.'],
    mtZ: ['Kolejne wahadło. Kolejna cisza.|Czasu mam więcej niż ty statków.', 'Another pendulum. Another silence.|I have more time than you have ships.'],
    mtX0: ['Słyszysz tykanie?|To znowu początek.', 'Do you hear the ticking?|It is the beginning again.'],
    mtX1: ['Każda ocalona wersja boli mnie bardziej.|Odbiję to sobie w następnej.', 'Every version you save hurts me more.|I will make up for it in the next one.'],
    mtX2: ['Nadal tu jesteś.|Cofam.', 'You are still here.|Rewinding.'],
    rn1: ['TARNIN', 'TARNIN'],
    rd1: ['Dwie planety, jedna baza Wektora.', 'Two planets, one Vector base.'],
    rn2: ['TALWEG OCALAŁ', 'TALWEG SURVIVED'],
    rd2: ['Tamten Tarnin jest bezpieczny. To inna wersja, trudniejsza. Żyją w niej miasta na Talwegu, ale Wektor ma już dwie bazy i wysyła Widma.', 'The Tarnin you saved is safe. This is another version, and a harder one. Here the cities of Talweg are alive, but Vector already has two bases and sends Wraiths.'],
    rn3: ['TRZECIA BAZA', 'THE THIRD BASE'],
    rd3: ['W tej wersji Wektor przyleciał wcześniej. Zbudował trzy bazy i wysyła Siewców min.', 'In this version Vector arrived earlier. It has built three bases and sends Mine Sowers.'],
    rn4: ['MIASTA NA KARBONIE', 'CITIES ON KARBON'],
    rd4: ['Tu ludzie dotarli dalej, aż na Karbon. Jest więcej do obrony, ale masz też drugą stację.', 'Here people went further, as far as Karbon. There is more to defend, but you also have a second station.'],
    rn5: ['WAHADŁO', 'THE PENDULUM'],
    rd5: ['W tej wersji czeka Zenit, okręt flagowy Wektora i wahadło Metronomu. Wyjdzie z ostatniej bazy.', 'Zenith is waiting in this version: Vector\'s flagship and the Metronome\'s pendulum. It will rise from the last base.'],
    rn6: ['SZYBSZY ZEGAR', 'A FASTER CLOCK'],
    rd6: ['Metronom żyje i przyspieszył. Eskadry startują tu częściej niż kiedykolwiek.', 'The Metronome is alive, and it has sped up. Squadrons launch more often here than ever before.'],
    rn7: ['ECHO', 'ECHO'],
    rd7: ['Ten sam układ, te same planety. Tylko eskorty baz są silniejsze.', 'The same system, the same planets. Only the base escorts are stronger.'],
    rn8: ['CZWARTA BAZA', 'THE FOURTH BASE'],
    rd8: ['Metronom policzył wszystko jeszcze raz. W tej wersji Wektor ma cztery bazy.', 'The Metronome did the sums again. In this version Vector has four bases.'],
    rn9: ['CISZA PRZED TYKNIĘCIEM', 'SILENCE BEFORE THE TICK'],
    rd9: ['Cztery bazy i jeszcze silniejsze eskorty. Coś dużego szykuje się na później.', 'Four bases and even stronger escorts. Something big is being prepared for later.'],
    rn10: ['DRUGIE WAHADŁO', 'THE SECOND PENDULUM'],
    rd10: ['Metronom zbudował nowego Zenita. Ukrył go w ostatniej z czterech baz.', 'The Metronome has built a new Zenith. It is hidden in the last of the four bases.'],
    rnZ: ['KOLEJNE WAHADŁO', 'ANOTHER PENDULUM'],
    rdZ: ['W ostatniej bazie znów czeka Zenit. Zniszcz go, a zegar stanie.', 'Zenith is waiting in the last base once more. Destroy it and the clock will stop.'],
    rnX0: ['PĘTLA', 'THE LOOP'],
    rdX0: ['Wektor pamięta poprzednią bitwę. Ty też.', 'Vector remembers the last battle. So do you.'],
    rnX1: ['ODBICIE', 'REFLECTION'],
    rdX1: ['Wszystko wygląda znajomo. Nie daj się uśpić.', 'Everything looks familiar. That is why you should stay alert.'],
    rnX2: ['SZCZELINA', 'THE RIFT'],
    rdX2: ['Cienka wersja świata, wciśnięta między dwa tyknięcia.', 'A thin version of the world, squeezed between two ticks.'],
    rnX3: ['JESZCZE RAZ', 'ONE MORE TIME'],
    rdX3: ['Cztery planety, cztery bazy i zegar, który nie chce stanąć.', 'Four planets, four bases and a clock that refuses to stop.'],
    u_tank: ['Większe ogniwa', 'Bigger cells'], u_tank_d: ['+25 energii', '+25 energy'], u_cool: ['Chłodzenie azotem', 'Nitrogen cooling'], u_cool_d: ['Laser stygnie 30% szybciej', 'Laser cools 30% faster'], u_flare: ['Druga wyrzutnia', 'Second launcher'], u_flare_d: ['+2 torpedy', '+2 torpedoes'], u_shield: ['Wzmocniona tarcza', 'Hardened shield'], u_shield_d: ['+25 tarczy', '+25 shield'],
    u_drive: ['Oszczędny napęd', 'Efficient drive'], u_drive_d: ['Skoki 25% tańsze', 'Jumps cost 25% less'], u_lens: ['Ogniskowanie wiązki', 'Beam focus'], u_lens_d: ['+25% obrażeń lasera', '+25% laser damage'], u_hull: ['Pancerz kompozytowy', 'Composite armour'], u_hull_d: ['+25 kadłuba', '+25 hull'], u_fix: ['Nanoboty naprawcze', 'Repair nanobots'], u_fix_d: ['Kadłub naprawia się w locie', 'Hull mends itself in flight'], u_lure: ['Silniejszy zagłuszacz', 'Stronger jammer'], u_lure_d: ['Torpedy wabią i rażą dalej', 'Torpedoes lure and blast wider'],
    fire: ['LASER', 'LASER'], flare: ['TORPEDA', 'TORPEDO'], brand: ['BOMBA', 'BOMB'], boost: ['CIĄG', 'THRUST'],
    h_steer_t: ['Przeciągnij lewym kciukiem, żeby sterować', 'Drag with your left thumb to steer'], h_steer_k: ['Steruj strzałkami lub WASD', 'Steer with the arrows or WASD'], h_steer_m: ['Steruj myszą', 'Steer with the mouse'], h_steer_p: ['Steruj lewą gałką', 'Steer with the left stick'],
    h_fire_t: ['Przytrzymaj LASER. Celuj w jasny romb przed wrogiem', 'Hold LASER. Aim at the bright diamond ahead of the enemy'], h_fire_k: ['Spacja strzela. Celuj w jasny romb przed wrogiem', 'Space fires. Aim at the bright diamond ahead of the enemy'], h_fire_m: ['Lewy przycisk strzela. Celuj w romb przed wrogiem', 'Left button fires. Aim at the diamond ahead of the enemy'], h_fire_p: ['A lub RT strzela. Celuj w romb przed wrogiem', 'A or RT fires. Aim at the diamond ahead of the enemy'],
    h_flare_t: ['TORPEDA ściąga wrogów, a potem wybucha', 'TORPEDO draws enemies in, then detonates'], h_flare_k: ['F: torpeda. Ściąga wrogów, a potem wybucha', 'F: torpedo. Draws enemies in, then detonates'], h_flare_m: ['Prawy przycisk: torpeda. Ściąga wrogów i wybucha', 'Right button: torpedo. Draws enemies in, then detonates'], h_flare_p: ['X lub RB: torpeda. Ściąga wrogów, a potem wybucha', 'X or RB: torpedo. Draws enemies in, then detonates'],
    h_cmd1: ['Pancerz zamknięty: leć za nim i omijaj pociski', 'Armour closed: chase it and dodge the shots'], h_cmd2: ['Pancerz otwarty: strzelaj!', 'Armour open: fire!'],
    h_siege: ['Leć do Bastionu. Otworzy pancerz, gdy zacznie palić miasto', 'Fly to the Bastion. Its armour opens when it starts burning a city'],
    h_map: ['Wybierz cel i naciśnij SKOK. Czas płynie także na mapie', 'Pick a target and press JUMP. Time keeps flowing on the map'], h_nest: ['Zniszcz bazę, żeby eskadry przestały startować', 'Destroy the base to stop the squadrons'],
    helpT: ['Cel: zniszcz wszystkie bazy Wektora, zanim padną miasta.\n\nMAPA: eskadry lecą do planet i bombardują miasta. Skacz tam, gdzie trzeba pomocy. Planetę możesz ZACIEMNIĆ: wróg zwykle ją ominie, ale miasta słabną i nie dają energii.\n\nWALKA: laser się grzeje, więc strzelaj seriami. Torpeda ściąga wrogów i wybucha. Gdy podlecisz za blisko, statek odskakuje na dopalaczu przed Twój dziób: nie skręcaj za nim, celuj.\n\nOBRONA PLANETY: najpierw strąć myśliwce. Bastion czeka wysoko i dosyła kolejne fale. Gdy się skończą, schodzi nad miasto i pali je promieniem. Tylko wtedy ma otwarty pancerz. Strzelaj w niego albo przerwij promień torpedą. Nie zwlekaj: zniecierpliwiony zacznie przy żywej osłonie. Gdy odlecą, uszkodzone miasta się odbudują. Zniszczone wrócą dopiero w następnej misji.\n\nPRZECHWYCENIE: na mapie wybierz eskadrę w locie i zatrzymaj ją, zanim doleci do planety. Zniszcz Bastion, a jego fale przepadną. Potem zjawia się HETMAN, okręt dowodzenia. Trzyma dystans, ucieka i odskakuje, więc leć za nim i nie wchodź mu na kadłub. Gdy otwiera pancerz, zwalnia: wtedy strzelaj. Torpeda otwiera pancerz od razu i przerywa jego spiralę. Bez niego Wektor później wysyła następną eskadrę. Możesz też odlecieć.\n\nBAZA: rozbij eskortę, potem zrzucaj bomby na reaktory. Wybuch reaktora niszczy też pobliskie wieże. Po ostatnim uciekaj, zanim baza się rozpadnie.\n\nSTACJA: energia, torpedy i naprawa.\n\nMETRONOM: umysł, który kieruje Wektorem. Gdy padnie ostatnia baza, ta wersja Tarninu jest ocalona, a on cofa czas i rzuca cię do trudniejszej. Ulepszenia lecą z tobą.', 'Goal: destroy every Vector base before the cities fall.\n\nMAP: squadrons fly to planets and bomb their cities. Jump to where you are needed. You can BLACK OUT a planet: the enemy usually passes it by, but its cities weaken and give no energy.\n\nCOMBAT: the laser heats up, so fire in bursts. A torpedo draws enemies in and detonates. Get too close and a ship jumps ahead of your nose on its afterburner: do not turn after it, aim.\n\nPLANET DEFENCE: shoot down the fighters first. The Bastion waits high above and launches more waves. When they run out, it moves in over a city and burns it with a beam. Only then is its armour open. Shoot it, or cut the beam with a torpedo. Do not stall: an impatient Bastion starts while its escort is still alive. Once they are gone, damaged cities rebuild. Destroyed ones return only in the next mission.\n\nINTERCEPTION: on the map, pick a squadron in flight and stop it before it reaches the planet. Destroy the Bastion and its waves are lost. Then HETMAN, the command ship, arrives. It keeps its distance, runs and jumps clear, so chase it and do not fly into its hull. When its armour opens it slows down: that is when to fire. A torpedo opens the armour at once and cuts its spiral. Without it, Vector sends the next squadron later. You can also fly away.\n\nBASE: break the escort, then drop bombs on the reactors. An exploding reactor takes nearby turrets with it. After the last one, get out before the base breaks apart.\n\nSTATION: energy, torpedoes and repairs.\n\nTHE METRONOME: the mind that commands Vector. When the last base falls, that version of Tarnin is saved, and the Metronome turns back time and throws you into a harder one. Your upgrades come with you.'],
    helpK: ['Klawiatura: strzałki/WASD, spacja laser, F torpeda, Shift ciąg, M mapa, T cel, P pauza.\nMysz: ruch steruje, lewy laser, prawy torpeda. Na pełnym ekranie kursor nie ucieka z gry; Esc go zwalnia i zatrzymuje lot.\nPad: gałka, A/RT laser, X/RB torpeda, LT ciąg, Y mapa, Start pauza.', 'Keyboard: arrows/WASD, Space laser, F torpedo, Shift thrust, M map, T target, P pause.\nMouse: move to steer, left laser, right torpedo. In full screen the cursor stays in the game; Esc frees it and pauses the flight.\nGamepad: stick, A/RT laser, X/RB torpedo, LT thrust, Y map, Start pause.'],
    install: ['iPhone/iPad: Udostępnij → Do ekranu początkowego', 'iPhone/iPad: Share → Add to Home Screen'], toMap: ['Otwórz MAPĘ', 'Open the MAP']
  };
  L.t = function (k) { var e = D[k]; return e ? e[L.opt.lang === 'en' ? 1 : 0] : k; };
  L.hintText = function (k) { var m = { touch: '_t', key: '_k', mouse: '_m', pad: '_p' }[L.inp.mode]; return L.t(D[k + m] ? k + m : k); };
  L.dict = D;
})(window.L);

/* Warstwa strategiczna: czysta logika bez rysowania, caly stan w obiekcie S (latwy zapis). */
(function (L) {
  'use strict';
  var X = L.sim = { events: [] }, S = null;
  var WT = ['oruna', 'sellen', 'talweg', 'karbon'];
  X.UPS = ['tank', 'cool', 'flare', 'shield', 'drive', 'lens', 'hull', 'fix', 'lure'];
  X.COST = { grot: 1, widmo: 1.6, siewca: 2.5, bastion: 4 };
  X.get = function () { return S; };
  X.set = function (s) { S = L.S = s; X.events.length = 0; };
  X.up = function (k) { return (S && S.up[k]) || 0; };
  X.max = function (k) {
    return k === 'oil' ? 100 + 25 * X.up('tank') : k === 'shield' ? 100 + 25 * X.up('shield') : k === 'hull' ? 100 + 25 * X.up('hull') : 5 + 2 * X.up('flare');
  };
  X.dm = function () { return [0.7, 1, 1.35][S.diff]; };
  function ev(type, node, extra) { X.events.push({ type: type, node: node, extra: extra }); if (X.events.length > 20) X.events.shift(); }

  X.newGame = function (diff) {
    X.set({ v: 2, diff: diff, night: 0, time: 0, score: 0, ships: 3, up: {}, oil: 100, shield: 100, hull: 100, flares: 5, sys: [100, 100, 100], loc: 0, nodes: [], swarms: [], id: 1, kills: 0, phase: 'play', spawnT: 0 });
    X.startNight(1);
  };
  X.startNight = function (n) {
    var i, k = Math.min(n, 5) - 1, nw = [2, 3, 3, 4, 4][k], nd = n < 4 ? 1 : 2, nn = n >= 8 ? 4 : [1, 2, 3, 3, 3][k];
    var nodes = [], r = L.rng(n * 7919 + Math.floor(Math.random() * 1e6)), tries, best, score;
    /* szukamy ukladu, w ktorym nic sie nie naklada na mapie */
    best = null; score = -1;
    for (tries = 0; tries < 60; tries++) {
      var c = [], a0 = r() * L.TAU, md = 1e9, p, q;
      for (i = 0; i < nw; i++) c.push({ t: 'world', r: [30, 44, 58, 68][i], a: a0 + i * L.TAU / nw + (r() - 0.5) * 1.1 });
      for (i = 0; i < nd; i++) c.push({ t: 'dock', r: [50, 34][i], a: a0 + Math.PI / nw + i * Math.PI + (r() - 0.5) * 0.9 });
      for (i = 0; i < nn; i++) c.push({ t: 'base', r: 92, a: a0 + 0.6 + i * L.TAU / nn + (r() - 0.5) * 0.9 });
      for (p = 0; p < c.length; p++) for (q = 0; q < p; q++) {
        var dx = Math.cos(c[p].a) * c[p].r - Math.cos(c[q].a) * c[q].r, dy = (Math.sin(c[p].a) * c[p].r - Math.sin(c[q].a) * c[q].r) * 0.6;
        md = Math.min(md, Math.sqrt(dx * dx + dy * dy));
      }
      if (md > score) { score = md; best = c; }
    }
    var wi = 0, di = 0, ni = 0;
    for (i = 0; i < best.length; i++) {
      var b = best[i], o = { id: i, t: b.t, r: b.r, a: b.a };
      if (b.t === 'world') { o.k = WT[wi]; o.name = 'w' + wi; o.lights = (n === 1 || wi === 0) ? [100, 100] : [100, 100, 100]; o.dim = false; wi++; }
      if (b.t === 'dock') { o.k = 'dock'; o.name = 'd' + di++; o.hp = 100; }
      if (b.t === 'base') { o.k = 'baza'; o.name = 'n'; o.num = ++ni; o.stage = 0; o.guards = X.squad(2.2 + n * 1.3, n, 4 + Math.min(2, n >> 1)); o.left = o.total = 6 + Math.min(n, 6); }
      nodes.push(o);
    }
    S.night = n; S.nodes = nodes; S.swarms = []; S.time = 0; S.phase = 'play'; S.spawnT = n === 1 ? 20 : 5; S.loc = 0; S.meet = null; S.wait = null;
    S.oil = X.max('oil'); S.shield = X.max('shield'); S.hull = X.max('hull'); S.flares = X.max('flares'); S.sys = [100, 100, 100];
    if (n === 1) { /* pierwsza noc zaczyna sie od malej potyczki, ktora uczy walki */
      S.swarms.push({ id: S.id++, to: 0, x: 0, y: 0, at: 0, units: ['grot', 'grot', 'bastion'], waves: [['grot', 'grot']], re: 0 });
    }
    X.events.length = 0;
  };
  /* fale: ile razy Bastion dosyla mysliwce, zanim zejdzie nad miasto. Razem z pierwsza grupa to dwie fale, a od czwartej misji trzy.
     Czekaja w swarm.waves i nie licza sie do bombardowania pod nieobecnosc gracza. */
  X.more = function (n) { return n < 4 ? 1 : 2; };
  X.waves = function (n) { var a = [], i; for (i = 0; i < X.more(n); i++) a.push(X.squad(1.8 + n * 0.45, n, 4, true)); return a; };
  X.GAP = 24; /* o tyle sekund na kazda dodatkowa fale rzadziej startuja eskadry, bo obrona trwa dluzej */
  /* ile Bastionow leci w eskadrze: w pierwszych misjach jeden, potem dwa, czasem trzy */
  X.big = function (n) { return n < 3 ? 1 : n < 6 ? (Math.random() < 0.5 ? 1 : 2) : Math.random() < 0.3 ? 3 : 2; };
  X.squad = function (budget, n, cap, light) {
    var a = [], pool = ['grot'], c, g = 0;
    if (n >= 2) pool.push('widmo'); if (n >= 3) pool.push('siewca'); if (n >= 4 && !light) pool.push('bastion');
    while (budget >= 1 && a.length < cap && g++ < 40) {
      c = L.pick(pool); if (Math.random() < 0.34) c = 'grot';
      if (X.COST[c] <= budget) { a.push(c); budget -= X.COST[c]; }
    }
    if (!a.length) a.push('grot');
    return a;
  };
  /* ---- przechwycenie eskadry w locie ----
     S.meet to miejsce spotkania w pustej przestrzeni. Udaje wezel mapy o numerze X.VOID (S.loc = X.VOID) i pamieta numer eskadry (sid).
     Zatrzymana eskadra ma at = X.VOID; gdy gracz odleci albo za dlugo patrzy na mape, rusza dalej do swojego celu.
     Okretu dowodzenia nie ma w units: pojawia sie w walce, a s.cmd pamieta, ile wytrzymalosci mu zostalo (0 = zniszczony). */
  X.VOID = -2; X.HOLD = 14;
  X.node = function (id) { return id === X.VOID ? S.meet : S.nodes[id]; };
  X.swarm = function (id) { var i; for (i = 0; i < S.swarms.length; i++) if (S.swarms[i].id === id) return S.swarms[i]; return null; };
  X.meetOf = function (s, o) { o = o || { id: X.VOID, t: 'void', name: 'squad' }; o.sid = s.id; o.r = Math.sqrt(s.x * s.x + s.y * s.y); o.a = Math.atan2(s.y, s.x); var n = S.nodes[s.to]; if (n && n.t === 'world') o.k = n.k; else delete o.k; return o; };
  /* koniec skoku do eskadry: jesli zdazyla doleciec do planety, gracz wychodzi przy tej planecie */
  X.meet = function (sid) {
    var s = X.swarm(sid); if (!s) { S.loc = home(); S.meet = null; return false; }
    if (s.at >= 0) { S.loc = s.at; S.meet = null; return false; }
    S.meet = X.meetOf(s); S.meet.name = 'void'; S.loc = X.VOID; s.at = X.VOID; s.hold = 0; return true;
  };
  function home() { for (var i = 0; i < S.nodes.length; i++) if (S.nodes[i].t === 'dock' && S.nodes[i].hp > 0) return i; return 0; }
  X.cmdHp = function () { return 600 * L.clamp(0.66 + 0.04 * S.night, 0.7, 1.1) * X.dm(); };
  X.cmdDead = function (sid) { var s = X.swarm(sid); if (s) s.cmd = 0; S.spawnT += 45; ev('cmd', S.meet); }; /* bez dowodcy Wektor pozniej wysyla nastepna eskadre */
  X.nx = function (n) { return Math.cos(n.a) * n.r; };
  X.ny = function (n) { return Math.sin(n.a) * n.r; };
  X.dist = function (a, b) { var dx = X.nx(a) - X.nx(b), dy = X.ny(a) - X.ny(b); return Math.sqrt(dx * dx + dy * dy); };
  X.cost = function (to) { return Math.round((6 + X.dist(X.node(S.loc), to) * 0.13) * Math.pow(0.75, X.up('drive')) * (S.sys[2] < 50 ? 1.4 : 1)); };
  /* do stacji zawsze mozna doleciec: bez energii dryfujemy wolniej */
  X.canJump = function (to) {
    if (to.id === S.loc && (to.t !== 'void' || to.sid === S.meet.sid) || to.hp <= 0 && to.t === 'dock') return 0;
    if (to.t === 'base' && to.stage === 3) return 0;
    if (X.cost(to) <= S.oil) return 1;
    return to.t === 'dock' || !X.docks() ? 2 : 0;
  };
  X.docks = function () { var c = 0, i; for (i = 0; i < S.nodes.length; i++) if (S.nodes[i].t === 'dock' && S.nodes[i].hp > 0) c++; return c; };
  X.lit = function (n) { var c = 0, i; if (n.lights) for (i = 0; i < n.lights.length; i++) if (n.lights[i] > 0) c++; return c; };
  X.name = function (n) { return L.t(n.name) + (n.t === 'base' ? ' ' + n.num : ''); };
  X.swarmsAt = function (id) { var a = [], i; for (i = 0; i < S.swarms.length; i++) if (S.swarms[i].at === id) a.push(S.swarms[i]); return a; };
  X.eta = function (n) {
    var i, s, d, m = -1;
    for (i = 0; i < S.swarms.length; i++) { s = S.swarms[i]; if (s.at < 0 && s.to === n.id) { d = Math.sqrt(Math.pow(s.x - X.nx(n), 2) + Math.pow(s.y - X.ny(n), 2)) / X.speed(); if (m < 0 || d < m) m = d; } }
    return m;
  };
  X.left = function (s) { var n = S.nodes[s.to]; return Math.sqrt(Math.pow(s.x - X.nx(n), 2) + Math.pow(s.y - X.ny(n), 2)) / X.speed(); }; /* ile sekund do celu */
  X.speed = function () { return 1.45 + Math.min(0.6, S.night * 0.08); };
  function target(s) {
    var i, n, w, best = null, bw = -1, d;
    for (i = 0; i < S.nodes.length; i++) {
      n = S.nodes[i];
      if (n.t === 'world') { if (!X.lit(n)) continue; w = n.dim ? 0.06 : 1; }
      else if (n.t === 'dock') { if (n.hp <= 0 || S.night < 3) continue; w = 0.3; }
      else continue;
      d = Math.sqrt(Math.pow(s.x - X.nx(n), 2) + Math.pow(s.y - X.ny(n), 2));
      w = w * (0.4 + Math.random()) / (30 + d);
      if (w > bw) { bw = w; best = n; }
    }
    return best;
  }
  X.launch = function (nest) {
    var s = { id: S.id++, x: X.nx(nest), y: X.ny(nest), at: -1, to: -1, units: X.squad(1.4 + S.night * 1.05, S.night, 5, true), waves: X.waves(S.night), re: 0 }, t = target(s), i;
    if (!t) return null; for (i = X.big(S.night); i > 0; i--) s.units.push('bastion');
    s.to = t.id; S.swarms.push(s); ev('launch', t);
    return s;
  };
  X.dim = function (n, on) {
    var i, s; n.dim = on;
    if (on) for (i = 0; i < S.swarms.length; i++) { s = S.swarms[i]; if (s.at < 0 && s.to === n.id && Math.random() < 0.8) s.re = 2 + Math.random() * 2; }
  };
  /* mode: {at: id wezla z graczem w kabinie lub -1, fight: czy trwa walka, burn: ile promieni pali kolejne miasta}
     Gdy gracz walczy przy planecie, miasta slabna tylko od promieni. Bez gracza eskadra bombarduje sama. */
  X.BURN = 6; X.FIX = 1; /* ubytek od promienia i odbudowa, w procentach na sekunde */
  /* czy uszkodzone miasta wlasnie sie odbudowuja: planeta bez wroga i z wlaczonym pradem; zniszczone wracaja dopiero w nastepnej misji */
  X.fixing = function (n) { var i; if (n.lights && !n.dim && !n.fed) for (i = 0; i < n.lights.length; i++) if (n.lights[i] > 0 && n.lights[i] < 99.5) return true; return false; };
  X.step = function (dt, mode) {
    if (!S || S.phase !== 'play') return;
    var i, j, n, s, d, dx, dy, sp = X.speed(), alive = 0, oil = 0, t, k;
    S.time += dt;
    for (i = 0; i < S.nodes.length; i++) {
      n = S.nodes[i]; n.a += 0.003 * dt;
      if (n.t === 'world') {
        for (j = 0; j < n.lights.length; j++) if (n.lights[j] > 0) {
          if (n.dim) { if (n.lights[j] > 20) n.lights[j] = Math.max(20, n.lights[j] - 0.14 * dt); }
          else { oil += 0.032; if (!n.fed && n.lights[j] < 100) n.lights[j] = Math.min(100, n.lights[j] + X.FIX * dt); }
        }
        k = mode && mode.at === n.id && mode.fight; if (k && mode.burn) for (j = 0; j < n.lights.length; j++) if (n.lights[j] > 0 && mode.burn[j]) { n.lights[j] -= X.BURN * mode.burn[j] * X.dm() * dt; if (n.lights[j] <= 0) { n.lights[j] = 0; ev(X.lit(n) ? 'dark' : 'wdark', n); } }
        n.fed = false;
      }
      if (n.t === 'base' && n.stage < 3) alive++;
    }
    if (!X.docks()) oil += 0.7;
    S.oil = Math.min(X.max('oil'), S.oil + oil * dt);
    if (X.up('fix')) S.hull = Math.min(X.max('hull'), S.hull + 0.5 * X.up('fix') * dt);

    for (i = S.swarms.length - 1; i >= 0; i--) {
      s = S.swarms[i];
      if (!s.units.length) { S.swarms.splice(i, 1); continue; }
      if (s.at === X.VOID) { /* stoi, dopoki gracz z nia walczy; przy otwartej mapie czeka tylko chwile */
        s.hold = mode && mode.at === X.VOID && mode.fight ? 0 : (s.hold || 0) + dt; if (S.loc === X.VOID && S.meet && S.meet.sid === s.id && s.hold < X.HOLD) continue;
        s.at = -1; s.hold = 0; n = S.nodes[s.to]; if (n.t === 'world' ? !X.lit(n) : n.hp <= 0) { t = target(s); if (t) s.to = t.id; }
      }
      if (s.at < 0) {
        if (s.re > 0) { s.re -= dt; if (s.re <= 0) { s.re = 0; t = target(s); if (t) s.to = t.id; } }
        n = S.nodes[s.to]; dx = X.nx(n) - s.x; dy = X.ny(n) - s.y; d = Math.sqrt(dx * dx + dy * dy);
        if (d < sp * dt + 0.8) { s.at = s.to; s.x = X.nx(n); s.y = X.ny(n); ev('arrive', n); }
        else { s.x += dx / d * sp * dt; s.y += dy / d * sp * dt; }
        continue;
      }
      n = S.nodes[s.at]; s.x = X.nx(n); s.y = X.ny(n);
      if (n.t === 'base') continue; /* okret flagowy pilnuje swojej bazy */
      d = 0.5 * s.units.length * X.dm() * dt * (mode && mode.at === n.id && mode.fight ? 0.35 : 1);
      if (n.t === 'world') {
        n.fed = true; k = -1;
        for (j = 0; j < n.lights.length; j++) if (n.lights[j] > 0) { k = j; break; }
        if (k >= 0 && !(mode && mode.at === n.id && mode.fight)) {
          n.lights[k] -= d;
          if (n.lights[k] <= 0) { n.lights[k] = 0; ev(X.lit(n) ? 'dark' : 'wdark', n); }
        }
        if (X.lit(n)) continue;
      } else { n.hp -= d; if (n.hp > 0) continue; n.hp = 0; ev('dock', n); }
      if (mode && mode.at === n.id && mode.fight) continue; /* w trakcie walki roj nie odlatuje */
      t = target(s); if (t) { s.to = t.id; s.at = -1; }
    }
    /* nowe roje */
    S.spawnT -= dt;
    if (S.spawnT <= 0 && alive) {
      S.spawnT = (Math.max(27, 64 - S.night * 3 - alive * 4) + X.GAP * X.more(S.night)) / (0.75 + X.dm() * 0.25) * L.rand(0.85, 1.15);
      if (S.swarms.length < 2 + alive + (S.night + 1 >> 1)) {
        var ns = []; for (i = 0; i < S.nodes.length; i++) if (S.nodes[i].t === 'base' && S.nodes[i].stage < 2) ns.push(S.nodes[i]);
        if (ns.length) X.launch(L.pick(ns));
      }
    }
    var lit = 0; for (i = 0; i < S.nodes.length; i++) lit += X.lit(S.nodes[i]);
    if (!alive) X.win(); else if (!lit) { S.phase = 'lost'; S.why = 'lostDark'; }
  };
  X.win = function () {
    var i, j, b = 0; if (S.phase !== 'play') return;
    for (i = 0; i < S.nodes.length; i++) if (S.nodes[i].lights) for (j = 0; j < S.nodes[i].lights.length; j++) b += Math.round(S.nodes[i].lights[j]) * 5;
    S.bonus = b; S.score += b; S.phase = 'won'; S.swarms = [];
    var pool = X.UPS.slice(), off = [], k;
    while (off.length < 3) { k = Math.floor(Math.random() * pool.length); if ((S.up[pool[k]] || 0) < 3) off.push(pool[k]); pool.splice(k, 1); if (!pool.length) break; }
    S.offer = off;
  };
  /* gracz zabil jednostke z grupy (rój albo straz) */
  X.kill = function (group, type) {
    var i = group.indexOf(type); if (i >= 0) group.splice(i, 1);
    S.kills++;
  };
  X.raidDone = function (n) {
    var i, last = true;
    for (i = 0; i < S.nodes.length; i++) if (S.nodes[i].t === 'base' && S.nodes[i] !== n && S.nodes[i].stage < 3) last = false;
    if (last && S.night % 5 === 0) { n.stage = 2; S.swarms.push({ id: S.id++, to: n.id, at: n.id, x: X.nx(n), y: X.ny(n), units: ['zenit'], re: 0 }); ev('queen', n); }
    else { n.stage = 3; S.score += 1500; ev('base', n); }
  };
  X.queenDead = function (n) { n.stage = 3; S.score += 6000; ev('base', n); };
  X.loseShip = function () {
    S.ships--;
    if (S.ships <= 0) { S.phase = 'lost'; S.why = 'lostShips'; return; }
    S.hull = X.max('hull'); S.shield = X.max('shield'); S.oil = Math.max(S.oil, X.max('oil') * 0.6); S.flares = X.max('flares'); S.sys = [100, 100, 100];
    S.loc = home(); S.meet = null;
  };
  /* obrazenia: najpierw oslona, potem kadlub; czasem pada system */
  X.hurt = function (d) {
    d *= X.dm(); S.lastHit = S.time; S.hurtAt = L.now();
    if (S.shield > 0) { var a = Math.min(S.shield, d); S.shield -= a; d -= a; if (d <= 0) return 'shield'; }
    S.hull -= d;
    if (S.hull < X.max('hull') * 0.6 && Math.random() < 0.3) { var k = Math.floor(Math.random() * 3); if (S.sys[k] >= 50) { S.sys[k] = 20; ev('sys' + k); } }
    return S.hull <= 0 ? 'dead' : 'hull';
  };
  X.regen = function (dt) {
    if (S.time - (S.lastHit || -99) > 4 && S.shield < X.max('shield') && S.oil > 1) { var a = Math.min(4.5 * dt, X.max('shield') - S.shield); S.shield += a; S.oil = Math.max(0, S.oil - a * 0.08); }
  };
  X.save = function () { if (S) { if (S.phase === 'lost') L.store.del('save'); else L.store.set('save', S); } };
  X.load = function () {
    var s = L.store.get('save');
    if (!s || s.v !== 2 || !s.nodes || !s.nodes.length || s.phase === 'lost') return false;
    X.set(s); S.lastHit = -99; return true;
  };
})(window.L);

/* Interfejs: przyciski (dotyk, mysz, klawiatura, pad), komunikaty, HUD lotu */
(function (L) {
  'use strict';
  var V = L.view, C = L.col, I = L.inp;
  var U = L.ui = { list: [], clicked: null, focus: null, press: null, drag: null, hot: null };
  var building = [];
  U.begin = function () { building = []; };
  U.end = function () { U.list = building; U.clicked = null; };
  U.hit = function (x, y) {
    var i, b, d, pad = 6 * V.u, best = null, bd = 1e9;
    for (i = U.list.length - 1; i >= 0; i--) {
      b = U.list[i]; if (b.off || x < b.x - pad || x > b.x + b.w + pad || y < b.y - pad || y > b.y + b.h + pad) continue; if (b.far === undefined) return best === null ? b.id : best;
      d = L.len(x - b.x - b.w / 2, y - b.y - b.h / 2, 0) + b.far; if (d < bd) { bd = d; best = b.id; } /* pola na mapie zachodza na siebie: wygrywa to, ktorego srodek jest blizej palca */
    }
    return best;
  };
  U.click = function (id) { U.clicked = id; U.focus = id; };
  U.hover = function (x, y) { U.hot = U.hit(x, y); };
  /* rejestruje pole klikalne bez rysowania */
  U.area = function (id, x, y, w, h, far) { /* far: o ile pikseli pole przegrywa z sasiadem */
    building.push({ id: id, x: x, y: y, w: w, h: h, far: far || 0 });
    return U.clicked === id;
  };
  var fits = {}; /* wielkosc napisu, ktora miesci sie w w */
  U.fit = function (s, size, w) { var k = s + size + '|' + Math.round(w) + '|' + V.u, q; if (!fits[k]) { q = L.textW(s, size, 700); fits[k] = q > w ? size * w / q : size; } return fits[k]; };
  U.button = function (id, x, y, w, h, label, o) {
    o = o || {};
    var c = L.ctx, foc = (I.mode === 'key' || I.mode === 'pad') && U.focus === id && !I.flight, act = U.press === id || U.hot === id && I.mode === 'mouse' || foc;
    var hit = U.area(id, x, y, w, h, o.off), main = o.main;
    c.globalAlpha = o.off ? 0.38 : 1;
    var puls = o.pulse && !o.off ? 0.5 + 0.5 * Math.sin(L.now() / 260) : 0;
    L.rr(x, y, w, h, o.r === undefined ? 9 * V.u : o.r);
    c.fillStyle = main ? (act ? '#a8ecff' : C.acc) : (act ? 'rgba(28,62,88,0.95)' : 'rgba(10,20,34,0.86)'); c.fill();
    c.strokeStyle = main ? '#d8f2ff' : foc ? C.ink : L.rgba(C.acc, 0.35 + puls * 0.6); c.lineWidth = (foc ? 2.4 : 1.2) * V.u; c.stroke();
    L.text(label, x + w / 2, y + h / 2 + 0.5, U.fit(label, o.size || 13, w - 14 * V.u), main ? '#04121c' : C.ink, 'center', 700, o.off ? 0.5 : 1);
    if (o.sub) L.text(o.sub, x + w / 2, y + h - 8 * V.u, 9, main ? '#0b3048' : C.dim, 'center', 600);
    c.globalAlpha = 1;
    if (hit) L.audio.play(o.snd || 'ui');
    return hit;
  };
  /* nawigacja strzalkami / krzyzakiem */
  U.nav = function () {
    var l = U.list, i, cur = null, b, best = null, bd = 1e9, dx, dy, d, vx = (I.right ? 1 : 0) - (I.left ? 1 : 0), vy = (I.down ? 1 : 0) - (I.up ? 1 : 0);
    if (I.mode !== 'key' && I.mode !== 'pad') return;
    for (i = 0; i < l.length; i++) if (l[i].id === U.focus && !l[i].off) cur = l[i];
    if (!cur) { for (i = 0; i < l.length; i++) if (!l[i].off) { cur = l[i]; break; } U.focus = cur ? cur.id : null; if (!cur) return; }
    if (vx || vy) {
      for (i = 0; i < l.length; i++) {
        b = l[i]; if (b === cur || b.off) continue;
        dx = b.x + b.w / 2 - cur.x - cur.w / 2; dy = b.y + b.h / 2 - cur.y - cur.h / 2;
        d = dx * vx + dy * vy; if (d <= 2) continue;
        d += 2.2 * Math.abs(vx ? dy : dx);
        if (d < bd) { bd = d; best = b; }
      }
      if (best) { U.focus = best.id; L.audio.play('ui', 0.5); }
    }
    if (I.ok && U.focus) U.clicked = U.focus;
  };

  /* ---------- komunikaty ---------- */
  var H = L.hud = { msgs: [], hintK: null, hintT: 0, shake: 0, flash: 0, flashCol: C.red };
  H.msg = function (s, col, dur) { if (H.msgs.length && H.msgs[H.msgs.length - 1].s === s) { H.msgs[H.msgs.length - 1].t = dur || 3.2; return; } H.msgs.push({ s: s, c: col || C.ink, t: dur || 3.2, a: 0 }); if (H.msgs.length > 3) H.msgs.shift(); };
  H.clear = function () { H.msgs = []; H.hintK = null; H.shake = 0; H.flash = 0; };
  H.pump = function () {
    var e = L.sim.events, x, nm;
    while (e.length) {
      x = e.shift(); nm = x.node ? ' ' + L.sim.name(x.node) : '';
      if (x.type === 'launch') { H.msg(L.t('e_launch') + nm, C.foe); L.audio.play('ui', 0.6, 0.6); }
      else if (x.type === 'arrive') { H.msg(L.t('e_arrive') + nm, C.red); L.audio.play('alarm', 0.7); }
      else if (x.type === 'dark') { H.msg(L.t('e_dark') + nm, C.red, 4); L.audio.play('alarm', 0.9, 0.8); }
      else if (x.type === 'wdark') { H.msg(L.t('e_wdark') + nm, C.red, 5); L.audio.play('alarm', 1, 0.6); }
      else if (x.type === 'dock') { H.msg(L.t('e_dock') + nm, C.red, 5); L.audio.play('alarm', 1, 0.7); }
      else if (x.type === 'base') { H.msg(L.t('e_nest'), C.acc, 5); L.audio.play('ok'); }
      else if (x.type === 'cmd') { H.msg(L.t('e_cmdDead'), C.acc, 6); L.audio.play('ok'); }
      else if (x.type === 'queen') { H.msg(L.t('e_queen'), C.red, 6); L.audio.play('alarm', 1, 0.5); }
      else if (x.type.slice(0, 3) === 'sys') { H.msg(L.t(x.type), C.red, 4); L.audio.play('alarm', 0.8); }
    }
  };
  /* aktualizacja: pasek postepu, a gdy wszystko gotowe - przycisk restartu. Zwraca true, gdy cos narysowal */
  U.update = function (x, y, w) {
    var O = L.offline, u = V.u, h = 26 * u, ph = O.ph, c = L.ctx, s; if (!ph) return false;
    if (ph === 'ready') { if (U.button('upd', x, y, w, h, L.t('updNew'), { main: true, size: 10.5, pulse: true })) L.applyUpdate(L.sceneName()); return true; }
    s = ph === 'load' ? L.t('updLoad') + ' ' + Math.round(O.sp * 100) + '%' : L.t({ install: 'updInst', fail: 'updFail', done: 'updDone' }[ph]) + (ph === 'done' ? ' ' + L.VERSION : '');
    L.rr(x, y, w, h, 7 * u); c.fillStyle = 'rgba(8,16,28,0.92)'; c.fill(); c.strokeStyle = C.line; c.lineWidth = Math.max(1, u); c.stroke(); L.text(s, x + w / 2, y + (ph === 'load' || ph === 'install' ? 12 : 16.5) * u, U.fit(s, 10, w - 14 * u), ph === 'done' ? '#8dffc8' : ph === 'fail' ? C.dim : C.ink, 'center', 700);
    if (ph === 'load' || ph === 'install') { x += 9 * u; w -= 18 * u; y += 18 * u; c.fillStyle = 'rgba(255,255,255,0.14)'; c.fillRect(x, y, w, 3 * u); c.fillStyle = C.acc; if (ph === 'load') c.fillRect(x, y, w * O.sp, 3 * u); else { s = (O.t * 1.1) % 1; c.fillRect(x + w * Math.max(0, s * 1.3 - 0.3), y, w * (Math.min(1, s * 1.3) - Math.max(0, s * 1.3 - 0.3)), 3 * u); } }
    return true;
  };
  H.hint = function (k) { if (H.hintK !== k) { H.hintK = k; H.hintT = 0; } };
  H.update = function (dt) {
    var i; for (i = H.msgs.length - 1; i >= 0; i--) { H.msgs[i].t -= dt; H.msgs[i].a = Math.min(1, H.msgs[i].a + dt * 5); if (H.msgs[i].t <= 0) H.msgs.splice(i, 1); }
    H.hintT += dt; H.shake = Math.max(0, H.shake - dt * 2.4); H.flash = Math.max(0, H.flash - dt * 2.2);
  };
  H.drawMsgs = function (y) {
    var i, m; for (i = 0; i < H.msgs.length; i++) { m = H.msgs[i]; var a = Math.min(m.a, m.t / 0.5, 1), w = L.textW(m.s, 12, 700) + 20 * V.u;
      L.ctx.globalAlpha = a * 0.72; L.rr(V.W / 2 - w / 2, y - 9.5 * V.u, w, 19 * V.u, 9 * V.u); L.ctx.fillStyle = '#080a16'; L.ctx.fill();
      L.text(m.s, V.W / 2, y, 12, m.c, 'center', 700, a); y += 21 * V.u; }
  };
  H.drawHint = function (y) {
    if (!H.hintK) return;
    var ls = L.wrap(L.hintText(H.hintK), Math.min(V.W - 40 * V.u, 330 * V.u), 13, 600), i, w = 0, a = Math.min(1, H.hintT * 3), h = (ls.length * 17 + 12) * V.u;
    for (i = 0; i < ls.length; i++) w = Math.max(w, L.textW(ls[i], 13, 600));
    L.ctx.globalAlpha = a * 0.9; L.panel(V.W / 2 - w / 2 - 14 * V.u, y - h / 2, w + 28 * V.u, h, 10 * V.u, '#0b1826', C.acc);
    for (i = 0; i < ls.length; i++) L.text(ls[i], V.W / 2, y - h / 2 + (14 + i * 17) * V.u, 13, C.ink, 'center', 600, a);
  };

  function bar(x, y, w, label, v, max, col, warn) {
    var c = L.ctx, h = 4.5 * V.u, q = L.clamp(v / max, 0, 1), low = q < 0.28 && warn && Math.sin(L.now() / 120) > 0;
    L.text(label, x, y, 9, low ? C.red : '#c3d6e4', 'left', 700);
    y += 6.5 * V.u; c.fillStyle = 'rgba(255,255,255,0.13)'; c.fillRect(x, y, w, h);
    c.fillStyle = low ? C.red : col; c.fillRect(x, y, w * q, h);
  }
  H.bars = function (raid) {
    var S = L.S, x = V.sl + 10 * V.u, y = V.st + 12 * V.u, w = 84 * V.u;
    L.rr(x - 6 * V.u, y - 8 * V.u, w + 12 * V.u, (raid ? 62 : 76) * V.u, 7 * V.u); L.ctx.fillStyle = 'rgba(6,12,20,0.66)'; L.ctx.fill();
    bar(x, y, w, L.t('shield'), S.shield, L.sim.max('shield'), C.sh, false);
    bar(x, y + 19.5 * V.u, w, L.t('hull'), S.hull, L.sim.max('hull'), C.ink, true);
    bar(x, y + 39 * V.u, w, L.t('oil'), S.oil, L.sim.max('oil'), C.en, true);
  };
  H.flares = function (x, y, n, max) {
    var i, c = L.ctx; for (i = 0; i < max; i++) { L.poly(x + i * 8 * V.u, y, 3.1 * V.u, 4, 0); c.fillStyle = i < n ? C.acc : 'rgba(255,255,255,0.16)'; c.fill(); }
  };
  function icon(k, x, y, r, col) {
    var c = L.ctx, i, a; c.strokeStyle = c.fillStyle = col; c.lineWidth = 2 * V.u; c.lineCap = 'round'; c.beginPath();
    if (k === 'fire') { c.moveTo(x - r * 0.3, y + r * 0.36); c.lineTo(x - r * 0.08, y - r * 0.4); c.moveTo(x + r * 0.3, y + r * 0.36); c.lineTo(x + r * 0.08, y - r * 0.4); c.stroke(); }
    else if (k === 'flare') { c.moveTo(x, y - r * 0.46); c.lineTo(x + r * 0.13, y - r * 0.22); c.lineTo(x + r * 0.13, y + r * 0.2); c.lineTo(x + r * 0.27, y + r * 0.38); c.lineTo(x - r * 0.27, y + r * 0.38); c.lineTo(x - r * 0.13, y + r * 0.2); c.lineTo(x - r * 0.13, y - r * 0.22); c.closePath(); c.fill(); }
    else if (k === 'boost') { for (i = 0; i < 2; i++) { c.moveTo(x - r * 0.3, y + r * (0.3 - i * 0.34)); c.lineTo(x, y + r * (0 - i * 0.34)); c.lineTo(x + r * 0.3, y + r * (0.3 - i * 0.34)); } c.stroke(); }
    else if (k === 'brand') { c.moveTo(x, y + r * 0.42); c.lineTo(x - r * 0.24, y); c.lineTo(x, y - r * 0.42); c.lineTo(x + r * 0.24, y); c.closePath(); c.fill(); }
    c.lineCap = 'butt';
  }
  /* uklad przyciskow lotu pod prawy kciuk */
  H.zones = function (second) {
    var u = V.u, R = V.W - V.sr, Bt = V.H - V.sb, z;
    if (V.portrait) z = [{ id: 'fire', x: R - 56 * u, y: Bt - 66 * u, r: 36 * u }, { id: 'flare', x: R - 46 * u, y: Bt - 146 * u, r: 26 * u }, { id: 'boost', x: R - 46 * u, y: Bt - 212 * u, r: 24 * u }];
    else z = [{ id: 'fire', x: R - 54 * u, y: Bt - 58 * u, r: 37 * u }, { id: 'flare', x: R - 126 * u, y: Bt - 38 * u, r: 27 * u }, { id: 'boost', x: R - 42 * u, y: Bt - 130 * u, r: 24 * u }];
    I.zones = second ? z : [];
    if (I.mode !== 'touch') return;
    var i, c = L.ctx, on, nm;
    for (i = 0; i < I.zones.length; i++) {
      on = I.held[z[i].id]; nm = z[i].id === 'flare' ? second : z[i].id;
      c.globalAlpha = on ? 0.9 : 0.66; L.poly(z[i].x, z[i].y, z[i].r * 1.04, 8, Math.PI / 8);
      c.fillStyle = on ? 'rgba(79,210,255,0.5)' : 'rgba(8,18,32,0.62)'; c.fill(); c.strokeStyle = C.acc; c.lineWidth = 1.5 * u; c.stroke();
      c.globalAlpha = 1; icon(nm, z[i].x, z[i].y - 5 * u, z[i].r, C.ink);
      L.text(L.t(nm), z[i].x, z[i].y + z[i].r * 0.56, U.fit(L.t(nm), 8.5, z[i].r * 1.42), C.ink, 'center', 700, 0.95);
    }
    if (I.stick) {
      var s = I.stick, r = 46 * u; c.globalAlpha = 0.5; c.strokeStyle = C.acc; c.lineWidth = 1.5 * u; c.beginPath(); c.arc(s.x0, s.y0, r, 0, L.TAU); c.stroke();
      c.globalAlpha = 0.6; c.fillStyle = C.acc; c.beginPath(); c.arc(s.x, s.y, 17 * u, 0, L.TAU); c.fill(); c.globalAlpha = 1;
    }
  };
  /* Kokpit: lewa polowa obrazu z atlasu, odbita w lustrze. Plaskie ekrany rozciagaja sie do szerokosci, reszta trzyma proporcje.
     Skladany raz na rozmiar ekranu, potem to tylko piec wklejen. Zanim obraz sie wczyta, rysuje sie wersja z ksztaltow. */
  var K = { key: '' }; H.rg = null;
  function mk(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; }
  function build(im) {
    var u = V.u, s = 0.28 * u, W = V.W, k, g, half = Math.ceil(W / 2), l = Math.round(190 * s), r = Math.round(298 * s), m = Math.max(2, half - l - r), dh = Math.round(224 * s), cw = Math.round(160 * s), ch = Math.round(120 * s), sw = Math.round(32 * s), o = Math.round(V.sb * 0.6), sh;
    K.key = W + 'x' + V.H + 'x' + u + 'x' + V.sb; K.o = o; K.y = V.H - o - dh; sh = Math.max(4, K.y - ch); K.sw = sw; K.cw = cw; K.ch = ch;
    K.dash = mk(half * 2, dh + o); g = K.dash.getContext('2d'); if (o) { g.fillStyle = '#12161d'; g.fillRect(0, dh - 1, half * 2, o + 1); }
    K.c = []; K.s = [];
    for (k = 0; k < 2; k++) {
      if (k) g.setTransform(-1, 0, 0, 1, half * 2, 0);
      g.drawImage(im, 0, 0, 190, 224, 0, 0, l, dh); g.drawImage(im, 190, 0, 280, 224, l, 0, m, dh); g.drawImage(im, 470, 0, 298, 224, l + m, 0, r, dh);
      var a = mk(cw, ch), b = mk(sw, sh), q = a.getContext('2d'); if (k) q.setTransform(-1, 0, 0, 1, cw, 0); q.drawImage(im, 0, 224, 160, 120, 0, 0, cw, ch); K.c.push(a);
      q = b.getContext('2d'); if (k) q.setTransform(0, sh / 680, sw / 32, 0, 0, 0); else q.setTransform(0, sh / 680, -sw / 32, 0, sw, 0); q.drawImage(im, 0, 344, 680, 32, 0, 0, 680, 32); K.s.push(b);
    }
    H.rg = { x: W / 2, y: V.H - o - 108 * s, r: 96 * s }; K.px = 118 * s; K.py = K.y + 72 * s; K.pw = l + m - 118 * s; K.ph = 110 * s;
  }
  /* arm, tg: dla ekranow z przekazem (crt.js); w rajdzie i przy wybuchu ich nie ma */
  H.cockpit = function (bank, arm, tg) {
    var im = L.art.kokpit; if (!im) { H.rg = null; drawn(bank); return; }
    if (K.key !== V.W + 'x' + V.H + 'x' + V.u + 'x' + V.sb) build(im);
    var c = L.ctx, i, u = V.u, v, S = L.S; c.globalAlpha = 1;
    c.drawImage(K.s[0], 0, K.ch); c.drawImage(K.s[1], V.W - K.sw, K.ch); c.drawImage(K.c[0], 0, 0); c.drawImage(K.c[1], V.W - K.cw, 0); c.drawImage(K.dash, 0, K.y);
    var fs = 8; for (i = 0; i < 3; i++) fs = Math.min(fs, U.fit(L.t('s' + i), 8, K.pw - 12 * u));
    for (i = 0; i < 3; i++) { /* lampki stanu na lewym ekranie */
      v = S.sys[i]; var y = K.py + K.ph * (0.14 + i * 0.36), bad = v < 50; c.fillStyle = bad ? (Math.sin(L.now() / 140) > 0 ? C.red : '#5a1520') : v < 100 ? C.en : '#3fe0a0'; c.fillRect(K.px, y - 2.5 * u, 5 * u, 5 * u);
      L.text(L.t('s' + i), K.px + 10 * u, y, fs, bad ? C.red : '#9fc3d8', 'left', 700);
    }
    if (L.qLevel < 1) return; /* ekrany z zakloconym przekazem: obok lampek, a bez dotyku takze po prawej, gdzie na tablecie sa przyciski */
    var nl = L.opt.lang + fs + K.key, bd = L.clamp((60 - S.sys[0]) / 60, 0, 1), fh = K.ph * 0.96, fy = K.py - K.ph * 0.02, fx, fw; if (K.nl !== nl) { K.nl = nl; K.lw = 0; for (i = 0; i < 3; i++) K.lw = Math.max(K.lw, L.textW(L.t('s' + i), fs, 700)); }
    fx = K.px + 18 * u + K.lw; fw = Math.min(K.px + K.pw - fx - 20 * u, fh * 4.6); if (fw > 52 * u) L.feed(fx, fy, fw, fh, L.now() / 1000, 0, tg, arm, bd);
    fw = Math.min(K.pw - 22 * u, fh * 4.6); if (I.mode !== 'touch' && fw > 52 * u) L.feed(V.W - K.px - K.pw / 2 + 8 * u - fw / 2, fy, fw, fh, L.now() / 1000, 1, tg, arm, bd);
  };
  /* wersja zapasowa z ksztaltow: katowa konsola i dwa slupki oslony kabiny */
  function drawn(bank) {
    var c = L.ctx, W = V.W, h = V.H, u = V.u, d = bank * 5 * u, b = 15 * u + V.sb * 0.6, m = W / 2, top = h - 77 * u - V.sb * 0.4, k, s, ex;
    if (V.portrait) { c.fillStyle = '#0a1018'; c.fillRect(0, h - 8 * u, W, 8 * u); c.fillStyle = C.acc; c.globalAlpha = 0.5; c.fillRect(0, h - 8 * u, W, u); c.globalAlpha = 1; return; }
    function dash(o) { c.beginPath(); c.moveTo(0, h - b - 15 * u + d - o); c.lineTo(W * 0.15, h - b - 15 * u + d - o); c.lineTo(W * 0.19, h - b - 3 * u + d * 0.5 - o); c.lineTo(m - 78 * u, h - b - 3 * u - o); c.lineTo(m - 40 * u, top - o); c.lineTo(m + 40 * u, top - o); c.lineTo(m + 78 * u, h - b - 3 * u - o); c.lineTo(W * 0.81, h - b - 3 * u - d * 0.5 - o); c.lineTo(W * 0.85, h - b - 15 * u - d - o); c.lineTo(W, h - b - 15 * u - d - o); }
    dash(0); c.lineTo(W, h); c.lineTo(0, h); c.closePath(); c.fillStyle = '#0b121c'; c.fill();
    c.strokeStyle = '#2c3d50'; c.lineWidth = 3 * u; c.stroke(); dash(-2.5 * u); c.strokeStyle = 'rgba(79,210,255,0.6)'; c.lineWidth = u; c.stroke();
    c.strokeStyle = '#1d2a39'; c.lineWidth = u; c.beginPath(); for (k = -1; k <= 1; k += 2) { c.moveTo(m + k * 58 * u, h - 46 * u - V.sb * 0.4); c.lineTo(m + k * 46 * u, h); c.moveTo(m + k * 84 * u, h - b + 2 * u); c.lineTo(m + k * 92 * u, h); } c.stroke();
    for (k = 0; k < 2; k++) {
      s = k ? 1 : -1; ex = k ? W : 0; c.beginPath(); c.moveTo(ex - s * W * 0.175, 0); c.lineTo(ex - s * W * 0.05, h * 0.3); c.lineTo(ex, h * 0.62); c.lineTo(ex, h * 0.52); c.lineTo(ex - s * W * 0.03, h * 0.27); c.lineTo(ex - s * W * 0.14, 0); c.closePath();
      c.fillStyle = '#0c1520'; c.fill(); c.strokeStyle = '#2c3d50'; c.lineWidth = 1.6 * u; c.stroke(); c.beginPath(); c.moveTo(ex - s * W * 0.14, 0); c.lineTo(ex - s * W * 0.03, h * 0.27); c.lineTo(ex, h * 0.52); c.strokeStyle = 'rgba(79,210,255,0.5)'; c.lineWidth = u; c.stroke();
    }
  }
  H.radar = function (list, heading, alt) {
    var c = L.ctx, u = V.u, r = 30 * u, x = V.W / 2, y = V.H - 40 * u - V.sb * 0.5, i, e, s, RG = 1500, sq = 0.8, G = H.rg;
    if (G) { x = G.x; y = G.y; r = G.r; sq = 1; } else if (V.portrait) { x = V.sl + 48 * u; y = V.st + 104 * u; }
    c.save(); c.translate(x, y); c.scale(1, sq);
    c.globalAlpha = 0.9; c.fillStyle = 'rgba(8,30,46,0.8)'; c.beginPath(); c.arc(0, 0, r, 0, L.TAU); c.fill();
    c.strokeStyle = 'rgba(79,210,255,0.6)'; c.lineWidth = u; c.stroke(); c.globalAlpha = 0.35; c.beginPath(); c.arc(0, 0, r * 0.5, 0, L.TAU); c.moveTo(0, 0); c.lineTo(-r * 0.62, -r * 0.78); c.moveTo(0, 0); c.lineTo(r * 0.62, -r * 0.78); c.stroke(); c.restore();
    var bad = L.S.sys[0] < 50;
    for (i = 0; i < list.length; i++) {
      e = list[i]; var p = L.toCam(e.x, e.y, e.z), dd = Math.sqrt(p.x * p.x + p.z * p.z), q = Math.min(1, dd / RG) / (dd || 1) * r;
      if (bad && Math.sin(L.now() / 90 + i * 2) > -0.2) continue;
      if (e.k === 'widmo' && Math.sin(L.now() / 200 + i) > 0.3) continue;
      var bx = x + p.x * q, by = y - p.z * q * sq, hh = L.clamp(p.y / RG * r, -r * 0.5, r * 0.5);
      if (e.city) { c.globalAlpha = 0.9; c.fillStyle = e.rc; c.fillRect(bx - 2 * u, by - 2 * u, 4 * u, 4 * u); continue; } /* miasto: kwadrat bez wysokosci */
      c.globalAlpha = 0.6; c.strokeStyle = e.rc || C.foe; c.lineWidth = u; c.beginPath(); c.moveTo(bx, by); c.lineTo(bx, by - hh); c.stroke();
      c.globalAlpha = 1; c.fillStyle = e.rc || C.foe; s = (e.big ? 3 : 2) * u; c.beginPath(); c.arc(bx, by - hh, s, 0, L.TAU); c.fill();
    }
    c.fillStyle = C.acc; c.beginPath(); c.moveTo(x, y - 4 * u); c.lineTo(x + 3 * u, y + 3 * u); c.lineTo(x - 3 * u, y + 3 * u); c.closePath(); c.fill();
  };
  H.reticle = function (x, y, heat, locked, hot) {
    var c = L.ctx, u = V.u, r = 15 * u, a0 = Math.PI * 0.72, a1 = Math.PI * 1.28;
    c.lineWidth = 1.5 * u; c.strokeStyle = hot ? C.red : locked ? C.acc : 'rgba(222,242,255,0.85)';
    c.beginPath(); c.arc(x, y, r, -0.62, 0.62); c.stroke(); c.beginPath(); c.arc(x, y, r, Math.PI - 0.62, Math.PI + 0.62); c.stroke();
    c.fillStyle = c.strokeStyle; c.beginPath(); c.arc(x, y, 1.6 * u, 0, L.TAU); c.fill();
    if (heat > 0.02) { r = 24 * u; c.lineWidth = 3 * u; c.globalAlpha = 0.25; c.strokeStyle = '#fff'; c.beginPath(); c.arc(x, y, r, a0, a1); c.stroke(); c.globalAlpha = 1; c.strokeStyle = heat > 0.75 || hot ? C.red : C.ember; c.beginPath(); c.arc(x, y, r, a0, a0 + (a1 - a0) * Math.min(1, heat)); c.stroke(); }
    if (hot && Math.sin(L.now() / 90) > -0.3) L.text(L.t('overheat'), x, y + 36 * u, 11, C.red, 'center', 700);
  };
  H.vignette = function () {
    if (H.flash <= 0.01) return;
    var c = L.ctx, a = Math.min(0.5, H.flash * 0.5), w = 26 * V.u; c.fillStyle = H.flashCol; c.globalAlpha = a * 0.35; c.fillRect(0, 0, V.W, V.H); c.globalAlpha = a; c.fillRect(0, 0, V.W, w * 0.3); c.fillRect(0, 0, w * 0.3, V.H); c.fillRect(V.W - w * 0.3, 0, w * 0.3, V.H); c.fillRect(0, V.H - w * 0.3, V.W, w * 0.3); c.globalAlpha = 1;
  };
  /* gorne przyciski lotu: pauza + mapa */
  H.topBtns = function (label) {
    var u = V.u, y = V.st + 7 * u, R = V.W - V.sr - 8 * u;
    if (U.button('pause', R - 30 * u, y, 30 * u, 28 * u, 'II', { size: 12 }) || I.pause) L.pause();
    return U.button('map', R - 104 * u, y, 68 * u, 28 * u, label, { size: 12, pulse: H.mapPulse }) || I.map;
  };
})(window.L);

/* Obraz jak z telewizora.
   L.feed: przekaz na ekranie kokpitu (skan celu, nasluch, dowodztwo, Metronom), zaklocany szumem, drganiem i pasem. Wspolny dla obu silnikow.
   L.tv: nakladka na cala strone: nieruchome linie, drobne ziarno i przyciemnione rogi. To zwykly CSS, wiec nie kosztuje rysowania; domyslnie wylaczona (L.opt.tv).
   Zaklocenia licza sie z czasu, a nie z Math.random: losowosc gry zostaje taka sama. */
(function (L) {
  'use strict';
  var V = L.view, C = L.col, TAU = L.TAU, sin = Math.sin, cos = Math.cos, floor = Math.floor, SN = [];
  function h(n) { var q = sin(n * 12.9898) * 43758.5453; return q - floor(q); }
  /* trzy klatki sniegu z poziomymi smugami */
  function snow(k) {
    if (SN[k]) return SN[k]; var W = 96, H = 32, c = L.mk(W, H), x = c.getContext('2d'), im = x.createImageData(W, H), d = im.data, r = L.rng(811 + k * 97), i, j, o = 0, a, run = 0, g = 0;
    for (j = 0; j < H; j++) { a = r() < 0.16 ? 1 : 0.55; for (i = 0; i < W; i++, o += 4) { if (run-- <= 0) { run = Math.floor(r() * 3); g = r(); } d[o] = 170 + g * 85; d[o + 1] = 205 + g * 50; d[o + 2] = 205 + g * 50; d[o + 3] = g > 0.45 ? 255 * a * (g - 0.3) : 0; } }
    x.putImageData(im, 0, 0); return (SN[k] = c);
  }
  L.feedWarm = function () { snow(0); snow(1); snow(2); };
  var KIND = [[3, 0, 1, 3, 0, 2, 1], [2, 1, 3, 0, 1, 3, 0]]; /* kolejnosc programow na obu ekranach, zawsze rozne naraz: 0 skan celu, 1 nasluch, 2 Metronom, 3 dowodztwo */
  /* x, y, w, h: ekran; t: czas; ch: kanal (dwa ekrany nie graja tego samego); tg: cel albo null, arm: jego pancerz (0 nie ma, 1 otwarty, 2 zamkniety); bad: 0..1 jak bardzo uszkodzone sa czujniki */
  L.feed = function (x, y, w, hh, t, ch, tg, arm, bad) {
    if (!L.loading || !L.loading()) { feed(x, y, w, hh, t, ch, tg, arm, bad, -1); return; } for (var i = 0; i < 4; i++) feed(x, y, w, hh, 2 + i, ch, tg, arm, i === 3 ? 1 : 0, i); /* pod ekranem wczytywania: wszystkie programy, zeby ich litery i obrazki byly juz na karcie */
  };
  function feed(x, y, w, hh, t, ch, tg, arm, bad, only) {
    var c = L.ctx, u = V.u, T = 6.5, boss = tg && tg.k === 'hetman', n = t / T + (boss ? 0 : ch * 0.4), p = floor(n), ph = (n - p) * T, k = only >= 0 ? only : boss ? (p + ch) % 2 ? 2 : 0 : KIND[ch][p % 7], i, q, a, b, hit = L.hud.flash > 0.12, jump = hit || h(floor(t * 2.5) + ch * 17) > 0.9, st, jx, col, s, m = y + hh / 2, fs = Math.min(7.4, hh / u * 0.2), tx, tw, ln = Math.max(2, 2 * u);
    if (k === 0 && !tg) k = 1; st = ph < 0.28 || ph > T - 0.16 ? 1 : hit ? 0.75 : (jump ? 0.5 : 0.13) + bad * 0.6; jx = jump ? (h(floor(t * 16) + ch) - 0.5) * 7 * u : 0; col = k === 2 ? '#ff6a7a' : k === 3 ? '#9fd8ff' : '#7df0c4';
    c.globalAlpha = 0.86; c.fillStyle = k === 2 ? '#1a070d' : '#04161b'; c.fillRect(x, y, w, hh); c.globalAlpha = 1;
    if (st < 0.95) {
      c.lineWidth = Math.max(1, 0.9 * u); c.strokeStyle = col; c.fillStyle = col; a = hh * 0.36; b = x + a + 7 * u + jx; tx = x + 2 * a + 15 * u + jx * 0.6; tw = x + w - tx - (w > hh * 3.3 ? 36 : 5) * u; c.globalAlpha = 0.85;
      if (k === 0) { /* cel: celownik, obracajaca sie kula ze spadkiem tarczy */
        c.beginPath(); c.arc(b, m, a * 0.86, 0, TAU); c.stroke(); c.globalAlpha = 0.45; c.beginPath(); for (i = 0; i < 3; i++) { s = cos(t * 1.1 + i * TAU / 6) * a * 0.86; for (q = 0; q <= 8; q++) c[q ? 'lineTo' : 'moveTo'](b + s * sin(q / 8 * Math.PI), m - a * 0.86 * cos(q / 8 * Math.PI)); } c.moveTo(b - a * 0.86, m); c.lineTo(b + a * 0.86, m); c.stroke(); c.globalAlpha = 0.9; q = a * (1.02 + 0.06 * sin(t * 5)); c.beginPath(); for (i = 0; i < 4; i++) { s = i * TAU / 4 + t * 0.5; c.moveTo(b + cos(s) * q, m + sin(s) * q); c.lineTo(b + cos(s) * (q - 4 * u), m + sin(s) * (q - 4 * u)); } c.stroke();
        if (tw > 24 * u) { rows(tx, m, tw, hh, fs, col, L.t('m_' + tg.k), Math.round(tg.dist || 0) + ' ' + L.t('fUnit'), L.t(arm === 1 ? 'fOpen' : arm ? 'fShut' : 'fTrack')); }
      } else if (k === 1) { /* nasluch: fala i czestotliwosc */
        c.beginPath(); n = 40; for (i = 0; i <= n; i++) { q = i / n; s = sin(Math.PI * q) * (0.35 + 0.65 * Math.abs(sin(t * 1.3 + q * 5 + ch * 2))) * (sin(q * 46 + t * 9) * 0.6 + sin(q * 91 - t * 13) * 0.4) * (jump ? 1.1 : 0.72); c[i ? 'lineTo' : 'moveTo'](x + 5 * u + (w - 10 * u) * q, m + hh * 0.08 + s * hh * 0.28); } c.stroke();
        L.text(L.t('fScan') + ' ' + (118 + floor(t * 7) % 190 / 10).toFixed(1), x + 5 * u + jx, y + hh * 0.17, L.ui.fit(L.t('fScan') + ' 888.8', fs * 0.92, w - 10 * u), col, 'left', 700, 0.9);
      } else if (k === 2) { /* Metronom wchodzi na nasz kanal: wahadlo i obce znaki */
        s = sin(t * 3.1) * 0.5; c.beginPath(); c.moveTo(b - a * 0.55, m + a * 0.9); c.lineTo(b - a * 0.24, m - a * 0.9); c.lineTo(b + a * 0.24, m - a * 0.9); c.lineTo(b + a * 0.55, m + a * 0.9); c.lineTo(b - a * 0.55, m + a * 0.9); c.moveTo(b, m + a * 0.6); c.lineTo(b + sin(s) * a * 1.5, m + a * 0.6 - cos(s) * a * 1.5); c.stroke(); c.beginPath(); c.arc(b + sin(s) * a, m + a * 0.6 - cos(s) * a, 2.4 * u, 0, TAU); c.fill();
        if (tw > 24 * u) { L.text(L.t('fAlien'), tx, y + hh * 0.2, L.ui.fit(L.t('fAlien'), fs, tw), col, 'left', 800, 0.95); n = Math.min(14, floor(tw / (5 * u))); for (i = 0; i < n; i++) for (q = 0; q < 2; q++) { p = floor(h(i * 3.7 + q * 11 + floor(t * 5 + h(i) * 4)) * 15) + 1; s = tx + i * 5 * u; a = y + hh * (0.44 + q * 0.27); for (b = 0; b < 4; b++) if (p >> b & 1) c.fillRect(s + (b & 1) * 1.9 * u, a + (b >> 1) * 2.6 * u, 1.5 * u, 2.1 * u); } }
      } else { /* dowodztwo: sylwetka i krotka linijka */
        c.globalAlpha = 0.5; c.beginPath(); c.arc(b, m - a * 0.28, a * 0.44, 0, TAU); c.fill(); c.beginPath(); c.moveTo(b - a * 0.9, m + a); c.lineTo(b - a * 0.62, m + a * 0.38); c.lineTo(b + a * 0.62, m + a * 0.38); c.lineTo(b + a * 0.9, m + a); c.closePath(); c.fill(); c.globalAlpha = 0.95; c.fillStyle = '#eafaff'; c.fillRect(b - a * 0.3, m - a * 0.38, a * 0.6, 1.7 * u); c.fillStyle = col;
        for (i = 0; i < 5; i++) { q = (0.2 + 0.8 * Math.abs(sin(t * 9 + i * 1.7) * sin(t * 2.3 + i))) * 5 * u; c.fillRect(b + a * 1.02 + i * 1.9 * u - 1.9 * u, m + a * 0.9 - q, 1.2 * u, q); }
        if (tw > 34 * u) { s = L.t('fc' + floor(h(p * 5.3 + ch) * 6)); i = L.wrap(s, tw - 5 * u, fs, 600); n = floor((ph - 0.3) * 26); rows(tx + 5 * u, m, tw - 5 * u, hh, fs, col, L.t('fBase'), (i[0] || '').slice(0, Math.max(0, n)), (i[1] || '').slice(0, Math.max(0, n - (i[0] || '').length))); }
      }
    }
    if (st < 0.95 && k !== 1 && w > hh * 3.3) { c.globalAlpha = 0.5; c.fillStyle = col; for (i = 0; i < 9; i++) { q = (0.15 + 0.85 * Math.abs(sin(t * (2.1 + i * 0.37) + i * 2.3 + ch))) * hh * 0.62; c.fillRect(x + w - (9 - i) * 2.9 * u - 5 * u + jx, m + hh * 0.33 - q, 1.8 * u, q); } } /* widmo sygnalu, gdy ekran jest szeroki */
    /* szum z przesunieciem, zeby trzy klatki sie nie powtarzaly; potem linie, pas i rozdarcie */
    i = floor(t * 22) + ch; q = floor(h(i) * 30); L.add(); c.globalAlpha = Math.min(1, st) * 0.62; c.drawImage(snow(i % 3), q, floor(h(i + 5) * 10), 64, 22, x, y, w, hh); L.norm();
    c.globalAlpha = 0.3; c.fillStyle = '#000'; for (q = y; q < y + hh - ln; q += ln * 2) c.fillRect(x, q, w, ln);
    q = (t * 0.23 + ch * 0.5) % 1 * (hh * 1.3) - hh * 0.3; a = Math.max(0, q); b = Math.min(hh, q + hh * 0.3); if (b > a) { c.globalAlpha = 0.1; c.fillStyle = col; c.fillRect(x, y + a, w, b - a); }
    if (jump || bad > 0.5) { c.globalAlpha = 0.8; c.fillStyle = '#e8fbff'; c.fillRect(x, y + hh * (0.1 + 0.8 * h(floor(t * 14) + 3)), w, Math.max(1, 0.8 * u)); }
    if (bad > 0.5 && sin(t * 4) > -0.4) L.text(L.t('fNo'), x + w / 2, m, L.ui.fit(L.t('fNo'), fs * 1.2, w - 8 * u), C.red, 'center', 800); c.globalAlpha = 1;
  }
  function rows(x, m, w, hh, fs, col, a, b, d) { L.text(a, x, m - hh * 0.27, L.ui.fit(a, fs, w), col, 'left', 800, 0.95); if (b) L.text(b, x, m, L.ui.fit(b, fs * 0.92, w), '#d8f6ff', 'left', 600, 0.9); if (d) L.text(d, x, m + hh * 0.26, L.ui.fit(d, fs * 0.92, w), '#d8f6ff', 'left', 600, 0.9); }

  /* ---------- nakladka TV na cala strone ---------- */
  L.tv = { el: null, sync: function () {
    var T = L.tv, on = !!L.opt.tv, d, c, x, im, r, i; if (!on && !T.el) return; if (!T.el) {
      if (!document.body || !document.body.appendChild) return; d = T.el = document.createElement('div'); d.id = 'tv'; d.innerHTML = '<i class="n"></i><i class="l"></i><i class="v"></i>'; document.body.appendChild(d);
      try { c = L.mk(128, 128); x = c.getContext('2d'); im = x.createImageData(128, 128); r = L.rng(3391); for (i = 0; i < im.data.length; i += 4) { im.data[i] = im.data[i + 1] = im.data[i + 2] = r() * 255; im.data[i + 3] = 255; } x.putImageData(im, 0, 0); d.firstChild.style.backgroundImage = 'url(' + c.toDataURL() + ')'; } catch (e) {}
    } T.el.style.display = on ? 'block' : 'none';
  } };
})(window.L);

/* Czasteczki, wybuchy, fale uderzeniowe */
(function (L) {
  'use strict';
  var V = L.view, P = [], R = [], N = 220, head = 0, i;
  for (i = 0; i < N; i++) P.push({ l: 0, m: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 1, c: '', d: 0 });
  var F = L.fx = {};
  /* dym: osobna pula, rysowana pod swiatlem. Klab rosnie i blednie, a na poczatku zarzy sie od ognia. hot = ulamek zycia z zarem */
  var D = [], ND = 84, dh = 0, GR = ['#77717c', '#57525e']; for (i = 0; i < ND; i++) D.push({ l: 0, m: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 1, k: 0 });
  F.smoke = function (x, y, z, vx, vy, vz, life, size) { dh = (dh + 1) % Math.ceil(ND * L.q.parts / 220); var p = D[dh]; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.l = p.m = life; p.s = size; p.k = dh & 1; };
  F.reset = function () { for (i = 0; i < N; i++) P[i].l = 0; for (i = 0; i < ND; i++) D[i].l = 0; R = []; };
  F.part = function (x, y, z, vx, vy, vz, life, size, col, drag) {
    head = (head + 1) % L.q.parts; var p = P[head];
    p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.l = p.m = life; p.s = size; p.c = col; p.d = drag || 0;
  };
  F.burst = function (x, y, z, n, sp, life, size, cols) {
    n = Math.ceil(n * L.q.parts / 220); for (var k = 0; k < n; k++) {
      var a = Math.random() * L.TAU, q = Math.random() * 2 - 1, w = Math.sqrt(1 - q * q), s = sp * (0.25 + Math.random() * 0.9);
      F.part(x, y, z, Math.cos(a) * w * s, q * s, Math.sin(a) * w * s, life * (0.5 + Math.random() * 0.7), size * (0.5 + Math.random()), cols[k % cols.length], 1.6);
    }
  };
  /* ---------- fale uderzeniowe ---------- */
  /* Gotowy krag: ostry, rozzarzony brzeg i promieniste smugi, ktore gasna ku srodkowi. k: 0 ogien, 1 blekit, 2 fiolet */
  var WT = [[255, 128, 48], [84, 176, 255], [176, 104, 255]], WS = [], wn = 0, wi = 0;
  L.wave = function (k) {
    var n = L.q.hi ? 256 : 128; if (wn !== n) { WS = []; wn = n; } if (WS[k]) return WS[k];
    var c = L.mk(n, n), x = c.getContext('2d'), im = x.createImageData(n, n), D = im.data, T = WT[k], S = [], a, d, e, h, i, j, o = 0, u, v, q; for (i = 0; i < 360; i++) { a = i / 360 * L.TAU; S.push(0.35 + 0.8 * L.noise3(Math.cos(a) * 7 + 9, Math.sin(a) * 7 + 9, k + 2) + 0.35 * L.noise3(Math.cos(a) * 23 + 40, Math.sin(a) * 23 + 40, k + 5)); }
    for (j = 0; j < n; j++) for (i = 0; i < n; i++, o += 4) {
      u = (i + 0.5) / n * 2 - 1; v = (j + 0.5) / n * 2 - 1; d = Math.sqrt(u * u + v * v); if (d >= 1) continue; q = S[Math.floor((Math.atan2(v, u) / L.TAU + 0.5) * 359.9)];
      h = L.smooth(0.3, 0.92, d); h = h * h * h * 0.85 * q * L.smooth(1, 0.94, d); e = (d - 0.925) / 0.021; e = Math.exp(-e * e) * (0.7 + 0.3 * q) * L.smooth(1, 0.98, d); a = Math.min(1, h + e); if (a <= 0) continue; e = Math.min(1, e / a);
      D[o] = T[0] + (255 - T[0]) * e; D[o + 1] = T[1] + (255 - T[1]) * e; D[o + 2] = T[2] + (255 - T[2]) * e; D[o + 3] = a * 255;
    }
    x.putImageData(im, 0, 0); c.own = n > 128; /* duza fala ma na karcie wlasna teksture, zeby nie wypchnac liter z atlasu */ return (WS[k] = c);
  };
  /* wszystko, co moze zablysnac w walce, po kolei; gl.js przesyla to na karte przed walka. Nowy kolor iskry, strzalu albo swiatla dopisz tutaj */
  var HOT = ['#eef8ff', '#ff9a3c', '#6fd0ff', '#8fdcff', '#a8e6ff', '#ffc46b', '#ff8a3a', '#a8ecff', '#ff6a4a', '#ff5ad0', '#ffd24a', '#ffa040', '#ff4a6a', '#c79bff', '#b98aff', '#3aa0ff', '#8fc4ff', '#dfe9f2', '#e6fbff', '#ff3b54', '#ff4a7a', '#ff6a9a', '#ffb08a', '#ff8a4a', '#ffb04a', '#ffd0a0', '#ffd0c0', '#ffd27a', '#f6ecff', '#ff6a2c', '#ffb060', '#ffd9a8', '#cfe6ff', '#ffc98a', '#7fb6ff', '#9a78ff', '#ffffff'];
  F.sprite = function (i) { if (i < HOT.length) return L.glowSprite(HOT[i], false); i -= HOT.length; if (!i) return L.glowSprite('#ffffff', true); i--; if (i < 10) return L.blast.puffs()[i < 5 ? 0 : 1][i % 5]; i -= 10; if (i < 2) return L.sky.parts(i); i -= 2; return i < 3 && L.qLevel > 0 ? L.wave(i) : null; };
  F.warm = function () { if (L.qLevel > 0) { wi = (wi + 1) % 3; L.wave(wi); } }; /* po jednym na klatke, zanim cokolwiek wybuchnie */
  /* Fala to krag lezacy w przestrzeni (osie u i w) i slaba kula. hor: nad planeta krag lezy rowno z gruntem; late: o ile s pozniej rusza */
  F.hor = false;
  F.ring = function (x, y, z, max, col, life, late) {
    var h = L.hex(col), a = (x * 0.013 + z * 0.007) % L.TAU, b = F.hor ? 0.05 : 0.3 + 0.2 * Math.sin(x * 0.02 + y * 0.03), g = { x: x, y: y, z: z, m: max, c: col, l: life || 0.5, t: -(late || 0), k: h[0] > h[2] * 1.12 ? 0 : h[0] > h[1] ? 2 : 1, ux: Math.cos(a), uz: Math.sin(a), wx: -Math.sin(a) * Math.cos(b), wy: Math.sin(b), wz: Math.cos(a) * Math.cos(b), hit: max < 260 };
    R.push(g); if (R.length > 14) R.shift();
  };
  function reach(a) { a = 1 - a; return 1 - a * a * a; } /* rusza gwaltownie, potem zwalnia */
  function wave(g) {
    var c = L.ctx, q = L.toCam(g.x, g.y, g.z), a = g.t / g.l, e = (1 - a) * Math.min(1, a * 14 + 0.3), x = q.sx, y = q.sy, k = V.f / q.z, r = g.m * reach(a) * k, ax, ay, s; if (q.z < 10 || r < 1) return;
    if (L.qLevel < 1) { if (r > V.W * 1.2) return; c.strokeStyle = g.c; c.beginPath(); c.arc(x, y, r, 0, L.TAU); c.globalAlpha = e * 0.8; c.lineWidth = Math.max(1, e * 4 * V.u); c.stroke(); return; } /* iPhone 4s: jeden okrag, jak dawniej */
    e *= L.clamp(2.4 - r / V.W, 0, 1); if (e <= 0.01) return; s = L.wave(g.k); if (L.q.hi) { c.globalAlpha = e * e * 0.34; c.drawImage(s, x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6); }
    c.save(); q = L.dirCam(g.ux, 0, g.uz); ax = q.x * k; ay = -q.y * k; q = L.dirCam(g.wx, g.wy, g.wz); e *= 0.55 + 0.45 * (1 - a); r = g.m * reach(a); c.transform(ax * r, ay * r, q.x * k * r, -q.y * k * r, x, y); c.globalAlpha = e; c.drawImage(s, -1, -1, 2, 2); c.beginPath(); c.arc(0, 0, 0.925, 0, L.TAU); c.restore(); c.globalAlpha = e * 0.8; c.strokeStyle = '#fff4e4'; c.lineWidth = Math.max(0.7, (1 - a) * 1.8 * V.u); c.stroke();
    if (L.q.hi && g.m > 160 && a < 0.3) { e = 1 - a / 0.3; r = g.m * k * (0.7 + 2 * a); c.globalAlpha = e * 0.8; c.drawImage(L.glowSprite(g.c, true), x - r * 1.7, y - r * 0.05, r * 3.4, r * 0.1); } /* poziomy blysk jak w obiektywie */
  }
  F.boom = function (x, y, z, sc, col, flat) { /* flat: bez okregu na ekranie, gdy fala idzie po gruncie */
    F.burst(x, y, z, 26, sc * 5, 0.9, sc * 0.55, [col, '#eef8ff', '#ff9a3c', col]);
    F.part(x, y, z, 0, 0, 0, 0.24, sc * 3, '#ffc46b', 0); if (flat) return; F.ring(x, y, z, sc * 7.5, col, 0.55 + Math.min(0.5, sc * 0.008)); if (sc > 26 && L.qLevel > 0) F.ring(x, y, z, sc * 4.6, '#ffb070', 0.8, 0.12);
  };
  /* Smugi dzialek: poswiata, obrecz i bialy rdzen. Poswiata to miekka plama rozciagnieta wzdluz smugi, a nie filtr, wiec wyglada tak samo w obu silnikach; na poziomie 0 jej nie ma. */
  var MZ = 0, ms = 1;
  F.muzzle = function (side) { MZ = 1; ms = side; };
  F.hitFlash = function (x, y, z) { if (L.qLevel > 0) F.part(x, y, z, 0, 0, 0, 0.16, 15, '#6fd0ff', 0); };
  F.bolts = function (B) {
    var c = L.ctx, u = V.u, i, e, p, ax, ay, w, dx, dy, l, r, lv = L.qLevel, g = lv > 0 ? L.glowSprite('#2f9bff', true) : null; L.add(); c.lineCap = 'round';
    for (i = 0; i < B.length; i++) {
      e = B[i]; p = L.toCam(e.x, e.y, e.z); if (p.z < 8) continue; ax = p.sx; ay = p.sy; w = Math.max(1.6, 420 / p.z * u); p = L.toCam(e.x - e.dx * 46, e.y - e.dy * 46, e.z - e.dz * 46); if (p.z < 6) continue;
      if (g) { dx = ax - p.sx; dy = ay - p.sy; l = Math.sqrt(dx * dx + dy * dy); r = L.clamp(w * 5.5, 9 * u, 64 * u); c.save(); c.translate((ax + p.sx) / 2, (ay + p.sy) / 2); c.rotate(Math.atan2(dy, dx)); c.globalAlpha = 0.95; c.drawImage(g, -l / 2 - r, -r, l + 2 * r, 2 * r); if (lv > 1) { r *= 0.45; c.drawImage(g, -l / 2 - r, -r, l + 2 * r, 2 * r); } c.restore(); L.glow(ax, ay, Math.max(5 * u, w * 2.1), '#8fdcff', 0.8, false); }
      c.strokeStyle = '#1f9dff'; c.globalAlpha = 0.6; c.lineWidth = w * 1.9; c.beginPath(); c.moveTo(p.sx, p.sy); c.lineTo(ax, ay); c.stroke(); c.strokeStyle = '#eafaff'; c.globalAlpha = 1; c.lineWidth = w * 0.8; c.stroke();
    }
    c.lineCap = 'butt'; if (g && MZ > 0.02) { ax = V.cx + ms * 0.34 * V.f; ay = V.cy + 0.3 * V.f; L.glow(ax, ay, 120 * u, '#2f9bff', 0.75 * MZ, true); L.glow(ax, ay, 30 * u * (0.6 + 0.4 * MZ), '#a8e6ff', 0.8 * MZ, false); }
  };
  F.shot = function (x, y, r, col, a) { if (L.qLevel > 1) L.glow(x, y, r * 2.7, col, 0.55 * a, true); L.glow(x, y, r, col, a, false); };
  F.update = function (dt) {
    MZ = Math.max(0, MZ - dt * 9);
    for (i = 0; i < N; i++) { var p = P[i]; if (p.l <= 0) continue; p.l -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.d) { var k = Math.exp(-p.d * dt); p.vx *= k; p.vy *= k; p.vz *= k; } }
    for (i = 0; i < ND; i++) { p = D[i]; if (p.l <= 0) continue; p.l -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; k = 1 - 1.4 * dt; p.vx *= k; p.vy *= k; p.vz *= k; }
    for (i = R.length - 1; i >= 0; i--) { p = R[i]; p.t += dt; if (p.t >= p.l) { R.splice(i, 1); continue; } if (!p.hit && p.t > 0) { k = L.len(p.x - L.cam.x, p.y - L.cam.y, p.z - L.cam.z); if (p.m * reach(p.t / p.l) > k) { p.hit = true; L.hud.shake = Math.min(1, L.hud.shake + 0.45 * (1 - p.t / p.l)); } } } /* fala przechodzi przez statek */
  };
  F.draw = function () {
    var c = L.ctx, q, a, r, hot = 0, m = Math.min(V.W, V.H) * 0.2;
    for (i = 0; i < ND; i++) { var d = D[i]; if (d.l <= 0) continue; q = L.toCam(d.x, d.y, d.z); if (q.z < 12) continue; a = d.l / d.m; if (a > 0.72) hot = 1; r = d.s * (2.6 - 1.9 * a) / q.z * V.f; if (r > m) { a *= m / r; r = m; } L.glow(q.sx, q.sy, Math.max(1.4, r), GR[d.k], Math.min(1, a * 1.5) * 0.85, true); }
    L.add(); if (hot) for (i = 0; i < ND; i++) { d = D[i]; a = d.l / d.m; if (a < 0.72) continue; q = L.toCam(d.x, d.y, d.z); if (q.z < 12) continue; r = Math.min(m, d.s * 0.8 / q.z * V.f); L.glow(q.sx, q.sy, Math.max(1.2, r), '#ff8a3a', (a - 0.72) * 3.4, false); }
    for (i = 0; i < N; i++) { var p = P[i]; if (p.l <= 0) continue; q = L.toCam(p.x, p.y, p.z); if (q.z < 4) continue; a = p.l / p.m; r = p.s / q.z * V.f * (0.5 + a * 0.5); var mx = Math.min(V.W, V.H) * 0.14; if (r > mx) { a *= Math.max(0.14, mx / r * 0.8); r = mx; } L.glow(q.sx, q.sy, Math.max(1, r), p.c, a, r > mx * 0.6); }
    F.warm(); for (i = 0; i < R.length; i++) if (R[i].t > 0) wave(R[i]);
    L.norm();
  };
})(window.L);

/* Niska orbita: horyzont, teren w perspektywie, miasta i promien, ktory je pali.
   Grunt jest paraboloida y = -G - (x^2 + z^2) / 2R. Ma wygodna ceche: horyzont widac zawsze w poziomej odleglosci sqrt(2 R h) od oka. */
(function (L) {
  'use strict';
  var V = L.view, C = L.col, F = L.fx, cam = L.cam, G = 700, R = 20000, S = 6400, RC = 190;
  var O = L.orbit = { G: G, MIN: 150, TOP: 760, HOV: 330, RC: RC, CITY: [[-520, 1640], [700, 1290], [60, -980]] };
  O.gy = function (x, z) { return -G - (x * x + z * z) / (2 * R); };
  O.alt = function (x, y, z) { return y + G + (x * x + z * z) / (2 * R); };
  function rgb(a, k) { return 'rgb(' + Math.round(a[0] * k) + ',' + Math.round(a[1] * k) + ',' + Math.round(a[2] * k) + ')'; }
  function mix(a, b, q) { return [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, a[2] + (b[2] - a[2]) * q]; }

  /* ---------- wielokat na gruncie, przyciety do plaszczyzny przed okiem ---------- */
  var QX = [], QY = [], QZ = [], NEAR = 12;
  function pt(x, z, i) { var p = L.toCam(x, O.gy(x, z), z); QX[i] = p.x; QY[i] = p.y; QZ[i] = p.z; }
  function trace(n) {
    var c = L.ctx, i, j, a, b, q, on = false, w; c.beginPath();
    function out(x, y, z) { x = V.cx + x / z * V.f; y = V.cy - y / z * V.f; if (on) c.lineTo(x, y); else { c.moveTo(x, y); on = true; } }
    for (i = 0; i < n; i++) { j = (i + 1) % n; a = QZ[i] >= NEAR; b = QZ[j] >= NEAR; if (a) out(QX[i], QY[i], QZ[i]); if (a !== b) { q = (NEAR - QZ[i]) / (QZ[j] - QZ[i]); w = NEAR; out(QX[i] + (QX[j] - QX[i]) * q, QY[i] + (QY[j] - QY[i]) * q, w); } }
    if (on) c.closePath(); return on;
  }
  function ring(k, n) { var r = O.hor * k, i, a; for (i = 0; i < n; i++) { a = L.TAU * i / n; pt(cam.x + Math.cos(a) * r, cam.z + Math.sin(a) * r, i); } return trace(n); }
  /* plama swiatla lub cienia lezaca plasko na gruncie */
  function flat(x, z, r, col, a, soft) {
    var c = L.ctx, y = O.gy(x, z), p = L.toCam(x, y, z), x0, y0, x1, y1, x2, y2; if (p.z < r * 0.8 + 20 || a <= 0.01) return; x0 = p.sx; y0 = p.sy; if (r / p.z * V.f < 1.5) return;
    p = L.toCam(x + r, y, z); x1 = p.sx - x0; y1 = p.sy - y0; p = L.toCam(x, y, z + r); x2 = p.sx - x0; y2 = p.sy - y0; x = Math.abs(x1) + Math.abs(x2); y = Math.abs(y1) + Math.abs(y2);
    if (x0 + x < 0 || x0 - x > V.W || y0 + y < 0 || y0 - y > V.H) return;
    c.save(); c.transform(x1, y1, x2, y2, x0, y0); c.globalAlpha = a > 1 ? 1 : a; c.drawImage(L.glowSprite(col, soft), -1, -1, 2, 2); c.restore();
  }

  O.pool = flat;

  /* ---------- teren oszczedny: plamy, pekniecia i gradient z kilku pierscieni ---------- */
  var feat = {};
  function make(type) {
    var r = L.rng(type.length * 977 + type.charCodeAt(1) * 31), p = L.PAL[type], i, k, a, o = { b: [], l: [] }, cols = { oruna: [[86, 38, 28], [184, 104, 60], [224, 164, 106], [104, 46, 32]], sellen: [[66, 98, 142], [186, 208, 228], [84, 118, 158], [220, 234, 244]], talweg: [[58, 110, 66], [156, 138, 98], [66, 122, 72], [104, 118, 76]], karbon: [[14, 10, 14], [112, 78, 70], [26, 18, 22], [90, 58, 54]] }[type] || [p.a, p.b];
    for (i = 0; i < 40; i++) { var d = Math.pow(r(), 0.75) * 4200, w = r() * L.TAU, x = Math.cos(w) * d, z = Math.sin(w) * d, s = i % 2 ? 90 + r() * 170 : 260 + r() * 560, e = 0.4 + r() * 0.5, t = r() * 3, q = []; for (k = 0; k < 9; k++) { a = L.TAU * k / 9; d = s * (0.65 + r() * 0.6); q.push(x + Math.cos(a) * d * Math.cos(t) - Math.sin(a) * d * e * Math.sin(t), z + Math.cos(a) * d * Math.sin(t) + Math.sin(a) * d * e * Math.cos(t)); } /* duze plamy i mniejsze obok siebie daja poczucie ruchu */ o.b.push({ x: x, z: z, r: s * 1.3, p: q, c: rgb(cols[i % cols.length], 0.74) }); }
    for (i = 0; i < 9; i++) { x = (r() - 0.5) * 7000; z = (r() - 0.5) * 7000; a = r() * L.TAU; q = []; for (k = 0; k < 7; k++) { q.push(x, z); a += (r() - 0.5) * 1.3; x += Math.cos(a) * 420; z += Math.sin(a) * 420; } o.l.push(q); }
    o.lc = { karbon: '#ff7a2c', sellen: '#2b5f8c', oruna: '#35191a', talweg: '#0b3446' }[type] || '#333'; o.hot = type === 'karbon'; return o;
  }
  function simple(type) {
    var c = L.ctx, f = feat[type] || (feat[type] = make(type)), p = L.PAL[type], lo = L.qLevel === 0, i, k, b, d, q, n, ok, m = lo ? 22 : 40, hz = mix(p.atm, [30, 40, 60], 0.45), gr = { talweg: [10, 66, 92], sellen: [128, 154, 182], oruna: [140, 74, 46], karbon: [48, 33, 36] }[type] || p.b, KS = [0.7, 0.48, 0.32, 0.2], e = lo ? 20 : 32;
    for (i = 0; i < 4; i++) { if (!ring(KS[i], e)) continue; c.fillStyle = rgb(mix(hz, gr, (i + 1) / 4), 0.5 + i * 0.03); c.fill(); }
    for (i = 0; i < m; i++) {
      b = f.b[i]; q = L.toCam(b.x, O.gy(b.x, b.z), b.z); d = L.len(q.x, q.y, q.z); if (q.z < -b.r || d > O.hor + b.r || q.z > 0 && Math.abs(q.x) - b.r * 1.5 > q.z * V.W / V.f) continue;
      n = b.p.length / 2; for (k = 0; k < n; k++) pt(b.p[k * 2], b.p[k * 2 + 1], k); if (!trace(n)) continue; c.globalAlpha = 0.66 * L.clamp(1.25 - d / O.hor, 0, 1); c.fillStyle = b.c; c.fill();
    }
    c.strokeStyle = f.lc; m = lo ? 5 : 9; if (f.hot) L.add();
    for (i = 0; i < m; i++) { q = f.l[i]; n = q.length / 2; ok = false; c.beginPath(); d = 1e9; for (k = 0; k < n; k++) { b = L.toCam(q[k * 2], O.gy(q[k * 2], q[k * 2 + 1]), q[k * 2 + 1]); if (b.z < 60) { ok = false; continue; } if (ok) c.lineTo(b.sx, b.sy); else c.moveTo(b.sx, b.sy); ok = true; d = Math.min(d, b.z); } if (d > 1e8) continue; c.globalAlpha = 0.8 * L.clamp(1.2 - d / O.hor, 0, 1); c.lineWidth = L.clamp(26 / d * V.f, 0.8, 7 * V.u); c.stroke(); }
    if (f.hot) L.norm(); c.globalAlpha = 1;
  }

  /* ---------- teren dokladny: obraz z gory rozkladany wierszami ----------
     1) obrot obrazu do kierunku lotu (osobno blisko i daleko), 2) kazdy wiersz bufora to jedna linia gruntu,
     3) bufor trafia na ekran siatka, ktorej wezly leza dokladnie tam, gdzie rzutuje je kamera (drape).
     Sam krok 2 zaklada plaski grunt. Bez kroku 3 tekstura lezala do 40 px obok miast i horyzontu i w zakretach plywala. */
  var TA = null, TB = null, BU = null, bw0 = 0, bh0 = 0, TT = new Float32Array(2400), VV = new Float32Array(2400), lrx = 1, lrz = 0;
  /* kafel drobnej rzezby (skaly, fale), powtarzalny na brzegach: bez niego teren z bliska jest rozmyty */
  var TL = null, TS = 1.5625, TN = 512;
  function tile() {
    if (TL) return TL; TL = L.mk(TN, TN); var c = TL.getContext('2d'), im = c.createImageData(TN, TN), d = im.data, h = new Float32Array(TN * TN), r = L.rng(3391), o, i, j, cell, n, g, x, y, x0, y0, x1, y1, u, v, w, a, k;
    for (o = 0; o < 4; o++) { cell = 32 >> o; n = TN / cell; w = [1, 0.7, 0.42, 0.24][o]; g = new Float32Array(n * n); for (i = 0; i < g.length; i++) g[i] = r();
      for (j = 0; j < TN; j++) { y0 = j / cell | 0; y1 = (y0 + 1) % n; v = j / cell - y0; v = v * v * (3 - 2 * v); for (i = 0; i < TN; i++) { x0 = i / cell | 0; x1 = (x0 + 1) % n; u = i / cell - x0; u = u * u * (3 - 2 * u); x = g[y0 * n + x0] + (g[y0 * n + x1] - g[y0 * n + x0]) * u; y = g[y1 * n + x0] + (g[y1 * n + x1] - g[y1 * n + x0]) * u; h[j * TN + i] += (x + (y - x) * v) * w; } } }
    for (j = 0; j < TN; j++) for (i = 0; i < TN; i++) { a = h[((j + 1) % TN) * TN + (i + 1) % TN] - h[((j + TN - 1) % TN) * TN + (i + TN - 1) % TN]; k = (j * TN + i) * 4; d[k] = d[k + 1] = d[k + 2] = a > 0 ? 255 : 0; d[k + 3] = Math.min(110, Math.abs(a) * (a > 0 ? 190 : 330)); }
    c.putImageData(im, 0, 0); return TL;
  }
  /* mgla widziana z gory: kolo o promieniu horyzontu, gestsze ku brzegowi. Zalezy tylko od odleglosci, wiec w zakrecie stoi w miejscu */
  var HZ = {};
  function haze(type, col) {
    var n = 256, s = HZ[type], x, im, d, i, j, o = 0, u, v; if (s) return s; s = HZ[type] = L.mk(n, n); x = s.getContext('2d'); im = x.createImageData(n, n); d = im.data;
    for (j = 0; j < n; j++) for (i = 0; i < n; i++, o += 4) { u = (i + 0.5) / n * 2 - 1; v = (j + 0.5) / n * 2 - 1; d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 240 * L.smooth(0.3, 0.97, Math.sqrt(u * u + v * v)); } x.putImageData(im, 0, 0); return s;
  }
  function level(tex, tc, N, a, b, hor2, rx, rz, hz, buf, q, m, Xm, fine) {
    var n = tex.width, f = V.f, i, t, v, u, umax = 1, ud = 1, Xd = Math.sqrt(V.W * V.W + V.H * V.H) * 0.515 + 2, k, x, v0 = VV[a], v1 = VV[b], sc = 2 * S / n, sx, sw, sy, sh, xl, W = tc.canvas.width;
    for (i = a; i < b; i++) { v = (VV[i] + VV[i + 1]) / 2; t = (TT[i] + TT[i + 1]) / 2; u = Math.sqrt(Math.max(0, hor2 - v * v)); x = Math.min(Xm * t / f, u); if (x > umax) umax = x; u = Math.min(Xd * t / f, u); if (u > ud) ud = u; } /* kazdy wiersz, tak samo jak nizej: przy horyzoncie sasiednie roznia sie o setki jednostek */ umax += 4; ud = Math.max(ud + 4, umax);
    k = Math.min(N / Math.max(2 * ud, v1 - v0), fine ? 0.9 : 1.4 / sc); /* gestosc z najszerszego ukladu: przechyl w zakrecie nie zmienia ostrosci */ var fx = -rz, fz = rx, px = cam.x, pz = cam.z;
    tc.setTransform(1, 0, 0, 1, 0, 0); tc.clearRect(0, 0, W, W);
    tc.setTransform(k * sc * rx, -k * sc * fx, -k * sc * rz, k * sc * fz, k * ((-S - px) * rx + (S - pz) * rz + umax), k * (v1 - (-S - px) * fx - (S - pz) * fz)); tc.drawImage(tex, 0, 0);
    if (fine && k > 0.05) { /* krycie zalezy od odleglosci kafla, wiec miedzy czescia bliska i daleka nie ma szwu */
      var T = TN * TS, im = tile(), cx = px + (v0 + v1) / 2 * fx, cz = pz + (v0 + v1) / 2 * fz, rr = Math.sqrt(umax * umax + (v1 - v0) * (v1 - v0) / 4), ix, iz, gx, gz, uu, vv, al, A2 = hor2 / (2 * R); A2 *= A2;
      for (iz = Math.floor((cz - rr) / T); iz <= Math.floor((cz + rr) / T); iz++) for (ix = Math.floor((cx - rr) / T); ix <= Math.floor((cx + rr) / T); ix++) {
        gx = (ix + 0.5) * T - px; gz = (iz + 0.5) * T - pz; uu = gx * rx + gz * rz; vv = gx * fx + gz * fz; if (Math.abs(uu) - T * 0.71 > umax || vv + T * 0.71 < v0 || vv - T * 0.71 > v1) continue;
        al = L.clamp(1.35 - Math.sqrt(uu * uu + vv * vv + A2) / 2100, 0, 1) * fine; if (al < 0.03) continue; tc.globalAlpha = al;
        gx = ix * T - px; gz = (iz + 1) * T - pz; tc.setTransform(k * TS * rx, -k * TS * fx, -k * TS * rz, k * TS * fz, k * (gx * rx + gz * rz + umax), k * (v1 - gx * fx - gz * fz)); tc.drawImage(im, 0, 0);
      } tc.globalAlpha = 1;
    }
    i = Math.sqrt(hor2); t = k * i * 2 / hz.width; tc.setTransform(t, 0, 0, t, k * (umax - i), k * (v1 - i)); tc.drawImage(hz, 0, 0);
    for (i = a; i < b; i++) {
      t = (TT[i] + TT[i + 1]) / 2; v = (VV[i] + VV[i + 1]) / 2; u = hor2 - v * v; if (u <= 0) continue; xl = Math.min(Xm, Math.sqrt(u) * f / t); x = xl * t / f;
      sx = Math.max(0, (umax - x) * k); sw = Math.min(2 * x * k, W - sx); sy = Math.max(0, (v1 - VV[i + 1]) * k); sh = Math.max(0.5, (VV[i + 1] - VV[i]) * k); if (sy + sh > W) sy = W - sh; if (sw < 1 || xl < 1) continue;
      buf.drawImage(tc.canvas, sx, sy, sw, sh, (Xm - xl) * q, m - 1 - i, 2 * xl * q, 1);
    }
  }
  var DR = null, NX = 20, NY = 12, PX = [], PY = [], PO = [], IR = [], IC = [];
  function drape(bw, m, q, Xm, rx, rz, al) { /* siatka: wiersze gestsze przy horyzoncie, wycinki w calych pikselach */
    var c = L.ctx, K = V.s, i, j, k, u, v, r, p, x, z, h2 = O.hor * O.hor, N = NX + 1, n = 0, w, h, e1x, e1y, e2x, e2y, ox, oy, o = al < 1 ? 0 : 1, sx, sy;
    for (i = 0; i <= NY; i++) { k = Math.round(m * (1 - Math.pow(1 - i / NY, 1.6))); if (!n || k > IR[n - 1]) IR[n++] = k; } for (j = 0; j <= NX; j++) IC[j] = Math.round(bw * j / NX);
    for (i = 0; i < n; i++) for (j = 0; j <= NX; j++) {
      k = i * N + j; u = TT[IR[i]] * (IC[j] / q - Xm) / V.f; v = VV[IR[i]]; r = u * u + v * v; PO[k] = r > h2; if (r > h2) { r = Math.sqrt(h2 / r); u *= r; v *= r; } /* za horyzontem: na linie horyzontu */
      x = cam.x + u * rx - v * rz; z = cam.z + u * rz + v * rx; p = L.toCam(x, O.gy(x, z), z); if (p.z < 1) PO[k] = 2; PX[k] = p.sx; PY[k] = p.sy;
    }
    DR = { bw: bw, m: m, q: q, Xm: Xm, rx: rx, rz: rz, n: n }; c.save(); c.globalAlpha = al;
    for (i = n - 2; i >= 0; i--) for (j = 0; j < NX; j++) { /* od najdalszych; bufor ma gore przy horyzoncie */
      k = i * N + j; if (PO[k] === 2 || PO[k + 1] === 2 || PO[k + N] === 2 || PO[k + N + 1] === 2 || PO[k] && PO[k + 1] && PO[k + N] && PO[k + N + 1]) continue; w = IC[j + 1] - IC[j]; h = IR[i + 1] - IR[i]; if (w < 1) continue;
      e1x = (PX[k + 1] - PX[k] + PX[k + N + 1] - PX[k + N]) / 2; e1y = (PY[k + 1] - PY[k] + PY[k + N + 1] - PY[k + N]) / 2; e2x = (PX[k] - PX[k + N] + PX[k + 1] - PX[k + N + 1]) / 2; e2y = (PY[k] - PY[k + N] + PY[k + 1] - PY[k + N + 1]) / 2;
      ox = (PX[k] + PX[k + 1] + PX[k + N] + PX[k + N + 1]) / 4; oy = (PY[k] + PY[k + 1] + PY[k + N] + PY[k + N + 1]) / 4; u = (Math.abs(e1x) + Math.abs(e2x)) / 2 + 3; v = (Math.abs(e1y) + Math.abs(e2y)) / 2 + 3; if (ox + u < 0 || ox - u > V.W || oy + v < 0 || oy - v > V.H) continue;
      ox -= (e1x + e2x) / 2; oy -= (e1y + e2y) / 2; sx = IC[j] - (j ? o : 0); sy = m - IR[i + 1]; r = sy ? o : 0; x = w + (j ? o : 0) + (j < NX - 1 ? o : 0); z = h + r + (i ? o : 0); /* zakladka jednego piksela zakrywa styki */
      c.setTransform(K * e1x / w, K * e1y / w, K * e2x / h, K * e2y / h, K * ox, K * oy); c.drawImage(BU.canvas, sx, sy - r, x, z, j ? -o : 0, -r, x, z);
    } c.restore();
  }
  /* dla testow: gdzie na ekranie ostatnia siatka polozyla punkt gruntu (x, z); null, gdy go nie ma w buforze */
  O.drawn = function (x, z) {
    var d = DR, i, j, k, N = NX + 1, u, v, g, r, a, b, e; if (!d) return null; x -= cam.x; z -= cam.z; u = x * d.rx + z * d.rz; v = -x * d.rz + z * d.rx; for (i = 0; i < d.m && VV[i + 1] < v; i++); if (i >= d.m || v < VV[0]) return null;
    g = (v - VV[i]) / (VV[i + 1] - VV[i]); r = i + g; u = (u / (TT[i] + (TT[i + 1] - TT[i]) * g) * V.f + d.Xm) * d.q; if (u < 0 || u > d.bw) return null; for (i = 0; i < d.n - 2 && IR[i + 1] < r; i++); for (j = 0; j < NX - 1 && IC[j + 1] < u; j++);
    a = (u - IC[j]) / (IC[j + 1] - IC[j]) - 0.5; b = (r - IR[i]) / (IR[i + 1] - IR[i]) - 0.5; k = i * N + j; e = function (P) { return (P[k] + P[k + 1] + P[k + N] + P[k + N + 1]) / 4 + (P[k + 1] - P[k] + P[k + N + 1] - P[k + N]) / 2 * a + (P[k + N] - P[k] + P[k + N + 1] - P[k + 1]) / 2 * b; }; return [e(PX), e(PY)];
  };
  function warp(tex, al, fine, hz) {
    var q = L.q.gs, f = V.f, rx, rz, i, m = 0, N = L.q.tex ? 1280 : 640, l, cp, sp, cr, sr, nx = cam.x / R, ny, nz = cam.z / R, wx, wy, wz, Xm = 0, Y0 = 1e9, Y1 = -1e9;
    /* pion miejscowy: daleko od srodka grunt jest pochylony do kilku stopni */
    ny = 1 / Math.sqrt(1 + nx * nx + nz * nz); nx *= ny; nz *= ny; sp = cam.fx * nx + cam.fy * ny + cam.fz * nz; cp = Math.sqrt(Math.max(0, 1 - sp * sp));
    wx = ny * cam.fz - nz * cam.fy; wz = nx * cam.fy - ny * cam.fx; l = Math.sqrt(wx * wx + wz * wz); if (cp > 0.002 && l > 0.001) { lrx = wx / l; lrz = wz / l; } rx = lrx; rz = lrz; wy = -(rx * nx + rz * nz) / ny;
    cr = rx * cam.rx + wy * cam.ry + rz * cam.rz; sr = rx * cam.ux + wy * cam.uy + rz * cam.uz; l = Math.sqrt(cr * cr + sr * sr) || 1; cr /= l; sr /= l;
    for (i = 0; i < 4; i++) { var X = i & 1 ? V.W - V.cx : -V.cx, Y = i & 2 ? V.cy - V.H : V.cy, a = X * cr + Y * sr, b = Y * cr - X * sr; Xm = Math.max(Xm, Math.abs(a)); Y0 = Math.min(Y0, b); Y1 = Math.max(Y1, b); }
    Xm = Xm * 1.03 + 2; Y0 -= 4; Y1 += 0.05 * f; /* zapas: siatka przesuwa brzegi o kilkadziesiat pikseli */ var A = O.alt(cam.x, cam.y, cam.z), An = A * ny, mx = Math.min(2398, Math.ceil((Y1 - Y0) * q)), t, v, y, h, d, q2;
    for (i = 0; i <= mx; i++) { y = (Y0 + i / q) / f; h = cp - y * sp; d = sp + y * cp; q2 = h * h / (2 * R); t = d * d - 4 * q2 * An; if (d >= 0 || t < 0) break; t = 2 * An / (-d + Math.sqrt(t)); v = t * h; if (i && v <= VV[i - 1]) break; TT[i] = t; VV[i] = v; m = i; }
    if (m < 2) return;
    var bw = Math.ceil(2 * Xm * q), big = Math.ceil((Math.sqrt(V.W * V.W + V.H * V.H) * 1.2 + 8) * q); if (!BU || bw0 !== big) { BU = L.mk(big, big).getContext('2d'); bw0 = big; } if (!TA || TA.canvas.width !== N) { TA = L.mk(N, N).getContext('2d'); TB = L.mk(N, N).getContext('2d'); }
    bw = Math.min(bw, big); m = Math.min(m, big); BU.clearRect(0, 0, bw + 1, m + 1); var mid = Math.sqrt(TT[0] * TT[m]), s = 1; while (s < m - 1 && TT[s] < mid) s++;
    level(tex, TA, N, 0, s, 2 * R * A, rx, rz, hz, BU, q, m, Xm, L.q.tex ? fine : 0); level(tex, TB, N, s, m, 2 * R * A, rx, rz, hz, BU, q, m, Xm, L.q.tex ? fine : 0);
    drape(bw, m, q, Xm, rx, rz, al);
  }

  /* ---------- miasta ---------- */
  var plans = {};
  function plan(k) {
    if (plans[k]) return plans[k];
    var r = L.rng(8123 + k * 577), o = { p: [], w: [], s: [] }, i, a, d, x, z, an = k * 0.8 + 0.35, ca = Math.cos(an), sa = Math.sin(an), g = 21;
    for (i = 0; i < 260; i++) { x = Math.round((r() + r() + r() - 1.5) * 0.86 * RC / g) * g; z = (r() + r() + r() - 1.5) * 0.86 * RC; if (i % 2) { a = x; x = z; z = a; } o.p.push(x * ca - z * sa, x * sa + z * ca, i % 11 === 0 ? 2 : i % 4 === 0 ? 1 : 0); }
    for (i = 0; i < 46; i++) { d = Math.pow(r(), 0.8) * RC * 0.72; a = r() * L.TAU; x = Math.round(Math.cos(a) * d / g) * g; z = Math.round(Math.sin(a) * d / g) * g; o.w.push(x * ca - z * sa, x * sa + z * ca, (1 - d / RC) * 74 * (0.45 + r() * 0.8) + 9, 6 + r() * 7); }
    for (i = -4; i <= 4; i++) { d = Math.sqrt(Math.max(0, RC * RC * 0.8 - i * i * 42 * 42)); o.s.push([i * 42, -d * (0.45 + r() * 0.55), i * 42, d * (0.45 + r() * 0.55)], [-d * (0.45 + r() * 0.55), i * 42, d * (0.45 + r() * 0.55), i * 42]); }
    for (i = 0; i < o.s.length; i++) { a = o.s[i]; o.s[i] = [a[0] * ca - a[1] * sa, a[0] * sa + a[1] * ca, a[2] * ca - a[3] * sa, a[2] * sa + a[3] * ca]; }
    for (i = 0; i < 5; i++) { a = an + i * 1.27; o.s.push([Math.cos(a) * RC * 0.8, Math.sin(a) * RC * 0.8, Math.cos(a) * RC * 2.3, Math.sin(a + 0.1) * RC * 2.3]); } /* drogi wylotowe */
    return (plans[k] = o);
  }
  var LC = ['#ffd08a', '#ffe9c4', '#9fe4ff'];
  function city(k, hp, dim, t, hit) {
    var P = O.CITY[k], X = P[0], Z = P[1], y = O.gy(X, Z), p = L.toCam(X, y, Z), c = L.ctx, lv = L.qLevel, u = V.u, i, n, q, s, x, z, a, st; if (p.z < -RC) return; s = V.f / Math.max(60, p.z); if (p.z > 60 && (Math.abs(p.sx - V.cx) > V.W * 0.5 + RC * 2.4 * s + 60 || Math.abs(p.sy - V.cy) > V.H * 0.55 + RC * 2.4 * s + 60)) return;
    var o = plan(k), on = hp / 100, al = dim ? 0.22 : 1, fl = hit ? 0.72 + 0.28 * Math.sin(t * 31) * Math.sin(t * 13) : 1, d = p.z, hq = lv > 1;
    flat(X, Z, RC * 1.5, '#07090f', 0.85, true); L.add(); if (hp > 0) { flat(X, Z, RC * 2.1, C.city, (0.25 + 0.5 * on) * al * fl, true); flat(X, Z, RC * 1.1, C.city, 0.5 * on * al * fl, true); } else flat(X, Z, RC * 1.1, '#ff4a1c', 0.3 + 0.08 * Math.sin(t * 2.3), true);
    if (hp > 0 && d < 3600) { /* ulice */
      n = hq ? o.s.length : 8; c.strokeStyle = '#ffb45a'; c.globalAlpha = (0.12 + 0.24 * on) * al * fl; c.lineWidth = L.clamp(3.4 * s, 0.6, 2.4 * u); c.beginPath();
      for (i = 0; i < n; i++) { q = o.s[hq ? i : i * 2 + i % 2]; p = L.toCam(X + q[0], y, Z + q[1]); if (p.z < 30) continue; x = p.sx; z = p.sy; p = L.toCam(X + q[2], y, Z + q[3]); if (p.z < 30) continue; c.moveTo(x, z); c.lineTo(p.sx, p.sy); } c.stroke();
    }
    n = (lv === 0 ? 26 : lv === 1 ? 50 : 260) * (d > 2600 ? 0.5 : 1); c.globalAlpha = al * fl;
    for (st = 0; st < 3; st++) { c.fillStyle = LC[st]; for (i = 0; i < n; i++) { if (o.p[i * 3 + 2] !== st || i / n >= on) continue; p = L.toCam(X + o.p[i * 3], y, Z + o.p[i * 3 + 1]); if (p.z < 30) continue; q = Math.max(0.8, (st ? 4.4 : 3) * V.f / p.z * (hq ? 0.75 : 1.4)); c.fillRect(p.sx - q / 2, p.sy - q / 2, q, q); } }
    L.norm(); n = lv === 0 ? 8 : lv === 1 ? 16 : 46; if (d > 3000) n >>= 1;
    for (st = 0; st < 2; st++) { /* wieze: bryla, potem rozswietlona sciana */
      if (st && !hq) break;
      for (i = 0; i < n; i++) {
        a = i / n < on; x = X + o.w[i * 4]; z = Z + o.w[i * 4 + 1]; q = o.w[i * 4 + 2] * (a ? 1 : 0.22); p = L.toCam(x, y, z); if (p.z < 40) continue; var x0 = p.sx, y0 = p.sy, w = Math.max(1, o.w[i * 4 + 3] * V.f / p.z); p = L.toCam(x, y + q, z); if (p.z < 40) continue;
        if (!st) { c.strokeStyle = a ? '#1b2432' : '#150f10'; c.lineWidth = w; c.globalAlpha = 0.96; } else { if (!a) continue; c.strokeStyle = i % 5 === 0 ? '#8fd8ff' : '#ffc888'; c.lineWidth = w * 0.34; c.globalAlpha = 0.8 * al * fl; x0 -= w * 0.2; p.sx -= w * 0.2; }
        c.beginPath(); c.moveTo(x0, y0); c.lineTo(p.sx, p.sy); c.stroke();
        if (st && o.w[i * 4 + 2] > 58 && a) { L.add(); L.glow(p.sx + w * 0.2, p.sy, 7 * V.f / p.z, '#ff5a5a', (0.5 + 0.5 * Math.sin(t * 3 + i)) * al, false); L.norm(); c.globalAlpha = 0.96; }
      }
    }
    n = Math.ceil((1 - on) * (lv === 0 ? 4 : 9)); /* pozary i dym */
    for (i = 0; i < n; i++) {
      x = X + o.w[(i * 7 % 46) * 4] * 1.1; z = Z + o.w[(i * 7 % 46) * 4 + 1] * 1.1; p = L.toCam(x, y + 4, z); if (p.z < 40) continue; q = V.f / p.z; L.add(); L.glow(p.sx, p.sy, (17 + 5 * Math.sin(t * 11 + i * 2)) * q, '#ff6a2c', 0.75 + 0.25 * Math.sin(t * 19 + i * 5), false); L.norm();
      if (lv && i < 6) for (st = 0; st < (hq ? 4 : 2); st++) { a = (t * 0.16 + st / (hq ? 4 : 2) + i * 0.13) % 1; p = L.toCam(x + a * 60, y + 10 + a * 150, z + a * 26); if (p.z > 40) L.glow(p.sx, p.sy, (14 + a * 46) * V.f / p.z, '#0c0a0c', 0.75 * Math.sin(Math.PI * Math.min(1, a * 1.1 + 0.08)), true); }
    }
    c.globalAlpha = 1;
  }

  /* ---------- calosc ----------
     poswiata atmosfery: gotowy pasek z gradientem rozciagniety odcinkami wzdluz horyzontu. Gradient na caly ekran byl w Safari kilka razy wolniejszy. */
  var airs = {};
  function air(type, a, n) {
    var c = L.ctx, s = airs[type], h = Math.atan2(cam.fz, cam.fx), i, p, w, X, Z, px, py, ok = false, e = 0.17 * V.f, g, q, x; if (cam.fx * cam.fx + cam.fz * cam.fz < 0.03) return;
    if (!s) { s = airs[type] = L.mk(8, 64); x = s.getContext('2d'); g = x.createLinearGradient(0, 64, 0, 0); q = 'rgba(' + a[0] + ',' + a[1] + ',' + a[2] + ','; g.addColorStop(0, q + '0.66)'); g.addColorStop(0.1, q + '0.4)'); g.addColorStop(0.3, q + '0.18)'); g.addColorStop(0.6, q + '0.055)'); g.addColorStop(1, q + '0)'); x.fillStyle = g; x.fillRect(0, 0, 8, 64); }
    w = Math.sqrt(cam.ry * cam.ry + cam.uy * cam.uy) || 1; var ux = cam.ry / w * e, uy = cam.uy / w * e; /* gora swiata na ekranie */
    L.add(); for (i = 0; i <= n; i++) {
      w = h + (i / n - 0.5) * 2.5; X = cam.x + Math.cos(w) * O.hor; Z = cam.z + Math.sin(w) * O.hor; p = L.toCam(X, O.gy(X, Z), Z); if (p.z < O.hor * 0.06) { ok = false; continue; }
      if (ok) { c.save(); c.transform(p.sx - px, p.sy - py, -ux, uy, px, py); c.globalAlpha = 1; c.drawImage(s, 2, 0, 4, 64, 0, -1, 1, 1); c.restore(); } px = p.sx; py = p.sy; ok = true;
    } L.norm();
  }
  O.draw = function (node, t, burn) {
    var c = L.ctx, p = L.PAL[node.k], i, hq = L.q.gp ? L.planetHQ('g:' + node.k, 7) : null, at = L.rgba('#' + (16777216 + (p.atm[0] << 16) + (p.atm[1] << 8) + p.atm[2]).toString(16).slice(1), 1), lo = L.qLevel === 0, n = lo ? 20 : 44, A = Math.max(20, O.alt(cam.x, cam.y, cam.z));
    O.hor = Math.sqrt(2 * R * A);
    air(node.k, p.atm, lo ? 9 : 22);
    if (L.q.sky) { /* zorza wschodu: powietrze swieci mocniej pod sloncem */ i = L.dirCam(O.sun.x, -A / O.hor * 2 + 0.02, O.sun.z); if (i.z > 0.1) { L.add(); L.glow(i.sx, i.sy, V.f * 0.85, at, 0.55 * (1 - O.sun.y), true); L.glow(i.sx, i.sy, V.f * 0.3, '#fff0d8', 0.4 * (1 - O.sun.y), true); L.norm(); } }
    if (ring(1, n)) {
      i = mix(p.atm, [30, 40, 60], 0.45); c.fillStyle = rgb(i, 0.46); if (!L.G || !hq || hq.a < 1) c.fill(); /* pod gotowym gruntem z karty nic nie widac */
      if (!hq || hq.a < 1) simple(node.k);
      if (hq && L.G) L.G.ground(hq, hq.a, !L.q.tex ? 0 : node.k === 'talweg' ? 0.6 : 1, [i[0] * 0.46, i[1] * 0.46, i[2] * 0.46], A, O.hor, G, R, S, tile, TN * TS); else if (hq) warp(hq.c, hq.a, node.k === 'talweg' ? 0.6 : 1, haze(node.k, [i[0] * 0.46, i[1] * 0.46, i[2] * 0.46]));
      if (!lo) { /* odblask slonca */ i = A / Math.max(0.3, O.sun.y); L.add(); flat(cam.x + O.sun.x * i, cam.z + O.sun.z * i, A * 1.1, '#cfe6ff', node.k === 'talweg' ? 0.5 : node.k === 'sellen' ? 0.3 : 0.12, true); L.norm(); }
      ring(1, n); L.add(); c.strokeStyle = at; c.globalAlpha = 0.4; c.lineWidth = 5 * V.u; c.stroke(); c.strokeStyle = '#ffffff'; c.globalAlpha = 0.34; c.lineWidth = 1.3 * V.u; c.stroke(); L.norm();
    }
    L.net.draw(node, t); /* drogi miedzy miastami i osady leza pod miastami */
    var ord = []; for (i = 0; i < node.lights.length; i++) ord.push([i, L.toCam(O.CITY[i][0], 0, O.CITY[i][1]).z]); ord.sort(function (a, b) { return b[1] - a[1]; });
    function old(i) { city(i, node.lights[i], node.dim, t, burn && burn[i] > 0); }
    if (L.q.city && L.city.draw(node, t, burn, ord, old)) return; for (i = 0; i < ord.length; i++) old(ord[i][0]);
  };
  O.sun = { x: -0.66, y: 0.36, z: 0.66 }; /* ustawia space.js */
  O.shadow = function (x, y, z, r) { var a = O.alt(x, y, z), k = 0.5 / Math.max(0.5, O.sun.y + 0.3); if (a < 700) flat(x - O.sun.x * a * k, z - O.sun.z * a * k, r, '#020308', 0.7 * (1 - a / 900), true); };

  /* promien: q 0..1 to ladowanie, 1 i wiecej to ogien */
  O.beam = function (x, y, z, gx, gz, q, t) {
    var c = L.ctx, g = O.gy(gx, gz), p = L.toCam(x, y, z), ax = p.x, ay = p.y, az = p.z, k, fl = 0.86 + 0.14 * Math.sin(t * 47) * Math.sin(t * 29), full = q >= 1; p = L.toCam(gx, g, gz); var bx = p.x, by = p.y, bz = p.z, w0, w1, nx, ny, l, sx, sy, ex, ey;
    if (az < 16 && bz < 16) return; if (az < 16) { k = (16 - az) / (bz - az); ax += (bx - ax) * k; ay += (by - ay) * k; az = 16; } if (bz < 16) { k = (16 - bz) / (az - bz); bx += (ax - bx) * k; by += (ay - by) * k; bz = 16; }
    sx = V.cx + ax / az * V.f; sy = V.cy - ay / az * V.f; ex = V.cx + bx / bz * V.f; ey = V.cy - by / bz * V.f; nx = ey - sy; ny = sx - ex; l = Math.sqrt(nx * nx + ny * ny) || 1; nx /= l; ny /= l; w0 = 9 * V.f / az; w1 = 24 * V.f / bz; L.add();
    if (!full) { c.strokeStyle = '#ff4a7a'; c.globalAlpha = 0.25 + 0.5 * q * (Math.sin(t * 40) > 0 ? 1 : 0.4); c.lineWidth = Math.max(1, 1.4 * V.u); c.beginPath(); c.moveTo(sx, sy); c.lineTo(ex, ey); c.stroke(); L.glow(sx, sy, (10 + 30 * q) * V.f / az, '#ff4a7a', 0.5 + 0.5 * q, false); flat(gx, gz, 70 + 30 * Math.sin(t * 12), '#ff4a7a', 0.5 * q, true); L.norm(); return; }
    for (k = L.qLevel === 0 ? 1 : 0; k < 3; k++) { l = [2.3, 1, 0.42][k] * fl; c.fillStyle = ['#ff2f6a', '#ff5a8c', '#fff2f6'][k]; c.globalAlpha = [0.22, 0.5, 0.95][k]; c.beginPath(); c.moveTo(sx + nx * w0 * l, sy + ny * w0 * l); c.lineTo(ex + nx * w1 * l, ey + ny * w1 * l); c.lineTo(ex - nx * w1 * l, ey - ny * w1 * l); c.lineTo(sx - nx * w0 * l, sy - ny * w0 * l); c.closePath(); c.fill(); }
    L.glow(sx, sy, 34 * V.f / az * fl, '#ff6a9a', 1, false); flat(gx, gz, 210 * fl, '#ff4a6a', 0.9, true); flat(gx, gz, 90, '#ffd0c0', 1, false); k = (t * 1.3) % 1; if (L.qLevel) flat(gx, gz, 90 + k * 260, '#ff8a5a', 0.5 * (1 - k), true);
    L.glow(ex, ey, 62 * V.f / bz * fl, '#ffb08a', 1, false); L.norm();
  };

  /* znaczniki nad miastami */
  var FIX = C.fix;
  O.marks = function (node, burn, t, fight) {
    var i, p, c = L.ctx, u = V.u, x, y, w = 17 * u, hp, h; for (i = 0; i < node.lights.length; i++) {
      hp = node.lights[i]; h = burn && burn[i] > 0; p = L.toCam(O.CITY[i][0], O.gy(O.CITY[i][0], O.CITY[i][1]) + 150, O.CITY[i][1]); if (p.z < 60 || hp <= 0 || !fight && hp > 99.5) continue; x = p.sx; y = p.sy; if (x < w || x > V.W - w || y < V.st + 60 * u || y > V.H - 20 * u) continue;
      c.globalAlpha = h && Math.sin(t * 16) < 0 ? 0.35 : 0.9; c.fillStyle = 'rgba(4,8,14,0.7)'; c.fillRect(x - w - u, y - u, w * 2 + 2 * u, 5 * u); c.fillStyle = h ? C.red : !fight ? FIX : hp < 40 ? C.ember : C.city; c.fillRect(x - w, y, w * 2 * hp / 100, 3 * u); if (!fight) { c.globalAlpha = 0.25 + 0.6 * ((t * 1.1) % 1); c.fillRect(x - u, y + 7 * u, 2 * u, 8 * u); c.fillRect(x - 4 * u, y + 10 * u, 8 * u, 2 * u); continue; } c.beginPath(); c.moveTo(x - 4 * u, y + 7 * u); c.lineTo(x + 4 * u, y + 7 * u); c.lineTo(x, y + 12 * u); c.closePath(); c.fill();
    } c.globalAlpha = 1;
  };
  /* spis miast w rogu: widac stan takze wtedy, gdy miasto jest za plecami */
  O.panel = function (node, burn, t, title, fix) {
    var c = L.ctx, u = V.u, n = node.lights.length, w = 96 * u, x = V.W - V.sr - 8 * u - w, y = V.st + 42 * u, i, h, hp, b = (w - 12 * u - (n - 1) * 4 * u) / n; L.rr(x, y, w, 30 * u, 7 * u); c.fillStyle = 'rgba(6,12,20,0.66)'; c.fill(); L.text(title, x + w / 2, y + 9 * u, L.ui.fit(title, 8.5, w - 10 * u), fix ? FIX : C.ink, 'center', 700, fix ? 1 : 0.85);
    for (i = 0; i < n; i++) { hp = node.lights[i]; h = burn && burn[i] > 0; var q = x + 6 * u + i * (b + 4 * u); c.fillStyle = h && Math.sin(t * 16) > 0 ? 'rgba(255,59,84,0.55)' : 'rgba(255,255,255,0.15)'; c.fillRect(q, y + 18 * u, b, 6 * u); c.fillStyle = h ? C.red : hp < 40 ? C.ember : C.city; c.fillRect(q, y + 18 * u, b * Math.max(0, hp) / 100, 6 * u); if (fix && hp > 0 && hp < 99.5) { c.fillStyle = FIX; c.globalAlpha = 0.55 + 0.45 * Math.sin(t * 6); c.fillRect(q + b * hp / 100 - 3 * u, y + 18 * u, 5 * u, 6 * u); c.globalAlpha = 1; } if (hp <= 0) { c.strokeStyle = C.red; c.globalAlpha = 0.8; c.lineWidth = 1.2 * u; c.beginPath(); c.moveTo(q + b / 2 - 4 * u, y + 17 * u); c.lineTo(q + b / 2 + 4 * u, y + 25 * u); c.moveTo(q + b / 2 + 4 * u, y + 17 * u); c.lineTo(q + b / 2 - 4 * u, y + 25 * u); c.stroke(); c.globalAlpha = 1; } }
  };
  /* iskry i dym w miejscu trafienia */
  O.sparks = function (gx, gz, dt) {
    var k, y = O.gy(gx, gz) + 6, n = L.qLevel > 1 ? 2 : 1; for (k = 0; k < n; k++) if (Math.random() < dt * 34) F.part(gx + L.rand(-30, 30), y, gz + L.rand(-30, 30), L.rand(-70, 70), L.rand(60, 190), L.rand(-70, 70), L.rand(0.5, 1.3), L.rand(5, 13), L.pick(['#ff8a4a', '#ffd0a0', '#ff4a6a']), 0.9);
  };
})(window.L);

/* Wielkie miasta widziane z niskiej orbity, tylko dla wysokiej jakosci (L.q.city: 2 = pelne z poswiata, 1 = lzejsze).
   Grunt miasta to obraz z gory kladziony kafelkami w perspektywie, a wieze, kopuly i estakady to bryly z gotowymi elewacjami.
   Calosc powstaje na osobnej warstwie. Z niej, po kilku zmniejszeniach, bierze sie poswiata (bloom) najjasniejszych miejsc.
   Obrazy licza sie z kodu po kawalku, jeden krok na klatke. Do tego czasu orbit.js rysuje miasta po staremu. */
(function (L) {
  'use strict';
  var V = L.view, C = L.col, cam = L.cam, O = L.orbit, TAU = L.TAU, T = L.city = {}, RT = 330, GN = 16;
  var cos = Math.cos, sin = Math.sin, sqrt = Math.sqrt, abs = Math.abs, PI = Math.PI;
  /* barwy miast: okna, drugi kolor okien, akcent, ulice, luna, plyta, park */
  var PALS = {
    oruna: { win: '#ffc073', alt: '#fff0d2', acc: '#35e6d2', st: '#ffa348', sky: '#ff9a48', deck: [31, 25, 27], park: '#1f6a55' },
    sellen: { win: '#ffd9a6', alt: '#f4fbff', acc: '#58a8ff', st: '#8fd4ff', sky: '#5fb4ff', deck: [25, 33, 46], park: '#2b7d86' },
    talweg: { win: '#ffd48c', alt: '#eafff6', acc: '#3dffc8', st: '#ffc468', sky: '#ffb65a', deck: [20, 28, 32], park: '#1f7a46' },
    karbon: { win: '#cfeaff', alt: '#ffffff', acc: '#9a78ff', st: '#62ccff', sky: '#5aa6ff', deck: [27, 25, 34], park: '#2f5f8a' }
  };
  function css(a, k) { return 'rgb(' + Math.min(255, Math.round(a[0] * k)) + ',' + Math.min(255, Math.round(a[1] * k)) + ',' + Math.min(255, Math.round(a[2] * k)) + ')'; }

  /* ---------- plan miasta ----------
     dzialki (wielokaty), drogi (lamane z klasa 0-2) i bryly. Trzy uklady: pierscienie, heksy, wielka os. */
  function den(o, x, z) { var i, c, v = 0, d; for (i = 0; i < o.hot.length; i++) { c = o.hot[i]; d = (x - c[0]) * (x - c[0]) + (z - c[1]) * (z - c[1]); v += c[3] * Math.exp(-d / (c[2] * c[2])); } return v > 1 ? 1 : v; }
  function plan(k, rich) {
    var r = L.rng(90017 + k * 7331), o = { k: k, cells: [], roads: [], items: [], lanes: [], pads: [], hot: [], parks: [] }, an = k * 0.8 + 0.35, ca = cos(an), sa = sin(an), i, j, m, q, a, b, x, z, R, N;
    function cell(p, ang) { /* p: wielokat we wspolrzednych miasta przed obrotem */
      var n = p.length / 2, cx = 0, cz = 0, t, ri = 1e9, u, w, out = []; for (t = 0; t < n; t++) { cx += p[t * 2] / n; cz += p[t * 2 + 1] / n; }
      for (t = 0; t < n; t++) { u = (p[t * 2] + p[(t * 2 + 2) % (n * 2)]) / 2 - cx; w = (p[t * 2 + 1] + p[(t * 2 + 3) % (n * 2)]) / 2 - cz; ri = Math.min(ri, sqrt(u * u + w * w)); }
      for (t = 0; t < n; t++) out.push(p[t * 2] * ca - p[t * 2 + 1] * sa, p[t * 2] * sa + p[t * 2 + 1] * ca);
      o.cells.push({ p: out, x: cx * ca - cz * sa, z: cx * sa + cz * ca, r: ri, a: ang + an, k: 0, t: r() });
    }
    function road(p, cl) { var t, out = []; for (t = 0; t < p.length; t += 2) out.push(p[t] * ca - p[t + 1] * sa, p[t] * sa + p[t + 1] * ca); o.roads.push({ p: out, c: cl }); }
    function arc(R0, a0, a1, n) { var t, p = []; for (t = 0; t <= n; t++) p.push(cos(a0 + (a1 - a0) * t / n) * R0, sin(a0 + (a1 - a0) * t / n) * R0); return p; }
    if (k === 0) { /* pierscienie i promienie */
      R = [36, 62, 90, 121, 155, 192, 230, 268]; N = [8, 12, 16, 24, 28, 32, 40]; o.hot.push([0, 0, 82, 1], [128, 64, 48, 0.62], [-96, 112, 44, 0.55], [-60, -138, 50, 0.6]);
      for (i = 0; i < 7; i++) for (j = 0; j < N[i]; j++) { a = TAU * j / N[i]; b = TAU * (j + 1) / N[i]; if (r() > 1.72 - R[i] / 190) continue; q = arc(R[i] + 2, a, b, 3); m = arc(R[i + 1] - 2, b, a, 3); cell(q.concat(m), (a + b) / 2); }
      for (i = 0; i < 8; i++) road(arc(R[i], 0, TAU, 48), i === 2 ? 2 : i > 5 ? 0 : 1);
      for (i = 0; i < 16; i++) { a = TAU * i / 16; m = i % 4 === 0 ? 2 : i % 2 ? 0 : 1; road([cos(a) * 36, sin(a) * 36, cos(a) * (m === 2 ? 300 : m ? 268 : 230), sin(a) * (m === 2 ? 300 : m ? 268 : 230)], m); }
    } else if (k === 1) { /* plaster miodu: kazdy heks to dzielnica */
      m = 47; o.hot.push([0, 0, 78, 1], [122, -70, 46, 0.7], [-122, 70, 46, 0.62], [0, 141, 42, 0.5]);
      for (i = -3; i <= 3; i++) for (j = -3; j <= 3; j++) {
        if (abs(i + j) > 3) continue; x = m * 1.5 * i; z = m * 1.7320508 * (j + i / 2); a = sqrt(x * x + z * z); if (a > 170 && r() > 0.58) continue;
        if (a > 30) { q = []; for (b = 0; b < 6; b++) q.push(x + cos(PI / 3 * b) * m * 0.23, z + sin(PI / 3 * b) * m * 0.23); cell(q, 0); o.cells[o.cells.length - 1].hub = 1 + Math.floor(r() * 3); }
        for (q = 0; q < 6; q++) { b = PI / 3 * q; R = b + PI / 3; N = m * 0.95;
          road([x + cos(b) * m, z + sin(b) * m, x + cos(R) * m, z + sin(R) * m], a < 30 ? 2 : 1); road([x + cos(b) * m * 0.24, z + sin(b) * m * 0.24, x + cos(b) * m, z + sin(b) * m], 0);
          var h = function (f0, f1, u0, u1) { var A = [cos(b) * N, sin(b) * N], B = [cos(R) * N, sin(R) * N]; function pt(f, u) { return [x + (A[0] + (B[0] - A[0]) * u) * f, z + (A[1] + (B[1] - A[1]) * u) * f]; } cell(pt(f0, u0).concat(pt(f1, u0), pt(f1, u1), pt(f0, u1)), b + PI / 6 + PI / 2); };
          h(0.26, 0.58, 0.06, 0.94); h(0.64, 0.98, 0.04, 0.48); h(0.64, 0.98, 0.52, 0.96); }
      }
      for (i = 0; i < 6; i++) { a = PI / 3 * i + PI / 6; road([cos(a) * m * 0.8660254, sin(a) * m * 0.8660254, cos(a) * 300, sin(a) * 300], 2); }
    } else { /* wielka os z siatka przecznic i dwiema ukosnymi alejami */
      o.hot.push([0, 0, 66, 1], [72, 0, 52, 0.8], [-72, 0, 52, 0.8], [176, 30, 46, 0.55], [-176, -26, 46, 0.5]);
      for (i = -9; i < 9; i++) for (j = -7; j < 7; j++) {
        x = i * 31 + 15.5; z = j * 25 + 12.5 + (j >= 0 ? 7 : -7); a = x * x / (286 * 286) + z * z / (176 * 176); if (a > 0.55 + r() * 0.5) continue; if (abs(abs(z) - abs(x) * 0.72) < 9) continue; q = r() < 0.2 ? 1 : 2;
        if (q === 1) cell([x - 13.5, z - 10.5, x + 13.5, z - 10.5, x + 13.5, z + 10.5, x - 13.5, z + 10.5], 0); else { cell([x - 13.5, z - 10.5, x - 1, z - 10.5, x - 1, z + 10.5, x - 13.5, z + 10.5], 0); cell([x + 1, z - 10.5, x + 13.5, z - 10.5, x + 13.5, z + 10.5, x + 1, z + 10.5], 0); }
      }
      road([-322, 0, 322, 0], 2); for (i = -9; i <= 9; i++) { a = sqrt(Math.max(0, 1 - i * i / 92)) * 176; road([i * 31, -a, i * 31, a], i % 3 ? 0 : 1); } for (j = -6; j <= 6; j++) if (j) { a = sqrt(Math.max(0, 1 - j * j / 50)) * 280; z = j * 25 + (j > 0 ? 7 : -7); road([-a, z, a, z], j % 3 ? 0 : 1); }
      road([-205, -148, 205, 148], 2); road([-205, 148, 205, -148], 2);
    }
    /* przeznaczenie dzialek: wieze tam, gdzie gesto; parki, ladowiska i kopuly wplecione miedzy nie */
    var big = { dome: 0, pad: 0 };
    o.cells.forEach(function (c) {
      var d = den(o, c.x, c.z), rr = sqrt(c.x * c.x + c.z * c.z), t = r(); c.d = d; if (c.hub) { c.k = c.hub; return; } if (rr < 44 && k !== 2) { c.k = 4; return; }
      if (d < 0.5 && d > 0.05 && c.r > 9 && t < 0.1 && big.dome < 5) { c.k = 3; big.dome++; return; } if (d < 0.34 && c.r > 9 && t < 0.2 && big.pad < 6) { c.k = 2; big.pad++; return; } if (t < 0.15 || t > 0.985) c.k = 1;
    });
    /* bryly */
    function add(it) { it.x = it.x || 0; it.z = it.z || 0; it.d = 0; it.dy = O.gy; o.items.push(it); return it; }
    function tower(x0, z0, w, d0, h, ang, thr) {
      var cyl = r() < 0.36, f = Math.floor(r() * 10), s = [], n = h > 74 ? 3 : h > 38 && r() < 0.75 ? 2 : 1, hh, t; if (n === 1) s.push([0, h, w, d0, f]); else if (n === 2) { hh = h * (0.5 + r() * 0.24); s.push([0, hh, w, d0, f], [hh, h - hh, w * 0.68, d0 * 0.68, f]); } else { hh = h * 0.46; t = h * 0.34; s.push([0, hh, w, d0, f], [hh, t, w * 0.74, d0 * 0.74, f], [hh + t, h - hh - t, w * 0.42, d0 * 0.42, f]); }
      add({ x: x0, z: z0, c: cos(ang), s: sin(ang), cyl: cyl, st: s, h: h, w: w, thr: thr, mast: h > 84 && r() < 0.5 ? 8 + r() * 12 : 0 });
    }
    var lim = rich ? 265 : 105, cand = [];
    o.cells.forEach(function (c) { if (c.k === 0 && c.d > 0.07) cand.push(c); }); cand.sort(function (A, B) { return B.d + B.t * 0.22 - A.d - A.t * 0.22; }); if (rich) { q = cand.splice(Math.floor(cand.length * 0.5)).filter(function (c, n) { return n % 3 === 0; }); cand = q.concat(cand); }
    for (i = 0; i < cand.length && o.items.length < lim; i++) {
      var c = cand[i], h = 7 + 112 * Math.pow(c.d, 1.5) * (0.35 + 0.75 * r()), thr = L.clamp(0.94 - c.d * 0.55 - r() * 0.4, 0.03, 0.92); q = r(); c.tw = true;
      if (q < 0.16) tower(c.x, c.z, c.r * (0.4 + r() * 0.16), c.r * (0.4 + r() * 0.16), h, c.a, thr);
      else { b = c.r * 0.56; m = c.r < 11 || !rich ? 2 : q < 0.6 ? 3 : 4; x = Math.min(c.r, 15); for (j = 0; j < m; j++) { a = c.a + TAU * (j + 0.5) / m; tower(c.x + cos(a) * b, c.z + sin(a) * b, x * (0.2 + r() * 0.13), x * (0.2 + r() * 0.13), h * (0.5 + r() * 0.62), c.a, thr); } }
    }
    o.cells.forEach(function (c) {
      if (c.k === 3) add({ x: c.x, z: c.z, dome: c.r * 1.12, thr: 0.2 + c.t * 0.5, h: c.r, w: c.r }); if (c.k === 2) o.pads.push([c.x, c.z, c.r * 0.9, c.t]); if (c.k === 1) o.parks.push(c);
    });
    o.sub = []; for (i = 0; i < (rich ? 150 : 90); i++) { a = r() * TAU; b = (k === 2 ? 150 + 110 * abs(cos(a - an)) : k === 1 ? 190 : 215) + Math.pow(r(), 1.5) * 105; if (b > 312) b = 312; o.sub.push([cos(a) * b, sin(a) * b, 3.5 + r() * 7, r() * 3]); }
    /* budowla-symbol: iglica, arkologia albo brama */
    if (k === 0) {
      add({ c: 1, s: 0, cyl: true, big: 1, thr: 0.02, h: 140, w: 30, mast: 42, st: [[0, 14, 35, 35, 10], [14, 32, 21, 21, 11], [46, 32, 15, 15, 12], [78, 26, 10, 10, 11], [104, 20, 6.5, 6.5, 12], [124, 16, 3.5, 3.5, 12]] });
      for (i = 0; i < 4; i++) { a = an + PI / 4 + i * PI / 2; add({ x: cos(a) * 31, z: sin(a) * 31, c: cos(a), s: sin(a), thr: 0.05, h: 62, w: 7, st: [[0, 62, 8, 2.6, 3]] }); }
      o.halo = [[46, 40, 20], [80, 27, 13], [112, 16, 6]];
    } else if (k === 1) {
      add({ c: 1, s: 0, cyl: true, big: 1, thr: 0.02, h: 112, w: 46, mast: 22, st: [[0, 17, 46, 46, 10], [17, 17, 37, 37, 11], [34, 18, 28, 28, 10], [52, 20, 19, 19, 11], [72, 22, 11, 11, 12], [94, 18, 5, 5, 12]] }); o.halo = [[60, 44, 19], [88, 26, 10]];
    } else {
      for (i = -1; i < 2; i += 2) add({ x: i * 30 * ca, z: i * 30 * sa, c: ca, s: sa, big: 1, thr: 0.02, h: 122, w: 11, mast: 26, st: [[0, 74, 11, 15, 3], [74, 30, 9, 12, 3], [104, 18, 6, 8, 7]] });
      add({ c: ca, s: sa, big: 1, thr: 0.03, h: 96, w: 20, st: [[82, 13, 20, 7, 4]] }); add({ c: ca, s: sa, big: 1, thr: 0.03, h: 56, w: 20, st: [[46, 9, 20, 5, 4]] }); o.halo = [[104, 54, 0]];
    }
    /* estakada na podporach: osobne odcinki, zeby dobrze chowala sie za wiezami */
    m = k === 0 ? 105 : k === 1 ? 94 : 0; N = rich ? 36 : 24; o.rail = { r: m || 1, y: 25 };
    if (m) for (i = 0; i < N; i++) { a = TAU * i / N; b = TAU * (i + 1) / N; add({ x: cos((a + b) / 2) * m, z: sin((a + b) / 2) * m, seg: [cos(a) * m, sin(a) * m, cos(b) * m, sin(b) * m], h: 25, w: 9, thr: 0.1 + 0.5 * r() }); }
    else for (j = -1; j < 2; j += 2) for (i = 0; i < 20; i++) { a = (i - 10) * 25; b = a + 25; z = j * 58; add({ x: (a + 12.5) * ca - z * sa, z: (a + 12.5) * sa + z * ca, seg: [a * ca - z * sa, a * sa + z * ca, b * ca - z * sa, b * sa + z * ca], h: 25, w: 9, thr: 0.1 + 0.5 * r() }); }
    /* korytarze powietrzne: petle nad dachami i proste przeloty */
    o.lanes.push({ r: 74, y: 78, n: 15, v: 0.021, c: 0 }, { r: 150, y: 52, n: 24, v: -0.013, c: 1 }, { r: 212, y: 40, n: 22, v: 0.011, c: 0 }); for (i = 0; i < 3; i++) { a = an + i * PI / 3 + 0.26; o.lanes.push({ dx: cos(a), dz: sin(a), off: (i - 1) * 46, y: 66 + i * 22, n: 13, v: i % 2 ? 0.045 : -0.05, c: i % 2 }); }
    /* drogi wylotowe wija sie daleko za miasto */
    o.exit = []; for (i = 0; i < (k === 1 ? 6 : 4); i++) { a = L.net.gate(k, i); q = []; x = cos(a) * 288; z = sin(a) * 288; for (j = 0; j < 9; j++) { q.push(x, z); a += (r() - 0.5) * 0.55; x += cos(a) * 62; z += sin(a) * 62; } o.exit.push(q); }
    /* zajete kafle obrazu gruntu i prog, przy ktorym gasna */
    o.mask = {}; o.thr = []; for (i = 0; i < GN * GN; i++) { x = ((i % GN) + 0.5) / GN * 2 * RT - RT; z = (Math.floor(i / GN) + 0.5) / GN * 2 * RT - RT; o.thr.push(L.clamp(0.97 - den(o, x, z) * 0.62 - r() * 0.34, 0.02, 0.95)); }
    return o;
  }
  function mask(o, n) { /* kafle, w ktorych cokolwiek jest */
    if (o.mask[n]) return o.mask[n]; var m = o.mask[n] = new Uint8Array(n * n), s = 2 * RT / n, i, j; function hit(x, z, r, v) { var a = Math.max(0, Math.floor((x - r + RT) / s)), b = Math.min(n - 1, Math.floor((x + r + RT) / s)), d = Math.min(n - 1, Math.floor((z + r + RT) / s)), y = Math.max(0, Math.floor((z - r + RT) / s)); for (; y <= d; y++) for (i = a; i <= b; i++) m[y * n + i] = v; }
    o.cells.forEach(function (c) { hit(c.x, c.z, c.r * 2.1 + 14, 1); }); o.sub.forEach(function (c) { hit(c[0], c[1], c[2] * 1.6 + 8, 1); }); o.roads.forEach(function (q) { if (q.c !== 2) return; for (j = 0; j + 3 < q.p.length; j += 2) for (var f = 0; f <= 1; f += 0.1) hit(q.p[j] + (q.p[j + 2] - q.p[j]) * f, q.p[j + 1] + (q.p[j + 3] - q.p[j + 1]) * f, 7, 1); }); o.cells.forEach(function (c) { hit(c.x, c.z, c.r * 0.6, 2); }); return m;
  }

  /* ---------- grunt miasta z gory ---------- */
  function poly(x, p, cx, cz, f) { var i; x.beginPath(); for (i = 0; i < p.length; i += 2) { if (i) x.lineTo(cx + (p[i] - cx) * f, cz + (p[i + 1] - cz) * f); else x.moveTo(cx + (p[i] - cx) * f, cz + (p[i + 1] - cz) * f); } x.closePath(); }
  function inside(p, x, z) { var i, j, w = false, n = p.length / 2; for (i = 0, j = n - 1; i < n; j = i++) if (p[i * 2 + 1] > z !== p[j * 2 + 1] > z && x < (p[j * 2] - p[i * 2]) * (z - p[i * 2 + 1]) / (p[j * 2 + 1] - p[i * 2 + 1]) + p[i * 2]) w = !w; return w; }
  function base(x, n) { x.setTransform(n / 2 / RT, 0, 0, n / 2 / RT, n / 2, n / 2); }
  /* Praca nad gruntem dzieli sie na porcje (part z PARTS), zeby zadna klatka gry nie trwala dlugo; los idzie dalej od miejsca przerwania. */
  var PARTS = 3;
  function share(o, part, fn) { var n = o.cells.length, i; for (i = Math.floor(n * part / PARTS); i < Math.floor(n * (part + 1) / PARTS); i++) fn(o.cells[i]); }
  function bodies(x, n, o, P, lit, part) { /* plyta, dzialki, niska zabudowa z cieniem */
    var r = o.rnd = part ? o.rnd : L.rng(4417 + o.k * 91), i, k = lit ? 1 : 0.72, f, m, y; base(x, n);
    if (!part) { m = L.mk(n >> 4, n >> 4); y = m.getContext('2d'); base(y, n >> 4); y.fillStyle = css(P.deck, k * 0.6); y.globalAlpha = 0.5; o.sub.forEach(function (c) { y.beginPath(); y.arc(c[0], c[1], c[2] * 1.7, 0, TAU); y.fill(); }); y.globalAlpha = 1; o.cells.forEach(function (c) { poly(y, c.p, c.x, c.z, 1.55); y.fill(); });
    x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(m, 0, 0, n, n); base(x, n); /* malutki obraz powiekszony: plyta miasta lagodnie przechodzi w teren */
    o.sub.forEach(function (c) { var j, q, u, w; for (j = 0; j < 7; j++) { u = c[0] + (r() * 2 - 1) * c[2] * 1.2; w = c[1] + (r() * 2 - 1) * c[2] * 1.2; q = 1.2 + r() * 1.9; x.save(); x.translate(u, w); x.rotate(c[3]); x.fillStyle = '#04060b'; x.globalAlpha = 0.5; x.fillRect(-q + 0.8, -q * 0.7 + 0.7, q * 2, q * 1.4); x.globalAlpha = 1; x.fillStyle = css(P.deck, k * (0.9 + r() * 0.8)); x.fillRect(-q, -q * 0.7, q * 2, q * 1.4); x.restore(); } }); }
    share(o, part, function (c) {
      var q, a = cos(c.a), b = sin(c.a), u, w, s = c.d > 0.3 ? 6.4 : 5, px, pz, hw, hd; f = (0.9 + r() * 0.55) * k; x.fillStyle = c.k === 1 && lit ? P.park : css(P.deck, f * 0.7); if (c.k === 1) x.globalAlpha = lit ? 0.3 : 0.2; poly(x, c.p, c.x, c.z, 0.95); x.fill(); x.globalAlpha = 1; if (c.k === 2 || c.k === 3 || c.k === 4 && c.r < 9) return;
      for (u = -c.r * 1.3; u <= c.r * 1.3; u += s) for (w = -c.r * 1.3; w <= c.r * 1.3; w += s) {
        if (r() < (c.k === 1 ? 0.9 : 0.16)) continue; px = c.x + u * a - w * b; pz = c.z + u * b + w * a; if (!inside(c.p, px, pz)) continue; hw = s * (0.28 + r() * 0.17); hd = s * (0.28 + r() * 0.17); q = 1.5 + r() * 1.5;
        x.save(); x.translate(px, pz); x.fillStyle = '#04060b'; x.globalAlpha = 0.6; x.save(); x.translate(1.5, 1.2); x.rotate(c.a); x.fillRect(-hw, -hd, hw * 2, hd * 2); x.restore(); x.globalAlpha = 1; x.rotate(c.a); x.fillStyle = css(P.deck, k * q * 0.5); x.fillRect(-hw, -hd, hw * 2, hd * 2); x.fillStyle = css(P.deck, k * q); x.fillRect(-hw, -hd, hw * 2, 0.7); x.restore();
      }
    });
    if (!lit && part === PARTS - 1) { /* osmalenia */ for (i = 0; i < 26; i++) { var g, X = (r() + r() - 1) * 220, Z = (r() + r() - 1) * 220, q = 18 + r() * 46; g = x.createRadialGradient(X, Z, 0, X, Z, q); g.addColorStop(0, 'rgba(3,2,3,0.75)'); g.addColorStop(1, 'rgba(3,2,3,0)'); x.fillStyle = g; x.fillRect(X - q, Z - q, q * 2, q * 2); } }
  }
  function line(x, p) { var i; x.beginPath(); x.moveTo(p[0], p[1]); for (i = 2; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]); x.stroke(); }
  function lights(x, n, o, P, part) { /* ulice, okna niskiej zabudowy, place, ladowiska */
    var r = o.rnd = part ? o.rnd : L.rng(881 + o.k * 37), i, j, W = [[3, 0.12, 0.6, 0.45], [6, 0.15, 1, 0.7], [11, 0.17, 2.9, 0.72]]; base(x, n); x.globalCompositeOperation = 'lighter'; x.lineCap = 'round'; x.lineJoin = 'round';
    if (!part) { for (j = 0; j < 3; j++) o.roads.forEach(function (q) { var w = W[q.c]; x.strokeStyle = j === 2 && q.c ? P.win : P.st; x.globalAlpha = j === 0 ? w[1] : j === 1 ? w[3] * 0.55 : w[3] * (q.c ? 0.8 : 0.35); x.lineWidth = j === 0 ? w[0] : j === 1 ? w[2] * 1.7 : w[2] * 0.6; line(x, q.p); });
    x.globalCompositeOperation = 'source-over'; x.strokeStyle = css(P.deck, 0.7); x.lineWidth = 0.9; x.globalAlpha = 0.8; o.roads.forEach(function (q) { if (q.c === 2) line(x, q.p); }); x.globalCompositeOperation = 'lighter'; x.globalAlpha = 1;
    o.sub.forEach(function (c) { var q, u, s; x.globalAlpha = 0.2; q = c[2] * 2; x.drawImage(L.glowSprite(P.st, true), c[0] - q, c[1] - q, q * 2, q * 2); x.globalAlpha = 0.3; x.strokeStyle = P.st; x.lineWidth = 0.5; u = sqrt(c[0] * c[0] + c[1] * c[1]); x.beginPath(); x.moveTo(c[0], c[1]); x.lineTo(c[0] - c[0] / u * c[2] * 3.2, c[1] - c[1] / u * c[2] * 3.2); x.stroke(); for (q = 0; q < 15; q++) { s = 0.55 + r() * 0.6; u = r(); x.globalAlpha = 0.4 + r() * 0.6; x.fillStyle = u < 0.75 ? P.win : u < 0.92 ? P.alt : P.acc; x.fillRect(c[0] + (r() * 2 - 1) * c[2] * 1.3, c[1] + (r() * 2 - 1) * c[2] * 1.3, s, s); } }); }
    share(o, part, function (c) {
      var m = Math.round(c.r * c.r * 0.5 * (0.4 + c.d)) + 5, q, u, w, s; if (c.k === 1) m = 5; if (c.k > 1) m = 0;
      for (q = 0; q < m; q++) { u = c.x + (r() + r() - 1) * c.r * 1.35; w = c.z + (r() + r() - 1) * c.r * 1.35; if (!inside(c.p, u, w)) continue; s = 0.5 + r() * 0.75; x.globalAlpha = 0.35 + r() * 0.65; x.fillStyle = r() < 0.66 ? P.win : r() < 0.7 ? P.alt : P.acc; x.fillRect(u - s / 2, w - s / 2, s, s); }
      if (c.k === 0 && r() < 0.16 + c.d * 0.3) { x.globalAlpha = 0.5 + r() * 0.3; x.strokeStyle = r() < 0.6 ? P.acc : P.win; x.lineWidth = 0.7; poly(x, c.p, c.x, c.z, 0.86); x.stroke(); }
      if (c.k === 1) { x.globalAlpha = 0.5; x.strokeStyle = P.acc; x.lineWidth = 0.6; poly(x, c.p, c.x, c.z, 0.9); x.stroke(); }
      if (c.k === 2) { /* ladowisko */ x.globalAlpha = 0.9; x.strokeStyle = P.alt; x.lineWidth = 1; x.beginPath(); x.arc(c.x, c.z, c.r * 0.82, 0, TAU); x.stroke(); x.strokeStyle = P.acc; x.beginPath(); x.arc(c.x, c.z, c.r * 0.5, 0, TAU); x.stroke(); for (q = 0; q < 12; q++) { u = TAU * q / 12; x.fillStyle = P.alt; x.fillRect(c.x + cos(u) * c.r * 0.98 - 0.7, c.z + sin(u) * c.r * 0.98 - 0.7, 1.4, 1.4); } }
      if (c.k === 3) { x.globalAlpha = 0.9; x.strokeStyle = P.acc; x.lineWidth = 1.3; x.beginPath(); x.arc(c.x, c.z, c.r * 1.2, 0, TAU); x.stroke(); }
    });
    /* plac przed budowla-symbolem i swiatlo gestych dzielnic odbite od ulic */
    if (part === PARTS - 1) { for (i = 0; i < 3; i++) { x.globalAlpha = 0.8 - i * 0.2; x.strokeStyle = i % 2 ? P.acc : P.alt; x.lineWidth = 1.2; x.beginPath(); x.arc(0, 0, 50 + i * 5, 0, TAU); x.stroke(); }
    o.hot.forEach(function (h) { var a = o.k * 0.8 + 0.35, X = h[0] * cos(a) - h[1] * sin(a), Z = h[0] * sin(a) + h[1] * cos(a), q = h[2] * 1.35; h[4] = X; h[5] = Z; x.globalAlpha = 0.2 * h[3]; x.drawImage(L.glowSprite(P.st, true), X - q, Z - q, q * 2, q * 2); }); }
    x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
  }
  function half(c0) { var n = c0.width >> 1, m = c0.height >> 1, c1 = L.mk(n, m), x = c1.getContext('2d'); x.drawImage(c0, 0, 0, n, m); return c1; }
  function halo(x, n) { /* rozmycie przez zmniejszenie: swiatlo ulic rozlewa sie po dachach, obrys plyty zostaje ten sam */
    var a = half(half(half(x.canvas))), b = half(half(a)); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'lighter'; x.globalAlpha = 0.3; x.drawImage(a, 0, 0, n, n); x.globalAlpha = 0.26; x.drawImage(b, 0, 0, n, n); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
  }

  /* ---------- elewacje ----------
     jeden arkusz: 3 stany (jasna sciana, sciana w cieniu, zgaszona) po 256 px wysokosci; w kazdym 13 elewacji 64x192,
     a pod nimi szerokie pasy dla wielkich bryl i dachy. */
  var AW = 1024, AH = 768, FW = 64, FH = 192;
  function facade(x, X, Y, W, H, st, s, P, r) {
    var k = [1, 0.6, 0.55][s], g = x.createLinearGradient(0, Y, 0, Y + H), i, j, cols, rows, cw, rh, lp, v, big = W > 64, round = st > 9, kind = st % 6; function t(a) { return css(a, k); }
    g.addColorStop(0, t([66, 84, 112])); g.addColorStop(0.35, t([36, 47, 68])); g.addColorStop(1, t([17, 22, 34])); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.fillStyle = g; x.fillRect(X, Y, W, H);
    cols = big ? 46 : kind === 1 ? 6 : 10; rows = big ? 12 : kind === 2 ? 30 : 44; cw = W / cols; rh = H / rows;
    for (j = 1; j < rows; j++) { lp = r(); lp = lp < 0.16 ? 0.96 : lp < 0.3 ? 0.05 : 0.2 + r() * 0.42; v = r(); for (i = 0; i < cols; i++) { var a = r(), b = r(), c = r(); if (s === 2) { if (a < 0.4) { x.globalAlpha = 0.5; x.fillStyle = '#090d15'; x.fillRect(X + i * cw + cw * 0.18, Y + j * rh, cw * 0.64, rh * 0.5); } continue; } if (a > lp) continue; x.globalAlpha = 0.5 + b * 0.5; x.fillStyle = c < 0.62 ? P.win : c < 0.9 ? P.alt : P.acc; if (kind === 2 && v < 0.5) x.fillRect(X + i * cw, Y + j * rh, cw + 0.5, rh * 0.42); else x.fillRect(X + i * cw + cw * 0.16, Y + j * rh, cw * 0.68, rh * 0.52); } }
    x.globalAlpha = 1;
    if (s < 2) {
      if (kind === 0 || kind === 4) { x.fillStyle = P.acc; x.globalAlpha = 0.95; x.fillRect(X, Y, 2, H); x.fillRect(X + W - 2, Y, 2, H); }
      if (kind === 3) { x.fillStyle = P.alt; x.globalAlpha = 0.95; x.fillRect(X + W * 0.46, Y, W * 0.08, H); x.globalCompositeOperation = 'lighter'; x.globalAlpha = 0.35; x.fillStyle = P.acc; x.fillRect(X + W * 0.36, Y, W * 0.28, H); }
      if (kind === 5) { x.fillStyle = P.acc; x.globalAlpha = 0.55; x.fillRect(X + W * 0.2, Y + H * 0.1, W * 0.6, H * 0.16); x.fillStyle = P.alt; x.globalAlpha = 0.9; for (i = 0; i < 5; i++) x.fillRect(X + W * (0.26 + i * 0.1), Y + H * (0.12 + r() * 0.06), W * 0.05, H * 0.06); }
      x.globalCompositeOperation = 'lighter'; g = x.createLinearGradient(0, Y + H, 0, Y + H * 0.58); g.addColorStop(0, L.rgba(P.st, 0.85)); g.addColorStop(0.3, L.rgba(P.st, 0.32)); g.addColorStop(1, L.rgba(P.st, 0)); x.globalAlpha = s ? 0.7 : 1; x.fillStyle = g; x.fillRect(X, Y + H * 0.58, W, H * 0.42); /* swiatlo od ulicy */
      x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.fillStyle = P.alt; x.fillRect(X, Y, W, big ? 3 : 4); x.globalAlpha = 0.6; x.fillStyle = P.acc; x.fillRect(X, Y + (big ? 3 : 4), W, 2);
    }
    if (round) { /* walec: ciemne boki, polysk od slonca */
      g = x.createLinearGradient(X, 0, X + W, 0); g.addColorStop(0, 'rgba(2,4,9,0.78)'); g.addColorStop(0.26, 'rgba(2,4,9,0)'); g.addColorStop(0.62, 'rgba(2,4,9,0.12)'); g.addColorStop(1, 'rgba(2,4,9,0.9)'); x.globalAlpha = 1; x.fillStyle = g; x.fillRect(X, Y, W, H);
      x.globalCompositeOperation = 'lighter'; g = x.createLinearGradient(X + W * 0.12, 0, X + W * 0.44, 0); g.addColorStop(0, 'rgba(150,190,235,0)'); g.addColorStop(0.5, 'rgba(150,190,235,0.3)'); g.addColorStop(1, 'rgba(150,190,235,0)'); x.globalAlpha = s === 2 ? 0.3 : 0.9; x.fillStyle = g; x.fillRect(X + W * 0.12, Y, W * 0.32, H); x.globalCompositeOperation = 'source-over';
    } x.globalAlpha = 1;
  }
  function roof(x, X, Y, n, v, s, P) { /* v: 0-2 kwadratowe, 3-5 okragle */
    var k = s === 2 ? 0.6 : 1, h = n / 2, i; x.save(); x.beginPath(); if (v < 3) x.rect(X, Y, n, n); else x.arc(X + h, Y + h, h - 0.5, 0, TAU); x.clip(); x.fillStyle = css([52, 64, 86], k); x.fillRect(X, Y, n, n);
    x.fillStyle = css([30, 38, 54], k); if (v < 3) x.fillRect(X + n * 0.1, Y + n * 0.1, n * 0.8, n * 0.8); else { x.beginPath(); x.arc(X + h, Y + h, h * 0.82, 0, TAU); x.fill(); }
    if (v === 0) { x.fillStyle = css([74, 90, 116], k); x.fillRect(X + n * 0.2, Y + n * 0.2, n * 0.3, n * 0.24); x.fillRect(X + n * 0.58, Y + n * 0.5, n * 0.24, n * 0.3); }
    if (s < 2) { x.lineWidth = n * 0.03; x.strokeStyle = v % 3 === 1 ? P.acc : P.win; x.globalAlpha = v % 3 === 1 ? 0.8 : 0.42; if (v < 3) x.strokeRect(X + n * 0.05, Y + n * 0.05, n * 0.9, n * 0.9); else { x.beginPath(); x.arc(X + h, Y + h, h * 0.93, 0, TAU); x.stroke(); }
      if (v % 3 === 1) { x.strokeStyle = P.alt; x.lineWidth = n * 0.04; x.beginPath(); x.arc(X + h, Y + h, h * 0.5, 0, TAU); x.stroke(); } if (v % 3 === 2) { x.fillStyle = P.alt; x.globalAlpha = 0.9; for (i = 0; i < 6; i++) x.fillRect(X + h + cos(TAU * i / 6) * h * 0.55 - n * 0.03, Y + h + sin(TAU * i / 6) * h * 0.55 - n * 0.03, n * 0.06, n * 0.06); } }
    x.restore(); x.globalAlpha = 1;
  }
  function atlas(P, s, c0) {
    var x, i, r; c0 = c0 || L.mk(AW, AH); x = c0.getContext('2d'); { for (i = 0; i < 13; i++) { r = L.rng(3301 + i * 53); facade(x, i * FW, s * 256, FW, FH, i, s, P, r); } for (i = 0; i < 3; i++) { r = L.rng(611 + i * 19); facade(x, i * 192, s * 256 + FH, 192, 64, 10 + i, s, P, r); } for (i = 0; i < 6; i++) roof(x, 576 + i * 64, s * 256 + FH, 64, i, s, P); }
    if (s < 2) return [c0]; i = half(c0); return [c0, i, half(i)];
  }
  /* szklana kopula: osobny obraz dla kilku katow patrzenia */
  function domes(P) {
    var a = [], k, n = 128, c0, x, g, e, i, j, q, R = 60, h = 64, y0 = 66, r = L.rng(77); for (k = 0; k < 6; k++) {
      c0 = L.mk(n, n); x = c0.getContext('2d'); e = sin((k + 0.5) / 6 * PI / 2); x.save(); x.beginPath(); x.arc(h, y0, R, PI, TAU); for (i = 0; i <= 20; i++) x.lineTo(h + cos(PI * i / 20) * R, y0 + sin(PI * i / 20) * R * e); x.closePath(); x.clip();
      g = x.createRadialGradient(h, y0 + R * e * 0.3, 4, h, y0, R * 1.05); g.addColorStop(0, L.rgba(P.win, 0.9)); g.addColorStop(0.3, L.rgba(P.park, 0.85)); g.addColorStop(0.72, L.rgba(P.park, 0.28)); g.addColorStop(0.93, L.rgba(P.acc, 0.25)); g.addColorStop(1, L.rgba(P.alt, 0.95)); x.fillStyle = 'rgba(8,14,22,0.9)'; x.fillRect(0, 0, n, n); x.globalAlpha = 0.85; x.fillStyle = g; x.fillRect(0, 0, n, n); x.globalAlpha = 1;
      for (i = 0; i < 46; i++) { q = sqrt(r()) * 0.86 * R; j = r() * TAU; x.fillStyle = i % 3 ? P.win : P.alt; x.globalAlpha = 0.5 + r() * 0.5; x.fillRect(h + cos(j) * q, y0 + sin(j) * q * e - r() * 9 * (1 - e), 1.8, 1.8); }
      x.strokeStyle = P.alt; x.globalAlpha = 0.2; x.lineWidth = 0.9; for (i = 0; i < 6; i++) { j = PI * i / 6 + 0.2; x.beginPath(); for (q = 0; q <= 16; q++) { g = PI * q / 16; var X = cos(g) * cos(j), Z = cos(g) * sin(j), Y = sin(g); x[q ? 'lineTo' : 'moveTo'](h + X * R, y0 + Z * R * e - Y * R * sqrt(1 - e * e)); } x.stroke(); }
      for (i = 1; i < 4; i++) { q = i * 0.36; x.beginPath(); for (j = 0; j <= 28; j++) x[j ? 'lineTo' : 'moveTo'](h + cos(TAU * j / 28) * cos(q) * R, y0 + sin(TAU * j / 28) * cos(q) * R * e - sin(q) * R * sqrt(1 - e * e)); x.stroke(); }
      x.globalCompositeOperation = 'lighter'; x.globalAlpha = 0.75; x.drawImage(L.glowSprite('#cfe8ff', true), h - 46, y0 - R * sqrt(1 - e * e) * 0.5 - 40, 50, 50); x.restore(); a.push(c0);
    } return a;
  }
  /* slup swiatla: jasny srodek, miekkie boki, gasnie ku gorze; spread > 1 rozszerza go jak reflektor */
  function shaft(col, spread) { var c0 = L.mk(64, 128), x = c0.getContext('2d'), im = x.createImageData(64, 128), d = im.data, h = L.hex(col), i, j, o = 0, u, v, w, a; for (j = 0; j < 128; j++) for (i = 0; i < 64; i++, o += 4) { v = 1 - (j + 0.5) / 128; w = spread ? 0.1 + 0.9 * v : 1; u = abs((i + 0.5) / 32 - 1) / w; a = u < 1 ? (1 - u) * (1 - u) : 0; a *= (1 - v) * (1 - v) * (spread ? 0.6 : 1); u = Math.pow(Math.max(0, 1 - u), 6); d[o] = h[0] + (255 - h[0]) * u; d[o + 1] = h[1] + (255 - h[1]) * u; d[o + 2] = h[2] + (255 - h[2]) * u; d[o + 3] = a * 255; } x.putImageData(im, 0, 0); return c0; }

  /* ---------- przygotowanie po kawalku ---------- */
  var S = null;
  T.STEPS = 12;
  T.size = function () { return card() ? 1024 : L.q.city > 1 ? 1280 : 768; }; /* na karte tylko potegi dwojki */
  function card() { return L.engine && L.engine.on ? L.engine.G : null; }
  function z0(c0) { if (c0) c0.width = c0.height = 1; }
  function drop() { var k; if (!S) return; L.net.drop(S); (S.mini || []).forEach(z0); if (L.engine && L.engine.G) L.engine.G.cityOff(S); for (k = 0; k < S.g.length; k++) if (S.g[k]) { (S.g[k].m || []).forEach(z0); z0(S.g[k].cv); z0(S.g[k].dark); } (S.at || []).concat(S.dome || [], S.sh, S.sp, S.al).forEach(z0); S = null; }
  T.drop = function () { drop(); z0(LY); LY = null; BL.forEach(function (x) { z0(x.canvas); }); BL = []; BW = 0; ORD.forEach(function (k) { ORB[k].a.forEach(function (q) { if (q) q.forEach(z0); }); }); ORB = {}; ORD = []; }; /* wszystko, takze warstwa i poswiata */
  /* jeden krok pracy; zwraca true, gdy wszystko gotowe */
  T.warm = function (type, cnt) {
    var q = (L.glOn() ? L.glLevel() : L.q).city || 0, n = T.size(), P = PALS[type] || PALS.talweg, g, k, x; if (!q) { T.drop(); return false; }
    if (!S || S.type !== type || S.q !== q) { if (S && S.q !== q) T.drop(); drop(); S = { type: type, q: q, g: [], at: null, ak: 0, fade: 0, P: P, drawn: false }; }
    if (S.ak < 3) { S.at = atlas(P, S.ak++, S.at && S.at[0]); return false; } if (!S.dome) { S.dome = domes(P); S.sh = shaft(P.acc, false); S.sp = shaft(P.alt, true); S.al = shaft('#ff3b54', true); return false; }
    for (k = 0; k < cnt; k++) {
      g = S.g[k] || (S.g[k] = { s: 0 }); if (g.s >= T.STEPS) { if (!card() || card().cityUp(g, S, O, S.at[0], S.dome)) continue; return false; } g.s++; /* 1 plan, 2-4 grunt, 5-7 swiatla, 8 rozmycie, 9 pomniejszenia, 10-12 grunt zgaszony */
      if (g.s === 1) { g.o = plan(k, q > 1); g.cv = L.mk(n, n); } x = (g.cv || g.dark).getContext('2d');
      if (g.s > 1 && g.s < 5) bodies(x, n, g.o, P, true, g.s - 2); else if (g.s > 4 && g.s < 8) lights(x, n, g.o, P, g.s - 5); else if (g.s === 8) halo(x, n); else if (g.s === 9 && !card()) { k = half(g.cv); g.m = [g.cv, k]; g.m.push(half(k)); g.m.push(half(g.m[2])); } else if (g.s > 9) { g.dark = g.dark || L.mk(n >> 1, n >> 1); bodies(g.dark.getContext('2d'), n >> 1, g.o, P, false, g.s - 10); }
      if (g.s === 8) L.net.take(S, k, g.cv); return false;
    }
    if (!L.net.warm(S, cnt, card())) return false;
    if (card() && S.at[0].width > 1) S.at.concat(S.dome).forEach(z0);
    return true;
  };
  T.pal = function (type) { return PALS[type] || PALS.talweg; };
  T.state = function () { return S; }; /* dla testow i galerii */

  /* ---------- rysowanie ---------- */
  var c = null, K = 1, LY = null, GX = new Float32Array(625), GY = new Float32Array(625), GZ = new Float32Array(625), bx0, by0, bx1, by1, pt = L.pt;
  function quad(im, sx, sy, sw, sh, ox, oy, ux, uy, vx, vy) { c.setTransform(K * ux, K * uy, K * vx, K * vy, K * ox, K * oy); c.drawImage(im, sx, sy, sw, sh, 0, 0, 1, 1); }
  /* Ile kafli na bok. Wycinek kazdej wielkosci obrazu musi miec calkowite piksele: ulamkowe WebKit rysuje wiele razy wolniej (zmierzone 38 zamiast 7 ms). */
  T.cuts = function (size) { return size === 1280 ? [20, 16, 10, 8] : [24, 16, 12, 8]; };
  function tiles(g, P, on, al, D) {
    var o = g.o, n = T.cuts(g.cv.width)[D < 760 ? 0 : D < 1150 ? 1 : D < 1800 ? 2 : 3], m = mask(o, n), ps, np = D > 1000 && S.q > 1 && on > 0 ? 2 : 1, i, j, k, a, x, z, N = n + 1, e1x, e1y, e2x, e2y, cx, cy, cv, w, q, thr, dk = g.dark, mm = g.m, s = 2 * RT / n, lv;
    for (j = 0; j <= n; j++) for (i = 0; i <= n; i++) { x = o.X - RT + i * s; z = o.Z - RT + j * s; L.toCam(x, O.gy(x, z), z); k = j * N + i; GX[k] = pt.sx; GY[k] = pt.sy; GZ[k] = pt.z; }
    /* drugi przebieg tylko z daleka: jasnosc drobnych swiatel ginie w pomniejszeniu, wiec ja oddajemy */
    for (ps = 0; ps < np; ps++) { if (ps) c.globalCompositeOperation = 'lighter'; for (j = 0; j < n; j++) for (i = 0; i < n; i++) {
      if (!m[j * n + i]) continue; k = j * N + i; if (GZ[k] < 30 || GZ[k + 1] < 30 || GZ[k + N] < 30 || GZ[k + N + 1] < 30) continue;
      cx = (GX[k] + GX[k + 1] + GX[k + N] + GX[k + N + 1]) / 4; cy = (GY[k] + GY[k + 1] + GY[k + N] + GY[k + N + 1]) / 4; e1x = (GX[k + 1] - GX[k] + GX[k + N + 1] - GX[k + N]) / 2; e1y = (GY[k + 1] - GY[k] + GY[k + N + 1] - GY[k + N]) / 2; e2x = (GX[k + N] - GX[k] + GX[k + N + 1] - GX[k + 1]) / 2; e2y = (GY[k + N] - GY[k] + GY[k + N + 1] - GY[k + 1]) / 2;
      a = (abs(e1x) + abs(e2x)) / 2 + 2; w = (abs(e1y) + abs(e2y)) / 2 + 2; if (cx + a < 0 || cx - a > V.W || cy + w < 0 || cy - w > V.H) continue; if (cx - a < bx0) bx0 = cx - a; if (cx + a > bx1) bx1 = cx + a; if (cy - w < by0) by0 = cy - w; if (cy + w > by1) by1 = cy + w;
      thr = o.thr[Math.floor((j + 0.5) * GN / n) * GN + Math.floor((i + 0.5) * GN / n)]; q = L.clamp((on - thr) * 11 + 1, 0, 1) * (on > 0 ? al : 0); lv = sqrt(abs(e1x * e2y - e1y * e2x)) * K / (mm[0].width / n); lv = lv > 0.75 ? 0 : lv > 0.37 ? 1 : lv > 0.18 ? 2 : 3;
      if (ps) { if (q > 0.01) { cv = mm[lv]; w = cv.width / n; c.globalAlpha = q * L.clamp((D - 1000) / 3200, 0, 0.3); quad(cv, i * w, j * w, w, w, cx - (e1x + e2x) / 2, cy - (e1y + e2y) / 2, e1x, e1y, e2x, e2y); } continue; }
      a = m[j * n + i] > 1 ? 1.016 : 1; if (q < 1) { cv = dk; w = cv.width / n; c.globalAlpha = 1; quad(cv, i * w, j * w, w, w, cx - (e1x + e2x) * a / 2, cy - (e1y + e2y) * a / 2, e1x * a, e1y * a, e2x * a, e2y * a); }
      a = m[j * n + i] > 1 ? 1.008 : 1; if (q > 0.01) { cv = mm[lv]; w = cv.width / n; c.globalAlpha = q; quad(cv, i * w, j * w, w, w, cx - (e1x + e2x) * a / 2, cy - (e1y + e2y) * a / 2, e1x * a, e1y * a, e2x * a, e2y * a); }
    } } c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
  }
  var SX = -0.707, SZ = 0.707; /* skad swieci slonce, poziomo */
  function stage(it, s, x, z, y, hk, st) { /* jedna kondygnacja-bryla; st: 0 swieci, 2 zgaszona */
    var y0 = y + s[0] * hk, y1 = y0 + s[1] * hk, hw = s[2], hd = s[3], f = s[4], vx = cam.x - x, vz = cam.z - z, l, tx, ty, bx, by, rx, ry, u, h, A, sx, sy, sw, sh, wide, d, w, Ax, Ay, Bx, By, ax, az, qx, qz;
    if (it.cyl) {
      l = sqrt(vx * vx + vz * vz) || 1; vx /= l; vz /= l; L.toCam(x, y1, z); if (pt.z < 36) return; tx = pt.sx; ty = pt.sy; L.toCam(x - vz * hw, y1, z + vx * hw); rx = pt.sx - tx; ry = pt.sy - ty; L.toCam(x + vx * hw, y0, z + vz * hw); if (pt.z < 24) return; bx = pt.sx - tx; by = pt.sy - ty; L.toCam(x + vx * hw, y1, z + vz * hw); Ax = pt.sx - tx; Ay = pt.sy - ty;
      h = sqrt(bx * bx + by * by) * K; wide = hw * 1.5 > s[1]; f = wide ? f % 3 : 10 + f % 3; u = h > (wide ? 46 : 120) ? 0 : h > (wide ? 20 : 54) ? 1 : 2; d = 1 << u; A = S.at[u]; if (wide) { sx = f * 192; sy = FH; sw = 192; sh = 64; } else { sx = f * FW; sy = 0; sw = FW; sh = FH; }
      quad(A, sx / d, (sy + st * 256) / d, sw / d, sh / d, tx - rx, ty - ry, rx * 2, ry * 2, bx, by); w = (it.big ? 4 : 3 + f % 3); quad(A, (576 + w * 64) / d, (FH + st * 256) / d, 64 / d, 64 / d, tx - rx - Ax, ty - ry - Ay, rx * 2, ry * 2, Ax * 2, Ay * 2); return;
    }
    ax = it.c * hw; az = it.s * hw; qx = -it.s * hd; qz = it.c * hd; if (ax * vx + az * vz < 0) { ax = -ax; az = -az; } if (qx * vx + qz * vz < 0) { qx = -qx; qz = -qz; }
    L.toCam(x + ax + qx, y1, z + az + qz); if (pt.z < 36) return; tx = pt.sx; ty = pt.sy; L.toCam(x + ax + qx, y0, z + az + qz); if (pt.z < 24) return; bx = pt.sx - tx; by = pt.sy - ty; L.toCam(x - ax + qx, y1, z - az + qz); if (pt.z < 24) return; Ax = pt.sx - tx; Ay = pt.sy - ty; L.toCam(x + ax - qx, y1, z + az - qz); if (pt.z < 24) return; Bx = pt.sx - tx; By = pt.sy - ty;
    h = sqrt(bx * bx + by * by) * K; wide = Math.max(hw, hd) * 1.5 > s[1]; u = h > (wide ? 46 : 120) ? 0 : h > (wide ? 20 : 54) ? 1 : 2; d = 1 << u; A = S.at[u]; if (wide) { sx = f % 3 * 192; sy = FH; sw = 192; sh = 64; if (!st) st = 0; } else { sx = f % 10 * FW; sy = 0; sw = FW; sh = FH; }
    if (ax * vx + az * vz > hw * hw) quad(A, sx / d, (sy + (st || (ax * SX + az * SZ > 0 ? 0 : 1)) * 256) / d, sw / d, sh / d, tx, ty, Bx, By, bx, by);
    if (qx * vx + qz * vz > hd * hd) quad(A, sx / d, (sy + (st || (qx * SX + qz * SZ > 0 ? 0 : 1)) * 256) / d, sw / d, sh / d, tx, ty, Ax, Ay, bx, by);
    quad(A, (576 + f % 3 * 64) / d, (FH + st * 256) / d, 64 / d, 64 / d, tx, ty, Ax, Ay, Bx, By);
  }
  function far(a, b) { return b.d - a.d; }
  function solids(g, P, on, al, t, D, hit) { /* bryly od najdalszej; zniszczone sa nizsze i ciemne, a przy odbudowie rosna */
    var o = g.o, a = o.items, i, j, it, x, z, y, hk, st, vx, vz, n = a.length, lo = D > 2300 ? 30 : D > 1500 ? 13 : 0; for (i = 0; i < n; i++) { it = a[i]; vx = o.X + it.x - cam.x; vz = o.Z + it.z - cam.z; it.d = vx * vx + vz * vz; } a.sort(far);
    for (i = 0; i < n; i++) {
      it = a[i]; if (it.h < lo && !it.big && !it.seg) continue; x = o.X + it.x; z = o.Z + it.z; L.toCam(x, O.G * -1, z); if (pt.z < 40) continue; vx = 60 / pt.z * V.f; if (pt.sx + vx < 0 || pt.sx - vx > V.W) continue; y = O.gy(x, z); st = on > it.thr && al > 0.5 && !(hit && !it.big && sin(t * 5 + it.x * 1.7 + it.z) > 0.55) ? 0 : 2; hk = on <= 0 ? 0.16 + 0.3 * ((it.x * 7.3 + it.z * 3.1 + 900) % 1) : L.clamp(1 - (it.thr - 0.22 - on) * 4, 0.3, 1);
      if (it.seg) { rail(it, o, P, on > it.thr ? al : 0, D, hk); continue; } if (it.dome) { dome(it, x, y, z, st, hk); continue; } for (j = 0; j < it.st.length; j++) { if (hk < 0.5 && j > 0) break; stage(it, it.st[j], x, z, y, hk, st); }
    }
  }
  function rail(it, o, P, al, D, hk) {
    var q = it.seg, x = o.X + q[0], z = o.Z + q[1], ax, ay, bx, by, s; if (hk < 0.5) return; L.toCam(x, O.gy(x, z) + 25, z); if (pt.z < 40) return; ax = pt.sx; ay = pt.sy; x = o.X + q[2]; z = o.Z + q[3]; L.toCam(x, O.gy(x, z) + 25, z); if (pt.z < 40) return; bx = pt.sx; by = pt.sy; s = V.f / pt.z; c.setTransform(K, 0, 0, K, 0, 0);
    if (s * 7 > 1.6) { L.toCam(x, O.gy(x, z), z); c.strokeStyle = '#141b28'; c.lineWidth = Math.max(0.5, 2 * s); c.beginPath(); c.moveTo(bx, by); c.lineTo(pt.sx, pt.sy); c.stroke(); }
    c.strokeStyle = '#1e2838'; c.lineWidth = Math.max(1, 7 * s); c.lineCap = 'round'; c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke(); if (al) { c.globalAlpha = al; c.strokeStyle = P.acc; c.lineWidth = Math.max(0.6, 1.7 * s); c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke(); c.globalAlpha = 1; } c.lineCap = 'butt';
  }
  function dome(it, x, y, z, st, hk) {
    var e, r, k, sn; L.toCam(x, y, z); r = it.dome * V.f / pt.z; e = L.len(x - cam.x, y - cam.y, z - cam.z); sn = L.clamp((cam.y - y) / e, 0, 0.999); k = Math.min(5, Math.floor(Math.asin(sn) / (PI / 2) * 6)); if (hk < 0.5 || r < 1) return; c.setTransform(K, 0, 0, K, 0, 0); c.globalAlpha = st ? 0.3 : 1; c.drawImage(S.dome[k], pt.sx - r * 64 / 60, pt.sy - r * 66 / 60, r * 128 / 60, r * 128 / 60); c.globalAlpha = 1;
  }
  function spot(x, y, r, col, a) { if (r < 0.3 || a < 0.02) return; c.globalAlpha = a > 1 ? 1 : a; c.drawImage(L.glowSprite(col, false), x - r, y - r, r * 2, r * 2); }
  function life(g, P, on, al, t, hit, D) { /* swiatla na wierzchu: ruch w powietrzu i na drogach, maszty, aureole */
    var o = g.o, i, j, k, q, a, b, x, z, y, s, X = o.X, Z = o.Z, G = O.gy(X, Z), n, p, rich = S.q > 1; c.setTransform(K, 0, 0, K, 0, 0); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    for (k = 0; k < 2; k++) { /* dwa kolory: nadlatujace biale, odlatujace w barwie akcentu */
      c.strokeStyle = k ? P.acc : P.alt; c.globalAlpha = 0.95 * al; c.lineWidth = L.clamp(1.25 * V.f / D, 0.7, 2 * V.u); c.beginPath();
      for (i = 0; i < o.lanes.length; i++) { q = o.lanes[i]; if (q.c !== k) continue; n = Math.ceil(q.n * (rich ? 1 : 0.6) * (0.25 + 0.75 * on)); for (j = 0; j < n; j++) { p = (j / n + t * q.v * (hit ? 1.8 : 1) + 50 + (j * 7 % 5) * 0.011) % 1;
        if (q.r) { a = p * TAU; x = X + cos(a) * q.r; z = Z + sin(a) * q.r; a += (q.v > 0 ? -3.6 : 3.6) / q.r; b = [X + cos(a) * q.r, Z + sin(a) * q.r]; } else { a = (p - 0.5) * 760; x = X + q.dx * a - q.dz * q.off; z = Z + q.dz * a + q.dx * q.off; a = q.v > 0 ? -4.5 : 4.5; b = [x + q.dx * a, z + q.dz * a]; }
        y = G + q.y + 4 * sin(j * 2.3 + t); L.toCam(x, y, z); if (pt.z < 40) continue; a = pt.sx; s = pt.sy; L.toCam(b[0], y, b[1]); if (pt.z < 40) continue; c.moveTo(a, s); c.lineTo(pt.sx, pt.sy); } } c.stroke();
      c.lineWidth = L.clamp(1.9 * V.f / D, 0.7, 2.6 * V.u); c.beginPath(); /* auta na wylotowkach */
      for (i = 0; i < o.exit.length; i++) if (!(o.skip >> i & 1)) for (j = 0; j < 7; j++) { p = ((j + 0.31 * i) / 7 + t * (k ? 0.03 : -0.036) + 9) % 1 * 8; n = Math.floor(p); p -= n; q = o.exit[i]; x = X + q[n * 2] + (q[n * 2 + 2] - q[n * 2]) * p; z = Z + q[n * 2 + 1] + (q[n * 2 + 3] - q[n * 2 + 1]) * p; a = (q[n * 2 + 2] - q[n * 2]) * 0.07; b = (q[n * 2 + 3] - q[n * 2 + 1]) * 0.07; L.toCam(x, O.gy(x, z), z); if (pt.z < 40) continue; y = pt.sx; s = pt.sy; L.toCam(x + a, O.gy(x + a, z + b), z + b); if (pt.z < 40) continue; c.moveTo(y, s); c.lineTo(pt.sx, pt.sy); } c.stroke();
    }
    for (i = 0; i < o.items.length; i++) { /* maszty ze swiatlem ostrzegawczym */
      q = o.items[i]; if (!q.mast || on <= q.thr) continue; x = X + q.x; z = Z + q.z; y = O.gy(x, z) + q.h; L.toCam(x, y, z); if (pt.z < 40) continue; a = pt.sx; b = pt.sy; s = V.f / pt.z; L.toCam(x, y + q.mast, z); if (pt.z < 40) continue; c.globalAlpha = 0.75 * al; c.strokeStyle = q.big ? P.alt : '#7f92b0'; c.lineWidth = Math.max(0.5, (q.big ? 1.6 : 0.7) * s); c.beginPath(); c.moveTo(a, b); c.lineTo(pt.sx, pt.sy); c.stroke(); n = 0.5 + 0.5 * sin(t * 2.6 + q.x); spot(pt.sx, pt.sy, (q.big ? 13 : 5.5) * s, q.big ? hit ? '#ff3b54' : P.acc : '#ff5a4a', (q.big ? 0.95 : 0.25 + 0.75 * n * n) * al);
    }
    if (o.halo && on > 0.1) for (i = 0; i < o.halo.length; i++) { /* swietlne pierscienie wokol budowli-symbolu */
      q = o.halo[i]; n = 48; x = cam.x - X; z = cam.z - Z; s = sqrt(x * x + z * z) || 1; var hx = x / s, hz = z / s; for (k = 0; k < 2; k++) { c.beginPath(); p = false; for (j = 0; j <= n; j++) { a = TAU * j / n; if (k && (j + Math.floor(t * 9) * (i % 2 ? 1 : -1) + 4800) % 12 > 3 || cos(a) * hx + sin(a) * hz < 0 && abs(sin(a) * hx - cos(a) * hz) * q[1] < q[2]) { p = false; continue; } L.toCam(X + cos(a) * q[1], G + q[0] + 2 * sin(t * 0.9 + i), Z + sin(a) * q[1]); if (pt.z < 40) { p = false; continue; } if (p) c.lineTo(pt.sx, pt.sy); else c.moveTo(pt.sx, pt.sy); p = true; }
        s = V.f / D; c.strokeStyle = hit ? '#ff3b54' : k ? '#ffffff' : P.acc; c.globalAlpha = (k ? 0.9 : 0.65) * al; c.lineWidth = Math.max(0.7, (k ? 1.5 : 2.2) * s); c.stroke(); }
    }
    for (i = 0; i < o.pads.length; i++) { q = o.pads[i]; if (on < 0.5 + q[3] * 0.45) continue; n = Math.floor(t * 5 + i * 3) % 8; for (j = 0; j < 8; j++) { a = TAU * j / 8; x = X + q[0] + cos(a) * q[2]; z = Z + q[1] + sin(a) * q[2]; L.toCam(x, O.gy(x, z) + 2, z); if (pt.z > 40) spot(pt.sx, pt.sy, (j === n ? 5.5 : 2.4) * V.f / pt.z, j === n ? '#ffffff' : P.acc, al * (j === n ? 1 : 0.6)); } }
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.lineCap = 'butt';
  }
  /* poswiata: warstwa miasta pomniejszana po polowie, potem skladana z powrotem; duze zmniejszenia daja szeroka lune */
  var BL = [], BW = 0, BH = 0;
  function bloom(x0, y0, x1, y1, a) {
    var m = L.ctx, i, x, w, h, k, D = 4, sw, sh; x0 = Math.max(0, Math.floor(x0 - 70 * V.u)); y0 = Math.max(0, Math.floor(y0 - 70 * V.u)); x1 = Math.min(V.W, Math.ceil(x1 + 70 * V.u)); y1 = Math.min(V.H, Math.ceil(y1 + 70 * V.u)); if (x1 - x0 < 4 || y1 - y0 < 4) return;
    w = Math.ceil(LY.width / D) + 2; h = Math.ceil(LY.height / D) + 2; if (BW !== w || BH !== h) { BL = []; BW = w; BH = h; for (i = 0; i < 4; i++) { BL.push(L.mk(w, h).getContext('2d')); w = (w >> 1) + 2; h = (h >> 1) + 2; } }
    x0 = Math.floor(x0 * K); y0 = Math.floor(y0 * K); sw = Math.min(LY.width, Math.ceil(x1 * K)) - x0; sh = Math.min(LY.height, Math.ceil(y1 * K)) - y0; if (sw < D || sh < D) return; w = Math.ceil(sw / D); h = Math.ceil(sh / D); var W = [w], H = [h]; /* tu tez tylko cale piksele */
    for (i = 0; i < 4; i++) { x = BL[i]; W[i] = w; H[i] = h; x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.fillStyle = '#000'; x.fillRect(0, 0, w + 2, h + 2); if (i) x.drawImage(BL[i - 1].canvas, 0, 0, W[i - 1], H[i - 1], 0, 0, w, h); else { x.drawImage(LY, x0, y0, sw, sh, 0, 0, w, h); x.globalCompositeOperation = 'multiply'; if (x.globalCompositeOperation === 'multiply') x.drawImage(x.canvas, 0, 0, w, h, 0, 0, w, h); } /* kwadrat jasnosci: swieca okna i ulice, a nie dachy */ w = Math.ceil(w / 2); h = Math.ceil(h / 2); }
    for (i = 2; i >= 0; i--) { x = BL[i]; x.globalCompositeOperation = 'lighter'; x.globalAlpha = [0.62, 0.85, 1][i]; x.drawImage(BL[i + 1].canvas, 0, 0, W[i + 1], H[i + 1], 0, 0, W[i], H[i]); }
    m.globalCompositeOperation = 'lighter'; m.globalAlpha = a; m.drawImage(BL[0].canvas, 0, 0, W[0], H[0], x0 / K, y0 / K, sw / K, sh / K); m.globalCompositeOperation = 'source-over'; m.globalAlpha = 1;
  }
  /* slup swiatla od punktu na ziemi do punktu na niebie */
  function pillar(im, x, y, z, x2, y2, z2, w0, w1, a) {
    var m = L.ctx, ax, ay, s, dx, dy, l; L.toCam(x, y, z); if (pt.z < 60) return; ax = pt.sx; ay = pt.sy; s = V.f / pt.z; L.toCam(x2, y2, z2); if (pt.z < 60) return; dx = pt.sx - ax; dy = pt.sy - ay; l = sqrt(dx * dx + dy * dy); if (l < 4) return; s *= (w0 + w1) / 2; m.save(); m.transform(-dy / l * s, dx / l * s, -dx, -dy, ax + dx, ay + dy); m.globalAlpha = a; m.drawImage(im, -1, 0, 2, 1); m.restore();
  }
  function beams(o, P, on, al, t, hit) {
    var X = o.X, Z = o.Z, G = O.gy(X, Z), i, a, h, e, p = 0.85 + 0.15 * sin(t * 1.9); L.add(); pillar(hit ? S.al : S.sh, X, G + 90, Z, X, G + 1150, Z, 15, 15, (hit ? 0.35 + 0.3 * sin(t * 9) : 0.62 * p) * al * on);
    for (i = 0; i < (S.q > 1 ? 3 : 2); i++) { h = o.hot[1 + i]; if (!h || on < 0.35) continue; a = t * (0.23 + i * 0.05) * (i % 2 ? -1 : 1) + i * 2.1; e = 0.34 + 0.1 * sin(t * 0.4 + i); pillar(hit ? S.al : S.sp, X + h[4], G + 6, Z + h[5], X + h[4] + cos(a) * 470 * e, G + 470, Z + h[5] + sin(a) * 470 * e, 20, 20, 0.34 * al * on); } L.norm();
  }
  /* rysuje wszystkie miasta planety; old(i) to dawny, prosty rysunek na czas przygotowan */
  T.draw = function (node, t, burn, ord, old) {
    var m = L.ctx, i, k, g, o, hp, on, al, hit, P, vis = [], D, s, cx, cy, ok = T.warm(node.k, node.lights.length), top; if (!S) return false; S.fade = !ok ? 0 : S.q > 1 && S.drawn ? Math.min(1, S.fade + 0.04) : 1; S.drawn = true; /* policzone wczesniej, na mapie: od razu nowe */ /* brak choc jednego (np. doszlo trzecie miasto): na chwile wszystkie po staremu */ if (S.fade < 1) for (i = 0; i < ord.length; i++) old(ord[i][0]); if (S.fade <= 0) return true; P = S.P;
    for (i = 0; i < ord.length; i++) { /* od najdalszego; poza ekranem nic nie robimy */
      k = ord[i][0]; g = S.g[k]; o = g.o; o.X = O.CITY[k][0]; o.Z = O.CITY[k][1]; o.skip = L.net.mask(k, ord.length); L.toCam(o.X, O.gy(o.X, o.Z), o.Z); D = L.len(pt.x, pt.y, pt.z); if (pt.z < -RT) continue; s = V.f / Math.max(80, pt.z - 90); cx = pt.sx; cy = pt.sy; if (pt.z > 120 && (cx + 600 * s < 0 || cx - 600 * s > V.W || cy + 420 * s < 0 || cy - 620 * s > V.H)) continue;
      hp = node.lights[k]; on = hp / 100; hit = !!(burn && burn[k] > 0); al = (node.dim ? 0.2 : 1) * (hit ? 0.88 + 0.12 * sin(t * 11) * sin(t * 4.7) : 1); vis.push({ k: k, g: g, on: on, al: al, hit: hit, D: Math.max(D, 120) });
      L.add(); if (hp > 0) { O.pool(o.X, o.Z, 620, P.sky, (0.16 + 0.34 * on) * al * S.fade, true); O.pool(o.X, o.Z, 330, P.st, 0.4 * on * al * S.fade, true); } else O.pool(o.X, o.Z, 260, '#ff4a1c', (0.3 + 0.08 * sin(t * 2.3)) * S.fade, true); L.norm();
      if (hp > 0) roads(o, P, on, al * S.fade, D);
    }
    if (!vis.length) return true;
    if (L.G) { onCard(m, P, t, vis); } else {
    if (S.q > 1) { if (!LY || LY.width !== L.canvas.width || LY.height !== L.canvas.height) { LY = L.mk(L.canvas.width, L.canvas.height); } c = LY.getContext('2d'); K = V.s; c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.clearRect(0, 0, LY.width, LY.height); } else { c = m; K = V.s; m.save(); }
    bx0 = by0 = 1e9; bx1 = by1 = -1e9;
    for (i = 0; i < vis.length; i++) { g = vis[i]; tiles(g.g, P, g.on, g.al, g.D); top = 190 * V.f / Math.max(90, g.D * 0.8); by0 -= top; solids(g.g, P, g.on, g.al, t, g.D, g.hit); if (g.on > 0) life(g.g, P, g.on, g.al, t, g.hit, g.D); }
    if (S.q > 1) { bx0 = Math.max(0, Math.floor(bx0)); by0 = Math.max(0, Math.floor(by0)); bx1 = Math.min(V.W, Math.ceil(bx1)); by1 = Math.min(V.H, Math.ceil(by1)); if (bx1 - bx0 > 1 && by1 - by0 > 1) { m.globalAlpha = S.fade; cx = Math.floor(bx0 * K); cy = Math.floor(by0 * K); k = Math.min(LY.width, Math.ceil(bx1 * K)) - cx; s = Math.min(LY.height, Math.ceil(by1 * K)) - cy; if (k > 0 && s > 0) m.drawImage(LY, cx, cy, k, s, cx / K, cy / K, k / K, s / K); m.globalAlpha = 1; al = 0; for (i = 0; i < vis.length; i++) al = Math.max(al, vis[i].al * (vis[i].on > 0 ? 1 : 0.5)); bloom(bx0, by0, bx1, by1, 0.72 * al * S.fade); } } else { m.restore(); m.globalAlpha = 1; } }
    for (i = 0; i < vis.length; i++) { g = vis[i]; if (g.on > 0) beams(g.g.o, P, g.on, g.al * S.fade, t, g.hit); if (g.on < 1) ruin(g.g.o, g.on, t, g.D); }
    return true;
  };
  /* to samo przez WebGL: bryly i grunt z karty, swiatla na wierzchu rysuje ten sam kod */
  function onCard(m, P, t, vis) {
    var i, g, al = 0; c = m; K = V.s; m.save(); if (S.q > 1) L.G.bloomFrom();
    for (i = 0; i < vis.length; i++) { g = vis[i]; L.toCam(g.g.o.X, O.gy(g.g.o.X, g.g.o.Z), g.g.o.Z); L.G.city(S, g.g, g.on, g.al, t, g.hit, g.D, pt.z); if (g.on > 0) life(g.g, P, g.on, g.al * S.fade, t, g.hit, g.D); al = Math.max(al, g.al * (g.on > 0 ? 1 : 0.5)); }
    if (S.q > 1) L.G.bloomTo(vis, 0.72 * al * S.fade); m.restore(); m.globalAlpha = 1;
  }
  function roads(o, P, on, al, D) { /* drogi wylotowe, rysowane prosto na gruncie */
    var m = L.ctx, i, j, q, x, z, p, k; L.add(); m.strokeStyle = P.st; for (k = 0; k < 2; k++) { m.globalAlpha = (k ? 0.55 : 0.16) * al * (0.3 + 0.7 * on); m.lineWidth = L.clamp((k ? 1.8 : 9) * V.f / D, 0.5, (k ? 2 : 11) * V.u); m.beginPath(); for (i = 0; i < o.exit.length; i++) { if (o.skip >> i & 1) continue; /* ta droga prowadzi do sasiedniego miasta: net.js */ q = o.exit[i]; p = false; for (j = 0; j < q.length; j += 2) { x = o.X + q[j]; z = o.Z + q[j + 1]; L.toCam(x, O.gy(x, z), z); if (pt.z < 40) { p = false; continue; } if (p) m.lineTo(pt.sx, pt.sy); else m.moveTo(pt.sx, pt.sy); p = true; } } m.stroke(); } L.norm();
  }
  function ruin(o, on, t, D) { /* pozary i dym nad zniszczonymi dzielnicami */
    var a = o.items, i, j, n = Math.ceil((1 - on) * (S.q > 1 ? 11 : 7)), q, x, y, z, k, f, w; if (D > 2600) n = Math.ceil(n / 2);
    if (on <= 0) { n = Math.ceil(n * 1.5); L.add(); for (i = 0; i < 9; i++) { f = i * 2.4; w = 18 + i * 13; O.pool(o.X + cos(f) * w, o.Z + sin(f) * w, 44 + i % 3 * 16, i % 2 ? '#ff5a1c' : '#ff2f10', 0.55 + 0.25 * sin(t * (1.1 + i * 0.13) + i), true); } L.norm(); }
    for (i = 0; i < n; i++) { f = (i * 0.618 + 0.13) % 1; w = 40 + 150 * ((i * 0.381 + 0.2) % 1); x = o.X + cos(f * TAU) * w; z = o.Z + sin(f * TAU) * w; y = O.gy(x, z); L.toCam(x, y + 6, z); if (pt.z < 40) continue; k = V.f / pt.z; L.add(); L.glow(pt.sx, pt.sy, (34 + 9 * sin(t * 7 + i * 2)) * k, '#ff6a2c', 0.5, true); L.glow(pt.sx, pt.sy, (11 + 4 * sin(t * 11 + i * 2)) * k, '#ffb060', 0.8 + 0.2 * sin(t * 19 + i * 5), false); L.norm();
      for (j = 0; j < 5; j++) { q = (t * 0.13 + j / 5 + i * 0.17) % 1; L.toCam(x + q * 74, y + 8 + q * 170, z + q * 30); if (pt.z > 40) L.blast.puff(pt.sx, pt.sy, (9 + q * 44) * V.f / pt.z, q < 0.12 ? 2.4 + q * 12 : 4, 0.72 * sin(PI * Math.min(1, q * 1.1 + 0.08)), i + j * 1.7 + t * 0.2, i + j); } }
  }

  /* ---------- metropolia na kuli planety ----------
     widok z wysokiej orbity i z ekranu tytulowego: siec ulic i dzielnic z gotowa poswiata, w trzech warstwach od srodka.
     Zniszczenia gasza najpierw warstwe zewnetrzna. Jedno miasto na klatke, w pamieci najwyzej dwie planety. */
  var ORB = {}, ORD = [];
  function web(type, k, n) {
    var P = PALS[type] || PALS.talweg, r = L.rng(6007 + k * 419 + type.charCodeAt(0) * 31), N = [], a = [], i, j, l, d, b, q, x, y, u, v, m, col, h = n / 2, c0;
    for (i = 0; i < 34; i++) { q = i ? 0.1 + 0.78 * Math.pow(r(), 1.25) : 0; b = r() * TAU; N.push([cos(b) * q, sin(b) * q, i ? 0.05 + 0.09 * r() * (1.25 - q) : 0.15, q, r() * 1.6]); }
    for (l = 0; l < 3; l++) { c0 = L.mk(n, n); x = c0.getContext('2d'); x.setTransform(h, 0, 0, h, h, h); x.globalCompositeOperation = 'lighter'; x.lineCap = 'round'; a.push(x); }
    function lay(q0) { return a[q0 < 0.3 ? 0 : q0 < 0.56 ? 1 : 2]; }
    function way(x0, y0, x1, y1, w, al) { /* lekko wygieta arteria, pocieta na odcinki, zeby kazdy trafil do swojej warstwy */
      var e, f, g, px = x0, py = y0, sx, sy, bx = (x0 + x1) / 2 + (y1 - y0) * (r() - 0.5) * 0.3, by = (y0 + y1) / 2 - (x1 - x0) * (r() - 0.5) * 0.3; for (e = 1; e <= 8; e++) { f = e / 8; g = 1 - f; sx = g * g * x0 + 2 * f * g * bx + f * f * x1; sy = g * g * y0 + 2 * f * g * by + f * f * y1; d = sqrt(sx * sx + sy * sy); y = lay(d); y.strokeStyle = P.st; y.globalAlpha = al * L.clamp(1.15 - d, 0.05, 1); y.lineWidth = w; y.beginPath(); y.moveTo(px, py); y.lineTo(sx, sy); y.stroke(); px = sx; py = sy; }
    }
    for (i = 1; i < N.length; i++) { /* kazda dzielnica laczy sie z dwiema najblizszymi */ u = v = -1; for (j = 0; j < N.length; j++) if (j !== i) { d = L.len(N[i][0] - N[j][0], N[i][1] - N[j][1], 0); if (u < 0 || d < m) { v = u; u = j; m = d; } else if (v < 0) v = j; } way(N[i][0], N[i][1], N[u][0], N[u][1], 0.011, 0.62); if (v >= 0) way(N[i][0], N[i][1], N[v][0], N[v][1], 0.007, 0.4); }
    for (i = 0; i < 7; i++) { b = TAU * (i + r() * 0.7) / 7 + k; q = 0.5 + 0.47 * r(); way(0, 0, cos(b) * q, sin(b) * q, 0.014, 0.62); }
    for (i = 0; i < 2; i++) { y = a[i]; y.strokeStyle = i ? P.st : P.acc; y.globalAlpha = i ? 0.5 : 0.8; y.lineWidth = 0.012; y.beginPath(); y.arc(0, 0, i ? 0.44 : 0.2, 0, TAU); y.stroke(); }
    N.forEach(function (c1, t) { /* okna: siatka ulic obrocona w kazdej dzielnicy po swojemu */
      m = t ? 70 : 170; for (j = 0; j < m; j++) { u = (r() + r() + r() - 1.5) * c1[2] * 1.3; v = (r() + r() + r() - 1.5) * c1[2] * 1.3; if (j % 2) u = Math.round(u / 0.026) * 0.026; else v = Math.round(v / 0.026) * 0.026; x = c1[0] + u * cos(c1[4]) - v * sin(c1[4]); y = c1[1] + u * sin(c1[4]) + v * cos(c1[4]); d = sqrt(x * x + y * y); if (d > 0.98) continue;
        b = lay(d); q = r(); col = q < 0.7 ? P.win : q < 0.9 ? P.alt : P.acc; q = 0.005 + 0.006 * r(); b.fillStyle = col; b.globalAlpha = (0.45 + 0.55 * r()) * L.clamp(1.3 - d, 0.2, 1); b.fillRect(x - q / 2, y - q / 2, q, q); } });
    y = a[0]; y.globalAlpha = 0.42; y.drawImage(L.glowSprite(P.st, true), -0.34, -0.34, 0.68, 0.68); y.globalAlpha = 0.6; y.drawImage(L.glowSprite(P.acc, false), -0.1, -0.1, 0.2, 0.2);
    return a.map(function (x1) { var e = half(half(half(x1.canvas))), f = half(half(e)); x1.setTransform(1, 0, 0, 1, 0, 0); x1.globalAlpha = 0.7; x1.drawImage(e, 0, 0, n, n); x1.globalAlpha = 0.55; x1.drawImage(f, 0, 0, n, n); return x1.canvas; });
  }
  T.orb = function (type, k) { /* trzy warstwy albo null, gdy jeszcze nie gotowe */
    var n = L.q.city > 1 ? 384 : 256, e = ORB[type], old; if (!L.q.city) return null;
    if (!e || e.n !== n) { if (e) e.a.forEach(function (q) { if (q) q.forEach(z0); }); e = ORB[type] = { n: n, a: [], busy: false }; if (ORD.indexOf(type) < 0) ORD.push(type); if (ORD.length > 2) { old = ORD.shift(); ORB[old].a.forEach(function (q) { if (q) q.forEach(z0); }); delete ORB[old]; } }
    if (!k) e.busy = false; /* miasto 0 otwiera nowa klatke */ if (!e.a[k]) { if (e.busy) return null; e.busy = true; e.a[k] = web(type, k, n); } return e.a[k];
  };
})(window.L);

/* Siec drog i osady.
   Drogi: swiecace nici miedzy wielkimi miastami, na kazdym urzadzeniu i w obu silnikach tym samym kodem.
   Osady: male miasteczka rozsiane po reszcie planety i cienkie drogi miedzy nimi. Tylko tam, gdzie miasta sa pelne (L.q.city = 2).
   Sa ozdoba: nie ma ich w zasadach gry, wrog ich nie atakuje. Gasna razem z wielkim miastem, przy ktorym leza.
   Na karcie (WebGL) osady to jeden staly bufor i jeden obraz: glfx.js, runNet. Na Canvas rysuje je towns() ponizej. Zmieniasz wyglad tu, zmien i tam. */
(function (L) {
  'use strict';
  var V = L.view, cam = L.cam, O = L.orbit, TAU = L.TAU, PI = Math.PI, pt = L.pt, sin = Math.sin, cos = Math.cos, sqrt = Math.sqrt;
  var N = L.net = { towns: true /* wylacznik do pomiarow */, MAX: 88, R: 288, STEPS: 11 };

  /* ---------- drogi miedzy wielkimi miastami ----------
     [miasto, miasto, brama, brama]; brama = numer drogi wylotowej z planu miasta, ktora staje sie poczatkiem nici */
  var LINK = [[0, 1, 0, 1], [1, 2, 3, 0], [0, 2, 3, 2]], path = [];
  /* kierunki drog wylotowych; korzysta z nich takze plan miasta */
  N.gate = function (k, i) { var an = k * 0.8 + 0.35; return k === 0 ? an + i * PI / 2 : k === 1 ? an + PI / 6 + i * PI / 3 : an + [0, PI, 0.625, PI + 0.625][i]; };
  /* ktore drogi wylotowe miasta k zajmuja nici, gdy miast jest n: maska bitowa */
  N.mask = function (k, n) { var i, q, m = 0; for (i = 0; i < 3; i++) { q = LINK[i]; if (q[1] >= n) continue; if (q[0] === k) m |= 1 << q[2]; if (q[1] === k) m |= 1 << q[3]; } return m; };
  /* krzywa z bramy do bramy, lekko wijaca sie; pierwszy i ostatni punkt leza w glebi miasta i sluza tylko prostym miastom */
  N.path = function (i) {
    if (path[i]) return path[i]; var q = LINK[i], A = O.CITY[q[0]], B = O.CITY[q[1]], a = N.gate(q[0], q[2]), b = N.gate(q[1], q[3]), R = N.R, x0 = A[0] + cos(a) * R, z0 = A[1] + sin(a) * R, x3 = B[0] + cos(b) * R, z3 = B[1] + sin(b) * R, d = L.len(x3 - x0, z3 - z0, 0), h = Math.min(d * 0.42, 760), n = Math.max(8, Math.round(d / 85)), j, u, v, p = [A[0] + cos(a) * 130, A[1] + sin(a) * 130], x1 = x0 + cos(a) * h, z1 = z0 + sin(a) * h, x2 = x3 + cos(b) * h, z2 = z3 + sin(b) * h, w, nx = -(z3 - z0) / d, nz = (x3 - x0) / d;
    for (j = 0; j <= n; j++) { u = j / n; v = 1 - u; w = sin(PI * u) * (sin(u * 9 + i * 2) * 0.03 + sin(u * 17 + i) * 0.014) * d; p.push(v * v * v * x0 + 3 * v * v * u * x1 + 3 * v * u * u * x2 + u * u * u * x3 + nx * w, v * v * v * z0 + 3 * v * v * u * z1 + 3 * v * u * u * z2 + u * u * u * z3 + nz * w); }
    p.push(B[0] + cos(b) * 130, B[1] + sin(b) * 130); return (path[i] = { p: p, a: q[0], b: q[1], d: d });
  };
  /* im blizej horyzontu, tym mniej widac; za horyzontem grunt jest juz zasloniety */
  function dim(d) { return 1 - L.smooth(0.5, 0.97, d / O.hor); }
  function gp(x, z) { L.toCam(x, O.gy(x, z), z); return pt.z; }
  function links(node, P, al) {
    var m = L.ctx, c = node.lights.length, n, i, j, k, l, p, e, on, s, d, step = L.qLevel === 0 ? 2 : 1, len = step === 1 ? 4 : 99, rich = L.q.city, any; L.add(); m.strokeStyle = P.st; if (step === 1) m.lineCap = 'round'; /* na najslabszych cala droga jedna kreska */
    for (i = 0; i < 3; i++) {
      if (LINK[i][1] >= c) continue; l = N.path(i); p = l.p; e = p.length / 2 - (rich ? 2 : 1); /* ostatni punkt */ on = Math.min(node.lights[l.a], node.lights[l.b]) / 100; on = (on > 0 ? 0.35 + 0.65 * on : 0.16) * al;
      for (j = rich ? 1 : 0; j < e; j += len) { /* droga idzie odcinkami: kazdy ma grubosc ze swojej odleglosci */
        any = false; d = 1e9; m.beginPath(); for (k = j; k <= j + len && k < e + step; k += step) { n = Math.min(k, e); if (gp(p[n * 2], p[n * 2 + 1]) < 40) { any = false; continue; } s = L.len(pt.x, pt.y, pt.z); if (s < d) d = s; if (any) m.lineTo(pt.sx, pt.sy); else m.moveTo(pt.sx, pt.sy); any = true; }
        if (d > 1e8) continue; s = V.f / d; d = on * dim(d); if (d < 0.02) continue; if (step === 1) { m.globalAlpha = 0.2 * d; m.lineWidth = L.clamp(11 * s, 1.5, 12 * V.u); m.stroke(); } m.globalAlpha = 0.68 * d; m.lineWidth = L.clamp(2.1 * s, 0.7, 2.6 * V.u); m.stroke();
      }
    }
    m.lineCap = 'butt'; L.norm();
  }
  function cars(node, P, al, t) { /* auta: biale w jedna strone, w barwie akcentu w druga */
    var m = L.ctx, n = node.lights.length, i, j, k, l, p, e, c, q, x, z, a, b, y, s; L.add(); m.globalAlpha = 0.95 * al; m.lineWidth = L.clamp(1.9 * V.f / 1500, 0.8, 2.4 * V.u);
    for (k = 0; k < 2; k++) { m.strokeStyle = k ? P.acc : P.alt; m.beginPath(); for (i = 0; i < 3; i++) { if (LINK[i][1] >= n) continue; l = N.path(i); if (node.lights[l.a] <= 0 || node.lights[l.b] <= 0) continue; p = l.p; e = p.length / 2 - 3; c = Math.round(l.d / (L.q.city > 1 ? 78 : 130));
      for (j = 0; j < c; j++) { q = ((j + 0.37 * (j * 7 % 5) / 5) / c + t * (k ? 24 : -29) / l.d + 99) % 1 * e; x = Math.floor(q); q -= x; x = (x + 1) * 2; a = p[x + 2] - p[x]; b = p[x + 3] - p[x + 1]; z = p[x + 1] + b * q; x = p[x] + a * q; if (gp(x, z) < 40 || pt.z > 3400) continue; y = pt.sx; s = pt.sy; if (y < -20 || y > V.W + 20 || s < -20 || s > V.H + 20) continue; if (gp(x + a * 0.08, z + b * 0.08) < 40) continue; m.moveTo(y, s); m.lineTo(pt.sx, pt.sy); } } m.stroke(); }
    L.norm();
  }

  /* ---------- osady ---------- */
  function free(D, x, z, c, far) { var i, q, r = L.len(x, z, 0); if (r > 5900) return false; for (i = 0; i < O.CITY.length; i++) { q = O.CITY[i]; if (L.len(x - q[0], z - q[1], 0) < (i < D.cnt ? 720 : 420)) return false; } for (i = 0; i < D.t.length; i++) { q = D.t[i]; if (L.len(x - q.x, z - q.z, 0) < far * c) return false; } return L.planetKit.land(D.type, x, z); }
  function town(D, r, x, z, size, root) { var i, b = 0, bd = 1e9, d, q = { x: x, z: z, r: size, v: Math.floor(r() * 4), a: r() * TAU, root: root, g: 0, w: [] }; for (i = 0; i < D.cnt; i++) { d = L.len(x - O.CITY[i][0], z - O.CITY[i][1], 0); if (d < bd) { bd = d; b = i; } } q.g = b; d = 6 + Math.floor(size / 9); for (i = 0; i < d; i++) { var a = r() * TAU, e = Math.pow(r(), 0.8) * size * 0.5; q.w.push(x + cos(a) * e, z + sin(a) * e, Math.pow(1 - e / size, 2) * size * (0.1 + r() * 0.3) + 3, 2 + r() * 2.6, Math.floor(r() * 4)); } D.t.push(q); return q; }
  function road(D, r, x0, z0, x1, z1, g) { var d = L.len(x1 - x0, z1 - z0, 0), n = L.clamp(Math.round(d / 120), 2, 9), i, u, p = [], A = (r() - 0.5) * 0.24 * d, B = (r() - 0.5) * 0.1 * d, nx = -(z1 - z0) / d, nz = (x1 - x0) / d, w; for (i = 0; i <= n; i++) { u = i / n; w = sin(PI * u) * A + sin(TAU * u) * B; p.push(x0 + (x1 - x0) * u + nx * w, z0 + (z1 - z0) * u + nz * w); } D.r.push({ p: p, g: g }); }
  function dry(D, a, b) { var i, n = 0; for (i = 1; i < 6; i++) if (L.planetKit.land(D.type, a.x + (b.x - a.x) * i / 6, a.z + (b.z - a.z) * i / 6)) n++; return n > 2; }
  /* kroki: 0 przy drogach, 1-3 rozsiane, 4 polaczenia, 5-9 obraz, 10 bufor na karcie albo pomniejszone obrazy. Ta sama planeta ma zawsze te same osady */
  function plan(D, S) {
    var r = D.rng, i, j, k, q, p, x, z, a, m, b, d, T = D.t;
    if (D.s === 0) {
      for (k = 0; k < D.cnt; k++) { m = N.mask(k, D.cnt); q = S.g[k].o.exit; for (i = 0; i < q.length; i++) { if (m >> i & 1) continue; p = q[i]; x = O.CITY[k][0] + p[p.length - 2]; z = O.CITY[k][1] + p[p.length - 1]; if (L.planetKit.land(D.type, x, z)) { d = true; for (j = 0; j < T.length; j++) if (L.len(T[j].x - x, T[j].z - z, 0) < 260) d = false; for (j = 0; j < D.cnt; j++) if (L.len(O.CITY[j][0] - x, O.CITY[j][1] - z, 0) < 430) d = false; if (d) town(D, r, x, z, 100 + r() * 50, true); } } }
      for (i = 0; i < 3; i++) { if (LINK[i][1] >= D.cnt) continue; p = N.path(i).p; m = p.length / 2; for (j = Math.round(m * 0.3); j < m - 4; j += 6) { a = r() < 0.5 ? 1 : -1; x = p[j * 2 + 2] - p[j * 2]; z = p[j * 2 + 3] - p[j * 2 + 1]; d = L.len(x, z, 0); b = 110 + r() * 90; x = p[j * 2] - z / d * b * a; z = p[j * 2 + 1] + (p[j * 2 + 2] - p[j * 2]) / d * b * a; if (!free(D, x, z, 1, 330)) continue; q = town(D, r, x, z, 66 + r() * 40, true); road(D, r, p[j * 2], p[j * 2 + 1], q.x, q.z, q.g); } }
    } else if (D.s < 4) for (i = 0; i < 70 && T.length < N.MAX; i++) { a = r() * TAU; d = 500 + 4900 * Math.pow(r(), 0.72); x = cos(a) * d; z = sin(a) * d; if (free(D, x, z, 1, 350 + d * 0.06)) town(D, r, x, z, r() < 0.24 ? 125 + r() * 45 : 66 + r() * 44, false); }
    else if (D.s === 4) { /* drzewo najkrotszych polaczen od osad, ktore juz maja droge */
      /* kazda wolna osada pamieta najblizsza polaczona (o, od), wiec praca rosnie z kwadratem liczby osad, a nie z szescianem */
      var left = [], add = function (g) { for (var n = 0; n < left.length; n++) { var e = left[n], h = L.len(e.x - g.x, e.z - g.z, 0); if (h < e.od) { e.od = h; e.o = g; } } };
      for (i = 0; i < T.length; i++) if (!T[i].root) { T[i].od = 1e9; left.push(T[i]); } for (i = 0; i < T.length; i++) if (T[i].root) add(T[i]);
      while (left.length && left[0].od < 1e9) { b = 0; for (i = 1; i < left.length; i++) if (left[i].od < left[b].od) b = i; q = left.splice(b, 1)[0]; if (q.od < 1700 && dry(D, q.o, q)) road(D, r, q.o.x, q.o.z, q.x, q.z, q.g); add(q); }
      for (i = 0; i < T.length; i++) for (j = i + 1; j < T.length; j++) { d = L.len(T[i].x - T[j].x, T[i].z - T[j].z, 0); if (d < 760 && r() < 0.28 && dry(D, T[i], T[j])) road(D, r, T[i].x, T[i].z, T[j].x, T[j].z, T[i].g); }
    }
  }
  /* Osada to miniatura prawdziwego miasta tej planety: ten sam plan ulic, te same swiatla. Kopia schodzi z gotowego gruntu miasta, zanim plotno pojdzie na karte, i zostaje, bo trzecie miasto moze dojsc pozniej */
  N.take = function (S, k, cv) { var a, c; if (S.q < 2 || !N.towns) return; if (!S.mini) { S.mini = []; S.mini[3] = L.mk(256, 192); S.mini[3].getContext('2d').drawImage(S.at[0], 0, 0, 512, 192, 0, 0, 256, 192); } /* 3: osiem scian */ a = S.mini[k]; if (!a) a = S.mini[k] = L.mk(256, 256); c = a.getContext('2d'); c.clearRect(0, 0, 256, 256); c.drawImage(cv, 0, 0, 256, 256); };
  /* obraz 1024 x 512: cztery osady po 256, obok cztery sciany wiezowcow (640..) z arkusza elewacji miasta */
  var CUT = [[0, 1, 0], [1, 0.8, 0.5], [2, 1, 0.2], [0, 0.62, 2.1]], WALL = [0, 2, 5, 7]; /* miasto, jaki kawalek, obrot */
  function atlas(D, S, v) {
    if (!v) D.cv = L.mk(1024, 512); var P = S.P, cv = D.cv, c = cv.getContext('2d'), r = L.rng(5171 + v), i, a, d, g, q, o, e = P.deck.join(','), m;
    if (v < 4) {
      q = CUT[v]; m = S.mini && S.mini[q[0] % D.cnt]; o = L.mk(256, 256); c = o.getContext('2d'); c.translate(128, 128);
      g = c.createRadialGradient(0, 0, 0, 0, 0, 122); g.addColorStop(0, 'rgba(' + e + ',0.85)'); g.addColorStop(0.55, 'rgba(' + e + ',0.5)'); g.addColorStop(1, 'rgba(' + e + ',0)'); c.fillStyle = g; c.fillRect(-128, -128, 256, 256);
      if (m) { c.save(); c.rotate(q[2]); d = 128 / q[1]; c.drawImage(m, -d, -d, 2 * d, 2 * d); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.75; c.drawImage(m, -d, -d, 2 * d, 2 * d); c.restore(); }
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.5; c.drawImage(L.glowSprite(P.st, true), -110, -110, 220, 220); c.globalAlpha = 0.7; c.drawImage(L.glowSprite(P.win, true), -46, -46, 92, 92);
      for (i = 0; i < 150; i++) { a = r() * TAU; d = Math.pow(r(), 0.65) * 112; e = r(); g = 1 + r() * 1.5; c.globalAlpha = (0.35 + r() * 0.6) * (1 - d / 130); c.fillStyle = e < 0.72 ? P.win : e < 0.9 ? P.alt : P.acc; c.fillRect(cos(a) * d, sin(a) * d, g, g); } /* pojedyncze swiatla rozsypane na obrzezach */
      c.globalCompositeOperation = 'destination-in'; c.globalAlpha = 1; g = c.createRadialGradient(0, 0, 50, 0, 0, 126); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.6, 'rgba(0,0,0,0.8)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(-128, -128, 256, 256);
      c = cv.getContext('2d'); c.globalAlpha = 1; c.drawImage(o, v % 2 * 256, (v >> 1) * 256); o.width = o.height = 1; return;
    }
    for (i = 0; i < 4; i++) { if (S.mini) for (d = 0; d < 2; d++) { c.globalCompositeOperation = d ? 'lighter' : 'source-over'; c.globalAlpha = d ? 0.45 : 1; c.drawImage(S.mini[3], WALL[i] * 32, 0, 32, 192, 640 + i * 96, 8, 40, 240); } c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.fillStyle = i % 2 ? P.alt : P.acc; c.fillRect(640 + i * 96, 8, 40, 6); }
  }
  function half(a) { var b = L.mk(a.width >> 1, a.height >> 1); b.getContext('2d').drawImage(a, 0, 0, b.width, b.height); return b; }
  /* jeden krok pracy; zwraca true, gdy gotowe. S = stan miast z city.js: osady powstaja i znikaja razem z nimi */
  N.warm = function (S, cnt, card) {
    var D = S.net; if (S.q < 2 || !N.towns) return true; if (!D || D.cnt !== cnt) { N.drop(S); D = S.net = { type: S.type, cnt: cnt, s: 0, t: [], r: [], rng: L.rng(40487 + cnt * 7 + S.type.charCodeAt(0) * 131 + S.type.length), cv: null, gl: null }; }
    if (D.s >= N.STEPS) return true; if (D.s < 5) plan(D, S); else if (D.s < 10) atlas(D, S, D.s - 5); else if (card) { card.netUp(D, O); D.cv.width = D.cv.height = 1; } else { D.m = [D.cv, half(D.cv)]; D.m.push(half(D.m[1])); D.m.push(half(D.m[2])); } /* pomniejszone: daleka osada nie migocze */ D.s++; return D.s >= N.STEPS;
  };
  N.drop = function (S) { var D = S.net; S.net = null; if (!D) return; if (L.engine && L.engine.G) L.engine.G.netOff(D); if (D.cv) D.cv.width = D.cv.height = 1; (D.m || []).forEach(function (x) { x.width = x.height = 1; }); };
  function glowOf(node, g) { var h = node.lights[g]; return h > 0 ? 0.45 + 0.55 * h / 100 : 0.1; } /* osada swieci tyle, ile jej wielkie miasto */
  var FAR = [0, 900, 1600, 2400, 3200, 1e9], MID = [600, 1250, 2000, 2800, 3700];
  function towns(D, node, al) {
    var m = L.ctx, T = D.t, i, j, k, q, p, b, s, d, x, y, e, c0, s0, W = V.W, H = V.H, im, z; L.add(); m.strokeStyle = D.st; m.lineCap = 'round';
    for (b = 0; b < 5; b++) for (k = 0; k < D.cnt; k++) { /* drogi w pieciu przedzialach odleglosci, kazdy z wlasna gruboscia i jasnoscia */
      e = false; for (i = 0; i < D.r.length; i++) { q = D.r[i]; if (q.g !== k) continue; p = q.p; j = (p.length >> 2) * 2; gp(p[j], p[j + 1]); d = L.len(pt.x, pt.y, pt.z); if (d < FAR[b] || d >= FAR[b + 1] || pt.z < -500 || d > O.hor * 0.95) continue; if (pt.z > 400 && (Math.abs(pt.sx - V.cx) > W * 0.5 + 700 * V.f / pt.z)) continue; if (!e) { e = true; m.beginPath(); } s = false; for (j = 0; j < p.length; j += 2) { if (gp(p[j], p[j + 1]) < 40) { s = false; continue; } if (s) m.lineTo(pt.sx, pt.sy); else m.moveTo(pt.sx, pt.sy); s = true; } }
      if (!e) continue; d = MID[b]; s = V.f / d; d = al * glowOf(node, k) * dim(d); m.globalAlpha = 0.2 * d; m.lineWidth = Math.max(3, 10 * s); m.stroke(); m.globalAlpha = 0.66 * d; m.lineWidth = Math.max(0.9, 1.9 * s); m.stroke();
    }
    L.norm(); m.lineCap = 'butt'; m.save();
    for (i = 0; i < T.length; i++) {
      q = T[i]; gp(q.x, q.z); d = L.len(pt.x, pt.y, pt.z); if (pt.z < q.r + 30) continue; s = q.r * V.f / pt.z; x = pt.sx; y = pt.sy; if (x + s < 0 || x - s > W || y + s < 0 || y - s > H || s < 1) continue; e = al * dim(d); if (e < 0.02) continue; c0 = cos(q.a) * q.r; s0 = sin(q.a) * q.r; gp(q.x + c0, q.z + s0); var ax = pt.sx - x, ay = pt.sy - y; gp(q.x - s0, q.z + c0); var bx = pt.sx - x, by = pt.sy - y; b = glowOf(node, q.g);
      k = s > 110 ? 0 : s > 50 ? 1 : s > 22 ? 2 : 3; im = D.m[k]; z = 256 >> k; m.save(); m.transform(ax, ay, bx, by, x, y); m.globalAlpha = e * b; m.drawImage(im, q.v % 2 * z, (q.v >> 1) * z, z, z, -1, -1, 2, 2); m.restore(); if (d > 1900) continue; m.globalAlpha = e * (0.4 + 0.6 * b); k = d < 500 ? 0 : d < 1000 ? 1 : 2; im = D.m[k]; z = 1 << k;
      for (j = 0; j < q.w.length; j += 5) { if (gp(q.w[j], q.w[j + 1]) < 40) continue; x = pt.sx; y = pt.sy; s = V.f / pt.z * q.w[j + 3]; L.toCam(q.w[j], O.gy(q.w[j], q.w[j + 1]) + q.w[j + 2], q.w[j + 1]); m.save(); m.transform(s * 2, 0, x - pt.sx, y - pt.sy, pt.sx - s, pt.sy); m.drawImage(im, (640 + q.w[j + 4] * 96) / z, 8 / z, 40 / z, 240 / z, 0, 0, 1, 1); m.restore(); }
    }
    m.restore(); m.globalAlpha = 1;
  }
  /* wszystko pod wielkimi miastami; wolane z O.draw */
  N.draw = function (node, t) {
    var S = L.city.state(), P = L.city.pal(node.k), al = node.dim ? 0.2 : 1, D = S && L.q.city > 1 && S.type === node.k && N.towns ? S.net : null, i;
    if (D && D.s >= N.STEPS) { D.al = Math.min(1, (D.al || (S.fade >= 1 ? 1 : 0)) + 0.04); D.st = P.st; if (L.G) { if (D.gl) { for (i = 0; i < 3; i++) D.gl.k[i] = i < D.cnt ? glowOf(node, i) : 1; L.G.net(D, al * D.al, O.hor); } } else if (D.cv.width > 1) towns(D, node, al * D.al); }
    links(node, P, al); if (L.q.city) cars(node, P, al, t);
  };
})(window.L);

/* Wielkie wybuchy: klebiaste kule ognia, odlamki, rozpad bazy widziany z orbity i wrak, ktory po niej zostaje */
(function (L) {
  'use strict';
  var V = L.view, C = L.col, H = L.hud, cam = L.cam, TAU = L.TAU, B = L.blast = {};
  function lv(a) { return a[L.qLevel]; }
  function out(t, k) { return 1 - Math.exp(-k * t); }

  /* ---------- kleby ognia i dymu ---------- */
  /* od bialego zaru do dymu: kolor srodka i kolor brzegu */
  var TON = [[255, 250, 224, 255, 196, 96], [255, 206, 104, 255, 112, 34], [255, 122, 44, 158, 38, 16], [124, 38, 20, 54, 20, 18], [66, 58, 62, 26, 23, 30]], PF = null;
  function puffs() {
    var n = L.q.hi ? 96 : 48; if (PF && PF.n === n) return PF; PF = [[], []]; PF.n = n;
    var v, i, j, k, o, x, y, d, s, a = new Float32Array(n * n), q = new Float32Array(n * n), cv, c, im, D, T;
    for (v = 0; v < 2; v++) {
      for (j = 0; j < n; j++) for (i = 0; i < n; i++) { x = (i + 0.5) / n * 2 - 1; y = (j + 0.5) / n * 2 - 1; d = Math.sqrt(x * x + y * y); s = d < 1 ? L.fbm(x * 2.3 + 7 * v + 3, y * 2.3 + 9, 1.7 + v * 5, 3) : 0; o = j * n + i;
        a[o] = d < 1 ? L.smooth(0, 0.4, 1 - d + (s - 0.5) * 0.9) * L.smooth(1, 0.72, d) : 0; q[o] = L.clamp(0.5 + (s - 0.5) * 2.1 - (x + y) * 0.16 - d * 0.22, 0, 1); }
      for (k = 0; k < 5; k++) { T = TON[k]; cv = L.mk(n, n); c = cv.getContext('2d'); im = c.createImageData(n, n); D = im.data;
        for (o = 0; o < n * n; o++) { i = o * 4; s = q[o]; D[i] = T[3] + (T[0] - T[3]) * s; D[i + 1] = T[4] + (T[1] - T[4]) * s; D[i + 2] = T[5] + (T[2] - T[5]) * s; D[i + 3] = a[o] * 255; } c.putImageData(im, 0, 0); PF[v].push(cv); }
    }
    return PF;
  }
  /* tone 0..4: od zaru do dymu, ulamek miesza dwa sasiednie kolory */
  function puff(x, y, r, tone, a, rot, v) {
    if (r < 1 || a < 0.02 || x + r < 0 || y + r < 0 || x - r > V.W || y - r > V.H) return;
    var c = L.ctx, k, f, P = puffs()[v & 1]; tone = L.clamp(tone, 0, 4); if (!L.q.hi) tone = Math.round(tone); k = tone | 0; f = tone - k;
    c.save(); c.translate(x, y); c.rotate(rot); c.globalAlpha = a > 1 ? 1 : a; c.drawImage(P[k], -r, -r, r * 2, r * 2); if (f > 0.12) { c.globalAlpha *= f; c.drawImage(P[k + 1], -r, -r, r * 2, r * 2); } c.restore(); c.globalAlpha = 1;
  }
  B.puff = puff; B.puffs = puffs;
  B.warm = function () { puffs(); if (L.qLevel > 0) { L.wave(0); L.wave(1); } L.planetWarm('baza'); };
  /* slup ognia z grzybem; e: x, y, z, t (wiek), sc (wielkosc), s (ziarno), p (slup swiatla z reaktora) */
  B.fire = function (e) {
    var c = L.ctx, n = lv([7, 8, 10, 12]), m = Math.ceil(n * 0.42), fat = L.q.hi ? 1 : 1.35, t = e.t, sc = e.sc, h = sc * 150 * out(t, 1.7), w = sc * (8 + 42 * out(t, 2.2)), i, f, a, p, k, al, q, x0, y0;
    p = L.toCam(e.x, e.y, e.z); if (p.z < 14) return; k = V.f / p.z; al = L.clamp((p.z - 14) / 110, 0, 1) * L.clamp(1.15 - (t - 1.6) / 2.6, 0, 1);
    if (e.p && t < 0.75) { /* reaktor wypuszcza plazme pionowo w gore */
      q = 1 - t / 0.75; x0 = p.sx; y0 = p.sy; p = L.toCam(e.x, e.y + 1500, e.z); if (p.z > 5) { L.add(); c.save(); c.translate(x0, y0); c.rotate(Math.atan2(p.sy - y0, p.sx - x0)); f = L.len(p.sx - x0, p.sy - y0, 0); for (i = 0; i < 3; i++) { a = [95, 42, 15][i] * k * (0.3 + 0.7 * q); c.globalAlpha = Math.min(1, q * [0.9, 1.3, 1.6][i]); c.drawImage(L.glowSprite(['#ff6a2a', '#ffb04a', '#fff6dc'][i], i < 2), i < 2 ? 63 : 31, 0, 2, i < 2 ? 128 : 64, 0, -a, f, a * 2); } c.restore(); L.norm(); }
    }
    for (i = 0; i < n; i++) {
      if (i < m) { f = i / m; p = L.toCam(e.x + Math.sin(e.s + i * 2.1) * sc * 7, e.y + h * f, e.z); q = sc * (13 + 9 * f + 7 * t) * fat; }
      else { f = 1; a = e.s + (i - m) * 2.39996 + t * 0.5; q = w * (i % 2 ? 1 : 0.42); p = L.toCam(e.x + Math.cos(a) * q, e.y + h + (1 - q / w) * sc * 20 + Math.sin(a * 2 + e.s) * sc * 7, e.z + Math.sin(a) * q); q = sc * (20 + 19 * out(t, 1.5)); }
      if (p.z < 14) continue; puff(p.sx, p.sy, q * k, t * 2.5 + f * 0.5 - (i % 3) * 0.3, al * (t > 1.1 ? 0.72 : 0.94), e.s * 3 + i * 1.7 + t * (i & 1 ? 0.5 : -0.5), i);
    }
    if (t < 1.1) { L.add(); p = L.toCam(e.x, e.y + h * 0.6, e.z); if (p.z > 14) L.glow(p.sx, p.sy, sc * 150 * k, '#ff8a3c', (1 - t / 1.1) * 0.85 * al, true); L.norm(); }
  };
  /* odlamki: proste trojkaty z rozgrzanym brzegiem i smuga */
  B.chips = function (D) {
    var c = L.ctx, i, e, p, r, a, x, y, j; L.add(); c.strokeStyle = '#ff8a3c'; c.lineWidth = Math.max(1, 1.6 * V.u); c.globalAlpha = 0.75; c.beginPath();
    for (i = 0; i < D.length; i++) { e = D[i]; if (e.l < 0.35 || e.st) continue; p = L.toCam(e.x, e.y, e.z); if (p.z < 8) continue; x = p.sx; y = p.sy; p = L.toCam(e.x - e.vx * 0.09, e.y - e.vy * 0.09, e.z - e.vz * 0.09); if (p.z < 8) continue; c.moveTo(x, y); c.lineTo(p.sx, p.sy); } c.stroke(); L.norm();
    for (i = 0; i < D.length; i++) { e = D[i]; p = L.toCam(e.x, e.y, e.z); if (p.z < 8) continue; r = e.s / p.z * V.f; if (r < 0.7 || r > V.W * 0.3) continue; x = p.sx; y = p.sy;
      for (j = 0; j < 2; j++) { c.fillStyle = j ? '#3a3138' : '#ff7a34'; c.beginPath(); a = e.a; c.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r - j * r * 0.28); c.lineTo(x + Math.cos(a + 2.1) * r * 0.9, y + Math.sin(a + 2.1) * r * 0.9 - j * r * 0.28); c.lineTo(x + Math.cos(a + 3.6) * r * 0.7, y + Math.sin(a + 3.6) * r * 0.7 - j * r * 0.28); c.closePath(); c.fill(); } }
  };

  /* ---------- kawalki bazy ---------- */
  /* tarcza podzielona na nierowne pola; kazde to gruba plyta skorupy z rozzarzonym przelomem */
  var SH = null, CK = null;
  function clip(P, mx, my, nx, ny) {
    var o = [], i, a, b, da, db, k; for (i = 0; i < P.length; i++) { a = P[i]; b = P[(i + 1) % P.length]; da = (a[0] - mx) * nx + (a[1] - my) * ny; db = (b[0] - mx) * nx + (b[1] - my) * ny; if (da <= 0) o.push(a); if (da < 0 !== db < 0) { k = da / (da - db); o.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); } } return o;
  }
  function path(c, P, k, x, y) { var i; c.beginPath(); for (i = 0; i < P.length; i++) { if (i) c.lineTo(P[i][0] * k + x, P[i][1] * k + y); else c.moveTo(P[i][0] * k + x, P[i][1] * k + y); } c.closePath(); }
  function mix(a, b, t) { return 'rgb(' + Math.round(a[0] + (b[0] - a[0]) * t) + ',' + Math.round(a[1] + (b[1] - a[1]) * t) + ',' + Math.round(a[2] + (b[2] - a[2]) * t) + ')'; }
  function shards() {
    var hq = L.q.hp && L.planetReady('baza') ? L.planetHQ('baza', 0) : null, key = (hq ? 'h' : 'n') + L.qLevel; if (SH && SH.key === key) return SH;
    var S = hq ? 250 : L.q.hi ? 170 : 90, src = hq ? hq.c : L.planet('baza', true), r = L.rng(4711), N = lv([9, 11, 15, 18]), s = [], i, j, k, a, d, P, Q, o = [], x, y, x0, y0, x1, y1, cv, c, dx, dy, nj = L.q.hi ? 18 : 5, hc, pass;
    for (i = 0; i < N; i++) { a = i * 2.39996 + r() * 0.6; d = Math.sqrt((i + 0.4) / N) * 0.9; s.push([Math.cos(a) * d, Math.sin(a) * d]); }
    for (i = 0; i < N; i++) {
      P = []; for (j = 0; j < 36; j++) P.push([Math.cos(j / 36 * TAU), Math.sin(j / 36 * TAU)]);
      for (j = 0; j < N; j++) if (j !== i) P = clip(P, (s[i][0] + s[j][0]) / 2, (s[i][1] + s[j][1]) / 2, s[j][0] - s[i][0], s[j][1] - s[i][1]);
      if (P.length < 3) continue; Q = []; x = y = 0;
      for (j = 0; j < P.length; j++) { a = P[j]; d = P[(j + 1) % P.length]; Q.push(a); k = L.len(d[0] - a[0], d[1] - a[1], 0); if (k > 0.2) { var nk = Math.round(k / 0.09), h; for (h = 1; h < nk; h++) Q.push([a[0] + (d[0] - a[0]) * h / nk + (r() - 0.5) * 0.07, a[1] + (d[1] - a[1]) * h / nk + (r() - 0.5) * 0.07]); } }
      x0 = y0 = 9; x1 = y1 = -9; for (j = 0; j < Q.length; j++) { x += Q[j][0] / Q.length; y += Q[j][1] / Q.length; x0 = Math.min(x0, Q[j][0]); x1 = Math.max(x1, Q[j][0]); y0 = Math.min(y0, Q[j][1]); y1 = Math.max(y1, Q[j][1]); }
      dx = -x * 0.2 + 0.06; dy = -y * 0.2 + 0.09; x0 += Math.min(0, dx); x1 += Math.max(0, dx); y0 += Math.min(0, dy); y1 += Math.max(0, dy);
      var ax = 2 - x0 * S, ay = 2 - y0 * S; for (pass = 0; pass < 2; pass++) { /* 0: rozzarzony przelom, 1: ostygly */
      if (pass) hc = cv; cv = L.mk(Math.ceil((x1 - x0) * S) + 4, Math.ceil((y1 - y0) * S) + 4); c = cv.getContext('2d');
      for (j = nj; j > 0; j--) { k = j / nj; c.fillStyle = pass ? k > 0.75 ? mix([60, 34, 30], [190, 74, 30], (k - 0.75) / 0.25) : mix([40, 38, 46], [60, 34, 30], k / 0.75) : k > 0.6 ? mix([255, 112, 36], [255, 214, 128], (k - 0.6) / 0.4) : mix([38, 30, 34], [255, 112, 36], k / 0.6); path(c, Q, S, ax + dx * S * k, ay + dy * S * k); c.fill(); }
      c.save(); path(c, Q, S, ax, ay); c.clip(); c.drawImage(src, ax - S, ay - S, S * 2, S * 2); c.fillStyle = 'rgba(255,150,80,0.07)'; c.fillRect(0, 0, cv.width, cv.height); c.restore(); c.strokeStyle = pass ? 'rgba(190,200,220,0.28)' : 'rgba(255,196,140,0.4)'; c.lineWidth = 1; path(c, Q, S, ax, ay); c.stroke(); }
      d = Math.max(0.15, L.len(x, y, 0)); k = 0.55 + r() * 0.75; o.push({ cv: cv, hc: hc, k: S, ox: ax + x * S, oy: ay + y * S, x: x, y: y, vx: x / d * k + (r() - 0.5) * 0.3, vy: y / d * k + (r() - 0.5) * 0.3, vz: (r() - 0.58) * 1.7, w: (r() - 0.5) * 1.3, tw: 0.5 + r() * 1.1, ph: r() * 0.4 });
    }
    N = lv([12, 18, 34, 48]); o.small = []; for (i = 0; i < N; i++) { a = r() * TAU; d = 0.5 + r() * 1.3; o.small.push({ vx: Math.cos(a) * d, vy: Math.sin(a) * d * 0.9, vz: (r() - 0.55) * 2.4, w: (r() - 0.5) * 7, s: 0.015 + r() * r() * 0.07, ph: r() * 6, c: i % 3 }); }
    o.key = key; SH = o; return o;
  }
  /* rysuje kawalki w chwili tau; cx, cy, r to srodek i promien bazy na ekranie */
  var DP = 4.4, LST = [];
  function flight(tau) { return 1.25 * out(tau, 1.5) + 0.16 * tau; }
  function pieces(o, cx, cy, r, tau, front, heat) {
    var c = L.ctx, i, e, g = flight(tau), z, s, x, y, q, a; LST.length = 0;
    for (i = 0; i < o.length; i++) { e = o[i]; z = e.vz * g; if (z > 0 === front) continue; e.zz = z; LST.push(e); } LST.sort(function (a, b) { return b.zz - a.zz; });
    for (i = 0; i < LST.length; i++) {
      e = LST[i]; if (e.zz < -DP + 0.5) continue; s = DP / (DP + e.zz); x = cx + (e.x + e.vx * g) * r * s; y = cy + (e.y + e.vy * g) * r * s; q = r * s / e.k; a = L.clamp((6 - s) / 3, 0, 1); if (a <= 0) continue;
      if (heat > 0.05) { L.add(); L.glow(x - e.vx * r * s * 0.12, y - e.vy * r * s * 0.12, r * s * 0.55, '#ff7a2c', heat * 0.7 * a, true); L.norm(); }
      c.save(); c.globalAlpha = a; c.translate(x, y); c.rotate(e.w * tau); z = Math.cos(e.ph * Math.min(1, tau) + e.tw * tau); c.scale(z < 0 ? Math.min(-0.3, z) : Math.max(0.3, z), 1); c.drawImage(heat > 0.75 ? e.hc : e.cv, -e.ox * q, -e.oy * q, e.cv.width * q, e.cv.height * q); if (heat > 0.06 && heat <= 0.75) { c.globalAlpha = a * heat / 0.75; c.drawImage(e.hc, -e.ox * q, -e.oy * q, e.cv.width * q, e.cv.height * q); } c.restore();
    }
    c.globalAlpha = 1;
    for (i = 0; i < o.small.length; i++) { e = o.small[i]; z = e.vz * g; if (z > 0 === front || z < -DP + 0.4) continue; s = DP / (DP + z); x = cx + e.vx * g * r * s; y = cy + e.vy * g * r * s; q = e.s * r * s; if (q < 0.5 || q > r * 0.4) continue; a = e.ph + e.w * tau * 0.5;
      c.fillStyle = heat > 0.25 && e.c ? '#ff9a4a' : '#6a3324'; c.beginPath(); c.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q); c.lineTo(x + Math.cos(a + 1.9) * q * 0.9, y + Math.sin(a + 1.9) * q * 0.9); c.lineTo(x + Math.cos(a + 3.7) * q, y + Math.sin(a + 3.7) * q); c.closePath(); c.fill();
      if (q > 1.6) { c.fillStyle = '#3b3f4a'; c.beginPath(); c.moveTo(x + Math.cos(a) * q * 0.9 - q * 0.2, y + Math.sin(a) * q * 0.9 - q * 0.25); c.lineTo(x + Math.cos(a + 1.9) * q * 0.8 - q * 0.2, y + Math.sin(a + 1.9) * q * 0.8 - q * 0.25); c.lineTo(x + Math.cos(a + 3.7) * q * 0.9 - q * 0.2, y + Math.sin(a + 3.7) * q * 0.9 - q * 0.25); c.closePath(); c.fill(); } }
  }
  /* to, co zostalo: uzywane w widoku z kabiny i na mapie */
  B.wreck = function (cx, cy, r, t) {
    var i, n = lv([2, 3, 5, 7]), a, o = shards(); if (cx + r * 2.6 < 0 || cx - r * 2.6 > V.W || cy + r * 2.6 < 0 || cy - r * 2.6 > V.H) return; L.add(); L.glow(cx, cy, r * 1.7, '#ff6a2a', 0.34 + 0.06 * Math.sin(t * 1.3), true); L.norm();
    for (i = 0; i < n; i++) { a = i * 2.4; puff(cx + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.42, r * (0.7 + 0.1 * (i % 3)), 3.5, 0.3, a + t * 0.02 * (i & 1 ? 1 : -1), i); }
    pieces(o, cx, cy, r * 0.8, 1.9 + t * 0.012, false, 0); L.add(); L.glow(cx, cy, r * 0.5, '#ffb04a', 0.5 + 0.12 * Math.sin(t * 2.1), true); L.norm(); pieces(o, cx, cy, r * 0.8, 1.9 + t * 0.012, true, 0);
  };
  var IC = null;
  B.icon = function () {
    if (IC) return IC; var n = 96, c, i, e, o = shards(), q; IC = L.mk(n, n); c = IC.getContext('2d'); c.drawImage(L.glowSprite('#ff6a2a', true), 14, 14, 68, 68);
    for (i = 0; i < o.length; i += o.length > 12 ? 2 : 1) { e = o[i]; q = 19 / e.k; c.save(); c.translate(48 + (e.x * 1.25 + e.vx * 0.5) * 21, 48 + (e.y * 1.25 + e.vy * 0.5) * 21); c.rotate(e.w * 1.4); c.drawImage(e.cv, -e.ox * q, -e.oy * q, e.cv.width * q, e.cv.height * q); c.restore(); }
    return IC;
  };

  /* ---------- final widziany z orbity ---------- */
  var T = 0, T0 = 2.7, END = 6.7, zen = false, last = false, pts = 0, EV = [], SP = [], ZB = {};
  function net() { /* pekniecia biegna od miejsca nalotu po calej tarczy */
    if (CK) return CK; var r = L.rng(907), s = []; CK = s;
    function map(x, y) { var d = L.len(x, y, 0) || 1e-4, k = Math.sin(Math.min(1, d) * Math.PI / 2) / d; return [x * k, y * k]; }
    function grow(x, y, a, t, dep) { var i, nx, ny, p, q; for (i = 0; i < 16; i++) { a += (r() - 0.5) * 0.55; q = a + (i & 1 ? 1 : -1) * (0.25 + r() * 0.4); nx = x + Math.cos(q) * 0.066; ny = y + Math.sin(q) * 0.066; if (nx * nx + ny * ny > 0.95) return; p = map(x, y); q = map(nx, ny); t += 0.052; s.push([p[0], p[1], q[0], q[1], t, dep]); x = nx; y = ny; if (dep < 2 && r() < 0.2) grow(x, y, a + (r() < 0.5 ? -1 : 1) * (0.6 + r() * 0.7), t, dep + 1); } }
    for (var i = 0; i < 6; i++) grow(-0.12, 0.1, i / 6 * TAU + r() * 0.5, 0, 0); grow(0.45, -0.4, 1, 0.35, 1); grow(-0.5, -0.45, 4, 0.4, 1); return s;
  }
  function cracks(cx, cy, r, k, hot) {
    var c = L.ctx, s = net(), i, j, e; L.add(); c.lineCap = 'round';
    for (j = 0; j < 3; j++) { if (!L.q.hi && j === 0) continue; c.beginPath(); for (i = 0; i < s.length; i++) { e = s[i]; if (e[4] > k || e[5] > 1 && !L.q.hi) continue; c.moveTo(cx + e[0] * r, cy + e[1] * r); c.lineTo(cx + e[2] * r, cy + e[3] * r); }
      c.strokeStyle = ['#ff4a18', '#ff8a34', hot > 0.5 ? '#ffffff' : '#ffe8b8'][j]; c.globalAlpha = [0.22, 0.6, 1][j]; c.lineWidth = Math.max(0.7, r * [0.07, 0.02, 0.0065][j] * (1 + hot * 1.4)); c.stroke(); }
    c.lineCap = 'butt'; L.norm();
  }
  function at(t, f) { EV.push({ t: t, f: f }); }
  function snd(n, v, q) { return function () { L.audio.play(n, v, q); }; }
  B.start = function (node) {
    var i, r = L.rng(1 + (L.now() | 0)), a, d; T = 0; zen = node.stage === 2; pts = zen ? 0 : 1500; last = !zen; for (i = 0; i < L.S.nodes.length; i++) if (L.S.nodes[i].t === 'base' && L.S.nodes[i].stage < 3) last = false; END = zen ? 8.2 : 6.7; EV = []; SP = []; shards(); net(); L.basisFrom(ZB, 0.16, -0.05, -1, 0.12);
    for (i = 0; i < lv([8, 12, 20, 28]); i++) { a = r() * TAU; d = Math.sqrt(r()) * 0.85; SP.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, t: 0.35 + Math.pow(i / lv([8, 12, 20, 28]), 0.7) * 2.1, s: 0.05 + r() * 0.09, a: a }); }
    at(0.1, snd('rumble', 0.7)); at(0.9, snd('boom', 0.45, 0.7)); at(1.3, snd('rumble', 0.9, 1.1)); at(1.5, snd('boom', 0.5, 0.8)); at(1.15, snd('jump', 0.6, 1.02)); at(2.0, snd('boom', 0.6, 0.6)); at(T0, snd('blast', 1)); at(T0 + 0.05, snd('big', 0.9, 0.7)); at(T0 + 0.95, snd('arrive', 0.55, 0.6)); if (zen) at(T0 + 2.5, snd('alarm', 1, 0.5)); else at(T0 + 1.2, snd('ok', 0.8));
  };
  B.update = function (dt) { var i; T += dt; for (i = EV.length - 1; i >= 0; i--) if (EV[i].t <= T) { EV[i].f(); EV.splice(i, 1); } return T >= END; };
  /* Fale po wybuchu bazy: [opoznienie, zasieg, grubosc, obrot, splaszczenie, barwa, czas gasniecia]. Trzecia to drugi, blekitny wybuch rdzenia, w poprzek pierwszej. */
  var FALE = [[0, 1, 1, -0.2, 0.22, 0, 2.6], [0.28, 0.66, 0.55, -0.2, 0.22, 0, 2.1], [0.95, 1.25, 0.8, 0.42, 0.3, 1, 2.2]];
  function ring(cx, cy, t0, sp, e, front) { /* tyl fali za baza, przod przed nia */
    var c = L.ctx, tau = t0 - e[0], q = L.clamp(1 - tau / e[6], 0, 1), a = q * Math.sqrt(q), j, R = sp * (0.25 + tau * 1.5 + tau * tau * 0.8) * e[1], w = e[2], im, n; if (tau <= 0 || a <= 0.01 || R > V.W * 4) return;
    L.add(); if (L.qLevel > 0) { im = L.wave(e[5]); n = im.width; c.save(); c.translate(cx, cy); c.rotate(e[3]); c.scale(1, e[4]); c.globalAlpha = a * (L.q.hi ? 1 : 0.8); c.drawImage(im, 0, front ? n / 2 : 0, n, n / 2, -R / 0.925, front ? 0 : -R / 0.925, R * 2 / 0.925, R / 0.925); c.restore(); }
    for (j = L.qLevel > 0 ? 1 : 0; j < 3; j++) { c.save(); c.translate(cx, cy); c.rotate(e[3]); c.scale(1, e[4]); c.beginPath(); c.arc(0, 0, R, front ? 0 : Math.PI, front ? Math.PI : TAU); c.restore(); c.globalAlpha = a * [0.16, 0.4, 1][j]; c.strokeStyle = (e[5] ? ['#2f7cff', '#7cc4ff', '#f2fbff'] : ['#ff7a2c', '#ffc07a', '#fff8ea'])[j]; c.lineWidth = Math.max(1, sp * [0.3, 0.09, 0.02][j] * w * (0.25 + 0.75 * a)); c.stroke(); } L.norm();
  }
  /* kula uderzeniowa: kula swiatla rozchodzi sie we wszystkie strony i gasnie; przed wybuchem ta sama fala zapada sie do srodka */
  function shell(x, y, r, k, a) { var c = L.ctx; if (a < 0.02 || L.qLevel < 1 || r > V.W * 3) return; L.add(); c.globalAlpha = a > 1 ? 1 : a; c.drawImage(L.wave(k), x - r, y - r, r * 2, r * 2); L.norm(); }
  B.draw = function () {
    var c = L.ctx, W = V.W, h = V.H, u = V.u, i, e, p, tau = T - T0, cx, cy, r, k, a, q, n, sh = tau > 0 ? 1.5 * Math.exp(-tau * 1.5) + 0.25 * Math.exp(-Math.abs(tau - 1) * 5) : 0.12 + 0.5 * L.smooth(0.5, T0, T);
    L.basisFrom(cam, Math.sin(T * 0.05) * 0.1, 0, 1, 0); cam.x = cam.y = cam.z = 0; L.drawSky(0); p = L.dirCam(0.05, 0.075, 1); cx = p.sx + L.rand(-1, 1) * sh * 7 * u; cy = p.sy + L.rand(-1, 1) * sh * 7 * u;
    r = Math.min(W * (V.portrait ? 0.36 : 0.3), h * 0.29) * (0.86 + 0.62 * Math.exp(-T * 1.1));
    if (tau < 0) {
      k = L.smooth(0.2, 2.5, T); q = L.smooth(T0 - 0.45, T0, T); r *= 1 - 0.05 * q; L.add(); L.glow(cx, cy, r * (1.45 + k * 0.5), '#ff5a22', 0.2 + k * 0.6, true); L.norm();
      L.drawPlanet('baza', cx, cy, r, 0, null, false, T, true); cracks(cx, cy, r, 0.05 + k * 1.15, q);
      for (i = 0; i < SP.length; i++) { e = SP[i]; a = (T - e.t) / 0.95; if (a < 0 || a > 1) continue; n = r * e.s * (0.5 + 1.5 * out(a, 3)); puff(cx + e.x * r * (1 + a * 0.06), cy + e.y * r * (1 + a * 0.06), n, a * 4, 1 - a * a, e.a + a, i); if (a < 0.4) { L.add(); L.glow(cx + e.x * r, cy + e.y * r, n * 2.6, '#ffb04a', (1 - a / 0.4) * 0.9, true); L.norm(); } }
      if (q > 0) { /* zar przebija skorupe */ L.add(); for (i = 0; i < 9; i++) { c.save(); c.translate(cx, cy); c.rotate(i * 0.72 + T * 0.22 + Math.sin(i * 7) * 0.3); c.globalAlpha = q * (0.45 + 0.35 * Math.sin(i * 3.1)); n = r * (1 + 3.6 * q); a = r * (0.1 + 0.07 * Math.sin(i * 5)); c.drawImage(L.glowSprite('#ffd9a0', true), 64, 0, 64, 128, 0, -a, n, a * 2); c.restore(); } L.glow(cx, cy, r * 1.25, '#ffe9c8', q * 0.95, true); L.norm(); shell(cx, cy, r * (3.4 - 2.5 * q), 1, 0.85 * q); }
    } else {
      k = Math.exp(-tau * 0.85); L.add(); L.glow(cx, cy, r * (2 + 3.2 * out(tau, 1.6)), '#ff6a2a', k, true); L.glow(cx, cy, r * (1.6 + 1.5 * out(tau, 2)), '#ffc46b', Math.exp(-tau * 1.5), true); L.norm();
      for (i = 0; i < 3; i++) ring(cx, cy, tau, r, FALE[i], false); shell(cx, cy, r * (0.9 + 3.6 * out(tau, 1.05)), 0, 0.75 * Math.exp(-tau * 1.15)); pieces(SH, cx, cy, r, tau, false, k); /* SH z B.start: zmiana jakosci w trakcie nie podmienia kawalkow */
      n = lv([7, 9, 16, 22]); for (i = 0; i < n; i++) { a = i * 2.39996; q = Math.sqrt((i + 0.5) / n); e = 0.12 + 1.15 * out(tau, 1.35) * q; puff(cx + Math.cos(a) * r * e, cy + Math.sin(a) * r * e * 0.9, r * (0.34 + 0.5 * out(tau, 1.2)), tau * 1.55 + q * 1.1 - (i % 4) * 0.25, L.clamp(1 - (tau - 1.1) / 2.9, 0.12, 0.95), a + tau * (i & 1 ? 0.35 : -0.35), i); }
      L.add(); L.glow(cx, cy, r * (1.1 - 0.5 * out(tau, 0.8)), '#fff0c8', L.clamp(1.3 - tau * 0.55, 0.35, 1), true); L.norm();
      if (zen && tau > 2.2) { e = L.smooth(2.2, 5.3, tau); q = L.dirCam(0.05, 0.075, 1); L.add(); L.glow(cx, cy, r * 1.1, '#ff3a4a', L.clamp((tau - 2.2) * 2, 0, 0.7), true); L.norm(); L.drawModel(L.models.zenit, 75 - 20 * e, 112 - 62 * e, L.lerp(1500, 520, e), ZB, 74, 0, L.clamp(1 - (tau - 2.2), 0, 1) * 0.6, L.clamp((tau - 2.2) * 2.5, 0, 1), L.lightCam({ x: 0.2, y: 0.5, z: 0.4 })); }
      pieces(SH, cx, cy, r, tau, true, k); for (i = 0; i < 3; i++) ring(cx, cy, tau, r, FALE[i], true); shell(cx, cy, r * 5.2 * out(tau - 0.95, 1.3), 1, tau > 0.95 ? 0.5 * Math.exp(-(tau - 0.95) * 1.5) : 0);
      if (tau < 1.3 && L.q.hi) { /* poziomy blysk jak w obiektywie */ a = Math.exp(-tau * 2.6); L.add(); c.globalAlpha = a; c.drawImage(L.glowSprite('#ffd9a0', true), cx - W * (0.5 + 0.5 * a), cy - r * 0.2 * a, W * (1 + a), r * 0.4 * a); L.norm(); } sparks(cx, cy, r, tau);
      a = Math.exp(-tau * 3.4); if (a > 0.02) { c.globalAlpha = a; c.fillStyle = '#fff6e6'; c.fillRect(0, 0, W, h); c.globalAlpha = 1; }
    }
    if (T < 0.6) { c.globalAlpha = 1 - T / 0.6; c.fillStyle = '#fff1dc'; c.fillRect(0, 0, W, h); c.globalAlpha = 1; }
    H.vignette(); H.cockpit(Math.sin(T * 31) * sh * 0.05);
    if (tau > 0.9) { a = L.smooth(0.9, 1.4, tau); q = L.t('boomT'); n = Math.min(30, (W - V.sl - V.sr) * 0.8 / u / (q.length * 0.86)); k = V.st + (V.portrait ? h * 0.17 : Math.max(58 * u, h * 0.17)); L.spaced(q, W / 2, k, n * (1.25 - 0.25 * a), '#ffe9c8', 3, 800, a); if (pts) L.text('+' + Math.round(pts * L.smooth(1.1, 1.9, tau)), W / 2, k + (n * 0.5 + 15) * u, 18, C.acc, 'center', 800, a); if (last && tau > 1.6) L.text(L.t('lastBase'), W / 2, k + (n * 0.5 + 38) * u, 15, '#8dffc8', 'center', 800, L.smooth(1.6, 2.2, tau)); if (zen && tau > 2.6) L.text(L.t('e_queen'), W / 2, k + (n * 0.5 + 17) * u, 14, C.red, 'center', 700, L.clamp((tau - 2.6) * 2, 0, 1) * (0.75 + 0.25 * Math.sin(T * 9))); }
    a = L.clamp((T - END + 0.35) / 0.35, 0, 1); if (a > 0) { c.globalAlpha = a; c.fillStyle = '#04070d'; c.fillRect(0, 0, W, h); c.globalAlpha = 1; }
  };
  function sparks(cx, cy, r, tau) { /* iskry liczone wprost ze wzoru, wiec nic nie zajmuja w pamieci */
    var c = L.ctx, n = L.q.parts, i, j, a, d, g = 2.4 * out(tau, 1.15), g1 = 2.4 * out(Math.max(0, tau - 0.07), 1.15), al = L.clamp(1.1 - tau / 2.8, 0, 1); if (al <= 0) return; L.add(); c.globalAlpha = al;
    for (j = 0; j < 2; j++) { c.strokeStyle = j ? '#ff8a3c' : '#ffe2b0'; c.lineWidth = Math.max(1, (j ? 2 : 1.3) * V.u); c.beginPath(); for (i = j; i < n; i += 2) { a = i * 2.39996 + Math.sin(i * 12.9) * 0.4; d = 0.35 + ((i * 7919) % 97) / 97 * 1.5; c.moveTo(cx + Math.cos(a) * d * g1 * r, cy + Math.sin(a) * d * g1 * r); c.lineTo(cx + Math.cos(a) * d * g * r + 0.5, cy + Math.sin(a) * d * g * r); } c.stroke(); } L.norm();
  }
  B.time = function () { return T; };
})(window.L);

/* Lot w kokpicie i walka z eskadra */
(function (L) {
  'use strict';
  var V = L.view, C = L.col, I = L.inp, H = L.hud, F = L.fx, X = L.sim, cam = L.cam;
  var T = {
    grot: { hp: 20, sp: 118, sc: 20, dmg: 8, agil: 1.8, cd: [1.7, 3.1], pts: 100, rc: '#ff6a4a', col: '#ff6a4a', fl: 15, near: 115, dash: 260, out: 170 /* odskok od gracza (slip): z jakiej odleglosci, jak szybko i jak daleko przed jego dziob */ },
    widmo: { hp: 20, sp: 165, sc: 20, dmg: 8, agil: 2, cd: [1.5, 2.8], pts: 180, rc: '#ff5ad0', col: '#ff5ad0', fl: 19, near: 120, dash: 300, out: 180 },
    siewca: { hp: 52, sp: 62, sc: 22, dmg: 0, agil: 1, cd: [9, 9], pts: 260, rc: '#ffd24a', col: '#ffd24a', fl: 11, near: 105, dash: 230, out: 170, run: 96, far: 150, wings: [2, 2.2] /* wings = pancerz: ile sekund zamkniety i otwarty */ },
    bastion: { hp: 130, sp: 64, sc: 33, dmg: 9, agil: 0.8, cd: [0.5, 0.7], pts: 500, rc: '#ffa040', col: '#ffa040', fl: 6, big: true, near: 170, dash: 300, out: 260, run: 104, far: 240, wings: [3, 2.6] },
    zenit: { hp: 1050, sp: 46, sc: 74, dmg: 10, agil: 0.5, cd: [0.85, 1.1], pts: 0, rc: '#ff4a6a', col: '#ff4a6a', fl: 3.4, big: true, boss: true, wings: [5, 5], run: 125, far: 500 }, /* run, far: predkosc ucieczki i dystans, ktory okret trzyma */
    hetman: { hp: 400, sp: 50, sc: 60, dmg: 4.5, agil: 0.9, cd: [9, 9], pts: 5000, rc: '#c79bff', col: '#c79bff', fl: 3, big: true, boss: true, wings: [3.4, 4.4], run: 165, far: 560 }
  };
  L.types = T;
  L.spaceStat = { hits: 0, shots: 0, taken: 0 };
  var BV = 1150, SUN = { x: -0.66, y: 0.36, z: 0.66 }, LIGHT = { x: -0.55, y: 0.62, z: -0.56 }; /* ustawiane przy wejsciu: slonce stoi gdzie indziej nad kazda planeta */
  var P = L.pl = {}, E = [], B = [], EB = [], FL = [], DUST = [], seen = {}, node = null, t = 0, heat = 0, hot = false, cd = 0, side = 1, tgt = null, charge = null, cleared = false, st = null, dying = 0, tut = {}, arr = 0, beam = 0, O = L.orbit, low = false, burn = [], lit = [], told = {}, stg = 0, end = 0, cmd = -1, W = [];
  var Z = L.scenes.space = {};
  Z.state = function () { return { E: E, W: W, B: B, EB: EB, FL: FL, P: P, node: node, heat: heat, charge: charge, dying: dying, target: tgt, burn: burn, cmd: cmd }; };
  L.fighting = function () { return E.length > 0; };

  function basisFrom(o, fx, fy, fz, roll) {
    var l = L.len(fx, fy, fz) || 1; fx /= l; fy /= l; fz /= l;
    if (fy > 0.98 || fy < -0.98) { fy *= 0.98; }
    var rx = fz, rz = -fx, q = Math.sqrt(rx * rx + rz * rz) || 1; rx /= q; rz /= q;
    var ux = fy * rz, uy = fz * rx - fx * rz, uz = -fy * rx, c = Math.cos(roll), s = Math.sin(roll);
    o.fx = fx; o.fy = fy; o.fz = fz;
    o.rx = rx * c - ux * s; o.ry = -uy * s; o.rz = rz * c - uz * s; o.ux = ux * c + rx * s; o.uy = uy * c; o.uz = uz * c + rz * s;
  }
  L.basisFrom = basisFrom;

  var EASE = [0.65, 0.7, 0.85]; /* Bastion odskakuje, wiec trafia sie go z dalsza: na latwiejszych poziomach ma za to cienszy kadlub */
  function spawn(k, x, y, z, state, grp, sid) {
    var d = T[k], e = { k: k, x: x, y: y, z: z, vx: 0, vy: 0, vz: 1, hp: k === 'hetman' ? X.cmdHp() : d.hp * (k === 'zenit' ? X.dm() : k === 'bastion' ? (low ? L.clamp(1 + 0.09 * L.S.night, 1, 1.5) : 1) * EASE[L.S.diff] : 1), st: state, t: L.rand(1.5, 4), cd: L.rand(1, 3), ph: Math.random() * 9, b: {}, rc: d.rc, big: d.big, fl: 0, grp: grp, sid: sid, ox: 0, oy: 0, oz: 0, open: !d.wings, w: 0, rl: 0, cx: x, cy: y, cz: z, a: 1 };
    e.max = e.hp; basisFrom(e.b, 0, 0, -1, 0); E.push(e); return e;
  }
  Z.spawn = spawn;
  /* dolacza grupy, ktore sa przy tym wezle, a jeszcze ich nie widac */
  function sync(first, amb) {
    var l = X.swarmsAt(node.id), i, j, s, a, q;
    for (i = 0; i < l.length; i++) {
      s = l[i]; if (seen[s.id]) continue; seen[s.id] = true; a = first ? L.rand(-0.35, 0.35) : L.rand(0, L.TAU);
      var big = 0; for (j = 0; j < s.units.length; j++) {
        q = first ? 950 : 1250; var bx = first ? 0 : P.x, bz = first ? 0 : P.z;
        var e = spawn(s.units[j], bx + Math.sin(a) * q + L.rand(-190, 190), (first ? -60 : P.y) + L.rand(-130, 130), bz + Math.cos(a) * q + L.rand(-140, 140), first ? 'feed' : 'attack', s.units, s.id);
        if (first) e.t = (amb ? 7 : 2) + Math.random() * 3.5;
        if (low && T[e.k].big) { /* duzy statek czeka wysoko z tylu, az padnie oslona */
          q = first ? 1380 : 1450; e.x = e.cx = Math.sin(a) * q + (big % 2 ? -1 : 1) * (150 + big * 120); e.z = e.cz = Math.cos(a) * q; e.y = e.cy = 210 + big * 50; big++;
          e.st = 'siege'; e.sg = 'wait'; e.open = false; e.pt = (first ? 38 : 30) + (amb ? 8 : 0); e.ct = 0;
        }
      }
      if (!first) { cleared = false; }
    }
    if (node.t === 'base' && node.stage === 0 && !seen.guards) {
      seen.guards = true;
      for (j = 0; j < node.guards.length; j++) { e = spawn(node.guards[j], L.rand(-300, 300), L.rand(-120, 140), L.rand(820, 1100), 'feed', node.guards, -1); e.t = (amb ? 5 : 1) + Math.random() * 2; }
      if (!node.guards.length) node.stage = 1;
    }
  }
  Z.enter = function (o) {
    o = o || {}; node = X.node(L.S.loc); low = node.t === 'world'; SUN = L.sky.sunOf(node); LIGHT = L.sky.lightOf(SUN); O.sun = SUN; L.sky.warm(node); burn = []; told = {}; t = 0; E = []; W = []; B = []; EB = []; FL = []; seen = {}; heat = 0; hot = false; tgt = null; charge = null; cleared = false; dying = 0; end = 0; arr = o.arrive ? 1 : 0;
    F.reset(); F.hor = low; H.hintK = null; H.mapPulse = false;
    P.x = P.y = P.z = 0; P.fx = 0; P.fy = 0; P.fz = 1; P.rx = 1; P.ry = 0; P.rz = 0; P.ux = 0; P.uy = 1; P.uz = 0; P.sp = o.arrive ? 420 : 70; P.sx = P.sy = 0; P.inv = 1.2;
    var i; DUST = []; for (i = 0; i < 36; i++) DUST.push([L.rand(-260, 260), L.rand(-260, 260), L.rand(-260, 260)]);
    stg = 0; if (low) { rot(0, -0.15, 0); lit = node.lights.slice(); }
    cmd = node.t === 'void' && (i = X.swarm(node.sid)) && i.cmd !== 0 ? 0 : -1;
    sync(true, o.ambush); if (node.t === 'void') H.msg(L.t(cmd < 0 ? 'e_meet0' : 'e_meet'), C.en, 5);
    if (o.ambush && E.length) { H.msg(L.t('surprise'), C.acc); }
    if (!E.length) cleared = true;
    st = node.t === 'dock' ? { x: 0, y: 30, z: 620 } : null;
    tut = { steer: 0, shots: 0, fl: 0, on: !L.opt.seen.fight };
    L.audio.mood = E.length ? 'combat' : 'map'; X.save();
  };
  Z.leave = function () { I.flight = false; };
  function rot(a, p, q) {
    var c, s, x, y, z;
    c = Math.cos(a); s = Math.sin(a); x = P.fx; y = P.fy; z = P.fz;
    P.fx = x * c + P.rx * s; P.fy = y * c + P.ry * s; P.fz = z * c + P.rz * s; P.rx = P.rx * c - x * s; P.ry = P.ry * c - y * s; P.rz = P.rz * c - z * s;
    c = Math.cos(p); s = Math.sin(p); x = P.fx; y = P.fy; z = P.fz;
    P.fx = x * c + P.ux * s; P.fy = y * c + P.uy * s; P.fz = z * c + P.uz * s; P.ux = P.ux * c - x * s; P.uy = P.uy * c - y * s; P.uz = P.uz * c - z * s;
    c = Math.cos(q); s = Math.sin(q); x = P.rx; y = P.ry; z = P.rz;
    P.rx = x * c - P.ux * s; P.ry = y * c - P.uy * s; P.rz = z * c - P.uz * s; P.ux = P.ux * c + x * s; P.uy = P.uy * c + y * s; P.uz = P.uz * c + z * s;
    /* ortonormalizacja */
    var l = L.len(P.fx, P.fy, P.fz); P.fx /= l; P.fy /= l; P.fz /= l;
    l = P.rx * P.fx + P.ry * P.fy + P.rz * P.fz; P.rx -= P.fx * l; P.ry -= P.fy * l; P.rz -= P.fz * l; l = L.len(P.rx, P.ry, P.rz); P.rx /= l; P.ry /= l; P.rz /= l;
    P.ux = P.fy * P.rz - P.fz * P.ry; P.uy = P.fz * P.rx - P.fx * P.rz; P.uz = P.fx * P.ry - P.fy * P.rx;
  }
  function setCam() {
    var b = P.sx * 0.24, c = Math.cos(b), s = Math.sin(b), k = H.shake * 5;
    cam.x = P.x + L.rand(-k, k); cam.y = P.y + L.rand(-k, k); cam.z = P.z;
    cam.fx = P.fx; cam.fy = P.fy; cam.fz = P.fz;
    cam.rx = P.rx * c - P.ux * s; cam.ry = P.ry * c - P.uy * s; cam.rz = P.rz * c - P.uz * s;
    cam.ux = P.ux * c + P.rx * s; cam.uy = P.uy * c + P.ry * s; cam.uz = P.uz * c + P.rz * s;
  }
  function lead(e) { var d = L.len(e.x - P.x, e.y - P.y, e.z - P.z), q = d / BV; return { x: e.x + e.vx * q, y: e.y + e.vy * q, z: e.z + e.vz * q, d: d }; }
  /* wspolne obrazenia gracza */
  L.hurtPlayer = function (d) {
    if (P.inv > 0 || dying) return null;
    L.spaceStat.taken += d;
    var r = X.hurt(d); H.shake = Math.min(1, H.shake + d / 22); H.flash = 1; H.flashCol = r === 'shield' ? C.sh : C.red; L.audio.play(r === 'shield' ? 'shield' : 'hurt');
    return r;
  };
  function hurt(d) { if (L.hurtPlayer(d) === 'dead') { dying = 0.001; L.audio.play('big'); H.shake = 1; } }
  function shoot() {
    var i, best = null, ba = L.opt.assist ? (I.mode === 'touch' ? 0.13 : 0.085) : 0.02, q, p, a, ax = P.x + P.fx * 800, ay = P.y + P.fy * 800, az = P.z + P.fz * 800, m = E.concat(Z.mines);
    for (i = 0; i < m.length; i++) {
      q = lead(m[i]); p = L.dirCam(q.x - P.x, q.y - P.y, q.z - P.z); if (p.z < 20) continue;
      a = Math.sqrt(p.x * p.x + p.y * p.y) / p.z; if (a < ba) { ba = a; best = q; }
    }
    if (best) { ax = best.x; ay = best.y; az = best.z; }
    side = -side;
    var ox = P.x + P.rx * 7 * side - P.ux * 6, oy = P.y + P.ry * 7 * side - P.uy * 6, oz = P.z + P.rz * 7 * side - P.uz * 6, dx = ax - ox, dy = ay - oy, dz = az - oz, l = L.len(dx, dy, dz);
    B.push({ x: ox, y: oy, z: oz, dx: dx / l, dy: dy / l, dz: dz / l, l: 1.15 }); F.muzzle(side); L.audio.play('lance', 0.5); tut.shots++;
    heat += 0.062; L.S.oil = Math.max(0, L.S.oil - 0.03);
    if (heat >= 1) { hot = true; L.audio.play('overheat', 0.7); }
  }
  Z.mines = [];
  /* wrak: trafiony mysliwiec nie znika od razu, tylko spada korkociagiem, ciagnie dym i wybucha o grunt albo w locie.
     Dla zasad gry juz nie istnieje (nie ma go w E), W sluzy tylko do pokazania upadku */
  var MAXW = 5;
  function wreck(e, d) {
    F.boom(e.x, e.y, e.z, d.sc * 0.55, '#ffb04a'); F.burst(e.x, e.y, e.z, 12, d.sc * 3, 1, d.sc * 0.16, ['#dfe9f2', d.col]); L.audio.play('hit', 0.9, 0.6); L.audio.play('boom', 0.45, 1.25);
    e.l = low ? L.rand(2.4, 3.6) : L.rand(1.3, 2.2); e.fl = e.ping = 0; e.a = 1; e.sm = 0; e.rt = L.rand(4, 7) * (Math.random() < 0.5 ? -1 : 1); e.ph = Math.random() * 6; if (low) e.vy += 24; W.push(e); if (W.length > (L.qLevel ? MAXW : 2)) crash(W[0]);
  }
  function crash(e, flat) {
    var i = W.indexOf(e), d = T[e.k]; if (i >= 0) W.splice(i, 1); F.boom(e.x, e.y, e.z, d.sc * 1.25, d.col, flat); F.burst(e.x, e.y, e.z, 20, d.sc * 2.8, 1.5, d.sc * 0.2, ['#dfe9f2', d.col]);
    for (i = 0; i < 5; i++) F.smoke(e.x + L.rand(-12, 12), e.y + L.rand(0, 14), e.z + L.rand(-12, 12), L.rand(-20, 20), L.rand(6, 40), L.rand(-20, 20), 1.7, d.sc * 0.8); i = L.len(e.x - P.x, e.y - P.y, e.z - P.z); L.audio.play('boom', L.clamp(1.1 - i / 1800, 0.25, 0.9));
  }
  function falling(dt) {
    var i, e, h, c, s, q = L.q.parts > 100 ? 0.05 : L.qLevel ? 0.1 : 0.17; for (i = W.length - 1; i >= 0; i--) {
      e = W[i]; e.l -= dt; e.ph += e.rt * dt; c = Math.cos(e.ph) * 70 * dt; s = Math.sin(e.ph) * 70 * dt; if (low) e.vy -= 120 * dt; e.vx += c; e.vz += s; if (!low) e.vy += s; e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt; basisFrom(e.b, e.vx, e.vy, e.vz, e.ph * 1.3); e.w = 0.5 + 0.5 * Math.sin(e.ph * 2.3);
      e.sm += dt; if (e.sm > q) { e.sm = 0; F.smoke(e.x - e.b.fx * 14, e.y - e.b.fy * 14, e.z - e.b.fz * 14, e.vx * 0.18 + L.rand(-7, 7), e.vy * 0.18 + 10, e.vz * 0.18 + L.rand(-7, 7), L.q.parts > 100 ? 1.9 : 1.3, T[e.k].sc * 0.55); if (Math.random() < 0.5) F.part(e.x, e.y, e.z, L.rand(-40, 40), L.rand(-30, 50), L.rand(-40, 40), 0.5, 3.4, '#ffb04a', 1.2); }
      h = low ? O.alt(e.x, e.y, e.z) : 99; if (h < 10) { e.y -= h - 10; crash(e, true); F.ring(e.x, e.y, e.z, 150, '#ffb08a', 0.6); } else if (e.l <= 0) crash(e);
    }
  }
  function kill(e, now) {
    var i = E.indexOf(e), d = T[e.k]; if (i < 0) return; E.splice(i, 1);
    if (!d.big && !now && Math.random() < 0.8) wreck(e, d); else { F.boom(e.x, e.y, e.z, d.sc * 1.1, d.col); F.burst(e.x, e.y, e.z, 20, d.sc * 2.8, 1.5, d.sc * 0.2, ['#dfe9f2', d.col]); L.audio.play(d.big ? 'big' : 'boom', 0.9); }
     L.S.score += d.pts; X.kill(e.grp, e.k); if (tgt === e) tgt = null;
    if (e.sg && !L.opt.seen.siege) { L.opt.seen.siege = true; L.saveOpt(); }
    if (e.k === 'hetman') { L.opt.seen.cmd = true; L.saveOpt(); X.cmdDead(node.sid); H.shake = 1; H.flash = 1; H.flashCol = d.col; P.inv = Math.max(P.inv, 1.2); EB.length = 0; L.audio.play('blast', 0.8); F.ring(e.x, e.y, e.z, 560, d.col, 1.5); F.ring(e.x, e.y, e.z, 300, '#f6ecff', 0.9); F.boom(e.x, e.y, e.z, d.sc * 1.9, '#ffd27a'); }
    if (e.k === 'zenit') { /* okret flagowy rozpada sie na oczach gracza, a reszta eskadry gasnie razem z nim */
      X.queenDead(node); H.flash = 1; H.flashCol = C.acc; H.shake = 1; P.inv = 9; EB.length = 0; Z.mines.length = 0; L.audio.play('blast', 0.9);
      F.ring(e.x, e.y, e.z, 620, '#ffb08a', 1.6); F.ring(e.x, e.y, e.z, 340, '#fff1dc', 1); F.boom(e.x, e.y, e.z, d.sc * 2, '#ffd27a'); for (i = E.length - 1; i >= 0; i--) kill(E[i], true);
    }
  }
  function damage(e, d, flare) {
    if (!e.open && (!flare || e.sg)) { if (e.k === 'siewca' && !told.sow) { told.sow = 1; H.msg(L.t('sow'), C.en, 3); } if (e.sg && !told.shut) { told.shut = 1; H.msg(L.t('shut'), C.en, 3.4); } L.audio.play('shield', 0.35, 1.5); e.ping = 0.5; F.burst(e.x, e.y, e.z, 4, 50, 0.3, 4, ['#ffd9a8']); return; }
    e.hp -= d; e.fl = 1; L.audio.play('hit', 0.5); if (e.st === 'feed') { e.st = 'attack'; }
    if (e.hp <= 0) kill(e, flare); /* torpeda rozrywa od razu, laser straca */
  }
  function blast(f) {
    var i, e, d, k = 1 + 0.35 * X.up('lure'), r = 185 * k;
    F.boom(f.x, f.y, f.z, 34, '#4fd2ff'); F.ring(f.x, f.y, f.z, r, '#a8ecff', 0.6); L.audio.play('big', 0.8, 1.3); H.shake = Math.min(1, H.shake + 0.25);
    for (i = E.length - 1; i >= 0; i--) { e = E[i]; d = L.len(e.x - f.x, e.y - f.y, e.z - f.z) - T[e.k].sc; if (d < r) { if (e.sg) { if (e.open) { if (e.sg === 'beam' || e.sg === 'charge') H.msg(L.t('beamCut'), C.acc, 2); e.sg = 'stun'; e.ct = 3.6; } } else if (T[e.k].wings) { e.open = true; e.wt = 4.5; if (e.k === 'hetman') { if (e.sq > 0) H.msg(L.t('wirCut'), C.acc, 2); e.sq = -1.6; e.sn = 0; } } damage(e, 95 * (1 - 0.55 * Math.max(0, d) / r), true); } }
    for (i = Z.mines.length - 1; i >= 0; i--) { e = Z.mines[i]; if (L.len(e.x - f.x, e.y - f.y, e.z - f.z) < r) { F.boom(e.x, e.y, e.z, 9, '#ffd24a'); Z.mines.splice(i, 1); } }
  }
  function spit(e, aim) {
    var d = T[e.k], dx = P.x - e.x, dy = P.y - e.y, dz = P.z - e.z, l = L.len(dx, dy, dz), sp = 265 + Math.min(12, L.S.night) * 10, q = l / sp, k = P.sp * 0.95 * q, n = l * 0.03 + 5;
    dx += P.fx * k + L.rand(-n, n) + (aim ? aim[0] : 0); dy += P.fy * k + L.rand(-n, n) + (aim ? aim[1] : 0); dz += P.fz * k + L.rand(-n, n); l = L.len(dx, dy, dz);
    EB.push({ x: e.x, y: e.y, z: e.z, vx: dx / l * sp, vy: dy / l * sp, vz: dz / l * sp, l: 7, d: d.dmg, c: d.col }); if (EB.length > 50) EB.shift();
  }
  /* ---------- obrona planety ----------
     etap 1: duzy statek czeka (wait), dopoki zyja mysliwce z jego eskadry albo skonczy sie jego cierpliwosc;
     etap 2: leci nad miasto (go), laduje i tuz przed strzalem otwiera pancerz (charge), pali (beam), zamyka sie i zmienia cel. Torpeda oglusza go w otwarciu (stun). */
  function cover(sid) { var i, n = 0; for (i = 0; i < E.length; i++) if (!E[i].big && (sid === undefined || E[i].sid === sid)) n++; return n; }
  function swarm(sid) { var l = X.swarmsAt(node.id), i; for (i = 0; i < l.length; i++) if (l[i].id === sid) return l[i]; return null; }
  function waveText(s) { var n = s.wave || 1, m = n + (s.waves ? s.waves.length : 0); return m < 2 ? L.t('st1') : L.t('wave').replace('#', n).replace('@', m); }
  function escort() { for (var i = 0, s; i < E.length; i++) if (E[i].sg === 'wait' && (s = swarm(E[i].sid))) return waveText(s); return L.t('st1'); } /* tytul tabliczki, dopoki Bastion czeka */
  function bases() { var i, n = 0; for (i = 0; i < E.length; i++) if (E[i].sg && E[i].sg !== 'wait') n++; return n > 1 ? L.t('st2n').replace('#', n) : L.t('st2'); }
  /* nastepna fala wylatuje z Bastionu, gdy z poprzedniej zostal najwyzej jeden mysliwiec; po chwili, zeby gracz zlapal oddech. Zniszczony Bastion juz nikogo nie wypusci. Zwraca true, dopoki fala jest w drodze */
  function launch(e, dt) {
    var s = swarm(e.sid), w, i, k; if (!s || !s.waves || !s.waves.length || cover(e.sid) > 1) { e.lw = 0; return false; }
    for (i = 0; E[i].k !== 'bastion' || E[i].sid !== e.sid; i++); if (E[i] !== e) return true; /* przy kilku Bastionach fale wypuszcza pierwszy */
    e.lw = (e.lw || 0) + dt; if (e.lw < 1.5) return true; e.lw = 0; w = s.waves.shift(); s.wave = (s.wave || 1) + 1; for (i = 0; i < E.length; i++) if (E[i].sg === 'wait' && E[i].sid === e.sid) E[i].pt = Math.max(E[i].pt, 32);
    for (i = 0; i < w.length; i++) { s.units.push(w[i]); k = spawn(w[i], e.x + (i - (w.length - 1) / 2) * 62, e.y - 34 - i % 2 * 22, e.z, 'attack', s.units, s.id); k.ds = 4; }
    F.ring(e.x, e.y - 20, e.z, 150, T.bastion.col, 0.8); H.msg(waveText(s), C.en, 2.6); L.audio.play('alarm', 0.55, 1.15); return true;
  }
  /* ---------- okret dowodzenia ----------
     Pilnuje eskadr w drodze: wychodzi z nadprzestrzeni, gdy padna Bastiony przechwyconej eskadry albo gdy walka sie przeciaga.
     Pancerz otwiera tylko po to, zeby strzelic: najpierw laduje (e.sq rosnie od 0), potem wypuszcza spirale pociskow. cmd: -1 = nie przyleci, inaczej licznik sekund. */
  var WIR = 26, LAD = 1, SB = {}, WC = ['#b45aff', '#ffc24a', '#fff2e0'];
  function command(dt) {
    var i, n = 0, e, s, a, r = 1000; if (cmd < 0) return; cmd += dt; for (i = 0; i < E.length; i++) if (E[i].k === 'bastion') n++;
    if (cmd < 36) { if (!n && cmd > 2) cmd = Math.max(cmd, 34.6); return; } cmd = -1; s = X.swarm(node.sid); a = Math.atan2(P.fx, P.fz) + L.rand(-0.16, 0.16);
    e = spawn('hetman', P.x + Math.sin(a) * r, P.y + P.fy * 600 + 90, P.z + Math.cos(a) * r, 'attack', [], -3); if (s && s.cmd > 0) e.hp = e.max * s.cmd; e.hc = 3; e.fz = phase(e); e.wt = 2.6; e.vz = -Math.cos(a) * 260; e.vx = -Math.sin(a) * 260; cleared = false;
    F.ring(e.x, e.y, e.z, 420, T.hetman.col, 1.1); F.ring(e.x, e.y, e.z, 210, '#f6ecff', 0.7); F.burst(e.x, e.y, e.z, 26, 260, 1.1, 9, ['#f6ecff', T.hetman.col, '#ffc24a']); H.shake = Math.min(1, H.shake + 0.4); H.msg(L.t('e_cmd'), C.red, 5); L.audio.play('blast', 0.5, 1.3); L.audio.play('alarm', 0.9, 0.55); tgt = e;
  }
  /* Wielki okret trzyma dystans. Gracz nie umie stanac w miejscu, wiec okret, ktory czeka, zawsze konczyl jako przeszkoda do krazenia wokol.
     Ucieka po okregu wokol srodka pola walki, zeby poscig nie konczyl sie na granicy. Z otwartym pancerzem zwalnia: wtedy jest czas na strzal. */
  function keep(e, dt, dx, dy, dz, dist, G) {
    var d = T[e.k], q = L.len(e.x, 0, e.z) || 1, l = dist || 1, n = L.clamp((d.far - dist) / 220, 0, 1), f = L.clamp((dist - d.far - 160) / 300, 0, 1), tx = -e.z / q, tz = e.x / q, c = L.clamp((q - 850) / 350, -1, 1), a = -(tx * dx + tz * dz) / l;
    e.ck = (e.ck || 0) - dt; if (!e.cw || n > 0.3 && a * e.cw < -0.35 && e.ck <= 0) { e.cw = a < 0 ? -1 : 1; e.ck = 4; } q = Math.sin(e.ph * 0.16 + e.cx) * 0.45;
    G.x = tx * e.cw * 0.9 - dx / l * n * 0.8 + dx / l * f - e.x / 850 * c + P.rx * q; G.z = tz * e.cw * 0.9 - dz / l * n * 0.8 + dz / l * f - e.z / 850 * c + P.rz * q; G.y = Math.sin(e.ph * 0.11 + e.cz) * 0.4 - e.y / 500 + dy / l * 0.3;
    G.sp = L.lerp(d.sp, d.run, Math.max(n, f * 0.6)) * (e.open ? 0.62 : 1);
  }
  /* Odskok. Statek, ktory minal gracza albo ktorego gracz dogonil, konczyl jako cos do krazenia w kolko. Teraz odpala dopalacz
     i wychodzi graczowi przed dziob, po tej stronie, po ktorej juz jest. Ogluszony torpeda nie odskakuje: to nagroda za torpede. */
  function slip(e, dt, dist, dx, dy, dz, G) {
    var d = T[e.k], q, l; if (e.jk > 0) e.jk -= dt;
    if (!(e.jt > 0)) {
      if (!(dist < (e.sg && e.open ? 120 : d.near)) || e.jk > 0 || e.sg === 'stun') return false; /* nad miastem z otwartym pancerzem stoi: to czas na strzal */ q = -(dx * P.rx + dy * P.ry + dz * P.rz);
      e.js = (Math.abs(q) > 12 ? q < 0 : Math.random() < 0.5) ? -1 : 1; e.jt = 0.9; e.jk = d.big ? 4 : 1.4; e.jy = L.rand(-60, 90);
    }
    e.jt -= dt; q = e.js * d.out * 0.4; l = d.out + P.sp * e.jt; G.x = P.x + P.fx * l + P.rx * q + P.ux * e.jy - e.x; G.y = P.y + P.fy * l + P.ry * q + P.uy * e.jy - e.y; G.z = P.z + P.fz * l + P.rz * q + P.uz * e.jy - e.z; G.sp = d.dash;
    if (Math.random() < dt * 20) F.part(e.x - e.b.fx * d.sc, e.y - e.b.fy * d.sc, e.z - e.b.fz * d.sc, 0, 0, 0, 0.45, d.sc * 0.5, d.col, 1);
    if (e.jt <= 0 && !d.far) { e.st = 'break'; e.t = L.rand(0.9, 2.1); e.ox = e.x + G.x + P.fx * 200; e.oy = e.y + G.y; e.oz = e.z + G.z + P.fz * 200; } /* mysliwiec odlatuje jeszcze kawalek i zawraca do ataku */
    return true;
  }
  /* Hetman odskakuje: gdy gracz wejdzie mu na kadlub i dwa razy w walce, po stracie 1/3 i 2/3 wytrzymalosci (wtedy zostawia eskorte).
     Laduje naped (e.hj), znika i wychodzi przed graczem, wiec nigdy nie trzeba go szukac. */
  function phase(e) { return e.hp < e.max / 3 ? 2 : e.hp < e.max * 2 / 3 ? 1 : 0; }
  var TURN = [0.45, 0.8, 1.2, 1.7, 2.4, 3.1];
  function hop(e, dt, dist) {
    var i, a, x, z, r = 740, s, n = phase(e); e.hc -= dt;
    if (!(e.hj > 0)) { if (n > e.fz) { e.esc = true; e.fz = n; } else if (!(dist < 215 && e.hc <= 0)) return; e.hj = 0.8; L.audio.play('jump', 0.6, 0.8); }
    e.open = false; e.wt = 2; e.sq = e.sn = 0; if (Math.random() < dt * 14) F.ring(e.x, e.y, e.z, 190, T.hetman.col, 0.35); e.hj -= dt; if (e.hj > 0) return;
    F.ring(e.x, e.y, e.z, 420, T.hetman.col, 0.8); F.burst(e.x, e.y, e.z, 18, 260, 0.9, 8, ['#f6ecff', T.hetman.col, '#ffc24a']); s = Math.random() < 0.5 ? -1 : 1;
    for (i = 0; i < TURN.length * 2; i++) { a = Math.atan2(P.fx, P.fz) + TURN[i >> 1] * (i & 1 ? -s : s); x = P.x + Math.sin(a) * r; z = P.z + Math.cos(a) * r; if (L.len(x, 0, z) < 1300) break; } /* najmniejszy zakret, przy ktorym zostaje w polu walki */
    e.x = x; e.z = z; e.y = L.clamp(P.y + P.fy * 300 + L.rand(-60, 90), -420, 420); e.vx = e.vy = e.vz = 0; e.hc = 7; e.cw = 0; F.ring(x, e.y, z, 420, T.hetman.col, 1); F.ring(x, e.y, z, 210, '#f6ecff', 0.6); L.audio.play('blast', 0.35, 1.5); H.msg(L.t(e.esc ? 'cmdRun' : 'cmdHop'), T.hetman.col, 2.6); tgt = e;
    if (e.esc) { e.esc = false; for (i = 0; i < 2; i++) { s = spawn(i && L.S.night > 4 ? 'widmo' : 'grot', x + (i ? 110 : -110), e.y - 40, z, 'attack', [], -2); s.grp = []; } }
  }
  function spiral(e, dt, dist) {
    var s = X.swarm(node.sid), n, a, q, l, sp, k; if (s && s.at === X.VOID) s.cmd = e.hp / e.max;
    if (!e.open || dist > 1250) { e.sq = e.sn = 0; return; } if (e.sq <= 0 && e.sq + dt > 0) L.audio.play('jump', 0.45, 0.7); e.sq = (e.sq || 0) + dt; n = Math.floor((e.sq - LAD) / 0.085);
    for (; e.sn < n && e.sn < WIR; e.sn++) {
      sp = 250 + Math.min(12, L.S.night) * 8; q = dist / sp; k = P.sp * 0.9 * q; basisFrom(SB, P.x + P.fx * k - e.x, P.y + P.fy * k - e.y, P.z + P.fz * k - e.z, 0); l = dist; a = e.sn * 0.66 + e.cx; k = 3 + e.sn * 4.6;
      n = L.len(l, k, 0); q = Math.cos(a) * k; k *= Math.sin(a); EB.push({ x: e.x, y: e.y, z: e.z, vx: (SB.fx * l + SB.rx * q + SB.ux * k) / n * sp, vy: (SB.fy * l + SB.ry * q + SB.uy * k) / n * sp, vz: (SB.fz * l + SB.rz * q + SB.uz * k) / n * sp, l: 7, d: T.hetman.dmg, c: WC[e.sn % 3] });
      if (EB.length > 70) EB.shift(); if (e.sn % 3 === 0) L.audio.play('spit', 0.3, 0.75 + e.sn * 0.015); n = Math.floor((e.sq - LAD) / 0.085);
    }
  }
  function pick(e) {
    var i, j, s, b = -1, bs = -1; for (i = 0; i < node.lights.length; i++) { if (node.lights[i] <= 0) continue; s = Math.random() + (i === e.city ? 0.35 : 0) - L.len(e.x - O.CITY[i][0], 0, e.z - O.CITY[i][1]) / 4000 + 1; for (j = 0; j < E.length; j++) if (E[j] !== e && E[j].sg && E[j].sg !== 'wait' && E[j].city === i) s -= 0.7; if (s > bs) { bs = s; b = i; } } return b;
  }
  function shut(e, ct) { e.sg = 'go'; e.open = false; e.ct = ct; e.city = pick(e); }
  function siege(e, dt, G) {
    var c, q = launch(e, dt); e.ct -= dt; G.sp = 34;
    if (e.sg === 'wait') {
      e.pt -= dt; G.x = e.cx + Math.sin(e.ph * 0.05) * 70; G.y = e.cy + Math.sin(e.ph * 0.037) * 24; G.z = e.cz;
      if (q || e.pt > 0 && cover(e.sid)) return; shut(e, 0); if (!told['s' + e.sid]) { told['s' + e.sid] = 1; if (e.city >= 0) { H.msg(L.t('stage2'), C.red, 3.6); L.audio.play('alarm', 0.8, 0.7); } }
    }
    if (e.city < 0 || node.lights[e.city] <= 0) { if (e.sg !== 'stun') shut(e, e.sg === 'go' ? 0 : 2.5); if (pick(e) < 0) { e.sg = null; e.st = 'attack'; e.t = 9; e.wt = 2; return; } }
    c = O.CITY[e.city < 0 ? 0 : e.city]; G.x = c[0] + Math.sin(e.cx) * 50; G.z = c[1] + Math.cos(e.cz) * 50; G.y = O.gy(c[0], c[1]) + O.HOV + Math.sin(e.ph * 0.06) * 14;
    if (e.sg === 'go') { G.sp = 190; q = e.jk > 0 ? 330 : 55; /* po odskoku nie wraca nad sam srodek, tylko otwiera sie przed dziobem gracza i pali miasto z ukosa */
      if (e.ct <= 0 && !(e.jt > 0) && L.len(G.x - e.x, 0, G.z - e.z) < q && Math.abs(G.y - e.y) < q + 5) { e.sg = 'charge'; e.ct = 1.9; e.bx = c[0]; e.bz = c[1]; L.audio.play('jump', 0.4, 1.5); if (!tgt || !tgt.open || tgt.sg === 'wait') tgt = e; } }
    else if (e.sg === 'charge') { if (e.ct < 0.5) e.open = true; if (e.ct <= 0) { e.sg = 'beam'; e.ct = 6.5; e.hum = 0; } }
    else if (e.sg === 'beam') {
      burn[e.city] = (burn[e.city] || 0) + 1; e.bx = c[0] + Math.sin(e.ct * 0.9 + e.cx) * 70; e.bz = c[1] + Math.cos(e.ct * 0.7 + e.cz) * 60; O.sparks(e.bx, e.bz, dt); e.hum -= dt; if (e.hum <= 0) { e.hum = 0.42; L.audio.play('beam', L.clamp(0.9 - e.dist / 2600, 0.2, 0.68)); }
      if (e.ct <= 0) shut(e, 3.5);
    } else if (e.sg === 'stun' && e.ct <= 0) shut(e, 3.5);
    if (e.open && e.cd <= 0 && e.dist < 760) { e.cd = L.rand(1, 1.5) / (0.7 + X.dm() * 0.3); spit(e); L.audio.play('spit', 0.35); }
  }
  var GO = { x: 0, y: 0, z: 0, sp: 0 }, GP = { x: 0, y: 0, z: 0, sp: 0 };
  function think(e, dt) {
    var d = T[e.k], dx = P.x - e.x, dy = P.y - e.y, dz = P.z - e.z, dist = L.len(dx, dy, dz), wx, wy, wz, sp = d.sp, i, f = null, bd = 620 * (1 + 0.35 * X.up('lure')), q, jp;
    e.ph += dt * d.fl; e.t -= dt; e.cd -= dt; e.fl = Math.max(0, e.fl - dt * 6); e.ping = Math.max(0, (e.ping || 0) - dt); e.dist = dist;
    for (i = 0; i < FL.length; i++) { q = L.len(FL[i].x - e.x, FL[i].y - e.y, FL[i].z - e.z); if (q < bd) { bd = q; f = FL[i]; } }
    if (node.t === 'void') { if (e.k === 'bastion') launch(e, dt); else if (e.k === 'hetman') { hop(e, dt, dist); dx = P.x - e.x; dy = P.y - e.y; dz = P.z - e.z; e.dist = dist = L.len(dx, dy, dz); spiral(e, dt, dist); } }
    if (e.sg) { siege(e, dt, GO); if (!e.sg) return; e.w = L.damp(e.w, e.open ? 1 : 0, 5, dt); }
    else if (d.wings) {
      e.wt = (e.wt || d.wings[0]) - dt;
      if (e.wt <= 0) { e.open = !e.open; e.wt = d.wings[e.open ? 1 : 0]; if (e.k === 'siewca') e.cd = e.open ? 0.45 : 9; /* mina wypada chwile po otwarciu klap */ if (e.k === 'zenit' && !e.open && E.length < 5) { for (i = 0; i < 2; i++) { var mm = spawn(i && L.S.night > 5 ? 'widmo' : 'grot', e.x + L.rand(-60, 60), e.y - 30, e.z, 'attack', [], -2); mm.grp = []; } } }
      e.w = L.damp(e.w, e.open ? 1 : 0, 5, dt);
    }
    jp = d.dash && (e.sg || !f) && slip(e, dt, dist, dx, dy, dz, GP);
    if (jp) { wx = GP.x; wy = GP.y; wz = GP.z; sp = GP.sp; }
    else if (e.sg) { wx = GO.x - e.x; wy = GO.y - e.y; wz = GO.z - e.z; sp = Math.min(GO.sp, L.len(wx, wy, wz) * 0.9); }
    else if (f && !d.boss) { wx = f.x - e.x; wy = f.y - e.y; wz = f.z - e.z; sp *= 1.25; }
    else if (e.st === 'feed') {
      var a = e.ph * 0.05 + e.cx; wx = e.cx + Math.cos(a) * 120 - e.x; wy = e.cy + Math.sin(a * 1.3) * 50 - e.y; wz = e.cz + Math.sin(a) * 120 - e.z; sp *= 0.5;
      if (e.t <= 0 || dist < 420) { e.st = 'attack'; e.t = 9; }
    } else if (e.st === 'break') {
      wx = e.ox - e.x; wy = e.oy - e.y; wz = e.oz - e.z; sp *= 1.15; if (e.t <= 0 || L.len(wx, wy, wz) < 60) { e.st = 'attack'; e.t = 12; }
    } else {
      var we = Math.min(80, dist * 0.18), s1 = Math.sin(e.ph * 0.11 + e.cx), s2 = Math.cos(e.ph * 0.083 + e.cz);
      wx = dx + P.rx * s1 * we + P.ux * s2 * we * 0.6; wy = dy + P.ry * s1 * we + P.uy * s2 * we * 0.6; wz = dz + P.rz * s1 * we + P.uz * s2 * we * 0.6;
      if (d.far) { keep(e, dt, dx, dy, dz, dist, GO); wx = GO.x; wy = GO.y; wz = GO.z; sp = GO.sp; }
      if (e.cd <= 0 && dist < 760 && (d.wings ? e.open : true)) {
        var fd = (e.b.fx * dx + e.b.fy * dy + e.b.fz * dz) / (dist || 1), vis = (P.fx * -dx + P.fy * -dy + P.fz * -dz) / (dist || 1) > 0.3;
        e.cd = L.rand(d.cd[0], d.cd[1]) / (0.7 + X.dm() * 0.3);
        if (e.k === 'siewca') { if (dist < 700) { q = L.rand(0.25, 0.5); Z.mines.push({ k: 'mina', x: e.x, y: e.y, z: e.z, vx: dx * q * 0.3, vy: dy * q * 0.3, vz: dz * q * 0.3, l: 26, hp: 10, ph: 0, b: {}, rc: '#ffd24a' }); if (Z.mines.length > 8) Z.mines.shift(); L.audio.play('spit', 0.3, 0.6); } }
        else if (e.k === 'zenit') { for (i = -2; i <= 2; i++) spit(e, [i * 62, Math.abs(i) * 18 - 20]); L.audio.play('spit', 0.6, 0.6); }
        else if (fd > 0.72 && (vis || Math.random() < 0.35)) { spit(e); L.audio.play('spit', 0.35); }
      }
    }
    if (e.ds > 0) { e.ds -= dt; if (dist > 480) sp *= 2.3; } /* start z katapulty: nowa fala jest przy graczu po kilku sekundach */
    var l = L.len(wx, wy, wz) || 1, k = 1 - Math.exp(-(jp ? 5 : d.agil) * dt);
    e.vx += (wx / l * sp - e.vx) * k; e.vy += (wy / l * sp - e.vy) * k; e.vz += (wz / l * sp - e.vz) * k;
    for (i = 0; i < E.length; i++) { q = E[i]; if (q === e) continue; var sx = e.x - q.x, sy = e.y - q.y, sz = e.z - q.z, sl = L.len(sx, sy, sz), mn = d.sc * 2.4 + 12; if (sl < mn && sl > 0.01) { k = (mn - sl) / sl * dt * 1.6; e.x += sx * k; e.y += sy * k; e.z += sz * k; } }
    e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt; if (low) { q = O.alt(e.x, e.y, e.z) - 120; if (q < 0) { e.y -= q; if (e.vy < 0) e.vy = 0; } }
    if (!d.wings) e.w = L.damp(e.w, e.st === 'attack' && dist < 520 ? 0 : 1, 3, dt); /* ostrza i pletwy skladaja sie do ataku */
    q = e.b.rx === undefined ? 0 : L.clamp((wx * e.b.rx + wy * e.b.ry + wz * e.b.rz) / l * 1.5, -1, 1); e.rl = L.damp(e.rl, q, 3.5, dt); /* przechyl w zakrecie */
    if (d.big && e.st !== 'break') basisFrom(e.b, dx + dz * 0.4, dy, dz - dx * 0.4, Math.sin(e.ph * 0.05) * 0.2); else if (e.k === 'siewca') basisFrom(e.b, e.vx, e.vy, e.vz, e.ph * 0.06); else basisFrom(e.b, e.vx, e.vy, e.vz, e.rl);
    e.a = e.k === 'widmo' ? L.clamp((720 - dist) / 330, 0.14, 1) : 1;
    if (dist < d.sc + 9) { /* zderzenie: jedno uderzenie i odrzut, nie obrazenia co klatke */
      hurt(d.boss ? 22 : 14); P.inv = Math.max(P.inv, 0.9); q = d.big ? 60 : 12; P.x += dx / (dist || 1) * q; P.y += dy / (dist || 1) * q; P.z += dz / (dist || 1) * q;
      if (!d.boss) damage(e, 20, !e.sg);
    }
  }
  Z.update = function (dt) {
    var i, j, e, q, S = L.S; t += dt; P.inv -= dt; arr = Math.max(0, arr - dt * 1.4);
    I.flight = true;
    if (dying) {
      dying += dt; if (Math.random() < 0.3) F.boom(P.x + P.fx * 60 + L.rand(-30, 30), P.y + P.fy * 60 + L.rand(-20, 20), P.z + P.fz * 60, 8, '#ff7a3c'); F.update(dt); setCam();
      if (dying > 2.2) { X.loseShip(); L.go(S.phase === 'lost' ? 'over' : 'map', { died: true }); } return;
    }
    P.sx = L.damp(P.sx, I.x, 9, dt); P.sy = L.damp(P.sy, I.y, 9, dt); tut.steer += (Math.abs(I.x) + Math.abs(I.y)) * dt;
    rot(P.sx * (0.5 + 0.5 * Math.abs(P.sx)) * 1.5 * dt, -P.sy * (0.5 + 0.5 * Math.abs(P.sy)) * 1.2 * dt, P.ry * 0.9 * (1 - Math.abs(P.fy)) * dt);
    var bst = I.boost && S.oil > 0.5; if (bst) S.oil = Math.max(0, S.oil - 0.9 * dt);
    P.sp = L.damp(P.sp, bst ? 240 : 88, bst ? 3 : 1.8, dt); P.x += P.fx * P.sp * dt; P.y += P.fy * P.sp * dt; P.z += P.fz * P.sp * dt;
    q = L.len(P.x, P.y, P.z); if (q > 1750) { P.x *= 1750 / q; P.y *= 1750 / q; P.z *= 1750 / q; }
    if (low) { q = O.alt(P.x, P.y, P.z) - O.MIN; if (q < 0) P.y -= q; if (P.y > O.TOP) P.y = O.TOP; }
    setCam(); X.regen(dt);
    /* laser */
    cd -= dt; heat = Math.max(0, heat - (hot ? 0.5 : 0.3) * (1 + 0.3 * X.up('cool')) * dt); if (hot && heat < 0.25) hot = false;
    if (I.fire && !hot && cd <= 0) { cd = S.sys[1] < 50 ? 0.24 : 0.135; shoot(); }
    if (I.flare) {
      if (S.flares > 0) { S.flares--; tut.fl++; L.audio.play('flare'); FL.push({ x: P.x + P.fx * 14, y: P.y + P.fy * 14 - 4, z: P.z + P.fz * 14, vx: P.fx * 420, vy: P.fy * 420, vz: P.fz * 420, l: 2.1 }); }
      else { L.audio.play('no'); H.msg(L.t('noflare'), C.red, 1.6); }
    }
    for (i = FL.length - 1; i >= 0; i--) { e = FL[i]; e.l -= dt; q = Math.exp(-1.5 * dt); e.vx *= q; e.vy *= q; e.vz *= q; e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt; if (Math.random() < 0.6) F.part(e.x, e.y, e.z, L.rand(-20, 20), L.rand(-20, 20), L.rand(-20, 20), 0.5, 5, '#3aa0ff', 1); if (e.l <= 0) { FL.splice(i, 1); blast(e); } }
    for (i = 0; i < burn.length; i++) burn[i] = 0; for (i = E.length - 1; i >= 0; i--) if (E[i]) think(E[i], dt);
    if (dying) return;
    for (i = Z.mines.length - 1; i >= 0; i--) {
      e = Z.mines[i]; e.l -= dt; e.ph += dt * 2; e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt; q = Math.exp(-0.25 * dt); e.vx *= q; e.vy *= q; e.vz *= q;
      if (L.len(e.x - P.x, e.y - P.y, e.z - P.z) < 42) { F.boom(e.x, e.y, e.z, 12, '#ffd24a'); L.audio.play('boom'); hurt(20); e.l = 0; } if (e.l <= 0 || cleared) Z.mines.splice(i, 1);
    }
    /* pociski gracza: odcinek kontra kula */
    var dmg = 10 * (1 + 0.25 * X.up('lens')), all = E.concat(Z.mines);
    for (i = B.length - 1; i >= 0; i--) {
      var b = B[i], st0 = BV * dt, hit = null, hq = 1e9; b.l -= dt;
      for (j = 0; j < all.length; j++) {
        e = all[j]; if (e.hp <= 0) continue; var rx = e.x - b.x, ry = e.y - b.y, rz = e.z - b.z, k = L.clamp(rx * b.dx + ry * b.dy + rz * b.dz, 0, st0); q = L.len(rx - b.dx * k, ry - b.dy * k, rz - b.dz * k);
        if (q < (e.k === 'mina' ? 13 : T[e.k].sc * 0.95 + 5) && k < hq) { hq = k; hit = e; }
      }
      if (hit) { F.burst(b.x + b.dx * hq, b.y + b.dy * hq, b.z + b.dz * hq, 5, 70, 0.35, 3, ['#e6fbff', '#4fd2ff']); F.hitFlash(b.x + b.dx * hq, b.y + b.dy * hq, b.z + b.dz * hq); if (hit.k === 'mina') { hit.hp = 0; hit.l = 0; F.boom(hit.x, hit.y, hit.z, 9, '#ffd24a'); L.audio.play('boom', 0.5); S.score += 20; } else damage(hit, dmg); B.splice(i, 1); continue; }
      b.x += b.dx * st0; b.y += b.dy * st0; b.z += b.dz * st0; if (low && b.l > 0 && O.alt(b.x, b.y, b.z) < 0) { b.l = 0; F.burst(b.x, O.gy(b.x, b.z) + 4, b.z, 3, 50, 0.4, 5, ['#a8ecff']); } if (b.l <= 0) B.splice(i, 1);
    }
    for (i = EB.length - 1; i >= 0; i--) { e = EB[i]; e.l -= dt; e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt; if (L.len(e.x - P.x, e.y - P.y, e.z - P.z) < 13) { hurt(e.d); e.l = 0; } if (e.l <= 0 || low && O.alt(e.x, e.y, e.z) < 0) EB.splice(i, 1); }
    falling(dt); F.update(dt);
    for (i = 0; i < DUST.length; i++) { q = DUST[i]; for (j = 0; j < 3; j++) { e = q[j] - (j === 0 ? P.x : j === 1 ? P.y : P.z); if (e > 260) q[j] -= 520; else if (e < -260) q[j] += 520; if (Math.abs(e) > 800) q[j] = (j === 0 ? P.x : j === 1 ? P.y : P.z) + L.rand(-250, 250); } }

    sync(false); command(dt);
    if (!E.length && !cleared && cmd < 0) {
      cleared = true; L.audio.mood = 'map'; L.audio.play('ok'); H.msg(L.t('clear'), C.acc, 2.6); EB = [];
      if (node.t === 'base' && node.stage === 0) { node.stage = 1; H.msg(L.t('e_guard'), C.acc, 4); }
      if (tut.on) { L.opt.seen.fight = true; L.saveOpt(); } X.save();
    }
    if (E.length) L.audio.mood = 'combat';
    if (!tgt || E.indexOf(tgt) < 0) pickTarget(0); if (I.target) pickTarget(1);
    /* samouczek */
    q = 0; k = false; for (i = 0; i < E.length; i++) if (E[i].sg) { q = Math.max(q, E[i].sg === 'wait' ? 1 : 2); k = k || E[i].open; } stg = q;
    if (stg === 2 && !L.opt.seen.siege) H.hint(k ? null : 'h_siege');
    else if (tgt && tgt.k === 'hetman' && !L.opt.seen.cmd) H.hint(tgt.hj > 0 ? null : tgt.open ? 'h_cmd2' : 'h_cmd1');
    else if (tut.on && !cleared) H.hint(tut.steer < 1.1 ? 'h_steer' : tut.shots < 8 ? 'h_fire' : tut.fl < 1 && t < 40 ? 'h_flare' : null);
    else if (!L.opt.seen.map && cleared) { H.hint('toMap'); H.mapPulse = true; } else { H.hint(null); H.mapPulse = cleared; }
    if (charge) { charge.t -= dt * (S.sys[2] < 50 ? 0.6 : 1); if (charge.t <= 0) { q = charge; charge = null; L.go('jump', { to: q.to, sid: q.sid }); } }
    X.step(dt, { at: node.id, fight: E.length > 0, burn: burn });
    if (low) for (i = 0; i < lit.length; i++) { if (lit[i] > 0 && node.lights[i] <= 0) { q = O.CITY[i]; e = O.gy(q[0], q[1]); F.boom(q[0], e + 30, q[1], 60, '#ff7a3c'); F.ring(q[0], e + 20, q[1], 620, '#ffb08a', 1.4); L.audio.play('big', 1, 0.7); H.shake = Math.min(1, H.shake + 0.35); } lit[i] = node.lights[i]; }
    H.pump();
    if (S.phase === 'won') { end += dt; if (end > 2.9) L.go('over'); } else if (S.phase !== 'play') L.go('over');
  };
  function pickTarget(cyc) {
    var i, b = null, bs = 1e9, s, p; if (cyc && tgt && E.length > 1) { tgt = E[(E.indexOf(tgt) + 1) % E.length]; L.audio.play('ui'); return; }
    for (i = 0; i < E.length; i++) { p = L.toCam(E[i].x, E[i].y, E[i].z); s = L.len(p.x, p.y, p.z) * (p.z > 0 ? 1 + Math.sqrt(p.x * p.x + p.y * p.y) / (p.z + 1) : 3.5) * (E[i].sg === 'wait' ? 6 : 1); if (s < bs) { bs = s; b = E[i]; } } tgt = b;
  }
  Z.jumpTo = function (id, sid) { charge = { to: id, sid: sid, t: E.length ? 3 : 0.5, m: E.length ? 3 : 0.5 }; };
  L.drawStation = function (p, tm, guide) {
    var b = {}, k, q, x, a = tm * 0.12; if (L.toCam(p.x, p.y, p.z).z < 5) return;
    basisFrom(b, Math.sin(a), 0, Math.cos(a), 0); /* wirujaca stacja, pochylona ku graczowi, zeby bylo widac pierscien */
    var v = [['rx', 'ry', 'rz'], ['ux', 'uy', 'uz'], ['fx', 'fy', 'fz']], n, m; for (k = 0; k < 3; k++) { n = v[k]; q = b[n[1]]; x = b[n[2]]; b[n[1]] = m = q * 0.891 + x * 0.454; b[n[2]] = x * 0.891 - q * 0.454; q = b[n[0]]; b[n[0]] = q * 0.985 + m * 0.174; b[n[1]] = m * 0.985 - q * 0.174; }
    L.drawModel(L.models.stacja, p.x, p.y, p.z, b, p.s || 130, 0, 0, 1, L.lightCam(LIGHT));
    if (!guide) return; L.add(); /* swiatla podejscia */
    for (k = 0; k < 7; k++) for (x = -1; x <= 1; x += 2) { q = L.toCam(p.x + x * (34 + k * 7), p.y - 26 - k * 5, p.z - 90 - k * 48); if (q.z > 20) L.glow(q.sx, q.sy, 9 / q.z * V.f, '#4fd2ff', (tm * 1.6 + k / 7) % 1 < 0.3 ? 1 : 0.28, false); } L.norm();
  };
  var SC = { oruna: '#ffb27a', sellen: '#8fc8ff', talweg: '#9fd0ff', karbon: '#ff9a78' }; /* barwa poswiaty slonca: przez powietrze planety */
  /* ile slonca zaslaniaja statki, stacja i planeta */
  function shade() {
    var i, e, p, v = 0; for (i = 0; i < E.length; i++) { e = E[i]; if (e.zz > 5) { p = L.toCam(e.x, e.y, e.z); if (p.z > 5) v = Math.max(v, L.sky.cover(p.sx, p.sy, T[e.k].sc * 0.8 / p.z * V.f)); } }
    if (st) { p = L.toCam(st.x, st.y, st.z); if (p.z > 20) v = Math.max(v, 0.6 * L.sky.cover(p.sx, p.sy, 60 / p.z * V.f)); } if (node.t === 'base') { p = L.toCam(260, -820, 5200); if (p.z > 300) v = Math.max(v, L.sky.cover(p.sx, p.sy, V.f * 2250 / Math.sqrt(p.x * p.x + p.y * p.y + p.z * p.z - 2250 * 2250))); }
    return v;
  }
  /* w pustej przestrzeni widac z daleka planete, do ktorej leciala eskadra */
  function far(n, tm) {
    var p, o; if (!n.k) return; p = L.toCam(P.x - 2300, P.y + 900, P.z + 5200); if (p.z < 300) return; var x = p.sx, y = p.sy, r = V.f * 520 / p.z; o = L.dirCam(0, 1, 0); L.drawPlanet(n.k, x, y, r, Math.atan2(o.x, o.y), null, false, tm, false);
  }
  L.backdrop = function (n, tm, big) {
    L.drawSky(0, L.sky.of(n), 1, n && n.t === 'world'); L.drawSun(SUN.x, SUN.y, SUN.z, 0.034, tm, n && SC[n.k]); if (!n || n.t === 'dock') return; if (n.t === 'world') { O.draw(n, tm, burn); return; }
    if (n.t === 'void') { far(n, tm); return; }
    var p = L.toCam(260, -820, 5200); if (p.z > 300 && n.t === 'base' && n.stage > 1) { L.blast.wreck(p.sx, p.sy, V.f * 2250 / p.z, tm); return; }
    if (p.z > 300) { var d = L.len(p.x, p.y, p.z), r = V.f * 2250 / Math.sqrt(d * d - 2250 * 2250) * Math.min(1.25, d / p.z); var o = L.dirCam(0, 1, 0), ro = Math.atan2(o.x, o.y); L.toCam(260, -820, 5200); L.drawPlanet(n.k, L.pt.sx, L.pt.sy, r, ro, n.lights, n.dim, tm, true); }
  };
  var SORT = function (a, b) { return b.zz - a.zz; };
  Z.draw = function () {
    var c = L.ctx, i, e, p, q, w, u = V.u, S = L.S; setCam(); L.backdrop(node, t); if (st) L.drawStation(st, t, true);
    /* pyl daje wrazenie predkosci */
    c.strokeStyle = '#8fb4d8'; c.lineWidth = Math.max(0.8, u * 0.8); c.globalAlpha = 0.5; c.beginPath(); q = P.sp * 0.045;
    for (i = 0; i < DUST.length; i++) { e = DUST[i]; p = L.toCam(e[0], e[1], e[2]); if (p.z < 12) continue; var ax = p.sx, ay = p.sy; p = L.toCam(e[0] + P.fx * q, e[1] + P.fy * q, e[2] + P.fz * q); c.moveTo(ax, ay); c.lineTo(p.sx + 0.7, p.sy); } c.stroke(); c.globalAlpha = 1;
    if (low) for (i = 0; i < E.length; i++) { e = E[i]; if (e.sg) { O.shadow(e.x, e.y, e.z, T[e.k].sc * 2.2); if (e.sg === 'charge') O.beam(e.x, e.y - T[e.k].sc * 0.5, e.z, e.bx, e.bz, Math.min(0.99, 1 - e.ct / 1.9), t); else if (e.sg === 'beam') O.beam(e.x, e.y - T[e.k].sc * 0.5, e.z, e.bx, e.bz, 1, t); } }
    var all = E.concat(Z.mines, W), lt = L.lightCam(LIGHT), lx = lt.x, ly = lt.y, lz = lt.z, lc = { x: lx, y: ly, z: lz };
    for (i = 0; i < all.length; i++) all[i].zz = L.toCam(all[i].x, all[i].y, all[i].z).z; all.sort(SORT);
    for (i = 0; i < all.length; i++) {
      e = all[i]; if (e.zz < 5) continue;
      if (e.k === 'mina') { basisFrom(e.b, Math.sin(e.ph), 0.3, Math.cos(e.ph), e.ph); L.drawModel(L.models.mina, e.x, e.y, e.z, e.b, 9, 0, 0, 1, lc); continue; }
      var d = T[e.k], fl = e.w;
      if (d.sc / e.zz * V.f < 2.4) { p = L.toCam(e.x, e.y, e.z); L.add(); L.glow(p.sx, p.sy, 4 * u, d.col, e.a * 0.9, false); L.norm(); }
      else { p = L.toCam(e.x, e.y, e.z); q = d.sc / e.zz * V.f; if (q < 90 * u) { c.globalAlpha = 1; L.glow(p.sx, p.sy, q * 2.3, '#05060f', e.a * 0.55, true); L.add(); L.glow(p.sx, p.sy, q * 1.9, d.col, e.a * 0.5, true); L.norm(); } L.drawModel(L.models[e.k], e.x, e.y, e.z, e.b, d.sc, fl, e.fl, e.a, lc); q = P.sp * 0.045; }
      if (e.sq > 0) { p = L.toCam(e.x + e.b.fx * d.sc * 1.3, e.y + e.b.fy * d.sc * 1.3, e.z + e.b.fz * d.sc * 1.3); if (p.z > 5) { q = Math.min(1, e.sq / LAD) * (e.sn >= WIR ? 0.4 : 1); w = d.sc / p.z * V.f; L.add(); L.glow(p.sx, p.sy, w * (0.5 + 1.1 * q), d.col, 0.75 * q, true); L.glow(p.sx, p.sy, w * (0.16 + 0.34 * q) * (1 + 0.12 * Math.sin(t * 40)), '#f6ecff', q, false); L.norm(); } }
      if (e.ping > 0) { p = L.toCam(e.x, e.y, e.z); c.globalAlpha = e.ping; c.strokeStyle = d.col; c.lineWidth = 2 * u; c.beginPath(); c.arc(p.sx, p.sy, d.sc * 1.5 / p.z * V.f, 0, L.TAU); c.stroke(); c.globalAlpha = 1; }
    }
    F.bolts(B);
    for (i = 0; i < EB.length; i++) { e = EB[i]; p = L.toCam(e.x, e.y, e.z); if (p.z < 5) continue; F.shot(p.sx, p.sy, Math.max(3 * u, 9 / p.z * V.f), e.c, 0.75 + 0.25 * Math.sin(t * 30 + i)); }
    for (i = 0; i < FL.length; i++) { e = FL[i]; p = L.toCam(e.x, e.y, e.z); if (p.z < 5) continue; q = Math.max(6 * u, 26 / p.z * V.f) * (1 + 0.25 * Math.sin(t * 24)); L.glow(p.sx, p.sy, q * 3, C.acc, 0.7, true); L.glow(p.sx, p.sy, q, '#a8ecff', 1, false); }
    L.norm(); F.draw();
    if (arr > 0) { c.globalAlpha = arr * arr; c.fillStyle = '#d8f2ff'; c.fillRect(0, 0, V.W, V.H); c.globalAlpha = 1; }
    if (dying) { c.globalAlpha = L.clamp(dying / 2, 0, 1); c.fillStyle = '#1a0508'; c.fillRect(0, 0, V.W, V.H); c.globalAlpha = 1; L.text(L.t('died'), V.W / 2, V.H * 0.42, 22, C.red, 'center', 700); return; }
    /* HUD */
    var fix = low && !E.length && X.fixing(node); if (low && (E.length || fix)) O.marks(node, burn, t, E.length > 0); if (L.q.sky) L.sky.flare(shade()); H.vignette(); H.cockpit(P.sx, tgt && T[tgt.k].wings ? tgt.open ? 1 : 2 : 0, tgt); target(); if (low) O.panel(node, burn, t, stg === 1 && !fix && E.length ? escort() : fix || !E.length || !stg ? L.t(fix ? 'fixing' : 'lights') : bases(), fix); H.reticle(V.cx, V.cy, heat, !!tgt && tgt.lock, hot);
    H.radar(blips().concat(E, Z.mines)); H.bars(); H.flares(V.sl + 14 * u, V.st + 71 * u, S.flares, X.max('flares')); H.zones('flare');
    H.drawMsgs(V.st + (V.portrait ? 74 : 54) * u); H.drawHint(H.hintK === 'h_siege' || H.hintK === 'h_cmd1' || H.hintK === 'h_cmd2' ? V.st + (V.portrait ? 150 : 108) * u : V.H * (V.portrait ? 0.6 : 0.7));
    if (charge) { q = 150 * u; c.fillStyle = 'rgba(8,10,22,0.8)'; c.fillRect(V.cx - q / 2, V.cy + 44 * u, q, 7 * u); c.fillStyle = C.acc; c.fillRect(V.cx - q / 2, V.cy + 44 * u, q * (1 - charge.t / charge.m), 7 * u); L.text(L.t('charge'), V.cx, V.cy + 60 * u, 11, C.acc, 'center', 700); }
    var bw = 128 * u, by = V.cy + 42 * u;
    if (cleared && !charge) {
      if (node.t === 'base' && node.stage === 1 && (L.ui.button('raid', V.W / 2 - bw / 2, by, bw, 36 * u, L.t('raid'), { main: true, size: 15 }) || I.act)) L.go('surface', {});
      if (node.t === 'dock' && node.hp > 0 && (L.ui.button('dock', V.W / 2 - bw / 2, by, bw, 36 * u, L.t('dock'), { main: true, size: 15 }) || I.act)) L.go('dock', {});
    }
    if (H.topBtns(L.t('map'))) { if (!L.opt.seen.map) { L.opt.seen.map = true; L.saveOpt(); } L.go('map', { from: 'space' }); }
  };
  Z.resume = function () {
    if (node.t === 'void') { var sw = X.swarm(node.sid); if (sw && sw.at !== X.VOID) { E = []; cmd = -1; cleared = true; H.msg(L.t('e_gone'), C.foe, 4); } } /* za dlugo na mapie: eskadra poleciala dalej */
    /* gdy gracz patrzyl na mape, roj mogl odleciec */
    var i, j, l = X.swarmsAt(node.id), ok; for (i = E.length - 1; i >= 0; i--) { if (E[i].sid < 0) continue; ok = false; for (j = 0; j < l.length; j++) if (l[j].id === E[i].sid) ok = true; if (!ok) { delete seen[E[i].sid]; E.splice(i, 1); } }
    lit = low ? node.lights.slice() : []; I.flight = true; L.audio.mood = E.length ? 'combat' : 'map'; };
  Z.alive = function () { return !!node && node === (L.S && X.node(L.S.loc)) && !dying; };
  Z.kill = function () { node = null; Z.mines = []; E = []; };
  /* miasta na radarze; palone mruga na czerwono */
  function blips() { var i, a = []; if (low) for (i = 0; i < node.lights.length; i++) if (node.lights[i] > 0) a.push({ city: true, x: O.CITY[i][0], y: -O.G, z: O.CITY[i][1], rc: burn[i] > 0 && Math.sin(t * 16) > 0 ? C.red : C.city }); return a; }
  function target() {
    if (!tgt) return; var c = L.ctx, u = V.u, p = L.toCam(tgt.x, tgt.y, tgt.z), d = T[tgt.k], r, a, x, y, m = 26 * u, dist = tgt.dist || 0; tgt.lock = false;
    if (p.z > 5 && p.sx > m && p.sx < V.W - m && p.sy > m && p.sy < V.H - m) {
      x = p.sx; y = p.sy; r = Math.max(13 * u, d.sc * 1.9 / p.z * V.f); c.globalAlpha = 0.9; c.strokeStyle = d.col; c.lineWidth = 1.3 * u; c.beginPath();
      for (a = 0; a < 4; a++) { var sx = a % 2 ? 1 : -1, sy = a > 1 ? 1 : -1, g = r * 0.4; c.moveTo(x + sx * r, y + sy * (r - g)); c.lineTo(x + sx * r, y + sy * r); c.lineTo(x + sx * (r - g), y + sy * r); } c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.2)'; c.fillRect(x - r, y + r + 4 * u, r * 2, 2.6 * u); c.fillStyle = d.col; c.fillRect(x - r, y + r + 4 * u, r * 2 * L.clamp(tgt.hp / tgt.max, 0, 1), 2.6 * u);
      L.text(Math.round(dist), x + r + 5 * u, y - r + 3 * u, 9, d.col, 'left', 700);
      if (dist < 1150) { var l = lead(tgt); p = L.toCam(l.x, l.y, l.z); if (p.z > 5) { r = 5 * u; a = Math.sqrt(Math.pow(p.sx - V.cx, 2) + Math.pow(p.sy - V.cy, 2)); tgt.lock = a < 0.11 * V.f; c.strokeStyle = c.fillStyle = tgt.lock ? C.acc : C.ink; c.beginPath(); c.moveTo(p.sx, p.sy - r); c.lineTo(p.sx + r, p.sy); c.lineTo(p.sx, p.sy + r); c.lineTo(p.sx - r, p.sy); c.closePath(); if (tgt.lock) c.fill(); else c.stroke(); } }
    } else { /* strzalka do celu poza ekranem */
      a = Math.atan2(-p.y, p.x); r = Math.min(V.W, V.H) * 0.27; x = V.cx + Math.cos(a) * r; y = V.cy + Math.sin(a) * r; c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = d.col; c.beginPath(); c.moveTo(12 * u, 0); c.lineTo(-4 * u, -8 * u); c.lineTo(0, 0); c.lineTo(-4 * u, 8 * u); c.closePath(); c.fill(); c.restore();
    }
    c.globalAlpha = 1; x = V.W / 2 - (V.portrait ? 0 : 10 * u); L.text(L.t('m_' + tgt.k), x, V.st + (V.portrait ? 50 : 17) * u, 13, d.col, 'center', 700);
    if (d.wings) { if (!tgt.open) L.text(L.t('closed'), x, V.st + (V.portrait ? 63 : 32) * u, 10, C.en, 'center', 700); else if (tgt.sg) L.text(L.t('opened'), x, V.st + (V.portrait ? 63 : 32) * u, 10, Math.sin(t * 14) > 0 ? C.acc : C.ink, 'center', 700); else if (d.boss) { a = 130 * u; c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(x - a / 2, V.st + 30 * u, a, 4 * u); c.fillStyle = d.col; c.fillRect(x - a / 2, V.st + 30 * u, a * tgt.hp / tgt.max, 4 * u); } }
  }
})(window.L);

/* Nalot: niski lot nad baza wroga, bomby na reaktory.
   Zasady gry (trafienia, ruch, cele) licza sie na plaskim gruncie: x w bok, y w gore, z do przodu.
   Dopiero przy rysowaniu swiat jest wyginany (bend): dolina zwija sie w skrecona rure, prezy sie i otwiera.
   Dzieki temu wyglad moze szalec, a trudnosc i czas misji zostaja takie same. */
(function (L) {
  'use strict';
  var V = L.view, C = L.col, I = L.inp, H = L.hud, F = L.fx, X = L.sim, cam = L.cam, M = L.models, W = L.blast;
  var Z = L.scenes.surface = {}, R = null, node = null, rows = {}, pal = null, LIGHT = { x: -0.5, y: 0.75, z: -0.42 }, LT2 = { x: 0, y: 0, z: 0 }, UPB = {};
  var FAR = 1300, GR = 130, BV = 1000;
  /* ---------- wygiety swiat ---------- */
  var bp = L.bp, RT = 260, XS = 285, PER = 3200, NEON = ['#2fd6ff', '#4f8dff', '#a45cff', '#ff4fc0', '#ff6a4a', '#ffb03a'], ST = [];
  /* zwiniecie w miejscu z: 0 plasko, 1 zamknieta rura o promieniu RT */
  function curl(z) {
    var u = (z - 700) / PER, k = 0, q; if (u > 0) { u -= Math.floor(u);
    k = u < 0.22 ? L.smooth(0, 0.22, u) : u < 0.5 ? 1 : u < 0.62 ? 1 - 0.68 * L.smooth(0.5, 0.62, u) : u < 0.72 ? 0.32 : u < 0.82 ? 0.32 + 0.68 * L.smooth(0.72, 0.82, u) : u < 0.91 ? 1 : 1 - L.smooth(0.91, 1, u); }
    if (R.out) { q = L.smooth(0, 0.7, R.out) * L.smooth(R.zo + 420, R.zo + 1000, z); if (q > k) k = q; } return k; /* w ucieczce rura juz sie nie otwiera: ciagnie sie zamknieta az do wylotu */
  }
  Z.curl = curl;
  /* kat na obwodzie. Pas, po ktorym lata gracz, zachowuje skale; brzegi sa rozciagniete tak, zeby rura sie domknela */
  function ang(x, k) { var a = Math.abs(x), q = k / RT; a = a <= XS ? a * q : XS * q + (a - XS) * q * (1 + 0.834 * k * k); return x < 0 ? -a : a; }
  function lift(z) { var i, e, d, s = 0; for (i = 0; i < R.rip.length; i++) { e = R.rip[i]; d = (Math.abs(z - e.z) - e.t * 620) / 85; if (d > -2.5 && d < 2.5) s += 13 * Math.exp(-d * d) * (1 - e.t / 1.6); } return s; } /* wybuch reaktora przebiega rura jak dreszcz */
  function tilt(x, z) { var k = curl(z), d = z - cam.z; return (k > 0.004 ? ang(x, k) - ang(cam.x, k) : 0) + (d > 0 ? R.tw * d * d : 0); }
  function bend(x, y, z) {
    var k = curl(z), d = z - cam.z, q, r, a, X, Y; if (R.rip.length && y < 120) y += lift(z) * (1 - Math.max(0, y) / 120);
    if (k > 0.004) { r = RT / k; if (y > r * 1.9) y = r * 1.9; a = ang(x, k) - ang(cam.x, k); X = (r - y) * Math.sin(a); Y = r - (r - y) * Math.cos(a); } else { X = x - cam.x; Y = y; }
    if (d > 0) { q = d * d; if (R.tw) { a = R.tw * q; r = Math.sin(a); a = Math.cos(a); k = X; X = k * a - (Y - RT) * r; Y = RT + k * r + (Y - RT) * a; } X += R.kx * q; Y += R.ky * q; }
    bp.x = cam.x + X; bp.y = Y; bp.z = z;
  }
  Z.bend = bend;
  function inBend(f, a) { L.bend = bend; try { f(a); } finally { L.bend = null; } } /* poza nalotem swiat jest prosty, nawet po bledzie */
  /* luki, skret i przechyl zmieniaja sie plynnie z droga; na starcie i przed wylotem sa proste */
  function shape() { var g = L.smooth(250, 1100, R.z) * (1 - L.smooth(1, 2.7, R.out)), a = R.z; R.kx = g * 2.1e-4 * Math.sin(a / 430); R.ky = g * 1.2e-4 * Math.sin(a / 610 + 0.5); R.tw = g * 5.2e-7 * Math.sin(a / 760 - 0.4); R.rl = R.sx * 0.3 * (1 - 0.7 * L.smooth(1, 2.6, R.out)) - R.kx * 620; }
  function turned(b, A) { var s = Math.sin(A), c = Math.cos(A), t = turned.b; t.rx = b.rx * c - b.ry * s; t.ry = b.rx * s + b.ry * c; t.rz = b.rz; t.ux = b.ux * c - b.uy * s; t.uy = b.ux * s + b.uy * c; t.uz = b.uz; t.fx = b.fx * c - b.fy * s; t.fy = b.fx * s + b.fy * c; t.fz = b.fz; return t; }
  turned.b = {};
  function noise(x, z) { return L.fbm(x * 0.0062 + 31, 7.3, z * 0.0062, 2); }
  function ground(x, z) { var a = Math.abs(x); return noise(x, z) * 46 - 8 + L.smooth(230, 520, a) * 190 * (0.6 + 0.8 * L.noise3(x * 0.004, 3, z * 0.007)); }
  Z.ground = ground;
  function makePal() {
    var i, j, k; pal = [[], [], []]; /* skala, zyly, grunt w blasku ognia */
    for (k = 0; k < 3; k++) for (i = 0; i <= 24; i++) { pal[k][i] = []; for (j = 0; j < 8; j++) { var f = Math.pow(1 - i / 24, 1.25), s = 0.35 + j / 7 * 0.95, b = k ? [156, 96, 70] : [92, 106, 130]; if (k === 2) { s = j / 7; b = [(92 + (255 - 92) * s) * (0.62 + 0.5 * s), (92 + (150 - 92) * s) * (0.6 + 0.48 * s), (104 + (66 - 104) * s) * (0.62 + 0.4 * s)]; s = 1; }
      pal[k][i][j] = 'rgb(' + Math.min(255, Math.round(24 + (b[0] * s - 24) * f)) + ',' + Math.round(22 + (b[1] * s - 22) * f) + ',' + Math.round(34 + (b[2] * s - 34) * f) + ')'; } }
  }
  function add(k, x, z, o) { var e = { k: k, x: x, z: z, y: ground(x, z) - 3, hp: k === 'reaktor' ? 60 : 20, cd: L.rand(0.5, 1.6), b: {}, fl: 0, ph: Math.random() * 9 }, q; for (q in o) e[q] = o[q]; L.basisFrom(e.b, Math.sin(e.ph), 0, Math.cos(e.ph), 0); R.objs.push(e); return e; }
  function populate() {
    var n = L.S.night;
    while (R.gen < (R.out ? Math.min(R.z + FAR + 200, R.ez - 300) : R.z + FAR + 200)) {
      var z = R.gen, k = R.n++;
      if (k % 2 === 0) add('reaktor', L.rand(-170, 170), z);
      else { add('wieza', L.rand(-200, 200), z); if (n > 2 && Math.random() < 0.5) add('wieza', L.rand(-200, 200), z + 60); }
      if (R.out) { R.gen += 150; continue; }
      if (k > 2 && k % 4 === 3) add('bariera', 0, z + 80, { y: L.rand(34, 92), hp: 1e9, sl: L.rand(-0.09, 0.09) });
      if (k > 1 && Math.random() < 0.25 + n * 0.06) add('grot', L.rand(-150, 150), z + 120, { y: L.rand(60, 120), air: true, x0: 0 });
      R.gen += Math.max(120, 175 - n * 5);
    }
  }
  Z.enter = function () {
    node = X.node(L.S.loc); R = { x: 0, y: 105, z: 0, sx: 0, sy: 0, sp: 128, t: 0, objs: [], bombs: [], B: [], EB: [], cd: 0, bcd: 0, heat: 0, hot: false, gen: 480, n: 0, out: 0, dying: 0, inv: 1.5, side: 1, q: [], lt: [], D: [], rg: [], arc: [], slow: 0, er: 0, cin: 0, fin: false, zo: 0, ez: 1e9, ex: 0, kx: 0, ky: 0, tw: 0, rl: 0, fv: 0, rip: [], told: false };
    Z.R = R; rows = {}; F.reset(); F.hor = true; if (!pal) makePal(); L.pl.inv = 1.5; H.hintK = null; W.warm(); L.audio.more(); L.audio.mood = 'base'; L.audio.play('arrive'); H.msg(L.t('raidTip'), C.acc, 4); L.basisFrom(UPB, 0, 0, 1, 0);
  };
  Z.leave = function () { I.flight = false; };
  Z.resume = function () { I.flight = true; L.audio.mood = 'base'; };
  function hurt(d) { if (R.out) return; if (L.hurtPlayer(d) === 'dead') { R.dying = 0.001; L.audio.play('big'); H.shake = 1; } }
  function reactor(e) {
    var i, o, d, nx = null, bd = 1e9, y = e.y + 30; e.k = 'wrak'; R.rip.push({ z: e.z, t: 0 }); if (R.rip.length > 2) R.rip.shift(); e.hp = 1e9; blow(e, 1, 14, true); F.boom(e.x, y, e.z, 30, '#ff9a3c', true); F.burst(e.x, y, e.z, 26, 130, 1.4, 7, ['#ff7a3c', '#ffd24a', '#dfe9f2']); L.audio.play('big', 0.9); if (R.out) return;
    H.shake = Math.min(1, H.shake + 0.6); H.flash = 0.5; H.flashCol = '#ffb066'; node.left--; L.S.score += 300; later(0.22, function () { F.boom(e.x + L.rand(-20, 20), y + 46, e.z, 17, '#ffb04a', true); L.audio.play('boom', 0.7, 0.8); });
    for (i = 0; i < R.objs.length; i++) { o = R.objs[i]; d = L.len(o.x - e.x, 0, o.z - e.z); if (o.k === 'wieza' && !o.dead && d < 135) { arc(e, o); later(0.16 + d / 420, toll(o)); } else if (o.k === 'reaktor' && o.z > e.z + 20 && d < 560 && d < bd) { bd = d; nx = o; } }
    if (nx) { arc(e, nx); for (i = 1; i < 5; i++) later(i * 0.13, fuse(e, nx, i / 5.5)); } /* ogien biegnie przewodem w strone nastepnego reaktora */
    if (node.left <= 0) { /* wynik zapisany od razu: reszta to juz tylko widowisko, ktore mozna pominac */
      node.left = 0; R.out = 0.001; R.zo = R.z; R.ez = R.z + 2400; R.slow = 0.95; R.EB = []; for (i = 0; i < R.objs.length; i++) if (R.objs[i].k === 'bariera') R.objs[i].dead = true; X.raidDone(node); X.save(); H.msgs = []; H.msg(L.t('raidOut'), C.acc, 4);
    }
  }
  function toll(o) { return function () { if (!o.dead) hit(o, 999); }; }
  function fuse(a, b, k) { return function () { var x = L.lerp(a.x, b.x, k), z = L.lerp(a.z, b.z, k); fire(x, z, 0.2); lamp(x, z, 130, 0.8, 0.5); F.burst(x, ground(x, z) + 8, z, 6, 70, 0.5, 4, ['#ffd24a', '#ff7a3c']); L.audio.play('hit', 0.5, 0.6); }; }
  function later(t, f) { R.q.push({ t: t, f: f }); }
  function lamp(x, z, r, i, l) { R.lt.push({ x: x, z: z, r: r, i: i, l: l, m: l }); if (R.lt.length > 6) R.lt.shift(); }
  function arc(a, b) { R.arc.push({ a: a, b: b, l: 0.55 }); }
  function fire(x, z, sc, p) { add('ogien', x, z, { hp: 1e9, t: 0, sc: sc, s: Math.random() * 6, p: p }); }
  function chips(x, y, z, n, sp) { var a, s; n = Math.ceil(n * [0.4, 0.55, 0.8, 1][L.qLevel]); while (n--) { a = Math.random() * L.TAU; s = sp * L.rand(0.3, 1); R.D.push({ x: x, y: y, z: z, vx: Math.cos(a) * s, vy: L.rand(50, 165), vz: Math.sin(a) * s + 30, a: a, w: L.rand(-9, 9), s: L.rand(1.6, 5.5), l: 2.6 }); } while (R.D.length > 70) R.D.shift(); }
  /* caly wybuch na gruncie: ogien, blask na skalach, fala i odlamki */
  function blow(e, sc, n, p) { fire(e.x, e.z, sc, p); lamp(e.x, e.z, 90 + 270 * sc, 0.55 + 0.6 * sc, 0.7 + 0.5 * sc); R.rg.push({ x: e.x, z: e.z, t: 0, l: 0.75 + 0.5 * sc, m: 80 + 260 * sc }); if (R.rg.length > 5) R.rg.shift(); chips(e.x, e.y + 24 * sc + 6, e.z, n, 60 + 70 * sc); }
  /* ucieczka: baza peka i wybucha po obu stronach, droga na wprost zostaje wolna */
  function escape(dt) {
    var o = R.out, i, e, b = null, x, z, s; H.shake = Math.max(H.shake, 0.16 + 0.3 * L.smooth(1, 4.5, o)); R.er -= dt; R.cin -= dt;
    for (i = s = 0; i < R.objs.length; i++) if (R.objs[i].k === 'ogien' && R.objs[i].t < 2.6) s++;
    if (R.er <= 0 && o > 0.35 && R.z + 800 < R.ez && s < [5, 6, 8, 10][L.qLevel]) { R.er = L.lerp(0.34, 0.12, L.clamp(o / 3.5, 0, 1)) * [1.9, 1.5, 1.15, 1][L.qLevel]; s = Math.random() < 0.5 ? -1 : 1; x = L.clamp(R.x + s * L.rand(62, 260), -310, 310); z = R.z + L.rand(300, 780); i = L.rand(0.4, 0.95); blow({ x: x, y: ground(x, z), z: z }, i, 4); L.audio.play('boom', 0.25 + 0.35 * i, L.rand(0.6, 1)); }
    if (R.cin <= 0 && o > 0.5) { R.cin = 0.3; for (i = 0; i < R.objs.length; i++) { e = R.objs[i]; if ((e.k === 'reaktor' || e.k === 'wieza') && !e.dead && e.z > R.z + 190 && e.z < R.z + 640 && (!b || e.z < b.z)) b = e; } if (b) { if (b.k === 'reaktor') reactor(b); else { b.dead = true; blow(b, 0.6, 6); L.audio.play('boom', 0.6); } } }
  }
  function leave() { L.go(node.stage === 2 ? 'space' : 'map', {}); }
  function hit(e, d) { e.hp -= d; e.fl = 1; if (e.hp > 0) { L.audio.play('hit', 0.5); return; } if (e.k === 'reaktor') reactor(e); else { e.dead = true; F.boom(e.x, e.y + (e.air ? 0 : 30), e.z, 15, '#ff6a4a', !e.air); if (e.air) chips(e.x, e.y, e.z, 5, 70); else blow(e, 0.42, 6); L.audio.play('boom', 0.8); L.S.score += e.air ? 100 : 120; } }
  function cy(e) { return e.y + (e.k === 'reaktor' ? 28 : e.k === 'wieza' ? 34 : 0); }
  /* miejsce upadku zagwi, rozwiazane z toru lotu */
  function aimPoint() {
    var t = 0, g = 0, i, x = R.x, z = R.z; for (i = 0; i < 3; i++) { g = ground(x, z); t = (-14 + Math.sqrt(196 + 2 * GR * Math.max(1, R.y - 6 - g))) / GR; x = R.x + R.sx * 50 * t; z = R.z + (R.sp + 105) * t; }
    return { x: x, y: g, z: z };
  }
  Z.aimPoint = aimPoint;
  Z.update = function (dt) { inBend(update, dt); };
  function update(dt) {
    var i, j, e, q, S = L.S, k; I.flight = true; if (R.fin) { if (W.update(dt)) leave(); return; }
    if (R.slow > 0) { R.slow -= dt; dt *= L.lerp(1, 0.3, L.smooth(0, 0.35, R.slow)); } /* ostatni reaktor pada w zwolnionym tempie */
    R.t += dt; L.pl.inv -= dt; shape(); for (i = R.rip.length - 1; i >= 0; i--) { R.rip[i].t += dt; if (R.rip[i].t > 1.6) R.rip.splice(i, 1); }
    if (!R.told && R.z > 330 && !R.out) { R.told = true; H.msg(L.t('raidCurl'), '#a8ecff', 2.6); L.audio.play('rumble', 0.6); }
    for (i = R.q.length - 1; i >= 0; i--) { e = R.q[i]; e.t -= dt; if (e.t <= 0) { R.q.splice(i, 1); e.f(); } }
    for (i = R.lt.length - 1; i >= 0; i--) { R.lt[i].l -= dt; if (R.lt[i].l <= 0) R.lt.splice(i, 1); } for (i = R.arc.length - 1; i >= 0; i--) { R.arc[i].l -= dt; if (R.arc[i].l <= 0) R.arc.splice(i, 1); } for (i = R.rg.length - 1; i >= 0; i--) { R.rg[i].t += dt; if (R.rg[i].t >= R.rg[i].l) R.rg.splice(i, 1); }
    for (i = R.D.length - 1; i >= 0; i--) { e = R.D[i]; e.l -= dt; if (e.l <= 0 || e.z < R.z - 20) { R.D.splice(i, 1); continue; } if (e.st) continue; e.vy -= 150 * dt; e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt; e.a += e.w * dt; if (e.vy < 0 && e.y < 80) { q = ground(e.x, e.z) + 1; if (e.y < q) { e.y = q; if (e.vy < -60) { e.vy *= -0.35; e.vx *= 0.5; e.vz *= 0.5; } else e.st = true; } } }
    if (R.dying) { R.dying += dt; R.y = Math.max(ground(R.x, R.z) + 8, R.y - 50 * dt); R.z += 60 * dt; if (Math.random() < 0.3) F.boom(R.x + L.rand(-30, 30), R.y, R.z + 70, 9, '#ff7a3c'); F.update(dt); setCam(); if (R.dying > 2) { X.loseShip(); L.go(S.phase === 'lost' ? 'over' : 'map', { died: true }); } return; }
    R.sx = L.damp(R.sx, I.x, 8, dt); R.sy = L.damp(R.sy, I.y, 8, dt);
    var bst = I.boost && S.oil > 0.5; if (bst) S.oil = Math.max(0, S.oil - 0.9 * dt);
    R.fv = L.damp(R.fv, R.out ? 0.7 + 1.1 * L.smooth(1, 1.9, R.out) : bst ? 1 : 0.25 * curl(R.z), 3, dt);
    R.sp = L.damp(R.sp, R.out ? L.lerp(245, 1150, L.smooth(1, 2.7, R.out)) : bst ? 215 : 128, R.out ? 4 : 2, dt); R.z += R.sp * dt; /* w ucieczce dopalacz ciagnie sam */
    R.x = L.clamp(R.x + R.sx * 165 * dt, -285, 285); R.y += -R.sy * 95 * dt;
    if (R.out) {
      k = R.out; R.out += dt; for (i = 0; i < 4; i++) if (k < 0.3 + i * 1.3 && R.out >= 0.3 + i * 1.3) L.audio.play('rumble', 0.55 + i * 0.14); escape(dt);
      if (k < 1 && R.out >= 1) { L.audio.play('jump', 1, 0.8); L.audio.play('blast', 0.5, 1.4); H.shake = 1; H.flash = 0.6; H.flashCol = '#7fdcff'; H.msgs = []; H.msg(L.t('raidTurbo'), '#a8ecff', 2.4); }
      k = L.smooth(1, 2.4, R.out); R.x = L.damp(R.x, 0, 2.6 * k, dt); R.y = L.damp(R.y, 236, 2.2 * k, dt); /* autopilot prowadzi srodkiem rury do wylotu */
      if (!R.ex && R.z >= R.ez) { R.ex = 0.001; R.objs = []; R.rg = []; R.arc = []; R.bombs = []; H.shake = 1; L.audio.play('blast', 0.8, 0.8); L.audio.play('arrive', 0.7); } else if (R.ex) R.ex += dt;
      if (R.ex > 1.45 || R.out > 9) { R.fin = true; F.reset(); W.start(node); return; }
      if (R.ex) { setCam(); F.update(dt); return; }
    }
    q = ground(R.x, R.z + 12); if (!R.out) R.y = Math.min(R.y, 175);
    if (R.y < q + 13) { R.y = q + 15; if (L.pl.inv <= 0) { hurt(12); L.pl.inv = 0.7; } }
    populate(); X.regen(dt); setCam();
    R.cd -= dt; R.bcd -= dt; R.heat = Math.max(0, R.heat - (R.hot ? 0.5 : 0.3) * (1 + 0.3 * X.up('cool')) * dt); if (R.hot && R.heat < 0.25) R.hot = false;
    if (I.fire && !R.hot && R.cd <= 0) {
      R.cd = S.sys[1] < 50 ? 0.24 : 0.135; R.side = -R.side; R.heat += 0.062; if (R.heat >= 1) { R.hot = true; L.audio.play('overheat', 0.7); }
      var best = null, ba = L.opt.assist ? 0.12 : 0.03, ax = cam.x + cam.fx * 700, ay = cam.y + cam.fy * 700, az = cam.z + cam.fz * 700;
      for (i = 0; i < R.objs.length; i++) { e = R.objs[i]; if (e.dead || e.hp > 1e6) continue; q = L.toCam(e.x, cy(e), e.z); if (q.z < 50 || q.z > 950) continue; k = Math.sqrt(q.x * q.x + q.y * q.y) / q.z; if (k < ba) { ba = k; best = e; } }
      if (best) { ax = best.x; ay = cy(best); az = best.z; }
      var ox = R.x + 7 * R.side, oy = R.y - 6, oz = R.z + 4, dx = ax - ox, dy = ay - oy, dz = az - oz, l = L.len(dx, dy, dz); R.B.push({ x: ox, y: oy, z: oz, dx: dx / l, dy: dy / l, dz: dz / l, l: 1 }); F.muzzle(R.side); L.audio.play('lance', 0.5);
    }
    if (I.flare && R.bcd <= 0 && !R.out) { R.bcd = 0.42; L.audio.play('flare', 0.7, 0.8); R.bombs.push({ x: R.x, y: R.y - 6, z: R.z, vx: R.sx * 50, vy: -14, vz: R.sp + 105 }); }
    for (i = R.bombs.length - 1; i >= 0; i--) {
      e = R.bombs[i]; e.vy -= GR * dt; e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt; F.part(e.x, e.y, e.z, 0, 8, 0, 0.45, 5, '#3aa0ff', 0);
      if (e.y < ground(e.x, e.z) + 2) { R.bombs.splice(i, 1); F.boom(e.x, e.y + 6, e.z, 20, '#4fd2ff'); L.audio.play('boom'); for (j = 0; j < R.objs.length; j++) { q = R.objs[j]; if (!q.dead && q.hp < 1e6 && !q.air && L.len(q.x - e.x, 0, q.z - e.z) < 62) hit(q, 100); } }
    }
    for (i = R.B.length - 1; i >= 0; i--) {
      var b = R.B[i], st = BV * dt, h = null, hq = 1e9; b.l -= dt;
      for (j = 0; j < R.objs.length; j++) { e = R.objs[j]; if (e.dead || e.hp > 1e6) continue; var rx = e.x - b.x, ry = cy(e) - b.y, rz = e.z - b.z; k = L.clamp(rx * b.dx + ry * b.dy + rz * b.dz, 0, st); q = L.len(rx - b.dx * k, (ry - b.dy * k) * 0.8, rz - b.dz * k); if (q < (e.k === 'reaktor' ? 32 : 21) && k < hq) { h = e; hq = k; } }
      if (h) { F.burst(b.x + b.dx * hq, b.y + b.dy * hq, b.z + b.dz * hq, 5, 60, 0.35, 3, ['#e6fbff', '#4fd2ff']); hit(h, 10 * (1 + 0.25 * X.up('lens'))); R.B.splice(i, 1); continue; }
      b.x += b.dx * st; b.y += b.dy * st; b.z += b.dz * st; if (b.l <= 0 || b.y < ground(b.x, b.z)) R.B.splice(i, 1);
    }
    for (i = R.objs.length - 1; i >= 0; i--) {
      e = R.objs[i]; e.fl = Math.max(0, e.fl - dt * 6); e.ph += dt; q = e.z - R.z;
      if (e.dead || q < -60) { R.objs.splice(i, 1); continue; }
      if (e.air) { e.z -= 70 * dt; e.x += Math.sin(e.ph * 2.1) * 60 * dt; e.y = Math.max(ground(e.x, e.z) + 26, e.y + Math.cos(e.ph * 1.7) * 26 * dt); L.basisFrom(e.b, Math.sin(e.ph * 2.1) * 0.5, 0, -1, 0); if (L.len(e.x - R.x, e.y - R.y, q) < 24) { hurt(14); hit(e, 99); } }
      if (e.k === 'bariera' && q < 6 && q > -14 && !e.done) { e.done = true; if (Math.abs(R.y - sag(e, R.x)) < 9) { hurt(14); H.msg('!', C.red, 0.6); } }
      if (e.k === 'ogien') e.t += dt;
      if ((e.k === 'wieza' || e.air) && !R.out && q > 170 && q < 820) { e.cd -= dt; if (e.cd <= 0) { e.cd = L.rand(1.7, 2.9) / (0.7 + X.dm() * 0.3); var sy = cy(e) + 6, sd = 215, tt = L.len(R.x - e.x, R.y - sy, q) / (sd + R.sp), tx = R.x + R.sx * 80 * tt - e.x + L.rand(-16, 16), ty = R.y - sy + L.rand(-12, 12), tz = -(q - R.sp * tt), tl = L.len(tx, ty, tz); R.EB.push({ x: e.x, y: sy, z: e.z, vx: tx / tl * sd, vy: ty / tl * sd, vz: tz / tl * sd, l: 6 }); L.audio.play('spit', 0.4); } }
    }
    for (i = R.EB.length - 1; i >= 0; i--) { e = R.EB[i]; e.l -= dt; e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt; if (L.len(e.x - R.x, e.y - R.y, e.z - R.z) < 12) { hurt(8); e.l = 0; } if (e.l <= 0 || e.z < R.z - 30) R.EB.splice(i, 1); }
    F.update(dt); if (R.out) return; X.step(dt, { at: -1, fight: false }); H.pump(); if (S.phase !== 'play') L.go('over');
  }
  function sag(e, x) { return e.y + x * e.sl; }
  function setCam() {
    var b = {}, k = H.shake * 4, up = L.smooth(1, 2.6, R.out); L.basisFrom(b, R.sx * 0.3 * (1 - up), (-0.17 - R.sy * 0.2) * (1 - up), 1, 0); /* przed wylotem wzrok idzie na wprost */ var c = Math.cos(R.rl), s = Math.sin(R.rl);
    cam.x = R.x + L.rand(-k, k); cam.y = R.y + L.rand(-k, k); cam.z = R.z; cam.fx = b.fx; cam.fy = b.fy; cam.fz = b.fz;
    cam.rx = b.rx * c - b.ux * s; cam.ry = b.ry * c - b.uy * s; cam.rz = b.rz * c - b.uz * s; cam.ux = b.ux * c + b.rx * s; cam.uy = b.uy * c + b.ry * s; cam.uz = b.uz * c + b.rz * s;
  }
  function row(iz, cz, cx, n) { var a = rows[iz], i; if (a) return a; a = rows[iz] = new Float32Array(n + 1); for (i = 0; i <= n; i++) a[i] = ground((i - n / 2) * cx, iz * cz); return a; }
  Z.onresize = function () { rows = {}; };
  var SXA = new Float32Array(40), SYA = new Float32Array(40), SXB = new Float32Array(40), SYB = new Float32Array(40), OKA = [], OKB = [], SZA = new Float32Array(40), SZB = new Float32Array(40);
  function cap(z) { return L.lerp(420, 54, curl(z)); } /* zbocza doliny splaszczaja sie, zeby zmiescic sie w rurze */
  function proj(iz, h, cz, cx, n, SX, SY, OK, SZ) { var i, z = iz * cz, c = cam, dz0 = z - c.z, top = cap(z); for (i = 0; i <= n; i++) { bend((i - n / 2) * cx, h[i] > top ? top : h[i], z); var dx = bp.x - c.x, dy = bp.y - c.y, zz = dx * c.fx + dy * c.fy + dz0 * c.fz; OK[i] = zz > 1; if (zz < 5) zz = 5; SZ[i] = zz; SX[i] = V.cx + (dx * c.rx + dy * c.ry + dz0 * c.rz) / zz * V.f; SY[i] = V.cy - (dx * c.ux + dy * c.uy + dz0 * c.uz) / zz * V.f; } }
  /* detal gruntu: plyty, kratki, rury i niskie zabudowania; punkty liczone z poprawna perspektywa z czterech rogow pola */
  var PX = 0, PY = 0, PQ = 0, gx = new Float32Array(4), gy = new Float32Array(4), gq = new Float32Array(4);
  function gp(u, v) { var a = (1 - u) * (1 - v) * gq[0], b = u * (1 - v) * gq[1], d = u * v * gq[2], e = (1 - u) * v * gq[3], s = a + b + d + e; PX = (a * gx[0] + b * gx[1] + d * gx[2] + e * gx[3]) / s; PY = (a * gy[0] + b * gy[1] + d * gy[2] + e * gy[3]) / s; PQ = s; }
  var UR = 0, UT = 1, SIDE = 1; /* kierunek od gruntu w ukladzie kamery: w rurze kazde pole ma inny */
  function upOf(x, z) { var A = tilt(x, z), s = Math.sin(A), c = Math.cos(A); UR = c * cam.ry - s * cam.rx; UT = c * cam.uy - s * cam.ux; SIDE = x - cam.x; }
  function gquad(c, u0, v0, u1, v1, up) { var k = (up || 0) * V.f, r = UR * k, t = UT * k; gp(u0, v0); c.moveTo(PX + r * PQ, PY - t * PQ); gp(u1, v0); c.lineTo(PX + r * PQ, PY - t * PQ); gp(u1, v1); c.lineTo(PX + r * PQ, PY - t * PQ); gp(u0, v1); c.lineTo(PX + r * PQ, PY - t * PQ); c.closePath(); }
  function gwall(c, u0, v0, u1, v1, lo, up) { var k = V.f, r = UR * k, t = UT * k, x, y, q; gp(u0, v0); x = PX; y = PY; q = PQ; c.moveTo(x + r * q * lo, y - t * q * lo); c.lineTo(x + r * q * up, y - t * q * up); gp(u1, v1); c.lineTo(PX + r * PQ * up, PY - t * PQ * up); c.lineTo(PX + r * PQ * lo, PY - t * PQ * lo); c.closePath(); }
  function rowDetail(iz, n, hA, hB, cz, fog) {
    var c = L.ctx, d = iz * cz - R.z, a = L.clamp((640 - d) / 260, 0, 1), i, j, k, pass, h, q; if (a <= 0 || d < -cz) return;
    for (pass = 0; pass < 5; pass++) {
      c.beginPath(); q = 0;
      for (j = 0; j < n; j++) {
        if (SZA[j] < 12 || SZA[j + 1] < 12 || Math.max(SXA[j], SXA[j + 1], SXB[j], SXB[j + 1]) < 0 || Math.min(SXA[j], SXA[j + 1], SXB[j], SXB[j + 1]) > V.W || Math.min(SYB[j], SYB[j + 1]) > V.H) continue;
        h = ((iz * 73856093) ^ (j * 19349663 + 83492791)) >>> 0; h = (h ^ (h >>> 13)) >>> 0; k = h % 11; if (Math.abs(hA[j] - hA[j + 1]) > 46) k = 10; /* strome zbocza: sama skala */
        if (pass === 1 && (k < 2 || k > 8)) continue; if (pass > 1 && k > 7) continue;
        gx[0] = SXA[j]; gx[1] = SXA[j + 1]; gx[2] = SXB[j + 1]; gx[3] = SXB[j]; gy[0] = SYA[j]; gy[1] = SYA[j + 1]; gy[2] = SYB[j + 1]; gy[3] = SYB[j]; gq[0] = 1 / SZA[j]; gq[1] = 1 / SZA[j + 1]; gq[2] = 1 / SZB[j + 1]; gq[3] = 1 / SZB[j];
        if (pass === 2 || pass === 3) upOf((j + 0.5 - n / 2) * 1150 / n, (iz + 0.5) * cz);
        if (pass === 0) { if (k === 10) continue; c.moveTo(gx[3], gy[3]); c.lineTo(gx[0], gy[0]); c.lineTo(gx[1], gy[1]); if (k & 1) { gp(0.5, 0); c.moveTo(PX, PY); gp(0.5, 1); c.lineTo(PX, PY); } if (k % 3 === 0) { gp(0, 0.5); c.moveTo(PX, PY); gp(1, 0.5); c.lineTo(PX, PY); } q = 1; }
        else if (pass === 1) { q = 1; if (k < 4) for (i = 0; i < 5; i++) gquad(c, 0.16 + i * 0.14, 0.2, 0.24 + i * 0.14, 0.8); else if (k < 6) { gquad(c, 0.1, 0.12, 0.46, 0.5); gquad(c, 0.58, 0.55, 0.9, 0.88); } else if (k < 8) gquad(c, 0.36, 0, 0.52, 1); else gquad(c, 0.2, 0.2, 0.8, 0.8); }
        else if (pass === 2) { if (k === 6 || k === 7) { gquad(c, 0.4, 0, 0.46, 1, 1.5); q = 1; } else if (k === 4 || k === 5) { gquad(c, 0.14, 0.16, 0.42, 0.46); q = 1; } }
        else if (pass === 3) { if (k < 2 && clear((j + 0.5 - n / 2) * 1150 / n, (iz + 0.5) * cz)) house(c, h, a, fog, GL[j]); }
        else if (k > 1 && k < 6) { q = 1; i = 0.018 + 0.01 * (h >> 5 & 1); gquad(c, 0.92 - i, 0.1 - i, 0.92 + i, 0.1 + i * 1.3); if (h >> 7 & 1) { gquad(c, 0.92 - i, 0.5 - i, 0.92 + i, 0.5 + i * 1.3); gquad(c, 0.92 - i, 0.9 - i, 0.92 + i, 0.9 + i * 1.3); } }
      }
      if (!q) continue; c.globalAlpha = a;
      if (pass === 0) { c.strokeStyle = 'rgba(5,7,14,0.5)'; c.lineWidth = L.clamp(1.1 / Math.max(40, d) * V.f, 0.6, 3); c.stroke(); } else { c.fillStyle = pass === 1 ? 'rgba(5,7,15,0.42)' : pass === 2 ? 'rgba(196,212,236,0.2)' : '#ffbe78'; c.fill(); }
    }
    c.globalAlpha = 1;
  }
  function hsh(a, b, s) { var h = ((a * 73856093) ^ (b * 19349663) ^ (s * 83492791)) >>> 0; h = (h ^ (h >>> 13)) >>> 0; h = (h * 1103 + 12345) >>> 0; return ((h ^ (h >>> 7)) >>> 0) % 997 / 997; }
  function rift(iz, n, cz, k) {
    var c = L.ctx, d = iz * cz - R.z, j, i, h, x, y, q = 0, w, E = rift.e, hi = L.q.hi, zas = hi ? 900 : 520; if (d > zas || d < -cz) return; if (!hi) k *= 0.55; /* rura jest teraz zamknieta az do wylotu: na slabszych mniej pekniec i tylko blisko */ c.beginPath();
    for (j = 0; j < n; j++) {
      if (SZA[j] < 12 || SZA[j + 1] < 12 || Math.max(SXA[j], SXA[j + 1], SXB[j], SXB[j + 1]) < 0 || Math.min(SXA[j], SXA[j + 1], SXB[j], SXB[j + 1]) > V.W || Math.min(SYB[j], SYB[j + 1]) > V.H || hsh(iz, j, 5) > k) continue;
      gx[0] = SXA[j]; gx[1] = SXA[j + 1]; gx[2] = SXB[j + 1]; gx[3] = SXB[j]; gy[0] = SYA[j]; gy[1] = SYA[j + 1]; gy[2] = SYB[j + 1]; gy[3] = SYB[j]; gq[0] = 1 / SZA[j]; gq[1] = 1 / SZA[j + 1]; gq[2] = 1 / SZB[j + 1]; gq[3] = 1 / SZB[j];
      E[0] = hsh(iz, j, 1); E[1] = hsh(iz + 1, j, 1); E[2] = hsh(iz, j, 2); E[3] = hsh(iz, j + 1, 2); gp(0.3 + 0.4 * hsh(iz, j, 3), 0.3 + 0.4 * hsh(iz, j, 4)); x = PX; y = PY;
      for (i = 0; i < 4; i++) { h = E[i]; if (h > 0.66) continue; h = 0.2 + h * 0.9; if (i === 0) gp(h, 0); else if (i === 1) gp(h, 1); else if (i === 2) gp(0, h); else gp(1, h); w = hsh(iz + i, j, 6) - 0.5; c.moveTo(PX, PY); c.lineTo(PX + (x - PX) * 0.3 + (PY - y) * 0.3 * w, PY + (y - PY) * 0.3 - (PX - x) * 0.1 * w); c.lineTo(PX + (x - PX) * 0.62 - (PY - y) * 0.34 * w, PY + (y - PY) * 0.62 + (PX - x) * 0.12 * w); c.lineTo(x, y); q = 1; }
    }
    if (!q) return; w = V.f / Math.max(36, d) * (0.5 + 0.5 * k); h = L.clamp((zas - d) / (hi ? 400 : 200), 0, 1); c.lineJoin = c.lineCap = 'round'; if (L.q.hi && d < 420) { c.globalAlpha = 0.5 * h; c.strokeStyle = '#1a0a08'; c.lineWidth = 5.5 * w; c.stroke(); } L.add(); if (L.q.hi) { c.globalAlpha = 0.13 * h; c.strokeStyle = '#ff5a1e'; c.lineWidth = Math.min(40 * V.u, 15 * w); c.stroke(); } c.globalAlpha = 0.62 * h; c.strokeStyle = '#ff6a22'; c.lineWidth = Math.max(1, 3.6 * w); c.stroke(); c.globalAlpha = h; c.strokeStyle = '#ffd68c'; c.lineWidth = Math.max(0.6, 1.1 * w); c.stroke(); L.norm(); c.lineJoin = 'miter'; c.lineCap = 'butt'; c.beginPath();
  }
  rift.e = [0, 0, 0, 0];
  /* fala uderzeniowa pelznie po nierownym gruncie */
  function waves() {
    var c = L.ctx, i, j, e, p, k, r, a, b, q, w, x, z, n = L.q.hi ? 40 : 16, on; L.add(); c.lineJoin = 'round';
    for (i = 0; i < R.rg.length; i++) {
      e = R.rg[i]; k = e.t / e.l; r = e.m * (1 - (1 - k) * (1 - k) * (1 - k)); k = 1 - k; w = V.f / Math.max(60, e.z - R.z);
      for (b = L.q.hi ? 0 : 2; b < 4; b++) { /* ogon, zar, blask, brzeg */
        if (b < 3) { q = r * [0.72, 0.86, 1, 1][b]; on = false; c.beginPath(); for (j = 0; j <= n; j++) { a = j / n * L.TAU; x = e.x + Math.cos(a) * q; z = e.z + Math.sin(a) * q; p = L.toCam(x, Math.min(ground(x, z), cap(z)) + 3, z); if (p.z < 12) { on = false; continue; } if (on) c.lineTo(p.sx, p.sy); else c.moveTo(p.sx, p.sy); on = true; } }
        c.strokeStyle = ['#ff3a10', '#ff6a24', '#ff8a3c', '#fff0d0'][b]; c.globalAlpha = k * [0.17, 0.2, 0.3, 0.85][b]; c.lineWidth = Math.min([46, 30, 15, 2.2][b] * V.u, Math.max(0.8, [60, 38, 17, 2.4][b] * w * (0.35 + 0.65 * k))); c.stroke(); }
    }
    c.lineJoin = 'miter'; for (i = 0; i < R.arc.length; i++) { e = R.arc[i]; c.beginPath(); on = false; n = 9; for (j = 0; j <= n; j++) { k = j / n; r = j && j < n ? 11 : 0; p = L.toCam(L.lerp(e.a.x, e.b.x, k) + L.rand(-r, r), L.lerp(e.a.y, e.b.y, k) + 34 + Math.sin(k * Math.PI) * 26 + L.rand(-r, r), L.lerp(e.a.z, e.b.z, k)); if (p.z < 12) { on = false; continue; } if (on) c.lineTo(p.sx, p.sy); else c.moveTo(p.sx, p.sy); on = true; }
      k = e.l / 0.55; c.strokeStyle = '#4fd2ff'; c.globalAlpha = k * 0.5; c.lineWidth = 5 * V.u; c.stroke(); c.strokeStyle = '#f2fdff'; c.globalAlpha = k; c.lineWidth = 1.6 * V.u; c.stroke(); }
    L.norm();
  }
  function clear(x, z) { for (var i = 0, e; i < R.objs.length; i++) { e = R.objs[i]; if (!e.air && e.k !== 'bariera' && Math.abs(e.x - x) < 62 && Math.abs(e.z - z) < 58) return false; } return true; } /* nic nie stoi w reaktorze */
  var GL = new Float32Array(40), WP = [];
  function warmP(fog, gl) { var k = L.clamp(Math.round(gl * 5), 1, 5), A = pal[2][fog], N = pal[0][fog]; WP[1] = N[3]; WP[2] = A[L.clamp(k - 1, 0, 7)]; WP[3] = A[k]; WP[6] = A[L.clamp(k + 2, 0, 7)]; return WP; }
  function house(c, h, a, fog, gl) {
    var w = 0.16 + (h >> 4 & 3) * 0.05, l = 0.16 + (h >> 6 & 3) * 0.06, u = 0.3 + (h >> 8 & 3) * 0.1, v = 0.4 + (h >> 10 & 3) * 0.06, up = (5 + (h >> 12 & 7)) * a, s, i, P = gl > 0.2 ? warmP(fog, gl) : pal[0][fog], u0 = u - w, u1 = u + w, v0 = v - l, v1 = v + l;
    gp(u, v); s = SIDE > 0 ? u0 : u1; c.fillStyle = P[1]; c.beginPath(); gwall(c, s, v0, s, v1, 0, up); c.fill(); c.fillStyle = P[2]; c.beginPath(); gwall(c, u0, v0, u1, v0, 0, up); c.fill(); c.fillStyle = P[6]; c.beginPath(); gquad(c, u0, v0, u1, v1, up); c.fill();
    c.fillStyle = P[3]; c.beginPath(); gquad(c, u0 + w * 0.5, v0 + l * 0.5, u1 - w * 0.5, v1 - l * 0.5, up); c.fill();
    c.globalAlpha = a; c.fillStyle = h >> 15 & 1 ? '#ffc98a' : '#9fe4ff'; c.beginPath(); for (i = 0; i < 4; i++) if (h >> (16 + i) & 1) gwall(c, u0 + w * (0.2 + i * 0.45), v0, u0 + w * (0.45 + i * 0.45), v0, up * 0.45, up * 0.72); c.fill(); c.globalAlpha = 1; c.beginPath();
  }
  Z.draw = function () { var f = V.f; if (!R) return; if (R.fin) { draw(); return; } V.f = f * (1 - 0.15 * R.fv); try { inBend(draw); } finally { V.f = f; } }; /* ped rozszerza pole widzenia */
  /* zebra rury i podluzne linie: jeden ksztalt na wiersz, na slabym sprzecie rzadziej i bez poswiaty.
     Podluzne linie to zwezajace sie kliny, bo obrys o stalej grubosci lamal sie blisko kamery w schodki */
  function thick(z, f) { return Math.min(4.5 * V.u, Math.max(0.5, 1.5 / z * V.f)) * f; }
  function rails(c, n, f) {
    var j, x, y, l, a, b; c.beginPath();
    for (j = 1; j < n; j += L.q.hi ? 2 : 4) { if (SZA[j] < 12 || SZB[j] < 12) continue; x = SYB[j] - SYA[j]; y = SXA[j] - SXB[j]; l = Math.sqrt(x * x + y * y); if (l < 0.5) continue; x /= l; y /= l; a = thick(SZA[j], f); b = thick(SZB[j], f); c.moveTo(SXA[j] - x * a, SYA[j] - y * a); c.lineTo(SXB[j] - x * b, SYB[j] - y * b); c.lineTo(SXB[j] + x * b, SYB[j] + y * b); c.lineTo(SXA[j] + x * a, SYA[j] + y * a); } c.fill();
  }
  function ribs(iz, n, cz, k) {
    var c = L.ctx, z = iz * cz, d = z - R.z, hi = L.q.hi, st = hi ? 2 : 3, j, on = false, a = L.clamp((FAR - d) / 500, 0, 1) * L.clamp(k * 3, 0, 1), w, ring = ((iz % st) + st) % st === 0 && d > 12; if (a < 0.03 || d < -cz) return;
    a *= 0.34 + 0.66 * Math.pow(0.5 + 0.5 * Math.sin(z / 95 + R.t * 7), 4); /* impuls pedzi w strone gracza */ w = thick(Math.max(12, d), 2); c.lineJoin = 'round'; c.strokeStyle = c.fillStyle = NEON[((Math.floor(z / 420) % 6) + 6) % 6];
    if (hi) { L.add(); c.globalAlpha = a * 0.28; rails(c, n, 4.5); } c.globalAlpha = a * (hi ? 0.95 : 0.7); rails(c, n, 1);
    if (ring) { c.beginPath(); for (j = 0; j <= n; j++) { if (SZA[j] < 12) { on = false; continue; } if (on) c.lineTo(SXA[j], SYA[j]); else c.moveTo(SXA[j], SYA[j]); on = true; } c.lineWidth = w; c.stroke(); if (hi) { c.globalAlpha = a * 0.28; c.lineWidth = w * 4.5; c.stroke(); } }
    if (hi) L.norm(); c.globalAlpha = 1; c.lineJoin = 'miter';
  }
  /* wyrwany brzeg rury przy wylocie: rozzarzony krag w kolorze ognia */
  function rim(n, d, a) { var c = L.ctx, j, k, on, w = V.f / Math.max(30, d); L.add(); c.lineJoin = 'round'; c.beginPath(); for (j = 0, on = false; j <= n; j++) { if (!OKB[j]) { on = false; continue; } if (on) c.lineTo(SXB[j], SYB[j]); else c.moveTo(SXB[j], SYB[j]); on = true; } for (k = L.q.hi ? 0 : 1; k < 3; k++) { c.globalAlpha = a * [0.2, 0.5, 1][k]; c.strokeStyle = ['#ff5a1e', '#ff9a4a', '#fff0d0'][k]; c.lineWidth = Math.max(1, [60, 20, 5][k] * w); c.stroke(); } c.lineJoin = 'miter'; L.norm(); }
  /* juz na zewnatrz: fala z wnetrza bazy dogania statek i wyprzedza go */
  function sweep() {
    var c = L.ctx, i, z, r, a; L.add(); for (i = 0; i < 2; i++) { z = (R.ex - 0.1 - i * 0.28) * 1500; if (z <= 0) continue; r = V.f * (560 + z * 0.35) / (z + 30); a = L.clamp(z / 120, 0, 1) * L.clamp(1.25 - R.ex * 0.75, 0, 1) * L.clamp(2.6 - r / V.W, 0, 1); if (a <= 0.01) continue;
      if (L.qLevel > 0) { c.globalAlpha = a; c.drawImage(L.wave(i), V.cx - r, V.cy - r, r * 2, r * 2); } c.globalAlpha = a * 0.8; c.strokeStyle = i ? '#bfe6ff' : '#ffd9a8'; c.lineWidth = Math.max(1, 3 * V.u * a); c.beginPath(); c.arc(V.cx, V.cy, r * 0.925, 0, L.TAU); c.stroke(); } L.norm();
  }
  /* smugi pedu: nieruchome punkty, dlugosc zalezy od predkosci */
  function streaks() {
    var c = L.ctx, n = [6, 9, 18, 26][L.qLevel], i, e, z, p, x, y, l = 14 + R.sp * (0.16 + 0.22 * R.fv), on = L.q.hi; if (!ST.length) { var r = L.rng(77); for (i = 0; i < 26; i++) ST.push([(r() * 2 - 1) * 470, 14 + r() * 150, r() * 900]); }
    c.beginPath(); for (i = 0; i < n; i++) { e = ST[i]; z = e[2] - R.z; z = R.z + 24 + z - Math.floor(z / 900) * 900; p = L.toCam(e[0], e[1], z); if (p.z < 10) continue; x = p.sx; y = p.sy; p = L.toCam(e[0], e[1], z + l); c.moveTo(x, y); c.lineTo(p.sx, p.sy); }
    if (on) L.add(); c.strokeStyle = '#a8e4ff'; c.globalAlpha = Math.min(1, 0.3 + 0.35 * R.fv); c.lineWidth = Math.max(0.8, 1.2 * V.u); c.stroke(); L.norm();
  }
  function draw() {
    var c = L.ctx, n = L.q.gw, m = L.q.gd, cz = FAR / m, cx = 1150 / n, i, j, e, p, u = V.u, S = L.S, g, LT, gl, q; if (!R) return; if (R.fin) { W.draw(); if (H.topBtns(L.t('skip'))) leave(); return; } setCam(); L.drawSky(0, 'baza'); g = L.smooth(0.3, 4, R.out); LT = R.lt; var kf = curl(R.z + FAR), kr, mo = R.out ? L.smooth(FAR * 1.35, FAR * 0.5, R.ez - R.z) : 0 /* ile widac juz wylotu */, ngt = 1 - mo;
    /* luna nad horyzontem */
    p = L.dirCam(0, -0.02, 1); L.add(); L.glow(p.sx, p.sy, V.W * (0.7 + 0.25 * g), '#c2452c', (0.5 + 0.5 * g) * ngt, true); if (g > 0) L.glow(p.sx, p.sy, V.W * 0.5, '#ff9a4a', g * (0.7 + 0.2 * Math.sin(R.t * 11)) * ngt, true); L.glow(p.sx - V.W * 0.28, p.sy - V.H * 0.12, V.W * 0.42, '#2a62a8', 0.55, true); L.norm();
    if (kf < 0.97) { c.save(); p = L.toCam(cam.x, cam.y - 0.06 * FAR, R.z + FAR); c.translate(p.sx, p.sy); c.rotate(-R.rl - R.tw * FAR * FAR); c.globalAlpha = 1 - kf; c.fillStyle = 'rgb(24,22,34)'; c.fillRect(-V.W * 1.5, 0, V.W * 3, V.H * 2); c.restore(); }
    if (kf > 0.05) { /* swiatlo na koncu rury */ p = L.toCam(cam.x, Math.min(RT * 1.25, RT / kf), R.z + FAR); L.add(); i = NEON[((Math.floor((R.z + FAR) / 420) % 6) + 6) % 6]; L.glow(p.sx, p.sy, 560 * kf / FAR * V.f, i, 0.9 * ngt, true); L.glow(p.sx, p.sy, 250 * kf / FAR * V.f, i, 0.5 * kf * ngt, false); L.norm(); }
    if (mo > 0) { /* gwiazdy za wylotem: swiatlo bije w oczy, a im blizej, tym bardziej widac samo niebo */ q = Math.max(60, R.ez - R.z); p = L.dirCam(0, 0, 1); L.add(); L.glow(p.sx, p.sy, Math.min(V.W * 1.3, RT * 1.5 / q * V.f), '#8fd0ff', mo * L.clamp(q / 700, 0, 0.95) * (R.ex ? 0 : 1), true); L.glow(p.sx, p.sy, Math.min(V.W * 0.5, RT * 0.5 / q * V.f), '#e6f6ff', mo * L.clamp(q / 900, 0, 0.9) * (R.ex ? 0 : 1), false); L.norm(); }
    var i0 = Math.floor(R.z / cz) - 1, far = Math.min(i0 + m, Math.floor(R.ez / cz)), hA, hB = far >= i0 ? row(far, cz, cx, n) : null, lt = L.lightCam(LIGHT), lc = { x: lt.x, y: lt.y, z: lt.z }, objs = R.objs.slice().sort(function (a, b) { return b.z - a.z; }), oi = 0;
    for (i in rows) if (+i < i0 - 1) delete rows[i];
    if (hB) proj(far, hB, cz, cx, n, SXB, SYB, OKB, SZB); if (hB && mo > 0) rim(n, far * cz - R.z, mo);
    for (i = far - 1; i >= i0; i--) {
      hA = row(i, cz, cx, n); proj(i, hA, cz, cx, n, SXA, SYA, OKA, SZA); var fog = L.clamp(Math.round((i * cz - R.z) / FAR * 24), 0, 24); kr = curl((i + 0.5) * cz);
      for (j = 0; j < n; j++) {
        if (!OKB[j] && !OKB[j + 1]) continue; var x0 = SXA[j], x1 = SXA[j + 1], x2 = SXB[j + 1], x3 = SXB[j], y0 = SYA[j], y1 = SYA[j + 1], y2 = SYB[j + 1], y3 = SYB[j];
        if (Math.max(x0, x1, x2, x3) < 0 || Math.min(x0, x1, x2, x3) > V.W || Math.min(y2, y3, y0, y1) > V.H || Math.max(y2, y3, y0, y1) < 0) continue;
        var sh = L.clamp(Math.round(3.4 + (hA[j] - hA[j + 1]) * -0.055 * (14 / n) + (hB[j] - hA[j]) * 0.05 - (kr > 0.1 ? kr * (1 - Math.cos(ang((j + 0.5 - n / 2) * cx, kr) - ang(cam.x, kr))) * 0.9 : 0)), 0, 7), vein = hA[j] + hB[j + 1] < 12 && hA[j] + hB[j + 1] > 1 ? 1 : 0;
        gl = g * (vein ? 0.75 : 0.28); if (LT.length) { q = (j + 0.5 - n / 2) * cx; for (e = 0; e < LT.length; e++) { p = LT[e]; var ldx = p.x - q, ldz = p.z - (i + 0.5) * cz, lf = 1 - Math.sqrt(ldx * ldx + ldz * ldz) / p.r; if (lf > 0) gl += lf * (0.35 + lf) * p.i * p.l / p.m; } } GL[j] = gl;
        if (gl > 0.07) c.fillStyle = pal[2][Math.round(fog * (1 - 0.5 * Math.min(1, gl)))][L.clamp(Math.round((sh - 3.4) * 0.55 + gl * 6.5), 0, 7)]; else c.fillStyle = pal[vein][fog][sh]; c.beginPath(); c.moveTo(x3 - 0.4, y3 - 0.5); c.lineTo(x2 + 0.4, y2 - 0.5); c.lineTo(x1 + 0.6, y1 + 0.8); c.lineTo(x0 - 0.6, y0 + 0.8); c.closePath(); c.fill();
      }
      if (L.q.tex) rowDetail(i, n, hA, hB, cz, fog); if (R.out > 0.25) rift(i, n, cz, L.smooth(0.2, 2.6, R.out)); if (kr > 0.06) ribs(i, n, cz, kr);
      while (oi < objs.length && objs[oi].z >= i * cz) drawObj(objs[oi++], lc);
      var t; t = SXA; SXA = SXB; SXB = t; t = SYA; SYA = SYB; SYB = t; t = OKA; OKA = OKB; OKB = t; t = SZA; SZA = SZB; SZB = t; hB = hA;
    }
    while (oi < objs.length) drawObj(objs[oi++], lc);
    if (R.ex) sweep(); streaks(); if (R.rg.length || R.arc.length) waves(); if (R.D.length) W.chips(R.D);
    /* znacznik upadku zagwi */
    if (!R.out && !R.dying) {
      e = aimPoint(); p = L.toCam(e.x, e.y + 2, e.z); if (p.z > 10) { var lock = false; for (i = 0; i < R.objs.length; i++) if (R.objs[i].k === 'reaktor' && L.len(R.objs[i].x - e.x, 0, R.objs[i].z - e.z) < 58) lock = true; var r = 46 / p.z * V.f;
        c.save(); c.translate(p.sx, p.sy); c.rotate(-R.rl); c.scale(1, 0.38); c.strokeStyle = lock ? C.ember : 'rgba(160,225,255,0.75)'; c.lineWidth = (lock ? 4 : 2) * u; c.beginPath(); c.arc(0, 0, r * (lock ? 1 + 0.08 * Math.sin(R.t * 18) : 1), 0, L.TAU); c.stroke(); c.beginPath(); c.arc(0, 0, r * 0.22, 0, L.TAU); c.stroke(); c.restore(); }
    }
    F.bolts(R.B);
    for (i = 0; i < R.EB.length; i++) { e = R.EB[i]; p = L.toCam(e.x, e.y, e.z); if (p.z > 5) F.shot(p.sx, p.sy, Math.max(3 * u, 9 / p.z * V.f), '#ff5a4a', 0.9); }
    for (i = 0; i < R.bombs.length; i++) { e = R.bombs[i]; p = L.toCam(e.x, e.y, e.z); if (p.z > 5) L.glow(p.sx, p.sy, Math.max(4 * u, 12 / p.z * V.f), '#7fdcff', 1, false); } L.norm(); F.draw();
    if (g > 0) { /* ogien dogania statek z bokow i z tylu */ L.add(); q = g * (0.75 + 0.25 * Math.sin(R.t * 17)) * (1 - 0.75 * L.smooth(0, 0.8, R.ex)); L.glow(-V.W * 0.06, V.H * 0.8, V.W * 0.42, '#ff6a2a', q, true); L.glow(V.W * 1.06, V.H * 0.8, V.W * 0.42, '#ff6a2a', q, true); L.glow(V.W / 2, V.H * 1.12, V.W * 0.55, '#ffb04a', q * L.smooth(2, 4.6, R.out), true); L.norm(); }
    if (R.dying) { c.globalAlpha = L.clamp(R.dying / 2, 0, 1); c.fillStyle = '#1a0508'; c.fillRect(0, 0, V.W, V.H); c.globalAlpha = 1; L.text(L.t('died'), V.W / 2, V.H * 0.42, 22, C.red, 'center', 700); return; }
    if (R.ex > 0.95) { c.globalAlpha = L.clamp((R.ex - 0.95) / 0.45, 0, 1); c.fillStyle = '#fff1dc'; c.fillRect(0, 0, V.W, V.H); c.globalAlpha = 1; }
    H.vignette(); H.cockpit(R.sx); if (!R.out) H.reticle(V.cx, V.cy, R.heat, false, R.hot); H.bars(true); L.bend = null; radar(); L.bend = bend; H.zones('brand');
    if (R.ex) { /* cisza: juz sie udalo */ } else if (R.out) L.text(L.t('run'), V.W / 2, V.st + (V.portrait ? 50 : 20) * u, 20 + 2 * Math.sin(R.t * 12), Math.sin(R.t * 12) > 0 ? '#ffe9c8' : C.red, 'center', 800); else L.text(L.t('cocoons') + '  ' + (node.total - node.left) + '/' + node.total, V.W / 2, V.st + (V.portrait ? 50 : 18) * u, 14, C.foe, 'center', 700);
    H.drawMsgs(V.st + (V.portrait ? 74 : 44) * u); if (H.topBtns(L.t(R.out ? 'skip' : 'abort'))) { if (R.out) leave(); else { X.save(); L.go('map', {}); } }
  }
  function radar() { var l = [], i, e; for (i = 0; i < R.objs.length; i++) { e = R.objs[i]; if (e.k === 'reaktor') e.rc = '#ffb04a'; else if (e.k === 'wieza' || e.air) e.rc = '#ff5a4a'; else continue; l.push({ x: e.x, y: cam.y, z: e.z, rc: e.rc, big: e.k === 'reaktor' }); } H.radar(l); }
  function drawObj(e, lc) {
    var c = L.ctx, q = e.z - R.z, i, p; if (q < 4 || q > L.q.od) return;
    var a = L.clamp((L.q.od - q) / 200, 0, 1);
    if (e.k === 'ogien') { W.fire(e); return; }
    if (e.k === 'bariera') {
      var kb = curl(e.z), xe = L.lerp(390, 575, kb), nb = kb > 0.03 ? (L.q.hi ? 26 : 12) : 1, xb = []; /* w rurze promien jest obrecza */
      for (i = 0; i <= nb; i++) { p = L.toCam(-xe + 2 * xe * i / nb, sag(e, -xe + 2 * xe * i / nb), e.z); if (p.z < 4) return; xb.push(p.sx, p.sy); }
      L.add(); c.lineJoin = 'round'; for (i = 0; i < 3; i++) { c.globalAlpha = a * [0.16, 0.45, 1][i] * (0.86 + 0.14 * Math.sin(e.ph * 31)); c.strokeStyle = i === 2 ? '#ffe2dc' : '#ff4a3c'; c.lineWidth = Math.max(1, [15, 6, 1.6][i] / q * V.f); c.beginPath(); c.moveTo(xb[0], xb[1]); for (p = 2; p < xb.length; p += 2) c.lineTo(xb[p], xb[p + 1]); c.stroke(); } c.lineJoin = 'miter'; L.norm(); return;
    }
    if (e.k === 'wieza') L.basisFrom(e.b, R.x - e.x, 0, R.z - e.z, 0); /* dziala sledza gracza */
    var A = tilt(e.x, e.z), bs = e.b; if (A > 0.01 || A < -0.01) { bs = turned(e.b, A); i = Math.sin(A); p = Math.cos(A); LT2.x = LIGHT.x * p - LIGHT.y * i; LT2.y = LIGHT.x * i + LIGHT.y * p; LT2.z = LIGHT.z; lc = L.lightCam(LT2); } /* cialo stoi prostopadle do swojego kawalka rury */
    if (e.air) { L.drawModel(M.grot, e.x, e.y, e.z, bs, 15, 0.5, e.fl, a, lc); return; }
    L.drawModel(M[e.k], e.x, e.y, e.z, bs, e.k === 'reaktor' ? 25 : e.k === 'wieza' ? 20 : 25, 0, e.fl, a, lc);
  }
})(window.L);

/* Ekrany: tytul, wstep, mapa, skok, stacja, pauza, ustawienia, pomoc (koniec misji: story.js) */
(function (L) {
  'use strict';
  var V = L.view, C = L.col, I = L.inp, H = L.hud, U = L.ui, X = L.sim, Sc = L.scenes, cam = L.cam;
  function face(yaw, pitch) { var b = {}; L.basisFrom(b, Math.sin(yaw), pitch, Math.cos(yaw), 0); cam.x = cam.y = cam.z = 0; cam.rx = b.rx; cam.ry = b.ry; cam.rz = b.rz; cam.ux = b.ux; cam.uy = b.uy; cam.uz = b.uz; cam.fx = b.fx; cam.fy = b.fy; cam.fz = b.fz; }
  var LIGHT = { x: -0.5, y: 0.6, z: -0.6 };

  /* ---------- tytul ---------- */
  var ti = { t: 0, m: [], ask: false };
  Sc.title = {
    enter: function () { var i; ti.t = 0; ti.ask = false; ti.m = []; for (i = 0; i < 7; i++) ti.m.push({ b: {}, k: i === 0 ? 'bastion' : i > 4 ? 'widmo' : 'grot', x: [0, -46, 46, -84, 84, -120, 120][i], y: [0, 10, 10, -6, -6, 24, 24][i], z: [0, 30, 30, 74, 74, 120, 120][i] }); L.audio.mood = 'menu'; H.clear(); ti.has = !!L.store.get('save') && X.load(); },
    update: function (dt) { ti.t += dt; },
    draw: function () {
      var c = L.ctx, u = V.u, t = ti.t, i, m, W = V.W, Ht = V.H, po = V.portrait;
      face(Math.sin(t * 0.05) * 0.08, 0.02); L.drawSky(0, 'pustka'); L.drawSun(-0.72, 0.3, 0.62, 0.05, t);
      L.drawPlanet('talweg', po ? W * 0.5 : W * 0.86, po ? Ht * 1.04 : Ht * 1.08, Math.min(W, Ht) * (po ? 0.66 : 0.82), -0.15, [100, 100, 100, 100], false, t, true);
      var sx = po ? 0 : 190, sy = po ? 62 : 30, sz = po ? 560 : 470; L.drawStation({ x: sx, y: sy, z: sz, s: po ? 92 : 84 }, t);
      var lc = L.lightCam(LIGHT); lc = { x: lc.x, y: lc.y, z: lc.z };
      for (i = 0; i < ti.m.length; i++) { m = ti.m[i]; var a = (t * 0.045 + 0.3) % 1, x = L.lerp(620, -820, a) + m.x * 0.7 + m.z, y = L.lerp(20, 190, a) + m.y, z = L.lerp(900, 520, a) + m.z; L.basisFrom(m.b, -0.96, 0.11, -0.25, 0.25); L.drawModel(L.models[m.k], x, y, z + m.x * 0.5, m.b, m.k === 'bastion' ? 30 : 15, m.k === 'bastion' ? 0.5 + 0.5 * Math.sin(t * 0.8) : 0.7, 0, 1, lc); }
      /* tytul */
      var tx = po ? W / 2 : V.sl + Math.min(W * 0.36, 210 * u), ty = V.st + (po ? 62 : 54) * u, sz2 = Math.min(50, (po ? W * 0.86 : W * 0.56) / u / 6.9);
      L.add(); L.glow(tx, ty, 150 * u, '#2a6cff', 0.4, true); L.norm(); L.spaced('KORDON', tx, ty, sz2, '#d8f2ff', 6, 800); L.text(L.t('sub'), tx, ty + sz2 * 0.86 * u, 12.5, C.ink, 'center', 600, 0.9);
      var bw = 172 * u, bh = 38 * u, bx = tx - bw / 2, y0 = po ? Ht - 262 * u - V.sb : ty + 56 * u, gp = 8 * u;
      if (L.offline.ph === 'ready' && !L.offline.later) { /* nowa wersja pobrana i zainstalowana: prosba o restart */
        var ul = L.wrap(L.t('updAsk'), bw + 10 * u, 12, 600), uy = y0 + 26 * u + ul.length * 15 * u; L.rr(bx - 16 * u, y0 - 6 * u, bw + 32 * u, uy - y0 + 2 * bh + gp + 18 * u, 10 * u); L.ctx.fillStyle = 'rgba(6,12,22,0.9)'; L.ctx.fill(); L.ctx.strokeStyle = C.line; L.ctx.lineWidth = Math.max(1, u); L.ctx.stroke();
        L.text(L.t('updReady'), tx, y0 + 13 * u, U.fit(L.t('updReady'), 15, bw + 16 * u), C.acc, 'center', 800); ul.forEach(function (s, n) { L.text(s, tx, y0 + (31 + n * 15) * u, 12, C.ink, 'center', 600); });
        if (U.button('upd', bx, uy, bw, bh, L.t('updGo'), { main: true, size: 14, pulse: true })) L.applyUpdate('title'); if (U.button('later', bx, uy + bh + gp, bw, bh, L.t('updLater')) || I.back) L.offline.later = true;
      } else if (ti.ask) {
        L.text(L.t('newConfirm'), tx, y0 + 6 * u, 13, C.ink, 'center', 600);
        if (U.button('yes', bx, y0 + 26 * u, bw, bh, L.t('yes'), { main: true })) { ti.ask = false; begin(); }
        if (U.button('no', bx, y0 + 26 * u + bh + gp, bw, bh, L.t('no')) || I.back) ti.ask = false;
      } else {
        if (ti.has) { if (U.button('cont', bx, y0, bw, bh, L.t('cont'), { main: true, size: 15 })) { X.load(); L.go(L.S.phase === 'won' ? 'over' : 'map', { saved: true }); } y0 += bh + gp; }
        if (U.button('play', bx, y0, bw, bh, L.t('play'), { main: !ti.has, size: ti.has ? 13 : 15 })) { if (ti.has) ti.ask = true; else begin(); } y0 += bh + gp;
        if (U.button('diff', bx, y0, bw, bh, L.t('diff') + ': ' + L.t('diff' + L.opt.diff))) { L.opt.diff = (L.opt.diff + 1) % 3; L.saveOpt(); } y0 += bh + gp;
        if (U.button('set', bx, y0, bw / 2 - gp / 2, bh, L.t('settings'), { size: 10.5 })) L.go('settings', { back: 'title' });
        if (U.button('help', bx + bw / 2 + gp / 2, y0, bw / 2 - gp / 2, bh, L.t('help'), { size: 10.5 })) L.go('help', { back: 'title' });
      }
      var best = L.store.get('best'), fy = Ht - V.sb - 11 * u; if (best && !po) L.text(L.t('best') + ': ' + best.score + ' · ' + L.t('night') + ' ' + best.night, W - V.sr - 10 * u, V.st + 14 * u, 10.5, C.acc, 'right', 700);
      L.ctx.fillStyle = 'rgba(4,7,13,0.55)'; L.ctx.fillRect(0, fy - (po ? 24 : 11) * u, W, Ht); /* podklad pod drobny druk */
      var of = L.offline, pw = 190 * u; if (of.ph !== 'ready' || of.later) U.update(po ? W / 2 - pw / 2 : W - V.sr - 10 * u - pw, fy - (po ? 52 : 40) * u, pw);
      /* podpis otwiera historie pierwowzoru (about.js) */
      var cr = L.t('credit') + '  \u203a', cw = Math.min(L.textW(cr, 9, 700), W - V.sl - V.sr - 20 * u), cx0 = po ? W - V.sr - 10 * u - cw : V.sl + 10 * u, cy0 = po ? fy - 13 * u : fy, hot = U.hot === 'credit' && I.mode === 'mouse' || U.press === 'credit' || U.focus === 'credit' && (I.mode === 'key' || I.mode === 'pad');
      L.text(cr, cx0, cy0, 9, hot ? '#ffffff' : C.acc, 'left', 700, hot ? 1 : 0.9); L.ctx.globalAlpha = hot ? 1 : 0.5; L.ctx.fillStyle = C.acc; L.ctx.fillRect(cx0, cy0 + 6 * u, cw, Math.max(1, 0.8 * u)); L.ctx.globalAlpha = 1;
      if (U.area('credit', cx0 - 8 * u, cy0 - 16 * u, cw + 16 * u, 26 * u)) { L.audio.play('ui'); L.go('about', { back: 'title' }); }
      if (U.button('tv', W - V.sr - 88 * u, V.st + (best && !po ? 24 : 8) * u, 78 * u, 24 * u, L.t('tv') + ': ' + L.t(L.opt.tv ? 'on' : 'off'), { size: 9.5 })) { L.opt.tv = !L.opt.tv; L.tv.sync(); L.saveOpt(); }
      if (I.full.can() && U.button('full', W - V.sr - (88 + 126) * u, V.st + (best && !po ? 24 : 8) * u, 120 * u, 24 * u, full(), { size: 9.5 })) I.full.toggle();
      L.text((of.ready ? '● ' : '○ ') + L.t(of.ready ? 'offline' : 'offlineWait') + (of.ready || !of.p ? '' : ' ' + Math.round(of.p * 100) + '%') + '  ·  ' + L.VERSION, W - V.sr - 10 * u, fy, 9, L.offline.ready ? '#8dffc8' : C.ink, 'right', 600, L.offline.on ? 0.95 : 0);
    }
  };
  function full() { return L.t('full') + ': ' + L.t(I.full.on() ? 'on' : 'off'); } /* klikniecie mysza obsluguje input.js, tu trafia tylko klawiatura i pad */
  function begin() { X.newGame(L.opt.diff); L.go('brief', {}); }

  /* ---------- wstep ---------- */
  Sc.brief = { t: 0, enter: function () { this.t = 0; this.c = 0; L.sky.warm(X.node(L.S.loc)); }, update: function (dt) { this.t += dt; }, draw: function () {
    var u = V.u, ls, i, y, w = Math.min(V.W - 50 * u, 400 * u); face(0.5, 0.1); L.drawSky(0, 'pustka', 0.6); L.drawSun(-0.05, 0.28, 0.9, 0.07 * (0.8 + 0.2 * Math.sin(this.t * 2.2)), this.t);
    L.ctx.fillStyle = 'rgba(5,6,15,0.45)'; L.ctx.fillRect(0, 0, V.W, V.H); ls = L.wrap(L.t('story'), w, 15, 600); y = V.H / 2 - (ls.length * 20 + 50) / 2 * u;
    for (i = 0; i < ls.length; i++) L.text(ls[i], V.W / 2, y + i * 20 * u, 15, C.ink, 'center', 600, L.clamp(this.t * 2.5 - i * 0.35, 0, 1));
    if (U.button('go', V.W / 2 - 90 * u, y + ls.length * 20 * u + 14 * u, 180 * u, 40 * u, L.t('start'), { main: true, size: 15 })) L.go('space', { arrive: true });
  } };

  /* ---------- mapa ukladu ---------- */
  var mp = { sel: -1, t: 0, fast: false, from: null, trail: [] };
  function mpos(x, y) { var k = mp.k; return [mp.cx + x * k, mp.cy + y * k * mp.tilt]; }
  Sc.map = {
    enter: function (o) { L.S.nodes.forEach(function (n) { if (n.k) L.planetWarm(n.k); }); L.sky.warm(X.node(L.S.loc)); mp.t = 0; mp.ws = mp.wd = null; mp.fast = false; mp.sel = L.S.loc; mp.sq = null; mp.died = o && o.died ? 3.5 : 0; L.audio.mood = X.swarmsAt(L.S.loc).length && L.fighting() ? 'combat' : 'map'; if (o && o.died) { Sc.space.kill(); H.clear(); } H.hintK = null; if (!L.opt.seen.mapHint) H.hint('h_map'); X.save(); auto(); },
    update: function (dt) { mp.t += dt; mp.died = Math.max(0, mp.died - dt); var n = X.events.length; X.step(dt * (mp.fast ? 5 : 1), { at: -1 }); X.regen(dt); if (X.events.length > n) { if (X.events[X.events.length - 1].type !== 'launch') mp.fast = false; } H.pump(); if (L.S.phase !== 'play') L.go('over'); },
    draw: draw
  };
  /* od razu podpowiada najpilniejszy cel */
  function auto() { var i, n, b = -1, e; if (L.S.loc === X.VOID && X.swarmsAt(X.VOID).length) return; /* walka w pustce: mapa pokazuje ja i droge do kokpitu */ for (i = 0; i < L.S.nodes.length; i++) { n = L.S.nodes[i]; if (n.t === 'base' || n.id === L.S.loc) continue; if (X.swarmsAt(n.id).length) { mp.sel = n.id; return; } e = X.eta(n); if (e >= 0 && (b < 0 || e < b)) { b = e; mp.sel = n.id; } } }
  /* wybrana eskadra w locie udaje wezel (sim.meetOf); gdy doleci, zaznaczenie przechodzi na jej cel */
  function squad() { var s; if (!mp.sq) return null; s = X.swarm(mp.sq.sid); if (!s || s.at !== -1) { mp.sq = null; if (s && s.at >= 0) mp.sel = s.at; return null; } return X.meetOf(s, mp.sq); }
  function dash(a, b, col, al) { var c = L.ctx, i, n = 14, t = (mp.t * 0.6) % 1; c.fillStyle = col; c.globalAlpha = al; for (i = 0; i < n; i++) { var q = (i + t) / n; c.fillRect(a[0] + (b[0] - a[0]) * q - 1, a[1] + (b[1] - a[1]) * q - 1, 2 * V.u, 2 * V.u); } c.globalAlpha = 1; }
  function draw() {
    var c = L.ctx, u = V.u, S = L.S, W = V.W, Ht = V.H, po = V.portrait, pw = po ? W : 158 * u + V.sr, ph = po ? 190 * u + V.sb : Ht, mw = po ? W : W - pw, mh = po ? Ht - ph : Ht, i, j, n, p, q, s;
    mp.k = Math.min((mw - V.sl - 50 * u) / 190, (mh - 78 * u - V.st) / 116); mp.tilt = L.clamp((mh - V.st - 96 * u) / (190 * mp.k), 0.6, 0.92); mp.cx = V.sl + (mw - V.sl) / 2; mp.cy = V.st + 42 * u + (mh - V.st - 56 * u) / 2;
    face(1.2 + mp.t * 0.002, 0.25); L.drawSky(0, 'pustka', 0.45); L.add(); L.glow(mp.cx, mp.cy, 60 * mp.k, '#3f8cff', 0.5, true); L.glow(mp.cx, mp.cy, 13 * mp.k * (1 + 0.04 * Math.sin(mp.t * 2)), '#8fc4ff', 1, false); L.norm();
    c.strokeStyle = 'rgba(160,175,225,0.28)'; c.lineWidth = Math.max(1, u * 0.8);
    for (i = 0; i < S.nodes.length; i++) { n = S.nodes[i]; if (n.t === 'base' && i && S.nodes[i - 1].t === 'base') continue; c.save(); c.translate(mp.cx, mp.cy); c.scale(1, mp.tilt); c.beginPath(); c.arc(0, 0, n.r * mp.k, 0, L.TAU); c.restore(); if (n.t === 'base') c.strokeStyle = 'rgba(255,122,74,0.4)'; c.stroke(); }
    var here = X.node(S.loc), sel = squad() || S.nodes[mp.sel] || here, hp = mpos(X.nx(here), X.ny(here)), sp = mpos(X.nx(sel), X.ny(sel)); if (sel !== here) dash(hp, sp, C.acc, 0.9); if (sel !== mp.ws) { mp.ws = sel; mp.wt = mp.t; } if ((L.glOn() ? L.glLevel() : L.q).city && sel.t === 'world' && mp.t > 0.25 && (!L.glOn() || mp.t > mp.wt + 0.6 && L.engine.turn)) L.city.warm(sel.k, sel.lights.length); if (L.glOn() && mp.t > mp.wt + 0.6 && mp.wd !== sel) { mp.wd = sel; L.sky.warm(sel); } /* miasta celu beda gotowe przed przylotem */
    for (i = 0; i < S.swarms.length; i++) { s = S.swarms[i]; if (s.at >= 0) continue; n = S.nodes[s.to]; dash(mpos(s.x, s.y), mpos(X.nx(n), X.ny(n)), C.foe, 0.5);
      if (s.at === -1) { p = mpos(s.x, s.y); if (U.area('q' + s.id, p[0] - 21 * u, p[1] - 21 * u, 42 * u, 42 * u, 8 * u)) { mp.sq = X.meetOf(s); L.audio.play('ui'); if (!L.opt.seen.inter) { L.opt.seen.inter = true; L.saveOpt(); H.hint(null); } } else if (L.opt.seen.mapHint && !L.opt.seen.inter) H.hint('h_inter'); } } /* tuz nad planeta wygrywa planeta */
    if (here.t === 'void') { if (U.area('n' + X.VOID, hp[0] - 23 * u, hp[1] - 21 * u, 46 * u, 44 * u)) { mp.sel = X.VOID; mp.sq = null; L.audio.play('ui'); } q = (6 + Math.sin(mp.t * 4)) * u; c.strokeStyle = C.ink; c.lineWidth = 1.6 * u; c.beginPath(); c.arc(hp[0], hp[1], q, 0, L.TAU); c.moveTo(hp[0] - q * 1.7, hp[1]); c.lineTo(hp[0] - q * 0.6, hp[1]); c.moveTo(hp[0] + q * 0.6, hp[1]); c.lineTo(hp[0] + q * 1.7, hp[1]); c.stroke(); }
    if (sel.t === 'void' && sel !== here) { c.strokeStyle = C.foe; c.lineWidth = 1.8 * u; c.beginPath(); c.arc(sp[0], sp[1], 13 * u, mp.t * 1.6, mp.t * 1.6 + 4.4); c.stroke(); }
    for (i = 0; i < S.nodes.length; i++) {
      n = S.nodes[i]; p = mpos(X.nx(n), X.ny(n)); var r = (n.t === 'world' ? 14 : n.t === 'base' ? 12 : 9) * u, dead = n.t === 'world' ? !X.lit(n) : n.t === 'dock' ? n.hp <= 0 : n.stage === 3;
      if (U.area('n' + i, p[0] - 23 * u, p[1] - 21 * u, 46 * u, 44 * u)) { mp.sel = i; mp.sq = null; L.audio.play('ui'); if (!L.opt.seen.mapHint) { L.opt.seen.mapHint = true; L.saveOpt(); H.hint(null); } }
      var fed = X.swarmsAt(i).length && n.t !== 'base'; if (fed) { c.globalAlpha = 0.5 + 0.4 * Math.sin(mp.t * 7); c.strokeStyle = C.red; c.lineWidth = 2.4 * u; c.beginPath(); c.arc(p[0], p[1], r + 6 * u, 0, L.TAU); c.stroke(); c.globalAlpha = 1; }
      if (n.t === 'dock') {
        if (!dead) { L.add(); L.glow(p[0], p[1], 17 * u, C.acc, 0.6, false); L.norm(); } c.globalAlpha = dead ? 0.35 : 1; c.strokeStyle = '#dfeaf3'; c.lineWidth = 2.2 * u; L.poly(p[0], p[1], 8 * u, 6, mp.t * 0.3); c.stroke();
        c.fillStyle = '#dfeaf3'; L.poly(p[0], p[1], 3.2 * u, 4, 0); c.fill(); c.fillStyle = '#4b86d8'; c.fillRect(p[0] - 16 * u, p[1] - 2 * u, 6 * u, 4 * u); c.fillRect(p[0] + 10 * u, p[1] - 2 * u, 6 * u, 4 * u); c.globalAlpha = 1; }
      else { if (n.t === 'base' && n.stage > 1) { c.globalAlpha = dead ? 0.75 : 1; c.drawImage(L.blast.icon(), p[0] - r * 2, p[1] - r * 2, r * 4, r * 4); } else { c.globalAlpha = dead ? 0.4 : 1; c.drawImage(L.planet(n.k, false), p[0] - r, p[1] - r, r * 2, r * 2); } c.globalAlpha = 1; if (n.t === 'world' && !dead) { L.add(); L.glow(p[0] + 2 * u, p[1] + 2 * u, r * 1.5, C.city, n.dim ? 0.12 : 0.55, false); L.norm(); } if (n.t === 'base' && !dead) { L.add(); L.glow(p[0], p[1], r * 1.9, C.foe, 0.55 + 0.2 * Math.sin(mp.t * 2 + i), true); L.norm(); } }
      if (dead) { c.strokeStyle = n.t === 'base' ? C.acc : C.red; c.lineWidth = 2 * u; c.beginPath(); c.moveTo(p[0] - 7 * u, p[1] - 7 * u); c.lineTo(p[0] + 7 * u, p[1] + 7 * u); c.moveTo(p[0] + 7 * u, p[1] - 7 * u); c.lineTo(p[0] - 7 * u, p[1] + 7 * u); c.stroke(); }
      if (sel === n) { c.strokeStyle = C.acc; c.lineWidth = 1.8 * u; c.beginPath(); c.arc(p[0], p[1], r + 4 * u, mp.t, mp.t + 4.4); c.stroke(); }
      if (n.t === 'world') for (j = 0; j < n.lights.length; j++) { c.fillStyle = n.lights[j] > 0 ? (n.lights[j] < 40 ? C.red : C.city) : '#3b3a48'; if (n.lights[j] > 0 && n.lights[j] < 99.5 && Math.sin(mp.t * 6) > 0 && X.fixing(n)) c.fillStyle = C.fix; c.fillRect(p[0] + (j - n.lights.length / 2) * 9 * u + u, p[1] + r + 4 * u, 7 * u, 3 * u); }
      L.text(X.name(n), p[0], p[1] + r + (n.t === 'world' ? 14 : 10) * u, 10, n.t === 'base' ? '#ffc2a8' : C.ink, 'center', 700, dead ? 0.5 : 1);
      if (n === here) { c.fillStyle = C.ink; c.beginPath(); q = p[1] - r - 9 * u + Math.sin(mp.t * 4) * 2 * u; c.moveTo(p[0], q + 5 * u); c.lineTo(p[0] - 5 * u, q - 4 * u); c.lineTo(p[0] + 5 * u, q - 4 * u); c.closePath(); c.fill(); }
    }
    L.add(); for (i = 0; i < S.swarms.length; i++) { s = S.swarms[i]; p = mpos(s.x, s.y); if (S.sys[0] < 50 && s.at < 0 && Math.sin(mp.t * 5 + i) > 0) continue; for (j = 0; j < s.units.length; j++) { var aa = mp.t * 2.2 + j * L.TAU / s.units.length, rr = (s.at >= 0 ? 18 : 5) * u; L.glow(p[0] + Math.cos(aa) * rr, p[1] + Math.sin(aa) * rr * 0.7, 5 * u, s.units[j] === 'zenit' ? '#ff4a6a' : C.foe, 1, false); } } L.norm();
    /* naglowek */
    L.text(L.t('night') + ' ' + S.night, V.sl + 10 * u, V.st + 15 * u, 15, C.acc, 'left', 800); L.text(L.t('ships') + ' ' + S.ships + '   ' + L.t('score') + ' ' + S.score, V.sl + 10 * u, V.st + 31 * u, 10, C.ink, 'left', 600);
    var fx = mw - 40 * u; if (U.button('pause', fx, V.st + 7 * u, 30 * u, 28 * u, 'II', { size: 12 }) || I.pause) L.pause(); if (U.button('fast', fx - 42 * u, V.st + 7 * u, 36 * u, 28 * u, '»', { size: 17, main: mp.fast })) mp.fast = !mp.fast;
    /* panel celu */
    var px = po ? 0 : W - pw, py = po ? Ht - ph : 0, x = px + 12 * u, w = (po ? W : pw - V.sr) - 24 * u, y = py + (po ? 18 : V.st + 20) * u; if (!po) y = V.st + 20 * u; c.fillStyle = 'rgba(7,15,26,0.88)'; c.fillRect(px, py, pw, ph); c.fillStyle = 'rgba(79,210,255,0.45)'; c.fillRect(px, py, po ? W : 1.2 * u, po ? 1.2 * u : Ht);
    L.text(X.name(sel), x, y, U.fit(X.name(sel), 17, w * 0.94), C.ink, 'left', 800); y += 19 * u;
    var info, ic = C.dim, eta = X.eta(sel), at = X.swarmsAt(sel.id).length, sw = sel.t === 'void' ? X.swarm(sel.sid) : null;
    if (sel.t === 'void') { if (sel === here) { info = L.t(at ? 'meetNow' : 'threatNone'); if (at) ic = C.foe; } else { info = L.t('sqTo') + ' ' + X.name(S.nodes[sw.to]) + ', ' + Math.ceil(X.left(sw)) + ' ' + L.t('sec'); ic = C.foe; } }
    else if (sel.t === 'base') { if (sel.stage === 3) info = L.t('burnt'); else if (sel.stage === 2) { info = L.t('queenHere'); ic = C.red; } else if (sel.stage === 1) { info = L.t('raidReady'); ic = C.acc; } else { info = L.t('guards') + ': ' + sel.guards.length; ic = C.foe; } }
    else if (sel.t === 'world' ? !X.lit(sel) : sel.hp <= 0) info = L.t(sel.t === 'world' ? 'dark' : 'lost'); else if (at) { info = L.t('threatNow'); ic = C.red; } else if (eta >= 0) { info = L.t('threatEta') + ' ' + Math.ceil(eta) + ' ' + L.t('sec'); ic = C.foe; } else if (sel.dim) info = L.t('dimmed'); else if (sel.t === 'dock') { info = L.t('safeDock'); ic = C.acc; } else if (X.fixing(sel)) { info = L.t('fixingMap'); ic = C.fix; } else info = L.t('threatNone');
    var ls = L.wrap(info, w, 11, 700); for (i = 0; i < ls.length; i++) { L.text(ls[i], x, y, 11, ic, 'left', 700); y += 14 * u; } y += 3 * u;
    if (sel.t === 'void') { if (sw) { L.text(L.t('sqN') + ' ' + sw.units.length + (sel !== here && sw.cmd !== 0 ? L.t('sqCmd') : ''), x, y + 3 * u, 11, C.foe, 'left', 700); } } else if (sel.t === 'world') for (j = 0; j < sel.lights.length; j++) { var bwj = (w - (sel.lights.length - 1) * 5 * u) / sel.lights.length, bx = x + j * (bwj + 5 * u); c.fillStyle = 'rgba(255,255,255,0.14)'; c.fillRect(bx, y, bwj, 6 * u); c.fillStyle = sel.lights[j] < 40 ? C.red : C.city; c.fillRect(bx, y, bwj * sel.lights[j] / 100, 6 * u); if (sel.lights[j] > 0 && sel.lights[j] < 99.5 && Math.sin(mp.t * 6) > 0 && X.fixing(sel)) { c.fillStyle = C.fix; c.fillRect(bx + bwj * sel.lights[j] / 100 - 3 * u, y, 5 * u, 6 * u); } } else if (sel.t === 'dock') { c.fillStyle = 'rgba(255,255,255,0.14)'; c.fillRect(x, y, w, 6 * u); c.fillStyle = C.sh; c.fillRect(x, y, w * sel.hp / 100, 6 * u); } else { L.text(L.t('cocoons') + ' ' + sel.left, x, y + 3 * u, 11, C.foe, 'left', 700); }
    y += 15 * u; var by = Ht - V.sb - 12 * u, bh = 40 * u, cj = X.canJump(sel), k = X.cost(sel);
    if (sel !== here && cj) { L.text(L.t('cost') + ': ' + (cj === 2 ? '–' : k) + ' / ' + Math.floor(S.oil), x, y, 11, k > S.oil ? C.red : C.acc, 'left', 700); } else if (sel !== here && (sel.t !== 'base' || sel.stage < 3) && (sel.t !== 'dock' || sel.hp > 0)) L.text(L.t('noOil') + ' (' + k + ')', x, y, 11, C.red, 'left', 700);
    /* stan statku */
    var yy = y + 15 * u, half = po ? w / 3 - 6 * u : w, dy = po ? 0 : 17 * u; mini(x, yy, half, L.t('oil'), S.oil / X.max('oil'), C.en); mini(x + (po ? half + 9 * u : 0), yy + dy, half, L.t('shield'), S.shield / X.max('shield'), C.sh); mini(x + (po ? 2 * (half + 9 * u) : 0), yy + 2 * dy, half, L.t('hull'), S.hull / X.max('hull'), C.ink);
    var fight = Sc.space.alive() && L.fighting(), bw = po ? w : w, b2 = (w - 7 * u) / 2;
    if (sel !== here) { if (U.button('jump', x, by - bh, sel.t === 'world' && X.lit(sel) ? w * 0.58 : bw, bh, L.t(sel.t === 'void' ? 'inter' : cj === 2 ? 'drift' : 'jump'), { main: true, size: sel.t === 'void' ? 14 : 16, off: !cj, pulse: true })) goJump(sel, fight); if (sel.t === 'world' && X.lit(sel)) { if (U.button('dim', x + w * 0.58 + 6 * u, by - bh, w * 0.42 - 6 * u, bh, L.t(sel.dim ? 'litB' : 'dimB'), { size: 11 })) X.dim(sel, !sel.dim); } if (I.back) { mp.sel = S.loc; mp.sq = null; } }
    else {
      var act = sel.t === 'base' && sel.stage === 1 && !fight ? 'raid' : sel.t === 'dock' && sel.hp > 0 && !fight && !at ? 'dock' : null, wd = sel.t === 'world' && X.lit(sel);
      if (U.button('cock', x, by - bh, act || wd ? b2 : w, bh, L.t('cockpit'), { main: !act, size: act || wd ? 11.5 : 15 }) || I.map && mp.t > 0.2) { if (Sc.space.alive()) L.go('space', { keep: true }); else L.go('space', {}); }
      if (act && U.button(act, x + b2 + 7 * u, by - bh, b2, bh, L.t(act), { main: true })) L.go(act === 'raid' ? 'surface' : 'dock', {}); if (wd && U.button('dim', x + b2 + 7 * u, by - bh, b2, bh, L.t(sel.dim ? 'litB' : 'dimB'), { size: 11.5 })) X.dim(sel, !sel.dim);
    }
    c.save(); c.translate(mp.cx - W / 2, 0); H.drawMsgs(V.st + 50 * u); if (H.hintK) H.drawHint(mh - 30 * u); c.restore();
    if (mp.died > 0) { c.save(); c.translate(mp.cx - W / 2, 0); L.text(L.t('respawn'), W / 2, mp.cy + 52 * u, 15, C.red, 'center', 700, Math.min(1, mp.died)); c.restore(); }
  }
  function mini(x, y, w, lab, q, col) { var c = L.ctx, u = V.u; L.text(lab, x, y, 9, C.dim, 'left', 700); c.fillStyle = 'rgba(255,255,255,0.14)'; c.fillRect(x, y + 6 * u, w, 4 * u); c.fillStyle = q < 0.28 ? C.red : col; c.fillRect(x, y + 6 * u, w * L.clamp(q, 0, 1), 4 * u); }
  function goJump(n, fight) { if (!L.opt.seen.mapHint) { L.opt.seen.mapHint = true; L.saveOpt(); } if (fight) { L.go('space', { keep: true }); Sc.space.jumpTo(n.id, n.sid); } else L.go('jump', { to: n.id, sid: n.sid }); }

  /* ---------- skok przez tunel ---------- */
  var ju = {};
  Sc.jump = {
    enter: function (o) { var sw = o.to === X.VOID ? X.swarm(o.sid) : null, n = sw ? X.meetOf(sw) : o.to === X.VOID ? X.node(0) : X.node(o.to), m = X.canJump(n), c = X.cost(n), d = X.dist(X.node(L.S.loc), n); ju = { to: n, t: 0, dur: (3.4 + d * 0.012) * (m === 2 ? 2.2 : 1) * (L.S.sys[2] < 50 ? 1.3 : 1), x: 0, y: 0, rx: 0, ry: 0, ok: 0, cost: c, ph: Math.random() * 9, rings: [] }; L.S.oil = Math.max(0, L.S.oil - c); if (L.engine.on) L.sky.warm(n); Sc.space.kill(); H.clear(); L.audio.play('jump'); L.audio.mood = 'combat'; I.flight = true; for (var i = 0; i < 70; i++) ju.rings.push([Math.random() * L.TAU, Math.random(), 0.5 + Math.random()]); },
    leave: function () { I.flight = false; }, resume: function () { I.flight = true; },
    update: function (dt) {
      var q = ju.t / ju.dur, a = 0.16 + 0.42 * q, w = ju.ph + ju.t; I.flight = true; ju.t += dt; ju.x = L.clamp(ju.x + I.x * 1.9 * dt, -1, 1); ju.y = L.clamp(ju.y + I.y * 1.9 * dt, -1, 1); ju.rx = Math.sin(w * 1.25) * a + Math.sin(w * 2.1) * a * 0.3; ju.ry = Math.cos(w * 0.95) * a * 0.75; ju.in = Math.sqrt(Math.pow(ju.x - ju.rx, 2) + Math.pow(ju.y - ju.ry, 2)) < 0.26; if (ju.in) ju.ok += dt;
      if (L.q.hp && ju.to.k) L.planetHQ((ju.to.t === 'world' ? 'g:' : '') + ju.to.k, 9); /* planeta celu liczy sie w trakcie skoku */
      X.step(dt, { at: -1 }); H.pump(); if (L.S.phase !== 'play') { L.go('over'); return; }
      if (ju.t >= ju.dur) { var ac = ju.ok / ju.dur; if (ju.to.t === 'void') { if (!X.meet(ju.to.sid)) H.msg(L.t('e_late'), C.foe, 5); } else { L.S.loc = ju.to.id; L.S.meet = null; } L.S.oil = Math.min(X.max('oil'), L.S.oil + Math.round(ju.cost * 0.4 * ac)); L.audio.play('arrive'); L.go('space', { arrive: true, ambush: ac > 0.7 }); }
    },
    draw: function () {
      var c = L.ctx, u = V.u, i, r, q = Math.min(1, ju.t / ju.dur), R = Math.min(V.W, V.H) * 0.42, cx = V.W / 2, cy = V.H / 2, D = Math.max(V.W, V.H) * 0.75, ox = -ju.x * R * 0.3, oy = -ju.y * R * 0.3;
      c.fillStyle = '#070512'; c.fillRect(0, 0, V.W, V.H); L.add(); L.glow(cx + ox, cy + oy, D * (0.35 + q * 0.4), '#3f8cff', 0.5 + q * 0.4, true); L.glow(cx + ox, cy + oy, 14 * u + q * q * 60 * u, C.acc, 1, false);
      for (i = 0; i < ju.rings.length; i++) { r = ju.rings[i]; var z = (r[1] + ju.t * 0.9 * r[2]) % 1, a = r[0] + ju.t * 0.35, d0 = z * z * D + 8, d1 = d0 * 1.28 + 4; c.globalAlpha = Math.min(1, z * 1.6); c.strokeStyle = i % 4 === 0 ? '#ffffff' : i % 3 === 0 ? '#3f7cff' : '#4fd2ff'; c.lineWidth = (0.8 + z * 2.6) * u; c.beginPath(); c.moveTo(cx + ox + Math.cos(a) * d0, cy + oy + Math.sin(a) * d0); c.lineTo(cx + ox + Math.cos(a) * d1, cy + oy + Math.sin(a) * d1); c.stroke(); } L.norm();
      var x = cx + ju.rx * R, y = cy + ju.ry * R; c.strokeStyle = ju.in ? C.acc : C.ink; c.lineWidth = (ju.in ? 4 : 2) * u; c.beginPath(); c.arc(x, y, R * 0.26, 0, L.TAU); c.stroke(); H.reticle(cx + ju.x * R, cy + ju.y * R, 0, ju.in, false); H.zones(null);
      L.text(X.name(ju.to), cx, V.st + 22 * u, 17, C.ink, 'center', 800); L.text(L.t('tunnel'), cx, V.st + 41 * u, 11.5, C.ink, 'center', 600, 0.9); var w = 150 * u; y = V.H - V.sb - 22 * u; c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(cx - w / 2, y, w, 5 * u); c.fillStyle = C.acc; c.fillRect(cx - w / 2, y, w * q, 5 * u); L.text(L.t('accuracy') + ' ' + Math.round(100 * ju.ok / Math.max(0.2, ju.t)) + '%', cx, y - 11 * u, 11, C.acc, 'center', 700);
      if (ju.t < 0.25) { c.globalAlpha = 1 - ju.t * 4; c.fillStyle = '#d8f2ff'; c.fillRect(0, 0, V.W, V.H); c.globalAlpha = 1; } if (I.pause) L.pause();
    }
  };
  Sc.jump.state = function () { return ju; };

  /* ---------- stacja ---------- */
  var dk = { t: 0 };
  Sc.dock = {
    enter: function () { dk.t = 0; L.audio.mood = 'menu'; L.audio.play('ok'); H.clear(); },
    update: function (dt) { var S = L.S, n = X.node(S.loc), r = dt / 4.5; dk.t += dt; if (dk.t > 0.8) { S.oil = Math.min(X.max('oil'), S.oil + X.max('oil') * r); S.hull = Math.min(X.max('hull'), S.hull + X.max('hull') * r); S.shield = Math.min(X.max('shield'), S.shield + X.max('shield') * r * 2); dk.f = (dk.f || 0) + dt; if (S.flares < X.max('flares') && dk.f > 0.5) { dk.f = 0; S.flares++; L.audio.play('ui', 0.7, 1.3); } for (var i = 0; i < 3; i++) S.sys[i] = Math.min(100, S.sys[i] + 30 * dt); } X.step(dt, { at: -1 }); H.pump(); if (S.phase !== 'play') L.go('over'); else if (n.hp <= 0) L.go('space', {}); },
    draw: function () { var S = L.S, u = V.u, po = V.portrait, W = V.W, q = L.smooth(0, 1.6, dk.t), x = po ? 24 * u : W * 0.5, w = po ? W - 48 * u : Math.min(W * 0.42, 260 * u), y = po ? V.H * 0.5 : V.H / 2 - 92 * u; face(0.12, 0.05); L.drawSky(0, 'pustka'); L.drawSun(-0.6, 0.4, 0.7, 0.04, dk.t); L.drawStation({ x: po ? 30 : -120, y: po ? 104 : 0, z: L.lerp(760, po ? 520 : 400, q), s: po ? 84 : 70 }, dk.t, true);
      L.text(X.name(X.node(S.loc)), x, y, 18, C.ink, 'left', 800); var full = S.oil >= X.max('oil') - 0.5 && S.hull >= X.max('hull') - 0.5 && S.flares >= X.max('flares'); L.text(L.t(full ? 'ready' : 'docking'), x, y + 20 * u, 12, full ? C.acc : C.ink, 'left', 600); y += 42 * u; mini(x, y, w, L.t('oil'), S.oil / X.max('oil'), C.en); mini(x, y + 24 * u, w, L.t('hull'), S.hull / X.max('hull'), C.ink); mini(x, y + 48 * u, w, L.t('shield'), S.shield / X.max('shield'), C.sh); L.text(L.t('flares'), x, y + 74 * u, 9, C.dim, 'left', 700); H.flares(x + 4 * u, y + 86 * u, S.flares, X.max('flares'));
      if (U.button('dep', x, y + 102 * u, w, 40 * u, L.t('depart'), { main: full, size: 15 }) || I.back || I.map) { X.save(); L.go('map', {}); } H.drawMsgs(V.st + 20 * u); }
  };

  /* ---------- ustawienia i pomoc ---------- */
  var st = { back: 'title' };
  Sc.settings = { enter: function (o) { st.back = o.back; }, update: function () {}, draw: function () {
    var u = V.u, O = L.opt, rows = [], po = V.portrait, w = po ? V.W - 40 * u : Math.min(V.W - 40 * u - V.sl - V.sr, 440 * u), cols = po ? 1 : 2, x0 = V.W / 2 - w / 2, y = V.st + 30 * u, i, h = 40 * u, cw = (w - (cols - 1) * 10 * u) / cols; face(0.9, 0); L.drawSky(0, 'pustka', 0.4); L.spaced(L.t('settings'), V.W / 2, y, 19, C.acc, 3, 800); y += 24 * u;
    function pc(v) { return Math.round(v * 100) + '%'; }
    rows.push(['lang', L.t('lang') + ': ' + (O.lang === 'pl' ? 'Polski' : 'English'), function () { O.lang = O.lang === 'pl' ? 'en' : 'pl'; }]);
    rows.push(['qual', L.t('quality') + ': ' + L.t(O.quality < 0 ? 'q_1' : 'q' + O.quality), function () { O.quality = O.quality >= 3 ? -1 : O.quality + 1; L.store.del('autoq'); L.setQuality(L.guessQuality()); }]);
    if (L.engine.can()) rows.push(['eng', L.t('engine') + ': ' + L.t('e_' + O.engine) + (O.engine === 'auto' ? ' (' + (L.engine.on ? 'WebGL' : 'Canvas') + ')' : O.engine === 'webgl' && !L.engine.on ? ' \u2715' : ''), function () { L.engine.set(O.engine === 'auto' ? 'webgl' : O.engine === 'webgl' ? 'canvas' : 'auto'); }]);
    rows.push(['mus', L.t('music') + ': ' + pc(O.music), function () { O.music = O.music >= 0.99 ? 0 : Math.round((O.music + 0.2) * 10) / 10; L.audio.vol(); }]);
    rows.push(['sfx', L.t('sfx') + ': ' + pc(O.sfx), function () { O.sfx = O.sfx >= 0.99 ? 0 : O.sfx === 0.9 ? 1 : Math.round((O.sfx + 0.2) * 10) / 10; L.audio.vol(); }]);
    rows.push(['inv', L.t('invert') + ': ' + L.t(O.invert ? 'on' : 'off'), function () { O.invert = !O.invert; }]);
    rows.push(['ass', L.t('assist') + ': ' + L.t(O.assist ? 'on' : 'off'), function () { O.assist = !O.assist; }]);
    rows.push(['mse', L.t('mouse') + ': ' + L.t(O.mouse ? 'on' : 'off'), function () { O.mouse = !O.mouse; }]);
    rows.push(['tv', L.t('tv') + ': ' + L.t(O.tv ? 'on' : 'off'), function () { O.tv = !O.tv; L.tv.sync(); }]);
    if (I.full.can()) rows.push(['full', full(), I.full.toggle]);
    h = Math.min(h, (V.H - V.sb - y) / Math.ceil((rows.length + 1) / cols) - 8 * u);
    for (i = 0; i < rows.length; i++) if (U.button(rows[i][0], x0 + (i % cols) * (cw + 10 * u), y + Math.floor(i / cols) * (h + 8 * u), cw, h, rows[i][1], { size: 12.5 })) { rows[i][2](); L.saveOpt(); }
    i = rows.length; if (U.button('back', x0 + (i % cols) * (cw + 10 * u), y + Math.floor(i / cols) * (h + 8 * u), cw, h, L.t('back'), { main: true }) || I.back) leaveSub();
  } };
  function leaveSub() { if (st.back === 'pause') { L.go(L.paused.scene, { keep: true }); L.pause(true); } else L.go(st.back); }
  var hp = { page: 0 };
  Sc.help = { enter: function (o) { st.back = o.back; hp.page = 0; }, update: function () {}, draw: function () {
    var u = V.u, w = Math.min(V.W - 44 * u - V.sl - V.sr, 520 * u), size = 12.5, y = V.st + 26 * u, i; face(2.1, 0); L.drawSky(0, 'pustka', 0.4); L.spaced(L.t('help'), V.W / 2, y, 18, C.acc, 3, 800); y += 24 * u;
    var ls = L.wrap(L.t('helpT') + '\n\n' + L.t('helpK') + '\n\n' + L.t('install') + '\n\n' + L.t('creditT'), w, size, 600), lh = 15.5 * u, per = Math.max(4, Math.floor((V.H - V.sb - y - 56 * u) / lh)), pages = Math.ceil(ls.length / per); hp.page = Math.min(hp.page, pages - 1);
    for (i = 0; i < per && hp.page * per + i < ls.length; i++) L.text(ls[hp.page * per + i], V.W / 2 - w / 2, y + i * lh, size, C.ink, 'left', 600);
    y = V.H - V.sb - 46 * u; if (U.button('back', V.W / 2 - w / 2, y, 120 * u, 36 * u, L.t('back'), { main: hp.page === pages - 1 }) || I.back) leaveSub(); if (pages > 1 && U.button('more', V.W / 2 + w / 2 - 120 * u, y, 120 * u, 36 * u, (hp.page + 1) + ' / ' + pages + '  ›', { main: hp.page < pages - 1 })) hp.page = (hp.page + 1) % pages;
  } };
  L.drawPause = function () { var u = V.u, cx = V.W / 2, y = V.H / 2 - 92 * u, w = 190 * u, h = 38 * u; L.ctx.fillStyle = 'rgba(5,6,15,0.78)'; L.ctx.fillRect(0, 0, V.W, V.H); L.spaced(L.t('paused'), cx, y, 22, C.acc, 4, 800); y += 24 * u;
    if (U.button('res', cx - w / 2, y, w, h, L.t('resume'), { main: true, size: 15 }) || I.back) L.unpause(); var fs = I.full.can(), hw = w / 2 - 4 * u; if (fs && U.button('full', cx - w / 2, y + 92 * u, w, h, full())) I.full.toggle(); /* z pelnym ekranem ustawienia i pomoc dziela rzad */
    if (U.button('pset', cx - w / 2, y + 46 * u, fs ? hw : w, h, L.t('settings'))) { L.unpause(true); L.go('settings', { back: 'pause' }); } if (U.button('phelp', fs ? cx + 4 * u : cx - w / 2, y + (fs ? 46 : 92) * u, fs ? hw : w, h, L.t('help'))) { L.unpause(true); L.go('help', { back: 'pause' }); } if (U.button('pquit', cx - w / 2, y + 138 * u, w, h, L.t('quit'))) { X.save(); L.unpause(true); Sc.space.kill(); L.go('title'); } U.update(cx - w / 2, Math.min(y + 186 * u, V.H - V.sb - 30 * u), w); };
})(window.L);

/* Fabula miedzy misjami.
   Wektorem kieruje Metronom, umysl odmierzajacy czas. Gdy przegrywa, cofa zegar i rzuca pilota do innej, trudniejszej
   wersji Tarninu. Kolejnosc ekranow: zwyciestwo -> czas sie cofa, mowi Metronom -> wybor ulepszenia -> tunel -> nowa wersja.
   Cala scena zwyciestwa jest funkcja czasu tt, wiec cofanie czasu to po prostu tt biegnace do zera. */
(function (L) {
  'use strict';
  var V = L.view, C = L.col, H = L.hud, U = L.ui, X = L.sim, Sc = L.scenes, cam = L.cam, TAU = L.TAU;
  var RED = '#ff3f74', VIO = '#a45cff', WIN = 0, TALK = 1, PICK = 2, LOST = 3, BT = 1.5, CPS = 34, GAP = 16;
  var s = { st: WIN, t: 0, tt: 0, b: 0, T: 0, p: 0, w: null, ln: [] }, Y = L.story = { state: function () { return s; } };

  function front() { var b = {}; L.basisFrom(b, 0, 0, 1, 0); cam.x = cam.y = cam.z = 0; cam.rx = b.rx; cam.ry = b.ry; cam.rz = b.rz; cam.ux = b.ux; cam.uy = b.uy; cam.uz = b.uz; cam.fx = b.fx; cam.fy = b.fy; cam.fz = b.fz; }
  function sunAt(x, y, size, t) { var a = (x - V.cx) / V.f, b = -(y - V.cy) / V.f, l = Math.sqrt(a * a + b * b + 1); L.drawSun(a / l, b / l, 1 / l, size, t); }
  /* co mowi Metronom po wygranej misji n (zapowiada to, co naprawde zmieni sie w nastepnej) */
  Y.says = function (n) { return L.t(n <= 9 ? 'mt' + n : n % 5 === 0 ? 'mtZ' : n % 5 === 4 ? 'mtB' : 'mtX' + n % 3).split('|'); };
  /* nazwa i opis wersji swiata, w ktorej toczy sie misja n */
  Y.world = function (n) { var k = n <= 10 ? n : n % 5 === 0 ? 'Z' : 'X' + n % 4; return { name: L.t('rn' + k), desc: L.t('rd' + k) }; };

  /* ---------- zwyciestwo: wschod slonca nad ocalona planeta i salwy z miast ---------- */
  var FW = [], FP = 5.04;
  (function () { var r = L.rng(4711), i; for (i = 0; i < 12; i++) FW.push({ x: 0.06 + 0.88 * ((i * 0.382 + r() * 0.12) % 1), y: 0.1 + r() * 0.36, s: 0.35 + i * 0.42, c: ['#ffd27a', '#7fe6ff', '#ff8fb8', '#9dffc4'][i % 4], z: 0.75 + r() * 0.6, a: r() * 6 }); })();
  function fireworks(tt, gy) {
    var c = L.ctx, u = V.u, n = L.q.hi ? 12 : 6, m = L.q.hi ? 30 : 12, i, j, e, q, t, x, y, a, r, g, k; L.add();
    for (i = 0; i < n; i++) {
      e = FW[L.q.hi ? i : i * 2]; q = tt - e.s; if (q < 0) continue; q %= FP; x = e.x * V.W; y = e.y * V.H;
      if (q < 0.6) { g = 1 - Math.pow(1 - q / 0.6, 2); r = L.lerp(gy(x), y, g); c.globalAlpha = 0.8; c.strokeStyle = e.c; c.lineWidth = 1.6 * u; c.beginPath(); c.moveTo(x, r); c.lineTo(x, r + 26 * u * (1 - g) + 3 * u); c.stroke(); continue; }
      q -= 0.6; if (q > 1.7) continue; k = 1 - q / 1.7; r = 62 * u * e.z * (1 - Math.exp(-3.2 * q)); g = 26 * u * q * q; if (q < 0.5) L.glow(x, y, 80 * u * e.z, e.c, (1 - q / 0.5) * 0.8, true);
      c.globalAlpha = k * 0.95; c.strokeStyle = e.c; c.lineWidth = (0.8 + 1.4 * k) * u; c.beginPath();
      for (j = 0; j < m; j++) { a = e.a + j * TAU / m; q = [1, 0.5, 0.78][j % 3] * r; t = q * (0.84 - 0.5 * k); c.moveTo(x + Math.cos(a) * t, y + Math.sin(a) * t + g * 0.6); c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q + g); } c.stroke();
      if (L.q.hi) for (j = 0; j < m; j += 3) { a = e.a + j * TAU / m; L.glow(x + Math.cos(a) * r, y + Math.sin(a) * r + g, 7 * u * (0.5 + k), e.c, k * (0.6 + 0.4 * Math.sin(tt * 23 + j)), false); }
    }
    L.norm();
  }
  function triumph(tt) {
    var c = L.ctx, u = V.u, S = L.S, W = V.W, h = V.H, po = V.portrait, k = L.smooth(0, 0.55, tt), q = L.smooth(0.5, 2, tt), n = s.w, i, t, ls, w, x, y;
    var r = Math.max(W * 0.56, Math.min(W, h) * 0.95), top = h * (po ? 0.66 : 0.63), cx = W / 2, cy = top + r, up = L.smooth(0, 5, tt);
    front(); L.drawSky(0, 'pustka'); L.add(); L.glow(W * 0.74, top, W * (0.3 + 0.25 * up), '#ffb46a', 0.25 + 0.5 * up, true); L.norm(); sunAt(W * 0.74, top + (34 - 62 * up) * u, 0.05, tt);
    L.drawPlanet(n.k, cx, cy, r, 0.04 * Math.sin(tt * 0.12), n.lights, false, tt, true, s.at);
    fireworks(tt, function (px) { var d = (px - cx) / r; return cy - r * Math.sqrt(Math.max(0, 1 - d * d)); });
    if (k <= 0) return; /* czas cofniety do konca: zostaje sama planeta */
    L.add(); L.glow(cx, V.st + (po ? 120 : 76) * u, 230 * u, '#2a6cff', 0.5 * k, true); L.norm();
    t = L.t('won'); y = V.st + (po ? 84 : 42) * u; w = Math.min(36, (W - V.sl - V.sr) * 0.84 / u / (t.length * 0.86)); L.spaced(t, cx, y, w * (1.3 - 0.3 * k), '#eaf8ff', 5, 800, k); y += (w * 0.5 + 15) * u;
    ls = L.wrap(L.t(S.night % 5 ? 'wonSub' : 'fin'), Math.min(W - V.sl - V.sr - 44 * u, 430 * u), 14, 600); for (i = 0; i < ls.length; i++) { L.text(ls[i], cx, y, 14, C.ink, 'center', 600, k); y += 18 * u; }
    if (S.night > 1) { L.text(L.t('saved') + ': ' + Math.round(S.night * q), cx, y, 13, '#8dffc8', 'center', 700, k); y += 18 * u; }
    y += 15 * u; w = Math.min(112 * u, (W - V.sl - V.sr - 20 * u) / 3); t = [[L.t('savedC'), Math.round(s.lit * q) + '/' + s.all, '+' + Math.round((S.bonus || 0) * q)], [L.t('kills'), Math.round(S.kills * q), ''], [L.t('score'), Math.round(S.score * q), s.rec ? L.t('record') : '']];
    c.fillStyle = 'rgba(4,8,18,0.55)'; c.globalAlpha = k; L.rr(cx - w * 1.5 - 6 * u, y - 13 * u, w * 3 + 12 * u, 66 * u, 9 * u); c.fill(); c.globalAlpha = 1;
    for (i = 0; i < 3; i++) { x = cx + (i - 1) * w; L.text(t[i][0], x, y, U.fit(t[i][0], 10.5, w - 8 * u), C.dim, 'center', 700, k); L.text(String(t[i][1]), x, y + 20 * u, 20, C.ink, 'center', 800, k); L.text(t[i][2], x, y + 40 * u, U.fit(t[i][2], 11, w - 6 * u), '#8dffc8', 'center', 700, k); }
  }

  /* ---------- Metronom ---------- */
  function ang(p) { return 0.52 * Math.sin(Math.PI * p); } /* wychylenie; tykniecie przypada w skrajnym polozeniu */
  function metronome(cx, by, h, p, a) {
    var c = L.ctx, u = V.u, hi = L.q.hi, i, j, th, py = by - h * 0.14, tx = h * 0.11, bx = h * 0.34, top = by - h * 0.94, len = h * 0.96, ex, ey, e, lw = Math.max(1, 2 * u); if (a <= 0.01) return;
    L.add(); L.glow(cx, by - h * 0.5, h * 0.95, VIO, 0.5 * a, true); L.glow(cx, by - h * 0.56, h * 0.6, RED, 0.45 * a, true);
    c.strokeStyle = RED; for (i = 0; i < (hi ? 4 : 2); i++) { c.globalAlpha = a * (0.4 - i * 0.07); c.lineWidth = lw * (i & 1 ? 0.7 : 1.4); c.beginPath(); e = h * (0.58 + i * 0.13); for (j = 0; j < 3; j++) { th = (i & 1 ? 1 : -1) * p * 0.22 + j * TAU / 3 + i; c.moveTo(cx + Math.cos(th) * e, by - h * 0.5 + Math.sin(th) * e); c.arc(cx, by - h * 0.5, e, th, th + 1.5 - i * 0.2); } c.stroke(); } L.norm(); /* obrecze zegara */
    c.globalAlpha = a * 0.92; c.fillStyle = '#0c0718'; c.beginPath(); c.moveTo(cx - tx, top); c.lineTo(cx + tx, top); c.lineTo(cx + bx, by); c.lineTo(cx - bx, by); c.closePath(); c.fill(); c.lineJoin = 'round'; c.strokeStyle = RED;
    if (hi) { L.add(); c.globalAlpha = a * 0.28; c.lineWidth = lw * 4.5; c.stroke(); L.norm(); } c.globalAlpha = a; c.lineWidth = lw; c.stroke();
    c.beginPath(); for (i = 0; i < 11; i++) { e = py - h * (0.12 + i * 0.062); ex = h * (i % 5 ? 0.028 : 0.055); c.moveTo(cx - ex, e); c.lineTo(cx + ex, e); } c.moveTo(cx - h * 0.3, by - h * 0.07); c.lineTo(cx + h * 0.3, by - h * 0.07); c.globalAlpha = a * 0.55; c.lineWidth = lw * 0.6; c.stroke();
    for (i = hi ? 6 : 2; i >= 0; i--) { /* wahadlo ze smuga poprzednich polozen */ th = ang(p - i * 0.045); ex = cx + Math.sin(th) * len; ey = py - Math.cos(th) * len; c.globalAlpha = a * (i ? 0.2 * (1 - i / 7) : 1); c.strokeStyle = i ? RED : '#ffe3ea'; c.lineWidth = lw * (i ? 2.6 : 1.3); c.beginPath(); c.moveTo(cx, py); c.lineTo(ex, ey); c.stroke(); }
    c.globalAlpha = 1; ex = cx + Math.sin(th) * len * 0.62; ey = py - Math.cos(th) * len * 0.62; e = h * 0.125;
    /* ciezarek wahadla jest okiem, ktore caly czas patrzy na pilota */
    L.add(); L.glow(ex, ey, e * 3.1, RED, a, true); L.norm(); c.save(); c.translate(ex, ey); c.rotate(th); c.globalAlpha = a; c.fillStyle = '#1a0610'; c.strokeStyle = '#ffd2de'; c.lineWidth = lw; c.beginPath(); c.moveTo(-e * 1.5, 0); c.quadraticCurveTo(0, -e * 1.45, e * 1.5, 0); c.quadraticCurveTo(0, e * 1.45, -e * 1.5, 0); c.closePath(); c.fill(); c.stroke(); c.rotate(-th);
    i = -Math.sin(th) * e * 0.6; c.fillStyle = RED; c.beginPath(); c.arc(i, 0, e * 0.56, 0, TAU); c.fill(); c.fillStyle = '#ffc2a0'; c.beginPath(); c.arc(i, 0, e * 0.36, 0, TAU); c.fill(); c.fillStyle = '#14030a'; c.beginPath(); c.moveTo(i, -e * 0.52); c.quadraticCurveTo(i + e * 0.2, 0, i, e * 0.52); c.quadraticCurveTo(i - e * 0.2, 0, i, -e * 0.52); c.fill(); c.restore(); c.globalAlpha = 1; c.lineJoin = 'miter';
  }
  /* wahadlo tyka zawsze wtedy, gdy na ekranie dochodzi do skraju */
  function swing(dt, v) { var a = Math.floor(s.p + 0.5); s.p += dt; if (Math.floor(s.p + 0.5) !== a) L.audio.play('tik', v, a & 1 ? 0.8 : 1); }
  function chars() { var i, n = 0; for (i = 0; i < s.ln.length; i++) n += s.ln[i].length + (i ? GAP : 0); return n; }
  function talk(k) {
    var c = L.ctx, u = V.u, W = V.W, h = V.H, po = V.portrait, mh = Math.min(h * 0.74, W * 0.42), x = po ? W / 2 : V.sl + (W - V.sl - V.sr) * 0.43, w = po ? W - 44 * u : W - V.sr - 24 * u - x, al = po ? 'center' : 'left';
    var n = Math.floor((s.b - BT - 1.1) * CPS), i, j, q, rows = [], y, size = 17, part, tot = 0; c.globalAlpha = 0.82 * k; c.fillStyle = '#07030f'; c.fillRect(0, 0, W, h); c.globalAlpha = 1;
    for (i = 0; i < s.ln.length; i++) { q = L.wrap(s.ln[i], w, size, 700); for (j = 0; j < q.length; j++) rows.push({ s: q[j], at: tot, gap: j === q.length - 1 }), tot += q[j].length + (j === q.length - 1 ? GAP : 1); }
    y = 0; for (i = 0; i < rows.length; i++) y += (rows[i].gap ? 31 : 22) * u; if (po) mh = Math.min(h * 0.4, W * 0.8, h - V.st - V.sb - y - 168 * u); /* w pionie wahadlo ustepuje miejsca slowom */
    metronome(po ? W / 2 : V.sl + (W - V.sl - V.sr) * 0.22, po ? V.st + 44 * u + mh : h * 0.5 + mh * 0.5, mh, s.p, k); y = po ? V.st + 44 * u + mh + 62 * u : h * 0.46 - y / 2 + 12 * u;
    if (n > -12) L.text(L.t(L.S.night === 1 && n < s.ln[0].length + GAP ? 'mtUnk' : 'mtName'), x, y - 25 * u, 11, RED, al, 800, k * (0.88 + 0.12 * Math.sin(s.t * 9)));
    for (i = 0; i < rows.length; i++) { q = rows[i]; part = q.s.slice(0, Math.max(0, n - q.at)); if (part) { if (L.q.hi && n - q.at < 7) { L.text(part, x - 2 * u, y, size, RED, al, 700, 0.6); L.text(part, x + 2 * u, y, size, '#4fd2ff', al, 700, 0.6); } L.text(part, x, y, size, '#fff0f4', al, 700, k); } y += (q.gap ? 31 : 22) * u; }
  }
  function rewind(b) { /* paski i strzalki jak przy przewijaniu tasmy */
    var c = L.ctx, u = V.u, i, y, a = L.smooth(0, 0.2, b) * (1 - L.smooth(BT, BT + 0.5, b)); if (a <= 0.01) return; c.fillStyle = '#ffd7e2';
    for (i = 0; i < 7; i++) { y = ((i * 0.217 + b * (0.9 + i * 0.13)) % 1) * V.H; c.globalAlpha = a * (0.1 + 0.06 * (i % 3)); c.fillRect(0, y, V.W, (2 + i % 3 * 5) * u); }
    c.globalAlpha = a * (0.55 + 0.45 * Math.sin(b * 16)); y = V.H * 0.57; for (i = 0; i < 2; i++) { c.beginPath(); c.moveTo(V.cx - (34 - i * 34) * u, y); c.lineTo(V.cx - (2 - i * 34) * u, y - 20 * u); c.lineTo(V.cx - (2 - i * 34) * u, y + 20 * u); c.closePath(); c.fill(); } c.globalAlpha = 1;
  }

  /* ---------- wybor ulepszenia i kleska ---------- */
  function pick() {
    var S = L.S, u = V.u, W = V.W, cx = W / 2, po = V.portrait, y = V.st + (po ? 66 : 36) * u, i, j, k, x, yy, ls, off = S.offer || [], n = off.length, h = V.H, w, ch, x0;
    front(); L.drawSky(0, 'pustka', 0.6); metronome(cx, h * 1.02, h * (po ? 0.5 : 0.95), s.p, 0.3); w = L.t('take'); L.text(w, cx, y, U.fit(w, 22, W - V.sl - V.sr - 40 * u), '#eaf8ff', 'center', 800); y += 25 * u;
    ls = L.wrap(L.t('takeSub'), Math.min(W - 50 * u, 420 * u), 13, 600); for (i = 0; i < ls.length; i++) { L.text(ls[i], cx, y, 13, C.ink, 'center', 600); y += 17 * u; }
    L.text(L.t('night') + ' ' + S.night + ': ' + L.t('won').toLowerCase() + '    ' + L.t('score') + ' ' + S.score, cx, y + 3 * u, 12, C.acc, 'center', 700); y += 25 * u;
    w = po ? W - 48 * u : Math.min(146 * u, (W - V.sl - V.sr - 40 * u) / 3); ch = (po ? 62 : 96) * u; x0 = po ? 24 * u : cx - (w * n + 10 * u * (n - 1)) / 2;
    for (i = 0; i < n; i++) {
      k = off[i]; x = po ? x0 : x0 + i * (w + 10 * u); yy = po ? y + i * (ch + 9 * u) : y;
      if (U.button('u' + k, x, yy, w, ch, '', { off: s.t < 0.5 })) { S.up[k] = (S.up[k] || 0) + 1; L.audio.play('ok'); X.startNight(S.night + 1); X.save(); L.go('rift', { up: k }); return; }
      L.text(L.t('u_' + k), x + w / 2, yy + ch * 0.34, 12.5, C.acc, 'center', 800); ls = L.wrap(L.t('u_' + k + '_d'), w - 16 * u, 11, 600); for (j = 0; j < ls.length; j++) L.text(ls[j], x + w / 2, yy + ch * 0.6 + j * 14 * u, 11, C.ink, 'center', 600);
    }
    y += (po ? n * (ch + 9 * u) : ch + 9 * u) + 3 * u; if (y < h - V.sb - 28 * u) U.update(cx - 95 * u, y, 190 * u);
  }
  function lost() {
    var S = L.S, u = V.u, W = V.W, cx = W / 2, po = V.portrait, y = V.st + (po ? 86 : 42) * u, i, ls; front(); L.drawSky(0, 'pustka', 0.6); if (po) metronome(cx, V.H * 1.02, V.H * 0.56, s.p, 0.42); else metronome(W - V.sr - V.H * 0.3, V.H * 0.95, V.H * 0.72, s.p, 0.75); /* poza napisami */
    L.spaced(L.t('lostT'), cx, y, 30, C.red, 5, 800); y += 30 * u; ls = L.wrap(L.t(S.why || 'lostDark'), W - 60 * u, 14, 600); for (i = 0; i < ls.length; i++) { L.text(ls[i], cx, y, 14, C.ink, 'center', 600); y += 18 * u; } y += 3 * u;
    L.text(L.t('night') + ' ' + S.night + '    ' + L.t('kills') + ' ' + S.kills + '    ' + L.t('score') + ' ' + S.score, cx, y, 13, C.acc, 'center', 700); y += 19 * u; if (s.rec) { L.text(L.t('record'), cx, y, 12, '#8dffc8', 'center', 700); y += 17 * u; }
    y += 10 * u; L.text(L.t(S.night === 1 ? 'mtUnk' : 'mtName'), cx, y, 10.5, RED, 'center', 800, L.smooth(0.8, 1.3, s.t)); y += 19 * u; L.text(L.t('mtLost'), cx, y, U.fit(L.t('mtLost'), 15, W - 40 * u), '#fff0f4', 'center', 700, L.smooth(1, 1.7, s.t)); y += 24 * u;
    if (U.button('again', cx - 90 * u, y, 180 * u, 42 * u, L.t('again'), { main: true, size: 15, off: s.t < 0.6 })) { X.newGame(S.diff); L.go('space', { arrive: true }); } if (U.button('menu', cx - 90 * u, y + 50 * u, 180 * u, 38 * u, L.t('quit'))) L.go('title');
  }

  Sc.over = {
    enter: function (o) {
      var S = L.S, b = L.store.get('best'), won = S.phase === 'won', i, n, q, m = -1; s = { st: won ? (o && o.saved ? PICK : WIN) : LOST, t: 0, tt: 0, b: 0, T: 0, p: 0, rec: false, lit: 0, all: 0, w: null, ln: won ? Y.says(S.night) : [] };
      for (i = 0; i < S.nodes.length; i++) { n = S.nodes[i]; if (!n.lights) continue; s.all += n.lights.length; s.lit += X.lit(n); if (X.lit(n) > m) { m = X.lit(n); s.w = n; } }
      s.at = []; n = s.w.lights.length; for (i = 0; i < n; i++) { q = (i - (n - 1) / 2) * 0.38; s.at.push([q, 0.13 - Math.sqrt(1 - q * q)]); } /* ocalone miasta swieca na skraju tarczy, w kadrze */
      Sc.space.kill(); H.clear(); L.audio.more(); L.audio.mood = s.st === WIN ? 'won' : 'zegar'; L.audio.play(s.st === LOST ? 'big' : 'ok'); if (!b || S.score > b.score) { L.store.set('best', { score: S.score, night: S.night }); s.rec = S.score > 0; } X.save();
    },
    update: function (dt) {
      var i, a, q; s.t += dt;
      if (s.st === WIN) { a = s.tt; s.tt += dt; for (i = 0; i < 12; i += L.q.hi ? 1 : 2) { q = FW[i].s + 0.6; if (a >= q - FP && Math.floor((a - q) / FP) !== Math.floor((s.tt - q) / FP)) L.audio.play('boom', 0.28, 1.2 + (i % 3) * 0.2); } }
      else if (s.st === TALK) { a = Math.floor((s.b - BT - 1.1) * CPS / 3); s.b += dt; s.tt = s.T * (1 - L.smooth(0.25, 0.25 + BT, s.b)); if (s.b > BT + 0.3) swing(dt, 0.8); q = Math.floor((s.b - BT - 1.1) * CPS / 3); if (q > a && q > 0 && q * 3 < chars()) L.audio.play('ui', 0.16, 0.35); }
      else swing(dt, 0.3);
    },
    draw: function () {
      var u = V.u, W = V.W, h = V.H, done, bw = 180 * u, by = h - V.sb - 52 * u, bx = W / 2 - bw / 2, po = V.portrait;
      if (s.st === LOST) { lost(); return; } if (s.st === PICK) { pick(); return; }
      triumph(s.tt);
      if (s.st === WIN) { if (U.button('next', bx, by, bw, 40 * u, L.t('next'), { main: true, size: 15, off: s.tt < 1 })) { s.st = TALK; s.b = 0; s.T = Math.min(s.tt, FP * 2); L.audio.mood = 'zegar'; L.audio.play('tik', 1); L.audio.play('cofka', 0.9); } return; }
      talk(L.smooth(BT, BT + 1, s.b)); rewind(s.b);
      done = (s.b - BT - 1.1) * CPS >= chars(); if (!po) bx = V.sl + (W - V.sl - V.sr) * 0.43;
      if (U.button('next', bx, by, bw, 40 * u, L.t(done ? 'next' : 'skip'), { main: done, size: done ? 15 : 12, off: s.b < 0.4 })) { if (done || s.b < BT + 1.1) { s.st = done ? PICK : TALK; if (done) s.t = 0; else s.b = BT + 1.1; } else s.b = BT + 1.1 + chars() / CPS; }
    }
  };

  /* ---------- przejscie do nastepnej wersji: tunel cofajacych sie zegarow, potem karta swiata ---------- */
  var f = { t: 0 }, FT = 2.8;
  function clocks(t) {
    var c = L.ctx, u = V.u, W = V.W, h = V.H, n = L.q.hi ? 13 : 7, m = Math.max(W, h), i, j, z, r, a, col, q = Math.min(1, t / FT), x, y; c.fillStyle = '#07030f'; c.fillRect(0, 0, W, h);
    x = W / 2 + Math.sin(t * 1.7) * 26 * u; y = h / 2 + Math.cos(t * 1.3) * 16 * u; L.add(); L.glow(x, y, m * (0.4 + 0.5 * q), q < 0.5 ? VIO : '#2f7cff', 0.5 + 0.4 * q, true); c.lineCap = 'round';
    for (i = 0; i < n; i++) {
      z = (i / n + t * (0.24 + 0.2 * q)) % 1; r = m * 0.055 / (1.06 - z); a = Math.min(1, z * 2.2) * (1 - L.smooth(0.9, 1, z)); col = [RED, VIO, C.acc][(i + (q > 0.5 ? 1 : 0)) % 3]; j = -t * 2.4 - i * 0.8; c.globalAlpha = a * 0.85; c.strokeStyle = col; c.lineWidth = Math.max(0.8, r * 0.018);
      c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke(); c.beginPath(); for (var k = 0; k < 12; k++) { var g = j * 0.3 + k * TAU / 12, d = k % 3 ? 0.9 : 0.8; c.moveTo(x + Math.cos(g) * r * d, y + Math.sin(g) * r * d); c.lineTo(x + Math.cos(g) * r * 0.97, y + Math.sin(g) * r * 0.97); } c.stroke();
      if (i % 3 === 0) { c.lineWidth = Math.max(1, r * 0.03); c.beginPath(); c.moveTo(x + Math.cos(j * 3) * r * 0.28, y + Math.sin(j * 3) * r * 0.28); c.lineTo(x + Math.cos(j * 3) * r * 0.74, y + Math.sin(j * 3) * r * 0.74); c.moveTo(x + Math.cos(j) * r * 0.28, y + Math.sin(j) * r * 0.28); c.lineTo(x + Math.cos(j) * r * 0.52, y + Math.sin(j) * r * 0.52); c.stroke(); } /* wskazowki biegna wstecz */
    }
    c.lineCap = 'butt'; L.norm(); a = L.smooth(FT - 0.4, FT, t); if (a > 0) { c.globalAlpha = a; c.fillStyle = '#e8f6ff'; c.fillRect(0, 0, W, h); c.globalAlpha = 1; }
  }
  function card(t) {
    var c = L.ctx, S = L.S, u = V.u, W = V.W, h = V.H, po = V.portrait, n = S.night, w = Y.world(n), nb = 0, np = 0, i, al = po ? 'center' : 'left', x = po ? W / 2 : V.sl + 30 * u, mw = po ? W - 48 * u : (W - V.sl - V.sr) * 0.56, ls, y, k = L.smooth(0, 0.6, t), size, bz = {}, r, px, py, boss = n % 5 === 0;
    for (i = 0; i < S.nodes.length; i++) { if (S.nodes[i].t === 'base') nb++; if (S.nodes[i].t === 'world') np++; }
    front(); L.drawSky(0, 'pustka'); px = po ? W / 2 : W * 0.8; py = po ? V.st + h * 0.19 : h * 0.47; r = po ? Math.min(W * 0.3, h * 0.15) : Math.min(h * 0.34, W * 0.175); sunAt(px - r * 1.3, py - r * 0.9, 0.04, t);
    L.drawPlanet(n === 2 ? 'talweg' : n === 4 ? 'karbon' : 'baza', px, py, r, -0.1, null, false, t, true);
    if (boss) { L.basisFrom(bz, -0.55, -0.05, -1, 0.1); i = 430; L.add(); L.glow(px, py, r * 1.5, RED, 0.55, true); L.norm(); L.drawModel(L.models.zenit, (px - V.cx) / V.f * i, -(py - V.cy) / V.f * i, i, bz, r * 0.82 / V.f * i, 0, 0, 1, L.lightCam({ x: -0.4, y: 0.5, z: -0.6 })); }
    ls = L.wrap(w.desc, mw, 14, 600); size = U.fit(w.name, 26, mw); i = (24 + 30 + ls.length * 18 + 12 + 38 + (f.up ? 20 : 0) + 50) * u; y = po ? Math.min(h * 0.43, h - V.sb - i - 8 * u) : Math.max(V.st + 20 * u, h / 2 - i / 2 + 8 * u);
    if (po) { c.fillStyle = 'rgba(4,7,16,0.45)'; c.fillRect(0, y - 18 * u, W, i + 16 * u); }
    L.text(L.t('night') + ' ' + n, x, y, 13, C.acc, al, 800, k); y += 27 * u; L.text(w.name, x, y, size, '#eaf8ff', al, 800, k); y += 28 * u; for (i = 0; i < ls.length; i++) { L.text(ls[i], x, y, 14, C.ink, al, 600, L.clamp(t * 2.4 - 0.3 - i * 0.25, 0, 1)); y += 18 * u; } y += 7 * u;
    L.text(L.t('goalB') + ': ' + nb, x, y, 13, '#ffb49a', al, 700, k); y += 18 * u; L.text(L.t('goalP') + ': ' + np, x, y, 13, '#8dffc8', al, 700, k); y += 18 * u; if (f.up) { L.text(L.t('kept') + ': ' + L.t('u_' + f.up), x, y, 12, C.en, al, 700, k); y += 20 * u; }
    if (U.button('go', po ? W / 2 - 90 * u : x, y + 2 * u, 180 * u, 40 * u, L.t('start'), { main: true, size: 15, off: t < 0.35 })) L.go('map', {});
    if (t < 0.5) { c.globalAlpha = 1 - t * 2; c.fillStyle = '#e8f6ff'; c.fillRect(0, 0, W, h); c.globalAlpha = 1; }
  }
  Sc.rift = {
    enter: function (o) { f = { t: 0, up: o && o.up, a: false }; H.clear(); L.audio.mood = 'zegar'; L.audio.play('jump', 0.9, 0.62); L.planetWarm('g:oruna'); },
    update: function (dt) { var a = Math.floor(f.t * 3); f.t += dt; if (f.t < FT && Math.floor(f.t * 3) !== a) L.audio.play('tik', 0.6, 1 + f.t * 0.25); if (f.t >= FT && !f.a) { f.a = true; L.audio.mood = 'map'; L.audio.play('arrive', 0.8); } },
    draw: function () { var u = V.u; if (f.t >= FT) { card(f.t - FT); return; } clocks(f.t); if (U.button('go', V.W / 2 - 60 * u, V.H - V.sb - 46 * u, 120 * u, 34 * u, L.t('skip'), { size: 12, off: f.t < 0.3 })) f.t = FT; }
  };
  Sc.rift.state = function () { return f; };
})(window.L);

/* Ekran "O pierwowzorze": historia gry, z ktorej wzial sie Kordon, i to, co u nas jest inne.
   Obrazy sa prawdziwe: zrzut od wlasciciela projektu (img/oryginal-1.jpg) i filmy z tamtej gry w odtwarzaczu YouTube, ktory sam je podaje; w grze nie ma ich kopii.
   Nowy zrzut: plik do game/img, wpis { img: 'plik.jpg', cap: 'klucz' } w PAGES; build.js sam dolaczy go do wydania. */
(function (L) {
  'use strict';
  var V = L.view, C = L.col, U = L.ui, I = L.inp, sin = Math.sin, cos = Math.cos, RA = 0.62, PG = 4;
  var PAGES = [{ img: 'oryginal-1.jpg', cap: 'abC0' }, { vid: 'Ua1rjNbe6OE', cap: 'abC1' }, { vid: 'jk4m21R3W50', cap: 'abC2' }, { cap: 'abC3' }];
  var LINKS = [['abFilm', 'https://www.youtube.com/watch?v=Ua1rjNbe6OE'], ['abShots', 'https://spectrumcomputing.co.uk/entry/4828/ZX-Spectrum/Star_Raiders_II']];
  var ab = { page: 0, t: 0, back: 'title' }, A = [], FR = null, IM = {}, m = { b: {} };

  /* prawdziwe <a> nad przyciskiem: przegladarka otwiera karte tylko z prawdziwego dotkniecia */
  function at(s, x, y, w, h) { s.display = 'block'; s.left = x + 'px'; s.top = y + 'px'; s.width = w + 'px'; s.height = h + 'px'; }
  function can() { return !!(document.body && document.body.appendChild); }
  function link(n, x, y, w, h, url, name) { var a = A[n]; if (!a) { if (!can()) return; a = A[n] = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.style.cssText = 'position:absolute;z-index:5;display:block'; document.body.appendChild(a); } if (a.nm !== name) { a.nm = name; a.setAttribute('aria-label', name); } at(a.style, x, y, w, h); }
  /* odtwarzacz powstaje dopiero na swojej stronie i znika razem z nia, wiec bez wejscia tutaj gra nie laczy sie z YouTube. Stare Safari nie umie go pokazac: zostaje odnosnik */
  function film() { return can() && typeof window.fetch === 'function' && navigator.onLine !== false && !L.noNet; }
  function frame(id, x, y, w, h) {
    if (FR && FR.vid !== id) unframe(); if (!FR) { FR = document.createElement('iframe'); FR.vid = id; FR.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin'); FR.setAttribute('allow', 'encrypted-media; fullscreen; picture-in-picture'); FR.setAttribute('allowfullscreen', ''); FR.title = L.t(PAGES[ab.page].cap); FR.style.cssText = 'position:absolute;z-index:5;border:0;background:#000'; FR.src = 'https://www.youtube-nocookie.com/embed/' + id + '?rel=0&playsinline=1'; document.body.appendChild(FR); window.addEventListener('blur', quiet, false); }
    at(FR.style, x, y, w, h);
  }
  function quiet() { if (FR && document.activeElement === FR) L.audio.pause(true); } /* ktos wlaczyl film: muzyka gry milknie */
  function unframe() { if (!FR) return; window.removeEventListener('blur', quiet, false); FR.src = 'about:blank'; document.body.removeChild(FR); FR = null; L.audio.pause(false); }
  function shot(f) { var g = IM[f]; if (!g && typeof Image !== 'undefined') { g = IM[f] = new Image(); g.src = 'img/' + f; } return g && g.width > 0 && g.complete !== false ? g : null; }

  L.scenes.about = {
    enter: function (o) { ab.page = 0; ab.t = 0; ab.back = o.back || 'title'; }, leave: function () { unframe(); A.forEach(function (a) { if (a) a.style.display = 'none'; }); IM = {}; }, update: function (dt) { ab.t += dt; },
    strona: function (k) { unframe(); ab.page = k % PG; ab.t = 0; },
    draw: function () {
      var u = V.u, c = L.ctx, po = V.portrait, k = ab.page, P = PAGES[k], x0 = V.sl + (po ? 18 : 22) * u, x1 = V.W - V.sr - (po ? 18 : 22) * u, y = V.st + 24 * u, full = x1 - x0, bh = 34 * u, yb = V.H - V.sb - bh - 10 * u, pw, ph, px, tx, tw, ty, i, g, ls, size = 12.5, lh, room, bw;
      L.basisFrom(L.cam, sin(2.1), 0, cos(2.1), 0); L.drawSky(0, 'pustka', 0.35); L.spaced(L.t('abT' + k), V.W / 2, y, 17, C.acc, 2, 800); y += 20 * u;
      if (po) { pw = Math.min(full, (yb - y) * 0.42 / RA); ph = pw * RA; px = V.W / 2 - pw / 2; tx = x0; tw = full; ty = y + ph + 30 * u; }
      else { pw = Math.min(full * 0.48, (yb - y - 30 * u) / RA); ph = pw * RA; px = x1 - pw; tx = x0; tw = full - pw - 20 * u; ty = y + 8 * u; }
      c.globalAlpha = 1; c.fillStyle = k === 3 ? '#070b18' : '#000'; c.fillRect(px, y, pw, ph); c.strokeStyle = C.line; c.lineWidth = Math.max(1, u); L.rr(px, y, pw, ph, 0); c.stroke();
      if (P.img) { g = shot(P.img); if (g) { lh = Math.min(pw / g.width, ph / g.height); c.drawImage(g, px + (pw - g.width * lh) / 2, y + (ph - g.height * lh) / 2, g.width * lh, g.height * lh); } }
      else if (P.vid) { if (film()) { if (ab.t > 0.2) frame(P.vid, px, y, pw, ph); } else { ls = L.wrap(L.t('abNet'), pw - 30 * u, 12, 600); for (i = 0; i < ls.length; i++) L.text(ls[i], px + pw / 2, y + ph / 2 + (i - (ls.length - 1) / 2) * 16 * u, 12, C.dim, 'center', 600); } }
      else hetman(px, y, pw, ph);
      L.text(L.t(P.cap), px + pw / 2, y + ph + 11 * u, U.fit(L.t(P.cap), 9, pw), C.dim, 'center', 600);
      room = yb - ty - 6 * u; i = [k, tw, room, L.opt.lang].join(); size = ab.key === i ? ab.size : po ? 15 : 17; for (;;) { ls = L.wrap(L.t('ab' + k), tw, size, 600); lh = size * 1.27 * u; if (ls.length * lh <= room || size < 8) break; size -= 0.5; } ab.key = i; ab.size = size; /* najwiekszy druk, jaki sie miesci; liczony raz na strone i okno */ for (i = 0; i < ls.length; i++) L.text(ls[i], tx, ty + lh * (i + 0.4), size, C.ink, 'left', 600);
      bw = (full - 3 * 8 * u) / 4; if (U.button('back', x0, yb, bw, bh, L.t('back'), { size: 11.5 }) || I.back) L.go(ab.back);
      for (i = 0; i < 2; i++) { if (U.button('lk' + i, x0 + (i + 1) * (bw + 8 * u), yb, bw, bh, L.t(LINKS[i][0] + (po ? 'P' : '')), { size: 11.5 })) window.open(LINKS[i][1], '_blank'); /* klawisze i pad; palec i mysz trafiaja w <a> */ link(i, x0 + (i + 1) * (bw + 8 * u), yb, bw, bh, LINKS[i][1], L.t(LINKS[i][0])); }
      if (U.button('more', x0 + 3 * (bw + 8 * u), yb, bw, bh, (k + 1) + ' / ' + PG + '  ›', { main: true, size: 11.5 })) L.scenes.about.strona(k + 1);
    }
  };
  /* ostatnia strona: nasz Hetman obok tekstu o roznicach */
  function hetman(x, y, w, h) {
    var f = V.f, cx = V.cx, cy = V.cy, lc; V.cx = x + w / 2; V.cy = y + h / 2; V.f = h * 1.9;
    L.add(); L.glow(V.cx, V.cy, h * 0.62, '#7a4aff', 0.5, true); L.norm(); L.basisFrom(L.cam, 0, 0, 1, 0); L.cam.x = L.cam.y = L.cam.z = 0; L.basisFrom(m.b, sin(ab.t * 0.35 + 0.6), 0.12, cos(ab.t * 0.35 + 0.6), 0.1); lc = L.lightCam({ x: -0.55, y: 0.62, z: -0.56 }); L.drawModel(L.models.hetman, 0, 0, 300, m.b, 52, 0.5 + 0.5 * sin(ab.t * 0.9), 0, 1, { x: lc.x, y: lc.y, z: lc.z }); V.f = f; V.cx = cx; V.cy = cy;
  }
})(window.L);

/* Drugi sposob rysowania: WebGL. Canvas zostaje wzorcem i zapasem.
   L.engine wybiera, kto rysuje dana klatke. L.G istnieje tylko wtedy, gdy rysuje WebGL.
   Kontekst "ctx" z tego pliku ma te same polecenia co canvas 2D, wiec sceny i przyrzady nie wiedza, kto rysuje.
   Cala klatka zbiera sie w jednej tablicy wierzcholkow i na koncu idzie do karty jednym przeslaniem.
   Ciezkie rzeczy (niebo, grunt, statki, miasta) leza na stale w pamieci karty: glfx.js. */
(function (L) {
  'use strict';
  var SLOW = 24, HEAVY = 15, FIT = 25; /* progi: procesor w ms; karta: ms razy milion pikseli. Zmierzone: iPad 4 14 i 11 ms (2,6 mln pikseli: z wygladzaniem 23 klatki, bez niego 40), iPhone 6 9 i 11 ms (1 mln: 60 klatek z wygladzaniem) */
  var V = L.view, gl = null, cv = null, cv2 = null, ctx2 = null, G = null, TAU = Math.PI * 2;

  /* ---------- wybor silnika: jedyne miejsce w kodzie ----------
     umie / nie: jawna lista ekranow. Ekran spoza obu list to blad w tescie, a w grze rysuje go Canvas. */
  var E = L.engine = { now: 'canvas', on: false, was: false, G: null, lost: 0, why: '', aa: null /* true i false wymuszaja */, den: 0, gen: true /* teren i niebo liczy karta */, bump: true /* wypuklosci; wylaczone = obraz taki jak na Canvas */, umie: { space: 1 }, nie: { title: 1, brief: 1, map: 1, jump: 1, dock: 1, settings: 1, help: 1, surface: 1, over: 1, rift: 1, about: 1 } };
  E.canvas = function () { return E.now === 'webgl' ? cv : cv2; };
  /* ?gl=0 i ?gl=1 w adresie wymuszaja silnik, do porownan i diagnozy */
  E.want = function () { var m = /[?&]gl=([01])/.exec(window.location && location.search || ''); return m ? m[1] === '1' ? 'webgl' : 'canvas' : L.opt.engine; }; /* auto, webgl albo canvas */
  E.can = function () { return !!window.WebGLRenderingContext; };
  /* szybkosc procesora w ms: te same mnozenia, ktore robi klatka. Liczona tylko wtedy, gdy WebGL jest i gracz zostawil wybor grze */
  E.bench = function () { var a = new Float32Array(1024), best = 1e9, k, i, t, x = 0.5, y = 0.25, z = 1; for (k = 0; k < 4; k++) { t = new Date().getTime(); for (i = 0; i < 400000; i++) { x = x * 0.999 + y * 0.001; y = y * 0.998 - x * 0.002 + 0.001; z = z * 0.5 + x * y; a[i & 1023] = z; } best = Math.min(best, new Date().getTime() - t); } E.sum = a[7]; return best; };
  E.fast = function () { var c; if (!E.can()) return false; c = L.store.get('cpu'); if (typeof c !== 'number') L.store.set('cpu', c = E.bench()); return c < SLOW; };
  E.init = function (canvas2d, c2) { var w = E.want(); cv2 = canvas2d; ctx2 = c2; if (w === 'webgl' || w === 'auto' && E.fast()) E.on = start(); };
  /* zmiana w ustawieniach dziala od nastepnej klatki */
  E.set = function (v) { var w; L.opt.engine = v; w = E.want(); w = w === 'webgl' || w === 'auto' && E.fast(); if (w && !E.on && E.lost < 3) { E.why = ''; if (G && gl && !gl.isContextLost()) { E.on = true; resize(); } else E.on = start(); } else if (!w) E.on = false; };
  /* karta: 6 warstw na obrazie 1024 x 1024, ms. Wolna karta rysuje bez sprzetowego wygladzania krawedzi, bo na iPadzie 4 zabiera ono prawie polowe klatki; przy gestym ekranie prawie tego nie widac */
  function probe() { var i, k, t = 0, m = 1e9, p = new Uint8Array(4); cv.width = cv.height = 1024; for (k = 0; k < 3; k++) { t = new Date().getTime(); G.open(); for (i = 0; i < 6; i++) if (room(4, 6, AT)) raw(0, 0, 1024, 1024, 0, 0, 0.5, 0.5, 0x01010101); G.flush(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, p); t = new Date().getTime() - t; if (k) m = Math.min(m, t); } return m; } /* pierwszy raz rozgrzewa */
  function smoothing() { var k; if (E.aa !== null) return E.aa; k = E.card === undefined ? L.store.get('karta') : E.card; return typeof k !== 'number' || k * L.pixels(L.opt.quality >= 0 ? L.opt.quality : 3) / 1e6 < HEAVY; }
  /* gestosc obrazu na start: najwieksza, ktora karta zdazy narysowac. iPad 4 dostaje 1,5 zamiast 2, iPhone 6 pelne 2 */
  function fit() { var a = [2, 1.5, 1.25], i, m = (window.innerWidth || 480) * (window.innerHeight || 320) / 1e6; for (i = 0; i < 3; i++) if (E.card * Math.min(2.6, m * a[i] * a[i]) < FIT) return a[i]; return 1; }
  function again() { var x = gl.getExtension('WEBGL_lose_context'); if (cv.parentNode) cv.parentNode.removeChild(cv); cv = null; G = null; if (x) x.loseContext(); gl = null; E.was = null; return start(); } /* inne wygladzanie wymaga nowego kontekstu */
  /* plynnosc pilnowana w trakcie gry: najpierw spada gestosc obrazu, detale zostaja. Gdy to nic nie daje (np. tryb oszczedzania baterii sam ogranicza obraz do 30 klatek), wraca */
  var TOO = 27; /* ms: ponizej 37 klatek. Rowne 40, gdy co druga klatka czeka na karte, zmierzylem na iPadzie 4 takze przy gestosci 1, wiec zmniejszanie obrazu nic tam nie da */
  var tc = 0, ta = 0, tl = 0, was = 0, old = 0, lock = false;
  E.tune = function (ms) { var k; /* w czasie przygotowywania tekstur nie mierzymy: to chwilowe */
    if (lock || L.opt.quality >= 0 || ms > 250 || G && G.waiting || L.planetBusy() || (k = L.city.state()) && k.fade < 1) { tc = ta = 0; return; } ta += ms; if (++tc < 60) return; ms = ta / tc; tc = ta = 0;
    if (was < 0) { was = -was; return; } if (was) { if (ms > was * 0.9) { lock = true; E.den = old; L.resize(); } else L.store.set('gest', E.den); was = 0; return; }
    if (ms < TOO) { tl = 0; return; } if (++tl < 2 || V.s <= 1) return; tl = 0; was = -ms; old = E.den; E.den = V.s > 1.55 ? 1.5 : V.s > 1.3 ? 1.25 : 1; L.resize();
  };
  function start() {
    var aa = smoothing(), k, o = { alpha: false, depth: true, stencil: false, antialias: aa, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' };
    try {
      if (!cv) {
        cv = document.createElement('canvas'); cv.style.pointerEvents = 'none'; cv.style.visibility = 'hidden';
        cv.addEventListener('webglcontextlost', function (e) { if (this !== cv) return; e.preventDefault(); E.on = false; E.lost++; E.why = 'utrata kontekstu'; }, false); /* juz nastepna klatke rysuje Canvas */
        cv.addEventListener('webglcontextrestored', function () { if (this === cv && E.lost < 3) E.on = start(); }, false); /* po trzech utratach Canvas zostaje do konca sesji */
        if (cv2.parentNode) cv2.parentNode.insertBefore(cv, cv2.nextSibling);
      }
      gl = cv.getContext('webgl', o) || cv.getContext('experimental-webgl', o); if (!gl) { E.why = 'brak WebGL'; return false; }
      if (gl.getParameter(gl.MAX_TEXTURE_SIZE) < 2048) { E.why = 'za male tekstury'; return false; }
      build(); if (E.card === undefined) { k = L.store.get('karta'); if (typeof k !== 'number') L.store.set('karta', k = probe()); E.card = k; } E.smooth = aa; if (smoothing() !== aa) return again();
      if (!E.den) E.den = L.store.get('gest') || fit(); resize(); return true;
    } catch (e) { E.why = String(e && e.message || e); G = null; return false; }
  }
  var odd = false, beat = 0; function prep() { var g = G.gen; odd = !odd; return odd || !g ? G.step() || !!g && g.step() : g.step() || G.step(); } /* na zmiane modele i tekstury, po jednym kawalku na klatke */
  /* ekran wczytywania: kilka krokow na klatke; zwraca, ile juz jest gotowe (0..1) */
  E.prepare = function () {
    var n = L.sim.node(L.S.loc), w = n.t === 'world', t = new Date().getTime(), i, a, b = true, c = false, k = 0, d; L.sky.warm(n); L.planetHQ(L.skyKey(L.sky.of(n)), 0); if (w) L.planetHQ('g:' + n.k, 0); /* to, na co czekamy, ma pierwszenstwo */
    for (i = 0; i < 40 && new Date().getTime() - t < 30; i++) { a = warmText() || warmFx() || G.step(); if (b) { b = k++ < 2 && !!G.gen && G.gen.step(); } if (w && L.q.city && !c) c = L.city.warm(n.k, n.lights.length); if (!a && !b && (c || !w || !L.q.city)) break; }
    d = L.city.state(); return (a ? 0.19 * G.left() : 0.2) + (!w || !L.q.city || c ? 0.3 : d ? 0.3 * Math.min(0.99, d.g.reduce(function (s, g) { return s + g.s; }, 0) / (n.lights.length * L.city.STEPS)) : 0) + 0.4 * L.planetPart(L.skyKey(L.sky.of(n))) * (w ? L.planetPart('g:' + n.k) : 1) + (!E.bump || !G.gen || !G.gen.can('S', 'pustka') || G.plate ? 0.1 : 0) + 1e-9;
  };
  /* wolane co klatke przed rysowaniem; scena, ktorej WebGL nie umie, idzie na Canvas */
  E.pick = function (scene) {
    if (E.was !== E.on) { E.was = E.on; L.city.drop(); L.planetDrop('g:'); L.planetDrop('S:'); } /* zmiana silnika: duze obrazy leza albo na plotnach, albo na karcie */
    beat = (beat + 1) % 4; E.turn = !E.on || E.card <= 7 || beat === 2; /* kiedy mapie wolno liczyc miasta */ if (E.on && G.step && (E.now === 'webgl' || E.card <= 7 || !beat)) try { /* na wolnej karcie ekrany Canvas przygotowuja walke co czwarta klatke */
       if (G.full && !G.live) fresh(); G.waiting = (scene !== 'jump' || E.card <= 3) && (L.q === L.glLevel() && (warmText() || warmFx()) || prep()); } catch (e) { fail(e); }
    var w = E.on && E.umie[scene] && !gl.isContextLost() ? 'webgl' : 'canvas'; if (w !== E.now) { E.now = w; L.G = w === 'webgl' ? G : null; L.setCtx(w === 'webgl' ? X : ctx2, w === 'webgl' ? cv : cv2); cv.style.visibility = w === 'webgl' ? 'visible' : 'hidden'; if (L.opt.quality < 0) L.setQuality(L.guessQuality()); } /* kazdy silnik ma wlasny poziom jakosci: pelne detale na Canvas przeladowuja karte na iPadzie 4 */
    if (w === 'webgl') G.open();
  };
  E.end = function () { if (E.now === 'webgl') { try { G.flush(); } catch (e) { fail(e); } } };
  E.fail = fail;
  function fail(e) { E.on = false; if (G) G.live = false; E.why = String(e && e.message || e); if (E.strict) throw e; }
  E.resize = function () { if (!E.on) return; if (smoothing() !== E.smooth) E.on = again(); else resize(); };
  function resize() { cv.width = cv2.width; cv.height = cv2.height; cv.style.width = cv2.style.width; cv.style.height = cv2.style.height; if (G) G.sized(); }
  /* czegos brakuje: w testach wyjatek, w grze ten ekran wraca na Canvas */
  function brak(s) { var e = new Error('WebGL nie umie: ' + s); if (E.strict) throw e; E.why = e.message; E.umie[L.sceneName()] = 0; E.was = null; }

  /* ---------- bufory klatki ---------- */
  var MAXV = 65000, MAXI = 180000, AB = null, F = null, U = null, IX = null, nv = 0, ni = 0, VB = [], IB = [], ring = 0;
  var C = [], nc = 0, cur = null, P2 = null, st = { dc: 0, tr: 0 /* indeksy */, tex: 0, mem: 0, ms: 0, v: 0, i: 0 };
  function cmd(k, t) { var c = C[nc]; if (!c) c = C[nc] = { k: 0, t: null, i: 0, n: 0, f: null, o: null, a: new Float32Array(64), m: null }; if (!c.m) c.m = c.a.subarray(0, 9); nc++; c.k = k; c.t = t; c.i = ni; c.n = 0; c.f = null; c.o = null; cur = k === 0 ? c : null; return c; }
  /* miejsce na n wierzcholkow i m indeksow w teksturze t; zwraca false, gdy klatka jest pelna (nie zdarza sie w grze) */
  function room(n, m, t) { if (nv + n > MAXV || ni + m > MAXI) return false; if (!cur || cur.t !== t) cmd(0, t); cur.n += m; return true; }
  function vert(x, y, u, v, c) { var o = nv * 5; F[o] = x; F[o + 1] = y; F[o + 2] = u; F[o + 3] = v; U[o + 4] = c; nv++; }

  /* ---------- tekstury ---------- */
  var AT = null, AN = 2048, ax = 0, ay = 0, ah = 0, ep = 0, ALL = [], WU = 2 / 2048;
  function texture(w, h, mip, rep, lin) { var t = { id: gl.createTexture(), w: w, h: h, m: mip ? w * h * 5.33 : w * h * 4, g: gl }; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.id); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, rep ? rep === 'm' ? gl.MIRRORED_REPEAT : gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, rep ? rep === 'm' ? gl.MIRRORED_REPEAT : gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); st.mem += t.m; return t; }
  function free(t) { if (t && t.id) { if (t.g === gl) gl.deleteTexture(t.id); st.mem -= t.m; t.id = null; } }
  /* obraz w osobnej teksturze. mip wymaga potegi dwojki, wiec inny rozmiar trafia do wiekszej tekstury */
  function upload(im, mip, rep, w, h) {
    w = w || im.width; h = h || im.height; var t = texture(w, h, mip, rep); st.tex++; gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    if (w === im.width && h === im.height) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); else { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, im); }
    if (mip) gl.generateMipmap(gl.TEXTURE_2D); G.bound = null; return t;
  }
  function place(w, h) { /* polka w atlasie; null, gdy pelny */ w += 2; h += 2; if (ax + w > AN) { ax = 0; ay += ah; ah = 0; } if (ay + h > AN) return null; var p = { x: ax + 1, y: ay + 1 }; ax += w; if (h > ah) ah = h; return p; }
  /* czysci caly atlas: bez tego na brzegach obrazkow przeswituja stare litery jako linie na niebie */
  var ONE = null, scale = 0; function fresh() { G.full = false; ep++; ax = ay = ah = 0; FT = {}; nft = 0; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, AT.id); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, AN, AN, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); put(ONE, place(8, 8)); }
  function put(im, p) { st.tex++; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, AT.id); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texSubImage2D(gl.TEXTURE_2D, 0, p.x, p.y, gl.RGBA, gl.UNSIGNED_BYTE, im); G.bound = null; }
  /* zapis o obrazie: gdzie lezy na karcie. Maly trafia do atlasu, duzy ma wlasna teksture */
  function rec(im) {
    var r = im._gl, p; if (r && r.g === gl && r.w === im.width && r.h === im.height && (r.own || r.ep === ep)) return r; if (r && r.own) free(r.t);
    if (im.width <= 256 && im.height <= 256 && !im.own && (p = place(im.width, im.height))) { put(im, p); r = { g: gl, t: AT, x: p.x, y: p.y, su: 1 / AN, sv: 1 / AN, w: im.width, h: im.height, own: false, ep: ep }; }
    else { p = im.width === im.height && !(im.width & im.width - 1); r = { g: gl, t: upload(im, p), x: 0, y: 0, su: 1 / im.width, sv: 1 / im.height, w: im.width, h: im.height, own: true, im: im }; ALL.push(r); }
    im._gl = r; return r;
  }
  /* obrazy oddane przez gre (szerokosc 1) zwalniaja tez miejsce na karcie */
  function sweep() { for (var i = ALL.length - 1; i >= 0; i--) if (ALL[i].g !== gl || ALL[i].im.width !== ALL[i].w || ALL[i].im.height !== ALL[i].h) { free(ALL[i].t); ALL.splice(i, 1); } }

  /* ---------- kolory ---------- */
  var COL = {}, ncol = 0, LE = true;
  function color(s) {
    var c = COL[s], m, n; if (c) return c; if (ncol++ > 3000) { COL = {}; ncol = 0; }
    if (s.charAt(0) === '#') { if (s.length === 4) s = '#' + s.charAt(1) + s.charAt(1) + s.charAt(2) + s.charAt(2) + s.charAt(3) + s.charAt(3); n = parseInt(s.slice(1), 16); c = [n >> 16 & 255, n >> 8 & 255, n & 255, 1]; }
    else { m = /rgba?\(([^)]+)\)/.exec(s); if (!m) { brak('kolor ' + s); return [255, 0, 255, 1]; } m = m[1].split(','); c = [+m[0], +m[1], +m[2], m.length > 3 ? +m[3] : 1]; }
    return (COL[s] = c);
  }
  function pack(r, g, b, a, add) { var A = a < 0 ? 0 : a > 1 ? 1 : a; r = r * A + 0.5 | 0; g = g * A + 0.5 | 0; b = b * A + 0.5 | 0; A = add ? 0 : A * 255 + 0.5 | 0; return ((A << 24) | (b << 16) | (g << 8) | r) >>> 0; } /* dodawanie swiatla to krycie 0 przy kolorach juz pomnozonych przez przezroczystosc */

  /* ---------- polecenia jak w canvas 2D ---------- */
  var X = { canvas: null, fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', globalAlpha: 1, globalCompositeOperation: 'source-over', font: '600 10px sans-serif', textAlign: 'left', textBaseline: 'alphabetic', gl: true };
  var a0 = 1, b0 = 0, c0 = 0, d0 = 1, e0 = 0, f0 = 0, SK = [], sk = 0; /* macierz i stos */
  var PX = new Float32Array(20000), PY = new Float32Array(20000), np = 0, SB = new Int32Array(4000), SC = new Uint8Array(4000), ns = 0, lx = 0, ly = 0;
  function add() { var g = X.globalCompositeOperation; if (g === 'lighter') return true; if (g !== 'source-over') brak('mieszanie ' + g); return false; }
  function paint(s) { var c = color(s); return pack(c[0], c[1], c[2], c[3] * X.globalAlpha, add()); }
  X.save = function () { var s = SK[sk]; if (!s) s = SK[sk] = { m: new Float64Array(6) }; sk++; s.m[0] = a0; s.m[1] = b0; s.m[2] = c0; s.m[3] = d0; s.m[4] = e0; s.m[5] = f0; s.ga = X.globalAlpha; s.gc = X.globalCompositeOperation; s.fs = X.fillStyle; s.ss = X.strokeStyle; s.lw = X.lineWidth; s.lc = X.lineCap; s.lj = X.lineJoin; s.fo = X.font; s.ta = X.textAlign; s.tb = X.textBaseline; };
  X.restore = function () { if (!sk) return; var s = SK[--sk]; a0 = s.m[0]; b0 = s.m[1]; c0 = s.m[2]; d0 = s.m[3]; e0 = s.m[4]; f0 = s.m[5]; X.globalAlpha = s.ga; X.globalCompositeOperation = s.gc; X.fillStyle = s.fs; X.strokeStyle = s.ss; X.lineWidth = s.lw; X.lineCap = s.lc; X.lineJoin = s.lj; X.font = s.fo; X.textAlign = s.ta; X.textBaseline = s.tb; };
  X.setTransform = function (a, b, c, d, e, f) { a0 = a; b0 = b; c0 = c; d0 = d; e0 = e; f0 = f; };
  X.transform = function (a, b, c, d, e, f) { var A = a0, B = b0, Q = c0, D = d0; a0 = A * a + Q * b; b0 = B * a + D * b; c0 = A * c + Q * d; d0 = B * c + D * d; e0 += A * e + Q * f; f0 += B * e + D * f; };
  X.translate = function (x, y) { e0 += a0 * x + c0 * y; f0 += b0 * x + d0 * y; };
  X.scale = function (x, y) { a0 *= x; b0 *= x; c0 *= y; d0 *= y; };
  X.rotate = function (r) { var c = Math.cos(r), s = Math.sin(r), A = a0, B = b0; a0 = A * c + c0 * s; b0 = B * c + d0 * s; c0 = c0 * c - A * s; d0 = d0 * c - B * s; };
  X.fillRect = function (x, y, w, h) { if (room(4, 6, AT)) rect(x, y, w, h, WU, WU, WU, WU, paint(X.fillStyle)); };
  function rect(x, y, w, h, u, v, u1, v1, c) {
    var o = nv * 5, i = ni, n = nv, px = a0 * x + c0 * y + e0, py = b0 * x + d0 * y + f0, wx = a0 * w, wy = b0 * w, hx = c0 * h, hy = d0 * h;
    F[o] = px; F[o + 1] = py; F[o + 2] = u; F[o + 3] = v; U[o + 4] = c; F[o + 5] = px + wx; F[o + 6] = py + wy; F[o + 7] = u1; F[o + 8] = v; U[o + 9] = c; F[o + 10] = px + wx + hx; F[o + 11] = py + wy + hy; F[o + 12] = u1; F[o + 13] = v1; U[o + 14] = c; F[o + 15] = px + hx; F[o + 16] = py + hy; F[o + 17] = u; F[o + 18] = v1; U[o + 19] = c;
    IX[i] = n; IX[i + 1] = n + 1; IX[i + 2] = n + 2; IX[i + 3] = n; IX[i + 4] = n + 2; IX[i + 5] = n + 3; nv += 4; ni += 6;
  }
  X.drawImage = function (im, a, b, c, d, e, f, g, h) {
    var T = im.tint, r = rec(T ? im.base : im), A = X.globalAlpha, w; if (!r || A <= 0) return; if (arguments.length < 9) { if (arguments.length < 5) { c = im.width; d = im.height; } e = a; f = b; g = c; h = d; a = b = 0; c = r.w; d = r.h; } if (!room(4, 6, r.t)) return;
    if (T) { T = color(T); w = pack(T[0], T[1], T[2], A, add()); } else { w = A >= 1 ? 255 : A * 255 + 0.5 | 0; w = ((add() ? 0 : w << 24) | (w << 16) | (w << 8) | w) >>> 0; } rect(e, f, g, h, (r.x + a) * r.su, (r.y + b) * r.sv, (r.x + a + c) * r.su, (r.y + b + d) * r.sv, w);
  };
  /* sciezki: punkty od razu w pikselach obrazu */
  X.beginPath = function () { np = 0; ns = 0; };
  function push(x, y) { if (np < 19990) { PX[np] = x; PY[np] = y; np++; } }
  X.moveTo = function (x, y) { if (ns < 3990) { SB[ns] = np; SC[ns] = 0; ns++; } push(a0 * x + c0 * y + e0, b0 * x + d0 * y + f0); lx = x; ly = y; };
  X.lineTo = function (x, y) { if (!ns) { X.moveTo(x, y); return; } push(a0 * x + c0 * y + e0, b0 * x + d0 * y + f0); lx = x; ly = y; };
  X.closePath = function () { if (ns) SC[ns - 1] = 1; };
  X.arc = function (x, y, r, a, b, ccw) {
    var d = b - a, n, i, q; if (!ccw) { if (d >= TAU) d = TAU; else { d %= TAU; if (d < 0) d += TAU; } } else if (-d >= TAU) d = -TAU; else { d %= TAU; if (d > 0) d -= TAU; }
    n = Math.max(6, Math.min(120, Math.ceil(Math.abs(d) * Math.sqrt(r * Math.sqrt(Math.abs(a0 * d0 - b0 * c0))) * 0.95))); for (i = 0; i <= n; i++) { q = a + d * i / n; X.lineTo(x + Math.cos(q) * r, y + Math.sin(q) * r); } if (Math.abs(d) >= TAU - 1e-6) { np--; X.closePath(); }
  };
  X.quadraticCurveTo = function (cx, cy, x, y) { var i, q, p, x0 = lx, y0 = ly; for (i = 1; i <= 10; i++) { q = i / 10; p = 1 - q; X.lineTo(p * p * x0 + 2 * p * q * cx + q * q * x, p * p * y0 + 2 * p * q * cy + q * q * y); } };
  X.rect = function (x, y, w, h) { X.moveTo(x, y); X.lineTo(x + w, y); X.lineTo(x + w, y + h); X.lineTo(x, y + h); X.closePath(); };
  var TR = new Int32Array(4000);
  X.fill = function () {
    var c = paint(X.fillStyle), s, i, a, n, q, v, o, sg; for (s = 0; s < ns; s++) {
      a = SB[s]; n = (s + 1 < ns ? SB[s + 1] : np) - a; if (n < 3 || !room(n, (n - 2) * 3, AT)) continue; v = nv; o = 0; sg = 0;
      for (i = 0; i < n; i++) { vert(PX[a + i], PY[a + i], WU, WU, c); q = turn(a + i, a + (i + 1) % n, a + (i + 2) % n); if (q > 0.01) sg |= 1; else if (q < -0.01) sg |= 2; }
      if (sg !== 3) for (i = 1; i < n - 1; i++) { IX[ni++] = v; IX[ni++] = v + i; IX[ni++] = v + i + 1; } else ears(a, n, v);
    }
  };
  function turn(a, b, c) { return (PX[b] - PX[a]) * (PY[c] - PY[b]) - (PY[b] - PY[a]) * (PX[c] - PX[b]); }
  function ears(a, n, v) { /* wielokat wklesly: odcinanie uszu */
    var i, j, m = n, ar = 0, g = 0, p, q, r, ok, left = (n - 2) * 3, x, y; for (i = 0; i < n; i++) { TR[i] = i; j = (i + 1) % n; ar += PX[a + i] * PY[a + j] - PX[a + j] * PY[a + i]; } i = 0;
    while (m > 2 && g++ < n * n) {
      p = TR[i % m]; q = TR[(i + 1) % m]; r = TR[(i + 2) % m]; ok = turn(a + p, a + q, a + r) * ar > 0;
      if (ok) for (j = 0; j < m; j++) { x = TR[j]; if (x === p || x === q || x === r) continue; y = turn(a + p, a + q, a + x) * ar > 0 && turn(a + q, a + r, a + x) * ar > 0 && turn(a + r, a + p, a + x) * ar > 0; if (y) { ok = false; break; } }
      if (ok || g > n * n - m) { IX[ni++] = v + p; IX[ni++] = v + q; IX[ni++] = v + r; left -= 3; for (j = (i + 1) % m; j < m - 1; j++) TR[j] = TR[j + 1]; m--; } else i++;
    }
    while (left > 0) { IX[ni++] = v; left--; }
  }
  /* kreska to wstega z miekkimi brzegami szerokosci piksela: dokladnie tak wyglada wygladzona kreska w canvasie */
  function lane(x, y, nx, ny, o, i, c) { vert(x + nx * o, y + ny * o, WU, WU, 0); vert(x + nx * i, y + ny * i, WU, WU, c); vert(x - nx * i, y - ny * i, WU, WU, c); vert(x - nx * o, y - ny * o, WU, WU, 0); }
  function join() { var v = nv - 8, k; for (k = 0; k < 3; k++) { IX[ni++] = v + k; IX[ni++] = v + k + 1; IX[ni++] = v + k + 4; IX[ni++] = v + k + 1; IX[ni++] = v + k + 5; IX[ni++] = v + k + 4; } cur.n += 18; }
  var QX = new Float32Array(20010), QY = new Float32Array(20010), CAP = [0.35, 0.94, 0.7, 0.71, 0.92, 0.39, 1, 0.06];
  X.stroke = function () {
    var w = X.lineWidth * Math.sqrt(Math.abs(a0 * d0 - b0 * c0)), q = color(X.strokeStyle), c = pack(q[0], q[1], q[2], q[3] * X.globalAlpha * Math.min(1, w), add()), out = (w + 1) / 2, inn = Math.abs(w - 1) / 2, rnd = X.lineCap === 'round', s, i, a, n, m, x, y, cl, dx, dy, l, nx, ny, px, py, d, k, e;
    if (!(c >>> 0) || !(w > 0)) return;
    for (s = 0; s < ns; s++) {
      a = SB[s]; n = (s + 1 < ns ? SB[s + 1] : np) - a; cl = SC[s]; m = 0; for (i = 0; i < n; i++) { x = PX[a + i]; y = PY[a + i]; if (m && Math.abs(x - QX[m - 1]) + Math.abs(y - QY[m - 1]) < 0.02) continue; QX[m] = x; QY[m] = y; m++; } if (cl && m > 2 && Math.abs(QX[0] - QX[m - 1]) + Math.abs(QY[0] - QY[m - 1]) < 0.02) m--; if (m < 2) { if (!rnd || !m) continue; QX[1] = QX[0] + 0.03; QY[1] = QY[0]; m = 2; } if (m < 3) cl = 0;
      if (nv + m * 8 + 40 > MAXV || ni + m * 36 + 200 > MAXI) return; if (!cur || cur.t !== AT) cmd(0, AT); px = 0; py = 0; e = cl ? m + 1 : m;
      for (i = 0; i < e; i++) {
        k = i % m; x = QX[k]; y = QY[k]; if (i < e - 1 || cl) { d = (k + 1) % m; dx = QX[d] - x; dy = QY[d] - y; l = Math.sqrt(dx * dx + dy * dy) || 1; nx = -dy / l; ny = dx / l; } else { nx = px; ny = py; }
        if (!i) { if (cl) { dx = x - QX[m - 1]; dy = y - QY[m - 1]; l = Math.sqrt(dx * dx + dy * dy) || 1; px = -dy / l; py = dx / l; } else { px = nx; py = ny; if (rnd) for (k = w < 2.5 ? 6 : 0, l = 3; l >= 0; l--) { if (k && l !== 1) continue; d = CAP[l * 2] * w / 2; lane(x - ny * d, y + nx * d, nx, ny, CAP[l * 2 + 1] * w / 2 + 0.5, Math.max(0, CAP[l * 2 + 1] * w / 2 - 0.5), c); if (l < 3 && !k) join(); } } }
        d = (1 + px * nx + py * ny) / 2;
        if (d > 0.22) { dx = (px + nx) / 2 / d; dy = (py + ny) / 2 / d; lane(x, y, dx, dy, out, inn, c); if (i || rnd && !cl) join(); } else { lane(x, y, px, py, out, inn, c); if (i) join(); lane(x, y, nx, ny, out, inn, c); } /* ostry rog: dwa konce zamiast dlugiego kolca */
        px = nx; py = ny;
      }
      if (rnd && !cl) for (l = 0; l < 4; l++) { if (w < 2.5 && l !== 1) continue; d = CAP[l * 2] * w / 2; lane(x + py * d, y - px * d, px, py, CAP[l * 2 + 1] * w / 2 + 0.5, Math.max(0, CAP[l * 2 + 1] * w / 2 - 0.5), c); join(); }
    }
  };
  X.clearRect = X.clip = X.strokeRect = X.createPattern = X.putImageData = function () { brak('clearRect, clip, strokeRect, wzor albo putImageData na glownym plotnie'); };
  X.createRadialGradient = X.createLinearGradient = function () { brak('gradient na glownym plotnie'); return { addColorStop: function () {} }; };

  /* ---------- napisy: kazda litera raz trafia do atlasu, potem to zwykly kwadrat ---------- */
  var FT = {}, nft = 0, TC = null, TX = null, MW = {}, nmw = 0;
  function measure(font, s) { var k = font + '|' + s, w = MW[k]; if (w !== undefined) return w; if (nmw++ > 4000) { MW = {}; nmw = 0; } if (TX.font0 !== font) { TX.font = font; TX.font0 = font; } return (MW[k] = TX.measureText(s).width); }
  X.measureText = function (s) { MT.width = measure(X.font, s); return MT; }; var MT = { width: 0 };
  function face(font, k) { /* krój w pikselach obrazu, z dokladnoscia do cwierci piksela */
    var key = font + '|' + k, f = FT[key], m, px, q; if (f) return f; if (nft++ > 400) { FT = {}; nft = 1; } m = /^(.*?)([\d.]+)px (.*)$/.exec(font); if (!m) { brak('czcionka ' + font); return null; } px = m[2] * k; q = Math.max(4, Math.round(px * 4) / 4);
    f = FT[key] = FT['=' + m[1] + q] || (FT['=' + m[1] + q] = { f: m[1] + q + 'px ' + m[3], px: q, g: {}, s: [], n: q < 20 ? 4 : q < 40 ? 2 : 1, h: Math.ceil(q * 1.5) + 2, dy: null }); if (!f.dy) f.dy = lines(f); return (FT[key] = { q: f, r: px / q, lay: {}, n: 0 });
  }
  /* Przegladarka zaokragla linie pisma po swojemu (Safari inaczej niz Chrome), wiec sprawdzamy to na literze H: f.dy[j] = o ile pikseli nizej wypada napis, gdy y ma ulamek j / 4 */
  function lines(f) {
    var w = Math.ceil(f.px) + 4, d, j, x, y, s, top = 0, r = []; if (TC.width < w * 4 || TC.height < f.h + 2) { TC.width = Math.max(TC.width, w * 4); TC.height = Math.max(TC.height, f.h + 2); } TX.clearRect(0, 0, TC.width, TC.height); TX.font = f.f; TX.font0 = f.f; TX.textBaseline = 'middle'; TX.fillStyle = '#fff'; for (j = 0; j < 4; j++) TX.fillText('H', 2 + j * w, (f.h >> 1) + j / 4);
    d = TX.getImageData(0, 0, w * 4, f.h + 2).data; for (j = 0; j < 4; j++) { r[j] = 0; for (y = top = 0; y < f.h + 2; y++) { s = 0; for (x = 0; x < w; x++) s += d[(y * w * 4 + j * w + x) * 4 + 3]; if (s > top) top = s; if (s > top * 0.5 && s > 300) r[j] = y; } } for (j = 1; j < 4; j++) r[j] -= r[0]; r[0] = 0; return r;
  }
  /* caly alfabet kroju naraz: jedno przeslanie zamiast dziesiatek. Plotno ponizej 256 x 256 pikseli powierzchni, bo wieksze iOS trzyma na karcie i wolno oddaje */
  var ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.,:;!?+-/%()\u2013\u2026\u00d7ĄĆĘŁŃÓŚŹŻąćęłńóśźż';
  function strip(f, ph) {
    var i = 0, j, w, x, n, p, c, g, max = Math.min(AN - 4, Math.floor(65000 / f.h)), ws = [], at = []; f.s[ph] = true; if (TX.font0 !== f.f) { TX.font = f.f; TX.font0 = f.f; } for (j = 0; j < ABC.length; j++) ws.push(Math.ceil(TX.measureText(ABC.charAt(j)).width) + 5);
    while (i < ABC.length) { for (x = 0, n = i; n < ABC.length && x + ws[n] <= max; n++) { at[n] = x; x += ws[n]; } p = L.mk(x, f.h); c = p.getContext('2d'); c.font = f.f; c.textBaseline = 'middle'; c.fillStyle = '#fff'; for (j = i; j < n; j++) c.fillText(ABC.charAt(j), at[j] + 2 + ph / f.n, f.h >> 1); g = place(x, f.h); if (!g) { G.full = true; return; } put(p, g); p.width = p.height = 1; for (j = i; j < n; j++) f.g[ABC.charAt(j) + ph] = { x: g.x + at[j], y: g.y, w: ws[j] }; i = n; }
  }
  function glyph(f, ch, ph) {
    var k = ch + ph, g = f.g[k], w, p, x; if (g) return g; if (ch === ' ') return (f.g[k] = { w: 0 }); if (f.px < 36 && !f.s[ph]) { strip(f, ph); if (f.g[k]) return f.g[k]; } if (TX.font0 !== f.f) { TX.font = f.f; TX.font0 = f.f; } w = Math.ceil(TX.measureText(ch).width) + 5;
    p = L.mk(w, f.h); x = p.getContext('2d'); x.font = f.f; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.fillText(ch, 2 + ph / f.n, f.h >> 1);
    g = place(w, f.h); if (!g) { G.full = true; return (f.g[k] = { w: 0 }); } put(p, g); p.width = p.height = 1; return (f.g[k] = { x: g.x, y: g.y, w: w });
  }
  /* kroje z walki, przygotowane pod ekranami przed nia: po jednym pasku na klatke */
  var SIZES = [[9, 700], [10, 700], [11, 700], [12, 700], [13, 700], [13, 600], [9, 600]];
  /* to samo z blyskami, dymem i falami (fx.js): pierwsze uzycie w srodku walki to zaciecie, na iPadzie 4 nawet 0,2 s */
  var wk = 0, we = -1, wq = null; function warmFx() { var im, r, n = 0; if (we !== ep || wq !== L.q) { we = ep; wq = L.q; wk = 0; } while ((im = L.fx.sprite(wk))) { wk++; r = im._gl; if (r && r.g === gl && (r.own || r.ep === ep)) continue; rec(im); if (im.width > 64 || ++n > 3) return true; } return n > 0; } /* male po cztery na klatke */
  function warmText() { var i, j, f; for (i = 0; i < SIZES.length; i++) { f = face(L.font(SIZES[i][0] * V.u, SIZES[i][1]), V.s); if (!f || f.q.px >= 36) continue; for (j = 0; j < f.q.n; j++) if (!f.q.s[j]) { strip(f.q, j); return true; } } return false; }
  X.fillText = function (s, x, y) {
    s = String(s); var k = Math.sqrt(Math.abs(a0 * d0 - b0 * c0)), f = face(X.font, k), lay, i, n = s.length, c, g, px, py, ph, w, h, r, q; if (!f || !n || X.globalAlpha <= 0) return; if (X.textBaseline !== 'middle') brak('linia tekstu ' + X.textBaseline);
    lay = f.lay[s]; if (!lay) { if (f.n++ > 500) { f.lay = {}; f.n = 0; } lay = f.lay[s] = new Float32Array(n + 1); for (i = 1; i <= n; i++) lay[i] = measure(X.font, s.slice(0, i)) * k; }
    w = lay[n]; px = a0 * x + c0 * y + e0; py = b0 * x + d0 * y + f0; if (b0 || c0) { brak('obrocony napis'); return; } if (X.textAlign === 'center') px -= w / 2; else if (X.textAlign === 'right' || X.textAlign === 'end') px -= w;
    c = paint(X.fillStyle); q = f.q; r = f.r; h = q.h; g = Math.floor(py); py = g + q.dy[Math.min(3, Math.round((py - g) * 4))] + (py - g > 0.875 ? 1 - q.dy[3] : 0) - (h >> 1) * r; if (px > V.W * V.s + 50 || px + w < -50) return;
    for (i = 0; i < n; i++) { x = px + lay[i] + (q.n < 4 ? 0.5 / q.n : 0); ph = Math.floor((x - Math.floor(x)) * q.n); g = glyph(q, s.charAt(i), ph); if (!g.w || !room(4, 6, AT)) continue; x = Math.floor(x) - 2 * r; raw(x, py, g.w * r, h * r, g.x / AN, g.y / AN, (g.x + g.w) / AN, (g.y + h) / AN, c); }
  };
  function raw(x, y, w, h, u, v, u1, v1, c) { var n = nv; vert(x, y, u, v, c); vert(x + w, y, u1, v, c); vert(x + w, y + h, u1, v1, c); vert(x, y + h, u, v1, c); IX[ni++] = n; IX[ni++] = n + 1; IX[ni++] = n + 2; IX[ni++] = n; IX[ni++] = n + 2; IX[ni++] = n + 3; }

  /* ---------- programy i koniec klatki ---------- */
  function program(vs, fs, at) {
    var p = gl.createProgram(), i, o, n, u; function sh(t, s) { var q = gl.createShader(t); gl.shaderSource(q, s); gl.compileShader(q); if (!gl.getShaderParameter(q, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error('program cieniujacy: ' + gl.getShaderInfoLog(q)); gl.attachShader(p, q); }
    sh(gl.VERTEX_SHADER, 'precision highp float;\n' + vs); sh(gl.FRAGMENT_SHADER, 'precision mediump float;\n' + fs); for (i = 0; i < at.length; i++) gl.bindAttribLocation(p, i, at[i]); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('program: ' + gl.getProgramInfoLog(p));
    o = { id: p, n: at.length, u: {} }; n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; for (i = 0; i < n; i++) { u = gl.getActiveUniform(p, i).name.replace(/\[0\]$/, ''); o.u[u] = gl.getUniformLocation(p, u); } return o;
  }
  var on = 0; function use(p) { var i; if (G.prog === p) return; G.prog = p; gl.useProgram(p.id); for (i = on; i < p.n; i++) gl.enableVertexAttribArray(i); for (i = p.n; i < on; i++) gl.disableVertexAttribArray(i); on = p.n; }
  function bind(t) { if (G.bound !== t) { G.bound = t; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.id); } }
  function build() {
    var i; G = { gl: gl, X: X, st: st, cmd: cmd, program: program, use: use, bind: bind, texture: texture, upload: upload, free: free, prog: null, bound: null, full: false, pre: null, t: 0, AT: null };
    AB = AB || new ArrayBuffer(MAXV * 20); F = new Float32Array(AB); U = new Uint32Array(AB); IX = IX || new Uint16Array(MAXI); on = 0; VB = []; IB = []; for (i = 0; i < 3; i++) { VB.push(gl.createBuffer()); IB.push(gl.createBuffer()); } for (i = 0; i < ALL.length; i++) st.mem -= ALL[i].t.m; if (AT) st.mem -= AT.m; ALL = []; FT = {}; nft = 0;
    if (!TC) { TC = L.mk(64, 64); TX = TC.getContext('2d'); } TX.font0 = ''; ax = ay = ah = 0; AT = G.AT = texture(AN, AN, false, false); ONE = L.mk(8, 8); X.canvas = cv; i = ONE.getContext('2d'); i.fillStyle = '#fff'; i.fillRect(0, 0, 8, 8); fresh(); WU = 5 / AN;
    P2 = program('attribute vec2 a; attribute vec2 b; attribute vec4 c; uniform vec2 r; varying vec2 t; varying vec4 k; void main(){ t = b; k = c; gl_Position = vec4(a.x * r.x - 1.0, 1.0 - a.y * r.y, 0.0, 1.0); }', 'uniform sampler2D s; varying vec2 t; varying vec4 k; void main(){ gl_FragColor = texture2D(s, t) * k; }', ['a', 'b', 'c']);
    if (L.glParts) L.glParts(G); if (L.glGen) L.glGen(G); gl.disable(gl.DITHER); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthFunc(gl.LEQUAL); st.dc = 0; E.G = G; L.gl = { st: st, busy: G_busy, finish: G_finish, info: G_info };
    G.sized = function () { if (scale !== V.s * V.u) { scale = V.s * V.u; G.full = true; } /* inne litery: atlas od nowa teraz, a nie gdy sie przepelni w walce */ if (G.onsize) G.onsize(cv.width, cv.height); };
    G.open = function () { if (!G.live) { G.live = true; nv = ni = nc = 0; cur = null; sk = 0; st.tex = 0; if (G.full) fresh(); } }; /* pelny atlas liter zaczyna sie od nowa miedzy klatkami */
    G.batch = function (c) { use(P2); gl.bindBuffer(gl.ARRAY_BUFFER, VB[ring]); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, IB[ring]); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 20, 0); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 8); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 20, 16); gl.uniform2f(P2.u.r, 2 / cv.width, 2 / cv.height); };
    G.run = function (from, to, pre) { var i, c; for (i = from; i < to; i++) { c = C[i]; if (c.k) { c.f(c, pre); continue; } if (!c.n) continue; if (G.prog !== P2) G.batch(); bind(c.t); gl.drawElements(gl.TRIANGLES, c.n, gl.UNSIGNED_SHORT, c.i * 2); st.dc++; st.tr += c.n; } };
    G.count = function () { return nc; };
    G.flush = function () {
      var t = L.perf ? L.perf() : 0; G.live = false; cur = null; st.dc = st.tr = 0; st.v = nv; st.i = ni; ring = (ring + 1) % 3; G.prog = null; G.bound = null;
      gl.bindBuffer(gl.ARRAY_BUFFER, VB[ring]); gl.bufferData(gl.ARRAY_BUFFER, view(F, nv * 5), gl.STREAM_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, IB[ring]); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, view(IX, ni), gl.STREAM_DRAW);
      if (G.before) G.before(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); gl.depthMask(true); gl.depthRange(0, 1); gl.clearColor(0.016, 0.027, 0.051, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
      G.run(0, nc, false); if ((G.t = (G.t + 1) % 120) === 0) sweep(); if (t) st.ms = L.perf() - t;
    };
    function G_finish() { var b = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); }
    function G_busy() { return !!G.waiting; }
    function G_info() { return { karta: E.card, tekstura: gl.getParameter(gl.MAX_TEXTURE_SIZE), glebia: gl.getParameter(gl.DEPTH_BITS), probki: gl.getParameter(gl.SAMPLES), atrybuty: gl.getParameter(gl.MAX_VERTEX_ATTRIBS), atlas: Math.round((ay + ah) / AN * 100), kroje: Object.keys(FT).filter(function (k) { return k.charAt(0) !== '='; }).length }; }
  }
  /* gotowe widoki tablic co 2048 elementow: w klatce nic nie powstaje */
  var VW = {}; function view(a, n) { var q = a === F ? 'f' : 'i', k = Math.min(Math.ceil(Math.max(1, n) / 2048), Math.ceil(a.length / 2048)), w = VW[q + k]; if (!w || w.buffer !== a.buffer) w = VW[q + k] = a.subarray(0, Math.min(a.length, k * 2048)); return w; }
  E.X = X;
})(window.L);

/* Ciezkie rzeczy dla WebGL: niebo, gwiazdy, grunt, statki, wielkie miasta i ich poswiata.
   Ksztalty i tekstury leza na stale w pamieci karty, a na klatke idzie tylko kamera i kilka liczb.
   Wszystko jest przepisane jeden do jednego z rysowania na Canvas (sky.js, orbit.js, gfx.js, city.js): zmieniasz wzor tam, zmien i tutaj. */
(function (L) {
  'use strict';
  var V = L.view, cam = L.cam, TAU = L.TAU, G = null, gl = null, Ps = null, Pg = null, Pt = null, Pm = null, Pn = null, Pc = null, Pk = null, Pu = null, Pq = null, Bs = null, Bt = {}, Bg = null, Qb = null, TL = null, slice = 0, zn = 0;

  /* ---------- kamera wspolna dla wszystkich programow ----------
     R: swiat -> kamera, P: kamera -> ekran, D: glebia = D.x + D.y / z */
  var PR = 'uniform mat3 R; uniform vec3 e; uniform vec4 P; uniform vec2 D; vec4 pr(vec3 c){ return vec4(c.x * P.x + c.z * P.z, c.y * P.y + c.z * P.w, c.z * D.x + D.y, c.z); }\n';
  function view(c, near, far) {
    var a = c.a; a[0] = cam.rx; a[1] = cam.ux; a[2] = cam.fx; a[3] = cam.ry; a[4] = cam.uy; a[5] = cam.fy; a[6] = cam.rz; a[7] = cam.uz; a[8] = cam.fz; screen(a, near, far); a[13] = cam.x; a[14] = cam.y; a[15] = cam.z;
  }
  function screen(a, near, far) { a[9] = 2 * V.f / V.W; a[10] = 2 * V.f / V.H; a[11] = 2 * V.cx / V.W - 1; a[12] = 1 - 2 * V.cy / V.H; if (near) { a[16] = (far + near) / (far - near); a[17] = -2 * far * near / (far - near); } else a[16] = a[17] = 0; }
  function camera(p, c) { var a = c.a, u = p.u; gl.uniformMatrix3fv(u.R, false, c.m); gl.uniform4f(u.P, a[9], a[10], a[11], a[12]); gl.uniform2f(u.D, a[16], a[17]); if (u.e) gl.uniform3f(u.e, a[13], a[14], a[15]); }
  function stat(data, ix) { var b = { v: gl.createBuffer(), i: ix ? gl.createBuffer() : null, n: ix ? ix.length : 0 }; gl.bindBuffer(gl.ARRAY_BUFFER, b.v); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); if (ix) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); } G.st.mem += b.m = data.byteLength + (ix ? ix.byteLength : 0); b.g = gl; G.prog = null; return b; }
  function toss(b) { if (!b) return; if (b.d) toss(b.d); if (b.g === gl) { gl.deleteBuffer(b.v); if (b.i) gl.deleteBuffer(b.i); G.st.mem -= b.m; } }
  function buf(b) { gl.bindBuffer(gl.ARRAY_BUFFER, b.v); if (b.i) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.i); }
  function at(i, n, st, of) { gl.vertexAttribPointer(i, n, gl.FLOAT, false, st, of); }
  function tri(n, of) { gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_SHORT, (of || 0) * 2); G.st.dc++; G.st.tr += n; }
  function second(t) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t.id); gl.activeTexture(gl.TEXTURE0); }

  /* ---------- niebo ---------- */
  var NA = 48, NE = 24;
  function dome() {
    var v = new Float32Array((NA + 1) * (NE + 1) * 5), ix = new Uint16Array(NA * NE * 6), i, j, k = 0, e, a; for (j = 0; j <= NE; j++) for (i = 0; i <= NA; i++) { e = (0.5 - j / NE) * Math.PI; a = i / NA * TAU; v[k++] = Math.sin(a) * Math.cos(e); v[k++] = Math.sin(e); v[k++] = Math.cos(a) * Math.cos(e); v[k++] = i / NA; v[k++] = j / NE; }
    k = 0; for (j = 0; j < NE; j++) for (i = 0; i < NA; i++) { a = j * (NA + 1) + i; ix[k++] = a; ix[k++] = a + 1; ix[k++] = a + NA + 2; ix[k++] = a; ix[k++] = a + NA + 2; ix[k++] = a + NA + 1; } return stat(v, ix);
  }
  function runSky(c) { G.use(Ps); camera(Ps, c); gl.uniform1f(Ps.u.k, c.a[20]); G.bind(c.o); buf(Bs); at(0, 3, 20, 0); at(1, 2, 20, 12); solid(c.a[20]); tri(c.a[21]); gl.enable(gl.BLEND); }
  /* nieprzezroczyste rysujemy bez mieszania: uklady PowerVR nie licza wtedy pikseli, ktore cos pozniej zakryje */
  function solid(al) { if (al > 0.999) gl.disable(gl.BLEND); }
  function stars(kind, s) {
    var v = new Float32Array(760 * 24), ix = new Uint16Array(760 * 6), i, j, k = 0, o = 0; if (Bt[kind]) return Bt[kind]; for (i = 0; i < 760; i++) { for (j = 0; j < 4; j++) { v[k++] = s.p[i * 3]; v[k++] = s.p[i * 3 + 1]; v[k++] = s.p[i * 3 + 2]; v[k++] = j === 1 || j === 2 ? 1 : 0; v[k++] = j > 1 ? 1 : 0; v[k++] = s.b[i]; } j = i * 4; ix[o++] = j; ix[o++] = j + 1; ix[o++] = j + 2; ix[o++] = j; ix[o++] = j + 2; ix[o++] = j + 3; } return (Bt[kind] = stat(v, ix));
  }
  function runStars(c) { G.use(Pt); camera(Pt, c); gl.uniform4f(Pt.u.k, c.a[20], c.a[21], c.a[22], c.a[23]); gl.uniform1f(Pt.u.low, c.a[24]); buf(c.o); at(0, 3, 24, 0); at(1, 3, 24, 12); tri(c.o.n); }
  function sky(J, al, low, kind, s, size) {
    var c = G.cmd(1, null), a; if (!J.tx || J.tx.g !== gl) J.tx = G.upload(J.cv); c.o = J.tx; c.f = runSky; view(c); c.a[20] = al; c.a[21] = (low ? Math.ceil(NE * 0.63) : NE) * NA * 6;
    c = G.cmd(1, null); c.o = stars(kind, s); c.f = runStars; view(c); a = c.a; a[20] = size * 2 / V.W; a[21] = size * 2 / V.H; a[22] = al; a[23] = 0; a[24] = low ? -0.28 : -2;
  }

  /* ---------- grunt ----------
     siatka kolowa pod kamera, promien = horyzont. Mgla i drobna rzezba zaleza od odleglosci, tak jak w level() */
  var RA = 96, RR = 30;
  function disc() {
    var v = new Float32Array(RA * (RR + 1) * 4), ix = new Uint16Array(RA * RR * 6), i, j, k = 0, t, a; for (j = 0; j <= RR; j++) for (i = 0; i < RA; i++) { t = Math.pow(j / RR, 1.2); a = TAU * i / RA; v[k++] = Math.cos(a) * t; v[k++] = Math.sin(a) * t; v[k++] = t; v[k++] = 240 / 255 * L.smooth(0.3, 0.97, t); }
    k = 0; for (j = 0; j < RR; j++) for (i = 0; i < RA; i++) { a = (i + 1) % RA; t = j * RA; ix[k++] = t + i; ix[k++] = t + a; ix[k++] = t + RA + a; ix[k++] = t + i; ix[k++] = t + RA + a; ix[k++] = t + RA + i; } return stat(v, ix);
  }
  function runGround(c) { var a = c.a, u = Pg.u; G.use(Pg); camera(Pg, c); gl.uniform4f(u.h, a[20], a[21], a[22], a[23]); gl.uniform4f(u.g, a[24], a[25], a[26], a[27]); gl.uniform4f(u.w, a[28], a[29], a[30], a[31]); G.bind(c.o); second(TL); buf(Bg); at(0, 4, 16, 0); solid(a[23]); tri(Bg.n); gl.enable(gl.BLEND); }
  /* grunt z rzezba (L.engine.bump): zamiast gotowego rysunku wypuklosci kafel normalnych w dwoch skalach, oswietlony sloncem tej walki; woda i lod blyszcza */
  function runGroundB(c) { var a = c.a, p = Pb[c.o.ty], u = p.u, s = L.orbit.sun, y = Math.max(0.36, s.y), l = Math.sqrt(s.x * s.x + y * y + s.z * s.z); G.use(p); camera(p, c); gl.uniform4f(u.h, a[20], a[21], a[22], a[23]); gl.uniform4f(u.g, a[24], a[25], a[26], a[27]); gl.uniform4f(u.w, a[28], a[29], a[30], a[30] / 5.3); gl.uniform4f(u.S, s.x / l, y / l, s.z / l, 0); G.bind(c.o.tx); second(c.o.tl); buf(Bg); at(0, 4, 16, 0); solid(a[23]); tri(Bg.n); gl.enable(gl.BLEND); }
  var Pb = {}, GLINT = { talweg: 0.75, sellen: 0.5 }, FAR = { sellen: 0.7, karbon: 0.6 }; /* blask wody i lodu; sila rzezby w wiekszej skali */
  function bumpGround(ty) {
    var w = GLINT[ty], p = G.program(PR + 'attribute vec4 a; uniform vec4 g, w; varying vec2 t, q, r2; varying vec3 k, vw; void main(){ vec2 p = a.xy * g.x + e.xz; float y = -g.y - dot(p, p) / (2.0 * g.z); t = vec2(p.x + g.w, g.w - p.y) / (2.0 * g.w); vec2 o = floor(e.xz * w.z), o2 = floor(e.xz * w.w); q = vec2(p.x * w.z - o.x, o.y - p.y * w.z); r2 = vec2(p.x * w.w - o2.x, o2.y - p.y * w.w); float d = a.z * g.x; k = vec3(clamp(1.35 - sqrt(d * d + w.y) / 2600.0, 0.0, 1.0) * w.x * 1.35, a.w, ' + (FAR[ty] || 1.1).toFixed(2) + '); vw = vec3(-a.x, (e.y - y) / g.x, -a.y); gl_Position = pr(R * vec3(a.x * g.x, y - e.y, a.y * g.x)); }',
      'uniform sampler2D s, r; uniform vec4 h; uniform vec4 S; varying highp vec2 t, q, r2; varying vec3 k; varying highp vec3 vw; void main(){ vec4 m = texture2D(s, t), d = texture2D(r, q), f = texture2D(r, r2); vec2 n = (d.xy - 0.5) * k.x + (f.xy - 0.5) * k.z;\n' +
      ' n *= 1.0 - m.a * ' + (w ? '0.6' : '0.85') + '; /* spokojna woda; lawa swieci sama */\n' + ' vec3 c = m.rgb * clamp((S.y - n.x * S.x + n.y * S.z) / S.y, 0.4, 2.0) * (1.0 + (d.b - 0.5) * k.x * 0.45 + (f.b - 0.5) * 0.5);\n' +
      (w ? ' vec3 H = normalize(S.xyz + normalize(vw)), N = normalize(vec3(-n.x * 0.35, 1.0, n.y * 0.35)); float i = max(0.0, dot(N, H)); i *= i; i *= i; i *= i; i *= i; i *= i; c += vec3(1.0, 0.95, 0.85) * (i * i * ' + w.toFixed(2) + ' * m.a * (1.0 - k.y) * (1.0 - k.y));\n' : '') +
      ' gl_FragColor = vec4(mix(min(c, 1.0), h.rgb, k.y), 1.0) * h.a; }', ['a']); G.use(p); gl.uniform1i(p.u.r, 1); return p;
  }
  /* wolane pod przygotowaniem tekstur, po jednym programie na klatke; true = wlasnie cos powstalo */
  function warmBump(ty) { if (ty === 'poszycie') { if (Pn) return false; Pn = models(true); return true; } if (Pb[ty]) return false; Pb[ty] = bumpGround(ty); return true; }
  function ground(J, al, fine, hz, A, hor, GY, R, S, tile, TS) {
    var c, a; if (L.engine.bump && J.tl && J.ok && Pb[J.ty]) { c = G.cmd(1, null); c.o = J; c.f = runGroundB; view(c); a = c.a; a[20] = hz[0] / 255; a[21] = hz[1] / 255; a[22] = hz[2] / 255; a[23] = al; a[24] = hor; a[25] = GY; a[26] = R; a[27] = S; a[28] = fine; a[29] = A * A; a[30] = 1 / TS; return; }
    if (!TL) { TL = G.upload(tile(), true, true); sharp(4, TL); } c = G.cmd(1, null); c.o = J.tx; c.f = runGround; view(c); a = c.a; a[20] = hz[0] / 255; a[21] = hz[1] / 255; a[22] = hz[2] / 255; a[23] = al; a[24] = hor; a[25] = GY; a[26] = R; a[27] = S; a[28] = fine; a[29] = A * A; a[30] = 1 / TS; a[31] = 0;
  }
  var SH = []; /* tekstury ogladane pod ostrym katem */
  function sharpAll(n) { var i; for (i = 0; i < SH.length; i++) if (SH[i].id && SH[i].g === gl) { gl.bindTexture(gl.TEXTURE_2D, SH[i].id); gl.texParameterf(gl.TEXTURE_2D, G.an.TEXTURE_MAX_ANISOTROPY_EXT, n); } G.bound = null; }
  function sharp(n, t) { var x = G.an; if (t && SH.indexOf(t) < 0) SH.push(t); if (x) gl.texParameterf(gl.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(n, G.anMax)); }
  /* teren 2048^2 wchodzi na karte pasami, zeby zadna klatka nie stala; zwraca true, gdy caly jest na miejscu */
  function load(J) {
    var n = J.n, h = 256, k; if (J.tx && J.tx.g === gl && !J.px) return true; if (!J.px) { J.tx = G.upload(J.cv, true, 'm'); sharp(4, J.tx); J.cv.width = J.cv.height = 1; return true; }
    if (!J.tx || J.tx.g !== gl) { J.tx = G.texture(n, n, true, 'm'); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); sharp(4, J.tx); J.up = 0; G.bound = null; return false; }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, J.tx.id); G.bound = null; if (J.up < n) { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); k = J.px.subarray(J.up * n * 4, (J.up + h) * n * 4); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, J.up, n, h, gl.RGBA, gl.UNSIGNED_BYTE, k); J.up += h; G.st.tex++; return false; }
    gl.generateMipmap(gl.TEXTURE_2D); J.px = null; return true;
  }

  /* ---------- statki ----------
     Kolejnosc jak na Canvas: kazda scianka glowna ma jedna plaska glebie (srednia ze swoich wierzcholkow minus b), a jej poszycie i dzieci
     te sama, wiec przy LEQUAL wygrywa narysowane pozniej. Rodzaj k.x: 0 scianka, 1 swiecaca, 2 pret, 3 linia poszycia, 4 jasne pole,
     5 ciemne pole, 6 kreska na wierzchu; k.y: strona wlasnej scianki (0 obie, 1, 2 odwrotna); k.z: dziecko.
     Bufor b.v jest wspolny, b.d (zmiana przy ruchu skrzydel) maja tylko modele, ktore sie ruszaja */
  function mesh(m) {
    var v = m.v, out = [], del = [], ix = [], pl = [], li = [], nv = 0, rad = 0, moves = false, bmax = 0, i, j, b, F, U, q, k, data, rt = null;
    function shade(s, j) { var c = s.rgb, t = 0.22 + 0.9 * j / 23; return [Math.min(255, Math.round(c[0] * t + 6)), Math.min(255, Math.round(c[1] * t + 6)), Math.min(255, Math.round(c[2] * t + 14)), 255]; }
    function plane(id, f, o) { /* normalna bez skracania i jej iloczyn z pierwszym wierzcholkiem */
      var p = [], e = [], a = [], z, A = id[0] * 6, B = id[1] * 6, C = id[2] * 6, n; for (z = 0; z < 3; z++) { a.push(v[A + z] + v[A + 3 + z] * f); p.push(v[B + z] + v[B + 3 + z] * f - a[z]); e.push(v[C + z] + v[C + 3 + z] * f - a[z]); }
      n = [(p[1] * e[2] - p[2] * e[1]) * o, (p[2] * e[0] - p[0] * e[2]) * o, (p[0] * e[1] - p[1] * e[0]) * o]; n.push(n[0] * a[0] + n[1] * a[1] + n[2] * a[2]); return n;
    }
    function both(id, o) { var a = plane(id, 0, o), c = plane(id, 1, o), z; for (z = 0; z < 4; z++) a.push(c[z] - a[z]); return a; }
    function P6(j) { j *= 6; return [v[j], v[j + 1], v[j + 2], v[j + 3], v[j + 4], v[j + 5]]; }
    function vert(p, o, c, kind, side, kid) { out.push([p[0], p[1], p[2], rt.b, o[0], o[1], o[2], o[3], rt.c[0], rt.c[1], rt.c[2], rt.n[0], rt.n[1], rt.n[2], rt.n[3], c, kind, side, kid]); del.push([p[3], p[4], p[5], o[4], o[5], o[6], o[7], rt.c[3], rt.c[4], rt.c[5], rt.n[4], rt.n[5], rt.n[6], rt.n[7]]); return nv++; }
    function seg(A, B, c, kind, w, kid) { var j = vert(A, [B[0], B[1], B[2], w, B[3], B[4], B[5], 0], c, kind, 0, kid); vert(A, [B[0], B[1], B[2], -w, B[3], B[4], B[5], 0], c, kind, 0, kid); vert(B, [A[0], A[1], A[2], w, A[3], A[4], A[5], 0], c, kind, 0, kid); vert(B, [A[0], A[1], A[2], -w, A[3], A[4], A[5], 0], c, kind, 0, kid); return [j, j + 1, j + 2, j, j + 2, j + 3]; }
    function add(list) { for (var z = 0; z < list.length; z++) { pl.push(list[z]); ix.push(list[z]); } }
    function face(f, kid) {
      var id = f.i, j, z, n, c, base, Q = f.q, A, B, D, t, side; if (f.w) { add(seg(P6(id[0]), P6(id[1]), shade(f.s, f.e ? 23 : 14), 2, f.w, kid)); return; }
      n = both(id, 1); side = f.o ? f.o > 0 ? 1 : 2 : 0; c = [f.s.rgb[0], f.s.rgb[1], f.s.rgb[2], 255]; base = nv; for (j = 0; j < id.length; j++) vert(P6(id[j]), n, c, f.e ? 1 : 0, side, kid); for (j = 1; j < id.length - 1; j++) add([base, base + j, base + j + 1]);
      if (Q) {
        A = P6(id[0]); B = P6(id[1]); D = P6(id[2]); t = function (s, t) { var r = [], z; for (z = 0; z < 6; z++) r.push(A[z] + s * (B[z] - A[z]) + t * (D[z] - A[z])); return r; };
        z = Math.sqrt((n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) / (rt.n[0] * rt.n[0] + rt.n[1] * rt.n[1] + rt.n[2] * rt.n[2] || 1)) || 1; /* pole scianki wzgledem glownej */
        var quads = function (a, col, kind) { var z, w, r; for (z = 0; z < a.length; z += 8) { r = nv; for (w = 0; w < 4; w++) vert(t(a[z + w * 2], a[z + w * 2 + 1]), n, col, kind, side, kid); pl.push(r, r + 1, r + 2, r, r + 2, r + 3); } };
        if (Q.w) quads(Q.w, [255, 255, 255, 33], 4); for (j = 0; j < Q.s.length; j += 4) pl.push.apply(pl, seg(t(Q.s[j], Q.s[j + 1]), t(Q.s[j + 2], Q.s[j + 3]), [5, 9, 18, 158], 3, z, kid)); if (Q.v) quads(Q.v, [4, 7, 15, 179], 5);
      }
      if (f.k) for (j = 0; j < f.k.length; j++) face(f.k[j], 1);
    }
    function root(f) { var c = [0, 0, 0, 0, 0, 0], j, z; for (j = 0; j < f.i.length; j++) for (z = 0; z < 6; z++) c[z] += v[f.i[j] * 6 + z] / f.i.length; rt = { b: f.b || 0, c: c, n: f.w || !f.o ? f.w ? [0, 0, 0, 0, 0, 0, 0, 0] : both(f.i, 1) : both(f.i, f.o) }; rt.open = !f.w && !f.o; bmax = Math.max(bmax, Math.abs(rt.b)); return rt; }
    for (i = 0; i < m.f.length; i++) { root(m.f[i]); q = nv; face(m.f[i], 0); if (rt.open) for (j = q; j < nv; j++) out[j][18] += 2; /* dwustronna: bez chowania */ }
    for (i = 0; i < m.l.length; i++) { q = m.l[i]; k = L.hex(q[2]); rt = { b: 0, c: [0, 0, 0, 0, 0, 0], n: [0, 0, 0, 0, 0, 0, 0, 0] }; li.push.apply(li, seg(P6(q[0]), P6(q[1]), [k[0], k[1], k[2], 255], 6, q[3], 0)); }
    for (i = 0; i < v.length; i += 6) { rad = Math.max(rad, Math.sqrt(v[i] * v[i] + v[i + 1] * v[i + 1] + v[i + 2] * v[i + 2]), L.len(v[i] + v[i + 3], v[i + 1] + v[i + 4], v[i + 2] + v[i + 5])); if (v[i + 3] || v[i + 4] || v[i + 5]) moves = true; }
    if (nv > 65500) throw new Error('model za duzy dla WebGL: ' + nv); data = new ArrayBuffer(nv * 68); F = new Float32Array(data); U = new Uint8Array(data);
    for (i = 0; i < nv; i++) { q = out[i]; for (b = 0; b < 15; b++) F[i * 17 + b] = q[b]; for (b = 0; b < 4; b++) U[i * 68 + 60 + b] = q[15][b]; for (b = 0; b < 3; b++) U[i * 68 + 64 + b] = q[16 + b]; }
    b = stat(F, new Uint16Array(ix.concat(li, pl, li))); b.n1 = ix.length + li.length; b.n2 = pl.length + li.length; b.r = rad + bmax; b.d = null; if (moves) { F = new Float32Array(nv * 14); for (i = k = 0; i < nv; i++) for (j = 0; j < 14; j++) F[k++] = del[i][j]; b.d = stat(F, null); } return (m._g = b);
  }
  function of(m) { return m._g && m._g.g === gl ? m._g : mesh(m); }
  function runModel(c) {
    var a = c.a, b = c.o, p = Pn && G.plate && L.engine.bump ? Pn : Pm, u = p.u; G.use(p); if (p === Pn) { G.bind(G.plate); gl.uniform1f(u.ub, 0.7 * Math.sqrt(a[33] / 20)); } gl.uniformMatrix3fv(u.M, false, c.m); gl.uniform4f(u.P, a[9], a[10], a[11], a[12]); gl.uniform2f(u.D, a[16], a[17]); gl.uniform3f(u.o, a[13], a[14], a[15]); gl.uniform3f(u.l, a[20], a[21], a[22]); gl.uniform3f(u.h, a[23], a[24], a[25]); gl.uniform4f(u.s, a[26], a[27], a[28], a[29]); gl.uniform4f(u.w, a[30], a[31], a[32], a[33]); gl.uniform1f(u.f, a[34]);
    buf(b); at(0, 4, 68, 0); at(1, 4, 68, 16); at(2, 3, 68, 32); at(3, 4, 68, 44); gl.vertexAttribPointer(4, 4, gl.UNSIGNED_BYTE, true, 68, 60); gl.vertexAttribPointer(5, 4, gl.UNSIGNED_BYTE, false, 68, 64);
    if (b.d && a[26]) { gl.bindBuffer(gl.ARRAY_BUFFER, b.d.v); at(6, 3, 56, 0); at(7, 4, 56, 12); at(8, 3, 56, 28); at(9, 4, 56, 40); } else for (var i = 6; i < 10; i++) { gl.disableVertexAttribArray(i); gl.vertexAttrib4f(i, 0, 0, 0, 0); }
    gl.enable(gl.DEPTH_TEST); gl.depthRange(a[35], a[36]); if (a[28] < 0.99) { gl.colorMask(false, false, false, false); tri(b.n1); gl.colorMask(true, true, true, true); } /* przezroczysty statek: najpierw sama glebia, zeby nie bylo widac wnetrza */
    if (a[32] > 0) tri(b.n2, b.n1); else tri(b.n1); gl.disable(gl.DEPTH_TEST); if (!b.d || !a[26]) for (i = 6; i < 10; i++) gl.enableVertexAttribArray(i);
  }
  function model(m, ox, oy, oz, ax, ay, az, bx, by, bz, ex, ey, ez, sc, flap, flash, alpha, l, hi) {
    var b = of(m), v = m.v, i, q, z, x, y, f, c, a, hx, hy, hz, r = b.r * sc, px = sc / oz * V.f; if (oz < r + 1) for (i = 0; i < v.length; i += 6) if (oz + (v[i] + v[i + 3] * flap) * az + (v[i + 1] + v[i + 4] * flap) * bz + (v[i + 2] + v[i + 5] * flap) * ez < 1) return false; /* tak samo jak Canvas: statek tuz przy oku znika */
    c = G.cmd(1, null); c.f = runModel; c.o = b; a = c.a; a[0] = ax; a[1] = ay; a[2] = az; a[3] = bx; a[4] = by; a[5] = bz; a[6] = ex; a[7] = ey; a[8] = ez; screen(a, Math.max(0.5, oz - r * 1.05), oz + r * 1.05); a[13] = ox; a[14] = oy; a[15] = oz; a[20] = l.x; a[21] = l.y; a[22] = l.z;
    q = Math.sqrt(ox * ox + oy * oy + oz * oz); hx = l.x - ox / q; hy = l.y - oy / q; hz = l.z - oz / q; q = Math.sqrt(hx * hx + hy * hy + hz * hz) || 1; a[23] = hx / q; a[24] = hy / q; a[25] = hz / q; a[26] = flap; a[27] = flash; a[28] = alpha; a[29] = hi ? 1 : 0; a[30] = px; a[31] = V.s; a[32] = hi && L.q.tex && m.tx && flash <= 0.72 ? L.clamp((px * V.s / m.tx - 0.16) / 0.3, 0, 1) : 0; a[33] = sc; a[34] = V.f;
    q = 0.9 * (1 - slice / 40); if (slice < 39) slice++; a[35] = q - 0.0225; a[36] = q; /* kolejny statek jest blizej, wiec dostaje blizszy wycinek glebi */
    if (m.g.length) { L.add(); for (i = 0; i < m.g.length; i++) { f = m.g[i]; if (f[3] && ez * f[3] > sc * 0.3) continue; q = f[0] * 6; x = v[q] + v[q + 3] * flap; y = v[q + 1] + v[q + 4] * flap; z = v[q + 2] + v[q + 5] * flap; q = oz + x * az + y * bz + z * ez; L.glow(V.cx + (ox + x * ax + y * bx + z * ex) / q * V.f, V.cy - (oy + x * ay + y * by + z * ey) / q * V.f, Math.max(1.6, f[1] * sc / q * V.f), f[2], alpha * 0.95, false); } L.norm(); }
    return true;
  }
  /* po jednym modelu na klatke, zanim beda potrzebne */
  function warmModel() { var k, m; for (k in L.models) { m = L.models[k]; if (!m || !m.v) continue; if (!m._g || m._g.g !== gl) { mesh(m); return true; } if (L.q.hi) { if (m.make) { m.hi = m.make(); m.make = null; return true; } if (m.hi && (!m.hi._g || m.hi._g.g !== gl)) { mesh(m.hi); return true; } } } return false; }

  function leftModels() { var k, m, n = 0, r = 0; for (k in L.models) { m = L.models[k]; if (!m || !m.v) continue; n++; if (m._g && m._g.g === gl && (!L.q.hi || !m.make && (!m.hi || m.hi._g && m.hi._g.g === gl))) r++; } return n ? r / n : 1; }

  /* ---------- miasta ----------
     grunt: siatka 16 x 16 kafli, kazdy ze swoim progiem gasniecia. Bryly: jeden bufor, wiersz arkusza elewacji i wysokosc wybiera program.
     Rodzaje b.w: 0 sciana i dach, 1 walec zwrocony do kamery, 2 kopula, 3 tor, 4 swiatlo toru, 5 podpora */
  var GN = 16, RT = 330;
  function cityUp(g, S, O, at3, domes) { /* po przygotowaniu: obrazy na karte, plotna oddane. Po jednym na wywolanie; true, gdy miasto jest w calosci */
    var o = g.o, v, ix, i, j, k, x, z, x1, z1, t, c = g.up, O2, y; if (g.gl && g.gl.g === gl) return true;
    if (!S.glat || S.glat.g !== gl) { i = S.gn = (S.gn || 0) + 1; O2 = S.gs = S.gs || L.mk(1024, 1024); y = O2.getContext('2d'); if (i === 1) y.drawImage(at3, 0, 0); if (i <= domes.length) { y.drawImage(domes[i - 1], (i - 1) * 128, 768); return false; } /* iOS maluje kopule dopiero przy pierwszym uzyciu, po 40 ms: wszystkie naraz zatrzymywaly mape na 0,4 s */
      S.glat = G.upload(O2, true); sharp(4); z0(O2); S.gs = null; S.gn = 0; return false; }
    if (!o.X) { o.X = O.CITY[o.k][0]; o.Z = O.CITY[o.k][1]; }
    if (!c || c.g !== gl) { c = g.up = { g: gl, t: null, lit: G.upload(g.cv, true), dark: null, b: null }; sharp(4, c.lit); return false; }
    if (!c.dark) { c.dark = G.upload(g.dark, true); sharp(4, c.dark); return false; }
    v = []; ix = []; for (j = 0; j < GN; j++) for (i = 0; i < GN; i++) { t = o.thr[j * GN + i]; x = i / GN; z = j / GN; k = v.length / 6; for (c = 0; c < 4; c++) { x1 = x + (c === 1 || c === 2 ? 1 / GN : 0); z1 = z + (c > 1 ? 1 / GN : 0); y = [o.X - RT + x1 * 2 * RT, o.Z - RT + z1 * 2 * RT]; v.push(y[0], O.gy(y[0], y[1]), y[1], x1, z1, t); } ix.push(k, k + 1, k + 2, k, k + 2, k + 3); }
    c = g.up; c.t = stat(new Float32Array(v), new Uint16Array(ix)); c.b = solids(o, O); (g.m || []).forEach(z0); z0(g.cv); z0(g.dark); g.m = null; g.gl = c; g.up = null; return true;
  }
  function z0(c) { if (c) c.width = c.height = 1; }
  function cityOff(S) { var i, c; if (!S) return; for (i = 0; i < S.g.length; i++) if (S.g[i] && (c = S.g[i].gl || S.g[i].up)) { G.free(c.lit); G.free(c.dark); toss(c.t); toss(c.b); S.g[i].gl = S.g[i].up = null; } if (S.glat) G.free(S.glat); S.glat = null; z0(S.gs); S.gs = null; S.gn = 0; }
  function solids(o, O) {
    var v = [], ix = [], nv = 0, a = o.items.slice(), i, it, x, z, y, h1, ph, n13 = -1, n30 = -1, b; function rank(q) { return q.big || q.seg ? 1e6 : q.h; } a.sort(function (p, q) { return rank(q) - rank(p); });
    function vert(ox, oz, yy, kind, u, w, side, fl) { v.push(x, z, y, it.thr, ox, oz, yy, kind, u / 1024, w / 1024, side, h1, ph, fl); return nv++; }
    function quad(p, kind, r, side, fl) { /* p: cztery rogi [ox, oz, y], r: wycinek arkusza [x, y, w, h], rogi w kolejnosci lewy gorny, prawy gorny, prawy dolny, lewy dolny */
      var k = nv, e = 0.5; vert(p[0][0], p[0][1], p[0][2], kind, r[0] + e, r[1] + e, side, fl); vert(p[1][0], p[1][1], p[1][2], kind, r[0] + r[2] - e, r[1] + e, side, fl); vert(p[2][0], p[2][1], p[2][2], kind, r[0] + r[2] - e, r[1] + r[3] - e, side, fl); vert(p[3][0], p[3][1], p[3][2], kind, r[0] + e, r[1] + r[3] - e, side, fl); ix.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
    function line(A, B, kind, w) { /* A, B: [x, z, y] w swiecie */
      var k = nv, j, P, Q, sx = x, sz = z, sy = y; for (j = 0; j < 4; j++) { P = j < 2 ? A : B; Q = j < 2 ? B : A; x = P[0]; z = P[1]; y = P[2]; vert(Q[0], Q[1], Q[2], kind, w * 1024, 0, j % 2 ? -1 : 1, 0); } ix.push(k, k + 1, k + 2, k, k + 2, k + 3); x = sx; z = sz; y = sy;
    }
    for (i = 0; i < a.length; i++) {
      it = a[i]; if (n30 < 0 && rank(it) < 30) n30 = ix.length; if (n13 < 0 && rank(it) < 13) n13 = ix.length; x = o.X + it.x; z = o.Z + it.z; y = O.gy(x, z); h1 = (it.x * 7.3 + it.z * 3.1 + 900) % 1; ph = it.x * 1.7 + it.z;
      if (it.seg) { b = it.seg; b = [[o.X + b[0], o.Z + b[1]], [o.X + b[2], o.Z + b[3]]]; b[0].push(O.gy(b[0][0], b[0][1]) + 25); b[1].push(O.gy(b[1][0], b[1][1]) + 25); line(b[1], [b[1][0], b[1][1], b[1][2] - 25], 5, 2); line(b[0], b[1], 3, 7); line(b[0], b[1], 4, 1.7); continue; }
      if (it.dome) { b = it.dome / 60; quad([[-64 * b, 0, 66 * b], [64 * b, 0, 66 * b], [64 * b, 0, -62 * b], [-64 * b, 0, -62 * b]], 2, [0, 768, 128, 128], 0, 0); continue; }
      it.st.forEach(function (s, j) {
        var y0 = s[0], y1 = s[0] + s[1], hw = s[2], hd = s[3], f = s[4], fl = (it.big ? 1 : 0) + (j ? 2 : 0), wide, c = it.c, n = it.s, e, q, sd;
        if (it.cyl) { wide = hw * 1.5 > s[1]; f = wide ? f % 3 : 10 + f % 3; quad([[-hw, 0, y1], [hw, 0, y1], [hw, hw, y0], [-hw, hw, y0]], 1, wide ? [f * 192, 192, 192, 64] : [f * 64, 0, 64, 192], 0, fl); q = it.big ? 4 : 3 + f % 3; quad([[-hw, -hw, y1], [hw, -hw, y1], [hw, hw, y1], [-hw, hw, y1]], 1, [576 + q * 64, 192, 64, 64], 0, fl); return; }
        wide = Math.max(hw, hd) * 1.5 > s[1]; q = wide ? [f % 3 * 192, 192, 192, 64] : [f % 10 * 64, 0, 64, 192]; for (sd = -1; sd < 2; sd += 2) { /* cztery sciany; strona od slonca jasniejsza */
          e = [c * hw * sd, n * hw * sd]; quad([[e[0] - n * hd, e[1] + c * hd, y1], [e[0] + n * hd, e[1] - c * hd, y1], [e[0] + n * hd, e[1] - c * hd, y0], [e[0] - n * hd, e[1] + c * hd, y0]], 0, q, e[0] * -0.707 + e[1] * 0.707 > 0 ? 0 : 1, fl);
          e = [-n * hd * sd, c * hd * sd]; quad([[e[0] - c * hw, e[1] - n * hw, y1], [e[0] + c * hw, e[1] + n * hw, y1], [e[0] + c * hw, e[1] + n * hw, y0], [e[0] - c * hw, e[1] - n * hw, y0]], 0, q, e[0] * -0.707 + e[1] * 0.707 > 0 ? 0 : 1, fl);
        }
        quad([[c * hw - n * hd, n * hw + c * hd, y1], [-c * hw - n * hd, -n * hw + c * hd, y1], [-c * hw + n * hd, -n * hw - c * hd, y1], [c * hw + n * hd, n * hw - c * hd, y1]], 0, [576 + f % 3 * 64, 192, 64, 64], 0, fl);
      });
    }
    if (nv > 65500) throw new Error('miasto za duze dla WebGL: ' + nv); b = stat(new Float32Array(v), new Uint16Array(ix)); b.n13 = n13 < 0 ? ix.length : n13; b.n30 = n30 < 0 ? ix.length : n30; return b;
  }
  function runTiles(c) { var a = c.a, u = Pk.u; G.use(Pk); camera(Pk, c); gl.uniform4f(u.w, a[20], a[21], a[22], a[23]); G.bind(c.o.lit); second(c.o.dark); buf(c.o.t); at(0, 3, 24, 0); at(1, 3, 24, 12); tri(c.o.t.n); }
  function runSolids(c, pre) {
    var a = c.a, u = Pc.u, b = c.o.b; G.use(Pc); camera(Pc, c); gl.uniform4f(u.w, a[20], a[21], a[22], a[23]); gl.uniform4f(u.q, a[24], a[25], a[26], a[27]); gl.uniform2f(u.h, a[28], a[29]); G.bind(c.t); buf(b); at(0, 4, 56, 0); at(1, 4, 56, 16); at(2, 2, 56, 32); at(3, 4, 56, 40);
    gl.enable(gl.DEPTH_TEST); if (pre) gl.depthRange(1 - (a[30] + 1) / 4, 1 - a[30] / 4); else gl.depthRange(1 - 0.03 * (a[30] + 1), 1 - 0.03 * a[30]); tri(a[31]); gl.disable(gl.DEPTH_TEST);
  }
  function city(S, g, on, al, t, hit, D, zc) {
    var c = G.cmd(1, null), a, h = L.hex(S.P.acc), f = S.fade; view(c); c.f = runTiles; c.o = g.gl; a = c.a; a[20] = on; a[21] = on > 0 ? al : 0; a[22] = D > 1000 && S.q > 1 && on > 0 ? L.clamp((D - 1000) / 3200, 0, 0.3) : 0; a[23] = f;
    c = G.cmd(1, null); view(c, Math.max(8, zc - 480), Math.max(200, zc + 480)); c.f = runSolids; c.o = g.gl; c.t = S.glat; a = c.a; a[20] = on; a[21] = al; a[22] = t; a[23] = hit ? 1 : 0; a[24] = h[0] / 255; a[25] = h[1] / 255; a[26] = h[2] / 255; a[27] = f; a[28] = V.f; a[29] = 0; a[30] = Math.min(2, zn++); a[31] = D > 2300 ? g.gl.b.n30 : D > 1500 ? g.gl.b.n13 : g.gl.b.n;
  }

  /* ---------- osady i drogi miedzy nimi (net.js) ----------
     jeden bufor i jeden obraz. a: srodek x, y, z i rodzaj + 4 * numer miasta; b: odsuniecie x, z (wiezyczka: w bok i w gore, droga: jej kierunek) i miejsce na obrazie (droga: strona).
     rodzaj 0 = osada, 1 = droga (swiatlo dodawane; w pikselach ta sama grubosc co linie na Canvas), 2 = wiezyczka obrocona do gracza */
  function netUp(D, O) {
    var v = [], ix = [], n = 0, i, j, k, q, p, c, s, u, w, x, z, dx, dz, l; function vert(x, y, z, kind, ox, oz, u, w) { v.push(x, y, z, kind, ox, oz, u, w); return n++; } function quad() { ix.push(n - 4, n - 3, n - 2, n - 4, n - 2, n - 1); }
    for (i = 0; i < D.r.length; i++) { q = D.r[i]; p = q.p; l = p.length / 2; for (j = 0; j < l; j++) { k = Math.max(0, j - 1) * 2; c = Math.min(l - 1, j + 1) * 2; dx = p[c] - p[k]; dz = p[c + 1] - p[k + 1]; s = L.len(dx, dz, 0) || 1; dx /= s; dz /= s; x = p[j * 2]; z = p[j * 2 + 1]; s = O.gy(x, z); vert(x, s, z, 1 + q.g * 4, dx, dz, 1, 0); vert(x, s, z, 1 + q.g * 4, dx, dz, -1, 0); if (j) ix.push(n - 4, n - 3, n - 1, n - 4, n - 1, n - 2); } }
    for (i = 0; i < D.t.length; i++) { q = D.t[i]; c = Math.cos(q.a) * q.r; s = Math.sin(q.a) * q.r; u = q.v % 2 / 4; w = (q.v >> 1) / 2; j = q.g * 4; /* kazdy rog lezy na gruncie, ktory opada razem z krzywizna planety */
      k = function (ox, oz, uu, ww) { vert(q.x, O.gy(q.x + ox, q.z + oz), q.z, j, ox, oz, uu, ww); }; k(-c + s, -s - c, u, w); k(c + s, s - c, u + 0.25, w); k(c - s, s + c, u + 0.25, w + 0.5); k(-c - s, -s + c, u, w + 0.5); quad(); }
    for (i = 0; i < D.t.length; i++) { q = D.t[i]; for (j = 0; j < q.w.length; j += 5) { x = q.w[j]; z = q.w[j + 1]; k = O.gy(x, z); c = q.g * 4 + 2; u = (640 + q.w[j + 4] * 96) / 1024; s = q.w[j + 3]; l = q.w[j + 2]; vert(x, k, z, c, -s, l, u, 8 / 512); vert(x, k, z, c, s, l, u + 40 / 1024, 8 / 512); vert(x, k, z, c, s, 0, u + 40 / 1024, 248 / 512); vert(x, k, z, c, -s, 0, u, 248 / 512); quad(); } }
    D.gl = { g: gl, b: stat(new Float32Array(v), new Uint16Array(ix)), t: G.upload(D.cv, true), k: new Float32Array(3) }; sharp(4, D.gl.t);
  }
  function netOff(D) { if (D.gl) { G.free(D.gl.t); toss(D.gl.b); } D.gl = null; }
  function runNet(c) { var a = c.a, u = Pu.u; G.use(Pu); camera(Pu, c); gl.uniform4f(u.w, a[20], a[21], a[22], a[29]); gl.uniform3f(u.g, a[23], a[24], a[25]); gl.uniform3f(u.q, a[26], a[27], a[28]); G.bind(c.o.t); buf(c.o.b); at(0, 4, 32, 0); at(1, 4, 32, 16); tri(c.o.b.n); }
  function net(D, al, hor) { var c = G.cmd(1, null), a = c.a, k = D.gl.k, h = D.gl.h || (D.gl.h = L.hex(D.st)); view(c); c.f = runNet; c.o = D.gl; a[20] = al; a[21] = hor; a[22] = V.f * V.s; a[23] = k[0]; a[24] = k[1]; a[25] = k[2]; a[26] = h[0] / 255; a[27] = h[1] / 255; a[28] = h[2] / 255; a[29] = V.s; }

  /* ---------- poswiata miast ----------
     miasta rysuja sie drugi raz do malego obrazu (polowa bokow), potem: cwierc z kwadratem jasnosci, trzy zmniejszenia i skladanie z powrotem */
  var BL = null, bw = 0, bh = 0, BO = { on: false, a: 0, c0: 0, c1: 0, x: 0, y: 0, w: 0, h: 0 };
  function target(w, h, depth) { var t = { w: w, h: h, t: G.texture(w, h, false, false), f: gl.createFramebuffer(), d: null }; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, t.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.t.id, 0); if (depth) { t.d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, t.d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, t.d); } if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && !gl.isContextLost()) throw new Error('obraz pomocniczy nie dziala'); gl.bindFramebuffer(gl.FRAMEBUFFER, null); G.bound = null; return t; }
  function untarget() { if (BL) BL.forEach(function (t) { G.free(t.t); gl.deleteFramebuffer(t.f); if (t.d) gl.deleteRenderbuffer(t.d); }); BL = null; }
  function targets(W, H) { var i, k = Math.max(2, Math.min(3.9, Math.sqrt(W * H / 260000))); untarget(); bw = W; bh = H; BL = [target(Math.ceil(W / k), Math.ceil(H / k), true)]; for (i = 1; i < 5; i++) BL.push(target(Math.ceil(W / (2 << i)), Math.ceil(H / (2 << i)), false)); } /* zrodlo najwyzej okolo 260 tysiecy pikseli; promien rozmycia zalezy od nastepnych obrazow, wiec sie nie zmienia */
  function copy(from, to, k, sq) { /* to = null: na ekran */
    G.use(Pq); gl.uniform2f(Pq.u.k, k, sq); G.bind(from.t); gl.bindBuffer(gl.ARRAY_BUFFER, Qb.v); at(0, 2, 8, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); G.st.dc++;
  }
  function cut(w, h) { var x = Math.floor(BO.x * w), y = Math.floor(BO.y * h); gl.scissor(x, y, Math.ceil((BO.x + BO.w) * w) - x, Math.ceil((BO.y + BO.h) * h) - y); }
  function into(t, clear) { gl.bindFramebuffer(gl.FRAMEBUFFER, t.f); gl.viewport(0, 0, t.w, t.h); if (clear) { gl.disable(gl.SCISSOR_TEST); gl.clear(clear); } gl.enable(gl.SCISSOR_TEST); cut(t.w, t.h); } /* czyscimy caly obraz, nie wycinek: wtedy karta nie wczytuje starej zawartosci */
  function before() {
    var i; slice = 0; zn = 0; if (!BO.on) return; if (!BL || bw !== gl.canvas.width || bh !== gl.canvas.height) targets(gl.canvas.width, gl.canvas.height);
    gl.clearColor(0, 0, 0, 1); gl.depthMask(true); into(BL[0], gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); G.run(BO.c0, BO.c1, true);
    gl.disable(gl.BLEND); for (i = 1; i < 5; i++) { into(BL[i], gl.COLOR_BUFFER_BIT); copy(BL[i - 1], BL[i], 1, i === 1 ? 1 : 0); } gl.enable(gl.BLEND); for (i = 3; i > 0; i--) { into(BL[i]); copy(BL[i + 1], BL[i], [0, 0.62, 0.85, 1][i], 0); } gl.disable(gl.SCISSOR_TEST); BO.on = false;
  }
  function runBloom(c) { gl.enable(gl.SCISSOR_TEST); cut(gl.canvas.width, gl.canvas.height); copy(BL[1], null, c.a[20], 0); gl.disable(gl.SCISSOR_TEST); }
  function bloomFrom() { BO.c0 = G.count(); }
  function bloomTo(vis, a) { /* prostokat, w ktorym sa miasta, z zapasem na lune */
    var i, j, o, p, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, m = 70 * V.u, full = false, c; BO.c1 = G.count();
    for (i = 0; i < vis.length; i++) { o = vis[i].g.o; for (j = 0; j < 8; j++) { p = L.toCam(o.X + (j & 1 ? RT : -RT), L.orbit.gy(o.X, o.Z) + (j & 4 ? 230 : -10), o.Z + (j & 2 ? RT : -RT)); if (p.z < 30) { full = true; continue; } x0 = Math.min(x0, p.sx); x1 = Math.max(x1, p.sx); y0 = Math.min(y0, p.sy); y1 = Math.max(y1, p.sy); } }
    if (full) { x0 = y0 = 0; x1 = V.W; y1 = V.H; } x0 = L.clamp(x0 - m, 0, V.W); x1 = L.clamp(x1 + m, 0, V.W); y0 = L.clamp(y0 - m, 0, V.H); y1 = L.clamp(y1 + m, 0, V.H); if (x1 - x0 < 4 || y1 - y0 < 4) return;
    BO.on = true; BO.x = x0 / V.W; BO.w = (x1 - x0) / V.W; BO.y = 1 - y1 / V.H; BO.h = (y1 - y0) / V.H; c = G.cmd(1, null); c.f = runBloom; c.a[20] = a;
  }

  /* program statkow. bump: kafel poszycia jako wypuklosci, rzutowany wzdluz najblizszej osi modelu; swiatlo liczy sie wtedy w kazdym pikselu, a z daleka kafel sam sie wygladza */
  function models(bump) {
    return G.program('uniform mat3 M; uniform vec3 o, l, h; uniform vec4 P, s, w; uniform vec2 D; uniform float f; attribute vec4 a, b; attribute vec3 m; attribute vec4 n, c, k; attribute vec3 da; attribute vec4 db; attribute vec3 dm; attribute vec4 dn; varying vec4 v;' + (bump ? ' uniform float ub; varying vec4 K; varying vec2 uv; varying vec3 lt, ht;' : '') + '\n' +
      'void hide(){ v = vec4(0.0); gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }\n' +
      'void main(){ ' + (bump ? 'K = vec4(0.0); uv = vec2(0.0); lt = ht = vec3(0.0); ' : '') + 'bool fl = s.y > 0.72, open = k.z > 1.5; float x = k.x, q0 = w.w * w.w, z0 = o.z + (M * (m + dm * s.x)).z; vec4 n1 = n + dn * s.x; float hr = dot(M * n1.xyz, o) + q0 * n1.w; if (x < 5.5 && hr > 0.0 && !open || fl && mod(k.z, 2.0) > 0.5) { hide(); return; }\n' +
      'vec3 C = o + M * (a.xyz + da * s.x); float d0 = clamp(D.x + D.y / max(0.01, z0 - a.w * w.w), -1.0, 1.0), ho = 0.0; vec4 q = c, b1 = b + db * s.x; vec3 N = vec3(0.0); bool own = x < 1.5 || x > 3.5 && x < 5.5;\n' +
      'if (own) { N = M * b1.xyz; ho = dot(N, o) + q0 * b1.w; if (k.y > 0.5 && ho * (k.y > 1.5 ? -1.0 : 1.0) > 0.0) { hide(); return; } }\n' +
      'if (x < 1.5) { float i = 1.0; if (x < 0.5) { N = normalize(N); if (ho > 0.0) N = -N; float d = dot(N, l); i = 0.36 + 0.64 * max(0.0, d) + 0.14 * abs(N.z); if (s.w > 0.5) { float g = dot(N, h); i = i * 0.98 + 0.02; if (g > 0.8 && d > 0.0) { g = (g - 0.8) * 5.0; i += g * g * g * 0.5; } } i = clamp(floor(i * 23.0 + 0.5) / 23.0, 0.0, 1.0); }\n' +
      'q = fl ? vec4(0.949, 0.984, 1.0, 1.0) : vec4(min(vec3(1.0), c.rgb * (0.22 + 0.9 * i) + vec3(0.0235, 0.0235, 0.0549)), 1.0); ' + (bump ? 'if (x < 0.5 && !fl) { vec3 A = abs(b.xyz), T1, B1; if (A.x > A.y && A.x > A.z) { uv = a.zy; T1 = vec3(0.0, 0.0, 1.0); B1 = vec3(0.0, 1.0, 0.0); } else if (A.y > A.z) { uv = a.xz; T1 = vec3(1.0, 0.0, 0.0); B1 = vec3(0.0, 0.0, 1.0); } else { uv = a.xy; T1 = vec3(1.0, 0.0, 0.0); B1 = vec3(0.0, 1.0, 0.0); } uv *= ub; T1 = M * T1; B1 = M * B1; T1 = normalize(T1 - N * dot(N, T1)); B1 = normalize(B1 - N * dot(N, B1)); lt = vec3(dot(T1, l), dot(B1, l), dot(N, l)); ht = vec3(dot(T1, h), dot(B1, h), dot(N, h)); K = vec4(c.rgb, 0.37 + 0.14 * abs(N.z)); } ' : '') + 'v = q * s.z; gl_Position = vec4(C.x / C.z * P.x + P.z, C.y / C.z * P.y + P.w, d0, 1.0); return; }\n' +
      'vec2 p = C.xy / C.z; if (x > 2.5 && x < 5.5) { float A = abs(x < 3.5 ? hr * abs(b.w) : ho) * w.w * f * f * w.y * w.y / (z0 * z0 * z0); q.a *= fl || A < (x > 4.5 ? 700.0 : 260.0) ? 0.0 : w.z * min(1.0, A / 900.0); if (q.a <= 0.0) { hide(); return; } }\n' +
      'if (!own) { vec3 E = o + M * (b.xyz + db.xyz * s.x); vec2 d = E.xy / E.z - p; float j = length(d), W = abs(b.w), r = x < 2.5 ? max(0.6, W * w.x) : x < 3.5 ? clamp(w.x * 0.0085, 0.55, 1.7) : max(0.7, W * w.x); d = j > 0.000001 ? d / j : vec2(1.0, 0.0); p += vec2(-d.y, d.x) * (b.w < 0.0 ? -1.0 : 1.0) * r * 0.5 / f; if (x < 2.5 && fl) q = vec4(0.949, 0.984, 1.0, 1.0); }\n' +
      'v = vec4(q.rgb * q.a, q.a) * s.z; gl_Position = vec4(p.x * P.x + P.z, p.y * P.y + P.w, x > 5.5 ? -1.0 : d0, 1.0); }', bump ? 'uniform sampler2D pl; varying vec4 v, K; varying vec2 uv; varying vec3 lt, ht; void main(){ if (K.w < 0.1) { gl_FragColor = v; return; } vec4 x = texture2D(pl, uv); vec3 n = normalize(vec3((0.5 - x.xy) * 1.15, 1.0)); float d = dot(n, lt), g = max(0.0, dot(n, ht)), i = K.w + 0.66 * max(0.0, d) + 0.16 * min(0.0, d); g *= g; g *= g; g *= g; i += g * g * 0.26 * step(0.0, lt.z); g *= g; g *= g; vec3 c = K.rgb * (0.22 + 0.9 * i) * (0.8 + 0.4 * x.b) + vec3(0.0235, 0.0235, 0.0549) + vec3(0.85, 0.92, 1.0) * (g * x.a * 0.4 * step(0.0, lt.z)); gl_FragColor = vec4(min(c, 1.0), 1.0) * v.a; }' :
      'varying vec4 v; void main(){ gl_FragColor = v; }', ['a', 'b', 'm', 'n', 'c', 'k', 'da', 'db', 'dm', 'dn']);
  }

  /* ---------- programy ---------- */
  L.glParts = function (g) {
    if (g.gl.getParameter(g.gl.MAX_VERTEX_ATTRIBS) < 10) throw new Error('za malo atrybutow'); G = g; gl = g.gl; slice = 0; BL = null; TL = null; Bt = {}; G.an = gl.getExtension('EXT_texture_filter_anisotropic') || gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic'); G.anMax = G.an ? gl.getParameter(G.an.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1 : 1;
    Ps = g.program(PR + 'attribute vec3 a; attribute vec2 b; varying vec2 t; void main(){ t = b; gl_Position = pr(R * a); }', 'uniform sampler2D s; uniform float k; varying highp vec2 t; void main(){ gl_FragColor = vec4(texture2D(s, t).rgb, 1.0) * k; }', ['a', 'b']);
    Pt = g.program(PR + 'attribute vec3 a, b; uniform vec4 k; uniform float low; varying vec4 v; void main(){ vec3 c = R * a; float z = 0.75 + b.z * 1.15; v = vec4(b.z > 0.5 ? vec3(0.984, 0.992, 1.0) : b.z > 0.16 ? vec3(0.725, 0.796, 0.91) : vec3(0.498, 0.576, 0.722), 1.0) * k.z; if (c.z < 0.3 || a.y < low) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } gl_Position = vec4(c.x / c.z * P.x + P.z + b.x * z * k.x, c.y / c.z * P.y + P.w - b.y * z * k.y, 0.0, 1.0); }', 'varying vec4 v; void main(){ gl_FragColor = v; }', ['a', 'b']);
    /* h: barwa mgly i krycie; g: horyzont, G, R, S; w: sila rzezby, wysokosc do kwadratu, 1 / bok kafla */
    Pg = g.program(PR + 'attribute vec4 a; uniform vec4 g, w; varying vec2 t, q; varying vec2 k; void main(){ vec2 p = a.xy * g.x + e.xz; float y = -g.y - dot(p, p) / (2.0 * g.z); t = vec2(p.x + g.w, g.w - p.y) / (2.0 * g.w); vec2 o = floor(e.xz * w.z); q = vec2(p.x * w.z - o.x, o.y - p.y * w.z); float d = a.z * g.x; k = vec2(clamp(1.35 - sqrt(d * d + w.y) / 2100.0, 0.0, 1.0) * w.x, a.w); gl_Position = pr(R * vec3(a.x * g.x, y - e.y, a.y * g.x)); }',
      'uniform sampler2D s, r; uniform vec4 h; varying highp vec2 t, q; varying vec2 k; void main(){ vec3 c = texture2D(s, t).rgb; vec4 d = texture2D(r, q) * k.x; c = c * (1.0 - d.a) + d.rgb; gl_FragColor = vec4(mix(c, h.rgb, k.y), 1.0) * h.a; }', ['a']);
    Pm = models(false); Pn = null; Pb = {}; G.plate = null;
    /* w: ile miasta zyje, jasnosc, dodatek z daleka, krycie calosci */
    Pk = g.program(PR + 'attribute vec3 a, b; uniform vec4 w; varying vec2 t; varying vec4 k; void main(){ t = b.xy; float q = clamp((w.x - b.z) * 11.0 + 1.0, 0.0, 1.0) * w.y; k = vec4(q, q < 1.0 ? 1.0 : 0.0, q * w.z, w.w); gl_Position = pr(R * (a - e)); }',
      'uniform sampler2D s, r; varying highp vec2 t; varying vec4 k; void main(){ vec4 l = texture2D(s, t), c = l * k.x + texture2D(r, t) * k.y * (1.0 - l.a * k.x); c.rgb += l.rgb * k.z; gl_FragColor = c * k.w; }', ['a', 'b']);
    /* w: jasnosc, horyzont, ogniskowa w pikselach, gestosc obrazu; g: ile swieci kazde z wielkich miast; q: barwa drog; r: polozenie w poprzek drogi, pol rdzenia i pol poswiaty w pikselach */
    Pu = g.program(PR + 'attribute vec4 a, b; uniform vec4 w; uniform vec3 g; varying vec2 t; varying float k; varying vec3 r; void main(){ vec3 p = a.xyz - e; r = vec3(0.0); float d = length(p), kd = mod(a.w, 4.0), s = clamp((d / w.y - 0.5) / 0.47, 0.0, 1.0), q = a.w < 4.0 ? g.x : a.w < 8.0 ? g.y : g.z; t = b.zw; k = (1.0 - s * s * (3.0 - 2.0 * s)) * w.x * (kd > 1.5 ? (0.4 + 0.6 * q) * clamp((2100.0 - d) / 400.0, 0.0, 1.0) : q);\n' +
      'if (k < 0.01) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } if (kd > 1.5) { vec2 n = p.xz / max(length(p.xz), 0.001); p.xz += vec2(n.y, -n.x) * b.x; p.y += b.y; } else if (kd > 0.5) { vec3 C = R * p, T = R * vec3(b.x, 0.0, b.y); vec2 n = T.xy * C.z - C.xy * T.z; n /= max(length(n), 0.0001); float m = w.z / max(d, 1.0), h = max(1.5 * w.w, 5.0 * m) + 0.5; r = vec3(b.z * h, max(0.45 * w.w, 0.95 * m), h); C.xy += vec2(-n.y, n.x) * (b.z * h * C.z / w.z); gl_Position = pr(C); return; } else p.xz += b.xy; gl_Position = pr(R * p); }', 'uniform sampler2D s; uniform vec3 q; varying vec2 t; varying float k; varying vec3 r; void main(){ if (r.z > 0.0) { float x = abs(r.x); gl_FragColor = vec4(q * (k * (0.66 * clamp(r.y + 0.5 - x, 0.0, 1.0) + 0.28 * max(0.0, 1.0 - x / r.z))), 0.0); } else gl_FragColor = texture2D(s, t) * k; }', ['a', 'b']);
    /* w: ile zyje, jasnosc, czas, atak; q: akcent i krycie; h.x: ogniskowa */
    Pc = g.program(PR + 'attribute vec4 a, b; attribute vec2 u; attribute vec4 c; uniform vec4 w, q; uniform vec2 h; varying vec2 t; varying vec4 k, m; void main(){ float on = w.x, big = mod(c.w, 2.0), hk = on <= 0.0 ? 0.16 + 0.3 * c.y : clamp(1.0 - (a.w - 0.22 - on) * 4.0, 0.3, 1.0); bool live = on > a.w, lit = live && w.y > 0.5 && !(w.w > 0.5 && big < 0.5 && sin(w.z * 5.0 + c.z) > 0.55); vec3 p = vec3(a.x, a.z, a.y) - e, r; t = u; k = vec4(1.0); m = vec4(0.0); vec4 no = vec4(2.0, 2.0, 2.0, 1.0);\n' +
      'if (b.w > 2.5) { if (hk < 0.5) { gl_Position = no; return; } vec3 C = R * p, E = R * (vec3(b.x, b.z, b.y) - e); if (C.z < 30.0 || E.z < 30.0) { gl_Position = no; return; } vec2 s = C.xy / C.z, d = E.xy / E.z - s; d /= max(length(d), 0.00001); float n = u.x / C.z; if (b.w > 4.5) { n = max(n, 0.5 / h.x); m = vec4(0.078, 0.106, 0.157, 1.0); } else if (b.w > 3.5) { n = max(n, 0.6 / h.x); m = vec4(q.rgb, 1.0) * (live ? w.y : 0.0); C.z -= 4.0; } else { n = max(n, 1.0 / h.x); m = vec4(0.118, 0.157, 0.22, 1.0); } m *= q.a; k = vec4(0.0); s += (vec2(-d.y, d.x) * c.x + d * (b.w > 3.5 && b.w < 4.5 ? 3.0 : -0.6)) * n * 0.5; gl_Position = vec4(s.x * P.x + P.z, s.y * P.y + P.w, D.x + D.y / C.z, 1.0); return; }\n' +
      'if (c.w > 1.5 && hk < 0.5) { gl_Position = no; return; } if (b.w > 1.5) { if (hk < 0.5) { gl_Position = no; return; } float n = clamp(-p.y / length(p), 0.0, 0.999); t.x += min(5.0, floor(asin(n) / 1.5707963 * 6.0)) * 0.125; k = vec4(lit ? 1.0 : 0.3) * q.a; r = R * p + vec3(b.x, b.z, 0.0); gl_Position = pr(r); return; }\n' +
      't.y += (lit ? c.x : 2.0) * 0.25; k *= q.a; if (b.w > 0.5) { vec2 s = -p.xz / max(length(p.xz), 0.001); p.xz += vec2(-s.y, s.x) * b.x + s * b.y; } else p.xz += b.xy; p.y += b.z * hk; gl_Position = pr(R * p); }', 'uniform sampler2D s; varying vec2 t; varying vec4 k, m; void main(){ gl_FragColor = texture2D(s, t, -1.0) * k + m; }', ['a', 'b', 'u', 'c']);
    Pq = g.program('attribute vec2 a; varying vec2 t; void main(){ t = a; gl_Position = vec4(a * 2.0 - 1.0, 0.0, 1.0); }', 'uniform sampler2D s; uniform vec2 k; varying vec2 t; void main(){ vec3 c = texture2D(s, t).rgb; gl_FragColor = vec4(mix(c, c * c, k.y) * k.x, 0.0); }', ['a']);
    g.use(Pg); gl.uniform1i(Pg.u.r, 1); g.use(Pk); gl.uniform1i(Pk.u.r, 1); Bs = dome(); Bg = disc(); Qb = stat(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), null);
    g.before = before; g.sky = sky; g.ground = ground; g.load = load; g.model = model; g.city = city; g.cityUp = cityUp; g.cityOff = cityOff; g.net = net; g.netUp = netUp; g.netOff = netOff; g.bloomFrom = bloomFrom; g.bloomTo = bloomTo; g.step = warmModel; g.left = leftModels; g.sharpAll = sharpAll; g.sharp = sharp; g.warmBump = warmBump; g.drop = function (J) { if (J.tx) { g.free(J.tx); J.tx = null; } if (J.tl) { g.free(J.tl); J.tl = null; } };
  };
})(window.L);

/* Tekstury planet i nieba liczone przez karte graficzna: sekundy zamiast minut.
   Wzory sa przepisane jeden do jednego z kit() w detail.js (gndA, gndB, skyA): zmieniasz wzor tam, zmien i tutaj.
   Karta liczy kafel po kaflu, po kilka na klatke. Gdy czegos nie umie, wszystko liczy po staremu osobny watek.
   Rzezba (L.engine.bump): grunt jest oswietlony prawdziwym sloncem z tej walki, a gory i kratery rzucaja cienie.
   Slonce w walce stoi, wiec wystarczy policzyc to raz i nie kosztuje to nic w klatce. Do tego dochodza kafle normalnych (drobna rzezba gruntu
   i poszycie statkow), ktore swieca sie na biezaco w programach z glfx.js. Canvas tego nie ma: to dodatek ponad wzorzec, wylaczany jednym polem. */
(function (L) {
  'use strict';
  var G = null, gl = null, N = 2048, M = 1024, T = 256, GA = 0.62, TA = null, TB = null, PA = {}, PB = null, PS = null, Q = [], cur = null, A1 = null, A2 = null, F = null, VB = null, off = true;
  var TN = 512, HT = null, PH = {}, PN = null;
  var HN = 8; /* najwiecej kraterow na kafel; policzone: 5 */

  /* ---------- wspolne: szum z tej samej tablicy co w detail.js ---------- */
  var NOISE = 'precision highp float;\nuniform highp sampler2D A, B; varying highp vec2 t;\n' +
    'float n3(vec3 p){ vec3 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); vec4 h = (floor(texture2D(A, (i.xy + 0.5) / 256.0) * 255.0 + 0.5) + i.z + 0.5) / 256.0;\n' +
    ' vec2 a = texture2D(B, vec2(h.x, 0.5)).ra, b = texture2D(B, vec2(h.y, 0.5)).ra, c = texture2D(B, vec2(h.z, 0.5)).ra, d = texture2D(B, vec2(h.w, 0.5)).ra;\n' +
    ' vec4 m = mix(vec4(a.x, b.x, c.x, d.x), vec4(a.y, b.y, c.y, d.y), f.z); vec2 q = mix(m.xz, m.yw, f.x); return mix(q.x, q.y, f.y); }\n' +
    'float sm(float a, float b, float v){ float t = clamp((v - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }\n';
  function fb(n) { var s = 'float fb' + n + '(vec3 p){ float s = 0.0;', a = 0.5, t = 0, i; for (i = 0; i < n; i++) { s += ' s += ' + a.toFixed(8) + ' * n3(p);' + (i < n - 1 ? ' p = p * 2.03 + vec3(17.1, 5.3, 9.7);' : ''); t += a; a *= 0.5; } return s + ' return s / ' + t.toFixed(8) + '; }\n'; }
  function rg(n) { return 'float rg' + n + '(vec3 p){ return 1.0 - abs(fb' + n + '(p) * 2.0 - 1.0); }\n'; }
  function f1(x) { var s = String(x); return /[.e]/.test(s) ? s : s + '.0'; }
  function col(r, g, b) { return 'vec3(' + f1(r) + ', ' + f1(g) + ', ' + f1(b) + ')'; }
  function ramp(v, p) { var i, s = ' c = ' + col(p[0][1], p[0][2], p[0][3]) + '; r = ' + v + ';'; for (i = 1; i < p.length; i++) s += ' c = mix(c, ' + col(p[i][1], p[i][2], p[i][3]) + ', clamp((r - ' + f1(p[i - 1][0]) + ') / ' + f1(Math.round((p[i][0] - p[i - 1][0]) * 1e6) / 1e6) + ', 0.0, 1.0));'; return s + '\n'; }
  function tint(r, g, b, q) { return ' c = mix(c, ' + col(r, g, b) + ', ' + q + ');'; }
  var HOLES = 'uniform vec4 H[' + HN + ']; float cr(vec3 p, out float q){ float h = 0.0, d; q = 0.0; for (int i = 0; i < ' + HN + '; i++) { vec4 c = H[i]; d = length(p - c.xyz) / c.w; if (d < 1.0) { if (d < 0.72) { h += (d * d * 1.93 - 0.72) * c.w * 1.5; q = max(q, 1.0 - d / 0.72); if (c.w > 0.07 && d < 0.14) h += (0.14 - d) * c.w * 5.0; } else h += sm(1.0, 0.72, d) * 0.28 * c.w * 1.5; } } return h; }\n';

  /* ---------- rodzaje powierzchni ----------
     h wysokosc, c barwa 0..255, s blask (woda), cl chmury, e i f zar. Czapy lodowe pomijamy: wycinek z niskiej orbity do nich nie siega */
  var SURF = {
    oruna: ' float w = fb3(vec3(x * 1.5 + 3.0, y * 1.9, z * 1.5)), g = fb6(vec3(x * 2.3 + w * 1.7 + 41.0, y * 3.6 + w, z * 2.3)), a = rg4(vec3(x * 1.9 + w, y * 2.6 + 9.0, z * 1.9 + w * 1.4)), k = sm(0.93, 0.985, a), dn = n3(vec3(x * 70.0 + w * 22.0, y * 19.0, z * 70.0)), u = cr(p, q);\n' +
      ' h = g * 0.9 + dn * 0.022 * (1.0 - k) - k * 0.1 + u;' + ramp('g + (dn - 0.5) * 0.08 + u * 0.4', [[0.28, 58, 26, 22], [0.42, 122, 56, 34], [0.53, 178, 94, 52], [0.64, 214, 146, 88], [0.78, 240, 204, 154]]) + tint(48, 20, 20, 'k * 0.62') + tint(62, 28, 24, 'q * 0.3') +
      ' cl = sm(0.58, 0.82, fb4(vec3(x * 1.7 + w * 2.0, y * 8.0 + 3.0, z * 1.7))) * 0.34;\n',
    sellen: ' float w = fb3(vec3(x * 1.8, y * 1.8 + 7.0, z * 1.8)), g = fb6(vec3(x * 3.0 + w + 13.0, y * 3.0, z * 3.0 + w)), a = rg3(vec3(x * 1.6 + w * 0.8, y * 1.6, z * 1.6 + 4.0)), b = rg3(vec3(x * 4.2 + 2.0, y * 4.2 + w, z * 4.2)), k = sm(0.965, 0.995, a), k2 = sm(0.965, 0.995, b) * 0.6, u = cr(p, q);\n' +
      ' h = g * 0.75 + sm(0.9, 0.965, a) * 0.045 - k * 0.07 - k2 * 0.04 + u + n3(p * 44.0) * 0.022;' + ramp('g + u * 0.5', [[0.3, 62, 88, 124], [0.45, 122, 152, 184], [0.55, 184, 206, 224], [0.7, 238, 246, 252]]) + tint(30, 92, 138, 'k * 0.85') + tint(58, 116, 158, 'k2') + tint(244, 250, 255, 'q * 0.34') + ' s = 0.25;\n',
    talweg: ' float w = fb3(vec3(x * 1.3 + 5.0, y * 1.3, z * 1.3 + 2.0)), g = fb7(vec3(x * 1.75 + w * 1.5 + 21.0, y * 1.75 + w * 0.8, z * 1.75)), i = g - 0.515;\n' +
      ' if (i < 0.0) {' + ramp('i', [[-0.2, 4, 26, 48], [-0.07, 6, 54, 78], [-0.02, 16, 108, 118], [0, 74, 178, 166]]) + ' h = 0.5 + n3(p * 90.0) * 0.006; s = 1.0; }\n' +
      ' else { float v = n3(vec3(x * 26.0, y * 26.0 + 8.0, z * 26.0)), m = rg4(vec3(x * 5.0 + w, y * 5.0, z * 5.0)) * sm(0.03, 0.14, i); h = 0.5 + i * 0.9 + m * 0.11 + v * 0.02;' + ramp('i + (v - 0.5) * 0.034 + m * 0.055 - 0.02', [[0, 208, 192, 140], [0.014, 116, 138, 82], [0.06, 48, 92, 62], [0.12, 98, 96, 68], [0.17, 148, 132, 112], [0.22, 238, 244, 248]]) + ' }\n' +
      ' float cw = fb3(vec3(x * 2.1 + 31.0, y * 2.8, z * 2.1)); cl = sm(0.52, 0.72, fb6(vec3(x * 2.4 + cw * 2.6, y * 4.0 + cw * 1.3 + 17.0, z * 2.4 + cw))) * 0.92;\n',
    karbon: ' float w = fb3(vec3(x * 1.7 + 11.0, y * 1.7, z * 1.7)), g = fb6(vec3(x * 3.1 + w, y * 3.1 + 6.0, z * 3.1)), a = rg4(vec3(x * 1.9 + w * 1.2, y * 1.9, z * 1.9 + 8.0)), b = rg3(vec3(x * 4.8, y * 4.8 + w * 2.0, z * 4.8 + 3.0)), act = sm(0.4, 0.62, fb3(vec3(x * 1.4 + 50.0, y * 1.4, z * 1.4)));\n' +
      ' float u = cr(p, q), la = sm(0.962 - act * 0.03, 0.995, a), lb = sm(0.965, 0.997, b) * act; h = g * 0.95 + u - la * 0.09 - lb * 0.05 + n3(p * 52.0) * 0.03;' + ramp('g + u * 0.3', [[0.3, 24, 17, 20], [0.5, 62, 44, 44], [0.62, 92, 66, 60], [0.75, 128, 98, 86]]) +
      ' e = max(la, lb * 0.85); if (q > 0.55 && act > 0.35) e = max(e, (q - 0.55) * 2.2 * act); f = max(sm(0.86, 0.97, a) * 0.3, sm(0.9, 0.97, b) * 0.16 * act);\n'
  };
  var CLOUD = { oruna: [236, 190, 140], talweg: [240, 248, 250] }, GLOW = { karbon: [255, 96, 22] };
  var VS = 'attribute vec2 a; uniform vec4 r; varying highp vec2 t; void main(){ t = r.xy + a * r.zw; gl_Position = vec4(a * 2.0 - 1.0, 0.0, 1.0); }'; /* t: piksele calego obrazu */

  /* krok 1: o < 0.5: wysokosc na 16 bitach, woda albo drugi zar, chmury; o > 0.5: barwa i zar */
  function progA(k) {
    var fn = '', hot = k === 'karbon', i; [3, 4, 6, 7].forEach(function (n) { if (SURF[k].indexOf('fb' + n) >= 0 || SURF[k].indexOf('rg' + n) >= 0 || n === 3) fn += fb(n); if (SURF[k].indexOf('rg' + n) >= 0) fn += rg(n); });
    i = G.program(VS, NOISE + fn + (SURF[k].indexOf('cr(') >= 0 ? HOLES : '') + 'uniform float o; void main(){ vec2 m = (floor(t) + 0.5) / ' + (N / 2) + '.0 - 1.0; float x = m.x * ' + GA + ', y = -m.y * ' + GA + ', z = sqrt(1.0 - x * x - y * y), h = 0.5, q = 0.0, s = 0.0, cl = 0.0, e = 0.0, f = 0.0, r; vec3 p = vec3(x, y, z), c;\n' + SURF[k] +
      ' float d = fb3(p * 46.0 + vec3(3.0, 0.0, 8.0)) - 0.5, wn = n3(p * 330.0) - 0.5, ee = s > 0.5 ? 0.12 : 1.0; h += (d * 0.09 + wn * 0.016) * ee; c = min(vec3(255.0), c * (1.0 + (d * 0.95 + wn * 0.34) * ee));\n' +
      ' if (o < 0.5) { h = clamp((h + 0.5) / 2.5, 0.0, 1.0) * 65535.0; float hi = floor(h / 256.0); gl_FragColor = vec4(hi, floor(h - hi * 256.0), ' + (hot ? 'min(1.0, f)' : 's') + ' * 255.0, cl * 255.0) / 255.0; } else gl_FragColor = vec4(c / 255.0, min(1.0, e)); }', ['a']);
    G.use(i); gl.uniform1i(i.u.A, 0); gl.uniform1i(i.u.B, 1); return i;
  }
  /* krok 2: swiatlo. S.w > 0: prawdziwe slonce i cienie marszem po mapie wysokosci (1 jednostka = 537 jednostek swiata, piksel = 6,25) */
  function progB() {
    var i, st = '', k; for (i = 0; i < 16; i++) { k = Math.round((1.4 + i * 1.1 + i * i * 0.22) * 10) / 10; st += ' b = max(b, (hh(t + w * ' + f1(k) + ') - h - ' + f1(k) + ' * g) / (' + f1(Math.round((0.004 + k * 0.0011) * 1e5) / 1e5) + '));\n'; }
    i = G.program(VS, 'precision highp float;\nuniform highp sampler2D A, B; uniform vec4 S, C, E; uniform vec3 W; varying highp vec2 t; const float n = ' + N + '.0;\n' +
      'vec4 ta(vec2 p){ return texture2D(A, (floor(clamp(p, 0.0, n - 1.0)) + 0.5) / n); } float hh(vec2 p){ vec4 c = ta(p); return (c.r * 65280.0 + c.g * 255.0) / 65535.0 * 2.5; }\n' +
      'void main(){ vec4 a = ta(t), c = texture2D(B, (floor(t) + 0.5) / n); vec2 j = floor(t); float h = hh(t), B2 = n * 0.021, gx = (hh(t + vec2(1.0, 0.0)) - hh(t - vec2(1.0, 0.0))) * B2, gy = (hh(t - vec2(0.0, 1.0)) - hh(t + vec2(0.0, 1.0))) * B2;\n' +
      ' float li = clamp((S.y - gx * S.x - gy * S.z) / sqrt(1.0 + gx * gx + gy * gy) / S.y, 0.1, 2.1), day = 0.5 + 0.2 * (0.5 - j.y / n - (j.x / n - 0.5) * 0.8), cl = a.a, sh = 1.0 - ta(t + vec2(7.0, -7.0)).a * 0.4 * (1.0 - cl);\n' +
      ' if (S.w > 0.5) { vec2 w = W.xy; float g = W.z, b = 0.0, o;\n' + st + ' b = clamp(b, 0.0, 1.0) * 0.72 * (1.0 - cl); li = mix(li, min(li, 0.35), b);\n' +
      ' o = (hh(t + vec2(9.0, 0.0)) + hh(t - vec2(9.0, 0.0)) + hh(t + vec2(0.0, 9.0)) + hh(t - vec2(0.0, 9.0))) * 0.25 - h; sh *= clamp(1.0 - o * 5.5, 0.62, 1.16); }\n' +
      ' float q = day * (0.3 + 0.7 * li) * sh; vec3 r = c.rgb * q * vec3(1.0, 1.0, 1.06); r = mix(r, C.rgb * day * 1.25, cl);\n' +
      ' if (E.w > 0.5) { float e = c.a, f = a.b; r += E.rgb * vec3(e * 0.95 + f, e * 0.95 + f * 0.8, e + f * 0.6) + vec3(0.0, 120.0, 50.0) / 255.0 * e * e; }\n' +
      ' gl_FragColor = vec4(min(vec3(1.0), r + vec3(0.0, 0.0, 3.0 / 255.0)), E.w > 0.5 ? min(1.0, c.a + a.b * 2.0) : a.b * (1.0 - cl)); }', ['a']);
    G.use(i); gl.uniform1i(i.u.A, 0); gl.uniform1i(i.u.B, 1); return i;
  }
  function progSky() {
    var i = G.program(VS, NOISE + fb(3) + fb(4) + fb(5) + fb(6) + rg(5) + 'uniform vec4 n, o; uniform vec3 a, b, c, g; void main(){ vec2 j = (floor(t) + 0.5) / ' + M + '.0; float e = (0.5 - j.y) * 3.14159265359, w = j.x * 6.28318530718, ce = cos(e), y = sin(e), x = sin(w) * ce, z = cos(w) * ce;\n' +
      ' float w1 = fb4(vec3(x * 1.5 + o.x, y * 1.5, z * 1.5)) - 0.5, w2 = fb3(vec3(x * 1.9, y * 1.9 + o.x, z * 1.9 + 7.0)) - 0.5, s = x * n.x + y * n.y + z * n.z - n.w + w1 * 0.62, u = 3.4 * s, W = o.y * o.y;\n' +
      ' vec3 p = vec3(x * 1.5 + n.x * u + w2 * 1.3 + o.x, y * 1.5 + n.y * u + w1, z * 1.5 + n.z * u - w2); float f = fb6(p * 1.3), r = rg5(p * 1.7 + vec3(9.0, 0.0, 0.0)), l = rg5(p * 0.9 + vec3(31.0, 4.0, 0.0));\n' +
      ' float d = exp(-s * s / W), k = d * (0.16 + 1.25 * sm(0.34, 0.74, f)), q = sm(0.8, 0.97, l) * exp(-(s - 0.05) * (s - 0.05) / (W * 0.5)); k *= 1.0 - 0.82 * q; float v = x * n.z - y * 0.55 + z * n.x + w2 * 0.8, m = exp(-v * v / 0.06) * 0.6 * sm(0.4, 0.75, f), h = clamp(0.5 + s / (2.1 * o.y) + (f - 0.5) * 1.1, 0.0, 1.0), r2 = r * r, fi = r2 * r2 * r2 * r * d * 0.5 * (1.0 - q), ho = clamp(k, 0.0, 1.3); ho = ho * ho * ho * 0.3;\n' +
      ' vec3 A2 = h < 0.5 ? mix(a, b, h * 2.0) : mix(b, c, h * 2.0 - 1.0), V = g * (0.6 + f * 1.3) + A2 * (k * 0.58 + fi * 0.55) + c * (m * 0.6) + b * ho; gl_FragColor = vec4(o.z * (1.0 - exp(-V / (255.0 * o.z))) - 0.5 / 255.0, 1.0); }', ['a']);
    G.use(i); gl.uniform1i(i.u.A, 0); gl.uniform1i(i.u.B, 1); return i;
  }

  /* ---------- kafle normalnych, 512 x 512, powtarzalne ----------
     hg: wysokosc 0..1 i polysk w punkcie u (0..1). Wszystkie szumy maja okres rowny bokowi kafla */
  var PER = 'precision highp float;\nuniform highp sampler2D A, B; varying highp vec2 t;\n' +
    'float R(vec2 i){ return texture2D(B, vec2((floor(texture2D(B, vec2((i.x + 0.5) / 256.0, 0.5)).r * 255.0 + 0.5) + i.y + 0.5) / 256.0, 0.5)).r; }\n' +
    'float sm(float a, float b, float v){ float t = clamp((v - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }\n' +
    'float pn(vec2 p, float n){ vec2 i = floor(p), f = p - i, a = mod(i, n), b = mod(i + 1.0, n); f = f * f * (3.0 - 2.0 * f); return mix(mix(R(a), R(vec2(b.x, a.y)), f.x), mix(R(vec2(a.x, b.y)), R(b), f.x), f.y); }\n' +
    'float fp(vec2 u, float n){ return (pn(u * n, n) * 0.5 + pn(u * n * 2.0, n * 2.0) * 0.27 + pn(u * n * 4.0, n * 4.0) * 0.15 + pn(u * n * 8.0, n * 8.0) * 0.08); }\n' +
    'vec2 wo(vec2 p, float n){ vec2 i = floor(p), f = p - i, r = vec2(9.0); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), c = mod(i + g, n), d = g + vec2(R(c), R(c + vec2(37.0, 71.0))) - f; float q = dot(d, d); if (q < r.x) { r.y = r.x; r.x = q; } else if (q < r.y) r.y = q; } return sqrt(r); }\n';
  var TILE = { /* o: sila zbocza */
    oruna: { o: 15, s: ' vec2 w = wo(u * 24.0, 24.0), i = floor(u * 24.0); h = fp(u, 8.0) * 0.6 + (1.0 - abs(fp(u.yx + 0.5, 12.0) * 2.0 - 1.0)) * 0.2 + sm(0.42, 0.12, w.x) * 0.1 + pn(u * 128.0, 128.0) * 0.04;' },
    sellen: { o: 15, s: ' vec2 p = u + (vec2(fp(u, 8.0), fp(u.yx + 0.5, 8.0)) - 0.5) * 0.16, w = wo(p * 7.0, 7.0); h = fp(u, 8.0) * 0.5 + 0.2 - sm(0.07, 0.0, w.y - w.x) * 0.13 * sm(0.42, 0.6, fp(u.yx, 5.0)) + sm(0.25, 0.0, abs(fp(p.yx + 0.3, 6.0) - 0.5) * 4.0) * 0.1 + pn(u * 64.0, 64.0) * 0.05 + pn(u * 128.0, 128.0) * 0.04;' },
    talweg: { o: 15, s: ' vec2 w = wo(u * 36.0, 36.0); h = fp(u, 8.0) * 0.6 + (1.0 - min(1.0, w.x * 1.3)) * 0.1 + pn(u * 128.0, 128.0) * 0.03;' },
    karbon: { o: 15, s: ' vec2 p = u + (vec2(fp(u, 8.0), fp(u.yx + 0.5, 8.0)) - 0.5) * 0.1, w = wo(p * 13.0, 13.0), v = wo(p * 36.0, 36.0); h = fp(u, 8.0) * 0.55 + sm(0.0, 0.14, w.y - w.x) * 0.13 + sm(0.0, 0.2, v.y - v.x) * 0.05 + pn(u * 128.0, 128.0) * 0.04;' },
    poszycie: { o: 3.2, s: ' vec2 p = u * 6.0, z = vec2(1.0), i, f, e; p.x += mod(floor(p.y), 2.0) * 0.5; i = mod(floor(p), 6.0); f = fract(p); float r = R(i + vec2(3.0, 11.0)), d, k;\n' +
      ' if (r < 0.35 || r > 0.86) { f.x *= 2.0; i.x += 10.0 * (1.0 + floor(f.x)); f.x = fract(f.x); z.x = 0.5; } if (r > 0.35 && r < 0.62 || r > 0.86) { f.y *= 2.0; i.y += 10.0 * (1.0 + floor(f.y)); f.y = fract(f.y); z.y = 0.5; }\n' +
      ' e = min(f, 1.0 - f) * z; d = min(e.x, e.y); k = R(i + vec2(57.0, 23.0)); h = sm(0.008, 0.045, d) * 0.45 + k * 0.16 + sm(0.03, 0.016, length(e - 0.1)) * 0.07;\n' +
      ' if (k > 0.78) h -= sm(0.13, 0.16, d) * (0.5 + 0.5 * sin(f.y * z.y * 56.5)) * 0.18; else if (k < 0.24) h += sm(0.15, 0.19, d) * 0.2; else if (k > 0.6) h -= sm(0.17, 0.2, d) * 0.16;\n' +
      ' h += pn(u * 128.0, 128.0) * 0.02; g = 0.3 + 0.7 * R(i + vec2(5.0, 77.0));' }
  };
  function progH(k) { var i = G.program(VS, PER + 'void main(){ vec2 u = (floor(t) + 0.5) / ' + TN + '.0; float h = 0.0, g = 1.0;\n' + TILE[k].s + ' h = clamp(h, 0.0, 1.0) * 65535.0; float q = floor(h / 256.0); gl_FragColor = vec4(q, floor(h - q * 256.0), g * 255.0, 255.0) / 255.0; }', ['a']); G.use(i); gl.uniform1i(i.u.A, 0); gl.uniform1i(i.u.B, 1); return i; }
  /* rg: nachylenie, b: zaglebienia ciemniej, a: polysk */
  function progN() {
    var i = G.program(VS, 'precision highp float;\nuniform highp sampler2D A; uniform float o; varying highp vec2 t; float hh(float x, float y){ vec4 c = texture2D(A, (floor(t) + vec2(x, y) + 0.5) / ' + TN + '.0); return (c.r * 65280.0 + c.g * 255.0) / 65535.0; }\n' +
      'void main(){ float h = hh(0.0, 0.0), a = (hh(4.0, 0.0) + hh(-4.0, 0.0) + hh(0.0, 4.0) + hh(0.0, -4.0) + hh(7.0, 7.0) + hh(-7.0, 7.0) + hh(7.0, -7.0) + hh(-7.0, -7.0)) * 0.125;\n' +
      ' gl_FragColor = vec4(clamp(0.5 + vec2(hh(1.0, 0.0) - hh(-1.0, 0.0), hh(0.0, 1.0) - hh(0.0, -1.0)) * o * 0.5, 0.0, 1.0), clamp(0.5 + (h - a) * 3.0, 0.0, 1.0), texture2D(A, (floor(t) + 0.5) / ' + TN + '.0).b); }', ['a']); G.use(i); gl.uniform1i(i.u.A, 0); return i;
  }
  /* kafel dla zlecenia J, po jednej cwiartce; true = gotowy */
  function relief(J, k) {
    var x = (k & 1) * T, y = (k >> 1 & 1) * T; if (k < 4) { G.use(PH[J.ty]); two(TA, TB); onto(HT); tile(PH[J.ty], x, y); return false; }
    G.use(PN); gl.uniform1f(PN.u.o, TILE[J.ty].o); two(HT, TB); onto(J.tl); tile(PN, x, y); if (k < 7) return false; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, J.tl.id); gl.generateMipmap(gl.TEXTURE_2D); G.sharp(4, J.tl); G.bound = null; return true;
  }
  function ready(J) { /* programy i obrazy kafla; true = cos jeszcze trzeba bylo zrobic */
    if (!PH[J.ty]) { PH[J.ty] = progH(J.ty); return true; } if (!PN) { PN = progN(); return true; } if (G.warmBump(J.ty)) return true; if (!HT) { HT = blank(TN, false, true); near(HT); return true; } if (!J.tl) { J.tl = blank(TN, true, true); return true; } return false;
  }

  /* ---------- kolejka ---------- */
  function near(t) { gl.bindTexture(gl.TEXTURE_2D, t.id); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); G.bound = null; }
  function blank(n, mip, rep) { var t = G.texture(n, n, mip, rep); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); G.bound = null; return t; }
  function two(a, b) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, b.id); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, a.id); G.bound = null; }
  function onto(t) { gl.bindFramebuffer(gl.FRAMEBUFFER, F); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.id, 0); }
  function tile(p, x, y) { gl.viewport(x, y, T, T); gl.uniform4f(p.u.r, x, y, T, T); gl.bindBuffer(gl.ARRAY_BUFFER, VB); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  var HB = new Float32Array(HN * 4);
  function craters(p, k, x, y) { /* tylko te, ktore dotykaja kafla */
    var a = L.planetKit.holes(k), i, n = 0, c, s = GA * 2 / N, x0 = x * s - GA, x1 = x0 + T * s, y1 = GA - y * s, y0 = y1 - T * s; if (!p.u.H || !a) return;
    for (i = 0; i < HN; i++) { HB[i * 4] = HB[i * 4 + 1] = 0; HB[i * 4 + 2] = -9; HB[i * 4 + 3] = 0.001; }
    for (i = 0; i < a.length; i++) { c = a[i]; if (c[2] < 0 || c[0] + c[3] < x0 || c[0] - c[3] > x1 || c[1] + c[3] < y0 || c[1] - c[3] > y1) continue; if (n >= HN) { if (L.engine.strict) throw new Error('za duzo kraterow na kaflu'); break; } HB.set([c[0], c[1], c[2], c[3]], n * 4); n++; } gl.uniform4fv(p.u.H, HB);
  }
  function light(J) { /* slonce do wzoru: bez rzezby to samo, co na Canvas */
    var s = J.sun, b = L.engine.bump, h, l, y, c = CLOUD[J.ty], e = GLOW[J.ty]; G.use(PB); if (!b) gl.uniform4f(PB.u.S, -0.66, 0.42, 0.62, 0); else { y = Math.max(0.36, s.y); l = Math.sqrt(s.x * s.x + y * y + s.z * s.z); gl.uniform4f(PB.u.S, s.x / l, y / l, s.z / l, 1); }
    h = Math.sqrt(s.x * s.x + s.z * s.z) || 1; gl.uniform3f(PB.u.W, s.x / h, -s.z / h, Math.max(0.16, s.y / h) * 6.25 / 537); gl.uniform4f(PB.u.C, c ? c[0] / 255 : 1, c ? c[1] / 255 : 1, c ? c[2] / 255 : 1, 0); gl.uniform4f(PB.u.E, e ? e[0] / 255 : 0, e ? e[1] / 255 : 0, e ? e[2] / 255 : 0, e ? 1 : 0);
  }
  function tables() {
    var P = L.planetKit.perm, a = new Uint8Array(65536 * 4), b = new Uint8Array(512), x, y, k = 0; function p(i) { return P[i & 255]; }
    for (y = 0; y < 256; y++) for (x = 0; x < 256; x++) { a[k++] = p(p(x) + y); a[k++] = p(p(x + 1) + y); a[k++] = p(p(x) + y + 1); a[k++] = p(p(x + 1) + y + 1); } for (x = 0; x < 256; x++) { b[x * 2] = p(x); b[x * 2 + 1] = p(x + 1); }
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); TA = G.texture(256, 256, false, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, a); near(TA); TB = G.texture(256, 1, false, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE_ALPHA, 256, 1, 0, gl.LUMINANCE_ALPHA, gl.UNSIGNED_BYTE, b); near(TB);
    F = gl.createFramebuffer(); VB = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, VB); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); G.prog = null;
  }
  /* jeden kawalek pracy; w jednej klatce najwyzej jedna kompilacja albo kilka kafli */
  function work(J) {
    var sky = J.p === 'S', n = sky ? M : N, w = n / T, all = w * w, i, x, y, k = L.engine.now === 'webgl' ? 1 : 2, c = L.engine.card; k *= c <= 3 ? 8 : c <= 7 ? 3 : 1;
    if (!TA) { tables(); return; } if (!sky && !J.ok && L.engine.bump) { if (ready(J)) return; J.ok = true; J.q = 0; }
    if (J.p === 'P') { if (relief(J, J.q++)) { G.plate = J.tl; done(J); } gl.bindFramebuffer(gl.FRAMEBUFFER, null); G.bound = null; gl.enable(gl.BLEND); return; }
    if (sky) { if (!PS) { PS = progSky(); return; } if (!J.out) { J.out = blank(M, false, false); J.k = 0; return; } }
    else { if (!PA[J.ty]) { PA[J.ty] = progA(J.ty); return; } if (!PB) { PB = progB(); return; } if (!J.out) { A1 = A1 || blank(N, false, false); near(A1); A2 = A2 || blank(N, false, false); near(A2); J.out = blank(N, true, 'm'); J.k = 0; return; } }
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST);
    for (i = 0; i < k; i++) {
      x = J.k % all % w * T; y = Math.floor(J.k % all / w) * T;
      if (sky) { var P = L.SKY[J.ty], u = PS.u; G.use(PS); gl.uniform4f(u.n, P.n[0], P.n[1], P.n[2], P.h); gl.uniform4f(u.o, P.o, P.w, P.m, 0); gl.uniform3f(u.a, P.a[0], P.a[1], P.a[2]); gl.uniform3f(u.b, P.b[0], P.b[1], P.b[2]); gl.uniform3f(u.c, P.c[0], P.c[1], P.c[2]); gl.uniform3f(u.g, P.g[0], P.g[1], P.g[2]); two(TA, TB); onto(J.out); tile(PS, x, y); J.k++; if (J.k >= all) { done(J); break; } }
      else if (J.k < all) { G.use(PA[J.ty]); two(TA, TB); craters(PA[J.ty], J.ty, x, y); gl.uniform1f(PA[J.ty].u.o, 0); onto(A1); tile(PA[J.ty], x, y); gl.uniform1f(PA[J.ty].u.o, 1); onto(A2); tile(PA[J.ty], x, y); J.k++; }
      else if (J.k >= all * 2) { if (relief(J, J.q++)) { done(J); break; } }
      else { light(J); two(A1, A2); onto(J.out); tile(PB, x, y); J.k++; if (J.k >= all * 2 && (!J.ok || J.q > 7)) { done(J); break; } }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.enable(gl.BLEND); G.bound = null;
  }
  function done(J) {
    gl.activeTexture(gl.TEXTURE0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); G.bound = null; if (J.p === 'g') { gl.bindTexture(gl.TEXTURE_2D, J.out.id); gl.generateMipmap(gl.TEXTURE_2D); G.sharp(4, J.out); } if (J.p !== 'P') { if (J.tx) G.free(J.tx); J.tx = J.out; J.out = null; } J.done = true; J.ms = L.now() - J.t0; Q.splice(Q.indexOf(J), 1);
    for (var i = 0; i < Q.length; i++) if (Q[i].p !== 'S') return; G.free(A1); G.free(A2); G.free(HT); A1 = A2 = HT = null; /* obrazy robocze po 16 MB nie sa juz potrzebne */
  }

  L.glGen = function (g) {
    var p; G = g; gl = g.gl; TA = TB = PB = PS = A1 = A2 = F = VB = HT = PN = null; PA = {}; PH = {}; Q = []; p = gl.getShaderPrecisionFormat && gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT); off = !p || p.precision < 23; if (!off && L.engine.bump) Q.push({ p: 'P', ty: 'poszycie', want: 0, t: 'poszycie', t0: L.now() });
    g.gen = {
      can: function (kind, ty) { return !off && (kind === 'S' ? !!L.SKY[ty] : !!SURF[ty]); },
      add: function (J) { J.t0 = L.now(); Q.push(J); },
      sun: function (J, s) { var o = J.sun; if (!L.engine.bump || Math.abs(o.x - s.x) + Math.abs(o.y - s.y) + Math.abs(o.z - s.z) < 0.01) return; J.sun = s; J.k = 0; if (Q.indexOf(J) < 0) { J.t0 = L.now(); Q.push(J); } }, /* do konca pracy zostaje poprzedni obraz */
      drop: function (J) { var i = Q.indexOf(J); if (i >= 0) Q.splice(i, 1); if (J.out) { G.free(J.out); J.out = null; } },
      step: function () { var J = Q[0], i; if (!J) return false; for (i = 1; i < Q.length; i++) if (Q[i].want > J.want) J = Q[i]; if (J.p === 'P' && !L.engine.bump) { Q.splice(Q.indexOf(J), 1); return true; } try { work(J); } catch (e) { if (L.engine.strict) throw e; off = true; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.enable(gl.BLEND); L.engine.why = 'tekstury liczy procesor: ' + (e && e.message || e); var q = Q; Q = []; q.forEach(function (J) { if (J.out) G.free(J.out); J.out = null; L.planetForget(J.t); }); } return true; }
    };
  };
})(window.L);

/* Petla gry, przelaczanie scen, pauza, tryb offline i samoczynne aktualizacje */
(function (L) {
  'use strict';
  var I = L.inp, U = L.ui, Sc = L.scenes, cur = null, name = '', pend = null, last = 0, fade = 0, hold = null;
  L.paused = { on: false, scene: '' };
  L.S = null;
  L.sceneName = function () { return name; };
  L.go = function (n, arg) { pend = { n: n, a: arg || {} }; };
  function swap() {
    var p = pend; pend = null;
    if (cur && cur.leave) cur.leave();
    I.flight = false; I.reset(); U.focus = null; U.press = null; U.hot = null;
    cur = Sc[p.n]; name = p.n; fade = 1; hold = L.engine.on && L.engine.umie[name] && name === 'space' ? { t: 0, e: 0 } : null;
    if (p.a.keep && cur.resume) cur.resume(); else if (!p.a.keep || cur.enter && !cur.resume && p.n !== 'map') cur.enter(p.a);
  }
  L.playing = function () { return !L.paused.on && !!(Sc[name] && Sc[name].resume) && name !== 'title'; }; /* lot albo mapa, czyli cos, co warto zatrzymac */
  L.pause = function (keep) { if (L.paused.on) return; L.paused.on = true; if (!keep) L.paused.scene = name; I.reset(); L.sim.save(); U.focus = null; };
  L.unpause = function (silent) { L.paused.on = false; I.reset(); if (!silent && cur.resume) cur.resume(); };

  L.frame = function (now) {
    var raw = now - last, dt; last = now;
    if (!(raw > 0)) raw = 16;
    dt = Math.min(raw, 50) / 1000;
    if (name !== 'title' && !L.paused.on && !hold) L.tuneQuality(raw);
    if (pend) swap();
    if (L.paused.on) I.flight = false;
    I.update(); if (hold && !L.paused.on && loading(dt)) { /* pauza (np. telefon schowany do kieszeni) tylko odklada wczytywanie */ L.audio.tick(); watchUpdate(dt); return; }
    if (L.bot && !L.paused.on) L.bot(dt);
    if (!I.flight) U.nav();
    L.audio.tick();
    if (!L.paused.on) { cur.update(dt); L.hud.update(dt); }
    L.engine.pick(name); if (L.engine.now === 'webgl') { try { show(dt); } catch (e) { L.engine.fail(e); } } else show(dt); /* blad WebGL: od nastepnej klatki rysuje Canvas */
    U.end();
    watchUpdate(dt);
  };
  /* Ekran wczytywania przed walka, tylko dla WebGL: programy, tekstury, modele i miasta powstaja tutaj, a nie w trakcie gry. Gdy wszystko jest gotowe (zwykle przygotowala to mapa), nie widac go wcale.
     Na koniec scena rysuje sie kilka razy pod przykryciem, bo pierwsze uzycie tez kosztuje */
  function loading(dt) {
    var E = L.engine, q, V = L.view, u = V.u, c, w; E.pick(name); if (E.now !== 'webgl') { hold = null; return false; }
    try {
      q = E.prepare(); hold.t += dt; if (q >= 1) hold.e++; if (q >= 1 && (!hold.s || hold.e > 3) || hold.t > 40) { hold = null; fade = 1; I.reset(); return false; } hold.s = true; hold.p = Math.max(hold.p || 0, q);
      L.begin(); U.begin(); if (hold.e) { cur.draw(); U.begin(); L.begin(); } c = L.ctx; w = Math.min(240 * u, V.W * 0.6); c.fillStyle = '#04070d'; c.fillRect(0, 0, V.W, V.H);
      L.text(L.t('prep'), V.W / 2, V.H / 2 - 16 * u, 14, L.col.ink, 'center', 700); c.fillStyle = 'rgba(120,190,230,0.22)'; c.fillRect(V.W / 2 - w / 2, V.H / 2 + 4 * u, w, 3 * u); c.fillStyle = '#7fe9ff'; c.fillRect(V.W / 2 - w / 2, V.H / 2 + 4 * u, w * hold.p, 3 * u); E.end();
    } catch (e) { E.fail(e); hold = null; return false; }
    U.end(); return !!hold;
  }
  L.loading = function () { return !!hold; };
  function show(dt) {
    var k; L.begin(); U.begin();
    if (L.paused.on) { /* scena pod spodem jest tylko tlem */
      k = { c: U.clicked, b: I.back }; U.clicked = null; I.pause = I.map = I.act = I.back = I.ok = false;
      cur.draw(); U.begin(); U.clicked = k.c; I.back = k.b; L.begin(); L.drawPause();
    } else { cur.draw(); I.grab.draw(); }
    if (fade > 0) { fade -= dt * 4.5; L.ctx.globalAlpha = L.clamp(fade, 0, 1); L.ctx.fillStyle = '#04070d'; L.ctx.fillRect(0, 0, L.view.W, L.view.H); L.ctx.globalAlpha = 1; }
    L.engine.end();
  }

  /* ---------- offline + aktualizacje ---------- */
  /* p: ile pobrano (0..1); st: load = pobieranie, install = instalacja, fail = przerwane; pending = nowa wersja czeka na restart.
     ph i sp to samo dla oka: load -> install -> ready; kazdy etap widac przynajmniej przez chwile, a pasek nigdy nie wyprzedza prawdy */
  var O = L.offline = { on: false, ready: false, pending: false, p: 0, st: '', ph: '', sp: 0, t: 0, later: false };
  function watchUpdate(dt) {
    var go = O.pending || O.st === 'load' || O.st === 'install'; O.t += dt;
    if (O.ph === 'done' && O.t < 9) return;
    if (O.st === 'fail' && !O.pending) { if (O.ph !== 'fail') { O.ph = 'fail'; O.t = 0; } else if (O.t > 6) O.ph = O.st = ''; return; }
    if (go && (!O.ph || O.ph === 'fail' || O.ph === 'done')) { O.ph = 'load'; O.sp = O.t = 0; } else if (!go && O.ph) O.ph = '';
    if (O.ph === 'load') { O.sp = Math.min(O.st === 'load' && !O.pending ? O.p : 1, O.sp + dt * 0.8); if (O.sp >= 1) { O.ph = 'install'; O.t = 0; } }
    else if (O.ph === 'install' && O.pending && O.t > 1) { O.ph = 'ready'; O.later = false; }
  }
  /* restart do nowej wersji: dopiero gdy gracz nacisnie przycisk. Z mapy i pauzy gra wraca potem prosto na mape */
  L.applyUpdate = function (when) {
    if (!O.pending || O.done) return false;
    O.done = true;
    if (when !== 'title') { L.sim.save(); L.store.set('resume', 1); }
    window.location.reload();
    return true;
  };
  function initOffline() {
    var ac = window.applicationCache, chk = null, https = location.protocol === 'https:' || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
    if (L.VERSION === 'dev') return; /* wersja robocza nie zapisuje sie na stale */
    if (navigator.serviceWorker && https) {
      O.on = true;
      var had = !!navigator.serviceWorker.controller, follow = function (r) { /* sledzi instalowana wersje */
        var w = r.installing; if (!w || w === O.w) return; O.w = w; O.p = 0; if (had) O.st = 'load';
        w.addEventListener('statechange', function () { if (w.state === 'installed') { O.p = 1; if (had) O.st = 'install'; } else if (w.state === 'activated') O.st = ''; else if (w.state === 'redundant' && !O.pending) { if (had) O.st = 'fail'; else { O.p = 0; dead = true; } /* pierwszy zapis przerwany: sprobuje od nowa */ } });
      };
      navigator.serviceWorker.addEventListener('message', function (e) { if (e.data && e.data.kordon === 'load') O.p = Math.max(O.p, e.data.p); });
      navigator.serviceWorker.addEventListener('controllerchange', function () { if (had) O.pending = true; had = true; });
      var dead = false, reg = function () {
        dead = false;
        navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (r) { follow(r); r.addEventListener('updatefound', function () { follow(r); }); chk = function () { if (dead) reg(); else r.update()['catch'](function () {}); }; }, function () { if (!O.ready) { dead = true; chk = reg; } });
      };
      reg();
      navigator.serviceWorker.ready.then(function () { O.ready = true; });
    } else if (ac) { /* iOS 7-10 */
      O.on = true;
      var ok = function () { O.ready = true; if (O.st !== 'fail') O.st = ''; }, was = ac.status !== 0; /* 0: pierwszy raz, jeszcze bez zapisanej kopii */
      ac.addEventListener('downloading', function () { O.p = 0; if (was) O.st = 'load'; }, false);
      ac.addEventListener('progress', function (e) { O.p = e.total ? e.loaded / e.total : Math.min(0.9, O.p + 0.1); }, false);
      ac.addEventListener('cached', ok, false); ac.addEventListener('noupdate', ok, false);
      ac.addEventListener('updateready', function () { O.ready = true; try { ac.swapCache(); } catch (e) { /* juz podmieniona */ } O.p = 1; O.st = ''; O.pending = true; }, false);
      ac.addEventListener('error', function () { if (ac.status === 1) O.ready = true; if (O.st === 'load') O.st = 'fail'; }, false); /* bez sieci to normalne: gra dalej dziala z zapisanej kopii */
      if (ac.status === 1) ok();
      if (ac.status === 4) { O.ready = true; O.pending = true; }
      chk = function () { if (ac.status === 1) { try { ac.update(); } catch (e) { /* brak sieci */ } } };
    }
    L.checkUpdate = function () { if (chk && navigator.onLine !== false) chk(); };
    setInterval(L.checkUpdate, 20 * 60 * 1000);
    window.addEventListener('online', L.checkUpdate, false);
  }
  function hidden() {
    L.sim.save(); L.saveOpt(); I.reset(); L.audio.pause(true);
    if (Sc[name] && Sc[name].resume && name !== 'title') L.pause();
  }
  var lock = null;
  function wake() { /* nie gas ekranu w trakcie gry */
    if (navigator.wakeLock && navigator.wakeLock.request) { try { navigator.wakeLock.request('screen').then(function (w) { lock = w; }, function () { lock = null; }); } catch (e) { lock = null; } }
  }
  L.boot = function () {
    L.loadArt();
    var cv = document.getElementById('game'), rs, to;
    L.loadOpt(); L.initGfx(cv); L.qLevel = L.guessQuality(); L.onresize = function () { Sc.surface.onresize(); }; L.setQuality(L.qLevel);
    I.init(cv); initOffline();
    rs = function () { L.resize(); clearTimeout(to); to = setTimeout(L.resize, 350); };
    window.addEventListener('resize', rs, false); window.addEventListener('orientationchange', rs, false);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) hidden(); else { L.audio.pause(false); wake(); if (L.checkUpdate) L.checkUpdate(); }
    }, false);
    window.addEventListener('pagehide', function () { L.sim.save(); L.saveOpt(); }, false);
    wake(); L.tv.sync();
    var ver = L.store.get('ver'); if (L.VERSION !== 'dev') { if (ver && ver !== L.VERSION) { O.ph = 'done'; O.t = 0; } L.store.set('ver', L.VERSION); } /* po restarcie: potwierdzenie */
    var res = L.store.get('resume'); L.store.del('resume');
    if (res && L.sim.load()) L.go(L.S.phase === 'won' ? 'over' : 'map', { saved: true }); else L.go('title', {});
    last = L.now();
    var raf = window.requestAnimationFrame || window.webkitRequestAnimationFrame || function (f) { return setTimeout(f, 16); };
    function loop() { raf(loop); if (!document.hidden) L.frame(L.now()); }
    if (!L.noLoop) loop();
  };
})(window.L);

L.boot();
