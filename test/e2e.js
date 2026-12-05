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
  assert(html.includes('ReleasePicker/search.js'), 'script must be injected into index.html');
  await page.evaluate(() => { location.hash = '#/search'; });
  await page.locator('#searchPage input').first().fill('Test Movie');
  await page.locator('.rp-card').click();
  const dialog = page.locator('.rp-dialog');
  await dialog.locator('.rp-choose').click();
  await dialog.getByText('2 releases.').waitFor();
  await dialog.locator('.rp-grab').first().click();
  await dialog.getByText('Sent to download client').waitFor();
  await page.keyboard.press('Escape');
  assert.strictEqual(await dialog.count(), 0);
  assert.strictEqual(await page.locator('.rp-search-section').count(), 1, 'one section only');
  await page.evaluate(() => { location.hash = '#/home'; });
  await page.locator('.rp-search-section').waitFor({ state: 'detached' });
}

async function requestsPage(page) {
  // Reached from the nav bar on the home screen, in the default header and in the legacy one.
  for (const layout of ['', 'desktop-legacy']) {
    await page.evaluate(value => { localStorage.setItem('layout', value); location.hash = '#/home'; }, layout);
    await page.reload();
    const nav = page.locator('.rp-nav:visible');
    await nav.waitFor();
    assert.strictEqual(await nav.count(), 1, `one Requests button (${layout || 'default'} layout)`);
      await nav.click();
    await page.locator('#releaseRequestsPage').getByText('1 requested.').waitFor();
  }
  await page.evaluate(() => { localStorage.removeItem('layout'); });
  await page.reload();
  const requests = page.locator('#releaseRequestsPage');
  await requests.getByText('1 requested.').waitFor();
  assert.strictEqual(await requests.locator('.rr-state').innerText(), 'Downloading · 50%');
  assert.strictEqual(await requests.locator('.rr-choose').count(), 0);
  await requests.getByText('Sent to download client').waitFor();
  const history = await ok('GET', '/ReleasePicker/History');
  assert(!JSON.stringify(history).includes('secret'), 'history must not pass indexer links through');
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
  await ui.locator('.rp-term').fill('Example Movie');
  await ui.locator('.rp-term').press('Enter');
  await ui.getByText('Example Movie Returns').waitFor();
  await page.screenshot({ path: 'preview/1-search.png' });
  await ui.locator('.rp-choose').first().click();
  const dialog = page.locator('.rp-dialog');
  await dialog.locator('.rp-choose').click();
  await dialog.getByText('6 releases.').waitFor();
  const sizes = async () => (await dialog.locator('.rp-release strong').allInnerTexts()).map(t => parseFloat(t));
  assert.deepStrictEqual(await sizes(), [4.2, 6.8, 2.5, 9.7, 18.4, 1.1], 'best match: French 1080p, compact first');
  assert((await dialog.locator('.rp-release').first().innerText()).includes('Best match'));
  assert((await dialog.locator('.rp-release').nth(2).innerText()).includes('VOSTFR'));
  await page.screenshot({ path: 'preview/2-releases.png' });
  await dialog.locator('.rp-sort').selectOption('small');
  assert.deepStrictEqual(await sizes(), [1.1, 2.5, 4.2, 6.8, 9.7, 18.4]);
  await dialog.locator('.rp-sort').selectOption('large');
  assert.deepStrictEqual(await sizes(), [18.4, 9.7, 6.8, 4.2, 2.5, 1.1]);
  await dialog.locator('.rp-sort').selectOption('french');
  assert.deepStrictEqual((await sizes()).slice(0, 3), [4.2, 6.8, 1.1], 'French audio before the rest');
  await dialog.locator('.rp-sort').selectOption('best');
  await page.setViewportSize({ width: 390, height: 800 });
  await page.screenshot({ path: 'preview/7-releases-phone.png' });
  await page.setViewportSize({ width: 1280, height: 900 });
  await dialog.locator('.rp-close').click();
  await page.evaluate(() => { location.hash = '#/search?query=Example%20Movie'; });
  await page.locator('.rp-card').first().waitFor();
  await page.screenshot({ path: 'preview/3-jellyfin-search.png' });
  await page.locator('.rp-card').first().click();
  await page.locator('.rp-dialog .rp-choose').click();
  await page.locator('.rp-dialog').getByText('6 releases.').waitFor();
  await page.screenshot({ path: 'preview/4-picker.png' });
  const request = (title, state, progress, release, hasFile = false) =>
    ({ tmdbId: 42, title, year: 2020, state, progress, release, hasFile });
  await page.route('**/ReleasePicker/Requests', json([
    request('Example Movie', 'Downloading', 63, 'Example.Movie.2020.1080p.BluRay.x264-GROUP'),
    request('Another Example', 'Waiting for you to choose a release', null, null),
    request('Finished Example', 'Downloaded', null, null, true)]));
  await page.evaluate(() => { location.hash = '#/configurationpage?name=ReleaseRequests'; });
  await page.reload();
  await page.getByText('3 requested.').waitFor();
  await page.screenshot({ path: 'preview/5-requests.png' });
  await page.evaluate(() => { location.hash = '#/home'; });
  await page.reload();
  await page.locator('.rp-nav:visible').waitFor();
  await page.screenshot({ path: 'preview/6-nav-bar.png' });
  await page.evaluate(() => { location.hash = '#/configurationpage?name=ReleaseRequests'; });
  await page.getByText('3 requested.').waitFor();
  await page.locator('#releaseRequestsPage .rr-choose').click();
  await page.locator('.rp-dialog .rp-choose').waitFor();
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

    await ui.locator('.rp-url').fill('http://127.0.0.1:7878');
    await ui.locator('.rp-key').fill('wrongkey');
    await ui.locator('.rp-connect').click();
    await ui.getByText('Radarr answered 401').waitFor();
    await ui.locator('.rp-key').fill('testkey');
    await ui.locator('.rp-connect').click();
    await ui.getByText('Connected.').waitFor();
    await ui.locator('.rp-save').click();
    await ui.getByText('Saved.').waitFor();
    const config = await ok('GET', `/Plugins/${pluginId}/Configuration`);
    assert.strictEqual(config.QualityProfileId, 4);
    assert.strictEqual(config.RootFolderPath, '/movies');

    await page.reload();
    await ui.locator('.rp-term').waitFor();
    assert.strictEqual(await ui.locator('.rp-key').inputValue(), '', 'saved key must not be echoed');
    for (const name of ['term', 'q', 'query']) await ok('GET', `/ReleasePicker/Search?${name}=Test`);
    await ui.locator('.rp-term').fill('Test Movie');
    await ui.locator('.rp-term').press('Enter');
    await ui.locator('.rp-choose').click();
    const dialog = page.locator('.rp-dialog');
    await dialog.locator('.rp-choose').click();
    await dialog.getByText('2 releases.').waitFor();
    assert.strictEqual(await dialog.locator('img[src="x"]').count(), 0, 'release titles must stay text');
    await dialog.locator('.rp-grab').first().click();
    await dialog.getByText('Sent to download client').waitFor();
    await dialog.locator('.rp-grab').nth(1).click();
    await dialog.getByText('Release not in cache').waitFor();
    await dialog.locator('.rp-close').click();
    await searchPage(page);
    await requestsPage(page);
    await preview(page, ui);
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

  const log = await (await fetch('http://127.0.0.1:7878/_log')).json();
  const added = log.filter(e => e.route === 'POST movie');
  assert.strictEqual(added.length, 1, 'the search page must reuse the movie already in Radarr');
  assert.strictEqual(added[0].body.monitored, false);
  assert.strictEqual(added[0].body.addOptions.searchForMovie, false);
  assert.deepStrictEqual(added[0].body.tags, [7]);
  assert.deepStrictEqual(log.find(e => e.route === 'POST release').body, { guid: 'good', indexerId: 1 });
  console.log('PASS');
})().catch(e => { console.error(e); process.exit(1); });
