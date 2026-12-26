import { AiError, PROVIDERS, listModels, normalizeBaseUrl } from '../background/providers.js';
import { getSettings } from '../background/settings.js';

const i18n = globalThis.AiTermsI18n;
/** @returns {any} */
const $ = (id) => document.getElementById(id);
let settings = await getSettings();
let t = i18n.translator(settings.language);

function translatePage() {
  t = i18n.translator(settings.language);
  document.documentElement.lang = settings.language === 'az' ? 'az' : 'en';
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.getAttribute('data-t'));
  $('reveal').textContent = t($('key').type === 'password' ? 'optShow' : 'optHide');
}

function setStatus(text = '', kind = '') {
  $('status').textContent = text;
  $('status').className = kind;
}

/** @returns {string} */
const chosen = () => $('form').elements.provider?.value ?? '';

function showAccount() {
  const id = chosen();
  const provider = PROVIDERS[id];
  $('account').hidden = !provider;
  $('privacy-gemini').hidden = id !== 'gemini';
  if (!provider) return;
  const account = settings.accounts[id] ?? {};
  $('base-url-row').hidden = Boolean(provider.baseUrl);
  $('base-url').value = account.baseUrl ?? '';
  $('key-label').textContent = t(provider.keyOptional ? 'optKeyOptional' : 'optKey');
  $('key').value = account.key ?? '';
  $('key').placeholder = provider.keyHint;
  $('get-key').hidden = !provider.keyUrl;
  if (provider.keyUrl) $('get-key').href = provider.keyUrl;
  $('model').value = account.model ?? '';
  $('model').placeholder = provider.defaultModel;
  $('model-hint').textContent = provider.defaultModel
    ? t('optModelHint', { model: provider.defaultModel })
    : t('optModelRequired');
  $('remove').hidden = !settings.accounts[id];
}

function offerModels(ids) {
  $('models').replaceChildren(
    ...ids.map((id) => {
      const option = document.createElement('option');
      option.value = id;
      return option;
    }),
  );
}

async function store(values) {
  await chrome.storage.local.set(values);
  settings = await getSettings();
}

for (const [id, provider] of Object.entries(PROVIDERS)) {
  const input = document.createElement('input');
  input.type = 'radio';
  input.name = 'provider';
  input.value = id;
  input.checked = settings.provider === id;
  input.addEventListener('change', () => {
    offerModels([]);
    setStatus();
    showAccount();
  });
  const label = document.createElement('label');
  label.className = 'provider';
  const name = document.createElement('span');
  if (id === 'custom') name.setAttribute('data-t', 'optOther');
  else name.textContent = provider.label;
  label.append(input, name);
  $('providers').append(label);
}

for (const [code, name] of Object.entries(i18n.LANGUAGE_LABELS)) {
  $('language').append(new Option(name, code, false, code === settings.language));
}
$('language').addEventListener('change', async () => {
  await store({ language: $('language').value });
  translatePage();
  // Only the labels: what was typed but not saved yet has to stay.
  const provider = PROVIDERS[chosen()];
  if (provider) {
    $('key-label').textContent = t(provider.keyOptional ? 'optKeyOptional' : 'optKey');
    $('model-hint').textContent = provider.defaultModel
      ? t('optModelHint', { model: provider.defaultModel })
      : t('optModelRequired');
  }
  setStatus();
});

$('show-button').checked = settings.showButton;
$('show-button').addEventListener('change', () => store({ showButton: $('show-button').checked }));
$('auto-run').checked = settings.autoRun;
$('auto-run').addEventListener('change', () => store({ autoRun: $('auto-run').checked }));

$('reveal').addEventListener('click', () => {
  $('key').type = $('key').type === 'password' ? 'text' : 'password';
  $('reveal').textContent = t($('key').type === 'password' ? 'optShow' : 'optHide');
});

$('remove').addEventListener('click', async () => {
  const id = chosen();
  const { [id]: _removed, ...accounts } = settings.accounts;
  await store({ accounts, provider: settings.provider === id ? '' : settings.provider });
  offerModels([]);
  showAccount();
  setStatus(t('optRemoved'));
});

$('form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const id = chosen();
  const provider = PROVIDERS[id];
  if (!provider) return;
  const account = { key: $('key').value.trim(), model: $('model').value.trim() };
  $('save').disabled = true;
  try {
    if (!account.key && !provider.keyOptional) throw new AiError('no_key');
    if (!provider.baseUrl) {
      account.baseUrl = normalizeBaseUrl($('base-url').value);
      $('base-url').value = account.baseUrl;
    }
    setStatus(t('optChecking'));
    let models;
    let problem;
    try {
      models = await listModels({ provider: id, ...account });
    } catch (error) {
      if (!(error instanceof AiError)) throw error;
      // A wrong key is not worth keeping. Anything else may pass, or this server has no model list.
      if (['bad_key', 'bad_base_url'].includes(error.code)) throw error;
      problem = error;
    }
    await store({ provider: id, accounts: { ...settings.accounts, [id]: account } });
    $('remove').hidden = false;
    if (models) offerModels(models);
    if (problem) {
      const text = i18n.errorText(t, problem.code);
      setStatus(t('optSavedUnchecked', { error: `${text} ${problem.detail}`.trim() }), 'bad');
    } else if (!account.model && !provider.defaultModel) {
      setStatus(t('optSavedNoModel'));
      $('model').focus();
    } else {
      setStatus(t('optSaved'), 'good');
    }
  } catch (error) {
    const known = error instanceof AiError;
    if (!known) console.error(error);
    setStatus(`${i18n.errorText(t, known ? error.code : 'unknown')} ${known ? error.detail : ''}`.trim(), 'bad');
  } finally {
    $('save').disabled = false;
  }
});

$('name').textContent = chrome.runtime.getManifest().name;
translatePage();
showAccount();
