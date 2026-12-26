// The button and the side panel shown on a page. Everything is inside a closed
// shadow root, so the page cannot restyle or read it, and every text from the AI
// or the page is set with textContent, never as HTML.
(() => {
  const CSS = `
:host { all: initial; }
* { box-sizing: border-box; }
.root {
  --bg: #ffffff; --text: #1f2430; --muted: #5d6472; --line: #e3e5ea; --soft: #f5f6f8;
  --accent: #1d4ed8; --on-accent: #ffffff; --warn: #9a4a06; --warn-bg: #fff6ea; --warn-line: #f2c88f;
  color: var(--text); font: 15px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  text-align: start; letter-spacing: normal;
}
@media (prefers-color-scheme: dark) {
  .root {
    --bg: #1b1e26; --text: #eceef3; --muted: #a5acba; --line: #343947; --soft: #252935;
    --accent: #8fb1ff; --on-accent: #10131a; --warn: #ffc58a; --warn-bg: #33281b; --warn-line: #6d4c22;
  }
}
button, a.button { font: inherit; cursor: pointer; }
button:focus-visible, a:focus-visible, summary:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
.pill {
  position: fixed; right: 20px; bottom: 20px; z-index: 2147483647; display: flex; align-items: center;
  background: var(--bg); border: 1px solid var(--line); border-radius: 999px; padding: 6px;
  box-shadow: 0 6px 24px rgba(0,0,0,.2); max-width: calc(100vw - 40px);
}
.pill .label { padding: 0 10px 0 12px; font-size: 14px; white-space: nowrap; }
.primary {
  background: var(--accent); color: var(--on-accent); border: 0; border-radius: 999px; padding: 8px 16px;
  font-weight: 600; font-size: 14px; text-decoration: none; display: inline-block;
}
.secondary {
  background: transparent; color: var(--accent); border: 1px solid var(--line); border-radius: 999px;
  padding: 7px 15px; font-weight: 600; font-size: 14px; text-decoration: none; display: inline-block;
}
.icon {
  background: transparent; color: var(--muted); border: 0; border-radius: 8px; width: 32px; height: 32px;
  font-size: 20px; line-height: 1; padding: 0; flex: none;
}
.icon:hover { background: var(--soft); color: var(--text); }
.panel {
  position: fixed; top: 0; right: 0; bottom: 0; z-index: 2147483647; width: min(420px, 100vw);
  background: var(--bg); border-left: 1px solid var(--line); box-shadow: -8px 0 32px rgba(0,0,0,.18);
  display: flex; flex-direction: column;
}
.head { display: flex; align-items: center; gap: 4px; padding: 10px 10px 10px 20px; border-bottom: 1px solid var(--line); }
.head .name { font-weight: 700; font-size: 15px; flex: 1; }
.body { overflow-y: auto; padding: 20px; flex: 1; overscroll-behavior: contain; }
h2 { font-size: 19px; line-height: 1.3; margin: 0 0 4px; overflow-wrap: anywhere; }
h2.gap { margin-bottom: 14px; }
.card p.note { margin-top: 6px; }
h3 { font-size: 15px; margin: 24px 0 10px; }
p { margin: 0 0 12px; overflow-wrap: anywhere; }
.muted { color: var(--muted); font-size: 13.5px; }
ul { margin: 0; padding: 0 0 0 20px; }
li { margin: 0 0 8px; overflow-wrap: anywhere; }
.card { border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px; margin: 0 0 10px; }
.card.attention { background: var(--warn-bg); border-color: var(--warn-line); }
.card strong { display: block; margin: 0 0 2px; overflow-wrap: anywhere; }
.card.attention strong { color: var(--warn); }
.card p { margin: 0; }
details { margin: 8px 0 0; font-size: 13.5px; }
summary { cursor: pointer; color: var(--muted); }
blockquote { margin: 6px 0 0; padding: 0 0 0 10px; border-left: 3px solid var(--line); overflow-wrap: anywhere; }
.pick {
  display: flex; width: 100%; align-items: center; gap: 12px; text-align: start; background: transparent;
  color: var(--text); border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px; margin: 0 0 10px;
}
.pick:hover { background: var(--soft); }
.pick .what { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.pick .what span { display: block; }
.pick .go { color: var(--accent); font-weight: 600; font-size: 14px; flex: none; }
.actions { display: flex; flex-wrap: wrap; gap: 8px; margin: 16px 0 0; }
.foot { border-top: 1px solid var(--line); margin: 24px 0 0; padding: 14px 0 0; }
.bar { height: 4px; border-radius: 4px; background: var(--soft); overflow: hidden; margin: 16px 0; }
.bar i { display: block; height: 100%; width: 40%; background: var(--accent); border-radius: 4px; animation: slide 1.4s ease-in-out infinite; }
@keyframes slide { from { margin-left: -40%; } to { margin-left: 100%; } }
@media (prefers-reduced-motion: reduce) { .bar i { animation: none; width: 100%; opacity: .5; } }
`;

  /** @param {string} tag @param {Record<string, any>} [props] @returns {any} */
  function h(tag, props, ...children) {
    const el = document.createElement(tag);
    for (const [name, value] of Object.entries(props ?? {})) {
      if (name === 'onclick') {
        // Pages can fire fake clicks. Only a real one may spend the reader's money.
        el.addEventListener('click', (event) => event.isTrusted && value(event));
      } else if (value !== undefined && value !== false) el.setAttribute(name, value === true ? '' : value);
    }
    el.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
    return el;
  }

  function createPanel({ name, onOpenSettings }) {
    /** @type {HTMLElement} */
    const host = document.createElement('ai-terms-summarizer');
    const shadow = host.attachShadow({ mode: 'closed' });
    const root = h('div', { class: 'root' });
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(CSS);
      shadow.adoptedStyleSheets = [sheet];
    } catch {
      shadow.append(h('style', {}, CSS));
    }
    shadow.append(root);
    // Sites close their dialogs on outside clicks and listen for keys. Neither concerns this panel.
    for (const type of ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'keydown', 'keyup', 'keypress']) {
      host.addEventListener(type, (event) => event.stopPropagation());
    }

    /** @type {(key: string, values?: object) => string} */
    let t = (key) => key;
    /** @type {any} */
    let returnFocus = null;

    function mount() {
      /** @type {Element} */
      let parent = document.documentElement;
      try {
        // While a modal dialog is open, nothing outside it can be clicked.
        parent = [...document.querySelectorAll('dialog:modal')].pop() ?? parent;
      } catch {
        // No :modal support.
      }
      if (host.parentNode !== parent) parent.append(host);
    }

    function hide() {
      root.replaceChildren();
      host.remove();
      returnFocus?.focus?.();
      returnFocus = null;
    }

    function frame(content, { onClose, onBack }) {
      const wasOpen = root.querySelector('.panel');
      if (!wasOpen) returnFocus = document.activeElement;
      const close = h('button', { class: 'icon', type: 'button', 'aria-label': t('close'), title: t('close'), onclick: onClose }, '×');
      const panel = h(
        'div',
        { class: 'panel', role: 'dialog', 'aria-label': name, tabindex: '-1' },
        h(
          'div',
          { class: 'head' },
          onBack && h('button', { class: 'icon', type: 'button', 'aria-label': t('back'), title: t('back'), onclick: onBack }, '‹'),
          h('div', { class: 'name' }, name),
          h('button', { class: 'icon', type: 'button', 'aria-label': t('settings'), title: t('settings'), onclick: onOpenSettings }, '⚙'),
          close,
        ),
        h('div', { class: 'body' }, content),
      );
      panel.addEventListener('keydown', (event) => event.key === 'Escape' && onClose());
      root.replaceChildren(panel);
      mount();
      panel.focus({ preventScroll: true });
    }

    return {
      setLanguage(translator) {
        t = translator;
      },
      hide,
      isPanelOpen: () => Boolean(root.querySelector('.panel')),

      showPill({ onStart, onDismiss }) {
        if (root.querySelector('.pill') && host.isConnected) return mount();
        root.replaceChildren(
          h(
            'div',
            { class: 'pill', role: 'region', 'aria-label': name },
            h('span', { class: 'label' }, t('pillFound')),
            h('button', { class: 'primary', type: 'button', onclick: onStart }, t('pillAction')),
            h('button', { class: 'icon', type: 'button', 'aria-label': t('close'), title: t('close'), onclick: onDismiss }, '×'),
          ),
        );
        mount();
      },

      showList(items, nav, onPick) {
        frame(
          [
            h('h2', { class: 'gap' }, t('listTitle')),
            items.map((item) =>
              h(
                'button',
                { class: 'pick', type: 'button', onclick: () => onPick(item) },
                h(
                  'span',
                  { class: 'what' },
                  h('span', { dir: 'auto' }, item.title || t('unnamed')),
                  h('span', { class: 'muted' }, item.kind === 'link' ? `${t('linked')} · ${new URL(item.url).hostname}` : t('onThisPage')),
                ),
                h('span', { class: 'go' }, t('pillAction')),
              ),
            ),
          ],
          nav,
        );
      },

      showSetup(nav, onRetry) {
        frame(
          [
            h('h2', {}, t('setupTitle')),
            h('p', {}, t('setupText')),
            h(
              'div',
              { class: 'actions' },
              h('button', { class: 'primary', type: 'button', onclick: onOpenSettings }, t('openSettings')),
              h('button', { class: 'secondary', type: 'button', onclick: onRetry }, t('retry')),
            ),
          ],
          nav,
        );
      },

      /** Returns a function that changes the stage text. */
      showProgress(item, nav) {
        const stage = h('p', { role: 'status', 'aria-live': 'polite' }, t('stageStart'));
        frame(
          [
            h('h2', { dir: 'auto' }, item.title || t('unnamed')),
            h('div', { class: 'bar' }, h('i')),
            stage,
            h('p', { class: 'muted' }, t('stageHint')),
          ],
          nav,
        );
        const texts = { fetching: 'stageFetching', reading: 'stageReading', writing: 'stageWriting' };
        return (name) => {
          if (texts[name]) stage.textContent = t(texts[name]);
        };
      },

      showResult(result, nav) {
        const card = (point) =>
          h(
            'div',
            { class: `card ${point.level === 'attention' ? 'attention' : ''}`, dir: 'auto' },
            point.title && h('strong', {}, point.title),
            point.detail && h('p', {}, point.detail),
            point.quote &&
              h(
                'details',
                {},
                h('summary', {}, t('quote')),
                h('blockquote', { dir: 'auto' }, point.quote),
                !point.quoteFound && h('p', { class: 'muted note' }, t('quoteMissing')),
              ),
          );
        const attention = result.points.filter((p) => p.level === 'attention');
        const other = result.points.filter((p) => p.level !== 'attention');
        frame(
          [
            h('h2', { dir: 'auto' }, result.documentType || result.title || t('unnamed')),
            result.readPercent < 100 && h('p', { class: 'card attention' }, t('partial', { percent: result.readPercent })),
            !result.isAgreement && h('p', {}, h('b', {}, t('notAgreement'))),
            result.summary.length > 0 && [
              h('h3', {}, t('inShort')),
              h('ul', {}, result.summary.map((s) => h('li', { dir: 'auto' }, s))),
            ],
            result.isAgreement && [h('h3', {}, t('attention')), attention.length ? attention.map(card) : h('p', {}, t('noAttention'))],
            other.length > 0 && [h('h3', {}, t('goodToKnow')), other.map(card)],
            h('p', { class: 'foot muted' }, t('disclaimer', { model: result.model })),
          ],
          nav,
        );
      },

      showError({ text, detail, link, settings }, nav, onRetry) {
        frame(
          [
            h('p', { role: 'alert' }, h('b', {}, text)),
            detail && h('p', { class: 'muted', dir: 'auto' }, detail),
            h(
              'div',
              { class: 'actions' },
              link && h('a', { class: 'primary', href: link, target: '_blank', rel: 'noopener noreferrer' }, t('openLink')),
              onRetry && h('button', { class: link ? 'secondary' : 'primary', type: 'button', onclick: onRetry }, t('retry')),
              settings && h('button', { class: 'secondary', type: 'button', onclick: onOpenSettings }, t('openSettings')),
            ),
          ],
          nav,
        );
      },
    };
  }

  globalThis.AiTermsPanel = { create: createPanel };
})();
