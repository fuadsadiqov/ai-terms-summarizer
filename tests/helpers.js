import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const root = new URL('../extension/', import.meta.url);
export const read = (path) => readFileSync(new URL(path, root), 'utf8');
export const fixture = (name) => readFileSync(new URL(`fixtures/${name}`, import.meta.url), 'utf8');

export function page(html, url = 'https://example.com/') {
  return new JSDOM(html, { url, runScripts: 'outside-only', pretendToBeVisual: true });
}

export function detector(html, url) {
  const { window } = page(html, url);
  window.eval(read('content/detect.js'));
  return { window, found: window.AiTermsDetect.find(window.document), detect: window.AiTermsDetect };
}

/** A fetch body made of the given server-sent events, cut into awkward pieces. */
export function sse(events, { newline = '\n', size = 7 } = {}) {
  const text = events
    .map((e) => (typeof e === 'string' ? e : `data: ${JSON.stringify(e)}`) + newline + newline)
    .join('');
  const bytes = new TextEncoder().encode(text);
  return new Response(
    new ReadableStream({
      start(controller) {
        for (let i = 0; i < bytes.length; i += size) controller.enqueue(bytes.slice(i, i + size));
        controller.close();
      },
    }),
    { status: 200, headers: { 'content-type': 'text/event-stream' } },
  );
}
