/* YarcoTV - reproductor Xtream/M3U para LG webOS 2.x (WebKit 538). Solo ES5. */
(function () {
  'use strict';

  var VERSION = '1.1.12';
  var KEY = { BACK: 461, ESC: 27, BS: 8, DEL: 46, ENTER: 13, LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40,
    RED: 403, GREEN: 404, YELLOW: 405, BLUE: 406, PLAY: 415, PAUSE: 19, STOP: 413, RW: 412, FF: 417,
    CHUP: 427, CHDN: 428 };

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function trim(s) { return String(s == null ? '' : s).replace(/^\s+|\s+$/g, ''); }
  function mkdiv(cls, html) { var d = document.createElement('div'); if (cls) { d.className = cls; } if (html != null) { d.innerHTML = html; } return d; }

  var LS = {
    get: function (k, d) { try { var v = window.localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) { try { window.localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };

  /* ---------- filtro de adultos (siempre activo, sin forma de quitarlo) ---------- */
  var ADULT_CAT = /(xxx|porn|porno|adult|adulto|adultos|erotic|erotico|erotica|sexo|\bsex\b|sexy|hentai|playboy|brazzers|nsfw|onlyfans|xvideos|private|\+\s?18|18\s?\+|for adults|blue movie|hustler|redlight|red light|penthouse|dorcel)/;
  var ADULT_ITEM = /(\bxxx|porn|porno|hentai|erotic|playboy|brazzers|nsfw|onlyfans|xvideos|\+\s?18|18\s?\+|penthouse|hustler|dorcel|redlight|red light|\bsex\b|sexo|sexual|desnud|\bnude|naked|lesbian|milf|stripper|swinger|ecchi)/;
  var ADULT_OK = /(pistola desnuda|supervivencia al desnudo|naked gun|^xxx\s*[\(:2]|maxxxine)/;
  function plain(s) {
    return String(s == null ? '' : s).toLowerCase()
      .replace(/[áàä]/g, 'a').replace(/[éèë]/g, 'e')
      .replace(/[íìï]/g, 'i').replace(/[óòö]/g, 'o')
      .replace(/[úùü]/g, 'u').replace(/ñ/g, 'n');
  }
  function adultCat(name) { return ADULT_CAT.test(plain(name)); }
  function adultItem(name, flag) {
    if (String(flag) === '1') { return true; }
    var s = plain(name);
    if (ADULT_OK.test(s)) { return false; }
    return ADULT_ITEM.test(s);
  }
  var KIDS_RE = /(infantil|kids|nino|nina|disney|cartoon|animad|dibujo|pixar|nickelodeon|toons|peppa|paw patrol|barbie|lego)/;
  var ANIME_RE = /(anime|donghua|manga)/;
  var NEW_RE = /(nuev|estren|2026|2025|reciente|novedad|new)/;

  /* ---------- estado ---------- */
  var accts = LS.get('tl_accts', []);
  var liveFmt = LS.get('tl_fmt', 'm3u8');
  var showPosters = LS.get('tl_posters', true);
  var m3uLists = LS.get('rt_m3u', []);
  var profiles = [];
  var curProfile = null;
  var favs = [], hist = [];
  var acct = null, userInfo = null;
  var cache = {};
  var scale = 1;
  var toastT = null;
  var lastMX = -1, lastMY = -1, lastMoveT = 0, lastKeyT = 0;

  /* ---------- perfiles: datos ---------- */
  var COLORS = ['#e50914', '#f5a623', '#2e9e5b', '#9b59b6', '#e87ab0', '#7f8c8d'];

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
  function loadProfileData() {
    favs = LS.get('rt_fav_' + curProfile.id, []);
    hist = LS.get('rt_hist_' + curProfile.id, []);
    var o = [], i;
    for (i = 0; i < favs.length; i++) { if (!adultItem(favs[i].name)) { o.push(favs[i]); } }
    favs = o;
    o = [];
    for (i = 0; i < hist.length; i++) { if (!adultItem(hist[i].name)) { o.push(hist[i]); } }
    hist = o;
  }
  function saveFavs() { LS.set('rt_fav_' + curProfile.id, favs); }
  function saveHist() { LS.set('rt_hist_' + curProfile.id, hist); }
  function isKids() { return !!(curProfile && curProfile.kids); }

  function itKey(it) { return it.t + ':' + it.id; }
  function favIndex(it) { for (var i = 0; i < favs.length; i++) { if (itKey(favs[i]) === itKey(it)) { return i; } } return -1; }
  function isFav(it) { return favIndex(it) >= 0; }
  function slim(it) {
    return { t: it.t, id: it.id, name: it.name, ext: it.ext, icon: it.icon, url: it.url, live: it.live, rating: it.rating, cat: it.cat };
  }
  function toggleFav(it) {
    if (it.t === 'episode') { toast('Guarda la serie, no el capitulo'); return false; }
    var i = favIndex(it);
    if (i >= 0) { favs.splice(i, 1); toast('Quitado de favoritos'); }
    else { favs.unshift(slim(it)); toast('Agregado a favoritos'); }
    saveFavs();
    return true;
  }
  function addHist(it) {
    var s = slim(it), i;
    for (i = 0; i < hist.length; i++) { if (itKey(hist[i]) === itKey(s)) { hist.splice(i, 1); break; } }
    hist.unshift(s);
    if (hist.length > 30) { hist.length = 30; }
    saveHist();
  }

  /* ---------- utilidades generales ---------- */
  function fit() {
    var s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    if (!(s > 0)) { s = 1; }
    scale = s;
    var t = 'scale(' + s + ')';
    var a = $('app'), o = $('pOver');
    a.style.webkitTransform = t; a.style.transform = t;
    o.style.webkitTransform = t; o.style.transform = t;
  }

  function toast(msg, ms) {
    var t = $('toast');
    t.textContent = msg; t.style.display = 'block';
    clearTimeout(toastT);
    toastT = setTimeout(function () { t.style.display = 'none'; }, ms || 2500);
  }

  function fmtDate(unix) {
    var n = parseInt(unix, 10);
    if (!n) { return 'sin limite'; }
    var d = new Date(n * 1000);
    return d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear();
  }
  function normHost(h) {
    h = trim(h);
    if (!h) { return ''; }
    if (!/^https?:\/\//i.test(h)) { h = 'http://' + h; }
    var m = /^(https?:\/\/[^\/\s?#]+)/i.exec(h);
    return m ? m[1] : '';
  }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function fmtTime(sec) {
    sec = Math.floor(sec || 0); if (sec < 0) { sec = 0; }
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return (h > 0 ? h + ':' + two(m) : two(m)) + ':' + two(s);
  }
  function fixIcon(u) { return (u && /^https?:\/\//i.test(u)) ? u : ''; }

  var ICONS = {
    home: '<path d="M3 11.5L12 4l9 7.5"/><path d="M5.5 10v10h5v-6h3v6h5V10"/>',
    plus: '<path d="M12 4v16M4 12h16"/>',
    tv: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/>',
    star: '<polygon points="12,2.5 15,9 22,9.6 16.8,14.2 18.4,21 12,17.4 5.6,21 7.2,14.2 2,9.6 9,9"/>',
    movie: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="7" r="1.6"/><circle cx="12" cy="17" r="1.6"/><circle cx="7" cy="12" r="1.6"/><circle cx="17" cy="12" r="1.6"/>',
    series: '<rect x="3" y="6" width="18" height="12" rx="1"/><path d="M7 6v12M17 6v12"/>',
    kids: '<circle cx="12" cy="12" r="9"/><circle cx="9" cy="10" r="1"/><circle cx="15" cy="10" r="1"/><path d="M8 14c1 2.4 7 2.4 8 0"/>',
    anime: '<circle cx="12" cy="13" r="7"/><circle cx="6" cy="6" r="2.6"/><circle cx="18" cy="6" r="2.6"/>',
    explore: '<circle cx="12" cy="12" r="9"/><polygon points="15.5,8.5 13.2,13.2 8.5,15.5 10.8,10.8"/>',
    lists: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
    search: '<circle cx="10" cy="10" r="6.5"/><path d="M15 15l6 6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-6.5 8-6.5s8 2.1 8 6.5"/>',
    grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>',
    gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
    swap: '<path d="M4 8h14l-3-3M20 16H6l3 3"/>',
    full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
    lang: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 11h4M13 11h4M7 15h2M12 15h5"/>',
    qual: '<path d="M4 8h14l-3-3M20 16H6l3 3"/>'
  };
  function ico(n) { return '<svg class="ic" viewBox="0 0 24 24">' + (ICONS[n] || '') + '</svg>'; }

  /* ---------- API Xtream ---------- */
  function api(params, ok, fail) {
    var url = acct.host + '/player_api.php?username=' + encodeURIComponent(acct.user) +
      '&password=' + encodeURIComponent(acct.pass) + (params ? '&' + params : '');
    xhrGet(url, 120000, function (txt) {
      var d;
      try { d = JSON.parse(txt); } catch (e) { fail('El servidor no respondio como Xtream'); return; }
      ok(d);
    }, fail);
  }
  function xhrGet(url, timeout, ok, fail) {
    var x = new XMLHttpRequest();
    var done = false;
    function end(err, data) { if (done) { return; } done = true; if (err) { fail(err); } else { ok(data); } }
    try {
      x.open('GET', url, true);
      x.timeout = timeout || 40000;
      x.onload = function () {
        if (x.status >= 200 && x.status < 300) { end(null, x.responseText); }
        else { end('Error del servidor (' + x.status + ')'); }
      };
      x.onerror = function () { end('Sin conexion con el servidor'); };
      x.ontimeout = function () { end('Tiempo agotado'); };
      x.send();
    } catch (e) { end('Direccion no valida'); }
  }
  var apiQ = [], apiBusy = 0;
  function apiGet(params, ok, fail) { apiQ.push({ p: params, ok: ok, fail: fail }); pump(); }
  function pump() {
    while (apiBusy < 2 && apiQ.length) {
      var j = apiQ.shift(); apiBusy++;
      (function (jj) {
        api(jj.p, function (d) { apiBusy--; jj.ok(d); pump(); }, function (e) { apiBusy--; jj.fail(e); pump(); });
      }(j));
    }
  }

  var CATS = { live: 'get_live_categories', movie: 'get_vod_categories', series: 'get_series_categories' };
  var ITEMS = { live: 'get_live_streams', movie: 'get_vod_streams', series: 'get_series' };

  function mapItems(kind, d, big) {
    var out = [];
    if (!d || !d.length) { return out; }
    var n = (!big && d.length > 6000) ? 6000 : d.length;
    for (var i = 0; i < n && (big || out.length < 3000); i++) {
      var s = d[i];
      if (adultItem(s.name, s.is_adult)) { continue; }
      if (kind === 'live') {
        out.push({ t: 'live', id: s.stream_id, name: s.name, icon: fixIcon(s.stream_icon), cat: s.category_id });
      } else if (kind === 'movie') {
        out.push({ t: 'movie', id: s.stream_id, name: s.name, ext: s.container_extension || 'mp4', icon: fixIcon(s.stream_icon), rating: s.rating, cat: s.category_id,
          ad: parseInt(s.added, 10) || 0, yr: yearOf(s.name, s.year || s.releasedate), _i: i });
      } else {
        out.push({ t: 'series', id: s.series_id, name: s.name, icon: fixIcon(s.cover), plot: s.plot, cast: s.cast,
          genre: s.genre, rel: s.releaseDate || s.release_date, rating: s.rating, cat: s.category_id,
          ad: parseInt(s.last_modified, 10) || 0, yr: yearOf(s.name, s.releaseDate || s.release_date), _i: i,
          backdrop: (s.backdrop_path && s.backdrop_path.length && typeof s.backdrop_path !== 'string') ? fixIcon(s.backdrop_path[0]) : '' });
      }
    }
    return out;
  }

  function yearOf(name, rel) {
    var m = /\((19|20)\d\d\)/.exec(name || '');
    if (m) { return parseInt(m[0].slice(1, 5), 10); }
    m = /(19|20)\d\d/.exec(String(rel || ''));
    return m ? parseInt(m[0], 10) : 0;
  }
  /* lo mas nuevo primero: por fecha en que el proveedor lo agrego, luego por ano */
  function byNewest(a, b) { return (b.ad - a.ad) || (b.yr - a.yr) || (a._i - b._i); }

  function getCats(kind, cb) {
    var k = 'c:' + kind;
    if (cache[k]) { cb(cache[k]); return; }
    apiGet('action=' + CATS[kind], function (d) {
      var out = [];
      if (d && d.length) {
        for (var i = 0; i < d.length; i++) {
          if (!adultCat(d[i].category_name)) { out.push({ id: d[i].category_id, name: d[i].category_name, kind: kind }); }
        }
      }
      cache[k] = out; cb(out);
    }, function () { cb([], true); });
  }
  /* memoria: solo se guardan las ultimas 8 categorias abiertas (cada una puede tener miles de titulos) */
  var cacheLru = [];
  function cachePut(k, list) {
    cache[k] = list;
    for (var i = cacheLru.length - 1; i >= 0; i--) { if (cacheLru[i] === k) { cacheLru.splice(i, 1); } }
    cacheLru.push(k);
    while (cacheLru.length > 8) { delete cache[cacheLru.shift()]; }
  }
  /* soltar lo que se puede volver a pedir: catalogo completo del buscador y categorias guardadas */
  function memTrim(why) {
    var n = 0;
    if (cache.index && !cache.indexQ) { cache.index = null; n++; }
    if (why === 'video') { while (cacheLru.length > 2) { delete cache[cacheLru.shift()]; n++; } }
    if (n) { try { rtLog('memoria: liberado (' + why + ')'); } catch (e) {} }
  }
  function getItems(kind, catId, cb) {
    var k = 'i:' + kind + ':' + catId;
    if (cache[k]) { cb(cache[k]); return; }
    apiGet('action=' + ITEMS[kind] + '&category_id=' + encodeURIComponent(catId), function (r) {
      var list = mapItems(kind, r); r = null; if (kind !== 'live') { list.sort(byNewest); } cachePut(k, list); cb(list);
    }, function () { cb([], true); });
  }
  function pickCats(cats, re) {
    var o = [];
    for (var i = 0; i < cats.length; i++) { if (re.test(plain(cats[i].name))) { o.push(cats[i]); } }
    return o;
  }
  function newFirst(cats) {
    var a = [], b = [];
    for (var i = 0; i < cats.length; i++) { if (NEW_RE.test(plain(cats[i].name))) { a.push(cats[i]); } else { b.push(cats[i]); } }
    return a.concat(b);
  }

  /* ================= NAVEGACION GENERAL ================= */
  var scope = null, curRoot = null, cur = null, screens = [], screen = 'login';
  var popOpen = false, popWhere = null;

  function inList(list, el) { for (var i = 0; i < list.length; i++) { if (list[i] === el) { return true; } } return false; }
  function visibleFz() {
    var out = [], all = scope.querySelectorAll('.fz');
    for (var i = 0; i < all.length; i++) {
      var e = all[i];
      if (e.offsetWidth > 0 && e.offsetHeight > 0) { out.push(e); }
    }
    return out;
  }
  function firstFz() { var l = visibleFz(); return l.length ? l[0] : null; }

  var byPtr = false, ptrAct = false;
  function setCur(el, ptr) {
    if (cur && cur.classList) { cur.classList.remove('on'); }
    cur = el || null;
    if (!el) { return; }
    el.classList.add('on');
    var ai = document.activeElement;
    if (el.tagName === 'INPUT' && !ptr) { try { el.focus(); } catch (x) {} }
    else if (ai && ai.tagName === 'INPUT' && ai !== el) { try { ai.blur(); } catch (y) {} }
    byPtr = !!ptr;
    if (!ptr) { reveal(el); }
    lazy();
    onFocus(el);
    byPtr = false;
  }

  function adjV(c, el) {
    var b = el;
    while (b.parentNode && b.parentNode !== c) { b = b.parentNode; }
    var cr = c.getBoundingClientRect(), br = (b.parentNode === c) ? b.getBoundingClientRect() : el.getBoundingClientRect(), s = scale || 1;
    if (br.height > cr.height - 20 * s) { br = el.getBoundingClientRect(); }
    var pad = 8 * s;
    if (br.top < cr.top + pad) { c.scrollTop -= (cr.top + pad - br.top) / s; }
    else if (br.bottom > cr.bottom - pad) { c.scrollTop += (br.bottom - (cr.bottom - pad)) / s; }
  }
  /* desplazamiento por GPU (transform) en lugar de scroll: se ve fluido y no repinta todo */
  function mover(c) { var m = c.firstChild; while (m && m.nodeType !== 1) { m = m.nextSibling; } return m; }
  function tr(m, x, y, instant) {
    if (!m) { return; }
    m._tx = x || 0; m._ty = y || 0;
    var t = 'translate3d(' + (-m._tx) + 'px,' + (-m._ty) + 'px,0)';
    if (instant) { m.style.webkitTransition = 'none'; m.style.transition = 'none'; }
    else if (m.style.webkitTransition) { m.style.webkitTransition = ''; m.style.transition = ''; }
    m.style.webkitTransform = t; m.style.transform = t;
  }
  function offIn(el, anc, prop) {
    var v = 0, e = el;
    while (e && e !== anc) { v += e[prop]; e = e.offsetParent; }
    return v;
  }
  function adjH(c, el) {
    var m = mover(c); if (!m) { return; }
    var x = m._tx || 0, view = c.offsetWidth, l = offIn(el, m, 'offsetLeft'), r = l + el.offsetWidth, pad = 8, nx = x;
    if (l - x < pad) { nx = Math.max(0, l - pad); }
    else if (r - x > view - 20) {
      nx = r - view + 20;
      /* alinear al borde de una tarjeta para que no queden cortadas a la izquierda */
      for (var ch = m.firstChild; ch; ch = ch.nextSibling) {
        if (ch.nodeType === 1 && ch.offsetLeft >= nx - 2) { if (ch.offsetLeft - pad <= l - pad) { nx = Math.max(0, ch.offsetLeft - pad); } break; }
      }
    }
    if (nx !== x) { tr(m, nx, 0); }
  }
  function adjTV(c, el) {
    var m = mover(c); if (!m) { return; }
    var b = el;
    while (b.parentNode && b.parentNode !== m) { b = b.parentNode; }
    if (b.parentNode !== m) { return; }
    var view = c.offsetHeight, y = m._ty || 0, top, bot, pad = 12, ny = y;
    if (b.offsetHeight <= view - 24) { top = b.offsetTop; bot = top + b.offsetHeight; }
    else { top = offIn(el, m, 'offsetTop'); bot = top + el.offsetHeight; }
    if (top - y < pad) { ny = Math.max(0, top - pad); }
    else if (bot - y > view - pad) { ny = (b.offsetHeight <= view - 24) ? top - pad : bot - view + pad; }
    if (ny !== y) { tr(m, m._tx || 0, ny); }
  }
  function reveal(el) {
    var p = el.parentNode;
    while (p && p !== document.body) {
      if (p.classList) {
        if (p.classList.contains('sv')) { adjV(p, el); }
        if (p.classList.contains('sh')) { adjH(p, el); }
        if (p.classList.contains('tsv') && !(p.id === 'content' && (loadedSec === 'tv' || BILL_SECS[loadedSec]))) { adjTV(p, el); }
      }
      p = p.parentNode;
    }
  }

  var lazyT = null, imgQ = [], imgBusy = 0;
  function lazy() { clearTimeout(lazyT); lazyT = setTimeout(doLazy, 90); }
  /* memoria: una caratula cargada ocupa ~0.7 MB (y mucho mas si el proveedor la manda en tamano original).
     Las que quedan lejos de la pantalla o en pantallas ocultas se sueltan y se vuelven a pedir al acercarse. */
  function imgRelease(e) {
    var u = e.getAttribute('data-bgl'); if (!u) { return; }
    e.removeAttribute('data-bgl'); e.style.backgroundImage = ''; e.setAttribute('data-bg', u);
  }
  function imgReleaseFar(all) {
    var list = document.querySelectorAll('[data-bgl]'), H = window.innerHeight, W = window.innerWidth;
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (all || e.offsetWidth === 0) { imgRelease(e); continue; }
      var r = e.getBoundingClientRect();
      /* margen mayor que el de carga (doLazy) para que no se suelten y pidan una y otra vez */
      if (r.bottom < -1000 || r.top > H + 1500 || r.right < -1200 || r.left > W + 2400) { imgRelease(e); }
    }
  }
  /* fondos grandes (cartelera y ficha): se quitan mientras se ve un video y se devuelven al salir */
  function bigBgPark(park) {
    var l = document.querySelectorAll('#billBg, .ybg');
    for (var i = 0; i < l.length; i++) {
      var e = l[i];
      if (park) { if (e.style.backgroundImage && e.style.backgroundImage !== 'none') { e._bgPark = e.style.backgroundImage; e.style.backgroundImage = 'none'; } }
      else if (e._bgPark) { e.style.backgroundImage = e._bgPark; e._bgPark = null; }
    }
  }
  function doLazy() {
    if (!showPosters || !curRoot) { return; }
    if (screen === 'player') { return; }
    imgReleaseFar(false);
    var list = document.querySelectorAll('[data-bg]');
    var H = window.innerHeight, W = window.innerWidth, cand = [], i;
    for (i = 0; i < list.length; i++) {
      var e = list[i];
      if (e.offsetWidth === 0) { continue; }
      var r = e.getBoundingClientRect();
      if (r.bottom > -500 && r.top < H + 900 && r.right > -600 && r.left < W + 1600) {
        var dx = r.left < 0 ? -r.left : (r.right > W ? r.right - W : 0), dy = r.top < 0 ? -r.top : (r.bottom > H ? r.bottom - H : 0);
        cand.push({ e: e, d: dx + dy * 2 });
      }
    }
    cand.sort(function (a, b) { return a.d - b.d; });
    imgQ = [];
    for (i = 0; i < cand.length; i++) { imgQ.push(cand[i].e); }
    pumpImg();
  }
  function pumpImg() {
    while (imgBusy < 8 && imgQ.length) {
      (function (e) {
        var u = e.getAttribute('data-bg'); if (!u) { return; }
        e.removeAttribute('data-bg');
        var im = new Image(), done = false;
        imgBusy++;
        function fin(ok) {
          if (done) { return; } done = true; imgBusy--;
          im.onload = im.onerror = null; im = null;
          if (ok && e.offsetWidth > 0 && screen !== 'player') { e.style.backgroundImage = 'url("' + u.replace(/"/g, '%22') + '")'; e.setAttribute('data-bgl', u); }
          else { e.setAttribute('data-bg', u); }
          pumpImg();
        }
        im.onload = function () { fin(true); }; im.onerror = function () { fin(false); };
        setTimeout(function () { fin(true); }, 8000);
        im.src = u;
      }(imgQ.shift()));
    }
  }
  /* las caratulas de TMDB se piden en tamano reducido: cargan mucho mas rapido en la TV */
  function imgSz(u, sz) {
    if (!u) { return ''; }
    return u.replace(/(image\.tmdb\.org\/t\/p\/)[^\/]+\//, '$1' + sz + '/');
  }

  function sibFz(el, fwd) {
    var x = fwd ? el.nextSibling : el.previousSibling;
    while (x && !(x.nodeType === 1 && x.classList.contains('fz') && x.offsetWidth > 0)) { x = fwd ? x.nextSibling : x.previousSibling; }
    return x;
  }
  /* caminos rapidos: filas y listas se recorren por hermanos, sin medir toda la pantalla */
  function fastMove(dir) {
    if (!cur || !cur.parentNode || popOpen && !scope.contains(cur)) { return false; }
    var par = cur.parentNode, h = (dir === 'l' || dir === 'r');
    if (h && par.classList && par.classList.contains('rin')) {
      var sb = sibFz(cur, dir === 'r');
      if (!sb && dir === 'r' && par._more) { par._more(); sb = sibFz(cur, true); }
      if (sb) { setCur(sb); if (par._more && dir === 'r') { par._near(sb); } return true; }
      return dir === 'r';
    }
    if (!h && par.id === 'tvList') {
      var sv = sibFz(cur, dir === 'd');
      if (sv) { setCur(sv); return true; }
      return dir === 'd';
    }
    if (!h && par.classList && par.classList.contains('rin') && curRoot === $('sMain')) {
      var blk = par.parentNode && par.parentNode.parentNode;
      if (blk && blk.classList && blk.classList.contains('rowb')) {
        var t = dir === 'd' ? blk.nextSibling : blk.previousSibling;
        while (t && t.nodeType !== 1) { t = dir === 'd' ? t.nextSibling : t.previousSibling; }
        if (!t && dir === 'd') { mainEdge('d'); return true; }
        if (t && t.classList.contains('rowb')) {
          var trin = t.querySelector('.rin'), x = cur.offsetLeft - (par._tx || 0), best = null, bd = 1e9, c = trin ? trin.firstChild : null;
          for (; c; c = c.nextSibling) {
            if (c.nodeType !== 1 || !c.classList.contains('fz')) { continue; }
            var d = Math.abs(c.offsetLeft - (trin._tx || 0) - x);
            if (d < bd) { bd = d; best = c; } else if (best) { break; }
          }
          if (best) { setCur(best); return true; }
        }
      }
    }
    return false;
  }

  function move(dir) {
    /* desde la primera fila, arriba vuelve a los botones de la portada */
    if (dir === 'u' && cur && cur._row === 0 && curRoot === $('sMain') && BILL_SECS[loadedSec] && !popOpen) { mainEdge('u'); return; }
    if (fastMove(dir)) { return; }
    var list = visibleFz();
    if (!list.length) { return; }
    if (!cur || !inList(list, cur)) { setCur(list[0]); return; }
    if (cur._sec && dir === 'r' && curRoot === $('sMain')) { focusContent(); return; }
    var r = cur.getBoundingClientRect(), rcx = r.left + r.width / 2, rcy = r.top + r.height / 2;
    var best = null, bs = 1e12, W = window.innerWidth;
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c === cur) { continue; }
      var q = c.getBoundingClientRect(), qcx = q.left + q.width / 2, qcy = q.top + q.height / 2, gap, lat;
      if (dir === 'd') {
        if (!(qcy > rcy + 2 && q.top > r.top + 2)) { continue; }
        if (q.left >= W - 4 || q.right <= 4) { continue; }
        gap = Math.max(0, q.top - r.bottom); lat = Math.abs(qcx - rcx);
      } else if (dir === 'u') {
        if (!(qcy < rcy - 2 && q.top < r.top - 2)) { continue; }
        if (q.left >= W - 4 || q.right <= 4) { continue; }
        gap = Math.max(0, r.top - q.bottom); lat = Math.abs(qcx - rcx);
      } else if (dir === 'r') {
        if (!(qcx > rcx + 2 && q.left > r.left + 2)) { continue; }
        gap = Math.max(0, q.left - r.right); lat = Math.abs(qcy - rcy);
      } else {
        if (!(qcx < rcx - 2 && q.left < r.left - 2)) { continue; }
        gap = Math.max(0, r.left - q.right); lat = Math.abs(qcy - rcy);
      }
      var sc = gap + lat * ((dir === 'd' || dir === 'u') ? 2 : 4);
      if (sc < bs) { bs = sc; best = c; }
    }
    if (best && best._sec && !cur._sec && curRoot === $('sMain') && secEl[loadedSec]) { best = secEl[loadedSec]; }
    if (best) { setCur(best); } else { onEdge(dir); }
  }

  function activate(el) {
    if (!el) { return; }
    if (el._act) { el._act(); }
    else if (el.tagName === 'INPUT') { try { el.focus(); } catch (e) {} }
  }

  function onEdge(dir) {
    if (screen === 'player') { return; }
    if (curRoot && curRoot._edge && !popOpen) { curRoot._edge(dir); }
  }

  function showBase(root) {
    var all = document.querySelectorAll('.screen'), i;
    for (i = 0; i < all.length; i++) {
      if (all[i]._temp) { if (all[i]._close) { all[i]._close(); } if (all[i].parentNode) { all[i].parentNode.removeChild(all[i]); } }
      else { all[i].style.display = 'none'; }
    }
    screens = []; stopPreview();
    root.style.display = 'block';
    curRoot = root; scope = root; popOpen = false; $('pop').style.display = 'none';
    if (cur && cur.classList) { cur.classList.remove('on'); }
    cur = null;
  }

  function pushScreen(root) {
    screens.push({ root: curRoot, focus: cur, pv: pvCtx });
    stopPreview();
    curRoot.style.display = 'none';
    root._temp = true;
    root.className += ' screen';
    $('app').appendChild(root);
    root.style.display = 'block';
    curRoot = root; scope = root;
    if (cur && cur.classList) { cur.classList.remove('on'); }
    cur = null;
    $('toast').style.display = 'none';
  }

  function popScreen() {
    var e = screens.pop();
    if (!e) { return false; }
    var r = curRoot;
    if (r._close) { r._close(); }
    if (r._temp && r.parentNode) { r.parentNode.removeChild(r); }
    stopPreview();
    curRoot = e.root; scope = e.root;
    e.root.style.display = 'block';
    if (e.pv) { pvCtx = e.pv; if (pvCtx.restart) { schedPreview(pvCtx.restart, 700); } }
    cur = null;
    if (e.focus && scope.contains(e.focus) && e.focus.offsetWidth > 0) { setCur(e.focus); }
    else { setCur(firstFz()); }
    lazy();
    return true;
  }

  function closeApp() { try { window.close(); } catch (e) {} }

  function goBack() {
    if (popOpen) { closePop(); return; }
    if (curRoot && curRoot._back && curRoot._back()) { return; }
    if (screens.length) { popScreen(); return; }
    if (curRoot === $('sMain')) {
      if (cur && cur._sec) { openProfiles(); }
      else if (secEl[loadedSec]) { setCur(secEl[loadedSec]); }
      else { openProfiles(); }
      return;
    }
    if (curRoot === $('sProfiles')) { closeApp(); return; }
    if (curRoot === $('sLogin')) {
      if (profiles.length && accts.length) { openProfiles(); } else { closeApp(); }
    }
  }

  function findFz(t) {
    var el = t;
    while (el && el !== document.body) {
      if (el.classList && el.classList.contains('fz')) { return el; }
      el = el.parentNode;
    }
    return null;
  }

  function onKey(e) {
    var k = e.keyCode;
    var nowT = new Date().getTime(), ts = e.timeStamp || 0;
    if (k >= 37 && k <= 40 && ts > 1e12 && nowT - ts > 200) { e.preventDefault(); return; }
    lastKeyT = nowT;
    if (introOn) { return; }
    if (screen === 'player') { playerKey(e, k); return; }
    var t = e.target, inInp = t && t.tagName === 'INPUT';
    if (k === KEY.UP || k === KEY.DOWN || k === KEY.LEFT || k === KEY.RIGHT) {
      if (inInp && (k === KEY.LEFT || k === KEY.RIGHT)) { return; }
      e.preventDefault();
      move(k === KEY.UP ? 'u' : k === KEY.DOWN ? 'd' : k === KEY.LEFT ? 'l' : 'r');
      return;
    }
    if (k === KEY.ENTER) {
      if (inInp) { return; }
      e.preventDefault(); activate(cur); return;
    }
    if (k === KEY.YELLOW || (k === KEY.DEL && !inInp)) {
      e.preventDefault();
      if (cur && cur._fav) { cur._fav(); }
      return;
    }
    if (k === KEY.BACK || k === KEY.ESC || (k === KEY.BS && !inInp)) {
      e.preventDefault(); goBack(); return;
    }
    if (k === KEY.BLUE) {
      e.preventDefault();
      showPosters = !showPosters; LS.set('tl_posters', showPosters);
      toast('Imagenes: ' + (showPosters ? 'si' : 'no'));
      if (showPosters) { lazy(); }
    }
  }

  function bindPointer() {
    var app = $('app');
    app.addEventListener('mousemove', function (e) {
      if (e.clientX !== lastMX || e.clientY !== lastMY) { lastMX = e.clientX; lastMY = e.clientY; lastMoveT = new Date().getTime(); }
    }, false);
    app.addEventListener('mouseover', function (e) {
      /* el puntero solo mueve el foco si de verdad se movio; si no, un scroll bajo el puntero quita el foco del control */
      if (new Date().getTime() - lastMoveT > 250 || new Date().getTime() - lastKeyT < 400) { return; }
      var el = findFz(e.target);
      if (!el || el === cur || screen === 'player') { return; }
      if (!scope.contains(el)) { return; }
      setCur(el, true);
    }, false);
    app.addEventListener('click', function (e) {
      var el = findFz(e.target);
      if (!el || !scope.contains(el)) {
        if (popOpen && e.target === $('pop')) { closePop(); }
        return;
      }
      if (el !== cur) { setCur(el, true); }
      ptrAct = true; activate(el); ptrAct = false;
    }, false);
    function wheel(e) {
      var d = (e.deltaY != null) ? e.deltaY : (e.wheelDelta ? -e.wheelDelta : 0);
      if (!d) { return; }
      var p = e.target;
      while (p && p !== document.body) {
        if (p.classList && p.classList.contains('tsv')) {
          var m = mover(p); if (!m) { return; }
          var mx = Math.max(0, m.offsetHeight - p.offsetHeight);
          tr(m, m._tx || 0, Math.max(0, Math.min(mx, (m._ty || 0) + (d > 0 ? 300 : -300))));
          lazy(); e.preventDefault(); return;
        }
        if (p.classList && p.classList.contains('sv')) {
          p.scrollTop += (d > 0 ? 260 : -260);
          if (p._onScroll) { p._onScroll(); }
          lazy(); e.preventDefault(); return;
        }
        p = p.parentNode;
      }
    }
    app.addEventListener('wheel', wheel, false);
    app.addEventListener('mousewheel', wheel, false);
  }

  /* ================= PERFILES ================= */
  function openProfiles() {
    showBase($('sProfiles'));
    screen = 'profiles';
    $('pfMsg').textContent = '';
    renderProfiles();
    var f = $('pfRow').childNodes[0];
    setCur(f);
  }

  function renderProfiles() {
    var box = $('pfRow'); box.innerHTML = '';
    var i;
    for (i = 0; i < profiles.length; i++) {
      (function (p) {
        var d = mkdiv('pf fz', '<div class="av" style="background:' + p.color + '">' + esc((p.name || '?').charAt(0).toUpperCase()) +
          '</div><div class="nm">' + esc(p.name) + '</div><div class="kd">' + (p.kids ? 'Infantil' : '&nbsp;') + '</div>');
        d._act = function () { selectProfile(p); };
        d._fav = function () { openProfEdit(p); };
        box.appendChild(d);
      }(profiles[i]));
    }
    if (profiles.length < 5) {
      var add = mkdiv('pf add fz', '<div class="av">+</div><div class="nm">Agregar perfil</div><div class="kd">&nbsp;</div>');
      add._act = function () { openProfEdit(null); };
      box.appendChild(add);
    }
  }

  function selectProfile(p) {
    curProfile = p;
    LS.set('rt_lastp', p.id);
    if (acct && userInfo) { enterMain(); return; }
    if (!accts.length) { openLogin(); return; }
    $('pfMsg').textContent = 'Conectando...';
    connect(accts[0], function () { enterMain(); }, function (err) {
      $('pfMsg').textContent = '';
      openLogin(err);
    });
  }

  function openProfEdit(p) {
    var isNew = !p;
    var st = { name: p ? p.name : '', color: p ? p.color : COLORS[profiles.length % COLORS.length], kids: p ? !!p.kids : false };
    var root = mkdiv('', '');
    root.innerHTML = '<div class="backbtn fz">&lt; Atr&aacute;s</div><div class="scrtitle">' + (isNew ? 'Nuevo perfil' : 'Editar perfil') + '</div>' +
      '<div class="fform"><div class="lbl">Nombre</div><input class="inp fz pfname" type="text" maxlength="14" autocomplete="off">' +
      '<div class="lbl">Color</div><div class="cols pfcols"></div>' +
      '<div class="lbl">Tipo de perfil</div><div class="btn fz pfkids" style="margin-top:0"></div>' +
      '<div style="margin-top:20px"><div class="btn fz pfsave" style="margin-top:0;margin-right:20px">Guardar</div>' +
      '<div class="btn fz pfdel" style="margin-top:0;display:none">Eliminar</div></div></div>';
    pushScreen(root);
    var inp = root.querySelector('.pfname'); inp.value = st.name;
    root.querySelector('.backbtn')._act = function () { popScreen(); };
    var cols = root.querySelector('.pfcols');
    function paintColors() {
      cols.innerHTML = '';
      for (var i = 0; i < COLORS.length; i++) {
        (function (c) {
          var d = mkdiv('cdot fz' + (st.color === c ? ' sel' : ''), '');
          d.style.background = c;
          d._act = function () { st.color = c; paintColors(); var n = cols.childNodes; for (var j = 0; j < n.length; j++) { if (n[j].style.background && n[j].classList.contains('sel')) { setCur(n[j]); } } };
          cols.appendChild(d);
        }(COLORS[i]));
      }
    }
    paintColors();
    var kb = root.querySelector('.pfkids');
    function paintKids() { kb.textContent = st.kids ? 'Perfil infantil: SI (solo contenido kids)' : 'Perfil normal'; }
    paintKids();
    kb._act = function () { st.kids = !st.kids; paintKids(); };
    root.querySelector('.pfsave')._act = function () {
      var nm = trim(inp.value);
      if (!nm) { toast('Escribe un nombre'); return; }
      if (isNew) { profiles.push({ id: 'p' + (new Date().getTime()), name: nm, color: st.color, kids: st.kids }); }
      else { p.name = nm; p.color = st.color; p.kids = st.kids; }
      saveProfiles();
      popScreen(); renderProfiles(); setCur($('pfRow').childNodes[0]);
    };
    var del = root.querySelector('.pfdel');
    if (!isNew && profiles.length > 1) {
      del.style.display = 'inline-block';
      del._act = function () {
        for (var i = 0; i < profiles.length; i++) { if (profiles[i] === p) { profiles.splice(i, 1); break; } }
        saveProfiles();
        try { window.localStorage.removeItem('rt_fav_' + p.id); window.localStorage.removeItem('rt_hist_' + p.id); } catch (e) {}
        popScreen(); renderProfiles(); setCur($('pfRow').childNodes[0]);
      };
    }
    setCur(inp);
  }

  /* ================= LOGIN / CUENTAS ================= */
  function saveAccts() { LS.set('tl_accts', accts); }

  function renderSaved() {
    var box = $('savedList');
    box.innerHTML = '';
    for (var i = 0; i < accts.length; i++) {
      (function (a) {
        var row = mkdiv('srow', '');
        var d = mkdiv('it fz', esc(a.user + '  @  ' + a.host.replace(/^https?:\/\//, '')));
        d._act = function () { loginWith({ host: a.host, user: a.user, pass: a.pass }); };
        d._fav = function () { askDelAcct([a]); };
        var x = mkdiv('itdel fz', 'Eliminar');
        x._act = function () { askDelAcct([a]); };
        row.appendChild(d); row.appendChild(x);
        box.appendChild(row);
      }(accts[i]));
    }
    if (accts.length > 1) {
      var all = mkdiv('itdel all fz', 'Eliminar todas (' + accts.length + ')');
      all._act = function () { askDelAcct(accts.slice(0)); };
      box.appendChild(all);
    }
    var lb = $('sLogin').querySelector('.saved .lbl');
    if (lb) { lb.textContent = accts.length ? 'Cuentas y listas guardadas' : ''; }
  }
  /* eliminar cuentas / listas guardadas (con confirmacion) */
  function askDelAcct(arr) {
    var one = arr.length === 1, a0 = arr[0];
    openPop(one ? '¿Eliminar "' + a0.user + ' @ ' + a0.host.replace(/^https?:\/\//, '') + '"?' : '¿Eliminar las ' + arr.length + ' cuentas guardadas?', [
      { label: one ? 'Sí, eliminar' : 'Sí, eliminar todas', act: function () {
        for (var i = 0; i < arr.length; i++) {
          for (var j = accts.length - 1; j >= 0; j--) { if (accts[j] === arr[i]) { accts.splice(j, 1); } }
          if ($('iHost').value === normHost(arr[i].host) && $('iUser').value === arr[i].user) { $('iHost').value = ''; $('iUser').value = ''; $('iPass').value = ''; }
        }
        saveAccts();
        closePop();
        renderSaved();
        setCur(accts.length ? $('savedList').querySelector('.it') : $('bPhone'));
        toast(one ? 'Eliminada' : 'Se eliminaron ' + arr.length);
      } },
      { label: 'Cancelar', act: function () { closePop(); } }
    ]);
  }

  function openLogin(err) {
    showBase($('sLogin'));
    screen = 'login';
    $('loginMsg').textContent = err ? (err + '. Revisa servidor y puerto.') : '';
    renderSaved();
    var last = accts.length ? accts[0] : null;
    if (last && !$('iHost').value) { $('iHost').value = last.host; $('iUser').value = last.user; $('iPass').value = last.pass; }
    $('bLogin')._act = loginFromInputs;
    $('bPhone')._act = function () { openPhoneLink('xtream'); };
    setCur(accts.length ? $('bLogin') : $('bPhone'));
  }

  function connect(a, ok, fail) {
    var host = normHost(a.host), user = trim(a.user), pass = trim(a.pass);
    acct = { host: host, user: user, pass: pass };
    api('', function (d) {
      var ui = d && d.user_info;
      if (!ui) { acct = null; fail('Ese servidor no parece Xtream'); return; }
      if (String(ui.auth) !== '1') { acct = null; fail('Usuario o contrasena incorrectos'); return; }
      if (ui.status && ui.status !== 'Active') { acct = null; fail('Cuenta no activa: ' + ui.status); return; }
      userInfo = ui;
      var out = [{ host: acct.host, user: acct.user, pass: acct.pass }];
      for (var i = 0; i < accts.length; i++) {
        if (!(accts[i].host === acct.host && accts[i].user === acct.user)) { out.push(accts[i]); }
      }
      accts = out.slice(0, 20); saveAccts();
      cache = {};
      cacheLru = [];
      ok();
    }, function (err) { acct = null; fail(err); });
  }

  function loginWith(a) {
    var raw = a.rawHost || '';
    var mu = /[?&]username=([^&\s]+)/.exec(raw), mp = /[?&]password=([^&\s]+)/.exec(raw);
    if (mu && !a.user) { a.user = decodeURIComponent(mu[1]); }
    if (mp && !a.pass) { a.pass = decodeURIComponent(mp[1]); }
    a.host = normHost(a.host); a.user = trim(a.user); a.pass = trim(a.pass);
    if (!a.host || !a.user || !a.pass) { $('loginMsg').textContent = 'Completa servidor, usuario y contrasena.'; return; }
    $('iHost').value = a.host; $('iUser').value = a.user; $('iPass').value = a.pass;
    $('loginMsg').textContent = 'Conectando...';
    connect(a, function () {
      if (curProfile) { enterMain(); } else { openProfiles(); }
    }, function (err) { $('loginMsg').textContent = err + '. Revisa servidor y puerto (ej: http://servidor.com:8080).'; });
  }
  function loginFromInputs() {
    loginWith({ host: $('iHost').value, rawHost: $('iHost').value, user: $('iUser').value, pass: $('iPass').value });
  }

  /* ================= PANTALLA PRINCIPAL (estilo Netflix) =================
     Menu lateral que se despliega, portada grande arriba que muestra el titulo seleccionado,
     filas abajo que se mueven con la tarjeta grafica. Sin vistas previas automaticas (no abren conexiones extra). */
  var SECS = [['search', 'Buscar', 'search', 1], ['home', 'Inicio', 'home'], ['series', 'Series', 'series'], ['movie', 'Películas', 'movie'],
    ['tv', 'TV en vivo', 'tv'], ['mylist', 'Mi lista', 'plus'], ['lists', 'Listas M3U', 'lists'], ['me', 'Mi cuenta', 'user', 1]];
  var BILL_SECS = { home: 1, series: 1, movie: 1 };
  var secEl = {}, loadedSec = '', secToken = 0, secTimer = null;
  var rowState = null, tvState = null;

  function enterMain() {
    secCache = {};
    var main = $('sMain');
    showBase(main);
    screen = 'main';
    main._edge = mainEdge;
    loadProfileData();
    buildSide();
    loadedSec = '';
    showSection('home', true);
    tickClock();
  }
  function paintChip() {}
  function buildTop() {}
  function showWeather() {}

  function buildSide() {
    var side = $('side'); side.innerHTML = ''; side.className = '';
    side.appendChild(mkdiv('spf', '<div class="av" style="background:' + curProfile.color + '">' + esc(curProfile.name.charAt(0).toUpperCase()) +
      '</div><span class="tx">' + esc(curProfile.name) + '</span>'));
    secEl = {};
    for (var i = 0; i < SECS.length; i++) {
      if (isKids() && !(SECS[i][0] === 'home' || SECS[i][0] === 'search' || SECS[i][0] === 'me')) { continue; }
      (function (s) {
        var d = mkdiv('si fz', ico(s[2]) + '<span class="tx">' + s[1] + '</span>');
        d._side = true;
        if (s[3]) { d._act = function () { if (s[0] === 'search') { openSearch(); } else { openMe(); } }; }
        else {
          d._sec = s[0];
          d._act = function () { if (s[0] !== loadedSec) { clearTimeout(secTimer); showSection(s[0], true); } else { focusContent(); } };
          secEl[s[0]] = d;
        }
        side.appendChild(d);
      }(SECS[i]));
    }
  }

  function tickClock() {
    var c = $('clock'); if (!c) { return; }
    var d = new Date(), h = d.getHours(), ap = h >= 12 ? 'PM' : 'AM';
    h = h % 12; if (h === 0) { h = 12; }
    c.textContent = two(h) + ':' + two(d.getMinutes()) + ' ' + ap;
  }

  function focusContent() {
    if (BILL_SECS[loadedSec] && rowState) {
      var b = $('billBtns').querySelector('.fz');
      if (b) { billBtns(true); tr($('cRows'), 0, 0); setCur(b); return; }
    }
    var l = $('content').querySelectorAll('.fz'), i;
    for (i = 0; i < l.length; i++) { if (l[i].offsetWidth > 0) { setCur(l[i]); return; } }
  }

  function onFocus(el) {
    if (curRoot === $('sMain')) {
      var side = $('side'), inSide = !!el._side;
      if (inSide && side.className.indexOf('open') < 0) { side.className = 'open'; }
      else if (!inSide && side.className.indexOf('open') >= 0) { side.className = ''; }
      if (el._sec) {
        for (var k in secEl) { if (secEl.hasOwnProperty(k)) { secEl[k].classList.remove('cur'); } }
        el.classList.add('cur');
        if (el._sec !== loadedSec && !byPtr) {
          clearTimeout(secTimer);
          secTimer = setTimeout(function () { showSection(el._sec, false); }, 450);
        }
      }
      if (BILL_SECS[loadedSec] && !inSide) {
        if (el._it && el._row != null) { billFor(el._it); billBtns(false); snapRow(el); }
        else if (el._bill) { billBtns(true); tr($('cRows'), 0, 0); if (rowState && rowState.hero) { billFor(rowState.hero, true); } }
      }
    }
    if (el._row != null && rowState && el._row + 2 >= rowState.n) { ensureRows(rowState.n + 2); }
    if (el._onFocus && !byPtr) { el._onFocus(); }
  }
  /* la fila elegida sube y queda fija justo debajo de la portada (como Netflix) */
  function snapRow(el) {
    var r = el;
    while (r && !(r.classList && r.classList.contains('rowb'))) { r = r.parentNode; }
    if (r && r.parentNode === $('cRows')) { tr($('cRows'), 0, r.offsetTop); }
  }

  function mainEdge(dir) {
    if (dir === 'd' && rowState && rowState.n < rowState.defs.length) { ensureRows(rowState.n + 1); }
    if (dir === 'u' && BILL_SECS[loadedSec] && cur && cur._row != null) {
      var b = $('billBtns').querySelector('.fz');
      if (b) { billBtns(true); tr($('cRows'), 0, 0); setCur(b); }
    }
    if (dir === 'l' && cur && !cur._side) { setCur(secEl[loadedSec] || $('side').querySelector('.si')); }
  }

  function setContent(html) { var h = $('cRows'); h.innerHTML = html; tr(h, 0, 0, true); }

  var secCache = {};
  function stashSection() {
    var h = $('cRows'), old = loadedSec;
    if (!BILL_SECS[old] || !h.firstChild || !rowState) { return; }
    var nodes = [], c;
    for (c = h.firstChild; c; c = c.nextSibling) { nodes.push(c); }
    secCache[old] = { nodes: nodes, rs: rowState, at: new Date().getTime(), acct: acct ? acct.host + acct.user : '', pf: curProfile ? curProfile.id : '' };
  }
  function unstashSection(name) {
    var c = secCache[name], h = $('cRows'), i;
    if (!c || new Date().getTime() - c.at > 20 * 60 * 1000 || c.acct !== (acct ? acct.host + acct.user : '') || c.pf !== (curProfile ? curProfile.id : '')) { delete secCache[name]; return false; }
    h.innerHTML = '';
    var frag = document.createDocumentFragment();
    for (i = 0; i < c.nodes.length; i++) { frag.appendChild(c.nodes[i]); }
    h.appendChild(frag);
    tr(h, 0, 0, true);
    rowState = c.rs;
    delete secCache[name];
    lazy();
    return true;
  }

  function showSection(name, focusIt) {
    stashSection();
    loadedSec = name; secToken++; rowState = null; tvState = null;
    stopPreview(); pvCtx = null;
    var main = $('sMain'), tok = secToken;
    main.className = 'screen' + (BILL_SECS[name] ? ' withbill' : ' nobill');
    $('cRows').className = '';
    if (secEl[name]) { for (var k in secEl) { if (secEl.hasOwnProperty(k)) { secEl[k].classList.remove('cur'); } } secEl[name].classList.add('cur'); }
    if (BILL_SECS[name]) { billReset(); }
    if (BILL_SECS[name] && unstashSection(name)) {
      if (rowState && rowState.hero) { billFor(rowState.hero, true); billBtns(true); }
      if (focusIt) { focusContent(); }
      return;
    }
    if (name === 'tv') { buildTv(focusIt); return; }
    if (name === 'lists') { renderListsSection(); if (focusIt) { focusContent(); } return; }
    if (name === 'mylist') { buildMyList(focusIt); return; }
    setContent('<div class="loading">Cargando...</div>');
    getCats('movie', function (mc, e1) {
      getCats('series', function (sc, e2) {
        if (tok !== secToken) { return; }
        if (e1 && e2) { setContent('<div class="loading">No se pudo cargar el catálogo. Revisa la conexión.</div>'); return; }
        var defs = [], i, a, b, lt = latestGet();
        if (name === 'home' && !isKids()) {
          var cont = contList(); if (cont.length) { defs.push({ title: 'Seguir viendo', kind: 'mix', list: cont, cont: true }); }
          var ml = myListItems(); if (ml.length) { defs.push({ title: 'Mi lista', kind: 'mix', list: ml }); }
        }
        if (!isKids()) {
          if (lt && (name === 'home' || name === 'movie') && lt.m.length) { defs.push({ title: 'Estrenos recién agregados', kind: 'movie', list: lt.m }); }
          if (lt && (name === 'home' || name === 'series') && lt.s.length) { defs.push({ title: 'Series recién actualizadas', kind: 'series', list: lt.s }); }
          if (name === 'home' || name === 'movie' || name === 'series') { latestRefresh(); }
        }
        if (isKids()) {
          a = pickCats(mc, KIDS_RE); b = pickCats(sc, KIDS_RE);
          for (i = 0; i < Math.max(a.length, b.length); i++) {
            if (b[i]) { defs.push({ title: b[i].name, kind: 'series', id: b[i].id }); }
            if (a[i]) { defs.push({ title: a[i].name, kind: 'movie', id: a[i].id }); }
          }
        } else if (name === 'home') {
          a = newFirst(mc); b = newFirst(sc);
          for (i = 0; i < 8; i++) {
            if (a[i]) { defs.push({ title: a[i].name, kind: 'movie', id: a[i].id }); }
            if (b[i]) { defs.push({ title: b[i].name, kind: 'series', id: b[i].id }); }
          }
        } else if (name === 'movie') {
          a = newFirst(mc);
          for (i = 0; i < a.length; i++) { defs.push({ title: a[i].name, kind: 'movie', id: a[i].id }); }
        } else {
          b = newFirst(sc);
          for (i = 0; i < b.length; i++) { defs.push({ title: b[i].name, kind: 'series', id: b[i].id }); }
        }
        if (!defs.length) { setContent('<div class="loading">No hay categorías para esta sección en tu cuenta.</div>'); return; }
        startRows(defs, focusIt);
      });
    });
  }

  /* "Seguir viendo": peliculas empezadas y series que estas viendo */
  function contList() {
    var out = [], i, h;
    for (i = 0; i < hist.length && out.length < 20; i++) {
      h = hist[i];
      if ((h.t === 'movie' || h.t === 'url') && getPos(h) > 30) { out.push(h); }
      else if (h.t === 'series') { out.push(h); }
    }
    return out;
  }
  function myListItems() {
    var out = [];
    for (var i = 0; i < favs.length && out.length < 40; i++) { if (favs[i].t === 'movie' || favs[i].t === 'series') { out.push(favs[i]); } }
    return out;
  }
  function cleanTitle(n) { return String(n || '').replace(/\s*\((19|20)\d\d\)\s*$/, '').replace(/\s+T\d+\s+E\d+$/, ''); }

  /* ---------- portada grande (billboard) ---------- */
  var billT = null, billIT = null, billCur = null;
  function billReset() {
    billCur = null;
    var bg = $('billBg'); bg._k = ''; bg.style.backgroundImage = 'none'; bg.className = '';
    $('billTitle').textContent = ''; $('billMeta').textContent = ''; $('billPlot').textContent = ''; $('billKind').textContent = '';
    $('billBtns').innerHTML = ''; billBtns(false);
  }
  function billBtns(show) { var b = $('billBtns'); if (b) { b.style.display = show ? 'block' : 'none'; } }
  function billFor(it, now) {
    billCur = it;
    clearTimeout(billT); clearTimeout(billIT);
    billT = setTimeout(function () { billPaint(it); }, now ? 0 : 140);
    billIT = setTimeout(function () { billInfo(it); }, now ? 50 : 650);
  }
  function billPaint(it) {
    if (billCur !== it) { return; }
    var bg = $('billBg'), u = (it.backdrop && showPosters) ? imgSz(it.backdrop, 'w1280') : '';
    var key = u || ('p:' + (it.icon || ''));
    if (bg._k !== key) {
      bg._k = key;
      if (u) { bg.className = 'bd'; bg.style.backgroundImage = 'url("' + u.replace(/"/g, '%22') + '")'; }
      else if (it.icon && showPosters) { bg.className = 'po'; bg.style.backgroundImage = 'url("' + imgSz(it.icon, 'w500').replace(/"/g, '%22') + '")'; }
      else { bg.className = ''; bg.style.backgroundImage = 'none'; }
    }
    $('billKind').textContent = it.t === 'series' ? 'S E R I E' : (it.t === 'movie' ? 'P E L Í C U L A' : '');
    $('billTitle').textContent = cleanTitle(it.name);
    var meta = [], r = parseFloat(it.rating);
    if (it.yr) { meta.push(it.yr); } else if (it.rel) { var m = /(19|20)\d\d/.exec(String(it.rel)); if (m) { meta.push(m[0]); } }
    if (r > 0) { meta.push('★ ' + r.toFixed(1)); }
    if (it.dur) { meta.push(it.dur); }
    if (it.genre) { meta.push(String(it.genre).split(/[,\/]/).slice(0, 3).join(' · ')); }
    $('billMeta').textContent = meta.join('     ');
    var pl = it.plot || ''; if (pl.length > 240) { pl = pl.slice(0, 237) + '...'; }
    $('billPlot').textContent = pl;
  }
  /* datos extra de la pelicula (fondo y resumen): solo si te quedas en ella un momento */
  function billInfo(it) {
    if (billCur !== it || it.t !== 'movie' || it._inf || !acct) { return; }
    it._inf = 1;
    apiGet('action=get_vod_info&vod_id=' + encodeURIComponent(it.id), function (d) {
      var inf = d && d.info; if (!inf) { return; }
      vodInfoApply(it, inf);
      if (billCur === it) { billPaint(it); }
    }, function () {});
  }
  function vodInfoApply(it, inf) {
    it.plot = inf.plot || inf.description || it.plot; it.rel = inf.releasedate || inf.release_date || it.rel;
    it.genre = inf.genre || it.genre; it.cast = inf.cast || inf.actors || it.cast; it.dir = inf.director || it.dir;
    it.dur = inf.duration || it.dur; it.country = inf.country || it.country;
    if (inf.video && inf.video.height) { it.vh = parseInt(inf.video.height, 10) || 0; }
    if (inf.rating) { it.rating = inf.rating; }
    var bd = inf.backdrop_path; if (bd && bd.length && typeof bd !== 'string') { it.backdrop = fixIcon(bd[0]); } else if (typeof bd === 'string' && bd) { it.backdrop = fixIcon(bd); }
  }
  function billHero(it) {
    var box = $('billBtns'); box.innerHTML = '';
    var p = mkdiv('bb fz', svgI('play') + '<span>Reproducir</span>'), m = mkdiv('bb sec fz', svgI('info') + '<span>Más información</span>');
    p._bill = true; m._bill = true;
    p._act = function () { if (it.t === 'series') { openDetail(it); } else { play(it, [it], 0); } };
    m._act = function () { openDetail(it); };
    box.appendChild(p); box.appendChild(m);
  }

  function startRows(defs, focusIt) {
    $('cRows').innerHTML = ''; tr($('cRows'), 0, 0, true);
    rowState = { defs: defs, n: 0, busy: false, hero: null, focusIt: !!focusIt };
    ensureRows(3);
  }

  function ensureRows(upTo) {
    var rs = rowState;
    if (!rs || rs.busy || rs.n >= rs.defs.length || rs.n >= upTo) { return; }
    rs.busy = true;
    var i = rs.n, def = rs.defs[i];
    var getL = def.list ? function (k, id, cb) { cb(def.list); } : getItems;
    getL(def.kind, def.id, function (list) {
      if (rowState !== rs) { return; }
      rs.busy = false; rs.n = i + 1;
      if (i === 0 && loadedSec === 'home') { popular = list.slice(0, 10); }
      renderRow(i, def, list, 0);
      if (!rs.hero && list.length) {
        /* portada: el primer titulo de la primera fila que no sea "Seguir viendo" */
        var pick = def.cont ? null : list[0];
        if (pick) {
          rs.hero = pick; billHero(pick); billFor(pick, true); billBtns(true);
          if (rs.focusIt && !(cur && cur._side && curRoot === $('sMain'))) { setCur($('billBtns').querySelector('.fz')); }
        }
      }
      if (rs.n === 1 && !$('cRows').firstChild) { setContent('<div class="loading">Sin elementos.</div>'); }
      if (rs.n < upTo) { ensureRows(upTo); }
      lazy();
    });
  }

  function openItem(it, list, idx) {
    if (it.t === 'live' || it.t === 'episode' || it.t === 'url') { play(it, list, idx); }
    else { openDetail(it); }
  }

  function makeCard(it, list, idx, rowIdx) {
    var sq = (it.t === 'live');
    var d = mkdiv('card fz' + (sq ? ' sq' : ''), '');
    var img = it.icon && showPosters, pos = (it.t === 'movie' || it.t === 'url') ? getPos(it) : 0, du = parseDur(it.dur);
    d.innerHTML = '<div class="pst"' + (img ? ' data-bg="' + esc(imgSz(it.icon, 'w342')) + '"' : '') + '>' +
      (img ? '' : '<div class="pn">' + esc(cleanTitle(it.name)) + '</div>') +
      (isFav(it) ? '<span class="fav">' + svgI('ok') + '</span>' : '') +
      (pos > 30 ? '<div class="prg"><i style="width:' + (du > 0 ? Math.min(100, Math.round(pos * 100 / du)) : 35) + '%"></i></div>' : '') +
      '</div><div class="nm">' + esc(cleanTitle(it.name)) + '</div>';
    d._it = it; d._row = rowIdx;
    d._act = function () { openItem(it, list, idx); };
    d._fav = function () {
      if (toggleFav(it)) {
        var p = d.querySelector('.pst'), f = p.querySelector('.fav');
        if (isFav(it) && !f) { var s = document.createElement('span'); s.className = 'fav'; s.innerHTML = svgI('ok'); p.appendChild(s); }
        else if (!isFav(it) && f) { p.removeChild(f); }
      }
    };
    return d;
  }

  function renderRow(i, def, list, start) {
    var all = list.slice(start, start + 60);
    if (!all.length) { return; }
    var host = $('cRows');
    var b = mkdiv('rowb', '<div class="rt2">' + esc(def.title) + '</div>');
    var sh = mkdiv('sh hrow', ''), rin = mkdiv('rin', ''), shown = 0, moreEl = null;
    function add(n) {
      var end = Math.min(all.length, shown + n), frag = document.createDocumentFragment();
      for (; shown < end; shown++) { frag.appendChild(makeCard(all[shown], list, start + shown, i)); }
      if (moreEl) { rin.insertBefore(frag, moreEl); } else { rin.appendChild(frag); }
      if (shown >= all.length) {
        rin._more = null;
        if (list.length > start + all.length && !moreEl) {
          moreEl = mkdiv('card more fz', '<div class="pst"><div class="pn">Ver todo</div></div><div class="nm">&nbsp;</div>');
          moreEl._row = i; moreEl._it = null;
          moreEl._act = function () { openGridList(def.title, list, {}); };
          rin.appendChild(moreEl);
        }
      }
      lazy();
    }
    rin._more = function () { add(12); };
    rin._near = function (el) {
      if (!rin._more) { return; }
      var k = 0, x = el; while (x && k < 8) { x = x.nextSibling; k++; }
      if (!x) { rin._more(); }
    };
    add(14);
    sh.appendChild(rin); b.appendChild(sh); host.appendChild(b);
  }

  /* ---------- Mi lista ---------- */
  function buildMyList(focusIt) {
    var host = $('cRows'); host.innerHTML = ''; tr(host, 0, 0, true);
    var list = [], i;
    for (i = 0; i < favs.length; i++) { list.push(favs[i]); }
    host.appendChild(mkdiv('sect', 'Mi lista'));
    if (!list.length) { host.appendChild(mkdiv('lnote', 'Todavía no agregaste nada. En la ficha de una película o serie elige "Mi lista", o pulsa AMARILLO sobre una carátula.')); return; }
    var g = mkdiv('ggrid', '');
    for (i = 0; i < list.length; i++) {
      (function (k) {
        var c = makeCard(list[k], list, k, null);
        c._fav = function () {
          var fi = favIndex(list[k]); if (fi >= 0) { favs.splice(fi, 1); saveFavs(); }
          var nx = c.nextSibling || c.previousSibling; c.parentNode.removeChild(c);
          if (nx) { setCur(nx); } else { setCur(secEl.mylist); }
          toast('Quitado de Mi lista');
        };
        g.appendChild(c);
      }(i));
    }
    host.appendChild(g);
    lazy();
    if (focusIt) { setCur(g.firstChild); }
  }

  function latestKey() { return 'rt_latest_' + (acct ? (acct.host + '|' + acct.user) : ''); }
  function latestGet() {
    var o = LS.get(latestKey(), null);
    if (!o || !o.m) { return null; }
    var i;
    for (i = 0; i < o.m.length; i++) { o.m[i].t = 'movie'; }
    for (i = 0; i < o.s.length; i++) { o.s[i].t = 'series'; }
    return o;
  }
  var latestBusy = false;
  function latestRefresh() {
    var o = LS.get(latestKey(), null), now = new Date().getTime();
    if (latestBusy || screen === 'player' || (o && o.at && now - o.at < 24 * 3600 * 1000)) { return; }
    latestBusy = true;
    var res = { m: [], s: [], at: now };
    function top(kind, d) {
      var best = [], i, s, ad, it;
      if (!d || !d.length) { return best; }
      for (i = 0; i < d.length; i++) {
        s = d[i];
        ad = parseInt(kind === 'movie' ? s.added : s.last_modified, 10) || 0;
        if (best.length >= 30 && ad <= best[best.length - 1].ad) { continue; }
        if (adultItem(s.name, s.is_adult)) { continue; }
        if (kind === 'movie') { it = { id: s.stream_id, name: s.name, ext: s.container_extension || 'mp4', icon: fixIcon(s.stream_icon), rating: s.rating, cat: s.category_id, ad: ad }; }
        else { it = { id: s.series_id, name: s.name, icon: fixIcon(s.cover), rating: s.rating, cat: s.category_id, ad: ad, rel: s.releaseDate || s.release_date }; }
        if (adultCatId(kind, it.cat)) { continue; }
        best.push(it); best.sort(function (a, b) { return b.ad - a.ad; });
        if (best.length > 30) { best.length = 30; }
      }
      return best;
    }
    setTimeout(function () {
      if (screen === 'player') { latestBusy = false; return; }
      apiGet('action=get_vod_streams', function (d) {
        res.m = top('movie', d); d = null;
        apiGet('action=get_series', function (d2) {
          res.s = top('series', d2); d2 = null; latestBusy = false;
          if (res.m.length || res.s.length) { LS.set(latestKey(), res); }
        }, function () { latestBusy = false; });
      }, function () { latestBusy = false; });
    }, 5000);
  }
  function adultCatId(kind, id) {
    var cs = cache['c:' + kind]; if (!cs) { return false; }
    for (var i = 0; i < cs.length; i++) { if (String(cs[i].id) === String(id)) { return false; } }
    return true;
  }

  /* ---------- EXPLORAR ---------- */
  function buildExplore() {
    var tok = secToken;
    setContent('<div class="loading">Cargando...</div>');
    getCats('movie', function (mc) {
      getCats('series', function (sc) {
        getCats('live', function (lc) {
          if (tok !== secToken) { return; }
          var host = $('cRows'); host.innerHTML = ''; tr(host, 0, 0, true);
          function group(title, cats) {
            if (!cats.length) { return; }
            host.appendChild(mkdiv('exh', esc(title)));
            var box = mkdiv('chips', '');
            for (var i = 0; i < cats.length; i++) {
              (function (c) {
                var d = mkdiv('chip fz', esc(c.name));
                d._act = function () { openGridCat(c); };
                box.appendChild(d);
              }(cats[i]));
            }
            host.appendChild(box);
          }
          group('PELICULAS', mc); group('SERIES', sc); group('TV EN VIVO', lc);
          if (!host.firstChild) { setContent('<div class="loading">No hay categorias.</div>'); }
          lazy();
        });
      });
    });
  }

  /* ---------- TV EN VIVO: categorias a la izquierda, canales a la derecha (sin vista previa) ---------- */
  var epgT = null, tvCatT = null;
  function buildTv(focusIt) {
    var tok = secToken;
    setContent('<div class="sect">TV en vivo</div><div id="tvCats" class="sv"></div><div id="tvList" class="sv"></div><div id="tvEpg"></div>');
    tvState = { cats: [], cat: null, list: [] };
    $('tvList').innerHTML = '<div class="loading">Cargando canales...</div>';
    getCats('live', function (cs) {
      if (tok !== secToken) { return; }
      tvState.cats = cs;
      var box = $('tvCats');
      var fc = mkdiv('tcat fz', svgI('ok', 'tci') + '<span>Favoritos</span>');
      fc._act = fc._onFocus = function () { tvPickCat(null, fc); };
      box.appendChild(fc);
      for (var i = 0; i < cs.length; i++) {
        (function (c) {
          var d = mkdiv('tcat fz', '<span>' + esc(c.name) + '</span>');
          d._act = function () { tvPickCat(c, d, true); };
          d._onFocus = function () { tvPickCat(c, d); };
          box.appendChild(d);
        }(cs[i]));
      }
      if (!cs.length) { $('tvList').innerHTML = '<div class="loading">No hay canales.</div>'; return; }
      tvPickCat(cs[0], box.childNodes[1], false, true);
      if (focusIt) { setCur(box.childNodes[1]); }
    });
  }
  function tvPickCat(c, el, enter, now) {
    var box = $('tvCats'); if (!box) { return; }
    for (var i = 0; i < box.childNodes.length; i++) { box.childNodes[i].classList.remove('sel'); }
    el.classList.add('sel');
    clearTimeout(tvCatT);
    tvCatT = setTimeout(function () {
      if (!c) {
        var l = []; for (var k = 0; k < favs.length; k++) { if (favs[k].t === 'live') { l.push(favs[k]); } }
        tvState.cat = null; renderTvList(l, 'Favoritos'); if (enter) { tvEnterList(); } return;
      }
      loadTvCat(c, enter);
    }, (enter || now) ? 0 : 350);
  }
  function loadTvCat(cat, enter) {
    var tok = secToken;
    tvState.cat = cat;
    $('tvList').innerHTML = '<div class="loading">Cargando ' + esc(cat.name) + '...</div>';
    getItems('live', cat.id, function (list) {
      if (tok !== secToken || !tvState || tvState.cat !== cat) { return; }
      tvState.list = list;
      renderTvList(list, cat.name);
      if (enter) { tvEnterList(); }
    });
  }
  function tvEnterList() { var f = $('tvList') && $('tvList').querySelector('.fz'); if (f) { setCur(f); } }
  function renderTvList(list, title) {
    var box = $('tvList'); if (!box) { return; }
    box.innerHTML = ''; box.scrollTop = 0;
    $('tvEpg').innerHTML = '';
    if (!list.length) { box.innerHTML = '<div class="loading">' + (title === 'Favoritos' ? 'No tienes canales favoritos. Pulsa AMARILLO sobre un canal para agregarlo.' : 'Sin canales.') + '</div>'; return; }
    var n = list.length > 700 ? 700 : list.length, frag = document.createDocumentFragment();
    for (var i = 0; i < n; i++) {
      (function (it, idx) {
        var d = mkdiv('chrow fz', '<div class="cnum">' + (idx + 1) + '</div><div class="cl"' + (it.icon && showPosters ? ' data-bg="' + esc(it.icon) + '"' : '') + '></div>' +
          '<div class="cn">' + esc(it.name) + '</div>' + (isFav(it) ? '<div class="cfv">' + svgI('ok') + '</div>' : ''));
        d._it = it;
        d._act = function () { play(it, list, idx); };
        d._fav = function () {
          if (toggleFav(it)) {
            var f = d.querySelector('.cfv');
            if (isFav(it) && !f) { var s = document.createElement('div'); s.className = 'cfv'; s.innerHTML = svgI('ok'); d.appendChild(s); }
            else if (!isFav(it) && f) { d.removeChild(f); }
          }
        };
        d._onFocus = function () { tvEpg(it); };
        frag.appendChild(d);
      }(list[i], i));
    }
    box.appendChild(frag);
    lazy();
  }
  function tvEpg(it) {
    var e = $('tvEpg'); if (!e) { return; }
    e.innerHTML = '<div class="en">' + esc(it.name) + '</div>';
    clearTimeout(epgT);
    epgT = setTimeout(function () {
      if (!acct || it.t !== 'live') { return; }
      apiGet('action=get_short_epg&stream_id=' + encodeURIComponent(it.id) + '&limit=3', function (d) {
        var l = d && d.epg_listings, out = [];
        if (l && l.length) {
          for (var i = 0; i < l.length && i < 3; i++) {
            var t = l[i].title, hh = '';
            try { t = decodeURIComponent(escape(window.atob(t))); } catch (x) {}
            var s = parseInt(l[i].start_timestamp, 10);
            if (s) { var dt = new Date(s * 1000); hh = two(dt.getHours()) + ':' + two(dt.getMinutes()) + '  '; }
            out.push('<div class="' + (i === 0 ? 'enow' : 'enext') + '">' + (i === 0 ? 'AHORA  ' : hh) + esc(t) + '</div>');
          }
        }
        if (cur && cur._it === it && $('tvEpg')) { $('tvEpg').innerHTML = '<div class="en">' + esc(it.name) + '</div>' + (out.join('') || '<div class="enext">Sin guía de programación</div>'); }
      }, function () {});
    }, 450);
  }
  function tvCatPopup() {}

  /* las demas pantallas, popups, buscador, ficha, reproductor, listas M3U e inicio estan en la segunda parte */

  /* ================= VENTANA EMERGENTE ================= */
  var popPrevScope = null, popPrevCur = null;

  function openPop(title, rows, where) {
    where = where || (screen === 'player' ? 'p' : 'a');
    var wrap = $(where === 'p' ? 'ppop' : 'pop'), box = $(where === 'p' ? 'ppopBox' : 'popBox');
    box.innerHTML = '<div class="ptit">' + esc(title) + '</div><div class="pop-sc sv"></div>';
    box.className = '';
    var sc = box.querySelector('.pop-sc'), selEl = null;
    for (var i = 0; i < rows.length; i++) {
      (function (r) {
        var d = mkdiv('pop-it fz', esc(r.label) + (r.value != null ? '<span>' + esc(r.value) + '</span>' : ''));
        d._act = function () { r.act(d); };
        if (r.sel) { selEl = d; }
        sc.appendChild(d);
      }(rows[i]));
    }
    popPrevScope = scope; popPrevCur = cur;
    if (where === 'a') { pvHide(true); }
    wrap.style.display = 'block'; popOpen = true; popWhere = where; scope = box;
    cur = null;
    setCur(selEl || sc.firstChild);
  }

  function closePop() {
    if (!popOpen) { return; }
    $(popWhere === 'p' ? 'ppop' : 'pop').style.display = 'none';
    popOpen = false;
    if (popWhere === 'a') { pvHide(false); }
    scope = popPrevScope;
    if (cur && cur.classList) { cur.classList.remove('on'); }
    cur = null;
    if (popPrevCur) { setCur(popPrevCur); }
  }

  /* ================= REJILLAS ================= */
  function backBtn(root) { var b = root.querySelector('.backbtn'); b._act = function () { popScreen(); }; return b; }

  function openGridCat(cat) {
    toast('Cargando...', 20000);
    getItems(cat.kind, cat.id, function (list) {
      $('toast').style.display = 'none';
      openGridList(cat.name, list, {});
    });
  }

  function openGridList(title, list, opts) {
    opts = opts || {};
    var root = mkdiv('', '<div class="backbtn fz">&lt; Atr&aacute;s</div><div class="scrtitle">' + esc(title) + '</div>' +
      '<div class="gridwrap tsv"><div class="ggrid"></div></div>');
    pushScreen(root);
    var back = backBtn(root), grid = root.querySelector('.ggrid');
    var shown = 0, PAGE = 56;
    function more() {
      var end = Math.min(list.length, shown + PAGE);
      for (; shown < end; shown++) {
        (function (i) {
          var c = makeCard(list[i], list, i, null);
          if (opts.fav) {
            c._fav = function () {
              var k = favIndex(list[i]);
              if (k >= 0) { favs.splice(k, 1); saveFavs(); }
              var nx = c.nextSibling || c.previousSibling;
              c.parentNode.removeChild(c);
              setCur(nx || back); toast('Quitado de favoritos');
            };
          }
          grid.appendChild(c);
        }(shown));
      }
      lazy();
    }
    if (!list.length) { grid.innerHTML = '<div class="empty">No hay elementos todavia.</div>'; } else { more(); }
    root._edge = function (dir) { if (dir === 'd' && shown < list.length) { more(); move('d'); } };
    setCur(grid.firstChild && grid.firstChild.classList && grid.firstChild.classList.contains('fz') ? grid.firstChild : back);
  }

  function openFavs() {
    var l = []; for (var i = 0; i < favs.length; i++) { l.push(favs[i]); }
    openGridList('Mis favoritos', l, { fav: true });
  }
  function openHistory() { openGridList('Historial', hist, {}); }

  /* ================= FICHA (pelicula / serie) ================= */
  /* ================= FICHA (estilo Netflix): fondo grande, datos a la izquierda, botones en columna ================= */
  function openDetail(it) {
    var root = mkdiv('ydet', '<div class="ybg"></div><div class="yshL"></div><div class="yshB"></div>' +
      '<div class="yinfo"><div class="ykind"></div><div class="yti"></div><div class="yme"></div><div class="ypl"></div><div class="ycast"></div>' +
      '<div class="ybtns"></div></div>' +
      '<div class="ymore"><div class="rt2">Más como esto</div><div class="sh hrow"><div class="rin"></div></div></div>' +
      '<div class="yeps"><div class="yseas sv"></div><div class="yeplist sv"></div></div>');
    pushScreen(root);
    function q(c) { return root.querySelector(c); }
    var isSeries = (it.t === 'series');
    var st = { seasons: [], si: 0, loaded: !isSeries };

    function fill() {
      q('.ykind').textContent = isSeries ? 'S E R I E' : 'P E L Í C U L A';
      q('.yti').textContent = cleanTitle(it.name);
      var meta = [], r = parseFloat(it.rating);
      var yr = it.yr || ((/(19|20)\d\d/.exec(String(it.rel || '')) || [''])[0]);
      if (yr) { meta.push(yr); }
      if (r > 0) { meta.push('★ ' + r.toFixed(1)); }
      if (isSeries && st.seasons.length) { meta.push(st.seasons.length + (st.seasons.length === 1 ? ' temporada' : ' temporadas')); }
      else if (it.dur) { meta.push(it.dur); }
      if (it.vh) { meta.push(it.vh >= 2000 ? '4K' : (it.vh >= 1000 ? 'HD' : 'SD')); }
      if (it.genre) { meta.push(String(it.genre).split(/[,\/]/).slice(0, 3).join(' · ')); }
      q('.yme').textContent = meta.join('     ');
      var pl = it.plot || ''; if (pl.length > 420) { pl = pl.slice(0, 417) + '...'; }
      q('.ypl').textContent = pl;
      var ca = [];
      if (it.cast) { ca.push('Reparto: ' + String(it.cast).split(',').slice(0, 4).join(', ')); }
      if (it.dir) { ca.push('Dirección: ' + it.dir); }
      q('.ycast').textContent = ca.join('\n');
      if (showPosters) {
        var bg = it.backdrop ? imgSz(it.backdrop, 'w1280') : (it.icon ? imgSz(it.icon, 'w780') : '');
        if (bg && bg !== root._bg) { root._bg = bg; var b = q('.ybg'); b.className = 'ybg' + (it.backdrop ? '' : ' po'); b.style.backgroundImage = 'url("' + bg.replace(/"/g, '%22') + '")'; }
      }
    }
    fill();

    /* donde se quedo: peliculas por posicion; series por el ultimo episodio visto */
    function resumeEp() {
      if (!isSeries || !st.seasons.length) { return null; }
      var last = LS.get('yt_last_' + it.id, null), i, j;
      if (last) {
        for (i = 0; i < st.seasons.length; i++) {
          if (String(st.seasons[i].n) !== String(last.s)) { continue; }
          for (j = 0; j < st.seasons[i].eps.length; j++) {
            if (String(st.seasons[i].eps[j].epnum) === String(last.e)) {
              var ep = st.seasons[i].eps[j], p = getPos(ep), d = parseDur(ep.dur);
              /* si ya lo termino, el siguiente */
              if (d > 0 && p > d - 120 && j + 1 < st.seasons[i].eps.length) { return { si: i, idx: j + 1, pos: 0 }; }
              return { si: i, idx: j, pos: p };
            }
          }
        }
      }
      return null;
    }
    var btns = q('.ybtns');
    function btn(icon, label, act, cls) {
      var b = mkdiv('yb fz' + (cls ? ' ' + cls : ''), svgI(icon) + '<span>' + label + '</span>');
      b._act = act; btns.appendChild(b); return b;
    }
    function paintBtns() {
      var keep = cur && btns.contains(cur) ? cur._k : null;
      btns.innerHTML = '';
      var first = null, b;
      if (!isSeries) {
        var p = getPos(it), du = parseDur(it.dur);
        if (p > 30) {
          first = btn('play', 'Continuar  ·  ' + fmtTime(p), function () { play(it, [it], 0); });
          if (du > 0) { first.innerHTML += '<div class="ypr"><i style="width:' + Math.min(100, Math.round(p * 100 / du)) + '%"></i></div>'; }
          first._k = 'play';
          b = btn('rst', 'Ver desde el inicio', function () { setPos(it, 0); play(it, [it], 0); }); b._k = 'rst';
        } else { first = btn('play', 'Reproducir', function () { play(it, [it], 0); }); first._k = 'play'; }
      } else {
        if (!st.loaded) { first = btn('play', 'Cargando episodios...', function () { toast('Cargando episodios...'); }); first._k = 'play'; }
        else if (!st.seasons.length) { first = btn('play', 'Sin episodios', function () {}); first._k = 'play'; }
        else {
          var r = resumeEp();
          if (r) {
            var ep = st.seasons[r.si].eps[r.idx];
            first = btn('play', (r.pos > 30 ? 'Continuar' : 'Reproducir') + '  T' + st.seasons[r.si].n + ':E' + ep.epnum + (r.pos > 30 ? '  ·  ' + fmtTime(r.pos) : ''),
              function () { play(ep, st.seasons[r.si].eps, r.idx); });
          } else {
            var e0 = st.seasons[0].eps[0];
            first = btn('play', 'Reproducir  T' + st.seasons[0].n + ':E' + e0.epnum, function () { play(e0, st.seasons[0].eps, 0); });
          }
          first._k = 'play';
          b = btn('eps', 'Episodios y temporadas', function () { showEps(r ? r.si : 0, r ? r.idx : 0); }); b._k = 'eps';
          if (r && r.pos > 30) { b = btn('rst', 'Ver episodio desde el inicio', function () { var e = st.seasons[r.si].eps[r.idx]; setPos(e, 0); play(e, st.seasons[r.si].eps, r.idx); }); b._k = 'rst'; }
        }
      }
      b = btn(isFav(it) ? 'ok' : 'plus', isFav(it) ? 'En Mi lista' : 'Mi lista', function () { toggleFav(it); paintBtns(); }); b._k = 'fav';
      b = btn('lang', 'Idiomas y otras versiones', function () { openLangVersionsFor(it); }); b._k = 'lang';
      var target = first, i;
      if (keep) { for (i = 0; i < btns.childNodes.length; i++) { if (btns.childNodes[i]._k === keep) { target = btns.childNodes[i]; } } }
      if (!popOpen && (!cur || !root.contains(cur) || btns.contains(cur) || cur === root)) { setCur(target); }
    }
    function epsOpen() { return q('.yeps').classList.contains('show'); }
    root._onShow = function () { if (!epsOpen()) { paintBtns(); } else { scope = q('.yeps'); } };
    root._back = function () {
      if (epsOpen()) { hideEps(); return true; }
      return false;
    };
    paintBtns();

    /* ---- panel de episodios: temporadas a la izquierda, episodios a la derecha ---- */
    function showEps(si, idx) {
      var p = q('.yeps'); p.classList.add('show');
      scope = p;
      paintSeasons(si); paintEpisodes(si, idx);
    }
    function hideEps() { q('.yeps').classList.remove('show'); scope = root; paintBtns(); setCur(btns.firstChild); }
    function paintSeasons(si) {
      var box = q('.yseas'); box.innerHTML = '';
      for (var i = 0; i < st.seasons.length; i++) {
        (function (k) {
          var d = mkdiv('ys fz' + (k === si ? ' sel' : ''), 'Temporada ' + esc(st.seasons[k].n) + '<span>' + st.seasons[k].eps.length + ' episodios</span>');
          d._act = function () { paintSeasons(k); paintEpisodes(k, 0, true); };
          d._onFocus = function () { clearTimeout(d._t); d._t = setTimeout(function () { if (cur === d) { paintSeasonsSel(k); paintEpisodes(k, -1); } }, 300); };
          box.appendChild(d);
        }(i));
      }
      st.si = si;
    }
    function paintSeasonsSel(k) { var b = q('.yseas').childNodes; for (var i = 0; i < b.length; i++) { b[i].classList.toggle('sel', i === k); } st.si = k; }
    function paintEpisodes(si, idx, focusFirst) {
      var s = st.seasons[si], box = q('.yeplist'); box.innerHTML = ''; box.scrollTop = 0;
      var frag = document.createDocumentFragment(), focusEl = null;
      for (var i = 0; i < s.eps.length; i++) {
        (function (k, ep) {
          var p = getPos(ep), du = parseDur(ep.dur), en = epName(ep);
          var d = mkdiv('ye fz', '<div class="yeim"' + (ep.icon && showPosters ? ' data-bg="' + esc(imgSz(ep.icon, 'w300')) + '"' : '') + '>' +
            (p > 30 ? '<div class="prg"><i style="width:' + (du > 0 ? Math.min(100, Math.round(p * 100 / du)) : 35) + '%"></i></div>' : '') + '</div>' +
            '<div class="yet">' + ep.epnum + '.  ' + esc(en && !/^episodio\s*\d+$/i.test(en) ? en : 'Episodio ' + ep.epnum) + '</div>' +
            '<div class="yed">' + esc(ep.dur ? String(ep.dur).replace(/^00:/, '') : '') + '</div>' +
            '<div class="yep">' + esc(String(ep.plot || '').slice(0, 170)) + '</div>');
          d._act = function () { play(ep, s.eps, k); };
          frag.appendChild(d);
          if (k === idx) { focusEl = d; }
        }(i, s.eps[i]));
      }
      box.appendChild(frag);
      lazy();
      if (idx >= 0) { setCur(focusEl || box.firstChild); }
      else if (focusFirst) { setCur(box.firstChild); }
    }

    /* datos completos */
    if (!isSeries) {
      api('action=get_vod_info&vod_id=' + encodeURIComponent(it.id), function (d) {
        var inf = d && d.info; if (!inf) { return; }
        vodInfoApply(it, inf);
        fill(); if (root.parentNode && !epsOpen()) { paintBtns(); }
      }, function () {});
    } else {
      api('action=get_series_info&series_id=' + encodeURIComponent(it.id), function (d) {
        var inf = d && d.info;
        if (inf) {
          it.plot = inf.plot || it.plot; it.rel = inf.releaseDate || inf.release_date || it.rel; it.genre = inf.genre || it.genre;
          it.cast = inf.cast || it.cast; it.dir = inf.director || it.dir;
          if (inf.cover) { it.icon = fixIcon(inf.cover) || it.icon; }
          if (inf.rating) { it.rating = inf.rating; }
          var bd = inf.backdrop_path; if (bd && bd.length && typeof bd !== 'string') { it.backdrop = fixIcon(bd[0]); } else if (typeof bd === 'string' && bd) { it.backdrop = fixIcon(bd); }
        }
        var eps = d && d.episodes, seasons = {}, keys = [], i, j, k, e;
        if (eps && eps.length !== undefined && !eps.hasOwnProperty('1')) {
          for (i = 0; i < eps.length; i++) {
            k = String(eps[i].season || 1);
            if (!seasons[k]) { seasons[k] = []; keys.push(k); }
            seasons[k].push(eps[i]);
          }
        } else if (eps) {
          for (k in eps) { if (eps.hasOwnProperty(k)) { seasons[k] = eps[k]; keys.push(k); } }
        }
        keys.sort(function (a, b) { return parseInt(a, 10) - parseInt(b, 10); });
        for (i = 0; i < keys.length; i++) {
          var src = seasons[keys[i]], list = [];
          for (j = 0; j < src.length; j++) {
            e = src[j]; var ei = e.info || {};
            if (adultItem(e.title || '', 0)) { continue; }
            var num = parseInt(e.episode_num, 10) || (j + 1);
            list.push({ t: 'episode', id: e.id, ext: e.container_extension || 'mp4', epnum: num, season: keys[i], title: e.title || '', dur: ei.duration || '',
              name: it.name + '  T' + keys[i] + ' E' + num + (e.title ? '  -  ' + e.title : ''),
              icon: fixIcon(ei.movie_image) || it.icon, plot: ei.plot, ser: it });
          }
          list.sort(function (a, b) { return a.epnum - b.epnum; });
          if (list.length) { st.seasons.push({ n: keys[i], eps: list }); }
        }
        st.loaded = true;
        fill();
        if (root.parentNode) { paintBtns(); }
      }, function (err) { st.loaded = true; toast(err); if (root.parentNode) { paintBtns(); } });
    }

    /* mas como esto */
    var rk = isSeries ? 'series' : 'movie';
    if (it.cat != null) {
      getItems(rk, it.cat, function (list) {
        var rin = q('.ymore .rin'); if (!rin || !root.parentNode) { return; }
        var shown = 0;
        for (var i = 0; i < list.length && shown < 24; i++) {
          if (String(list[i].id) === String(it.id)) { continue; }
          rin.appendChild(makeCard(list[i], list, i, null)); shown++;
        }
        if (!shown) { q('.ymore').style.display = 'none'; }
        lazy();
      });
    } else { q('.ymore').style.display = 'none'; }
  }
  /* otras versiones del mismo titulo (latino, castellano, subtitulado, 4K...) desde la ficha */
  function openLangVersionsFor(it) {
    var kind = it.t === 'series' ? 'series' : 'movie', base = baseNameL(it.name), out = [];
    toast('Buscando otras versiones...', 3000);
    ensureIndex(function (idx) {
      for (var i = 0; i < idx.length && out.length < 20; i++) {
        var x = idx[i];
        if (x.t !== kind || String(x.id) === String(it.id)) { continue; }
        if (baseNameL(x.name) === base) { out.push(x); }
      }
      $('toast').style.display = 'none';
      if (!out.length) { openPop('Otras versiones', [{ label: 'No encontré otras versiones de este título', act: function () { closePop(); } }]); return; }
      var rows = [];
      for (var j = 0; j < out.length; j++) {
        (function (x) { rows.push({ label: x.name, act: function () { closePop(); openDetail(x); } }); }(out[j]));
      }
      openPop('Otras versiones', rows);
    });
  }

  function playEpisode(st, ser, si, idx) {
    var s = st.seasons[si];
    play(s.eps[idx], s.eps, idx);
  }

  /* ================= BUSCADOR ================= */
  var popular = [];
  function mapBig(kind, d) {
    var l = mapItems(kind, d, true);
    for (var i = 0; i < l.length; i++) { if (l[i].t === 'series') { l[i].plot = ''; l[i].cast = ''; l[i].genre = ''; } }
    return l;
  }
  /* el catalogo completo se suelta si nadie lo usa en 3 minutos */
  setInterval(function () { if (cache.index && !cache.indexQ && new Date().getTime() - (cache.indexUsed || 0) > 180000) { memTrim('sin uso'); } }, 60000);

  function ensureIndex(cb) {
    cache.indexUsed = new Date().getTime();
    if (cache.index) { cb(cache.index); return; }
    if (cache.indexQ) { cache.indexQ.push(cb); return; }
    cache.indexQ = [cb];
    var idx = [], todo = ['movie', 'series', 'live'];
    function next() {
      if (!todo.length) {
        cache.index = idx; var q = cache.indexQ; cache.indexQ = null;
        for (var i = 0; i < q.length; i++) { q[i](idx); }
        return;
      }
      var kind = todo.shift();
      apiGet('action=' + ITEMS[kind], function (d) {
        var l = mapBig(kind, d); d = null;
        for (var i = 0; i < l.length; i++) { l[i].pn = plain(l[i].name); idx.push(l[i]); }
        l = null;
        next();
      }, function () { next(); });
    }
    next();
  }

  function openSearch() {
    var root = mkdiv('', '<div class="backbtn fz">&lt; Atr&aacute;s</div><div class="scrtitle">Buscar</div>' +
      '<div class="qbox ph">Escribe para buscar</div><div id="kb"></div>' +
      '<div class="rtop">Busqueda popular<span></span></div><div id="qres" class="tsv"><div class="ggrid"></div></div>');
    pushScreen(root);
    backBtn(root);
    var qs = '', qT = null, token = 0;
    var qbox = root.querySelector('.qbox'), kb = root.querySelector('#kb'), res = root.querySelector('#qres .ggrid'), rt = root.querySelector('.rtop');
    function paintQ() { qbox.textContent = qs || 'Escribe para buscar'; qbox.className = 'qbox' + (qs ? '' : ' ph'); }
    function showList(list, title, note) {
      rt.innerHTML = esc(title) + '<span>' + esc(note || '') + '</span>';
      res.innerHTML = '';
      var n = list.length > 40 ? 40 : list.length;
      for (var i = 0; i < n; i++) { res.appendChild(makeCard(list[i], list, i, null)); }
      if (!n) { res.innerHTML = '<div class="empty">Sin resultados.</div>'; }
      tr(res, 0, 0, true);
      lazy();
    }
    function doSearch() {
      var my = ++token;
      if (!qs) { showList(popular, 'Busqueda popular', popular.length ? '' : 'abre Destacados primero'); return; }
      rt.innerHTML = 'Buscando...<span>la primera vez indexa el catalogo</span>';
      ensureIndex(function (idx) {
        if (my !== token) { return; }
        var words = plain(qs).split(' '), out = [], i, j, ok;
        for (i = 0; i < idx.length && out.length < 200; i++) {
          ok = true;
          for (j = 0; j < words.length; j++) { if (words[j] && idx[i].pn.indexOf(words[j]) < 0) { ok = false; break; } }
          if (ok) { out.push(idx[i]); }
        }
        var p = plain(qs);
        out.sort(function (a, b) { var x = a.pn.indexOf(p) === 0 ? 0 : 1, y = b.pn.indexOf(p) === 0 ? 0 : 1; return x - y; });
        showList(out, 'Resultados', out.length + ' encontrados');
      });
    }
    function sched() { clearTimeout(qT); qT = setTimeout(doSearch, 650); }
    var keys = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split(''), i;
    for (i = 0; i < keys.length; i++) {
      (function (ch) {
        var k = mkdiv('kk fz', ch);
        k._act = function () { qs += ch.toLowerCase(); paintQ(); sched(); };
        kb.appendChild(k);
      }(keys[i]));
    }
    var sp = [['Espacio', function () { if (qs && qs.charAt(qs.length - 1) !== ' ') { qs += ' '; } }],
      ['Borrar', function () { qs = qs.slice(0, -1); }], ['Limpiar', function () { qs = ''; }]];
    for (i = 0; i < sp.length; i++) {
      (function (s) {
        var k = mkdiv('kk w fz', s[0]);
        k._act = function () { s[1](); paintQ(); sched(); };
        kb.appendChild(k);
      }(sp[i]));
    }
    showList(popular, 'Busqueda popular', '');
    setCur(kb.firstChild);
  }

  /* ================= MI CUENTA ================= */
  function openMe() {
    var root = mkdiv('', '<div class="backbtn fz">&lt; Atr&aacute;s</div>' +
      '<div class="mecard"><div class="av" style="background:' + curProfile.color + '">' + esc(curProfile.name.charAt(0).toUpperCase()) + '</div>' +
      '<div class="nm">' + esc(curProfile.name) + '</div><div class="ac">' + esc(acct.user + ' @ ' + acct.host.replace(/^https?:\/\//, '')) + '</div>' +
      '<div class="ac">Vence: ' + esc(fmtDate(userInfo && userInfo.exp_date)) + '</div>' +
      '<div class="btn fz meacc">Usar otra cuenta</div></div>' +
      '<div class="mebtns"></div><div class="mestat"><div class="msh">ESTADO DE LA CUENTA</div><div class="msr"></div></div><div class="hh">Historial</div><div class="hwrap"><div class="sh hrow"><div class="rin"></div></div></div>');
    pushScreen(root);
    backBtn(root);
    root.querySelector('.meacc')._act = function () { openLogin(); };
    if (isKids()) { root.querySelector('.meacc').style.display = 'none'; }
    var box = root.querySelector('.mebtns');
    var defs = [];
    if (!isKids()) {
      defs.push(['Mis favoritos', 'star', function () { openFavs(); }]);
      defs.push(['Historial', 'clock', function () { openHistory(); }]);
      defs.push(['Listas M3U', 'lists', function () {
        popScreen(); if (secEl.lists) { setCur(secEl.lists); clearTimeout(secTimer); showSection('lists'); }
      }]);
      defs.push(['Ajustes', 'gear', function () { openSettings(); }]);
    }
    defs.push(['Cambiar perfil', 'swap', function () { openProfiles(); }]);
    var first = null;
    for (var i = 0; i < defs.length; i++) {
      (function (d) {
        var b = mkdiv('mb fz', '<div class="sq">' + ico(d[1]) + '</div>' + d[0]);
        b._act = d[2]; box.appendChild(b);
        if (!first) { first = b; }
      }(defs[i]));
    }
    function paintStat(ui) {
      var box2 = root.querySelector('.msr'); if (!box2) { return; }
      if (!ui) { box2.innerHTML = '<div class="stt"><b>Sin datos</b><span>No se pudo consultar</span></div>'; return; }
      var st = String(ui.status || ''), ok = /active/i.test(st);
      var ex = parseInt(ui.exp_date, 10), days = ex ? Math.ceil((ex * 1000 - new Date().getTime()) / 86400000) : null;
      var used = parseInt(ui.active_cons, 10) || 0, max = parseInt(ui.max_connections, 10) || 0;
      var html = '<div class="stt"><span>Estado</span><b class="' + (ok ? 'g' : 'r') + '">' + (ok ? 'Activa' : esc(st || 'Desconocido')) + '</b></div>' +
        '<div class="stt"><span>Vence</span><b class="' + (days !== null && days <= 7 ? 'r' : '') + '">' + esc(fmtDate(ui.exp_date)) + '</b>' +
        '<i>' + (days === null ? 'sin fecha limite' : (days > 0 ? 'quedan ' + days + ' dias' : 'vencida')) + '</i></div>' +
        '<div class="stt"><span>Dispositivos en uso</span><b class="' + (max && used >= max ? 'r' : '') + '">' + used + (max ? ' de ' + max : '') + '</b>' +
        '<i>' + (max ? (used >= max ? 'limite alcanzado' : (max - used) + ' libre' + (max - used === 1 ? '' : 's')) : '') + '</i></div>' +
        '<div class="stt"><span>Tipo</span><b>' + (String(ui.is_trial) === '1' ? 'Prueba' : 'Pagada') + '</b>' +
        (ui.created_at ? '<i>desde ' + esc(fmtDate(ui.created_at)) + '</i>' : '') + '</div>';
      box2.innerHTML = html;
    }
    paintStat(userInfo);
    if (acct) { api('', function (d) { if (d && d.user_info) { userInfo = d.user_info; paintStat(userInfo); paintChip(); } }, function () {}); }
    var rin = root.querySelector('.hwrap .rin'), shown = 0;
    for (var j = 0; j < hist.length && shown < 12; j++) { rin.appendChild(makeCard(hist[j], hist, j, null)); shown++; }
    if (!shown) { root.querySelector('.hwrap').innerHTML = '<div class="lnote">Todavia no has visto nada en este perfil.</div>'; }
    lazy();
    setCur(first || root.querySelector('.backbtn'));
  }

  function openDiag() {
    var root = mkdiv('', '<div class="backbtn fz">&lt; Atr&aacute;s</div><div class="scrtitle">Diagnóstico del reproductor</div>' +
      '<div class="dgq"><canvas width="560" height="560"></canvas></div><div class="dgt"></div><div class="dgb"></div>');
    pushScreen(root);
    backBtn(root);
    var c = capGet(null), tx = root.querySelector('.dgt');
    function yn(v) { return v === true ? 'si' : (v === false ? 'no' : 'sin probar'); }
    var lines = ['Version: ' + VERSION, 'Modo: ' + LS.get('rt_vodmode', 'auto') + (c ? ' (usa ' + (c.hls ? 'HLS' : 'directo') + ')' : ''),
      'Servidor permite saltar (Range): ' + (c ? yn(c.range) + ' [' + c.rangeSt + ']' : 'sin probar'),
      'Servidor entrega HLS: ' + (c ? yn(c.hls) + ' [' + c.hlsSt + ']' + (c.hlsFail ? ' fallo' : '') + (c.hlsNoDur ? ' sin duracion' : '') : 'sin probar'),
      'Formato del archivo: ' + (c ? c.ext : '?'), 'Proxy: ' + PX.why + (LS.get('rt_proxy', true) === false ? ' (apagado en ajustes)' : '') +
      '   Forma de salto: ' + (LS.get('rt_seekmode', '') || 'auto') + (LS.get('rt_nomo', false) ? ' (sin mediaOption)' : ''),
      'Modo fluido (FFmpeg): ' + (PX.ff || 'sin datos') + ' · ajuste: ' + LS.get('rt_fluido', 'auto') + ' · títulos guardados: ' + (function () { var o = LS.get('yt_fl', {}), n = 0, k; for (k in o) { if (o.hasOwnProperty(k)) { n++; } } return n; }()),
      '', 'App:'].concat(RTLOG.slice(-12)).concat(PX.ffLog && PX.ffLog.length ? ['', 'FFmpeg:'].concat(PX.ffLog.slice(-6)) : []);
    tx.textContent = lines.join('\n');
    pxLog(function (pl) { if (pl.length) { tx.textContent = lines.concat(['', 'Proveedor (proxy):']).concat(pl.slice(-10)).join('\n'); } });
    var data = JSON.stringify({ v: VERSION, m: LS.get('rt_vodmode', 'auto'), c: c, l: RTLOG.slice(-30) });
    if (data.length > 2200) { data = data.slice(0, 2200); }
    try { drawQR(root.querySelector('canvas'), data); } catch (e) { root.querySelector('.dgq').style.display = 'none'; }
    var b = mkdiv('btn fz', 'Volver a comprobar el servidor');
    b._act = function () {
      var it = null, i;
      for (i = 0; i < hist.length; i++) { if (hist[i].t === 'movie') { it = hist[i]; break; } }
      if (!it) { toast('Primero reproduce una película'); return; }
      toast('Comprobando...', 12000);
      probeVod(it, function () { toast('Listo'); popScreen(); openDiag(); }, true);
    };
    root.querySelector('.dgb').appendChild(b);
    setCur(b);
  }

  /* ================= AJUSTES ================= */
  /* ---- actualizaciones desde GitHub ---- */
  var UPD_BASE = 'https://raw.githubusercontent.com/rissolay1/rissotv/main/yarco/app/';
  function verCmp(a, b) {
    a = String(a || '0').split('.'); b = String(b || '0').split('.');
    for (var i = 0; i < Math.max(a.length, b.length); i++) {
      var x = parseInt(a[i] || '0', 10), y = parseInt(b[i] || '0', 10);
      if (x !== y) { return x > y ? 1 : -1; }
    }
    return 0;
  }
  /* version.json: "latest" es la version nueva real. ("version" queda fija para que el arranque viejo no instale solo) */
  function latestOf(info) { return info ? String(info.latest || info.version || '') : ''; }
  /* al abrir la app: si hay version nueva, preguntar Instalar ahora / Mas tarde */
  var updLast = 0, updShown = false;
  function startupUpdateCheck() {
    updLast = new Date().getTime();
    if (updShown && popOpen) { return; }
    xhrGet(UPD_BASE + 'version.json?t=' + new Date().getTime(), 8000, function (t) {
      var info = null; try { info = JSON.parse(t); } catch (e) {}
      var lv = latestOf(info);
      if (!lv || verCmp(lv, VERSION) <= 0) { return; }
      info.version = lv;
      (function ask(n) {
        if (updShown && popOpen) { return; }
        if (screen === 'player' || popOpen || introOn) { if (n < 120) { setTimeout(function () { ask(n + 1); }, 5000); } return; }
        updShown = true;
        showUpdatePrompt(info);
      }(0));
    }, function () {});
  }
  function showUpdatePrompt(info) {
    openPopCustom('a', function (box) {
      box.className = 'cfgbox updbox';
      box.innerHTML = '<div class="updt">Hay una actualización disponible</div>' +
        '<div class="updv">Versión ' + esc(info.version) + '   ·   tienes la ' + esc(VERSION) + '</div>' +
        (info.notas ? '<div class="updn">' + esc(info.notas) + '</div>' : '') +
        '<div class="updb"><div class="btn fz ub1">Instalar ahora</div><div class="btn fz ub2">Más tarde</div></div>';
      var b1 = box.querySelector('.ub1'), b2 = box.querySelector('.ub2');
      b1._act = function () { closePop(); downloadUpdate(info); };
      b2._act = function () { closePop(); updShown = false; };
      return b1;
    });
  }
  function checkUpdate() {
    openPop('Actualizaciones', [{ label: 'Buscando una versión nueva...', act: function () {} }]);
    xhrGet(UPD_BASE + 'version.json?t=' + new Date().getTime(), 8000, function (t) {
      var info = null; try { info = JSON.parse(t); } catch (e) {}
      closePop();
      if (!info || !latestOf(info)) { openPop('Actualizaciones', [{ label: 'No se pudo leer la información de la versión', act: function () { closePop(); } }]); return; }
      info.version = latestOf(info);
      if (verCmp(info.version, VERSION) <= 0) {
        openPop('Actualizaciones', [{ label: 'Ya tienes la versión más reciente', value: VERSION, act: function () { closePop(); } }]);
        return;
      }
      openPop('Nueva versión ' + info.version, [
        { label: 'Actualizar ahora', value: info.version, act: function () { closePop(); downloadUpdate(info); } },
        { label: info.notas || 'Mejoras y correcciones', act: function () { closePop(); downloadUpdate(info); } },
        { label: 'Más tarde', act: function () { closePop(); } }
      ]);
    }, function () {
      closePop();
      openPop('Actualizaciones', [{ label: 'Sin conexión con GitHub. Revisa el internet de la TV.', act: function () { closePop(); } }]);
    });
  }
  function downloadUpdate(info) {
    var files = ['body.html', 'app.css', 'qr.js', 'app.js'], pkg = {}, i = 0, bust = '?t=' + new Date().getTime();
    toast('Descargando versión ' + info.version + '...', 30000);
    function next() {
      if (i >= files.length) {
        if (!pkg['app.js'] || pkg['app.js'].length < 1000) { toast('La descarga llegó incompleta, intenta otra vez'); return; }
        try {
          localStorage.setItem('rt_upd', JSON.stringify({ ver: info.version, files: pkg, at: new Date().getTime() }));
          localStorage.setItem('rt_upd_new', JSON.stringify(info.version));
        } catch (e) { toast('No hay espacio para guardar la actualización'); return; }
        toast('Listo. Reiniciando YarcoTV...', 3000);
        setTimeout(function () { location.reload(); }, 1200);
        return;
      }
      var f = files[i++];
      xhrGet(UPD_BASE + f + bust, 30000, function (t) { pkg[f] = t; next(); }, function () { toast('No se pudo descargar la actualización'); });
    }
    next();
  }

  /* ================= AJUSTES ================= */
  function openSettings() {
    var root = mkdiv('', '<div class="backbtn fz">&lt; Atr&aacute;s</div><div class="scrtitle">Ajustes</div><div class="setwrap tsv"><div class="setlist"></div></div>');
    pushScreen(root);
    backBtn(root);
    var box = root.querySelector('.setlist');
    var groups = [
      ['REPRODUCCIÓN', [
        { l: 'Calidad de video', d: 'Busca automáticamente la versión 4K, FHD o HD del mismo título',
          v: function () { return LS.get('rt_bestq', true) === false ? 'Normal' : 'La mejor'; }, a: function () { LS.set('rt_bestq', LS.get('rt_bestq', true) === false); } },
        { l: 'Modo de películas y series', d: 'Automático elige el que permite adelantar y retomar sin fallar',
          v: function () { var m = LS.get('rt_vodmode', 'auto'), c = capGet(null); return m === 'hls' ? 'Por partes (HLS)' : (m === 'direct' ? 'Archivo directo' : 'Automático' + (c ? (c.hls ? ' · HLS' : ' · directo') : '')); },
          a: function () { var m = LS.get('rt_vodmode', 'auto'); LS.set('rt_vodmode', m === 'auto' ? 'hls' : (m === 'hls' ? 'direct' : 'auto')); } },
        { l: 'Modo fluido', d: 'FFmpeg dentro de la TV reempaqueta el video si se traba o no se ve. Automático: solo si el modo normal falla',
          v: function () { var g = LS.get('rt_fluido', 'auto'); return !flAvail() ? 'No disponible' : (g === 'always' ? 'Siempre' : (g === 'never' ? 'Nunca' : 'Automático')); },
          a: function () {
            if (!flAvail()) { toast('Modo fluido: ' + (PX.ff || PX.why) + '. Instala YarcoTV_1.1.0.ipk', 6000); return; }
            var g = LS.get('rt_fluido', 'auto'); LS.set('rt_fluido', g === 'auto' ? 'always' : (g === 'always' ? 'never' : 'auto'));
            if (LS.get('rt_fluido', 'auto') !== 'auto') { LS.set('yt_fl', {}); }
          } },
        { l: 'Conexión optimizada', d: 'Proxy dentro de la TV: una sola conexión con el proveedor al adelantar',
          v: function () { return LS.get('rt_proxy', true) === false ? 'Desactivada' : (PX.ok ? 'Activada' : 'No disponible'); },
          a: function () { LS.set('rt_proxy', LS.get('rt_proxy', true) === false); if (!PX.ok) { toast('Proxy: ' + PX.why, 5000); } } },
        { l: 'Formato de canales en vivo', d: 'Si un canal no abre, prueba el otro formato',
          v: function () { return liveFmt === 'm3u8' ? 'HLS (m3u8)' : 'TS'; }, a: function () { liveFmt = (liveFmt === 'm3u8') ? 'ts' : 'm3u8'; LS.set('tl_fmt', liveFmt); } },
        { l: 'Idioma de los videos', d: 'Nada cambia solo: elige el audio y los subtítulos en cada video',
          v: function () { return 'Original del video'; },
          a: function () { LS.set('rt_lang', { a: '', s: '' }); LS.set('yt_aud', {}); toast('Cada video empieza en su idioma original y sin subtítulos; solo cambia cuando tú eliges'); } }
      ]],
      ['CONTENIDO', [
        { l: 'Imágenes y carátulas', d: 'Desactívalas si tu internet es lento',
          v: function () { return showPosters ? 'Activadas' : 'Desactivadas'; }, a: function () { showPosters = !showPosters; LS.set('tl_posters', showPosters); } },
        { l: 'Contenido para adultos', d: 'Oculto en todas las listas. No se puede activar',
          v: function () { return 'Bloqueado'; }, a: function () { toast('Está bloqueado y no se puede activar'); } }
      ]],
      ['CUENTA', [
        { l: 'Cuentas Xtream', d: 'Agregar, cambiar o borrar cuentas',
          v: function () { return accts.length + (accts.length === 1 ? ' cuenta' : ' cuentas'); }, a: function () { openLogin(); } }
      ]],
      ['APLICACIÓN', [
        { l: 'Buscar actualizaciones', d: 'Descarga la versión nueva desde GitHub',
          v: function () { return 'Buscar'; }, a: function () { checkUpdate(); } },
        { l: 'Diagnóstico del reproductor', d: 'Datos técnicos y código QR para revisar fallas',
          v: function () { return 'Ver'; }, a: function () { openDiag(); } },
        { l: 'Versión instalada', d: window.RT_REMOTE ? 'Actualizada desde GitHub' : 'Versión del instalador',
          v: function () { return VERSION; }, a: function () {} }
      ]]
    ];
    function paint() {
      box.innerHTML = '';
      for (var g = 0; g < groups.length; g++) {
        box.appendChild(mkdiv('sgh', esc(groups[g][0])));
        for (var i = 0; i < groups[g][1].length; i++) {
          (function (it) {
            var d = mkdiv('setit fz', '<div class="sl">' + esc(it.l) + '</div><div class="sd">' + esc(it.d) + '</div><div class="sval">' + esc(it.v()) + '</div>');
            d._act = function () { it.a(); if (root.parentNode && curRoot === root) { d.querySelector('.sval').textContent = it.v(); } };
            box.appendChild(d);
          }(groups[g][1][i]));
        }
      }
    }
    paint();
    setCur(box.querySelector('.setit'));
  }
  function indexOfChild(box, el) { for (var i = 0; i < box.childNodes.length; i++) { if (box.childNodes[i] === el) { return i; } } return 0; }

  /* ================= LISTAS M3U ================= */
  var m3uCache = {};

  function renderListsSection() {
    var host = $('cRows'); host.innerHTML = ''; tr(host, 0, 0, true);
    host.appendChild(mkdiv('sect', 'Listas M3U'));
    var box = mkdiv('chips', '');
    for (var i = 0; i < m3uLists.length; i++) {
      (function (l, idx) {
        var c = m3uCache[l.url];
        var d = mkdiv('lcard fz', '<div class="ln">' + esc(l.name) + '</div><div class="lu">' + esc(l.url) + '</div>' +
          '<div class="lc">' + (c ? c.total + ' elementos' : 'Sin cargar') + '</div>');
        d._act = function () { openM3U(l); };
        d._fav = function () { askDelList(l); };
        box.appendChild(d);
      }(m3uLists[i], i));
    }
    if (m3uLists.length) {
      var del = mkdiv('lcard add del fz', 'Eliminar listas');
      del._act = function () { openDelLists(); };
      box.appendChild(del);
    }
    var add = mkdiv('lcard add fz', '+ Agregar lista');
    add._act = function () { openM3UForm(); };
    box.appendChild(add);
    var addp = mkdiv('lcard add fz', '+ Desde el celular (QR)');
    addp._act = function () { openPhoneLink('m3u'); };
    box.appendChild(addp);
    host.appendChild(box);
    host.appendChild(mkdiv('lnote', 'Pega el enlace directo de tu lista M3U. Se oculta todo el contenido para adultos. ' +
      'Las listas muy grandes (decenas de miles de elementos) tardan en cargar en la TV: si puedes, usa la cuenta Xtream. Para borrar listas usa "Eliminar listas" (o AMARILLO sobre una lista).'));
  }

  /* eliminar listas M3U (con confirmacion) */
  function delLists(arr) {
    for (var i = 0; i < arr.length; i++) {
      for (var j = m3uLists.length - 1; j >= 0; j--) { if (m3uLists[j] === arr[i]) { delete m3uCache[m3uLists[j].url]; m3uLists.splice(j, 1); } }
    }
    LS.set('rt_m3u', m3uLists);
    closePop();
    toast(arr.length === 1 ? 'Lista eliminada' : arr.length + ' listas eliminadas');
    if (loadedSec === 'lists') { renderListsSection(); focusContent(); }
  }
  function askDelList(l) {
    openPop('¿Eliminar la lista "' + l.name + '"?', [
      { label: 'Sí, eliminar', act: function () { delLists([l]); } },
      { label: 'Cancelar', act: function () { closePop(); } }
    ]);
  }
  function openDelLists() {
    var rows = [];
    for (var i = 0; i < m3uLists.length; i++) {
      (function (l) {
        var c = m3uCache[l.url];
        rows.push({ label: l.name, value: c ? c.total + ' elementos' : 'Eliminar', act: function () { closePop(); askDelList(l); } });
      }(m3uLists[i]));
    }
    if (m3uLists.length > 1) {
      rows.push({ label: 'Eliminar todas (' + m3uLists.length + ')', act: function () {
        closePop();
        openPop('¿Eliminar las ' + m3uLists.length + ' listas M3U?', [
          { label: 'Sí, eliminar todas', act: function () { delLists(m3uLists.slice(0)); } },
          { label: 'Cancelar', act: function () { closePop(); } }
        ]);
      } });
    }
    rows.push({ label: 'Cancelar', act: function () { closePop(); } });
    openPop('Elige la lista que quieres eliminar', rows);
  }

  function openM3UForm() {
    var root = mkdiv('', '<div class="backbtn fz">&lt; Atr&aacute;s</div><div class="scrtitle">Agregar lista M3U</div>' +
      '<div class="fform"><div class="lbl">Nombre</div><input class="inp fz mname" type="text" autocomplete="off">' +
      '<div class="lbl">Enlace de la lista (http://...)</div><input class="inp fz murl" type="text" autocomplete="off" autocorrect="off" autocapitalize="off">' +
      '<div class="btn fz msave">Guardar</div></div>');
    pushScreen(root);
    backBtn(root);
    root.querySelector('.msave')._act = function () {
      var n = trim(root.querySelector('.mname').value), u = trim(root.querySelector('.murl').value);
      if (!/^https?:\/\//i.test(u)) { toast('El enlace debe empezar con http:// o https://'); return; }
      if (!n) { n = 'Lista ' + (m3uLists.length + 1); }
      m3uLists.push({ name: n, url: u }); LS.set('rt_m3u', m3uLists);
      popScreen(); if (loadedSec === 'lists') { renderListsSection(); focusContent(); }
    };
    setCur(root.querySelector('.mname'));
  }

  /* ---- poner la cuenta o la lista desde el celular (QR) ---- */
  function drawQR(cv, text) {
    var q = new RTQR(-1, 1);
    q.addData(text); q.make();
    var n = q.getModuleCount(), quiet = 4, tot = n + quiet * 2, px = Math.floor(cv.width / tot), off = Math.floor((cv.width - px * tot) / 2);
    var g = cv.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, cv.width, cv.height);
    g.fillStyle = '#000000';
    for (var r = 0; r < n; r++) { for (var c = 0; c < n; c++) { if (q.isDark(r, c)) { g.fillRect(off + (c + quiet) * px, off + (r + quiet) * px, px, px); } } }
  }
  function openPhoneLink(mode) {
    var root = mkdiv('', '<div class="backbtn fz">&lt; Atr&aacute;s</div><div class="scrtitle">Usar el celular</div>' +
      '<div class="qrbox"><canvas width="520" height="520"></canvas></div>' +
      '<div class="qrtx"><div class="qrh">1. Conecta el celular al mismo WiFi que la TV.</div>' +
      '<div class="qrh">2. Escanea este c&oacute;digo con la c&aacute;mara.</div>' +
      '<div class="qrh">3. Escribe ' + (mode === 'm3u' ? 'el enlace de tu lista M3U' : 'tu servidor, usuario y contrase&ntilde;a (o pega el enlace completo)') + ' y toca <b>Enviar a la TV</b>.</div>' +
      '<div class="qrh">Puedes enviar varias, una tras otra, sin volver a escanear.</div>' +
      '<div class="qru"></div><div class="qrs">Preparando...</div><div class="qrgot sv"></div></div>');
    pushScreen(root);
    backBtn(root);
    var cv = root.querySelector('canvas'), st = root.querySelector('.qrs'), uu = root.querySelector('.qru'), br = null, closed = false;
    root._close = function () { closed = true; if (br) { try { br.cancel(); } catch (e) {} br = null; } };
    if (typeof PalmServiceBridge === 'undefined') { st.textContent = 'Esta funcion solo esta disponible en la TV.'; return; }
    br = luna('luna://com.yarcotv.app.service/start', { subscribe: true }, function (r) {
      if (closed) { return; }
      if (!r || r.returnValue === false) { st.textContent = 'No se pudo iniciar: ' + ((r && r.errorText) || 'servicio no disponible') + '. Escribe los datos con el control.'; return; }
      if (r.url) {
        try { drawQR(cv, r.url); } catch (e) { st.textContent = 'No se pudo dibujar el QR'; }
        uu.textContent = r.url; st.textContent = 'Esperando datos del celular...';
      } else if (r.ip === '') { st.textContent = 'La TV no tiene conexion de red.'; }
      if (r.data) { phoneGot(root, r.data); }
    });
    setCur(root.querySelector('.backbtn'));
  }
  /* algo llego desde el celular: se guarda y la pantalla del QR sigue abierta para recibir mas */
  function phoneGot(root, d) {
    var box = root.querySelector('.qrgot');
    root.querySelector('.qrs').textContent = 'Recibido. Puedes enviar otra desde el celular, o pulsa ATRÁS.';
    if (d.kind === 'm3u') {
      var l = { name: d.name || ('Lista ' + (m3uLists.length + 1)), url: d.url };
      m3uLists.push(l); LS.set('rt_m3u', m3uLists);
      var rm = mkdiv('qrit fz', '✓ Lista M3U: ' + esc(l.name) + '<span>OK para abrirla</span>');
      rm._act = function () { root._close(); popScreen(); openM3U(l); };
      box.appendChild(rm);
      toast('Lista agregada: ' + l.name);
      if (loadedSec === 'lists' && $('sMain').style.display !== 'none') { try { renderListsSection(); } catch (e) {} }
      return;
    }
    var a = { host: normHost(d.host), user: trim(d.user), pass: trim(d.pass) };
    var lbl = esc(a.user + ' @ ' + a.host.replace(/^https?:\/\//, ''));
    /* se guarda en cuanto llega; la comprobacion va despues, de una en una y sin apuro */
    saveAcctFront(a);
    var it = mkdiv('qrit fz', '… ' + lbl + '<span>guardada · comprobando con el servidor...</span>');
    it._act = function () { root._close(); popScreen(); if (curRoot !== $('sLogin')) { openLogin(); } loginWith({ host: a.host, user: a.user, pass: a.pass }); };
    box.appendChild(it);
    toast('Cuenta guardada: ' + a.user);
    pgQ.push({ a: a, it: it, lbl: lbl }); pgNext();
  }
  function saveAcctFront(a) {
    var out = [a];
    for (var i = 0; i < accts.length; i++) { if (!(accts[i].host === a.host && accts[i].user === a.user)) { out.push(accts[i]); } }
    accts = out.slice(0, 20); saveAccts();
    try { renderSaved(); } catch (e) {}
  }
  var pgQ = [], pgBusy = false;
  function pgNext() {
    if (pgBusy || !pgQ.length) { return; }
    pgBusy = true;
    var j = pgQ.shift(), a = j.a, it = j.it, t0 = new Date().getTime(), sp = it.querySelector('span');
    var tk = setInterval(function () { if (sp) { sp.textContent = 'guardada · comprobando con el servidor... ' + Math.round((new Date().getTime() - t0) / 1000) + ' s'; } }, 1000);
    function fin(icon, msgTx) { clearInterval(tk); it.innerHTML = icon + ' ' + j.lbl + '<span>' + msgTx + '</span>'; pgBusy = false; pgNext(); }
    xhrGet(a.host + '/player_api.php?username=' + encodeURIComponent(a.user) + '&password=' + encodeURIComponent(a.pass), 120000, function (t) {
      var d = null; try { d = JSON.parse(t); } catch (e) {}
      var ui = d && d.user_info;
      if (ui && String(ui.auth) === '1') { fin('✓', 'guardada · OK para entrar'); return; }
      if (ui && String(ui.auth) === '0') {
        for (var i = accts.length - 1; i >= 0; i--) { if (accts[i].host === a.host && accts[i].user === a.user) { accts.splice(i, 1); } }
        saveAccts(); try { renderSaved(); } catch (e2) {}
        it._act = function () {};
        fin('✗', 'usuario o contraseña incorrectos (no se guardó)'); return;
      }
      fin('•', 'guardada · el servidor respondió raro; OK para intentar entrar');
    }, function (err) {
      fin('•', 'guardada · el servidor no respondió (' + esc(err) + '); OK para intentar entrar');
    });
  }


  function openM3U(l) {
    var c = m3uCache[l.url];
    if (c) { openM3UGroups(l, c); return; }
    toast('Descargando lista... (puede tardar)', 120000);
    xhrGet(l.url, 240000, function (txt) {
      if (txt.indexOf('#EXTM3U') < 0 && txt.indexOf('#EXTINF') < 0) { toast('Ese enlace no parece una lista M3U'); return; }
      parseM3U(txt, function (p) { toast('Leyendo lista... ' + p + '%', 5000); }, function (res) {
        txt = null;
        $('toast').style.display = 'none';
        if (!res.total) { toast('La lista no tiene elementos (o solo tenia contenido bloqueado)'); return; }
        var mk; for (mk in m3uCache) { if (m3uCache.hasOwnProperty(mk)) { delete m3uCache[mk]; } }
        m3uCache[l.url] = res;
        if (loadedSec === 'lists') { renderListsSection(); }
        openM3UGroups(l, res);
      });
    }, function (err) { toast(err + '. Si el enlace funciona en el celular, prueba con la cuenta Xtream.', 5000); });
  }

  function openM3UGroups(l, c) {
    var root = mkdiv('', '<div class="backbtn fz">&lt; Atr&aacute;s</div><div class="scrtitle">' + esc(l.name) + ' (' + c.total + ')</div>' +
      '<div class="gridwrap tsv"><div class="chips"></div></div>');
    pushScreen(root);
    var back = backBtn(root), box = root.querySelector('.chips');
    for (var i = 0; i < c.order.length; i++) {
      (function (g) {
        var d = mkdiv('chip fz', esc(g) + ' (' + c.groups[g].length + ')');
        d._act = function () { openGridList(g, c.groups[g], {}); };
        box.appendChild(d);
      }(c.order[i]));
    }
    setCur(box.firstChild || back);
  }

  /* ================= REPRODUCTOR ================= */
  var P = null;

  function isLive(it) { return it.t === 'live' || (it.t === 'url' && it.live); }

  /* proxy de video dentro de la TV (servicio de YarcoTV). Solo para peliculas y series en archivo, no HLS ni en vivo */
  var PX = { port: 0, ok: false, br: null, why: 'sin probar' };
  function pxStart() {
    if (window.RT_PX_TEST) { PX.port = window.RT_PX_TEST; PX.ver = window.RT_PX_VER || 0; pxPing(); return; }
    if (typeof PalmServiceBridge === 'undefined') { PX.why = 'no es una TV'; return; }
    PX.br = luna('luna://com.yarcotv.app.service/proxy', { subscribe: true }, function (r) {
      if (r && r.returnValue && r.port) { PX.port = r.port; PX.ver = r.ver || 0; PX.canRestart = !!r.canRestart; pxPing(); pxStale(); }
      else if (!PX.ok) { PX.why = (r && r.errorText) ? r.errorText : 'el instalador no trae el proxy (instala la version nueva)'; }
    });
  }
  /* Al reinstalar con webOS Dev Manager, la TV puede seguir usando el servicio VIEJO que ya estaba corriendo
     (el nuevo recien se carga al reiniciar la TV). Si el instalador es nuevo pero el servicio responde una
     version vieja, se suelta el servicio para que webOS lo cierre y se vuelve a pedir: arranca el nuevo. */
  var PX_NEED = 5;
  function ipkVersion(cb) {
    var x = new XMLHttpRequest(), fin = false;
    function end(v) { if (fin) { return; } fin = true; cb(v); }
    try {
      x.open('GET', 'appinfo.json', true);
      x.onreadystatechange = function () { if (x.readyState === 4) { var o = null; try { o = JSON.parse(x.responseText); } catch (e) {} end(o && o.version ? String(o.version) : ''); } };
      x.send(null);
    } catch (e2) { end(''); }
    setTimeout(function () { end(''); }, 3000);
  }
  function pxStale() {
    if ((PX.ver || 0) >= PX_NEED || (PX.restarts || 0) >= 2) { return; }
    ipkVersion(function (v) {
      PX.ipk = v;
      if (!v || verCmp(v, '1.1.0') < 0) { rtLog('instalador ' + (v || '?') + ': falta instalar YarcoTV_1.1.1.ipk'); return; }
      PX.restarts = (PX.restarts || 0) + 1;
      rtLog('instalador ' + v + ' pero servicio v' + PX.ver + ': se reinicia el servicio (' + PX.restarts + ')');
      toast('Activando el servicio nuevo de la TV, espera unos segundos…', 12000);
      if (PX.canRestart) { luna('luna://com.yarcotv.app.service/restart', {}, function () {}); }
      try { if (PX.br) { PX.br.cancel(); } } catch (e) {}
      PX.br = null; PX.ok = false; PX.port = 0; PX.why = 'reiniciando el servicio';
      setTimeout(function () { pxStart(); }, 15000);
    });
  }
  /* estado de FFmpeg en la TV (modo fluido) */
  function ffCheck(n) {
    xhrGet('http://127.0.0.1:' + PX.port + '/flinfo', 2000, function (t) {
      var o = null; try { o = JSON.parse(t); } catch (e) {}
      if (!o) { return; }
      PX.ff = o.ff; PX.ffOk = o.ok ? true : (/preparando|sin probar/.test(o.ff) ? PX.ffOk : false); PX.ffLog = o.log || [];
      if (/preparando|sin probar/.test(o.ff) && (n || 0) < 20) { setTimeout(function () { ffCheck((n || 0) + 1); }, 3000); }
    }, function () {});
  }
  function pxPing() {
    var x = new XMLHttpRequest(), fin = false;
    function end(ok) {
      if (fin) { return; } fin = true; PX.ok = ok; PX.why = ok ? 'activo' + (PX.ver ? ' v' + PX.ver : '') : 'no responde'; rtLog('proxy ' + PX.why);
      if (ok && (PX.ver || 0) >= 5) { ffCheck(0); }
      if (ok && (PX.ver || 0) < 5 && (PX.restarts || 0) >= 2 && !PX.warned) { PX.warned = true; toast('La TV sigue usando el servicio viejo de YarcoTV (v' + (PX.ver || '?') + '). Para que adelantar funcione bien: desenchufa la TV 1 minuto y vuelve a abrir la app.', 12000); }
    }
    try {
      x.open('GET', 'http://127.0.0.1:' + PX.port + '/ping', true);
      x.onreadystatechange = function () { if (x.readyState === 4) { end(x.status === 200); } };
      x.onerror = function () { end(false); };
      x.send(null);
    } catch (e) { end(false); }
    setTimeout(function () { end(false); }, 3000);
  }
  function pxOn() { return PX.ok && LS.get('rt_proxy', true) !== false; }
  function isPx() { return !!PX.port && (vSrc().indexOf('127.0.0.1:' + PX.port + '/v?') >= 0 || vSrc().indexOf('127.0.0.1:' + PX.port + '/fl?') >= 0); }
  /* via aprendida por cuenta (y aparte para series): si con el proxy no carga al adelantar pero directo si, se recuerda */
  function pxBadKey() { return 'rt_pxbad_' + (acct ? acct.host : '') + (P && serIt(P.it) ? '_s' : ''); }
  /* peliculas y series en modo normal: se empieza DIRECTO al proveedor (rapido, como iba hasta la 1.1.8);
     el proxy solo se usa como respaldo dentro del mismo video si directo no carga (pxAltTry pone P.pxYes) */
  function pxSkip() {
    if (!P || isLive(P.it)) { return false; }
    if (P.noPx) { return true; }
    if (P.pxYes) { return false; }
    /* MKV: por el servicio de la TV, que lee sus idiomas y subtitulos (webOS 2 no los informa) y deja activarlos */
    return !/^(mkv|webm)$/i.test(String((P.it && P.it.ext) || ''));
  }
  (function () { try { var k, i, del = []; for (i = 0; i < localStorage.length; i++) { k = localStorage.key(i); if (k && k.indexOf('rt_pxbad_') === 0) { del.push(k); } } for (i = 0; i < del.length; i++) { localStorage.removeItem(del[i]); } } catch (e) {} }());
  /* el video no cargo por una via: se prueba la otra (proxy <-> directo) una vez por titulo antes de rendirse */
  function pxAltTry(t, why) {
    if (!P || P.preview || P.fl || P.altTried || isLive(P.it) || !PX.port) { return false; }
    var cp = capGet();
    if (isPx()) {
      if (cp && cp.range === false) { return false; }
      P.altTried = true; P.noPx = true; P.pxYes = false;
      rtLog('por proxy no cargo (' + (why || '') + '): se prueba directo');
      openAt(t, 'directo', 0); return true;
    }
    if (pxOn() && !isPx()) {
      P.altTried = true; P.noPx = false; P.pxYes = true;
      rtLog('directo no cargo (' + (why || '') + '): se prueba por proxy');
      openAt(t, 'proxy', 0); return true;
    }
    return false;
  }
  function pxWrap(u) {
    if (!pxOn() || !u || /\.m3u8(\?|$)/i.test(u) || u.indexOf('127.0.0.1:' + PX.port + '/v?') >= 0) { return u; }
    if (pxSkip()) { return u; }
    var w = 'http://127.0.0.1:' + PX.port + '/v?u=' + encodeURIComponent(u);
    /* MKV en webOS 1/2: la TV muestra SIEMPRE los subtitulos internos; el proxy deja solo la pista elegida (-1 = ninguna) */
    if (/\.(mkv|webm)(\?|$)/i.test(u) && (PX.ver || 0) >= 4) {
      if (P) { P.pxRaw = u; if (P.sk == null) { P.sk = subsWanted() ? 0 : -1; } }
      w += '&sk=' + (P ? P.sk : -1);
    }
    return w;
  }
  /* datos del MKV que lee el proxy (pistas de subtitulos y si arreglo el indice) */
  function pxMkv() { return (P && P.pxInfo && P.pxInfo.mkv && isPx()) ? P.pxInfo : null; }
  function pxInfoGet(tries) {
    var me = P;
    if (!P || !P.pxRaw || P.pxInfo || !isPx()) { return; }
    xhrGet('http://127.0.0.1:' + PX.port + '/info?u=' + encodeURIComponent(P.pxRaw), 2000, function (t) {
      if (P !== me) { return; }
      var o = null; try { o = JSON.parse(t); } catch (e) {}
      if (o && o.pending && (tries || 0) < 4) { setTimeout(function () { pxInfoGet((tries || 0) + 1); }, 1500); return; }
      if (o && o.mkv) { P.pxInfo = o; rtLog('mkv: ' + o.subs.length + ' subs, indice: ' + o.fix); if (!P.preview && $('nChips')) { buildChips(); } }
    }, function () {});
  }
  /* el proxy sigue esperando al proveedor o recibiendo video: entonces no hay que reiniciar */
  function pxState(cb) {
    if (!isPx() || (PX.ver || 0) < 4) { cb(null); return; }
    xhrGet('http://127.0.0.1:' + PX.port + '/state', 1200, function (t) { var o = null; try { o = JSON.parse(t); } catch (e) {} cb(o); }, function () { cb(null); });
  }
  function pxBusy(o) { return !!(o && o.pend > 0); }
  function bestSub(list) { for (var q = 0; q < list.length; q++) { if (/^(spa|es)/i.test(list[q].lang || '') || /espa/i.test(list[q].name || '')) { return q; } } return 0; }
  function pxLog(cb) {
    if (!PX.port) { cb([]); return; }
    var x = new XMLHttpRequest(), fin = false;
    function end(t) { if (fin) { return; } fin = true; cb(t ? t.split('\n') : []); }
    try { x.open('GET', 'http://127.0.0.1:' + PX.port + '/log', true); x.onreadystatechange = function () { if (x.readyState === 4) { end(x.status === 200 ? x.responseText : ''); } }; x.onerror = function () { end(''); }; x.send(null); } catch (e) { end(''); }
    setTimeout(function () { end(''); }, 2500);
  }
  function urlFor(it, fmt, mode, direct) {
    if (!direct && !mode && P && P.fl && P.it === it && !isLive(it)) { return flUrl(it); }
    var u = urlFor0(it, fmt, mode);
    return (direct || isLive(it)) ? u : pxWrap(u);
  }
  function urlFor0(it, fmt, mode) {
    if (it.t === 'url') { return it.url; }
    var base = acct.host + '/';
    var cred = encodeURIComponent(acct.user) + '/' + encodeURIComponent(acct.pass) + '/' + it.id;
    if (it.t === 'live') { return base + 'live/' + cred + '.' + fmt; }
    var ext = (mode || vodMode(it)) === 'hls' ? 'm3u8' : (it.ext || 'mp4');
    if (it.t === 'movie') { return base + 'movie/' + cred + '.' + ext; }
    return base + 'series/' + cred + '.' + ext;
  }

  /* ---- Como reproducir peliculas y series con este proveedor ----
     La app comprueba una vez por cuenta si el servidor permite saltar dentro del archivo (Range)
     y si entrega la pelicula por partes (HLS .m3u8). Con HLS la TV puede adelantar y retomar sin fallar. */
  /* las series se prueban y se recuerdan aparte (los episodios suelen venir en otro formato que las peliculas) */
  function serIt(it) { return !!(it && it.t === 'episode'); }
  function capKey(it) { if (it === undefined && P) { it = P.it; } return 'rt_cap_' + (acct ? acct.host : '') + (serIt(it) ? '_s' : ''); }
  function capGet(it) { return LS.get(capKey(it), null); }
  /* forma de salto aprendida: tambien aparte para series, asi una serie nunca cambia lo que funciona en peliculas */
  function smKey() { return 'rt_seekmode' + (P && serIt(P.it) ? '_s' : ''); }
  function nmKey() { return 'rt_nomo' + (P && serIt(P.it) ? '_s' : ''); }
  function vodMode(it) {
    var m = LS.get('rt_vodmode', 'auto');
    if (P && P.it === it && P.forceDirect) { return 'direct'; }
    if (P && P.it === it && P.forceHls) { return 'hls'; }
    if (m === 'direct' || m === 'hls') { return m; }
    var c = capGet(it);
    return (c && c.hls) ? 'hls' : 'direct';
  }
  function probeVod(it, cb, force) {
    var c = capGet(it);
    if (!force && c && new Date().getTime() - c.at < 7 * 86400000) { cb(c); return; }
    var res = { range: null, hls: null, ext: it.ext || '', at: new Date().getTime() };
    function hdrProbe(url, withRange, done) {
      var x = new XMLHttpRequest(), fin = false, txt = '';
      function end(st) { if (fin) { return; } fin = true; try { x.abort(); } catch (e) {} done(st, txt); }
      try {
        x.open('GET', url, true);
        if (withRange) { x.setRequestHeader('Range', 'bytes=1048576-1049599'); }
        x.onreadystatechange = function () {
          if (x.readyState >= 3) { try { txt = x.responseText ? x.responseText.slice(0, 400) : ''; } catch (e) {} }
          if (withRange && x.readyState >= 2) { end(x.status); }
          else if (!withRange && (x.readyState === 4 || (x.readyState === 3 && txt.length > 20))) { end(x.status); }
        };
        x.onerror = function () { end(-1); };
        x.send(null);
      } catch (e) { end(-1); }
      setTimeout(function () { end(-2); }, 5000);
    }
    rtLog('probe-start ' + (it.ext || ''));
    hdrProbe(urlFor(it, '', 'direct', true), true, function (st) {
      res.range = st === 206 ? true : (st === 200 ? false : null); res.rangeSt = st;
      setTimeout(function () {
        hdrProbe(urlFor(it, '', 'hls', true), false, function (st2, t2) {
          res.hls = (st2 === 200 && /#EXTM3U/.test(t2)); res.hlsSt = st2;
          rtLog('probe range=' + res.range + '(' + st + ') hls=' + res.hls + '(' + st2 + ')');
          LS.set(capKey(it), res);
          setTimeout(function () { cb(res); }, 800);
        });
      }, 400);
    });
  }

  /* registro tecnico del reproductor (para el diagnostico en Ajustes) */
  var RTLOG = [], rtT0 = new Date().getTime();
  function rtLog(ev) {
    var v = V, line = Math.round((new Date().getTime() - rtT0) / 100) / 10 + 's ' + ev;
    if (v) { line += ' c=' + Math.round(v.currentTime || 0) + ' d=' + (isFinite(v.duration) ? Math.round(v.duration) : 'inf') + ' rs=' + v.readyState; }
    RTLOG.push(line); if (RTLOG.length > 60) { RTLOG.shift(); }
  }

  function posKey(it) { return it.t + ':' + (it.t === 'url' ? it.url : it.id); }
  function getPos(it) { var o = LS.get('rt_pos', {}); return o[posKey(it)] || 0; }
  function setPos(it, sec) {
    var o = LS.get('rt_pos', {}), k = posKey(it), n = 0, x;
    if (sec < 20) { delete o[k]; } else { o[k] = Math.floor(sec); }
    for (x in o) { if (o.hasOwnProperty(x)) { n++; } }
    if (n > 150) { o = {}; o[k] = Math.floor(sec); }
    LS.set('rt_pos', o);
  }

  function histFor(it) {
    /* el arreglo de series va en el servicio de la TV: llega solo instalando el instalador nuevo */
    if (!isLive(it) && PX.ok && PX.ver && PX.ver < 5 && !PX.warned) { PX.warned = true; toast('Para el modo fluido y los arreglos de películas y series, instala YarcoTV_1.1.0.ipk con webOS Dev Manager (una sola vez).', 9000); }
    if (isLive(it) || it.t === 'live') { return; }
    if (it.t === 'episode' && it.ser) {
      LS.set('yt_last_' + it.ser.id, { s: it.season, e: it.epnum });
      addHist({ t: 'series', id: it.ser.id, name: it.ser.name + '  T' + it.season + ' E' + it.epnum, icon: it.ser.icon, rating: it.ser.rating, cat: it.ser.cat });
    } else if (it.t === 'movie' || it.t === 'url') { addHist(it); }
  }

  /* El video es UN solo elemento (#pv) fuera de #app: sirve de vista previa pequena y de pantalla completa
     (asi al expandir no se abre una segunda conexion con el proveedor). */
  /* =====================================================================
     REPRODUCTOR (estilo Netflix)
     - Un solo <video> (#pv) para la vista previa y la pantalla completa.
     - Adelantar: tocar = 10 s; mantener = cada vez mas rapido. El video sigue
       reproduciendose mientras eliges; al soltar salta una sola vez.
     - Si tras el salto la TV no arranca, se "despierta" con una pausa corta
       (el truco que funciona en esta TV) y, si hace falta, una mas larga.
     ===================================================================== */
  var V = null, pvT = null, pvCtx = null;

  function vEl() {
    if (V) { return V; }
    V = $('pv');
    ['loadstart', 'loadedmetadata', 'canplay', 'playing', 'seeking', 'seeked', 'stalled', 'ended', 'pause', 'waiting'].forEach(function (n) {
      V.addEventListener(n, function () { if (P && !P.preview) { rtLog(n); } }, false);
    });
    V.addEventListener('loadstart', function () { if (vSrc() && vSrc() !== WT.src) { tracksWatch(); } }, false);
    V.addEventListener('loadedmetadata', onMeta, false);
    V.addEventListener('playing', function () {
      subsEnforceSoon();
      if (P && P.opening) { return; }
      spin(false); posterHide();
      if (!P) { return; }
      P.errN = 0; clearTimeout(P.stallT); P.stallExt = 0;
      if (vSrc() !== WT.src) { tracksWatch(); }
      if (!P.preview && P.fl && !P.flInfo) { flInfoGet(0); }
      else if (!P.preview && !P.pxInfo) { pxInfoGet(0); }
      if (!P.preview && !V.paused) { P.userPaused = false; if ($('pIco').className === 'pause') { centerIcon(''); } }
    }, false);
    V.addEventListener('pause', function () { if (P && !P.preview && P.userPaused) { centerIcon('pause'); uiShow(true); } }, false);
    /* si el video no avanza en 10 s, se reconecta; pero si el proxy sigue esperando al proveedor, se le da mas tiempo */
    function stallArm() {
      if (!P || P.preview) { return; }
      clearTimeout(P.stallT);
      var at = ctv(), me = P;
      P.stallT = setTimeout(function () {
        if (P !== me || P.preview || P.seekBusy || P.opening || P.userPaused) { return; }
        if (Math.abs(ctv() - at) < 1) {
          var again = function () {
            rtLog('trabado-reconectar');
            if (isLive(P.it)) { startVideo(); } else { openAt(P.lastGood || at, 'reconectar'); }
          };
          if (isLive(P.it) || (P.stallExt || 0) >= 4) { again(); return; }
          pxState(function (o) {
            if (P !== me || P.seekBusy || P.opening || Math.abs(ctv() - at) >= 1) { return; }
            if (pxBusy(o)) { P.stallExt = (P.stallExt || 0) + 1; rtLog('proxy esperando al proveedor: se espera ' + P.stallExt); stallArm(); return; }
            again();
          });
        }
      }, 10000);
    }
    V.addEventListener('waiting', function () {
      if (!P || P.preview) { return; }
      spin(true);
      stallArm();
    }, false);
    V.addEventListener('timeupdate', onTime, false);
    V.addEventListener('error', onVideoError, false);
    V.addEventListener('ended', onEnded, false);
    V.addEventListener('click', function () { if (P && P.preview) { goFull(); } }, false);
    return V;
  }

  /* URL que se esta reproduciendo (con <source> el atributo src queda vacio) */
  function vSrc() { return (P && P.srcUrl) || (V && (V.currentSrc || V.src)) || ''; }
  function mimeOf(u) {
    var e = ((/\.([a-z0-9]{2,4})(\?|#|$)/i.exec(u) || [])[1] || '').toLowerCase();
    return { mp4: 'video/mp4', m4v: 'video/mp4', mkv: 'video/x-matroska', avi: 'video/x-msvideo', ts: 'video/mp2t', m3u8: 'application/vnd.apple.mpegurl', webm: 'video/webm', mov: 'video/quicktime' }[e] || 'video/mp4';
  }
  var lastVidClose = 0;
  function clearVideo(v) {
    if (v.getAttribute('src') || v.firstChild) { lastVidClose = nowMs(); }
    try { v.pause(); } catch (e0) {}
    while (v.firstChild) { v.removeChild(v.firstChild); }
    if (v.getAttribute('src')) { v.removeAttribute('src'); }
    try { v.load(); } catch (e1) {}
  }
  /* abrir el video desde el inicio */
  function setSrc(url) {
    var v = vEl();
    clearVideo(v);
    P.srcUrl = url; v.preload = 'auto';
    v.src = url;
    try { v.load(); } catch (e2) {}
    safePlay(v);
  }
  /* abrir el video empezando en un minuto, pasandoselo a la TV de entrada (mediaOption de webOS) */
  function setSrcMo(url, t) {
    var v = vEl();
    clearVideo(v);
    P.srcUrl = url; v.preload = 'auto';
    var mo = { option: { transmission: { playTime: { start: Math.floor(t * 1000) } } } };
    var so = document.createElement('source'), me = P, id = P.seekId;
    so.setAttribute('src', url);
    so.setAttribute('type', mimeOf(url) + ';mediaOption=' + escape(JSON.stringify(mo)));
    so.addEventListener('error', function () {
      if (P !== me || P.seekId !== id || !P.opening) { return; }
      rtLog('mediaOption-rechazado'); LS.set(nmKey(), true);
      openAt(P.opening.t, 'mo-error', P.opening.attempt, true);
    }, false);
    v.appendChild(so);
    try { v.load(); } catch (e2) {}
    safePlay(v);
  }

  /* ---------- vista previa ---------- */
  function applyRect() {
    var v = vEl();
    if (!P) { return; }
    if (P.preview) {
      var el = P.rectEl, r = el ? el.getBoundingClientRect() : null;
      if (!r || !r.width || P.hidden) { v.style.left = '-5000px'; v.style.top = '0px'; v.style.width = '320px'; v.style.height = '180px'; return; }
      var ins = 6 * (scale || 1);
      v.style.left = Math.round(r.left + ins) + 'px'; v.style.top = Math.round(r.top + ins) + 'px';
      v.style.width = Math.round(r.width - 2 * ins) + 'px'; v.style.height = Math.round(r.height - 2 * ins) + 'px';
    } else {
      v.style.left = '0px'; v.style.top = '0px'; v.style.width = '100%'; v.style.height = '100%';
    }
  }
  function pvHide(h) { if (P && P.preview) { P.hidden = h; applyRect(); } }
  function stopPreview() {
    clearTimeout(pvT);
    pvCtx = null;
    if (P && P.preview) { killVideo(); P = null; }
  }
  function newP(it, list, idx, preview) {
    return { it: it, list: list || [it], idx: idx || 0, fmt: liveFmt, triedTs: false, preview: preview, fromPrev: false,
      rectEl: pvCtx ? pvCtx.rectEl : null, hidden: false, prevScreen: screen, prevScope: scope, prevCur: cur,
      posT: 0, lastGood: 0, startPos: 0, seekId: 0, scrub: null, mode: 'none', errN: 0 };
  }
  function startPreview(it, list, idx, rectEl, startAt) {
    clearTimeout(pvT);
    it = bestOf(it);
    if (P && !P.preview) { return; }
    if (P && P.preview && sameItem(P.it, it) && P.rectEl === rectEl) { P.hidden = false; applyRect(); return; }
    if (P) { killVideo(); }
    P = newP(it, list, idx, true);
    P.rectEl = rectEl; P.startPos = startAt || 0;
    P.hidden = (curRoot === $('sMain') && $('side').className.indexOf('open') >= 0);
    startVideo();
  }
  function schedPreview(fn, ms) { clearTimeout(pvT); pvT = setTimeout(fn, ms || 700); }

  /* calidad maxima automatica: si en tu catalogo existe el mismo titulo/canal en 4K, FHD o HD, se usa ese */
  function bestOf(it) {
    if (!it || (it.t !== 'movie' && it.t !== 'live') || LS.get('rt_bestq', true) === false) { return it; }
    if (it._best !== undefined) { return it._best || it; }
    var bn = baseName(it.name), q0 = qTag(it.name), best = null, bq = q0, k, l, i, x;
    for (k in cache) {
      if (!cache.hasOwnProperty(k) || k.indexOf('i:' + it.t + ':') !== 0) { continue; }
      l = cache[k];
      for (i = 0; i < l.length; i++) {
        x = l[i];
        if (String(x.id) === String(it.id)) { continue; }
        var q = qTag(x.name);
        if (q > bq && baseName(x.name) === bn) { bq = q; best = x; }
      }
    }
    it._best = best;
    return best || it;
  }
  function sameItem(a, b) { return a === b || (a && b && a.t === b.t && String(a.id) === String(b.id)); }

  /* ---------- abrir a pantalla completa ---------- */
  function play(it, list, idx) {
    it = bestOf(it);
    list = list || [it]; idx = idx || 0;
    if (P && P.preview && sameItem(P.it, it)) { P.list = list; P.idx = idx; goFull(); return; }
    if (P) { clearTimeout(pvT); killVideo(); }
    P = newP(it, list, idx, false);
    P.startPos = isLive(it) ? 0 : getPos(it);
    enterPlayerScreen();
    startVideo();
  }
  function enterPlayerScreen() {
    screen = 'player';
    imgQ = []; imgReleaseFar(true); bigBgPark(true); memTrim('video');
    $('app').style.display = 'none';
    $('sPlayer').style.display = 'block';
    buildUi();
    uiShow(true);
  }
  function goFull() {
    if (!P || !P.preview) { return; }
    clearTimeout(pvT);
    P.preview = false; P.fromPrev = true; P.hidden = false;
    P.prevScreen = screen; P.prevScope = scope; P.prevCur = cur;
    enterPlayerScreen();
    applyRect(); histFor(P.it);
    if (P.opening) { spin(true); } else if (V && !V.paused) { spin(false); }
  }

  function startVideo() {
    if (P && !isLive(P.it) && P.it.t !== 'url' && LS.get('rt_vodmode', 'auto') === 'auto' && !capGet() && !P.probing) {
      /* primera vez con esta cuenta: comprobar como entrega el proveedor los videos */
      var me = P; P.probing = true;
      if (!P.preview) { spin(true); posterShow(P.it); }
      probeVod(P.it, function () { lastVidClose = nowMs(); if (P === me) { startVideo(); } });
      return;
    }
    var it = P.it, v = vEl();
    if (P.flItem !== it) {
      P.flItem = it; P.fl = !P.preview && flWanted(it); P.flF = 'mp4'; P.flA = 0; P.fOff = 0; P.fDur = 0; P.flInfo = null; P.flImgOk = false;
      P.rescN = 0; P.flTried = P.fl; P.nTried = !P.fl; P.flAudApplied = false;
      P.altTried = false; P.noPx = false; P.pxYes = false; P.feN = 0; P.audWarn = '';
    }
    if (!P.preview) { histFor(it); }
    v.style.display = 'block';
    applyRect();
    if (!P.preview) { buildUi(); spin(true); if (!P.fromPrev) { posterShow(it); } }
    var sp0 = (!isLive(it) && P.startPos > 5) ? P.startPos : 0;
    P.startPos = 0;
    var recent = !isLive(it) && (nowMs() - lastVidClose < 15000 || P.errN > 0);
    function doOpen() {
      try {
        if (sp0) { openAt(sp0, 'retomar', 0, true); }
        else { P.seekId++; P.opening = null; P.seekBusy = false; P.goalT = null; P.fOff = 0; try { v.muted = false; } catch (em) {} setSrc(urlFor(it, P.fmt)); }
      } catch (e) { msg('No se pudo iniciar la reproduccion'); }
    }
    if (recent) { var meS = P, myS = P.seekId; slotWait(0, 10000, meS, myS, function () { if (P === meS) { doOpen(); } }); }
    else { doOpen(); }
  }

  function onMeta() {
    if (!P) { return; }
    subsApplyPref();
    var d = V.duration;
    if (d && isFinite(d) && d > 60 && !P.fl) { P.it._dur = d; }
    if (P.it && !isLive(P.it) && vSrc().indexOf('.m3u8') > 0 && !(isFinite(d) && d > 60)) {
      /* HLS sin duracion no sirve para adelantar: se usa el archivo directo */
      rtLog('hls-sin-duracion');
      var c1 = capGet(); if (c1 && LS.get('rt_vodmode', 'auto') === 'auto') { c1.hls = false; c1.hlsNoDur = true; LS.set(capKey(), c1); }
      var at0 = P.opening ? P.opening.t : 0;
      P.seekId++; P.opening = null; P.seekBusy = false;
      P.forceDirect = true; P.startPos = at0; startVideo(); return;
    }
    if (!P.preview) { setTimeout(function () { if (P && !P.preview) { buildChips(); } }, 1500); }
    var o = P.opening;
    if (o && o.id === P.seekId && o.mode === 'meta' && !o.sought) {
      /* video recien abierto: se coloca en el minuto antes de que avance */
      o.sought = true; o.soughtAt = nowMs();
      rtLog('ir-al-minuto ' + Math.round(o.t));
      try { V.currentTime = o.t; } catch (e) {}
      if (V.paused) { safePlay(V); }
    }
    onTime();
  }

  function safePlay(v) { try { var pr = v.play(); if (pr && pr.catch) { pr.catch(function () {}); } } catch (e) {} }

  function killVideo() {
    var v = V;
    if (!v) { return; }
    try { if (P && !P.preview && !isLive(P.it) && ctv() > 5 && !P.seekBusy) { setPos(P.it, ctv()); } } catch (e) {}
    tracksReset();
    if (P) { P.seekId++; P.opening = null; P.seekBusy = false; P.failT = null; clearTimeout(P.stallT); }
    var midK = v.mediaId; if (v.getAttribute('src') || v.firstChild) { lastVidClose = nowMs(); }
    try { v.pause(); while (v.firstChild) { v.removeChild(v.firstChild); } v.removeAttribute('src'); v.load(); } catch (e2) {}
    mediaUnload(midK);
    try { v.muted = false; } catch (e3) {}
    posterHide();
    if (P) { P.srcUrl = ''; }
    v.style.display = 'none';
  }

  function onVideoError() {
    if (!P || !V || !vSrc()) { return; }
    rtLog('error ' + (V.error ? V.error.code : '?'));
    if (P.it.t === 'live' && P.fmt === 'm3u8' && !P.triedTs) { P.triedTs = true; P.fmt = 'ts'; startVideo(); return; }
    var atE = (P.opening ? P.opening.t : 0) || P.goalT || P.lastGood || 0;
    P.seekId++; P.opening = null; P.seekBusy = false;
    if (P.forceHls && vSrc().indexOf('.m3u8') > 0) { P.forceHls = false; P.forceDirect = true; P.startPos = atE; startVideo(); return; }
    if (!isLive(P.it) && P.it.t !== 'url' && !P.forceDirect && vSrc().indexOf('.m3u8') > 0) {
      var c0 = capGet(); if (c0 && LS.get('rt_vodmode', 'auto') === 'auto') { c0.hls = false; c0.hlsFail = true; LS.set(capKey(), c0); }
      P.forceDirect = true; P.startPos = atE; startVideo(); return;
    }
    if (P.preview) { return; }
    if (flRescue(atE, 'error')) { return; }
    if ((P.errN || 0) < 3) {
      P.errN = (P.errN || 0) + 1;
      var at = atE, me = P;
      spin(true);
      setTimeout(function () { if (P === me && !P.preview) { P.startPos = at; startVideo(); } }, 2000 * P.errN);
      return;
    }
    spin(false); posterHide(); try { V.muted = false; } catch (em) {}
    msg('No se pudo reproducir este video. ATRÁS para salir.');
    uiShow(true);
  }

  function onEnded() {
    if (!P || P.preview || isLive(P.it)) { return; }
    var d = durOf(), recent = new Date().getTime() - (P.seekAt || 0) < 20000;
    var real = d > 120 && (P.lastGood || 0) >= d - 90 && ((!recent && !P.seekBusy) || (P.lastGood || 0) >= d - 30);
    rtLog('ended real=' + real);
    if (real) {
      setPos(P.it, 0);
      if (P.it.t === 'episode' && P.idx + 1 < P.list.length) { nextInList(1); } else { uiShow(true); }
      return;
    }
    /* final falso (el servidor corto o la TV salto al final al adelantar): con el video ya "terminado" la TV
       no obedece a un cambio de minuto, asi que se cierra y se vuelve a abrir en el minuto que querias */
    var at = (P.opening ? P.opening.t : (P.seekBusy ? P.goalT : null));
    if (at == null) { at = P.lastGood || 0; }
    if (!(at > 5)) { return; }
    P.feN = (P.feN || 0) + 1;
    if (P.feN > 2) {
      P.feN = 0;
      if (pxAltTry(at, 'final falso')) { return; }
      if (flRescue(at, 'final falso')) { return; }
      openFailed(at); return;
    }
    openAt(at, 'falso-final', 0);
  }

  /* ---------- ANTI-CONGELAMIENTO ----------
     Si la imagen no avanza 8 s aunque la TV ya tiene video cargado (el decodificador se trabo), se reabre en el
     mismo minuto. Hasta 6 rescates por titulo; despues se prueba el otro modo (normal <-> fluido). */
  var frz = { c: -1, at: 0 };
  /* modo fluido con sonido pero sin imagen (la TV no decodifica ese formato): se prueba TS y luego el modo normal */
  function noImage() {
    var v = V, bytes = -1;
    try { if (typeof v.webkitVideoDecodedByteCount === 'number') { bytes = v.webkitVideoDecodedByteCount; } } catch (e) {}
    return (v.videoWidth || 0) === 0 && bytes <= 0;
  }
  setInterval(function () {
    if (P && V && P.fl && !P.preview && !P.flImgOk && !P.seekBusy && !P.opening && !V.paused && (V.currentTime || 0) > 8) {
      P.flImgOk = true;
      if (noImage()) { rtLog('fluido: hay sonido pero no imagen'); flRescue(ctv(), 'sin imagen'); }
    }
  }, 2000);
  setInterval(function () {
    if (!P || !V || P.preview || isLive(P.it) || V.paused || P.userPaused || P.seekBusy || P.opening || P.scrub || screen !== 'player' || !vSrc()) { frz.c = -1; return; }
    var c = V.currentTime || 0, now = nowMs();
    if (frz.c < 0 || Math.abs(c - frz.c) > 0.05) { frz.c = c; frz.at = now; return; }
    if (now - frz.at < 8000 || (V.readyState < 3 && bufAhead(ctv()) < 3)) { return; }
    frz.c = -1;
    var me = P;
    function rescue() {
      if (P !== me || P.seekBusy || P.opening) { return; }
      P.rescN = (P.rescN || 0) + 1;
      if (P.rescN > 6) { if (!flRescue(ctv(), 'congelado')) { rtLog('congelado: sin mas rescates'); } return; }
      rtLog('congelado con video cargado: rescate ' + P.rescN + '/6');
      openAt(ctv(), 'rescate');
    }
    /* si el proxy esta esperando al proveedor, no es el decodificador: no se reinicia */
    pxState(function (o) { if (o && o.pend > 0) { rtLog('congelado pero el proxy espera al proveedor'); return; } rescue(); });
  }, 2000);

  /* ---------- tiempo, duracion y progreso ---------- */
  function parseDur(d) {
    if (!d) { return 0; }
    var p = String(d).split(':'), n = 0;
    for (var i = 0; i < p.length; i++) { n = n * 60 + (parseInt(p[i], 10) || 0); }
    return n;
  }
  /* ---------- MODO FLUIDO ----------
     FFmpeg dentro de la TV reempaqueta el video (ver el servicio). En cada arranque la TV cuenta desde 0:
     el minuto real es P.fOff (donde arranco FFmpeg) + lo que avanzo el video. Adelantar = reiniciar en otro minuto. */
  function fOff() { return (P && P.fl) ? (P.fOff || 0) : 0; }
  function ctv() { return V ? fOff() + (V.currentTime || 0) : 0; }
  function flKeyOf(it) { return it.t === 'episode' && it.ser ? 's' + it.ser.id : String(it.t || 'x').charAt(0) + it.id; }
  function flPref(it) { var v = LS.get('yt_fl', {})[flKeyOf(it)]; return (v === 1 || v === 0) ? v : null; }
  function flSetPref(it, v) {
    var o = LS.get('yt_fl', {}), n = 0, k; o[flKeyOf(it)] = v;
    for (k in o) { if (o.hasOwnProperty(k)) { n++; } }
    if (n > 300) { o = {}; o[flKeyOf(it)] = v; }
    LS.set('yt_fl', o);
  }
  /* TV antigua: webOS 1.x/2.x o modelos UB/UF/UG/LF (2014-2015). Su reproductor no puede dar saltos largos
     dentro de MKV/TS progresivos (se queda en negro o vuelve al inicio): ahi el modo fluido va por defecto.
     Criterio tomado de XUPER-HYDRA-PORT-WEBOS (cristianco7, licencia MIT). */
  var LEGACY = null;
  function tvInfo() { try { var d = window.PalmSystem && window.PalmSystem.deviceInfo; return (typeof d === 'string' ? JSON.parse(d) : d) || {}; } catch (e) { return {}; } }
  function webosMajor() {
    var d = tvInfo(), v = d.platformVersionMajor != null ? d.platformVersionMajor : (d.platformVersion || d.version || '');
    var n = parseInt(String(v), 10);
    if (!n) { var m = /Web0S[\/ ]?(\d+)/i.exec(navigator.userAgent || ''); n = m ? parseInt(m[1], 10) : 0; }
    return n || 0;
  }
  function isLegacyTv() {
    if (LEGACY !== null) { return LEGACY; }
    if (window.RT_LEGACY_TEST != null) { LEGACY = !!window.RT_LEGACY_TEST; return LEGACY; }
    var v = webosMajor(), model = String(tvInfo().modelName || '');
    LEGACY = (v > 0 && v < 3) || /^\d{2}(UB|UF|UG|LF)/i.test(model) || (!v && /AppleWebKit\/53[0-8]/.test(navigator.userAgent || ''));
    return LEGACY;
  }
  function flAvail() { return pxOn() && (PX.ver || 0) >= 5 && PX.ffOk !== false; }
  function flWanted(it) {
    if (!it || isLive(it) || it.t === 'url' || !flAvail()) { return false; }
    var g = LS.get('rt_fluido', 'auto'), m = flPref(it);
    if (g === 'never') { return false; }
    if (m !== null) { return m === 1; }
    return g === 'always' || isLegacyTv();
  }
  function flUrl(it) {
    return 'http://127.0.0.1:' + PX.port + '/fl?u=' + encodeURIComponent(urlFor0(it, P.fmt, 'direct')) + '&t=' + Math.floor(P.fOff || 0) +
      '&a=' + (P.flA || 0) + '&f=' + (P.flF || 'mp4');
  }
  /* audio preferido por serie (o por pelicula) */
  function audKey(it) { return it ? flKeyOf(it) : ''; }
  /* solo el idioma que el usuario eligio para ESTA pelicula o ESTA serie; nunca el de otros titulos */
  /* idioma y subtitulos elegidos por el usuario en ESTE video (se mantienen al adelantar o reabrir el mismo video;
     el siguiente video o capitulo empieza con su idioma original y sin subtitulos) */
  function langGet() { return (P && P.lang && P.lang.it === P.it) ? { a: P.lang.a, s: P.lang.s } : { a: '', s: '' }; }
  function langSet(o) { if (P) { P.lang = { it: P.it, a: (o && o.a) || '', s: (o && o.s) || '' }; } }
  function audPref(it) { return (P && P.lang && P.lang.it === it && P.lang.a) || ''; }
  function audSave(it, name) { if (P && P.it === it && name) { var o = langGet(); o.a = name; langSet(o); } }
  function audSaveOld(it, name) {
    if (!it || !name) { return; }
    var o = LS.get('yt_aud', {}), n = 0, k; o[audKey(it)] = name;
    for (k in o) { if (o.hasOwnProperty(k)) { n++; } }
    if (n > 300) { o = {}; o[audKey(it)] = name; }
    LS.set('yt_aud', o);
  }
  function flAudNames(fi) { var out = [], i; for (i = 0; i < fi.audios.length; i++) { out.push(langName(fi.audios[i].lang, i, 'a')); } return out; }
  /* datos del video que lee FFmpeg: duracion y pistas de audio */
  function flInfoGet(tries) {
    var me = P;
    if (!P || !P.fl || P.preview) { return; }
    xhrGet('http://127.0.0.1:' + PX.port + '/flinfo?u=' + encodeURIComponent(urlFor0(P.it, P.fmt, 'direct')), 2000, function (t) {
      if (P !== me || !P.fl) { return; }
      var o = null; try { o = JSON.parse(t); } catch (e) {}
      if (!o || (!o.dur && !o.audios.length)) { if ((tries || 0) < 5) { setTimeout(function () { flInfoGet((tries || 0) + 1); }, 1500); } return; }
      P.flInfo = o; if (o.dur > 60) { P.fDur = o.dur; P.it._dur = o.dur; }
      rtLog('fluido: ' + o.video + ' · audios ' + o.audios.length + (o.aac ? ' (a AAC)' : '') + ' · ' + Math.round(o.dur) + 's');
      /* idioma guardado para esta serie: si el video lo trae y no es el que suena, se cambia al empezar */
      var want = audPref(P.it), names = flAudNames(o), i;
      if (want && !P.flAudApplied && ctv() < 120) {
        P.flAudApplied = true;
        for (i = 0; i < names.length; i++) { if (names[i] === want && i !== (P.flA || 0)) { P.flA = i; openAt(ctv(), 'idioma'); return; } }
      }
      if (!P.preview && $('nChips')) { buildChips(); }
    }, function () {});
  }
  /* pasar a modo fluido o normal en el mismo minuto */
  function flSwitch(on, why, save) {
    if (!P || isLive(P.it)) { return; }
    var at = shownTime();
    if (save !== false) { flSetPref(P.it, on ? 1 : 0); }
    P.fl = on; P.flF = 'mp4'; P.flInfo = null; P.rescN = 0; P.errN = 0; P.flAudApplied = false; P.flImgOk = false;
    if (on) { P.flTried = true; } else { P.nTried = true; }
    rtLog('modo ' + (on ? 'fluido' : 'normal') + ' (' + why + ')');
    toast(on ? 'Modo fluido activado para este título' : 'Modo normal para este título', 4000);
    buildUi();
    openAt(at, on ? 'fluido' : 'normal');
  }
  function durOf() {
    var d = V ? V.duration : 0, it = P && P.it;
    if (P && P.fl) {
      if (P.fDur > 60) { return P.fDur; }
      if (it && it._dur) { return it._dur; }
      var y = it ? (parseDur(it.dur) || (it.ser && parseDur(it.ser.dur))) : 0;
      return y > 60 ? y : 0;
    }
    if (d && isFinite(d) && d > 60) { if (it) { it._dur = d; } return d; }
    if (it && it._dur) { return it._dur; }
    var x = it ? (parseDur(it.dur) || (it.ser && parseDur(it.ser.dur))) : 0;
    return x > 60 ? x : 0;
  }
  function shownTime() {
    if (P.scrub) { return P.scrub.t; }
    if (P.failT != null) { return P.failT; }
    if (P.seekBusy && P.goalT != null) { return P.goalT; }
    return ctv();
  }
  var lastTU = -1;
  function onTime() {
    if (!P || !V) { return; }
    var c = ctv();
    if (lastTU >= 0 && c > lastTU + 0.15 && !V.seeking && !P.seekBusy) { spin(false); posterHide(); }
    lastTU = c;
    if (P.preview || isLive(P.it)) { return; }
    if (!P.seekBusy && !P.scrub && c > 1 && !V.seeking && (!P.lastGood || Math.abs(c - P.lastGood) < 10)) { P.lastGood = c; }
    var now = new Date().getTime();
    if (!P.seekBusy && !P.scrub && c > 5 && now - P.posT > 10000) { P.posT = now; setPos(P.it, c); }
    paintBar();
    nextCard();
  }
  /* la barra se mueve con la tarjeta grafica (transform) y solo se toca lo que cambio: se ve fluida en la TV */
  function setTf(el, v) { if (el && el._tf !== v) { el._tf = v; el.style.webkitTransform = v; el.style.transform = v; } }
  function setTxt(el, v) { if (el && el._tx !== v) { el._tx = v; el.textContent = v; } }
  function paintBar() {
    if (!P || isLive(P.it) || P.mode === 'none' && !P.scrub) { return; }
    var d = durOf(), t = shownTime(), W = 1440;
    var fw = d > 0 ? Math.max(0, Math.min(W, Math.round(W * t / d))) : 0;
    setTf($('nFill'), 'scaleX(' + (fw / W).toFixed(4) + ')');
    setTf($('nKnob'), 'translate3d(' + fw + 'px,0,0)');
    var bw = 0;
    try { var b = V.buffered, fo = fOff(); for (var i = 0; i < b.length; i++) { if (b.start(i) + fo <= ctv() + 1) { bw = Math.max(bw, b.end(i) + fo); } } } catch (e) {}
    setTf($('nBuf'), 'scaleX(' + (d > 0 ? Math.min(1, bw / d) : 0).toFixed(3) + ')');
    setTxt($('nRemain'), d ? fmtTime(Math.max(0, d - t)) : '');
    setTxt($('nTime1'), fmtTime(t));
    var tip = $('nTip');
    if (P.scrub || P.seekBusy) {
      setTxt($('nTipT'), fmtTime(t));
      var img = '', box = $('nTipImg');
      if (img) {
        if (box._u !== img) { box._u = img; box.style.backgroundImage = 'url("' + img.replace(/"/g, '%22') + '")'; }
        tip.className = 'wimg';
      } else { tip.className = ''; }
      var tw = img ? 360 : 220;
      tip.style.left = (Math.max(-130, Math.min(W - tw + 60, fw - tw / 2)) + 130) + 'px';
      tip.style.display = 'block';
      $('nRemain').style.visibility = (img && fw > W - 420) ? 'hidden' : 'visible';
    } else { tip.style.display = 'none'; $('nRemain').style.visibility = 'visible'; }
  }
  /* imagen para la ventanita de adelantar: la del episodio o la de fondo de la pelicula */
  function tipImg(it) {
    if (!it || !showPosters) { return ''; }
    var u = '';
    if (it.t === 'episode') { u = (it.icon && (!it.ser || it.icon !== it.ser.icon)) ? it.icon : (it.ser && (it.ser.backdrop || it.ser.icon)) || it.icon; }
    else { u = it.backdrop || it.icon; }
    return u ? imgSz(u, 'w500') : '';
  }
  function nextCard() {
    var nc = $('nNext'); if (!nc) { return; }
    var d = durOf(), c = ctv();
    var show = P.it.t === 'episode' && P.idx + 1 < P.list.length && d > 120 && c > d - 40 && !P.seekBusy && !P.scrub;
    if (show && nc.style.display !== 'block') {
      nc.style.display = 'block';
      var nx = P.list[P.idx + 1];
      var nxn = epName(nx);
      nc.innerHTML = '<div class="nnt">Siguiente episodio</div><div class="nnn">' + esc('E' + (nx.epnum || (P.idx + 2)) + (nxn ? ' · ' + nxn : '')) + '</div>';
    } else if (!show && nc.style.display === 'block') { nc.style.display = 'none'; }
  }

  /* ---------- SALTAR A UN MINUTO (como Netflix) ----------
     - Salto corto (lo que ya esta cargado o menos de 30 s): se mueve ahi mismo.
     - Salto largo, reinicio o video trabado: se cierra la conexion y se vuelve a abrir el video
       empezando en ese minuto (lo mismo que salir y volver a entrar, que en esta TV si funciona).
     - Muestra la carga de 0 a 100 %. Si no arranca, reintenta solo con otra forma y mas espera,
       y recuerda la que funciono con tu TV y tu proveedor. */
  var SEEK_NEAR = 30;
  function nowMs() { return new Date().getTime(); }
  function inBuf(v, t) {
    t = t - fOff();
    try { for (var i = 0; i < v.buffered.length; i++) { if (t >= v.buffered.start(i) && t <= v.buffered.end(i) - 2) { return true; } } } catch (e) {}
    return false;
  }
  function moOk() { return typeof PalmServiceBridge !== 'undefined' && !LS.get(nmKey(), false); }
  function openMode(t) {
    if (t < 3 || (P && P.fl)) { return 'plain'; }
    if (LS.get(smKey(), '') === 'meta' || !moOk()) { return 'meta'; }
    return 'mo';
  }
  /* vigila que el video arranque. "limit" = segundos SIN NINGUN avance de carga antes de reintentar
     (si la TV va descargando, se le da mas tiempo, hasta 3 veces). */
  function seekWatch(my, t, limit, onFail) {
    var t0 = nowMs(), tA = t0, last = -1, okN = 0, me = P, lrs = -1, lba = -1, tS = t0, asking = false;
    function tick() {
      if (P !== me || P.seekId !== my) { return; }
      var v = V, c = ctv(), o = P.opening;
      var rs = v.readyState || 0, ba = bufAhead(t);
      if (rs > lrs || ba > lba + 0.5) { if (lrs >= 0) { tA = nowMs(); } lrs = Math.max(lrs, rs); lba = Math.max(lba, ba); }
      var adv = last >= 0 && c > last + 0.05 && !v.paused;
      if (adv && Math.abs(c - t) < 45) { okN++; if (okN >= 2) { seekDone(my, true); return; } }
      else { okN = 0; }
      if (adv && Math.abs(c - t) >= 45 && o && o.id === my) {
        if (o.mode === 'mo' && !o.sought) {
          /* la TV no hizo caso al minuto pedido: se salta ahora, con el video recien abierto */
          rtLog('mediaOption-ignorado'); LS.set(nmKey(), true);
          o.mode = 'meta'; o.sought = true; o.soughtAt = nowMs();
          try { v.currentTime = t; } catch (e) {}
          t0 = tA = nowMs(); last = -1; okN = 0;
          setTimeout(tick, 300); return;
        }
        if (o.mode === 'meta' && o.sought && nowMs() - (o.soughtAt || 0) > 3000) { onFail('lejos'); return; }
      }
      last = c;
      if (nowMs() - tA > limit || nowMs() - t0 > limit * 3) {
        /* antes de reintentar: si el proxy sigue esperando al proveedor o bajando video, se le da mas tiempo (max 60 s) */
        if (isPx() && !asking && nowMs() - tS < 60000) {
          asking = true;
          pxState(function (o) {
            asking = false;
            if (P !== me || P.seekId !== my) { return; }
            if (pxBusy(o)) { rtLog('proxy esperando al proveedor: se espera'); tA = nowMs(); t0 = Math.max(t0, nowMs() - limit * 2); setTimeout(tick, 300); }
            else { onFail('trabado'); }
          });
          return;
        }
        onFail('trabado'); return;
      }
      setTimeout(tick, 300);
    }
    setTimeout(tick, 300);
  }
  function seekDone(my, ok) {
    if (!P || P.seekId !== my) { return; }
    var o = P.opening;
    P.seekBusy = false; P.goalT = null; P.waitTo = 0; P.opening = null;
    spin(false); posterHide(); try { V.muted = false; } catch (em) {}
    if (ok) {
      P.lastGood = ctv();
      if (!isLive(P.it)) { setPos(P.it, P.lastGood); }
      if (o && o.mode !== 'plain') { LS.set(smKey(), o.mode); }
    }
    rtLog('salto-' + (ok ? 'ok' : 'fallo') + (o ? ' ' + o.mode + ' #' + o.attempt : ''));
    if (ok && P.fl && !P.flInfo && !P.preview) { flInfoGet(0); }
    if (ok) { P.feN = 0; var meT = P; setTimeout(function () { if (P === meT && !P.seekBusy && !P.opening) { tracksApply(true); } }, 700); }
    /* se recuerda la via que funciono despues de probar la otra */
    if (ok && P.altTried && !P.fl && !P.preview) { rtLog('cargo por ' + (isPx() ? 'proxy' : 'directo') + ' (solo este video)'); }
    subsEnforceSoon();
    if (P.preview) { return; }
    paintBar(); uiAutoHide();
  }
  /* pedirle a la TV que suelte el video (y su conexion) de inmediato */
  function mediaUnload(mid) {
    if (!mid || typeof PalmServiceBridge === 'undefined') { return; }
    try { luna('luna://com.webos.media/unload', { mediaId: mid }, function (r) { rtLog('tv-suelta ' + (r && r.returnValue ? 'ok' : 'no')); }); } catch (e) {}
  }
  /* conexiones de la cuenta en el proveedor (Xtream): usadas/maximo */
  function consNow(cb) {
    if (!acct || !acct.host) { cb(-1, 0); return; }
    var url = acct.host + '/player_api.php?username=' + encodeURIComponent(acct.user) + '&password=' + encodeURIComponent(acct.pass);
    xhrGet(url, 3000, function (txt) {
      var d = null; try { d = JSON.parse(txt); } catch (e) {}
      var ui = d && d.user_info;
      if (!ui) { cb(-1, 0); return; }
      userInfo = ui;
      var used = parseInt(ui.active_cons, 10) || 0, max = parseInt(ui.max_connections, 10) || 0;
      if (P) { P.cons = used + '/' + (max || '∞'); }
      cb(used, max);
    }, function () { cb(-1, 0); });
  }
  /* espera hasta que el proveedor deje libre la conexion anterior (como minimo minMs, como maximo maxMs) */
  function slotWait(minMs, maxMs, me, my, cb) {
    var t0 = nowMs(), polls = 0;
    var xt = acct && acct.host && P && P.it && P.it.t !== 'url';
    if (!xt) { setTimeout(cb, minMs); return; }
    function poll() {
      if (P !== me || P.seekId !== my) { return; }
      polls++;
      consNow(function (used, max) {
        if (P !== me || P.seekId !== my) { return; }
        var el = nowMs() - t0;
        if (used < 0 || !max) { if (el >= minMs) { cb(); } else { setTimeout(cb, minMs - el); } return; }
        if (used < max && el < minMs) { setTimeout(cb, minMs - el); return; }
        if (used < max) { rtLog('proveedor libre ' + used + '/' + max + ' tras ' + Math.round(el / 100) / 10 + 's'); cb(); return; }
        if (el > maxMs) { rtLog('proveedor ocupado ' + used + '/' + max + ': se intenta igual'); cb(); return; }
        if (polls === 1) {
          rtLog('proveedor ocupado ' + used + '/' + max + ': esperando');
          if (!P.preview) { toast('Tu proveedor todavía cuenta ' + used + ' de ' + max + ' conexiones ocupadas. Esperando a que la suelte…', 5000); }
        }
        setTimeout(poll, 700);
      });
    }
    setTimeout(poll, 300);
  }
  /* cerrar y volver a abrir el video empezando en el minuto t */
  function openAt(t, why, attempt, nowait) {
    if (!P) { return; }
    attempt = attempt || 0;
    var me = P, my = ++P.seekId, d = durOf();
    if (d) { t = Math.min(t, d - 10); }
    t = Math.max(0, t);
    var mode = openMode(t);
    if (attempt === 1 && mode !== 'plain') { mode = (mode === 'mo') ? 'meta' : (moOk() ? 'mo' : 'meta'); }
    var wait = nowait ? 0 : (attempt === 0 ? 600 : (attempt === 1 ? 1500 : 3000));
    var waitMax = nowait ? 0 : (attempt === 0 ? 12000 : (attempt === 1 ? 20000 : 30000));
    P.seekBusy = true; P.goalT = t; P.seekAt = nowMs(); P.waitTo = 0; P.userPaused = false; P.failT = null;
    P.opening = { t: t, mode: mode, attempt: attempt, wait: wait, id: my, sought: false };
    clearTimeout(P.stallT);
    if (!P.preview) { spin(true); centerIcon(''); msg(''); paintBar(); }
    if (t >= 20 && !isLive(P.it)) { setPos(P.it, t); }
    rtLog('abrir ' + Math.round(t) + ' ' + mode + ' #' + attempt + ' espera=' + wait + ' (' + (why || '') + ')');
    if (why === 'normal' && !P.fl && !P.preview) { legacyAudioCheck(function (w) { if (P === me && w) { P.audWarn = w; rtLog('audio no compatible en normal'); toast(w, 9000); } }); }
    var v = vEl(), mid = v.mediaId; P.srcUrl = ''; clearVideo(v); mediaUnload(mid);
    if (t >= 3) { try { v.muted = true; } catch (em) {} if (!P.preview) { posterShow(P.it, true); } }
    else { try { v.muted = false; } catch (em2) {} }
    var go = function () {
      if (P !== me || P.seekId !== my) { return; }
      if (P.fl) { P.fOff = t; }
      var url = urlFor(P.it, P.fmt);
      if (mode === 'mo') { setSrcMo(url, t); } else { setSrc(url); }
      var lim = P.fl ? (t > 3 ? 30000 : 15000) : (serIt(P.it) ? (mode === 'plain' ? 20000 : 14000) : (mode === 'plain' ? 15000 : 8000));
      seekWatch(my, t, lim, function (reason) {
        if (P !== me || P.seekId !== my) { return; }
        rtLog('abrir-fallo ' + reason);
        /* TV antigua en modo normal: reintentar el mismo camino no sirve, se pasa al modo fluido */
        if (!P.fl && isLegacyTv() && flRescue(t, 'salto fallido')) { return; }
        /* si ya fallo dos veces por la misma via, se prueba la otra (proxy <-> directo) */
        if (attempt >= 1 && pxAltTry(t, reason)) { return; }
        if (attempt < (P.fl ? 1 : 2)) { openAt(t, 'reintento', attempt + 1); return; }
        openFailed(t);
      });
    };
    if (nowait) { setTimeout(go, 0); } else { slotWait(wait, waitMax, me, my, go); }
  }
  /* si un modo no funciona en esta TV: fluido MP4 -> fluido TS -> normal; normal (automatico) -> fluido */
  function flRescue(t, why) {
    if (!P || P.preview || isLive(P.it)) { return false; }
    if (P.fl) {
      if (P.flF !== 'ts') { P.flF = 'ts'; P.flImgOk = false; rtLog('fluido: se prueba TS (' + why + ')'); P.errN = 0; openAt(t, 'fluido-ts', 0, true); return true; }
      if (!P.nTried) { flSwitch(false, why); return true; }
      return false;
    }
    if (!P.flTried && flAvail() && LS.get('rt_fluido', 'auto') === 'auto' && flPref(P.it) === null) { flSwitch(true, why); return true; }
    return false;
  }
  /* TV antigua (webOS 1/2): segun LG, en MP4 solo reproduce audio AAC o MP3 (no Dolby AC3/EAC3 ni DTS) y en MKV no EAC3.
     Si el modo fluido ya leyo este archivo, el servicio sabe su audio: se avisa en vez de quedarse "cargando".
     Solo informa; no cambia nada solo. */
  function legacyAudioCheck(cb) {
    if (!P || P.fl || P.preview || isLive(P.it) || !PX.port || !isLegacyTv()) { cb(''); return; }
    var me = P, ext = String((P.it && P.it.ext) || 'mp4').toLowerCase();
    xhrGet('http://127.0.0.1:' + PX.port + '/flinfo?u=' + encodeURIComponent(urlFor0(P.it, P.fmt, 'direct')), 2000, function (txt) {
      if (P !== me) { return; }
      var o = null, i, c, bad = ''; try { o = JSON.parse(txt); } catch (e) {}
      var au = (o && o.audios) || [];
      for (i = 0; i < au.length && !bad; i++) {
        c = String(au[i].codec || '').toLowerCase();
        if (ext === 'mkv' ? /e-?ac-?3|truehd|opus/.test(c) : (c && !/^(aac|mp3)/.test(c))) { bad = c.split(/[ ,(]/)[0].toUpperCase(); }
      }
      cb(bad ? 'El audio de este video es ' + bad + ': tu TV (webOS 2) no lo reproduce en modo normal. Usa el modo fluido para este título.' : '');
    }, function () { cb(''); });
  }
  function openFailed(t) {
    if (pxAltTry(t, 'no cargo')) { return; }
    if (flRescue(t, 'no cargo')) { return; }
    P.seekBusy = false; P.goalT = null; P.opening = null; spin(false);
    try { V.pause(); V.muted = false; } catch (ep) {}
    rtLog('abrir-imposible ' + Math.round(t));
    if (P.preview) { return; }
    P.failT = t;
    legacyAudioCheck(function (w) { if (P && w) { P.audWarn = w; toast(w, 9000); } });
    msg('No cargó en ' + fmtTime(t) + '. OK: reintentar  ·  Ruedita: abrir en el reproductor de LG');
    uiZone('bar');
    /* datos tecnicos debajo del aviso: con una foto se ve que respondio el proveedor */
    var me = P;
    consNow(function () {
      pxLog(function (pl) {
        if (P !== me || P.failT == null) { return; }
        var c = capGet(), lines = ['v' + VERSION + ' · proxy: ' + PX.why + ' · video por: ' + (isPx() ? 'proxy' : 'directo') + ' · conexiones cuenta: ' + (P.cons || '?') +
          ' · archivo: ' + ((P.it && P.it.ext) || '?') + (WT.info ? ' [TV: ' + WT.info + ']' : '') + ' · range: ' + (c ? c.range + '(' + c.rangeSt + ')' : '?') + ' · hls: ' + (c ? c.hls : '?') + ' · salto: ' + (LS.get(smKey(), '') || 'auto') + (LS.get(nmKey(), false) ? '/sin-mo' : '') + (serIt(P.it) ? ' · serie' : '')];
        if (PX.port && (PX.ver || 0) < 5) { lines.push('!! La TV sigue usando el servicio viejo v' + (PX.ver || '?') + '. Desenchufa la TV 1 minuto y vuelve a abrir YarcoTV.'); }
        lines = lines.concat(RTLOG.slice(-5));
        if (P.audWarn) { lines.unshift(P.audWarn); }
        if (pl.length) { lines.push('-- proveedor:'); lines = lines.concat(pl.slice(-4)); }
        var e = $('pMsgD'); if (!e) { e = document.createElement('div'); e.id = 'pMsgD'; $('pOver').appendChild(e); }
        e.textContent = lines.join('\n'); e.style.display = 'block';
      });
    });
  }
  function goTo(t, why) {
    if (!P || !V) { return; }
    var v = V, d = durOf(), c = ctv();
    if (d) { t = Math.min(t, d - 10); }
    t = Math.max(0, t);
    P.failT = null; if (!P.preview) { msg(''); }
    var cp = capGet(), noRange = !P.fl && !!(cp && cp.range === false && vSrc().indexOf('.m3u8') < 0);
    /* modo fluido: el video no se puede mover fuera de lo ya recibido; si no esta ahi, FFmpeg arranca en el nuevo minuto */
    var near = P.fl ? inBuf(v, t) : (inBuf(v, t) || Math.abs(t - c) <= SEEK_NEAR || isPx());
    if ((v.readyState || 0) < 2 || (why === 'inicio' && c > SEEK_NEAR)) { near = false; }
    if (!isLive(P.it) && (P.opening || (!near && !noRange))) { openAt(t, why); return; }
    var my = ++P.seekId;
    P.seekBusy = true; P.goalT = t; P.seekAt = nowMs(); P.userPaused = false; P.waitTo = 0;
    rtLog('salto ' + Math.round(t) + ' ' + (why || '') + (inBuf(v, t) ? ' buf' : '') + (noRange && !near ? ' sin-range' : ''));
    if (!P.preview) { spin(true); centerIcon(''); paintBar(); }
    if (noRange && !near) {
      P.waitTo = t;
      if (!P.rangeWarned) { P.rangeWarned = true; toast('Tu proveedor no deja saltar directo: la TV descarga hasta ese minuto. Prueba Ajustes, Modo de películas y series: Por partes (HLS)', 7000); }
    }
    try { v.currentTime = t - fOff(); } catch (x) {}
    if (v.paused) { safePlay(v); }
    seekWatch(my, t, P.waitTo ? 300000 : (isPx() ? (serIt(P.it) ? 16000 : 9000) : 4000), function () {
      if (!P || P.seekId !== my) { return; }
      if (P.waitTo) { P.waitTo = 0; seekDone(my, false); return; }
      rtLog('salto-trabado');
      if (!P.fl && isLegacyTv() && flRescue(t, 'salto trabado')) { return; }
      openAt(t, 'trabado');
    });
  }

  /* elegir el minuto con las flechas (el video sigue mientras eliges) */
  function scrub(dir) {
    if (!P || !V || isLive(P.it)) { return; }
    var now = new Date().getTime(), s = P.scrub, d = durOf();
    if (!s) { s = P.scrub = { t: shownTime(), last: 0, hold: now, dir: dir }; }
    var gap = now - (s.last || 0), step;
    if (gap > 400 || s.dir !== dir) { s.hold = now; s.dir = dir; step = 10; }
    else {
      var held = (now - s.hold) / 1000, sp = held < 1 ? 25 : (held < 2.5 ? 70 : (held < 5 ? 200 : 480));
      step = Math.max(2, sp * Math.min(gap, 250) / 1000);
    }
    s.last = now;
    s.t = Math.max(0, Math.min(d ? d - 10 : s.t + 900, s.t + dir * step));
    uiShow(false);
    paintBar();
    clearTimeout(P.scrubT);
    P.scrubT = setTimeout(scrubCommit, 650);
  }
  function scrubCommit() {
    if (!P || !P.scrub) { return; }
    var t = P.scrub.t; P.scrub = null; clearTimeout(P.scrubT);
    if (Math.abs(t - ctv()) < 1.5) { paintBar(); return; }
    goTo(t, 'usuario');
  }
  function scrubCancel() { if (P && P.scrub) { P.scrub = null; clearTimeout(P.scrubT); paintBar(); } }

  /* ---------- interfaz ---------- */
  function msg(t) {
    if (t === 'Cargando...') { spin(true); t = ''; }
    var m = $('pMsg'); m.textContent = t; m.style.display = t ? 'block' : 'none';
    if (!t) { var dd = $('pMsgD'); if (dd) { dd.style.display = 'none'; } }
  }
  /* carga con porcentaje (0-100 %), calculado con lo que la TV ya descargo desde el punto que pediste */
  var spinT = null, spinPct = 0;
  function bufAhead(t) {
    t = t - fOff();
    try { var b = V.buffered; for (var i = 0; i < b.length; i++) { if (t >= b.start(i) - 1 && t <= b.end(i)) { return b.end(i) - t; } } } catch (e) {}
    return 0;
  }
  function spinTick() {
    if (!V || !P) { return; }
    var t = (P.seekBusy && P.goalT != null) ? P.goalT : ctv();
    var rs = [0, 20, 45, 80, 95][V.readyState] || 0, pb = Math.min(100, bufAhead(t) / 8 * 100);
    if (P.waitTo) {
      var be = 0; try { var bb = V.buffered; for (var q = 0; q < bb.length; q++) { be = Math.max(be, bb.end(q)); } } catch (eb) {}
      spinPct = Math.min(99, Math.max(0, be / P.waitTo * 100));
      var pe0 = $('pPct'); if (pe0) { pe0.textContent = Math.floor(spinPct) + '%'; }
      return;
    }
    var p = Math.max(spinPct, Math.min(99, Math.max(pb, rs)));
    if (p === spinPct && spinPct < 60) { p = spinPct + 0.3; }
    spinPct = p;
    var e = $('pPct'); if (e) { e.textContent = Math.floor(p) + '%'; }
  }
  function spin(on) {
    var e = $('pSpin'), pe = $('pPct'); if (!e) { return; }
    if (on) {
      if (e.style.display !== 'block') { spinPct = 0; if (pe) { pe.textContent = '0%'; } }
      e.style.display = 'block'; if (pe && P && !P.preview) { pe.style.display = 'block'; }
      if (!spinT) { spinT = setInterval(spinTick, 200); }
    } else {
      if (spinT) { clearInterval(spinT); spinT = null; }
      if (e.style.display === 'block' && pe && pe.style.display === 'block') {
        pe.textContent = '100%';
        setTimeout(function () { if (!spinT) { pe.style.display = 'none'; } }, 300);
      } else if (pe) { pe.style.display = 'none'; }
      e.style.display = 'none';
    }
  }
  function centerIcon(kind) {
    var e = $('pIco'); if (!e) { return; }
    clearTimeout(e._t);
    if (!kind) { e.style.display = 'none'; return; }
    e.className = kind; e.style.display = 'block';
    if (kind === 'play') { e._t = setTimeout(function () { e.style.display = 'none'; }, 800); }
  }
  function pIcon(k) { centerIcon(k); }
  function tipSet() {}
  function posterShow(it, cover) {
    var e = $('pPoster'); if (!e) { return; }
    e.className = cover ? 'cover' : '';
    if (cover) { e.style.backgroundImage = 'none'; e.style.display = 'block'; return; }
    var u = it && (it.backdrop || it.icon || (it.ser && (it.ser.backdrop || it.ser.icon)));
    if (u && showPosters) { e.style.backgroundImage = 'url("' + imgSz(u, 'w1280').replace(/"/g, '%22') + '")'; e.style.display = 'block'; }
    else { e.style.display = 'none'; }
  }
  function posterHide() { var e = $('pPoster'); if (e) { e.style.display = 'none'; e.className = ''; } }

  /* iconos dibujados como vectores (se ven nitidos en la TV) */
  var ICO = {
    back: 'M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z',
    rst: 'M12 5V1L7 6l5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z',
    eps: 'M3 5h18v2.2H3zm0 5.9h18v2.2H3zm0 5.9h18V19H3z',
    prev: 'M6 6h2v12H6zm3.5 6l8.5 6V6z',
    next: 'M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z',
    gear: 'M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z',
    play: 'M8 5v14l11-7z',
    pause: 'M6 19h4V5H6v14zm8-14v14h4V5h-4z',
    ok: 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
    plus: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
    info: 'M11 7h2v2h-2zm0 4h2v6h-2zm1-9C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z',
    lang: 'M12.87 15.07l-2.54-2.51.03-.03A17.52 17.52 0 0014.07 6H17V4h-7V2H8v2H1v2h11.17C11.5 7.92 10.44 9.75 9 11.35 8.07 10.32 7.3 9.19 6.69 8h-2c.73 1.63 1.73 3.17 2.98 4.56l-5.09 5.02L4 19l5-5 3.11 3.11.76-2.04zM18.5 10h-2L12 22h2l1.12-3h4.75L21 22h2l-4.5-12zm-2.62 7l1.62-4.33L19.12 17h-3.24z'
  };
  function svgI(n, cls) { return '<svg class="ico' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24"><path d="' + ICO[n] + '"/></svg>'; }
  function epName(it) {
    var t = String(it.title || ''), sn = it.ser ? String(it.ser.name || '') : '';
    if (sn && t.toLowerCase().indexOf(sn.toLowerCase()) === 0) { t = t.slice(sn.length); }
    t = t.replace(/^[\s\-–:|.]+/, '').replace(/^S\d+\s*E\d+/i, '').replace(/^[\s\-–:|.]+/, '');
    return t;
  }
  function titleOf(it) {
    if (it.t === 'episode' && it.ser) { var en = epName(it); return { a: it.ser.name, b: 'T' + it.season + ':E' + it.epnum + (en ? '  ' + en : '') }; }
    return { a: it.name || '', b: '' };
  }

  /* ---- pistas disponibles (para los botones de idioma de abajo) ---- */
  function trackInfo() {
    var v = V, at = (v && v.audioTracks && v.audioTracks.length) ? v.audioTracks : null;
    var tt = (v && v.textTracks && v.textTracks.length) ? v.textTracks : null;
    var audio = [], cur = 0, i, subsOn = false;
    if (WT.audio.length) { for (i = 0; i < WT.audio.length; i++) { audio.push(WT.audio[i]); } cur = WT.aSel; }
    else if (at) { for (i = 0; i < at.length; i++) { audio.push(langName(at[i].language || at[i].label, i, 'a')); if (at[i].enabled) { cur = i; } } }
    var nSubs = WT.subs.length || (tt ? tt.length : 0), pm = pxMkv();
    if (P && P.fl) { if (P.flInfo) { audio = flAudNames(P.flInfo); cur = P.flA || 0; } nSubs = 0; subsOn = false; }
    else if (pm) { nSubs = pm.subs.length; subsOn = P.sk >= 0; }
    else if (WT.subs.length) { subsOn = WT.sSel >= 0; }
    else if (tt) { for (i = 0; i < tt.length; i++) { if (tt[i].mode === 'showing') { subsOn = true; } } }
    return { audio: audio, cur: cur, nSubs: nSubs, subsOn: subsOn, at: at, tt: tt };
  }
  function chooseAudio(i) {
    if (P && P.fl) {
      if (P.flInfo) { audSave(P.it, flAudNames(P.flInfo)[i]); }
      if (i !== (P.flA || 0)) { P.flA = i; P.flAudApplied = true; openAt((P.seekBusy && P.goalT != null) ? P.goalT : ctv(), 'audio'); }
      return;
    }
    var ti = trackInfo();
    if (WT.audio.length) { selAudio(i); } else if (ti.at) { setAudioTrack(ti.at, i); }
  }
  function chooseSubs(on) {
    var pm = pxMkv();
    if (pm) {
      /* MKV por el proxy: se vuelve a abrir en el mismo minuto con la pista elegida (o sin ninguna) */
      var po2 = langGet(); po2.s = on ? 'si' : ''; langSet(po2);
      if (on && !pm.subs.length) { toast('Este video no trae subtítulos'); return; }
      var want = on ? bestSub(pm.subs) : -1;
      if (want !== P.sk) { P.sk = want; var at = (P.seekBusy && P.goalT != null) ? P.goalT : ctv(); openAt(at, 'subtitulos'); }
      return;
    }
    var ti = trackInfo(), q, best = 0, nm;
    if (!on) { var po = langGet(); po.s = ''; langSet(po); WT.sSel = -1; subsOffNow(); subsEnforceSoon(); }
    if (!ti.nSubs) { if (on) { toast('Este video no trae subtítulos'); } return; }
    for (q = 0; q < ti.nSubs; q++) {
      nm = WT.subs.length ? WT.subs[q] : langName(ti.tt[q].language || ti.tt[q].label, q, 's');
      if (/espa/i.test(nm)) { best = q; break; }
    }
    if (WT.subs.length) { selSub(on ? best : -1); }
    else if (ti.tt) {
      for (q = 0; q < ti.tt.length; q++) { ti.tt[q].mode = (on && q === best) ? 'showing' : 'disabled'; }
      if (on) { subsOnAllowed(); }
      var pp = langGet(); pp.s = on ? 'si' : ''; langSet(pp);
    }
  }

  /* ---- arma la interfaz (como el reproductor de Netflix) ---- */
  function buildUi() {
    if (!P) { return; }
    var it = P.it, live = isLive(it), tt = titleOf(it);
    $('nTitle').textContent = tt.a; $('nSub').textContent = tt.b;
    $('nBarRow').style.display = live ? 'none' : 'block';
    $('nPP').style.display = live ? 'none' : 'block';
    $('nNext').style.display = 'none';
    var top = $('nTopBtns'); top.innerHTML = '';
    function topBtn(cls, label, act) {
      var b = mkdiv('ntb fz ' + cls, svgI(cls.replace('t-', ''))); b._act = act; b._lbl = label;
      b._onFocus = function () { $('nTopLbl').textContent = label; };
      top.appendChild(b);
    }
    topBtn('t-back', 'VOLVER', function () { stopPlayer(); });
    if (!live) { topBtn('t-rst', 'DESDE EL INICIO', function () { setPos(P.it, 0); goTo(0, 'inicio'); uiZone('bar'); }); }
    if (it.t === 'episode' && P.list.length > 1) {
      topBtn('t-eps', 'EPISODIOS', function () { openEpisodes(); });
      if (P.idx > 0) { topBtn('t-prev', 'EPISODIO ANTERIOR', function () { nextInList(-1); }); }
      if (P.idx + 1 < P.list.length) { topBtn('t-next', 'SIGUIENTE EPISODIO', function () { nextInList(1); }); }
    }
    $('nTopLbl').textContent = '';
    $('nPP').innerHTML = svgI('pause', 'i-pause') + svgI('play', 'i-play');
    $('nPP')._act = function () { if (P.scrub) { scrubCommit(); } else { togglePause(); } };
    buildChips();
    paintPP();
  }
  function buildChips() {
    if (!P) { return; }
    var tiS = trackInfo(), sig = [P.it && (P.it.t + ':' + P.it.id), tiS.audio.join(','), tiS.cur, tiS.nSubs, tiS.subsOn].join('|');
    if ($('nChips').childNodes.length && $('nChips')._sig === sig) { return; }
    $('nChips')._sig = sig;
    var row = $('nChips'), keepIdx = -1, i;
    if (P.zone === 'chips' && cur && row.contains(cur)) { for (i = 0; i < row.childNodes.length; i++) { if (row.childNodes[i] === cur) { keepIdx = i; } } }
    row.innerHTML = '';
    var it = P.it, ti = trackInfo();
    function chip(label, sel, act, cls) {
      var c = mkdiv('nch fz' + (sel ? ' sel' : '') + (cls ? ' ' + cls : ''), cls === 'c-gear' ? svgI('gear') : (sel ? svgI('ok', 'okI') : '') + '<span>' + esc(label) + '</span>');
      c._act = act; row.appendChild(c);
    }
    var names = ti.audio.length ? ti.audio : ['Original'], max = Math.min(names.length, 2);
    for (i = 0; i < max; i++) {
      (function (k) { chip(names[k], k === ti.cur && !ti.subsOn, function () { chooseSubs(false); chooseAudio(k); setTimeout(buildChips, 300); }); }(i));
    }
    if (ti.nSubs) {
      var orig = 0;
      for (i = 0; i < names.length; i++) { if (!/espa/i.test(names[i])) { orig = i; break; } }
      var combos = [orig];
      for (i = 0; i < names.length && combos.length < 2; i++) { if (i !== orig && /espa/i.test(names[i])) { combos.push(i); } }
      for (i = 0; i < combos.length; i++) {
        (function (k) {
          chip(names[k] + (k === orig && names.length > 1 ? ' [Original]' : '') + ' con subtítulos', k === ti.cur && ti.subsOn,
            function () { chooseSubs(true); chooseAudio(k); setTimeout(buildChips, 300); });
        }(combos[i]));
      }
    }
    chip('Otro...', false, function () { openConfig(); });
    chip('', false, function () { openPlayerSettings(); }, 'c-gear');
    if (P.zone === 'chips') {
      var tgt = row.childNodes[keepIdx >= 0 ? Math.min(keepIdx, row.childNodes.length - 1) : 0];
      scope = row; cur = null; setCur(tgt);
    }
  }
  function openPlayerSettings() {
    var rows = [];
    if (!isLive(P.it)) {
      rows.push({ label: 'Calidad', act: function () { closePop(); openRes(); } });
      rows.push({ label: 'Desde el inicio', act: function () { closePop(); setPos(P.it, 0); goTo(0, 'inicio'); } });
      rows.push({ label: 'Modo de video', value: LS.get('rt_vodmode', 'auto') === 'hls' ? 'Por partes (HLS)' : (LS.get('rt_vodmode', 'auto') === 'direct' ? 'Archivo directo' : 'Automático'),
        act: function () { var m = LS.get('rt_vodmode', 'auto'); LS.set('rt_vodmode', m === 'auto' ? 'hls' : (m === 'hls' ? 'direct' : 'auto')); closePop(); toast('Se aplica al abrir el siguiente video'); } });
    }
    rows.push({ label: 'Abrir en el reproductor de LG', act: function () { closePop(); openLgPlayer(); } });
    rows.push({ label: 'Datos técnicos (botón VERDE)', act: function () { closePop(); dbg(!dbgT); } });
    openPop('Ajustes', rows, 'p');
  }
  function paintPP() {
    var b = $('nPP');
    if (b && V) { b.className = b.className.replace(/ paused/g, '') + (V.paused ? ' paused' : ''); }
  }

  /* zonas de foco: 'top' (volver / reiniciar), 'bar' (pausa y barra), 'chips' (idiomas y botones) */
  function uiZone(z) {
    if (!P || P.preview) { return; }
    if (cur && cur.classList) { cur.classList.remove('on'); }
    cur = null;
    P.zone = z; P.mode = 'shown';
    $('nUi').style.display = 'block';
    $('nTopLbl').textContent = '';
    $('nPP').className = $('nPP').className.replace(/ on/g, '');
    $('nBarRow').className = '';
    if (z === 'top') { scope = $('nTopBtns'); setCur($('nTopBtns').firstChild); }
    else if (z === 'chips') { scope = $('nChips'); setCur($('nChips').firstChild); }
    else { $('nPP').className += ' on'; $('nBarRow').className = 'on'; }
    paintPP(); paintBar();
    uiAutoHide();
  }
  function uiShow() {
    if (!P || P.preview) { return; }
    if (P.mode !== 'shown') { uiZone(isLive(P.it) ? 'chips' : 'bar'); }
    else { paintPP(); paintBar(); uiAutoHide(); }
  }
  function uiFocusBtns() { uiZone('chips'); }
  function uiHide() {
    if (!P) { return; }
    if (cur && cur.classList) { cur.classList.remove('on'); }
    cur = null;
    P.mode = 'none'; P.zone = '';
    $('nUi').style.display = 'none';
  }
  function uiAutoHide() {
    if (!P) { return; }
    clearTimeout(P.uiT);
    P.uiT = setTimeout(function () {
      if (!P || P.preview || popOpen || P.scrub || P.seekBusy || (V && V.paused)) { uiAutoHide(); return; }
      uiHide();
    }, 5000);
  }

  function togglePause() {
    var v = (P && !P.preview) ? V : null;
    if (!v || isLive(P.it)) { return; }
    if (P.failT != null) { var ft = P.failT; P.failT = null; msg(''); openAt(ft, 'reintentar', 1); return; }
    if (P.opening) { return; }
    if (P.seekBusy) { P.seekId++; P.seekBusy = false; P.goalT = null; spin(false); }
    if (v.paused) { P.userPaused = false; safePlay(v); centerIcon('play'); }
    else { P.userPaused = true; v.pause(); centerIcon('pause'); }
    paintPP(); uiShow();
  }

  function nextInList(d) {
    var n = P.idx + d;
    if (n < 0 || n >= P.list.length) { return; }
    if (popOpen) { closePop(); }
    try { if (!isLive(P.it) && ctv() > 5) { setPos(P.it, ctv()); } } catch (e) {}
    P.idx = n; P.it = P.list[n]; P.triedTs = false; P.fmt = liveFmt; P.forceDirect = false; P.forceHls = false;
    P.startPos = isLive(P.it) ? 0 : getPos(P.it); P.lastGood = 0; P.seekBusy = false; P.scrub = null; P.it._dur = P.it._dur || 0;
    P.seekId++; P.opening = null; P.failT = null; P.pxInfo = null; P.pxRaw = ''; P.sk = null; msg('');
    startVideo();
    uiShow(true);
  }

  function openEpisodes() {
    var rows = [];
    for (var i = 0; i < P.list.length; i++) {
      (function (idx, ep) {
        var en = epName(ep);
        rows.push({ label: 'Episodio ' + (ep.epnum || (idx + 1)) + (en && !/^episodio\s*\d+$/i.test(en) ? '  ·  ' + en : ''), sel: idx === P.idx,
          value: idx === P.idx ? 'Viendo' : (getPos(ep) > 0 ? fmtTime(getPos(ep)) : ''),
          act: function () { closePop(); if (idx !== P.idx) { nextInList(idx - P.idx); } } });
      }(i, P.list[i]));
    }
    openPop('Temporada ' + (P.it.season || ''), rows, 'p');
  }

  function stopPlayer() {
    if (!P) { return; }
    dbg(false); posterHide(); spin(false); centerIcon('');
    clearTimeout(P.scrubT); clearTimeout(P.uiT); clearTimeout(P.stallT);
    P.scrub = null;
    if (popOpen) { closePop(); }
    uiHide(); msg('');
    var ps = P.prevScreen, back = P.fromPrev && P.rectEl && $('app').contains(P.rectEl);
    $('sPlayer').style.display = 'none';
    $('app').style.display = 'block';
    screen = ps || 'main';
    scope = P.prevScope || scope;
    if (cur && cur.classList) { cur.classList.remove('on'); }
    cur = P.prevCur || null;
    if (back) {
      try { if (!isLive(P.it) && ctv() > 5 && !P.seekBusy) { setPos(P.it, ctv()); } } catch (e) {}
      P.preview = true; P.fromPrev = false; P.hidden = false; P.seekBusy = false;
      applyRect();
      if (pvCtx && pvCtx.sync) { pvCtx.sync(P); }
    } else {
      killVideo(); P = null;
      if (pvCtx && pvCtx.restart) { var rs = pvCtx.restart; schedPreview(rs, 500); }
      if (curRoot && curRoot._onShow) { try { curRoot._onShow(); } catch (eo) {} }
    }
    if (cur && cur.classList) { cur.classList.add('on'); }
    bigBgPark(false);
    lazy();
  }

  /* tecla VERDE: datos tecnicos */
  var dbgT = null;
  var dbgPx = [];
  function dbg(on) {
    var e = $('pDbg'); if (!e) { return; }
    clearInterval(dbgT); dbgT = null;
    if (!on) { e.style.display = 'none'; return; }
    e.style.display = 'block';
    function rng(r) { var o = []; try { for (var i = 0; i < r.length && i < 3; i++) { o.push(Math.round(r.start(i)) + '-' + Math.round(r.end(i))); } } catch (x) {} return o.join(' ') || '-'; }
    function up() {
      if (!V || !P) { return; }
      e.textContent = 'v' + VERSION + '   proxy: ' + PX.why + (LS.get('rt_proxy', true) === false ? ' (apagado)' : '') + '   video por: ' + (isPx() ? 'PROXY' : 'directo') +
        '   conexiones cuenta: ' + (P.cons || '?') + '   salto: ' + (LS.get(smKey(), '') || 'auto') + (LS.get(nmKey(), false) ? '/sin-mo' : '') + (serIt(P.it) ? ' (serie)' : '') + '\n' +
        'archivo: ' + (vSrc().indexOf('.m3u8') > 0 ? 'HLS' : ((P.it && P.it.ext) || '?')) + (WT.info ? '  [TV: ' + WT.info + ']' : '') + (pxMkv() ? '  [MKV subs:' + pxMkv().subs.length + ' sk:' + P.sk + ' indice:' + pxMkv().fix + ']' : '') + '   duracion: ' + Math.round(durOf()) + '   actual: ' + Math.round(ctv()) + (P.fl ? '   FLUIDO ' + (P.flF || 'mp4') + ' desde ' + Math.round(P.fOff || 0) + 's' + (P.flInfo ? ' [' + P.flInfo.video + (P.flInfo.aac ? ' audio->AAC' : '') + ']' : '') : '') +
        '   estado: ' + V.readyState + '/' + V.networkState + (V.seeking ? '   buscando' : '') + (V.paused ? '   pausa' : '') +
        '\ncargado: ' + rng(V.buffered) + '   saltable: ' + rng(V.seekable) + '   salto: ' + (P.seekBusy ? Math.round(P.goalT) : 'no') +
        '\n' + RTLOG.slice(-7).join('\n') + (dbgPx.length ? '\n-- proveedor (proxy):\n' + dbgPx.slice(-4).join('\n') : '');
    }
    var n = 0;
    function slow() { pxLog(function (pl) { dbgPx = pl; }); consNow(function () {}); }
    slow();
    up(); dbgT = setInterval(function () { up(); n++; if (n % 6 === 0) { slow(); } }, 500);
  }

  function applySubStyle(size, color) {
    var st = $('subStyle');
    if (!st) { st = document.createElement('style'); st.id = 'subStyle'; document.getElementsByTagName('head')[0].appendChild(st); }
    var css = 'font-size:' + size + 'px;color:' + color + ';background-color:rgba(0,0,0,.55);';
    st.textContent = 'video::cue{' + css + '}video::-webkit-media-text-track-display{' + css + '}';
  }

  function openPopCustom(where, build) {
    var wrap = $(where === 'p' ? 'ppop' : 'pop'), box = $(where === 'p' ? 'ppopBox' : 'popBox');
    box.innerHTML = ''; box.className = 'cfgbox';
    var first = build(box);
    popPrevScope = scope; popPrevCur = cur;
    if (where === 'a') { pvHide(true); }
    wrap.style.display = 'block'; popOpen = true; popWhere = where; scope = box;
    cur = null; setCur(first);
  }

  /* ---- pistas de audio y subtitulos del propio video (servicio de video de webOS) ---- */
  function luna(uri, params, cb) {
    if (typeof PalmServiceBridge === 'undefined') { if (cb) { cb(null); } return null; }
    try {
      var br = new PalmServiceBridge();
      br.onservicecallback = function (m) { var r = null; try { r = JSON.parse(m); } catch (e) {} if (cb) { cb(r); } };
      br.call(uri, JSON.stringify(params || {}));
      return br;
    } catch (e2) { if (cb) { cb(null); } return null; }
  }
  var LANGS = { spa: 'Español', es: 'Español', esp: 'Español', lat: 'Español latino', eng: 'Inglés', en: 'Inglés',
    por: 'Portugués', pt: 'Portugués', fre: 'Francés', fra: 'Francés', fr: 'Francés', ger: 'Alemán', deu: 'Alemán', de: 'Alemán',
    ita: 'Italiano', it: 'Italiano', jpn: 'Japonés', ja: 'Japonés', kor: 'Coreano', ko: 'Coreano', chi: 'Chino', zho: 'Chino', zh: 'Chino',
    rus: 'Ruso', ru: 'Ruso', hin: 'Hindi', ara: 'Árabe', tur: 'Turco' };
  function langName(l, i, kind) {
    var raw = String(l || '').toLowerCase(); if (raw === 'null' || raw === 'undefined' || raw === 'und') { raw = ''; } var k = raw.replace(/[^a-z]/g, '');
    var n = LANGS[raw] || LANGS[k] || LANGS[k.slice(0, 3)] || LANGS[k.slice(0, 2)];
    if (n) { return n; }
    if (k && k !== 'und') { return String(l).toUpperCase(); }
    return (kind === 'a' ? 'Pista ' : 'Subtítulo ') + (i + 1);
  }
  var WT = { mid: null, br: null, poll: null, audio: [], subs: [], aSel: 0, sSel: -1, src: '', why: '', got: false };
  function tracksReset() {
    if (WT.br) { try { WT.br.cancel(); } catch (e) {} }
    clearInterval(WT.poll);
    WT = { mid: null, br: null, poll: null, audio: [], subs: [], aSel: 0, sSel: -1, src: '', why: '', got: false };
  }
  function tracksWatch() {
    tracksReset();
    WT.src = vSrc();
    var tries = 0;
    WT.poll = setInterval(function () {
      tries++;
      var id = V && V.mediaId;
      if (id) {
        clearInterval(WT.poll); WT.mid = id;
        if (!langGet().s) { luna('luna://com.webos.media/setSubtitleEnable', { enable: false, mediaId: id }); }
        WT.br = luna('luna://com.webos.media/subscribe', { mediaId: id, subscribe: true }, onMediaMsg);
      } else if (tries > 150) { clearInterval(WT.poll); WT.why = 'la TV no dio identificador del video'; }
    }, 100);
  }
  function onMediaMsg(r) {
    if (!r) { WT.why = 'el servicio de video no respondio'; return; }
    if (r.returnValue === false) { WT.why = 'servicio de video: ' + (r.errorText || 'error'); return; }
    if (!r.sourceInfo) { return; }
    var si = r.sourceInfo, pi = (si.programInfo && si.programInfo[0]) || si, i;
    var a = pi.audioTrackInfo || pi.audio_track_info || [], t = pi.subtitleTrackInfo || pi.subtitle_track_info || [];
    WT.got = true;
    /* lo que la TV dice del archivo (formato, video, si deja saltar): sale en el panel VERDE y en el aviso de error */
    var vt = pi.videoTrackInfo || pi.video_track_info || [], v0 = vt[0] || {};
    var inf = (si.container || '?') + ' ' + (v0.codec || '?') + (v0.width ? ' ' + v0.width + 'x' + v0.height : '') +
      (v0.bitrate ? ' ' + Math.round(v0.bitrate / 1000) + 'kbps' : '') + ' saltable:' + (si.seekable === undefined ? '?' : (si.seekable ? 'si' : 'NO'));
    if (inf !== WT.info) { WT.info = inf; rtLog('tv-info ' + inf); }
    WT.audio = []; WT.subs = [];
    for (i = 0; i < a.length; i++) { WT.audio.push(langName(a[i].language, i, 'a')); }
    for (i = 0; i < t.length; i++) { WT.subs.push(langName(t[i].language, i, 's')); }
    if (P && !P.preview && $('nChips')) { setTimeout(buildChips, 50); }
    /* subtitulos desactivados: se vuelven a apagar cada vez que la TV informa el video (al cargar o tras saltar) */
    if (!subsWanted()) { subsOffNow(); }
    /* el idioma elegido se aplica al cargar el video; si llega durante un salto, se aplica cuando el salto termina */
    if (P && (P.seekBusy || P.opening)) { return; }
    if (!WT.applied) { WT.applied = true; WT.lastApply = new Date().getTime(); tracksApply(false); return; }
    /* la TV vuelve a informar el video tras un salto y puede haber apagado los subtitulos: se reponen
       (como maximo una vez cada 3 s, para no entrar en bucle si la TV informa de nuevo al ponerlos) */
    if (subsWanted() && new Date().getTime() - (WT.lastApply || 0) > 3000) {
      WT.lastApply = new Date().getTime();
      clearTimeout(WT.reT); WT.reT = setTimeout(function () { if (P && !P.seekBusy && !P.opening) { tracksApply(true); } }, 400);
    }
  }
  /* indice del subtitulo preferido: el mismo idioma que se eligio, si no espanol, si no el primero */
  function subsPrefIdx() {
    var s = langGet().s, i;
    if (!s || !WT.subs.length) { return -1; }
    for (i = 0; i < WT.subs.length; i++) { if (WT.subs[i] === s) { return i; } }
    for (i = 0; i < WT.subs.length; i++) { if (/espa/i.test(WT.subs[i])) { return i; } }
    return 0;
  }
  /* vuelve a dejar el audio y los subtitulos como los eligio el usuario. La TV los puede reiniciar al reabrir
     el video o al saltar, asi que se llama al cargar, al terminar cada salto y despues de cambiar el audio.
     force: reenviar los subtitulos aunque ya figuren puestos (la TV pudo apagarlos por su cuenta). */
  function tracksApply(force) {
    if (!P || P.preview || P.fl) { return; }
    /* MKV por el proxy: los subtitulos los decide el proxy (pista sk); aqui solo se repone el audio */
    var i, tt = V && V.textTracks, mk = !!pxMkv();
    if (WT.got) {
      var pa = audPref(P.it);
      if (pa && P.audFixId !== P.seekId) { for (i = 0; i < WT.audio.length; i++) { if (WT.audio[i] === pa) { if (i !== WT.aSel) { P.audFixId = P.seekId; selAudio(i, true); } break; } } }
      var si = mk ? -1 : subsPrefIdx();
      if (si >= 0) { if (force || si !== WT.sSel) { selSub(si, true); } }
      else if (!subsWanted()) { subsOffNow(); }
    } else if (!mk && tt && tt.length && subsWanted()) {
      var on = false, best = 0;
      for (i = 0; i < tt.length; i++) { if (tt[i].mode === 'showing') { on = true; } }
      if (!on) {
        for (i = 0; i < tt.length; i++) { if (/espa|^es|^spa/i.test(tt[i].language || tt[i].label || '')) { best = i; break; } }
        for (i = 0; i < tt.length; i++) { tt[i].mode = (i === best) ? 'showing' : 'disabled'; }
        subsOnAllowed();
      }
    }
    if (!P.preview && $('nChips')) { setTimeout(buildChips, 200); }
  }
  /* cambia el audio y hace un mini salto para que la TV lo aplique en el momento */
  function setAudioTrack(at, k) {
    try { at[k].enabled = true; } catch (e) {}
    for (var j = 0; j < at.length; j++) { if (j !== k) { try { at[j].enabled = false; } catch (e2) {} } }
    if (WT.mid) { luna('luna://com.webos.media/selectTrack', { type: 'audio', index: k, mediaId: WT.mid }); }
    var p = langGet(); p.a = langName(at[k].language || at[k].label, k, 'a'); langSet(p);
    if (P) { audSave(P.it, p.a); }
    nudge();
    toast('Audio: ' + p.a);
  }
  function nudge() {
    if (!V || !V.currentTime || (P && (isLive(P.it) || P.seekBusy || P.opening || P.fl))) { return; }
    var t = V.currentTime;
    setTimeout(function () { try { V.currentTime = Math.max(0, t - 1); } catch (e) {} safePlay(V); }, 250);
    var meN = P;
    setTimeout(function () { if (P === meN && !P.seekBusy && !P.opening) { tracksApply(true); } }, 1500);
  }
  function selAudio(i, auto) {
    WT.aSel = i;
    if (WT.mid) { luna('luna://com.webos.media/selectTrack', { type: 'audio', index: i, mediaId: WT.mid }); }
    var at2 = V && V.audioTracks; if (at2 && at2.length > i) { try { at2[i].enabled = true; } catch (e) {} for (var j = 0; j < at2.length; j++) { if (j !== i) { try { at2[j].enabled = false; } catch (e2) {} } } }
    if (!auto) { nudge(); toast('Audio: ' + (WT.audio[i] || '')); }
    if (!auto) { var p = langGet(); p.a = WT.audio[i] || ''; langSet(p); if (P) { audSave(P.it, WT.audio[i]); } }
  }
  function subsWanted() { return !!langGet().s; }
  /* apaga los subtitulos por todos los caminos: pistas del navegador, capa de texto y reproductor de la TV */
  function subsOffNow() {
    var tt = V && V.textTracks;
    if (tt) { for (var q = 0; q < tt.length; q++) { try { tt[q].mode = 'disabled'; } catch (e) {} } }
    if (V && !/\bnosub\b/.test(V.className)) { V.className = (V.className + ' nosub').replace(/^\s+/, ''); }
    if (WT.mid && !(P && P.opening)) { luna('luna://com.webos.media/setSubtitleEnable', { enable: false, mediaId: WT.mid }); }
  }
  function subsOnAllowed() { if (V) { V.className = V.className.replace(/\s*\bnosub\b/g, ''); } }
  /* la TV puede activar sola la pista que el archivo trae "por defecto" al terminar de cargar o tras un salto:
     si el usuario los quiere desactivados, se vuelven a apagar en esos momentos */
  function subsApplyPref() {
    if (subsWanted()) { subsOnAllowed(); return; }
    subsOffNow();
  }
  function subsEnforceSoon() {
    if (subsWanted()) { return; }
    subsOffNow();
    setTimeout(function () { if (!subsWanted()) { subsOffNow(); } }, 1200);
    setTimeout(function () { if (!subsWanted()) { subsOffNow(); } }, 4000);
  }
  function selSub(i, auto) {
    WT.sSel = i;
    if (i < 0) { if (V && !/\bnosub\b/.test(V.className)) { V.className = (V.className + ' nosub').replace(/^\s+/, ''); } }
    else { subsOnAllowed(); }
    if (WT.mid) {
      if (i < 0) { luna('luna://com.webos.media/setSubtitleEnable', { enable: false, mediaId: WT.mid }); }
      else {
        luna('luna://com.webos.media/setSubtitleEnable', { enable: true, mediaId: WT.mid });
        luna('luna://com.webos.media/selectTrack', { type: 'text', index: i, mediaId: WT.mid });
      }
    }
    if (!auto) { var p = langGet(); p.s = i < 0 ? '' : (WT.subs[i] || ''); langSet(p); }
  }

  /* reproductor propio de la TV: trae su menu de audio y subtitulos */
  function openLgPlayer() {
    if (!P) { return; }
    var it = P.it, url = urlFor(it, P.fmt, null, true), pos = 0;
    try { pos = Math.floor((P && P.failT) || (P && P.seekBusy && P.goalT) || ctv() || 0); } catch (e) {}
    var payload = { payload: [{ fullPath: url, fileName: it.name || 'YarcoTV', mediaType: 'VIDEO', deviceType: 'DMR',
      lastPlayPosition: pos > 20 ? pos : -1, artist: '', subtitle: '', album: '', thumbnail: it.icon || '',
      dlnaInfo: { flagVal: 4096, cleartextSize: '-1', contentLength: '-1', opVal: 1, protocolInfo: 'http-get:*:video/mp4:DLNA.ORG_OP=01;', duration: 0 } }] };
    var ids = ['com.webos.app.smartshare', 'com.webos.app.photovideo', 'com.webos.app.mediadiscovery'], k = 0;
    if (screen === 'player') { stopPlayer(); } else { stopPreview(); }
    toast('Abriendo el reproductor de LG...', 4000);
    function tryNext() {
      if (k >= ids.length) { toast('Tu TV no permitió abrir su reproductor'); return; }
      var id = ids[k++];
      luna('luna://com.webos.applicationManager/launch', { id: id, params: payload }, function (r) {
        if (!r || r.returnValue === false) { tryNext(); }
      });
    }
    tryNext();
  }

  /* versiones del mismo titulo en el catalogo (Latino / Castellano / Subtitulado / Ingles) */
  function langTag(n) {
    n = ' ' + plain(String(n || '')) + ' ';
    if (/[^a-z](lat|latino|latam)[^a-z]/.test(n)) { return 'Latino'; }
    if (/[^a-z](cast|castellano|espana)[^a-z]/.test(n)) { return 'Castellano'; }
    if (/[^a-z](sub|subt|subtitulad[ao]|vose|vos)[^a-z]/.test(n)) { return 'Subtitulado'; }
    if (/[^a-z](eng|ingles|english)[^a-z]/.test(n)) { return 'Inglés'; }
    if (/[^a-z](dual)[^a-z]/.test(n)) { return 'Dual'; }
    return '';
  }
  function baseNameL(n) {
    return baseName(n).replace(/\b(lat|latino|latam|cast|castellano|espana|sub|subt|subtitulad[ao]|vose|vos|eng|ingles|english|dual|audio)\b/g, ' ')
      .replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
  }
  function openLangVersions(it) {
    var where = (screen === 'player') ? 'p' : 'a';
    if (popOpen) { closePop(); }
    openPop('Otras versiones', [{ label: 'Buscando en el catálogo...', act: function () { closePop(); } }], where);
    ensureIndex(function (idx) {
      if (!popOpen) { return; }
      var bn = baseNameL(it.name), rows = [], i, x, seen = {};
      for (i = 0; i < idx.length && rows.length < 10; i++) {
        x = idx[i];
        if (x.t === it.t && String(x.id) !== String(it.id) && baseNameL(x.name) === bn) {
          var tg = langTag(x.name) || 'Otra versión';
          if (seen[tg + x.name]) { continue; } seen[tg + x.name] = 1;
          (function (x, tg) { rows.push({ label: tg + '  ·  ' + x.name, act: function () { closePop(); pickVariant(x); } }); }(x, tg));
        }
      }
      if (!rows.length) { rows.push({ label: 'No hay otras versiones de idioma', act: function () { closePop(); } }); }
      closePop(); openPop('Otras versiones', rows, where);
    });
  }

  /* menu de Audio / Subtitulo / Tamano / Color (como la referencia) */
  function openConfig() {
    var v = V;
    var where = (screen === 'player') ? 'p' : 'a';
    var target = P ? (P.it.t === 'episode' && P.it.ser ? P.it.ser : P.it) : null;
    var cfg = LS.get('rt_sub', { size: 1, color: 0 });
    var SIZES = [['Pequeño', 30, 1], ['Normal', 40, 2], ['Grande', 54, 3]], COLS = [['Blanco', '#ffffff', 2], ['Amarillo', '#ffe14a', 0]];
    var at = (v && v.audioTracks && v.audioTracks.length) ? v.audioTracks : null;
    var tt = (v && v.textTracks && v.textTracks.length) ? v.textTracks : null;
    applySubStyle(SIZES[cfg.size][1], COLS[cfg.color][1]);
    openPopCustom(where, function (box) {
      var first = null;
      function group(title, opts, selIdx, onPick, note) {
        box.appendChild(mkdiv('cgt', esc(title) + (note ? '<span>' + esc(note) + '</span>' : '')));
        var wrap = mkdiv('cgo', ''), els = [];
        for (var i = 0; i < opts.length; i++) {
          (function (i) {
            var d = mkdiv('copt fz' + (i === selIdx ? ' sel' : ''), '<i class="rd"></i>' + esc(opts[i]));
            d._act = function () {
              for (var k = 0; k < els.length; k++) { els[k].classList.remove('sel'); }
              d.classList.add('sel'); onPick(i);
            };
            els.push(d); wrap.appendChild(d);
            if (!first) { first = d; }
          }(i));
        }
        box.appendChild(wrap);
      }
      var i, aNames = [], aSel = 0, sNames = ['Cerrar subtítulos'], sSel = 0, wait = (P && !WT.mid && typeof PalmServiceBridge !== 'undefined');
      if (P && !isLive(P.it) && P.it.t !== 'url' && flAvail()) {
        group('Modo fluido', ['No', 'Sí'], P.fl ? 1 : 0, function (k) { if (!!k !== !!P.fl) { closePop(); flSwitch(!!k, 'usuario'); } },
          P.fl ? 'FFmpeg en la TV · sin subtítulos' : 'usa FFmpeg si este título se traba o no se ve');
      }
      if (P && P.fl) {
        if (P.flInfo && P.flInfo.audios.length) { group('Audio', flAudNames(P.flInfo), P.flA || 0, function (k) { closePop(); chooseAudio(k); }); }
        else { group('Audio', ['Original'], 0, function () {}, 'leyendo el video...'); }
      } else if (WT.audio.length) {
        group('Audio', WT.audio, WT.aSel, function (k) { selAudio(k); });
      } else if (at) {
        for (i = 0; i < at.length; i++) { aNames.push(langName(at[i].language || at[i].label, i, 'a')); if (at[i].enabled) { aSel = i; } }
        group('Audio', aNames, aSel, function (k) { setAudioTrack(at, k); });
      } else {
        group('Audio', ['Original'], 0, function () {}, !P ? 'inicia el video para ver sus idiomas' : (wait ? 'leyendo pistas del video...' : (WT.why || (WT.got ? 'este video trae un solo idioma' : 'la TV no mostró las pistas'))));
      }
      /* subtitulos: solo activados o desactivados; se elige solo el mejor (espanol primero) */
      var nSubs = WT.subs.length || (tt ? tt.length : 0), pmc = pxMkv();
      var subsOn = WT.subs.length ? WT.sSel >= 0 : (tt ? (function () { for (var q = 0; q < tt.length; q++) { if (tt[q].mode === 'showing') { return true; } } return false; }()) : false);
      if (pmc) { nSubs = pmc.subs.length; subsOn = P.sk >= 0; }
      group('Subtítulos', ['Desactivados', 'Activados'], subsOn ? 1 : 0, function (k) {
        if (pxMkv()) { chooseSubs(!!k); toast(k ? (nSubs ? 'Subtítulos activados' : 'Este video no trae subtítulos') : 'Subtítulos desactivados', 3000); return; }
        if (!k) { var po = langGet(); po.s = ''; langSet(po); WT.sSel = -1; subsOffNow(); subsEnforceSoon(); }
        if (!nSubs) { if (k) { toast('Este video no trae subtítulos'); } else { toast('Subtítulos desactivados. Si siguen saliendo, vienen grabados en la imagen del video', 5000); } return; }
        var best = 0, q, nm;
        for (q = 0; q < nSubs; q++) {
          nm = WT.subs.length ? WT.subs[q] : langName(tt[q].language || tt[q].label, q, 's');
          if (/espa/i.test(nm)) { best = q; break; }
        }
        if (WT.subs.length) { selSub(k ? best : -1); }
        else { for (q = 0; q < tt.length; q++) { tt[q].mode = (k && q === best) ? 'showing' : 'disabled'; } var pp = langGet(); pp.s = k ? 'si' : ''; langSet(pp); }
        if (WT.mid && !WT.subs.length) { luna('luna://com.webos.media/setSubtitleEnable', { enable: !!k, mediaId: WT.mid }); }
        toast(k ? 'Subtítulos activados' : 'Subtítulos desactivados. Si siguen saliendo, vienen grabados en la imagen del video', 5000);
      }, nSubs ? '' : (!P ? 'inicia el video primero' : (wait ? 'leyendo el video...' : 'si ves subtítulos, vienen grabados en la imagen y no se pueden quitar')));
      var zN = [], cN = [];
      for (i = 0; i < SIZES.length; i++) { zN.push(SIZES[i][0]); }
      for (i = 0; i < COLS.length; i++) { cN.push(COLS[i][0]); }
      group('Tamaño', zN, cfg.size, function (k) {
        cfg.size = k; LS.set('rt_sub', cfg); applySubStyle(SIZES[cfg.size][1], COLS[cfg.color][1]);
        if (WT.mid) { luna('luna://com.webos.media/setSubtitleFontSize', { mediaId: WT.mid, fontSize: SIZES[k][2] }); }
      });
      group('Color', cN, cfg.color, function (k) {
        cfg.color = k; LS.set('rt_sub', cfg); applySubStyle(SIZES[cfg.size][1], COLS[cfg.color][1]);
        if (WT.mid) { luna('luna://com.webos.media/setSubtitleColor', { mediaId: WT.mid, color: COLS[k][2] }); }
      });
      if (P && !isLive(P.it) && typeof PalmServiceBridge !== 'undefined') {
        var lg = mkdiv('csal fz', 'Abrir en el reproductor de LG (todos los idiomas y subtítulos)');
        lg.style.width = '900px'; lg._act = function () { closePop(); openLgPlayer(); };
        box.appendChild(lg);
      }
      if (target && target.t !== 'live') {
        var ov = mkdiv('csal fz', 'Otras versiones (Latino / Castellano / Subtitulado)');
        ov.style.width = '760px'; ov._act = function () { openLangVersions(target); };
        box.appendChild(ov);
      }
      var out = mkdiv('csal fz', 'Salida'); out._act = function () { closePop(); };
      box.appendChild(out);
      return first;
    });
  }

  /* ---- calidad: busca otras versiones (4K / FHD / HD) del mismo titulo ---- */
  var QN = { 4: '4K', 3: 'Full HD', 2: 'HD', 1: 'SD' };
  function qTag(n) {
    n = String(n || '').toLowerCase();
    if (/4k|uhd|2160/.test(n)) { return 4; }
    if (/fhd|1080/.test(n)) { return 3; }
    if (/(^|[^a-z])hd([^a-z]|$)|720/.test(n)) { return 2; }
    return 1;
  }
  function baseName(n) {
    n = plain(String(n || ''));
    n = n.replace(/\b(4k|uhd|fhd|hd|sd|fullhd|2160p?|1080p?|720p?|576p?|480p?|hevc|h265|x265|hdr)\b/g, ' ');
    return n.replace(/[^a-z0-9]+/g, ' ').replace(/^\s+|\s+$/g, '');
  }
  function openRes(target) {
    var it = target || (P ? (P.it.t === 'episode' && P.it.ser ? P.it.ser : P.it) : null);
    if (!it) { return; }
    var where = (screen === 'player') ? 'p' : 'a';
    var NAMES = { 4: '4K (2160p)', 3: '1080p', 2: '720p', 1: '480p' };
    var h = (V && V.videoHeight) ? V.videoHeight : (it.vh || 0);
    var curQ = h >= 2000 ? 4 : (h >= 1000 ? 3 : (h >= 700 ? 2 : (h > 0 ? 1 : qTag(it.name))));
    var found = {}, ready = false;
    function show() {
      var rows = [], q, sel = false;
      for (q = 4; q >= 1; q--) {
        (function (q) {
          var isCur = (q === curQ), v = isCur ? 'Actual' : (!ready ? 'buscando...' : (found[q] ? 'Disponible' : 'No disponible'));
          rows.push({ label: NAMES[q], value: v, sel: isCur, act: function () {
            if (isCur) { closePop(); return; }
            if (!ready) { toast('Buscando versiones, espera un momento...'); return; }
            if (!found[q]) { toast('Este servidor no tiene ' + NAMES[q] + ' de este título'); return; }
            closePop(); pickVariant(found[q]);
          } });
        }(q));
      }
      if (popOpen) { closePop(); }
      openPop('Resolución' + (h ? '  ·  ahora ' + h + 'p' : ''), rows, where);
    }
    show();
    ensureIndex(function (idx) {
      var bn = baseName(it.name), i, x, qq;
      for (i = 0; i < idx.length; i++) {
        x = idx[i];
        if (x.t === it.t && String(x.id) !== String(it.id) && baseName(x.name) === bn) {
          qq = qTag(x.name);
          if (!found[qq]) { found[qq] = x; }
        }
      }
      ready = true;
      if (popOpen) { show(); }
    });
  }
  function pickVariant(x) {
    if (x.t === 'series') { if (screen !== 'player') { popScreen(); } openDetail(x); return; }
    if (screen === 'player' && P) { P.it = x; P.list = [x]; P.idx = 0; P.triedTs = false; startVideo(); return; }
    play(x, [x], 0);
  }

  function playerKey(e, k) {
    e.preventDefault();
    if (popOpen) {
      if (k === KEY.UP) { move('u'); } else if (k === KEY.DOWN) { move('d'); }
      else if (k === KEY.LEFT) { move('l'); } else if (k === KEY.RIGHT) { move('r'); }
      else if (k === KEY.ENTER) { activate(cur); }
      else if (k === KEY.BACK || k === KEY.ESC || k === KEY.BS) { closePop(); }
      return;
    }
    if (!P) { return; }
    var live = isLive(P.it), isBack = (k === KEY.BACK || k === KEY.ESC || k === KEY.BS);
    if (k === KEY.RED) { openConfig(); return; }
    if (k === KEY.GREEN) { dbg(!dbgT); return; }
    if (k === KEY.YELLOW) { toggleFav(P.it); return; }
    if (k === KEY.STOP) { stopPlayer(); return; }
    if (k === KEY.PLAY) { if (V.paused) { togglePause(); } return; }
    if (k === KEY.PAUSE) { if (!V.paused) { togglePause(); } return; }
    if (k === KEY.RW) { scrub(-1); return; }
    if (k === KEY.FF) { scrub(1); return; }
    if (k === KEY.CHUP && live) { nextInList(-1); return; }
    if (k === KEY.CHDN && live) { nextInList(1); return; }
    if (k === KEY.BLUE && P.it.t === 'live') {
      liveFmt = (P.fmt === 'm3u8') ? 'ts' : 'm3u8'; LS.set('tl_fmt', liveFmt);
      P.fmt = liveFmt; P.triedTs = true; startVideo(); return;
    }
    var z = P.mode === 'shown' ? P.zone : '';
    /* en vivo: arriba y abajo siempre cambian de canal (salvo en los botones de arriba) */
    if (live && (k === KEY.UP || k === KEY.DOWN) && z !== 'top') { nextInList(k === KEY.UP ? -1 : 1); return; }

    /* interfaz oculta */
    if (!z) {
      if (isBack) { stopPlayer(); return; }
      if (live) {
        if (k === KEY.UP) { nextInList(-1); return; }
        if (k === KEY.DOWN) { nextInList(1); return; }
        if (k === KEY.ENTER) { uiZone('chips'); return; }
        return;
      }
      /* con los controles ocultos, la primera flecha SOLO muestra la linea de tiempo (para ver cuanto falta);
         adelantar, ir a los botones de arriba o a los idiomas se hace con la siguiente pulsacion */
      if (k === KEY.LEFT || k === KEY.RIGHT || k === KEY.UP || k === KEY.DOWN) { uiZone('bar'); return; }
      if (k === KEY.ENTER) {
        var nc = $('nNext'); if (nc && nc.style.display === 'block') { nextInList(1); return; }
        togglePause(); return;
      }
      return;
    }
    uiAutoHide();
    if (z === 'top') {
      if (isBack) { uiHide(); return; }
      if (k === KEY.ENTER) { activate(cur); return; }
      if (k === KEY.LEFT) { move('l'); return; }
      if (k === KEY.RIGHT) { move('r'); return; }
      if (k === KEY.DOWN) { uiZone(live ? 'chips' : 'bar'); return; }
      return;
    }
    if (z === 'chips') {
      if (isBack) { uiHide(); return; }
      if (k === KEY.ENTER) { activate(cur); return; }
      if (k === KEY.LEFT) { move('l'); return; }
      if (k === KEY.RIGHT) { move('r'); return; }
      if (k === KEY.UP) { uiZone(live ? 'top' : 'bar'); return; }
      return;
    }
    /* zona barra */
    if (isBack) { if (P.scrub) { scrubCancel(); } else { uiHide(); } return; }
    if (k === KEY.LEFT) { scrub(-1); return; }
    if (k === KEY.RIGHT) { scrub(1); return; }
    if (k === KEY.ENTER) { if (P.scrub) { scrubCommit(); } else { togglePause(); } return; }
    if (k === KEY.UP) { uiZone('top'); return; }
    if (k === KEY.DOWN) { uiZone('chips'); return; }
  }

  function bindPlayerPointer() {
    var pl = $('sPlayer');
    pl.addEventListener('mousemove', function (e) {
      if (e.clientX !== lastMX || e.clientY !== lastMY) { lastMX = e.clientX; lastMY = e.clientY; lastMoveT = new Date().getTime(); if (P && !P.preview && !popOpen) { uiShow(); } }
    }, false);
    pl.addEventListener('mouseover', function (e) {
      if (new Date().getTime() - lastMoveT > 250 || new Date().getTime() - lastKeyT < 400) { return; }
      var el = findFz(e.target);
      if (!el || el === cur) { return; }
      if (popOpen) { if (scope && scope.contains(el)) { setCur(el, true); } return; }
      if ($('nTopBtns').contains(el) && P && P.zone !== 'top') { uiZone('top'); }
      if ($('nChips').contains(el) && P && P.zone !== 'chips') { uiZone('chips'); }
      if (scope && scope.contains(el)) { setCur(el, true); }
    }, false);
    pl.addEventListener('click', function (e) {
      var t = e.target, el = findFz(t);
      if (popOpen) {
        if (el && scope && scope.contains(el)) { if (el !== cur) { setCur(el, true); } activate(el); return; }
        if (t.id === 'ppop') { closePop(); }
        return;
      }
      if (!P) { return; }
      if (el && ($('nTopBtns').contains(el) || $('nChips').contains(el) || el.id === 'nPP')) { activate(el); return; }
      if (t.id === 'nTrack' || t.id === 'nFill' || t.id === 'nBuf' || t.id === 'nKnob') {
        var d = durOf(); if (!d) { return; }
        var r = $('nTrack').getBoundingClientRect(), f = (e.clientX - r.left) / (r.width || 1);
        goTo(Math.max(0, Math.min(1, f)) * d, 'clic'); return;
      }
      if ($('nNext').style.display === 'block' && $('nNext').contains(t)) { nextInList(1); return; }
      if (isLive(P.it)) { uiShow(); } else { togglePause(); }
    }, false);
  }

  /* ================= INICIO ================= */
  function init() {
    try { pxStart(); } catch (epx) {}
    fit();
    window.addEventListener('resize', fit, false);
    document.addEventListener('keydown', onKey, false);
    bindPointer();
    bindPlayerPointer();
    loadProfiles();
    $('app').style.display = 'block';
    setInterval(tickClock, 20000);
    if (!accts.length) { openLogin(); } else { openProfiles(); }
    setTimeout(startupUpdateCheck, 2500);
    /* la TV deja la app abierta en segundo plano: al volver a ella (o cada 3 horas) se busca de nuevo */
    function againLater() { if (new Date().getTime() - updLast > 10 * 60000) { startupUpdateCheck(); } }
    document.addEventListener('webOSRelaunch', againLater, false);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) { againLater(); } }, false);
    setInterval(function () { if (new Date().getTime() - updLast > 3 * 3600000) { startupUpdateCheck(); } }, 600000);
    var nv = LS.get('rt_upd_new', null);
    if (nv) { LS.set('rt_upd_new', null); setTimeout(function () { toast('YarcoTV se actualizo a la version ' + nv, 5000); }, 800); }
  }

  /* animacion de inicio (con su audio); cualquier tecla o clic la salta */
  var introOn = false;
  function playIntro(done) {
    var box = $('sIntro'), v = $('introV'), fin = false, to = null, started = false, t0 = new Date().getTime();
    if (!box || !v) { done(); return; }
    function end() {
      if (fin) { return; } fin = true; introOn = false;
      clearTimeout(to);
      document.removeEventListener('keydown', skip, true); box.removeEventListener('click', clk, false);
      try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) {}
      box.style.display = 'none';
      done();
    }
    /* durante el primer segundo y medio se ignoran teclas/clics: el OK con el que se abrio la app no debe saltarla */
    function early() { return new Date().getTime() - t0 < 1500; }
    function skip(e) { if (e && e.preventDefault) { e.preventDefault(); e.stopPropagation(); } if (!early()) { end(); } }
    function clk() { if (!early()) { end(); } }
    introOn = true;
    box.style.display = 'block';
    document.addEventListener('keydown', skip, true);
    box.addEventListener('click', clk, false);
    v.addEventListener('playing', function () {
      if (started) { return; } started = true;
      clearTimeout(to); to = setTimeout(end, 9000);
    }, false);
    v.addEventListener('ended', end, false);
    v.addEventListener('error', end, false);
    to = setTimeout(end, 8000);
    try { v.src = 'intro.mp4'; v.load(); safePlay(v); } catch (x) { end(); }
  }

  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', init, false); }
  else { init(); }
}());
