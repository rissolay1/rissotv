/* YarcoTV - arranque con actualizacion automatica desde GitHub. ES5. */
(function () {
  'use strict';
  var BASE = 'https://raw.githubusercontent.com/rissolay1/rissotv/main/yarco/app/';
  var BUNDLED = '1.0.3';
  var FILES = ['body.html', 'app.css', 'qr.js', 'app.js'];
  var started = false;

  function status(t) { var e = document.getElementById('rtBootMsg'); if (e) { e.textContent = t; } }
  function cmp(a, b) {
    a = String(a || '0').split('.'); b = String(b || '0').split('.');
    for (var i = 0; i < Math.max(a.length, b.length); i++) {
      var x = parseInt(a[i] || '0', 10), y = parseInt(b[i] || '0', 10);
      if (x !== y) { return x > y ? 1 : -1; }
    }
    return 0;
  }
  function lsGet(k) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function get(url, ms, ok, fail) {
    var x = new XMLHttpRequest(), done = false;
    function end(err, t) { if (done) { return; } done = true; if (err) { fail(err); } else { ok(t); } }
    try {
      x.open('GET', url, true);
      x.onreadystatechange = function () {
        if (x.readyState === 4) {
          if ((x.status === 200 || (x.status === 0 && x.responseText)) && x.responseText) { end(null, x.responseText); }
          else { end('http ' + x.status); }
        }
      };
      x.onerror = function () { end('red'); };
      x.send(null);
    } catch (e) { end('red'); }
    setTimeout(function () { try { x.abort(); } catch (e2) {} end('tiempo'); }, ms);
  }
  function loadAll(base, ms, ok, fail) {
    var pkg = {}, i = 0, bust = base.indexOf('http') === 0 ? '?t=' + new Date().getTime() : '';
    function next() {
      if (i >= FILES.length) { ok(pkg); return; }
      var f = FILES[i++];
      get(base + f + bust, ms, function (t) { pkg[f] = t; next(); }, fail);
    }
    next();
  }

  function run(pkg, ver, remote) {
    if (started) { return; } started = true;
    window.RT_VERSION = ver;
    window.RT_REMOTE = !!remote;
    document.getElementById('rtCss').textContent = pkg['app.css'];
    var boot = document.getElementById('rtBoot');
    var holder = document.createElement('div');
    holder.innerHTML = pkg['body.html'];
    while (holder.firstChild) { document.body.insertBefore(holder.firstChild, boot); }
    if (remote) {
      window.onerror = function () {
        /* si una version descargada falla al arrancar, se descarta y se vuelve a la instalada */
        if (new Date().getTime() - t0 < 15000) {
          lsSet('rt_upd_bad', ver); try { localStorage.removeItem('rt_upd'); } catch (e) {}
          location.reload();
        }
      };
    }
    var t0 = new Date().getTime();
    var names = ['qr.js', 'app.js'];
    for (var i = 0; i < names.length; i++) {
      var s = document.createElement('script');
      s.text = pkg[names[i]] + '\n//# sourceURL=' + names[i];
      document.body.appendChild(s);
    }
    if (boot && boot.parentNode) { boot.parentNode.removeChild(boot); }
  }

  function runLocal() {
    loadAll('', 8000, function (pkg) { run(pkg, BUNDLED, false); }, function () { status('No se pudo iniciar la app'); });
  }
  function runBest() {
    var c = lsGet('rt_upd');
    if (c && c.ver && cmp(c.ver, BUNDLED) > 0 && c.files && c.ver !== lsGet('rt_upd_bad')) { run(c.files, c.ver, true); }
    else { runLocal(); }
  }

  /* arranca la mejor version guardada; si hay una nueva, la app pregunta (Instalar ahora / Mas tarde) */
  status('Cargando...');
  runBest();
}());
