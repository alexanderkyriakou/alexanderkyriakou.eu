---
title: "ChatGPT Query Fan-Out Extractor — Technical Reference"
description: "Technical Markdown alternate for the overview: what gets recorded behind a ChatGPT answer, the two-phase capture model, the report page and exports, local storage and permissions, why only ChatGPT, and the Chrome and Firefox builds."
author: "Alexander Kyriakou"
canonical_url: "https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool"
markdown_url: "https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool.md"
date_published: "2026-11-30"
date_modified: "2026-11-30"
language: "en"
---

# ChatGPT Query Fan-Out Extractor

A free browser extension by [Alexander Kyriakou](https://alexanderkyriakou.eu/) that records the web searches ChatGPT runs behind an answer, plus the prompts, links, sources, places and entities tied to them. Everything stays local in your browser.

- [Interactive page with visuals and demonstrations](https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool)
- [Markdown alternate](https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool.md)
- [Chrome build](https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool/chrome) and its [technical reference](https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool/chrome.md)
- [Firefox build](https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool/firefox) and its [technical reference](https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool/firefox.md)
- [Chrome privacy policy](https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool/chrome/policy) · [Firefox privacy policy](https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool/firefox/policy)
- [Contact the author](https://alexanderkyriakou.eu/contact)

This document describes version 1.0.0, as published on 30 November 2026. It is a technical alternate of the page, not an API specification or an analysis of any particular answer. The two build pages carry their own reference documents, which are more precise about permissions and browser behaviour.

## What happens behind an answer

You type one question. The model does not answer from memory alone: it fans out into several search queries, reads what comes back, and then writes the reply you see. None of those queries appear anywhere in the chat interface.

The extension reads the same response stream the page already loads and writes those searches down locally as they happen, in order. Once the answer finishes, it also pulls your prompt, the cited and merely mentioned links, the full fetched source list with publication dates, map places and named entities out of the conversation data the page can request for itself.

## What it records

| Record | Detail |
| --- | --- |
| Search fan-outs | Every query ChatGPT runs for each prompt, captured live in order before the stream ends. In the report each query notes where it came from: hidden model query, stream or API, or shown in the UI. |
| Prompts | Every prompt stays tied to its own fan-outs, links, sources and places, so longer chats never blur together. |
| Citations and mentions | Links the answer actually cites, grouped by domain with the first citation in bold, alongside links only mentioned in the prose. |
| Locations | Map places the answer points to, listed on their own. |
| Sources | The whole source list the answer was built from, every fetched page in order of appearance, split into the ones actually cited and the rest, each domain carrying its most recent publication date. |
| Entities | Products, brands and other named things the answer refers to, kept apart from map places. |

## How it's used

1. Add the extension to Chrome from the [Chrome Web Store](https://chromewebstore.google.com/detail/query-fan-out-sources-cit/ijhcpckpfoodidebpoblddejcgbgjebb), or to Firefox from [addons.mozilla.org](https://addons.mozilla.org/en-US/firefox/addon/query-fan-out-viewer-chatgpt/). Free, no account, nothing to configure.
2. Chat on `chatgpt.com`. The extension records live while the page streams the answer.
3. Click the toolbar icon to open the side panel (Chrome) or sidebar (Firefox). The current chat's fan-outs, links and locations are already there. Use the rescan button to deep-scan the whole conversation, or open the full report page.
4. Browse around without losing context: the panel stays open while you inspect cited links or search results in other tabs, and one click returns you to the chat.

For an unbiased look at what a default user gets, run the check from a separate account with memory off and everything at defaults, or from a temporary chat set to unpersonalised.

## The report page

One page for every recorded chat:

- **Stats strip.** Chats, prompts, fan-outs, fan-outs per prompt and the top cited domains, recalculated as you filter.
- **Cross-chat filter.** A single box across prompt text, fan-out queries, URLs, domains, page titles and entity names.
- **Per-prompt breakdown.** Query origin, cited links grouped by domain, text-only mentions, fetched sources with dates, places and entities.
- **Exports and deep links.** Export the filtered or the full dataset, delete a single chat or everything, and jump back to any chat.

## Exports

| Format | Contents |
| --- | --- |
| JSON | Structured records with fan-outs, links, sources, places and entities per prompt. |
| CSV | Tabular rows for spreadsheets and further analysis. |
| Markdown | Readable text for notes and for pasting elsewhere. |

Exports are assembled in the browser and saved through the ordinary download flow. They contain your prompts and may be private: treat an export with the same care as the chat itself.

## Also included

- Fan-outs for a single prompt, or for every prompt in the active chat.
- Copy every fan-out at once, or act on one row: Google, Bing, or run it in a new chat.
- Cited sources grouped by domain, first citation in bold.
- Mentioned links with their anchor text, and map locations on their own.
- Every fetched source in order of appearance, split into main sources and the rest, with the most recent publication date per domain.
- Entities listed apart from map locations, each one with its link.
- A text filter across all recorded chats, and per-chat deletion.
- Theme follows the system, or is set to light or dark.
- Toolbar icon showing the fan-out count of the current chat.
- Live updates: the panel re-renders as the chat streams and follows tab switches.

The overview page carries five short screen recordings: the main demo, fan-outs, citations and locations, sources, and the report page. Each build page carries a report-page recording in its own section.

## Privacy and permissions

Prompts, fan-outs, links, sources, places and entities are stored in the browser's local storage (`chrome.storage.local` in Chrome, `browser.storage.local` in Firefox). The extension makes no network requests of its own; it only reads what the ChatGPT page already loads. Nothing is sent anywhere, there is no account and no analytics, and no copy exists on the author's side.

Host access is restricted to `https://chatgpt.com/*` and `https://chat.openai.com/*`, so no other site is read. Recorded data can be inspected, exported or deleted at any time from the report page. Uninstalling removes the local storage, so export first; anyone with access to this operating system account and browser profile can read what was saved, just as they can read your browsing history.

Permissions and their exact purpose are documented per build: [Chrome](https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool/chrome), [Firefox](https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool/firefox). The binding statements are the [Chrome privacy policy](https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool/chrome/policy) and the [Firefox privacy policy](https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool/firefox/policy).

## Why it matters for being cited in AI answers

For SEO work, and by extension AEO or GEO, this replaces guessing with data about what the model actually searched. ChatGPT turns a conversational prompt into shorter search queries, so the fan-outs show the topics and phrasing a page has to rank for to be retrieved at all.

Because ChatGPT retrieves more pages than it cites, comparing main sources against the rest shows whether a page missed the retrieval pool entirely or was fetched and passed over. Separating citations from links mentioned in the prose shows whether a page was used to support a claim or linked inside the answer text; an unlinked brand name carries no click. Reading how the winning pages structure their answers, along with their entities and publication dates, then testing the same query again in a clean chat, is a repeatable loop rather than an educated guess.

## Why ChatGPT only

ChatGPT is by far the most used LLM chatbot, and its page exposes what the others do not: Gemini, Copilot and Claude did not yield their fan-out queries in a form that could be read reliably. Rather than advertise multi-platform support that does not exist, this does ChatGPT and does it properly.

If a feature is not in, it is not listed here. One caveat that follows from the approach: OpenAI updates ChatGPT often, and when the page changes shape capture can stop until the break is diagnosed and patched.

## Who it's for

[AEO/GEO and SEO specialists](https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool#who), content strategists, researchers and journalists, prompt engineers and developers, digital PR and link builders, and anyone curious about what an answer was actually built from.

## Requirements

| Requirement | Value |
| --- | --- |
| Browsers | Chrome 114 or newer (side panel API), or Firefox 140 or newer (sidebar) |
| Account | None |
| Configuration | None |
| Version | 1.0.0 |
| Where it works | `chatgpt.com` and `chat.openai.com`, in signed-in chats |

Guest `/uc/` sessions use a separate unauthenticated flow and are not recorded. Non-search chat features, product cards for instance, are not captured.

## Credit, licence and trademarks

Page text, diagrams and the recorded demonstrations are original work © 2026 Alexander Kyriakou, published under the terms on the [licensing page](https://alexanderkyriakou.eu/licensing); each build's software carries its own licence, documented there as well.

Social preview image (`og:image` and `twitter:image`, and the page's primary image in its structured data): a flock of pigeons and doves over the lake at Antonis Tritsis Park, Athens, November 2026, by [Antonia Garifalou](https://www.pet-astero.gr/pages/%CE%B3%CE%B1%CF%81%CF%85%CF%86%CE%AC%CE%BB%CE%BF%CF%85-%CE%B1%CE%BD%CF%84%CF%89%CE%BD%CE%AF%CE%B1-pet-care-nutrition-consultant), used with credit. It is not displayed on the page itself, which uses original artwork, icons and recordings of the extension throughout.

ChatGPT and OpenAI are trademarks of OpenAI; Chrome and Google are trademarks of Google LLC; Firefox and Mozilla are trademarks of the Mozilla Foundation. Other product names belong to their respective owners. This extension is independent and not affiliated with, endorsed by or sponsored by any of them.
