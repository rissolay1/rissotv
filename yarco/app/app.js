/* YarcoTV 2.0 - app de TV para LG webOS (ES5, sin librerias). */
(function () {
  'use strict';
  var VERSION = window.RT_VERSION || '2.0.1';
  var UPD_BASE = 'https://raw.githubusercontent.com/rissolay1/rissotv/main/yarco/app/';
  var SVC = 'luna://com.yarcotv.app.service/';

  /* ---------- utilidades ---------- */
  function $(id) { return document.getElementById(id); }
  function now() { return new Date().getTime(); }
  function trim(s) { return String(s == null ? '' : s).replace(/^\s+|\s+$/g, ''); }
  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ESC[c]; }); }
  function mk(tag, cls, html) { var d = document.createElement(tag); if (cls) { d.className = cls; } if (html != null) { d.innerHTML = html; } return d; }
  function rm(el) { if (el && el.parentNode) { el.parentNode.removeChild(el); } }
  function tog(el, c, on) { if (on) { el.classList.add(c); } else { el.classList.remove(c); } }
  function hasC(el, c) { return !!(el && el.classList && el.classList.contains(c)); }
  function fmtT(s) {
    s = Math.max(0, Math.floor(s || 0));
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (x < 10 ? '0' : '') + x;
  }
  function fmtDur(s) { s = Math.round((s || 0) / 60); if (!s) { return ''; } return s >= 60 ? Math.floor(s / 60) + ' h ' + (s % 60 ? (s % 60) + ' min' : '') : s + ' min'; }
  function b64(s) { try { return decodeURIComponent(escape(window.atob(s))); } catch (e) { try { return window.atob(s); } catch (e2) { return String(s || ''); } } }
  var LS = {
    get: function (k, d) { try { var v = window.localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) { try { window.localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del: function (k) { try { window.localStorage.removeItem(k); } catch (e) {} }
  };
  function verCmp(a, b) {
    a = String(a || '0').split('.'); b = String(b || '0').split('.');
    for (var i = 0; i < Math.max(a.length, b.length); i++) {
      var x = parseInt(a[i] || '0', 10), y = parseInt(b[i] || '0', 10);
      if (x !== y) { return x > y ? 1 : -1; }
    }
    return 0;
  }
  function rlog(t) { if (window._log) { try { window._log(t); } catch (e) {} } }

  /* ---------- filtro de adultos (siempre activo, sin forma de quitarlo) ---------- */
  var ADULT_CAT = /(xxx|porn|porno|adult|adulto|adultos|erotic|erotico|erotica|sexo|\bsex\b|sexy|hentai|playboy|brazzers|nsfw|onlyfans|xvideos|private|\+\s?18|18\s?\+|for adults|blue movie|hustler|redlight|red light|penthouse|dorcel|adult swim)/;
  var ADULT_ITEM = /(\bxxx|porn|porno|hentai|erotic|playboy|brazzers|nsfw|onlyfans|xvideos|\+\s?18|18\s?\+|penthouse|hustler|dorcel|redlight|red light|\bsex\b|sexo|sexual|desnud|\bnude|naked|lesbian|milf|stripper|swinger|ecchi|adult swim)/;
  var ADULT_OK = /(pistola desnuda|supervivencia al desnudo|naked gun|^xxx\s*[\(:2]|maxxxine)/;
  function plain(s) {
    return String(s == null ? '' : s).toLowerCase()
      .replace(/[áàäâ]/g, 'a').replace(/[éèëê]/g, 'e').replace(/[íìïî]/g, 'i')
      .replace(/[óòöô]/g, 'o').replace(/[úùüû]/g, 'u').replace(/ñ/g, 'n');
  }
  function adultCat(name) { return ADULT_CAT.test(plain(name)); }
  function adultItem(name, flag) {
    if (String(flag) === '1') { return true; }
    var s = plain(name);
    if (ADULT_OK.test(s)) { return false; }
    return ADULT_ITEM.test(s);
  }
  var KIDS_RE = /(infantil|kids|nino|nina|disney|cartoon|animad|dibujo|pixar|nickelodeon|toons|peppa|paw patrol|barbie|lego|familia|family)/;
  var NEW_RE = /(nuev|estren|reciente|novedad|\bnew\b|ultimo|2026|2025)/;

  /* ---------- red ---------- */
  function xhrGet(url, timeout, ok, fail) {
    var x = new XMLHttpRequest(), done = false;
    function end(err, data) { if (done) { return; } done = true; if (err) { if (fail) { fail(err); } } else { ok(data); } }
    try {
      x.open('GET', url, true);
      x.timeout = timeout || 40000;
      x.onload = function () { if (x.status >= 200 && x.status < 300) { end(null, x.responseText); } else { end('Error del servidor (' + x.status + ')'); } };
      x.onerror = function () { end('Sin conexión con el servidor'); };
      x.ontimeout = function () { end('El servidor tardó demasiado'); };
      x.send();
    } catch (e) { end('Dirección no válida'); }
    return { abort: function () { if (!done) { done = true; try { x.abort(); } catch (e) {} } } };
  }
  function jget(url, timeout, ok, fail) {
    return xhrGet(url, timeout, function (t) { var d; try { d = JSON.parse(t); } catch (e) { if (fail) { fail('Respuesta no válida'); } return; } ok(d); }, fail);
  }
  function luna(uri, params, cb) {
    if (typeof PalmServiceBridge === 'undefined') { if (cb) { setTimeout(function () { cb(null); }, 0); } return null; }
    try {
      var br = new PalmServiceBridge();
      br.onservicecallback = function (m) { var r = null; try { r = JSON.parse(m); } catch (e) {} if (cb) { cb(r); } };
      br.call(uri, JSON.stringify(params || {}));
      return br;
    } catch (e2) { if (cb) { cb(null); } return null; }
  }
  function normHost(h) {
    h = trim(h);
    if (!h) { return ''; }
    if (!/^https?:\/\//i.test(h)) { h = 'http://' + h; }
    var m = /^(https?:\/\/[^\/\s?#]+)/i.exec(h);
    return m ? m[1] : '';
  }
  /* enlace completo get.php?username=..&password=.. pegado en el campo servidor */
  function parseFullLink(s) {
    var m = /^(https?:\/\/[^\/\s?#]+)[^?]*\?(.*)$/i.exec(trim(s));
    if (!m) { return null; }
    var u = /(?:^|&)username=([^&]+)/.exec(m[2]), p = /(?:^|&)password=([^&]+)/.exec(m[2]);
    if (!u || !p) { return null; }
    try { return { host: m[1], user: decodeURIComponent(u[1]), pass: decodeURIComponent(p[1]) }; } catch (e) { return null; }
  }
  function imgSz(u, sz) { return u ? String(u).replace(/(image\.tmdb\.org\/t\/p\/)[^\/]+\//, '$1' + sz + '/') : ''; }
  function fixImg(u) { u = trim(u); if (!u || u === 'null' || !/^https?:\/\//i.test(u)) { return ''; } return u; }
  function yearOf(name, rel) {
    var m = /\((19|20)\d\d\)/.exec(name || '');
    if (m) { return parseInt(m[0].slice(1, 5), 10); }
    m = /(19|20)\d\d/.exec(String(rel || ''));
    return m ? parseInt(m[0], 10) : 0;
  }
  function cleanName(n) { return trim(String(n || '').replace(/\s*\((19|20)\d\d\)\s*$/, '').replace(/^\s*[A-Z]{2,3}\s*[|:\-]\s+/, '')); }

  /* ---------- idiomas ---------- */
  var LANGS = { spa: 'Español', es: 'Español', esp: 'Español', lat: 'Español latino', eng: 'Inglés', en: 'Inglés',
    por: 'Portugués', pt: 'Portugués', fre: 'Francés', fra: 'Francés', fr: 'Francés', ger: 'Alemán', deu: 'Alemán', de: 'Alemán',
    ita: 'Italiano', it: 'Italiano', jpn: 'Japonés', ja: 'Japonés', kor: 'Coreano', ko: 'Coreano', chi: 'Chino', zho: 'Chino', zh: 'Chino',
    rus: 'Ruso', ru: 'Ruso', hin: 'Hindi', ara: 'Árabe', tur: 'Turco', pol: 'Polaco', dut: 'Neerlandés', nld: 'Neerlandés', cat: 'Catalán',
    swe: 'Sueco', nor: 'Noruego', dan: 'Danés', fin: 'Finés', gre: 'Griego', ell: 'Griego', heb: 'Hebreo', tha: 'Tailandés', vie: 'Vietnamita',
    ind: 'Indonesio', may: 'Malayo', ukr: 'Ucraniano', rum: 'Rumano', ron: 'Rumano', hun: 'Húngaro', cze: 'Checo', ces: 'Checo' };
  var CODECS = { ac3: 'Dolby Digital', eac3: 'Dolby Digital+', dts: 'DTS', truehd: 'Dolby TrueHD', aac: 'AAC', mp3: 'MP3', opus: 'Opus', flac: 'FLAC', vorbis: 'Vorbis' };
  function langName(l) {
    var k = String(l || '').toLowerCase().replace(/[^a-z]/g, '');
    if (!k || k === 'und' || k === 'null') { return ''; }
    return LANGS[k] || LANGS[k.slice(0, 3)] || String(l).toUpperCase();
  }
  function trackLabel(t, i, kind) {
    var n = langName(t.lang), ti = trim(t.title || '');
    if (ti && n && plain(ti).indexOf(plain(n)) < 0) { n = n + ' · ' + ti; } else if (ti && !n) { n = ti; }
    if (!n) { n = (kind === 'a' ? 'Audio ' : 'Subtítulos ') + (i + 1); }
    if (kind === 'a' && t.codec) { n += '  (' + (CODECS[t.codec] || t.codec.toUpperCase()) + ')'; }
    if (kind === 's' && t.forced) { n += ' (forzados)'; }
    return n;
  }

  /* =================== DATOS: cuentas, perfiles, listas =================== */
  var accts = LS.get('tl_accts', []);          /* cuentas Xtream guardadas (se conservan de YarcoTV 1.x) */
  var m3uLists = LS.get('rt_m3u', []);          /* listas M3U guardadas */
  var SET = LS.get('y2_set', null) || { al: 'spa,es', sl: '', ssz: 'm', mode: 'auto', live: LS.get('tl_fmt', 'm3u8'), next: true };
  function saveSet() { LS.set('y2_set', SET); }
  var src = null;      /* fuente activa: { kind:'x', host,user,pass } o { kind:'m', name,url } */
  var userInfo = null;
  var profiles = [], prof = null, favs = [], cw = [];
  var COLORS = ['#ff3d57', '#f5a623', '#27ae60', '#8e44ad', '#e67ea8', '#16a085', '#7f8c8d'];

  function loadProfiles() {
    profiles = LS.get('rt_profiles', null);
    if (!profiles || !profiles.length) {
      profiles = [{ id: 'p1', name: 'Perfil 1', color: COLORS[0], kids: false }];
      LS.set('rt_profiles', profiles);
    }
  }
  function saveProfiles() { LS.set('rt_profiles', profiles); }
  function useProfile(p) {
    prof = p; LS.set('rt_lastp', p.id);
    favs = filterAdult(LS.get('rt_fav_' + p.id, []));
    cw = filterAdult(LS.get('y2_cw_' + p.id, []));
  }
  function filterAdult(arr) {
    var o = [];
    for (var i = 0; i < (arr || []).length; i++) { var x = arr[i], it = x.it || x; if (it && it.name && !adultItem(it.name)) { o.push(x); } }
    return o;
  }
  function isKids() { return !!(prof && prof.kids); }
  function itKey(it) { return it.t + ':' + (it.id != null ? it.id : it.url); }
  function slim(it) {
    var o = { t: it.t, id: it.id, name: it.name, icon: it.icon, ext: it.ext, url: it.url, cat: it.cat, rating: it.rating, yr: it.yr, backdrop: it.backdrop };
    if (it.m3u) { o.m3u = it.m3u; }
    return o;
  }
  function isFav(it) { var k = itKey(it); for (var i = 0; i < favs.length; i++) { if (itKey(favs[i]) === k) { return i; } } return -1; }
  function toggleFav(it) {
    var i = isFav(it);
    if (i >= 0) { favs.splice(i, 1); toast('Quitado de Mi lista'); } else { favs.unshift(slim(it)); toast('Agregado a Mi lista'); }
    LS.set('rt_fav_' + prof.id, favs);
    homeDirty = true;
    return i < 0;
  }
  /* posiciones guardadas (misma clave que YarcoTV 1.x) */
  function posKey(it) { return it.t + ':' + (it.t === 'url' ? it.url : it.id); }
  function getPos(it) { var o = LS.get('rt_pos', {}); return o[posKey(it)] || 0; }
  function setPos(it, sec) {
    var o = LS.get('rt_pos', {}), k = posKey(it), n = 0, x;
    if (sec < 20) { delete o[k]; } else { o[k] = Math.floor(sec); }
    for (x in o) { if (o.hasOwnProperty(x)) { n++; } }
    if (n > 300) { o = {}; o[k] = Math.floor(sec); }
    LS.set('rt_pos', o);
  }
  /* Seguir viendo: una entrada por pelicula o por serie */
  function cwUpdate(it, ser, pos, dur) {
    var key = ser ? 'series:' + ser.id : itKey(it), i, done = dur > 0 && pos > dur * 0.93;
    for (i = 0; i < cw.length; i++) { if (cw[i].k === key) { cw.splice(i, 1); break; } }
    if (!(done && !ser) && (pos > 20 || ser)) {
      cw.unshift({ k: key, it: slim(ser || it), ep: ser ? { t: 'episode', id: it.id, name: it.name, ext: it.ext, url: it.url, s: it.s, e: it.e, icon: it.icon } : null,
        pos: Math.floor(pos), dur: Math.floor(dur || 0), at: now(), done: done });
    }
    if (cw.length > 24) { cw.length = 24; }
    LS.set('y2_cw_' + prof.id, cw);
    homeDirty = true;
  }
  function cwRemove(k) {
    for (var i = 0; i < cw.length; i++) { if (cw[i].k === k) { cw.splice(i, 1); break; } }
    LS.set('y2_cw_' + prof.id, cw); homeDirty = true;
  }
  /* idioma elegido por titulo o por serie */
  function trkGet(key) { var o = LS.get('y2_trk', {}); return o[key] || null; }
  function trkSet(key, v) {
    var o = LS.get('y2_trk', {}), n = 0, x;
    o[key] = v;
    for (x in o) { if (o.hasOwnProperty(x)) { n++; } }
    if (n > 200) { o = {}; o[key] = v; }
    LS.set('y2_trk', o);
  }

  /* =================== FUENTE XTREAM =================== */
  var cache = {}, apiQ = [], apiBusy = 0;
  function apiUrl(params) {
    return src.host + '/player_api.php?username=' + encodeURIComponent(src.user) + '&password=' + encodeURIComponent(src.pass) + (params ? '&' + params : '');
  }
  function api(params, ok, fail, timeout) {
    apiQ.push({ p: params, ok: ok, fail: fail, to: timeout || 60000 }); apiPump();
  }
  function apiPump() {
    while (apiBusy < 2 && apiQ.length) {
      var j = apiQ.shift(); apiBusy++;
      (function (jj, s0) {
        jget(apiUrl(jj.p), jj.to, function (d) { apiBusy--; if (src === s0) { jj.ok(d); } apiPump(); },
          function (e) { apiBusy--; if (src === s0 && jj.fail) { jj.fail(e); } apiPump(); });
      }(j, src));
    }
  }
  var CATS = { live: 'get_live_categories', movie: 'get_vod_categories', series: 'get_series_categories' };
  var ITEMS = { live: 'get_live_streams', movie: 'get_vod_streams', series: 'get_series' };

  function mapItems(kind, d, max) {
    var out = [];
    if (!d || !d.length) { return out; }
    for (var i = 0; i < d.length && out.length < (max || 4000); i++) {
      var s = d[i];
      if (!s || adultItem(s.name, s.is_adult)) { continue; }
      if (kind === 'live') {
        out.push({ t: 'live', id: s.stream_id, name: trim(s.name), icon: fixImg(s.stream_icon), cat: s.category_id, num: s.num, arc: s.tv_archive });
      } else if (kind === 'movie') {
        out.push({ t: 'movie', id: s.stream_id, name: trim(s.name), ext: s.container_extension || 'mp4', icon: fixImg(s.stream_icon), rating: s.rating, cat: s.category_id,
          ad: parseInt(s.added, 10) || 0, yr: yearOf(s.name, s.year || s.releasedate), _i: i });
      } else {
        var bd = s.backdrop_path; bd = (bd && typeof bd !== 'string' && bd.length) ? fixImg(bd[0]) : fixImg(typeof bd === 'string' ? bd : '');
        out.push({ t: 'series', id: s.series_id, name: trim(s.name), icon: fixImg(s.cover), plot: s.plot, genre: s.genre, rating: s.rating, cat: s.category_id,
          ad: parseInt(s.last_modified, 10) || 0, yr: yearOf(s.name, s.releaseDate || s.release_date), _i: i, backdrop: bd });
      }
    }
    return out;
  }
  function byNewest(a, b) { return (b.ad - a.ad) || (b.yr - a.yr) || (a._i - b._i); }

  function getCats(kind, cb) {
    if (src.kind === 'm') { m3uCats(kind, cb); return; }
    var k = 'c:' + kind;
    if (cache[k]) { cb(cache[k]); return; }
    api('action=' + CATS[kind], function (d) {
      var out = [];
      for (var i = 0; d && i < d.length; i++) {
        if (!adultCat(d[i].category_name)) { out.push({ id: String(d[i].category_id), name: trim(d[i].category_name), kind: kind }); }
      }
      if (isKids()) { var kk = []; for (i = 0; i < out.length; i++) { if (KIDS_RE.test(plain(out[i].name))) { kk.push(out[i]); } } out = kk; }
      cache[k] = out; cb(out);
    }, function (e) { cb([], e); });
  }
  function getItems(kind, catId, cb) {
    if (src.kind === 'm') { m3uItems(kind, catId, cb); return; }
    var k = 'i:' + kind + ':' + catId;
    if (cache[k]) { cb(cache[k]); return; }
    api('action=' + ITEMS[kind] + '&category_id=' + encodeURIComponent(catId), function (r) {
      var list = mapItems(kind, r); if (kind !== 'live') { list.sort(byNewest); }
      cache[k] = list; cb(list);
    }, function (e) { cb([], e); });
  }
  /* catalogo completo (solo para Buscar). Se guarda compacto para no llenar la memoria de la TV */
  var allCat = {};
  function getAll(kind, cb) {
    if (allCat[kind]) { cb(allCat[kind]); return; }
    if (src.kind === 'm') { m3uAll(kind, function (l) { allCat[kind] = l; cb(l); }); return; }
    getCats(kind, function (cats) {
      var okc = {}; for (var i = 0; i < cats.length; i++) { okc[cats[i].id] = 1; }
      api('action=' + ITEMS[kind], function (r) {
        var l = mapItems(kind, r, 60000), o = [];
        r = null;
        for (var j = 0; j < l.length; j++) { if (okc[String(l[j].cat)]) { l[j].q = plain(l[j].name); o.push(l[j]); } }
        allCat[kind] = o; cb(o);
      }, function () { cb([]); }, 180000);
    });
  }
  function streamUrl(it) {
    if (it.url) { return it.url; }
    var b = src.host + '/', u = encodeURIComponent(src.user) + '/' + encodeURIComponent(src.pass) + '/';
    if (it.t === 'live') { return b + 'live/' + u + it.id + '.' + (SET.live === 'ts' ? 'ts' : 'm3u8'); }
    if (it.t === 'movie') { return b + 'movie/' + u + it.id + '.' + (it.ext || 'mp4'); }
    return b + 'series/' + u + it.id + '.' + (it.ext || 'mp4');
  }
  function vodInfo(it, cb) {
    if (src.kind === 'm' || it.url) { cb(null); return; }
    var k = 'v:' + it.id;
    if (cache[k]) { cb(cache[k]); return; }
    api('action=get_vod_info&vod_id=' + encodeURIComponent(it.id), function (d) {
      var i = (d && d.info) || {};
      var bd = i.backdrop_path; bd = (bd && typeof bd !== 'string' && bd.length) ? bd[0] : bd;
      var o = { plot: i.plot || i.description || '', genre: i.genre || '', cast: i.cast || i.actors || '', dir: i.director || '', yr: yearOf('', i.releasedate || i.release_date),
        dur: parseInt(i.duration_secs, 10) || 0, rating: i.rating || '', backdrop: fixImg(bd), poster: fixImg(i.movie_image || i.cover_big) };
      cache[k] = o; cb(o);
    }, function () { cb(null); }, 25000);
  }
  function seriesInfo(it, cb) {
    if (src.kind === 'm') { cb(it.m3uSer || null); return; }
    var k = 's:' + it.id;
    if (cache[k]) { cb(cache[k]); return; }
    api('action=get_series_info&series_id=' + encodeURIComponent(it.id), function (d) {
      var i = (d && d.info) || {}, eps = (d && d.episodes) || {}, seasons = [], sk, x;
      var bd = i.backdrop_path; bd = (bd && typeof bd !== 'string' && bd.length) ? bd[0] : bd;
      for (sk in eps) {
        if (!eps.hasOwnProperty(sk)) { continue; }
        var arr = eps[sk], list = [];
        for (x = 0; arr && x < arr.length; x++) {
          var e = arr[x], ei = e.info || {};
          if (adultItem(e.title)) { continue; }
          list.push({ t: 'episode', id: e.id, ext: e.container_extension || 'mp4', s: parseInt(e.season || sk, 10) || 0, e: parseInt(e.episode_num, 10) || (x + 1),
            name: trim(e.title || ''), plot: ei.plot || '', dur: parseInt(ei.duration_secs, 10) || 0, icon: fixImg(ei.movie_image) });
        }
        list.sort(function (a, b) { return a.e - b.e; });
        if (list.length) { seasons.push({ n: parseInt(sk, 10) || 0, eps: list }); }
      }
      seasons.sort(function (a, b) { return a.n - b.n; });
      var o = { plot: i.plot || '', genre: i.genre || '', cast: i.cast || '', dir: i.director || '', yr: yearOf('', i.releaseDate || i.release_date),
        rating: i.rating || '', backdrop: fixImg(bd), poster: fixImg(i.cover), seasons: seasons };
      cache[k] = o; cb(o);
    }, function () { cb(null); }, 40000);
  }
  function epgShort(it, cb) {
    if (src.kind === 'm' || !it.id) { cb([]); return; }
    var k = 'e:' + it.id, c = cache[k];
    if (c && now() - c.at < 300000) { cb(c.l); return; }
    api('action=get_short_epg&stream_id=' + encodeURIComponent(it.id) + '&limit=3', function (d) {
      var l = [], a = (d && d.epg_listings) || [], t = now() / 1000;
      for (var i = 0; i < a.length; i++) {
        var st = parseInt(a[i].start_timestamp, 10) || 0, en = parseInt(a[i].stop_timestamp, 10) || 0;
        if (en && en < t) { continue; }
        l.push({ title: b64(a[i].title), desc: b64(a[i].description), st: st, en: en });
      }
      cache[k] = { at: now(), l: l }; cb(l);
    }, function () { cb([]); }, 15000);
  }

  /* =================== FUENTE M3U =================== */
  var M3U = null;   /* { url, live:{cats,items}, movie:{...}, series:{...} } */
  function m3uLoad(l, prog, done) {
    if (M3U && M3U.url === l.url) { done(null); return; }
    prog('Descargando la lista...');
    xhrGet(l.url, 240000, function (txt) {
      if (txt.indexOf('#EXTINF') < 0) { done('Ese enlace no parece una lista M3U'); return; }
      var lines = txt.split(/\r?\n/), i = 0, n = lines.length, cur = null, grp = '';
      txt = null;
      var R = { url: l.url, live: { cats: [], map: {} }, movie: { cats: [], map: {} }, series: { cats: [], map: {}, sers: {} } };
      function add(kind, g, it) {
        var K = R[kind];
        if (!K.map[g]) { K.map[g] = []; K.cats.push({ id: g, name: g, kind: kind }); }
        K.map[g].push(it);
      }
      function step() {
        var end = Math.min(n, i + 3000);
        for (; i < end; i++) {
          var L = lines[i];
          if (L.charAt(0) === '#') {
            if (L.indexOf('#EXTINF') === 0) {
              var c = L.lastIndexOf(','), name = trim(c >= 0 ? L.slice(c + 1) : '');
              var g = /group-title="([^"]*)"/.exec(L), lg = /tvg-logo="([^"]*)"/.exec(L);
              cur = { name: name, grp: g ? trim(g[1]) : '', logo: lg ? fixImg(lg[1]) : '' };
            } else if (L.indexOf('#EXTGRP:') === 0 && cur) { cur.grp = trim(L.slice(8)); }
            continue;
          }
          L = trim(L);
          if (!L || !cur) { continue; }
          grp = cur.grp || 'Sin grupo';
          if (!adultCat(grp) && !adultItem(cur.name)) {
            var vod = /\/(movie|series)\//i.test(L) || /\.(mp4|mkv|avi|mov|m4v|webm)(\?|$)/i.test(L), m;
            if (!vod) { add('live', grp, { t: 'live', id: null, url: L, name: cur.name, icon: cur.logo, cat: grp, m3u: 1 }); }
            else if ((m = /^(.*?)[\s._\-]*S(\d{1,2})\s?E(\d{1,3})/i.exec(cur.name))) {
              var sn = trim(m[1]) || cur.name, sk = plain(sn), S = R.series.sers[sk];
              if (!S) {
                S = R.series.sers[sk] = { t: 'series', id: 'm' + sk, name: sn, icon: cur.logo, cat: grp, m3u: 1, m3uSer: { seasons: [], plot: '' } };
                add('series', grp, S);
              }
              var sno = parseInt(m[2], 10), se = null;
              for (var z = 0; z < S.m3uSer.seasons.length; z++) { if (S.m3uSer.seasons[z].n === sno) { se = S.m3uSer.seasons[z]; } }
              if (!se) { se = { n: sno, eps: [] }; S.m3uSer.seasons.push(se); }
              se.eps.push({ t: 'episode', id: 'u' + L.length + '_' + se.eps.length + '_' + sno, url: L, s: sno, e: parseInt(m[3], 10), name: cur.name, icon: cur.logo, m3u: 1 });
            } else { add('movie', grp, { t: 'movie', id: null, url: L, name: cur.name, icon: cur.logo, cat: grp, m3u: 1, yr: yearOf(cur.name) }); }
          }
          cur = null;
        }
        if (i < n) { prog('Leyendo la lista... ' + Math.floor(i * 100 / n) + '%'); setTimeout(step, 0); return; }
        var sk2;
        for (sk2 in R.series.sers) {
          if (R.series.sers.hasOwnProperty(sk2)) {
            var ss = R.series.sers[sk2].m3uSer.seasons;
            ss.sort(function (a, b) { return a.n - b.n; });
            for (var q = 0; q < ss.length; q++) { ss[q].eps.sort(function (a, b) { return a.e - b.e; }); }
          }
        }
        lines = null; M3U = R;
        if (!R.live.cats.length && !R.movie.cats.length && !R.series.cats.length) { done('La lista no tiene elementos que se puedan mostrar'); return; }
        done(null);
      }
      step();
    }, function (e) { done(e); });
  }
  function m3uCats(kind, cb) {
    var c = (M3U && M3U[kind].cats) || [];
    if (isKids()) { var o = []; for (var i = 0; i < c.length; i++) { if (KIDS_RE.test(plain(c[i].name))) { o.push(c[i]); } } c = o; }
    cb(c);
  }
  function m3uItems(kind, catId, cb) { cb((M3U && M3U[kind].map[catId]) || []); }
  function m3uAll(kind, cb) {
    var o = [], K = M3U && M3U[kind], g, i;
    if (!K) { cb(o); return; }
    m3uCats(kind, function (cats) {
      for (g = 0; g < cats.length; g++) { var l = K.map[cats[g].id]; for (i = 0; i < l.length; i++) { l[i].q = plain(l[i].name); o.push(l[i]); } }
      cb(o);
    });
  }

  /* =================== INTERFAZ: escala, foco, pantallas =================== */
  var ICONS = {
    play: '<path d="M8 5v14l11-7z"/>',
    pause: '<path d="M6 5h4v14H6zM14 5h4v14h-4z"/>',
    back10: '<path d="M12 5V2L7 6l5 4V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z"/><text x="12" y="16.5" font-size="7" text-anchor="middle" font-family="Arial" font-weight="bold">10</text>',
    fwd10: '<path d="M12 5V2l5 4-5 4V7a6 6 0 1 0 6 6h2a8 8 0 1 1-8-8z"/><text x="12" y="16.5" font-size="7" text-anchor="middle" font-family="Arial" font-weight="bold">10</text>',
    lang: '<path d="M4 4h16v12H7l-3 3zM7 9h4v2H7zm6 0h4v2h-4zm-6 3h10v1.6H7z"/>',
    next: '<path d="M6 5l9 7-9 7zM16 5h2.5v14H16z"/>',
    list: '<path d="M4 6h16v2H4zm0 5h16v2H4zm0 5h16v2H4z"/>',
    search: '<path d="M10 3a7 7 0 0 1 5.6 11.2l5.1 5.1-1.4 1.4-5.1-5.1A7 7 0 1 1 10 3zm0 2a5 5 0 1 0 0 10 5 5 0 0 0 0-10z"/>',
    gear: '<path d="M19.4 13a7.5 7.5 0 0 0 0-2l2.1-1.6-2-3.4-2.5 1a7 7 0 0 0-1.7-1L15 3.3h-4L10.6 6a7 7 0 0 0-1.7 1l-2.5-1-2 3.4L6.6 11a7.5 7.5 0 0 0 0 2l-2.1 1.6 2 3.4 2.5-1a7 7 0 0 0 1.7 1l.4 2.7h4l.4-2.7a7 7 0 0 0 1.7-1l2.5 1 2-3.4zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z" transform="translate(-1 0)"/>',
    plus: '<path d="M11 4h2v7h7v2h-7v7h-2v-7H4v-2h7z"/>',
    check: '<path d="M9 16.2l-4.2-4.2-1.4 1.4L9 19 21 7l-1.4-1.4z"/>',
    info: '<path d="M11 10h2v8h-2zm0-4h2v2h-2zM12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16z"/>',
    tv: '<path d="M3 6h18v12H3zm2 2v8h14V8zM8 20h8v1.5H8z"/>',
    restart: '<path d="M12 5V2L7 6l5 4V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z"/>'
  };
  function ico(n) { return '<svg class="ic" viewBox="0 0 24 24">' + (ICONS[n] || '') + '</svg>'; }

  var scale = 1;
  function fit() {
    var s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    if (!(s > 0)) { s = 1; }
    scale = s;
    var a = $('app'), t = 'scale(' + s + ')';
    a.style.webkitTransform = t; a.style.transform = t;
  }

  /* ---- toast ---- */
  var toastT = null;
  function toast(t, ms) {
    var e = $('toast'); e.textContent = t; e.style.display = 'block';
    clearTimeout(toastT); toastT = setTimeout(function () { e.style.display = 'none'; }, ms || 2800);
  }

  /* ---- foco ----
     Cada elemento elegible tiene la clase "f" y vive dentro de un carril "ln":
       ln h = fila horizontal, ln v = lista vertical, ln g = cuadricula.
     Las flechas se mueven dentro del carril; en el borde se salta al carril vecino. */
  var cur = null;
  function unfocus() { if (cur) { cur.classList.remove('fo'); } cur = null; }
  function layerRoot() {
    if (popStack.length) { return popStack[popStack.length - 1].el; }
    if (PL.open) { return $('player'); }
    return stack.length ? stack[stack.length - 1].el : document.body;
  }
  function visible(el) { return el && el.offsetWidth > 0 && el.offsetHeight > 0; }
  function laneOf(el) { var p = el; while (p && p !== document.body) { if (hasC(p, 'ln')) { return p; } p = p.parentNode; } return null; }
  function laneItems(ln) {
    var a = ln.getElementsByClassName('f'), o = [];
    for (var i = 0; i < a.length; i++) { if (!hasC(a[i], 'off') && (a[i].offsetWidth > 0)) { o.push(a[i]); } }
    return o;
  }
  function setFocus(el, how) {
    if (!el) { return; }
    if (cur && cur !== el) { cur.classList.remove('fo'); if (cur._blur) { cur._blur(); } }
    var ln = laneOf(el);
    cur = el; el.classList.add('fo');
    if (ln) { ln._last = el; if (ln._onFocus) { ln._onFocus(el); } }
    if (how !== 'mouse') { scrollInto(el, ln); }
    else { scrollInto(el, ln, true); }
    if (el._focus) { el._focus(); }
    imgSoon();
  }
  function rectOf(el) { return el.getBoundingClientRect(); }
  function move(dir) {
    var root = layerRoot();
    if (!cur || !visible(cur) || !root.contains(cur)) { var f0 = firstIn(root); if (f0) { setFocus(f0); } return; }
    var ln = laneOf(cur);
    if (ln && ln._nav && ln._nav(dir, cur) === true) { return; }
    if (ln) {
      var items = laneItems(ln), i = items.indexOf(cur), t = ln.getAttribute('data-k'), n = null;
      if (t === 'h') { if (dir === 'l') { n = items[i - 1]; } else if (dir === 'r') { n = items[i + 1]; } }
      else if (t === 'v') { if (dir === 'u') { n = items[i - 1]; } else if (dir === 'd') { n = items[i + 1]; } }
      else if (t === 'g') {
        var cols = gridCols(items);
        if (dir === 'l' && i % cols > 0) { n = items[i - 1]; }
        else if (dir === 'r' && i % cols < cols - 1) { n = items[i + 1]; }
        else if (dir === 'u') { n = items[i - cols]; }
        else if (dir === 'd') { n = items[i + cols]; if (!n && Math.floor(i / cols) < Math.floor((items.length - 1) / cols)) { n = items[items.length - 1]; } }
      }
      if (n) { setFocus(n); if (ln._moved) { ln._moved(n); } return; }
      if (ln._edge && ln._edge(dir, cur) === true) { return; }
    }
    var nl = nextLane(root, ln, dir);
    if (nl) { setFocus(entryOf(nl, dir)); }
  }
  function gridCols(items) {
    if (items.length < 2) { return 1; }
    var top = items[0].offsetTop, c = 1;
    while (c < items.length && items[c].offsetTop === top) { c++; }
    return c;
  }
  function firstIn(root) {
    var ls = root.getElementsByClassName('ln');
    for (var i = 0; i < ls.length; i++) { if (visible(ls[i])) { var it = laneItems(ls[i]); if (it.length) { return ls[i]._last && visible(ls[i]._last) ? ls[i]._last : it[0]; } } }
    return null;
  }
  function nextLane(root, from, dir) {
    var r0 = rectOf(cur), cx = (r0.left + r0.right) / 2, cy = (r0.top + r0.bottom) / 2;
    var ls = root.getElementsByClassName('ln'), best = null, bd = 1e9;
    for (var i = 0; i < ls.length; i++) {
      var L = ls[i];
      if (L === from || hasC(L, 'nonav') || !visible(L) || !laneItems(L).length) { continue; }
      var vp = L._vp || L, r = rectOf(vp), d;
      if (dir === 'u') { if (r.bottom > r0.top + 4) { continue; } d = (r0.top - r.bottom) * 3 + hdist(r, cx); }
      else if (dir === 'd') { if (r.top < r0.bottom - 4) { continue; } d = (r.top - r0.bottom) * 3 + hdist(r, cx); }
      else if (dir === 'l') { if (r.right > r0.left + 4) { continue; } d = (r0.left - r.right) * 3 + vdist(r, cy); }
      else { if (r.left < r0.right - 4) { continue; } d = (r.left - r0.right) * 3 + vdist(r, cy); }
      if (d < bd) { bd = d; best = L; }
    }
    return best;
  }
  function hdist(r, x) { return x < r.left ? r.left - x : (x > r.right ? x - r.right : 0); }
  function vdist(r, y) { return y < r.top ? r.top - y : (y > r.bottom ? y - r.bottom : 0); }
  function entryOf(L, dir) {
    var items = laneItems(L), t = L.getAttribute('data-k');
    if (L._last && items.indexOf(L._last) >= 0 && (t === 'h' || t === 'v' || L.getAttribute('data-mem'))) { return L._last; }
    var r0 = rectOf(cur), cx = (r0.left + r0.right) / 2, cy = (r0.top + r0.bottom) / 2, best = items[0], bd = 1e9;
    for (var i = 0; i < items.length && i < 400; i++) {
      var r = rectOf(items[i]);
      if (r.right < -50 || r.left > 1920 * scale + 50) { continue; }
      var d = (dir === 'u' || dir === 'd') ? Math.abs((r.left + r.right) / 2 - cx) + (dir === 'u' ? (r0.top - r.bottom) : (r.top - r0.bottom)) * 0.2 :
        Math.abs((r.top + r.bottom) / 2 - cy);
      if (d < bd) { bd = d; best = items[i]; }
    }
    return best;
  }
  /* desplazamiento: filas con translateX, paginas y listas con translateY */
  function offIn(el, anc) { var x = 0, y = 0; while (el && el !== anc) { x += el.offsetLeft; y += el.offsetTop; el = el.offsetParent; } return { x: x, y: y }; }
  /* desplazamiento con scrollLeft/scrollTop del contenedor: en las TV viejas es mucho mas liviano que mover capas */
  function setTr(el, x, y) { var vp = el.parentNode; if (vp) { vp.scrollLeft = x; vp.scrollTop = y; } }
  function scrollInto(el, ln, soft) {
    var p = el.parentNode;
    while (p && p !== document.body) {
      if (hasC(p, 'sx')) {   /* contenedor horizontal: el foco se queda a la izquierda */
        var vpw = p.parentNode.offsetWidth, o = offIn(el, p), x = p._x || 0, pad = +(p.getAttribute('data-pad') || 80);
        var nx = soft ? (o.x < x ? o.x - pad : (o.x + el.offsetWidth > x + vpw ? o.x + el.offsetWidth - vpw + pad : x)) : o.x - pad;
        nx = Math.max(0, Math.min(nx, Math.max(0, p.offsetWidth - vpw)));
        if (nx !== x) { p._x = nx; setTr(p, nx, 0); }
      } else if (hasC(p, 'sy')) {  /* contenedor vertical */
        var vph = p.parentNode.offsetHeight, oy = offIn(el, p).y, y = p._y || 0, mt = +(p.getAttribute('data-mt') || 120), mb = +(p.getAttribute('data-mb') || 120), ny = y;
        var mode = p.getAttribute('data-mode');
        if (mode === 'row' && !soft) { var rowEl = rowOfEl(el, p); ny = rowEl ? offIn(rowEl, p).y - mt : oy - mt; }
        else if (oy - mt < y) { ny = oy - mt; } else if (oy + el.offsetHeight + mb > y + vph) { ny = oy + el.offsetHeight + mb - vph; }
        var maxY = Math.max(0, p.offsetHeight - vph);
        ny = Math.max(0, Math.min(ny, maxY));
        if (ny !== y) { p._y = ny; setTr(p, 0, ny); if (hasC(p, 'pg') && mainEl) { tog(mainEl, 'scl', ny > 40); } }
      }
      p = p.parentNode;
    }
  }
  function rowOfEl(el, top) { var p = el; while (p && p.parentNode !== top) { if (hasC(p, 'row')) { return p; } p = p.parentNode; } return p && hasC(p, 'row') ? p : null; }
  function resetScroll(el) { var a = el.querySelectorAll('.sx,.sy'); for (var i = 0; i < a.length; i++) { a[i]._x = 0; a[i]._y = 0; setTr(a[i], 0, 0); } }

  /* ---- imagenes diferidas: solo se cargan las que estan en pantalla; las lejanas se sueltan ---- */
  var imgT = null;
  function imgSoon() { clearTimeout(imgT); imgT = setTimeout(imgPump, 260); }
  function imgPump() {
    var root = layerRoot(); if (PL.open && !popStack.length) { return; }
    var W = window.innerWidth, H = window.innerHeight, m = 300 * scale, a = root.querySelectorAll('[data-bg]'), i, r;
    for (i = 0; i < a.length; i++) {
      r = a[i].getBoundingClientRect();
      if (r.width && r.right > -m && r.left < W + m && r.bottom > -m && r.top < H + m) {
        var u = a[i].getAttribute('data-bg');
        a[i].removeAttribute('data-bg'); a[i].setAttribute('data-bgu', u);
        a[i].style.backgroundImage = 'url("' + u.replace(/"/g, '%22') + '")';
      }
    }
    var b = root.querySelectorAll('[data-bgu]'), far = 2600 * scale;
    for (i = 0; i < b.length; i++) {
      r = b[i].getBoundingClientRect();
      if (!r.width || r.right < -far || r.left > W + far || r.bottom < -far || r.top > H + far) {
        b[i].setAttribute('data-bg', b[i].getAttribute('data-bgu')); b[i].removeAttribute('data-bgu'); b[i].style.backgroundImage = '';
      }
    }
  }

  /* ---- pila de pantallas ---- */
  var stack = [];
  function pushScreen(el, opt) {
    opt = opt || {};
    if (stack.length) { var top = stack[stack.length - 1]; top.focus = cur; top.el.style.display = 'none'; }
    el.classList.add('scr');
    $('scr').appendChild(el);
    var s = { el: el, back: opt.back, key: opt.key, name: opt.name || '', close: opt.close };
    stack.push(s);
    unfocus();
    return s;
  }
  function popScreen() {
    var s = stack.pop();
    if (s) { if (s.close) { try { s.close(); } catch (e) {} } rm(s.el); }
    var top = stack[stack.length - 1];
    if (top) {
      top.el.style.display = '';
      if (top.show) { var bk = top.show(); if (bk && !(top.focus && top.el.contains(top.focus))) { top.focus = bk; } }
      if (top.focus && top.el.contains(top.focus)) { setFocus(top.focus, 'mouse'); } else { setFocus(firstIn(top.el)); }
    }
  }
  function clearScreens() { while (stack.length) { var s = stack.pop(); if (s.close) { try { s.close(); } catch (e) {} } rm(s.el); } unfocus(); }
  function topScreen() { return stack[stack.length - 1]; }

  /* ---- ventanas emergentes (menus) ---- */
  var popStack = [];
  function openPop(title, rows, opt) {
    opt = opt || {};
    var el = mk('div', 'pop' + (opt.cls ? ' ' + opt.cls : '')), box = mk('div', 'popbox');
    if (title) { box.appendChild(mk('div', 'poph', esc(title))); }
    if (opt.sub) { box.appendChild(mk('div', 'popsub', esc(opt.sub))); }
    var vp = mk('div', 'popvp'), ln = mk('div', 'ln sy popl'); ln.setAttribute('data-k', 'v'); ln.setAttribute('data-mt', '20'); ln.setAttribute('data-mb', '20');
    var first = null, sel = null;
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (r.head) { ln.appendChild(mk('div', 'pophd', esc(r.head))); continue; }
      var d = mk('div', 'popi f' + (r.dis ? ' dis' : '') + (r.sel ? ' sel' : ''), (r.sel ? ico('check') : '<span class="nock"></span>') + '<span class="pl">' + esc(r.label) + '</span>' + (r.value != null ? '<span class="pv">' + esc(r.value) + '</span>' : ''));
      d._act = r.act || function () {};
      ln.appendChild(d);
      if (!first) { first = d; }
      if (r.sel && !sel) { sel = d; }
    }
    vp.appendChild(ln); box.appendChild(vp); el.appendChild(box);
    $('app').appendChild(el);
    var p = { el: el, prev: cur, onClose: opt.onClose };
    popStack.push(p);
    unfocus(); setFocus(sel || first);
    return p;
  }
  function closePop(noRestore) {
    var p = popStack.pop(); if (!p) { return; }
    rm(p.el);
    if (p.onClose) { try { p.onClose(); } catch (e) {} }
    if (!noRestore && p.prev && document.body.contains(p.prev)) { unfocus(); setFocus(p.prev, 'mouse'); } else if (!noRestore) { unfocus(); var f = firstIn(layerRoot()); if (f) { setFocus(f); } }
  }
  function confirmPop(title, yes, act, sub) {
    openPop(title, [{ label: yes, act: function () { closePop(true); act(); } }, { label: 'Cancelar', act: function () { closePop(); } }], { sub: sub });
  }
  /* campo de texto con el teclado de la TV */
  function askText(title, val, ok, opt) {
    opt = opt || {};
    var el = mk('div', 'pop'), box = mk('div', 'popbox askbox');
    box.innerHTML = '<div class="poph">' + esc(title) + '</div><div class="ln" data-k="v"><input class="inp f" type="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false">' +
      '<div class="btns ln" data-k="h"><div class="btn f bok">Guardar</div><div class="btn f bno">Cancelar</div></div></div>';
    el.appendChild(box); $('app').appendChild(el);
    var inp = box.querySelector('input'); inp.value = val || '';
    var p = { el: el, prev: cur };
    popStack.push(p);
    inp._act = function () { inp.focus(); };
    box.querySelector('.bok')._act = function () { var v = trim(inp.value); inp.blur(); closePop(); ok(v); };
    box.querySelector('.bno')._act = function () { inp.blur(); closePop(); };
    unfocus(); setFocus(inp);
    setTimeout(function () { try { inp.focus(); } catch (e) {} }, 150);
  }

  /* ---- tarjetas ---- */
  function poster(it) { return imgSz(it.icon, 'w185'); }
  function cardPoster(it, opt) {
    opt = opt || {};
    var d = mk('div', 'card f' + (opt.cls ? ' ' + opt.cls : ''));
    var p = poster(it);
    d.innerHTML = '<div class="cimg"' + (p ? ' data-bg="' + esc(p) + '"' : '') + '></div>' +
      (p ? '' : '<div class="cname">' + esc(cleanName(it.name)) + '</div>') +
      (it.t === 'series' ? '<div class="ctag">Serie</div>' : '') +
      (opt.prog ? '<div class="cprog"><i style="width:' + Math.round(opt.prog * 100) + '%"></i></div>' : '') +
      '<div class="clbl">' + esc(cleanName(it.name)) + '</div>';
    d._it = it;
    d._act = function () { openItem(it); };
    return d;
  }
  function cardWide(x) {     /* Seguir viendo */
    var it = x.it, ep = x.ep, img = imgSz((ep && ep.icon) || it.backdrop || it.icon, 'w300');
    var d = mk('div', 'card wide f');
    var sub = ep ? 'T' + ep.s + ':E' + ep.e + (ep.name && !/S\d+\s?E\d+/i.test(ep.name) ? ' · ' + ep.name : '') : (x.dur ? 'Quedan ' + fmtDur(x.dur - x.pos) : '');
    var pr = x.dur ? Math.min(1, x.pos / x.dur) : 0;
    d.innerHTML = '<div class="cimg"' + (img ? ' data-bg="' + esc(img) + '"' : '') + '></div><div class="wsh"></div>' +
      '<div class="wplay">' + ico('play') + '</div><div class="wt">' + esc(cleanName(it.name)) + '</div><div class="ws">' + esc(sub) + '</div>' +
      '<div class="cprog"><i style="width:' + Math.round(pr * 100) + '%"></i></div>';
    d._act = function () {
      if (ep) { resumeSeries(it, ep, x.done ? 0 : x.pos); } else { playItem(it, { pos: x.pos }); }
    };
    d._menu = function () {
      openPop(cleanName(it.name), [
        { label: ep ? 'Seguir viendo' : 'Reproducir', act: function () { closePop(true); d._act(); } },
        { label: 'Ver detalles', act: function () { closePop(true); openItem(it); } },
        { label: 'Quitar de Seguir viendo', act: function () { closePop(true); cwRemove(x.k); renderHome(true); } }
      ]);
    };
    return d;
  }
  function cardLive(it, n) {
    var d = mk('div', 'card live f');
    d.innerHTML = '<div class="limg"' + (it.icon ? ' data-bg="' + esc(it.icon) + '"' : '') + '>' + (it.icon ? '' : esc(cleanName(it.name).slice(0, 18))) + '</div><div class="clbl">' + esc(cleanName(it.name)) + '</div>';
    d._it = it;
    d._act = function () { playLive(it, [it], 0); };
    return d;
  }
  /* fila horizontal con titulo */
  function makeRow(title, cls) {
    var row = mk('div', 'row' + (cls ? ' ' + cls : '')), vp = mk('div', 'rvp'), tr = mk('div', 'ln sx rtr');
    tr.setAttribute('data-k', 'h'); tr._vp = vp;
    row.innerHTML = '<div class="rtt">' + esc(title) + '</div>';
    vp.appendChild(tr); row.appendChild(vp);
    row._tr = tr;
    return row;
  }
  function spinner(t) { return '<div class="ld"><div class="spin"></div>' + (t ? '<div class="ldt">' + esc(t) + '</div>' : '') + '</div>'; }

  /* =================== PANTALLAS =================== */
  function splash(t) {
    clearScreens();
    var el = mk('div', 'splash', '<img src="logo.png" alt="YarcoTV">' + spinner(t));
    pushScreen(el, { name: 'splash', back: function () {} });
  }

  /* ---------- conectar ---------- */
  function connectX(a, onFail) {
    splash('Conectando con ' + a.host.replace(/^https?:\/\//, '') + '...');
    var s0 = { kind: 'x', host: a.host, user: a.user, pass: a.pass };
    jget(s0.host + '/player_api.php?username=' + encodeURIComponent(a.user) + '&password=' + encodeURIComponent(a.pass), 45000, function (d) {
      var ui = d && d.user_info;
      if (ui && String(ui.auth) === '1') {
        src = s0; userInfo = ui; M3U = null;
        LS.set('y2_last', { k: 'x', host: a.host, user: a.user });
        saveAcctFront(a);
        afterConnect(); return;
      }
      showLogin(ui && String(ui.auth) === '0' ? 'Usuario o contraseña incorrectos.' : 'El servidor no respondió como un servicio Xtream.');
      if (onFail) { onFail(); }
    }, function (e) { showLogin('No se pudo conectar: ' + e + '.'); if (onFail) { onFail(); } });
  }
  function connectM(l) {
    splash('Abriendo la lista ' + l.name + '...');
    var sp = topScreen().el.querySelector('.ldt');
    m3uLoad(l, function (t) { if (sp) { sp.textContent = t; } }, function (err) {
      if (err) { showLogin(err + '.'); return; }
      src = { kind: 'm', name: l.name, url: l.url }; userInfo = null;
      LS.set('y2_last', { k: 'm', url: l.url });
      afterConnect();
    });
  }
  function afterConnect() {
    cache = {}; allCat = {}; homeDirty = true;
    var lp = LS.get('rt_lastp', ''), p = profiles[0];
    for (var i = 0; i < profiles.length; i++) { if (profiles[i].id === lp) { p = profiles[i]; } }
    if (profiles.length > 1) { showProfiles(); } else { useProfile(p); showMain(); }
  }
  function saveAcctFront(a) {
    var out = [{ host: a.host, user: a.user, pass: a.pass }];
    for (var i = 0; i < accts.length; i++) { if (!(accts[i].host === a.host && accts[i].user === a.user)) { out.push(accts[i]); } }
    accts = out.slice(0, 20); LS.set('tl_accts', accts);
  }

  /* ---------- inicio de sesion ---------- */
  function showLogin(msg) {
    clearScreens();
    var el = mk('div', 'login');
    el.innerHTML = '<div class="lgl"><img class="lglogo" src="logo.png" alt="YarcoTV"><div class="lgt">Agrega tu servicio</div>' +
      '<div class="lgs">Datos de tu proveedor (Xtream). También puedes pegar el enlace completo en «Servidor».</div>' +
      '<div class="ln lgf" data-k="v">' +
      '<div class="lbl">Servidor</div><input class="inp f ih" type="text" placeholder="http://servidor.com:8080" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false">' +
      '<div class="lbl">Usuario</div><input class="inp f iu" type="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false">' +
      '<div class="lbl">Contraseña</div><input class="inp f ip" type="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false">' +
      '<div class="btn f pri bgo">Entrar</div><div class="btn f bqr">' + ico('tv') + ' Usar el celular (QR)</div><div class="btn f bm3">' + ico('plus') + ' Agregar lista M3U</div></div>' +
      '<div class="lgmsg">' + esc(msg || '') + '</div></div>' +
      '<div class="lgr"><div class="lgt2">Guardadas</div><div class="svvp"><div class="ln sy svl" data-k="v" data-mt="20" data-mb="20"></div></div></div>';
    pushScreen(el, { name: 'login', back: function () { askExit(); } });
    var ih = el.querySelector('.ih'), iu = el.querySelector('.iu'), ip = el.querySelector('.ip');
    ih._act = function () { ih.focus(); }; iu._act = function () { iu.focus(); }; ip._act = function () { ip.focus(); };
    el.querySelector('.bgo')._act = function () {
      var full = parseFullLink(ih.value), a = full || { host: normHost(ih.value), user: trim(iu.value), pass: trim(ip.value) };
      if (!a.host || !a.user || !a.pass) { el.querySelector('.lgmsg').textContent = 'Completa servidor, usuario y contraseña.'; return; }
      connectX(a);
    };
    el.querySelector('.bqr')._act = function () { openPhoneLink(); };
    el.querySelector('.bm3')._act = function () {
      askText('Enlace de la lista M3U (http://...)', '', function (u) {
        if (!/^https?:\/\//i.test(u)) { toast('El enlace debe empezar con http:// o https://'); return; }
        askText('Nombre para la lista', 'Lista ' + (m3uLists.length + 1), function (n) {
          var l = { name: n || ('Lista ' + (m3uLists.length + 1)), url: u };
          m3uLists.push(l); LS.set('rt_m3u', m3uLists); renderSaved(el);
        });
      });
    };
    renderSaved(el);
    var sv = el.querySelector('.svl .f');
    setFocus(sv || ih);
  }
  function renderSaved(el) {
    var box = el.querySelector('.svl'); if (!box) { return; }
    box.innerHTML = '';
    var i;
    for (i = 0; i < accts.length; i++) {
      (function (a) {
        var d = mk('div', 'svi f', '<b>' + esc(a.user) + '</b><span>' + esc(a.host.replace(/^https?:\/\//, '')) + '</span>');
        d._act = function () {
          openPop(a.user, [
            { label: 'Entrar', act: function () { closePop(true); connectX(a); } },
            { label: 'Eliminar esta cuenta', act: function () {
              closePop(true);
              confirmPop('¿Eliminar la cuenta ' + a.user + '?', 'Sí, eliminar', function () {
                for (var j = accts.length - 1; j >= 0; j--) { if (accts[j] === a) { accts.splice(j, 1); } }
                LS.set('tl_accts', accts); renderSaved(el); setFocus(firstIn(el));
              });
            } },
            { label: 'Cancelar', act: function () { closePop(); } }
          ], { sub: a.host });
        };
        box.appendChild(d);
      }(accts[i]));
    }
    for (i = 0; i < m3uLists.length; i++) {
      (function (l) {
        var d = mk('div', 'svi f', '<b>' + esc(l.name) + '</b><span>Lista M3U</span>');
        d._act = function () {
          openPop(l.name, [
            { label: 'Abrir', act: function () { closePop(true); connectM(l); } },
            { label: 'Eliminar esta lista', act: function () {
              closePop(true);
              confirmPop('¿Eliminar la lista ' + l.name + '?', 'Sí, eliminar', function () {
                for (var j = m3uLists.length - 1; j >= 0; j--) { if (m3uLists[j] === l) { m3uLists.splice(j, 1); } }
                LS.set('rt_m3u', m3uLists); renderSaved(el); setFocus(firstIn(el));
              });
            } },
            { label: 'Cancelar', act: function () { closePop(); } }
          ]);
        };
        box.appendChild(d);
      }(m3uLists[i]));
    }
    if (!accts.length && !m3uLists.length) { box.appendChild(mk('div', 'svnone', 'Todavía no hay cuentas guardadas.')); }
  }

  /* ---------- celular (QR) ---------- */
  function drawQR(cv, text) {
    var q = new RTQR(-1, 1);
    q.addData(text); q.make();
    var n = q.getModuleCount(), quiet = 4, tot = n + quiet * 2, px = Math.floor(cv.width / tot), off = Math.floor((cv.width - px * tot) / 2);
    var g = cv.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, cv.width, cv.height);
    g.fillStyle = '#000000';
    for (var r = 0; r < n; r++) { for (var c = 0; c < n; c++) { if (q.isDark(r, c)) { g.fillRect(off + (c + quiet) * px, off + (r + quiet) * px, px, px); } } }
  }
  function openPhoneLink() {
    var el = mk('div', 'qr');
    el.innerHTML = '<div class="qrbox"><canvas width="480" height="480"></canvas></div><div class="qrtx"><div class="lgt">Usar el celular</div>' +
      '<div class="qrh">1. Conecta el celular al mismo WiFi que la TV.</div><div class="qrh">2. Escanea el código con la cámara.</div>' +
      '<div class="qrh">3. Escribe tu servidor, usuario y contraseña (o el enlace de tu lista M3U) y toca <b>Enviar a la TV</b>.</div>' +
      '<div class="qru"></div><div class="qrs">Preparando...</div><div class="ln qrgot" data-k="v"></div><div class="ln" data-k="h"><div class="btn f qrb">Volver</div></div></div>';
    var br = null, closed = false;
    pushScreen(el, { name: 'qr', close: function () { closed = true; if (br) { try { br.cancel(); } catch (e) {} } } });
    el.querySelector('.qrb')._act = function () { popScreen(); };
    setFocus(el.querySelector('.qrb'));
    var cv = el.querySelector('canvas'), st = el.querySelector('.qrs');
    if (typeof PalmServiceBridge === 'undefined') { st.textContent = 'Esta función solo está disponible en la TV.'; return; }
    br = luna(SVC + 'start', { subscribe: true }, function (r) {
      if (closed) { return; }
      if (!r || r.returnValue === false) { st.textContent = 'No se pudo iniciar: ' + ((r && r.errorText) || 'servicio no disponible') + '.'; return; }
      if (r.url) { try { drawQR(cv, r.url); } catch (e) {} el.querySelector('.qru').textContent = r.url; st.textContent = 'Esperando datos del celular...'; }
      else if (r.ip === '') { st.textContent = 'La TV no tiene conexión de red.'; }
      if (r.data) { phoneGot(el, r.data); }
    });
  }
  function phoneGot(el, d) {
    var box = el.querySelector('.qrgot'), it;
    el.querySelector('.qrs').textContent = 'Recibido. Puedes enviar otra o elegirla aquí abajo.';
    if (d.kind === 'm3u') {
      var l = { name: d.name || ('Lista ' + (m3uLists.length + 1)), url: d.url };
      m3uLists.push(l); LS.set('rt_m3u', m3uLists);
      it = mk('div', 'svi f', '<b>✓ ' + esc(l.name) + '</b><span>Lista M3U · OK para abrir</span>');
      it._act = function () { connectM(l); };
    } else {
      var a = { host: normHost(d.host), user: trim(d.user), pass: trim(d.pass) };
      if (!a.host || !a.user) { return; }
      saveAcctFront(a);
      it = mk('div', 'svi f', '<b>✓ ' + esc(a.user) + '</b><span>' + esc(a.host.replace(/^https?:\/\//, '')) + ' · OK para entrar</span>');
      it._act = function () { connectX(a); };
    }
    box.appendChild(it); setFocus(it);
    toast('Recibido desde el celular');
  }

  /* ---------- perfiles ---------- */
  function showProfiles() {
    clearScreens();
    var el = mk('div', 'profs', '<img class="lglogo" src="logo.png" alt="YarcoTV"><div class="pft">¿Quién está viendo?</div><div class="ln pfrow" data-k="h"></div>' +
      '<div class="ln" data-k="h"><div class="btn f pfm">Administrar perfiles</div></div>');
    pushScreen(el, { name: 'profiles', back: function () { askExit(); } });
    var row = el.querySelector('.pfrow');
    for (var i = 0; i < profiles.length; i++) {
      (function (p) {
        var d = mk('div', 'pf f', '<div class="pfa" style="background:' + esc(p.color) + '">' + esc((p.name || '?').charAt(0).toUpperCase()) + '</div><div class="pfn">' + esc(p.name) + (p.kids ? ' <small>Niños</small>' : '') + '</div>');
        d._act = function () { useProfile(p); showMain(); };
        row.appendChild(d);
      }(profiles[i]));
    }
    el.querySelector('.pfm')._act = function () { manageProfiles(function () { showProfiles(); }); };
    var lp = LS.get('rt_lastp', ''), f = row.firstChild;
    for (i = 0; i < profiles.length; i++) { if (profiles[i].id === lp) { f = row.childNodes[i]; } }
    setFocus(f);
  }
  function manageProfiles(done) {
    var rows = [];
    for (var i = 0; i < profiles.length; i++) {
      (function (p) { rows.push({ label: p.name, value: p.kids ? 'Niños' : 'Editar', act: function () { closePop(true); editProfile(p, done); } }); }(profiles[i]));
    }
    if (profiles.length < 6) {
      rows.push({ label: '+ Agregar perfil', act: function () {
        closePop(true);
        askText('Nombre del perfil', '', function (n) {
          if (!n) { return; }
          profiles.push({ id: 'p' + now(), name: n.slice(0, 16), color: COLORS[profiles.length % COLORS.length], kids: false });
          saveProfiles(); done();
        });
      } });
    }
    rows.push({ label: 'Listo', act: function () { closePop(true); done(); } });
    openPop('Perfiles', rows);
  }
  function editProfile(p, done) {
    var rows = [
      { label: 'Cambiar nombre', value: p.name, act: function () { closePop(true); askText('Nombre del perfil', p.name, function (n) { if (n) { p.name = n.slice(0, 16); saveProfiles(); } done(); }); } },
      { label: 'Perfil para niños', value: p.kids ? 'Sí' : 'No', act: function () { p.kids = !p.kids; saveProfiles(); closePop(true); cache = {}; allCat = {}; homeDirty = true; editProfile(p, done); } },
      { label: 'Cambiar color', act: function () { p.color = COLORS[(COLORS.indexOf(p.color) + 1) % COLORS.length]; saveProfiles(); toast('Color cambiado'); } }
    ];
    if (profiles.length > 1) {
      rows.push({ label: 'Eliminar perfil', act: function () {
        closePop(true);
        confirmPop('¿Eliminar el perfil ' + p.name + '?', 'Sí, eliminar', function () {
          for (var i = profiles.length - 1; i >= 0; i--) { if (profiles[i] === p) { profiles.splice(i, 1); } }
          LS.del('rt_fav_' + p.id); LS.del('y2_cw_' + p.id); saveProfiles();
          if (prof === p) { useProfile(profiles[0]); }
          done();
        });
      } });
    }
    rows.push({ label: 'Volver', act: function () { closePop(true); done(); } });
    openPop(p.name, rows);
  }

  /* ---------- pantalla principal ---------- */
  var TABS = [{ id: 'home', t: 'Inicio' }, { id: 'movie', t: 'Películas' }, { id: 'series', t: 'Series' }, { id: 'live', t: 'TV en vivo' },
    { id: 'mine', t: 'Mi lista' }, { id: 'search', t: '', i: 'search' }, { id: 'set', t: '', i: 'gear' }];
  var mainEl = null, mc = null, sec = '', homeDirty = true, clockT = null;
  function showMain() {
    clearScreens();
    mainEl = mk('div', 'main');
    var tabs = '';
    for (var i = 0; i < TABS.length; i++) { tabs += '<div class="tab f' + (TABS[i].i ? ' tico' : '') + '" data-s="' + TABS[i].id + '">' + (TABS[i].i ? ico(TABS[i].i) : esc(TABS[i].t)) + '</div>'; }
    mainEl.innerHTML = '<div class="mc"></div><div class="top"><img class="tlogo" src="logo.png" alt="YarcoTV"><div class="ln tabs" data-k="h">' + tabs + '</div>' +
      '<div class="tprof" style="background:' + esc(prof.color) + '">' + esc((prof.name || '?').charAt(0).toUpperCase()) + '</div><div class="clock"></div></div>';
    mc = mainEl.querySelector('.mc');
    pushScreen(mainEl, { name: 'main', back: mainBack, close: function () { clearInterval(clockT); } });
    var tl = mainEl.querySelectorAll('.tab');
    for (i = 0; i < tl.length; i++) { (function (t) { t._act = function () { goSec(t.getAttribute('data-s')); }; }(tl[i])); }
    mainEl.querySelector('.tabs')._edge = function (dir) { if (dir === 'd') { var f = firstIn(mc); if (f) { setFocus(f); } return true; } return false; };
    clockT = setInterval(tick, 20000); tick();
    sec = ''; homeDirty = true;
    goSec('home');
    if (!showMain.upd) { showMain.upd = true; setTimeout(startupUpdateCheck, 5000); }
  }
  function tick() {
    var c = mainEl && mainEl.querySelector('.clock'), d = new Date(), h = d.getHours(), m = d.getMinutes();
    if (c) { c.textContent = (h % 12 || 12) + ':' + (m < 10 ? '0' : '') + m + (h < 12 ? ' a. m.' : ' p. m.'); }
  }
  function tabEl(id) { return mainEl.querySelector('.tab[data-s="' + id + '"]'); }
  function mainBack() {
    var inTabs = cur && hasC(cur, 'tab');
    if (!inTabs) { setFocus(tabEl(sec)); return; }
    if (sec !== 'home') { goSec('home'); setFocus(tabEl('home')); return; }
    askExit();
  }
  function askExit() {
    confirmPop('¿Salir de YarcoTV?', 'Salir', function () { try { window.close(); } catch (e) {} });
  }
  function goSec(id) {
    var tl = mainEl.querySelectorAll('.tab');
    for (var i = 0; i < tl.length; i++) { tog(tl[i], 'on', tl[i].getAttribute('data-s') === id); }
    tog(mainEl, 'ishome', id === 'home');
    if (sec === id && id !== 'home') { var f = firstIn(mc); if (f) { setFocus(f); } return; }
    if (secClose) { try { secClose(); } catch (e) {} secClose = null; }
    sec = id; mc.innerHTML = '';
    if (id === 'home') { renderHome(); } else if (id === 'movie' || id === 'series') { renderCatalog(id); } else if (id === 'live') { renderLive(); }
    else if (id === 'mine') { renderMine(); } else if (id === 'search') { renderSearch(); } else if (id === 'set') { renderSettings(); }
    imgSoon();
  }
  var secClose = null;
  /* ---- Inicio ---- */
  var homeEl = null;
  function renderHome(force) {
    if (homeEl && !homeDirty && !force) { mc.appendChild(homeEl); setTimeout(function () { setFocus(firstIn(homeEl) || tabEl('home')); }, 0); return; }
    homeDirty = false;
    var pg = mk('div', 'pgvp home'), inner = mk('div', 'sy pg'); inner.setAttribute('data-mode', 'row'); inner.setAttribute('data-mt', '470');
    pg.appendChild(inner); homeEl = pg; mc.appendChild(pg);
    var hero = mk('div', 'hero row', '<div class="hbg"></div><div class="hsh"></div><div class="hin"><div class="hk"></div><div class="ht"></div><div class="hm"></div><div class="hp"></div>' +
      '<div class="ln hb" data-k="h"><div class="btn f pri hplay">' + ico('play') + ' Ver</div><div class="btn f hinfo">' + ico('info') + ' Más información</div></div></div>');
    inner.appendChild(hero);
    var rows = mk('div', 'rows'); inner.appendChild(rows);
    var heroSet = false;
    function setHero(it, kind) {
      if (heroSet || !it) { return; }
      heroSet = true;
      hero.querySelector('.hk').textContent = kind === 'series' ? 'SERIE' : 'PELÍCULA';
      hero.querySelector('.ht').textContent = cleanName(it.name);
      hero.querySelector('.hm').textContent = [it.yr || '', it.rating && it.rating !== '0' ? '★ ' + it.rating : '', it.genre || ''].join('   ').replace(/^\s+|\s+$/g, '');
      hero.querySelector('.hp').textContent = it.plot || '';
      var bg = hero.querySelector('.hbg');
      function show(u, isPoster) { if (u) { bg.style.backgroundImage = 'url("' + u + '")'; tog(bg, 'isp', !!isPoster); } }
      if (it.backdrop) { show(imgSz(it.backdrop, 'w1280')); } else { show(imgSz(it.icon, 'w500'), true); }
      if (kind === 'movie') { vodInfo(it, function (v) { if (v) { if (v.backdrop) { show(imgSz(v.backdrop, 'w1280')); } if (v.plot) { hero.querySelector('.hp').textContent = v.plot; } } }); }
      hero.querySelector('.hplay')._act = function () { if (kind === 'movie') { playItem(it, { pos: getPos(it) }); } else { openItem(it); } };
      hero.querySelector('.hinfo')._act = function () { openItem(it); };
    }
    hero.querySelector('.hplay')._act = hero.querySelector('.hinfo')._act = function () {};
    var i, r;
    if (cw.length) {
      r = makeRow('Seguir viendo', 'rw'); rows.appendChild(r);
      for (i = 0; i < cw.length; i++) { r._tr.appendChild(cardWide(cw[i])); }
    }
    var fv = [], fl = [];
    for (i = 0; i < favs.length; i++) { (favs[i].t === 'live' ? fl : fv).push(favs[i]); }
    if (fv.length) { r = makeRow('Mi lista'); rows.appendChild(r); for (i = 0; i < fv.length; i++) { r._tr.appendChild(cardPoster(fv[i])); } }
    if (fl.length) { r = makeRow('Mis canales'); rows.appendChild(r); for (i = 0; i < fl.length; i++) { r._tr.appendChild(cardLive(fl[i])); } }
    for (i = 0; i < cw.length && !heroSet; i++) { if (cw[i].it.backdrop) { setHero(cw[i].it, cw[i].it.t); } }
    /* filas de categorias: primero las de estrenos, luego las primeras del proveedor */
    var specs = [], got = 0;
    function addSpecs(kind, cats) {
      var nw = [], rest = [], j;
      for (j = 0; j < cats.length; j++) { (NEW_RE.test(plain(cats[j].name)) ? nw : rest).push(cats[j]); }
      var pick = nw.slice(0, 2).concat(rest.slice(0, 4 - Math.min(2, nw.length)));
      return pick;
    }
    var want = 3, busy = false, nextK = 0;
    function need(k) { if (k + 3 > want) { want = k + 3; } if (!busy) { loadRow(nextK); } }
    hero.querySelector('.hb')._onFocus = function () { need(0); };
    getCats('movie', function (mcats) {
      getCats('series', function (scats) {
        var a = addSpecs('movie', mcats), b = addSpecs('series', scats), j;
        for (j = 0; j < Math.max(a.length, b.length); j++) { if (b[j]) { specs.push(b[j]); } if (a[j]) { specs.push(a[j]); } }
        if (!specs.length && !cw.length && !favs.length) { rows.appendChild(mk('div', 'empty', 'Este servicio no tiene películas ni series para mostrar.')); }
        loadRow(0);
      });
    });
    function loadRow(k) {
      nextK = k;
      if (k >= specs.length || homeEl !== pg || k >= want) { busy = false; return; }
      busy = true;
      var c = specs[k], row = makeRow((c.kind === 'series' ? 'Series · ' : 'Películas · ') + c.name);
      row._tr._onFocus = function () { need(k + 1); };
      row._tr.innerHTML = '<div class="rload">Cargando...</div>';
      rows.appendChild(row);
      getItems(c.kind, c.id, function (list) {
        row._tr.innerHTML = '';
        if (!list.length) { rm(row); loadRow(k + 1); return; }
        for (var j = 0; j < list.length && j < 30; j++) { row._tr.appendChild(cardPoster(list[j])); }
        if (list.length > 30) {
          var more = mk('div', 'card more f', '<div class="mtx">Ver todo<br><small>' + list.length + ' títulos</small></div>');
          more._act = function () { goSec(c.kind); openCatalogAt(c.id); };
          row._tr.appendChild(more);
        }
        if (!heroSet) { for (j = 0; j < list.length && j < 12; j++) { if (list[j].backdrop || c.kind === 'movie') { setHero(list[j], c.kind); break; } } }
        got++;
        if (got === 1 && cur && hasC(cur, 'tab') && heroSet) { /* nada */ }
        imgSoon();
        loadRow(k + 1);
      });
    }
    setTimeout(function () { if (!cur || !document.body.contains(cur)) { setFocus(firstIn(rows) || hero.querySelector('.hplay')); } }, 0);
    setFocus(cw.length || favs.length ? firstIn(rows) : hero.querySelector('.hplay'));
  }

  /* ---- Peliculas / Series: categorias a la izquierda, cuadricula a la derecha ---- */
  var catWant = null;
  function openCatalogAt(id) { catWant = id; renderCatalog(sec); }
  function renderCatalog(kind) {
    mc.innerHTML = '';
    var el = mk('div', 'cat', '<div class="cl"><div class="clvp"><div class="ln sy cll" data-k="v" data-mt="200" data-mb="200"></div></div></div>' +
      '<div class="cg"><div class="cgh"></div><div class="cgvp"><div class="sy cgi" data-mt="40" data-mb="80"><div class="ln grid" data-k="g"></div></div></div></div>');
    mc.appendChild(el);
    var list = el.querySelector('.cll'), grid = el.querySelector('.grid'), head = el.querySelector('.cgh'), cgi = el.querySelector('.cgi');
    list.innerHTML = spinner('Cargando categorías...');
    var tok = {}, loadT = null, shown = null, items = [], nShown = 0;
    secClose = function () { tok = null; clearTimeout(loadT); };
    getCats(kind, function (cats, err) {
      if (!tok) { return; }
      list.innerHTML = '';
      if (!cats.length) { list.appendChild(mk('div', 'empty', err ? 'No se pudo cargar: ' + err : 'No hay categorías.')); return; }
      var want = null;
      for (var i = 0; i < cats.length; i++) {
        (function (c) {
          var d = mk('div', 'ci f', esc(c.name));
          d._focus = function () { clearTimeout(loadT); loadT = setTimeout(function () { show(c, d); }, 320); };
          d._act = function () { clearTimeout(loadT); show(c, d); var f = grid.querySelector('.f'); if (f) { setFocus(f); } };
          list.appendChild(d);
          if (catWant && c.id === catWant) { want = d; }
        }(cats[i]));
      }
      catWant = null;
      var first = want || list.firstChild;
      if (!cur || hasC(cur, 'tab')) { if (want) { setFocus(want); } else { show(cats[0], first); } }
      else { show(cats[0], first); }
    });
    function show(c, d) {
      if (shown === c) { return; }
      shown = c;
      var lc = list.querySelector('.ci.sel'); if (lc) { lc.classList.remove('sel'); } d.classList.add('sel');
      head.innerHTML = esc(c.name); grid.innerHTML = spinner(); cgi._y = 0; setTr(cgi, 0, 0);
      getItems(kind, c.id, function (l, err) {
        if (!tok || shown !== c) { return; }
        items = l; nShown = 0; grid.innerHTML = '';
        head.innerHTML = esc(c.name) + ' <span>' + l.length + '</span>';
        if (!l.length) { grid.appendChild(mk('div', 'empty', err ? 'No se pudo cargar: ' + err : 'No hay títulos en esta categoría.')); return; }
        more();
      });
    }
    function more() {
      var end = Math.min(items.length, nShown + 70);
      for (; nShown < end; nShown++) { grid.appendChild(cardPoster(items[nShown])); }
      imgSoon();
    }
    grid._moved = function (n) { var it = laneItems(grid), i = it.indexOf(n); if (i > nShown - 21 && nShown < items.length) { more(); } };
    grid._edge = function (dir) { if (dir === 'l') { setFocus(list.querySelector('.ci.sel') || list.firstChild); return true; } return false; };
  }

  /* ---- TV en vivo ---- */
  function renderLive() {
    var el = mk('div', 'lv', '<div class="cl"><div class="clvp"><div class="ln sy cll" data-k="v" data-mt="200" data-mb="200"></div></div></div>' +
      '<div class="chs"><div class="chvp"><div class="ln sy chl" data-k="v" data-mt="200" data-mb="200"></div></div></div>' +
      '<div class="lvi"><div class="lvlogo"></div><div class="lvn"></div><div class="lvnow"></div><div class="lvbar"><i></i></div><div class="lvnext"></div><div class="lvh">OK para ver · ROJO: Mi lista</div></div>');
    mc.appendChild(el);
    var list = el.querySelector('.cll'), chl = el.querySelector('.chl'), tok = {}, loadT = null, epgT = null, shown = null, chans = [];
    secClose = function () { tok = null; clearTimeout(loadT); clearTimeout(epgT); };
    list.innerHTML = spinner('Cargando...');
    getCats('live', function (cats, err) {
      if (!tok) { return; }
      list.innerHTML = '';
      if (!cats.length) { list.appendChild(mk('div', 'empty', err ? 'No se pudo cargar: ' + err : 'No hay canales.')); return; }
      for (var i = 0; i < cats.length; i++) {
        (function (c) {
          var d = mk('div', 'ci f', esc(c.name));
          d._focus = function () { clearTimeout(loadT); loadT = setTimeout(function () { show(c, d); }, 320); };
          d._act = function () { clearTimeout(loadT); show(c, d); var f = chl.querySelector('.f'); if (f) { setFocus(f); } };
          list.appendChild(d);
        }(cats[i]));
      }
      show(cats[0], list.firstChild);
    });
    function show(c, d) {
      if (shown === c) { return; }
      shown = c;
      var lc = list.querySelector('.ci.sel'); if (lc) { lc.classList.remove('sel'); } d.classList.add('sel');
      chl.innerHTML = spinner(); chl._y = 0; setTr(chl, 0, 0);
      getItems('live', c.id, function (l) {
        if (!tok || shown !== c) { return; }
        chans = l; chl.innerHTML = '';
        if (!l.length) { chl.appendChild(mk('div', 'empty', 'No hay canales en esta categoría.')); return; }
        for (var i = 0; i < l.length && i < 1500; i++) {
          (function (it, k) {
            var r = mk('div', 'chi f', '<span class="chn">' + (it.num || k + 1) + '</span><span class="chlg"' + (it.icon ? ' data-bg="' + esc(it.icon) + '"' : '') + '></span><span class="cht">' + esc(cleanName(it.name)) + '</span>' + (isFav(it) >= 0 ? '<span class="chf">★</span>' : ''));
            r._act = function () { playLive(it, chans, k); };
            r._focus = function () { info(it); };
            r._menu = function () { toggleFav(it); r.innerHTML = r.innerHTML.replace(/<span class="chf">★<\/span>/, '') + (isFav(it) >= 0 ? '<span class="chf">★</span>' : ''); };
            chl.appendChild(r);
          }(l[i], i));
        }
        imgSoon();
      });
    }
    function info(it) {
      el.querySelector('.lvn').textContent = cleanName(it.name);
      var lg = el.querySelector('.lvlogo'); lg.style.backgroundImage = it.icon ? 'url("' + it.icon + '")' : '';
      el.querySelector('.lvnow').textContent = ''; el.querySelector('.lvnext').textContent = ''; el.querySelector('.lvbar').style.visibility = 'hidden';
      clearTimeout(epgT);
      epgT = setTimeout(function () {
        epgShort(it, function (l) {
          if (!tok) { return; }
          var t = now() / 1000, n = l[0], x = l[1];
          if (n) {
            el.querySelector('.lvnow').innerHTML = '<b>Ahora</b> ' + (n.st ? esc(hm(n.st) + ' – ' + hm(n.en)) : '') + '<br>' + esc(n.title);
            if (n.en > n.st) { var bar = el.querySelector('.lvbar'); bar.style.visibility = 'visible'; bar.firstChild.style.width = Math.max(0, Math.min(100, (t - n.st) * 100 / (n.en - n.st))) + '%'; }
          } else { el.querySelector('.lvnow').textContent = 'Sin guía de programación'; }
          if (x) { el.querySelector('.lvnext').innerHTML = '<b>Después</b> ' + (x.st ? esc(hm(x.st)) : '') + '<br>' + esc(x.title); }
        });
      }, 450);
    }
    chl._edge = function (dir) { if (dir === 'l') { setFocus(list.querySelector('.ci.sel') || list.firstChild); return true; } return dir === 'r'; };
  }
  function hm(ts) { var d = new Date(ts * 1000), h = d.getHours(), m = d.getMinutes(); return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m; }

  /* ---- Mi lista ---- */
  function renderMine() {
    var pg = mk('div', 'pgvp'), inner = mk('div', 'sy pg mine'); inner.setAttribute('data-mode', 'row'); inner.setAttribute('data-mt', '30');
    pg.appendChild(inner); mc.appendChild(pg);
    var i, r, fv = [], fl = [];
    for (i = 0; i < favs.length; i++) { (favs[i].t === 'live' ? fl : fv).push(favs[i]); }
    if (cw.length) { r = makeRow('Seguir viendo', 'rw'); inner.appendChild(r); for (i = 0; i < cw.length; i++) { r._tr.appendChild(cardWide(cw[i])); } }
    if (fv.length) { r = makeRow('Películas y series'); inner.appendChild(r); for (i = 0; i < fv.length; i++) { r._tr.appendChild(cardPoster(fv[i])); } }
    if (fl.length) { r = makeRow('Canales'); inner.appendChild(r); for (i = 0; i < fl.length; i++) { r._tr.appendChild(cardLive(fl[i])); } }
    if (!cw.length && !favs.length) { inner.appendChild(mk('div', 'empty big', 'Aquí aparecerá lo que guardes en Mi lista y lo que dejes a medias.<br><small>En cualquier título pulsa «Mi lista», o el botón ROJO del control.</small>')); }
  }

  /* ---- Buscar ---- */
  var lastQ = '';
  function renderSearch() {
    var keys = 'abcdefghijklmnopqrstuvwxyz1234567890'.split(''), kh = '';
    for (var i = 0; i < keys.length; i++) { kh += '<div class="key f" data-c="' + keys[i] + '">' + keys[i].toUpperCase() + '</div>'; }
    kh += '<div class="key f wide" data-c=" ">Espacio</div><div class="key f wide" data-c="del">Borrar</div><div class="key f wide" data-c="clr">Limpiar</div>';
    var el = mk('div', 'srch', '<div class="sk"><div class="sq"></div><div class="ln keys" data-k="g">' + kh + '</div><div class="sinfo"></div></div>' +
      '<div class="cg"><div class="cgh">Resultados</div><div class="cgvp"><div class="sy cgi" data-mt="40" data-mb="80"><div class="ln grid" data-k="g"></div></div></div></div>');
    mc.appendChild(el);
    var q = lastQ, qel = el.querySelector('.sq'), grid = el.querySelector('.grid'), inf = el.querySelector('.sinfo'), t = null, tok = {}, ready = 0;
    secClose = function () { tok = null; clearTimeout(t); };
    function upd() { qel.innerHTML = esc(q) + '<i class="caret"></i>'; clearTimeout(t); t = setTimeout(run, 450); }
    var ks = el.querySelectorAll('.key');
    for (i = 0; i < ks.length; i++) {
      (function (k) {
        var c = k.getAttribute('data-c');
        k._act = function () { if (c === 'del') { q = q.slice(0, -1); } else if (c === 'clr') { q = ''; } else if (q.length < 40) { q += c; } lastQ = q; upd(); };
      }(ks[i]));
    }
    el.querySelector('.keys')._edge = function (dir) { if (dir === 'r') { var f = grid.querySelector('.f'); if (f) { setFocus(f); } return true; } return false; };
    grid._edge = function (dir) { if (dir === 'l') { setFocus(el.querySelector('.keys')._last || ks[0]); return true; } return false; };
    inf.textContent = 'Preparando el catálogo...';
    getAll('movie', function () { ready++; done(); });
    getAll('series', function () { ready++; done(); });
    getAll('live', function () { ready++; done(); });
    function done() { if (!tok) { return; } if (ready === 3) { inf.textContent = 'Escribe el nombre de una película, serie o canal.'; run(); } else { inf.textContent = 'Preparando el catálogo... (' + ready + '/3)'; } }
    function run() {
      if (!tok) { return; }
      grid.innerHTML = ''; cgi0();
      var w = plain(trim(q));
      if (w.length < 2) { return; }
      var res = [], kinds = ['series', 'movie', 'live'], k, j, l;
      for (k = 0; k < 3; k++) {
        l = allCat[kinds[k]] || [];
        for (j = 0; j < l.length && res.length < 120; j++) { if (l[j].q.indexOf(w) >= 0) { res.push(l[j]); } }
      }
      res.sort(function (a, b) { var x = a.q.indexOf(w) === 0 ? 0 : 1, y = b.q.indexOf(w) === 0 ? 0 : 1; return x - y; });
      if (!res.length) { grid.appendChild(mk('div', 'empty', ready < 3 ? 'Buscando...' : 'Sin resultados para «' + esc(q) + '».')); return; }
      for (j = 0; j < res.length && j < 84; j++) { grid.appendChild(res[j].t === 'live' ? cardLive(res[j]) : cardPoster(res[j])); }
      imgSoon();
    }
    function cgi0() { var c = el.querySelector('.cgi'); c._y = 0; setTr(c, 0, 0); }
    upd(); setFocus(ks[0]);
  }

  /* ---- Ajustes ---- */
  var AL_OPTS = [['', 'Original del video'], ['spa,es', 'Español'], ['lat,spa,es', 'Español latino'], ['eng,en', 'Inglés'], ['por,pt', 'Portugués']];
  var SL_OPTS = [['', 'Desactivados'], ['spa,es', 'Español'], ['eng,en', 'Inglés'], ['por,pt', 'Portugués']];
  var SZ_OPTS = [['s', 'Pequeño'], ['m', 'Mediano'], ['l', 'Grande']];
  var MODE_OPTS = [['auto', 'Automático (recomendado)'], ['fl', 'Rápido (con FFmpeg)'], ['dir', 'Directo']];
  function optName(opts, v) { for (var i = 0; i < opts.length; i++) { if (opts[i][0] === v) { return opts[i][1]; } } return opts[0][1]; }
  function pickOpt(title, opts, v, set) {
    var rows = [];
    for (var i = 0; i < opts.length; i++) { (function (o) { rows.push({ label: o[1], sel: o[0] === v, act: function () { set(o[0]); saveSet(); closePop(); renderSettingsKeep(); } }); }(opts[i])); }
    openPop(title, rows);
  }
  function renderSettingsKeep() { var k = cur && cur.getAttribute('data-r'); if (sec !== 'set') { return; } mc.innerHTML = ''; renderSettings(k); }
  function renderSettings(keep) {
    var el = mk('div', 'set', '<div class="stvp"><div class="ln sy stl" data-k="v" data-mt="40" data-mb="80"></div></div><div class="sth"></div>');
    mc.appendChild(el);
    var l = el.querySelector('.stl'), hint = el.querySelector('.sth'), kf = null;
    function head(t) { l.appendChild(mk('div', 'sthd', esc(t))); }
    function row(id, label, val, act, help) {
      var d = mk('div', 'sti f', '<span>' + esc(label) + '</span><b>' + esc(val) + '</b>');
      d.setAttribute('data-r', id); d._act = act; d._focus = function () { hint.innerHTML = help || ''; };
      l.appendChild(d); if (keep === id) { kf = d; }
    }
    head('Reproducción');
    row('al', 'Idioma de audio preferido', optName(AL_OPTS, SET.al), function () { pickOpt('Idioma de audio preferido', AL_OPTS, SET.al, function (v) { SET.al = v; }); },
      'Si la película o serie trae varios idiomas, se elige este al empezar. Durante la reproducción puedes cambiarlo en «Audio y subtítulos».');
    row('sl', 'Subtítulos', optName(SL_OPTS, SET.sl), function () { pickOpt('Subtítulos', SL_OPTS, SET.sl, function (v) { SET.sl = v; }); },
      'Se activan solos si el video los trae en ese idioma. Puedes quitarlos o cambiarlos mientras ves.');
    row('ssz', 'Tamaño de los subtítulos', optName(SZ_OPTS, SET.ssz), function () { pickOpt('Tamaño de los subtítulos', SZ_OPTS, SET.ssz, function (v) { SET.ssz = v; }); });
    row('mode', 'Reproductor', optName(MODE_OPTS, SET.mode), function () { pickOpt('Reproductor', MODE_OPTS, SET.mode, function (v) { SET.mode = v; }); },
      '<b>Automático</b>: usa el reproductor rápido de la app (FFmpeg) para películas y series, con todos los idiomas y subtítulos, y salta al directo si falla.<br><b>Directo</b>: el reproductor propio de la TV (sin elegir idioma ni subtítulos).');
    row('next', 'Siguiente episodio automático', SET.next ? 'Sí' : 'No', function () { SET.next = !SET.next; saveSet(); renderSettingsKeep(); });
    row('live', 'Formato de TV en vivo', SET.live === 'ts' ? 'TS' : 'HLS (m3u8)', function () { SET.live = SET.live === 'ts' ? 'm3u8' : 'ts'; saveSet(); renderSettingsKeep(); },
      'Si un canal no carga, prueba el otro formato.');
    head('Cuenta');
    row('src', src.kind === 'x' ? 'Cuenta' : 'Lista M3U', src.kind === 'x' ? src.user : src.name, function () { showLogin(); },
      src.kind === 'x' && userInfo ? 'Vence: ' + (userInfo.exp_date && userInfo.exp_date !== 'null' ? new Date(parseInt(userInfo.exp_date, 10) * 1000).toLocaleDateString() : 'sin fecha') +
        ' · Conexiones: ' + esc(userInfo.max_connections || '?') + '<br>OK para cambiar de cuenta o agregar otra.' : 'OK para cambiar de cuenta o lista.');
    row('prof', 'Perfiles', prof.name, function () { manageProfiles(function () { renderSettingsKeep(); }); });
    row('who', 'Cambiar de perfil', '', function () { showProfiles(); });
    head('Aplicación');
    row('upd', 'Buscar actualizaciones', 'Versión ' + VERSION, function () { checkUpdate(); });
    row('svc', 'Servicio de video', PX.port ? 'v' + PX.ver + (PX.ff ? ' · FFmpeg ' + (PX.ffOk ? 'listo' : PX.ff) : '') : PX.why, function () { showLog(); },
      'OK para ver el registro del reproductor (sirve para encontrar fallas).');
    setFocus(kf || l.querySelector('.f'));
  }
  function showLog() {
    if (!PX.port) { toast('El servicio de video no está activo'); return; }
    xhrGet('http://127.0.0.1:' + PX.port + '/log', 5000, function (t) {
      var lines = String(t).split('\n').slice(-60).reverse(), rows = [];
      for (var i = 0; i < lines.length; i++) { if (trim(lines[i])) { rows.push({ label: lines[i].slice(0, 110), act: function () {} }); } }
      rows.unshift({ label: 'Cerrar', act: function () { closePop(); } });
      openPop('Registro del reproductor (lo más nuevo arriba)', rows, { cls: 'wide' });
    }, function () { toast('No se pudo leer el registro'); });
  }

  /* ---------- abrir titulos ---------- */
  function openItem(it) {
    if (it.t === 'live') { playLive(it, [it], 0); return; }
    if (it.t === 'series') { openSeries(it); return; }
    if (it.t === 'episode') { playItem(it, {}); return; }
    openMovie(it);
  }
  function detailShell(it, kind) {
    var el = mk('div', 'det', '<div class="dbg"></div><div class="dsh"></div><div class="dvp"><div class="sy dpg" data-mt="60" data-mb="60"><div class="din">' +
      '<div class="dk">' + (kind === 'series' ? 'SERIE' : 'PELÍCULA') + '</div><div class="dt">' + esc(cleanName(it.name)) + '</div><div class="dm"></div><div class="dp"></div><div class="dx"></div>' +
      '<div class="ln db" data-k="h"></div></div><div class="dmore"></div></div></div>');
    var bg = el.querySelector('.dbg');
    el._bg = function (u, isPoster) { if (u) { bg.style.backgroundImage = 'url("' + u + '")'; tog(bg, 'isp', !!isPoster); } };
    el._meta = function (v) {
      var parts = [];
      if (v.yr || it.yr) { parts.push(v.yr || it.yr); }
      if (v.dur) { parts.push(fmtDur(v.dur)); }
      if ((v.rating || it.rating) && String(v.rating || it.rating) !== '0') { parts.push('★ ' + (v.rating || it.rating)); }
      if (v.genre) { parts.push(v.genre); }
      el.querySelector('.dm').textContent = parts.join('   ·   ');
      el.querySelector('.dp').textContent = v.plot || '';
      el.querySelector('.dx').innerHTML = (v.cast ? '<b>Reparto:</b> ' + esc(String(v.cast).slice(0, 160)) + '<br>' : '') + (v.dir ? '<b>Dirección:</b> ' + esc(v.dir) : '');
    };
    if (it.backdrop) { el._bg(imgSz(it.backdrop, 'w1280')); } else if (it.icon) { el._bg(imgSz(it.icon, 'w500'), true); }
    return el;
  }
  function btn(html, act, cls) { var b = mk('div', 'btn f' + (cls ? ' ' + cls : ''), html); b._act = act; return b; }
  function favBtn(it) {
    var b = btn('', function () { toggleFav(it); paint(); });
    function paint() { b.innerHTML = (isFav(it) >= 0 ? ico('check') : ico('plus')) + ' Mi lista'; }
    paint(); return b;
  }
  function openMovie(it) {
    var el = detailShell(it, 'movie'), bb = el.querySelector('.db');
    pushScreen(el, { name: 'movie' });
    el._meta({});
    function buttons() {
      bb.innerHTML = '';
      var p = getPos(it);
      if (p > 30) {
        bb.appendChild(btn(ico('play') + ' Continuar desde ' + fmtT(p), function () { playItem(it, { pos: getPos(it) }); }, 'pri'));
        bb.appendChild(btn(ico('restart') + ' Desde el inicio', function () { playItem(it, { pos: 0 }); }));
      } else { bb.appendChild(btn(ico('play') + ' Reproducir', function () { playItem(it, { pos: 0 }); }, 'pri')); }
      bb.appendChild(favBtn(it));
      setFocus(bb.firstChild);
    }
    buttons();
    topScreen().show = buttons;
    vodInfo(it, function (v) {
      if (!v || !document.body.contains(el)) { return; }
      el._meta(v);
      if (v.backdrop) { el._bg(imgSz(v.backdrop, 'w1280')); } else if (!it.icon && v.poster) { el._bg(imgSz(v.poster, 'w500'), true); }
      it.dur = v.dur;
    });
  }
  function openSeries(it, focusEp) {
    var el = detailShell(it, 'series'), bb = el.querySelector('.db'), more = el.querySelector('.dmore');
    pushScreen(el, { name: 'series' });
    el._meta({ plot: it.plot, genre: it.genre });
    bb.appendChild(btn(spinner(), function () {}, 'pri'));
    bb.appendChild(favBtn(it));
    setFocus(bb.firstChild);
    seriesInfo(it, function (v) {
      if (!document.body.contains(el)) { return; }
      if (!v || !v.seasons || !v.seasons.length) { bb.firstChild.innerHTML = 'Sin episodios'; return; }
      el._meta(v);
      if (v.backdrop) { el._bg(imgSz(v.backdrop, 'w1280')); }
      var sw = null, i, e;
      for (i = 0; i < cw.length; i++) { if (cw[i].k === 'series:' + it.id && cw[i].ep) { sw = cw[i]; } }
      var target = null, tpos = 0;
      if (sw) { target = findEp(v, sw.ep.id); tpos = sw.done ? 0 : sw.pos; if (target && sw.done) { var nx = nextEp(v, target); if (nx) { target = nx; tpos = 0; } } }
      var b0 = bb.firstChild;
      if (target) { b0.innerHTML = ico('play') + ' ' + (tpos > 30 ? 'Continuar' : 'Ver') + ' T' + target.s + ':E' + target.e; }
      else { target = v.seasons[0].eps[0]; b0.innerHTML = ico('play') + ' Ver T' + target.s + ':E' + target.e; }
      b0._act = function () { playEpisode(it, v, target, tpos); };
      more.innerHTML = '<div class="ln sea" data-k="h"></div><div class="row eprow"><div class="rvp"><div class="ln sx rtr eps" data-k="h"></div></div></div><div class="epp"></div>';
      var sea = more.querySelector('.sea'), eps = more.querySelector('.eps'), epp = more.querySelector('.epp');
      eps._vp = eps.parentNode;
      var cs = null;
      function showSeason(s, keep) {
        if (cs === s && !keep) { return; }
        cs = s; eps.innerHTML = ''; eps._x = 0; setTr(eps, 0, 0);
        var ss = sea.querySelectorAll('.sbtn'); for (var j = 0; j < ss.length; j++) { tog(ss[j], 'on', ss[j]._s === s); }
        for (j = 0; j < s.eps.length; j++) {
          (function (ep) {
            var p = getPos(ep), img = imgSz(ep.icon || it.backdrop || it.icon, 'w300');
            var d = mk('div', 'card ep f', '<div class="cimg"' + (img ? ' data-bg="' + esc(img) + '"' : '') + '></div><div class="wsh"></div><div class="epn">' + ep.e + '</div>' +
              '<div class="wt">' + esc(epTitle(ep)) + '</div><div class="ws">' + esc(ep.dur ? fmtDur(ep.dur) : '') + '</div>' +
              (p > 0 ? '<div class="cprog"><i style="width:' + (ep.dur ? Math.min(100, Math.round(p * 100 / ep.dur)) : 30) + '%"></i></div>' : ''));
            d._act = function () { playEpisode(it, v, ep, getPos(ep)); };
            d._focus = function () { epp.innerHTML = '<b>' + esc('T' + ep.s + ':E' + ep.e + ' · ' + epTitle(ep)) + '</b>' + (ep.plot ? '<br>' + esc(ep.plot) : ''); };
            eps.appendChild(d);
          }(s.eps[j]));
        }
        imgSoon();
      }
      for (i = 0; i < v.seasons.length; i++) {
        (function (s) {
          var d = mk('div', 'sbtn f', 'Temporada ' + s.n); d._s = s;
          d._focus = function () { showSeason(s); };
          d._act = function () { showSeason(s); var f = eps.querySelector('.f'); if (f) { setFocus(f); } };
          sea.appendChild(d);
        }(v.seasons[i]));
      }
      var ts = v.seasons[0];
      for (i = 0; i < v.seasons.length; i++) { if (v.seasons[i].n === target.s) { ts = v.seasons[i]; } }
      showSeason(ts);
      for (i = 0; i < sea.childNodes.length; i++) { if (sea.childNodes[i]._s === ts) { sea._last = sea.childNodes[i]; } }
      for (e = 0; e < eps.childNodes.length; e++) { if (ts.eps[e] === target) { eps._last = eps.childNodes[e]; } }
      topScreen().show = function () {
        /* al volver del reproductor se repinta el progreso y el boton */
        var sw2 = null; for (var q = 0; q < cw.length; q++) { if (cw[q].k === 'series:' + it.id && cw[q].ep) { sw2 = cw[q]; } }
        if (sw2) { var t2 = findEp(v, sw2.ep.id), p2 = sw2.done ? 0 : sw2.pos; if (t2 && sw2.done) { var n2 = nextEp(v, t2); if (n2) { t2 = n2; p2 = 0; } } if (t2) { target = t2; tpos = p2; b0.innerHTML = ico('play') + ' ' + (tpos > 30 ? 'Continuar' : 'Ver') + ' T' + target.s + ':E' + target.e; } }
        var keepIdx = eps._last ? laneItems(eps).indexOf(eps._last) : -1;
        showSeason(cs, true);
        if (keepIdx >= 0 && eps.childNodes[keepIdx]) { eps._last = eps.childNodes[keepIdx]; return eps._last; }
        return null;
      };
      if (focusEp) { setFocus(eps._last || b0); } else if (cur === b0 || !cur) { setFocus(b0); }
    });
  }
  function epTitle(ep) { var n = trim(ep.name || ''); if (!n || /S\d+\s?E\d+/i.test(n) && n.length < 12) { return 'Episodio ' + ep.e; } return n.replace(/^.*?S\d+\s?E\d+\s*[\-–:·]?\s*/i, '') || 'Episodio ' + ep.e; }
  function findEp(v, id) { for (var i = 0; i < v.seasons.length; i++) { for (var j = 0; j < v.seasons[i].eps.length; j++) { if (String(v.seasons[i].eps[j].id) === String(id)) { return v.seasons[i].eps[j]; } } } return null; }
  function nextEp(v, ep) {
    for (var i = 0; i < v.seasons.length; i++) {
      var l = v.seasons[i].eps;
      for (var j = 0; j < l.length; j++) { if (l[j] === ep) { return l[j + 1] || (v.seasons[i + 1] ? v.seasons[i + 1].eps[0] : null); } }
    }
    return null;
  }
  function resumeSeries(ser, ep, pos) {
    toast('Cargando...', 1500);
    seriesInfo(ser, function (v) {
      var e = v && findEp(v, ep.id);
      if (!e) { playItem(ep, { pos: pos, ser: ser }); return; }
      playEpisode(ser, v, e, pos);
    });
  }
  function playEpisode(ser, v, ep, pos) { playItem(ep, { pos: pos || 0, ser: ser, sinfo: v }); }

  /* ---------- actualizaciones desde GitHub (compatible con boot.js) ---------- */
  function latestOf(info) { return info ? String(info.latest || info.version || '') : ''; }
  var updShown = false;
  function startupUpdateCheck() {
    xhrGet(UPD_BASE + 'version.json?t=' + now(), 8000, function (t) {
      var info = null; try { info = JSON.parse(t); } catch (e) {}
      var lv = latestOf(info);
      if (!lv || verCmp(lv, VERSION) <= 0) { return; }
      info.version = lv;
      (function ask(n) {
        if (updShown) { return; }
        if (PL.open || popStack.length) { if (n < 120) { setTimeout(function () { ask(n + 1); }, 5000); } return; }
        updShown = true;
        openPop('Hay una versión nueva: ' + lv, [
          { label: 'Instalar ahora', act: function () { closePop(true); downloadUpdate(info); } },
          { label: 'Más tarde', act: function () { closePop(); } }
        ], { sub: (info.notas || 'Mejoras y correcciones') + '   ·   tienes la ' + VERSION });
      }(0));
    }, function () {});
  }
  function checkUpdate() {
    toast('Buscando una versión nueva...', 8000);
    xhrGet(UPD_BASE + 'version.json?t=' + now(), 8000, function (t) {
      var info = null; try { info = JSON.parse(t); } catch (e) {}
      var lv = latestOf(info);
      if (!lv) { toast('No se pudo leer la información de la versión'); return; }
      if (verCmp(lv, VERSION) <= 0) { toast('Ya tienes la versión más reciente (' + VERSION + ')'); return; }
      info.version = lv;
      confirmPop('Nueva versión ' + lv, 'Actualizar ahora', function () { downloadUpdate(info); }, info.notas || '');
    }, function () { toast('Sin conexión con GitHub. Revisa el internet de la TV.'); });
  }
  function downloadUpdate(info) {
    var files = ['body.html', 'app.css', 'qr.js', 'app.js'], pkg = {}, i = 0, bust = '?t=' + now();
    toast('Descargando la versión ' + info.version + '...', 60000);
    function next() {
      if (i >= files.length) {
        if (!pkg['app.js'] || pkg['app.js'].length < 1000) { toast('La descarga llegó incompleta, intenta otra vez'); return; }
        try {
          localStorage.setItem('rt_upd', JSON.stringify({ ver: info.version, files: pkg, at: now() }));
          localStorage.setItem('rt_upd_new', JSON.stringify(info.version));
        } catch (e) { toast('No hay espacio para guardar la actualización'); return; }
        toast('Listo. Reiniciando YarcoTV...', 3000);
        setTimeout(function () { location.reload(); }, 1200);
        return;
      }
      var f = files[i++];
      xhrGet(UPD_BASE + f + bust, 40000, function (t) { pkg[f] = t; next(); }, function () { toast('No se pudo descargar la actualización'); });
    }
    next();
  }

  /* =================== SERVICIO DE VIDEO (dentro de la TV) =================== */
  var PX = { port: 0, ver: 0, ff: '', ffOk: true, why: 'iniciando...', br: null, t0: now(), restarted: false };
  var PX_NEED = 7;
  function pxStart() {
    if (window.RT_PX_TEST) { PX.port = window.RT_PX_TEST; PX.ver = window.RT_PX_VER || PX_NEED; PX.ff = 'listo'; PX.why = ''; return; }
    if (typeof PalmServiceBridge === 'undefined') { PX.why = 'no es una TV'; return; }
    if (PX.br) { try { PX.br.cancel(); } catch (e) {} }
    PX.br = luna(SVC + 'proxy', { subscribe: true }, function (r) {
      if (r && r.returnValue && r.port) {
        PX.port = r.port; PX.ver = r.ver || 0; PX.ff = r.ff || ''; PX.ffOk = !r.ff || /^listo/.test(r.ff); PX.why = '';
        /* Al reinstalar, webOS puede seguir usando el servicio VIEJO. Se le pide reiniciarse una vez. */
        if (PX.ver < PX_NEED && r.canRestart && !PX.restarted) {
          PX.restarted = true; PX.why = 'actualizando el servicio...';
          luna(SVC + 'restart', {}, function () {});
          setTimeout(function () { PX.port = 0; pxStart(); }, 3500);
        }
      } else if (!PX.port) { PX.why = (r && r.errorText) ? r.errorText : 'no disponible'; }
    });
  }
  function PXB() { return 'http://127.0.0.1:' + PX.port; }
  function canFl() { return PX.port && PX.ver >= 6 && PX.ffOk; }

  /* =================== REPRODUCTOR =================== */
  var PL = { open: false }, P = null, v = null;
  var plEl = null;
  function plBuild() {
    if (plEl) { return; }
    plEl = $('player');
    plEl.innerHTML = '<div id="pV"></div><div id="pSub" class="m"></div>' +
      '<div id="pLoad"><div class="plbg"></div><div class="plsh"></div><div class="plin"><div class="plt"></div><div class="pls"></div><div class="spin"></div><div class="plm"></div></div></div>' +
      '<div id="pWait"><div class="spin"></div></div><div id="pOsd"></div>' +
      '<div id="pOv"><div class="ptop"><div class="ptt"></div><div class="pts"></div></div>' +
      '<div class="pbot"><div class="ln pbl" data-k="h"><div class="pbar f"><div class="pbt"><i class="pbf"></i><i class="pbk"></i></div><div class="pbp"></div></div></div>' +
      '<div class="ptimes"><span class="pc"></span><span class="pr"></span></div><div class="ln pbtns" data-k="h"></div></div></div>' +
      '<div id="pLive"><div class="pli"><div class="pllg"></div><div class="plx"><div class="pln"></div><div class="plnow"></div><div class="plnext"></div></div></div><div class="ln pbtns2" data-k="h"></div></div>' +
      '<div id="pChs"><div class="pchh">Canales</div><div class="pchvp"><div class="ln sy pchl" data-k="v" data-mt="300" data-mb="300"></div></div></div>' +
      '<div id="pNext"></div>';
    var bar = plEl.querySelector('.pbar');
    bar.parentNode._nav = function (dir) {
      if (dir === 'l' || dir === 'r') { seekBy(dir === 'l' ? -1 : 1); return true; }
      return false;
    };
    bar._act = function () { if (P && P.sk) { commitSeek(); } else { togglePause(); } };
  }
  function vEvents() {
    v.addEventListener('playing', onPlaying);
    v.addEventListener('waiting', function () { if (P && P.playedOk && !P.loading) { P.waitT = setTimeout(function () { $('pWait').style.display = 'block'; }, 700); } });
    v.addEventListener('timeupdate', function () { if (P) { clearTimeout(P.waitT); $('pWait').style.display = 'none'; if (ovOn) { paintBar(); } } });
    v.addEventListener('error', function () { if (P) { var c = v.error ? v.error.code : 0; plog('error del video ' + c); onFail('error ' + c); } });
    v.addEventListener('ended', onEnded);
    v.addEventListener('loadedmetadata', function () {
      if (!P) { return; }
      if (P.mode === 'dir' && isFinite(v.duration) && v.duration > 0) { P.dur = v.duration; }
      if (P.mode === 'dir' && P.dirSeek > 0) { try { v.currentTime = P.dirSeek; } catch (e) {} P.dirSeek = 0; }
    });
  }
  function newVideo() {
    if (v) { killVideo(); }
    v = document.createElement('video');
    v.setAttribute('preload', 'auto');
    $('pV').appendChild(v);
    vEvents();
  }
  function vplay() { try { var pr = v.play(); if (pr && pr.then) { pr.then(null, function () {}); } } catch (e) {} }
  function killVideo() {
    if (!v) { return; }
    try { v.pause(); } catch (e) {}
    try { v.removeAttribute('src'); v.load(); } catch (e2) {}
    rm(v); v = null;
  }
  function plog(t) { rlog('[player] ' + t); }
  function plOpen() {
    plBuild();
    while (popStack.length) { closePop(true); }
    if (P) { stopTimers(); }
    if (!PL.open) { PL.prev = cur; }
    PL.open = true;
    $('scr').style.display = 'none';
    plEl.style.display = 'block';
    ovHide(true);
    $('pLive').style.display = 'none'; $('pChs').style.display = 'none'; $('pNext').style.display = 'none';
    $('pSub').innerHTML = ''; $('pSub').className = SET.ssz || 'm';
    unfocus();
  }
  function plClose() {
    if (!PL.open) { return; }
    if (P && !P.live && P.playedOk) { savePos(); }
    stopTimers();
    killVideo();
    P = null; PL.open = false;
    plEl.style.display = 'none';
    $('scr').style.display = '';
    var top = topScreen(), back = null;
    if (top && top.show) { try { back = top.show(); } catch (e) {} }
    if (back && !(PL.prev && document.body.contains(PL.prev))) { PL.prev = back; }
    if (sec === 'home' && homeDirty && top && top.name === 'main') { mc.innerHTML = ''; renderHome(true); return; }
    unfocus();
    if (PL.prev && document.body.contains(PL.prev) && visible(PL.prev)) { setFocus(PL.prev, 'mouse'); } else { setFocus(firstIn(layerRoot())); }
    imgSoon();
  }
  function stopTimers() {
    if (!P) { return; }
    clearTimeout(P.wd); clearInterval(P.tk); clearTimeout(P.skT); clearTimeout(P.lcT); clearTimeout(P.infoT); clearInterval(P.subI); clearTimeout(P.subT); clearTimeout(P.waitT); clearTimeout(P.nextT); clearTimeout(P.epgT);
    if (P.infoX) { P.infoX.abort(); }
  }
  function showLoad(t, sub) {
    var L = $('pLoad'); L.style.display = 'block';
    L.querySelector('.plm').textContent = t || 'Cargando...';
    if (sub != null) { L.querySelector('.pls').textContent = sub; }
    $('pWait').style.display = 'none';
  }
  function hideLoad() { $('pLoad').style.display = 'none'; }
  function osd(html) { var o = $('pOsd'); o.innerHTML = html; o.style.display = 'block'; clearTimeout(osd.t); osd.t = setTimeout(function () { o.style.display = 'none'; }, 900); }

  /* ---------- peliculas y episodios ---------- */
  function playItem(it, o) {
    o = o || {};
    plOpen();
    var ser = o.ser || null, key = ser ? 'series:' + ser.id : itKey(it), tr = trkGet(key) || {};
    P = { it: it, ser: ser, sinfo: o.sinfo || null, live: false, key: key, src: streamUrl(it), t0: Math.max(0, o.pos || 0), k: -1, dur: it.dur || 0,
      a: (!ser && tr.ai != null) ? tr.ai : -1, s: tr.sl === 'off' ? -2 : -1, al: tr.al != null ? tr.al : SET.al, sl: tr.sl && tr.sl !== 'off' ? tr.sl : SET.sl,
      fmt: 'mp4', fails: 0, auto: [], cues: [], cueK: {}, subFrom: 0, subKey: '', subBuf: '', tracks: null, playedOk: false };
    if (!ser && tr.si != null && tr.sl !== 'off') { P.s = tr.si; }
    var title = ser ? cleanName(ser.name) : cleanName(it.name);
    var subt = ser ? 'T' + it.s + ':E' + it.e + ' · ' + epTitle(it) : (it.yr ? String(it.yr) : '');
    plEl.querySelector('.ptt').textContent = title; plEl.querySelector('.pts').textContent = subt;
    var L = $('pLoad'), bgu = (ser && ser.backdrop) || it.backdrop || '', bgp = it.icon || (ser && ser.icon) || '';
    L.querySelector('.plbg').style.backgroundImage = bgu ? 'url("' + imgSz(bgu, 'w1280') + '")' : (bgp ? 'url("' + imgSz(bgp, 'w500') + '")' : '');
    L.querySelector('.plbg').className = 'plbg' + (bgu ? '' : ' isp');
    L.querySelector('.plt').textContent = title;
    showLoad('Cargando...', subt);
    buildBtns();
    P.tk = setInterval(tickP, 1000);
    var mode = pickMode();
    if (mode === 'wait') {
      var t0 = now();
      (function w() { if (!P || P.it !== it) { return; } if (PX.port || now() - t0 > 4000 || now() - PX.t0 > 6000) { go(); } else { setTimeout(w, 250); } }());
    } else { go(); }
    function go() { if (!P || P.it !== it) { return; } P.mode = pickMode() === 'fl' ? 'fl' : 'dir'; start(P.t0, 'start'); }
  }
  function pickMode() {
    if (SET.mode === 'dir') { return 'dir'; }
    if (/\.m3u8(\?|$)/i.test(P.src)) { return 'dir'; }
    if (canFl()) { return 'fl'; }
    if (!PX.port && PX.why === 'iniciando...' && typeof PalmServiceBridge !== 'undefined') { return 'wait'; }
    return 'dir';
  }
  function start(T, why) {
    if (!P) { return; }
    clearTimeout(P.wd);
    P.loading = true; P.reqT = T; P.k = -1; P.why = why; P.startAt = now();
    P.lastCT = -1; P.stallN = 0;
    if (why === 'start') { showLoad('Cargando...'); } else if (why === 'seek') { showLoad('Saltando a ' + fmtT(T) + '...'); } else if (why === 'track') { showLoad('Cambiando idioma...'); } else { showLoad('Recuperando la reproducción...'); }
    if (why !== 'start') { $('pLoad').classList.add('dim'); } else { $('pLoad').classList.remove('dim'); }
    newVideo();
    if (P.mode === 'fl') {
      v.src = PXB() + '/fl?u=' + encodeURIComponent(P.src) + '&t=' + Math.floor(T) + '&a=' + P.a + '&s=' + P.s + '&f=' + P.fmt +
        '&al=' + encodeURIComponent(P.al || '') + '&sl=' + encodeURIComponent(P.sl || '');
      plog('rapido desde ' + Math.floor(T) + ' (' + P.fmt + ') a=' + P.a + ' s=' + P.s);
      pollInfo(0);
    } else {
      var direct = !PX.port || /\.m3u8(\?|$)/i.test(P.src) || P.it.url && !/^http:/i.test(P.src);
      v.src = direct ? P.src : PXB() + '/v?u=' + encodeURIComponent(P.src);
      P.dirSeek = T > 1 ? T : 0;
      plog('directo desde ' + Math.floor(T));
    }
    try { v.load(); } catch (e) {}
    vplay();
    var lim = why === 'start' ? 35000 : 45000;
    P.wd = setTimeout(function () { wdCheck(lim); }, lim);
    loadClock();
  }
  /* mientras carga, se muestra cuanto lleva; si el proveedor sigue respondiendo lento se espera un poco mas */
  function loadClock() {
    if (!P || !P.loading) { return; }
    var s = Math.floor((now() - P.startAt) / 1000), m = $('pLoad').querySelector('.plm');
    if (s >= 6) { m.textContent = (P.why === 'seek' ? 'Saltando a ' + fmtT(P.reqT) : 'Cargando') + '...  ' + s + ' s' + (s >= 15 ? '  ·  el servidor está lento' : ''); }
    clearTimeout(P.lcT); P.lcT = setTimeout(loadClock, 1000);
  }
  function wdCheck(lim) {
    if (!P || !P.loading) { return; }
    if (P.mode === 'fl' && now() - P.startAt < 75000) {
      xhrGet(PXB() + '/state', 3000, function (t) {
        var st = null; try { st = JSON.parse(t); } catch (e) {}
        if (P && P.loading && st && st.dataAgo != null && st.dataAgo < 4000) { P.wd = setTimeout(function () { wdCheck(lim); }, 8000); return; }
        onFail('sin video en ' + Math.round((now() - P.startAt) / 1000) + ' s');
      }, function () { onFail('sin respuesta'); });
      return;
    }
    onFail('sin video');
  }
  function onPlaying() {
    if (!P) { return; }
    clearTimeout(P.wd); clearTimeout(P.waitT); $('pWait').style.display = 'none';
    if (P.loading) { plog('reproduciendo en ' + (now() - P.startAt) + ' ms'); }
    P.loading = false; P.playedOk = true; P.fails = 0;
    hideLoad();
    if (P.live) { liveInfo(true); return; }
    if (P.why === 'start' && !P.shownOv) { P.shownOv = true; ovShow(); }
    if (P.mode === 'fl') { pollInfo(0); }
  }
  function autoOk() {
    var t = now(), o = [];
    for (var i = 0; i < P.auto.length; i++) { if (t - P.auto[i] < 60000) { o.push(P.auto[i]); } }
    P.auto = o;
    if (o.length >= 4) { return false; }
    P.auto.push(t); return true;
  }
  function ct() {
    if (!P || !v) { return 0; }
    if (P.live) { return v.currentTime || 0; }
    if (P.mode === 'fl') { return (P.k >= 0 ? P.k : P.reqT) + (v.currentTime || 0); }
    return v.currentTime || 0;
  }
  function onFail(why) {
    if (!P || P.gaveUp) { return; }
    clearTimeout(P.wd);
    plog('falla: ' + why);
    if (P.live) { liveFail(why); return; }
    var T = P.playedOk ? ct() : P.reqT;
    if (!autoOk()) { giveUp(why); return; }
    if (P.mode === 'fl' && P.fmt === 'mp4') { P.fmt = 'ts'; start(T, P.why === 'seek' ? 'seek' : 'retry'); return; }
    if (P.mode === 'fl' && SET.mode !== 'fl' && !/\.m3u8/i.test(P.src)) { P.mode = 'dir'; P.triedDir = true; start(T, 'retry'); return; }
    if (P.mode === 'dir' && !P.triedFl && SET.mode !== 'dir' && canFl()) { P.triedFl = true; P.mode = 'fl'; P.fmt = 'mp4'; start(T, 'retry'); return; }
    giveUp(why);
  }
  function giveUp(why) {
    if (!P) { return; }
    P.gaveUp = true; P.loading = false; clearTimeout(P.wd);
    hideLoad();
    var it = P.it, T = P.playedOk ? ct() : P.reqT;
    openPop('No se pudo reproducir', [
      { label: 'Reintentar', act: function () { closePop(true); if (!P) { return; } P.gaveUp = false; P.auto = []; P.fmt = 'mp4'; P.mode = SET.mode === 'dir' ? 'dir' : (canFl() ? 'fl' : 'dir'); start(T, 'retry'); } },
      { label: 'Probar con el otro reproductor', act: function () { closePop(true); if (!P) { return; } P.gaveUp = false; P.auto = []; P.fmt = 'mp4'; P.mode = P.mode === 'fl' ? 'dir' : 'fl'; if (P.mode === 'fl' && !canFl()) { P.mode = 'dir'; } start(T, 'retry'); } },
      { label: 'Salir', act: function () { closePop(true); plClose(); } }
    ], { sub: 'El servidor no entregó el video (' + why + '). Si pasa con todo, revisa tu conexión o tu servicio.', onClose: function () { if (P && P.gaveUp && !popStack.length) { setTimeout(function () { if (P && P.gaveUp && !popStack.length) { plClose(); } }, 0); } } });
    void it;
  }
  function onEnded() {
    if (!P) { return; }
    if (P.live) { liveFail('terminó'); return; }
    var t = ct(), justSeeked = P.why === 'seek' && now() - P.startAt < 60000;
    if (P.dur > 0 && t < P.dur - 90 && autoOk()) { plog('el video se cortó en ' + Math.floor(t) + ', se retoma'); start(t, 'retry'); return; }
    /* termino justo despues de un salto, o sin saber la duracion: no se da por visto, se pregunta */
    if (P.dur <= 0 || justSeeked) { plog('terminó tras un salto (' + Math.floor(t) + ' s)'); endAsk(); return; }
    finishItem();
  }
  function endAsk() {
    var nx = (P.ser && P.sinfo) ? nextEp(P.sinfo, P.it) : null, back = P.preSeek || 0, rows = [];
    hideLoad(); ovHide(true);
    rows.push({ label: 'Volver a ' + fmtT(back), act: function () { closePop(true); if (P) { P.auto = []; start(back, 'seek'); } } });
    if (nx) { rows.push({ label: 'Ver el siguiente episodio', act: function () { closePop(true); if (P) { savePos(); var ser = P.ser, si = P.sinfo; playItem(nx, { pos: getPos(nx), ser: ser, sinfo: si }); } } }); }
    rows.push({ label: 'Salir', act: function () { closePop(true); plClose(); } });
    openPop('Llegaste al final', rows, { onClose: function () { if (P && !popStack.length && v && v.ended) { setTimeout(function () { if (P && !popStack.length && v && v.ended) { plClose(); } }, 0); } } });
  }
  function finishItem() {
    var it = P.it, ser = P.ser, nx = (ser && P.sinfo) ? nextEp(P.sinfo, it) : null;
    setPos(it, 0);
    cwUpdate(it, ser, P.dur || ct(), P.dur || ct());
    if (nx && SET.next) { showNext(nx); return; }
    plClose();
  }
  function showNext(nx) {
    var box = $('pNext'), n = 10;
    ovHide(true);
    box.innerHTML = '<div class="pnk">Siguiente episodio</div><div class="pnt">' + esc('T' + nx.s + ':E' + nx.e + ' · ' + epTitle(nx)) + '</div><div class="pnc"></div>' +
      '<div class="ln" data-k="h"><div class="btn f pri pn1">' + ico('play') + ' Ver ahora</div><div class="btn f pn2">Salir</div></div>';
    box.style.display = 'block';
    var go = function () { clearTimeout(P.nextT); box.style.display = 'none'; var ser = P.ser, si = P.sinfo; playItem(nx, { pos: getPos(nx), ser: ser, sinfo: si }); };
    box.querySelector('.pn1')._act = go;
    box.querySelector('.pn2')._act = function () { clearTimeout(P.nextT); plClose(); };
    setFocus(box.querySelector('.pn1'));
    (function cd() { if (!P || box.style.display === 'none') { return; } box.querySelector('.pnc').textContent = 'Empieza en ' + n + ' s'; if (n-- <= 0) { go(); return; } P.nextT = setTimeout(cd, 1000); }());
  }
  function savePos() {
    if (!P || P.live || !P.playedOk) { return; }
    var t = ct();
    if (P.dur > 0 && t > P.dur - 30) { return; }
    setPos(P.it, t);
    cwUpdate(P.it, P.ser, t, P.dur);
  }
  /* cada segundo: progreso, deteccion de congelamiento, guardado */
  function tickP() {
    if (!P || !v) { return; }
    P.n = (P.n || 0) + 1;
    if (P.live) { if (P.n % 30 === 0 && ovLiveOn) { liveInfo(false); } }
    if (!P.loading && P.playedOk && !v.paused && !P.sk) {
      if (v.currentTime === P.lastCT) { P.stallN++; } else { P.stallN = 0; P.lastCT = v.currentTime; }
      if (P.stallN >= 15) {
        P.stallN = 0;
        if (autoOk()) { plog('congelado 15 s, se recupera'); if (P.live) { playLive(P.it, P.list, P.idx, true); } else { start(ct(), 'retry'); } }
        else { giveUp('el video se congela'); }
        return;
      }
    }
    if (!P.live && P.playedOk && P.n % 10 === 0 && !v.paused) { savePos(); }
    if (ovOn) { paintBar(); paintClock(); }
  }
  /* info del relay: donde empieza de verdad el video (para el tiempo y los subtitulos) y las pistas */
  function pollInfo(n) {
    clearTimeout(P.infoT);
    if (!P || P.mode !== 'fl') { return; }
    var p0 = P;
    if (P.infoX) { P.infoX.abort(); }
    P.infoX = jget(PXB() + '/flinfo?u=' + encodeURIComponent(P.src), 4000, function (d) {
      if (P !== p0) { return; }
      if (d.dur > 0) { P.dur = d.dur; }
      if (d.audios && d.audios.length) { P.tracks = { audios: d.audios, subs: d.subs || [] }; }
      if (PX.ver < 7) { P.k = P.reqT; }
      else if (d.t === Math.floor(P.reqT) && d.start >= 0) {
        P.k = d.start;
        if (d.a != null) { P.aCur = d.a; }
        if (d.s != null) { if (P.s !== -2) { P.sCur = d.s; } }
        subStart();
      }
      if ((P.k < 0 || !P.tracks) && n < 40) { P.infoT = setTimeout(function () { pollInfo(n + 1); }, P.loading ? 700 : 1500); }
    }, function () { if (P === p0 && n < 40) { P.infoT = setTimeout(function () { pollInfo(n + 1); }, 1500); } });
  }

  /* ---------- saltar (adelantar / retroceder) ---------- */
  /* Al mantener presionado, el control repite la tecla muy rapido: se toma un paso cada 150 ms
     y el salto nunca llega al final del capitulo (si no, la TV lo da por terminado). */
  function seekMax() { return P.dur > 0 ? Math.max(0, P.dur - 20) : P.sk.from + 900; }
  function seekBy(dir) {
    if (!P || P.live || !P.playedOk) { return; }
    var t = now();
    if (P.sk && t - P.sk.last < 150) { return; }
    if (!P.sk) { P.sk = { to: ct(), from: ct(), n: 0, last: 0 }; }
    P.sk.n = (t - P.sk.last < 700) ? P.sk.n + 1 : 0; P.sk.last = t;
    var n = P.sk.n, step = n < 6 ? 10 : n < 14 ? 30 : 60;
    var max = seekMax();
    P.sk.to = Math.max(0, Math.min(max, P.sk.to + dir * step));
    ovShow(true);
    paintBar();
    var d = Math.round(P.sk.to - ct());
    osd('<span class="osdt">' + (d >= 0 ? '+' : '−') + fmtT(Math.abs(d)) + '</span>');
    clearTimeout(P.skT); P.skT = setTimeout(commitSeek, 900);
  }
  function commitSeek() {
    if (!P || !P.sk) { return; }
    clearTimeout(P.skT);
    var T = P.sk.to; P.sk = null;
    if (Math.abs(T - ct()) < 2) { paintBar(); return; }
    P.preSeek = ct();
    plog('salto a ' + Math.floor(T));
    if (P.mode === 'fl') { start(T, 'seek'); return; }
    P.loading = true; P.startAt = now(); P.reqT = T; P.why = 'seek';
    showLoad('Saltando a ' + fmtT(T) + '...'); $('pLoad').classList.add('dim');
    try { v.currentTime = T; } catch (e) {}
    var once = function () { v.removeEventListener('seeked', once); if (P && P.loading) { P.loading = false; clearTimeout(P.wd); hideLoad(); } };
    v.addEventListener('seeked', once);
    clearTimeout(P.wd); P.wd = setTimeout(function () { if (P && P.loading) { onFail('el salto no cargó'); } }, 30000);
    loadClock();
  }
  function togglePause() {
    if (!P || !v) { return; }
    if (v.paused) { vplay(); osd(ico('play')); } else { try { v.pause(); } catch (e2) {} osd(ico('pause')); savePos(); }
    paintBtns();
  }

  /* ---------- controles en pantalla ---------- */
  var ovOn = false, ovT = null, ovLiveOn = false;
  function ovShow(barFocus) {
    if (!P) { return; }
    if (P.live) { liveOv(); return; }
    var o = $('pOv');
    if (!ovOn) { o.style.display = 'block'; ovOn = true; paintBtns(); plEl.classList.add('ov'); }
    paintBar(); paintClock();
    if (barFocus || !cur || !o.contains(cur)) { setFocus(o.querySelector('.pbar')); }
    ovKeep();
  }
  function ovKeep() { clearTimeout(ovT); ovT = setTimeout(function () { if (P && v && !v.paused && !P.sk && !popStack.length) { ovHide(); } else { ovKeep(); } }, 5000); }
  function ovHide(quick) {
    clearTimeout(ovT); ovOn = false; ovLiveOn = false; if (plEl) { plEl.classList.remove('ov'); }
    $('pOv').style.display = 'none'; $('pLive').style.display = 'none';
    unfocus();
    void quick;
  }
  function buildBtns() {
    var b = plEl.querySelector('.pbtns'); b.innerHTML = '';
    var pp = btn(ico('pause'), togglePause, 'pp'); b.appendChild(pp);
    b.appendChild(btn(ico('back10'), function () { seekBy(-1); }, 'ib'));
    b.appendChild(btn(ico('fwd10'), function () { seekBy(1); }, 'ib'));
    b.appendChild(btn(ico('lang') + ' Audio y subtítulos', openTracks));
    if (P.ser) {
      b.appendChild(btn(ico('next') + ' Siguiente episodio', function () {
        var nx = P.sinfo ? nextEp(P.sinfo, P.it) : null;
        if (!nx) { toast('Es el último episodio'); return; }
        savePos(); var ser = P.ser, si = P.sinfo; playItem(nx, { pos: getPos(nx), ser: ser, sinfo: si });
      }));
    }
    b.appendChild(btn(ico('restart') + ' Desde el inicio', function () { if (P) { P.sk = { to: 0 }; commitSeek(); } }));
  }
  function paintBtns() { var pp = plEl.querySelector('.pp'); if (pp && v) { pp.innerHTML = v.paused ? ico('play') : ico('pause'); } }
  function paintBar() {
    if (!P || P.live) { return; }
    var t = P.sk ? P.sk.to : ct(), d = P.dur || 0, pc = d > 0 ? Math.min(100, t * 100 / d) : 0;
    plEl.querySelector('.pbf').style.width = pc + '%';
    plEl.querySelector('.pbk').style.left = pc + '%';
    var pr = plEl.querySelector('.pbp');
    if (P.sk) { pr.style.display = 'block'; pr.style.left = pc + '%'; pr.textContent = fmtT(t); } else { pr.style.display = 'none'; }
    plEl.querySelector('.pc').textContent = fmtT(t);
    plEl.querySelector('.pr').textContent = d > 0 ? '−' + fmtT(d - t) : '';
  }
  function paintClock() { var d = new Date(), h = d.getHours(), m = d.getMinutes(); plEl.querySelector('.pts').setAttribute('data-c', (h % 12 || 12) + ':' + (m < 10 ? '0' : '') + m); }

  /* ---------- audio y subtitulos ---------- */
  function openTracks() {
    if (!P) { return; }
    if (P.mode !== 'fl') {
      openPop('Audio y subtítulos', [
        { label: 'Usar el reproductor rápido (todos los idiomas y subtítulos)', act: function () { closePop(true); if (!canFl()) { toast('El reproductor rápido no está disponible en esta TV'); return; } P.mode = 'fl'; P.fmt = 'mp4'; start(ct(), 'track'); } },
        { label: 'Cerrar', act: function () { closePop(); } }
      ], { sub: 'El reproductor directo de la TV no permite elegir el idioma ni los subtítulos.' });
      return;
    }
    if (!P.tracks) { toast('Leyendo los idiomas del video...'); pollInfo(0); return; }
    var A = P.tracks.audios, S = P.tracks.subs, rows = [{ head: 'Audio' }], i, ca = P.aCur != null && P.aCur >= 0 ? P.aCur : (P.a >= 0 ? P.a : 0), cs = P.s === -2 ? -2 : (P.sCur != null ? P.sCur : P.s);
    for (i = 0; i < A.length; i++) {
      (function (k) { rows.push({ label: trackLabel(A[k], k, 'a'), sel: k === ca, act: function () { closePop(true); if (k === ca) { return; } setAudio(k); } }); }(i));
    }
    rows.push({ head: 'Subtítulos' });
    rows.push({ label: 'Desactivados', sel: cs < 0, act: function () { closePop(true); setSub(-2); } });
    for (i = 0; i < S.length; i++) {
      (function (k) {
        var ok = S[k].text;
        rows.push({ label: trackLabel(S[k], k, 's'), value: ok ? null : 'no compatible', dis: !ok, sel: k === cs, act: function () { if (!ok) { toast('Esos subtítulos son imágenes y la TV no los puede mostrar'); return; } closePop(true); if (k !== cs) { setSub(k); } } });
      }(i));
    }
    if (!S.length) { rows.push({ label: 'Este video no trae subtítulos', dis: true }); }
    rows.push({ head: 'Tamaño de los subtítulos' });
    for (i = 0; i < SZ_OPTS.length; i++) {
      (function (o) { rows.push({ label: o[1], sel: SET.ssz === o[0], act: function () { SET.ssz = o[0]; saveSet(); $('pSub').className = o[0]; closePop(true); } }); }(SZ_OPTS[i]));
    }
    openPop('Audio y subtítulos', rows, { cls: 'side' });
  }
  function rememberTracks() {
    var A = P.tracks ? P.tracks.audios : [], S = P.tracks ? P.tracks.subs : [], o = trkGet(P.key) || {};
    if (P.a >= 0 && A[P.a]) { o.al = A[P.a].lang || ''; if (!P.ser) { o.ai = P.a; } }
    if (P.s === -2) { o.sl = 'off'; delete o.si; } else if (P.s >= 0 && S[P.s]) { o.sl = S[P.s].lang || ''; if (!P.ser) { o.si = P.s; } }
    trkSet(P.key, o);
  }
  function setAudio(k) { P.a = k; P.al = (P.tracks.audios[k] && P.tracks.audios[k].lang) || ''; if (P.s === -1 && P.sCur >= 0) { P.s = P.sCur; } rememberTracks(); start(ct(), 'track'); }
  function setSub(k) {
    if (P.a === -1 && P.aCur >= 0) { P.a = P.aCur; }
    if (k === -2) { P.s = -2; P.sCur = -2; rememberTracks(); $('pSub').innerHTML = ''; clearInterval(P.subI); toast('Subtítulos desactivados'); return; }
    P.s = k; P.cues = []; P.cueK = {}; P.sl = (P.tracks.subs[k] && P.tracks.subs[k].lang) || ''; rememberTracks();
    start(ct(), 'track');
  }
  /* subtitulos: se leen del relay (WebVTT, hora real del archivo) y se dibujan sobre el video */
  function subStart() {
    clearInterval(P.subI); clearTimeout(P.subT);
    if (P.s === -2 || P.sCur == null || P.sCur < 0) { $('pSub').innerHTML = ''; return; }
    subFetch();
    P.subI = setInterval(subPaint, 250);
  }
  function subFetch() {
    if (!P || P.mode !== 'fl' || P.sCur < 0 || P.s === -2) { return; }
    var p0 = P, from = P.subFrom;
    jget(PXB() + '/flsub?u=' + encodeURIComponent(P.src) + '&from=' + from, 4000, function (d) {
      if (P !== p0) { return; }
      var key = d.t + ':' + d.s;
      if (key !== P.subKey) { P.subKey = key; P.subBuf = ''; P.subFrom = 0; if (from > 0) { P.subT = setTimeout(subFetch, 50); return; } }
      if (d.vtt) { subParse(d.vtt); }
      P.subFrom = d.len || 0;
      P.subT = setTimeout(subFetch, 1500);
    }, function () { if (P === p0) { P.subT = setTimeout(subFetch, 2500); } });
  }
  function vttT(s) { var m = /(?:(\d+):)?(\d+):(\d+)[.,](\d+)/.exec(s); if (!m) { return -1; } return (+(m[1] || 0)) * 3600 + (+m[2]) * 60 + (+m[3]) + (+m[4]) / 1000; }
  function subParse(txt) {
    var all = (P.subBuf + txt).replace(/\r/g, ''), cut = all.lastIndexOf('\n\n');
    if (cut < 0) { P.subBuf = all; return; }
    P.subBuf = all.slice(cut + 2);
    var blocks = all.slice(0, cut).split(/\n\n+/), added = false;
    for (var i = 0; i < blocks.length; i++) {
      var L = blocks[i].split('\n'), j = 0;
      while (j < L.length && L[j].indexOf('-->') < 0) { j++; }
      if (j >= L.length) { continue; }
      var tm = L[j].split('-->'), st = vttT(tm[0]), en = vttT(tm[1]), tx = L.slice(j + 1).join('\n');
      if (st < 0 || en <= st || !trim(tx)) { continue; }
      var k = Math.round(st * 10) + '|' + tx;
      if (P.cueK[k]) { continue; }
      P.cueK[k] = 1; P.cues.push({ st: st, en: en, tx: cueHtml(tx) }); added = true;
    }
    if (added) { P.cues.sort(function (a, b) { return a.st - b.st; }); if (P.cues.length > 4000) { P.cues = P.cues.slice(-3000); } }
  }
  function cueHtml(t) {
    t = t.replace(/\{\\[^}]*\}/g, '').replace(/<(?!\/?(i|b|u)>)[^>]*>/g, '');
    return esc(t).replace(/&lt;(\/?)(i|b|u)&gt;/g, '<$1$2>').replace(/\n/g, '<br>');
  }
  function subPaint() {
    if (!P || !v) { return; }
    var e = $('pSub');
    if (P.s === -2 || P.loading || P.k < 0) { if (e.innerHTML) { e.innerHTML = ''; } return; }
    var t = ct(), out = '', c = P.cues, lo = 0, hi = c.length - 1;
    while (lo < hi) { var mid = (lo + hi + 1) >> 1; if (c[mid].st <= t) { lo = mid; } else { hi = mid - 1; } }
    for (var i = Math.max(0, lo - 6); i <= lo && i < c.length; i++) { if (c[i].st <= t && c[i].en > t) { out += (out ? '<br>' : '') + c[i].tx; } }
    out = out ? '<span>' + out + '</span>' : '';
    if (e.innerHTML !== out) { e.innerHTML = out; }
  }

  /* =================== TV EN VIVO =================== */
  function playLive(it, list, idx, again) {
    if (!PL.open) { plOpen(); }
    if (P) { stopTimers(); }
    var keepFmt = again && P ? P.fmtLive : null;
    P = { it: it, live: true, list: list || [it], idx: idx || 0, playedOk: false, auto: (again && P) ? P.auto : [], fmtLive: keepFmt || (SET.live === 'ts' ? 'ts' : 'm3u8') };
    var u = streamUrl(it);
    if (!it.url) { u = u.replace(/\.(m3u8|ts)$/, '.' + P.fmtLive); }
    P.src = u;
    var L = $('pLoad');
    L.querySelector('.plbg').style.backgroundImage = ''; L.querySelector('.plt').textContent = cleanName(it.name); L.querySelector('.pls').textContent = '';
    showLoad('Sintonizando...'); $('pLoad').classList.remove('dim');
    P.loading = true; P.startAt = now();
    newVideo();
    v.src = u; try { v.load(); } catch (e) {} vplay();
    P.tk = setInterval(tickP, 1000);
    P.wd = setTimeout(function () { if (P && P.loading) { liveFail('sin señal'); } }, 20000);
    loadClock();
    liveOv();
    if (!again) { addRecentLive(it); }
  }
  function addRecentLive() {}
  function liveFail(why) {
    if (!P) { return; }
    clearTimeout(P.wd);
    if (!P.it.url && !P.triedOther && !P.playedOk) {
      P.triedOther = true; P.fmtLive = P.fmtLive === 'ts' ? 'm3u8' : 'ts';
      var it = P.it, l = P.list, i = P.idx, au = P.auto;
      stopTimers(); P = { it: it, list: l, idx: i, auto: au, fmtLive: P.fmtLive, live: true };
      playLive(it, l, i, true); P.triedOther = true; return;
    }
    if (P.playedOk && autoOk()) { playLive(P.it, P.list, P.idx, true); return; }
    hideLoad();
    openPop('El canal no responde', [
      { label: 'Reintentar', act: function () { closePop(true); if (P) { P.auto = []; playLive(P.it, P.list, P.idx, true); } } },
      { label: 'Ver la lista de canales', act: function () { closePop(true); openChList(); } },
      { label: 'Salir', act: function () { closePop(true); plClose(); } }
    ], { sub: 'Puede estar caído en tu servicio (' + why + '). En Ajustes puedes probar el otro formato (HLS / TS).' });
  }
  function chStep(d) {
    if (!P || !P.live || P.list.length < 2) { return; }
    var i = (P.idx + d + P.list.length) % P.list.length;
    playLive(P.list[i], P.list, i);
  }
  function liveOv() {
    var o = $('pLive'); o.style.display = 'block'; ovLiveOn = true; ovOn = false;
    $('pOv').style.display = 'none';
    var it = P.it, b = o.querySelector('.pbtns2');
    o.querySelector('.pln').textContent = (P.list.length > 1 ? (P.idx + 1) + '  ' : '') + cleanName(it.name);
    o.querySelector('.pllg').style.backgroundImage = it.icon ? 'url("' + it.icon + '")' : '';
    b.innerHTML = '';
    b.appendChild(btn(ico('list') + ' Canales', openChList));
    var fb = btn((isFav(it) >= 0 ? '★' : '☆') + ' Mi lista', function () { toggleFav(it); fb.innerHTML = (isFav(it) >= 0 ? '★' : '☆') + ' Mi lista'; });
    b.appendChild(fb);
    liveInfo(false);
    clearTimeout(ovT); ovT = setTimeout(function () { if (!popStack.length && $('pChs').style.display !== 'block' && cur && o.contains(cur) === false) { ovHide(); } else if (!popStack.length && $('pChs').style.display !== 'block') { ovHide(); } }, 6000);
  }
  function liveInfo(showIt) {
    if (!P || !P.live) { return; }
    var o = $('pLive'), it = P.it;
    epgShort(it, function (l) {
      if (!P || P.it !== it) { return; }
      var n = l[0], x = l[1];
      o.querySelector('.plnow').innerHTML = n ? '<b>Ahora</b> ' + (n.st ? esc(hm(n.st) + ' – ' + hm(n.en)) + '  ' : '') + esc(n.title) : '';
      o.querySelector('.plnext').innerHTML = x ? '<b>Después</b> ' + (x.st ? esc(hm(x.st)) + '  ' : '') + esc(x.title) : '';
    });
    if (showIt && !ovLiveOn) { liveOv(); }
  }
  function openChList() {
    var box = $('pChs'), l = box.querySelector('.pchl');
    ovHide(true);
    box.style.display = 'block';
    l.innerHTML = ''; l._y = 0;
    var sel = null;
    for (var i = 0; i < P.list.length && i < 1500; i++) {
      (function (it, k) {
        var r = mk('div', 'chi f', '<span class="chn">' + (k + 1) + '</span><span class="chlg"' + (it.icon ? ' style="background-image:url(&quot;' + esc(it.icon) + '&quot;)"' : '') + '></span><span class="cht">' + esc(cleanName(it.name)) + '</span>');
        r._act = function () { box.style.display = 'none'; if (k !== P.idx) { playLive(it, P.list, k); } else { liveOv(); } };
        l.appendChild(r);
        if (k === P.idx) { sel = r; }
      }(P.list[i], i));
    }
    setFocus(sel || l.firstChild);
  }

  /* ---------- teclas dentro del reproductor ---------- */
  function playerKey(k) {
    if (!P) { if (k === 'back') { plClose(); } return; }
    var nextOn = $('pNext').style.display === 'block', chOn = $('pChs').style.display === 'block';
    if (nextOn) {
      if (k === 'back') { clearTimeout(P.nextT); plClose(); return; }
      if (k === 'ok') { if (cur && cur._act) { cur._act(); } return; }
      if (k === 'l' || k === 'r') { move(k); } return;
    }
    if (P.live) {
      if (chOn) {
        if (k === 'back') { $('pChs').style.display = 'none'; liveOv(); return; }
        if (k === 'ok') { if (cur && cur._act) { cur._act(); } return; }
        if (k === 'u' || k === 'd') { move(k); } return;
      }
      if (k === 'back') { if (ovLiveOn && cur) { ovHide(); return; } plClose(); return; }
      if (k === 'chup') { chStep(1); return; } if (k === 'chdn') { chStep(-1); return; }
      if (k === 'stop') { plClose(); return; }
      if (ovLiveOn && cur && $('pLive').contains(cur)) {
        if (k === 'ok') { cur._act(); return; }
        if (k === 'l' || k === 'r') { move(k); liveKeep(); return; }
        if (k === 'u') { ovHide(); return; }
        return;
      }
      if (k === 'u') { chStep(1); return; } if (k === 'd') { chStep(-1); return; }
      if (k === 'ok') { openChList(); return; }
      if (k === 'l' || k === 'r' || k === 'red' || k === 'green' || k === 'yellow' || k === 'blue') { liveOv(); setFocus($('pLive').querySelector('.f')); liveKeep(); return; }
      return;
    }
    if (k === 'play') { if (v && v.paused) { togglePause(); } return; }
    if (k === 'pause') { if (v && !v.paused) { togglePause(); } ovShow(); return; }
    if (k === 'playpause') { togglePause(); return; }
    if ((k === 'ff' || k === 'rw') && !P.playedOk) { return; }
    if (k === 'ff') { seekBy(1); if (P.sk) { P.sk.to = Math.min(seekMax(), P.sk.to + 20); } paintBar(); return; }
    if (k === 'rw') { seekBy(-1); if (P.sk) { P.sk.to = Math.max(0, P.sk.to - 20); } paintBar(); return; }
    if (k === 'stop') { plClose(); return; }
    if (k === 'red' || k === 'green' || k === 'yellow' || k === 'blue') { openTracks(); return; }
    if (!ovOn) {
      if (k === 'back') { plClose(); return; }
      if (k === 'l') { seekBy(-1); return; } if (k === 'r') { seekBy(1); return; }
      if (k === 'ok') { togglePause(); ovShow(); return; }
      if (k === 'u' || k === 'd') { ovShow(); if (k === 'd') { setFocus(plEl.querySelector('.pbtns .f')); } return; }
      return;
    }
    ovKeep();
    if (k === 'back') { if (P.sk) { P.sk = null; clearTimeout(P.skT); paintBar(); return; } ovHide(); return; }
    if (k === 'ok') { if (cur && cur._act) { cur._act(); } return; }
    if (k === 'u' && cur && hasC(cur, 'pbar')) { ovHide(); return; }
    move(k);
  }
  function liveKeep() { clearTimeout(ovT); ovT = setTimeout(function () { if (!popStack.length && $('pChs').style.display !== 'block') { ovHide(); } }, 6000); }

  /* =================== TECLAS, PUNTERO Y ARRANQUE =================== */
  var KEYS = { 13: 'ok', 37: 'l', 38: 'u', 39: 'r', 40: 'd', 461: 'back', 8: 'back', 27: 'back', 403: 'red', 404: 'green', 405: 'yellow', 406: 'blue',
    415: 'play', 19: 'pause', 413: 'stop', 417: 'ff', 412: 'rw', 33: 'chup', 34: 'chdn', 179: 'playpause', 10252: 'playpause' };
  var lastK = 0, lastKT = 0;
  function onKey(e) {
    var k = KEYS[e.keyCode];
    if (!k) { return; }
    /* tecla mantenida: en menus se toma como maximo un paso cada 110 ms para que la TV no se atore */
    var t = now();
    if ((k === 'l' || k === 'r' || k === 'u' || k === 'd') && k === lastK && t - lastKT < 110 && !(PL.open && !popStack.length)) { e.preventDefault(); return; }
    lastK = k; lastKT = t;
    var ae = document.activeElement;
    if (ae && ae.tagName === 'INPUT') {
      if (k === 'l' || k === 'r') { return; }
      e.preventDefault();
      ae.blur();
      if (k === 'back') { return; }
      if (k === 'ok') { move('d'); return; }
      if (k === 'u' || k === 'd') { move(k); }
      return;
    }
    e.preventDefault();
    if (popStack.length) {
      if (k === 'back') { closePop(); return; }
      if (k === 'ok') { if (cur && cur._act && !hasC(cur, 'dis')) { cur._act(); } else if (cur && hasC(cur, 'dis') && cur._act) { cur._act(); } return; }
      if (k === 'l' || k === 'r' || k === 'u' || k === 'd') { move(k); }
      return;
    }
    if (PL.open) { playerKey(k); return; }
    var top = topScreen();
    if (top && top.key && top.key(k) === true) { return; }
    if (k === 'back') { if (top && top.back) { top.back(); } else if (stack.length > 1) { popScreen(); } return; }
    if (k === 'ok') { if (cur && cur._act) { cur._act(); } return; }
    if (k === 'red' || k === 'yellow' || k === 'green' || k === 'blue') { if (cur && cur._menu) { cur._menu(); } else if (cur && cur._it && cur._it.t !== 'episode') { itemMenu(cur._it); } return; }
    if (k === 'l' || k === 'r' || k === 'u' || k === 'd') { move(k); }
  }
  function itemMenu(it) {
    var f = isFav(it) >= 0;
    openPop(cleanName(it.name), [
      { label: it.t === 'live' ? 'Ver canal' : 'Abrir', act: function () { closePop(true); openItem(it); } },
      { label: f ? 'Quitar de Mi lista' : 'Agregar a Mi lista', act: function () { closePop(); toggleFav(it); } }
    ]);
  }
  /* Magic Remote: el puntero enfoca lo que toca y el clic lo abre */
  function fOf(t) { while (t && t !== document.body) { if (hasC(t, 'f')) { return t; } t = t.parentNode; } return null; }
  function onOver(e) {
    var f = fOf(e.target);
    if (!f || f === cur || hasC(f, 'off')) { return; }
    if (!layerRoot().contains(f)) { return; }
    setFocus(f, 'mouse');
    if (PL.open && ovOn) { ovKeep(); }
  }
  function onClick(e) {
    var f = fOf(e.target);
    if (PL.open && !popStack.length && !f) { if (P && !P.live) { if (ovOn) { ovHide(); } else { ovShow(); } } else if (P) { liveOv(); } return; }
    if (!f || !layerRoot().contains(f)) { return; }
    if (f.tagName === 'INPUT') { f.focus(); return; }
    setFocus(f, 'mouse');
    if (f._act) { f._act(); }
  }
  var wheelT = 0;
  function onWheel(e) {
    var t = now(); if (t - wheelT < 160) { return; } wheelT = t;
    if (PL.open && !popStack.length) { return; }
    move((e.deltaY || -e.wheelDelta || 0) > 0 ? 'd' : 'u');
  }

  function boot() {
    fit();
    window.addEventListener('resize', fit);
    document.addEventListener('keydown', onKey, false);
    document.addEventListener('mouseover', onOver, false);
    document.addEventListener('click', onClick, false);
    document.addEventListener('mousewheel', onWheel, false);
    document.addEventListener('wheel', onWheel, false);
    document.addEventListener('visibilitychange', function () { if (document.hidden && PL.open) { plClose(); } }, false);
    document.addEventListener('webkitvisibilitychange', function () { if (document.webkitHidden && PL.open) { plClose(); } }, false);
    loadProfiles();
    pxStart();
    if (!LS.get('y2_set', null)) {
      var oa = LS.get('rt_lang', null);
      if (oa === 'eng') { SET.al = 'eng,en'; }
      saveSet();
    }
    var last = LS.get('y2_last', null), i;
    if (last && last.k === 'x') { for (i = 0; i < accts.length; i++) { if (accts[i].host === last.host && accts[i].user === last.user) { connectX(accts[i]); return; } } }
    if (last && last.k === 'm') { for (i = 0; i < m3uLists.length; i++) { if (m3uLists[i].url === last.url) { connectM(m3uLists[i]); return; } } }
    if (!last && accts.length) { connectX(accts[0]); return; }
    showLogin();
  }
  boot();
}());
