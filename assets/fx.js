/* Spartans Gold – közös viselkedés */
(function () {
  var $ = function (s) { return document.querySelector(s); };
  // telefon / érintőképernyő: a nehéz effekteket (szikrák, parallax) kihagyjuk, hogy ne laggoljon
  var LITE = matchMedia('(max-width:900px), (hover:none) and (pointer:coarse)').matches;
  if (LITE) document.documentElement.classList.add('lite');

  // felhasználói menü
  var uic = $('#uic'), um = $('#umenu');
  if (uic && um) {
    uic.addEventListener('click', function (ev) {
      ev.stopPropagation();
      var open = um.hidden;
      um.hidden = !open;
      uic.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.addEventListener('click', function (ev) {
      if (!um.hidden && !um.contains(ev.target)) { um.hidden = true; uic.setAttribute('aria-expanded', 'false'); }
    });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') um.hidden = true; });
  }

  // mobil menü
  var bg = $('#burger'), nav = $('#nav');
  if (bg && nav) bg.addEventListener('click', function () {
    var o = nav.classList.toggle('open');
    bg.setAttribute('aria-expanded', o ? 'true' : 'false');
  });

  // megjelenési animáció görgetéskor
  var rv = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && rv.length) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { threshold: .12 });
    rv.forEach(function (el) { io.observe(el); });
  } else rv.forEach(function (el) { el.classList.add('in'); });

  // számlálók
  document.querySelectorAll('[data-count]').forEach(function (el) {
    var to = parseFloat(el.dataset.count), suf = el.dataset.suf || '', dec = +(el.dataset.dec || 0);
    if (isNaN(to)) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = to.toFixed(dec) + suf; return; }
    var t0 = performance.now(), d = 1400;
    (function f(t) {
      var k = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - k, 3);
      el.textContent = (to * e).toFixed(dec) + suf;
      if (k < 1) requestAnimationFrame(f);
    })(t0);
  });
})();

/* ===== Tartalomvédelem: nem kijelölhető / másolható szöveg (egér, érintés, billentyűzet) ===== */
(function () {
  var isField = function (t) { return !!(t && t.closest && t.closest('input,textarea,select,[contenteditable="true"]')); };
  var stop = function (e) { if (!isField(e.target)) { e.preventDefault(); return false; } };
  ['copy', 'cut', 'contextmenu', 'selectstart', 'dragstart'].forEach(function (n) { document.addEventListener(n, stop, true); });
  // hosszú nyomás / kijelölés telefonon: ha mégis lenne kijelölés, azonnal megszűnik
  document.addEventListener('selectionchange', function () {
    var a = document.activeElement;
    if (a && /^(INPUT|TEXTAREA)$/.test(a.tagName)) return;
    var s = window.getSelection && window.getSelection();
    if (s && s.rangeCount && !s.isCollapsed) s.removeAllRanges();
  });
  document.addEventListener('keydown', function (e) {
    var k = (e.key || '').toLowerCase(), c = e.ctrlKey || e.metaKey;
    var blockCombo = c && ['c', 'x', 'a', 'u', 's', 'p'].indexOf(k) > -1 && !isField(e.target);
    var devtools = e.key === 'F12' || (c && e.shiftKey && ['i', 'j', 'c'].indexOf(k) > -1) || (e.metaKey && e.altKey && ['i', 'j', 'u'].indexOf(k) > -1);
    if (blockCombo || devtools) { e.preventDefault(); e.stopPropagation(); return false; }
  }, true);
})();

/* ===== Animált háttér: finom, könnyű pontháló – csak asztali gépen ===== */
(function () {
  // telefon / érintőkijelző / csökkentett mozgás: nincs canvas (a CSS háttér elég, és nem eszi az akkut)
  if (matchMedia('(max-width:900px), (hover:none) and (pointer:coarse), (prefers-reduced-motion: reduce)').matches) return;
  var c = document.createElement('canvas'), x = c.getContext('2d');
  if (!x) return;
  c.id = 'vganim'; c.setAttribute('aria-hidden', 'true');
  c.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;z-index:-1;pointer-events:none;opacity:.85';
  document.body.prepend(c);
  var w, h, pts = [], raf = 0, last = 0, R2 = 110 * 110;
  function size() {
    w = innerWidth; h = innerHeight; c.width = w; c.height = h;   // 1x felbontás: éles marad, de 4x kevesebb pixel
    var n = Math.min(34, Math.round(w * h / 38000));
    pts = [];
    for (var i = 0; i < n; i++) pts.push({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - .5) * .3, vy: (Math.random() - .5) * .3 });
  }
  function draw() {
    x.clearRect(0, 0, w, h);
    x.fillStyle = 'rgba(255,212,170,.55)';
    x.strokeStyle = 'rgba(255,178,100,.13)';
    x.beginPath();
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i];
      p.x = (p.x + p.vx + w) % w; p.y = (p.y + p.vy + h) % h;
      x.moveTo(p.x + 1.5, p.y); x.arc(p.x, p.y, 1.5, 0, 6.3);
    }
    x.fill();
    x.beginPath();
    for (var a = 0; a < pts.length; a++) for (var b = a + 1; b < pts.length; b++) {
      var dx = pts[a].x - pts[b].x, dy = pts[a].y - pts[b].y;
      if (dx * dx + dy * dy < R2) { x.moveTo(pts[a].x, pts[a].y); x.lineTo(pts[b].x, pts[b].y); }
    }
    x.stroke();
  }
  function loop(t) {
    raf = 0; if (document.hidden) return;
    if (t - last >= 40) { last = t; draw(); }   // legfeljebb ~25 kép/mp
    raf = requestAnimationFrame(loop);
  }
  var rt; addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(size, 200); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && !raf) raf = requestAnimationFrame(loop); });
  size(); raf = requestAnimationFrame(loop);
})();
