import { getSettings, isReady } from '../background/settings.js';

const $ = (id) => document.getElementById(id);
const settings = await getSettings();
const t = globalThis.AiTermsI18n.translator(settings.language);

document.documentElement.lang = settings.language === 'az' ? 'az' : 'en';
$('name').textContent = chrome.runtime.getManifest().name;
$('settings').textContent = t('settings');
$('settings').addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
  window.close();
});

if (!isReady(settings)) {
  $('status').textContent = t('popupNotReady');
  $('go').textContent = t('openSettings');
  $('go').hidden = false;
  $('settings').hidden = true;
  $('go').addEventListener('click', () => $('settings').click());
} else {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let status;
  try {
    status = await chrome.tabs.sendMessage(tab.id, { type: 'status' });
  } catch {
    // Browser pages, the web store, and pages opened before the extension was installed.
  }
  if (!status) {
    $('status').textContent = t('popupUnavailable');
  } else {
    $('status').textContent = status.count ? t('popupFound', { count: status.count }) : t('popupNone');
    $('go').textContent = t(status.count ? 'popupShow' : 'popupForce');
    $('go').hidden = false;
    $('go').addEventListener('click', async () => {
      await chrome.tabs.sendMessage(tab.id, { type: 'open' });
      window.close();
    });
  }
}
