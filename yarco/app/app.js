/* YarcoTV 2 - app nueva desde cero para LG webOS 2.0 en adelante.
   ES5 solamente (WebKit 538 de webOS 2). Un solo <video> para todo.
   El servicio de la TV (proxy y modo fluido con FFmpeg) se usa tal cual, sin cambios. */
(function () {
  'use strict';
  var VERSION = '2.1.2';
  var UPD_BASE = 'https://raw.githubusercontent.com/rissolay1/rissotv/main/yarco/app/';
  var OLD_VER = '1.1.12', OLD_BASE = 'https://raw.githubusercontent.com/rissolay1/rissotv/7adda30/yarco/app/';
  var K = { L: 37, U: 38, R: 39, D: 40, OK: 13, BACK: 461, ESC: 27, BS: 8, PLAY: 415, PAUSE: 19, PP: 10252, STOP: 413, FF: 417, RW: 412,
    CHU: 33, CHD: 34, RED: 403, GREEN: 404, YEL: 405, BLUE: 406, INFO: 457 };

  /* ================= utilidades ================= */
  function $(id) { return document.getElementById(id); }
  function mk(tag, cls, html) { var d = document.createElement(tag || 'div'); if (cls) { d.className = cls; } if (html != null) { d.innerHTML = html; } return d; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function now() { return new Date().getTime(); }
  /* puntero del Magic Remote: on = la flecha esta en pantalla; hov = se esta atendiendo un paso del puntero
     (mientras hov, las listas marcan la seleccion pero no se desplazan) */
  var PTR = { on: false, hov: false };
  function trim(s) { return String(s == null ? '' : s).replace(/^\s+|\s+$/g, ''); }
  function enc(s) { return encodeURIComponent(String(s)); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function cssUrl(u) { return 'url("' + String(u).replace(/"/g, '%22').replace(/\\/g, '%5C') + '")'; }
  function addC(el, c) { if (el && el.classList) { el.classList.add(c); } }
  function remC(el, c) { if (el && el.classList) { el.classList.remove(c); } }
  function togC(el, c, on) { if (el && el.classList) { if (on) { el.classList.add(c); } else { el.classList.remove(c); } } }
  function setTf(el, v) { if (el && el._tf !== v) { el._tf = v; el.style.webkitTransform = v; el.style.transform = v; } }
  function setTx(el, v) { if (el && el._tx !== v) { el._tx = v; el.textContent = v; } }
  function plain(s) {
    return String(s == null ? '' : s).toLowerCase()
      .replace(/[áàäâã]/g, 'a').replace(/[éèëê]/g, 'e').replace(/[íìïî]/g, 'i').replace(/[óòöôõ]/g, 'o').replace(/[úùüû]/g, 'u').replace(/ñ/g, 'n');
  }
  var LS = {
    get: function (k, d) { try { var v = window.localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) { try { window.localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del: function (k) { try { window.localStorage.removeItem(k); } catch (e) {} }
  };
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtTime(s) {
    s = Math.max(0, Math.floor(s || 0));
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    return h ? h + ':' + pad2(m) + ':' + pad2(x) : m + ':' + pad2(x);
  }
  function fmtDur(s) {
    s = Math.floor(s || 0); if (s < 60) { return ''; }
    var h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60);
    return h ? h + ' h ' + (m ? m + ' min' : '') : m + ' min';
  }
  function parseDur(v) {
    if (v == null || v === '') { return 0; }
    if (typeof v === 'number') { return v; }
    var m = /^(\d+):(\d+):(\d+)/.exec(String(v));
    if (m) { return (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]); }
    var n = parseInt(v, 10); return isNaN(n) ? 0 : n;
  }
  function clockNow() { var d = new Date(); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
  function hm(ts) { var d = new Date(ts * 1000); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }

  /* registro para el diagnostico (sin usuario ni contrasena) */
  var LOG = [], T0 = now();
  function hideCred(s) {
    s = String(s);
    if (acct && acct.user) { s = s.split(acct.user).join('***'); s = s.split(enc(acct.user)).join('***'); }
    if (acct && acct.pass) { s = s.split(acct.pass).join('***'); s = s.split(enc(acct.pass)).join('***'); }
    return s;
  }
  function log(s) { LOG.push(Math.round((now() - T0) / 100) / 10 + 's ' + hideCred(s)); if (LOG.length > 150) { LOG.shift(); } }

  /* ---------- filtro de adultos (siempre activo) ---------- */
  var ADULT_CAT = /(xxx|porn|porno|adult|adulto|adultos|erotic|erotico|erotica|sexo|\bsex\b|sexy|hentai|playboy|brazzers|nsfw|onlyfans|xvideos|private|\+\s?18|18\s?\+|for adults|blue movie|hustler|redlight|red light|penthouse|dorcel)/;
  var ADULT_ITEM = /(\bxxx|porn|porno|hentai|erotic|playboy|brazzers|nsfw|onlyfans|xvideos|\+\s?18|18\s?\+|penthouse|hustler|dorcel|redlight|red light|\bsex\b|sexo|sexual|desnud|\bnude|naked|lesbian|milf|stripper|swinger|ecchi|^adult\s*\|)/;
  var ADULT_OK = /(pistola desnuda|supervivencia al desnudo|naked gun|^xxx\s*[\(:2]|maxxxine)/;
  function adultCat(name) { return ADULT_CAT.test(plain(name)); }
  function adultItem(name, flag) {
    if (String(flag) === '1') { return true; }
    var s = plain(name);
    if (ADULT_OK.test(s)) { return false; }
    return ADULT_ITEM.test(s);
  }
  var KIDS_RE = /(infantil|kids|nino|nina|disney|cartoon|animad|animacion|dibujo|pixar|nickelodeon|toons|peppa|paw patrol|barbie|lego|familia)/;

  /* ---------- red ---------- */
  function xhr(url, ms, ok, fail) {
    var x = new XMLHttpRequest(), done = false, tm = null;
    function end(err, t) { if (done) { return; } done = true; clearTimeout(tm); if (err) { if (fail) { fail(err); } } else { ok(t); } }
    try {
      x.open('GET', url, true);
      x.onreadystatechange = function () {
        if (x.readyState === 4) {
          if ((x.status >= 200 && x.status < 300) || (x.status === 0 && x.responseText)) { end(null, x.responseText); }
          else { end(x.status ? 'error ' + x.status : 'sin conexion'); }
        }
      };
      x.send(null);
    } catch (e) { end('sin conexion'); return { abort: function () {} }; }
    tm = setTimeout(function () { try { x.abort(); } catch (e2) {} end('tiempo agotado'); }, ms || 20000);
    return { abort: function () { if (!done) { done = true; clearTimeout(tm); try { x.abort(); } catch (e3) {} } } };
  }
  function getJSON(url, ms, ok, fail) {
    return xhr(url, ms, function (t) {
      var o = null; try { o = JSON.parse(t); } catch (e) { if (fail) { fail('respuesta no valida'); } return; }
      ok(o);
    }, fail);
  }

  /* ---------- servicios de la TV (luna) ---------- */
  function luna(uri, params, cb) {
    if (typeof PalmServiceBridge === 'undefined') { if (cb) { cb(null); } return null; }
    try {
      var br = new PalmServiceBridge();
      br.onservicecallback = function (m) { var r = null; try { r = JSON.parse(m); } catch (e) {} if (cb) { cb(r); } };
      br.call(uri, JSON.stringify(params || {}));
      return br;
    } catch (e2) { if (cb) { cb(null); } return null; }
  }
  function devInfo() { try { var d = window.PalmSystem && window.PalmSystem.deviceInfo; return (typeof d === 'string' ? JSON.parse(d) : d) || {}; } catch (e) { return {}; } }
  function webosMajor() {
    var d = devInfo(), v = d.platformVersionMajor != null ? d.platformVersionMajor : (d.platformVersion || d.version || '');
    var n = parseInt(String(v), 10);
    if (!n) { var m = /Web0S[\/ ]?(\d+)/i.exec(navigator.userAgent || ''); n = m ? parseInt(m[1], 10) : 0; }
    return n || 0;
  }
  var LEGACY = null;
  /* TV antigua (webOS 1.x / 2.x): su reproductor falla al retomar y adelantar archivos grandes; ahi el modo fluido va primero */
  function isLegacy() {
    if (LEGACY !== null) { return LEGACY; }
    if (window.RT_LEGACY_TEST != null) { LEGACY = !!window.RT_LEGACY_TEST; return LEGACY; }
    var v = webosMajor(), model = String(devInfo().modelName || '');
    LEGACY = (v > 0 && v < 3) || /^\d{2}(UB|UF|UG|LF)/i.test(model) || (!v && /AppleWebKit\/53[0-8]/.test(navigator.userAgent || '') && typeof PalmServiceBridge !== 'undefined');
    return LEGACY;
  }

  /* ---------- servicio de YarcoTV en la TV: proxy de video y modo fluido (FFmpeg). Se usa tal cual. ---------- */
  var PX = { port: 0, ok: false, ver: 0, ff: '', ffOk: null, br: null, why: 'sin probar' };
  function pxBase() { return 'http://127.0.0.1:' + PX.port; }
  function pxStart() {
    if (window.RT_PX_TEST) { PX.port = window.RT_PX_TEST; PX.ver = window.RT_PX_VER || 5; pxPing(0); return; }
    if (typeof PalmServiceBridge === 'undefined') { PX.why = 'no es una TV'; return; }
    PX.br = luna('luna://com.yarcotv.app.service/proxy', { subscribe: true }, function (r) {
      if (r && r.returnValue && r.port) { PX.port = r.port; PX.ver = r.ver || 0; if (r.ff) { PX.ff = r.ff; } pxPing(0); }
      else if (!PX.ok) { PX.why = (r && r.errorText) ? r.errorText : 'servicio no disponible'; log('servicio: ' + PX.why); }
    });
  }
  function pxPing(n) {
    xhr(pxBase() + '/ping', 3000, function (t) {
      if (t === 'ok') { PX.ok = true; PX.why = 'listo'; log('servicio listo v' + PX.ver); ffCheck(0); }
    }, function () { PX.ok = false; PX.why = 'sin respuesta'; if (n < 6) { setTimeout(function () { pxPing(n + 1); }, 2000); } });
  }
  function ffCheck(n) {
    xhr(pxBase() + '/flinfo', 3000, function (t) {
      var o = null; try { o = JSON.parse(t); } catch (e) {}
      if (!o) { return; }
      PX.ff = o.ff || PX.ff;
      if (o.ok) { PX.ffOk = true; log('fluido listo: ' + PX.ff); }
      else if (!/preparando|sin probar/.test(o.ff || '')) { PX.ffOk = false; log('fluido no disponible: ' + o.ff); }
      else if (n < 40) { setTimeout(function () { ffCheck(n + 1); }, 3000); }
    }, function () {});
  }
  function flAvail() { return PX.ok && PX.ver >= 5 && PX.ffOk !== false; }

  /* ================= cuentas, perfiles y datos guardados ================= */
  var accts = LS.get('tl_accts', []);
  var m3uLists = LS.get('rt_m3u', []);
  var acct = null, userInfo = null;
  var profiles = [], prof = null, favs = [], hist = [];
  var COLORS = ['#e50914', '#f5a623', '#2e9e5b', '#3d7bd9', '#9b59b6', '#e87ab0', '#7f8c8d'];
  function loadProfiles() {
    profiles = LS.get('rt_profiles', null);
    if (!profiles || !profiles.length) {
      profiles = [{ id: 'p1', name: 'Perfil 1', color: COLORS[0], kids: false }];
      var oldFav = LS.get('tl_fav', null);
      if (oldFav && oldFav.length) { LS.set('rt_fav_p1', oldFav); }
      LS.set('rt_profiles', profiles);
    }
  }
  function saveProfiles() { LS.set('rt_profiles', profiles); }
  function useProfile(p) {
    prof = p; LS.set('yv_lastprof', p.id);
    favs = LS.get('rt_fav_' + p.id, []); hist = LS.get('rt_hist_' + p.id, []);
    var o = [], i;
    for (i = 0; i < favs.length; i++) { if (favs[i] && !adultItem(favs[i].name)) { o.push(favs[i]); } }
    favs = o;
  }
  function itKey(it) { return it.t + ':' + (it.t === 'url' ? it.url : it.id); }
  function slim(it) {
    var o = { t: it.t, id: it.id, name: it.name, icon: it.icon };
    if (it.ext) { o.ext = it.ext; } if (it.url) { o.url = it.url; } if (it.live) { o.live = it.live; } if (it.rating) { o.rating = it.rating; }
    if (it.cat) { o.cat = it.cat; } if (it.backdrop) { o.backdrop = it.backdrop; } if (it.num) { o.num = it.num; } if (it.epg) { o.epg = it.epg; }
    return o;
  }
  function favIdx(it) { var k = itKey(it), i; for (i = 0; i < favs.length; i++) { if (itKey(favs[i]) === k) { return i; } } return -1; }
  function isFav(it) { return favIdx(it) >= 0; }
  function toggleFav(it) {
    var i = favIdx(it);
    if (i >= 0) { favs.splice(i, 1); toast('Quitado de Mi lista'); }
    else { favs.unshift(slim(it)); if (favs.length > 200) { favs.length = 200; } toast('Agregado a Mi lista'); }
    LS.set('rt_fav_' + prof.id, favs);
    return i < 0;
  }
  function addHist(it) {
    var s = slim(it), k = itKey(s), i;
    for (i = 0; i < hist.length; i++) { if (itKey(hist[i]) === k) { hist.splice(i, 1); break; } }
    hist.unshift(s); if (hist.length > 30) { hist.length = 30; }
    LS.set('rt_hist_' + prof.id, hist);
  }
  function remHist(it) {
    var k = itKey(it), i;
    for (i = 0; i < hist.length; i++) { if (itKey(hist[i]) === k) { hist.splice(i, 1); LS.set('rt_hist_' + prof.id, hist); return; } }
  }
  function posKey(it) { return it.t + ':' + (it.t === 'url' ? it.url : it.id); }
  function getPos(it) { return LS.get('rt_pos', {})[posKey(it)] || 0; }
  function setPos(it, sec, dur) {
    var o = LS.get('rt_pos', {}), k = posKey(it), n = 0, x;
    if (sec < 20 || (dur > 0 && sec > dur - 60)) { delete o[k]; } else { o[k] = Math.floor(sec); }
    for (x in o) { if (o.hasOwnProperty(x)) { n++; } }
    if (n > 200) { o = {}; if (sec >= 20) { o[k] = Math.floor(sec); } }
    LS.set('rt_pos', o);
    if (dur > 60) { var d = LS.get('yv_dur', {}), m = 0; d[k] = Math.floor(dur); for (x in d) { if (d.hasOwnProperty(x)) { m++; } } if (m > 250) { d = {}; d[k] = Math.floor(dur); } LS.set('yv_dur', d); }
  }
  function getDur(it) { return LS.get('yv_dur', {})[posKey(it)] || 0; }
  function progOf(it) { var p = getPos(it), d = getDur(it) || parseDur(it.dur); return (p > 0 && d > 0) ? clamp(p / d, 0.02, 1) : 0; }

  /* ================= imagenes ================= */
  var SMALL = false;
  function img(u, kind) {
    if (!u) { return ''; }
    u = String(u);
    var m = /^(https?):\/\/(?:image\.tmdb\.org|media\.themoviedb\.org)\/t\/p\/[^\/]+\/(.+)$/.exec(u);
    if (m) {
      var sz = kind === 'bg' ? (SMALL ? 'w780' : 'w1280') : (kind === 'ep' ? 'w300' : (SMALL ? 'w185' : 'w342'));
      return m[1] + '://image.tmdb.org/t/p/' + sz + '/' + m[2];
    }
    return u;
  }

  /* ================= escala de la pantalla ================= */
  var SCALE = 1;
  function fit() {
    var w = window.innerWidth || 1920, h = window.innerHeight || 1080, s = Math.min(w / 1920, h / 1080), a = $('app');
    SCALE = s; SMALL = w <= 1300;
    if (!a) { return; }
    if ('zoom' in a.style) { a.style.zoom = s; }
    else { a.style.webkitTransformOrigin = '0 0'; a.style.transformOrigin = '0 0'; setTf(a, 'scale(' + s + ')'); }
  }

  /* ================= iconos ================= */
  function svg(p) { return '<svg viewBox="0 0 24 24"><path d="' + p + '"/></svg>'; }
  var IC = {
    search: svg('M10 2a8 8 0 0 1 6.32 12.9l5.39 5.4-1.41 1.4-5.4-5.39A8 8 0 1 1 10 2zm0 2a6 6 0 1 0 0 12 6 6 0 0 0 0-12z'),
    home: svg('M12 3l9 7.5V21h-6.5v-6h-5v6H3V10.5z'),
    tv: svg('M3 5h18a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-7v2h3v2H7v-2h3v-2H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm1 2v9h16V7z'),
    movie: svg('M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm1 2v2h2V6zm12 0v2h2V6zM5 10v4h2v-4zm12 0v4h2v-4zM5 16v2h2v-2zm12 0v2h2v-2zM9 6v12h6V6z'),
    series: svg('M4 9h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1zm1 2v8h14v-8zM6 5h12v2H6zm2-3h8v2H8z'),
    list: svg('M6 2h12a1 1 0 0 1 1 1v19l-7-4.5L5 22V3a1 1 0 0 1 1-1z'),
    gear: svg('M19.14 12.94a7.5 7.5 0 0 0 0-1.88l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.61-.22l-2.39.96a7 7 0 0 0-1.62-.94l-.36-2.54A.5.5 0 0 0 13.9 2h-3.84a.5.5 0 0 0-.49.42l-.36 2.54a7 7 0 0 0-1.62.94l-2.39-.96a.5.5 0 0 0-.61.22L2.67 8.48a.5.5 0 0 0 .12.64l2.03 1.58a7.5 7.5 0 0 0 0 1.88l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32c.13.22.39.3.61.22l2.39-.96c.5.38 1.04.7 1.62.94l.36 2.54c.05.24.25.42.49.42h3.84c.24 0 .44-.18.49-.42l.36-2.54a7 7 0 0 0 1.62-.94l2.39.96c.22.08.48 0 .61-.22l1.92-3.32a.5.5 0 0 0-.12-.64zM12 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z'),
    play: svg('M8 5v14l11-7z'),
    pause: svg('M6 5h4v14H6zm8 0h4v14h-4z'),
    plus: svg('M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z'),
    check: svg('M9 16.2l-4.2-4.2-1.4 1.4L9 19 21 7l-1.4-1.4z'),
    info: svg('M11 7h2v2h-2zm0 4h2v6h-2zm1-9a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16z'),
    subs: svg('M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm0 2v10h16V7zm2 6h3v2H6zm5 0h7v2h-7zM6 10h8v2H6zm10 0h2v2h-2z'),
    next: svg('M6 6l8.5 6L6 18zM16 6h2v12h-2z'),
    restart: svg('M12 5V1L7 6l5 5V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z'),
    bolt: svg('M13 2L4 14h7l-1 8 9-12h-7z'),
    star: svg('M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z'),
    lines: svg('M3 5h18v2H3zm0 6h18v2H3zm0 6h18v2H3z'),
    back: svg('M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20z')
  };
  function btnHtml(icon, label, cls) { return '<div class="btn' + (cls ? ' ' + cls : '') + '">' + (icon ? '<span class="ic">' + icon + '</span>' : '') + esc(label) + '</div>'; }

  /* ================= aviso ================= */
  var toastT = null;
  function toast(msg, ms) {
    var t = $('toast'); if (!t) { return; }
    t.innerHTML = '<div>' + esc(msg) + '</div>'; t.style.display = 'block';
    clearTimeout(toastT); toastT = setTimeout(function () { t.style.display = 'none'; }, ms || 3500);
  }

  /* ================= foco y teclas =================
     Cada pantalla tiene un "manejador" con key(k). Las ventanas (menus) se apilan encima. */
  var SCR = null, OVER = [];
  function topLayer() { return OVER.length ? OVER[OVER.length - 1] : SCR; }

  /* lista de filas de elementos enfocables (formularios, botones) */
  function FL(rows, r, c) {
    var self = this; this.rows = rows; this.r = r || 0; this.c = c || 0;
    var i, j;
    for (i = 0; i < rows.length; i++) {
      for (j = 0; j < rows[i].length; j++) {
        (function (el, ri, ci) { el._h = function () { self.r = ri; self.c = ci; self.paint(); }; }(rows[i][j], i, j));
      }
    }
  }
  FL.prototype.cur = function () { var row = this.rows[this.r]; return row && row.length ? row[Math.min(this.c, row.length - 1)] : null; };
  FL.prototype.paint = function () {
    var i, j; for (i = 0; i < this.rows.length; i++) { for (j = 0; j < this.rows[i].length; j++) { remC(this.rows[i][j], 'f'); } }
    var e = this.cur(); addC(e, 'f'); if (this.onMove) { this.onMove(e, this.r, this.c); }
  };
  FL.prototype.key = function (k) {
    var n = this.rows.length, r = this.r;
    if (k === K.U || k === K.D) {
      do { r += (k === K.U ? -1 : 1); } while (r >= 0 && r < n && !this.rows[r].length);
      if (r < 0 || r >= n) { return false; }
      this.r = r; this.c = Math.min(this.c, this.rows[r].length - 1); this.paint(); return true;
    }
    if (k === K.L || k === K.R) {
      var row = this.rows[this.r], c = Math.min(this.c, row.length - 1) + (k === K.L ? -1 : 1);
      if (c < 0 || c >= row.length) { return false; }
      this.c = c; this.paint(); return true;
    }
    if (k === K.OK) { var e = this.cur(); if (e && e._a) { e._a(); } return true; }
    return false;
  };

  /* ================= ventana de opciones ================= */
  function menu(title, desc, items, opt) {
    opt = opt || {};
    var pop = $('pop'), box = mk('div', 'pbox'), html = '';
    if (title) { html += '<div class="pT">' + esc(title) + '</div>'; }
    if (desc) { html += '<div class="pD">' + esc(desc) + '</div>'; }
    html += '<div class="pL"><div class="pLIn tf"></div></div>';
    box.innerHTML = html;
    var lin = box.querySelector('.pLIn'), els = [], i, f = 0;
    for (i = 0; i < items.length; i++) {
      var e = mk('div', 'pi' + (items[i].sel ? ' sel' : ''), esc(items[i].l) + (items[i].v != null ? '<span>' + esc(items[i].v) + '</span>' : ''));
      lin.appendChild(e); els.push(e);
      if (items[i].sel) { f = i; }
    }
    if (opt.f != null) { f = opt.f; }
    pop.innerHTML = ''; pop.appendChild(box); pop.style.display = 'block';
    var h = {
      key: function (k) {
        if (k === K.U && f > 0) { f--; paint(); } else if (k === K.D && f < els.length - 1) { f++; paint(); }
        else if (k === K.OK) { var it = items[f]; if (it && it.a) { if (!it.keep) { h.close(); } it.a(); } }
        else if (k === K.BACK) { h.close(); if (opt.onBack) { opt.onBack(); } }
        return true;
      },
      close: function () { var i2 = OVER.indexOf(h); if (i2 >= 0) { OVER.splice(i2, 1); } if (!OVER.length || OVER[OVER.length - 1].isPop !== true) { pop.style.display = 'none'; pop.innerHTML = ''; } },
      isPop: true, set: function (i3, l, v) { if (els[i3]) { els[i3].innerHTML = esc(l) + (v != null ? '<span>' + esc(v) + '</span>' : ''); } }
    };
    function paint() {
      for (var j = 0; j < els.length; j++) { togC(els[j], 'f', j === f); }
      var top = Math.max(0, Math.min(f - 3, els.length - 7));
      setTf(lin, 'translate3d(0,' + (-top * 76) + 'px,0)');
    }
    for (i = 0; i < els.length; i++) { (function (j) { els[j]._h = function () { f = j; paint(); }; els[j]._a = function () { f = j; h.key(K.OK); }; }(i)); }
    paint();
    OVER.push(h);
    return h;
  }
  function confirmBox(title, desc, yes, no, onYes) {
    return menu(title, desc, [{ l: yes, a: onYes }, { l: no, a: function () {} }], { f: 0 });
  }

  /* ================= API del proveedor (Xtream) ================= */
  var CACHE = {}, CACHEL = [], PEND = {};
  function apiUrl(action, extra) {
    return acct.host + '/player_api.php?username=' + enc(acct.user) + '&password=' + enc(acct.pass) + (action ? '&action=' + action : '') + (extra || '');
  }
  function cachePut(key, v) {
    CACHE[key] = v;
    if (/^cats:/.test(key)) { return; }
    var i = CACHEL.indexOf(key); if (i >= 0) { CACHEL.splice(i, 1); } CACHEL.push(key);
    while (CACHEL.length > 14) { delete CACHE[CACHEL.shift()]; }
  }
  function api(key, action, extra, ms, map, ok, fail) {
    if (CACHE[key]) { ok(CACHE[key]); return; }
    if (PEND[key]) { PEND[key].push([ok, fail]); return; }
    PEND[key] = [[ok, fail]];
    var a = acct;
    getJSON(apiUrl(action, extra), ms, function (d) {
      if (acct !== a) { return; }
      var v; try { v = map(d); } catch (e) { v = null; log('datos raros en ' + action + ': ' + e); }
      var cbs = PEND[key]; delete PEND[key];
      if (v == null) { for (var i = 0; i < cbs.length; i++) { if (cbs[i][1]) { cbs[i][1]('datos no validos'); } } return; }
      cachePut(key, v);
      for (var j = 0; j < cbs.length; j++) { cbs[j][0](v); }
    }, function (err) {
      var cbs = PEND[key]; delete PEND[key];
      log('proveedor ' + action + ': ' + err);
      for (var i = 0; cbs && i < cbs.length; i++) { if (cbs[i][1]) { cbs[i][1](err); } }
    });
  }
  function arr(d) { if (d && d.length !== undefined) { return d; } if (d && typeof d === 'object') { var o = [], k; for (k in d) { if (d.hasOwnProperty(k)) { o.push(d[k]); } } return o; } return []; }
  function yearOf(name, rel) {
    var m = /\((19\d\d|20\d\d)\)\s*$/.exec(String(name || '')) || /\b(19\d\d|20\d\d)\b/.exec(String(rel || ''));
    return m ? m[1] : '';
  }
  function titleOf(name) { return trim(String(name || '').replace(/\s*\((19\d\d|20\d\d)\)\s*$/, '')); }
  function mkMovie(o, cat) {
    return { t: 'movie', id: o.stream_id, name: String(o.name || ''), icon: o.stream_icon || '', ext: String(o.container_extension || 'mp4').toLowerCase(),
      cat: o.category_id || cat, added: o.added, rating: o.rating || '' };
  }
  function mkSeries(o, cat) {
    var bd = o.backdrop_path; bd = (bd && bd.length && typeof bd !== 'string') ? bd[0] : (typeof bd === 'string' ? bd : '');
    return { t: 'series', id: o.series_id, name: String(o.name || ''), icon: o.cover || '', backdrop: bd || '', plot: o.plot || '', rating: o.rating || '',
      year: String(o.releaseDate || o.release_date || o.year || '').slice(0, 4), genre: o.genre || '', cat: o.category_id || cat };
  }
  function mkLive(o, cat) {
    return { t: 'live', id: o.stream_id, name: String(o.name || ''), icon: o.stream_icon || '', num: o.num, epg: o.epg_channel_id || '', cat: o.category_id || cat };
  }
  var KIND_ACT = { live: ['get_live_categories', 'get_live_streams', mkLive], movie: ['get_vod_categories', 'get_vod_streams', mkMovie], series: ['get_series_categories', 'get_series', mkSeries] };
  /* categorias de un tipo (sin adultos; en perfil infantil solo las infantiles) */
  function getCats(kind, ok, fail) {
    if (acct && acct.m3u) { m3uCats(kind, ok, fail); return; }
    api('cats:' + kind, KIND_ACT[kind][0], '', 30000, function (d) {
      var a = arr(d), o = [], i;
      for (i = 0; i < a.length; i++) {
        var c = a[i]; if (!c || adultCat(c.category_name)) { continue; }
        o.push({ id: String(c.category_id), name: trim(c.category_name) || 'Sin nombre' });
      }
      return o;
    }, function (cats) {
      if (prof && prof.kids) { var o = [], i; for (i = 0; i < cats.length; i++) { if (KIDS_RE.test(plain(cats[i].name))) { o.push(cats[i]); } } ok(o); return; }
      ok(cats);
    }, fail);
  }
  function getItems(kind, catId, ok, fail) {
    if (acct && acct.m3u) { m3uItems(kind, catId, ok, fail); return; }
    var mkf = KIND_ACT[kind][2];
    api('items:' + kind + ':' + catId, KIND_ACT[kind][1], '&category_id=' + enc(catId), 60000, function (d) {
      var a = arr(d), o = [], i;
      for (i = 0; i < a.length; i++) { var x = a[i]; if (!x || adultItem(x.name, x.is_adult)) { continue; } o.push(mkf(x, catId)); }
      return o;
    }, ok, fail);
  }
  var INFO = {}, INFOL = [];
  function infoPut(k, v) { INFO[k] = v; INFOL.push(k); while (INFOL.length > 120) { delete INFO[INFOL.shift()]; } }
  function vodInfo(id, ok, fail) {
    var k = 'm' + id; if (INFO[k]) { ok(INFO[k]); return; }
    getJSON(apiUrl('get_vod_info', '&vod_id=' + enc(id)), 20000, function (d) {
      var i = (d && d.info) || {}, md = (d && d.movie_data) || {};
      if (i.length !== undefined) { i = {}; }
      var bd = i.backdrop_path; bd = (bd && bd.length && typeof bd !== 'string') ? bd[0] : (typeof bd === 'string' ? bd : '');
      var a = i.audio || {}, v = i.video || {};
      var o = { plot: i.plot || i.description || '', cast: i.cast || i.actors || '', director: i.director || '', genre: i.genre || '',
        year: String(i.releasedate || i.release_date || '').slice(0, 4), dur: parseDur(i.duration_secs) || parseDur(i.duration),
        backdrop: bd || '', rating: i.rating || '', acodec: String(a.codec_name || '').toLowerCase(), alang: (a.tags && a.tags.language) || '',
        vcodec: String(v.codec_name || '').toLowerCase(), w: v.width || 0, h: v.height || 0, ext: String(md.container_extension || '').toLowerCase(),
        poster: i.movie_image || i.cover_big || '' };
      infoPut(k, o); ok(o);
    }, fail);
  }
  function seriesInfo(ser, ok, fail) {
    var k = 's' + ser.id; if (INFO[k]) { ok(INFO[k]); return; }
    getJSON(apiUrl('get_series_info', '&series_id=' + enc(ser.id)), 30000, function (d) {
      var i = (d && d.info) || {}, eps = (d && d.episodes) || {}, seasons = [], byS = {}, k2, j;
      var bd = i.backdrop_path; bd = (bd && bd.length && typeof bd !== 'string') ? bd[0] : (typeof bd === 'string' ? bd : '');
      var sinfo = {}; var sl = arr(d && d.seasons);
      for (j = 0; j < sl.length; j++) { if (sl[j]) { sinfo[String(sl[j].season_number)] = sl[j]; } }
      var sv = { id: ser.id, name: ser.name || i.name, icon: ser.icon || i.cover || '', backdrop: bd || ser.backdrop || '' };
      var list = eps.length !== undefined ? eps : null;
      function addEp(e, sk) {
        if (!e) { return; }
        var ei = e.info || {}; if (ei.length !== undefined) { ei = {}; }
        var sn = String(e.season || sk || '1');
        var it = { t: 'episode', id: e.id, name: String(e.title || ''), ext: String(e.container_extension || 'mp4').toLowerCase(), season: sn,
          epnum: parseInt(e.episode_num, 10) || 0, icon: ei.movie_image || '', plot: ei.plot || '', dur: parseDur(ei.duration_secs) || parseDur(ei.duration),
          acodec: String((ei.audio && ei.audio.codec_name) || '').toLowerCase(), vcodec: String((ei.video && ei.video.codec_name) || '').toLowerCase(), ser: sv };
        if (!byS[sn]) { byS[sn] = []; seasons.push(sn); }
        byS[sn].push(it);
      }
      if (list) { for (j = 0; j < list.length; j++) { var grp = list[j]; if (grp && grp.length !== undefined) { for (var q = 0; q < grp.length; q++) { addEp(grp[q]); } } else { addEp(grp); } } }
      else { for (k2 in eps) { if (eps.hasOwnProperty(k2)) { var g = arr(eps[k2]); for (j = 0; j < g.length; j++) { addEp(g[j], k2); } } } }
      seasons.sort(function (a, b) { return (parseInt(a, 10) || 0) - (parseInt(b, 10) || 0); });
      for (j = 0; j < seasons.length; j++) { byS[seasons[j]].sort(function (a, b) { return a.epnum - b.epnum; }); }
      var o = { plot: i.plot || ser.plot || '', cast: i.cast || '', director: i.director || '', genre: i.genre || ser.genre || '',
        year: String(i.releaseDate || i.release_date || ser.year || '').slice(0, 4), rating: i.rating || ser.rating || '', backdrop: sv.backdrop,
        seasons: seasons, eps: byS, sinfo: sinfo, ser: sv, runtime: parseDur(i.episode_run_time) * 60 };
      infoPut(k, o); ok(o);
    }, fail);
  }
  /* guia de canales: lo que se ve ahora y lo siguiente */
  var EPG = {};
  function b64(s) { try { return decodeURIComponent(escape(window.atob(String(s || '')))); } catch (e) { try { return window.atob(String(s || '')); } catch (e2) { return String(s || ''); } } }
  function epgShort(it, ok) {
    if (!acct || acct.m3u || !it || it.t !== 'live') { ok(null); return; }
    var c = EPG[it.id]; if (c && now() - c.at < 600000) { ok(c.v); return; }
    getJSON(apiUrl('get_short_epg', '&stream_id=' + enc(it.id) + '&limit=3'), 12000, function (d) {
      var l = arr(d && d.epg_listings), o = [], i, t = now() / 1000;
      for (i = 0; i < l.length; i++) {
        var s = parseInt(l[i].start_timestamp, 10), e = parseInt(l[i].stop_timestamp, 10);
        if (!s || !e || e < t) { continue; }
        o.push({ title: b64(l[i].title), s: s, e: e });
      }
      EPG[it.id] = { at: now(), v: o }; ok(o);
    }, function () { ok(null); });
  }
  function epgLine(l, short) {
    if (!l || !l.length) { return ''; }
    var a = l[0], t = now() / 1000;
    if (a.s > t) { return 'A las ' + hm(a.s) + ': ' + a.title; }
    return (short ? '' : 'Ahora: ') + a.title + '  ·  ' + hm(a.s) + '–' + hm(a.e);
  }

  /* ================= listas M3U (sin cuenta Xtream) ================= */
  var M3U = null;
  function m3uParse(text) {
    var out = { live: { cats: [], map: {} }, movie: { cats: [], map: {} }, series: { cats: [], map: {} } };
    var lines = String(text).split(/\r?\n/), i, inf = null;
    function attr(s, a) { var m = new RegExp(a + '="([^"]*)"', 'i').exec(s); return m ? m[1] : ''; }
    for (i = 0; i < lines.length; i++) {
      var L = trim(lines[i]);
      if (!L) { continue; }
      if (L.indexOf('#EXTINF') === 0) { inf = { name: trim(L.slice(L.lastIndexOf(',') + 1)), logo: attr(L, 'tvg-logo'), grp: attr(L, 'group-title') || 'Sin grupo' }; continue; }
      if (L.charAt(0) === '#') { continue; }
      if (!inf) { inf = { name: L, logo: '', grp: 'Sin grupo' }; }
      var kind = /\/(movie|series)\//i.test(L) || /\.(mp4|mkv|avi|m4v|mov)(\?|$)/i.test(L) ? 'movie' : 'live';
      if (adultCat(inf.grp) || adultItem(inf.name)) { inf = null; continue; }
      var b = out[kind], g = b.map[inf.grp];
      if (!g) { g = b.map[inf.grp] = []; b.cats.push({ id: inf.grp, name: inf.grp }); }
      g.push({ t: 'url', url: L, name: inf.name, icon: inf.logo, live: kind === 'live', cat: inf.grp, ext: (/\.(\w{2,4})(\?|$)/.exec(L) || [0, ''])[1].toLowerCase() });
      inf = null;
    }
    return out;
  }
  function m3uCats(kind, ok, fail) { if (!M3U) { fail('lista no cargada'); return; } ok(M3U[kind].cats); }
  function m3uItems(kind, catId, ok, fail) { if (!M3U) { fail('lista no cargada'); return; } ok(M3U[kind].map[catId] || []); }

  /* ================= busqueda: indice liviano de todo el catalogo =================
     Las listas completas pesan mucho (decenas de MB). Se leen UNA vez, por partes, sin crear objetos grandes,
     y se guarda solo nombre, numero e imagen. Se arma recien cuando se abre Buscar. */
  var IDX = null, IDXB = null;
  var RX = { name: /"name":"((?:[^"\\]|\\.)*)"/, sid: /"stream_id":"?(\d+)/, ser: /"series_id":"?(\d+)/, icon: /"stream_icon":"((?:[^"\\]|\\.)*)"/,
    cover: /"cover":"((?:[^"\\]|\\.)*)"/, ext: /"container_extension":"([^"]*)"/, cat: /"category_id":"?([^",}]*)/, adult: /"is_adult":"?1/ };
  function jstr(s) { if (s.indexOf('\\') < 0) { return s; } try { return JSON.parse('"' + s + '"'); } catch (e) { return s; } }
  function icPack(u) { var m = /^https?:\/\/image\.tmdb\.org\/t\/p\/[^\/]+\/(.+)$/.exec(u); return m ? '~' + m[1] : u; }
  function icUnpack(u) { return u && u.charAt(0) === '~' ? 'https://image.tmdb.org/t/p/w342/' + u.slice(1) : u; }
  function buildIndex(progress, done) {
    if (IDX) { done(IDX); return; }
    if (IDXB) { IDXB.cbs.push(done); IDXB.prog = progress; return; }
    IDXB = { cbs: [done], prog: progress };
    var kinds = ['movie', 'series', 'live'], names = { movie: 'películas', series: 'series', live: 'canales' }, res = {}, ki = 0, a = acct;
    var tB = now();
    function fin() { IDX = res; log('búsqueda lista: ' + ((res.movie ? res.movie.n.length : 0) + (res.series ? res.series.n.length : 0) + (res.live ? res.live.n.length : 0)) + ' títulos en ' + Math.round((now() - tB) / 1000) + ' s'); var c = IDXB.cbs; IDXB = null; for (var i = 0; i < c.length; i++) { c[i](IDX); } }
    function next() {
      if (acct !== a) { IDXB = null; return; }
      if (ki >= kinds.length) { fin(); return; }
      var kind = kinds[ki++];
      if (IDXB.prog) { IDXB.prog('Preparando la búsqueda: ' + names[kind] + '…'); }
      if (acct.m3u) {
        var o = { n: [], p: [], id: [], ic: [], ex: [] }, b = M3U ? M3U[kind] : null, c2, j;
        if (b) { for (c2 = 0; c2 < b.cats.length; c2++) { var g = b.map[b.cats[c2].id]; for (j = 0; j < g.length; j++) { o.n.push(g[j].name); o.p.push(plain(g[j].name)); o.id.push(g[j].url); o.ic.push(g[j].icon); o.ex.push(g[j].ext); } } }
        res[kind] = o; setTimeout(next, 0); return;
      }
      getCats(kind, function (cats) {
        var allow = {}, i; for (i = 0; i < cats.length; i++) { allow[cats[i].id] = 1; }
        xhr(apiUrl(KIND_ACT[kind][1]), 240000, function (text) {
          scanList(text, kind, allow, function (o) { res[kind] = o; text = null; setTimeout(next, 30); });
        }, function (err) { log('busqueda ' + kind + ': ' + err); res[kind] = { n: [], p: [], id: [], ic: [], ex: [] }; next(); });
      }, function () { res[kind] = { n: [], p: [], id: [], ic: [], ex: [] }; next(); });
    }
    next();
  }
  function scanList(text, kind, allow, cb) {
    var re = /\{[^{}]*\}/g, m, o = { n: [], p: [], id: [], ic: [], ex: [] }, cnt = 0;
    var idRx = kind === 'series' ? RX.ser : RX.sid, icRx = kind === 'series' ? RX.cover : RX.icon;
    function step() {
      var t0 = now();
      while ((m = re.exec(text))) {
        var s = m[0], nm = RX.name.exec(s), id = idRx.exec(s);
        if (nm && id) {
          var c = RX.cat.exec(s), name = jstr(nm[1]);
          if ((!c || allow[c[1]]) && !RX.adult.test(s) && !adultItem(name)) {
            var ic = icRx.exec(s), ex = kind === 'movie' ? RX.ext.exec(s) : null;
            o.n.push(name); o.p.push(plain(name)); o.id.push(id[1]); o.ic.push(ic ? icPack(jstr(ic[1]).replace(/\\\//g, '/')) : ''); o.ex.push(ex ? ex[1].toLowerCase() : '');
          }
        }
        if (++cnt % 400 === 0 && now() - t0 > 35) { setTimeout(step, 0); return; }
      }
      text = null; cb(o);
    }
    step();
  }
  function searchIdx(q) {
    var toks = plain(trim(q)).split(/\s+/), out = [], kinds = ['movie', 'series', 'live'], ki, i, j;
    if (!IDX || !toks[0]) { return out; }
    for (ki = 0; ki < kinds.length; ki++) {
      var kd = kinds[ki], o = IDX[kd]; if (!o) { continue; }
      for (i = 0; i < o.p.length; i++) {
        var p = o.p[i], ok = true;
        for (j = 0; j < toks.length; j++) { if (p.indexOf(toks[j]) < 0) { ok = false; break; } }
        if (!ok) { continue; }
        var sc = p.indexOf(toks[0]) === 0 ? 0 : (p.indexOf(' ' + toks[0]) >= 0 ? 1 : 2);
        out.push({ sc: sc * 10 + ki, k: kd, i: i });
        if (out.length > 3000) { break; }
      }
    }
    out.sort(function (a, b) { return a.sc - b.sc; });
    var res = [];
    for (i = 0; i < out.length && res.length < 140; i++) {
      var x = out[i], src = IDX[x.k], it;
      if (acct.m3u) { it = { t: 'url', url: src.id[x.i], name: src.n[x.i], icon: src.ic[x.i], live: x.k === 'live', ext: src.ex[x.i] }; }
      else if (x.k === 'movie') { it = { t: 'movie', id: src.id[x.i], name: src.n[x.i], icon: icUnpack(src.ic[x.i]), ext: src.ex[x.i] || 'mp4' }; }
      else if (x.k === 'series') { it = { t: 'series', id: src.id[x.i], name: src.n[x.i], icon: icUnpack(src.ic[x.i]) }; }
      else { it = { t: 'live', id: src.id[x.i], name: src.n[x.i], icon: icUnpack(src.ic[x.i]) }; }
      res.push(it);
    }
    return res;
  }

  /* ================= pantallas ================= */
  var SCREENS = ['sLogin', 'sProf', 'sMain', 'sDet', 'sPl'];
  function show(id) { for (var i = 0; i < SCREENS.length; i++) { $(SCREENS[i]).style.display = SCREENS[i] === id ? 'block' : 'none'; } }
  function isLiveIt(it) { return it && (it.t === 'live' || (it.t === 'url' && it.live)); }
  function kindLabel(it) { return it.t === 'series' ? 'SERIE' : (it.t === 'episode' ? 'EPISODIO' : (isLiveIt(it) ? 'EN VIVO' : 'PELÍCULA')); }
  function ratingTx(r) { var n = parseFloat(r); return n > 0 ? '★ ' + (Math.round(n * 10) / 10) : ''; }
  function metaHtml(o) {
    var p = [];
    if (o.year) { p.push(esc(o.year)); }
    if (o.dur) { p.push(esc(fmtDur(o.dur))); }
    if (o.genre) { p.push(esc(String(o.genre).split(/[,\/]/).slice(0, 2).join(' · '))); }
    var rt = ratingTx(o.rating);
    return (rt ? '<b>' + esc(rt) + '</b>' : '') + p.join('   ·   ') + (o.q ? '<i>' + esc(o.q) + '</i>' : '');
  }
  function qOf(info) { if (!info) { return ''; } return info.w >= 3000 ? '4K' : (info.w >= 1800 ? 'HD' : (info.w >= 1200 ? 'HD' : '')); }

  /* tarjeta (poster) */
  function cardHtml(it, opt) {
    var name = it.t === 'episode' ? (it.ser ? it.ser.name : it.name) : it.name, ic = img(it.t === 'episode' && it.ser ? it.ser.icon : it.icon, 'card');
    if (isLiveIt(it)) {
      return '<div class="card lv">' + (ic ? '<div class="im" style="background-image:' + esc(cssUrl(ic)) + '"></div>' : '') + '<div class="lvn ell">' + esc(name) + '</div></div>';
    }
    var pr = opt && opt.prog ? '<div class="pr"><div style="width:' + Math.round(opt.prog * 100) + '%"></div></div>' : '';
    var bd = opt && opt.badge ? '<div class="bdg">' + esc(opt.badge) + '</div>' : '';
    return '<div class="card"><div class="ph"><div>' + esc(titleOf(name)) + '</div></div>' + (ic ? '<div class="im" style="background-image:' + esc(cssUrl(ic)) + '"></div>' : '') + pr + bd + '</div>';
  }

  /* ---------- cuadricula con solo las filas visibles en pantalla ---------- */
  function Grid(inner, cols, cw, ch, cellFn, visRows) {
    this.inn = inner; this.cols = cols; this.cw = cw; this.ch = ch; this.cellFn = cellFn; this.vis = visRows || 3;
    this.items = []; this.f = 0; this.els = {}; this.active = false;
  }
  Grid.prototype.set = function (items, f) { this.sr = null; this.items = items || []; this.f = clamp(f || 0, 0, Math.max(0, this.items.length - 1)); this.inn.innerHTML = ''; this.els = {}; this.paint(); };
  Grid.prototype.paint = function () {
    var n = this.items.length, cols = this.cols, fr = Math.floor(this.f / cols), rows = Math.ceil(n / cols);
    var sr = Math.max(0, Math.min(fr, rows - (this.vis - 1)));
    if (PTR.hov && this.sr != null && fr >= this.sr && fr < this.sr + this.vis) { sr = this.sr; }
    this.sr = sr;
    var a = Math.max(0, (sr - 1) * cols), b = Math.min(n - 1, (sr + this.vis + 1) * cols - 1), k, self = this;
    for (k in this.els) { if (this.els.hasOwnProperty(k) && (k < a || k > b)) { this.inn.removeChild(this.els[k]); delete this.els[k]; } }
    for (k = a; k <= b; k++) {
      var e = this.els[k];
      if (!e) {
        e = this.cellFn(this.items[k], k);
        e.style.left = ((k % cols) * this.cw) + 'px'; e.style.top = (Math.floor(k / cols) * this.ch) + 'px';
        (function (i) { e._h = function () { if (self.onHover) { self.onHover(i); } }; e._a = function () { if (self.onHover) { self.onHover(i); } if (self.onOk) { self.onOk(i); } }; }(k));
        this.inn.appendChild(e); this.els[k] = e;
      }
      togC(e, 'f', this.active && k === this.f);
    }
    setTf(this.inn, 'translate3d(0,' + (-sr * this.ch) + 'px,0)');
  };
  Grid.prototype.key = function (k) {
    var n = this.items.length, c = this.cols, f = this.f;
    if (!n) { return false; }
    if (k === K.L) { if (f % c === 0) { return false; } f--; }
    else if (k === K.R) { if (f % c === c - 1 || f >= n - 1) { return f >= n - 1 ? true : false; } f++; }
    else if (k === K.U) { if (f < c) { return false; } f -= c; }
    else if (k === K.D) { if (f + c >= n) { if (Math.floor(f / c) < Math.floor((n - 1) / c)) { f = n - 1; } else { return true; } } else { f += c; } }
    else { return false; }
    this.f = f; this.paint(); if (this.onMove) { this.onMove(f); } return true;
  };
  function gcell(it) {
    var e = mk('div', 'gcell');
    e.innerHTML = cardHtml(it, { prog: (it.t === 'movie' ? progOf(it) : 0) }) + '<div class="gt">' + esc(titleOf(it.name)) + '</div>';
    return e;
  }

  /* ================= inicio de sesion ================= */
  var loginBack = null;
  function normHost(h) {
    h = trim(h);
    var mh = /^(https?:\/\/[^\/?#\s]+)/i.exec(h);
    if (mh) { return mh[1]; }
    if (h) { return 'http://' + h.replace(/[\/?#].*$/, ''); }
    return '';
  }
  function openSplash(msg) {
    show('sLogin');
    $('sLogin').innerHTML = '<div class="lgBox" style="top:400px;left:510px;text-align:center"><div class="lgLogo" style="text-align:center"><img src="logo.png" alt="YarcoTV"></div><div class="lgS" id="splMsg">' + esc(msg) + '</div></div>';
    SCR = { key: function (k) { if (k === K.BACK) { exitAsk(); } return true; } };
  }
  function openLogin(msg, back) {
    loginBack = back || null;
    show('sLogin');
    var s = $('sLogin');
    s.innerHTML = '<div class="lgBox"><div class="lgLogo"><img src="logo.png" alt="YarcoTV"></div>' +
      '<div class="lgT">Inicia sesión</div><div class="lgS">Escribe los datos de tu proveedor, o pega el enlace completo en Servidor.</div>' +
      '<div class="lbl">Servidor</div><input id="iH" class="inp" type="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="http://servidor.com:8080">' +
      '<div class="lbl">Usuario</div><input id="iU" class="inp" type="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false">' +
      '<div class="lbl">Contraseña</div><input id="iP" class="inp" type="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false">' +
      '<div class="lgBtns" id="lgB">' + btnHtml('', 'Entrar', 'pri') + btnHtml('', 'Usar el celular') + '</div>' +
      '<div class="lgMsg" id="lgMsg">' + esc(msg || '') + '</div></div>' +
      '<div class="lgSide"><div class="lgST">Cuentas guardadas</div><div id="lgSaved"></div></div>';
    var iH = $('iH'), iU = $('iU'), iP = $('iP'), bs = $('lgB').querySelectorAll('.btn'), rows = [[iH], [iU], [iP], [bs[0], bs[1]]];
    var fl = new FL(rows, 0, 0), side = [], zone = 'f', sf = 0;
    function inpAct(el) { el._a = function () { try { el.focus(); } catch (e) {} }; el._enter = function () { fl.key(K.D); }; }
    inpAct(iH); inpAct(iU); inpAct(iP);
    bs[0]._a = function () { doLogin({ host: iH.value, user: iU.value, pass: iP.value }); };
    bs[1]._a = function () { openPhone(); };
    var sv = $('lgSaved'), i, list = [];
    for (i = 0; i < accts.length && list.length < 6; i++) { list.push({ a: accts[i], l: accts[i].user, s: accts[i].host.replace(/^https?:\/\//, '') }); }
    for (i = 0; i < m3uLists.length && list.length < 7; i++) { list.push({ a: { m3u: m3uLists[i].url, name: m3uLists[i].name }, l: m3uLists[i].name || 'Lista M3U', s: 'Lista M3U' }); }
    if (!list.length) { sv.innerHTML = '<div class="lgS">Aún no hay cuentas guardadas.</div>'; }
    for (i = 0; i < list.length; i++) {
      var e = mk('div', 'acc', esc(list[i].l) + '<span>' + esc(list[i].s) + '</span>');
      (function (x, j) { e._a = function () { doLogin(x.a); }; e._h = function () { zone = 's'; sf = j; paint(); }; }(list[i], i));
      sv.appendChild(e); side.push(e);
    }
    function paint() {
      if (zone === 'f') { fl.paint(); } else { var r, c; for (r = 0; r < rows.length; r++) { for (c = 0; c < rows[r].length; c++) { remC(rows[r][c], 'f'); } } }
      for (var j = 0; j < side.length; j++) { togC(side[j], 'f', zone === 's' && j === sf); }
    }
    var oldH = fl.paint; fl.paint = function () { zone = 'f'; oldH.call(fl); for (var j = 0; j < side.length; j++) { remC(side[j], 'f'); } };
    for (var r = 0; r < rows.length; r++) { for (var c = 0; c < rows[r].length; c++) { (function (el, ri, ci) { el._h = function () { fl.r = ri; fl.c = ci; fl.paint(); }; }(rows[r][c], r, c)); } }
    if (accts.length) { iH.value = accts[0].host; iU.value = accts[0].user; iP.value = accts[0].pass; }
    fl.r = list.length && !msg ? 3 : 0; paint();
    if (list.length && msg) { zone = 's'; sf = 0; paint(); }
    SCR = {
      key: function (k) {
        if (k === K.BACK) { if (loginBack) { loginBack(); } else { exitAsk(); } return true; }
        if (zone === 's') {
          if (k === K.U && sf > 0) { sf--; } else if (k === K.D && sf < side.length - 1) { sf++; } else if (k === K.L) { zone = 'f'; }
          else if (k === K.OK) { side[sf]._a(); return true; }
          paint(); return true;
        }
        if (k === K.R && side.length && !fl.key(k)) { zone = 's'; sf = Math.min(sf, side.length - 1); paint(); return true; }
        return fl.key(k) || true;
      }
    };
  }
  function loginMsg(t) { var m = $('lgMsg'); if (m) { m.textContent = t; } else { openLogin(t); } }
  function doLogin(a) {
    if (a.m3u) {
      var mu = /[?&]username=([^&\s]+)/.exec(a.m3u), mp = /[?&]password=([^&\s]+)/.exec(a.m3u);
      if (mu && mp) { a = { host: normHost(a.m3u), user: decodeURIComponent(mu[1]), pass: decodeURIComponent(mp[1]) }; }
      else { loginMsg('Abriendo la lista…'); connectM3u(a, afterLogin, function (e) { loginMsg('No se pudo abrir la lista: ' + e); }); return; }
    }
    var raw = String(a.host || ''), mu2 = /[?&]username=([^&\s]+)/.exec(raw), mp2 = /[?&]password=([^&\s]+)/.exec(raw);
    if (mu2 && !trim(a.user)) { a.user = decodeURIComponent(mu2[1]); }
    if (mp2 && !trim(a.pass)) { a.pass = decodeURIComponent(mp2[1]); }
    a = { host: normHost(a.host), user: trim(a.user), pass: trim(a.pass) };
    if (!a.host || !a.user || !a.pass) { loginMsg('Completa servidor, usuario y contraseña.'); return; }
    loginMsg('Conectando…');
    connect(a, afterLogin, function (e) { loginMsg(e); });
  }
  function resetData() { CACHE = {}; CACHEL = []; PEND = {}; INFO = {}; INFOL = []; IDX = null; IDXB = null; EPG = {}; XS = {}; HOME = { r: 0, c: {} }; VIEWID = 'home'; }
  function connect(a, ok, fail) {
    acct = { host: a.host, user: a.user, pass: a.pass }; M3U = null;
    getJSON(apiUrl(''), 25000, function (d) {
      var ui = d && d.user_info;
      if (!ui) { acct = null; fail('Ese servidor no respondió como Xtream. Revisa el servidor y el puerto.'); return; }
      if (String(ui.auth) !== '1') { acct = null; fail('Usuario o contraseña incorrectos.'); return; }
      if (ui.status && ui.status !== 'Active') { acct = null; fail('La cuenta no está activa (' + ui.status + ').'); return; }
      userInfo = ui;
      var out = [{ host: acct.host, user: acct.user, pass: acct.pass }], i;
      for (i = 0; i < accts.length; i++) { if (!(accts[i].host === acct.host && accts[i].user === acct.user)) { out.push(accts[i]); } }
      accts = out.slice(0, 20); LS.set('tl_accts', accts);
      resetData(); log('cuenta conectada, formatos: ' + (ui.allowed_output_formats || []).join(','));
      ok();
    }, function (e) { acct = null; fail('No se pudo conectar (' + e + '). Revisa el internet de la TV y el servidor.'); });
  }
  function connectM3u(a, ok, fail) {
    xhr(a.m3u, 180000, function (t) {
      var d = m3uParse(t); t = null;
      if (!d.live.cats.length && !d.movie.cats.length) { fail('la lista está vacía o no es M3U'); return; }
      acct = { m3u: a.m3u, name: a.name || 'Lista M3U', host: 'm3u' }; M3U = d; userInfo = null;
      var o = [{ name: acct.name, url: a.m3u }], i; for (i = 0; i < m3uLists.length; i++) { if (m3uLists[i].url !== a.m3u) { o.push(m3uLists[i]); } }
      m3uLists = o.slice(0, 10); LS.set('rt_m3u', m3uLists);
      resetData(); ok();
    }, fail);
  }
  function afterLogin() { loadProfiles(); openProfiles(false); }

  /* ---------- cuenta desde el celular (codigo QR, servicio de la TV) ---------- */
  function drawQR(cv, text) {
    var q = new RTQR(-1, 1); q.addData(text); q.make();
    var n = q.getModuleCount(), quiet = 3, tot = n + quiet * 2, px = Math.floor(cv.width / tot), off = Math.floor((cv.width - px * tot) / 2), g = cv.getContext('2d'), r, c;
    g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = '#000';
    for (r = 0; r < n; r++) { for (c = 0; c < n; c++) { if (q.isDark(r, c)) { g.fillRect(off + (c + quiet) * px, off + (r + quiet) * px, px, px); } } }
  }
  function openPhone() {
    var pop = $('pop'), box = mk('div', 'pbox');
    box.style.top = '90px'; box.style.paddingBottom = '40px';
    box.innerHTML = '<div class="pT">Usar el celular</div><div class="pD">Conecta el celular al mismo WiFi que la TV, escanea el código y escribe tus datos. Pulsa ATRÁS para cerrar.</div>' +
      '<div class="pQr"><canvas width="380" height="380"></canvas></div><div class="pU"></div><div class="pD" style="text-align:center" id="qrSt">Preparando…</div>';
    pop.innerHTML = ''; pop.appendChild(box); pop.style.display = 'block';
    var br = null, st = box.querySelector('#qrSt'), h = {
      key: function (k) { if (k === K.BACK) { h.close(); } return true; },
      close: function () { if (br) { try { br.cancel(); } catch (e) {} br = null; } var i = OVER.indexOf(h); if (i >= 0) { OVER.splice(i, 1); } pop.style.display = 'none'; pop.innerHTML = ''; }
    };
    OVER.push(h);
    if (typeof PalmServiceBridge === 'undefined') { st.textContent = 'Esta función solo está disponible en la TV.'; return; }
    br = luna('luna://com.yarcotv.app.service/start', { subscribe: true }, function (r) {
      if (!r || r.returnValue === false) { st.textContent = 'No se pudo iniciar: ' + ((r && r.errorText) || 'servicio no disponible'); return; }
      if (r.url) { try { drawQR(box.querySelector('canvas'), r.url); } catch (e) {} box.querySelector('.pU').textContent = r.url; st.textContent = 'Esperando los datos del celular…'; }
      else if (r.ip === '') { st.textContent = 'La TV no tiene conexión de red.'; }
      if (r.data) {
        h.close();
        if (r.data.kind === 'm3u') { doLogin({ m3u: r.data.url, name: r.data.name }); }
        else { if (!$('lgMsg')) { openLogin('', loginBack); } doLogin({ host: r.data.host, user: r.data.user, pass: r.data.pass }); }
      }
    });
  }

  /* ================= perfiles ================= */
  function openProfiles(force) {
    loadProfiles();
    if (profiles.length === 1 && !force) { useProfile(profiles[0]); enterMain('home'); return; }
    show('sProf');
    var s = $('sProf'), i, els = [];
    s.innerHTML = '<div class="pfT">¿Quién está viendo?</div><div class="pfRow"></div><div class="pfHint">Los perfiles se administran en Ajustes</div>';
    var row = s.querySelector('.pfRow'), last = LS.get('yv_lastprof', ''), f = 0;
    for (i = 0; i < profiles.length; i++) {
      var p = profiles[i], e = mk('div', 'pf', '<div class="pfA" style="background:' + esc(p.color || COLORS[0]) + '">' + esc(String(p.name || '?').charAt(0).toUpperCase()) + '</div><div class="pfN">' + esc(p.name) + (p.kids ? ' (niños)' : '') + '</div>');
      row.appendChild(e); els.push(e); if (p.id === last) { f = i; }
    }
    var add = mk('div', 'pf pfAdd', '<div class="pfA">+</div><div class="pfN">Agregar</div>'); row.appendChild(add); els.push(add);
    function paint() { for (var j = 0; j < els.length; j++) { togC(els[j], 'f', j === f); } }
    function act() {
      if (f === profiles.length) { addProfile(); openProfiles(true); return; }
      useProfile(profiles[f]); enterMain('home');
    }
    for (i = 0; i < els.length; i++) { (function (j) { els[j]._h = function () { f = j; paint(); }; els[j]._a = function () { f = j; act(); }; }(i)); }
    paint();
    SCR = { key: function (k) {
      if (k === K.L && f > 0) { f--; } else if (k === K.R && f < els.length - 1) { f++; } else if (k === K.OK) { act(); return true; }
      else if (k === K.BACK) { if (prof) { enterMain(VIEWID); } else { exitAsk(); } return true; }
      paint(); return true;
    } };
  }
  function addProfile() {
    var n = profiles.length + 1, id = 'p' + now();
    profiles.push({ id: id, name: 'Perfil ' + n, color: COLORS[(n - 1) % COLORS.length], kids: false }); saveProfiles();
    return profiles[profiles.length - 1];
  }
  function askText(title, val, cb) {
    var pop = $('pop'), box = mk('div', 'pbox');
    box.innerHTML = '<div class="pT">' + esc(title) + '</div><div style="padding:10px 44px 10px 44px"><input class="inp" type="text" style="width:712px" autocomplete="off" spellcheck="false"></div>' +
      '<div class="pD" style="margin-top:14px">OK para escribir · OK otra vez para guardar · ATRÁS para cancelar</div>';
    pop.innerHTML = ''; pop.appendChild(box); pop.style.display = 'block';
    var inp = box.querySelector('input'); inp.value = val || ''; addC(inp, 'f');
    var h = {
      key: function (k) { if (k === K.BACK) { h.close(); } else if (k === K.OK) { if (inp._typed) { h.close(); cb(trim(inp.value)); } else { inp._typed = true; try { inp.focus(); } catch (e) {} } } return true; },
      close: function () { try { inp.blur(); } catch (e) {} var i = OVER.indexOf(h); if (i >= 0) { OVER.splice(i, 1); } pop.style.display = 'none'; pop.innerHTML = ''; }
    };
    inp._enter = function () { h.close(); cb(trim(inp.value)); };
    inp._a = function () { h.key(K.OK); };
    OVER.push(h);
  }
  function profilesMenu() {
    var items = [], i;
    for (i = 0; i < profiles.length; i++) { (function (p) { items.push({ l: p.name + (p.kids ? ' (niños)' : ''), v: p === prof ? 'En uso' : '', sel: p === prof, a: function () { profileEdit(p); } }); }(profiles[i])); }
    items.push({ l: '+ Agregar perfil', a: function () { var p = addProfile(); profileEdit(p); } });
    items.push({ l: 'Cambiar de perfil', a: function () { openProfiles(true); } });
    menu('Perfiles', 'Cada perfil tiene su propia lista y su historial.', items);
  }
  function profileEdit(p) {
    menu(p.name, null, [
      { l: 'Usar este perfil', a: function () { useProfile(p); resetData(); enterMain('home'); } },
      { l: 'Cambiar el nombre', a: function () { askText('Nombre del perfil', p.name, function (v) { if (v) { p.name = v.slice(0, 20); saveProfiles(); } profilesMenu(); }); } },
      { l: 'Perfil infantil', v: p.kids ? 'Sí' : 'No', a: function () { p.kids = !p.kids; saveProfiles(); if (p === prof) { resetData(); enterMain('settings'); } profileEdit(p); } },
      { l: 'Cambiar el color', a: function () { var i = COLORS.indexOf(p.color); p.color = COLORS[(i + 1) % COLORS.length]; saveProfiles(); toast('Color cambiado'); profileEdit(p); } },
      { l: 'Eliminar este perfil', a: function () {
        if (profiles.length < 2) { toast('Debe quedar al menos un perfil'); return; }
        confirmBox('¿Eliminar ' + p.name + '?', 'Se borran su lista y su historial.', 'Eliminar', 'Cancelar', function () {
          var i = profiles.indexOf(p); profiles.splice(i, 1); saveProfiles(); LS.del('rt_fav_' + p.id); LS.del('rt_hist_' + p.id);
          if (p === prof) { openProfiles(true); } else { profilesMenu(); }
        });
      } }
    ], { onBack: profilesMenu });
  }

  /* ================= pantalla principal: menu lateral y vistas ================= */
  var NAV = [['search', 'Buscar', IC.search], ['home', 'Inicio', IC.home], ['live', 'TV en vivo', IC.tv], ['movie', 'Películas', IC.movie],
    ['series', 'Series', IC.series], ['mylist', 'Mi lista', IC.list], ['settings', 'Ajustes', IC.gear]];
  var VIEW = null, VIEWID = 'home', navOpen = false, navF = 1, VIEWS = {}, XS = {}, HOME = { r: 0, c: {} };
  var MAIN = { key: function (k) { if (navOpen) { return navKey(k); } if (VIEW && VIEW.key && VIEW.key(k)) { return true; } if (k === K.BACK || k === K.L) { navShow(true); } return true; } };
  function enterMain(view) {
    show('sMain'); SCR = MAIN;
    if (!$('nav').firstChild) { buildNav(); }
    navShow(false);
    openView(view || VIEWID || 'home');
  }
  function buildNav() {
    var n = $('nav'), i, h = '<div class="navLogo"><img src="logo.png" alt=""></div><div class="navIn">';
    for (i = 0; i < NAV.length; i++) { h += '<div class="ni"><div class="nic">' + NAV[i][2] + '</div><div class="nl">' + esc(NAV[i][1]) + '</div></div>'; }
    n.innerHTML = h + '</div>';
    var els = n.querySelectorAll('.ni');
    for (i = 0; i < els.length; i++) { (function (j) { els[j]._h = function () { if (!navOpen) { navShow(true); } navF = j; paintNav(); }; els[j]._a = function () { navF = j; navKey(K.OK); }; }(i)); }
  }
  function paintNav() {
    var els = $('nav').querySelectorAll('.ni'), i;
    for (i = 0; i < els.length; i++) { togC(els[i], 'sel', NAV[i][0] === VIEWID); togC(els[i], 'f', navOpen && i === navF); }
  }
  function navShow(on) {
    navOpen = on; togC($('sMain'), 'navOn', on);
    if (on) { for (var i = 0; i < NAV.length; i++) { if (NAV[i][0] === VIEWID) { navF = i; } } }
    if (VIEW && VIEW.blur) { VIEW.blur(on); }
    paintNav();
  }
  function navKey(k) {
    if (k === K.U && navF > 0) { navF--; paintNav(); }
    else if (k === K.D && navF < NAV.length - 1) { navF++; paintNav(); }
    else if (k === K.OK || k === K.R) { var id = NAV[navF][0]; navShow(false); if (id !== VIEWID) { openView(id); } }
    else if (k === K.BACK) { if (VIEWID !== 'home') { navShow(false); openView('home'); } else { exitAsk(); } }
    return true;
  }
  function openView(id) {
    if (VIEW && VIEW.leave) { VIEW.leave(); }
    VIEWID = id; var vw = $('vw'); vw.innerHTML = ''; VIEW = null;
    VIEW = VIEWS[id](vw) || {};
    paintNav();
  }
  function exitAsk() {
    confirmBox('¿Salir de YarcoTV?', null, 'Salir', 'Cancelar', function () {
      try { if (window.PalmSystem && window.PalmSystem.platformBack) { window.PalmSystem.platformBack(); return; } } catch (e) {}
      try { window.close(); } catch (e2) {}
    });
  }

  /* ---------- Inicio: portada grande y filas (como Netflix) ---------- */
  var ROWH = 400, CW = 224;
  function contList() {
    var o = [], i;
    for (i = 0; i < hist.length && o.length < 20; i++) {
      var h = hist[i];
      if (h.t === 'movie' && getPos(h) > 0) { o.push(h); } else if (h.t === 'series') { o.push(h); } else if (h.t === 'url' && !h.live && getPos(h) > 0) { o.push(h); }
    }
    return o;
  }
  VIEWS.home = function (vw) {
    vw.innerHTML = '<div class="hero"><div class="hbg"></div><div class="hbg"></div><div class="hshL"></div><div class="hshB"></div>' +
      '<div class="hinfo"><div class="hkind"></div><div class="htitle cl2"></div><div class="hmeta"></div><div class="hplot cl3"></div></div></div>' +
      '<div class="rows"><div class="rowsIn tf"></div></div>';
    var rowsIn = vw.querySelector('.rowsIn'), bgs = vw.querySelectorAll('.hbg'), bgi = 0, rows = [], dead = false, hT = 0, hT2 = 0, heroIt = null, blurred = false;
    var cw = contList();
    if (cw.length) { rows.push({ key: 'cont', t: 'Continuar viendo', items: cw, cont: true }); }
    if (favs.length) { rows.push({ key: 'fav', t: 'Mi lista', items: favs.slice(0, 40) }); }
    function catRow(kind, c) { return { key: kind + ':' + c.id, t: c.name, sub: kind === 'series' ? 'Series' : '', load: function (cb) { getItems(kind, c.id, function (l) { cb(l.slice(0, 40)); }, function () { cb([]); }); } }; }
    var pend = 2, mc = [], sc = [];
    function built() {
      if (dead) { return; }
      var i = 0, j = 0, n = 0;
      while ((i < mc.length || j < sc.length) && n < 16) {
        if (i < mc.length && i < 10) { rows.push(catRow('movie', mc[i])); n++; } i++;
        if (j < sc.length && (i % 2 === 0) && j < 6) { rows.push(catRow('series', sc[j])); n++; j++; }
        if (i >= 10 && j >= Math.min(6, sc.length)) { break; }
      }
      if (!rows.length) { rowsIn.innerHTML = '<div class="rowE" style="top:40px">No hay contenido en esta cuenta.</div>'; return; }
      HOME.r = clamp(HOME.r, 0, rows.length - 1);
      render(); focusHero();
    }
    getCats('movie', function (c) { mc = c; if (--pend === 0) { built(); } }, function () { if (--pend === 0) { built(); } });
    getCats('series', function (c) { sc = c; if (--pend === 0) { built(); } }, function () { if (--pend === 0) { built(); } });
    if (rows.length) { render(); focusHero(); }

    function rowEl(R, idx) {
      var e = mk('div', 'row'); e.style.top = (idx * ROWH) + 'px';
      e.innerHTML = '<div class="rowT">' + esc(R.t) + (R.sub ? '<span>' + esc(R.sub) + '</span>' : '') + '</div><div class="rowS"><div class="strip tf"></div></div>';
      R.el = e; R.strip = e.querySelector('.strip'); R.cards = {};
      var pl = mk('div', 'pdl l'), pr = mk('div', 'pdl r');
      pl._a = function () { pageRow(R, -1); }; pr._a = function () { pageRow(R, 1); };
      e.appendChild(pl); e.appendChild(pr);
      if (R.f == null) { R.f = HOME.c[R.key] || 0; }
      if (!R.items) {
        R.strip.innerHTML = '<div class="rowE">Cargando…</div>';
        if (!R.loading) { R.loading = true; R.load(function (l) { R.items = l; R.loading = false; if (dead) { return; } if (R.el) { R.strip.innerHTML = ''; R.cards = {}; paintRow(R, rows.indexOf(R) === HOME.r); } if (rows.indexOf(R) === HOME.r) { focusHero(); } }); }
      } else { paintRow(R, idx === HOME.r); }
      return e;
    }
    function paintRow(R, focused) {
      if (!R.items || !R.strip) { return; }
      var n = R.items.length, k;
      if (!n) { R.strip.innerHTML = '<div class="rowE">' + (R.loading ? 'Cargando…' : 'No hay títulos en esta categoría') + '</div>'; return; }
      R.f = clamp(R.f, 0, n - 1);
      var sc2 = Math.min(R.f, Math.max(0, n - 7));
      if (PTR.hov && R.sc != null && R.f >= R.sc && R.f < R.sc + 7) { sc2 = R.sc; }
      R.sc = sc2; var a = Math.max(0, sc2 - 2), b = Math.min(n - 1, sc2 + 9);
      for (k in R.cards) { if (R.cards.hasOwnProperty(k) && (k < a || k > b)) { R.strip.removeChild(R.cards[k]); delete R.cards[k]; } }
      for (k = a; k <= b; k++) {
        var c = R.cards[k];
        if (!c) {
          var it = R.items[k], opt = {};
          if (R.cont) { opt.prog = it.t === 'series' ? 0 : progOf(it); if (it.t === 'series') { var le = LS.get('yt_last_' + it.id, null); if (le) { opt.badge = 'T' + le.s + ':E' + le.e; } } }
          var w = mk('div', '', cardHtml(it, opt)); c = w.firstChild; c.style.left = (k * CW) + 'px';
          (function (R2, i2) { c._h = function () { var ri = rows.indexOf(R2); if (ri !== HOME.r) { HOME.r = ri; render(); } R2.f = i2; paintRow(R2, true); focusHero(); }; c._a = function () { c._h(); openIt(R2, i2); }; }(R, k));
          R.strip.appendChild(c); R.cards[k] = c;
        }
        togC(c, 'f', focused && !blurred && k === R.f);
      }
      setTf(R.strip, 'translate3d(' + (-sc2 * CW) + 'px,0,0)');
      HOME.c[R.key] = R.f;
    }
    function render() {
      if (!PTR.hov || HOME.top == null || HOME.r < HOME.top || HOME.r > HOME.top + 1) { HOME.top = HOME.r; }
      var a = Math.max(0, HOME.top - 1), b = Math.min(rows.length - 1, HOME.top + 2), i;
      for (i = 0; i < rows.length; i++) {
        var R = rows[i];
        if (i < a || i > b) { if (R.el) { rowsIn.removeChild(R.el); R.el = null; R.strip = null; R.cards = {}; } continue; }
        if (!R.el) { rowsIn.appendChild(rowEl(R, i)); } else { paintRow(R, i === HOME.r); }
      }
      setTf(rowsIn, 'translate3d(0,' + (-HOME.top * ROWH) + 'px,0)');
    }
    /* flechas de la fila (puntero): pasa una pagina de caratulas sin mover el resto */
    function pageRow(R, d) {
      if (!R.items || !R.items.length) { return; }
      var n = R.items.length, sc = R.sc || 0, nsc = clamp(sc + d * 6, 0, Math.max(0, n - 7)), ri = rows.indexOf(R), o = PTR.hov;
      if (nsc === sc) { return; }
      R.sc = nsc; R.f = d > 0 ? nsc : Math.min(n - 1, nsc + 6);
      PTR.hov = true;
      try { if (ri !== HOME.r) { HOME.r = ri; render(); } paintRow(R, true); focusHero(); } finally { PTR.hov = o; }
    }
    function curIt() { var R = rows[HOME.r]; return R && R.items && R.items.length ? R.items[clamp(R.f || 0, 0, R.items.length - 1)] : null; }
    function focusHero() {
      var it = curIt(); if (!it || it === heroIt) { return; }
      heroIt = it; clearTimeout(hT); clearTimeout(hT2);
      hT = setTimeout(function () { heroText(it, null); }, 90);
      hT2 = setTimeout(function () { heroDeep(it); }, 650);
    }
    function heroText(it, info) {
      if (dead || it !== heroIt) { return; }
      var q = vw.querySelector('.hinfo');
      q.querySelector('.hkind').textContent = kindLabel(it);
      q.querySelector('.htitle').textContent = titleOf(it.t === 'episode' && it.ser ? it.ser.name : it.name);
      var m = { year: (info && info.year) || it.year || yearOf(it.name), rating: (info && info.rating) || it.rating, dur: info && info.dur, genre: (info && info.genre) || it.genre, q: qOf(info) };
      q.querySelector('.hmeta').innerHTML = isLiveIt(it) ? 'Canal en vivo' : metaHtml(m);
      var pl = (info && info.plot) || it.plot || '';
      if (!pl && it.t === 'series' && !info) { pl = ''; }
      q.querySelector('.hplot').textContent = pl;
      if (it.t === 'series' && it.backdrop) { heroBg(img(it.backdrop, 'bg'), false); }
      else if (isLiveIt(it)) { heroBg('', false); }
      else if (info) { heroBg(info.backdrop ? img(info.backdrop, 'bg') : img(it.icon, 'card'), !info.backdrop); }
    }
    function heroDeep(it) {
      if (dead || it !== heroIt) { return; }
      if (it.t === 'movie' && !acct.m3u) { vodInfo(it.id, function (o) { heroText(it, o); }, function () { heroText(it, { backdrop: '' }); }); }
      else if (it.t === 'series' && !it.plot && !acct.m3u) { seriesInfo(it, function (o) { heroText(it, o); }, function () {}); }
      else if (it.t === 'series' && !it.backdrop) { heroBg(img(it.icon, 'card'), true); }
      else if (it.t === 'url' && !it.live) { heroBg(img(it.icon, 'card'), true); }
    }
    function heroBg(u, poster) {
      var cur = bgs[bgi];
      if (cur._u === u) { return; }
      bgi = 1 - bgi; var nx = bgs[bgi];
      nx._u = u; togC(nx, 'pst', !!poster);
      if (u) { nx.style.backgroundImage = cssUrl(u); addC(nx, 'on'); } else { remC(nx, 'on'); }
      remC(cur, 'on'); cur._u = '';
      setTimeout(function () { if (!cur.classList.contains('on')) { cur.style.backgroundImage = 'none'; } }, 600);
    }
    function openIt(R, i) {
      var it = R.items[i];
      if (R.cont) { if (it.t === 'series') { resumeSeries(it); } else { playVod(it, [it], 0, getPos(it)); } return; }
      openItem(it, R.items, i);
    }
    return {
      key: function (k) {
        var R = rows[HOME.r]; if (!R) { return false; }
        var n = R.items ? R.items.length : 0;
        if (k === K.U) { if (HOME.r > 0) { HOME.r--; render(); focusHero(); } return true; }
        if (k === K.D) { if (HOME.r < rows.length - 1) { HOME.r++; render(); focusHero(); } return true; }
        if (k === K.L) { if ((R.f || 0) > 0) { R.f--; paintRow(R, true); focusHero(); return true; } return false; }
        if (k === K.R) { if ((R.f || 0) < n - 1) { R.f++; paintRow(R, true); focusHero(); } return true; }
        if (k === K.OK && n) { openIt(R, R.f || 0); return true; }
        if ((k === K.PLAY || k === K.PP) && n) { var it = R.items[R.f || 0]; if (it.t === 'movie' || it.t === 'url') { playVod(it, [it], 0, getPos(it)); return true; } openIt(R, R.f || 0); return true; }
        return false;
      },
      blur: function (b) { blurred = b; var R = rows[HOME.r]; if (R) { paintRow(R, true); } },
      leave: function () { dead = true; clearTimeout(hT); clearTimeout(hT2); }
    };
  };
  function openItem(it, list, idx) {
    if (isLiveIt(it)) { playLive(it, list, idx); return; }
    if (it.t === 'movie' || it.t === 'series') { openDetail(it); return; }
    if (it.t === 'url') { playVod(it, [it], 0, getPos(it)); return; }
    if (it.t === 'episode') { playVod(it, list, idx, getPos(it)); }
  }

  /* ---------- Peliculas / Series / TV en vivo: categorias a la izquierda ---------- */
  var CATH = 74;
  function explorer(vw, kind) {
    var live = kind === 'live', label = live ? 'TV en vivo' : (kind === 'movie' ? 'Películas' : 'Series');
    var st = XS[kind] || (XS[kind] = { ci: 0, sel: -1, gi: 0, zone: 'cats' });
    vw.innerHTML = '<div class="xT">' + esc(label) + '<span></span></div><div class="cats"><div class="catsIn tf"></div></div>' +
      (live ? '<div class="chs"><div class="chsIn tf"></div></div>' : '<div class="grid"><div class="gridIn tf"></div></div>');
    var catsIn = vw.querySelector('.catsIn'), sub = vw.querySelector('.xT span'), cats = [], cels = [], dead = false, ldT = 0, items = [], blurred = false, epT = 0;
    var G = null, CH = null;
    if (live) { CH = new ChList(vw.querySelector('.chsIn')); } else {
      G = new Grid(vw.querySelector('.gridIn'), 6, 216, 356, gcell, 3);
      G.onOk = function (i) { st.gi = i; openItem(items[i], items, i); };
      G.onHover = function (i) { st.zone = 'grid'; st.gi = i; G.f = i; G.active = true; paintCats(); G.paint(); };
    }
    if (CH) {
      CH.onOk = function (i) { st.gi = i; playLive(items[i], items, i); };
      CH.onHover = function (i) { st.zone = 'grid'; st.gi = i; CH.f = i; CH.active = true; paintCats(); CH.paint(); epgSoon(); };
    }
    var GG = G || CH;
    getCats(kind, function (c) {
      if (dead) { return; }
      cats = c;
      if (!cats.length) { sub.textContent = ''; vw.querySelector(live ? '.chsIn' : '.gridIn').innerHTML = '<div class="gEmpty">No hay categorías disponibles.</div>'; return; }
      st.ci = clamp(st.ci, 0, cats.length - 1);
      for (var i = 0; i < cats.length; i++) {
        var e = mk('div', 'cat', esc(cats[i].name)); e.style.top = (i * CATH) + 'px';
        (function (j) { e._h = function () { st.zone = 'cats'; st.ci = j; paintCats(); GG.active = false; GG.paint(); loadSoon(); }; e._a = function () { e._h(); loadCat(j, true); }; }(i));
        catsIn.appendChild(e); cels.push(e);
      }
      paintCats();
      loadCat(st.sel >= 0 ? clamp(st.sel, 0, cats.length - 1) : st.ci, false, st.gi);
    }, function (e) { if (!dead) { vw.querySelector(live ? '.chsIn' : '.gridIn').innerHTML = '<div class="gEmpty">No se pudieron cargar las categorías (' + esc(e) + ').<br>Pulsa OK para reintentar.</div>'; } });
    function paintCats() {
      for (var i = 0; i < cels.length; i++) { togC(cels[i], 'sel', i === st.sel); togC(cels[i], 'f', !blurred && st.zone === 'cats' && i === st.ci); }
      var top = clamp(st.ci - 5, 0, Math.max(0, cats.length - 12));
      if (PTR.hov && st.catTop != null && st.ci >= st.catTop && st.ci < st.catTop + 12) { top = st.catTop; }
      st.catTop = top;
      setTf(catsIn, 'translate3d(0,' + (-top * CATH) + 'px,0)');
    }
    function loadSoon() { clearTimeout(ldT); ldT = setTimeout(function () { if (st.ci !== st.sel) { loadCat(st.ci, false); } }, 450); }
    function loadCat(ci, focusGrid, gi) {
      if (!cats[ci]) { return; }
      st.sel = ci; paintCats();
      var c = cats[ci];
      sub.textContent = c.name;
      if (GG.inn) { GG.set([]); }
      vw.querySelector(live ? '.chsIn' : '.gridIn').innerHTML = '<div class="gEmpty">Cargando…</div>';
      getItems(kind, c.id, function (l) {
        if (dead || st.sel !== ci) { return; }
        items = l; GG.inn.innerHTML = '';
        sub.textContent = c.name + '   ·   ' + l.length + (live ? ' canales' : ' títulos');
        GG.active = st.zone === 'grid' && !blurred;
        GG.set(l, gi || 0); st.gi = GG.f;
        if (!l.length) { GG.inn.innerHTML = '<div class="gEmpty">No hay nada en esta categoría.</div>'; if (st.zone === 'grid') { st.zone = 'cats'; paintCats(); } return; }
        if (focusGrid) { st.zone = 'grid'; GG.active = true; paintCats(); GG.paint(); }
        if (live) { epgSoon(); }
      }, function (e) { if (!dead && st.sel === ci) { GG.inn.innerHTML = '<div class="gEmpty">No se pudo cargar (' + esc(e) + '). Pulsa OK para reintentar.</div>'; st.sel = -1; } });
    }
    function epgSoon() {
      clearTimeout(epT);
      if (!live || !items.length) { return; }
      var it = items[st.gi], i0 = st.gi;
      epT = setTimeout(function () { epgShort(it, function (l) { if (dead || !CH) { return; } it._epg = epgLine(l); CH.refresh(i0); }); }, 650);
    }
    return {
      key: function (k) {
        if (!cats.length) { if (k === K.OK) { openView(kind); return true; } return false; }
        if (st.zone === 'cats') {
          if (k === K.U && st.ci > 0) { st.ci--; paintCats(); loadSoon(); return true; }
          if (k === K.D && st.ci < cats.length - 1) { st.ci++; paintCats(); loadSoon(); return true; }
          if (k === K.U || k === K.D) { return true; }
          if (k === K.R || k === K.OK) {
            if (st.sel !== st.ci) { loadCat(st.ci, true); return true; }
            if (items.length) { st.zone = 'grid'; GG.active = true; paintCats(); GG.paint(); if (live) { epgSoon(); } }
            return true;
          }
          return false;
        }
        if (k === K.BACK || (k === K.L && GG.f % (GG.cols || 1) === 0)) { st.zone = 'cats'; st.ci = st.sel >= 0 ? st.sel : st.ci; GG.active = false; GG.paint(); paintCats(); return true; }
        if (GG.key(k)) { st.gi = GG.f; if (live) { epgSoon(); } return true; }
        if (k === K.OK && items.length) { st.gi = GG.f; GG.onOk(GG.f); return true; }
        if ((k === K.YEL || k === K.GREEN || k === K.BLUE || k === K.RED) && items.length) {
          var it = items[GG.f]; toggleFav(it); if (CH) { CH.refresh(GG.f); } return true;
        }
        if ((k === K.PLAY || k === K.PP) && items.length && !live && kind === 'movie') { var m = items[GG.f]; playVod(m, [m], 0, getPos(m)); return true; }
        return k === K.U || k === K.D || k === K.R;
      },
      blur: function (b) { blurred = b; paintCats(); GG.active = !b && st.zone === 'grid'; GG.paint(); },
      leave: function () { dead = true; clearTimeout(ldT); clearTimeout(epT); }
    };
  }
  /* lista de canales (filas) */
  function ChList(inner) { this.inn = inner; this.cols = 1; this.items = []; this.f = 0; this.els = {}; this.active = false; }
  ChList.prototype.set = function (items, f) { this.sr = null; this.items = items || []; this.f = clamp(f || 0, 0, Math.max(0, this.items.length - 1)); this.inn.innerHTML = ''; this.els = {}; this.paint(); };
  ChList.prototype.row = function (it, i) {
    var e = mk('div', 'ch' + (isFav(it) ? ' fav' : ''));
    var ic = img(it.icon, 'card');
    e.innerHTML = '<div class="cn">' + esc(it.num || (i + 1)) + '</div><div class="cl">' + (ic ? '<div style="background-image:' + esc(cssUrl(ic)) + '"></div>' : '') + '</div>' +
      '<div class="cnm">' + esc(it.name) + '</div><div class="cep">' + esc(it._epg || '') + '</div><div class="cst">' + IC.star + '</div>';
    return e;
  };
  ChList.prototype.paint = function () {
    var n = this.items.length, RH = 112, vis = 8, sr = clamp(this.f - 3, 0, Math.max(0, n - vis)), k, self = this;
    if (PTR.hov && this.sr != null && this.f >= this.sr && this.f < this.sr + vis) { sr = this.sr; }
    this.sr = sr; var a = Math.max(0, sr - 2), b = Math.min(n - 1, sr + vis + 2);
    for (k in this.els) { if (this.els.hasOwnProperty(k) && (k < a || k > b)) { this.inn.removeChild(this.els[k]); delete this.els[k]; } }
    for (k = a; k <= b; k++) {
      var e = this.els[k];
      if (!e) {
        e = this.row(this.items[k], k); e.style.top = (k * RH) + 'px';
        (function (i) { e._h = function () { if (self.onHover) { self.onHover(i); } }; e._a = function () { if (self.onHover) { self.onHover(i); } if (self.onOk) { self.onOk(i); } }; }(k));
        this.inn.appendChild(e); this.els[k] = e;
      }
      togC(e, 'f', this.active && k === this.f);
    }
    setTf(this.inn, 'translate3d(0,' + (-sr * RH) + 'px,0)');
  };
  ChList.prototype.refresh = function (i) {
    var e = this.els[i]; if (!e) { return; }
    var it = this.items[i]; togC(e, 'fav', isFav(it));
    var ep = e.querySelector('.cep'); if (ep) { ep.textContent = it._epg || ''; }
  };
  ChList.prototype.key = function (k) {
    var n = this.items.length; if (!n) { return false; }
    if (k === K.U) { if (this.f === 0) { return true; } this.f--; }
    else if (k === K.D) { if (this.f >= n - 1) { return true; } this.f++; }
    else if (k === K.CHU) { this.f = Math.max(0, this.f - 8); }
    else if (k === K.CHD) { this.f = Math.min(n - 1, this.f + 8); }
    else { return false; }
    this.paint(); return true;
  };
  VIEWS.movie = function (vw) { return explorer(vw, 'movie'); };
  VIEWS.series = function (vw) { return explorer(vw, 'series'); };
  VIEWS.live = function (vw) { return explorer(vw, 'live'); };

  /* ---------- Mi lista ---------- */
  VIEWS.mylist = function (vw) {
    vw.innerHTML = '<div class="xT">Mi lista<span></span></div><div class="grid sGrid"><div class="gridIn tf"></div></div>';
    var G = new Grid(vw.querySelector('.gridIn'), 7, 248, 356, gcell, 3), blurred = false;
    vw.querySelector('.xT span').textContent = favs.length ? favs.length + ' títulos' : '';
    G.onOk = function (i) { openItem(favs[i], favs, i); };
    G.onHover = function (i) { G.f = i; G.active = true; G.paint(); };
    G.active = true; G.set(favs.slice(), XS.fav || 0);
    if (!favs.length) { G.inn.innerHTML = '<div class="gEmpty">Tu lista está vacía.<br>Agrega películas y series desde su ficha (botón Mi lista), o canales con el botón amarillo.</div>'; }
    return {
      key: function (k) {
        if (!favs.length) { return false; }
        if (G.key(k)) { XS.fav = G.f; return true; }
        if (k === K.OK) { XS.fav = G.f; G.onOk(G.f); return true; }
        if (k === K.YEL || k === K.RED) { toggleFav(favs[G.f]); openView('mylist'); return true; }
        return k === K.U || k === K.D || k === K.R;
      },
      blur: function (b) { blurred = b; G.active = !b; G.paint(); }
    };
  };

  /* ---------- Buscar ---------- */
  VIEWS.search = function (vw) {
    vw.innerHTML = '<div class="sBox"><input class="inp" type="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="Títulos, series o canales"><div class="sHint">OK para escribir</div></div>' +
      '<div class="grid sGrid"><div class="gridIn tf"></div></div>';
    var inp = vw.querySelector('input'), hint = vw.querySelector('.sHint'), G = new Grid(vw.querySelector('.gridIn'), 7, 248, 356, gcell, 3);
    var zone = 'inp', res = [], qT = 0, dead = false, blurred = false, st = XS.search || (XS.search = { q: '', f: 0 });
    G.onOk = function (i) { st.f = i; openItem(res[i], res, i); };
    G.onHover = function (i) { zone = 'grid'; G.f = i; G.active = true; paint(); };
    function paint() { togC(inp, 'f', !blurred && zone === 'inp'); G.active = !blurred && zone === 'grid'; G.paint(); }
    function msg(t) { G.set([]); G.inn.innerHTML = '<div class="gEmpty">' + t + '</div>'; }
    function run(q) {
      st.q = q;
      if (!trim(q)) { res = []; msg('Escribe el nombre de una película, serie o canal.'); return; }
      if (!IDX) { msg('Preparando la búsqueda…'); buildIndex(function (t) { if (!dead) { msg(esc(t)); } }, function () { if (!dead) { run(st.q); } }); return; }
      res = searchIdx(q);
      if (!res.length) { msg('No se encontró «' + esc(q) + '».'); return; }
      G.set(res, st.f || 0); st.f = G.f;
    }
    inp.value = st.q;
    inp.addEventListener('input', function () { clearTimeout(qT); qT = setTimeout(function () { st.f = 0; run(inp.value); }, 450); }, false);
    inp.addEventListener('focus', function () { hint.textContent = 'Escribe y pulsa OK'; }, false);
    inp.addEventListener('blur', function () { hint.textContent = 'OK para escribir'; }, false);
    inp._enter = function () { clearTimeout(qT); st.f = 0; run(inp.value); if (res.length) { zone = 'grid'; paint(); } };
    inp._a = function () { zone = 'inp'; paint(); try { inp.focus(); } catch (e) {} };
    inp._h = function () { zone = 'inp'; paint(); };
    run(st.q);
    if (!IDX) { buildIndex(function () {}, function () {}); }
    if (st.q && res.length) { zone = 'grid'; }
    paint();
    return {
      key: function (k) {
        if (zone === 'inp') {
          if (k === K.OK) { inp._a(); return true; }
          if (k === K.D && res.length) { zone = 'grid'; paint(); return true; }
          return k === K.U || k === K.R || k === K.D;
        }
        if (G.key(k)) { st.f = G.f; return true; }
        if (k === K.U) { zone = 'inp'; paint(); return true; }
        if (k === K.OK && res.length) { G.onOk(G.f); return true; }
        if (k === K.BACK) { zone = 'inp'; paint(); return true; }
        return k === K.D || k === K.R;
      },
      blur: function (b) { blurred = b; paint(); },
      leave: function () { dead = true; clearTimeout(qT); try { inp.blur(); } catch (e) {} }
    };
  };

  /* ---------- Ajustes ---------- */
  function modeName(m) { return m === 'fluido' ? 'Siempre modo fluido' : (m === 'normal' ? 'Siempre modo normal' : 'Automático (recomendado)'); }
  function fmtName(m) { return m === 'm3u8' ? 'HLS (m3u8)' : (m === 'ts' ? 'TS' : 'Automático (recomendado)'); }
  function expTx() { var e = userInfo && parseInt(userInfo.exp_date, 10); if (!e) { return ''; } var d = new Date(e * 1000); return 'vence ' + pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear(); }
  VIEWS.settings = function (vw) {
    vw.innerHTML = '<div class="xT">Ajustes</div><div class="stL"></div><div class="stInfo"></div>';
    var L = vw.querySelector('.stL'), rows = [], blurred = false;
    var defs = [
      { l: 'Cuenta', v: function () { return acct ? (acct.m3u ? acct.name : acct.user + '   ·   ' + expTx()) : ''; }, a: accountMenu },
      { l: 'Perfil', v: function () { return prof ? prof.name + (prof.kids ? ' (niños)' : '') : ''; }, a: profilesMenu },
      { l: 'Películas y series', v: function () { return modeName(LS.get('yv_mode', 'auto')); }, a: function () {
        var cur = LS.get('yv_mode', 'auto');
        menu('Películas y series', 'Automático: en tu TV usa el modo fluido (más estable) y pasa solo al modo normal cuando eliges subtítulos. Si un modo no carga, prueba el otro solo.', [
          { l: modeName('auto'), sel: cur === 'auto', a: function () { LS.set('yv_mode', 'auto'); refresh(); } },
          { l: modeName('fluido'), sel: cur === 'fluido', a: function () { LS.set('yv_mode', 'fluido'); refresh(); } },
          { l: modeName('normal'), sel: cur === 'normal', a: function () { LS.set('yv_mode', 'normal'); refresh(); } }]);
      } },
      { l: 'Canales en vivo', v: function () { return fmtName(LS.get('yv_livefmt', 'auto')); }, a: function () {
        var cur = LS.get('yv_livefmt', 'auto');
        menu('Formato de los canales', 'Automático prueba HLS y, si el canal no abre, TS; y recuerda el que funcionó.', [
          { l: fmtName('auto'), sel: cur === 'auto', a: function () { LS.set('yv_livefmt', 'auto'); refresh(); } },
          { l: fmtName('m3u8'), sel: cur === 'm3u8', a: function () { LS.set('yv_livefmt', 'm3u8'); refresh(); } },
          { l: fmtName('ts'), sel: cur === 'ts', a: function () { LS.set('yv_livefmt', 'ts'); refresh(); } }]);
      } },
      { l: 'Buscar actualizaciones', v: function () { return 'Versión ' + VERSION; }, a: function () { checkUpdate(true); } },
      { l: 'Volver a la versión anterior', v: function () { return OLD_VER; }, a: function () {
        confirmBox('¿Volver a la versión ' + OLD_VER + '?', 'Se instala la versión anterior de YarcoTV. Desde ahí puedes volver a esta cuando quieras con "Instalar ahora".', 'Volver a ' + OLD_VER, 'Cancelar', function () { downloadUpdate({ version: OLD_VER }, OLD_BASE); });
      } },
      { l: 'Diagnóstico', v: function () { return ''; }, a: diagShow }
    ];
    var fl;
    function build() {
      L.innerHTML = ''; rows = [];
      for (var i = 0; i < defs.length; i++) {
        var e = mk('div', 'st', esc(defs[i].l) + '<span>' + esc(defs[i].v()) + '</span>');
        e._a = defs[i].a; L.appendChild(e); rows.push([e]);
      }
      var r0 = fl ? fl.r : 0; fl = new FL(rows, r0, 0);
      if (!blurred) { fl.paint(); }
      vw.querySelector('.stInfo').textContent = 'YarcoTV ' + VERSION + '   ·   webOS ' + (webosMajor() || '?') + '   ·   servicio de la TV: ' + (PX.ok ? 'listo' : PX.why) + '   ·   modo fluido: ' + (flAvail() ? 'listo' : (PX.ff || 'no disponible'));
    }
    function refresh() { build(); }
    build();
    return {
      key: function (k) { if (k === K.L) { return false; } return fl.key(k) || k === K.U || k === K.D || k === K.R; },
      blur: function (b) { blurred = b; if (b) { for (var i = 0; i < rows.length; i++) { remC(rows[i][0], 'f'); } } else { fl.paint(); } }
    };
  };
  function accountMenu() {
    var items = [];
    if (userInfo) {
      items.push({ l: 'Usuario', v: userInfo.username || acct.user, a: function () {} , keep: true });
      items.push({ l: 'Vencimiento', v: expTx().replace('vence ', '') || 'sin fecha', keep: true, a: function () {} });
      items.push({ l: 'Conexiones', v: (userInfo.active_cons || 0) + ' de ' + (userInfo.max_connections || '?'), keep: true, a: function () {} });
    }
    var i;
    for (i = 0; i < accts.length; i++) {
      (function (a) { if (acct && a.host === acct.host && a.user === acct.user) { return; } items.push({ l: 'Cambiar a ' + a.user, v: a.host.replace(/^https?:\/\//, ''), a: function () { openSplash('Conectando…'); connect(a, afterLogin, function (e) { openLogin(e); }); } }); }(accts[i]));
    }
    items.push({ l: '+ Agregar otra cuenta', a: function () { openLogin('', function () { enterMain('settings'); }); } });
    items.push({ l: 'Olvidar esta cuenta', a: function () {
      confirmBox('¿Olvidar esta cuenta?', 'Se quita de la lista de cuentas guardadas de la TV.', 'Olvidar', 'Cancelar', function () {
        var o = [], j; for (j = 0; j < accts.length; j++) { if (!(acct && accts[j].host === acct.host && accts[j].user === acct.user)) { o.push(accts[j]); } }
        accts = o; LS.set('tl_accts', accts); acct = null; openLogin('');
      });
    } });
    menu('Cuenta', null, items);
  }
  function diagShow() {
    var d = devInfo(), pop = $('pop'), box = mk('div', 'pbox');
    box.style.left = '260px'; box.style.width = '1400px'; box.style.top = '80px';
    var head = 'YarcoTV ' + VERSION + ' · webOS ' + (webosMajor() || '?') + ' · ' + (d.modelName || '') + ' · pantalla ' + (window.innerWidth + 'x' + window.innerHeight) +
      '\nservicio: ' + (PX.ok ? 'listo v' + PX.ver : PX.why) + ' · fluido: ' + (PX.ff || '?') + ' · modo: ' + LS.get('yv_mode', 'auto') + ' · canales: ' + LS.get('yv_livefmt', 'auto') + (isLegacy() ? ' · TV antigua' : '') + '\n\n';
    box.innerHTML = '<div class="pT">Diagnóstico</div><div class="pLog"></div><div class="pD" style="margin-top:16px">ATRÁS para cerrar</div>';
    box.querySelector('.pLog').textContent = head + LOG.slice(-18).join('\n');
    pop.innerHTML = ''; pop.appendChild(box); pop.style.display = 'block';
    var h = { key: function (k) { if (k === K.BACK || k === K.OK) { h.close(); } return true; }, close: function () { var i = OVER.indexOf(h); if (i >= 0) { OVER.splice(i, 1); } pop.style.display = 'none'; pop.innerHTML = ''; } };
    OVER.push(h);
  }

  /* ================= ficha de pelicula o serie ================= */
  var DET = null;
  function openDetail(it, keep) {
    if (!keep || !DET || DET.it !== it) { DET = { it: it, zone: 'btn', bi: 0, si: -1, ei: 0, info: null }; }
    show('sDet'); SCR = DETS;
    var s = $('sDet'), ser = it.t === 'series';
    s.innerHTML = '<div class="dbg"></div><div class="dshL"></div><div class="dshB"></div><div class="dinfo"><div class="dkind">' + kindLabel(it) + '</div>' +
      '<div class="dtitle cl2"></div><div class="dmeta"></div><div class="dplot ' + (ser ? 'cl3' : 'cl5') + '"></div>' + (ser ? '' : '<div class="dcast cl2"></div>') +
      '<div class="dbtns"></div>' + (ser ? '' : '<div class="dpos"></div>') + '</div>' +
      (ser ? '<div class="seas"><div class="seasIn tf"></div></div><div class="eps"><div class="strip tf"></div></div><div class="dload">Cargando episodios…</div>' : '');
    s.querySelector('.dtitle').textContent = titleOf(it.name);
    s.querySelector('.dmeta').innerHTML = metaHtml({ year: it.year || yearOf(it.name), rating: it.rating, genre: it.genre });
    s.querySelector('.dplot').textContent = it.plot || '';
    if (ser && it.backdrop) { detBg(img(it.backdrop, 'bg'), false); }
    detButtons();
    var me = DET;
    function got(o) {
      if (DET !== me) { return; }
      DET.info = o;
      s.querySelector('.dmeta').innerHTML = metaHtml({ year: o.year || it.year || yearOf(it.name), rating: o.rating || it.rating, dur: ser ? 0 : o.dur, genre: o.genre || it.genre, q: qOf(o) });
      s.querySelector('.dplot').textContent = o.plot || it.plot || '';
      var cast = s.querySelector('.dcast'); if (cast) { cast.textContent = (o.director ? 'Dirección: ' + o.director + (o.cast ? '   ·   ' : '') : '') + (o.cast ? 'Reparto: ' + o.cast : ''); }
      if (o.backdrop) { detBg(img(o.backdrop, 'bg'), false); } else if (!it.backdrop) { detBg(img(o.poster || it.icon, 'card'), true); }
      if (ser) { seasonsInit(); }
      detButtons();
    }
    if (acct.m3u) { got({}); return; }
    if (ser) { seriesInfo(it, got, function (e) { if (DET === me) { var dl = s.querySelector('.dload'); if (dl) { dl.textContent = 'No se pudieron cargar los episodios (' + e + '). Pulsa OK para reintentar.'; } DET.err = true; } }); }
    else { vodInfo(it.id, got, function () { got({}); }); }
  }
  function detBg(u, poster) {
    var b = $('sDet').querySelector('.dbg'); if (!b || !u) { return; }
    togC(b, 'pst', !!poster); b.style.backgroundImage = cssUrl(u);
    setTimeout(function () { addC(b, 'on'); }, 30);
  }
  function serLast(it) { return LS.get('yt_last_' + it.id, null); }
  function epFind(o, s, e) { var l = o.eps[String(s)]; if (!l) { return -1; } for (var i = 0; i < l.length; i++) { if (l[i].epnum === e) { return i; } } return -1; }
  function detButtons() {
    var s = $('sDet'), it = DET.it, box = s.querySelector('.dbtns'), b = [], h = '';
    if (it.t === 'series') {
      var o = DET.info, last = serLast(it), lab = 'Reproducir';
      if (o && o.seasons && o.seasons.length) {
        if (last && epFind(o, last.s, last.e) >= 0) { lab = (getPos(o.eps[String(last.s)][epFind(o, last.s, last.e)]) > 0 ? 'Continuar ' : 'Reproducir ') + 'T' + last.s + ':E' + last.e; }
        else { lab = 'Reproducir T' + o.seasons[0] + ':E' + (o.eps[o.seasons[0]][0].epnum || 1); }
      }
      h += btnHtml(IC.play, lab, 'pri'); b.push(function () { resumeSeries(it); });
    } else {
      var p = getPos(it);
      h += btnHtml(IC.play, p > 0 ? 'Continuar desde ' + fmtTime(p) : 'Reproducir', 'pri'); b.push(function () { playVod(it, [it], 0, getPos(it)); });
      if (p > 0) { h += btnHtml(IC.restart, 'Desde el inicio'); b.push(function () { playVod(it, [it], 0, 0); }); }
      var pos = s.querySelector('.dpos'), d = (DET.info && DET.info.dur) || getDur(it);
      if (pos) { pos.innerHTML = (p > 0 && d > 0) ? '<span class="pr"><div style="width:' + Math.round(clamp(p / d, 0, 1) * 100) + '%"></div></span>Quedan ' + esc(fmtDur(Math.max(60, d - p))) : ''; }
    }
    h += btnHtml(isFav(it) ? IC.check : IC.plus, 'Mi lista'); b.push(function () { toggleFav(it); detButtons(); });
    box.innerHTML = h;
    var els = box.querySelectorAll('.btn'), i;
    for (i = 0; i < els.length; i++) { (function (j) { els[j]._a = b[j]; els[j]._h = function () { DET.zone = 'btn'; DET.bi = j; detPaint(); }; }(i)); }
    DET.btns = els; DET.bi = clamp(DET.bi, 0, els.length - 1);
    detPaint();
  }
  function seasonsInit() {
    var s = $('sDet'), o = DET.info, si = s.querySelector('.seasIn'), dl = s.querySelector('.dload');
    if (!o || !o.seasons || !o.seasons.length) { if (dl) { dl.textContent = 'Esta serie aún no tiene episodios.'; } return; }
    if (dl) { dl.parentNode.removeChild(dl); }
    if (DET.si < 0) { var last = serLast(DET.it), k = last ? o.seasons.indexOf(String(last.s)) : -1; DET.si = k >= 0 ? k : 0; if (k >= 0) { DET.ei = Math.max(0, epFind(o, last.s, last.e)); } }
    var h = '', i;
    for (i = 0; i < o.seasons.length; i++) { h += '<div class="sea">Temporada ' + esc(o.seasons[i]) + '</div>'; }
    si.innerHTML = h;
    var els = si.querySelectorAll('.sea');
    for (i = 0; i < els.length; i++) { (function (j) { els[j]._h = function () { DET.zone = 'sea'; if (DET.si !== j) { DET.si = j; DET.ei = 0; epsRender(); } detPaint(); }; els[j]._a = els[j]._h; }(i)); }
    DET.seas = els; epsRender();
  }
  var EW = 424;
  function epsList() { var o = DET.info; return o && o.seasons ? o.eps[o.seasons[DET.si]] || [] : []; }
  function epsRender() {
    var s = $('sDet'), st = s.querySelector('.eps .strip'); if (!st) { return; }
    st.innerHTML = ''; DET.epEls = {}; epsPaint();
  }
  function epsPaint() {
    var s = $('sDet'), st = s.querySelector('.eps .strip'); if (!st) { return; }
    var l = epsList(), n = l.length, k; DET.ei = clamp(DET.ei, 0, Math.max(0, n - 1));
    var sc = Math.min(DET.ei, Math.max(0, n - 4));
    if (PTR.hov && DET.epSc != null && DET.ei >= DET.epSc && DET.ei < DET.epSc + 4) { sc = DET.epSc; }
    DET.epSc = sc; var a = Math.max(0, sc - 2), b = Math.min(n - 1, sc + 6);
    for (k in DET.epEls) { if (DET.epEls.hasOwnProperty(k) && (k < a || k > b)) { st.removeChild(DET.epEls[k]); delete DET.epEls[k]; } }
    for (k = a; k <= b; k++) {
      var e = DET.epEls[k];
      if (!e) {
        var ep = l[k], u = img(ep.icon || (ep.ser && ep.ser.backdrop), ep.icon ? 'ep' : 'bg'), pr = progOf(ep);
        e = mk('div', 'ep', '<div class="eth"><div class="en">' + esc(ep.epnum || (k + 1)) + '</div>' + (u ? '<div class="im" style="background-image:' + esc(cssUrl(u)) + '"></div>' : '') +
          (pr ? '<div class="pr"><div style="width:' + Math.round(pr * 100) + '%"></div></div>' : '') + '</div>' +
          '<div class="et">' + esc((ep.epnum ? ep.epnum + '. ' : '') + (epTitle(ep) || 'Episodio ' + (k + 1))) + '</div><div class="ed">' + esc(ep.dur ? fmtDur(ep.dur) : '') + '</div>');
        e.style.left = (k * EW) + 'px';
        (function (j) { e._h = function () { DET.zone = 'eps'; DET.ei = j; detPaint(); }; e._a = function () { DET.ei = j; playEp(j); }; }(k));
        st.appendChild(e); DET.epEls[k] = e;
      }
      togC(e, 'f', DET.zone === 'eps' && k === DET.ei);
    }
    setTf(st, 'translate3d(' + (-sc * EW) + 'px,0,0)');
  }
  function epTitle(ep) {
    var t = trim(ep.name || ''), sn = ep.ser ? plain(ep.ser.name).replace(/\s*\(\d{4}\)\s*$/, '') : '';
    if (sn && plain(t).indexOf(sn) === 0) { t = trim(t.slice(sn.length).replace(/^\s*(\(\d{4}\))?\s*[-:·|]?\s*/, '')); }
    t = t.replace(/^s\d+\s*e\d+\s*[-:·|]?\s*/i, '');
    return t;
  }
  function detPaint() {
    var i, s = $('sDet');
    if (DET.btns) { for (i = 0; i < DET.btns.length; i++) { togC(DET.btns[i], 'f', DET.zone === 'btn' && i === DET.bi); } }
    if (DET.seas) {
      for (i = 0; i < DET.seas.length; i++) { togC(DET.seas[i], 'sel', i === DET.si); togC(DET.seas[i], 'f', DET.zone === 'sea' && i === DET.si); }
      var si = s.querySelector('.seasIn'), el = DET.seas[DET.si];
      if (si && el && !PTR.hov) { var x = el.offsetLeft; setTf(si, 'translate3d(' + (-Math.max(0, x - 600)) + 'px,0,0)'); }
    }
    epsPaint();
    var pl = s.querySelector('.dplot');
    if (pl && DET.it.t === 'series') {
      if (DET.zone === 'eps') { var ep = epsList()[DET.ei]; if (ep) { pl.textContent = 'T' + ep.season + ':E' + ep.epnum + '  ' + (epTitle(ep) ? epTitle(ep) + ' — ' : '') + (ep.plot || ''); } }
      else { pl.textContent = (DET.info && DET.info.plot) || DET.it.plot || ''; }
    }
  }
  function playEp(j) { var l = epsList(); if (l[j]) { playVod(l[j], l, j, getPos(l[j])); } }
  function resumeSeries(ser) {
    function go(o) {
      if (!o.seasons || !o.seasons.length) { toast('Esta serie aún no tiene episodios'); return; }
      var last = serLast(ser), s = o.seasons[0], i = 0;
      if (last && epFind(o, last.s, last.e) >= 0) { s = String(last.s); i = epFind(o, last.s, last.e); }
      var l = o.eps[s]; playVod(l[i], l, i, getPos(l[i]));
    }
    if (DET && DET.it === ser && DET.info) { go(DET.info); return; }
    toast('Abriendo…', 1500);
    seriesInfo(ser, go, function (e) { toast('No se pudo abrir la serie (' + e + ')'); });
  }
  var DETS = { key: function (k) {
    var hasS = !!DET.seas;
    if (k === K.BACK) { closeDetail(); return true; }
    if (k === K.OK && DET.err) { openDetail(DET.it); return true; }
    if (DET.zone === 'btn') {
      if (k === K.L && DET.bi > 0) { DET.bi--; } else if (k === K.R && DET.bi < DET.btns.length - 1) { DET.bi++; }
      else if (k === K.D && hasS) { DET.zone = 'sea'; } else if (k === K.OK) { DET.btns[DET.bi]._a(); return true; }
    } else if (DET.zone === 'sea') {
      if (k === K.L && DET.si > 0) { DET.si--; DET.ei = 0; epsRender(); } else if (k === K.R && DET.si < DET.seas.length - 1) { DET.si++; DET.ei = 0; epsRender(); }
      else if (k === K.U) { DET.zone = 'btn'; } else if (k === K.D || k === K.OK) { DET.zone = 'eps'; }
    } else if (DET.zone === 'eps') {
      var n = epsList().length;
      if (k === K.L && DET.ei > 0) { DET.ei--; } else if (k === K.R && DET.ei < n - 1) { DET.ei++; }
      else if (k === K.U) { DET.zone = 'sea'; } else if (k === K.OK || k === K.PLAY || k === K.PP) { playEp(DET.ei); return true; }
    }
    if ((k === K.PLAY || k === K.PP) && DET.zone !== 'eps' && DET.btns) { DET.btns[0]._a(); return true; }
    detPaint(); return true;
  } };
  function closeDetail() {
    $('sDet').innerHTML = ''; DET = null;
    show('sMain'); SCR = MAIN;
    if (!VIEW) { openView(VIEWID); }
  }

  /* =====================================================================
     REPRODUCTOR
     - Un solo <video>. La TV (webOS 2) no informa readyState: todo se decide por eventos y por si el tiempo avanza.
     - Canales: enlace directo del proveedor (HLS o TS; si uno no abre se prueba el otro y se recuerda).
     - Peliculas y series: modo fluido (FFmpeg del servicio de la TV) o normal (directo, o por el proxy para MKV).
       En TV antiguas va primero el fluido. Si un modo no arranca, se prueba otra forma sola, sin quedarse cargando.
     - Idioma y subtitulos: SOLO cambian cuando el usuario elige, y solo en el video que esta viendo.
     ===================================================================== */
  var V = null, P = null, RET = null, lastClear = 0;
  function vEl() {
    if (V) { return V; }
    V = document.createElement('video'); V.id = 'vid'; V.setAttribute('preload', 'auto');
    document.body.insertBefore(V, document.body.firstChild);
    var evs = ['loadedmetadata', 'durationchange', 'canplay', 'playing', 'timeupdate', 'waiting', 'error', 'ended', 'pause', 'play', 'progress', 'seeked'];
    for (var i = 0; i < evs.length; i++) { (function (n) { V.addEventListener(n, function (e) { try { onV(n, e); } catch (er) { log('evento ' + n + ': ' + er); } }, false); }(evs[i])); }
    return V;
  }
  function mine() { return P && P.url && (V.src === P.url || V.currentSrc === P.url); }
  function vClear() {
    if (!V) { return; }
    try { V.pause(); } catch (e) {}
    if (V.getAttribute('src')) { V.removeAttribute('src'); lastClear = now(); }
    try { V.load(); } catch (e2) {}
  }
  function vPlay() { try { var p = V.play(); if (p && p.catch) { p.catch(function () {}); } } catch (e) {} }
  function vSet(url, seq) {
    vClear();
    var wait = Math.max(0, 250 - (now() - lastClear));
    setTimeout(function () {
      if (!P || P.seq !== seq) { return; }
      V.style.display = 'block';
      V.src = url; P.url = V.src;
      try { V.load(); } catch (e) {}
      vPlay();
    }, wait);
  }

  /* ---------- enlaces ---------- */
  function directUrl(it, ext) {
    if (it.t === 'url') { return it.url; }
    var cred = enc(acct.user) + '/' + enc(acct.pass) + '/' + it.id;
    if (it.t === 'live') { return acct.host + '/live/' + cred + '.' + (ext || 'm3u8'); }
    if (it.t === 'movie') { return acct.host + '/movie/' + cred + '.' + (it.ext || 'mp4'); }
    return acct.host + '/series/' + cred + '.' + (it.ext || 'mp4');
  }
  function liveUrl(it, fmt) {
    if (it.t === 'url') { var u = it.url; if (/\.(m3u8|ts)(\?|$)/i.test(u)) { u = u.replace(/\.(m3u8|ts)(\?|$)/i, '.' + fmt + '$2'); } return u; }
    return directUrl(it, fmt);
  }
  function lfKey() { return 'yv_lf_' + (acct ? acct.host : ''); }
  function liveFmt() {
    var m = LS.get('yv_livefmt', 'auto'); if (m === 'm3u8' || m === 'ts') { return m; }
    var r = LS.get(lfKey(), ''); if (r === 'm3u8' || r === 'ts') { return r; }
    var al = (userInfo && userInfo.allowed_output_formats) || [];
    return (al.length && al.indexOf('m3u8') < 0 && al.indexOf('ts') >= 0) ? 'ts' : 'm3u8';
  }
  function isMkv(it) { return /^(mkv|webm)$/i.test(String((P && P.info && P.info.ext) || it.ext || '')); }
  var BAD_OLD = /^(ac3|eac3|e-ac-3|dts|truehd|mlp|opus|vorbis|flac|pcm)/, BAD_OLD_MKV = /^(eac3|e-ac-3|truehd|mlp|opus)/, BAD_NEW = /^(dts|truehd|mlp|opus|vorbis|flac)/;
  function audioBad(it, info) {
    var c = String((info && info.acodec) || it.acodec || '').toLowerCase(); if (!c) { return false; }
    if (!isLegacy()) { return BAD_NEW.test(c); }
    return isMkv(it) ? BAD_OLD_MKV.test(c) : BAD_OLD.test(c);
  }
  function firstMode(it, info) {
    if (isLiveIt(it) || !flAvail()) { return 'normal'; }
    var g = LS.get('yv_mode', 'auto');
    if (g === 'fluido') { return 'fluido'; }
    if (g === 'normal') { return 'normal'; }
    if (isLegacy() || audioBad(it, info)) { return 'fluido'; }
    return 'normal';
  }
  function firstRoute(it) { return (isMkv(it) && PX.ok) ? 'proxy' : 'direct'; }

  /* ---------- entrar y salir de la pantalla del video ---------- */
  var PLS = { key: function (k) { return plKey(k); } };
  function enterPlayer() {
    if (SCR === PLS) { return; }
    RET = { scr: SCR === DETS ? 'det' : 'main', view: VIEWID };
    if (VIEW && VIEW.leave) { VIEW.leave(); } VIEW = null; $('vw').innerHTML = '';
    if (RET.scr === 'det') { $('sDet').innerHTML = ''; }
    while (OVER.length) { OVER[OVER.length - 1].close(); }
    $('pop').style.display = 'none';
    addC($('app'), 'play'); show('sPl'); SCR = PLS;
    vEl();
  }
  function stopCur() {
    clearTimeout(TRK.t); TRK.at = -1; TRK.why = '';
    if (!P) { return; }
    savePos();
    clearTimeout(P.wdT); clearTimeout(P.uiT); clearTimeout(P.scrubT); clearTimeout(P.zapT); clearTimeout(P.nextT);
    P.seq++; P.dead = true;
    if (WT.mid) { try { luna('luna://com.webos.media/unload', { mediaId: WT.mid }, function () {}); } catch (e) {} }
    wtReset(); vClear(); cueReset();
  }
  function exitPlayer() {
    var it = P && P.it, idx = P && P.idx, wasLive = P && P.live;
    stopCur(); P = null; sideClose(); msgHide();
    V.style.display = 'none';
    remC($('app'), 'play');
    if (wasLive && XS.live) { XS.live.gi = idx; }
    if (RET && RET.scr === 'det' && DET) {
      if (it && it.t === 'episode' && DET.info && DET.it.t === 'series' && it.ser && String(it.ser.id) === String(DET.it.id)) {
        var si = DET.info.seasons.indexOf(String(it.season)); if (si >= 0) { DET.si = si; DET.ei = idx; DET.zone = 'eps'; }
      }
      openDetail(DET.it, true);
    } else { enterMain(RET ? RET.view : 'home'); }
  }
  function newP(it, list, idx, live) {
    return { it: it, list: list || [it], idx: idx || 0, live: live, seq: 0, mode: 'normal', route: 'direct', fmt: 'm3u8', a: -1, sk: null, lsub: -1,
      off: 0, dur: 0, opening: null, seekP: null, scrub: null, ui: true, zone: 'bar', bi: 0, tried: {}, stallN: 0, lastCT: -1, progAt: now(),
      posT: 0, flInfo: null, subsInfo: null, fsb: -1, cues: [], cueO: 0, cueT: -1, cueShown: '', info: null, url: '', userPause: false, pauseAt: 0, endN: 0 };
  }
  function savePos() {
    if (!P || P.live || P.opening && !P.played) { return; }
    var c = ct(), d = durOf();
    if (c > 5) { setPos(P.it, c, d); }
  }

  /* ---------- abrir pelicula o episodio ---------- */
  function playVod(it, list, idx, startAt) {
    if (!acct || !it) { return; }
    if (SCR === PLS) { stopCur(); } else { enterPlayer(); }
    msgHide(); sideClose();
    P = newP(it, list, idx, false);
    if (it.t === 'episode' && it.ser) {
      LS.set('yt_last_' + it.ser.id, { s: it.season, e: it.epnum });
      addHist({ t: 'series', id: it.ser.id, name: it.ser.name, icon: it.ser.icon, backdrop: it.ser.backdrop });
      $('plTitle').textContent = titleOf(it.ser.name);
      $('plSub').textContent = 'T' + it.season + ':E' + it.epnum + (epTitle(it) ? '  ·  ' + epTitle(it) : '');
      P.dur = it.dur || 0;
    } else {
      addHist(it);
      $('plTitle').textContent = titleOf(it.name);
      $('plSub').textContent = yearOf(it.name);
    }
    $('plLive').style.display = 'none'; $('plBot').style.display = 'block'; $('plTop').style.display = 'block'; $('plNext').style.display = 'none';
    uiShow(); spin(true, 'Cargando…'); paintBar();
    var me = P, started = false;
    function go(info) {
      if (started || P !== me) { return; } started = true;
      if (info) { P.info = info; if (info.dur > 60) { P.dur = info.dur; } }
      P.mode = firstMode(it, info); P.route = firstRoute(it);
      P.tried[P.mode === 'fluido' ? 'fluido' : P.route] = 1;
      log('abrir ' + it.t + ' ' + (it.ext || '') + ' audio:' + ((info && info.acodec) || it.acodec || '?') + ' -> ' + P.mode + (P.mode === 'normal' ? '/' + P.route : '') + (startAt > 3 ? ' desde ' + fmtTime(startAt) : ''));
      buildBtns();
      openAt(startAt || 0, 'inicio');
    }
    if (it.t === 'movie' && !acct.m3u) { vodInfo(it.id, go, function () { go(null); }); setTimeout(function () { go(INFO['m' + it.id] || null); }, 3500); }
    else { go(null); }
  }

  /* ---------- abrir un canal ---------- */
  function playLive(it, list, idx) {
    if (!acct || !it) { return; }
    if (SCR === PLS) { stopCur(); } else { enterPlayer(); }
    msgHide(); sideClose();
    P = newP(it, list, idx, true);
    $('plTop').style.display = 'none'; $('plBot').style.display = 'none'; $('plNext').style.display = 'none'; $('plLive').style.display = 'block';
    liveStart();
  }
  function liveStart() {
    P.fmt = liveFmt(); P.fmtTried = false; P.stallN = 0; P.tried = {};
    liveInfo(true);
    openAt(0, 'canal');
  }
  function liveInfo(show) {
    var it = P.it, b = $('plLive'), ic = img(it.icon, 'card');
    b.innerHTML = '<div class="lvLogo">' + (ic ? '<div style="background-image:' + esc(cssUrl(ic)) + '"></div>' : '') + '</div>' +
      '<div class="lvNum">' + esc(it.num || (P.idx + 1)) + (isFav(it) ? '   ★' : '') + '</div><div class="lvName">' + esc(it.name) + '</div>' +
      '<div class="lvNow"></div><div class="lvNext"></div><div class="lvHint">▲▼ cambiar canal   ·   OK lista de canales</div>';
    var me = it;
    epgShort(it, function (l) {
      if (!P || P.it !== me || !l) { return; }
      var t = now() / 1000, a = l[0], n = l[1], nw = b.querySelector('.lvNow'), nx = b.querySelector('.lvNext');
      if (a && nw) { var pc = a.s < t ? clamp((t - a.s) / (a.e - a.s), 0, 1) : 0; nw.innerHTML = '<b>' + esc(a.title) + '</b><span class="lvBar"><div style="width:' + Math.round(pc * 100) + '%"></div></span>' + esc(hm(a.s) + ' – ' + hm(a.e)); }
      if (n && nx) { nx.textContent = 'Después: ' + n.title + '  ·  ' + hm(n.s); }
    });
    if (show) { uiShow(); }
  }
  function zap(d) {
    var n = P.list.length; if (n < 2) { return; }
    stopCur(); P.dead = false;
    P.idx = (P.idx + d + n) % n; P.it = P.list[P.idx];
    liveInfo(true); spin(true, '');
    clearTimeout(P.zapT);
    var me = P;
    P.zapT = setTimeout(function () { if (P === me) { liveStart(); } }, 550);
  }

  /* ---------- abrir en un minuto ---------- */
  function openAt(t, why) {
    if (!P) { return; }
    clearTimeout(TRK.t); TRK.at = -1; TRK.why = '';
    P.seq++; var seq = P.seq, it = P.it, url;
    clearTimeout(P.wdT);
    cueReset();
    P.opening = { t: t, at: now(), why: why }; P.gotData = false; P.pst = null; P.stAt = 0; P.played = P.played || false; P.lastCT = -1; P.progAt = now(); P.seekTo = 0; P.seekDone = false; P.seekP = null; P.dead = false;
    msgHide();
    spin(true, why === 'inicio' || why === 'canal' ? 'Cargando…' : (why === 'otra' ? 'Probando otra forma de abrir el video…' : (why === 'reconectar' ? 'Reconectando…' : '')));
    if (P.live) { url = liveUrl(it, P.fmt); P.off = 0; }
    else if (P.mode === 'fluido') {
      P.off = Math.max(0, Math.floor(t));
      url = pxBase() + '/fl?u=' + enc(directUrl(it)) + '&t=' + P.off + '&a=' + (P.a >= 0 ? P.a : 0) + '&f=mp4' + (flSubOk() && P.fsb >= 0 ? '&s=' + P.fsb : '');
    } else {
      P.off = 0; P.seekTo = t > 3 ? t : 0;
      url = P.route === 'proxy' ? pxBase() + '/v?u=' + enc(directUrl(it)) + (isMkv(it) ? '&sk=' + (P.sk == null ? -1 : P.sk) : '') : directUrl(it);
    }
    log((P.live ? 'canal ' + P.fmt : P.mode + (P.mode === 'normal' ? '/' + P.route : '')) + ' (' + why + ')' + (t > 3 ? ' en ' + fmtTime(t) : ''));
    vSet(url, seq);
    wtWatch(seq);
    P.wdT = setTimeout(function () { wd(seq); }, 1000);
    paintBar(); buildBtns();
  }
  /* todo empezo bien */
  function opened() {
    var o = P.opening; P.opening = null; P.played = true; P.progAt = now(); P.okAt = now();
    spin(false);
    log('reproduciendo (' + Math.round((now() - o.at) / 100) / 10 + ' s)');
    if (P.live) { if (LS.get('yv_livefmt', 'auto') === 'auto') { LS.set(lfKey(), P.fmt); } P.uiT2 = setTimeout(function () { if (P && P.live && !sideIsOpen()) { uiHide(); } }, 4000); }
    else { if (P.mode === 'fluido' && P.fsb >= 0 && flSubOk()) { cuePoll(P.seq); } if (P.mode === 'fluido' && !P.flInfo) { flInfoGet(0); } if (isMkv(P.it) && PX.ok && !P.subsInfo) { subsInfoGet(0); } }
    buildBtns();
  }
  /* no arranco: probar otra forma */
  function fail(why) {
    if (!P) { return; }
    var t = P.opening ? P.opening.t : ct();
    log('no abrio: ' + why);
    P.opening = null; P.seekP = null;
    if (P.live) {
      if (!P.fmtTried && LS.get('yv_livefmt', 'auto') === 'auto') { P.fmtTried = true; P.fmt = P.fmt === 'm3u8' ? 'ts' : 'm3u8'; openAt(0, 'otra'); return; }
      spin(false); vClear();
      msgShow('Este canal no abrió', 'El proveedor no entregó la señal. Puede estar caído en este momento. Prueba de nuevo o elige otro canal.',
        [['Reintentar', function () { liveStart(); }], ['Lista de canales', function () { chanSide(); }], ['Volver', exitPlayer]]);
      return;
    }
    if (P.mode === 'normal') {
      var subs = P.sk != null && P.sk >= 0;
      if (P.route === 'direct' && PX.ok && !P.tried.proxy) { P.tried.proxy = 1; P.route = 'proxy'; openAt(t, 'otra'); return; }
      if (P.route === 'proxy' && !P.tried.direct && !subs) { P.tried.direct = 1; P.route = 'direct'; openAt(t, 'otra'); return; }
      if (flAvail() && !P.tried.fluido) {
        P.tried.fluido = 1; P.mode = 'fluido';
        if (subs) { P.sk = null; toast('Esta TV no pudo abrir el video con esos subtítulos. Sigue sin subtítulos.', 6000); }
        openAt(t, 'otra'); return;
      }
    } else if (!P.tried.normal && !P.tried.proxy && !P.tried.direct) {
      P.tried.normal = 1; P.mode = 'normal'; P.route = firstRoute(P.it); P.tried[P.route] = 1; openAt(t, 'otra'); return;
    }
    spin(false); vClear();
    msgShow('No se pudo reproducir', 'El proveedor no entregó este video (' + why + '). Puede estar caído o saturado. Prueba de nuevo en un momento.',
      [['Reintentar', function () { P.tried = {}; P.mode = firstMode(P.it, P.info); P.route = firstRoute(P.it); P.tried[P.mode === 'fluido' ? 'fluido' : P.route] = 1; openAt(t, 'inicio'); }],
        ['Volver', exitPlayer]]);
  }
  /* vigilante: cada segundo mira si el video avanza */
  function wd(seq) {
    if (!P || P.seq !== seq) { return; }
    var t = now();
    if (P.opening) {
      var o = P.opening, el = t - o.at, lim = P.live ? 16000 : (P.mode === 'fluido' ? 42000 : 25000);
      if (!P.live && P.mode === 'normal' && P.route === 'proxy') {
        if (el - (P.stAt || 0) > 2000) { P.stAt = el; xhr(pxBase() + '/state', 1500, function (x) { try { P.pst = JSON.parse(x); } catch (e) {} }, function () {}); }
        if (P.pst && P.pst.dataAgo >= 0 && P.pst.dataAgo < 4000 && el < 70000) { lim = Math.max(lim, el + 3000); }
      }
      if (!P.live && !P.gotData && P.route === 'direct' && P.mode === 'normal' && el > 15000) { fail('el proveedor no envió datos en ' + Math.round(el / 1000) + ' s'); return; }
      if (el > lim) { fail('no empezó en ' + Math.round(el / 1000) + ' s'); return; }
      if (el > 9000) { spinTx(P.live ? 'El canal tarda en responder…' : 'Cargando… puede tardar unos segundos'); }
    } else if (P.seekP) {
      if (t - P.seekP.at > 15000) { var st = P.seekP.t; P.seekP = null; log('salto sin avance: se reabre'); openAt(st, 'salto'); return; }
    } else if (!V.paused && !P.userPause && P.played) {
      if (t - P.progAt > (P.live ? 12000 : 25000)) {
        P.stallN++;
        log('sin avance ' + Math.round((t - P.progAt) / 1000) + ' s (' + P.stallN + ')');
        if (P.live) { if (P.stallN <= 6) { openAt(0, 'reconectar'); } else { fail('el canal se cortó'); } return; }
        if (P.stallN <= 3) { openAt(ct(), 'reconectar'); } else { fail('el video se detuvo'); }
        return;
      }
      if (P.stallN && t - P.progAt < 2000 && t - (P.okAt || 0) > 90000) { P.stallN = 0; }
    }
    P.wdT = setTimeout(function () { wd(seq); }, 1000);
  }
  /* eventos del video */
  function onV(n, e) {
    if (!P || P.dead || !mine()) { return; }
    var c = V.currentTime || 0;
    if (n === 'progress' || n === 'loadedmetadata') { P.gotData = true; }
    if (n === 'loadedmetadata' || n === 'durationchange' || n === 'canplay') { P.gotData = true; applySeek(); if (n === 'durationchange') { paintBar(); } return; }
    if (n === 'timeupdate') {
      if (P.opening) {
        if (P.seekTo && !P.seekDone) { applySeek(); P.lastCT = -1; return; }
        if (P.seekTo && P.seekDone && c < P.seekTo - 40 && !P.seekRetry) { P.seekRetry = true; try { V.currentTime = P.seekTo; } catch (er) {} P.lastCT = -1; return; }
        if (P.lastCT >= 0 && c > P.lastCT + 0.15 && !V.seeking) { opened(); }
        P.lastCT = c; return;
      }
      if (P.seekP) {
        if (Math.abs(c - P.seekP.t) < 25 && P.lastCT >= 0 && c > P.lastCT + 0.1 && !V.seeking) { P.seekP = null; spin(false); }
        P.lastCT = c; return;
      }
      if (c !== P.lastCT) { P.progAt = now(); if (P.spinOn && c > P.lastCT) { spin(false); } }
      P.lastCT = c;
      if (!P.live) {
        if (now() - P.posT > 10000 && ct() > 5) { P.posT = now(); savePos(); }
        if (P.ui) { paintBar(); }
        cuePaint();
        nextCard();
      }
      return;
    }
    if (n === 'waiting') { if (!P.opening && !P.seekP && P.played) { spin(true, ''); } return; }
    if (n === 'playing') { if (!P.opening && !P.seekP) { spin(false); } paintPP(); return; }
    if (n === 'pause' || n === 'play') { paintPP(); return; }
    if (n === 'error') {
      var code = V.error ? V.error.code : 0;
      log('error del video ' + code);
      if (P.opening) { fail('error ' + code); return; }
      if (P.live) { P.stallN++; if (P.stallN <= 6) { openAt(0, 'reconectar'); } else { fail('el canal se cortó'); } return; }
      P.stallN++; if (P.stallN <= 3) { openAt(ct(), 'reconectar'); } else { fail('error ' + code); }
      return;
    }
    if (n === 'ended') { onEnded(); }
  }
  /* modo normal empezando en un minuto: se salta en cuanto la TV conoce el video */
  function applySeek() {
    if (!P.opening || !P.seekTo || P.seekDone) { return; }
    P.seekDone = true;
    try { V.currentTime = P.seekTo; log('salto inicial a ' + fmtTime(P.seekTo)); } catch (e) { P.seekDone = false; }
  }
  function onEnded() {
    if (P.live) { P.stallN++; openAt(0, 'reconectar'); return; }
    var d = durOf(), c = ct();
    if (d > 300 && c < d - 120 && P.endN < 3) { P.endN++; log('terminó antes de tiempo en ' + fmtTime(c) + ': se sigue'); openAt(c, 'reconectar'); return; }
    setPos(P.it, 0, d);
    var nx = nextIt();
    if (P.it.t === 'episode' && P.it.ser) { if (nx) { LS.set('yt_last_' + P.it.ser.id, { s: nx.season, e: nx.epnum }); } }
    if (nx) { nextCount(5); return; }
    if (P.it.t === 'episode' && P.it.ser) { remHist({ t: 'series', id: P.it.ser.id }); } else { remHist(P.it); }
    exitPlayer();
  }

  /* ---------- tiempo, duracion y barra ---------- */
  function ct() {
    if (!P) { return 0; }
    if (P.scrub) { return P.scrub.t; }
    if (P.opening) { return P.opening.t; }
    if (P.seekP) { return P.seekP.t; }
    var c = V ? (V.currentTime || 0) : 0;
    return P.mode === 'fluido' ? P.off + c : c;
  }
  function durOf() {
    if (!P || P.live) { return 0; }
    var d = V ? V.duration : 0;
    if (P.mode === 'normal' && d && isFinite(d) && d > 60) { return d; }
    if (P.dur > 60) { return P.dur; }
    if (P.flInfo && P.flInfo.dur > 60) { return P.flInfo.dur; }
    return getDur(P.it) || 0;
  }
  function paintBar() {
    if (!P || P.live) { return; }
    var d = durOf(), t = ct(), W = 1720, fr = d > 0 ? clamp(t / d, 0, 1) : 0;
    setTf($('plFill'), 'scaleX(' + fr.toFixed(4) + ')');
    setTf($('plKnob'), 'translate3d(' + Math.round(fr * W) + 'px,0,0)');
    var bw = 0;
    if (!P.opening && !P.scrub) { try { var b = V.buffered, off = P.mode === 'fluido' ? P.off : 0; for (var i = 0; i < b.length; i++) { if (b.start(i) + off <= t + 2) { bw = Math.max(bw, b.end(i) + off); } } } catch (e) {} }
    setTf($('plBuf'), 'scaleX(' + (d > 0 ? clamp(bw / d, 0, 1) : 0).toFixed(3) + ')');
    setTx($('plT1'), fmtTime(t));
    setTx($('plT2'), d ? '-' + fmtTime(Math.max(0, d - t)) : '');
    var tip = $('plTip'), bar = $('plBar');
    togC(bar, 'sk', !!P.scrub || (P.ui && P.zone === 'bar'));
    if (P.scrub) { tip.style.display = 'block'; tip.textContent = fmtTime(t); tip.style.left = clamp(Math.round(fr * W) - 100, -40, W - 160) + 'px'; }
    else { tip.style.display = 'none'; }
  }
  function inBuf(t) { try { var b = V.buffered; for (var i = 0; i < b.length; i++) { if (t >= b.start(i) && t <= b.end(i) - 2) { return true; } } } catch (e) {} return false; }
  function seekTo(t) {
    var d = durOf(); t = clamp(t, 0, d > 0 ? Math.max(0, d - 3) : t);
    P.endN = 0;
    if (P.mode === 'fluido' || P.opening) { openAt(t, 'salto'); return; }
    if (inBuf(t)) { try { V.currentTime = t; } catch (e) {} paintBar(); return; }
    P.seekP = { t: t, at: now() }; P.lastCT = -1;
    spin(true, '');
    try { V.currentTime = t; } catch (e2) { P.seekP = null; openAt(t, 'salto'); }
    paintBar();
  }
  /* adelantar / retroceder: cada pulsacion suma; al soltar se va a ese minuto (una sola vez) */
  function scrubStep(dir, big) {
    if (P.live) { return; }
    if (!P.scrub) { P.scrub = { t: ct(), n: 0 }; }
    P.scrub.n++;
    var step = big ? 30 : (P.scrub.n < 4 ? 10 : (P.scrub.n < 10 ? 30 : 60)), d = durOf();
    P.scrub.t = clamp(P.scrub.t + dir * step, 0, d > 0 ? d - 5 : P.scrub.t + dir * step + 1e9);
    paintBar();
    clearTimeout(P.scrubT);
    P.scrubT = setTimeout(scrubCommit, 900);
  }
  function scrubCommit() { if (!P || !P.scrub) { return; } clearTimeout(P.scrubT); var t = P.scrub.t; P.scrub = null; seekTo(t); }
  function togglePlay() {
    if (!P || P.opening) { return; }
    if (V.paused) {
      P.userPause = false;
      if (P.mode === 'fluido' && P.pauseAt && now() - P.pauseAt > 45000) { openAt(ct(), 'reanudar'); }
      else { vPlay(); P.progAt = now(); }
    } else { P.userPause = true; P.pauseAt = now(); try { V.pause(); } catch (e) {} savePos(); }
    paintPP(); uiShow();
  }

  /* ---------- interfaz del reproductor ---------- */
  var plSpinT = 0;
  function spin(on, tx) {
    if (!P) { return; }
    P.spinOn = on; clearTimeout(plSpinT);
    if (on) { $('plSpin').style.display = 'block'; if (tx != null) { spinTx(tx); } }
    else { $('plSpin').style.display = 'none'; }
  }
  function spinTx(t) { setTx($('plSpinTx'), t); }
  function uiShow() {
    if (!P) { return; }
    P.ui = true; remC($('sPl'), 'ui0');
    clearTimeout(P.uiT); clearTimeout(P.uiT2);
    P.uiT = setTimeout(uiAuto, P.live ? 5000 : 5500);
    if (!P.live) { paintBar(); paintBtns(); }
  }
  function uiHide() { if (!P) { return; } P.ui = false; P.zone = 'bar'; addC($('sPl'), 'ui0'); paintBtns(); paintBar(); }
  function uiAuto() {
    if (!P) { return; }
    if (!P.live && (V.paused || P.scrub || P.opening || sideIsOpen() || msgIsOpen())) { P.uiT = setTimeout(uiAuto, 3000); return; }
    if (P.live && sideIsOpen()) { P.uiT = setTimeout(uiAuto, 3000); return; }
    uiHide();
  }
  function nextIt() { return (P && !P.live && P.it.t === 'episode' && P.idx + 1 < P.list.length) ? P.list[P.idx + 1] : null; }
  function buildBtns() {
    if (!P || P.live) { return; }
    var b = [];
    b.push({ id: 'pp', ic: IC.pause, l: 'Pausa', a: togglePlay });
    b.push({ ic: IC.subs, l: 'Audio y subtítulos', a: openTracks });
    if (nextIt()) { b.push({ ic: IC.next, l: 'Siguiente episodio', a: playNext }); }
    if (P.it.t === 'episode' && P.list.length > 1) { b.push({ ic: IC.lines, l: 'Episodios', a: epSide }); }
    if (flAvail()) { b.push({ id: 'fl', ic: IC.bolt, l: 'Modo fluido', a: toggleMode }); }
    b.push({ ic: IC.restart, l: 'Desde el inicio', a: function () { seekTo(0); } });
    P.btns = b;
    var box = $('plBtns'), h = '', i;
    for (i = 0; i < b.length; i++) { h += '<div class="btn"><span class="ic">' + b[i].ic + '</span><span class="bl">' + esc(b[i].l) + '</span></div>'; }
    box.innerHTML = h;
    var els = box.querySelectorAll('.btn');
    for (i = 0; i < els.length; i++) { (function (j) { b[j].el = els[j]; els[j]._h = function () { P.zone = 'btns'; P.bi = j; uiShow(); }; els[j]._a = function () { P.bi = j; b[j].a(); }; }(i)); }
    P.bi = clamp(P.bi, 0, b.length - 1);
    paintPP(); paintBtns();
  }
  function paintBtns() {
    if (!P || !P.btns) { return; }
    for (var i = 0; i < P.btns.length; i++) {
      var x = P.btns[i]; togC(x.el, 'f', P.ui && P.zone === 'btns' && i === P.bi);
      if (x.id === 'fl') { togC(x.el, 'on', P.mode === 'fluido'); }
    }
  }
  function paintPP() {
    if (!P || !P.btns || !P.btns[0] || !P.btns[0].el) { return; }
    var playing = V && !V.paused, e = P.btns[0].el;
    e.querySelector('.ic').innerHTML = playing ? IC.pause : IC.play; e.querySelector('.bl').textContent = playing ? 'Pausa' : 'Reproducir';
  }
  function toggleMode() {
    if (!flAvail()) { toast('El modo fluido no está disponible en esta TV'); return; }
    var t = ct();
    P.mode = P.mode === 'fluido' ? 'normal' : 'fluido'; P.tried = {};
    if (P.mode === 'fluido' && flSubOk() && P.sk != null && P.sk >= 0) { P.fsb = P.sk; }
    if (P.mode === 'normal' && P.fsb >= 0 && isMkv(P.it) && PX.ok) { P.sk = P.fsb; P.fsb = -1; }
    if (P.mode === 'normal') { P.route = firstRoute(P.it); P.tried[P.route] = 1; } else { P.tried.fluido = 1; }
    toast(P.mode === 'fluido' ? 'Modo fluido activado para este video' : 'Modo normal para este video', 3500);
    openAt(t, 'modo');
  }
  function playNext() { var nx = nextIt(); if (!nx) { return; } savePos(); playVod(nx, P.list, P.idx + 1, getPos(nx)); }
  function nextCard() {
    var nc = $('plNext'), nx = nextIt(), d = durOf(), c = ct();
    var on = !!nx && d > 300 && c > d - 45 && !P.scrub && !P.opening;
    if (on && !P.nextOn) { P.nextOn = true; nc.innerHTML = '<div class="nt">Siguiente episodio</div><div class="nn">' + esc('E' + nx.epnum + (epTitle(nx) ? ' · ' + epTitle(nx) : '')) + '</div><div class="nh">OK para verlo ahora</div>'; nc.style.display = 'block'; }
    else if (!on && P.nextOn && !P.nextCount) { P.nextOn = false; nc.style.display = 'none'; }
  }
  function nextCount(n) {
    var nc = $('plNext'), nx = nextIt(); if (!nx) { return; }
    P.nextOn = true; P.nextCount = true; nc.style.display = 'block';
    nc.innerHTML = '<div class="nt">Siguiente episodio en ' + n + '</div><div class="nn">' + esc('E' + nx.epnum + (epTitle(nx) ? ' · ' + epTitle(nx) : '')) + '</div><div class="nh">OK para verlo ahora · ATRÁS para salir</div>';
    clearTimeout(P.nextT);
    P.nextT = setTimeout(function () { if (!P) { return; } if (n <= 1) { playNext(); } else { nextCount(n - 1); } }, 1000);
  }

  /* ---------- mensaje de error ---------- */
  var MSG = null;
  function msgShow(t, d, btns) {
    var m = $('plMsg'), h = '<div class="mt">' + esc(t) + '</div><div class="md">' + esc(d) + '</div><div class="mb">', i;
    for (i = 0; i < btns.length; i++) { h += btnHtml('', btns[i][0], i === 0 ? 'pri' : ''); }
    m.innerHTML = h + '</div>'; m.style.display = 'block';
    var els = m.querySelectorAll('.btn');
    MSG = { f: 0, els: els, btns: btns };
    for (i = 0; i < els.length; i++) { (function (j) { els[j]._h = function () { MSG.f = j; msgPaint(); }; els[j]._a = function () { var b = MSG.btns[j]; msgHide(); b[1](); }; }(i)); }
    msgPaint(); uiShow();
  }
  function msgPaint() { for (var i = 0; i < MSG.els.length; i++) { togC(MSG.els[i], 'f', i === MSG.f); } }
  function msgHide() { MSG = null; var m = $('plMsg'); if (m) { m.style.display = 'none'; m.innerHTML = ''; } }
  function msgIsOpen() { return !!MSG; }

  /* ---------- teclas del reproductor ---------- */
  function plKey(k) {
    if (!P) { return true; }
    if (MSG) {
      if (k === K.L && MSG.f > 0) { MSG.f--; msgPaint(); } else if (k === K.R && MSG.f < MSG.els.length - 1) { MSG.f++; msgPaint(); }
      else if (k === K.OK) { var b = MSG.btns[MSG.f]; msgHide(); b[1](); }
      else if (k === K.BACK) { msgHide(); exitPlayer(); }
      return true;
    }
    if (SIDE) { SIDE.key(k); return true; }
    if (k === K.STOP) { exitPlayer(); return true; }
    if (P.live) { return liveKey(k); }
    if (P.nextCount) {
      if (k === K.OK) { clearTimeout(P.nextT); playNext(); return true; }
      if (k === K.BACK) { clearTimeout(P.nextT); exitPlayer(); return true; }
    }
    if (k === K.PLAY) { if (V.paused) { togglePlay(); } return true; }
    if (k === K.PAUSE) { if (!V.paused) { togglePlay(); } return true; }
    if (k === K.PP) { togglePlay(); return true; }
    if (k === K.FF || k === K.RW) { uiShow(); P.zone = 'bar'; scrubStep(k === K.FF ? 1 : -1, true); return true; }
    if (k === K.BACK) {
      if (P.scrub) { clearTimeout(P.scrubT); P.scrub = null; paintBar(); return true; }
      if (P.ui && !P.opening) { uiHide(); return true; }
      exitPlayer(); return true;
    }
    if (!P.ui) {
      if (k === K.OK && P.nextOn && nextIt()) { playNext(); return true; }
      if (k === K.L || k === K.R || k === K.U || k === K.D || k === K.OK) { P.zone = 'bar'; uiShow(); }
      return true;
    }
    uiShow();
    if (P.zone === 'bar') {
      if (k === K.L || k === K.R) { scrubStep(k === K.R ? 1 : -1, false); return true; }
      if (k === K.OK) { if (P.scrub) { scrubCommit(); } else { togglePlay(); } return true; }
      if (k === K.D) { P.zone = 'btns'; paintBtns(); paintBar(); return true; }
      if (k === K.U) { uiHide(); return true; }
      return true;
    }
    if (k === K.L && P.bi > 0) { P.bi--; } else if (k === K.R && P.bi < P.btns.length - 1) { P.bi++; }
    else if (k === K.U) { P.zone = 'bar'; paintBar(); } else if (k === K.OK) { var x = P.btns[P.bi]; if (x) { x.a(); } return true; }
    paintBtns(); return true;
  }
  function liveKey(k) {
    if (k === K.BACK) { if (P.ui) { uiHide(); return true; } exitPlayer(); return true; }
    if (k === K.U || k === K.CHD) { zap(-1); return true; }
    if (k === K.D || k === K.CHU) { zap(1); return true; }
    if (k === K.OK) { chanSide(); return true; }
    if (k === K.YEL || k === K.GREEN || k === K.BLUE || k === K.RED) { toggleFav(P.it); liveInfo(true); return true; }
    if (k === K.PLAY || k === K.PP) { if (V.paused) { vPlay(); } return true; }
    uiShow(); return true;
  }

  /* ---------- panel lateral: audio y subtitulos, episodios, canales ---------- */
  var SIDE = null;
  /* cambios de audio/subtitulos que necesitan reabrir el video: se juntan y se aplican una sola vez
     (al cerrar el panel o poco despues de la ultima eleccion), asi se elige audio y subtitulos sin salir del panel */
  var TRK = { t: 0, at: -1, t0: 0, why: '' };
  function trkMark() { if (TRK.at < 0 && P) { TRK.at = ct(); TRK.t0 = now(); } }
  function trkLater(why) { trkMark(); TRK.why = why; clearTimeout(TRK.t); TRK.t = setTimeout(trkApply, 1800); }
  function trkApply() {
    clearTimeout(TRK.t);
    if (TRK.at < 0 || !P) { TRK.at = -1; return; }
    var at = TRK.at + (V && !V.paused ? (now() - TRK.t0) / 1000 : 0), why = TRK.why;
    TRK.at = -1; TRK.why = ''; openAt(at, why); buildBtns();
  }
  function sideMark(col, i) {
    if (!SIDE || !SIDE.colEls[col]) { return; }
    var its = SIDE.colEls[col].querySelectorAll('.sdi'), it = SIDE.cols[col].items, j;
    for (j = 0; j < its.length; j++) { togC(its[j], 'sel', j === i); if (it[j]) { it[j].sel = j === i; } }
  }
  function sideIsOpen() { return !!SIDE; }
  function sideClose() { if (TRK.at >= 0) { trkApply(); } SIDE = null; remC($('sPl'), 'sdOn'); var s = $('plSide'); if (s) { s.style.display = 'none'; s.innerHTML = ''; } if (P) { uiShow(); } }
  function sideCols(cols, opt) {
    for (var dc = 0; dc < cols.length; dc++) { var seen = {}, it2 = cols[dc].items; for (var di = 0; di < it2.length; di++) { var lb = it2[di].l; if (seen[lb]) { seen[lb]++; it2[di].l = lb + ' (' + seen[lb] + ')'; } else { seen[lb] = 1; } } }
    var s = $('plSide'), h = '', i, j;
    for (i = 0; i < cols.length; i++) {
      h += '<div class="sdCol ' + (cols.length === 1 ? 'one' : 'c' + (i + 1)) + '"><div class="sdT">' + esc(cols[i].t) + '</div><div class="sdIn tf">';
      for (j = 0; j < cols[i].items.length; j++) { var x = cols[i].items[j]; h += '<div class="sdi' + (x.sel ? ' sel' : '') + (x.dis ? ' dis' : '') + '">' + (x.logo != null ? '<span class="lg" style="background-image:' + esc(cssUrl(x.logo || 'about:blank')) + '"></span>' : '') + esc(x.l) + '</div>'; }
      h += '</div>' + (cols[i].note ? '<div class="sdNote" style="position:absolute;top:' + (90 + Math.min(10, cols[i].items.length) * 74) + 'px">' + esc(cols[i].note) + '</div>' : '') + '</div>';
    }
    s.innerHTML = h; s.style.display = 'block';
    var colEls = s.querySelectorAll('.sdCol'), S = { c: opt && opt.c != null ? opt.c : 0, f: [], cols: cols, colEls: colEls };
    for (i = 0; i < cols.length; i++) {
      var f0 = 0; for (j = 0; j < cols[i].items.length; j++) { if (cols[i].items[j].sel) { f0 = j; } } S.f.push(opt && opt.f && opt.f[i] != null ? opt.f[i] : f0);
      var its = colEls[i].querySelectorAll('.sdi');
      for (j = 0; j < its.length; j++) { (function (ci, ii) { its[ii]._h = function () { S.c = ci; S.f[ci] = ii; S.paint(); }; its[ii]._a = function () { S.c = ci; S.f[ci] = ii; S.key(K.OK); }; }(i, j)); }
    }
    S.paint = function () {
      for (var a = 0; a < colEls.length; a++) {
        var its2 = colEls[a].querySelectorAll('.sdi'), b, n = its2.length;
        for (b = 0; b < n; b++) { togC(its2[b], 'f', a === S.c && b === S.f[a]); }
        var top = clamp(S.f[a] - 5, 0, Math.max(0, n - 11));
        setTf(colEls[a].querySelector('.sdIn'), 'translate3d(0,' + (-top * 74) + 'px,0)');
      }
    };
    S.key = function (k) {
      var n = cols[S.c].items.length;
      if (k === K.BACK) { sideClose(); return; }
      if (k === K.U && S.f[S.c] > 0) { S.f[S.c]--; } else if (k === K.D && S.f[S.c] < n - 1) { S.f[S.c]++; }
      else if (k === K.L && S.c > 0) { S.c--; } else if (k === K.R && S.c < cols.length - 1) { S.c++; }
      else if (k === K.R && cols[S.c].onRight) { cols[S.c].onRight(S.f[S.c]); return; }
      else if (k === K.OK) { var it = cols[S.c].items[S.f[S.c]]; if (it && !it.dis && cols[S.c].pick) { cols[S.c].pick(S.f[S.c]); } return; }
      else if (k === K.CHU || k === K.CHD) { S.f[S.c] = clamp(S.f[S.c] + (k === K.CHD ? 10 : -10), 0, n - 1); }
      S.paint();
    };
    S.paint();
    SIDE = S; clearTimeout(P.uiT); addC($('sPl'), 'sdOn');
    return S;
  }
  var LANGS = { spa: 'Español', es: 'Español', esp: 'Español', lat: 'Español latino', eng: 'Inglés', en: 'Inglés', por: 'Portugués', pt: 'Portugués',
    fre: 'Francés', fra: 'Francés', fr: 'Francés', ger: 'Alemán', deu: 'Alemán', de: 'Alemán', ita: 'Italiano', it: 'Italiano', jpn: 'Japonés', ja: 'Japonés',
    kor: 'Coreano', ko: 'Coreano', chi: 'Chino', zho: 'Chino', zh: 'Chino', rus: 'Ruso', ru: 'Ruso', hin: 'Hindi', ara: 'Árabe', tur: 'Turco', pol: 'Polaco',
    dut: 'Neerlandés', nld: 'Neerlandés', swe: 'Sueco', nor: 'Noruego', nno: 'Noruego', nob: 'Noruego', dan: 'Danés', fin: 'Finés', cat: 'Catalán', heb: 'Hebreo', tha: 'Tailandés', ukr: 'Ucraniano', gre: 'Griego', ell: 'Griego' };
  function langName(l, i, kind, extra) {
    var raw = String(l || '').toLowerCase(); if (raw === 'null' || raw === 'undefined' || raw === 'und' || raw === 'unknown') { raw = ''; }
    var k = raw.replace(/[^a-z]/g, ''), n = LANGS[raw] || LANGS[k] || LANGS[k.slice(0, 3)] || LANGS[k.slice(0, 2)];
    var x = trim(extra || ''), q = [];
    if (x) {
      /* nombres que traen las pistas (Spanish (Latin America), [ForcedNarrative], SDH...) en palabras claras */
      var es = /^(spa|es|esp|lat)/.test(k) || /spanish|español|espanol|castellano|latino/i.test(x);
      if (es && /latin|latino|latam|\blat\b|m[eé]xico|419/i.test(x)) { n = 'Español latino'; }
      else if (es && /spain|españa|espana|castellano|castilian|european|es-es/i.test(x)) { n = 'Español de España'; }
      if (/audio ?descri|descriptive|\bad\b/i.test(x)) { q.push('audiodescripción'); }
      if (/forced|forzad/i.test(x)) { q.push('forzados'); }
      if (/\bcc\b|sdh|hearing|sordos/i.test(x)) { q.push('para sordos'); }
      if (/complet|full/i.test(x)) { q.push('completos'); }
      if (/original/i.test(x)) { q.push('original'); }
      if (n && (q.length || /latin|spain|españa|castellano|latino/i.test(x) || plain(x) === plain(n) || /^(english|spanish|french|german|italian|portuguese|japanese|korean|chinese|russian)\b/i.test(x))) {
        return n + (q.length ? ' · ' + q.join(', ') : '');
      }
    }
    if (n) { return n + (x && plain(x) !== plain(n) ? ' (' + x + ')' : ''); }
    if (x) { return x; }
    if (k) { return String(l).toUpperCase(); }
    return (kind === 'a' ? 'Audio ' : 'Subtítulos ') + (i + 1);
  }
  function flInfoGet(n) {
    var me = P; if (!P || P.mode !== 'fluido') { return; }
    xhr(pxBase() + '/flinfo?u=' + enc(directUrl(P.it)), 3000, function (t) {
      if (P !== me) { return; }
      var o = null; try { o = JSON.parse(t); } catch (e) {}
      if (!o || (!o.dur && !(o.audios && o.audios.length))) { if (n < 6) { setTimeout(function () { flInfoGet(n + 1); }, 1500); } return; }
      P.flInfo = o; if (o.dur > 60 && !(P.dur > 60)) { P.dur = o.dur; }
      if (SIDE && SIDE.tracks) { openTracks(true); }
    }, function () {});
  }
  function subsInfoGet(n) {
    var me = P; if (!P || !PX.ok) { return; }
    xhr(pxBase() + '/info?u=' + enc(directUrl(P.it)), 3000, function (t) {
      if (P !== me) { return; }
      var o = null; try { o = JSON.parse(t); } catch (e) {}
      if (!o || o.pending || (!o.mkv && n < 4)) { if (n < 8) { setTimeout(function () { subsInfoGet(n + 1); }, 1500); } return; }
      P.subsInfo = o;
      if (SIDE && SIDE.tracks) { openTracks(true); }
    }, function () {});
  }
  function mkvSubsOk() { return P && !P.live && isMkv(P.it) && PX.ok; }
  /* lista de audios y subtitulos que trae el video */
  function openTracks(refresh) {
    if (!P || P.live) { return; }
    var aItems = [], sItems = [{ l: 'Desactivados' }], aNote = '', sNote = '', i, aSel = 0;
    if (P.mode === 'fluido') {
      var fa = P.flInfo && P.flInfo.audios;
      if (fa && fa.length) { aSel = P.a >= 0 ? P.a : 0; for (i = 0; i < fa.length; i++) { aItems.push({ l: langName(fa[i].lang, i, 'a', fa[i].title), sel: i === aSel }); } }
      else { aItems.push({ l: 'Original', sel: true }); aNote = 'Leyendo las pistas de audio…'; if (!P.flInfo) { flInfoGet(0); } }
    } else {
      if (WT.audio.length) { aSel = P.a >= 0 ? P.a : (WT.aCur >= 0 ? WT.aCur : 0); for (i = 0; i < WT.audio.length; i++) { aItems.push({ l: WT.audio[i], sel: i === aSel }); } }
      else { aItems.push({ l: 'Original', sel: true }); aNote = typeof PalmServiceBridge === 'undefined' ? 'Solo en la TV' : (WT.got ? 'Este video tiene un solo audio' : 'La TV aún no informa los audios…'); }
    }
    var fs2 = P.flInfo && P.flInfo.subs;
    if (P.mode === 'fluido' && flSubOk()) {
      if (fs2 && fs2.length) {
        for (i = 0; i < fs2.length; i++) { sItems.push({ l: langName(fs2[i].lang, i, 's', fs2[i].title) + (fs2[i].text ? '' : ' (imagen)'), dis: !fs2[i].text }); }
        sItems[P.fsb >= 0 && P.fsb < fs2.length ? P.fsb + 1 : 0].sel = true;
        var anyImg = false; for (i = 0; i < fs2.length; i++) { if (!fs2[i].text) { anyImg = true; } }
        if (anyImg) { sNote = 'Los subtítulos de imagen no se pueden mostrar en modo fluido.'; }
        if (P.subFail) { sNote = 'Esos subtítulos no se pudieron leer. Prueba otros.'; }
      } else { sItems[0].sel = true; sNote = P.flInfo ? 'Este video no trae subtítulos.' : 'Leyendo los subtítulos…'; if (!P.flInfo) { flInfoGet(0); } }
    } else if (mkvSubsOk()) {
      var si = P.subsInfo;
      if (si && si.subs && si.subs.length) {
        for (i = 0; i < si.subs.length; i++) { var sc = String(si.subs[i].codec || ''); sItems.push({ l: langName(si.subs[i].lang, i, 's', si.subs[i].name) + (/PGS|VOBSUB|HDMV/i.test(sc) ? ' (imagen)' : '') }); }
        var cs = P.sk != null && P.sk >= 0 ? P.sk + 1 : 0; sItems[cs].sel = true;
        if (P.mode === 'fluido') { sNote = 'Al elegir subtítulos, este video pasa al modo normal (el modo fluido no muestra subtítulos).'; }
      } else { sItems[0].sel = true; sNote = si ? 'Este video no trae subtítulos.' : 'Leyendo los subtítulos…'; if (!si) { subsInfoGet(0); } }
    } else if (P.mode === 'normal' && WT.subs.length) {
      for (i = 0; i < WT.subs.length; i++) { sItems.push({ l: WT.subs[i] }); }
      sItems[P.lsub >= 0 ? P.lsub + 1 : 0].sel = true;
    } else {
      sItems[0].sel = true;
      sNote = P.mode === 'fluido' ? 'Este video no trae subtítulos que se puedan mostrar.' : (WT.got ? 'Este video no trae subtítulos.' : 'La TV aún no informa los subtítulos…');
    }
    var keep = refresh && SIDE ? { c: SIDE.c, f: SIDE.f.slice() } : null;
    var S = sideCols([{ t: 'Audio', items: aItems, note: aNote, pick: pickAudio }, { t: 'Subtítulos', items: sItems, note: sNote, pick: pickSub }], keep);
    S.tracks = true;
  }
  function pickAudio(i) {
    var cur = P.mode === 'fluido' ? (P.a >= 0 ? P.a : 0) : (P.a >= 0 ? P.a : (WT.aCur >= 0 ? WT.aCur : 0));
    var nm = SIDE ? SIDE.cols[0].items[i].l : '';
    if (i === cur) { return; }
    if (P.mode === 'fluido') {
      if (!(P.flInfo && P.flInfo.audios && P.flInfo.audios.length > 1)) { return; }
      P.a = i; sideMark(0, i); toast('Audio: ' + nm); trkLater('audio'); return;
    }
    if (!WT.audio.length) { return; }
    P.a = i; WT.aCur = i; sideMark(0, i);
    if (WT.mid) { luna('luna://com.webos.media/selectTrack', { type: 'audio', index: i, mediaId: WT.mid }); }
    var at = V.audioTracks; if (at && at.length > i) { for (var j = 0; j < at.length; j++) { try { at[j].enabled = (j === i); } catch (e) {} } }
    toast('Audio: ' + nm);
    /* la TV aplica el audio nuevo al moverse un poco: un solo mini salto */
    var t = V.currentTime; setTimeout(function () { try { if (P && !P.opening) { V.currentTime = Math.max(0, t - 1); } } catch (e) {} }, 250);
  }
  function pickSub(i) {
    var nm = SIDE ? SIDE.cols[1].items[i].l : '';
    if (P.mode === 'fluido' && flSubOk()) {
      var nsb = i - 1;
      if (nsb === P.fsb) { return; }
      P.fsb = nsb; P.subFail = false; sideMark(1, i);
      if (nsb < 0) { cueReset(); toast('Subtítulos desactivados'); return; }
      toast('Subtítulos: ' + nm); trkLater('subtitulos'); return;
    }
    if (mkvSubsOk() && P.subsInfo && P.subsInfo.subs) {
      var sk = i - 1, cur = P.sk == null ? -1 : P.sk;
      if (sk === cur) { return; }
      trkMark(); P.sk = sk; sideMark(1, i);
      if (P.mode === 'fluido') {
        if (sk < 0) { if (!TRK.why) { TRK.at = -1; } return; }
        P.mode = 'normal'; P.route = 'proxy'; P.tried = { proxy: 1 };
      } else if (P.route !== 'proxy') { P.route = 'proxy'; P.tried.proxy = 1; }
      toast(sk < 0 ? 'Subtítulos desactivados' : 'Subtítulos: ' + nm);
      trkLater('subtitulos');
      return;
    }
    if (P.mode === 'normal' && WT.mid) {
      P.lsub = i - 1; sideMark(1, i);
      if (i === 0) { luna('luna://com.webos.media/setSubtitleEnable', { enable: false, mediaId: WT.mid }); toast('Subtítulos desactivados'); }
      else { luna('luna://com.webos.media/setSubtitleEnable', { enable: true, mediaId: WT.mid }); luna('luna://com.webos.media/selectTrack', { type: 'text', index: i - 1, mediaId: WT.mid }); toast('Subtítulos: ' + nm); }
    }
  }
  function epSide() {
    var items = [], i;
    for (i = 0; i < P.list.length; i++) { var e = P.list[i]; items.push({ l: 'E' + (e.epnum || i + 1) + (epTitle(e) ? '  ·  ' + epTitle(e) : ''), sel: i === P.idx }); }
    sideCols([{ t: 'Temporada ' + (P.it.season || ''), items: items, pick: function (j) { sideClose(); if (j !== P.idx) { savePos(); playVod(P.list[j], P.list, j, getPos(P.list[j])); } } }]);
  }
  function chanSide() {
    var items = [], i, n = P.list.length, a = 0, b = n - 1;
    if (n > 400) { a = clamp(P.idx - 200, 0, n - 400); b = a + 399; }
    for (i = a; i <= b; i++) { var c = P.list[i]; items.push({ l: (c.num ? c.num + '   ' : '') + c.name + (isFav(c) ? '  ★' : ''), sel: i === P.idx, logo: img(c.icon, 'card') }); }
    var S = sideCols([{ t: 'Canales', items: items, note: '', pick: function (j) { var idx = a + j; sideClose(); if (idx !== P.idx) { stopCur(); P.dead = false; P.idx = idx; P.it = P.list[idx]; liveStart(); } },
      onRight: function (j) { var c2 = P.list[a + j]; toggleFav(c2); var el = $('plSide').querySelectorAll('.sdi')[j]; if (el) { el.lastChild.nodeValue = (c2.num ? c2.num + '   ' : '') + c2.name + (isFav(c2) ? '  ★' : ''); } } }]);
    var s = $('plSide'), nt = mk('div', 'sdNote', 'OK: ver   ·   ►: agregar o quitar de Mi lista');
    nt.style.position = 'absolute'; nt.style.left = '220px'; nt.style.top = '1010px'; s.appendChild(nt);
    S.chan = true;
  }

  /* ---------- pistas que informa la TV (modo normal) ---------- */
  var WT = { mid: null, br: null, poll: 0, audio: [], subs: [], got: false, applied: false, aCur: -1 };
  function wtReset() {
    if (WT.br) { try { WT.br.cancel(); } catch (e) {} }
    clearInterval(WT.poll);
    WT = { mid: null, br: null, poll: 0, audio: [], subs: [], got: false, applied: false, aCur: -1 };
  }
  function wtWatch(seq) {
    wtReset();
    if (typeof PalmServiceBridge === 'undefined') { return; }
    var n = 0;
    WT.poll = setInterval(function () {
      if (!P || P.seq !== seq) { clearInterval(WT.poll); return; }
      var id = V && V.mediaId;
      if (id) { clearInterval(WT.poll); WT.mid = id; WT.br = luna('luna://com.webos.media/subscribe', { mediaId: id, subscribe: true }, function (r) { wtMsg(r, seq); }); }
      else if (++n > 300) { clearInterval(WT.poll); }
    }, 100);
  }
  function wtMsg(r, seq) {
    if (!P || P.seq !== seq || !r || !r.sourceInfo) { return; }
    var si = r.sourceInfo, pi = (si.programInfo && si.programInfo[0]) || si, i;
    var a = pi.audioTrackInfo || pi.audio_track_info || [], t = pi.subtitleTrackInfo || pi.subtitle_track_info || [];
    WT.got = true; WT.audio = []; WT.subs = [];
    for (i = 0; i < a.length; i++) { WT.audio.push(langName(a[i].language, i, 'a') + (a[i].codec ? '  ' + String(a[i].codec).toUpperCase() : '')); }
    for (i = 0; i < t.length; i++) { WT.subs.push(langName(t[i].language, i, 's')); }
    if (WT.applied || P.live || P.mode !== 'normal') { return; }
    WT.applied = true;
    log('la TV informa ' + a.length + ' audio(s), ' + t.length + ' subtítulo(s)');
    /* solo lo que el usuario eligio en ESTE video, una sola vez por apertura */
    if (P.a >= 0 && P.a < WT.audio.length) { WT.aCur = P.a; luna('luna://com.webos.media/selectTrack', { type: 'audio', index: P.a, mediaId: WT.mid }); }
    if (P.lsub >= 0 && P.lsub < WT.subs.length) { luna('luna://com.webos.media/setSubtitleEnable', { enable: true, mediaId: WT.mid }); luna('luna://com.webos.media/selectTrack', { type: 'text', index: P.lsub, mediaId: WT.mid }); }
    else if (P.route === 'proxy' && isMkv(P.it) && P.sk != null && P.sk >= 0) {
      /* el servicio deja solo la pista elegida: se pide a la TV que la muestre (una vez, por eleccion del usuario) */
      luna('luna://com.webos.media/setSubtitleEnable', { enable: true, mediaId: WT.mid });
      if (t.length) { luna('luna://com.webos.media/selectTrack', { type: 'text', index: 0, mediaId: WT.mid }); }
    }
    else if (!(P.route === 'proxy' && isMkv(P.it))) { luna('luna://com.webos.media/setSubtitleEnable', { enable: false, mediaId: WT.mid }); }
    if (SIDE && SIDE.tracks) { openTracks(true); }
  }

  /* ---------- subtitulos del modo fluido (texto que entrega el servicio v6, dibujado por la app) ---------- */
  function flSubOk() { return PX.ok && PX.ver >= 6; }
  var cueTimer = 0;
  function cueReset() {
    clearTimeout(cueTimer); clearInterval(cueTick);
    if (P) { P.cues = []; P.cueO = 0; P.cueT = -1; P.cueShown = ''; P.cueBuf = ''; P.cueShift = null; }
    var c = $('plCue'); if (c) { c.style.display = 'none'; c.innerHTML = ''; }
  }
  var cueTick = 0;
  function cuePoll(seq) {
    clearTimeout(cueTimer); clearInterval(cueTick);
    cueTick = setInterval(cuePaint, 250);
    (function poll() {
      if (!P || P.seq !== seq || P.mode !== 'fluido' || P.fsb < 0) { clearInterval(cueTick); return; }
      xhr(pxBase() + '/flsub?u=' + enc(directUrl(P.it)) + '&o=' + P.cueO, 4000, function (t) {
        if (!P || P.seq !== seq) { return; }
        var o = null; try { o = JSON.parse(t); } catch (e) {}
        if (o && o.ok) {
          if (o.t !== P.off) { cueTimer = setTimeout(poll, 1000); return; }
          if (o.fail) { P.subFail = true; P.fsb = -1; cueReset(); toast('Esos subtítulos no se pudieron leer'); return; }
          if (o.size < P.cueO) { P.cues = []; P.cueO = 0; P.cueBuf = ''; }
          else if (o.text) { P.cueO = o.size; cueParse(o.text); }
          if (o.shift != null) { P.cueShift = o.shift; }
        }
        cueTimer = setTimeout(poll, P.cues.length ? 2500 : 1200);
      }, function () { if (P && P.seq === seq) { cueTimer = setTimeout(poll, 3000); } });
    }());
  }
  function vttTime(x) {
    var m = /(?:(\d+):)?(\d+):(\d+)[.,](\d+)/.exec(x); if (!m) { return -1; }
    return (+(m[1] || 0)) * 3600 + (+m[2]) * 60 + (+m[3]) + (+m[4]) / Math.pow(10, m[4].length);
  }
  /* el texto llega por partes: solo se procesan los bloques completos (terminan en linea vacia) */
  function cueParse(txt) {
    var b = (P.cueBuf || '') + txt.replace(/\r/g, ''), cut = b.lastIndexOf('\n\n');
    if (cut < 0) { P.cueBuf = b; return; }
    P.cueBuf = b.slice(cut + 2);
    var blocks = b.slice(0, cut).split(/\n\n+/), i;
    for (i = 0; i < blocks.length; i++) {
      var ln = blocks[i].split('\n'), j = 0;
      while (j < ln.length && ln[j].indexOf('-->') < 0) { j++; }
      if (j >= ln.length) { continue; }
      var tt = ln[j].split('-->'), a = vttTime(tt[0]), e = vttTime(tt[1]);
      if (a < 0 || e < 0) { continue; }
      var body = ln.slice(j + 1).join('\n').replace(/\{\\[^}]*\}/g, '').replace(/<[^>]+>/g, '');
      body = body.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ');
      body = trim(body.replace(/[ \t]+\n/g, '\n').replace(/\n{2,}/g, '\n'));
      if (body) { P.cues.push({ s: a, e: e, x: body }); }
    }
    if (P.cues.length > 1500) { P.cues = P.cues.slice(-1000); }
  }
  function cuePaint() {
    if (!P || P.mode !== 'fluido' || P.fsb < 0 || !V) { return; }
    var c = $('plCue'); if (!c) { return; }
    if (P.cueShift == null) { return; }
    var t = (V.currentTime || 0) - P.cueShift, out = [], i;
    for (i = P.cues.length - 1; i >= 0 && out.length < 3; i--) { var q = P.cues[i]; if (t >= q.s && t < q.e) { out.unshift(q.x); } }
    var h = out.join('\n');
    if (h === P.cueShown) { return; }
    P.cueShown = h;
    if (!h) { c.style.display = 'none'; c.innerHTML = ''; return; }
    c.innerHTML = '<span>' + esc(h).replace(/\n/g, '<br>') + '</span>'; c.style.display = 'block';
  }

  /* ================= actualizaciones desde GitHub ================= */
  function verCmp(a, b) {
    a = String(a || '0').split('.'); b = String(b || '0').split('.');
    for (var i = 0; i < Math.max(a.length, b.length); i++) { var x = parseInt(a[i] || '0', 10), y = parseInt(b[i] || '0', 10); if (x !== y) { return x > y ? 1 : -1; } }
    return 0;
  }
  function latestOf(info) { return info ? String(info.latest || info.version || '') : ''; }
  var updShown = false;
  function checkUpdate(manual) {
    if (manual) { toast('Buscando una versión nueva…', 4000); }
    xhr(UPD_BASE + 'version.json?t=' + now(), 10000, function (t) {
      var info = null; try { info = JSON.parse(t); } catch (e) {}
      var lv = latestOf(info);
      if (!lv) { if (manual) { toast('No se pudo leer la información de la versión'); } return; }
      if (verCmp(lv, VERSION) <= 0) { if (manual) { toast('Ya tienes la versión más reciente (' + VERSION + ')'); } return; }
      info.version = lv;
      if (manual) { askUpdate(info); return; }
      (function ask(n) {
        if (updShown) { return; }
        if (SCR === PLS || OVER.length || SCR !== MAIN) { if (n < 120) { setTimeout(function () { ask(n + 1); }, 5000); } return; }
        updShown = true; askUpdate(info);
      }(0));
    }, function () { if (manual) { toast('Sin conexión con GitHub. Revisa el internet de la TV.'); } });
  }
  function askUpdate(info) {
    menu('Hay una versión nueva: ' + info.version, info.notas || 'Mejoras y correcciones.', [
      { l: 'Instalar ahora', a: function () { downloadUpdate(info, UPD_BASE); } },
      { l: 'Más tarde', a: function () { updShown = false; } }], { f: 0, onBack: function () { updShown = false; } });
  }
  function downloadUpdate(info, base) {
    var files = ['body.html', 'app.css', 'qr.js', 'app.js'], pkg = {}, i = 0, bust = '?t=' + now();
    toast('Descargando la versión ' + info.version + '…', 60000);
    function next() {
      if (i >= files.length) {
        if (!pkg['app.js'] || pkg['app.js'].length < 1000) { toast('La descarga llegó incompleta, intenta otra vez'); return; }
        try {
          localStorage.setItem('rt_upd', JSON.stringify({ ver: info.version, files: pkg, at: now() }));
          localStorage.setItem('rt_upd_new', JSON.stringify(info.version));
        } catch (e) { toast('No hay espacio para guardar la actualización'); return; }
        toast('Listo. Reiniciando YarcoTV…', 3000);
        setTimeout(function () { location.reload(); }, 1200);
        return;
      }
      var f = files[i++];
      xhr(base + f + bust, 40000, function (t) { pkg[f] = t; next(); }, function () { toast('No se pudo descargar la actualización'); });
    }
    next();
  }

  /* ================= arranque ================= */
  function findUp(el, prop) { while (el && el !== document) { if (el[prop]) { return el; } el = el.parentNode; } return null; }
  function ptrSet(on) { PTR.on = on; var a = $('app'); if (a) { togC(a, 'ptr', on); } }
  function onKey(e) {
    if (PTR.on && e.keyCode >= 37 && e.keyCode <= 40) { ptrSet(false); }
    var k = e.keyCode, ae = document.activeElement, inInp = ae && ae.tagName === 'INPUT';
    if (inInp) {
      if (k === K.OK) { e.preventDefault(); var f = ae._enter; try { ae.blur(); } catch (er) {} if (f) { f(); } return; }
      if (k === K.U || k === K.D || k === K.BACK || k === K.ESC) { try { ae.blur(); } catch (er2) {} if (k === K.BACK || k === K.ESC) { e.preventDefault(); return; } }
      else { return; }
    }
    if (k === K.ESC || k === K.BS) { k = K.BACK; }
    var L = topLayer(); if (!L || !L.key) { return; }
    var r = true;
    try { r = L.key(k, e); } catch (er3) { log('tecla ' + k + ': ' + er3); }
    if (r !== false || k === K.BACK) { e.preventDefault(); }
  }
  function boot() {
    fit();
    window.addEventListener('resize', fit, false);
    document.addEventListener('keydown', onKey, false);
    /* Magic Remote: la flecha solo marca lo que esta debajo; no mueve las listas (antes las filas "corrian" solas) */
    document.addEventListener('mouseover', function (e) {
      if (!PTR.on) { return; }
      var el = findUp(e.target, '_h'); if (!el) { return; }
      PTR.hov = true; try { el._h(); } catch (er) {} PTR.hov = false;
    }, false);
    var mx = -1, my = -1;
    document.addEventListener('mousemove', function (e) {
      if (Math.abs(e.clientX - mx) + Math.abs(e.clientY - my) < 3) { return; }
      var first = mx < 0; mx = e.clientX; my = e.clientY;
      if (!first && !PTR.on) { ptrSet(true); var el = findUp(document.elementFromPoint(mx, my), '_h'); if (el) { PTR.hov = true; try { el._h(); } catch (er) {} PTR.hov = false; } }
    }, false);
    document.addEventListener('cursorStateChange', function (e) { var d = e && e.detail; if (d && d.visibility != null) { ptrSet(!!d.visibility); } }, false);
    var wT = 0;
    function onWheel(e) {
      var d = e.deltaY || -(e.wheelDelta || 0); if (!d) { return; }
      if (e.preventDefault) { e.preventDefault(); }
      var t = now(); if (t - wT < 230) { return; } wT = t;
      var k = d > 0 ? K.D : K.U;
      if (SCR === DETS && DET && DET.zone === 'eps') { k = d > 0 ? K.R : K.L; }
      var L = topLayer(); if (L && L.key) { try { L.key(k, e); } catch (er) { log('rueda: ' + er); } }
    }
    document.addEventListener('mousewheel', onWheel, false);
    document.addEventListener('wheel', onWheel, false);
    document.addEventListener('click', function (e) { var el = findUp(e.target, '_a'); if (el) { e.preventDefault(); try { el._a(); } catch (er) { log('clic: ' + er); } } }, false);
    function vis() {
      if (document.hidden || document.webkitHidden) {
        if (P && V) { savePos(); if (!P.live && !V.paused) { P.userPause = true; P.pauseAt = now(); try { V.pause(); } catch (e) {} } }
      }
    }
    document.addEventListener('visibilitychange', vis, false);
    document.addEventListener('webkitvisibilitychange', vis, false);
    vEl();
    pxStart();
    loadProfiles();
    log('inicio ' + VERSION + ' webOS ' + (webosMajor() || '?') + (isLegacy() ? ' (TV antigua)' : '') + ' pantalla ' + window.innerWidth + 'x' + window.innerHeight);
    if (accts.length) {
      openSplash('Conectando…');
      var tries = 0;
      (function tryConnect() {
        connect(accts[0], afterLogin, function (e) {
          if (++tries < 3) { var m = $('splMsg'); if (m) { m.textContent = 'Esperando la conexión a internet…'; } setTimeout(tryConnect, 3000); return; }
          openLogin(e);
        });
      }());
    } else if (m3uLists.length) {
      openSplash('Abriendo la lista…');
      connectM3u({ m3u: m3uLists[0].url, name: m3uLists[0].name }, afterLogin, function (e) { openLogin('No se pudo abrir la lista: ' + e); });
    } else { openLogin(''); }
    var nv = LS.get('rt_upd_new', null);
    if (nv) { LS.set('rt_upd_new', null); setTimeout(function () { toast('YarcoTV se actualizó a la versión ' + nv, 6000); }, 2500); }
    setTimeout(function () { checkUpdate(false); }, 9000);
    /* desde aqui, un error de la app se anota en el diagnostico (no se descarta la version) */
    window.onerror = function (msg, src, line) { log('ERROR ' + msg + ' (línea ' + line + ')'); return true; };
  }
  window.YV = { log: LOG, P: function () { return P; }, PX: PX, ver: VERSION };
  boot();
}());
