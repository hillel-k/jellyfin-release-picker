// Installs the published plugin into a fresh Jellyfin through the repository link, as a user would.
const assert = require('assert');
const { execSync } = require('child_process');

const base = 'http://127.0.0.1:8096';
const repo = 'https://github.com/hillel-k/jellyfin-release-picker/releases/latest/download/manifest.json';
const user = { name: 'tester', password: 'throwaway-ci-only' };
const client = 'MediaBrowser Client="e2e", Device="ci", DeviceId="ci", Version="1"';
const id = '7b0f5c1e3a524d8e9c6a2f4b8e1d9a37';
const sleep = ms => new Promise(done => setTimeout(done, ms));
let token = '';

function call(method, path, body) {
  return fetch(base + path, {
    method,
    headers: { authorization: client + (token ? `, Token="${token}"` : ''), 'content-type': 'application/json' },
    body: body && JSON.stringify(body)
  });
}
async function ok(method, path, body) {
  const r = await call(method, path, body);
  const text = await r.text();
  assert(r.ok, `${method} ${path} -> ${r.status} ${text}`);
  return text && r.headers.get('content-type')?.includes('json') ? JSON.parse(text) : text;
}
async function until(check, message) {
  for (let i = 0; i < 90; i++) {
    if (await check().catch(() => false)) return;
    await sleep(2000);
  }
  assert.fail(message);
}
const up = () => until(async () => (await call('GET', '/System/Info/Public')).ok, 'Jellyfin did not start');

(async () => {
  await up();
  await until(async () => (await call('GET', '/Startup/Configuration')).ok, 'Setup not ready');
  await ok('POST', '/Startup/Configuration', { UICulture: 'en-US', MetadataCountryCode: 'US', PreferredMetadataLanguage: 'en' });
  await ok('GET', '/Startup/User');
  await ok('POST', '/Startup/User', { Name: user.name, Password: user.password });
  await ok('POST', '/Startup/Complete');
  token = (await ok('POST', '/Users/AuthenticateByName', { Username: user.name, Pw: user.password })).AccessToken;

  await ok('POST', '/Repositories', [{ Name: 'Release Picker', Url: repo, Enabled: true }]);
  await ok('POST', `/Packages/Installed/Release%20Picker?assemblyGuid=${id}&version=1.15.0.0&repositoryUrl=${encodeURIComponent(repo)}`);
  await until(async () => (await ok('GET', '/Plugins')).some(p => p.Id === id), 'Plugin was not installed');

  execSync('docker restart jellyfin');
  await sleep(5000);
  await up();
  await until(async () => (await ok('GET', '/Plugins')).some(p => p.Id === id && p.Status === 'Active' && p.Version === '1.15.0.0'), 'Plugin is not active');
  console.log('PASS');
})().catch(e => { console.error(e); process.exit(1); });
