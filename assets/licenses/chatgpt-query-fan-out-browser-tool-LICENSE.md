# Query Fan-Out Extractor for ChatGPT — licenses and attribution

**Original developer:** Alexander Kyriakou  
**Original project:** https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool  
**Build pages:** [Chrome](https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool/chrome), [Firefox](https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool/firefox)  
**Copyright:** © 2026 Alexander Kyriakou

## Scope

The original **software code** developed for this extension — in both the Chrome (side panel) and Firefox (sidebar) builds: the content scripts that read the ChatGPT response stream, the on-demand conversation reader, the background service worker or background scripts, the side panel and full-tab report page incl. their dedicated HTML, CSS and JavaScript, the shared library, the icon artwork, and the project's build and packaging tools — is made available under the **Common Public Attribution License Version 1.0 (CPAL-1.0)**, subject to the completed project-specific attribution information below.

The **original prose, page design and creative styling, diagrams, illustrations, and the screen recordings** presented on the three landing pages are separately made available under **Creative Commons Attribution 4.0 International (CC BY 4.0)**, to the extent they are owned by Alexander Kyriakou and are not separately marked otherwise. CSS code used to implement the interface is treated as software under CPAL-1.0; independently copyrightable visual design and expressive elements are covered by CC BY 4.0. Where a reused component contains both software and creative material, both applicable licenses may need to be respected.

These grants apply **only to this extension and its specifically identified assets**, not to unrelated parts of alexanderkyriakou.eu or its repository. Shared website assets are included only when expressly identified as part of this project.

**Not relicensed here:**

- The Commissioner typeface (SIL Open Font License 1.1) and the Matita icon set (MIT), both bundled with their own license texts. See Third-party material below.
- The Bing and ChatGPT logos and names, and the ChatGPT, OpenAI, Google, Chrome, Mozilla and Firefox marks, which remain the property of their owners and are used to identify the services the extension works with.
- The photograph credited on the landing pages, which is third-party material.
- The ChatGPT conversations, prompts, queries, links and other content the extension records. That material belongs to whoever it belongs to; the extension claims no rights in it, and nothing here grants rights to it.

**Data handling is not covered by this document.** How each build handles user data is described in its own policy: [Chrome build policy](https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool/chrome/policy) and [Firefox build policy](https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool/firefox/policy).

## Software — CPAL-1.0

The full [Common Public Attribution License 1.0](CPAL-1-0.txt) applies to the original software identified above. The completed exhibits below supply this project's source notice and attribution information. No alternative software license is offered by the Initial Developer; this does not alter permissions CPAL itself grants.

### Exhibit A

```text
The contents of this file are subject to the Common Public Attribution License Version 1.0 (the "License"); you may not use this file except in compliance with the License. You may obtain a copy of the License at https://alexanderkyriakou.eu/assets/licenses/CPAL-1-0.txt. The License is based on the Mozilla Public License Version 1.1 but Sections 14 and 15 have been added to cover use of software over a computer network and provide for limited attribution for the Original Developer. In addition, Exhibit A has been modified to be consistent with Exhibit B.

Software distributed under the License is distributed on an "AS IS" basis, WITHOUT WARRANTY OF ANY KIND, either express or implied. See the License for the specific language governing rights and limitations under the License.

The Original Code is the Query Fan-Out Extractor for ChatGPT, comprising the Chrome side panel build and the Firefox sidebar build, including the content scripts that read the ChatGPT response stream and stored conversation data, the background service worker or background scripts, the side panel and full-tab report page including their dedicated HTML, CSS and JavaScript, the shared library, the icon artwork, and the project's build and packaging tools, originally published at https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool.

The Original Developer is not the Initial Developer and is __________. If left blank, the Original Developer is the Initial Developer.

The Initial Developer of the Original Code is Alexander Kyriakou. All portions of the code written by Alexander Kyriakou are Copyright (c) 2026 Alexander Kyriakou. All Rights Reserved.

Contributor ______________________.

No alternative license is offered by the Initial Developer for the Original Code under this source notice.
```

### Exhibit B

```text
Attribution Copyright Notice: Copyright (c) 2026 Alexander Kyriakou.
Attribution Phrase (not exceeding 10 words): Based on the Query Fan-Out Extractor by Alexander Kyriakou
Attribution URL: https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool
Graphic Image as provided in the Covered Code, if any: None.
Display of Attribution Information is required in Larger Works which are defined in the CPAL as a work which combines Covered Code or portions thereof with code not governed by the terms of the CPAL.
```

Where Section 14 applies, display the attribution prominently in the graphical interface when the application is launched or a session starts, including in Larger Works as selected above. For an extension, the side panel or report page is the graphical interface; that display obligation does not apply where access creates no graphical interface. CPAL does not categorically require a permanent clickable backlink.

## Creative material — CC BY 4.0

The original creative material identified in the Scope section is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); see the [full legal code](https://creativecommons.org/licenses/by/4.0/legalcode).

Give appropriate credit to Alexander Kyriakou, retain applicable supplied notices, link to the original material and the license, and indicate changes. Attribution must not imply endorsement.

Suggested credit: © 2026 Alexander Kyriakou · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · [Source](https://alexanderkyriakou.eu/ak/chatgpt-query-fan-out-browser-tool). Add a note if modified.

This covers the landing pages at the project URL, including their text, layout, diagrams, illustrations and the recordings of the extension. It does not cover the screenshots' underlying ChatGPT conversation content, nor the third-party material listed below.

## Third-party material

| Item | Where | Terms |
| --- | --- | --- |
| Commissioner typeface, three woff2 weights | `assets/fonts/`, shipped in both builds | SIL Open Font License 1.1, notice bundled as `Commissioner-OFL.txt` |
| Matita icon set 0.6.0, twelve SVGs | `assets/icons/matita/` | MIT, notice bundled as `icons/matita/MATITA-LICENSE.txt` |
| Bing logo, ChatGPT logo | `assets/icons/` | Trademarks of their owners, used to label the services they point to. No license is granted or implied. |
| ChatGPT, OpenAI, Google, Chrome, Mozilla and Firefox marks | Names and descriptions throughout | Remain the property of their owners. This project is independent and not affiliated with, endorsed by or sponsored by any of them. |
| Photograph credited on the landing pages (social preview image) | Landing page metadata and structured data | Third-party, © the credited photographer, used with credit. Excluded from the CC BY 4.0 grant above. |

## Reuse and distribution

Include the full CPAL text and this project document with redistributed covered source code, and retain the required Exhibit A notices in covered source files. Follow CPAL's applicable source-availability and modification-record requirements, including its Section 15 provisions for external deployment. Preserve third-party license notices and the attribution required for any reused CC BY 4.0 material.

Nothing here overrides the terms of a distribution channel. Builds published through the Chrome Web Store or addons.mozilla.org remain subject to those services' terms, and their review requirements.

Reuse of the underlying subject matter — search queries, search results, publication dates, page titles, link targets or other facts — is not equivalent to copying copyrighted implementation or expressive content.

The licenses govern the licensed material; this document does not add restrictions to them. The project and attribution links do not imply endorsement of adaptations.
