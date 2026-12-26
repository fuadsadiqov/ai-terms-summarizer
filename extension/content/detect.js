// Finds agreements on a page. Runs in the page's tab and sends nothing anywhere.
//
// Two kinds of finds:
//   text  the agreement itself is on the page: a whole page, a section, a dialog, a text box
//   link  the page asks for consent ("I agree to the Terms") and links to the agreement
(() => {
  // Lower case with dots and accents of the Turkic i's folded, so "İSTİFADƏ" and "kullanım" match.
  const norm = (s) => s.toLowerCase().replace(/\u0307/g, '').replace(/ı/g, 'i').replace(/[’ʼ`]/g, "'");

  const L = '\\p{L}\\p{N}';
  /** One regex for many phrases. A trailing * matches any ending of the word. */
  function phrases(list, flags = 'u') {
    const body = list
      .map((phrase) =>
        norm(phrase)
          .replace(/[.()?+]/g, '\\$&')
          .replace(/\*/g, `[${L}]*`)
          .replace(/ /g, '[\\s\\-]+'),
      )
      .join('|');
    return new RegExp(`(?<![${L}])(?:${body})(?![${L}])`, flags);
  }

  /** What agreements are called, in titles, headings and links. */
  const NAMES = phrases([
    // English
    'terms of service', 'terms of use', 'terms of sale', 'terms of business', 'terms and conditions',
    'terms & conditions', 'conditions of use', 'conditions of sale', 'user terms', 'customer terms', 'legal terms',
    'service terms', 'website terms', 'site terms', 'terms and policies', 'user agreement', 'license agreement', 'licence agreement',
    'end user license', 'end user licence', 'eula', 'service* agreement', 'subscription agreement',
    'subscriber agreement', 'customer agreement', 'membership agreement', 'member agreement', 'account agreement',
    'purchase agreement', 'rental agreement', 'developer agreement', 'developer terms', 'additional terms', 'product terms', 'terms for', 'acceptable use',
    'software license', 'software licence', 'privacy policy', 'privacy notice', 'privacy statement',
    'data processing agreement', 'mit license', 'apache license', 'general public license', 'bsd license',
    'creative commons legal code',
    // Azerbaijani
    'istifadə şərtləri', 'istifadə qaydaları', 'istifadə razılaşması', 'istifadəçi razılaşması',
    'istifadəçi müqaviləsi', 'istifadəçi şərtləri', 'lisenziya razılaşması', 'lisenziya müqaviləsi',
    'xidmət şərtləri', 'xidmət müqaviləsi', 'şərtlər və qaydalar', 'qaydalar və şərtlər', 'məxfilik siyasəti',
    'məxfilik bildirişi', 'məxfilik qaydaları', 'gizlilik siyasəti', 'ictimai oferta', 'istifadəçi razılığı',
    // Turkish
    'kullanım koşulları', 'kullanım şartları', 'kullanıcı sözleşmesi', 'hizmet şartları', 'hizmet koşulları',
    'hizmet sözleşmesi', 'üyelik sözleşmesi', 'lisans sözleşmesi', 'gizlilik politikası', 'gizlilik sözleşmesi',
    'gizlilik bildirimi', 'aydınlatma metni', 'satış sözleşmesi', 'şartlar ve koşullar',
    // Russian
    'пользовательск* соглашени*', 'лицензионн* соглашени*', 'лицензионн* договор*', 'услови* использования',
    'услови* обслуживания', 'услови* предоставления', 'правил* пользования', 'правил* использования',
    'политик* конфиденциальности', 'публичн* оферт*', 'договор* оферт*',
    // German, French, Spanish
    'nutzungsbedingungen', 'allgemeine geschäftsbedingungen', 'agb', 'lizenzvertrag', 'lizenzvereinbarung',
    'datenschutzerklärung', 'datenschutzbestimmungen',
    "conditions d'utilisation", 'conditions générales', 'contrat de licence', 'politique de confidentialité',
    'términos y condiciones', 'términos de uso', 'términos de servicio', 'términos del servicio',
    'condiciones de uso', 'condiciones generales', 'acuerdo de licencia', 'política de privacidad',
  ]);

  /** Names too short to trust in running text, only when they are the whole heading or link. */
  const SHORT_NAME = new RegExp(
    `^[^${L}]*(?:the |our |new )?(?:${[
      'terms', 'license', 'licence', 'agreement', 'privacy', 'legal', 'conditions', 'tos',
      'şərtlər', 'qaydalar', 'məxfilik', 'lisenziya', 'razılaşma', 'müqavilə', 'oferta',
      'şartlar', 'koşullar', 'gizlilik', 'sözleşme', 'условия', 'соглашение', 'оферта', 'правила',
      'datenschutz', 'bedingungen', 'conditions générales', 'términos', 'privacidad',
    ]
      .map(norm)
      .join('|')})[^${L}]*$`,
    'u',
  );

  /** "Marketplace Developer Agreement", "Event terms": short and ending in the word itself. */
  const ENDS_AS_NAME = /^.{0,60}(?<![\p{L}\p{N}])(?:agreement|terms|eula|razilaşmasi|müqaviləsi|sözleşmesi|şartlari|koşullari)[\s.:]*$/u;

  const isName = (text) => {
    const t = norm(text).trim();
    return t.length > 0 && t.length < 200 && (NAMES.test(t) || SHORT_NAME.test(t) || ENDS_AS_NAME.test(t));
  };

  const URL_NAME = /(?:^|[/_.\-])(?:terms|tos|eula|user-?agreement|licen[cs]e(?:-agreement)?|privacy(?:-policy|-notice)?|legal|conditions|agb|datenschutz)(?:[/_.\-]|$)/i;

  /** Words that contracts are made of. Each group counts once towards `distinct`. */
  const CONTRACT_WORDS = [
    ['you agree', 'you acknowledge', 'you accept', 'razılaşırsınız', 'razılıq verirsiniz', 'qəbul edirsiniz', 'kabul edersiniz', 'kabul eder*', 'соглаша*', 'принимает* услови*', 'sie stimmen', 'vous acceptez', 'usted acepta', 'aceptas'],
    ['shall', 'hereby', 'herein', 'hereunder', 'öhdə*', 'yükümlü*', 'обязу*', 'обязан*', 'verpflicht*', "s'engage*", 'se compromete*'],
    ['liability', 'liable', 'məsuliyyət*', 'sorumlu*', 'ответственност*', 'haftung', 'haftet', 'responsabilité', 'responsabilidad'],
    ['warranty', 'warranties', 'warrant', 'zəmanət*', 'garanti*', 'гаранти*', 'gewährleistung', 'garantía*'],
    ['indemnif*', 'indemnity', 'hold harmless', 'kompensasiya*', 'tazmin*', 'возмещ*', 'schadensersatz', 'freistell*', 'indemnis*', 'indemniz*'],
    ['terminat*', 'suspend*', 'xitam*', 'ləğv*', 'dayandır*', 'fesih*', 'feshe*', 'расторж*', 'расторгн*', 'прекра*', 'kündig*', 'résili*', 'rescind*', 'rescisión'],
    ['governing law', 'governed by', 'jurisdiction', 'laws of', 'qanunvericili*', 'məhkəmə*', 'mahkeme*', 'yargı*', 'законодательств*', 'юрисдикц*', 'gerichtsstand', 'anwendbares recht', 'droit applicable', 'tribunaux', 'jurisdicción', 'ley aplicable'],
    ['arbitrat*', 'class action', 'arbitraj*', 'tahkim', 'арбитраж*', 'schiedsverfahren', 'arbitrage', 'arbitraje'],
    ['intellectual property', 'copyright*', 'trademark*', 'əqli mülkiyyət*', 'müəllif hüq*', 'fikri mülkiyet*', 'telif*', 'интеллектуальн*', 'авторск*', 'urheberrecht*', 'propriété intellectuelle', 'propiedad intelectual'],
    ['third part*', 'üçüncü şəxs*', 'üçüncü tərəf*', 'üçüncü kişi*', 'üçüncü taraf*', 'третьи* лиц*', 'dritte*', 'tiers', 'terceros'],
    ['personal data', 'personal information', 'fərdi məlumat*', 'şəxsi məlumat*', 'kişisel veri*', 'персональн* данн*', 'personenbezogen*', 'données personnelles', 'données à caractère personnel', 'datos personales'],
    ['consent', 'razılı*', 'onay*', 'rıza*', 'согласи*', 'einwilligung*', 'consentement', 'consentimiento'],
    ['without notice', 'prior notice', 'written notice', 'xəbərdarlıq etmədən', 'əvvəlcədən xəbərdarlıq*', 'önceden bildir*', 'haber vermeksizin', 'без уведомлен*', 'предварительн* уведомлен*', 'ohne vorherige', 'sans préavis', 'sin previo aviso'],
    ['licensor', 'licensee', 'sublicens*', 'non exclusive', 'perpetual', 'irrevocable', 'royalty free', 'lisenziya*', 'müstəsna*', 'lisans*', 'münhasır*', 'лицензи*', 'исключительн*', 'lizenz*', 'nutzungsrecht*', 'licence', 'non exclusive', 'licencia'],
    ['as is', 'as available', 'merchantability', 'fitness for a particular', 'olduğu kimi', 'olduğu gibi', 'как есть', 'wie besehen', "en l'état", 'tal cual'],
    ['these terms', 'this agreement', 'this policy', 'this license', 'this licence', 'this notice', 'bu razılaşma*', 'bu müqavilə*', 'bu şərtlər*', 'bu sözleşme*', 'işbu', 'bu politika*', 'настоящ*', 'diese* bedingungen', 'dieser vertrag', 'présentes conditions', 'présent contrat', 'estos términos', 'presente contrato'],
    ['damages', 'losses', 'ziyan*', 'zərər*', 'zarar*', 'убытк*', 'ущерб*', 'schäden', 'dommages', 'daños'],
    ['obligation*', 'breach*', 'violat*', 'comply', 'compliance', 'pozunt*', 'pozul*', 'ihlal*', 'нарушен*', 'verstoß*', 'verstoss*', 'obligations', 'incumplimiento', 'obligaciones'],
    ['permission is granted', 'redistribut*', 'permitted by law', 'applicable law', 'extent permitted', 'yürürlükteki', 'qüvvədə olan', 'действующ*', 'geltende*', 'loi applicable', 'legislación aplicable'],
    ['refund*', 'subscription*', 'billing', 'auto renew*', 'fees', 'payment*', 'abunə*', 'ödəniş*', 'iade*', 'abonelik*', 'ödeme*', 'возврат*', 'подписк*', 'оплат*', 'zahlung*', 'paiement*', 'pago*'],
  ].map((group) => phrases(group, 'gu'));

  const WORD = /[\p{L}\p{N}]+/gu;
  const countWords = (text) => (text.match(WORD) ?? []).length;

  function score(text) {
    const t = norm(text);
    let distinct = 0;
    let hits = 0;
    const words = countWords(t);
    // One word repeated all over, like "payment" in a shop, does not make a contract.
    const most = Math.max(5, words / 100);
    for (const group of CONTRACT_WORDS) {
      const found = t.match(group)?.length ?? 0;
      if (found) distinct += 1;
      hits += Math.min(found, most);
    }
    return { distinct, hits, words, density: words ? (hits / words) * 1000 : 0 };
  }

  /** `named`: a title, heading or address calls this an agreement, so less proof is needed. */
  function looksLikeAgreement({ distinct, words, density }, named) {
    return named
      ? words >= 80 && ((distinct >= 5 && density >= 8) || (distinct >= 3 && density >= 15))
      : words >= 150 && distinct >= 9 && density >= 22;
  }

  const BLOCK = new Set(
    'ADDRESS ARTICLE ASIDE BLOCKQUOTE BR DD DETAILS DIALOG DIV DL DT FIELDSET FIGURE FOOTER FORM H1 H2 H3 H4 H5 H6 HEADER HR LI MAIN NAV OL P PRE SECTION SUMMARY TABLE TR UL'.split(' '),
  );
  const SKIP = new Set('SCRIPT STYLE NOSCRIPT TEMPLATE SVG IFRAME SELECT BUTTON INPUT CANVAS VIDEO AUDIO'.split(' '));

  /**
   * The text of an element with line breaks between blocks. Collapsed parts are
   * included on purpose: many agreements hide their sections behind "read more".
   */
  function readText(root) {
    const out = [];
    const walk = (node) => {
      if (node.nodeType === 3) {
        out.push(node.data.replace(/\s+/g, ' '));
      } else if (node.nodeType === 1) {
        const tag = node.tagName.toUpperCase();
        if (tag === 'TEXTAREA') {
          out.push('\n', node.value, '\n');
          return;
        }
        if (SKIP.has(tag) || (tag === 'NAV' && node !== root)) return;
        const block = BLOCK.has(tag);
        if (block) out.push('\n');
        for (const child of node.childNodes) walk(child);
        if (block) out.push('\n');
        else if (tag === 'TD' || tag === 'TH') out.push(' ');
      }
    };
    walk(root);
    return out
      .join('')
      .replace(/[^\S\n]+/g, ' ')
      .replace(/ ?\n ?/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  const HEADINGS = 'h1,h2,h3,h4,[role=heading],legend,summary,caption';

  function headingOf(el) {
    const label = el.getAttribute('aria-label');
    if (label && isName(label)) return label.trim();
    const labelled = (el.getAttribute('aria-labelledby') ?? '').split(/\s+/)[0];
    const byId = labelled && el.ownerDocument.getElementById(labelled)?.textContent;
    if (byId && isName(byId)) return byId.trim();
    for (const h of [...el.querySelectorAll(HEADINGS)].slice(0, 3)) {
      if (isName(h.textContent)) return h.textContent.trim();
    }
    // A box often stands right under its heading.
    let node = el;
    for (let up = 0; node && up < 3; up += 1, node = node.parentElement) {
      let prev = node.previousElementSibling;
      for (let back = 0; prev && back < 3; back += 1, prev = prev.previousElementSibling) {
        const text = prev.textContent ?? '';
        if (text.length < 200 && isName(text)) return text.trim();
      }
    }
    return '';
  }

  /** Goes down to the smallest element that still holds nearly all contract words. */
  function focus(root) {
    let el = root;
    let total = score(readText(root)).hits;
    if (!total) return root;
    while (true) {
      let next = null;
      for (const child of el.children) {
        if ((child.textContent?.length ?? 0) < 300 && child.tagName !== 'TEXTAREA') continue;
        const { hits } = score(readText(child));
        if (hits >= total * 0.85) {
          next = child;
          break;
        }
      }
      if (!next) return el;
      el = next;
    }
  }

  const clean = (s) => s.replace(/\s+/g, ' ').trim().slice(0, 160);

  /** The blocks between a heading and the next heading of the same rank. */
  function sectionUnder(heading) {
    const rank = Number(heading.tagName[1]);
    let start = heading;
    for (let up = 0; start && up < 3; up += 1, start = start.parentElement) {
      const blocks = [];
      for (let el = start.nextElementSibling; el; el = el.nextElementSibling) {
        const next = /^H[1-6]$/.test(el.tagName) ? el : el.querySelector('h1,h2,h3,h4,h5,h6');
        // The first block belongs to the heading, whatever headings it holds.
        if (next && Number(next.tagName[1]) <= rank && (next === el || blocks.length)) break;
        if (el.tagName !== 'FOOTER') blocks.push(el);
      }
      if (blocks.reduce((sum, el) => sum + el.textContent.length, 0) >= 500) return blocks;
    }
    return [];
  }

  const readAll = (els) => els.map(readText).join('\n\n');

  function findTexts(doc) {
    const found = [];
    const overlaps = (x, y) => x === y || x.contains(y) || y.contains(x);
    const add = (els, title) => {
      if (found.some((f) => f.els.some((x) => els.some((y) => overlaps(x, y))))) return;
      found.push({ kind: 'text', els, title: clean(title) });
    };
    if (!doc.body || doc.body.textContent.length < 500) {
      // Too short for an agreement, but a text box keeps its text out of textContent once edited.
      if (!doc.querySelector('textarea')) return [];
    }

    // Boxes that usually hold agreements come first, so that a dialog wins over the page behind it.
    const boxes = doc.querySelectorAll(
      'textarea,dialog,[role=dialog],[aria-modal=true],' +
        ['terms', 'tos-', 'eula', 'agreement', 'license', 'licence', 'legal', 'razilasma', 'sozlesme']
          .map((w) => `[id*="${w}" i],[class*="${w}" i]`)
          .join(','),
    );
    let looked = 0;
    for (const el of boxes) {
      if (el === doc.body || el === doc.documentElement) continue;
      const length = el.tagName === 'TEXTAREA' ? el.value.length : el.textContent.length;
      if (length < 500) continue;
      if ((looked += 1) > 40) break;
      if (found.some((f) => f.els[0].contains(el))) continue;
      const title = headingOf(el);
      if (looksLikeAgreement(score(readText(el)), Boolean(title))) add([focus(el)], title);
    }

    // The page itself.
    let path = '';
    try {
      path = new URL(doc.URL).pathname;
    } catch {
      // about:blank and the like
    }
    const h1 = doc.querySelector('h1')?.textContent ?? '';
    const title = [h1, doc.title].find(isName);
    const named = Boolean(title) || URL_NAME.test(path);
    const main = focus(doc.body);
    const mainScore = score(readText(main));
    const addPage = () => looksLikeAgreement(mainScore, named) && add([main], title || h1 || doc.title);
    if (named) addPage();

    // Sections under a heading that names an agreement, on a page about something else.
    for (const h of [...doc.querySelectorAll('h1,h2,h3,h4')].slice(0, 200)) {
      if (!isName(h.textContent)) continue;
      const section = sectionUnder(h);
      if (!section.length) continue;
      const sectionScore = score(readAll(section));
      // One clause of a longer agreement is not the agreement.
      if (looksLikeAgreement(mainScore, false) && sectionScore.hits < mainScore.hits * 0.6) continue;
      if (looksLikeAgreement(sectionScore, true)) add(section, h.textContent);
    }

    if (!named) addPage();
    return found.map(({ els, ...item }) => ({ ...item, getText: () => readAll(els) }));
  }

  const CONSENT = phrases([
    'i agree', 'i accept', 'i have read', "i've read", 'i consent', 'i confirm', 'you agree', 'you accept', 'you confirm', 'agree to', 'agreeing to', 'accept the', 'we agree',
    'by signing', 'by creating', 'by registering', 'by continuing', 'by clicking', 'by joining', 'by proceeding', 'by placing', 'by logging',
    'qəbul edirəm', 'qəbul edirsiniz', 'qəbul etmiş', 'razıyam', 'razılaşıram', 'razılaşırsınız', 'razılıq verir*', 'oxudum', 'oxumuşam', 'tanış oldum',
    'kabul ediyorum', 'kabul etmiş', 'kabul edersiniz', 'kabul ediyorsunuz', 'okudum', 'onaylıyorum',
    'принимаю', 'принимаете', 'соглашаюсь', 'соглашаетесь', 'я согласен', 'даю согласие', 'ознакомлен', 'ознакомился',
    'ich stimme', 'ich akzeptiere', 'akzeptiere', 'stimmst du', 'stimmen sie', 'habe gelesen', 'gelesen und',
    "j'accepte", 'vous acceptez', "j'ai lu", 'acepto', 'aceptas', 'acepta', 'he leído',
  ]);
  const COOKIE = /cookie|çerez|cerez|куки/;

  function findLinks(doc) {
    const links = new Map();
    const here = doc.URL.split('#')[0];
    for (const a of doc.querySelectorAll('a[href]')) {
      const text = clean(a.textContent || a.getAttribute('aria-label') || '');
      if (text.length > 120 || !isName(text)) continue;
      let url;
      try {
        url = new URL(a.getAttribute('href'), doc.baseURI);
      } catch {
        continue;
      }
      if (!/^https?:$/.test(url.protocol)) continue;
      url.hash = '';
      if (url.href === here || links.has(url.href)) continue;
      // Every site links its terms in the footer. Only a request for consent counts.
      let node = a.parentElement;
      for (let up = 0; node && up < 4 && node !== doc.body; up += 1, node = node.parentElement) {
        const around = node.textContent;
        if (around.length > 600) break;
        const t = norm(around);
        if (COOKIE.test(t)) break;
        if (CONSENT.test(t)) {
          links.set(url.href, { kind: 'link', url: url.href, title: text });
          break;
        }
      }
      if (links.size >= 8) break;
    }
    return [...links.values()];
  }

  globalThis.AiTermsDetect = {
    find: (doc) => [...findTexts(doc), ...findLinks(doc)],
    wholePage: (doc) => ({
      kind: 'text',
      title: clean(doc.title),
      getText: () => readText(doc.querySelector('main') ?? doc.body),
    }),
    readText,
    score,
    looksLikeAgreement,
    isName,
  };
})();
