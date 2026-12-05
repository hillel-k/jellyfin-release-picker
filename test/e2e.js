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
    await ui.getByText('2 releases.').waitFor();
    assert.strictEqual(await ui.locator('.rp-results img[src="x"]').count(), 0, 'release titles must stay text');
    await ui.locator('.rp-grab').first().click();
    await ui.getByText('Sent to download client').waitFor();
    await ui.locator('.rp-grab').nth(1).click();
    await ui.getByText('Release not in cache').waitFor();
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

  const log = await (await fetch('http://127.0.0.1:7878/_log')).json();
  const added = log.filter(e => e.route === 'POST movie');
  assert.strictEqual(added.length, 1);
  assert.strictEqual(added[0].body.monitored, false);
  assert.strictEqual(added[0].body.addOptions.searchForMovie, false);
  assert.deepStrictEqual(log.find(e => e.route === 'POST release').body, { guid: 'good', indexerId: 1 });
  console.log('PASS');
})().catch(e => { console.error(e); process.exit(1); });
