<p align="center"><a href="README.md">Bahasa Indonesia</a> | <a href="README.en.md">English</a></p>

# BubbleTL — AI Manga & Comic Translator

BubbleTL is an AI translator for comics, manga, manhwa, and webtoons that runs **entirely in your web browser**. There is no sign-up, no login, and no server: every user brings **their own AI API keys**, so the quota being spent is always your own.

**Use it right away:** https://bubble.riellabs.web.id

## How it works

1. Open the site, click **API Keys**, and add your API keys: just write **any name you like** and **the key** (up to 5 keys in total, from any AI provider).
2. Upload comic pages (JPG/PNG/WebP images, many at once) or a single PDF file (up to 60 pages).
3. Choose the source language and the result language — **Indonesian or English** — then click **Translate**.
4. BubbleTL detects the speech bubbles, translates them, and letters the results right onto the image. Dialogue boxes can be dragged, resized, and styled one by one.
5. Download the result as a PNG image per page or as one complete PDF file.

## Getting free API keys

- **Gemini (primary):** create a free key at [Google AI Studio](https://aistudio.google.com/apikey) — no credit card needed. The free quota is roughly 20 requests per day for each model; one comic page is one request.
- **Groq (backup):** create a free key at [Groq Console](https://console.groq.com/keys).

The provider is recognized automatically from the key's shape (Gemini keys start with `AIza`, Groq keys with `gsk_`) or from the name you give it — for example, write "OpenRouter" in the key's name for an OpenRouter key (model `openai/gpt-4o-mini`), or "OpenAI" for an OpenAI key (model `gpt-4o-mini`). When one key hits its daily limit, BubbleTL automatically tries the next key in list order. Keys are stored **only in your device's browser** and are sent only to the AI provider they belong to.

## Features

- Automatic detection of speech bubbles, thought bubbles, and narration boxes
- Indonesian or English results with a natural dialogue style
- Interface in English (default) or Indonesian
- Touch canvas editor: drag and resize boxes, pinch to zoom, a manual text eraser with automatic color sampling
- Typesetting controls, global or per dialogue (font, scale, erase padding, edge softness, outline)
- PDF import and PNG/PDF export; a daily AI usage note is kept locally on your device

## Run it yourself

- **Offline copy:** download `index.html` and `app.js` from this repository and open `index.html` in any modern browser. Both files must stay in the same folder.
- **Host it yourself:** upload both files to any static hosting (GitHub Pages, Cloudflare Pages, Netlify, and so on).

One note: the page loads its helper libraries (a PDF reader and a PDF maker) from a CDN, so it needs an internet connection when it opens. Your comic files are still processed locally on your device; the only thing sent to the AI provider is the page currently being translated, using your own key.

---

BubbleTL is made by **Riel Labs** and is the public edition of RielTL.
