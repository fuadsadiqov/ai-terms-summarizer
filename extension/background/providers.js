// Everything that knows about a specific AI provider lives in this file.
// To add a provider, add an entry to PROVIDERS and, if its API has its own
// shape, a new entry to PROTOCOLS.

export const PROVIDERS = {
  openai: {
    label: 'OpenAI',
    protocol: 'openai-responses',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-6.2-sol',
    keyUrl: 'https://platform.openai.com/api-keys',
    keyHint: 'sk-…',
  },
  anthropic: {
    label: 'Claude (Anthropic)',
    protocol: 'anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    defaultModel: 'claude-opus-5-6',
    keyUrl: 'https://platform.claude.com/keys/api-keys',
    keyHint: 'sk-ant-…',
  },
  gemini: {
    label: 'Google Gemini',
    protocol: 'gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    defaultModel: 'gemini-3.8-flash',
    keyUrl: 'https://aistudio.google.com/apikey',
    keyHint: '',
  },
  openrouter: {
    label: 'OpenRouter',
    protocol: 'openai-chat',
    baseUrl: 'https://openrouter.ai/api/v1',
    // The model list is public there, so the key needs its own check.
    keyCheckPath: '/key',
    defaultModel: 'openrouter/auto',
    keyUrl: 'https://openrouter.ai/settings/keys',
    keyHint: 'sk-or-…',
  },
  custom: {
    label: 'OpenAI-compatible',
    protocol: 'openai-chat',
    baseUrl: '', // typed by the user
    defaultModel: '',
    keyUrl: '',
    keyHint: '',
    keyOptional: true, // local servers such as Ollama need none
  },
};

/** An error with a code the pages can translate. `detail` is the provider's own message. */
export class AiError extends Error {
  constructor(code, detail = '') {
    super(detail || code);
    this.name = 'AiError';
    this.code = code;
    this.detail = detail;
  }
}

/** Accepts https anywhere, and plain http only on this computer. */
export function normalizeBaseUrl(value) {
  let url;
  try {
    url = new URL(String(value).trim());
  } catch {
    throw new AiError('bad_base_url');
  }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) {
    throw new AiError('bad_base_url');
  }
  if (url.username || url.password) throw new AiError('bad_base_url');
  return (url.origin + url.pathname).replace(/\/+$/, '').replace(/\/chat\/completions$/, '');
}

const PROTOCOLS = {
  // https://developers.openai.com/api/docs/guides/structured-outputs
  'openai-responses': {
    headers: (key) => ({ authorization: `Bearer ${key}` }),
    request: ({ baseUrl, model, system, user, schema }) => ({
      url: `${baseUrl}/responses`,
      body: {
        model,
        instructions: system,
        input: user,
        stream: true,
        store: false, // the API keeps responses by default
        text: {
          format: { type: 'json_schema', name: 'agreement_summary', strict: true, schema },
        },
      },
    }),
    read(event, out) {
      switch (event.type) {
        case 'response.output_text.delta':
          out.text += event.delta ?? '';
          break;
        case 'response.refusal.delta':
          out.stop = 'refused';
          break;
        case 'response.completed':
          out.stop ??= 'done';
          break;
        case 'response.incomplete':
          out.stop =
            event.response?.incomplete_details?.reason === 'content_filter' ? 'refused' : 'too_long';
          break;
        case 'response.failed':
          throw new AiError('provider_error', event.response?.error?.message);
        case 'error':
          throw new AiError('provider_error', event.message ?? event.error?.message);
      }
    },
    modelIds: (json) =>
      (json.data ?? [])
        .map((m) => m.id)
        .filter((id) => /^(gpt|o\d|chatgpt)/.test(id))
        .filter((id) => !/(audio|realtime|image|transcribe|tts|search|live|instruct)/.test(id)),
  },

  // https://platform.claude.com/docs/en/api/messages
  anthropic: {
    headers: (key) => ({
      'x-api-key': key,
      'anthropic-version': '2026-10-21',
      // Requests from a browser are refused without this. The key is the user's own.
      'anthropic-dangerous-direct-browser-access': 'true',
    }),
    modelsPath: '/models?limit=100',
    request: ({ baseUrl, model, system, user, schema }) => ({
      url: `${baseUrl}/messages`,
      body: {
        model,
        max_tokens: 32000,
        system,
        messages: [{ role: 'user', content: user }],
        stream: true,
        output_config: { format: { type: 'json_schema', schema } },
      },
    }),
    read(event, out) {
      switch (event.type) {
        case 'content_block_delta':
          if (event.delta?.type === 'text_delta') out.text += event.delta.text;
          break;
        case 'message_delta': {
          const reason = event.delta?.stop_reason;
          if (reason === 'end_turn') out.stop = 'done';
          else if (reason === 'refusal') out.stop = 'refused';
          else if (reason === 'max_tokens' || reason === 'model_context_window_exceeded') {
            out.stop = 'too_long';
          } else if (reason) out.stop = 'bad_answer';
          break;
        }
        case 'error':
          throw new AiError(
            event.error?.type === 'overloaded_error' ? 'overloaded' : 'provider_error',
            event.error?.message,
          );
      }
    },
    modelIds: (json) => (json.data ?? []).map((m) => m.id),
  },

  // https://ai.google.dev/gemini-api/docs/generate-content/structured-output
  gemini: {
    headers: (key) => ({ 'x-goog-api-key': key }),
    modelsPath: '/models?pageSize=200',
    request: ({ baseUrl, model, system, user, schema }) => ({
      url: `${baseUrl}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
      body: {
        system_instruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: {
          responseFormat: { text: { mimeType: 'APPLICATION_JSON', schema } },
          // Gemini 3 thinks at "high" by default, and Chrome stops a background
          // request whose answer takes more than 30 seconds to begin.
          ...(/^gemini-3/.test(model) ? { thinkingConfig: { thinkingLevel: 'low' } } : {}),
        },
      },
    }),
    read(event, out) {
      if (event.error) throw new AiError('provider_error', event.error.message);
      if (event.promptFeedback?.blockReason) out.stop = 'refused';
      const candidate = event.candidates?.[0];
      for (const part of candidate?.content?.parts ?? []) {
        if (part.text && !part.thought) out.text += part.text;
      }
      const reason = candidate?.finishReason;
      if (reason === 'STOP') out.stop = 'done';
      else if (reason === 'MAX_TOKENS') out.stop = 'too_long';
      else if (reason) out.stop = 'refused';
    },
    modelIds: (json) =>
      (json.models ?? [])
        .filter((m) => (m.supportedGenerationMethods ?? []).includes('generateContent'))
        .map((m) => m.name.replace(/^models\//, ''))
        .filter((id) => /^gemini/.test(id) && !/(tts|image|live|audio|embedding)/.test(id)),
  },

  // The Chat Completions shape that OpenRouter, Ollama, LM Studio and many others accept.
  'openai-chat': {
    headers: (key) => (key ? { authorization: `Bearer ${key}` } : {}),
    request: ({ baseUrl, model, system, user, schema, plain }) => ({
      url: `${baseUrl}/chat/completions`,
      body: {
        model,
        stream: true,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        ...(plain
          ? {}
          : {
              response_format: {
                type: 'json_schema',
                json_schema: { name: 'agreement_summary', strict: true, schema },
              },
            }),
      },
    }),
    // Not every server or model knows json_schema. The prompt asks for JSON too,
    // so a rejected request is sent once more without it.
    canRetryPlain: true,
    read(event, out) {
      if (event.error) throw new AiError('provider_error', event.error.message);
      const choice = event.choices?.[0];
      if (choice?.delta?.content) out.text += choice.delta.content;
      if (choice?.delta?.refusal) out.stop = 'refused';
      const reason = choice?.finish_reason;
      if (reason === 'length') out.stop = 'too_long';
      else if (reason === 'content_filter') out.stop = 'refused';
      else if (reason === 'error') throw new AiError('provider_error');
      else if (reason) out.stop ??= 'done';
    },
    modelIds: (json) => (json.data ?? []).map((m) => m.id),
  },
};

function resolve(config) {
  const provider = PROVIDERS[config.provider];
  if (!provider) throw new AiError('no_provider');
  const key = (config.key ?? '').trim();
  if (!key && !provider.keyOptional) throw new AiError('no_key');
  return {
    provider,
    protocol: PROTOCOLS[provider.protocol],
    key,
    model: (config.model ?? '').trim() || provider.defaultModel,
    baseUrl: provider.baseUrl || normalizeBaseUrl(config.baseUrl ?? ''),
  };
}

async function send(url, init) {
  try {
    return await fetch(url, { credentials: 'omit', cache: 'no-store', redirect: 'error', ...init });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new AiError('network', error.message);
  }
}

async function httpError(response) {
  let detail = '';
  try {
    const text = await response.text();
    try {
      let json = JSON.parse(text);
      if (Array.isArray(json)) json = json[0];
      detail = json?.error?.message ?? json?.message ?? json?.error ?? '';
    } catch {
      detail = text;
    }
  } catch {
    // No body: the status alone has to do.
  }
  if (typeof detail !== 'string') detail = JSON.stringify(detail);
  detail = `HTTP ${response.status}${detail ? `: ${detail.slice(0, 300)}` : ''}`;
  const { status } = response;
  // Gemini reports a wrong key as a 400.
  if (status === 401 || (status === 400 && /api key/i.test(detail))) return new AiError('bad_key', detail);
  if (status === 402) return new AiError('no_credit', detail);
  if (status === 403) return new AiError('forbidden', detail);
  if (status === 404) return new AiError('bad_model', detail);
  if (status === 413) return new AiError('too_long', detail);
  if (status === 429) return new AiError('rate_limited', detail);
  if (status === 529 || status === 503) return new AiError('overloaded', detail);
  return new AiError('provider_error', detail);
}

/** Yields the JSON of each server-sent event. */
export async function* readEvents(stream) {
  const reader = stream.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += value ?? '';
      if (done) buffer += '\n\n';
      const blocks = buffer.split(/\r\n\r\n|\n\n|\r\r/);
      buffer = blocks.pop();
      for (const block of blocks) {
        const data = block
          .split(/\r\n|\n|\r/)
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).replace(/^ /, ''))
          .join('\n');
        if (!data || data === '[DONE]') continue;
        try {
          yield JSON.parse(data);
        } catch {
          throw new AiError('bad_answer');
        }
      }
      if (done) return;
    }
  } finally {
    reader.cancel().catch(() => {});
  }
}

/**
 * Sends one prompt and returns the answer's text.
 * @param {{provider: string, key?: string, model?: string, baseUrl?: string}} config
 * @param {{system: string, user: string, schema: object}} prompt
 * @param {{signal?: AbortSignal, onWriting?: () => void}} [options]
 */
export async function complete(config, prompt, { signal, onWriting } = {}) {
  const { protocol, key, model, baseUrl } = resolve(config);
  if (!model) throw new AiError('no_model');

  const attempt = async (plain) => {
    const { url, body } = protocol.request({ baseUrl, model, ...prompt, plain });
    return send(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...protocol.headers(key) },
      body: JSON.stringify(body),
      signal,
    });
  };

  let response = await attempt(false);
  if (protocol.canRetryPlain && (response.status === 400 || response.status === 422)) {
    response = await attempt(true);
  }
  if (!response.ok) throw await httpError(response);

  const out = { text: '', stop: null };
  let announced = false;
  try {
    for await (const event of readEvents(response.body)) {
      protocol.read(event, out);
      if (out.text && !announced) {
        announced = true;
        onWriting?.();
      }
    }
  } catch (error) {
    if (error instanceof AiError || error.name === 'AbortError') throw error;
    throw new AiError('network', error.message);
  }
  if (out.stop === null) throw new AiError('cut_off');
  if (out.stop !== 'done') throw new AiError(out.stop);
  return { text: out.text, model };
}

/** Checks the key and returns the model names it can use. Costs nothing. */
export async function listModels(config) {
  const { provider, protocol, key, baseUrl } = resolve(config);
  const get = (path) =>
    send(baseUrl + path, { headers: protocol.headers(key), signal: AbortSignal.timeout(20000) }).catch(
      (error) => {
        throw error instanceof AiError ? error : new AiError('network', error.message);
      },
    );
  if (provider.keyCheckPath) {
    const check = await get(provider.keyCheckPath);
    if (!check.ok) throw await httpError(check);
  }
  const response = await get(protocol.modelsPath ?? '/models');
  if (!response.ok) throw await httpError(response);
  let json;
  try {
    json = await response.json();
  } catch {
    throw new AiError('provider_error');
  }
  return protocol.modelIds(json).sort();
}
