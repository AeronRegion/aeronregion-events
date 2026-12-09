/* Winter theme (shared by aeronregion.net, ARdex and AR Events: keep the three copies identical).
   Runs 01 DEC to 06 JAN by itself. Add ?winter=1 to any URL to preview it, ?winter=0 to hide it.
   Santa-hat logo + pixel snow. Snow is off for visitors who prefer reduced motion, and the footer button turns it off. */
(function () {
  var d = new Date(), m = d.getMonth(), q = location.search;
  var on = m === 11 || (m === 0 && d.getDate() <= 6);
  if (/[?&]winter=1(&|$)/.test(q)) on = true;
  if (/[?&]winter=0(&|$)/.test(q)) on = false;
  if (!on) return;

  // 1. Santa hat on the Wooper logo and favicons
  function hat(u) { return u && /\.png$/.test(u) && !/-santa\.png$/.test(u) ? u.replace(/\.png$/, '-santa.png') : u; }
  document.querySelectorAll('link[rel="icon"],link[rel="apple-touch-icon"]').forEach(function (l) { l.href = hat(l.getAttribute('href')); });
  document.querySelectorAll('img[src$="icon-96.png"]').forEach(function (i) { i.src = hat(i.getAttribute('src')); });

  // 2. Pixel snow
  var store = { get: function () { try { return localStorage.getItem('snow'); } catch (e) { return null; } },
                set: function (v) { try { localStorage.setItem('snow', v); } catch (e) {} } };
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var cv, cx, flakes = [], raf = 0, last = 0, W = 0, H = 0, running = false;

  function size() {
    W = cv.width = innerWidth; H = cv.height = innerHeight;
    var n = Math.max(14, Math.min(40, Math.round(W / 36)));
    while (flakes.length < n) flakes.push(make(true));
    flakes.length = n;
  }
  function make(anywhere) {
    var s = [2, 2, 3, 4][Math.floor(Math.random() * 4)];
    return { x: Math.random() * W, y: anywhere ? Math.random() * H : -6, s: s,
             v: 18 + s * 9 + Math.random() * 14, p: Math.random() * 6.28, w: 8 + Math.random() * 14 };
  }
  function dot(c, x, y, sz) {
    c.globalAlpha = .55; c.fillStyle = 'rgba(70,105,160,.3)'; c.fillRect(x - 1, y - 1, sz + 2, sz + 2);   // faint edge so flakes show on light pages
    c.fillStyle = '#fff'; c.fillRect(x, y, sz, sz); c.globalAlpha = 1;
  }
  // A photo hero is opaque, so the same flakes are also drawn on a canvas inside it (snow falls over the picture).
  var hv, hx, hero;
  function overHero(flakes) {
    if (!hero) { hero = document.querySelector('.hero'); if (!hero) return; }
    if (!hv) {
      hv = document.createElement('canvas'); hv.setAttribute('aria-hidden', 'true');
      hv.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:1';
      hero.appendChild(hv); hx = hv.getContext('2d');
    }
    var r = hero.getBoundingClientRect();
    if (r.bottom < 0 || r.top > H) return;
    if (hv.width !== Math.round(r.width) || hv.height !== Math.round(r.height)) { hv.width = Math.round(r.width); hv.height = Math.round(r.height); }
    hx.clearRect(0, 0, hv.width, hv.height);
    for (var i = 0; i < flakes.length; i++) { var f = flakes[i]; dot(hx, Math.round(f.x + Math.sin(f.p) * f.w - r.left), Math.round(f.y - r.top), f.s); }
  }
  function frame(t) {
    raf = requestAnimationFrame(frame);
    if (t - last < 33) return;              // about 30 frames a second is plenty for pixel snow
    var dt = Math.min(0.1, (t - last) / 1000); last = t;
    cx.clearRect(0, 0, W, H);
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      f.y += f.v * dt; f.p += dt;
      var x = Math.round(f.x + Math.sin(f.p) * f.w), y = Math.round(f.y);
      if (f.y > H + 6) { flakes[i] = make(false); continue; }
      dot(cx, x, y, f.s);
    }
    overHero(flakes);
  }
  // Boxes turn slightly see-through while snow falls, so the flakes show behind them.
  // Colors come from each site's own variables (so light/dark and all three sites work); the solid originals stay in --s-<name> for dropdowns.
  var GLASS = [['--card', .8], ['--row', .8], ['--chip', .8], ['--petal-deep', .8], ['--brick', .9]], mo;
  function glass(on) {
    var root = document.documentElement, probe;
    GLASS.forEach(function (g) { root.style.removeProperty(g[0]); root.style.removeProperty('--s' + g[0].slice(1)); });
    root.classList.toggle('winter', on);
    if (!on) return;
    probe = document.createElement('i'); probe.style.cssText = 'position:absolute;visibility:hidden';
    document.body.appendChild(probe);
    GLASS.forEach(function (g) {
      if (!getComputedStyle(root).getPropertyValue(g[0]).trim()) return;
      probe.style.backgroundColor = 'var(' + g[0] + ')';
      var c = getComputedStyle(probe).backgroundColor, m = c.match(/[\d.]+/g);
      if (/^rgb/.test(c) && m && m.length >= 3 && (m.length < 4 || +m[3] === 1)) {
        root.style.setProperty('--s' + g[0].slice(1), c);
        root.style.setProperty(g[0], 'rgb(' + m[0] + ' ' + m[1] + ' ' + m[2] + ' / ' + g[1] + ')');
      }
    });
    probe.remove();
  }
  var st = document.createElement('style');
  st.textContent = 'html.winter .ac, html.winter .teragrid, html.winter .menu, html.winter select option { background-color: var(--s-card, Canvas); }';
  document.head.appendChild(st);
  mo = new MutationObserver(function () { if (running) glass(true); });
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  function start() {
    if (running) return; running = true; glass(true);
    if (!cv) {
      cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true');
      cv.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:-1';
      document.documentElement.appendChild(cv); cx = cv.getContext('2d'); size(); addEventListener('resize', size);
    }
    cv.style.display = ''; last = performance.now(); raf = requestAnimationFrame(frame);
  }
  function stop() { running = false; glass(false); cancelAnimationFrame(raf); if (cv) { cv.style.display = 'none'; } if (hv) hx.clearRect(0, 0, hv.width, hv.height); }
  document.addEventListener('visibilitychange', function () { if (document.hidden) { running && cancelAnimationFrame(raf); } else if (running) { cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(frame); } });

  function ready() {
    var snow = !reduce && store.get() !== 'off';
    var f = document.querySelector('.site-footer');
    if (f && !reduce) {
      var b = document.createElement('button'); b.type = 'button';
      b.style.cssText = 'display:block;margin:.6rem auto 0;background:none;border:0;padding:14px 12px;min-height:44px;color:inherit;font:inherit;font-size:.8rem;opacity:.7;text-decoration:underline;cursor:pointer';
      var label = function () { b.textContent = running ? 'Turn snow off' : 'Turn snow on'; };
      b.onclick = function () { if (running) { stop(); store.set('off'); } else { start(); store.set('on'); } label(); };
      f.appendChild(b); if (snow) start(); label();
    } else if (snow) start();
  }
  if (document.body) ready(); else document.addEventListener('DOMContentLoaded', ready);
})();
