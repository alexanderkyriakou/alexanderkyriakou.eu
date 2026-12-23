/*
 * License notice for the original open-in-reader handoff script, shared by the EPUB reader's supporting pages.
 *
 * The contents of this file are subject to the Common Public Attribution License Version 1.0 (the "License"); you may not use this file except in compliance with the License. You may obtain a copy of the License at https://alexanderkyriakou.eu/assets/licenses/CPAL-1-0.txt. The License is based on the Mozilla Public License Version 1.1 but Sections 14 and 15 have been added to cover use of software over a computer network and provide for limited attribution for the Original Developer. In addition, Exhibit A has been modified to be consistent with Exhibit B.
 *
 * Software distributed under the License is distributed on an "AS IS" basis, WITHOUT WARRANTY OF ANY KIND, either express or implied. See the License for the specific language governing rights and limitations under the License.
 *
 * The Original Code is the open-in-reader handoff script authored by Alexander Kyriakou, part of the EPUB reader and shared by its supporting pages (the chapter re-cutter, the cover setter and the MOBI to EPUB converter): it writes a finished EPUB into this origin's Cache Storage and opens the reader on it in a new tab, in assets/js/epub-reader/fix/open-in-reader.js, originally published at https://alexanderkyriakou.eu/ak/epub-reader.
 *
 * The Original Developer is not the Initial Developer and is __________. If left blank, the Original Developer is the Initial Developer.
 *
 * The Initial Developer of the Original Code is Alexander Kyriakou. All portions of the code written by Alexander Kyriakou are Copyright (c) 2026 Alexander Kyriakou. All Rights Reserved.
 *
 * Contributor ______________________.
 *
 * No alternative license is offered by the Initial Developer for the Original Code under this source notice.
 *
 * Project scope and attribution: https://alexanderkyriakou.eu/assets/licenses/epub-reader-LICENSE.md
 * SPDX-License-Identifier: CPAL-1.0
 */

(() => {
  "use strict";

  function canHandOff() {
    return typeof caches !== "undefined";
  }

  function escapeHtml(value) {
    return String(value).replace(
      /[&<>"']/g,
      (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch],
    );
  }

  function showOpeningPage(win, name) {
    try {
      win.document.write(
        "<!DOCTYPE html><html><head><meta charset=\"utf-8\"><title>Opening…</title><style>" +
          "body{font:16px/1.55 system-ui,-apple-system,sans-serif;background:#faf8f3;color:#2f2b24;display:grid;place-items:center;min-height:100vh;margin:0}" +
          ".card{text-align:center;max-width:36ch;padding:24px}" +
          ".spinner{width:30px;height:30px;margin:0 auto 16px;border:3px solid #e7e2d6;border-top-color:#1b3fa8;border-radius:50%;animation:oerspin .8s linear infinite}" +
          "@keyframes oerspin{to{transform:rotate(360deg)}}" +
          "p{margin:0;color:#6b655a}strong{color:#2f2b24;overflow-wrap:anywhere}" +
          "@media (prefers-reduced-motion:reduce){.spinner{animation:none}}" +
          "</style></head><body><div class=\"card\"><div class=\"spinner\"></div>" +
          "<p><strong>" + escapeHtml(name) + "</strong><br>Opening in the reader…<br>Large books take a few seconds to import.</p>" +
          "</div></body></html>",
      );
      win.document.close();
    } catch {

    }
  }

  async function open(bytes, name, win) {
    if (!canHandOff()) {
      throw new Error("This page cannot hand the book to the reader directly here. Serve it over http://, or use the download.");
    }

    if (win) showOpeningPage(win, name || "converted.epub");

    let cacheName = "";
    try {
      const response = await fetch("/sw.js", { cache: "no-store" });
      if (response.ok) {
        const match = (await response.text()).match(/BUILD_ID = "([^"]+)"/);
        if (match) cacheName = `oer-share-${match[1]}`;
      }
    } catch {

    }

    const existing = (await caches.keys()).filter((n) => n.startsWith("oer-share-"));
    if (!cacheName) cacheName = existing[0] || "oer-share-converter";
    await Promise.all(existing.filter((n) => n !== cacheName).map((n) => caches.delete(n)));

    const cache = await caches.open(cacheName);
    await cache.put(
      "/__oer-shared-epub",
      new Response(bytes, {
        headers: {
          "content-type": "application/epub+zip",

          "x-oer-filename": encodeURIComponent(name || "converted.epub"),
        },
      }),
    );

    const check = await cache.match("/__oer-shared-epub");
    const back = check ? await check.arrayBuffer() : null;
    if (!back || back.byteLength !== bytes.byteLength) {
      throw new Error("The book could not be handed to the reader. The handoff did not verify. Use the download instead.");
    }

    const target = "/ak/epub-reader?shared=1";
    if (win) {
      win.location.replace(target);
      return;
    }
    const opened = window.open(target, "_blank");
    if (!opened) {
      throw new Error("The reader tab was blocked by the browser. Allow popups for this page, or use the download.");
    }
  }

  window.OER_handoff = { canHandOff, open };
})();
