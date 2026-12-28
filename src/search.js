// Release Picker in Jellyfin's web client (admins only): search results, release picker, Requests view.
(function () {
  'use strict';

  var FR = /^fr/i.test(document.documentElement.getAttribute('lang') || navigator.language || '');
  var WORDS = {
    requestDetails: ['Details', 'Détails'], requestActions: ['More actions', 'Autres actions'],
    requests: ['Requests', 'Demandes'], close: ['Close', 'Fermer'], find: ['Find releases', 'Chercher les versions'],
    again: ['Search again', 'Relancer la recherche'], searching: ['Searching…', 'Recherche…'],
    asking: ['Asking your indexers. This can take a moment…', 'Interrogation des indexeurs. Cela peut prendre un moment…'],
    none: ['No releases found.', 'Aucune version trouvée.'], noMovies: ['Radarr found no movies.', 'Radarr ne trouve aucun film.'],
    hasFile: ['Radarr already has a file for this movie.', 'Radarr a déjà un fichier pour ce film.'],
    row: ['Download', 'Télécharger'], inRadarr: ['In Radarr', 'Dans Radarr'], inSonarr: ['In Sonarr', 'Dans Sonarr'],
    all: ['All', 'Tout'], films: ['Films', 'Films'], series: ['Series', 'Séries'],
    film: ['Film', 'Film'], serie: ['Series', 'Série'],
    seasons: ['seasons', 'saisons'], season: ['Season', 'Saison'], allSeasons: ['All seasons', 'Toutes les saisons'],
    fullSeason: ['Full season', 'Saison complète'], packs: ['Season packs', 'Saisons complètes'],
    episodes: ['Episodes', 'Épisodes'], allEpisodes: ['All episodes', 'Tous les épisodes'],
    pickSeason: ['Choose a season to search releases', 'Choisissez une saison pour chercher les versions'],
    epCount: ['episodes', 'épisodes'], clearDone: ['Clear completed', 'Effacer terminés'],
    autoGrab: ['Download best', 'Télécharger le meilleur'], picking: ['Picking best…', 'Sélection…'],
    noResults: ['No films or series found.', 'Aucun film ni série trouvé.'],
    sonarrMissing: ['Configure Sonarr in Release Picker settings to search series.', 'Configurez Sonarr dans les réglages de Release Picker pour chercher des séries.'],
    download: ['Download', 'Télécharger'], anyway: ['Download anyway', 'Télécharger quand même'],
    confirm: ['Confirm', 'Confirmer'], sending: ['Sending…', 'Envoi…'], sent: ['Sent', 'Envoyé'], sentTo: ['Sent to download client', 'Envoyé au client de téléchargement'],
    sort: ['Sort by', 'Trier par'], best: ['Best match', 'Meilleur choix'], french: ['French first', 'Français d’abord'],
    small: ['Smallest first', 'Plus petits'], large: ['Largest first', 'Plus gros'], seeders: ['Most seeders', 'Plus de sources'], newest: ['Newest', 'Plus récents'],
    hideJunk: ['Hide CAM, disc, 3D', 'Masquer CAM, disque, 3D'], accepted: ['Accepted only', 'Acceptées seulement'],
    filters: ['Filters', 'Filtres'], language: ['Audio', 'Audio'], resolution: ['Resolution', 'Résolution'],
    protocol: ['Protocol', 'Protocole'], availability: ['Availability', 'Disponibilité'],
    maxSize: ['Maximum size', 'Taille maximale'], anySize: ['Any size', 'Toute taille'], filter: ['Filter by name', 'Filtrer par nom'], releases: ['releases', 'versions'],
    more: ['Show more', 'Afficher plus'], reset: ['Reset filters', 'Réinitialiser les filtres'], noMatch: ['Nothing matches these filters.', 'Rien ne correspond à ces filtres.'],
    rejected: ['Rejected by Radarr', 'Refusée par Radarr'],
    banner: ['rejected by your Radarr profile. Main reasons:', 'refusées par votre profil Radarr. Raisons principales :'],
    seed: ['seeders', 'sources'], days: ['days old', 'jours'], size: ['GB', 'Go'],
    attention: ['Needs attention', 'À vérifier'], progress: ['In progress', 'En cours'], waiting: ['Waiting for a release', 'Version à choisir'], done: ['Downloaded', 'Terminés'],
    stalled: ['Stalled', 'Bloqué'], byteRate: ['B/s', 'o/s'], mbs: ['MB/s', 'Mo/s'], kbs: ['KB/s', 'Ko/s'], noEta: ['— left', '— restant'], attemptN: ['Attempt', 'Tentative'],
    attemptSame: ['this release was already sent on', 'cette version a déjà été envoyée le'], prevStall: ['the earlier try stalled at', 'l’essai précédent s’est bloqué à'],
    stallTorrent: ['Nothing received for at least 3 min (0 B/s). Usually no peers: too few seeders, or your torrent client cannot be reached from outside (open its listening port).',
      'Rien reçu depuis au moins 3 min (0 o/s). Souvent aucune source : trop peu de sources, ou votre client torrent n’est pas joignable de l’extérieur (ouvrez son port d’écoute).'],
    stallUsenet: ['Nothing received for at least 3 min (0 B/s). Check SABnzbd and your Usenet provider (account, connections, VPN).',
      'Rien reçu depuis au moins 3 min (0 o/s). Vérifiez SABnzbd et votre fournisseur Usenet (compte, connexions, VPN).'],
    clientSays: ['Client state', 'État du client'],
    failedFast: ['Radarr gave no reason. It failed', 'Radarr n’a donné aucune raison. Échec'], failedFast2: ['s after being sent, which usually means the files are incomplete or removed at the provider.', 's après l’envoi, ce qui signifie souvent que les fichiers sont incomplets ou supprimés chez le fournisseur.'],
    failedSlow: ['Radarr gave no reason for this failure.', 'Radarr n’a donné aucune raison pour cet échec.'],
    queued: ['Queued', 'En file'], paused: ['Paused', 'En pause'], downloading: ['Downloading', 'Téléchargement'], importing: ['Importing', 'Importation'],
    downloaded: ['Downloaded', 'Téléchargé'], left: ['left', 'restant'], history: ['History', 'Historique'], noHistory: ['No history yet.', 'Aucun historique.'],
    empty: ['Nothing requested yet. Search a movie and choose a release.', 'Aucune demande. Cherchez un film et choisissez une version.'],
    choose: ['Choose release', 'Choisir une version'], other: ['Another version', 'Autre version'], remove: ['Remove from list', 'Retirer de la liste'],
    open: ['Find in Jellyfin', 'Voir dans Jellyfin'], refresh: ['Refresh', 'Actualiser'], updated: ['Updated', 'Mis à jour'],
    loadError: ['Could not load. Check the Release Picker settings.', 'Chargement impossible. Vérifiez les réglages de Release Picker.'],
    failed: ['Request failed. Check Radarr before retrying.', 'La requête a échoué. Vérifiez Radarr avant de réessayer.'],
    grabbed: ['Sent to download client', 'Envoyé au client'], imported: ['Imported', 'Importé'], downloadFailed: ['Download failed', 'Échec du téléchargement'],
    stillOpen: ['This request is still open.', 'Cette demande est toujours ouverte.'],
    failedBefore: ['Already failed', 'A déjà échoué'], caution: ['Caution', 'Prudence'], noIssue: ['No known issue', 'Aucun problème connu'],
    fresh: ['posted less than 2 h ago, may still be uploading', 'publiée il y a moins de 2 h, peut-être incomplète'],
    old: ['very old, may have expired at your provider', 'très ancienne, peut avoir expiré chez votre fournisseur'],
    expiredPost: ['older than your Usenet retention, likely gone', 'plus ancienne que votre rétention Usenet, probablement disparue'],
    nearExpiry: ['close to your Usenet retention, may be incomplete', 'proche de votre rétention Usenet, peut être incomplète'],
    noSeeders: ['no seeders, will not download', 'aucune source, ne se téléchargera pas'],
    fewSeeders: ['few seeders, may stall', 'peu de sources, risque de blocage'],
    thin: ['unusually small for its resolution', 'anormalement petite pour sa résolution'],
    unreliable: ['downloads failed from this indexer', 'téléchargements échoués avec cet indexeur'],
    healthNote: ['Radarr cannot check that a Usenet post is complete. These are warnings from past results and the post itself.', 'Radarr ne peut pas vérifier qu’un envoi Usenet est complet. Ce sont des indices tirés des résultats passés et de l’envoi.'],
    chkTitle: ['Check setup', 'Vérifier la configuration'], chkRunning: ['Testing your download clients and indexers. This can take a minute…', 'Test des clients de téléchargement et des indexeurs. Cela peut prendre une minute…'],
    chkClients: ['Download clients', 'Clients de téléchargement'], chkIndexers: ['Indexers', 'Indexeurs'], chkRecent: ['Your downloads, last 30 days', 'Vos téléchargements, 30 derniers jours'],
    chkWorking: ['Working', 'Fonctionne'], chkDone: ['completed', 'terminés'], chkFailed: ['failed', 'échoués'], chkSpeed: ['typical speed', 'vitesse typique'],
    chkNone: ['No finished downloads in the last 30 days.', 'Aucun téléchargement terminé ces 30 derniers jours.'],
    chkLowUsenet: ['Many Usenet downloads fail. Missing articles at a single provider are the usual cause: add a second provider on another backbone, and keep SABnzbd outside the VPN.', 'Beaucoup de téléchargements Usenet échouent. La cause habituelle est un fournisseur unique qui manque d’articles : ajoutez un second fournisseur sur un autre backbone et gardez SABnzbd hors du VPN.'],
    chkNote: ['Radarr can test that SABnzbd and your indexers answer, but not your Usenet provider. The success rate is the best sign of its health. Speed is measured from grab to import, so it includes queue time and unpacking.', 'Radarr peut tester que SABnzbd et vos indexeurs répondent, mais pas votre fournisseur Usenet. Le taux de réussite est le meilleur indice de sa santé. La vitesse est mesurée de l’envoi à l’import, donc elle inclut l’attente et la décompression.'],
    usenet: ['Usenet', 'Usenet'], torrent: ['Torrent', 'Torrent'],
    retryWaiting: ['Automatic retry is waiting for the download client.', 'La relance automatique attend le client de téléchargement.'],
    retrySearching: ['Searching for a replacement…', 'Recherche d’une autre version…'],
    retrySubmitted: ['Replacement sent. Waiting for it to appear in the queue…', 'Autre version envoyée. En attente dans la file…'],
    retryChecking: ['Checking whether the replacement reached the queue…', 'Vérification de l’envoi de l’autre version…'],
    retryLimit: ['Automatic retries are used up. Choose another release.', 'Plus de relances automatiques. Choisissez une autre version.'],
    retryNoRelease: ['No eligible replacement was found. Choose another release.', 'Aucun remplacement compatible trouvé. Choisissez une autre version.'],
    importedWaiting: ['Imported. Waiting for Jellyfin to find the movie…', 'Importé. En attente de détection par Jellyfin…'],
    readyInLibrary: ['Ready in Jellyfin', 'Disponible dans Jellyfin'],
    checkLibrary: ['Check Jellyfin library', 'Vérifier la bibliothèque Jellyfin'],
    trackingUnavailable: ['Status update failed. Checking again…', 'Échec de la mise à jour. Nouvelle vérification…'],
    trackingPaused: ['Live tracking ended. Open Requests for the latest status.', 'Le suivi est terminé. Ouvrez Demandes pour voir l’état actuel.'],
    grabRefused: ['Release refused. Choose another version.', 'Version refusée. Choisissez une autre version.'],
    refused: ['Refused', 'Refusée'],
    expired: ['This list may have expired. Search again.', 'Cette liste a peut-être expiré. Relancez la recherche.'],
    unsure: ['Radarr did not answer in time. Check Requests before retrying.', 'Radarr n’a pas répondu à temps. Vérifiez Demandes avant de réessayer.'],
    next: ['Choose another release', 'Choisir une autre version'], view: ['View in Requests', 'Voir dans Demandes'],
    submitUnknown: ['Submission unconfirmed. Checking the download queue…', 'Envoi non confirmé. Vérification de la file…'],
    activeDownload: ['A download is already queued for this title.', 'Un téléchargement est déjà en file pour ce titre.'],
    replaceDownload: ['Cancel, block and choose another release', 'Annuler, bloquer et choisir une autre version'],
    watching: ['Following the download…', 'Suivi du téléchargement…'], seconds: ['s elapsed', 's écoulées'],
    sentState: ['Sent, not in the queue yet', 'Envoyé, pas encore dans la file'], lost: ['Disappeared from the download client', 'Disparu du client de téléchargement'],
    cancel: ['Cancel download', 'Annuler'], cancelBlock: ['Cancel and block this release', 'Annuler et bloquer cette version'],
    badFile: ['Bad file: block it', 'Mauvais fichier : bloquer'], unmonitor: ['Stop Radarr monitoring', 'Ne plus surveiller dans Radarr'],
    monitored: ['Radarr is monitoring this movie and may download on its own.', 'Radarr surveille ce film et peut télécharger seul.'],
    sure: ['Press again to confirm', 'Appuyez encore pour confirmer'], radarrWarns: ['Radarr reports a problem', 'Radarr signale un problème'],
    release: ['Release', 'Version'], sizeAge: ['Size and age', 'Taille et âge'], health: ['Health', 'Santé'], dayShort: ['d', 'j'],
    ignored: ['Download ignored', 'Téléchargement ignoré'], deleted: ['File deleted', 'Fichier supprimé'], renamed: ['File renamed', 'Fichier renommé']
  };
  function t(key) { return WORDS[key] ? WORDS[key][FR ? 1 : 0] : key; }

  function recovering(phase) {
    return ['retryWaiting', 'retrySearching', 'retrySubmitted', 'retryChecking'].indexOf(phase) >= 0;
  }
  function jellyfinItem(movie) {
    return ApiClient.getItems(ApiClient.getCurrentUserId(), {
      searchTerm: movie.title,
      IncludeItemTypes: movie.isSeries ? 'Series' : 'Movie',
      Recursive: true,
      Fields: 'ProviderIds'
    }).then(function (result) {
      return (result.Items || []).find(function (i) {
        return i.ProviderIds && (movie.isSeries
          ? String(i.ProviderIds.Tvdb) === String(movie.tvdbId)
          : String(i.ProviderIds.Tmdb) === String(movie.tmdbId));
      });
    });
  }

  function el(tag, text, parent, className) {
    var node = document.createElement(tag);
    if (text !== undefined && text !== null) node.textContent = text;
    if (className) node.className = className;
    if (parent) parent.appendChild(node);
    return node;
  }
  // Styled by class only: Jellyfin's custom-element polyfill rejects createElement's { is } option.
  // With an icon name the button is icon-only on wide screens: the label stays for screen readers, the tooltip and phones.
  function button(label, parent, click, extra, iconName) {
    var b = el('button', null, parent, 'ui-btn ' + (extra || '') + (iconName ? ' ui-icon' : ''));
    b.type = 'button';
    if (iconName) {
      var glyph = el('span', null, b, 'material-icons ' + iconName);
      glyph.setAttribute('aria-hidden', 'true');
      b.title = label;
    }
    el('span', label, b, iconName ? 'ui-label' : '');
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
  // Radarr writes a time left as d.hh:mm:ss ("2.01:11:29" is 2 days 1 h): show the two largest units.
  function timeLeft(text) {
    var m = /^(?:(\d+)\.)?(\d+):(\d+):(\d+)/.exec(String(text));
    if (!m) return String(text);
    var d = Number(m[1] || 0), h = Number(m[2]), min = Number(m[3]);
    if (d) return d + ' d ' + h + ' h';
    if (h) return h + ' h ' + min + ' min';
    return Math.max(1, min) + ' min';
  }
  function speedText(bytes) {
    return bytes >= 1048576 ? (bytes / 1048576).toLocaleString(FR ? 'fr-FR' : 'en-US', { maximumFractionDigits: 1 }) + ' ' + t('mbs')
      : Math.round(bytes / 1024) + ' ' + t('kbs');
  }
  function api(path, body) {
    var options = { url: ApiClient.getUrl('ReleasePicker/' + path), type: body ? 'POST' : 'GET', dataType: 'json' };
    if (body) { options.data = JSON.stringify(body); options.contentType = 'application/json'; }
    return ApiClient.ajax(options).catch(function (response) {
      if (!response || !response.json) {
        var error = new Error(t('failed'));
        error.transport = true;
        throw error;
      }
      return response.json().then(
        function (data) {
          var error = new Error(data.error || t('failed'));
          error.code = data.code;
          throw error;
        },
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
    img.onerror = function () {
      if (img.parentNode) img.parentNode.replaceChild(icon('movie'), img);
      else img.remove();
    };
    img.src = src;
    return img;
  }

  var css = el('style', [
    /* Tokens: neutral surfaces, one accent, 4px spacing steps, 36px controls. */
    '.rp-box{--surface:#16181c;--raised:#202329;--line:rgba(255,255,255,.1);--text:rgba(255,255,255,.92);--muted:rgba(255,255,255,.58);--accent:#00a4dc;--ok:#4cc38a;--warn:#e5b454;--bad:#ef6f6c;color:var(--text);color-scheme:dark;font-size:14px;line-height:1.45}',
    '.ui-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:36px;margin:0;padding:0 14px;font:inherit;font-weight:500;color:var(--text);background:rgba(255,255,255,.04);border:1px solid var(--line);border-radius:8px;cursor:pointer;white-space:nowrap;transition:background .15s,border-color .15s,filter .15s}',
    '.ui-btn:hover{background:rgba(255,255,255,.09);border-color:rgba(255,255,255,.2)}.ui-btn:disabled{opacity:.45;cursor:default}',
    '.ui-btn.button-submit{background:var(--accent);border-color:var(--accent);color:#fff}.ui-btn.button-submit:hover{filter:brightness(1.1)}',
    '.ui-btn.block{display:flex;width:100%;margin-top:12px}',
    '.ui-btn.ui-icon{width:36px;padding:0;flex:none}.ui-btn.ui-icon .material-icons{font-size:20px}',
    '.ui-btn.ui-icon .ui-label{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}',
    '.ui-btn.ui-icon.rp-armed{width:auto;padding:0 14px}.ui-btn.ui-icon.rp-armed .ui-label{position:static;width:auto;height:auto;overflow:visible;clip:auto}',
    '.ui-btn.ui-icon.rp-close{border-color:transparent;background:transparent;border-radius:999px}',
    '.rp-box :focus-visible,.rp-view :focus-visible{outline:2px solid var(--accent);outline-offset:2px}',
    '.ui-badge{display:inline-flex;align-items:center;padding:1px 7px;border:1px solid var(--line);border-radius:5px;font-size:11px;font-weight:600;line-height:18px;color:var(--muted);background:rgba(255,255,255,.03)}',
    '.ui-badge.accent{color:#fff;border-color:rgba(0,164,220,.65);background:rgba(0,164,220,.22)}',
    '.ui-badge.proto-usenet{color:#5eead4;border-color:rgba(94,234,212,.35);background:rgba(94,234,212,.1)}',
    '.ui-badge.proto-torrent{color:#fbbf24;border-color:rgba(251,191,36,.35);background:rgba(251,191,36,.1)}',
    '.ui-note{margin:10px 0 0;padding:8px 12px;border:1px solid var(--line);border-radius:8px;background:rgba(255,255,255,.02);color:var(--muted);font-size:13px}.ui-note summary{cursor:pointer;color:var(--text)}',
    '.ui-dot::before{content:"";display:inline-block;width:6px;height:6px;margin-right:6px;border-radius:50%;vertical-align:middle;background:var(--tone,var(--muted))}',
    '.rp-poster{width:56px;aspect-ratio:2/3;object-fit:cover;border-radius:6px;flex:0 0 auto;background:var(--raised)}',

    /* Picker */
    '.rp-overlay{position:fixed;inset:0;z-index:1200;background:rgba(0,0,0,.76);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:24px}',
    '.rp-box{box-sizing:border-box;display:flex;flex-direction:column;width:min(1040px,100%);height:min(800px,100%);background:var(--surface);border:1px solid rgba(255,255,255,.12);border-radius:16px;overflow:hidden;box-shadow:0 24px 80px rgba(0,0,0,.65)}',
    '.rp-head,.rp-scroll{--rp-inset:24px;padding-inline:var(--rp-inset)}',
    '.rp-head{padding-block:20px 16px;border-bottom:1px solid var(--line);background:rgba(255,255,255,.02)}',
    '.rp-title{display:flex;align-items:flex-start;gap:12px}.rp-title .rp-poster{width:40px;border-radius:8px;box-shadow:0 4px 12px rgba(0,0,0,.4)}.rp-title-copy{flex:1;min-width:0;align-self:center}',
    '.rp-title h2{margin:0;font-size:24px;line-height:28px;font-weight:650;letter-spacing:-.02em;overflow-wrap:anywhere}.rp-title-context{margin-top:4px;color:var(--muted);font-size:13px;line-height:20px}',
    '.rp-box .ui-btn{box-sizing:border-box;height:40px;padding-inline:12px}.rp-box .ui-btn.ui-icon{width:40px;padding-inline:0}.rp-box .rp-close{margin-inline-end:-8px}',
    '.rp-status:not(:empty){margin-top:8px;color:var(--muted);font-size:13px}.rp-watch{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:8px;padding:8px 12px;border:1px solid var(--line);border-radius:8px;background:rgba(0,164,220,.06)}.rp-watch-info{flex:1;min-width:200px}.rp-watch-msg{font-size:13px;font-weight:500}.rp-watch progress{display:block;width:100%;height:4px;margin-top:4px;appearance:none;border:0;border-radius:999px;overflow:hidden;background:var(--raised)}.rp-watch progress::-webkit-progress-bar{background:var(--raised)}.rp-watch progress::-webkit-progress-value{background:var(--accent)}.rp-watch progress::-moz-progress-bar{background:var(--accent)}.rp-view-requests{margin-left:auto}',
    '.rp-bar[hidden]{display:none}.rp-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:12px}',
    '.rp-filter-panel{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,152px),1fr));gap:12px 16px;margin-top:8px;padding:12px;background:var(--raised);border:1px solid var(--line);border-radius:12px;max-height:min(32dvh,224px);overflow:auto}',
    '.rp-filter-panel[hidden]{display:none}.rp-filter-panel fieldset{min-width:0;margin:0;padding:0;border:0}',
    '.rp-filter-panel legend,.rp-filter-caption{display:block;margin-bottom:4px;padding:0;color:var(--muted);font-size:12px;font-weight:600;line-height:16px}',
    '.rp-filter-option{display:flex;align-items:center;gap:8px;min-height:32px;font-size:13px;cursor:pointer}',
    '.rp-filter-option input{width:16px;height:16px;margin:0;accent-color:var(--accent)}',
    '.rp-filter-size .rp-reset{display:flex;margin-top:8px}',
    '.rp-filters[aria-expanded=true],.rp-filters[data-active]{border-color:#4496ae;background:rgba(0,164,220,.12)}',
    '.rp-chip,.rp-field{box-sizing:border-box;height:32px;margin:0;padding:0 12px;font:inherit;font-size:13px;color:var(--text);background:rgba(255,255,255,.04);border:1px solid var(--line);border-radius:999px;cursor:pointer;transition:background .15s,border-color .15s,color .15s}',
    '.rp-chip:hover{background:rgba(255,255,255,.09);border-color:rgba(255,255,255,.22)}',
    '.rp-chip small{margin-left:4px;color:var(--muted);font-size:11px}.rp-chip[aria-pressed=true]{background:rgba(0,164,220,.2);border-color:rgba(0,164,220,.6);color:#fff;font-weight:600}.rp-chip[aria-pressed=true] small{color:rgba(255,255,255,.8)}',
    '.rp-field{border-radius:8px;height:40px}.rp-field option{background:var(--raised)}.rp-text{flex:1;min-width:160px;cursor:text}.rp-sort{min-width:0;max-width:100%}',
    '.rp-count{display:block;margin-top:12px;color:var(--muted);font-size:12px;line-height:16px;font-variant-numeric:tabular-nums}',
    '.rp-scroll{flex:1;min-height:0;overflow:auto;scrollbar-gutter:stable;padding-block:0 24px}',
    '.rp-colhead,.rp-release{display:grid;grid-template-columns:minmax(0,1fr) 120px minmax(124px,168px) 128px;column-gap:16px;align-items:center;padding-inline:12px;border:1px solid transparent}',
    '.rp-colhead{position:sticky;top:0;z-index:1;padding-block:12px 8px;background:var(--surface);color:var(--muted);font-size:12px;font-weight:600;line-height:16px}',
    '.rp-release{margin-top:8px;padding-block:12px;border-color:var(--line);border-radius:12px;background:rgba(255,255,255,.025);transition:background .15s,border-color .15s}',
    '.rp-release:hover{background:rgba(255,255,255,.05);border-color:rgba(255,255,255,.18)}',
    '.rp-release.rp-best{border-color:rgba(0,164,220,.48);background:rgba(0,164,220,.08)}',
    '.rp-box .ui-btn.rp-grab{width:100%;font-size:13px}.rp-release .rp-grab .material-icons{font-size:16px}',
    '.rp-box .rp-grab.button-submit{background:#087594;border-color:#087594}',
    '.rp-main{min-width:0}.rp-line{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center}.rp-spec{font-weight:650;font-size:14px;line-height:20px}',
    '.rp-box .ui-badge{box-sizing:border-box;min-height:20px;padding:0 8px;border-radius:4px;line-height:16px}',
    '.rp-name{display:block;width:100%;margin:4px 0 0;padding:0;text-align:left;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;line-height:16px;color:var(--muted);background:none;border:0;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.rp-name:hover{color:var(--text)}.rp-name[aria-expanded=true]{white-space:normal;overflow-wrap:anywhere}',
    '.rp-num strong{display:block;font-weight:600;line-height:20px;font-variant-numeric:tabular-nums}.rp-num span,.rp-why{display:block;color:var(--muted);font-size:12px;line-height:16px;overflow-wrap:anywhere}',
    '.rp-state{font-size:13px;line-height:20px}.rp-state details{font-size:12px;line-height:16px;color:var(--muted);overflow-wrap:anywhere}.rp-state summary{cursor:pointer}',
    '.rp-error:not(:empty){margin-top:4px;color:var(--bad);font-size:12px}',
    '.rp-foot{margin-top:16px;color:var(--muted);font-size:12px}.rp-intro{margin:16px 0 0;color:var(--muted)}',
    '@keyframes rpPulse{0%,100%{opacity:.45}50%{opacity:.85}}',
    '.rp-skel-row{height:68px;margin-top:8px;border-radius:10px;background:rgba(255,255,255,.05);border:1px solid var(--line);animation:rpPulse 1.3s ease-in-out infinite}',

    /* Requests */
    '.rp-view{--text:var(--jf-palette-text-primary,inherit);--muted:var(--jf-palette-text-secondary,currentColor);--line:var(--jf-palette-divider,rgba(128,128,128,.32));--raised:var(--jf-palette-action-hover,rgba(128,128,128,.18));--accent:var(--jf-palette-primary-main,#00a4dc);--bad:var(--jf-palette-error-light,#ef6f6c);--warn:#e5b454;--ok:#4cc38a;position:fixed;left:0;right:0;bottom:0;z-index:1000;overflow:auto;padding:24px 24px 48px;color:var(--text);background:var(--jf-palette-background-default,var(--rp-page-bg));line-height:1.45}',
    '.rr-wrap{max-width:960px;margin:0 auto}',
    '.rr-section-head{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px}.rr-section-head .sectionTitle{margin:0}.rr-top{display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px}.rr-top h1{flex:1 0 auto;margin:0;font-size:24px;line-height:32px}',
    '.rr-tools,.rr-actions,.rr-more-buttons{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center}',
    '.rp-view .emby-button{margin:0;min-height:40px}.rp-view .sectionTitle{margin:0 0 8px}',
    '.rr-tabs{display:flex;gap:8px;margin-top:16px;overflow-x:auto;border-bottom:1px solid var(--line);padding:4px 0}',
    '.rr-tabs[hidden]{display:none}.rr-tabs .emby-button{flex:none;white-space:nowrap;border-bottom:4px solid transparent;border-radius:0}.rr-tabs .emby-button[aria-pressed=true]{border-bottom-color:var(--accent)}',
    '.rr-meta,.rr-status{color:inherit;opacity:.72;font-size:13px;overflow-wrap:anywhere}',
    '.rr-status:not(:empty),.rr-action:not(:empty){margin-top:12px}.rr-action{color:var(--bad)}',
    '.rr-section{margin:24px 0 0}.rr-list,.rr-history{padding:0}',
    '.rr-item,.rr-film{display:grid;grid-template-columns:48px minmax(0,1fr) auto;gap:8px 16px;align-items:start;padding:12px 0;border-bottom:1px solid var(--line);margin:0}',
    '.rr-item .rp-poster,.rr-film .rp-poster{width:48px;border-radius:4px}',
    '.rr-title{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 8px;font-size:16px;font-weight:600;line-height:24px;overflow-wrap:anywhere}.rr-title small{font-size:13px;font-weight:400;opacity:.72}',
    '.rr-state{margin-top:4px;font-size:13px}.rr-item progress{display:block;width:100%;max-width:440px;height:4px;margin:8px 0 4px;appearance:none;border:0;border-radius:4px;overflow:hidden;background:var(--raised)}',
    '.rr-item progress::-webkit-progress-bar{background:var(--raised)}.rr-item progress::-webkit-progress-value{background:var(--accent)}.rr-item progress::-moz-progress-bar{background:var(--accent)}',
    '.rr-error{margin-top:4px;color:var(--bad);font-size:13px;overflow-wrap:anywhere}',
    '.rr-actions{justify-content:flex-end;align-items:flex-start}.rr-more{flex-basis:100%}.rr-more>summary,.rr-evbox>summary{cursor:pointer;padding:4px 0}',
    '.rr-check:not(:empty){margin-top:16px;padding:12px 0;border-block:1px solid var(--line)}.rr-check h3{margin:12px 0 4px;font-size:13px;font-weight:600}.rr-check h3:first-child{margin-top:0}.rr-checkrow{display:flex;flex-wrap:wrap;gap:4px 12px;padding:4px 0}.rr-checknote{margin-top:12px}',
    '.rr-evgroup,.rr-evbox{margin-top:8px}.rr-evtitle{font-size:13px;font-weight:600}.rr-evbox>summary{font-size:13px}',
    '.rr-event{display:grid;grid-template-columns:120px minmax(0,1fr);column-gap:12px;margin-top:4px;font-size:12px}.rr-event time{opacity:.72;font-variant-numeric:tabular-nums}',

    /* Search section & cards */
    '.rp-search-section{margin-top:24px;padding-top:16px;border-top:1px solid rgba(255,255,255,.08)}',
    '.rp-search-head{display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin-bottom:12px}',
    '.rp-search-head .sectionTitle{margin:0!important;padding:0!important}',
    '.rp-seg{display:inline-flex;padding:2px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);border-radius:8px;gap:2px}',
    '.rp-seg-btn{height:30px;padding:0 12px;border:0;border-radius:6px;background:transparent;color:rgba(255,255,255,.72);font:inherit;font-size:13px;font-weight:500;cursor:pointer;transition:background .15s,color .15s}',
    '.rp-seg-btn:hover{color:#fff;background:rgba(255,255,255,.07)}',
    '.rp-seg-btn[aria-pressed=true]{background:#00a4dc;color:#fff;font-weight:600}',
    '.rp-search-meta{margin-left:auto;color:rgba(255,255,255,.56);font-size:13px}',
    '.rp-search-status{margin:8px 0 12px;color:rgba(255,255,255,.68);font-size:13px}',
    '.rp-card{transition:transform .16s ease,filter .16s ease}',
    '.rp-card:hover{transform:translateY(-3px)}',
    '.rp-card .cardImageContainer{border:1px solid rgba(255,255,255,.1);border-radius:8px;overflow:hidden;box-shadow:0 8px 22px rgba(0,0,0,.4)}',
    '.rp-card-cta{position:absolute;inset:auto 8px 8px 8px;padding:6px 8px;border-radius:6px;background:rgba(0,164,220,.92);color:#fff;font-size:12px;font-weight:600;text-align:center;opacity:0;transform:translateY(4px);transition:opacity .15s,transform .15s;pointer-events:none}',
    '.rp-card:hover .rp-card-cta,.rp-card:focus-visible .rp-card-cta{opacity:1;transform:translateY(0)}',
    '.rp-card-skel .cardImageContainer{background:rgba(255,255,255,.06);animation:rpPulse 1.3s ease-in-out infinite}',
    '.rp-card-skel .cardText{height:14px;width:72%;margin:8px auto 0;border-radius:4px;background:rgba(255,255,255,.06);animation:rpPulse 1.3s ease-in-out infinite}',
    '@media (hover:none){.rp-card-cta{opacity:.92;transform:none}}',
    '.rp-card-pill{position:absolute;top:8px;left:8px;padding:2px 7px;border-radius:5px;background:rgba(16,16,16,.82);backdrop-filter:blur(4px);border:1px solid rgba(255,255,255,.14);color:#fff;font-size:11px;font-weight:600;letter-spacing:.02em}',
    '.rp-card-pill.series{border-color:rgba(0,164,220,.5);color:#6bd4ff}',
    '.rp-card-title{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;line-height:1.3;margin-top:6px}',
    '.rp-seasons{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}',
    '.rp-seasons .rp-chip{height:30px;padding:0 10px;font-size:12px}',
    '.rp-season-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px;margin-top:14px}',
    '.rp-season-card{display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:14px;border:1px solid var(--line);border-radius:10px;background:rgba(255,255,255,.03);color:var(--text);font:inherit;cursor:pointer;text-align:left;transition:background .15s,border-color .15s,transform .15s}',
    '.rp-season-card:hover{background:rgba(0,164,220,.08);border-color:rgba(0,164,220,.45);transform:translateY(-2px)}',
    '.rp-season-card strong{font-size:15px;font-weight:600}.rp-season-card span{font-size:12.5px;color:var(--muted)}',
    '.rp-season-card.done{border-color:rgba(76,195,138,.35)}',
    '.rp-season-auto,.rp-card-auto{display:inline-flex;align-items:center;justify-content:center;gap:5px;width:100%;height:30px;margin-top:6px;padding:0 10px;border:1px solid rgba(0,164,220,.55);border-radius:7px;background:rgba(0,164,220,.16);color:#fff;font:inherit;font-size:12px;font-weight:600;cursor:pointer;transition:background .15s,border-color .15s}',
    '.rp-season-auto:hover,.rp-card-auto:hover{background:#00a4dc;border-color:#00a4dc}.rp-season-auto:disabled,.rp-card-auto:disabled{opacity:.55;cursor:default}',

    /* Menu entry */
    '[data-problems]::after{content:attr(data-problems);background:#d9453d;color:#fff;border-radius:1em;padding:0 .4em;margin-left:.2em;font-size:.75em;line-height:1.5}',
    '.rp-drawer[data-problems]::after{margin-inline-start:auto;flex:none}',
    '.rp-nav:not(.rp-drawer){display:inline-flex;align-items:center;gap:.35em;color:inherit;text-decoration:none;cursor:pointer}',

    '@media (max-width:700px){',
    '.rp-overlay{padding:0}.rp-box{width:100%;height:100dvh;border:0;border-radius:0}.rp-head,.rp-scroll{--rp-inset:16px}.rp-head{padding-block:16px 12px}.rp-scroll{padding-top:4px}.rp-title .rp-poster{display:none}.rp-title h2{font-size:20px;line-height:24px}',
    '.rp-box .ui-btn,.rp-box .rp-field{height:44px}.rp-box .ui-btn.ui-icon{width:44px}.rp-bar .rp-text{flex-basis:100%}.rp-sort{flex:1}.rp-filter-option{min-height:36px}',
    '.rp-colhead{display:none}.rp-release{grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px 12px}.rp-release>.rp-main,.rp-release>.ui-btn{grid-column:1/-1}',
    '.rp-view{padding:16px 16px 32px}.rr-top h1{flex-basis:100%}.rr-top .emby-button,.rr-tabs .emby-button,.rr-actions .emby-button{min-height:44px}',
    '.rr-item,.rr-film{grid-template-columns:48px minmax(0,1fr);gap:8px 12px}.rr-actions{grid-column:2;justify-content:flex-start}.rr-event{grid-template-columns:1fr}}'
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
    var source = has('REMUX|BLURAY|BDRIP|BRRIP') ? 0 : has('WEB DL|WEBDL') ? 1 : has('WEBRIP|WEB') ? 2 : has('HDTV') ? 3 : 4;
    return {
      sourceRank: source,
      efficient: has('AV1|X265|H265|H 265|HEVC'),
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
  // How well the file size fits what looks good for its resolution, in MB per minute so long and short films score alike.
  // For series, scale the runtime by the number of episodes in the season pack or multi-episode release.
  // Band 0 is inside the ideal range (about 2 GB for a 2 hour 1080p film), 3 is far outside it.
  function sizeFit(r, d) {
    var episodes = r.fullSeason ? (r.seasonEpisodeCount > 0 ? r.seasonEpisodeCount : 10)
      : (r.episodeNumbers && r.episodeNumbers.length ? r.episodeNumbers.length : 1);
    var baseRuntime = r.runtime > 0 ? r.runtime : (r.fullSeason || (r.episodeNumbers && r.episodeNumbers.length) ? 45 : 115);
    var perMinute = r.size / 1048576 / (baseRuntime * episodes);
    var eff = d.efficient;
    var range = { 1080: eff ? [12.5, 24, 8] : [14, 28, 11], 720: eff ? [8, 14, 5] : [10, 18, 7], 2160: [35, 70, 25] }[d.resolution];
    if (!range || !(perMinute > 0)) return { band: 0, distance: 0, ratio: 1, perMinute: perMinute, floor: range ? range[2] : 0 };
    var ratio = perMinute < range[0] ? range[0] / perMinute : perMinute > range[1] ? perMinute / range[1] : 1;
    return {
      band: ratio <= 1 ? 0 : ratio <= 1.4 ? 1 : ratio <= 2 ? 2 : 3,
      distance: Math.abs(Math.log(perMinute / Math.sqrt(range[0] * range[1]))),
      ratio: ratio, perMinute: perMinute, floor: range[2]
    };
  }
  // Set from the plugin settings before the first ranking; these are the defaults.
  var prefs = { retentionDays: 3000, minSeeders: 5, preferUsenet: true, preferFresh: true };
  var prefsLoaded = false;
  function loadPrefs() {
    if (prefsLoaded) return Promise.resolve();
    return api('Preferences').then(function (p) { prefs = p; prefsLoaded = true; }).catch(function () {});
  }
  // 2 = will almost certainly not download, 1 = risky, 0 = nothing known against it.
  function health(r, d) {
    if (r.failedBefore) return { level: 2, label: t('failedBefore'), reasons: [] };
    var reasons = [], level = 0;
    function flag(severity, text) { reasons.push(text); level = Math.max(level, severity); }
    var usenet = r.protocol === 'usenet', torrent = r.protocol === 'torrent';
    var hours = usenet && r.ageHours !== undefined && r.ageHours !== null ? r.ageHours : (r.age || 0) * 24;
    if (usenet && hours < 2) flag(1, t('fresh'));
    if (usenet && prefs.retentionDays > 0) {
      if (r.age > prefs.retentionDays) flag(2, t('expiredPost'));
      else if (r.age > prefs.retentionDays * 0.9) flag(1, t('nearExpiry'));
    } else if (usenet && r.age > 2500) flag(1, t('old'));
    if (torrent && !r.seeders) flag(2, t('noSeeders'));
    else if (torrent && r.seeders < prefs.minSeeders) flag(1, t('fewSeeders') + ' (' + r.seeders + ')');
    var fit = sizeFit(r, d);
    var hasKnownEpisodes = !r.fullSeason || r.seasonEpisodeCount > 0;
    if (r.runtime > 0 && hasKnownEpisodes && fit.floor && fit.perMinute < fit.floor) flag(1, t('thin'));
    if (r.indexerTotal >= 5 && r.indexerFailed / r.indexerTotal >= 0.4) flag(1, r.indexerFailed + ' / ' + r.indexerTotal + ' ' + t('unreliable'));
    return { level: level, label: level ? t('caution') : t('noIssue'), reasons: reasons };
  }
  // Lower sorts first. Hard problems come last whatever else is good, then the preferred protocol (Usenet
  // first, torrent only as a fallback), then Radarr's own order of importance: language and quality, then how alive the release looks, then size.
  function bestKey(item) {
    if (Array.isArray(item.release.rankKey)) return item.release.rankKey;
    var r = item.release, d = item.info, h = health(r, d);
    var rank = { 1080: 0, 720: 1, 2160: 2 }[d.resolution];
    var fit = sizeFit(r, d);
    var torrent = r.protocol === 'torrent';
    var protocol = torrent === prefs.preferUsenet ? 1 : 0;
    // Seeders only matter while they are few: 20 or more is a strong swarm, and past that size decides.
    var swarm = torrent && r.seeders < 20 ? 1 : 0;
    // Old Usenet posts are the ones most often taken down: within the same size fit, newer first.
    var stale = torrent || prefs.preferFresh === false ? 0 : r.age <= 14 ? 0 : r.age <= 90 ? 1 : r.age <= 365 ? 2 : r.age <= 1000 ? 3 : 4;
    var isSeriesRelease = r.fullSeason !== undefined || (r.episodeNumbers && r.episodeNumbers.length > 0);
    var notFullSeason = isSeriesRelease && !r.fullSeason ? 1 : 0;
    return [
      r.failedBefore ? 1 : 0,
      r.rejected ? 1 : 0,
      d.junk ? 1 : 0,
      d.resolution >= 720 ? 0 : 1,
      h.level >= 2 || (torrent && r.seeders < prefs.minSeeders) ? 1 : 0,
      notFullSeason,
      protocol,
      -d.french,
      h.level,
      rank === undefined ? 3 : rank,
      fit.band,
      stale,
      d.sourceRank,
      swarm,
      fit.distance,
      r.size
    ];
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

  var dialog = null, opener = null, cache = {}, pending = {}, onGrab = null, onCloseCleanup = null, timers = [];

  function close() {
    if (!dialog) return;
    timers.forEach(clearInterval);
    timers = [];
    if (onCloseCleanup) {
      var cleanup = onCloseCleanup;
      onCloseCleanup = null;
      cleanup();
    }
    dialog.remove();
    dialog = null;
    document.body.style.overflow = '';
    if (opener && opener.isConnected) opener.focus();
  }

  function open(item) {
    close();
    opener = document.activeElement;
    var overlay = dialog = el('div', null, document.body, 'rp-overlay rp-dialog');
    var box = el('div', null, overlay, 'rp-box');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', item.title);
    document.body.style.overflow = 'hidden';
    overlay.addEventListener('click', function (event) { if (event.target === overlay) close(); });
    box.addEventListener('keydown', function (event) {
      if (event.key !== 'Tab') return;
      var items = Array.prototype.filter.call(box.querySelectorAll('button,select,input,summary'), function (n) { return !n.disabled && n.offsetParent; });
      var first = items[0], last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { last.focus(); event.preventDefault(); }
      else if (!event.shiftKey && document.activeElement === last) { first.focus(); event.preventDefault(); }
    });

    var isSeries = item._type === 'series' || (Boolean(item.tvdbId) && !item.tmdbId);
    var cacheKey = isSeries ? 's:' + item.tvdbId : 'm:' + item.tmdbId;
    var seasonList = isSeries && Array.isArray(item.seasons) ? item.seasons.filter(function (s) { return s.seasonNumber > 0; }) : [];
    var selectedSeason = isSeries ? (Number(item.seasonNumber) || (seasonList.length === 1 ? seasonList[0].seasonNumber : null)) : null;
    var seriesId = null;
    var addedId = null;
    var newlyAdded = false;
    var grabbed = false;
    var download = { busy: false, mediaId: 0 };
    var loadGen = 0;
    var activeClock = null;

    onCloseCleanup = function () {
      if (addedId && newlyAdded && !grabbed && !download.busy) {
        api('Abandon', { Id: addedId, IsSeries: isSeries, DeleteIfNew: true }).catch(function () {});
      }
    };

    var head = el('div', null, box, 'rp-head');
    var top = el('div', null, head, 'rp-title');
    var art = item.remotePoster || item.poster;
    if (art) poster(art, top);
    var title = el('div', null, top, 'rp-title-copy');
    el('h2', item.title + (item.year ? ' (' + item.year + ')' : ''), title);
    el('div', t('choose'), title, 'rp-title-context');
    button(t('close'), top, close, 'rp-close', 'close').focus();
    var status = el('div', item.hasFile ? t('hasFile') : '', head, 'rp-status');
    status.setAttribute('role', 'status');
    var seasonWrap = el('div', null, head);
    var controls = el('div', null, head);
    var scroll = el('div', null, box, 'rp-scroll');

    function ensureSeries(current) {
      if (seriesId && seasonList.length) return Promise.resolve();
      return api('Series', { TvdbId: item.tvdbId }).then(function (added) {
        seriesId = added.id;
        addedId = added.id;
        newlyAdded = newlyAdded || Boolean(added.newlyAdded);
        if (dialog !== current && newlyAdded && !grabbed) {
          api('Abandon', { Id: added.id, IsSeries: true, DeleteIfNew: true }).catch(function () {});
          return Promise.reject(new Error('closed'));
        }
        var gotSeasons = Array.isArray(added.seasons) && added.seasons.length
          ? Promise.resolve(added.seasons)
          : api('Seasons?seriesId=' + seriesId);
        return gotSeasons.then(function (seasons) {
          seasonList = (seasons || []).filter(function (s) { return s.seasonNumber > 0; });
          if (selectedSeason === null) {
            selectedSeason = seasonList.length ? seasonList[0].seasonNumber : -1;
          }
          if (dialog === current) renderSeasonBar();
        });
      });
    }
    function search(current) {
      if (!isSeries) {
        if (!pending[cacheKey]) {
          var request = Promise.all([
            loadPrefs(),
            api('Movies', { TmdbId: item.tmdbId })
          ]).then(function (res) {
            var added = res[1];
            addedId = added.id;
            newlyAdded = newlyAdded || Boolean(added.newlyAdded);
            if (dialog !== current && newlyAdded && !grabbed) {
              api('Abandon', { Id: added.id, IsSeries: false, DeleteIfNew: true }).catch(function () {});
              return Promise.reject(new Error('closed'));
            }
            return api('Releases?movieId=' + added.id);
          }).then(function (releases) {
            cache[cacheKey] = { at: Date.now(), mediaId: addedId, items: releases.map(function (r) { return { release: r, info: describe(r) }; }) };
          });
          pending[cacheKey] = { at: Date.now(), done: request };
          request.catch(function () {}).then(function () { delete pending[cacheKey]; });
        }
        return pending[cacheKey];
      }
      var holder = { at: Date.now(), done: null };
      holder.done = ensureSeries(current).then(function () {
        var key = cacheKey + ':' + selectedSeason;
        if (cache[key] && Date.now() - cache[key].at < 20 * 60000) return;
        if (!pending[key]) {
          var req = Promise.all([
            loadPrefs(),
            api('SeriesReleases?seriesId=' + seriesId + '&seasonNumber=' + selectedSeason)
          ]).then(function (res) {
            cache[key] = { at: Date.now(), mediaId: seriesId, items: res[1].map(function (r) { return { release: r, info: describe(r) }; }) };
          });
          pending[key] = { at: Date.now(), done: req };
          req.catch(function () {}).then(function () { delete pending[key]; });
        }
        return pending[key].done;
      });
      return holder;
    }
    function load() {
      var mine = ++loadGen;
      clearInterval(activeClock);
      controls.textContent = '';
      scroll.textContent = '';
      for (var k = 0; k < 5; k++) el('div', null, scroll, 'rp-skel-row');
      if (isSeries) renderSeasonBar();
      var current = dialog, running = search(current);
      function elapsed() {
        if (mine !== loadGen || dialog !== current) return;
        status.textContent = t('asking') + ' ' + Math.round((Date.now() - running.at) / 1000) + ' ' + t('seconds');
      }
      elapsed();
      activeClock = setInterval(elapsed, 1000);
      timers.push(activeClock);
      running.done.then(function () {
        if (mine !== loadGen || dialog !== current) return;
        clearInterval(activeClock);
        show();
      }).catch(function (e) {
        if (mine !== loadGen || dialog !== current) return;
        clearInterval(activeClock);
        status.textContent = e.message;
        if (!isSeries) radarrWarnings(scroll);
        button(t('again'), scroll, load, 'button-submit block rp-choose');
      });
    }
    var watching = null;
    function watch(result, title) {
      grabbed = true;
      download.busy = true;
      if (!head.isConnected) return;
      var line = head.querySelector('.rp-watch') || el('div', null, head, 'rp-watch');
      line.textContent = '';
      var info = el('div', null, line, 'rp-watch-info');
      var msg = el('div', t(result.state === 'uncertain' ? 'submitUnknown'
        : result.state === 'active' ? 'activeDownload' : 'watching'), info, 'rp-watch-msg ui-dot');
      msg.setAttribute('role', 'status');
      var hint = el('div', null, info, 'rp-why');
      var bar = el('progress', null, info);
      bar.max = 100;
      bar.setAttribute('aria-label', t('progress'));
      button(t('view'), line, function () { close(); location.hash = VIEW; }, 'rp-view-requests');
      var started = Date.now();
      var after = Date.parse(result.startedAt) || started;
      var release = result.title || title;
      var seen = false;
      var polling = false;
      var statusFailures = 0;
      var libraryCheck = 0;
      var libraryReady = false;
      clearInterval(watching);

      function alternatives(found) {
        if (line.querySelector('.rp-next')) return;
        var needsCancel = Boolean(found.queueId);
        var armed = false;
        button(t(needsCancel ? 'replaceDownload' : 'next'), line, function (control) {
          function reload() {
            clearInterval(watching);
            line.remove();
            download.busy = false;
            if (isSeries && found.seasonNumber > 0) selectedSeason = Number(found.seasonNumber);
            delete cache[isSeries ? cacheKey + ':' + selectedSeason : cacheKey];
            load();
          }

          if (!needsCancel) { reload(); return; }
          if (!armed) {
            armed = true;
            control.firstElementChild.textContent = t('sure');
            return;
          }
          control.disabled = true;
          api('Cancel', { QueueId: found.queueId, Blocklist: true, IsSeries: isSeries }).then(reload)
            .catch(function (e) {
              armed = false;
              control.disabled = false;
              control.firstElementChild.textContent = t('replaceDownload');
              msg.textContent = e.message;
            });
        }, 'rp-next');
      }

      function checkLibrary(found) {
        if (libraryReady || typeof ApiClient.getItems !== 'function' || Date.now() - libraryCheck < 8000) return;
        libraryCheck = Date.now();
        jellyfinItem(found).then(function (libraryItem) {
          if (!libraryItem || !line.isConnected || info.parentNode !== line) return;
          libraryReady = true;
          msg.textContent = t('readyInLibrary');
          button(t('open'), line, function () { close(); location.hash = '#/details?id=' + libraryItem.Id; },
            'button-submit rp-play');
          clearInterval(watching);
        }).catch(function () {});
      }

      function poll() {
        if (polling) return;
        if (Date.now() - started > 30 * 60000) {
          clearInterval(watching);
          bar.hidden = true;
          msg.textContent = t('trackingPaused');
          return;
        }
        polling = true;
        api('Requests').then(function (movies) {
          if (!line.isConnected || info.parentNode !== line) return;
          if (statusFailures >= 2 && hint.textContent === t('trackingUnavailable')) hint.textContent = '';
          statusFailures = 0;
          var found = movies.find(function (m) {
            return isSeries ? m.isSeries && m.tvdbId === item.tvdbId : !m.isSeries && m.tmdbId === item.tmdbId;
          });
          var recent = found && Date.parse(found.releaseAt) >= after - 1000;
          var same = found && found.release && found.release === release;
          // A prior failure or a file already in the library says nothing about this submission.
          if (!found || (!recent && !(same && (found.queueId || seen)))) {
            if (!seen && Date.now() - started >= 10 * 60000) {
              msg.textContent = t('unsure');
              alternatives({});
            }
            return;
          }

          seen = true;
          release = found.release || release;
          var waitingForRetry = recovering(found.recovery);
          var parts = [t(waitingForRetry ? found.recovery : found.state === 'sent' ? 'sentState'
            : found.state === 'downloaded' && !isSeries ? (libraryReady ? 'readyInLibrary' : 'importedWaiting') : found.state)];
          var problem = ['downloadFailed', 'attention', 'lost', 'stalled'].indexOf(found.state) >= 0;
          var recovery = line.querySelector('.rp-next');
          if (recovery && (waitingForRetry || !problem || recovery.dataset.queueId !== String(found.queueId || ''))) recovery.remove();
          if (problem) {
            bar.hidden = !waitingForRetry;
            bar.removeAttribute('value');
            if (!waitingForRetry) {
              alternatives(found);
              line.querySelector('.rp-next').dataset.queueId = String(found.queueId || '');
            }
          } else {
            bar.hidden = false;
            if (typeof found.progress === 'number') {
              parts.push(found.progress + '%');
              bar.value = found.progress;
            } else if (['importing', 'downloaded'].indexOf(found.state) >= 0) {
              bar.value = 100;
            } else {
              bar.removeAttribute('value');
            }
          }
          if (found.speed > 0) parts.push(speedText(found.speed));
          if (found.timeLeft && found.state === 'downloading') parts.push(timeLeft(found.timeLeft) + ' ' + t('left'));
          var guidance = !waitingForRetry && ['retryNoRelease', 'retryLimit'].indexOf(found.recovery) >= 0 ? t(found.recovery) : '';
          var detail = [guidance, found.detail].filter(Boolean).join(' ');
          if (hint.textContent !== detail) hint.textContent = detail;
          var message = parts.join(' · ');
          if (msg.textContent !== message) msg.textContent = message;
          msg.style.setProperty('--tone', problem && !waitingForRetry ? 'var(--bad)' : found.state === 'downloaded' ? 'var(--ok)' : 'var(--accent)');
          if (found.state === 'downloaded') {
            if (isSeries) clearInterval(watching);
            else checkLibrary(found);
          }
        }).catch(function () {
          if (++statusFailures >= 2 && hint.textContent !== t('trackingUnavailable')) hint.textContent = t('trackingUnavailable');
        }).then(function () { polling = false; });
      }

      watching = setInterval(poll, 4000);
      timers.push(watching);
      poll();
    }
    function renderSeasonBar() {
      seasonWrap.textContent = '';
      if (!isSeries || !seasonList.length) return;
      var bar = el('div', null, seasonWrap, 'rp-seasons');
      function seasonChip(label, num) {
        var b = el('button', label, bar, 'rp-chip');
        b.type = 'button';
        b.setAttribute('aria-pressed', String(selectedSeason === num));
        b.addEventListener('click', function () {
          if (selectedSeason === num) return;
          selectedSeason = num;
          var key = cacheKey + ':' + selectedSeason;
          if (cache[key] && Date.now() - cache[key].at < 20 * 60000) show();
          else load();
        });
      }
      seasonList.forEach(function (s) {
        seasonChip(t('season') + ' ' + s.seasonNumber, s.seasonNumber);
      });
      seasonChip(t('allSeasons'), -1);
    }
    function show() {
      var key = isSeries ? cacheKey + ':' + selectedSeason : cacheKey;
      var items = cache[key].items;
      controls.textContent = '';
      scroll.textContent = '';
      status.textContent = items.length ? '' : t('none');
      renderSeasonBar();
      if (!items.length) button(t('again'), scroll, load, 'button-submit block rp-choose');
      else {
        download.mediaId = cache[key].mediaId;
        releaseList(controls, scroll, status, items, function () {
          delete cache[key];
          load();
        }, watch, isSeries, download);
        if (!isSeries) radarrWarnings(scroll, true);
      }
    }

    function pickSeasonPrompt() {
      var current = dialog;
      controls.textContent = '';
      scroll.textContent = '';
      status.textContent = t('pickSeason');
      for (var k = 0; k < 3; k++) el('div', null, scroll, 'rp-skel-row');
      ensureSeries(current).then(function () {
        if (dialog !== current) return;
        if (seasonList.length <= 1) {
          selectedSeason = seasonList.length ? seasonList[0].seasonNumber : -1;
          load();
          return;
        }
        scroll.textContent = '';
        var grid = el('div', null, scroll, 'rp-season-grid');
        seasonList.forEach(function (s) {
          var st = s.statistics || {};
          var have = st.episodeFileCount || 0;
          var total = st.totalEpisodeCount || 0;
          var scard = el('div', null, grid, 'rp-season-card' + (total > 0 && have >= total ? ' done' : ''));
          scard.tabIndex = 0;
          scard.setAttribute('role', 'button');
          el('strong', t('season') + ' ' + s.seasonNumber, scard);
          if (total > 0) el('span', have + ' / ' + total + ' ' + t('epCount'), scard);
          var autoBtn = el('button', t('autoGrab'), scard, 'rp-season-auto');
          autoBtn.type = 'button';
          autoBtn.addEventListener('click', function (ev) {
            ev.stopPropagation();
            if (download.busy) return;
            autoBtn.disabled = true;
            autoBtn.textContent = t('picking');
            download.busy = true;
            status.textContent = t('asking');
            api('AutoGrab', { TvdbId: item.tvdbId, IsSeries: true, SeasonNumber: s.seasonNumber }).then(function (res) {
              autoBtn.textContent = t(res.state === 'sent' || !res.state ? 'sent' : 'view');
              status.textContent = res.state === 'sent' || !res.state ? t('sentTo') + ': ' + res.title : '';
              if (onGrab) onGrab();
              watch(res);
            }).catch(function (e) {
              if (e.transport) { watch({state: 'uncertain'}); return; }
              download.busy = false;
              autoBtn.disabled = false;
              autoBtn.textContent = t('autoGrab');
              status.textContent = e.message;
            });
          });
          scard.addEventListener('click', function () {
            selectedSeason = s.seasonNumber;
            var key = cacheKey + ':' + selectedSeason;
            if (cache[key] && Date.now() - cache[key].at < 20 * 60000) show();
            else load();
          });
        });
      }).catch(function (e) {
        if (dialog !== current) return;
        scroll.textContent = '';
        status.textContent = e.message;
      });
    }

    var initialKey = isSeries && selectedSeason !== null ? cacheKey + ':' + selectedSeason : cacheKey;
    if ((!isSeries || selectedSeason !== null) && cache[initialKey] && Date.now() - cache[initialKey].at < 20 * 60000) {
      show();
    } else if (isSeries && selectedSeason === null) {
      pickSeasonPrompt();
    } else {
      load();
    }
  }

  function radarrWarnings(parent, prepend) {
    api('Health').then(function (problems) {
      var serious = (problems || []).filter(function (p) { return p.type === 'error' || p.type === 'warning'; });
      if (!serious.length || !parent.isConnected) return;
      var note = el('details', null, undefined, 'ui-note rp-health');
      var heading = el('summary', t('radarrWarns') + ' (' + serious.length + ')', note, 'ui-dot');
      heading.style.setProperty('--tone', 'var(--warn)');
      serious.forEach(function (p) { el('div', p.message, note); });
      if (prepend && parent.firstChild) parent.insertBefore(note, parent.firstChild);
      else parent.appendChild(note);
    }).catch(function () {});
  }

  function releaseList(controls, scroll, status, items, reload, watch, isSeries, download) {
    var defaults = { fr: false, multi: false, r1080: false, r720: false, r2160: false, usenet: false, torrent: false, hideJunk: true, accepted: false, max: 0, sort: 'best' };
    var saved = stored('releasePickerFiltersV2', {});
    var f = Object.assign({}, defaults);
    var text = '', shown = 25, epFilter = 0;
    var torrents = items.some(function (i) { return i.release.protocol === 'torrent'; });
    var packCount = isSeries ? items.filter(function (i) { return i.release.fullSeason; }).length : 0;
    var epCount = isSeries ? items.length - packCount : 0;
    var seriesMode = packCount > 0 ? 'packs' : 'episodes';
    var episodes = new Set();
    if (isSeries) items.forEach(function (i) {
      if (!i.release.fullSeason) (i.release.episodeNumbers || []).forEach(function (n) { episodes.add(n); });
    });
    var epNumbers = Array.from(episodes).sort(function (a, b) { return a - b; });
    var facets = [
      ['language', [
        ['fr', 'FR', function (i) { return i.info.french === 2; }],
        ['multi', 'MULTi', function (i) { return i.info.multi; }]
      ]],
      ['resolution', [
        ['r720', '720p', function (i) { return i.info.resolution === 720; }],
        ['r1080', '1080p', function (i) { return i.info.resolution === 1080; }],
        ['r2160', '4K', function (i) { return i.info.resolution === 2160; }]
      ]],
      ['protocol', [
        ['usenet', t('usenet'), function (i) { return i.release.protocol === 'usenet'; }],
        ['torrent', t('torrent'), function (i) { return i.release.protocol === 'torrent'; }]
      ]]
    ];
    if (Object.prototype.hasOwnProperty.call(SORTS, saved.sort) && (saved.sort !== 'seeders' || torrents)) f.sort = saved.sort;

    function changed() {
      shown = 25;
      scroll.scrollTop = 0;
      draw();
    }

    var seriesBar = el('div', null, controls, 'rp-bar');
    seriesBar.hidden = true;
    if (isSeries && packCount && epCount) {
      seriesBar.hidden = false;
      var mode = el('select', null, seriesBar, 'rp-field rp-release-mode');
      mode.setAttribute('aria-label', t('release'));
      el('option', t('packs') + ' (' + packCount + ')', mode).value = 'packs';
      el('option', t('episodes') + ' (' + epCount + ')', mode).value = 'episodes';
      mode.value = seriesMode;
      mode.addEventListener('change', function () {
        seriesMode = mode.value;
        epFilter = 0;
        episode.value = 0;
        episode.hidden = seriesMode !== 'episodes' || epNumbers.length < 2;
        changed();
      });
    }
    var episode = el('select', null, seriesBar, 'rp-field rp-ep');
    episode.setAttribute('aria-label', t('allEpisodes'));
    el('option', t('allEpisodes'), episode).value = 0;
    epNumbers.forEach(function (n) {
      el('option', 'E' + String(n).padStart(2, '0'), episode).value = n;
    });
    episode.hidden = !isSeries || seriesMode !== 'episodes' || epNumbers.length < 2;
    if (!episode.hidden) seriesBar.hidden = false;
    episode.addEventListener('change', function () { epFilter = Number(episode.value); changed(); });

    var bar = el('div', null, controls, 'rp-bar');
    var search = el('input', null, bar, 'rp-field rp-text');
    search.type = 'search';
    search.placeholder = t('filter');
    search.setAttribute('aria-label', t('filter'));
    search.addEventListener('input', function () { text = search.value.trim().toLowerCase(); changed(); });
    var sort = el('select', null, bar, 'rp-field rp-sort');
    sort.setAttribute('aria-label', t('sort'));
    Object.keys(SORTS).forEach(function (key) {
      if (key !== 'seeders' || torrents) el('option', t(key), sort).value = key;
    });
    sort.value = f.sort;
    sort.addEventListener('change', function () {
      f.sort = sort.value;
      try { localStorage.setItem('releasePickerFiltersV2', JSON.stringify({ sort: f.sort })); } catch (e) { /* private mode */ }
      changed();
    });
    var toggle = button(t('filters'), bar, function () {
      panel.hidden = !panel.hidden;
      toggle.setAttribute('aria-expanded', String(!panel.hidden));
    }, 'rp-filters');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-controls', 'rp-filter-panel');
    button(t('again'), bar, reload, 'rp-again', 'refresh');

    var panel = el('div', null, controls, 'rp-filter-panel');
    panel.id = 'rp-filter-panel';
    panel.hidden = true;
    var checks = {};
    function checkbox(group, key, label) {
      var option = el('label', null, group, 'rp-filter-option');
      var input = el('input', null, option);
      input.type = 'checkbox';
      input.checked = f[key];
      input.setAttribute('data-chip', key);
      el('span', label, option);
      checks[key] = input;
      input.addEventListener('change', function () { f[key] = input.checked; changed(); });
    }
    facets.forEach(function (facet) {
      var group = el('fieldset', null, panel);
      el('legend', t(facet[0]), group);
      facet[1].forEach(function (option) { checkbox(group, option[0], option[1]); });
    });
    var availability = el('fieldset', null, panel);
    el('legend', t('availability'), availability);
    checkbox(availability, 'hideJunk', t('hideJunk'));
    checkbox(availability, 'accepted', t('accepted'));
    var sizeGroup = el('div', null, panel, 'rp-filter-size');
    var sizeLabel = el('label', null, sizeGroup);
    el('span', t('maxSize'), sizeLabel, 'rp-filter-caption');
    var max = el('select', null, sizeLabel, 'rp-field rp-max');
    [0, 2, 3, 5, 10, 20, 40].forEach(function (g) {
      el('option', g ? '≤ ' + g + ' ' + t('size') : t('anySize'), max).value = g;
    });
    max.addEventListener('change', function () { f.max = Number(max.value); changed(); });
    function reset() {
      Object.keys(checks).forEach(function (key) { checks[key].checked = f[key] = defaults[key]; });
      max.value = f.max = defaults.max;
      search.value = text = '';
      episode.value = epFilter = 0;
      changed();
    }
    button(t('reset'), sizeGroup, reset, 'rp-reset');
    var count = el('span', null, controls, 'rp-count');
    count.setAttribute('role', 'status');

    function visible() {
      var active = facets.map(function (facet) {
        return facet[1].filter(function (option) { return f[option[0]]; });
      });
      var key = SORTS[f.sort];
      return items.filter(function (i) {
        var r = i.release;
        return active.every(function (options) {
          return !options.length || options.some(function (option) { return option[2](i); });
        }) && (!isSeries || (seriesMode === 'packs' ? r.fullSeason : !r.fullSeason))
          && (!epFilter || (r.episodeNumbers && r.episodeNumbers.indexOf(epFilter) >= 0))
          && (!f.hideJunk || !i.info.junk) && (!f.accepted || !r.rejected)
          && (!f.max || (r.size > 0 && r.size <= f.max * 1073741824))
          && (!text || String(r.title || '').toLowerCase().indexOf(text) >= 0);
      }).map(function (item) { return { item: item, key: key(item) }; })
        .sort(function (a, b) { return compare(a.key, b.key); })
        .map(function (entry) { return entry.item; });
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
      var note = el('details', null, scroll, 'ui-note rp-banner');
      var heading = el('summary', rejected.length + ' / ' + items.length + ' ' + t('banner').split('.')[0], note, 'ui-dot');
      heading.style.setProperty('--tone', 'var(--warn)');
      top.forEach(function (reason) { el('div', reason + ' (' + reasons[reason] + ')', note); });
    }
    function draw() {
      var list = visible();
      var best = f.sort === 'best' && list.slice(0, shown).find(function (i) {
        return !i.refused && !i.release.rejected && !i.info.junk && health(i.release, i.info).level < 2;
      });
      var activeCount = Object.keys(checks).filter(function (key) { return f[key] !== defaults[key]; }).length + (f.max ? 1 : 0);
      if (activeCount) toggle.setAttribute('data-active', '');
      else toggle.removeAttribute('data-active');
      toggle.firstElementChild.textContent = t('filters') + (activeCount ? ' (' + activeCount + ')' : '');
      scroll.textContent = '';
      count.textContent = list.length + ' / ' + items.length + ' ' + t('releases');
      banner();
      if (list.length) {
        var columns = el('div', null, scroll, 'rp-colhead');
        [t('release'), t('sizeAge'), t('health'), ''].forEach(function (label) { el('span', label, columns); });
      }
      var rows = el('ul', null, scroll);
      rows.style.cssText = 'list-style:none;margin:0;padding:0';
      list.slice(0, shown).forEach(function (item) {
        releaseRow(el('li', null, rows, 'rp-release'), status, item, item === best, function () {
          // Redraw from the item's state, so a re-sort during a grab cannot leave a dead row.
          var position = scroll.scrollTop;
          draw();
          scroll.scrollTop = position;
        }, watch, isSeries, download);
      });
      if (list.length) el('div', t('healthNote'), scroll, 'rp-foot');
      if (!list.length) {
        el('p', t('noMatch'), scroll);
        button(t('reset'), scroll, function () {
          reset();
          search.focus();
        }, 'block rp-reset');
      }
      if (list.length > shown) button(t('more') + ' (' + (list.length - shown) + ')', scroll, function () {
        var position = scroll.scrollTop;
        shown += 25;
        draw();
        scroll.scrollTop = position;
      }, 'block rp-more');
    }
    draw();
  }

  function badge(parent, text, accent) {
    el('span', text, parent, 'ui-badge' + (accent ? ' accent' : ''));
  }
  function releaseRow(row, status, item, best, redraw, watch, isSeries, download) {
    var r = item.release, d = item.info;
    if (best) row.classList.add('rp-best');
    var main = el('div', null, row, 'rp-main');
    var line = el('div', null, main, 'rp-line');
    var resolution = d.resolution === 2160 ? '4K' : d.resolution ? d.resolution + 'p' : '';
    el('span', [resolution, d.source, d.codec].concat(d.hdr, d.audio).filter(Boolean).join(' · ') || '—', line, 'rp-spec');
    if (r.protocol === 'usenet' || r.protocol === 'torrent') {
      el('span', t(r.protocol), line, 'ui-badge proto-' + r.protocol);
    }
    if (isSeries) {
      if (r.fullSeason) badge(line, (r.seasonNumber ? 'S' + String(r.seasonNumber).padStart(2, '0') + ' · ' : '') + t('fullSeason'));
      else if (r.episodeNumbers && r.episodeNumbers.length) {
        var s = r.seasonNumber ? 'S' + String(r.seasonNumber).padStart(2, '0') : '';
        var eps = r.episodeNumbers.length > 1 ? 'E' + String(r.episodeNumbers[0]).padStart(2, '0') + '-E' + String(r.episodeNumbers[r.episodeNumbers.length - 1]).padStart(2, '0') : 'E' + String(r.episodeNumbers[0]).padStart(2, '0');
        badge(line, s + eps);
      }
    }
    if (d.french === 2 && d.multi) badge(line, 'MULTi · FR');
    else {
      if (d.french === 2) badge(line, 'FR');
      if (d.multi) badge(line, 'MULTi');
    }
    if (d.subtitled) badge(line, 'VOSTFR');
    if (!d.french && !d.subtitled && !d.multi) (r.languages || []).slice(0, 2).forEach(function (l) { badge(line, l.name); });
    if (d.junk) badge(line, d.junk);
    if (best) badge(line, t('best'), true);

    var name = el('button', r.title, main, 'rp-name');
    name.type = 'button';
    name.title = r.title;
    name.setAttribute('aria-expanded', 'false');
    name.addEventListener('click', function () { name.setAttribute('aria-expanded', String(name.getAttribute('aria-expanded') !== 'true')); });
    var error = el('div', item.error || '', main, 'rp-error');
    error.setAttribute('role', 'alert');

    var numbers = el('div', null, row, 'rp-num');
    el('strong', gigabytes(r.size), numbers, 'rp-size');
    el('span', [Math.round(r.age || 0) + ' ' + t('dayShort'), r.protocol === 'torrent' ? (r.seeders || 0) + ' ' + t('seed') : r.indexer]
      .filter(Boolean).join(' · '), numbers);

    var h = health(r, d);
    var state = el('div', null, row, 'rp-state');
    var mark = el('div', h.label, state, 'ui-dot rp-healthmark');
    mark.style.setProperty('--tone', ['var(--ok)', 'var(--warn)', 'var(--bad)'][h.level]);
    if (h.reasons.length) { el('span', h.reasons.join('; '), state, 'rp-why'); mark.title = h.reasons.join('; '); }
    if (r.rejections && r.rejections.length) {
      var details = el('details', null, state);
      el('summary', t('rejected') + ' (' + r.rejections.length + ')', details);
      r.rejections.forEach(function (reason) { el('div', reason, details); });
    }

    // Everything about a grab lives on the item, because rows are rebuilt on every sort or filter.
    var risky = r.rejected || h.level >= 2 || r.size > 30 * 1073741824;
    // Risky ones look secondary and ask twice; the status column says why.
    var label = item.refused ? 'refused' : item.sent ? 'sent' : item.pending ? 'sending' : 'download';
    var grab = button(t(item.armed ? 'confirm' : label), row, function (b) {
      if (download.busy || item.pending || item.sent || item.refused) return;
      if (risky && !item.armed) {
        item.armed = true;
        var lbl = b.querySelector('span:not(.material-icons)');
        if (lbl) lbl.textContent = t('confirm');
        b.title = t('confirm');
        b.classList.add('rp-armed');
        var glyph = b.querySelector('.material-icons');
        if (glyph) glyph.className = 'material-icons warning';
        return;
      }
      download.busy = true;
      item.pending = true;
      item.armed = false;
      item.error = '';
      redraw();
      api(isSeries ? 'SeriesGrab' : 'Grab', {
        Guid: r.guid, IndexerId: r.indexerId, MediaId: download.mediaId, Title: r.title
      }).then(function (result) {
        item.sent = result.state === 'sent' || !result.state;
        status.textContent = item.sent ? t('sentTo') + ': ' + r.title : '';
        if (onGrab) onGrab();
        if (watch) watch(result, r.title);
      }).catch(function (e) {
        if (e.transport) {
          if (watch) watch({ state: 'uncertain' }, r.title);
          return;
        }
        download.busy = false;
        item.refused = e.code === 'releaseRefused' || e.code === 'releaseExpired';
        if (item.refused) status.textContent = t(e.code === 'releaseExpired' ? 'expired' : 'grabRefused');
        item.error = e.message;
      }).then(function () {
        item.pending = false;
        redraw();
      });
    }, (best && !risky ? 'button-submit rp-grab' : 'rp-grab') + (item.armed ? ' rp-armed' : ''));
    if (item.refused) {
      grab.insertBefore(icon('warning'), grab.firstChild);
    } else if (!item.sent && !item.pending) {
      var ic = icon(item.armed ? 'warning' : 'download');
      grab.insertBefore(ic, grab.firstChild);
    } else {
      grab.insertBefore(icon(item.sent ? 'check' : 'hourglass_empty'), grab.firstChild);
    }
    grab.disabled = Boolean(download.busy || item.refused || item.sent || item.pending || !r.guid || !r.indexerId);
    grab.setAttribute('aria-label', t(item.refused ? 'refused' : 'download') + ' ' + (d.resolution || '') + ' ' + gigabytes(r.size) + ' ' + r.title);
  }

  /* ---------- Requests view, inside the normal Jellyfin layout ---------- */

  var view = null;
  var TONES = { attention: 'var(--bad)', progress: 'var(--accent)', waiting: 'var(--warn)', done: 'var(--ok)' };
  var EVENT_TONES = { grabbed: 'var(--accent)', imported: 'var(--ok)', downloadFailed: 'var(--bad)', ignored: 'var(--warn)', deleted: 'var(--warn)' };
  var GROUPS = [['attention', ['attention', 'stalled', 'downloadFailed', 'lost']], ['progress', ['sent', 'downloading', 'queued', 'paused', 'importing']], ['waiting', ['waiting']], ['done', ['downloaded']]];

  function requestButton(label, parent, click, className) {
    var appearance = className && className.indexOf('button-submit') >= 0 ? 'raised' : 'button-flat';
    var control = el('button', null, parent, 'emby-button ' + appearance + ' ' + (className || ''));
    control.type = 'button';
    el('span', label, control);
    control.addEventListener('click', function () { click(control); });
    return control;
  }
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
    node.style.setProperty('--rp-page-bg', !color || color === 'rgba(0, 0, 0, 0)' ? '#101010' : color);
    var wrap = el('div', null, node, 'rr-wrap');
    var head = el('div', null, wrap, 'rr-top');
    el('h1', t('requests'), head);
    var toolbar = el('div', null, head, 'rr-tools');
    var clearBtn = requestButton(t('clearDone'), null, function () {
      var doneItems = (lastMovies || []).filter(function (m) { return m.state === 'downloaded'; });
      if (!doneItems.length) return;
      clearBtn.disabled = true;
      Promise.all(doneItems.map(function (m) {
        return api('Dismiss', { MovieId: m.seriesId || m.movieId, IsSeries: Boolean(m.isSeries) }).catch(function () {});
      })).then(function () { clearBtn.disabled = false; signature = ''; load(true); });
    }, 'rr-clear');
    requestButton(t('chkTitle'), toolbar, function () { runCheck(); }, 'rp-check');
    requestButton(t('refresh'), toolbar, function () { load(true); }, 'rp-refresh');
    var tabs = el('div', null, wrap, 'rr-tabs');
    var activeTab = 'all';
    var status = el('div', '', wrap, 'rr-status');
    status.setAttribute('role', 'status');
    var actionStatus = el('div', '', wrap, 'rr-action');
    actionStatus.setAttribute('role', 'alert');
    radarrWarnings(wrap);
    var checkBox = el('div', null, wrap, 'rr-check');
    var groups = el('div', null, wrap);
    var loading = false, again = false, ticks = 0, signature = '', historySignature = '', live = {}, lastMovies = null, lastEvents = [];
    var state = view = { node: node };

    function load(withHistory) {
      // A refresh asked for during a poll runs right after it instead of being dropped.
      if (loading) { again = again || Boolean(withHistory); return; }
      loading = true;
      api('Requests').then(function (movies) {
        loading = false;
        if (view !== state) return;
        status.textContent = movies.length ? '' : t('empty');
        // Only rebuild when something other than progress changed, so focus and posters stay put.
        var next = JSON.stringify(movies, function (key, value) { return key === 'progress' || key === 'timeLeft' || key === 'speed' ? undefined : value; });
        lastMovies = movies;
        if (next !== signature) { signature = next; drawFilms(); }
        else movies.forEach(function (m) {
          var k = (m.isSeries ? 's:' : 'm:') + (m.seriesId || m.movieId);
          if (live[k]) live[k](m);
        });
        if (again) { again = false; load(true); }
      }).catch(function (e) { loading = false; status.textContent = e.message || t('loadError'); });
      if (withHistory) api('History').then(function (events) {
        if (view !== state || JSON.stringify(events) === historySignature) return;
        historySignature = JSON.stringify(events);
        lastEvents = events;
        drawFilms();
      }).catch(function () {});
    }
    // Search afresh: the cached list still shows the failed release as sent.
    function retry(movie) {
      if (movie.isSeries) {
        Object.keys(cache).forEach(function (k) { if (k.indexOf('s:' + movie.tvdbId + ':') === 0) delete cache[k]; });
        open({ _type: 'series', tvdbId: movie.tvdbId, title: movie.title, year: movie.year, poster: movie.poster, seasonNumber: movie.seasonNumber });
      } else {
        delete cache['m:' + movie.tmdbId];
        open(movie);
      }
    }
    // Destructive actions need a second press.
    function action(label, parent, path, body, extra, confirm) {
      var armed = false;
      var control = el('button', null, parent, 'emby-button button-flat ' + extra);
      control.type = 'button';
      el('span', label, control);
      control.addEventListener('click', function () {
        var b = control;
        if (confirm && !armed) { armed = true; b.firstChild.textContent = t('sure'); return; }
        b.disabled = true;
        actionStatus.textContent = '';
        api(path, body).then(function () { signature = ''; load(true); }).catch(function (e) {
          b.disabled = false;
          armed = false;
          b.firstChild.textContent = label;
          actionStatus.textContent = e.message;
        });
      });
    }
    // The movie or series in Jellyfin's own library, matched by TMDB/TVDB id; otherwise a title search.
    function openInJellyfin(movie) {
      jellyfinItem(movie).then(function (match) {
        if (match) location.hash = '#/details?id=' + match.Id;
        else actionStatus.textContent = t(movie.isSeries ? 'checkLibrary' : 'importedWaiting');
      }).catch(function () { actionStatus.textContent = t('loadError'); });
    }
    // Do the download clients and indexers answer, and how did recent downloads go? A second press hides it.
    function runCheck() {
      if (checkBox.firstChild && !checkBox.classList.contains('rr-busy')) { checkBox.textContent = ''; return; }
      checkBox.textContent = '';
      checkBox.classList.add('rr-busy');
      el('div', t('chkRunning'), checkBox, 'rr-meta');
      api('Check').then(function (r) {
        checkBox.classList.remove('rr-busy');
        checkBox.textContent = '';
        function row(parent, ok, name, note) {
          var line = el('div', null, parent, 'rr-checkrow');
          el('span', name, line, 'ui-dot').style.setProperty('--tone', ok ? 'var(--ok)' : 'var(--bad)');
          if (note) el('span', note, line, ok ? 'rr-meta' : 'rr-error');
        }
        function block(title, rows) {
          if (!rows.length) return;
          el('h3', title, checkBox);
          rows.forEach(function (x) { row(checkBox, x[0], x[1], x[2]); });
        }
        function tested(list) {
          return (list || []).map(function (x) { return [x.ok, x.name + (x.protocol ? ' (' + t(x.protocol) + ')' : ''), x.ok ? t('chkWorking') : x.message || t('failed')]; });
        }
        block(t('chkClients'), tested(r.clients));
        block(t('chkIndexers'), tested(r.indexers));
        var recent = [], low = false;
        ['usenet', 'torrent'].forEach(function (kind) {
          var s = r.stats && r.stats[kind];
          if (!s || !(s.completed + s.failed)) return;
          var rate = Math.round(100 * s.completed / (s.completed + s.failed));
          if (kind === 'usenet' && rate < 80 && s.completed + s.failed >= 3) low = true;
          recent.push([rate >= 80, t(kind) + ' : ' + s.completed + ' ' + t('chkDone') + ', ' + s.failed + ' ' + t('chkFailed') + ' (' + rate + ' %)',
            typeof s.speed === 'number' ? t('chkSpeed') + ' ' + s.speed.toLocaleString(FR ? 'fr-FR' : 'en-US') + ' MB/s' : '']);
        });
        if (recent.length) block(t('chkRecent'), recent);
        else el('div', t('chkNone'), checkBox, 'rr-meta');
        (r.errors || []).forEach(function (message) { el('div', message, checkBox, 'rr-error'); });
        if (low) el('div', t('chkLowUsenet'), checkBox, 'rr-error');
        el('div', t('chkNote'), checkBox, 'rr-meta rr-checknote');
      }).catch(function (e) {
        checkBox.classList.remove('rr-busy');
        checkBox.textContent = e.message || t('loadError');
      });
    }
    var EVENT_ORDER = ['downloadFailed', 'grabbed', 'imported', 'ignored', 'deleted'];
    // A film's past events, one block per kind (failed, sent, imported), newest first inside each.
    function eventGroups(parent, list) {
      var byKind = {};
      list.forEach(function (event) { (byKind[event.event] = byKind[event.event] || []).push(event); });
      Object.keys(byKind).sort(function (x, y) {
        var rx = EVENT_ORDER.indexOf(x), ry = EVENT_ORDER.indexOf(y);
        return (rx < 0 ? 99 : rx) - (ry < 0 ? 99 : ry);
      }).forEach(function (kind) {
        var group = el('div', null, parent, 'rr-evgroup');
        var title = el('div', t(kind) + (byKind[kind].length > 1 ? ' ×' + byKind[kind].length : ''), group, 'rr-evtitle ui-dot');
        title.style.setProperty('--tone', EVENT_TONES[kind] || 'var(--muted)');
        byKind[kind].forEach(function (event) {
          var line = el('div', null, group, 'rr-event');
          el('time', new Date(event.date).toLocaleString(FR ? 'fr-FR' : undefined, { dateStyle: 'short', timeStyle: 'short' }), line);
          var what = el('div', null, line, 'rp-main');
          el('div', [event.quality, event.release].filter(Boolean).join(' · '), what, 'rr-meta');
          if (event.detail) el('div', (event.client ? event.client + ': ' : '') + event.detail, what, 'rr-error');
        });
      });
    }
    // One card per film/series, grouped into clear status sections with filter tabs.
    function drawFilms() {
      if (!lastMovies) return;
      groups.textContent = '';
      tabs.textContent = '';
      live = {};
      var past = {};
      lastEvents.forEach(function (event) {
        var k = (event.isSeries ? 's:' : 'm:') + (event.tvdbId || event.tmdbId || event.title);
        (past[k] = past[k] || []).push(event);
      });

      var grouped = [];
      GROUPS.forEach(function (group) {
        var members = lastMovies.filter(function (m) { return group[1].indexOf(m.state) >= 0; });
        if (members.length) {
          grouped.push({ key: group[0], members: members, tone: TONES[group[0]] });
        }
      });

      if (lastMovies.length > 0) {
        var tabDefs = [['all', t('all') + ' (' + lastMovies.length + ')']];
        grouped.forEach(function (g) { tabDefs.push([g.key, t(g.key) + ' (' + g.members.length + ')']); });
        if (!tabDefs.some(function (td) { return td[0] === activeTab; })) activeTab = 'all';
        tabDefs.forEach(function (td) {
          var tb = el('button', td[1], tabs, 'emby-button button-flat');
          tb.type = 'button';
          tb.setAttribute('aria-pressed', String(activeTab === td[0]));
          tb.addEventListener('click', function () {
            if (activeTab === td[0]) return;
            activeTab = td[0];
            drawFilms();
          });
        });
      }

      tabs.hidden = !grouped.length;
      grouped.forEach(function (g) {
        if (activeTab !== 'all' && activeTab !== g.key) return;
        var section = el('section', null, groups, 'rr-section');
        var heading = el('div', null, section, 'rr-section-head');
        el('h2', t(g.key), heading, 'sectionTitle');
        if (g.key === 'done') heading.appendChild(clearBtn);
        var list = el('div', null, section, 'rr-list');
        g.members.forEach(function (movie) {
          var key = (movie.isSeries ? 's:' : 'm:') + (movie.tvdbId || movie.tmdbId || movie.title);
          requestRow(list, movie, past[key] || [], g.tone);
          delete past[key];
        });
      });

      // Items that left the list but still have a past.
      var others = activeTab === 'all' ? Object.keys(past).map(function (key) { return past[key]; }) : [];
      if (others.length) {
        var section = el('section', null, groups, 'rr-section');
        el('h2', t('history'), section, 'sectionTitle');
        var older = el('div', null, section, 'rr-history');
        others.forEach(function (events) {
          var block = el('div', null, older, 'listItem rr-film');
          poster(events[0].poster, block);
          var body = el('div', null, block, 'rp-main');
          el('div', events[0].title, body, 'rr-title');
          eventGroups(body, events);
          if (events[0].event === 'downloadFailed' && !events[0].isSeries) {
            requestButton(t('other'), el('div', null, block, 'rr-actions'), function () { retry(events[0]); }, 'rr-retry');
          }
        });
      }
    }
    function requestRow(parent, movie, events, tone) {
      var row = el('div', null, parent, 'listItem rr-item');
      var retrying = recovering(movie.recovery);
      row.style.setProperty('--tone', retrying ? 'var(--accent)' : tone);
      poster(movie.poster, row);
      var body = el('div', null, row, 'rp-main');
      var title = el('div', null, body, 'rr-title');
      el('span', movie.title, title);
      if (movie.year) el('small', '(' + movie.year + ')', title);
      if (movie.isSeries) el('small', t('serie'), title);
      var stateLine = el('div', null, body, 'rr-state ui-dot');
      var activeBar = ['sent', 'queued', 'downloading', 'importing'].indexOf(movie.state) >= 0 || typeof movie.progress === 'number';
      var bar = activeBar ? el('progress', null, body) : null;
      if (bar) { bar.max = 100; bar.setAttribute('aria-label', movie.title); }
      function progress(m) {
        var pace = '';
        if (m.state === 'downloading') {
          var bits = [];
          if (m.speed > 0) bits.push(speedText(m.speed));
          if (m.timeLeft) bits.push(timeLeft(m.timeLeft) + ' ' + t('left'));
          else if (!(m.speed > 0)) bits.push(t('noEta'));
          pace = ' · ' + bits.join(' · ');
        } else if (m.state === 'stalled') {
          pace = ' · 0 ' + t('byteRate');
        }
        stateLine.textContent = t(recovering(m.recovery) ? m.recovery : m.state === 'sent' ? 'sentState' : m.state) + (typeof m.progress === 'number' ? ' · ' + m.progress + '%' : '')
          + (m.size ? ' · ' + gigabytes(m.size) : '') + pace;
        if (bar) {
          if (typeof m.progress === 'number') bar.value = m.progress;
          else if (m.state === 'importing') bar.value = 100;
          else bar.removeAttribute('value');
        }
      }
      progress(movie);
      live[(movie.isSeries ? 's:' : 'm:') + (movie.seriesId || movie.movieId)] = progress;
      var detail = movie.detail && movie.client ? movie.client + ': ' + movie.detail : movie.detail;
      var failed = movie.state === 'downloadFailed' || movie.state === 'lost';
      if (failed && !retrying) el('div', t(['retryNoRelease', 'retryLimit'].indexOf(movie.recovery) >= 0
        ? movie.recovery : 'stillOpen'), body, 'rr-meta');
      if (!detail && movie.state === 'downloadFailed') {
        detail = (movie.client ? movie.client + ': ' : '') + (typeof movie.failedAfter === 'number' && movie.failedAfter < 300
          ? t('failedFast') + ' ' + Math.round(movie.failedAfter) + t('failedFast2') : t('failedSlow'));
      }
      if (movie.state === 'stalled') {
        detail = t(movie.protocol === 'usenet' ? 'stallUsenet' : 'stallTorrent') + (movie.clientState ? ' ' + t('clientSays') + ': ' + movie.clientState + '.' : '');
      }
      if (detail) el('div', detail, body, 'rr-error');
      var past;
      if (events.length || movie.release || movie.attempt > 1 || movie.monitored) {
        past = el('details', null, body, 'rr-evbox');
        past.open = failed && events.length > 0;
        el('summary', events.length ? t('history') : t('requestDetails'), past);
      }
      if (movie.attempt > 1) {
        var attemptLine = t('attemptN') + ' ' + movie.attempt + ' — ' + t('attemptSame') + ' ' + new Date(movie.previousAt).toLocaleString();
        if (movie.previousStall) attemptLine += '; ' + t('prevStall') + ' ' + movie.previousStall.progress + '% (' + new Date(movie.previousStall.at).toLocaleTimeString() + ')';
        el('div', attemptLine + '.', past, 'rr-meta').style.color = 'var(--warn)';
      }
      if (movie.release) el('div', movie.release, past, 'rr-meta');
      if (movie.monitored) el('div', t('monitored'), past, 'rr-meta').style.color = 'var(--warn)';
      if (events.length) eventGroups(past, events);

      var actions = el('div', null, row, 'rr-actions');
      var more;
      function secondaryActions() {
        if (!more) {
          var menu = el('details', null, actions, 'rr-more');
          el('summary', t('requestActions'), menu);
          more = el('div', null, menu, 'rr-more-buttons');
        }
        return more;
      }
      if (movie.state === 'downloaded') requestButton(t('open'), actions, function () { openInJellyfin(movie); }, 'button-submit');
      if (!retrying && !movie.queueId && ['waiting', 'attention', 'downloadFailed', 'lost', 'downloaded'].indexOf(movie.state) >= 0) {
        requestButton(t(movie.state === 'waiting' ? 'choose' : 'other'), movie.state === 'downloaded' ? secondaryActions() : actions, function () { retry(movie); },
          (movie.state === 'waiting' || failed ? 'button-submit ' : '') + 'rr-choose');
      }
      if (movie.queueId && ['stalled', 'attention'].indexOf(movie.state) >= 0) {
        var armed = false;
        var swap = requestButton(t('other'), actions, function () {
          if (!armed) {
            armed = true;
            swap.firstElementChild.textContent = t('sure');
            return;
          }
          swap.disabled = true;
          api('Cancel', { QueueId: movie.queueId, Blocklist: true, IsSeries: Boolean(movie.isSeries) }).then(function () { signature = ''; retry(movie); })
            .catch(function (e) {
              armed = false;
              swap.disabled = false;
              swap.firstElementChild.textContent = t('other');
              actionStatus.textContent = e.message;
            });
        }, 'button-submit rr-choose');
      }
      if (movie.queueId) {
        action(t('cancel'), secondaryActions(), 'Cancel', { QueueId: movie.queueId, Blocklist: false, IsSeries: Boolean(movie.isSeries) }, 'rr-cancel', true);
        action(t('cancelBlock'), secondaryActions(), 'Cancel', { QueueId: movie.queueId, Blocklist: true, IsSeries: Boolean(movie.isSeries) }, 'rr-block', true);
      }
      if (movie.state === 'downloaded' && !movie.isSeries) {
        if (movie.grabHistoryId) action(t('badFile'), secondaryActions(), 'MarkFailed', { HistoryId: movie.grabHistoryId }, 'rr-bad', true);
      }
      var itemId = movie.seriesId || movie.movieId;
      if (movie.monitored) action(t('unmonitor'), secondaryActions(), 'Unmonitor', { MovieId: itemId, IsSeries: Boolean(movie.isSeries) }, 'rr-unmonitor');
      if (!retrying && ['waiting', 'downloadFailed', 'lost', 'downloaded'].indexOf(movie.state) >= 0) {
        action(t('remove'), secondaryActions(), 'Dismiss', { MovieId: itemId, IsSeries: Boolean(movie.isSeries) }, 'rr-remove', movie.state === 'downloadFailed' || movie.state === 'lost');
      }
    }
    state.timer = setInterval(function () { if (!document.hidden) load(++ticks % 3 === 0); }, 10000);
    onGrab = function () { load(true); };
    load(true);
  }

  /* ---------- Search page row ---------- */

  var shownRow = null, generation = 0;

  function card(row, item, showType) {
    var isSeries = item._type === 'series';
    var cardBtn = el('div', null, row, 'card portraitCard card-hoverable rp-card');
    cardBtn.tabIndex = 0;
    cardBtn.setAttribute('role', 'button');
    cardBtn.style.cssText = 'cursor:pointer';
    var box = el('div', null, cardBtn, 'cardBox cardBox-bottompadded');
    var scalable = el('div', null, box, 'cardScalable');
    el('div', null, scalable, 'cardPadder cardPadder-portrait');
    var image = el('div', null, scalable, 'cardImageContainer coveredImage cardContent defaultCardBackground');
    if (item.remotePoster) image.style.backgroundImage = 'url(' + JSON.stringify(String(item.remotePoster)) + ')';
    else icon(isSeries ? 'tv cardImageIcon' : 'movie cardImageIcon', image);
    if (showType) el('span', t(isSeries ? 'serie' : 'film'), image, 'rp-card-pill' + (isSeries ? ' series' : ''));
    el('div', t('choose'), image, 'rp-card-cta');
    el('div', item.title, box, 'cardText cardTextCentered rp-card-title');
    var seasons = isSeries && item.seasons ? item.seasons.filter(function (s) { return s.seasonNumber > 0; }) : [];
    var sub = isSeries
      ? [item.year, seasons.length ? seasons.length + ' ' + t('seasons') : '', item.id ? t('inSonarr') : ''].filter(Boolean).join(' · ')
      : [item.year, item.hasFile ? t('inRadarr') : ''].filter(Boolean).join(' · ');
    el('div', sub, box, 'cardText cardText-secondary cardTextCentered');
    var autoBtn = el('button', t('autoGrab'), box, 'rp-card-auto');
    autoBtn.type = 'button';
    var tracking = false;
    autoBtn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      if (tracking) { location.hash = VIEW; return; }
      if (isSeries && seasons.length > 1) {
        open(item);
        return;
      }
      autoBtn.disabled = true;
      autoBtn.textContent = t('picking');
      var payload = isSeries
        ? { TvdbId: item.tvdbId, IsSeries: true, SeasonNumber: seasons.length ? seasons[0].seasonNumber : 1 }
        : { TmdbId: item.tmdbId, IsSeries: false };
      api('AutoGrab', payload).then(function (res) {
        tracking = res.state === 'uncertain' || res.state === 'active';
        autoBtn.textContent = tracking ? t('view') : t('sent') + ' ✓';
        autoBtn.disabled = !tracking;
        autoBtn.title = res.state === 'uncertain' ? t('submitUnknown') : res.state === 'active' ? t('activeDownload') : (res.title || '');
        if (onGrab) onGrab();
        failureCount();
      }).catch(function (e) {
        if (e.transport) {
          tracking = true;
          autoBtn.disabled = false;
          autoBtn.textContent = t('view');
          autoBtn.title = t('submitUnknown');
          return;
        }
        autoBtn.disabled = false;
        autoBtn.textContent = t('autoGrab');
        autoBtn.title = e.message;
        open(item);
      });
    });
    cardBtn.addEventListener('click', function () { open(item); });
  }
  function renderRow(page, query) {
    var mine = ++generation;
    var section = el('div', null, page, 'verticalSection rp-search-section');
    var head = el('div', null, section, 'rp-search-head padded-left padded-right');
    el('h2', t('row'), head, 'sectionTitle sectionTitle-cards');
    var seg = el('div', null, head, 'rp-seg');
    seg.setAttribute('role', 'group');
    var meta = el('span', '', head, 'rp-search-meta');
    var status = el('div', t('searching'), section, 'rp-search-status padded-left padded-right');
    var row = el('div', null, section, 'itemsContainer vertical-wrap padded-left padded-right');
    var mode = stored('releasePickerMediaType', 'all');
    if (['all', 'films', 'series'].indexOf(mode) < 0) mode = 'all';
    var films = [], series = [], filmsLoaded = false, seriesLoaded = false, sonarrConfigured = true, filmErr = '';
    var filmsStarted = false, seriesStarted = false;

    function fetchFilms() {
      if (filmsStarted) return;
      filmsStarted = true;
      api('Search?term=' + encodeURIComponent(query)).then(
        function (list) {
          if (mine !== generation) return;
          films = (list || []).map(function (m) { m._type = 'film'; return m; });
          filmsLoaded = true;
          drawCards();
        },
        function (e) {
          if (mine !== generation) return;
          filmErr = e.message;
          films = [];
          filmsLoaded = true;
          drawCards();
        }
      );
    }
    function fetchSeries() {
      if (seriesStarted) return;
      seriesStarted = true;
      Promise.all([
        api('SeriesSearch?term=' + encodeURIComponent(query)).then(
          function (list) { return (list || []).map(function (s) { s._type = 'series'; return s; }); },
          function () { return []; }
        ),
        api('Preferences').then(function (p) { sonarrConfigured = Boolean(p && p.sonarrConfigured); }, function () {})
      ]).then(function (res) {
        if (mine !== generation) return;
        series = res[0];
        seriesLoaded = true;
        drawCards();
      });
    }

    var toggleBtns = [['all', 'all'], ['films', 'films'], ['series', 'series']].map(function (pair) {
      var b = el('button', t(pair[1]), seg, 'rp-seg-btn');
      b.type = 'button';
      b.setAttribute('data-media', pair[0]);
      b.setAttribute('aria-pressed', String(mode === pair[0]));
      b.addEventListener('click', function () {
        if (mode === pair[0]) return;
        mode = pair[0];
        try { localStorage.setItem('releasePickerMediaType', JSON.stringify(mode)); } catch (e) {}
        toggleBtns.forEach(function (x) { x.btn.setAttribute('aria-pressed', String(x.key === mode)); });
        if (mode !== 'series') fetchFilms();
        if (mode !== 'films') fetchSeries();
        drawCards();
      });
      return { key: pair[0], btn: b };
    });

    function skelCard() {
      var c = el('div', null, row, 'card portraitCard rp-card-skel');
      var box = el('div', null, c, 'cardBox cardBox-bottompadded');
      var sc = el('div', null, box, 'cardScalable');
      el('div', null, sc, 'cardPadder cardPadder-portrait');
      el('div', null, sc, 'cardImageContainer coveredImage cardContent defaultCardBackground');
      el('div', null, box, 'cardText cardTextCentered');
    }

    function drawCards() {
      row.textContent = '';
      var waiting = (mode === 'films' && !filmsLoaded)
        || (mode === 'series' && !seriesLoaded)
        || (mode === 'all' && !filmsLoaded && !seriesLoaded);
      if (waiting) {
        status.textContent = t('searching');
        for (var k = 0; k < 6; k++) skelCard();
        return;
      }
      var items = mode === 'films' ? films
        : mode === 'series' ? series
        : films.slice(0, 6).concat(series.slice(0, 6));
      var counts = [];
      if (filmsLoaded && films.length) counts.push(films.length + ' ' + t('films').toLowerCase());
      if (seriesLoaded && series.length) counts.push(series.length + ' ' + t('series').toLowerCase());
      meta.textContent = counts.join(' · ');
      if (mode === 'series' && seriesLoaded && !sonarrConfigured && !series.length) {
        status.textContent = t('sonarrMissing');
        return;
      }
      if (!items.length) {
        var stillLoadingOther = mode === 'all' && (!filmsLoaded || !seriesLoaded);
        if (stillLoadingOther) {
          status.textContent = t('searching');
          for (var s = 0; s < 4; s++) skelCard();
          return;
        }
        status.textContent = filmErr || t(mode === 'films' ? 'noMovies' : 'noResults');
        return;
      }
      status.textContent = '';
      items.slice(0, 12).forEach(function (item) { card(row, item, mode === 'all'); });
    }

    shownRow = { query: query, node: section };
    if (mode !== 'series') fetchFilms();
    if (mode !== 'films') fetchSeries();
    drawCards();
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
      var iconSlot = favorites.querySelector('.MuiListItemIcon-root');
      var label = favorites.querySelector('.MuiListItemText-primary');
      if (!iconSlot || !label) return;
      var li = favorites.parentNode.cloneNode(false);
      li.classList.add('rp-drawer-row');
      var a = favorites.cloneNode(true);
      a.classList.remove('Mui-selected', 'Mui-focusVisible');
      a.classList.add('rp-drawer', 'rp-nav');
      a.removeAttribute('aria-current');
      a.href = VIEW;
      a.querySelector('.MuiListItemText-primary').textContent = t('requests');
      var targetIcon = a.querySelector('.MuiListItemIcon-root');
      var svg = targetIcon.querySelector('svg');
      if (svg) {
        svg.removeAttribute('data-testid');
        var path = svg.querySelector('path');
        if (path) path.setAttribute('d', 'M11 3h2v10l3.5-3.5 1.4 1.4L12 17l-5.9-6.1 1.4-1.4L11 13V3zm-6 16h14v2H5z');
      } else {
        targetIcon.textContent = '';
        icon('downloading', targetIcon);
      }
      li.appendChild(a);
      list.appendChild(li);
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

  var problems = 0, checked = 0;
  function failureCount() {
    if (Date.now() - checked > 60000) {
      checked = Date.now();
      api('Requests').then(function (movies) {
        problems = movies.filter(function (m) { return ['attention', 'stalled', 'downloadFailed', 'lost'].indexOf(m.state) >= 0; }).length;
      }).catch(function () {});
    }
    document.querySelectorAll('.rp-nav,.rp-legacy-drawer').forEach(function (n) {
      if (problems) n.setAttribute('data-problems', problems);
      else n.removeAttribute('data-problems');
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
      document.querySelectorAll('.rp-nav,.rp-legacy-drawer,.rp-drawer-row').forEach(function (n) { n.remove(); });
      return;
    }
    // The address used before 1.4 leads to an empty page now.
    if (/^#\/configurationpage\?name=ReleaseRequests/.test(location.hash)) location.replace(VIEW);
    menus();
    failureCount();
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
      // Keep Release Picker right above Jellyfin's secondary sections (first local verticalSection).
      var firstLocal = page.querySelector('.verticalSection:not(.rp-search-section)');
      if (firstLocal && shownRow.node.nextElementSibling !== firstLocal) {
        page.insertBefore(shownRow.node, firstLocal);
      }
    } else if (Date.now() - since >= 100) {
      clearRow();
      renderRow(page, query);
    }
  }

  // The settings page reuses the picker.
  window.ReleasePickerOpen = open;
  // The router changes the address without reliable events, so watch it when the tab is visible.
  function poll() { if (!document.hidden) isAdmin().then(tick); }
  setInterval(poll, 400);
  window.addEventListener('hashchange', poll);
  document.addEventListener('visibilitychange', poll);
  document.addEventListener('keydown', function (event) { if (event.key === 'Escape') close(); });
})();
