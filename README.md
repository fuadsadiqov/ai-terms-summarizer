# AI Terms Summarizer

**A Chrome extension that uses AI to summarize terms of service, user agreements, licenses and privacy policies, and points out what you should know before you click "I agree".**

[Azərbaycanca](README.az.md)

Almost nobody reads the user agreement. This extension finds it on the page, has an AI model of your choice read all of it, and shows you the short version: what you agree to, what could cost you money, data or rights, and the exact passage each point comes from.

<p align="center"><img src="docs/preview.png" width="380" alt="The summary panel: a short summary, two points under Pay attention with the passages they come from, and one under Good to know"></p>
<p align="center"><sub>The summary panel with a made-up agreement.</sub></p>

## What it does

- **Finds agreements by itself.** Whole pages, sections, pop-ups and text boxes, and the terms that a sign-up form links to next to "I agree".
- **Explains them briefly.** A few plain sentences, then **Pay attention** (automatic renewal, arbitration, data sharing, rights over your content) and **Good to know**.
- **Shows its evidence.** Every point carries a quote. The extension checks that the quote really stands in the text and tells you when it does not.
- **Works with the AI you already use.** OpenAI, Claude, Google Gemini, OpenRouter, or any OpenAI-compatible service, including a model on your own computer.
- **Answers in your language.** Azerbaijani, English, Turkish, Russian, German, French or Spanish, whatever language the agreement is in.
- **Has no server and no tracking.** Text goes from your browser straight to the provider you chose.

## Install

The extension is not in the Chrome Web Store, so you load it from this repository. You need Chrome 116 or newer. Edge, Brave and other Chromium browsers should work the same way.

1. On this page press **Code**, then **Download ZIP**, and unpack the file. Or run `git clone` on the repository.
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode** in the top right corner.
4. Press **Load unpacked** and choose the **`extension`** folder inside the unpacked folder.
5. The settings page opens. Set up your AI provider there, as described below.

Keep the folder where it is, because Chrome runs the extension from it. Reload tabs that were already open.

## Add your API key

Choose a provider in the settings, paste your key and press **Save and check**. The check costs nothing.

| Provider | Where to get a key | Model used if you leave the field empty |
| --- | --- | --- |
| OpenAI | [platform.openai.com/api-keys](https://platform.openai.com/api-keys) | `gpt-6.2-sol` |
| Claude (Anthropic) | [platform.claude.com/keys/api-keys](https://platform.claude.com/keys/api-keys) | `claude-opus-5-6` |
| Google Gemini | [aistudio.google.com/apikey](https://aistudio.google.com/apikey) | `gemini-3.8-flash` |
| OpenRouter | [openrouter.ai/settings/keys](https://openrouter.ai/settings/keys) | `openrouter/auto` |
| Other | Your provider, or none for a local server | You type it |

**Other** takes any service that accepts OpenAI's Chat Completions format, such as DeepSeek, Mistral, Groq, LM Studio or Ollama. Enter its base URL, for example `http://localhost:11434/v1` for Ollama. Ollama also has to allow requests from extensions: start it with `OLLAMA_ORIGINS=chrome-extension://*`.

An API key is separate from a ChatGPT, Claude or Gemini subscription, and the provider bills you for its use. By the list prices of December 2026, a typical agreement of 8,000 words comes to roughly 5 to 10 US cents with the default OpenAI, Claude and Gemini models, and to much less with a smaller one. This is an estimate, so check the usage page of your provider.

## Use it

- **When an agreement is found**, a small button appears in the corner of the page. Press **Summarize**. If there are several, for example terms and a privacy policy, choose one.
- **When no button appears**, click the extension's icon in the toolbar. There you can summarize the page anyway.
- **In the settings** you can change the language, hide the button, or have agreement pages summarized automatically. Automatic mode is off at first, because every summary is billed to your key.

The same agreement is not sent twice while the browser stays open.

## Privacy

- The search for agreements runs on your computer. Nothing is sent while you browse.
- When you ask for a summary, the text of that agreement and its title are sent to the AI provider you chose. The page address, cookies and your other data are not. The provider handles the text under its own terms. For example, Google says that content sent with a free Gemini key may be used to improve its products.
- If the agreement is behind a link, the extension opens that link in the background without your cookies.
- Your API key is stored unencrypted in your browser profile, out of reach of web pages, and is sent only to your provider.
- Chrome warns that the extension can "read and change all your data on all websites". It needs this to look for agreements on any page and to open linked ones.

## Limits

- AI can misread a text or miss something. The summary helps you decide what to read closely, and it is not legal advice.
- PDF agreements and agreements inside embedded frames are not read yet.
- Some sites build their linked agreement with JavaScript. The extension then asks you to open it in a tab and press the button there.
- Texts over 600,000 characters are cut, and the panel says how much was read.
- Automatic detection knows English, Azerbaijani, Turkish, Russian, German, French and Spanish. For other languages, use the toolbar icon.

## Development

The extension is plain JavaScript with no build step and no runtime dependencies. After a change, press the reload arrow on `chrome://extensions`.

```sh
npm install   # only for the tests and type checks
npm test
npm run check
```

| Folder | What is in it |
| --- | --- |
| `extension/background/` | AI providers, the prompt, reading linked pages |
| `extension/content/` | Finding agreements, the button and the panel |
| `extension/options/`, `extension/popup/` | Settings page and toolbar popup |
| `extension/shared/i18n.js` | All interface texts in English and Azerbaijani |
| `tests/` | Tests that run without a browser or an API key |

To add a provider, add an entry to `PROVIDERS` in [`extension/background/providers.js`](extension/background/providers.js). To add an interface language, add a table to `extension/shared/i18n.js`.
