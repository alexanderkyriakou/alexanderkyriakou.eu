---
title: "EPUB Reader — Technical Reference"
description: "Markdown alternate for the browser EPUB reader: the twenty-four books on the shelf, the forty-three local voices and what each costs, what a book gives you once it opens, how the engine works, what it deliberately does not do, and the questions the page answers."
author: "Alexander Kyriakou"
canonical_url: "https://alexanderkyriakou.eu/ak/epub-reader"
markdown_url: "https://alexanderkyriakou.eu/ak/epub-reader.md"
date_published: "2026-12-16"
date_modified: "2026-12-29"
language: "en"
---

# EPUB Reader

I wanted a reader that goes where I go. Any screen with a browser, nothing to install. It opens the book I already own, keeps my place, and asks for nothing. No account, no upload, no library card. Moon Reader has been on my phone for years. Adobe Digital Editions and MaReader were on my laptop before this page. All decent software, each tied to its own device. This one is a web page, so it works on any screen. Your books stay in your browser on that screen. Nothing is sent anywhere.

- [Interactive page, with the reader itself](https://alexanderkyriakou.eu/ak/epub-reader)
- [Markdown alternate](https://alexanderkyriakou.eu/ak/epub-reader.md)
- [How the browser EPUB reader works](https://alexanderkyriakou.eu/ak/epub-reader/engine): the engine, the chapter rewriter, the anchors behind a highlight, the search index, the caches and the two phones.
- [The voices](https://alexanderkyriakou.eu/ak/epub-reader/voices): each pack from the inside, with speed, memory, load time and quality.
- [The chapter fix](https://alexanderkyriakou.eu/ak/epub-reader/chapter-fix): cutting an EPUB whose table of contents opens the same page from several entries into one file per chapter, in the browser and without an upload.
- [Add a cover to an EPUB](https://alexanderkyriakou.eu/ak/epub-reader/add-cover): putting one picture of your own into the EPUB as its cover, fitted to the shape the book asks for, in the browser and without an upload.
- [Convert MOBI to EPUB](https://alexanderkyriakou.eu/ak/epub-reader/mobi-to-epub): turning a MOBI into an EPUB in the tab, one file or a batch, the text decompressed and the images extracted, and nothing uploaded.
- [The walkthrough](https://alexanderkyriakou.eu/ak/epub-reader/walkthrough): each control taken apart one at a time, keyboard and gestures included.
- [Licensing and provenance](https://alexanderkyriakou.eu/licensing)
- [Contact the author](https://alexanderkyriakou.eu/contact)

This document describes the page as published on 16 December 2026 and updated on 29 December. It is the technical alternate: the same facts without the drop target, the voice samples or the reader. Where the page states a figure, the figure is repeated here. The pages beside it, which are how the reader works, the voices, the chapter fix, the cover page, the MOBI converter, the walkthrough and the licensing page, are the list at the top of this document too.

## What it is

Eight promises, one each, and every one a mechanism that is in the build.

| Promise | What it means |
| --- | --- |
| Nothing is uploaded | The book opens in this tab. Nothing goes to a server. |
| Voices, all local | Forty-three voices running on your machine, not on a server. |
| Reads offline | Open a book once and it reads with the network off. |
| Six themes | Light to night, serif or sans. Size, margins, line height, alignment. |
| Notes that travel | Highlight, write beside it, export as Markdown or JSON, and bring them back. |
| Whole book search | Every chapter at once, with the sentence each match landed in. |
| Offline dictionary | WordNet on any word you select. English, 6.5 MB, offline after the first fetch. |
| Free, no account | Open the page and read. No ads, no subscription, no email. |

The page opens on the drop target rather than on a heading: the one thing it does, at the size it does it, with no preview of a book in the way.

## The shelf already has twenty-four books

926 chapters, about 9.2 million characters, 13.5 MB of EPUB files, and a cover on every tile.

| Title | Author | Chapters |
| --- | --- | --- |
| Animal Farm | George Orwell | 13 |
| Anna Karenina | Leo Tolstoy | 254 |
| Beyond Good and Evil | Friedrich Wilhelm Nietzsche | 16 |
| A Brand New World | Ray Cummings | 49 |
| Brave New World | Aldous Huxley | 28 |
| Childhood | Leo Tolstoy | 31 |
| A Christmas Carol | Charles Dickens | 26 |
| Discourses on the First Decade of Titus Livius | Niccolò Machiavelli | 153 |
| The Fire People | Ray Cummings | 34 |
| The Importance of Being Earnest | Oscar Wilde | 14 |
| Metamorphosis | Franz Kafka | 8 |
| Nature | Ralph Waldo Emerson | 12 |
| Oliver Twist | Charles Dickens | 59 |
| On the Origin of Species | Charles Darwin | 42 |
| Politics and the English Language | George Orwell | 4 |
| The Prophet | Kahlil Gibran | 48 |
| The Republic | Plato | 21 |
| Sarrasine | Honoré de Balzac | 10 |
| Science, Liberty And Peace | Aldous Huxley | 5 |
| The Trial | Franz Kafka | 14 |
| Walking | Henry David Thoreau | 3 |
| White Nights and Other Stories | Fyodor Dostoyevsky | 11 |
| The Works of Edgar Allan Poe Vol. II | Edgar Allan Poe | 34 |
| Wuthering Heights | Emily Brontë | 37 |

Nineteen of the twenty-four come from [Project Gutenberg](https://www.gutenberg.org/). Five are [epubBooks Classics](https://www.epubbooks.com/) editions. Twenty covers are the ones on the publishers' pages, three came out of the books themselves, and one is invented. No cover for Emerson's *Nature* turned up anywhere, so the painting on that tile is *Forest* by Lajos Csordak, a free image from [Rawpixel](https://www.rawpixel.com/image/16229960/image-scenery-plant-tree). It is a modest lie, and the only one on the shelf.

Sixteen of the books were re-cut before they went on. Gutenberg's converter split a book into files of convenient size and pointed the contents at anchors inside them. This reader moves by file, so every entry inside one of those chunks opened the same page. Each of the sixteen now has one file per chapter, with the contents rebuilt to match, and the reading text left exactly as it was.

The shelf is a reading list rather than a survey. Books a person should read at least once, and a few worth having nearby.

## The forty-three voices

Ten packs, forty-three voices, all running on your machine. Each pack in the reader gives you a sample of its first voice. The page carries every voice there is, all reading the same two sentences from Emerson, so the sounds are compared rather than described. The clips were recorded when the page was built.

> From the earth, as a shore, I look out into that silent sea. I seem to partake its rapid transformations: the active enchantment reaches my dust, and I dilate and conspire with the morning wind.
>
> — Ralph Waldo Emerson, *Nature*, 1836

| Pack | Voices | Download | Speed |
| --- | --- | --- | --- |
| tiny-voca | Male, Female | 7.6 MB | 2.3–3.5x realtime |
| Chotu v0.3 | Bella, Heart, Nicole, Adam, Fenrir, Michael, Emma | 15.0 MB | 13–26x realtime on four threads, 14.6x on one |
| Kitten pico | Eleanor, Edith, Otis, Frank | 23.6 MB | about 8x realtime |
| Kitten nano | Eleanor, Martha, Otis, Max | 24.4 MB | about 5.5x realtime |
| mesm | Heart, Wren, Everly, Hadley, Bryony, Maeve, Miles, Trevor, Edwin, Hugh | 64.2 MB | 32–60x realtime on four threads, 16–32x on one |
| Piper · Alba | Alba (en-GB, female) | 74.3 MB | about 7x realtime |
| [NeuTTS Mini 1](https://alexanderkyriakou.eu/ak/epub-reader#voices-neutts-mini-1) | Amelia, Oscar | 88.7 MB | 2.1–3.6x realtime on four threads |
| Kokoro 82M | Heart, Michael, Bella, Fenrir | 104.1 MB | about 0.5x realtime |
| Piper · Cori | Cori (en-GB, female, high) | 122.9 MB | about 1.2x realtime |
| Pocket TTS | Eponine, Alba, Azelma, Cosette, Fantine, Javert, Jean, Marius | 180.4 MB | 0.9–1.2x realtime on four threads, 0.5x on one |

The device's own voice is already installed and ready to go. A local pack downloads once per browser and stays in its cache, and it reads with the network off. They run from 7.6 MB to 180 MB. Eight packs share the same 11.2 MB ONNX runtime, so the second of those downloads is smaller than its label. What differs most is how much work each sentence takes.

- **tiny-voca** — Ready almost at once, and the only pack that needs no WebAssembly at all. The model opens in about half a second and the first sentence follows the press.
- **Chotu v0.3** — 7 voices · 15.0 MB · about 20x realtime on four threads, 14.6x on one. The smallest pack after tiny-voca. It streams eighty milliseconds of audio at a time instead of building a whole sentence first, so it never waits for a cushion.
- **Kitten pico** — Eight seconds of speech for every second of work, which is quicker than anyone reads.
- **Kitten nano** — Pico's sibling, with four voices of its own at twice the size and about two thirds of the speed, still comfortably ahead of the reader.
- **mesm** — 10 voices · 64.2 MB · 32–60x realtime on four threads, 16–32x on one. Ten tiny graphs from mesmertech, each loaded only when picked: Heart is Kokoro-82M's af_heart distilled to a fraction of the size, and the other nine are Phonon-31m-en voices, four British and six American. The fastest pack here, and the download is all ten graphs at once, so the wait is the price of never waiting again.
- **Piper · Alba** — One en-GB voice, the smaller of the two Piper packs and the one that keeps up.
- **NeuTTS Mini 1**. Amelia and Oscar share one download. [Neuphonic](https://huggingface.co/neuphonic/neutts-mini-1) supplies the model under the [NeuTTS Open License v1.1](https://github.com/neuphonic/neutts/blob/508ae30ef672c0c523365d1671fbbd29851ada4d/LICENSE). The reader prepares the next sentence while the current one plays. You can [listen to both voices](https://alexanderkyriakou.eu/ak/epub-reader/voices#neutts-mini-1).
- **Kokoro 82M** — Nearly two seconds of work for every second of speech, so it reads a little slower than the voice speaks. It prepares a cushion of reading before the first word. The wait is all at the start and the pace is even after that.
- **Piper · Cori** — The same reader as Alba, trained from scratch on twenty-four hours of LibriVox at Piper's high quality. It stays just ahead of the voice, so its cushion is small.
- **Pocket TTS** — 8 voices · 180.4 MB · about 1x realtime on four threads, half of that on one. A voice built as a stream of eighty millisecond frames, which is why the phrasing carries across a clause and why it prepares a cushion before the first word. The largest download here by a wide margin.

NeuTTS Mini 1 and the eight ONNX packs use up to four CPU threads. If the browser cannot isolate the page, they use one. Tiny-voca always uses one. The figures here come from Chrome on one Windows desktop, and even on that machine two runs can be a third apart.

On a phone, the voices already installed are usually the better answer. Nothing to download, nothing to wait for, and they were built for that device. A local pack is a large download for a small screen.

And there is no speed slider, and there won't be one. A pack's speed is a playback rate, not a tempo. Ask it for 1.5x and the same voice reads faster *and* rises in pitch, with the artefacts of a recording played too fast. Not something you would want in your ear for a chapter. The slider went for that reason, and pitch, volume and character went with it. The system already has a volume key, and the voice should sound the way it was trained.

The [voices page](https://alexanderkyriakou.eu/ak/epub-reader/voices) compares all ten packs. What each weighs, how long it takes to start, and the same passage read by all forty-three voices, with the 1.5x and 2x recordings that ended the speed slider.

## When a book opens

Drop a book anywhere on the page and it opens straight away, at its cover, or carries on where you left off.

- **Paper and type.** Six themes, from a white page to a night one, and a choice of serif or sans. Size, line height, text width and margins sit one to a row, slider and number together. Scroll over a row to step its value. Size, width and margins are counted in pixels. Alignment leaves the prose as the book set it, or forces it left or justified. A switch keeps the publisher's own styling when you want the book as it was set.
- **Two ways to move.** Scroll, or paged. One page to a screen, turned with an arrow, a swipe on a phone, or a nudge of the wheel that carries into the next chapter at the end. On a phone the screen is the page in either flow, so the two arrows and a swipe move a screenful at a time. Reading style can set those arrows to change chapter instead. Zen mode and full screen take the page's own furniture away and leave the text.
- **A contents sheet that stays open.** Chapters nested the way the book nested them, the current one marked, and a press on any of them renders the chapter again without closing the list. A book that prints its own contents gets both tables.
- **A place kept per book.** Every book keeps its own place. Where you were, down to the sentence when read aloud was running. The shelf measures that progress in the book's characters rather than its chapters, so a long novel doesn't leap from 3 % to 60 % at the first chapter break.
- **Marks that stay with their book.** A highlight or a note, two colours and no picker. Select a sentence, or press a word twice to take the word. Marks belong to the book they were made in and are never shared between books. The notes sheet searches and filters them and exports the lot as Markdown or JSON with the chapter and title attached. A JSON export goes back in through the same sheet. Drop it on the import panel, or choose it, and each record lands in the book it belongs to. That import never overwrites, so a record that differs from the copy already here is reported and the local one stays. A mark that no longer matches the edition is kept and flagged rather than deleted.
- **Search, and a dictionary.** The whole book at once, grouped by chapter with the sentence each match landed in, ten more at a press. Select any word for the dictionary. Open English WordNet, 6.5 MB, fetched on first use and offline afterwards, with synonyms.
- **Read aloud that follows.** The device's own voice, or one of the forty-three local ones. The paragraph being spoken is marked in the margin and the page scrolls to keep up, resuming where it stopped, with a running estimate of how much of the chapter is left.
- **Your own shelf.** Drop one or more EPUBs anywhere on the page, or a whole folder. Duplicates are caught by content, a DRM'd file is refused by name. Past six books a filter appears beside the heading for the ones you added. The default order is date added, newest first. Five orders to pick from. The order you pick is remembered between visits. The search words are not.

The [walkthrough](https://alexanderkyriakou.eu/ak/epub-reader/walkthrough) takes each control apart one at a time, keyboard and gestures included.

## How it works

An EPUB is a zip of XHTML files with an index at the front. The reader follows that index to a package file, which lists the chapters in reading order, then draws one chapter at a time inside a frame stripped of scripts, event handlers and any request to the outside world. A chapter keeps the layout its publisher gave it. The book gets no way to contact a server.

The parsing is Rust compiled to WebAssembly, and decompression is the browser's own. No framework, no bundler and no CDN in the path. A handful of static files, cached after the first visit.

Everything else stays here too. Positions, notes, preferences, the books you added, the voices you downloaded. All in this browser's own storage and cache, which is also why clearing site data starts you over. The [technical note](https://alexanderkyriakou.eu/ak/epub-reader/engine) follows that trail properly, from the chapter sanitiser to the anchors behind a highlight, the search index and the three caches.

With the network off, the page and any book you have already opened still read, because both are kept in this browser. A book that has never been opened here is the one thing that needs the network, once.

## What it does not do

Books that need Adobe's DRM will not open here, and the reader says so rather than failing quietly. A fixed layout book, a comic or a cookbook with pinned recipes, is out of scope as well, because reflowing text is the only thing this does. There is no syncing between devices. No OCR either. A scanned book has pictures where the text should be, and no amount of tapping finds words in them. Read aloud stays inside English, and there is no audiobook to export.

Two things are missing by choice. Bookmarks, because the browser already remembers your place and a highlight is the mark worth keeping. And a reading speed slider, for the reason in the voices section.

Keep in mind that Safari may clear site data after about a week away, so an imported book can need importing again.

## Requirements

| Requirement | Value |
| --- | --- |
| Browser | Any modern one with JavaScript and WebAssembly: Chrome, Edge, Firefox or Safari, on a desktop, tablet or phone |
| Account | None |
| Configuration | None |
| Install | Optional: the browser menu can install the page, which adds an icon and lets the system send an EPUB straight to it |
| Where it works | On this page, in the browser; a book already opened reads with the network off |
| Storage | This browser's own storage and cache, for books, positions, notes, voices and the dictionary |
| Price | Free, no ads, no subscription, no email |

The reader needs JavaScript to unpack the book. With JavaScript off, the page still says what the reader does, but no book opens.

## What leaves the page, and what stays

Nothing leaves. No account, no upload, no analytics of what you read. The books you add, your positions, notes, downloaded voices and the dictionary sit in this browser.

The only requests are for the page itself and, once each, for a book that hasn't been opened here yet, a voice pack, or the dictionary. A book or a note you export is assembled in the browser and saved through the ordinary download flow, so an export is a file on your machine and worth the same care as the book. An import is read in the tab with the file API and goes nowhere else.

Clearing site data clears the lot. Safari can decide a site has been abandoned after about a week; the remedy is to export notes rather than to trust the browser as an archive.

## Questions

### Why can't I share a book I opened here?

The reading happens in this tab and nothing is uploaded, so there is no link to hand over. An EPUB is a file, and sharing a book means putting it on a server. That is the one thing this page won't do, and it keeps the copyright question off the table as well. A passage you can share. Select it and copy it, and the quote arrives with the book, the author and the way back to this page. On a phone the reader keeps no copy row of its own, so the copy comes from the browser's bubble instead, which takes the words alone. Send the title, or the file, and your friend can open it here.

### Where is the bookmark?

There isn't one. A ribbon and a folded corner are lovely on paper, and on a screen the browser already knows where you stopped. Each book keeps its own place, and the shelf shows how far in you are. What is worth keeping is usually a sentence rather than a position, so the marks that earn their space are the highlight and the note. Findable, searchable, exportable.

### In what order are the books I added listed?

Newest first. The default order is date added, so the book you imported last sits at the front. Past six books a small funnel appears beside the Books you added heading. Press it for an Order list with five choices. Date added either way, title A to Z, author A to Z, and read progress higher to lower. The order you pick is remembered between visits. Six or fewer and there is no funnel. A shelf that short is read at a glance, and a control over it would be clutter.

### Can I search the books I added?

Yes, past six books, which is when the funnel appears. It opens a field that searches title and author. Every word you type has to appear in one of them, so the words need not sit side by side. The eraser at the end of the field clears it. It searches the books you added only. The library inside the reader, on the L key, filters those and the twenty-four bundled books together.

### The cover isn't centred

The reader centres every cover it is given and keeps the cover's own proportions while it does, so in most cases a cover lands in the middle. When one doesn't, the book has decided that for you. Some EPUBs bring a cover page with its own margins baked in, and the reader keeps them because they are part of the page it was handed.

### The chapters are broken, and several open the same page

You are reading a book converted years ago. Gutenberg's converter cut files wherever it liked and pointed the contents at anchors inside them, and this reader moves by file, so every entry inside one chunk lands on the chunk's first page. Fixing it is packaging rather than editing. The book has to be re-cut so each contents entry is its own XHTML file, and then the contents list rebuilt to match. Sixteen of the books here went through exactly that. It is a mechanical job an AI chat can be walked through if you want to try it yourself.

### My EPUB doesn't load

Usually it isn't an EPUB. A MOBI, or a PDF with a new extension, fails at the first check and the page says which check failed. A DRM'd file is refused by name. A fixed layout book opens and then disappoints, because reflowing text is the only thing this does. A scan with no text layer opens as pictures and can't be searched or read aloud. If none of those is your case, send a note on the [contact page](https://alexanderkyriakou.eu/contact).

### My book has no cover

That usually means the EPUB has none inside it, and nothing here can invent a picture of a book it has never seen. The reader shows the title and the author in the tile instead. A book you import keeps that plain tile until the file itself carries a cover. The [cover page](https://alexanderkyriakou.eu/ak/epub-reader/add-cover) puts one into the file, in the browser, with nothing uploaded.

### Font size, colours, themes: how do I set them?

Reading style lives in More, or press `S`. Six themes, serif or sans, then alignment. The book's own, left or justified. Four rows for size, line height, text width and margins, each a slider with a number beside it. Scroll over a row to step its value. Size runs from 14 to 28 pixels, text width and margins are counted in pixels too, and line height is a multiple of the size. A phone leaves out Text width, since the screen is already the widest the column can be, and adds a row of its own. Arrow buttons, which decides whether the two arrows turn the page or change the chapter. If a book insists on its own fonts and colours, untick *Keep the publisher's styles* and yours win.

### The dictionary finds nothing

That usually means the exact form you selected isn't registered. WordNet stores *run* rather than *ran*, and often the singular rather than the plural, so an ordinary looking word can still be missing. The lookup tries the whole selection first, then a few sensible singulars, then each word on its own, and answers only when one of those is there. Two selected words work the same way, and only if the pair is registered. When nothing is found, the reader's last resort is a Google search on the same text.

### My folder upload says it will upload my folder

The browser's own dialog uses that word and no page can reword it. Nothing is sent. The folder is read in this tab, and the EPUBs inside it are added to your shelf. Firefox and Safari have no other way to ask, which is why the sentence sits beside the button.

### Read aloud is silent, or sounds like a machine

Check the book's language first. Read aloud is English only, on both paths, and it says so when the book is marked otherwise. Then pick a voice. The device's own is instant and differs on every machine. The forty-three local voices come in ten packs. You only download the packs you choose.

### Why is read aloud slow to start?

Kokoro, Pocket TTS and Piper Cori prepare a few seconds of speech before the first word. NeuTTS Mini 1 prepares one sentence at a time, so the length of the first sentence matters. For a quicker start, try mesm or Chotu.

### Can I make the voice read faster or slower?

No. A local pack's speed is a playback rate. 1.5x doesn't only quicken the reading, it lifts the pitch and roughens the consonants, so the control changed the voice it was supposed to preserve. The [voices page](https://alexanderkyriakou.eu/ak/epub-reader/voices) has the 1.5x and 2x recordings if you want to hear it. If a voice is too slow, change voice.

### Where did my notes go?

Each book keeps its own set of notes and highlights, so nothing written in one book appears in another. They live in this browser's storage, which means clearing site data clears them, and Safari can decide a site has been abandoned after about a week. Export them, Markdown to read or JSON to keep, and treat the browser as a desk rather than an archive. A JSON export goes back in through the notes sheet, which is how a new browser, or another machine, carries on where this one stopped. A mark that no longer matches its edition stays in the list, flagged as not found.

### Does anything leave this page?

No. No account, no upload, no analytics of what you read. The books you add, your positions, notes, downloaded voices and the dictionary sit in this browser. The only requests are for the page itself and, once each, for a book that hasn't been opened here yet, a voice pack, or the dictionary.

### Can I read on my phone, or install this?

Yes. The page runs in a phone browser, and the menu there can install it, which adds an icon and lets the phone send a file straight to it. Reading, themes and notes all work there, with a few differences that suit a small screen. A swipe turns the page rather than changing chapter. The two arrows can be set to either. A selection's actions appear 50 pixels under the words, or over them when the last line is near the foot of the screen. Far enough from the words to leave the handles that widen a selection alone, and far from the edges of the screen that the phone keeps for itself. Text width is hidden because the screen is already the widest the column can be. For sound, the voices already on the phone are the better choice. Nothing to download, and they are tuned for the device.

### A message about a new version appeared while I was reading

That is the service worker, which keeps a copy of the page so it reads offline. It won't swap the page under you mid chapter. It waits, tells you, and reloads when you press. Your place and your notes are saved either way.

## Updates

### December 29, 2026

New voice pack [NeuTTS Mini 1](https://alexanderkyriakou.eu/ak/epub-reader#voices-neutts-mini-1), Amelia and Oscar in 88.7 MB, running on up to four CPU threads. Softer starts and more time between sentences for mesm.

### December 23, 2026

The [walkthrough](https://alexanderkyriakou.eu/ak/epub-reader/walkthrough) is published, taking each control apart one at a time. A [MOBI to EPUB converter](https://alexanderkyriakou.eu/ak/epub-reader/mobi-to-epub) joins the chapter fix and the cover page, rebuilding a MOBI into an EPUB in the tab. The mesm pack added ten voices, for forty-one across nine packs. And the chapter fix, cover and MOBI pages can now hand the finished book straight to the reader, so a converted book opens without downloading it first.

### December 21, 2026

Reading style takes less room. Size, line height, text width and margins sit one to a row, and scrolling over a row steps its value. A new Alignment control, the book's own, left or justified. A filter over the books you added once there are more than six. Search on title and author, and five orders, date added newest first until you pick another. The name changed. EPUB reader now, not Online EPUB reader, because it was never an online service. Books open on your device, nothing is uploaded, and the page reads offline. The address changed to match, /ak/epub-reader.

### December 20, 2026

Two pages are live. The [chapter fix](https://alexanderkyriakou.eu/ak/epub-reader/chapter-fix) gives every chapter its own file. The [cover page](https://alexanderkyriakou.eu/ak/epub-reader/add-cover) puts a picture of your own on the cover. Both run in the browser, with nothing uploaded.

### December 18, 2026

Notes and highlights now import. Faster book opening times. Two voice models added. Chotu v0.3, seven voices in 15 MB, and Pocket TTS, eight in 180 MB, for thirty-one voices across eight packs.

## Credit, licence and the social image

Page text, the reader, the covers as they were supplied and the generated voice samples are published under the terms on the [licensing page](https://alexanderkyriakou.eu/licensing), which is also where every book, cover, voice and library this page stands on is listed, including the seven titles that are not public domain.

The reader's engine is Rust compiled to WebAssembly, with a small JavaScript shell, and it ships no third-party framework. The dictionary is Open English WordNet, the voices are local packs with their own licences, and each is credited on the licensing page.

Social preview image (`og:image` and `twitter:image`, and the page's primary image in its structured data): an open book with Greek text held against a blue sky, by Alexander Kyriakou, published under the terms on the [licensing page](https://alexanderkyriakou.eu/licensing). It is not displayed on the page itself, which uses the reader and its covers throughout.

EPUB is a format maintained by the W3C; Project Gutenberg and epubBooks are the sources of the texts. Product names belong to their respective owners.
