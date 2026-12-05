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
    button('Choose release', list, function (b) {
      b.disabled = true;
      status.textContent = 'Adding to Radarr and asking your indexers. This can take a minute…';
      api('Movies', { TmdbId: movie.tmdbId }).then(function (added) {
        return api('Releases?movieId=' + added.id);
      }).then(function (releases) {
        list.textContent = '';
        status.textContent = releases.length ? releases.length + ' releases.' : 'No releases found.';
        releases.forEach(function (r) { releaseRow(list, status, r); });
      }).catch(function (e) {
        b.disabled = false;
        status.textContent = e.message;
      });
    }, 'button-submit block rp-choose');
  }
  function releaseRow(list, status, r) {
    var row = el('div', undefined, list, 'listItem listItem-border');
    el('span', undefined, row, 'listItemIcon material-icons ' + (r.rejected ? 'warning' : 'file_present'))
      .setAttribute('aria-hidden', 'true');
    var body = el('div', undefined, row, 'listItemBody three-line');
    body.style.overflowWrap = 'anywhere';
    [
      r.title,
      [
        r.quality && r.quality.quality && r.quality.quality.name,
        (r.size / 1073741824).toFixed(2) + ' GB',
        r.indexer,
        r.protocol === 'torrent' ? (r.seeders || 0) + ' seeders' : r.protocol,
        Math.round(r.age || 0) + ' days old',
        'score ' + (r.customFormatScore || 0),
        (r.languages || []).map(function (l) { return l.name; }).join(', ')
      ].filter(Boolean).join(' · '),
      r.rejections && r.rejections.length ? 'Radarr rejects this: ' + r.rejections.join('; ') : ''
    ].filter(Boolean).forEach(function (text, i) {
      el('div', text, body, 'listItemBodyText' + (i ? ' secondary' : '')).style.whiteSpace = 'normal';
    });
    button(r.rejected ? 'Download anyway' : 'Download', row, function (b) {
      b.disabled = true;
      api('Grab', { Guid: r.guid, IndexerId: r.indexerId }).then(function () {
        b.firstChild.textContent = 'Sent';
        status.textContent = 'Sent to download client: ' + r.title;
      }).catch(function (e) {
        b.disabled = false;
        status.textContent = e.message;
      });
    }, r.rejected ? 'rp-grab' : 'button-submit rp-grab');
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
