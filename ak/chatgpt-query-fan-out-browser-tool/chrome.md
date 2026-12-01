---
title: "ChatGPT Query Fan-Out Extractor for Chrome — Technical Reference"
description: "Technical Markdown alternate for the Chrome build: what the side panel records, how live capture and rescan differ, the report page, exports, chrome.storage.local keys, every requested permission, compatibility notes and version history."
author: "Alexander Kyriakou"
canonical_url: "https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool/chrome"
markdown_url: "https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool/chrome.md"
date_published: "2026-11-30"
date_modified: "2026-11-30"
language: "en"
---

# ChatGPT Query Fan-Out Extractor for Chrome

A free Chrome extension by [Alexander Kyriakou](https://alexanderkyriakou.eu/) that records the search queries ChatGPT runs behind an answer, together with the prompts, cited and mentioned links, fetched sources, map places and named entities tied to them. Everything is written to this browser profile's own storage; the extension makes no outbound requests of its own.

- [Interactive page with visuals and demo recording](https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool/chrome)
- [Markdown alternate](https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool/chrome.md)
- [Firefox build](https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool/firefox) and its [technote in Markdown](https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool/firefox.md)
- [Where both builds come from](https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool)
- [Privacy policy for the Chrome build](https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool/chrome/policy)
- [Contact the author](https://alexanderkyriakou.eu/contact)

This document describes the Chrome build, version 1.0.0, as published on 30 November 2026. It is a technical alternate of the page, not an API specification, a scraped dataset or a statement of what any particular ChatGPT answer did. For data handling, the [privacy policy](https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool/chrome/policy) is authoritative.

## What it records

| Record | Detail |
| --- | --- |
| Search fan-outs | Every query ChatGPT runs for a prompt, in the order it runs them. |
| Prompts | Each prompt stays tied to its own fan-outs, links, sources and places. |
| Citations | Links the answer cites, grouped by domain, first citation in bold. |
| Mentions | Links that appear in the prose without being cited as sources, listed separately with their anchor text. |
| Sources | Every fetched page in order of appearance, split into main sources and the rest, each domain stamped with its most recent publication date. |
| Locations | Map places the answer points to, kept apart from other entities. |
| Entities | Products, brands and other named things, each with its link. |

Query origin is preserved per fan-out: hidden model query, the response stream or API, or a query shown in the interface. The distinction matters when you want to know what the model actually searched rather than what the UI chose to display.

## How capture works

Capture has two phases, and they are not interchangeable.

1. **Live.** The extension reads the same response stream the ChatGPT page already loads, and writes each fan-out down as it happens, in order, while the answer is still streaming.
2. **Rescan.** Once the answer has finished, a single press of **⟳** in the panel header reads the stored conversation payload and adds what the stream did not carry: the full source list, publication dates, map places and entities.

A live capture therefore shows fan-outs before the answer finishes, while sources and dates can legitimately be missing until the rescan runs. Neither phase uploads anything.

## Requirements and installation

| Requirement | Value |
| --- | --- |
| Browser | Chrome 114 or newer (the `sidePanel` API) |
| Account | None |
| Configuration | None |
| Version | 1.0.0 |

1. Add the extension from the [Chrome Web Store](https://chromewebstore.google.com/detail/query-fan-out-sources-cit/ijhcpckpfoodidebpoblddejcgbgjebb) and pin the toolbar icon. The same link sits in the [install section of the page](https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool/chrome#get).
2. Open `chatgpt.com` and sign in. Saved chats are covered; guest `/uc/` sessions use a separate unauthenticated flow and are skipped.
3. Click the icon. The side panel opens docked to the current tab, scans existing history immediately, and captures live from there on.

Other Chromium browsers (Edge, Brave, Arc, Vivaldi) may run the extension because it uses standard MV3 and `sidePanel` APIs. It is built and tested for Google Chrome only; treat the rest as untested rather than supported.

## The side panel

- **Docked and resizable.** It uses Chrome's native `sidePanel` rather than a floating overlay injected into ChatGPT's page, so it stays put while you scroll.
- **User-triggered.** Chrome MV3 does not allow an extension to open a panel on its own; it opens when you click the toolbar icon.
- **Badge counter.** The toolbar icon shows the fan-out count for the chat tab you are on.
- **Theme.** System, light or dark, applied to the panel and the report tab.
- **Actionable rows.** Copy a query, run it on Google or Bing, or re-run it in a clean ChatGPT tab, then jump back to the source chat.

## The report page

One page for every recorded chat:

- **Stats strip.** Chats, prompts, fan-outs, fan-outs per prompt and the domains cited most; recalculated as you filter.
- **Cross-chat filter.** One box over prompt text, fan-out queries, URLs, domains, page titles and entity names.
- **Per-prompt breakdown.** Query origin, cited links grouped by domain, text-only mentions, fetched sources with dates, places and entities.
- **Exports and deep links.** Export the filtered or the full dataset, delete a single chat or everything, and jump back to any chat.

## Exports

| Format | Contents |
| --- | --- |
| JSON | Structured records with the fan-outs, links, sources, places and entities per prompt. |
| CSV | Tabular rows for spreadsheets and further analysis. |
| Markdown | Readable text, sized for notes and for pasting into other tools. |

Exports are assembled in the browser and saved through the ordinary download flow. They are not uploaded anywhere, and they may contain your full prompts: treat an export with the same care as the chat itself.

## Where the data lives

Stored in `chrome.storage.local`, inside the Chrome profile on this device. Three keys hold everything:

| Key | Contents |
| --- | --- |
| `conversations` | One record per chat you opened. |
| `settings` | Theme choice: auto, light or dark. |
| `lastChatId` | Which chat the panel should reopen on. |

It is deliberately not `chrome.storage.sync`, which caps synced data at roughly 100 KB and ships it to Google's servers. Local storage is never uploaded and is not shared with your other devices. There is no copy on the author's side: records cannot be read, restored or deleted remotely.

Two consequences worth knowing before installing. Uninstalling deletes this storage, so export first. And anyone with access to this operating system account and Chrome profile can read what the extension saved, exactly as they can read your browsing history; the extension adds no encryption of its own.

## Permissions

| Permission | Purpose |
| --- | --- |
| `storage` | Keeps recorded chats locally in your Chrome profile so the panel and the report page persist across restarts. |
| `tabs` | Tracks which tab holds the active chat, opens search or source links, and jumps back to the chat tab. |
| `scripting` + `activeTab` | Injects a one-shot reader into the active ChatGPT tab when you scan or press **⟳**. |
| `sidePanel` | Chrome's API for docking the extension UI beside the page. |
| Host access | Limited to `https://chatgpt.com/*` and `https://chat.openai.com/*`. No wildcard over other sites. |

To confirm this yourself: open `chrome://extensions` → **Details** → **Site access**; only those two origins are listed. Then open DevTools on the side panel and watch the **Network** tab while recording: there are no outbound requests.

## What it does not do

- It does not read any site other than the two ChatGPT origins.
- It does not record chats you are not signed in to, including `/uc/` guest links.
- It does not capture non-search chat features, product cards for instance.
- It does not run a server, a licence check, analytics or telemetry.
- It does not verify, rank or endorse the sources it lists; it reports what the answer was built from.

## Compatibility and troubleshooting

| Symptom | What to do |
| --- | --- |
| The side panel opens and stays empty | Use a signed-in saved chat. Guest `/uc/` URLs are not captured; allowing the extension in Incognito still requires a signed-in session. |
| Sources or dates are missing after a live chat | Let the answer finish streaming, then press **⟳** once to pull sources, places, entities and dates from the stored conversation payload. |
| Nothing new is captured after a ChatGPT update | OpenAI changes the front-end often. Check the update log below for a newer release, or reload the extension in `chrome://extensions` after an auto-update. |
| The panel says "Open a ChatGPT chat to see live data" | Host access is locked to the two ChatGPT origins; any other tab is out of scope by design. |
| You use Edge, Brave, Arc or Vivaldi | It may work, since it is standard MV3 and `sidePanel`, but only Chrome 114+ is built and tested. |

When reporting a problem, include your Chrome version from `chrome://version`, the extension version from the panel footer, and a short recording if you can.

## Version history

| Version | Date | Changes |
| --- | --- | --- |
| 1.0.0 | 30 November 2026 | Initial Chrome release: live fan-out capture per prompt, cited versus mentioned links, full fetched source list with latest dates, map places and named entities; docked Chrome side panel (Chrome 114+, MV3) with a full-tab report page, filter and stats strip; JSON, CSV and Markdown export; light, dark and system themes. |

## Credit, licence and trademarks

Page text, diagrams and the recorded demonstrations are original work © 2026 Alexander Kyriakou, published under the terms on the [licensing page](https://alexanderkyriakou.eu/licensing); the software carries its own licence, also documented there.

Social preview image (`og:image` and `twitter:image`, and the page's primary image in its structured data): a flock of pigeons and doves over the lake at Antonis Tritsis Park, Athens, November 2026, by [Antonia Garifalou](https://www.pet-astero.gr/pages/%CE%B3%CE%B1%CF%81%CF%85%CF%86%CE%AC%CE%BB%CE%BF%CF%85-%CE%B1%CE%BD%CF%84%CF%89%CE%BD%CE%AF%CE%B1-pet-care-nutrition-consultant), with the Chrome logo in the top right corner, used with credit. It is not displayed on the page itself, which uses original artwork, icons and recordings of the extension throughout.

ChatGPT and OpenAI are trademarks of OpenAI; Chrome and Google are trademarks of Google LLC. Other product names belong to their respective owners. This extension is independent and not affiliated with, endorsed by or sponsored by OpenAI or Google.
