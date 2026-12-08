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
    var n = Math.max(32, Math.min(90, Math.round(W / 16)));
    while (flakes.length < n) flakes.push(make(true));
    flakes.length = n;
  }
  function make(anywhere) {
    var s = [3, 3, 4, 6][Math.floor(Math.random() * 4)];
    return { x: Math.random() * W, y: anywhere ? Math.random() * H : -6, s: s,
             v: 18 + s * 9 + Math.random() * 14, p: Math.random() * 6.28, w: 8 + Math.random() * 14 };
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
      cx.fillStyle = 'rgba(70,105,160,.35)'; cx.fillRect(x - 1, y - 1, f.s + 2, f.s + 2);   // faint edge so flakes show on light pages
      cx.fillStyle = '#fff'; cx.fillRect(x, y, f.s, f.s);
    }
  }
  function start() {
    if (running) return; running = true;
    if (!cv) {
      cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true');
      cv.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:45';
      document.body.appendChild(cv); cx = cv.getContext('2d'); size(); addEventListener('resize', size);
    }
    cv.style.display = ''; last = performance.now(); raf = requestAnimationFrame(frame);
  }
  function stop() { running = false; cancelAnimationFrame(raf); if (cv) { cv.style.display = 'none'; } }
  document.addEventListener('visibilitychange', function () { if (document.hidden) { running && cancelAnimationFrame(raf); } else if (running) { cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(frame); } });

  function ready() {
    var snow = !reduce && store.get() !== 'off';
    var f = document.querySelector('.site-footer');
    if (f && !reduce) {
      var b = document.createElement('button'); b.type = 'button';
      b.style.cssText = 'display:block;margin:.6rem auto 0;background:none;border:0;padding:0;color:inherit;font:inherit;font-size:.8rem;opacity:.7;text-decoration:underline;cursor:pointer';
      var label = function () { b.textContent = running ? 'Turn snow off' : 'Turn snow on'; };
      b.onclick = function () { if (running) { stop(); store.set('off'); } else { start(); store.set('on'); } label(); };
      f.appendChild(b); if (snow) start(); label();
    } else if (snow) start();
  }
  if (document.body) ready(); else document.addEventListener('DOMContentLoaded', ready);
})();
