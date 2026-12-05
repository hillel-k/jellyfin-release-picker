// Adds Radarr results to Jellyfin's search page, with a release picker. Admins only.
(function () {
  'use strict';
  var address = location.hash, seen = '', since = 0, shown = null, generation = 0, admin = {}, dialog = null;

  function el(tag, text, parent, className) {
    var node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    if (parent) parent.appendChild(node);
    return node;
  }
  function button(label, parent, click, extra) {
    var b = el('button', undefined, parent, 'raised emby-button ' + (extra || ''));
    b.type = 'button';
    el('span', label, b);
    b.addEventListener('click', function () { click(b); });
    return b;
  }
  function api(path, body) {
    var options = { url: ApiClient.getUrl('ReleasePicker/' + path), type: body ? 'POST' : 'GET', dataType: 'json' };
    if (body) { options.data = JSON.stringify(body); options.contentType = 'application/json'; }
    return ApiClient.ajax(options).catch(function (response) {
      var fallback = 'Request failed. Check Radarr before retrying.';
      if (!response || !response.json) throw new Error(fallback);
      return response.json().then(
        function (data) { throw new Error(data.error || fallback); },
        function () { throw new Error(fallback); });
    });
  }
  function isAdmin() {
    var id = window.ApiClient && ApiClient.getCurrentUserId && ApiClient.getCurrentUserId();
    if (!id) return Promise.resolve(false);
    if (!admin[id]) {
      admin[id] = ApiClient.getCurrentUser().then(
        function (user) { return Boolean(user.Policy && user.Policy.IsAdministrator); },
        function () { delete admin[id]; return false; });
    }
    return admin[id];
  }
  function currentQuery() {
    var match = /^#\/search(?:\.html)?\?(.*)$/.exec(location.hash);
    return match ? (new URLSearchParams(match[1]).get('query') || '').trim() : '';
  }

  function close() {
    if (dialog) dialog.remove();
    dialog = null;
  }
  function open(movie) {
    close();
    var overlay = dialog = el('div', undefined, document.body, 'rp-dialog');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:1200;background:rgba(0,0,0,.7);display:flex;align-items:center;justify-content:center';
    var box = el('div', undefined, overlay, 'dialog');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', movie.title);
    box.style.cssText = 'width:min(60em,94vw);max-height:90vh;overflow:auto;padding:1.5em;border-radius:.4em';
    overlay.addEventListener('click', function (event) { if (event.target === overlay) close(); });

    var head = el('div', undefined, box, 'flex align-items-center');
    var title = el('h2', movie.title + ' (' + movie.year + ')', head);
    title.style.cssText = 'flex:1;margin:0';
    button('Close', head, close, 'rp-close');
    if (movie.overview) el('p', movie.overview, box);
    var status = el('div', movie.hasFile ? 'Radarr already has a file for this movie.' : '', box, 'fieldDescription rp-status');
    status.setAttribute('role', 'status');
    var list = el('div', undefined, box);

    // Adding to Radarr changes something, so it waits for an explicit press.
    button('Find releases', list, function (b) {
      b.disabled = true;
      status.textContent = 'Adding to Radarr and asking your indexers. This can take a minute…';
      api('Movies', { TmdbId: movie.tmdbId }).then(function (added) {
        return api('Releases?movieId=' + added.id);
      }).then(function (releases) {
        list.textContent = '';
        status.textContent = releases.length ? releases.length + ' releases.' : 'No releases found.';
        if (releases.length) releaseList(list, status, releases);
      }).catch(function (e) {
        b.disabled = false;
        status.textContent = e.message;
      });
    }, 'button-submit block rp-choose');
  }
  // What a release is, read from Radarr's fields with the release name as backup.
  function describe(r) {
    var name = ' ' + String(r.title).replace(/[._\-\[\]()+]+/g, ' ').toUpperCase() + ' ';
    var has = function (pattern) { return new RegExp(' (' + pattern + ') ').test(name); };
    var quality = (r.quality && r.quality.quality) || {};
    var resolution = quality.resolution || Number((/ (2160|1080|720|576|480)[PI] /.exec(name) || [])[1]) || 0;
    var subtitled = has('VOSTFR|SUBFRENCH|VOST');
    var dubbed = has('TRUEFRENCH|FRENCH|VFF|VFQ|VFI|VF2|VF');
    var tagged = (r.languages || []).some(function (l) { return l.name === 'French'; });
    var multi = has('MULTI');
    var french = dubbed || (tagged && !subtitled) ? 2 : multi ? 1 : 0;
    return {
      resolution: resolution,
      french: french,
      subtitled: subtitled,
      multi: multi,
      source: has('REMUX') ? 'Remux' : has('BLURAY|BDRIP|BRRIP') ? 'BluRay' : has('WEB DL|WEBDL') ? 'WEB-DL'
        : has('WEBRIP|WEB') ? 'WEB' : has('HDTV') ? 'HDTV' : has('DVDRIP|DVD') ? 'DVD' : '',
      poor: has('CAM|CAMRIP|HDCAM|TS|HDTS|TELESYNC|TC|TELECINE|SCREENER|DVDSCR'),
      codec: has('AV1') ? 'AV1' : has('X265|H265|H 265|HEVC') ? 'HEVC' : has('X264|H264|H 264|AVC') ? 'H.264' : '',
      hdr: [has('DV|DOVI|DOLBY VISION') ? 'Dolby Vision' : '', has('HDR|HDR10') ? 'HDR' : ''].filter(Boolean),
      audio: has('ATMOS') ? 'Atmos' : has('TRUEHD') ? 'TrueHD' : has('DTS HD|DTSHD') ? 'DTS-HD' : has('DTS') ? 'DTS' : ''
    };
  }
  // Best match: usable first, then French, then 1080p, 720p, 4K, then the smallest file.
  function bestKey(item) {
    var r = item.release, d = item.info;
    var rank = { 1080: 0, 720: 1, 2160: 2 }[d.resolution];
    return [r.rejected ? 1 : 0, r.protocol === 'torrent' && !r.seeders ? 1 : 0, d.poor ? 1 : 0,
      -d.french, rank === undefined ? 3 : rank, r.size];
  }
  function compare(a, b) {
    for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
    return 0;
  }
  var sorts = {
    best: ['Best match (French, HD, compact)', bestKey],
    french: ['French first', function (i) { return [-i.info.french].concat(bestKey(i)); }],
    small: ['Size: smallest first', function (i) { return [i.release.size]; }],
    large: ['Size: largest first', function (i) { return [-i.release.size]; }],
    seeders: ['Most seeders', function (i) { return [-(i.release.seeders || 0)]; }]
  };

  function badge(parent, text, color) {
    var node = el('span', text, parent, 'rp-badge');
    node.style.cssText = 'display:inline-block;padding:.1em .55em;border-radius:.3em;font-size:.85em;font-weight:600;background:'
      + (color || 'rgba(128,128,128,.28)');
  }
  function releaseRow(list, status, item, best) {
    var r = item.release, d = item.info;
    var row = el('div', undefined, list, 'rp-release');
    row.style.cssText = 'display:flex;flex-wrap:wrap;gap:.8em;align-items:center;padding:.9em 0;border-top:1px solid rgba(128,128,128,.3)';
    var body = el('div', undefined, row);
    body.style.cssText = 'flex:1 1 20em;min-width:0';
    var badges = el('div', undefined, body);
    badges.style.cssText = 'display:flex;flex-wrap:wrap;gap:.35em;margin-bottom:.4em';
    if (best) badge(badges, '★ Best match', 'rgba(0,164,220,.55)');
    if (d.french === 2) badge(badges, d.multi ? 'FR · MULTi' : 'FR', 'rgba(46,160,67,.55)');
    else if (d.multi) badge(badges, 'MULTi', 'rgba(46,160,67,.3)');
    if (d.subtitled) badge(badges, 'VOSTFR', 'rgba(210,153,34,.45)');
    if (!d.french && !d.subtitled) {
      (r.languages || []).slice(0, 2).forEach(function (l) { badge(badges, l.name); });
    }
    if (d.resolution) badge(badges, d.resolution === 2160 ? '4K' : d.resolution + 'p', 'rgba(130,90,220,.45)');
    [d.source, d.codec].concat(d.hdr, d.audio).filter(Boolean).forEach(function (text) { badge(badges, text); });
    if (d.poor) badge(badges, 'CAM / TS', 'rgba(220,60,60,.6)');

    var facts = el('div', undefined, body);
    el('strong', (r.size / 1073741824).toFixed(2) + ' GB', facts);
    el('span', ' · ' + [
      r.protocol === 'torrent' ? (r.seeders || 0) + ' seeders' : r.protocol,
      r.indexer,
      Math.round(r.age || 0) + ' days old',
      'score ' + (r.customFormatScore || 0)
    ].filter(Boolean).join(' · '), facts);
    var name = el('div', r.title, body, 'fieldDescription rp-name');
    name.style.cssText = 'margin:.3em 0 0;overflow-wrap:anywhere';
    if (r.rejections && r.rejections.length) {
      el('div', '⚠ Radarr rejects this: ' + r.rejections.join('; '), body, 'fieldDescription').style.margin = '.3em 0 0';
    }
    var grab = button(item.sent ? 'Sent' : r.rejected ? 'Download anyway' : 'Download', row, function (b) {
      b.disabled = true;
      api('Grab', { Guid: r.guid, IndexerId: r.indexerId }).then(function () {
        item.sent = true;
        b.firstChild.textContent = 'Sent';
        status.textContent = 'Sent to download client: ' + r.title;
      }).catch(function (e) {
        b.disabled = false;
        status.textContent = e.message;
      });
    }, r.rejected ? 'rp-grab' : 'button-submit rp-grab');
    grab.disabled = Boolean(item.sent);
  }
  function releaseList(list, status, releases) {
    var items = releases.map(function (r) { return { release: r, info: describe(r) }; });
    var label = el('label', 'Sort by ', list);
    var select = el('select', undefined, label, 'emby-select-withcolor rp-sort');
    select.style.cssText = 'font:inherit;color:inherit;padding:.3em;border-radius:.3em';
    Object.keys(sorts).forEach(function (key) { el('option', sorts[key][0], select).value = key; });
    var saved = localStorage.getItem('releasePickerSort');
    select.value = sorts[saved] ? saved : 'best';
    var rows = el('div', undefined, list);
    rows.style.marginTop = '.8em';
    var top = items.slice().sort(function (a, b) { return compare(bestKey(a), bestKey(b)); })[0];
    function draw() {
      var key = sorts[select.value][1];
      rows.textContent = '';
      items.slice().sort(function (a, b) { return compare(key(a), key(b)); }).forEach(function (item) {
        releaseRow(rows, status, item, item === top && !item.release.rejected);
      });
    }
    select.addEventListener('change', function () {
      localStorage.setItem('releasePickerSort', select.value);
      draw();
    });
    draw();
  }

  function card(row, movie) {
    var item = el('button', undefined, row, 'card portraitCard card-hoverable rp-card');
    item.type = 'button';
    item.style.cssText = 'background:none;border:0;color:inherit;font:inherit;cursor:pointer';
    var box = el('div', undefined, item, 'cardBox cardBox-bottompadded');
    var scalable = el('div', undefined, box, 'cardScalable');
    el('div', undefined, scalable, 'cardPadder cardPadder-portrait');
    var image = el('div', undefined, scalable, 'cardImageContainer coveredImage cardContent defaultCardBackground');
    if (movie.remotePoster) image.style.backgroundImage = 'url(' + JSON.stringify(String(movie.remotePoster)) + ')';
    else el('span', undefined, image, 'cardImageIcon material-icons movie').setAttribute('aria-hidden', 'true');
    el('div', movie.title, box, 'cardText cardTextCentered');
    el('div', String(movie.year) + (movie.hasFile ? ' · In Radarr' : ''), box, 'cardText cardText-secondary cardTextCentered');
    item.addEventListener('click', function () { open(movie); });
  }
  function render(page, query) {
    var mine = ++generation;
    var section = el('div', undefined, page, 'verticalSection rp-search-section');
    el('h2', 'Download with Radarr', section, 'sectionTitle sectionTitle-cards padded-left');
    var status = el('div', 'Searching Radarr…', section, 'padded-left');
    var row = el('div', undefined, section, 'itemsContainer vertical-wrap padded-left padded-right');
    shown = { query: query, node: section };
    api('Search?term=' + encodeURIComponent(query)).then(function (movies) {
      if (mine !== generation) return;
      status.textContent = movies.length ? '' : 'Radarr found no movies.';
      movies.slice(0, 12).forEach(function (movie) { card(row, movie); });
    }).catch(function (e) {
      if (mine === generation) status.textContent = e.message;
    });
  }
  function clear() {
    generation++;
    if (shown) shown.node.remove();
    shown = null;
  }

  // A "Requests" button beside the search button, in both the current and the legacy header.
  function navButton() {
    var anchors = document.querySelectorAll('header a[href^="#/search"], .headerRight .headerSearchButton');
    if (!anchors.length) return;
    isAdmin().then(function (yes) {
      if (!yes) {
        document.querySelectorAll('.rp-nav').forEach(function (n) { n.remove(); });
        return;
      }
      anchors.forEach(function (search) {
        // The modern header wraps the search link in a tooltip element or places it directly in a box.
        var parent = search.parentNode;
        if (!parent || parent.querySelector(':scope > .rp-nav')) return;
        var link = el('a', undefined, undefined, 'rp-nav headerButton headerButtonRight');
        link.href = '#/configurationpage?name=ReleaseRequests';
        link.title = 'Release Requests';
        link.setAttribute('aria-label', 'Release Requests');
        link.style.cssText = 'display:inline-flex;align-items:center;gap:.3em;padding:0 .6em;color:inherit;text-decoration:none;vertical-align:middle';
        el('span', undefined, link, 'material-icons downloading').setAttribute('aria-hidden', 'true');
        el('span', 'Requests', link, 'rp-nav-label');
        parent.insertBefore(link, search);
      });
    });
  }
  var style = el('style', '@media (max-width: 600px) { .rp-nav-label { display: none; } }', document.head);
  style.setAttribute('data-rp', '1');
  setInterval(navButton, 1000);

  // The requests page reuses the picker.
  window.ReleasePickerOpen = open;

  // The router changes the address without reliable events, so watch it.
  setInterval(function () {
    var query = currentQuery();
    if (query !== seen) {
      seen = query;
      since = Date.now();
    }
    if (location.hash !== address) {
      address = location.hash;
      close();
    }
    var page = document.querySelector('#searchPage:not(.hide)');
    if (query.length < 2 || !page) { clear(); return; }
    if (shown && shown.query === query && shown.node.parentNode === page) {
      // Stay below Jellyfin's own results, which render later.
      if (page.lastElementChild !== shown.node) page.appendChild(shown.node);
      return;
    }
    if (Date.now() - since < 800) return;
    isAdmin().then(function (yes) {
      if (!yes || currentQuery() !== query || (shown && shown.query === query && shown.node.parentNode === page)) return;
      clear();
      render(page, query);
    });
  }, 400);
  document.addEventListener('keydown', function (event) { if (event.key === 'Escape') close(); });
})();
