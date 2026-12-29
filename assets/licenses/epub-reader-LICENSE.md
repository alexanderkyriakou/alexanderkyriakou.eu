# EPUB reader — licenses and attribution

**Original developer:** Alexander Kyriakou  
**Original project:** https://alexanderkyriakou.eu/ak/epub-reader  
**Markdown alternate:** https://alexanderkyriakou.eu/ak/epub-reader.md  
**Copyright:** © 2026 Alexander Kyriakou

## Scope

The original **software code** developed for this reader — the Rust crate compiled to WebAssembly (the archive reader, the package and spine reader, the chapter sanitiser), the JavaScript shell that renders a chapter and keeps marks, positions, preferences and the search index, the text-to-speech layer with its pack store, the reader's interface and the supporting pages beside it, including their dedicated HTML and CSS and the browser-side file tools they run (the chapter re-cutter, the cover setter and the MOBI-to-EPUB converter), the icon artwork drawn for it, and the project's build, sample, catalogue and verification tools — is made available under the **Common Public Attribution License Version 1.0 (CPAL-1.0)**, subject to the completed project-specific attribution information below.

The **original prose, page design and creative styling, the diagrams and the voice samples generated for the page** are separately made available under **Creative Commons Attribution 4.0 International (CC BY 4.0)**, to the extent they are owned by Alexander Kyriakou and are not separately marked otherwise. CSS code used to implement the interface is treated as software under CPAL-1.0; independently copyrightable visual design and expressive elements are covered by CC BY 4.0. Where a reused component contains both software and creative material, both applicable licenses may need to be respected.

These grants apply **only to this reader and its specifically identified assets**, not to unrelated parts of alexanderkyriakou.eu or its repository. Shared website assets are included only when expressly identified as part of this project.

**Not relicensed here:**

- The twenty-four EPUB editions on the shelf and the texts inside them. Seventeen are public domain in the United States; five are epubBooks Classics editions carrying that publisher's copyright notice; the two Kafka files are translations whose own notice says they are copyrighted. The full list, with each book's source, is on the [licensing page](https://alexanderkyriakou.eu/licensing#epub-reader). Re-cutting a book into one file per chapter is packaging: it neither adds to nor subtracts from the rights the text arrived with. The same is true of the cover tool: fitting a picture into a book's cover frame and declaring it in the package rewrites packaging the visitor already had, and grants no claim over that book or over the picture the visitor supplies. A visitor needs their own rights in both, and neither tool asks a server for anything. The same holds for the MOBI to EPUB converter: it rebuilds a package in the visitor's browser from a file the visitor already has, and grants no claim over that book, its text or its images.
- The cover artwork: twenty covers are epubBooks' own artwork, used alongside their editions; three were extracted from the EPUBs themselves; one is a public-domain painting from Rawpixel's free collection, credited on the licensing page.
- The voices. The models and their voice data carry their own terms, cited per pack in the reader's own registry and on the licensing page: Apache-2.0 for tiny-voca, Kitten pico, Kitten nano, Chotu v0.3, Kokoro 82M and mesm (mesmertech: Heart distilled from Kokoro-82M, nine voices from Phonon-31m-en); CC BY 4.0 for Pocket TTS's model and voices, whose ONNX export is Apache-2.0; CC BY 4.0 for Piper · Alba's voice data (Hi-Fi TTS, read by Cori Samuel); public domain for Piper · Cori's voice data (LibriVox, read by Cori Samuel); MIT for Piper itself. The ONNX Runtime is MIT, with its notice at `tts/ONNXRUNTIME-LICENSE.txt`. The device's own voice belongs to the device.
- NeuTTS Mini 1. Neuphonic supplies the model and runtime under the [NeuTTS Open License v1.1](https://github.com/neuphonic/neutts/blob/508ae30ef672c0c523365d1671fbbd29851ada4d/LICENSE). Section 5 covers commercial use, including generated audio. The reader's CC BY 4.0 grant covers Alexander Kyriakou's contribution to the samples. The model's terms still apply.
- The dictionary: Open English WordNet 2026 Plus is the Open English WordNet team's, under CC BY 4.0, and is derived from Princeton WordNet under the WordNet license. Both notices ship beside the data.
- The Commissioner and STIX Two Text typefaces (SIL Open Font License 1.1), bundled with their license texts.
- The Matita icon set, 0.7.0 (MIT), bundled with its license. The eraser glyph, the dictionary mark and the reader's logo are not Matita: they are drawn for this page.
- The social preview photograph, which is Alexander Kyriakou's own and is a personal photograph under the site's terms, so it is excluded from the CC BY 4.0 grant above.
- EPUB as a format, Project Gutenberg and epubBooks as sources, and the names and marks of the model authors, which remain the property of their owners.

**Data handling is not covered by this document.** The reader has no account, uploads nothing and makes no analytics calls; books, positions, notes, downloaded voices and the dictionary stay in the visitor's browser. That is described on the page itself, not licensed here.

## Software — CPAL-1.0

The full [Common Public Attribution License 1.0](CPAL-1-0.txt) applies to the original software identified above. The completed exhibits below supply this project's source notice and attribution information. No alternative software license is offered by the Initial Developer; this does not alter permissions CPAL itself grants.

### Exhibit A

```text
The contents of this file are subject to the Common Public Attribution License Version 1.0 (the "License"); you may not use this file except in compliance with the License. You may obtain a copy of the License at https://alexanderkyriakou.eu/assets/licenses/CPAL-1-0.txt. The License is based on the Mozilla Public License Version 1.1 but Sections 14 and 15 have been added to cover use of software over a computer network and provide for limited attribution for the Original Developer. In addition, Exhibit A has been modified to be consistent with Exhibit B.

Software distributed under the License is distributed on an "AS IS" basis, WITHOUT WARRANTY OF ANY KIND, either express or implied. See the License for the specific language governing rights and limitations under the License.

The Original Code is the EPUB reader, comprising the Rust crate compiled to WebAssembly, the JavaScript reader shell, the text-to-speech layer and pack store, the reader interface and its supporting pages with their HTML, CSS and browser-side file tools, among them the MOBI-to-EPUB converter in ak/epub-reader/mobi-to-epub.html, its bundle and the shared open-in-reader.js both under assets/js/epub-reader/fix/, the icon artwork drawn for it, and the project's build, sample, catalogue and verification tools, originally published at https://alexanderkyriakou.eu/ak/epub-reader.

The Original Developer is not the Initial Developer and is __________. If left blank, the Original Developer is the Initial Developer.

The Initial Developer of the Original Code is Alexander Kyriakou. All portions of the code written by Alexander Kyriakou are Copyright (c) 2026 Alexander Kyriakou. All Rights Reserved.

Contributor ______________________.

No alternative license is offered by the Initial Developer for the Original Code under this source notice.
```

### Exhibit B

```text
Attribution Copyright Notice: Copyright (c) 2026 Alexander Kyriakou.
Attribution Phrase (not exceeding 10 words): Based on the EPUB reader by Alexander Kyriakou
Attribution URL: https://alexanderkyriakou.eu/ak/epub-reader
Graphic Image as provided in the Covered Code, if any: None.
Display of Attribution Information is required in Larger Works which are defined in the CPAL as a work which combines Covered Code or portions thereof with code not governed by the terms of the CPAL.
```

Where Section 14 applies, display the attribution prominently in the graphical interface when the reader is opened. This reader is a web application with no separate launch: its page is the graphical interface, and opening a book in it is the point at which attribution is owed. CPAL does not categorically require a permanent clickable backlink.

## Creative material — CC BY 4.0

The original creative material identified in the Scope section is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); see the [full legal code](https://creativecommons.org/licenses/by/4.0/legalcode).

Give appropriate credit to Alexander Kyriakou, retain applicable supplied notices, link to the original material and the license, and indicate changes. Attribution must not imply endorsement.

Suggested credit: © 2026 Alexander Kyriakou · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · [Source](https://alexanderkyriakou.eu/ak/epub-reader). Add a note if modified.

This covers the page at the project URL and the pages beside it under the same path: the walkthrough, the note under the hood, the voices page, the chapter fix, the cover setter and the MOBI to EPUB converter, including their text, layout and diagrams, the voice samples generated for the page, and the markdown alternate beside it. It does not cover the books, the covers, the voice models, the dictionary, the typefaces, the icon set or the photograph listed below.

## Third-party material

| Item | Where | Terms |
| --- | --- | --- |
| STIX Two Text, six woff2 weights | `assets/fonts/` | SIL Open Font License 1.1, notices bundled as `STIX-Two-Text-OFL.txt` |
| Commissioner, five woff2 weights | `assets/fonts/` | SIL Open Font License 1.1, notice bundled as `Commissioner-OFL.txt` |
| Matita icon set 0.7.0, thirty-one symbols in one sprite | `assets/images/thoughts/epub-reader/icons/matita-sprite.svg` and `matita.json` | MIT, generated by `tools/build-icons.mjs`; the MIT text is `MATITA-LICENSE.txt` in this folder, and the version, integrity and glyph map are in the record beside the sprite |
| ONNX Runtime for the WebAssembly speech runtime | `assets/js/epub-reader/tts/` | MIT, notice bundled as `ONNXRUNTIME-LICENSE.txt` |
| tiny-voca model and phonemizer | fetched once from the pack store | Apache-2.0, full text at `assets/js/epub-reader/tts/LICENSE` |
| Kitten pico, Kitten nano | fetched once from the pack store | Apache-2.0, KittenML on Hugging Face |
| [Chotu v0.3](https://huggingface.co/KingNish/Chotu-TTS-v0.3) | fetched once from the pack store | Apache-2.0, KingNish |
| [Pocket TTS](https://huggingface.co/kyutai/pocket-tts) | fetched once from the pack store | Kyutai, model and voices under CC BY 4.0. ONNX export under Apache-2.0 |
| [NeuTTS Mini 1](https://huggingface.co/neuphonic/neutts-mini-1) and the WebAssembly runtime | fetched once from the pack store | Neuphonic, [NeuTTS Open License v1.1](https://models.alexanderkyriakou.eu/tts/packs/neutts-mini-1/03385d49/LICENSE). The [browser build notices](https://models.alexanderkyriakou.eu/tts/packs/neutts-mini-1/03385d49/notices.txt) describe the decoder changes. [Amelia and Oscar](https://github.com/neuphonic/neutts/blob/508ae30ef672c0c523365d1671fbbd29851ada4d/neutts/voices/VOICES.md) use Mozilla Common Voice 17.0 recordings under CC0. |
| Kokoro 82M | fetched once from the pack store | Apache-2.0, hexgrad on Hugging Face |
| mesm (ten voices) | fetched once from the pack store | Apache-2.0, [mesmertech/mesm-tts](https://huggingface.co/mesmertech/mesm-tts) on Hugging Face. Heart distilled from Kokoro-82M (hexgrad, Apache-2.0); nine voices from Phonon-31m-en (gradium, Apache-2.0) |
| Piper · Alba voice data | fetched once from the pack store | CC BY 4.0, Hi-Fi TTS read by Cori Samuel. The runtime is [Piper](https://github.com/rhasspy/piper), MIT |
| Piper · Cori voice data | fetched once from the pack store | Public domain, LibriVox read by Cori Samuel. The runtime is Piper, MIT |
| Open English WordNet 2026 Plus | `assets/data/epub-reader/dictionary/` | CC BY 4.0, the Open English WordNet team; based on Princeton WordNet under the WordNet license. Notices as `LICENSE.md` and `WNDB_License.txt` |
| Seventeen Project Gutenberg texts | `assets/data/epub-reader/*.epub` | Public domain in the United States; Gutenberg's own notices are retained inside the files |
| Five epubBooks Classics editions | same | © epubBooks; their cover artwork is used alongside their editions |
| Two Kafka translations (*Metamorphosis*, *The Trial*) | same | Copyrighted, as the notice inside each file says |
| *Forest* by Lajos Csordák, on Emerson's *Nature* | cover tile | Public-domain painting, digital copy from Rawpixel's free collection |
| wasm-bindgen 0.2.130 | Rust build dependency | MIT or Apache-2.0, at the crate author's choice |
| EPUB, Project Gutenberg, epubBooks, model author names and marks | throughout | Remain the property of their owners. This reader is independent and not affiliated with, endorsed by or sponsored by any of them |
| Social preview photograph (Andros, 2026) | page metadata and structured data | © 2026 Alexander Kyriakou, a personal photograph under the site's terms. Excluded from the CC BY 4.0 grant above |

## Reuse and distribution

Include the full CPAL text and this project document with redistributed covered source code, and retain the required Exhibit A notices in covered source files. Follow CPAL's applicable source-availability and modification-record requirements, including its Section 15 provisions for external deployment. Preserve third-party license notices and the attribution required for any reused CC BY 4.0 material.

Nothing here overrides the terms of a distribution channel or of a text's own rights. Re-hosting the EPUB files this reader serves means re-hosting somebody else's editions as well; the seventeen public-domain texts travel with Gutenberg's notices, and the seven that carry a copyright notice are there to be read on the page, not to be redistributed from it.

Reading a public-domain text and reusing a particular publisher's edition of it are different things: the text is free, the editing, the covers and the packaging are not automatically.

The licenses govern the licensed material; this document does not add restrictions to them. The project and attribution links do not imply endorsement of adaptations.
