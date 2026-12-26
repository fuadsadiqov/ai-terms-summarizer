// Ties the page together: looks for agreements, shows the button, runs a summary.
(() => {
  // Only in the page itself, and only in HTML documents.
  if (window.top !== window || !(document.documentElement instanceof HTMLElement)) return;

  const { AiTermsDetect: detect, AiTermsI18n: i18n } = globalThis;
  let settings = { language: 'en', showButton: true, autoRun: false, ready: false };
  let t = i18n.translator('en');
  let found = [];
  let dismissed = false;
  let autoRan = '';
  let port = null;

  const alive = () => Boolean(chrome.runtime?.id);
  async function send(message) {
    try {
      return await chrome.runtime.sendMessage(message);
    } catch {
      return undefined; // the extension was reloaded, or nobody answers
    }
  }

  const panel = globalThis.AiTermsPanel.create({
    name: chrome.runtime.getManifest().name,
    onOpenSettings: () => alive() && send({ type: 'open-options' }),
  });

  async function loadSettings() {
    settings = (await send({ type: 'get-settings' })) ?? settings;
    t = i18n.translator(settings.language);
    panel.setLanguage(t);
  }

  function stop() {
    port?.disconnect();
    port = null;
  }

  function close() {
    stop();
    panel.hide();
    dismissed = true; // do not bring the button back on the page just closed
  }

  function openList() {
    stop();
    if (found.length === 1) return run(found[0]);
    panel.showList(found, { onClose: close }, run);
  }

  function run(item) {
    stop();
    const nav = { onClose: close, onBack: found.length > 1 ? openList : undefined };
    if (!alive()) return panel.showError({ text: t('err_reloaded') }, nav);
    if (!settings.ready) return panel.showSetup(nav, () => refreshThenRun(item));

    const setStage = panel.showProgress(item, nav);
    const current = chrome.runtime.connect({ name: 'summarize' });
    port = current;
    let finished = false;
    const fail = (code, detail) => {
      finished = true;
      panel.showError(
        {
          text: i18n.errorText(t, code),
          detail,
          link: code.startsWith('link_') && code !== 'link_blocked' ? item.url : undefined,
          settings: ['no_provider', 'no_key', 'no_model', 'bad_key', 'bad_model', 'bad_base_url', 'forbidden', 'too_long', 'bad_answer'].includes(code),
        },
        nav,
        ['link_pdf', 'link_blocked'].includes(code) ? undefined : () => refreshThenRun(item),
      );
    };
    current.onMessage.addListener((message) => {
      if (port !== current) return;
      if (message.type === 'progress') setStage(message.stage);
      else if (message.type === 'result') {
        finished = true;
        panel.showResult(message.result, nav);
      } else if (message.type === 'error') fail(message.code, message.detail);
    });
    current.onDisconnect.addListener(() => {
      if (port === current && !finished) fail('cut_off');
    });
    current.postMessage(
      item.kind === 'link'
        ? { kind: 'link', title: item.title, url: item.url }
        : { kind: 'text', title: item.title || document.title, text: item.getText() },
    );
  }

  /** Settings may have changed since the page loaded, for example a key was just added. */
  async function refreshThenRun(item) {
    await loadSettings();
    run(item);
  }

  async function start() {
    dismissed = true;
    await loadSettings();
    openList();
  }

  function scan() {
    found = detect.find(document);
    if (alive()) send({ type: 'found', count: found.length });
    if (panel.isPanelOpen()) return;
    const onPage = found.find((item) => item.kind === 'text');
    if (settings.autoRun && settings.ready && onPage && autoRan !== location.href) {
      autoRan = location.href;
      dismissed = true;
      run(onPage);
    } else if (found.length && settings.showButton && !dismissed) {
      panel.showPill({
        onStart: start,
        onDismiss: () => {
          dismissed = true;
          panel.hide();
        },
      });
    } else if (!found.length) panel.hide();
  }

  // Pages add dialogs and change views without loading again, so the page is
  // looked at again after changes, but never in a hurry: slow pages wait longer.
  let timer = 0;
  let gap = 1500;
  let lastUrl = location.href;
  function scanSoon() {
    if (timer) return;
    timer = setTimeout(() => {
      timer = 0;
      if (!alive()) return observer.disconnect();
      if (document.hidden) return;
      if (location.href !== lastUrl) {
        lastUrl = location.href;
        dismissed = false;
      }
      const began = performance.now();
      scan();
      gap = Math.max(1500, (performance.now() - began) * 30);
    }, gap);
  }
  const observer = new MutationObserver(scanSoon);
  document.addEventListener('visibilitychange', () => document.hidden || scanSoon());

  // The popup asks what was found and tells the page to open the panel.
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === 'status') {
      found = detect.find(document);
      sendResponse({ count: found.length });
    } else if (message?.type === 'open') {
      loadSettings().then(() => {
        dismissed = true;
        if (found.length) openList();
        else run(detect.wholePage(document));
      });
      sendResponse({ ok: true });
    }
    return false;
  });

  loadSettings().then(() => {
    scan();
    if (document.body) observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  });
})();
