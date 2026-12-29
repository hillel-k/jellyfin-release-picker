// Drives the plugin inside a fresh, throwaway Jellyfin against test/fake-radarr.js.
const assert = require('assert');
const { chromium } = require('playwright');

const base = 'http://127.0.0.1:8096';
const user = { name: 'tester', password: 'throwaway-ci-only' };
const client = 'MediaBrowser Client="e2e", Device="ci", DeviceId="ci", Version="1"';
const pluginId = '7b0f5c1e-3a52-4d8e-9c6a-2f4b8e1d9a37';
let token = '';

async function call(method, path, body) {
  const response = await fetch(base + path, {
    method,
    headers: { authorization: client + (token ? `, Token="${token}"` : ''), 'content-type': 'application/json' },
    body: body && JSON.stringify(body)
  });
  const text = await response.text();
  return { status: response.status, data: text && response.headers.get('content-type')?.includes('json') ? JSON.parse(text) : text };
}
async function ok(method, path, body) {
  const r = await call(method, path, body);
  assert(r.status < 300, `${method} ${path} -> ${r.status} ${JSON.stringify(r.data)}`);
  return r.data;
}

// The release picker on Jellyfin's own search page, reached by typing like a user.
async function searchPage(page) {
  const html = await (await fetch(base + '/web/')).text();
  assert(/ReleasePicker\/search\.js\?v=1\.26\.0\.0/.test(html), 'versioned script must be injected into index.html');
  const script = await fetch(base + '/ReleasePicker/search.js');
  assert.strictEqual(script.headers.get('cache-control'), 'no-cache');
  await page.evaluate(() => { location.hash = '#/search'; });
  await page.locator('#searchPage input').first().fill('Test Movie');
  await page.locator('.rp-seg-btn[data-media="films"]').click();
  await page.locator('.rp-card').click();
  const dialog = page.locator('.rp-dialog');
  // The same movie was searched moments ago, so the cached list shows at once.
  await dialog.getByText('2 / 2 releases').waitFor();
  await dialog.locator('.rp-head img.rp-poster').waitFor();
  const releases = await ok('GET', '/ReleasePicker/Releases?movieId=1');
  assert(!JSON.stringify(releases).includes('secret'), 'download links must not reach the browser');
  await dialog.locator('.rp-again').click();
  await dialog.getByText('2 / 2 releases').waitFor();
  await dialog.locator('.rp-grab').first().click();
  await dialog.getByText('Sent to download client').waitFor();
  await dialog.locator('.rp-watch', { hasText: 'Downloading · 50%' }).waitFor({ timeout: 20000 });
  const duplicate = await ok('POST', '/ReleasePicker/Grab', { Guid: 'duplicate', IndexerId: 1, MediaId: 1, Title: 'Different release' });
  assert.strictEqual(duplicate.state, 'active', 'a second request must reuse the active download');
  const arrCalls = await (await fetch('http://127.0.0.1:7878/_log')).json();
  assert.strictEqual(arrCalls.filter(call => call.route === 'POST release' && call.body.guid === 'good').length, 1);
  assert(!arrCalls.some(call => call.route === 'POST release' && call.body.guid === 'duplicate'), 'duplicate submission must not reach Arr');
  assert(await dialog.locator('.rp-grab').nth(1).isDisabled(), 'other rows stay locked while a download is active');

  await page.keyboard.press('Escape');
  assert.strictEqual(await dialog.count(), 0);
  assert.strictEqual(await page.locator('.rp-search-section').count(), 1, 'one section only');
  await page.evaluate(() => { location.hash = '#/home'; });
  await page.locator('.rp-search-section').waitFor({ state: 'detached' });
}

async function requestsPage(page) {
  // Reached from the main menu: top tab, narrow-screen drawer, and the legacy header.
  for (const [layout, width, selector] of [['', 1920, '.rp-tab'], ['desktop-legacy', 1280, '.rp-header']]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(value => { localStorage.setItem('layout', value); location.hash = '#/home'; }, layout);
    await page.reload();
    const nav = page.locator(selector + ':visible');
    await nav.waitFor();
    assert.strictEqual(await nav.count(), 1, `one ${selector} entry`);
    assert.strictEqual((await nav.innerText()).trim().replace('downloading', ''), '', 'icon only');
    assert.strictEqual(await nav.getAttribute('aria-label') || await nav.getAttribute('title'), 'Requests');
    await nav.click();
    await page.locator('#rpRequests .rr-item').waitFor();
    await page.evaluate(() => { location.hash = '#/home'; });
    await page.locator('#rpRequests').waitFor({ state: 'detached' });
    await page.evaluate(() => { location.hash = '#/configurationpage?name=ReleaseRequests'; });
    await page.locator('#rpRequests .rr-item').waitFor();
    assert(page.url().endsWith('#/home?requests=1'), 'old address must redirect');
    await page.evaluate(() => { location.hash = '#/home'; });
    await page.locator('#rpRequests').waitFor({ state: 'detached' });
  }
  await page.evaluate(() => { localStorage.removeItem('layout'); });
  await page.setViewportSize({ width: 390, height: 800 });
  await page.reload();
  await page.getByRole('button', { name: /menu/i }).first().click();
  const drawer = page.locator('.rp-drawer');
  await drawer.locator('.MuiListItemText-primary').getByText('Requests', { exact: true }).waitFor();
  assert.equal(await drawer.locator('.MuiListItemIcon-root svg').count(), 1);
  const alignment = await drawer.evaluate(entry => {
    const native = entry.closest('.MuiDrawer-root').querySelector('a[href="#/home?tab=1"]');
    const position = (item, selector) => {
      const row = item.getBoundingClientRect();
      const child = item.querySelector(selector).getBoundingClientRect();
      return [child.x - row.x, child.y + child.height / 2 - row.y - row.height / 2];
    };
    return ['.MuiListItemIcon-root svg', '.MuiListItemText-primary'].map(selector =>
      [position(entry, selector), position(native, selector)]);
  });
  assert(alignment.every(([actual, expected]) => actual.every((value, i) => Math.abs(value - expected[i]) <= 1)),
    'Requests follows the native drawer alignment');
  await drawer.click();
  const requests = page.locator('#rpRequests');
  await requests.locator('.rr-state').waitFor();
  assert.equal(await requests.locator('.rr-cancel').isVisible(), false, 'secondary actions start collapsed');
  await requests.getByText('More actions', { exact: true }).click();
  assert(await requests.locator('.rr-cancel').isVisible());
  assert((await requests.locator('.rr-state').innerText()).startsWith('Downloading · 50%'));
  assert.strictEqual(await requests.locator('.rr-choose').count(), 0);
  await requests.locator('.rr-evbox > summary').click();
  await requests.getByText('Sent to download client').waitFor();
  await requests.locator('.rr-item img.rp-poster').waitFor();
  await requests.locator('.rr-evbox').waitFor();
  const history = await ok('GET', '/ReleasePicker/History');
  assert(!JSON.stringify(history).includes('secret'), 'history must not pass indexer links through');
  const check = await ok('GET', '/ReleasePicker/Check');
  assert.strictEqual(check.clients[0].ok, true, 'the working download client is reported working');
  assert.strictEqual(check.indexers[0].ok, false, 'the failing indexer is reported failing');
  assert(check.indexers[0].message.includes('Unable to connect'), 'the failure reason is passed on');
  assert(!JSON.stringify(check).includes('secret'), 'the check must not pass indexer links through');
  await requests.locator('.rp-check').click();
  await requests.getByText('Unable to connect to indexer').waitFor();
  await requests.locator('.rp-check').click();
  // The download client aborts: the request moves to "Needs attention" with a way forward.
  await fetch('http://127.0.0.1:7878/_fail');
  await requests.locator('.rp-refresh').click();
  await requests.getByRole('button', { name: 'Needs attention (1)', exact: true }).waitFor();
  const item = await requests.locator('.rr-item').innerText();
  for (const text of ['Download failed', 'still open', 'SABnzbd: Aborted, cannot be completed - https://sabnzbd.org/not-complete']) {
    assert(item.includes(text), `failed request should say "${text}": ${item}`);
  }
  await requests.locator('.rr-item img.rp-poster').waitFor();
  // Retrying searches straight away and marks the release that already failed.
  await requests.getByRole('button', { name: 'Needs attention (1)', exact: true }).waitFor();
  assert.strictEqual(await requests.locator('.rr-item').count(), 1, 'one card per film');
  assert((await requests.locator('.rr-evgroup').count()) >= 1, 'the film card lists its history grouped by kind');
  await requests.locator('.rr-choose').click();
  const retry = page.locator('.rp-dialog');
  await retry.locator('.rp-release', { hasText: 'Already failed' }).waitFor();
  assert((await retry.locator('.rp-release').last().innerText()).includes('Already failed'), 'failed release sorts last');
  await retry.locator('.rp-health summary').waitFor();
  await page.locator('.rp-dialog .rp-close').click();
  await ok('POST', '/ReleasePicker/Cancel', { QueueId: 11, Blocklist: true });
  await ok('POST', '/ReleasePicker/Dismiss', { MovieId: 1 });
  await page.setViewportSize({ width: 1280, height: 900 });
}

// Uploads into real libraries of the throwaway Jellyfin. Only the online title search is faked.
async function upload(page, ui) {
  await ok('POST', '/Library/VirtualFolders?name=Films&collectionType=movies&paths=%2Ftmp%2Frp-films&refreshLibrary=false', {});
  await ok('POST', '/Library/VirtualFolders?name=Shows&collectionType=tvshows&paths=%2Ftmp%2Frp-shows&refreshLibrary=false', {});
  const libraries = await ok('GET', '/ReleasePicker/Upload/Libraries');
  const films = libraries.find(l => l.name === 'Films');
  assert(films.locations[0].writable);
  const request = (files, extra = {}) => ({ LibraryId: films.id, Location: '/tmp/rp-films', Title: 'Some: Film/..', Year: 2020,
    Provider: 'Tmdb', ProviderId: '42', Files: files, ...extra });
  const file = (name, size = 10) => ({ Name: name, Size: size });
  const plan = await ok('POST', '/ReleasePicker/Upload/Plan', request([file('a.mkv'), file('a.French.forced.srt')]));
  assert.deepStrictEqual(plan.files.map(f => f.path), [
    '/tmp/rp-films/Some - Film (2020)/Some - Film (2020).mkv',
    '/tmp/rp-films/Some - Film (2020)/Some - Film (2020).fr.forced.srt']);
  for (const bad of [request([file('a.exe')]), request([file('a.mkv'), file('b.mkv')]), request([file('a.mkv')], { Location: '/tmp' }),
    request([file('a.mkv')], { Title: '../..' }), request([file('a.mkv', 0)])]) {
    assert.strictEqual((await call('POST', '/ReleasePicker/Upload/Plan', bad)).status, 400);
  }

  // A cancelled upload leaves nothing behind.
  const dropped = await ok('POST', '/ReleasePicker/Upload/Start', request([file('a.mkv')]));
  await ok('DELETE', `/ReleasePicker/Upload/${dropped.id}`);
  assert.strictEqual((await call('POST', `/ReleasePicker/Upload/${dropped.id}/Finish`)).status, 404);

  // Through the page: a film with a subtitle, large enough to go in two pieces.
  await page.route('**/Items/RemoteSearch/Movie', route => route.fulfill({ contentType: 'application/json',
    body: JSON.stringify([{ Name: 'Upload Test', ProductionYear: 2021, ProviderIds: { Tmdb: '99' } }]) }));
  const video = Buffer.alloc(9 * 1024 * 1024, 7);
  const choose = async () => {
    await page.evaluate(() => { location.hash = '#/configurationpage?name=Release%20Picker'; });
    await page.reload();
    await ui.locator('.rps-tab-upload').click();
    await ui.getByRole('radio', { name: 'Films' }).click();
    await ui.locator('.rp-up-term').fill('Upload Test');
    await ui.locator('.rp-up-term').press('Enter');
    await ui.locator('.rp-up-select').click();
    await ui.locator('.rp-up-input').setInputFiles([
      { name: 'upload.test.mkv', mimeType: 'video/x-matroska', buffer: video },
      { name: 'upload.test.en.srt', mimeType: 'text/plain', buffer: Buffer.from('1\n00:00:01,000 --> 00:00:02,000\nHi\n') }]);
  };
  await choose();
  await ui.locator('.rps-tree').getByText('Upload Test (2021).mkv', { exact: true }).waitFor();
  await page.screenshot({ path: 'preview/8-upload.png', fullPage: true });
  await ui.locator('.rp-up-go').click();
  await ui.getByText('Upload Test is uploaded').waitFor({ timeout: 60000 });
  await ui.locator('.rp-up-open').waitFor({ timeout: 200000 });
  const again = await call('POST', '/ReleasePicker/Upload/Plan', request([file('x.mkv')], { Title: 'Upload Test', Year: 2021, ProviderId: '99' }));
  assert.strictEqual(again.status, 409, 'an existing file is never replaced');

  // TV: pieces at a wrong offset are answered with the right one, and the names follow the episode.
  const shows = libraries.find(l => l.name === 'Shows');
  const body = { LibraryId: shows.id, Location: '/tmp/rp-shows', Title: 'Show', Year: 2019, Files: [{ Name: 'x.mkv', Size: 4, Season: 1, Episode: 2 }] };
  const session = await ok('POST', '/ReleasePicker/Upload/Start', body);
  assert.strictEqual(session.files[0].path, '/tmp/rp-shows/Show (2019)/Season 01/Show S01E02.mkv');
  const put = async (offset, bytes) => (await fetch(`${base}/ReleasePicker/Upload/${session.id}/0?offset=${offset}`, {
    method: 'PUT', headers: { authorization: `${client}, Token="${token}"`, 'content-type': 'application/octet-stream' }, body: Buffer.from(bytes) }));
  assert.strictEqual((await (await put(0, 'ab')).json()).received, 2);
  assert.strictEqual((await (await put(0, 'ab')).json()).received, 2);
  assert.strictEqual((await put(2, 'cdEXTRA')).status, 400);
  assert.strictEqual((await call('POST', `/ReleasePicker/Upload/${session.id}/Finish`)).status, 409, 'incomplete');
  const resumed = await ok('POST', '/ReleasePicker/Upload/Start', body);
  assert.strictEqual(resumed.id, session.id);
  assert.strictEqual(resumed.files[0].received, 2);
  assert.strictEqual((await (await put(2, 'cd')).json()).received, 4);
  await ok('POST', `/ReleasePicker/Upload/${session.id}/Finish`);
  await page.unroute('**/Items/RemoteSearch/Movie');
}

// Screenshots of the real Jellyfin UI, with made-up search and release data.
async function preview(page, ui) {
  const json = data => route => route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) });
  const release = (title, quality, gb, seeders, score, rejections = []) => ({
    guid: title, indexerId: 1, title, size: gb * 1073741824, indexer: 'Example Indexer', protocol: 'torrent', seeders,
    age: 12, customFormatScore: score, languages: [{ name: 'English' }], quality: { quality: { name: quality } },
    rejected: rejections.length > 0, rejections
  });
  await page.route('**/ReleasePicker/Search*', json([
    { tmdbId: 42, title: 'Example Movie', year: 2020, overview: 'A made-up film used only to preview this page.' },
    { tmdbId: 43, title: 'Example Movie Returns', year: 2023, overview: 'The made-up sequel.', hasFile: true }]));
  await page.route('**/ReleasePicker/Releases*', json([
    release('Example.Movie.2020.2160p.WEB-DL.DV.HDR.HEVC-GROUP', 'WEBDL-2160p', 18.4, 54, 120),
    release('Example.Movie.2020.MULTi.TRUEFRENCH.1080p.BluRay.x265-GROUP', 'Bluray-1080p', 4.2, 31, 90),
    release('Example.Movie.2020.FRENCH.1080p.WEB.H264-GROUP', 'WEBDL-1080p', 6.8, 80, 70),
    release('Example.Movie.2020.VOSTFR.1080p.WEB.H264-GROUP', 'WEBDL-1080p', 2.5, 12, 10),
    release('Example.Movie.2020.1080p.BluRay.x264-GROUP', 'Bluray-1080p', 9.7, 132, 80),
    release('Example.Movie.2020.FRENCH.HDTS.x264-OTHER', 'TELESYNC', 1.1, 4, 0, ['Quality not wanted in profile'])]));
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.evaluate(() => { location.hash = '#/configurationpage?name=Release%20Picker'; });
  await page.reload();
  await ui.locator('.rps-tab-find').click();
  await ui.locator('.rp-term').fill('Example Movie');
  await ui.locator('.rp-term').press('Enter');
  await ui.getByText('Example Movie Returns').waitFor();
  await page.screenshot({ path: 'preview/1-search.png' });
  await ui.locator('.rp-choose').first().click();
  const dialog = page.locator('.rp-dialog');
  await dialog.getByText('5 / 6 releases').waitFor();
  const sizes = async () => (await dialog.locator('.rp-size').allInnerTexts()).map(t => parseFloat(t));
  assert.deepStrictEqual(await sizes(), [4.2, 6.8, 2.5, 9.7, 18.4], 'best match: French HD first, then 1080p, then the size closest to about 2 GB; CAM hidden');
  assert((await dialog.locator('.rp-release').first().innerText()).includes('Best match'));
  await page.screenshot({ path: 'preview/2-releases.png' });
  await dialog.locator('.rp-sort').selectOption('small');
  assert.deepStrictEqual(await sizes(), [2.5, 4.2, 6.8, 9.7, 18.4]);
  await dialog.getByRole('button', { name: 'Filters', exact: true }).click();
  await dialog.locator('[data-chip=fr]').check();
  assert.deepStrictEqual(await sizes(), [4.2, 6.8]);
  await dialog.locator('[data-chip=multi]').check();
  assert.deepStrictEqual(await sizes(), [4.2, 6.8], 'FR and MULTi are alternative audio filters');
  await dialog.locator('[data-chip=fr]').uncheck();
  assert.deepStrictEqual(await sizes(), [4.2]);
  await dialog.locator('[data-chip=multi]').uncheck();
  await dialog.locator('.rp-max').selectOption('5');
  assert.deepStrictEqual(await sizes(), [2.5, 4.2]);
  await dialog.locator('.rp-max').selectOption('0');
  await dialog.locator('[data-chip=hideJunk]').click();
  assert.deepStrictEqual(await sizes(), [1.1, 2.5, 4.2, 6.8, 9.7, 18.4]);
  await dialog.locator('[data-chip=hideJunk]').click();
  await dialog.locator('.rp-sort').selectOption('best');
  await dialog.locator('.rp-text').fill('vostfr');
  assert.match(await dialog.locator('.rp-best .rp-name').innerText(), /VOSTFR/);
  await dialog.locator('.rp-text').fill('no matching release');
  await dialog.locator('.rp-scroll .rp-reset').click();
  assert.equal(await dialog.locator('[data-chip=hideJunk]').isChecked(), true);
  await dialog.getByText('5 / 6 releases').waitFor();
  await dialog.getByRole('button', { name: 'Filters', exact: true }).click();
  await page.setViewportSize({ width: 390, height: 800 });
  await page.screenshot({ path: 'preview/7-releases-phone.png' });
  await page.setViewportSize({ width: 1280, height: 900 });
  await dialog.locator('.rp-close').click();
  await page.evaluate(() => { location.hash = '#/search?query=Example%20Movie'; });
  await page.locator('.rp-card').first().waitFor();
  await page.screenshot({ path: 'preview/3-jellyfin-search.png' });
  await page.locator('.rp-card').first().click();
  await page.locator('.rp-dialog').getByText('5 / 6 releases').waitFor();
  await page.screenshot({ path: 'preview/4-picker.png' });
  const request = (title, state, progress, release) =>
    ({ movieId: title.length, tmdbId: 42, title, year: 2020, state, progress, release, size: release ? 6.8e9 : null });
  let recovery = 'retrySearching';
  await page.route('**/ReleasePicker/Requests', route => json([
    request('Example Movie', 'downloading', 63, 'Example.Movie.2020.1080p.BluRay.x264-GROUP'),
    { ...request('Another Example', 'downloadFailed', null, null), recovery },
    request('Finished Example', 'downloaded', null, null)])(route));
  await page.evaluate(() => { location.hash = '#/home?requests=1'; });
  const recovering = page.locator('#rpRequests .rr-item', { hasText: 'Another Example' });
  await recovering.getByText('Searching for a replacement…').waitFor();
  assert.equal(await recovering.locator('.rr-choose').count(), 0, 'automatic recovery is the active path');
  recovery = 'retryNoRelease';
  await page.locator('#rpRequests .rp-refresh').click();
  await recovering.getByText('No eligible replacement was found. Choose another release.').waitFor();
  await recovering.locator('.rr-choose').waitFor();
  await page.screenshot({ path: 'preview/5-requests.png' });
  await page.locator('#rpRequests .rr-choose').first().click();
  await page.locator('.rp-dialog .rp-box').waitFor();
  await page.locator('.rp-dialog .rp-close').click();
  await page.setViewportSize({ width: 1920, height: 900 });
  await page.screenshot({ path: 'preview/5-requests.png' });
  await page.evaluate(() => { location.hash = '#/home'; });
  await page.locator('.rp-tab:visible').waitFor();
  await page.screenshot({ path: 'preview/6-main-menu.png' });
}

(async () => {
  for (let i = 0; ; i++) {
    const r = await call('GET', '/Startup/Configuration').catch(() => null);
    if (r && r.status === 200) break;
    assert(i < 90, 'Jellyfin did not start');
    await new Promise(done => setTimeout(done, 2000));
  }
  await ok('POST', '/Startup/Configuration', { UICulture: 'en-US', MetadataCountryCode: 'US', PreferredMetadataLanguage: 'en' });
  await ok('GET', '/Startup/User');
  await ok('POST', '/Startup/User', { Name: user.name, Password: user.password });
  await ok('POST', '/Startup/Complete');

  assert.strictEqual((await call('GET', '/ReleasePicker/Options')).status, 401, 'anonymous must be refused');
  token = (await ok('POST', '/Users/AuthenticateByName', { Username: user.name, Pw: user.password })).AccessToken;

  const browser = await chromium.launch();
  const page = await browser.newPage();
  // The picker opens on Usenet only; these tests mix both protocols, so start from "all" unless a test saved its own filters.
  await page.addInitScript(() => { if (!localStorage.getItem('releasePickerFilters')) localStorage.setItem('releasePickerFilters', JSON.stringify({ usenet: false })); });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  try {
    await page.goto(base + '/web/');
    await page.locator('#txtManualName').fill(user.name);
    await page.locator('#txtManualPassword').fill(user.password);
    await page.locator('#txtManualPassword').press('Enter');
    await page.waitForURL(/home/);
    // Let the home screen finish loading, or its own navigation overrides ours.
    await page.getByText('created any libraries').waitFor();
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => { location.hash = '#/dashboard/plugins/7b0f5c1e3a524d8e9c6a2f4b8e1d9a37?name=Release%20Picker'; });
    // Reach the page the way a user does: the Settings link on the plugin's own page.
    await page.getByRole('link', { name: 'Settings', exact: true }).and(page.locator('[href*="configurationpage"]')).click();
    const ui = page.locator('#releasePickerPage');
    await ui.locator('.rp-url').waitFor();
    // A full load straight onto the page must render it too.
    await page.reload();
    // Typing before the saved settings arrive would be overwritten by them.
    await page.waitForLoadState('networkidle');

    await ui.locator('.rp-url').fill('http://127.0.0.1:7878');
    await ui.locator('.rp-key').fill('wrongkey');
    await ui.locator('.rp-connect').click();
    await ui.getByText('Radarr answered 401').waitFor();
    await ui.locator('.rp-key').fill('testkey');
    await ui.locator('.rp-connect').click();
    await ui.getByText('Connected.').waitFor();
    await ui.locator('.rp-version').getByText('v1.26.0', { exact: true }).waitFor();
    const beforeSave = await ok('GET', `/Plugins/${pluginId}/Configuration`);
    assert(!beforeSave.ApiKey, 'testing the connection must leave the saved configuration alone');
    await ui.locator('.rp-save').click();
    await ui.getByText('Saved.').waitFor();
    const config = await ok('GET', `/Plugins/${pluginId}/Configuration`);
    assert.strictEqual(config.QualityProfileId, 4);
    assert.strictEqual(config.RootFolderPath, '/movies');
    // The failed Requests scenario exercises the manual replacement path.
    await ok('POST', `/Plugins/${pluginId}/Configuration`, { ...config, AutoRetry: false });

    await page.reload();
    await ui.locator('.rps-tab-settings').click();
    assert.strictEqual(await ui.locator('.rp-key').inputValue(), '', 'saved key must not be echoed');
    for (const name of ['term', 'q', 'query']) await ok('GET', `/ReleasePicker/Search?${name}=Test`);
    await ui.locator('.rps-tab-find').click();
    await ui.locator('.rp-term').fill('Test Movie');
    await ui.locator('.rp-term').press('Enter');
    await ui.locator('.rp-choose').click();
    const dialog = page.locator('.rp-dialog');
    await dialog.getByText('2 / 2 releases').waitFor();
    assert.strictEqual(await dialog.locator('img[src="x"]').count(), 0, 'release titles must stay text');
    // A rejected release needs a second press, and its error shows on the row.
    await dialog.locator('.rp-grab').nth(1).click();
    await dialog.locator('.rp-grab').nth(1).click();
    await dialog.locator('.rp-error', { hasText: 'Release refused by download client' }).waitFor();
    assert(await dialog.locator('.rp-grab').nth(1).isDisabled(), 'immediately refused versions cannot be resubmitted from the same list');
    assert(await dialog.locator('.rp-grab').first().isEnabled(), 'another release remains available');
    await dialog.locator('.rp-close').click();
    await searchPage(page);
    await requestsPage(page);
    await preview(page, ui);
    await upload(page, ui);
  } catch (e) {
    console.log('URL', page.url(), 'ERRORS', errors);
    console.log(await page.evaluate(() => ({
      count: document.querySelectorAll('#releasePickerPage').length,
      html: (document.querySelector('#releasePickerPage')?.outerHTML || document.body.innerText).slice(0, 6000)
    })));
    throw e;
  } finally {
    await page.screenshot({ path: 'page.png', fullPage: true });
    await browser.close();
  }
  assert.deepStrictEqual(errors.filter(e => /releasePicker|ReleasePicker|rp-/.test(e)), []);

  await ok('POST', '/Users/New', { Name: 'viewer', Password: user.password });
  token = '';
  token = (await ok('POST', '/Users/AuthenticateByName', { Username: 'viewer', Pw: user.password })).AccessToken;
  assert.strictEqual((await call('GET', '/ReleasePicker/Search?term=x')).status, 403, 'non-admins must be refused');
  assert.strictEqual((await call('GET', '/ReleasePicker/Upload/Libraries')).status, 403, 'non-admins cannot upload');

  const log = await (await fetch('http://127.0.0.1:7878/_log')).json();
  const added = log.filter(e => e.route === 'POST movie');
  assert.strictEqual(added.length, 1, 'the search page must reuse the movie already in Radarr');
  assert.strictEqual(added[0].body.monitored, false);
  assert.strictEqual(added[0].body.addOptions.searchForMovie, false);
  assert.deepStrictEqual(added[0].body.tags, [7]);
  assert.deepStrictEqual(log.find(e => e.route === 'POST release' && e.body.guid === 'good').body, { guid: 'good', indexerId: 1 });
  console.log('PASS');
})().catch(e => { console.error(e); process.exit(1); });
