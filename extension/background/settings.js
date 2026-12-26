import { PROVIDERS } from './providers.js';

export const LANGUAGES = ['az', 'en', 'tr', 'ru', 'de', 'fr', 'es'];

export function defaultLanguage(browserLanguage = globalThis.navigator?.language ?? 'en') {
  const code = browserLanguage.toLowerCase().split('-')[0];
  return LANGUAGES.includes(code) ? code : 'en';
}

/** All settings, keys included. Only for the background and the extension's own pages. */
export async function getSettings() {
  /** @type {{provider?: string, accounts?: Record<string, any>, language?: string, showButton?: boolean, autoRun?: boolean}} */
  const stored = await chrome.storage.local.get(['provider', 'accounts', 'language', 'showButton', 'autoRun']);
  return {
    provider: PROVIDERS[stored.provider] ? stored.provider : '',
    accounts: stored.accounts ?? {},
    language: LANGUAGES.includes(stored.language) ? stored.language : defaultLanguage(),
    showButton: stored.showButton !== false,
    autoRun: stored.autoRun === true,
  };
}

export function activeAccount(settings) {
  return { provider: settings.provider, ...settings.accounts[settings.provider] };
}

export function isReady(settings) {
  const provider = PROVIDERS[settings.provider];
  if (!provider) return false;
  const account = activeAccount(settings);
  return Boolean(
    (account.key || provider.keyOptional) &&
      (account.model || provider.defaultModel) &&
      (provider.baseUrl || account.baseUrl),
  );
}

/** What web pages' content scripts may know: never a key. */
export function publicSettings(settings) {
  return {
    language: settings.language,
    showButton: settings.showButton,
    autoRun: settings.autoRun,
    ready: isReady(settings),
    providerLabel: PROVIDERS[settings.provider]?.label ?? '',
  };
}
