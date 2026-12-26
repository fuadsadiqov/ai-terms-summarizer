import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { PROVIDERS, complete, listModels, normalizeBaseUrl } from '../extension/background/providers.js';
import { SCHEMA } from '../extension/background/summary.js';
import { sse } from './helpers.js';

// No live calls: fetch is replaced with answers in the shape each provider documents.
const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});
function answer(...responses) {
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), headers: init.headers, body: init.body && JSON.parse(init.body), init });
    const next = responses.shift();
    if (next instanceof Error) throw next;
    return next;
  };
  return calls;
}
const prompt = { system: 'SYS', user: 'USER', schema: SCHEMA };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });

test('OpenAI: Responses API request and stream', async () => {
  const calls = answer(
    sse([
      'event: response.created\ndata: {"type":"response.created","response":{}}',
      { type: 'response.output_text.delta', delta: '{"a":' },
      { type: 'response.output_text.delta', delta: '"ə"}' },
      { type: 'response.completed', response: { status: 'completed' } },
    ]),
  );
  let writing = 0;
  const result = await complete({ provider: 'openai', key: ' k ' }, prompt, { onWriting: () => (writing += 1) });
  assert.deepEqual(result, { text: '{"a":"ə"}', model: PROVIDERS.openai.defaultModel });
  assert.equal(writing, 1);
  const [{ url, headers, body, init }] = calls;
  assert.equal(url, 'https://api.openai.com/v1/responses');
  assert.equal(headers.authorization, 'Bearer k');
  assert.equal(body.store, false);
  assert.equal(body.instructions, 'SYS');
  assert.equal(body.input, 'USER');
  assert.deepEqual(body.text.format.schema, SCHEMA);
  assert.equal(init.redirect, 'error');
  assert.equal(init.credentials, 'omit');
});

test('Claude: Messages API request and stream', async () => {
  const calls = answer(
    sse([
      'event: message_start\ndata: {"type":"message_start","message":{}}',
      { type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: 'hmm' } },
      { type: 'ping' },
      { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: '{}' } },
      { type: 'message_delta', delta: { stop_reason: 'end_turn' } },
      { type: 'message_stop' },
    ]),
  );
  const result = await complete({ provider: 'anthropic', key: 'k', model: 'claude-haiku-5-5' }, prompt);
  assert.deepEqual(result, { text: '{}', model: 'claude-haiku-5-5' });
  const [{ url, headers, body }] = calls;
  assert.equal(url, 'https://api.anthropic.com/v1/messages');
  assert.equal(headers['x-api-key'], 'k');
  assert.equal(headers['anthropic-version'], '2026-10-21');
  assert.equal(headers['anthropic-dangerous-direct-browser-access'], 'true');
  assert.deepEqual(body.output_config.format, { type: 'json_schema', schema: SCHEMA });
  for (const gone of ['temperature', 'top_p', 'top_k']) assert.ok(!(gone in body));
});

test('Gemini: streamGenerateContent request and stream', async () => {
  const calls = answer(
    sse(
      [
        { candidates: [{ content: { parts: [{ text: 'thinking', thought: true }] } }] },
        { candidates: [{ content: { parts: [{ text: '{' }] } }] },
        { candidates: [{ content: { parts: [{ text: '}' }] }, finishReason: 'STOP' }] },
      ],
      { newline: '\r\n' },
    ),
  );
  assert.equal((await complete({ provider: 'gemini', key: 'k' }, prompt)).text, '{}');
  const [{ url, headers, body }] = calls;
  assert.equal(
    url,
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:streamGenerateContent?alt=sse',
  );
  assert.equal(headers['x-goog-api-key'], 'k');
  assert.deepEqual(body.generationConfig.responseFormat.text, { mimeType: 'APPLICATION_JSON', schema: SCHEMA });
  assert.equal(body.system_instruction.parts[0].text, 'SYS');
});

test('OpenRouter: a refused schema is retried once without it', async () => {
  const calls = answer(
    json({ error: { code: 400, message: 'response_format is not supported' } }, 400),
    sse([
      ': OPENROUTER PROCESSING',
      { choices: [{ delta: { role: 'assistant', content: '' } }] },
      { choices: [{ delta: { content: '{}' }, finish_reason: 'stop' }] },
      { choices: [], usage: {} },
      'data: [DONE]',
    ]),
  );
  assert.equal((await complete({ provider: 'openrouter', key: 'k' }, prompt)).text, '{}');
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, 'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(calls[0].body.response_format.json_schema.strict, true);
  assert.ok(!('response_format' in calls[1].body));
});

test('a local server works without a key', async () => {
  const calls = answer(sse([{ choices: [{ delta: { content: '{}' }, finish_reason: 'stop' }] }]));
  await complete({ provider: 'custom', baseUrl: 'http://localhost:11434/v1/', model: 'llama' }, prompt);
  assert.equal(calls[0].url, 'http://localhost:11434/v1/chat/completions');
  assert.ok(!('authorization' in calls[0].headers));
});

test('keys are never sent over plain http to another computer', () => {
  for (const bad of ['http://api.example.com/v1', 'ftp://x', 'nonsense', '', 'https://u:p@x.example/v1']) {
    assert.throws(() => normalizeBaseUrl(bad), { code: 'bad_base_url' }, bad);
  }
  assert.equal(normalizeBaseUrl('https://api.example.com/v1/chat/completions/'), 'https://api.example.com/v1');
});

test('failures become codes that the pages can explain', async () => {
  const claude = { provider: 'anthropic', key: 'k' };
  const cases = [
    [claude, json({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }, 401), 'bad_key'],
    [{ provider: 'gemini', key: 'k' }, json({ error: { code: 400, message: 'API key not valid.' } }, 400), 'bad_key'],
    [{ provider: 'gemini', key: 'k' }, json([{ error: { code: 429, message: 'quota' } }], 429), 'rate_limited'],
    [claude, new Response('<html>', { status: 529 }), 'overloaded'],
    [claude, json({ error: { message: 'no such model' } }, 404), 'bad_model'],
    [claude, new TypeError('Failed to fetch'), 'network'],
    [claude, sse([{ type: 'content_block_delta', delta: { type: 'text_delta', text: '{' } }]), 'cut_off'],
    [claude, sse([{ type: 'message_delta', delta: { stop_reason: 'max_tokens' } }]), 'too_long'],
    [claude, sse([{ type: 'message_delta', delta: { stop_reason: 'refusal' } }]), 'refused'],
    [claude, sse([{ type: 'message_delta', delta: { stop_reason: 'schema_enforcement_failed' } }]), 'bad_answer'],
    [claude, sse([{ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } }]), 'overloaded'],
    [{ provider: 'openai', key: 'k' }, sse([{ type: 'response.incomplete', response: { incomplete_details: { reason: 'max_output_tokens' } } }]), 'too_long'],
    [{ provider: 'openai', key: 'k' }, sse([{ type: 'response.refusal.delta', delta: 'no' }, { type: 'response.completed' }]), 'refused'],
    [{ provider: 'openai', key: 'k' }, sse([{ type: 'response.failed', response: { error: { message: 'x' } } }]), 'provider_error'],
    [{ provider: 'gemini', key: 'k' }, sse([{ promptFeedback: { blockReason: 'SAFETY' } }]), 'refused'],
    [{ provider: 'openai', key: '' }, null, 'no_key'],
    [{ provider: '' }, null, 'no_provider'],
  ];
  for (const [config, response, code] of cases) {
    answer(response);
    await assert.rejects(complete(config, prompt), { code });
  }
});

test('model lists are read and filtered', async () => {
  answer(json({ data: [{ id: 'gpt-6.2-sol' }, { id: 'text-embedding-3' }, { id: 'gpt-live-1' }] }));
  assert.deepEqual(await listModels({ provider: 'openai', key: 'k' }), ['gpt-6.2-sol']);
  answer(
    json({
      models: [
        { name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/gemini-3.8-flash-tts', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/embedding', supportedGenerationMethods: ['embedContent'] },
      ],
    }),
  );
  assert.deepEqual(await listModels({ provider: 'gemini', key: 'k' }), ['gemini-3.8-flash']);
  // OpenRouter shows its list to anyone, so the key is checked on its own.
  const calls = answer(json({ error: { message: 'No auth' } }, 401));
  await assert.rejects(listModels({ provider: 'openrouter', key: 'wrong' }), { code: 'bad_key' });
  assert.equal(calls[0].url, 'https://openrouter.ai/api/v1/key');
});
