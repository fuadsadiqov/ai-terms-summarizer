// The whole extension together: the page scripts in a simulated page (jsdom), the
// real background code, and a stand-in for Chrome's API and for the AI provider.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fixture, page, read, sse } from './helpers.js';

const store = { local: {}, session: {} };
const area = (name) => ({
  get: async (keys) => Object.fromEntries([keys].flat().filter((k) => k in store[name]).map((k) => [k, structuredClone(store[name][k])])),
  set: async (values) => void Object.assign(store[name], structuredClone(values)),
  setAccessLevel: async ({ accessLevel }) => void (store[`${name}Access`] = accessLevel),
});
const event = () => {
  const listeners = [];
  return { addListener: (f) => listeners.push(f), emit: (...args) => listeners.map((f) => f(...args)) };
};
const badges = [];
const opened = [];
const background = { onMessage: event(), onConnect: event(), onInstalled: event() };
globalThis.chrome = {
  runtime: { ...background, getPlatformInfo() {}, openOptionsPage: () => opened.push('options') },
  storage: { local: area('local'), session: area('session') },
  action: { setBadgeText: async (b) => badges.push(b.text), setBadgeBackgroundColor: async () => {} },
};
await import('../extension/background/service-worker.js');

const manifest = JSON.parse(read('manifest.json'));
const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(check, what) {
  for (let i = 0; i < 200; i += 1) {
    const value = check();
    if (value) return value;
    await tick(5);
  }
  assert.fail(`never happened: ${what}`);
}

/** Opens a page with the content scripts in it. */
async function open(html, url) {
  const { window } = page(html, url);
  const toPage = event();
  let shadow;
  const attach = window.Element.prototype.attachShadow;
  window.Element.prototype.attachShadow = function (options) {
    assert.equal(options.mode, 'closed');
    return (shadow = attach.call(this, options));
  };
  window.chrome = {
    runtime: {
      id: 'test',
      getManifest: () => manifest,
      sendMessage: (message) =>
        new Promise((resolve) => {
          background.onMessage.emit(message, { tab: { id: 1 } }, (r) => resolve(structuredClone(r)));
        }),
      connect: ({ name }) => {
        const sides = [0, 1].map(() => ({ onMessage: event(), onDisconnect: event() }));
        const port = (me, other) => ({
          name,
          ...me,
          postMessage: (m) => queueMicrotask(() => other.onMessage.emit(structuredClone(m))),
          disconnect: () => other.onDisconnect.emit(),
        });
        background.onConnect.emit(port(sides[1], sides[0]));
        return port(sides[0], sides[1]);
      },
      onMessage: toPage,
    },
  };
  // jsdom cannot make real clicks, so the check for them is satisfied here and tested on its own below.
  for (const file of manifest.content_scripts[0].js) window.eval(read(file));
  const text = () => shadow?.textContent.replace(/\s+/g, ' ') ?? '';
  const click = (label) => {
    const button = [...shadow.querySelectorAll('button')].find(
      (b) => b.textContent.includes(label) || b.getAttribute('aria-label') === label,
    );
    assert.ok(button, `no button "${label}" in: ${text()}`);
    trustedClick(window, button);
  };
  return { window, text, click, shadow: () => shadow, popup: (m) => new Promise((resolve) => toPage.emit(m, {}, resolve)) };
}

// isTrusted cannot be set from outside, so the tests take jsdom's own internal event object.
function trustedClick(window, target) {
  const symbol = Object.getOwnPropertySymbols(target).find((s) => s.description === 'impl');
  const click = new window.MouseEvent('click', { bubbles: true, composed: true });
  const impl = click[Object.getOwnPropertySymbols(click).find((s) => s.description === 'impl')];
  target[symbol]._dispatch(Object.assign(impl, { isTrusted: true }));
}

const ANSWER = {
  is_agreement: true,
  document_type: 'GitHub-ın xidmət şərtləri',
  summary: ['GitHub-dan istifadə qaydalarıdır.'],
  points: [
    { level: 'attention', title: 'Zərərə görə məsuliyyət yoxdur', detail: '<img src=x onerror=alert(1)>', quote: 'You own the content you post on GitHub.' },
    { level: 'good_to_know', title: 'Yaş həddi', detail: '13 yaş.', quote: 'not in the text at all' },
  ],
};
const stream = (answer) =>
  sse(
    [
      { type: 'content_block_delta', delta: { type: 'text_delta', text: JSON.stringify(answer) } },
      { type: 'message_delta', delta: { stop_reason: 'end_turn' } },
    ],
    { size: 500 },
  );
const requests = [];
let respond = () => stream(ANSWER);
globalThis.fetch = async (url, init) => {
  requests.push({ url: String(url), init });
  return respond(String(url), init);
};
const TERMS = 'https://docs.example.com/terms';

test('without a key the panel leads to the settings, and nothing is sent', async () => {
  const p = await open(fixture('github-terms.html'), TERMS);
  await until(() => p.text().includes('Agreement found'), 'button');
  p.click('Summarize');
  await until(() => p.text().includes('One step left'), 'setup');
  p.click('Open settings');
  assert.deepEqual(opened, ['options']);
  assert.equal(requests.length, 0);
});

test('one click shows the summary, in the chosen language', async () => {
  Object.assign(store.local, { provider: 'anthropic', accounts: { anthropic: { key: 'secret-key' } }, language: 'az' });
  const p = await open(fixture('github-terms.html'), TERMS);
  await until(() => p.text().includes('Razılaşma tapıldı'), 'button');
  assert.equal(badges.at(-1), '1');
  assert.equal(requests.length, 0, 'nothing may be sent before a click');
  p.click('Xülasə et');
  await until(() => p.text().includes('Qısaca'), 'result');
  assert.match(p.text(), /GitHub-ın xidmət şərtləri/);
  assert.match(p.text(), /Diqqət edin/);
  assert.match(p.text(), /Zərərə görə məsuliyyət yoxdur/);
  assert.match(p.text(), /claude-opus-5-6/);
  // Text from the AI stays text.
  assert.equal(p.shadow().querySelector('img'), null);
  assert.match(p.text(), /<img src=x onerror=alert\(1\)>/);
  // Only the made-up quote is marked.
  assert.equal(p.text().split('sözbəsöz tapılmadı').length, 2);
  // The key goes to the provider and nowhere near the page.
  assert.equal(requests[0].init.headers['x-api-key'], 'secret-key');
  assert.ok(!p.window.document.documentElement.outerHTML.includes('secret-key'));
  assert.equal(store.localAccess, 'TRUSTED_CONTEXTS');
  p.click('Bağla');
  assert.equal(p.window.document.querySelector('ai-terms-summarizer'), null);
});

test('the same agreement is not paid for twice', async () => {
  const before = requests.length;
  const p = await open(fixture('github-terms.html'), TERMS);
  await until(() => p.text().includes('Razılaşma tapıldı'), 'button');
  p.click('Xülasə et');
  await until(() => p.text().includes('Qısaca'), 'result');
  assert.equal(requests.length, before);
});

test('a page cannot start a summary with a fake click', async () => {
  const before = requests.length;
  const p = await open(fixture('github-terms.html').replace('Thank you', 'Thanks'), TERMS);
  await until(() => p.text().includes('Razılaşma tapıldı'), 'button');
  p.shadow().querySelector('button.primary').click();
  await tick(50);
  assert.match(p.text(), /Razılaşma tapıldı/);
  assert.equal(requests.length, before);
});

test('a sign-up form: pick a linked agreement, which is read without cookies', async () => {
  store.local.language = 'en';
  respond = (url) =>
    url.startsWith('https://api.')
      ? stream(ANSWER)
      : new Response(fixture('github-terms.html'), { headers: { 'content-type': 'text/html; charset=utf-8' } });
  const p = await open(
    '<form><label><input type="checkbox"> I agree to the <a href="https://acme.com/terms">Terms of Service</a> and <a href="https://acme.com/privacy">Privacy Policy</a></label></form>',
    'https://acme.com/signup',
  );
  await until(() => p.text().includes('Agreement found'), 'button');
  requests.length = 0;
  p.click('Summarize');
  await until(() => p.text().includes('What should I summarize?'), 'list');
  assert.equal(requests.length, 0);
  p.click('Privacy Policy');
  await until(() => p.text().includes('In short'), 'result');
  assert.equal(requests[0].url, 'https://acme.com/privacy');
  assert.equal(requests[0].init.credentials, 'omit');
  p.click('Back');
  assert.match(p.text(), /What should I summarize\?/);
});

test('provider errors are explained and can be retried', async () => {
  store.session = {};
  respond = () => new Response('{"error":{"message":"invalid x-api-key"}}', { status: 401 });
  const p = await open(fixture('github-terms.html'), TERMS);
  await until(() => p.text().includes('Agreement found'), 'button');
  p.click('Summarize');
  await until(() => p.text().includes('did not accept the API key'), 'error');
  respond = () => stream(ANSWER);
  p.click('Try again');
  await until(() => p.text().includes('In short'), 'result');
});

test('ordinary pages stay untouched, and the popup can still summarize them', async () => {
  const p = await open('<title>Recipe</title><main><p>Mix flour and water, then wait.</p></main>');
  await tick(50);
  assert.equal(p.window.document.querySelector('ai-terms-summarizer'), null);
  assert.equal(badges.at(-1), '');
  assert.deepEqual(await p.popup({ type: 'status' }).then((r) => ({ ...r })), { count: 0 });
  respond = () => stream({ is_agreement: false, document_type: 'Recipe', summary: ['A recipe.'], points: [] });
  await p.popup({ type: 'open' });
  await until(() => p.text().includes('does not look like an agreement'), 'result');
});

test('an agreement that opens later in a dialog is found', async () => {
  const p = await open('<title>Shop</title><p>Welcome</p>');
  await tick(30);
  const box = p.window.document.createElement('div');
  box.setAttribute('role', 'dialog');
  box.innerHTML = /<article>([\s\S]*)<\/article>/.exec(fixture('github-terms.html'))[1];
  p.window.document.body.append(box);
  for (let i = 0; i < 80 && !p.text().includes('Agreement found'); i += 1) await tick(50);
  assert.match(p.text(), /Agreement found/);
});

test('automatic mode runs only when it is switched on', async () => {
  store.local.autoRun = true;
  store.session = {};
  respond = () => stream(ANSWER);
  const p = await open(fixture('github-terms.html'), TERMS);
  await until(() => p.text().includes('In short'), 'result');
  store.local.autoRun = false;
});

test('every file the extension names exists, and both languages are complete', () => {
  const root = new URL('../extension/', import.meta.url);
  const named = [
    ...Object.values(manifest.icons),
    ...manifest.content_scripts[0].js,
    manifest.background.service_worker,
    manifest.action.default_popup,
    manifest.options_ui.page,
  ];
  for (const file of named) assert.ok(existsSync(new URL(file, root)), file);
  assert.ok(manifest.description.length <= 132);

  const { window } = page('');
  window.eval(read('shared/i18n.js'));
  const { en, az } = window.AiTermsI18n.tables;
  assert.deepEqual(Object.keys(az), Object.keys(en));
  for (const key of Object.keys(en)) {
    assert.deepEqual(az[key].match(/\{\w+\}/g)?.sort(), en[key].match(/\{\w+\}/g)?.sort(), key);
  }
  const code = readdirSync(root, { recursive: true })
    .filter((f) => /\.(js|html)$/.test(f))
    .map((f) => readFileSync(new URL(f, root), 'utf8'))
    .join('\n');
  assert.doesNotMatch(code, /innerHTML|insertAdjacentHTML|document\.write|\beval\(/);
  for (const [, key] of code.matchAll(/\bt\('(\w+)'/g)) assert.ok(key in en, `missing text: ${key}`);
  for (const [, key] of code.matchAll(/data-t="(\w+)"/g)) assert.ok(key in en, `missing text: ${key}`);
  for (const [, errorCode] of code.matchAll(/AiError\('(\w+)'/g)) assert.ok(`err_${errorCode}` in en, errorCode);
});
