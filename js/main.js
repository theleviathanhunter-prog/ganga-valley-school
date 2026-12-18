/* Ganga Valley School — scroll film (redesign)
   Works by double-clicking index.html: frames load as plain <img> files, no server needed.
   Keys:  P = play by itself   R = back to the start   F = full screen */
(function () {
  'use strict';

  var info = window.SITE_FRAMES;
  var body = document.body;
  var pctEl = document.getElementById('loader-pct');
  var barEl = document.getElementById('loader-bar');

  if (!info || !info.count) {
    pctEl.textContent = 'FRAMES MISSING — see README.txt';
    return;
  }

  // How much of the scroll plays the film; the rest holds the last frame for the title.
  var FILM_PART = 0.86;
  var REVEAL_AT = 0.9;

  // Chapters: where each of the 4 clips starts, as a share of the film (0 to 1).
  var CHAPTERS = [
    { at: 0.000, stop: 'Clouds',      caption: 'Above the clouds' },
    { at: 0.246, stop: 'Foundations', caption: 'The frame goes up' },
    { at: 0.492, stop: 'The building',caption: 'The school takes shape' },
    { at: 0.738, stop: 'The gates',   caption: 'Through the gates' }
  ];

  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  window.scrollTo(0, 0);

  /* ---------- title letters ---------- */
  (function splitTitle() {
    var el = document.getElementById('title');
    var words = el.textContent.trim().split(/\s+/);
    el.textContent = '';
    var n = 0;
    words.forEach(function (w, wi) {
      var ws = document.createElement('span');
      ws.className = 'word';
      for (var i = 0; i < w.length; i++) {
        var c = document.createElement('span');
        c.className = 'ch';
        c.setAttribute('aria-hidden', 'true');
        c.textContent = w[i];
        c.style.transitionDelay = (0.3 + n * 0.06) + 's';
        ws.appendChild(c);
        n++;
      }
      el.appendChild(ws);
      if (wi < words.length - 1) {
        var sp = document.createElement('span');
        sp.className = 'sp';
        el.appendChild(sp);
        el.appendChild(document.createTextNode(' ')); // lets it wrap on phones
      }
    });
  })();

  /* ---------- chapters: rail stops and captions ---------- */
  var stopsEl = document.getElementById('stops');
  var fillEl = document.getElementById('rail-fill');
  var capEl = document.getElementById('caption');
  var nowEl = document.getElementById('count-now');
  document.getElementById('count-all').textContent = CHAPTERS.length;
  var stopItems = CHAPTERS.map(function (c, i) {
    var li = document.createElement('li');
    li.style.left = (c.at * 100) + '%';
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = c.stop;
    b.setAttribute('aria-label', 'Go to ' + c.stop);
    b.addEventListener('click', function () { glideTo(c.at * FILM_PART + 0.002); });
    li.appendChild(b);
    stopsEl.appendChild(li);
    return li;
  });
  var chapter = -1, capTimer = 0;
  function setChapter(filmP) {
    var n = 0;
    for (var i = 0; i < CHAPTERS.length; i++) if (filmP >= CHAPTERS[i].at - 0.001) n = i;
    fillEl.style.transform = 'scaleX(' + filmP.toFixed(4) + ')';
    if (n === chapter) return;
    chapter = n;
    nowEl.textContent = n + 1;
    stopItems.forEach(function (li, i) {
      li.classList.toggle('on', i === n);
      li.classList.toggle('past', i < n);
    });
    capEl.classList.remove('show');
    clearTimeout(capTimer);
    capTimer = setTimeout(function () {
      capEl.textContent = CHAPTERS[n].caption;
      capEl.classList.add('show');
    }, 420);
  }

  /* ---------- load frames ---------- */
  var frames = new Array(info.count);
  var bmp = new Array(info.count); // decoded once, so scrolling never waits on decoding
  var loaded = 0;
  function pad(i) { var s = String(i); while (s.length < info.pad) s = '0' + s; return s; }
  function src(i) { return 'frames/' + info.prefix + pad(i + 1) + '.' + info.ext; }

  function onOne() {
    loaded++;
    var p = Math.round(loaded / info.count * 100);
    pctEl.textContent = p;
    barEl.style.width = p + '%';
    if (loaded === info.count) start();
  }
  for (var i = 0; i < info.count; i++) {
    var img = new Image();
    img.decoding = 'async';
    img.onload = onOne;
    img.onerror = onOne;
    img.src = src(i);
    frames[i] = img;
  }

  /* ---------- canvas ---------- */
  var film = document.getElementById('film');
  var ctx = film.getContext('2d', { alpha: false });
  var vw = 0, vh = 0, dpr = 1;

  function resize() {
    var fw = info.width || 1600;
    vw = window.innerWidth;
    dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, fw / Math.max(vw, 1))); // never draw more pixels than the frames have
    vw = window.innerWidth; vh = window.innerHeight;
    film.width = Math.round(vw * dpr);
    film.height = Math.round(vh * dpr);
    lastDrawn = -1;
    sizeGrain();
  }

  // keep only the frames near the playhead decoded: big frames would use gigabytes otherwise
  var NEAR = 10, FAR = 16, busy = {};
  function warm(c) {
    if (!window.createImageBitmap) return;
    c = Math.round(c);
    for (var j = 0; j < info.count; j++) {
      var d = Math.abs(j - c);
      if (d > FAR && bmp[j]) { if (bmp[j].close) bmp[j].close(); bmp[j] = null; }
      else if (d <= NEAR && !bmp[j] && !busy[j] && frames[j] && frames[j].complete && frames[j].naturalWidth) {
        busy[j] = 1;
        createImageBitmap(frames[j]).then((function (k) { return function (b) {
          busy[k] = 0;
          if (Math.abs(k - Math.round(current)) > FAR) { if (b.close) b.close(); } else bmp[k] = b;
        }; })(j), (function (k) { return function () { busy[k] = 0; }; })(j));
      }
    }
  }
  var lastWarm = -99;
  function pick(i) {
    if (Math.abs(i - lastWarm) > 3) { lastWarm = i; warm(i); }
    return bmp[i] || frames[i];
  }
  function ok(img) { return img && (img.width > 0) && (img.complete !== false); }
  function iw(img) { return img.naturalWidth || img.width; }
  function ih(img) { return img.naturalHeight || img.height; }

  // draw like CSS "object-fit: cover"
  function cover(img, alpha) {
    var cw = film.width, ch = film.height;
    var s = Math.max(cw / iw(img), ch / ih(img));
    var w = iw(img) * s, h = ih(img) * s;
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, (cw - w) / 2, (ch - h) / 2, w, h);
  }

  var lastDrawn = -1;
  function draw(pos) {
    var a = Math.floor(pos), b = Math.min(a + 1, info.count - 1), t = pos - a;
    var key = Math.round(pos * 50);
    if (key === lastDrawn) return;
    lastDrawn = key;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    var fa = pick(a), fb = pick(b);
    if (ok(fa)) cover(fa, 1);
    // blend into the next frame so slow scrolling stays silky
    if (t > 0.02 && b !== a && ok(fb)) cover(fb, t);
    ctx.globalAlpha = 1;
  }

  /* ---------- scroll to frame, with easing ---------- */
  var target = 0, current = 0, lastT = 0;
  var revealed = false;

  function progress() {
    var max = document.documentElement.scrollHeight - window.innerHeight;
    return max > 0 ? Math.min(Math.max(window.scrollY / max, 0), 1) : 0;
  }

  function onScroll() {
    var p = progress();
    var filmP = Math.min(p / FILM_PART, 1);
    target = filmP * (info.count - 1);
    setChapter(filmP);
    body.classList.toggle('scrolled', p > 0.004);
    var r = p >= REVEAL_AT;
    if (r !== revealed) { revealed = r; body.classList.toggle('reveal', r); }
  }

  function tick(now) {
    var dt = lastT ? Math.min((now - lastT) / 1000, 0.1) : 0.016;
    lastT = now;
    var k = 1 - Math.exp(-dt * 13);
    current += (target - current) * k;
    if (Math.abs(target - current) < 0.002) current = target;
    draw(current);
    grainTick(now);
    auto(now);
    requestAnimationFrame(tick);
  }

  /* ---------- film grain ---------- */
  var grain = document.getElementById('grain');
  var gctx = grain.getContext('2d');
  var tiles = [], tileIdx = 0, lastGrain = 0;
  function makeTiles() {
    for (var t = 0; t < 6; t++) {
      var c = document.createElement('canvas');
      c.width = c.height = 192;
      var x = c.getContext('2d');
      var d = x.createImageData(192, 192);
      for (var j = 0; j < d.data.length; j += 4) {
        var v = (Math.random() * 255) | 0;
        d.data[j] = d.data[j + 1] = d.data[j + 2] = v;
        d.data[j + 3] = 255;
      }
      x.putImageData(d, 0, 0);
      tiles.push(c);
    }
  }
  function sizeGrain() {
    grain.width = Math.ceil(vw / 1.5);
    grain.height = Math.ceil(vh / 1.5);
    lastGrain = 0;
  }
  function grainTick(now) {
    if (lastGrain) return; // grain is drawn once; redrawing it every frame made scrolling stutter
    lastGrain = now;
    tileIdx = (tileIdx + 1) % tiles.length;
    var pat = gctx.createPattern(tiles[tileIdx], 'repeat');
    gctx.save();
    gctx.translate((Math.random() * 192) | 0, (Math.random() * 192) | 0);
    gctx.fillStyle = pat;
    gctx.fillRect(-192, -192, grain.width + 192, grain.height + 192);
    gctx.restore();
  }

  /* ---------- presenter keys ---------- */
  var playing = false, playFrom = 0, playStart = 0, PLAY_SECONDS = 34, playSeconds = PLAY_SECONDS;
  function maxScroll() { return document.documentElement.scrollHeight - window.innerHeight; }
  function auto(now) {
    if (!playing) return;
    if (!playStart) playStart = now;
    var t = Math.min((now - playStart) / 1000 / playSeconds, 1);
    var e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    var to = maxScroll() * PLAY_TO;
    window.scrollTo(0, playFrom + (to - playFrom) * e);
    if (t >= 1) playing = false;
  }
  function stopAuto() { playing = false; }
  // smooth jump to a scroll share (used by the chapter stops)
  var PLAY_TO = 1;
  function glideTo(share) {
    playFrom = window.scrollY; playStart = 0; playing = true;
    PLAY_TO = share; playSeconds = Math.max(1.2, Math.abs(share - progress()) * 9);
  }
  window.addEventListener('wheel', stopAuto, { passive: true });
  window.addEventListener('touchstart', stopAuto, { passive: true });
  window.addEventListener('keydown', function (e) {
    var k = e.key.toLowerCase();
    if (k === 'p') {
      if (playing) { playing = false; return; }
      if (progress() > 0.99) window.scrollTo(0, 0);
      playFrom = window.scrollY; playStart = 0; playing = true;
      PLAY_TO = 1; playSeconds = PLAY_SECONDS * (1 - progress());
      if (playSeconds < 4) playSeconds = PLAY_SECONDS;
    } else if (k === 'r') {
      playing = false; window.scrollTo(0, 0);
    } else if (k === 'f') {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
      else document.exitFullscreen && document.exitFullscreen();
    } else if (['arrowdown', 'arrowup', 'pagedown', 'pageup', ' ', 'home', 'end'].indexOf(k) > -1) {
      playing = false;
    }
  });

  // reduced motion: no grain flicker
  var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- go ---------- */
  function start() {
    resize();
    current = target = 0;
    onScroll();
    draw(0);
    body.classList.remove('is-loading');
    // let the first frame paint before the loader fades
    requestAnimationFrame(function () { body.classList.add('loaded'); });
  }

  makeTiles();
  window.addEventListener('resize', resize);
  window.addEventListener('scroll', onScroll, { passive: true });
  resize();
  requestAnimationFrame(tick);

  // test hook (harmless): lets an automated check read the state
  window.__site = function () { return { loaded: loaded, count: info.count, frame: current, target: target, revealed: revealed }; };
})();
