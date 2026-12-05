// Release Picker in Jellyfin's web client (admins only): search results, release picker, Requests view.
(function () {
  'use strict';

  var FR = /^fr/i.test(document.documentElement.getAttribute('lang') || navigator.language || '');
  var WORDS = {
    requests: ['Requests', 'Demandes'], close: ['Close', 'Fermer'], find: ['Find releases', 'Chercher les versions'],
    again: ['Search again', 'Relancer la recherche'], searching: ['Searching Radarr…', 'Recherche Radarr…'],
    asking: ['Adding to Radarr and asking your indexers. This can take a minute…', 'Ajout à Radarr et interrogation des indexeurs. Cela peut prendre une minute…'],
    none: ['No releases found.', 'Aucune version trouvée.'], noMovies: ['Radarr found no movies.', 'Radarr ne trouve aucun film.'],
    hasFile: ['Radarr already has a file for this movie.', 'Radarr a déjà un fichier pour ce film.'],
    row: ['Download with Radarr', 'Télécharger avec Radarr'], inRadarr: ['In Radarr', 'Dans Radarr'],
    download: ['Download', 'Télécharger'], anyway: ['Download anyway', 'Télécharger quand même'],
    confirm: ['Confirm', 'Confirmer'], sending: ['Sending…', 'Envoi…'], sent: ['Sent', 'Envoyé'], sentTo: ['Sent to download client', 'Envoyé au client de téléchargement'],
    sort: ['Sort by', 'Trier par'], best: ['Best match', 'Meilleur choix'], french: ['French first', 'Français d’abord'],
    small: ['Smallest first', 'Plus petits'], large: ['Largest first', 'Plus gros'], seeders: ['Most seeders', 'Plus de sources'], newest: ['Newest', 'Plus récents'],
    hideJunk: ['Hide CAM, disc, 3D', 'Masquer CAM, disque, 3D'], accepted: ['Accepted only', 'Acceptées seulement'],
    anySize: ['Any size', 'Toute taille'], filter: ['Filter by name', 'Filtrer par nom'], releases: ['releases', 'versions'],
    more: ['Show more', 'Afficher plus'], reset: ['Reset filters', 'Réinitialiser les filtres'], noMatch: ['Nothing matches these filters.', 'Rien ne correspond à ces filtres.'],
    closest: ['Closest match', 'Le plus proche'], rejected: ['Rejected by Radarr', 'Refusée par Radarr'],
    banner: ['rejected by your Radarr profile. Main reasons:', 'refusées par votre profil Radarr. Raisons principales :'],
    seed: ['seeders', 'sources'], days: ['days old', 'jours'], size: ['GB', 'Go'],
    attention: ['Needs attention', 'À vérifier'], progress: ['In progress', 'En cours'], waiting: ['Waiting for a release', 'Version à choisir'], done: ['Downloaded', 'Terminés'],
    queued: ['Queued', 'En file'], paused: ['Paused', 'En pause'], downloading: ['Downloading', 'Téléchargement'], importing: ['Importing', 'Importation'],
    downloaded: ['Downloaded', 'Téléchargé'], left: ['left', 'restant'], history: ['History', 'Historique'], noHistory: ['No history yet.', 'Aucun historique.'],
    empty: ['Nothing requested yet. Search a movie and choose a release.', 'Aucune demande. Cherchez un film et choisissez une version.'],
    choose: ['Choose release', 'Choisir une version'], other: ['Another version', 'Autre version'], remove: ['Remove from list', 'Retirer de la liste'],
    open: ['Find in Jellyfin', 'Voir dans Jellyfin'], refresh: ['Refresh', 'Actualiser'], updated: ['Updated', 'Mis à jour'],
    loadError: ['Could not load. Check the Release Picker settings.', 'Chargement impossible. Vérifiez les réglages de Release Picker.'],
    failed: ['Request failed. Check Radarr before retrying.', 'La requête a échoué. Vérifiez Radarr avant de réessayer.'],
    grabbed: ['Sent to download client', 'Envoyé au client'], imported: ['Imported', 'Importé'], downloadFailed: ['Download failed', 'Échec du téléchargement'],
    stillOpen: ['This request is still open.', 'Cette demande est toujours ouverte.'],
    ignored: ['Download ignored', 'Téléchargement ignoré'], deleted: ['File deleted', 'Fichier supprimé'], renamed: ['File renamed', 'Fichier renommé']
  };
  function t(key) { return WORDS[key] ? WORDS[key][FR ? 1 : 0] : key; }

  function el(tag, text, parent, className) {
    var node = document.createElement(tag);
    if (text !== undefined && text !== null) node.textContent = text;
    if (className) node.className = className;
    if (parent) parent.appendChild(node);
    return node;
  }
  // Styled by class only: Jellyfin's custom-element polyfill rejects createElement's { is } option.
  function button(label, parent, click, extra) {
    var b = el('button', null, parent, 'raised emby-button ' + (extra || ''));
    b.type = 'button';
    el('span', label, b);
    b.addEventListener('click', function () { click(b); });
    return b;
  }
  function icon(name, parent) {
    var node = el('span', null, parent, 'material-icons ' + name);
    node.setAttribute('aria-hidden', 'true');
    return node;
  }
  function stored(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch (e) { return fallback; }
  }
  function gigabytes(bytes) {
    return (bytes / 1073741824).toLocaleString(FR ? 'fr-FR' : 'en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2 }) + ' ' + t('size');
  }
  function api(path, body) {
    var options = { url: ApiClient.getUrl('ReleasePicker/' + path), type: body ? 'POST' : 'GET', dataType: 'json' };
    if (body) { options.data = JSON.stringify(body); options.contentType = 'application/json'; }
    return ApiClient.ajax(options).catch(function (response) {
      if (!response || !response.json) throw new Error(t('failed'));
      return response.json().then(
        function (data) { throw new Error(data.error || t('failed')); },
        function () { throw new Error(t('failed')); });
    });
  }
  var admins = {};
  function isAdmin() {
    var id = window.ApiClient && ApiClient.getCurrentUserId && ApiClient.getCurrentUserId();
    if (!id) return Promise.resolve(false);
    if (!admins[id]) {
      admins[id] = ApiClient.getCurrentUser().then(
        function (user) { return Boolean(user.Policy && user.Policy.IsAdministrator); },
        function () { delete admins[id]; return false; });
    }
    return admins[id];
  }

  // A poster when there is one, otherwise the film icon.
  function poster(src, parent) {
    if (!src) return icon('movie', parent);
    var img = el('img', null, parent, 'rp-poster');
    img.alt = '';
    img.loading = 'lazy';
    img.onerror = function () { img.remove(); };
    img.src = src;
    return img;
  }

  var css = el('style', [
    '.rp-overlay{position:fixed;inset:0;z-index:1200;background:rgba(0,0,0,.75);display:flex;align-items:center;justify-content:center}',
    '.rp-box.dialog{display:flex;flex-direction:column;width:min(68em,96vw);height:90vh;border-radius:.5em;overflow:hidden}',
    '.rp-head{padding:1em 1.2em .6em;border-bottom:1px solid rgba(128,128,128,.3)}',
    '.rp-scroll{flex:1;overflow:auto;padding:0 1.2em 1.2em}',
    '.rp-bar{display:flex;flex-wrap:wrap;gap:.4em;align-items:center;margin-top:.6em}',
    '.rp-chip,.rp-field{font:inherit;font-size:.9em;color:inherit;background:rgba(128,128,128,.18);border:1px solid transparent;border-radius:1.2em;padding:.35em .8em;cursor:pointer}',
    '.rp-chip[aria-pressed=true]{border-color:#00a4dc;background:rgba(0,164,220,.35)}',
    '.rp-field{border-radius:.3em}.rp-field option{background:#222;color:#eee}',
    '.rp-badge{display:inline-block;padding:.05em .5em;border-radius:.3em;font-size:.82em;font-weight:600;background:rgba(128,128,128,.28)}',
    '.rp-release{display:flex;gap:.8em;align-items:center;padding:.65em 0;border-bottom:1px solid rgba(128,128,128,.22)}',
    '.rp-main{flex:1;min-width:0}.rp-line{display:flex;flex-wrap:wrap;gap:.35em;align-items:center}',
    '.rp-name{display:block;width:100%;text-align:left;font:inherit;font-size:.85em;color:inherit;opacity:.65;background:none;border:0;padding:.25em 0 0;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.rp-name[aria-expanded=true]{white-space:normal;overflow-wrap:anywhere}',
    '.rp-release .raised{margin:0;flex:0 0 auto}',
    '.rp-view{position:fixed;left:0;right:0;bottom:0;z-index:1000;overflow:auto;padding:1em max(1em,4vw) 3em}',
    '.rp-card-row{display:flex;gap:1em;align-items:flex-start;padding:.8em 0;border-bottom:1px solid rgba(128,128,128,.22)}',
    '.rp-poster{width:4.5em;border-radius:.3em;flex:0 0 auto}.rp-head .rp-poster{width:5.5em;margin-right:1em}.rp-card-row progress{width:min(28em,100%);height:.6em}',
    '.rp-nav{display:inline-flex;align-items:center;gap:.35em;color:inherit;text-decoration:none;cursor:pointer}',
    '@media (max-width:600px){.rp-box.dialog{width:100vw;height:100dvh;border-radius:0}.rp-release{flex-wrap:wrap}.rp-release .raised{width:100%;min-height:44px}.rp-head p{display:none}.rp-head .rp-poster{width:3em;margin-right:.7em}.rp-head .rp-bar{flex-wrap:nowrap;overflow-x:auto;padding-bottom:.3em}.rp-head .rp-bar>*{flex:0 0 auto}.rp-head .rp-bar .raised{padding:.4em .8em}.rp-head h2{font-size:1.2em}}'
  ].join(''), document.head);
  css.setAttribute('data-rp', '1');

  /* ---------- What a release is ---------- */

  function describe(r) {
    var full = ' ' + String(r.title).replace(/[._\-\[\]()+]+/g, ' ').toUpperCase() + ' ';
    // Only read tags after the year, so words in the movie title ("The French Dispatch") do not count.
    var years = full.match(/ (19|20)\d\d(?= )/g);
    var name = years ? full.slice(full.lastIndexOf(years[years.length - 1]) + 5) : full;
    name = ' ' + name.trim() + ' ';
    var has = function (pattern, text) { return new RegExp(' (' + pattern + ')(?= )').test(text || name); };
    var quality = (r.quality && r.quality.quality) || {};
    var resolution = quality.resolution || Number((/ (2160|1080|720|576|480)[PI] /.exec(name) || [])[1]) || 0;
    var subtitles = 'VOSTFR|SUBFRENCH|VOST|SUBFR|FR SUBS?|FRENCH SUBS?';
    var subtitled = has(subtitles);
    var dubbed = has('TRUEFRENCH|FRENCH|VFF|VFQ|VFI|VF2|VOF|VF', name.replace(new RegExp(' (' + subtitles + ')(?= )', 'g'), ''));
    var tagged = (r.languages || []).some(function (l) { return l.name === 'French'; });
    var multi = has('MULTI');
    var disc = quality.name === 'BR-DISK' || has('BR DISK|BRDISK|COMPLETE BLURAY|3D|MVC');
    var cam = has('CAM|CAMRIP|HDCAM|TS|HDTS|TELESYNC|TC|TELECINE|SCREENER|DVDSCR') || /^(CAM|TELESYNC|TELECINE|DVDSCR)$/.test(quality.name || '');
    return {
      resolution: resolution,
      french: dubbed || (tagged && !subtitled) ? 2 : multi ? 1 : 0,
      subtitled: subtitled,
      multi: multi,
      source: has('REMUX') ? 'Remux' : has('BLURAY|BDRIP|BRRIP') ? 'BluRay' : has('WEB DL|WEBDL') ? 'WEB-DL'
        : has('WEBRIP|WEB') ? 'WEB' : has('HDTV') ? 'HDTV' : has('DVDRIP|DVD') ? 'DVD' : '',
      junk: cam ? 'CAM / TS' : disc ? 'Disc / 3D' : '',
      codec: has('AV1') ? 'AV1' : has('X265|H265|H 265|HEVC') ? 'HEVC' : has('X264|H264|H 264|AVC') ? 'H.264' : '',
      hdr: [has('DV|DOVI|DOLBY VISION') ? 'Dolby Vision' : '', has('HDR|HDR10') ? 'HDR' : ''].filter(Boolean),
      audio: has('ATMOS') ? 'Atmos' : has('TRUEHD') ? 'TrueHD' : has('DTS HD|DTSHD') ? 'DTS-HD' : has('DTS') ? 'DTS' : ''
    };
  }
  // Accepted, alive, watchable, HD, French, then 1080p / 720p / 4K, then the smallest file that is not suspiciously small.
  function bestKey(item) {
    var r = item.release, d = item.info;
    var rank = { 1080: 0, 720: 1, 2160: 2 }[d.resolution];
    var floor = { 1080: 1.5, 720: 0.7, 2160: 4 }[d.resolution] || 0;
    return [r.rejected ? 1 : 0, r.protocol === 'torrent' && !r.seeders ? 1 : 0, d.junk ? 1 : 0,
      d.resolution >= 720 ? 0 : 1, -d.french, rank === undefined ? 3 : rank, r.size < floor * 1073741824 ? 1 : 0, r.size];
  }
  function compare(a, b) {
    for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
    return 0;
  }
  var SORTS = {
    best: bestKey,
    french: function (i) { return [-i.info.french].concat(bestKey(i)); },
    small: function (i) { return [i.release.size]; },
    large: function (i) { return [-i.release.size]; },
    seeders: function (i) { return [-(i.release.seeders || 0)]; },
    newest: function (i) { return [i.release.age || 0]; }
  };

  /* ---------- Release picker dialog ---------- */

  var dialog = null, opener = null, cache = {}, onGrab = null;

  function close() {
    if (!dialog) return;
    dialog.remove();
    dialog = null;
    document.body.style.overflow = '';
    if (opener && opener.isConnected) opener.focus();
  }

  function open(movie) {
    close();
    opener = document.activeElement;
    var overlay = dialog = el('div', null, document.body, 'rp-overlay rp-dialog');
    var box = el('div', null, overlay, 'dialog rp-box');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', movie.title);
    document.body.style.overflow = 'hidden';
    overlay.addEventListener('click', function (event) { if (event.target === overlay) close(); });
    box.addEventListener('keydown', function (event) {
      if (event.key !== 'Tab') return;
      var items = Array.prototype.filter.call(box.querySelectorAll('button,select,input,summary'), function (n) { return !n.disabled && n.offsetParent; });
      var first = items[0], last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { last.focus(); event.preventDefault(); }
      else if (!event.shiftKey && document.activeElement === last) { first.focus(); event.preventDefault(); }
    });

    var head = el('div', null, box, 'rp-head');
    var top = el('div', null, head, 'flex align-items-center');
    var art = movie.remotePoster || movie.poster;
    if (art) poster(art, top);
    var title = el('h2', movie.title + ' (' + movie.year + ')', top);
    title.style.cssText = 'flex:1;margin:0';
    button(t('close'), top, close, 'rp-close').focus();
    var status = el('div', movie.hasFile ? t('hasFile') : '', head, 'fieldDescription rp-status');
    status.setAttribute('role', 'status');
    var controls = el('div', null, head);
    var scroll = el('div', null, box, 'rp-scroll');

    function load() {
      controls.textContent = '';
      scroll.textContent = '';
      status.textContent = t('asking');
      var current = dialog;
      api('Movies', { TmdbId: movie.tmdbId }).then(function (added) {
        return api('Releases?movieId=' + added.id);
      }).then(function (releases) {
        // Radarr keeps a search for 30 minutes; keep ours a little shorter.
        cache[movie.tmdbId] = { at: Date.now(), items: releases.map(function (r) { return { release: r, info: describe(r) }; }) };
        if (dialog === current) show();
      }).catch(function (e) {
        if (dialog !== current) return;
        status.textContent = e.message;
        button(t('again'), scroll, load, 'button-submit block rp-choose');
      });
    }
    function show() {
      var items = cache[movie.tmdbId].items;
      controls.textContent = '';
      scroll.textContent = '';
      status.textContent = items.length ? '' : t('none');
      if (!items.length) button(t('again'), scroll, load, 'button-submit block rp-choose');
      else releaseList(controls, scroll, status, items, load);
    }

    if (cache[movie.tmdbId] && Date.now() - cache[movie.tmdbId].at < 20 * 60000) {
      show();
    } else {
      if (movie.overview) el('p', movie.overview, scroll);
      // Adding to Radarr changes something, so it waits for an explicit press.
      button(t('find'), scroll, load, 'button-submit block rp-choose');
    }
  }

  function releaseList(controls, scroll, status, items, reload) {
    var defaults = { fr: false, multi: false, r1080: false, r720: false, r2160: false, hideJunk: true, accepted: false, max: 0, sort: 'best' };
    var f = Object.assign({}, defaults, stored('releasePickerFilters', {}));
    var text = '', shown = 25;
    var bar = el('div', null, controls, 'rp-bar');
    var count = el('div', null, controls, 'fieldDescription rp-count');
    var torrents = items.some(function (i) { return i.release.protocol === 'torrent'; });
    if (!SORTS[f.sort] || (f.sort === 'seeders' && !torrents)) f.sort = 'best';
    var chips = [
      ['fr', 'FR', function (i) { return i.info.french === 2; }],
      ['multi', 'MULTi', function (i) { return i.info.multi; }],
      ['r1080', '1080p', function (i) { return i.info.resolution === 1080; }],
      ['r720', '720p', function (i) { return i.info.resolution === 720; }],
      ['r2160', '4K', function (i) { return i.info.resolution === 2160; }],
      ['hideJunk', t('hideJunk')],
      ['accepted', t('accepted')]
    ];
    function changed() {
      localStorage.setItem('releasePickerFilters', JSON.stringify(f));
      shown = 25;
      draw();
    }
    function build() {
      bar.textContent = '';
      chips.forEach(function (chip) {
        var n = chip[2] ? ' ' + items.filter(chip[2]).length : '';
        var b = el('button', chip[1] + n, bar, 'rp-chip');
        b.type = 'button';
        b.setAttribute('data-chip', chip[0]);
        b.setAttribute('aria-pressed', String(Boolean(f[chip[0]])));
        b.addEventListener('click', function () {
          f[chip[0]] = !f[chip[0]];
          b.setAttribute('aria-pressed', String(f[chip[0]]));
          changed();
        });
      });
      var max = el('select', null, bar, 'rp-field rp-max');
      max.setAttribute('aria-label', t('anySize'));
      [0, 5, 10, 20, 40].forEach(function (g) { el('option', g ? '≤ ' + g + ' ' + t('size') : t('anySize'), max).value = g; });
      max.value = f.max;
      max.addEventListener('change', function () { f.max = Number(max.value); changed(); });
      var sort = el('select', null, bar, 'rp-field rp-sort');
      sort.setAttribute('aria-label', t('sort'));
      Object.keys(SORTS).forEach(function (key) {
        if (key !== 'seeders' || torrents) el('option', t('sort') + ' : ' + t(key), sort).value = key;
      });
      sort.value = f.sort;
      sort.addEventListener('change', function () { f.sort = sort.value; changed(); });
      var search = el('input', null, bar, 'rp-field rp-text');
      search.type = 'search';
      search.placeholder = t('filter');
      search.setAttribute('aria-label', t('filter'));
      search.value = text;
      search.addEventListener('input', function () { text = search.value.toLowerCase(); shown = 25; draw(); });
      button(t('again'), bar, reload, 'rp-again').style.margin = '0';
    }
    function visible() {
      var resolutions = [['r1080', 1080], ['r720', 720], ['r2160', 2160]].filter(function (p) { return f[p[0]]; }).map(function (p) { return p[1]; });
      var key = SORTS[f.sort];
      return items.filter(function (i) {
        return (!f.fr || i.info.french === 2) && (!f.multi || i.info.multi)
          && (!resolutions.length || resolutions.indexOf(i.info.resolution) >= 0)
          && (!f.hideJunk || !i.info.junk) && (!f.accepted || !i.release.rejected)
          && (!f.max || i.release.size <= f.max * 1073741824)
          && (!text || i.release.title.toLowerCase().indexOf(text) >= 0);
      }).sort(function (a, b) { return compare(key(a), key(b)); });
    }
    function banner() {
      var rejected = items.filter(function (i) { return i.release.rejected; });
      if (rejected.length * 2 < items.length) return;
      var reasons = {};
      rejected.forEach(function (i) {
        (i.release.rejections || []).forEach(function (reason) {
          String(reason).split(';').forEach(function (part) {
            var short = part.trim().replace(/Custom Formats .* have score -?\d+ below/, 'Custom format score below').slice(0, 90);
            reasons[short] = (reasons[short] || 0) + 1;
          });
        });
      });
      var top = Object.keys(reasons).sort(function (a, b) { return reasons[b] - reasons[a]; }).slice(0, 3);
      var note = el('div', null, scroll, 'rp-banner');
      note.style.cssText = 'margin-top:.8em;padding:.7em 1em;border-radius:.4em;background:rgba(210,153,34,.2)';
      el('div', '⚠ ' + rejected.length + ' / ' + items.length + ' ' + t('banner'), note);
      top.forEach(function (reason) { el('div', '• ' + reason + ' (' + reasons[reason] + ')', note).style.fontSize = '.9em'; });
    }
    function draw() {
      var list = visible();
      var usable = items.filter(function (i) { return !i.info.junk; });
      var best = (usable.length ? usable : items).slice().sort(function (a, b) { return compare(bestKey(a), bestKey(b)); })[0];
      scroll.textContent = '';
      count.textContent = list.length + ' / ' + items.length + ' ' + t('releases');
      banner();
      var rows = el('ul', null, scroll);
      rows.style.cssText = 'list-style:none;margin:0;padding:0';
      list.slice(0, shown).forEach(function (item) { releaseRow(el('li', null, rows, 'rp-release'), status, item, item === best); });
      if (!list.length) {
        el('p', t('noMatch'), scroll);
        button(t('reset'), scroll, function () {
          f = Object.assign({}, defaults, { hideJunk: false });
          text = '';
          build();
          changed();
        }, 'block rp-reset');
      }
      if (list.length > shown) button(t('more') + ' (' + (list.length - shown) + ')', scroll, function () {
        var position = scroll.scrollTop;
        shown += 25;
        draw();
        scroll.scrollTop = position;
      }, 'block rp-more');
    }
    build();
    draw();
  }

  function badge(parent, text, color) {
    var node = el('span', text, parent, 'rp-badge');
    if (color) node.style.background = color;
  }
  function releaseRow(row, status, item, best) {
    var r = item.release, d = item.info;
    var main = el('div', null, row, 'rp-main');
    var line = el('div', null, main, 'rp-line');
    if (best) badge(line, '★ ' + t(r.rejected ? 'closest' : 'best'), 'rgba(0,164,220,.6)');
    if (d.french === 2) badge(line, d.multi ? 'FR · MULTi' : 'FR', 'rgba(46,160,67,.6)');
    else if (d.multi) badge(line, 'MULTi', 'rgba(46,160,67,.3)');
    if (d.subtitled) badge(line, 'VOSTFR', 'rgba(210,153,34,.45)');
    if (!d.french && !d.subtitled) (r.languages || []).slice(0, 2).forEach(function (l) { badge(line, l.name); });
    if (d.resolution) badge(line, d.resolution === 2160 ? '4K' : d.resolution + 'p', 'rgba(130,90,220,.5)');
    [d.source, d.codec].concat(d.hdr, d.audio).filter(Boolean).forEach(function (text) { badge(line, text); });
    if (d.junk) badge(line, d.junk, 'rgba(220,60,60,.65)');
    el('strong', gigabytes(r.size), line, 'rp-size').style.marginLeft = '.4em';
    el('span', [r.protocol === 'torrent' ? (r.seeders || 0) + ' ' + t('seed') : r.protocol, r.indexer, Math.round(r.age || 0) + ' ' + t('days')]
      .filter(Boolean).join(' · '), line).style.cssText = 'font-size:.85em;opacity:.7';

    var name = el('button', r.title, main, 'rp-name');
    name.type = 'button';
    name.title = r.title;
    name.setAttribute('aria-expanded', 'false');
    name.addEventListener('click', function () { name.setAttribute('aria-expanded', String(name.getAttribute('aria-expanded') !== 'true')); });
    if (r.rejections && r.rejections.length) {
      var details = el('details', null, main);
      details.style.fontSize = '.85em';
      el('summary', t('rejected') + ' (' + r.rejections.length + ')', details).style.cssText = 'cursor:pointer;color:#e3b341';
      r.rejections.forEach(function (reason) { el('div', reason, details); });
    }
    var error = el('div', item.error || '', main, 'rp-error');
    error.setAttribute('role', 'alert');
    error.style.cssText = 'color:#f47067;font-size:.9em';

    // "pending" lives on the item, so re-sorting while a request is out cannot offer the button again.
    var risky = r.rejected || r.size > 30 * 1073741824;
    var armed = false;
    var grab = button(t(item.sent ? 'sent' : item.pending ? 'sending' : r.rejected ? 'anyway' : 'download'), row, function (b) {
      if (item.pending || item.sent) return;
      if (risky && !armed) {
        armed = true;
        b.firstChild.textContent = t('confirm') + ' · ' + gigabytes(r.size);
        return;
      }
      item.pending = true;
      item.error = '';
      error.textContent = '';
      b.disabled = true;
      b.firstChild.textContent = t('sending');
      api('Grab', { Guid: r.guid, IndexerId: r.indexerId }).then(function () {
        item.sent = true;
        b.firstChild.textContent = t('sent');
        status.textContent = t('sentTo') + ': ' + r.title;
        if (onGrab) onGrab();
      }).catch(function (e) {
        armed = false;
        item.error = error.textContent = e.message;
        b.disabled = false;
        b.firstChild.textContent = t(r.rejected ? 'anyway' : 'download');
      }).then(function () { item.pending = false; });
    }, (r.rejected ? 'rp-grab' : 'button-submit rp-grab'));
    grab.disabled = Boolean(item.sent || item.pending);
    grab.setAttribute('aria-label', t('download') + ' ' + (d.resolution || '') + ' ' + gigabytes(r.size) + ' ' + r.title);
  }

  /* ---------- Requests view, inside the normal Jellyfin layout ---------- */

  var view = null;
  var GROUPS = [['attention', ['attention', 'downloadFailed']], ['progress', ['downloading', 'queued', 'paused', 'importing']], ['waiting', ['waiting']], ['done', ['downloaded']]];

  function closeView() {
    if (!view) return;
    clearInterval(view.timer);
    view.node.remove();
    view = null;
    onGrab = null;
  }
  function openView() {
    var node = el('div', null, document.body, 'rp-view');
    node.id = 'rpRequests';
    var color = getComputedStyle(document.body).backgroundColor;
    node.style.background = !color || color === 'rgba(0, 0, 0, 0)' ? '#101010' : color;
    var head = el('div', null, node, 'flex align-items-center');
    el('h1', t('requests'), head).style.cssText = 'margin:0;flex:1';
    var updated = el('span', '', head, 'fieldDescription');
    button(t('refresh'), head, function () { load(true); }, 'rp-refresh').style.marginLeft = '1em';
    var status = el('div', '', node, 'fieldDescription rr-status');
    status.setAttribute('role', 'status');
    var groups = el('div', null, node);
    var historyBox = el('details', null, node);
    historyBox.open = true;
    el('summary', t('history'), historyBox).style.cssText = 'font-size:1.3em;cursor:pointer;margin:1.2em 0 .4em';
    var history = el('div', null, historyBox, 'rr-history');
    var loading = false, ticks = 0, signature = '';
    var state = view = { node: node };

    function load(withHistory) {
      if (loading) return;
      loading = true;
      api('Requests').then(function (movies) {
        loading = false;
        if (view !== state) return;
        status.textContent = movies.length ? '' : t('empty');
        updated.textContent = t('updated') + ' ' + new Date().toLocaleTimeString();
        // Only redraw when something changed, so focus and posters stay put.
        var next = JSON.stringify(movies);
        if (next !== signature) { signature = next; drawGroups(movies); }
      }).catch(function (e) { loading = false; status.textContent = e.message || t('loadError'); });
      if (withHistory) api('History').then(function (events) {
        if (view !== state) return;
        history.textContent = events.length ? '' : t('noHistory');
        events.forEach(function (event) {
          var row = el('div', null, history, 'rp-card-row');
          poster(event.poster, row);
          var body = el('div', null, row, 'rp-main');
          el('div', event.title + ' · ' + t(event.event), body);
          el('div', [new Date(event.date).toLocaleString(FR ? 'fr-FR' : undefined), event.quality, event.release].filter(Boolean).join(' · '), body, 'fieldDescription').style.overflowWrap = 'anywhere';
          if (event.detail) el('div', (event.client ? event.client + ': ' : '') + event.detail, body, 'fieldDescription');
          if (event.event === 'downloadFailed') {
            button(t('other'), el('div', null, body, 'rp-bar'), function () { retry(event); }, 'button-submit rr-retry');
          }
        });
      }).catch(function () { history.textContent = t('loadError'); });
    }
    // Search afresh: the cached list still shows the failed release as sent.
    function retry(movie) {
      delete cache[movie.tmdbId];
      open(movie);
    }
    function drawGroups(movies) {
      groups.textContent = '';
      GROUPS.forEach(function (group) {
        var members = movies.filter(function (m) { return group[1].indexOf(m.state) >= 0; });
        if (!members.length) return;
        el('h2', t(group[0]) + ' (' + members.length + ')', groups, 'sectionTitle');
        members.forEach(function (movie) { requestRow(groups, movie); });
      });
    }
    function requestRow(parent, movie) {
      var row = el('div', null, parent, 'rp-card-row rr-item');
      poster(movie.poster, row);
      var body = el('div', null, row, 'rp-main');
      el('div', movie.title + ' (' + movie.year + ')', body).style.fontWeight = '600';
      el('div', t(movie.state) + (movie.progress === null || movie.progress === undefined ? '' : ' · ' + movie.progress + '%')
        + (movie.size ? ' · ' + gigabytes(movie.size) : '') + (movie.timeLeft ? ' · ' + movie.timeLeft + ' ' + t('left') : ''), body, 'rr-state');
      if (typeof movie.progress === 'number') {
        var bar = el('progress', null, body);
        bar.max = 100;
        bar.value = movie.progress;
        bar.setAttribute('aria-label', movie.title);
      }
      var detail = movie.detail && movie.client ? movie.client + ': ' + movie.detail : movie.detail;
      if (movie.state === 'downloadFailed') el('div', t('stillOpen'), body);
      [movie.release, detail].filter(Boolean).forEach(function (text) { el('div', text, body, 'fieldDescription').style.overflowWrap = 'anywhere'; });
      var actions = el('div', null, body, 'rp-bar');
      if (['waiting', 'attention', 'downloadFailed', 'downloaded'].indexOf(movie.state) >= 0) {
        button(t(movie.state === 'waiting' ? 'choose' : 'other'), actions, function () { retry(movie); },
          (movie.state === 'waiting' || movie.state === 'downloadFailed' ? 'button-submit ' : '') + 'rr-choose');
      }
      if (movie.state === 'downloaded') {
        button(t('open'), actions, function () { location.hash = '#/search?query=' + encodeURIComponent(movie.title); });
      }
      if (['waiting', 'downloadFailed', 'downloaded'].indexOf(movie.state) >= 0) {
        button(t('remove'), actions, function (b) {
          b.disabled = true;
          api('Dismiss', { MovieId: movie.movieId }).then(function () { load(true); }).catch(function (e) {
            b.disabled = false;
            status.textContent = e.message;
          });
        }, 'rr-remove');
      }
    }
    state.timer = setInterval(function () { if (!document.hidden) load(++ticks % 3 === 0); }, 10000);
    onGrab = function () { load(true); };
    load(true);
  }

  /* ---------- Search page row ---------- */

  var shownRow = null, generation = 0;

  function card(row, movie) {
    var item = el('button', null, row, 'card portraitCard card-hoverable rp-card');
    item.type = 'button';
    item.style.cssText = 'background:none;border:0;color:inherit;font:inherit;cursor:pointer';
    var box = el('div', null, item, 'cardBox cardBox-bottompadded');
    var scalable = el('div', null, box, 'cardScalable');
    el('div', null, scalable, 'cardPadder cardPadder-portrait');
    var image = el('div', null, scalable, 'cardImageContainer coveredImage cardContent defaultCardBackground');
    if (movie.remotePoster) image.style.backgroundImage = 'url(' + JSON.stringify(String(movie.remotePoster)) + ')';
    else icon('movie cardImageIcon', image);
    el('div', movie.title, box, 'cardText cardTextCentered');
    el('div', String(movie.year) + (movie.hasFile ? ' · ' + t('inRadarr') : ''), box, 'cardText cardText-secondary cardTextCentered');
    item.addEventListener('click', function () { open(movie); });
  }
  function renderRow(page, query) {
    var mine = ++generation;
    var section = el('div', null, page, 'verticalSection rp-search-section');
    el('h2', t('row'), section, 'sectionTitle sectionTitle-cards padded-left');
    var status = el('div', t('searching'), section, 'padded-left');
    var row = el('div', null, section, 'itemsContainer vertical-wrap padded-left padded-right');
    shownRow = { query: query, node: section };
    api('Search?term=' + encodeURIComponent(query)).then(function (movies) {
      if (mine !== generation) return;
      status.textContent = movies.length ? '' : t('noMovies');
      movies.slice(0, 12).forEach(function (movie) { card(row, movie); });
    }).catch(function (e) { if (mine === generation) status.textContent = e.message; });
  }
  function clearRow() {
    generation++;
    if (shownRow) shownRow.node.remove();
    shownRow = null;
  }

  /* ---------- Main menu entries ---------- */

  var VIEW = '#/home?requests=1';

  function link(parent, className) {
    var a = el('a', null, parent, className + ' rp-nav');
    a.href = VIEW;
    return a;
  }
  function menus() {
    // Current header: a tab next to Favorites and the libraries, styled like them.
    document.querySelectorAll('header a[href="#/home?tab=1"]').forEach(function (favorites) {
      var bar = favorites.parentNode;
      if (bar.querySelector(':scope > .rp-tab')) return;
      var tab = link(bar, favorites.className.replace(/MuiButton-(text|color)Primary/g, '') + ' rp-tab');
      icon('downloading', tab);
      tab.title = t('requests');
      tab.setAttribute('aria-label', t('requests'));
      tab.style.minWidth = '0';
    });
    // Current side drawer (narrow screens): a row like Favorites.
    document.querySelectorAll('.MuiDrawer-root li > a[href="#/home?tab=1"]').forEach(function (favorites) {
      var list = favorites.parentNode.parentNode;
      if (list.querySelector('.rp-drawer')) return;
      var li = el('li', null, list, favorites.parentNode.className);
      var a = link(li, favorites.className.replace('Mui-selected', '') + ' rp-drawer');
      icon('downloading', a).style.minWidth = '56px';
      el('span', t('requests'), a);
    });
    // Legacy layout: side drawer and header.
    document.querySelectorAll('.mainDrawer .customMenuOptions').forEach(function (options) {
      if (options.parentNode.querySelector('.rp-legacy-drawer')) return;
      var a = el('a', null, undefined, 'navMenuOption lnkMediaFolder rp-legacy-drawer');
      a.href = VIEW;
      icon('downloading navMenuOptionIcon', a);
      el('span', t('requests'), a, 'navMenuOptionText');
      options.parentNode.insertBefore(a, options);
    });
    document.querySelectorAll('.headerRight .headerSearchButton').forEach(function (search) {
      if (search.parentNode.querySelector('.rp-header')) return;
      var a = link(undefined, 'headerButton headerButtonRight rp-header');
      a.title = t('requests');
      a.setAttribute('aria-label', t('requests'));
      icon('downloading', a);
      search.parentNode.insertBefore(a, search);
    });
  }

  /* ---------- Follow the router ---------- */

  var address = location.hash, query = '', since = 0;

  function currentQuery() {
    var match = /^#\/search(?:\.html)?\?(.*)$/.exec(location.hash);
    return match ? (new URLSearchParams(match[1]).get('query') || '').trim() : '';
  }
  function tick(yes) {
    if (location.hash !== address) { address = location.hash; close(); }
    if (!yes) {
      closeView();
      clearRow();
      document.querySelectorAll('.rp-nav,.rp-legacy-drawer').forEach(function (n) { n.remove(); });
      return;
    }
    // The address used before 1.4 leads to an empty page now.
    if (/^#\/configurationpage\?name=ReleaseRequests/.test(location.hash)) location.replace(VIEW);
    menus();
    if (/^#\/home(\.html)?\?(.*&)?requests=1/.test(location.hash)) {
      if (!view) openView();
      var header = document.querySelector('header.MuiAppBar-root') || document.querySelector('.skinHeader');
      view.node.style.top = (header ? Math.max(0, header.getBoundingClientRect().bottom) : 0) + 'px';
    } else closeView();

    var next = currentQuery();
    if (next !== query) { query = next; since = Date.now(); }
    var page = document.querySelector('#searchPage:not(.hide)');
    if (query.length < 2 || !page) { clearRow(); return; }
    if (shownRow && shownRow.query === query && shownRow.node.parentNode === page) {
      // Stay below Jellyfin's own results, which render later.
      if (page.lastElementChild !== shownRow.node) page.appendChild(shownRow.node);
    } else if (Date.now() - since >= 800) {
      clearRow();
      renderRow(page, query);
    }
  }

  // The settings page reuses the picker.
  window.ReleasePickerOpen = open;
  // The router changes the address without reliable events, so watch it.
  setInterval(function () { isAdmin().then(tick); }, 400);
  document.addEventListener('keydown', function (event) { if (event.key === 'Escape') close(); });
})();
