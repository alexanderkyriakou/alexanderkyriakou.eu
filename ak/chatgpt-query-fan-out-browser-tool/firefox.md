---
title: "ChatGPT Query Fan-Out Extractor for Firefox — Technical Reference"
description: "Technical Markdown alternate for the Firefox build: what the sidebar records, live capture versus rescan, the report page, exports, browser.storage.local keys, sidebar_action permissions, compatibility notes and version history."
author: "Alexander Kyriakou"
canonical_url: "https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool/firefox"
markdown_url: "https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool/firefox.md"
date_published: "2026-11-30"
date_modified: "2026-11-30"
language: "en"
---

# ChatGPT Query Fan-Out Extractor for Firefox

A free Firefox add-on by [Alexander Kyriakou](https://alexanderkyriakou.eu/) that records the search queries ChatGPT runs behind an answer, together with the prompts, cited and mentioned links, fetched sources, map places and named entities tied to them. Everything is written to this Firefox profile's own storage; the add-on makes no outbound requests of its own.

- [Interactive page with visuals and demo recording](https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool/firefox)
- [Markdown alternate](https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool/firefox.md)
- [Chrome build](https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool/chrome) and its [technote in Markdown](https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool/chrome.md)
- [Where both builds come from](https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool)
- [Privacy policy for the Firefox build](https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool/firefox/policy)
- [Contact the author](https://alexanderkyriakou.eu/contact)

This document describes the Firefox build, version 1.0.0, as published on 30 November 2026. It is a technical alternate of the page, not an API specification, a scraped dataset or a statement of what any particular ChatGPT answer did. For data handling, the [privacy policy](https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool/firefox/policy) is authoritative.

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

1. **Live.** The add-on reads the same response stream the ChatGPT page already loads, and writes each fan-out down as it happens, in order, while the answer is still streaming.
2. **Rescan.** Once the answer has finished, a single press of **⟳** in the panel header reads the stored conversation payload and adds what the stream did not carry: the full source list, publication dates, map places and entities.

A live capture therefore shows fan-outs before the answer finishes, while sources and dates can legitimately be missing until the rescan runs. Neither phase uploads anything.

## Requirements and installation

| Requirement | Value |
| --- | --- |
| Browser | Firefox 140 or newer (the `sidebar_action` API) |
| Account | None |
| Configuration | None |
| Version | 1.0.0 |

1. Add the add-on from [addons.mozilla.org](https://addons.mozilla.org/en-US/firefox/addon/query-fan-out-viewer-chatgpt/). Firefox 140+ is required; the same link sits in the [install section of the page](https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool/firefox#get).
2. Find its icon in the toolbar. A fresh install sometimes places it in the Extensions menu; pin it if so.
3. The sidebar opens once when installation finishes. Close it whenever you like, keep it on the left, or move it to the right.
4. Open `chatgpt.com` and sign in. Click the icon to fetch the chat you already have open, or use the manual refresh.

LibreWolf, Waterfox, Floorp and Zen are Gecko builds and the add-on may run there, but it is built and tested for Firefox 140 or newer only. Treat the others as untested rather than supported.

## The sidebar

Firefox gives extensions a real sidebar through `sidebar_action`, so this one opens the way Bookmarks and History do, rather than injecting a floating overlay into ChatGPT's page. It stays put while you scroll or open a cited link in another tab.

- **Docked and resizable.** Drag Firefox's splitter wider for long queries or URLs, or narrow it while prompting.
- **Left or right, your call.** Firefox parks sidebars on the left by default; the side can be switched, and stays where you put it.
- **Badge counter.** The toolbar button carries the fan-out count for the chat tab you are on.
- **Theme.** System, light or dark, applied to the sidebar and the report tab.
- **Actionable rows.** Copy a query, run it on Google or Bing, or re-run it in a clean ChatGPT tab and compare what comes back, then jump back to the source chat.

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

Stored in `browser.storage.local`, inside the Firefox profile on this device. The same three keys hold everything:

| Key | Contents |
| --- | --- |
| `conversations` | One record per chat you opened. |
| `settings` | Theme choice: auto, light or dark. |
| `lastChatId` | Which chat the sidebar should reopen on. |

It is deliberately not `browser.storage.sync`, which caps synced data (about 100 KB in total, 8 KB per item) and ships it to Mozilla's servers. Local storage is never uploaded and is not shared with your other devices. There is no copy on the author's side: records cannot be read, restored or deleted remotely.

Two consequences worth knowing before installing. Removing the add-on takes its local storage with it, so export first. And anyone with access to this operating system account and Firefox profile can read what the add-on saved, exactly as they can read your browsing history; the add-on adds no encryption of its own.

## Permissions

| Permission | Purpose |
| --- | --- |
| `storage` | Keeps recorded chats in this Firefox profile, so the sidebar and the report page still have them after a restart. |
| `tabs` | Tells the sidebar which tab holds the chat, opens Google, Bing, a new chat or a cited source, and brings you back to the conversation. |
| `scripting` + `activeTab` | Runs a one-shot reader inside the active ChatGPT tab when you scan or press **⟳**, so a finished conversation can be read in full. |
| `sidebar_action` | Firefox's own API for placing the extension in the sidebar, the surface Bookmarks and History use. |
| Host access | Limited to `https://chatgpt.com/*` and `https://chat.openai.com/*`. |

To confirm this yourself: open `about:addons` → the add-on → **Permissions**; tab access and those two origins are all that is requested. Then inspect the sidebar panel through `about:debugging` and watch the **Network** tab while recording.

## What it does not do

- It does not read any site other than the two ChatGPT origins.
- It does not record chats you are not signed in to, including `/uc/` guest links.
- It does not capture non-search chat features, product cards for instance.
- It does not run a server, a licence check, analytics or telemetry.
- It does not verify, rank or endorse the sources it lists; it reports what the answer was built from.

## Compatibility and troubleshooting

| Symptom | What to do |
| --- | --- |
| The sidebar never appeared | It opens once when installation finishes, then stays where you last left it. Click the toolbar icon; if it is missing, look in the Extensions menu and pin it, or open it from **View → Sidebar**. |
| It sits on the left and you read on the right | Use the sidebar's own menu or Customize Sidebar to switch sides, or set `sidebar.position_start` to `false` in `about:config`. That preference covers every sidebar in Firefox. |
| Sources or dates are missing after a live chat | Let the answer finish streaming, then press **⟳** once; the rescan reads sources, dates, places and entities out of the stored conversation payload. |
| Nothing new is captured after a ChatGPT update | OpenAI reshapes the front-end often and extractors can end up reading a page that no longer looks the same. Check the update log below for a newer version. |
| The panel says "Open a ChatGPT chat to see live data" | Host access is locked to the two ChatGPT origins, so any other tab is out of scope by design. |
| You use LibreWolf, Waterfox, Floorp or Zen | They are Gecko builds and may well run the add-on, but only Firefox 140+ is built and tested. |

When reporting a problem, include your Firefox version from `about:support`, the add-on version from the panel footer, and a short recording if you can.

## Version history

| Version | Date | Changes |
| --- | --- | --- |
| 1.0.0 | 30 November 2026 | Initial Firefox release: live fan-out capture per prompt, cited versus mentioned links, full fetched source list with latest dates, map places and named entities; Firefox sidebar (`sidebar_action`, Firefox 140+) with a full-tab report page, filter and stats strip; JSON, CSV and Markdown export; light, dark and system themes. |

## Credit, licence and trademarks

Page text, diagrams and the recorded demonstrations are original work © 2026 Alexander Kyriakou, published under the terms on the [licensing page](https://alexanderkyriakou.eu/licensing); the software carries its own licence, also documented there.

Social preview image (`og:image` and `twitter:image`, and the page's primary image in its structured data): a flock of pigeons and doves over the lake at Antonis Tritsis Park, Athens, November 2026, by [Antonia Garifalou](https://www.pet-astero.gr/pages/%CE%B3%CE%B1%CF%81%CF%85%CF%86%CE%AC%CE%BB%CE%BF%CF%85-%CE%B1%CE%BD%CF%84%CF%89%CE%BD%CE%AF%CE%B1-pet-care-nutrition-consultant), with the Firefox logo in the top right corner, used with credit. It is not displayed on the page itself, which uses original artwork, icons and recordings of the extension throughout.

ChatGPT and OpenAI are trademarks of OpenAI; Firefox and Mozilla are trademarks of the Mozilla Foundation. Other product names belong to their respective owners. This add-on is independent and not affiliated with, endorsed by or sponsored by OpenAI or Mozilla.
