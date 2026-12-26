import { AiError, complete } from './providers.js';
import { MAX_CHARS, buildPrompt, parseAnswer } from './summary.js';
import { fetchAgreement } from './fetch-page.js';
import { activeAccount, getSettings, isReady, publicSettings } from './settings.js';

// API keys live in storage.local. By default content scripts could read it too.
const locked = chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') chrome.runtime.openOptionsPage();
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  switch (message?.type) {
    case 'get-settings':
      getSettings().then((settings) => sendResponse(publicSettings(settings)));
      return true;
    case 'open-options':
      chrome.runtime.openOptionsPage();
      return false;
    case 'found':
      if (sender.tab?.id !== undefined) setBadge(sender.tab.id, message.count);
      return false;
  }
  return false;
});

async function setBadge(tabId, count) {
  try {
    await chrome.action.setBadgeBackgroundColor({ tabId, color: '#b45309' });
    await chrome.action.setBadgeText({ tabId, text: count > 0 ? String(count) : '' });
  } catch {
    // The tab was closed in the meantime.
  }
}

async function cacheKey(parts) {
  const bytes = new TextEncoder().encode(JSON.stringify(parts));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return 'summary:' + [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function summarize(source, signal, progress) {
  await locked;
  const settings = await getSettings();
  if (!isReady(settings)) throw new AiError('no_key');
  const account = activeAccount(settings);

  let title = String(source.title ?? '');
  let text;
  if (source.kind === 'link') {
    progress('fetching');
    const page = await fetchAgreement(String(source.url), signal);
    title = page.title || title;
    text = page.text;
  } else {
    text = String(source.text ?? '');
  }
  if (!text.trim()) throw new AiError('empty');

  // The same text is not paid for twice while the browser stays open.
  const key = await cacheKey([account.provider, account.baseUrl, account.model, settings.language, title, text]);
  const cached = (await chrome.storage.session.get(key))[key];
  if (cached) return cached;

  progress('reading');
  const answer = await complete(account, buildPrompt({ title, text, language: settings.language }), {
    signal,
    onWriting: () => progress('writing'),
  });
  const result = {
    ...parseAnswer(answer.text, text),
    title,
    model: answer.model,
    readPercent: text.length > MAX_CHARS ? Math.max(1, Math.floor((MAX_CHARS / text.length) * 100)) : 100,
  };
  await chrome.storage.session.set({ [key]: result }).catch(() => {}); // full: just not cached
  return result;
}

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'summarize') return;
  const abort = new AbortController();
  // Chrome stops a service worker after 30 idle seconds, and a long agreement
  // can take longer. Any extension API call restarts that timer.
  const keepAlive = setInterval(() => chrome.runtime.getPlatformInfo(), 20_000);
  const post = (message) => {
    if (!abort.signal.aborted) port.postMessage(message);
  };
  port.onDisconnect.addListener(() => {
    clearInterval(keepAlive);
    abort.abort();
  });
  let started = false;
  port.onMessage.addListener(async (source) => {
    if (started) return;
    started = true;
    try {
      const result = await summarize(source, abort.signal, (stage) => post({ type: 'progress', stage }));
      post({ type: 'result', result });
    } catch (error) {
      if (abort.signal.aborted) return;
      const known = error instanceof AiError;
      if (!known) console.error(error);
      post({ type: 'error', code: known ? error.code : 'unknown', detail: known ? error.detail : '' });
    } finally {
      clearInterval(keepAlive);
    }
  });
});
