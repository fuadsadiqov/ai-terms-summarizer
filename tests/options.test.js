// The settings page, with a stand-in for Chrome's API and for the providers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { page, read } from './helpers.js';

const store = {};
globalThis.chrome = {
  runtime: { getManifest: () => ({ name: 'AI Terms Summarizer' }) },
  storage: {
    local: {
      get: async (keys) => Object.fromEntries(keys.filter((k) => k in store).map((k) => [k, structuredClone(store[k])])),
      set: async (values) => void Object.assign(store, structuredClone(values)),
    },
  },
};
const { window } = page(read('options/options.html').replaceAll(/<script.*?<\/script>/g, ''));
globalThis.document = window.document;
globalThis.Option = window.Option;
window.eval(read('shared/i18n.js'));
globalThis.AiTermsI18n = window.AiTermsI18n;
const requests = [];
let respond;
globalThis.fetch = async (url, init) => {
  requests.push({ url: String(url), init });
  return respond(String(url));
};
const json = (body, status = 200) => () => new Response(JSON.stringify(body), { status });
const $ = (id) => window.document.getElementById(id);
const fire = (el, type) => el.dispatchEvent(new window.Event(type, { bubbles: true, cancelable: true }));
const choose = (id) => {
  const input = window.document.querySelector(`input[value=${id}]`);
  input.checked = true;
  fire(input, 'change');
};
async function save() {
  fire($('form'), 'submit');
  for (let i = 0; i < 100 && $('save').disabled; i += 1) await new Promise((r) => setTimeout(r, 5));
}

await import('../extension/options/options.js');

test('no provider is chosen for the user', () => {
  assert.equal($('name').textContent, 'AI Terms Summarizer');
  assert.equal($('account').hidden, true);
  assert.deepEqual(
    Array.from(window.document.querySelectorAll('.provider'), (l) => l.textContent),
    ['OpenAI', 'Claude (Anthropic)', 'Google Gemini', 'OpenRouter', 'Other (OpenAI-compatible)'],
  );
});

test('a key is checked with the provider, then saved, and its models are offered', async () => {
  choose('gemini');
  assert.equal($('account').hidden, false);
  assert.equal($('base-url-row').hidden, true);
  assert.equal($('privacy-gemini').hidden, false);
  assert.equal($('model').placeholder, 'gemini-3.8-flash');
  $('key').value = ' g-key ';
  respond = json({ models: [{ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }] });
  await save();
  assert.match($('status').textContent, /works and is saved/);
  assert.equal(requests[0].init.headers['x-goog-api-key'], 'g-key');
  assert.deepEqual(store, { provider: 'gemini', accounts: { gemini: { key: 'g-key', model: '' } } });
  assert.equal($('models').children[0].value, 'gemini-3.8-flash');
});

test('a wrong key is not saved, and the working one stays', async () => {
  choose('openai');
  assert.equal($('key').value, '');
  $('key').value = 'wrong';
  respond = json({ error: { message: 'Incorrect API key' } }, 401);
  await save();
  assert.match($('status').textContent, /did not accept the API key/);
  assert.equal(store.provider, 'gemini');
  assert.ok(!store.accounts.openai);
});

test('any OpenAI-compatible server can be used, even without a model list', async () => {
  choose('custom');
  $('base-url').value = 'http://example.com/v1';
  await save();
  assert.match($('status').textContent, /address is not valid/);
  $('base-url').value = 'http://localhost:11434/v1/';
  $('model').value = 'llama';
  respond = json({}, 404);
  await save();
  assert.match($('status').textContent, /Saved, but the check failed/);
  assert.equal(store.provider, 'custom');
  assert.deepEqual(store.accounts.custom, { key: '', model: 'llama', baseUrl: 'http://localhost:11434/v1' });
  assert.equal(store.accounts.gemini.key, 'g-key');
});

test('the language changes at once and keeps what was typed', async () => {
  $('model').value = 'typed';
  $('language').value = 'az';
  fire($('language'), 'change');
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(store.language, 'az');
  assert.equal($('save').textContent, 'Yadda saxla və yoxla');
  assert.equal($('model').value, 'typed');
});

test('a key can be removed', async () => {
  choose('gemini');
  $('remove').click();
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(!store.accounts.gemini);
  assert.equal(store.provider, 'custom');
  assert.equal($('key').value, '');
});
