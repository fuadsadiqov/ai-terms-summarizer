// Reads an agreement that a page only links to ("I agree to the Terms").
// The text goes straight to the summary and is never handed back to the page.

import { AiError } from './providers.js';

const MAX_BYTES = 8_000_000;

/** Pages choose these links, so they must not reach this computer or its local network. */
export function isPublicUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
  if (url.username || url.password) return false;
  const host = url.hostname.replace(/\.$/, '');
  if (host.startsWith('[') || /^[\d.]+$/.test(host)) return false; // bare IP addresses
  if (!host.includes('.')) return false; // localhost and intranet names
  return !/\.(local|localhost|internal|intranet|lan|home|corp|arpa|test)$/.test(host);
}

const ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©', reg: '®', trade: '™',
  ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»',
  bull: '•', hellip: '…', sect: '§', middot: '·', euro: '€', pound: '£', deg: '°',
  auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß',
  eacute: 'é', egrave: 'è', ecirc: 'ê', agrave: 'à', acirc: 'â', ccedil: 'ç', Ccedil: 'Ç',
  ocirc: 'ô', icirc: 'î', ugrave: 'ù', iacute: 'í', oacute: 'ó', aacute: 'á', uacute: 'ú', ntilde: 'ñ',
};

function decodeEntities(text) {
  return text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi, (all, hex, dec, name) => {
    if (name) return ENTITIES[name] ?? all;
    const code = hex ? parseInt(hex, 16) : parseInt(dec, 10);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ' ';
  });
}

/** Service workers have no DOM, so this is a plain text reduction of the HTML. */
export function htmlToText(html) {
  const title = decodeEntities(/<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1] ?? '').trim();
  let body = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|template|svg|head|iframe)\b[\s\S]*?<\/\1\s*>/gi, ' ');
  const main = /<main\b[^>]*>([\s\S]*)<\/main\s*>/i.exec(body)?.[1];
  const toText = (part) =>
    decodeEntities(
      part
        .replace(/<(nav|footer)\b[\s\S]*?<\/\1\s*>/gi, ' ')
        .replace(/\s+/g, ' ')
        .replace(/<(br|\/?(?:p|div|li|ul|ol|h[1-6]|tr|table|section|article|header|blockquote|dd|dt|pre))\b[^>]*>/gi, '\n')
        .replace(/<[^>]+>/g, ' '),
    )
      .replace(/[^\S\n]+/g, ' ')
      .replace(/ ?\n ?/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  const all = toText(body);
  const inMain = main ? toText(main) : '';
  // Some sites keep the text outside <main>.
  return { title, text: inMain.length > all.length / 3 ? inMain : all };
}

const wordCount = (text) => text.split(/\s+/).filter((w) => /\p{L}/u.test(w)).length;

function charsetOf(contentType, bytes) {
  const head = new TextDecoder('latin1').decode(bytes.slice(0, 2048));
  const name =
    /charset=["']?([\w-]+)/i.exec(contentType)?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(head)?.[1];
  try {
    return new TextDecoder(name ?? 'utf-8');
  } catch {
    return new TextDecoder('utf-8');
  }
}

export async function fetchAgreement(url, signal) {
  if (!isPublicUrl(url)) throw new AiError('link_blocked');
  let response;
  let bytes;
  try {
    response = await fetch(url, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.any([signal, AbortSignal.timeout(25000)]),
      headers: { accept: 'text/html,text/plain;q=0.9' },
    });
    // A redirect may lead somewhere else than the link said.
    if (!isPublicUrl(response.url || url)) throw new AiError('link_blocked');
    if (!response.ok) throw new AiError('link_failed', `HTTP ${response.status}`);
    if (Number(response.headers.get('content-length')) > MAX_BYTES) throw new AiError('link_unreadable');
    bytes = new Uint8Array(await response.arrayBuffer());
  } catch (error) {
    if (error instanceof AiError || signal.aborted) throw error;
    throw new AiError('link_failed', error.message);
  }
  const type = response.headers.get('content-type') ?? '';
  if (/pdf/i.test(type) || (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44)) {
    throw new AiError('link_pdf');
  }
  if (bytes.length > MAX_BYTES || (type && !/html|text|xml/i.test(type))) throw new AiError('link_unreadable');
  const raw = charsetOf(type, bytes).decode(bytes);
  const page = /html|xml/i.test(type) || /<html|<body|<p\b/i.test(raw) ? htmlToText(raw) : { title: '', text: raw.trim() };
  // Pages that build their text with JavaScript arrive almost empty.
  if (wordCount(page.text) < 80) throw new AiError('link_unreadable');
  return page;
}
