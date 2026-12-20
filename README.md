<p align="center"><a href="README.md">English</a> | <a href="README.id.md">Bahasa Indonesia</a></p>

<p align="center"><a href="README.md">Bahasa Indonesia</a> | <a href="README.en.md">English</a></p>

<p align="center">
  <img src="logo.png" alt="Logo BubbleTL" width="140">
</p>

# BubbleTL — AI Manga & Comic Translator

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License MIT"></a>
</p>

<p align="center">
  <a href="https://bubble.riellabs.web.id"><img src="https://img.shields.io/badge/Open_App-Live-1DB954?style=for-the-badge" alt="Open the app" height="40"></a>
</p>

BubbleTL is an AI translator for comics, manga, manhwa, and webtoons that runs **entirely in your web browser**. There is no sign-up, no login, and no server: each user provides **their own AI API keys**, so the quota consumed is always their own.

**Live address:** https://bubble.riellabs.web.id

## How It Works

1. Open the site, click **API Keys**, and add your API keys: enter **a name of your choice** and **the key** (up to 5 keys in total, from any AI provider).
2. Upload comic pages (JPG/PNG/WebP images, many at once) or a single PDF file (up to 60 pages).
3. Choose the source language and the result language — **Indonesian or English** — then click **Translate**.
4. BubbleTL detects the speech bubbles, translates them, and places the translated text directly onto the image. Dialogue boxes can be dragged, resized, and styled one by one.
5. Download the result as a PNG image per page or as one complete PDF file.

## Obtaining Free API Keys

- **Gemini (primary):** create a free key at [Google AI Studio](https://aistudio.google.com/apikey) — no credit card is required. The free quota is approximately 20 requests per day for each model; one comic page is one request.
- **Groq (backup):** create a free key at [Groq Console](https://console.groq.com/keys).

The provider is recognized automatically from the key's shape (Gemini keys start with `AIza`, Groq keys with `gsk_`) or from the name you give it — for example, write "OpenRouter" in the key's name for an OpenRouter key (model `openai/gpt-4o-mini`), or "OpenAI" for an OpenAI key (model `gpt-4o-mini`). When one key reaches its daily limit, BubbleTL automatically tries the next key in list order. Keys are stored **only in your device's browser** and are sent only to the AI provider they belong to.

## Features

- Automatic detection of speech bubbles, thought bubbles, and narration boxes
- Indonesian or English results with a natural dialogue style
- Interface in English (default) or Indonesian
- Touch canvas editor: drag and resize boxes, pinch to zoom, a manual text eraser with automatic color sampling
- Typesetting controls, global or per dialogue (font, scale, erase padding, edge softness, outline)
- PDF import and PNG/PDF export; a daily AI usage note is kept locally on your device

## Running It Independently

- **Local copy:** download `index.html` and `app.js` from this repository and open `index.html` in any modern browser. Both files must stay in the same folder.
- **Self-hosting:** upload both files to any static hosting (GitHub Pages, Cloudflare Pages, Netlify, and so on).

Please note that the page loads its helper libraries (a PDF reader and a PDF maker) from a CDN, so an internet connection is required when the page is opened. Your comic files are still processed locally on your device; the only thing sent to the AI provider is the page currently being translated, using your own key.

---

BubbleTL is made by **Riel Labs** and is the public edition of RielTL.

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.

## Support

<p align="center"><a href="https://trakteer.id/riel283"><img src="https://img.shields.io/badge/Support_on-Trakteer-BF1E2E?style=for-the-badge" alt="Support on Trakteer" height="40"></a></p>
