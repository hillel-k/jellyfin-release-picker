// Stand-in for Radarr's v3 API, used only to test the plugin.
const http = require('http');
const movies = [];
const log = [];
const tags = [];
const queue = [];
let failed = false;
const ago = seconds => new Date(Date.now() - seconds * 1000).toISOString();
const found = { tmdbId: 42, title: 'Test Movie', year: 2020, titleSlug: 'test-movie-42',
  images: [{ coverType: 'poster', remoteUrl: 'http://127.0.0.1:7878/poster.png' }], remotePoster: 'http://127.0.0.1:7878/poster.png' };
http.createServer((req, res) => {
  let body = '';
  req.on('data', c => (body += c));
  req.on('end', () => {
    const url = new URL(req.url, 'http://x');
    const send = (code, data) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(data)); };
    if (url.pathname === '/poster.png') {
      res.writeHead(200, { 'content-type': 'image/png' });
      return res.end(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
    }
    // Makes the current download abort, as a Usenet client does when articles are missing.
    if (url.pathname === '/_fail') { queue.length = 0; failed = true; return send(200, {}); }
    if (url.pathname === '/_log') return send(200, log);
    if (req.headers['x-api-key'] !== 'testkey') return send(401, { message: 'Unauthorized' });
    const route = req.method + ' ' + url.pathname.replace('/api/v3/', '');
    log.push({ route, query: url.search, body: body && JSON.parse(body) });
    if (route === 'GET qualityprofile') return send(200, [{ id: 4, name: 'HD-1080p' }]);
    if (route === 'GET rootfolder') return send(200, [{ path: '/movies' }]);
    if (route === 'GET movie/lookup') return send(200, [found]);
    if (route === 'GET movie/lookup/tmdb') return send(200, found);
    if (route === 'GET movie') {
      return send(200, movies.map(m => ({ ...m, remotePoster: undefined, images: [{ coverType: 'poster', url: '/MediaCover/1/poster.jpg' }] })));
    }
    if (route === 'POST movie') { const m = { ...JSON.parse(body), id: 1 }; movies.push(m); return send(201, m); }
    if (route === 'GET release') return send(200, [
      { guid: 'good', downloadUrl: 'http://secret', indexerId: 1, title: 'Test.Movie.2020.1080p', size: 8e9, indexer: 'Fake', protocol: 'torrent', seeders: 12, quality: { quality: { name: 'Bluray-1080p' } } },
      { guid: 'bad', indexerId: 1, title: '<img src=x onerror=alert(1)>', size: 1e9, indexer: 'Fake', protocol: 'usenet', rejected: true, rejections: ['Not wanted'] }]);
    if (route === 'POST release') {
      if (JSON.parse(body).guid !== 'good') return send(404, { message: 'Release not in cache' });
      queue[0] = { id: 11, movieId: 1, title: 'Test.Movie.2020.1080p', status: 'downloading', size: 8e9, sizeleft: 4e9 };
      return send(200, {});
    }
    if (route === 'GET history') {
      const grabbed = { id: 21, movieId: 1, eventType: 'grabbed', date: ago(60), downloadId: 'job1', sourceTitle: 'Test.Movie.2020.1080p',
        data: { downloadUrl: 'http://secret', indexer: 'Fake' } };
      const failure = { id: 22, movieId: 1, eventType: 'downloadFailed', date: ago(18), downloadId: 'job1', sourceTitle: 'Test.Movie.2020.1080p',
        data: { downloadClientName: 'SABnzbd', message: 'Aborted, cannot be completed - https://sabnzbd.org/not-complete' } };
      return send(200, { records: failed ? [failure, grabbed] : queue.length ? [grabbed] : [] });
    }
    if (route === 'GET movie/1') return send(200, { ...movies[0], runtime: 120 });
    if (route === 'GET blocklist/movie') return send(200, []);
    if (route === 'GET health') return send(200, [{ type: 'warning', source: 'IndexerStatusCheck', message: 'Indexers unavailable due to failures: Fake' }]);
    if (route === 'DELETE queue/11') { queue.length = 0; return send(200, {}); }
    if (route === 'GET tag') return send(200, tags);
    if (route === 'POST tag') { tags.push({ id: 7, label: JSON.parse(body).label }); return send(201, tags[0]); }
    if (route === 'PUT movie/editor') return send(202, []);
    if (route === 'GET queue/details') return send(200, queue);
    if (route === 'POST release/push') return send(200, [{ approved: true, rejected: false, rejections: [] }]);
    if (route === 'POST command') return send(201, { id: 1, name: JSON.parse(body).name });
    if (route === 'GET downloadclient') return send(200, [{ id: 1, name: 'SABnzbd', protocol: 'usenet' }]);
    if (route === 'POST downloadclient/testall') return send(200, [{ id: 1, isValid: true, validationFailures: [] }]);
    if (route === 'GET indexer') return send(200, [{ id: 1, name: 'Fake', protocol: 'usenet' }]);
    if (route === 'POST indexer/testall') return send(200, [{ id: 1, isValid: false, validationFailures: [{ errorMessage: 'Unable to connect to indexer' }] }]);
    send(404, { message: 'Unknown route' });
  });
}).listen(7878);
