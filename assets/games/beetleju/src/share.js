/*
 * The contents of this file are subject to the Common Public Attribution License Version 1.0 (the "License"); you may not use this file except in compliance with the License. You may obtain a copy of the License at https://alexanderkyriakou.eu/assets/licenses/CPAL-1-0.txt. The License is based on the Mozilla Public License Version 1.1 but Sections 14 and 15 have been added to cover use of software over a computer network and provide for limited attribution for the Original Developer. In addition, Exhibit A has been modified to be consistent with Exhibit B.
 *
 * Software distributed under the License is distributed on an "AS IS" basis, WITHOUT WARRANTY OF ANY KIND, either express or implied. See the License for the specific language governing rights and limitations under the License.
 *
 * The Original Code is the original browser software for the unofficial Beetle Ju port by Alexander Kyriakou, including its JavaScript, CSS and dedicated HTML interface at https://alexanderkyriakou.eu/ak/beetle-ju and https://alexanderkyriakou.eu/ak/beetle-ju/dev. The Windows game and its assets are excluded.
 *
 * The Original Developer is not the Initial Developer and is __________. If left blank, the Original Developer is the Initial Developer.
 *
 * The Initial Developer of the Original Code is Alexander Kyriakou. All portions of the code written by Alexander Kyriakou are Copyright (c) 2026 Alexander Kyriakou. All Rights Reserved.
 *
 * Contributor ______________________.
 *
 * No alternative license is offered by the Initial Developer for the Original Code under this source notice.
 */
(function() {
  "use strict";
  const game = "https://alexanderkyriakou.eu/ak/beetle-ju";
  const byId = (id) => document.getElementById(id);
  const active = () => !!byId("bj-share")?.open;
  function snapshot() {
    const board = byId("board");
    if (!board) return null;
    const shot = document.createElement("canvas");
    shot.width = 800;
    shot.height = 600;
    shot.getContext("2d").drawImage(board, 0, 0, 800, 600);
    return shot;
  }
  function menu(entries) {
    byId("bj-menu-share")?.remove();
    if (!entries.length) return;
    const button = document.createElement("button");
    button.id = "bj-menu-share";
    button.type = "button";
    button.textContent = "share score";
    button.onclick = () => open(entries.slice(0, 6));
    byId("menu-scores").append(button);
  }
  function open(entries, shot) {
    if (active() || !entries.length) return;
    const dialog = document.createElement("dialog");
    dialog.id = "bj-share";
    dialog.setAttribute("aria-labelledby", "bj-share-title");
    dialog.innerHTML = `
      <header><h2 id="bj-share-title">Share score</h2><button autofocus>Close</button></header>
      <select aria-label="Score to share"></select>
      <canvas role="img"></canvas>
      <div class="bj-share-actions">
        <button data-native hidden>Share image</button>
        <a download="beetle-ju.png" hidden>Save PNG</a>
        <button data-image hidden>Copy image</button>
        <button data-link>Copy link</button>
      </div>
      <input aria-label="Game link" hidden readonly>
      <p>Save or copy the image to attach it to your post. Facebook opens with the game link only.</p>
      <nav aria-label="Share on social media"></nav>
      <output aria-live="polite"></output>`;
    const find = (selector) => dialog.querySelector(selector);
    const picker = find("select"), canvas = find("canvas"), output = find("output");
    const download = find("a"), native = find("[data-native]"), copy = find("[data-image]");
    const field = find("input");
    let revision = 0, url;
    entries.forEach((row, i) => picker.add(new Option(i + 1 + ". " + row.name + " · " + row.score)));
    picker.hidden = entries.length === 1;
    picker.onchange = show;
    find("header button").onclick = () => dialog.close();
    dialog.addEventListener("keydown", (e) => e.stopPropagation());
    dialog.addEventListener("close", () => {
      if (url) URL.revokeObjectURL(url);
      dialog.remove();
    });
    find("[data-link]").onclick = async () => {
      try {
        await navigator.clipboard.writeText(game);
        output.textContent = "Game link copied.";
      } catch {
        field.value = game;
        field.hidden = false;
        field.select();
        output.textContent = "Copy the selected link.";
      }
    };
    function show() {
      const current = ++revision;
      if (url) URL.revokeObjectURL(url);
      download.hidden = native.hidden = copy.hidden = true;
      output.textContent = "";
      const row = entries[picker.selectedIndex];
      const pack = row.pack === "Expert pack" ? row.pack : "Classic pack";
      const score = Math.max(0, Math.round(Number(row.score) || 0)).toLocaleString("en-US");
      const text = "I scored " + score + " points in Beetle Ju (" + pack + ")!";
      const message = text + " " + game;
      const nav = find("nav");
      nav.replaceChildren();
      for (const [label, base, query] of [
        ["X", "https://x.com/intent/tweet", { text, url: game }],
        ["Facebook", "https://www.facebook.com/sharer/sharer.php", { u: game }],
        ["WhatsApp", "https://wa.me/", { text: message }],
        ["Bluesky", "https://bsky.app/intent/compose", { text: message }]
      ]) {
        const link = document.createElement("a");
        link.textContent = label;
        link.href = base + "?" + new URLSearchParams(query);
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        nav.append(link);
      }
      canvas.setAttribute("aria-label", text);
      window.BJScoreArt.share(canvas, shot, pack, score, game.slice("https://".length));
      canvas.toBlob((blob) => {
        if (!dialog.open || revision !== current) return;
        if (!blob) {
          output.textContent = "Could not create the PNG. You can still share the game link.";
          return;
        }
        url = URL.createObjectURL(blob);
        download.href = url;
        download.hidden = false;
        if (navigator.clipboard?.write && window.ClipboardItem) {
          copy.hidden = false;
          copy.onclick = async () => {
            try {
              await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
              output.textContent = "Image copied.";
            } catch {
              output.textContent = "Could not copy the image. Use Save PNG.";
            }
          };
        }
        const data = { files: [new File([blob], download.download, { type: blob.type })], text, url: game };
        if (navigator.share && navigator.canShare?.(data)) {
          native.hidden = false;
          native.onclick = async () => {
            try {
              await navigator.share(data);
            } catch (err) {
              if (err.name !== "AbortError") output.textContent = "Could not share the image. Use Save PNG.";
            }
          };
        }
      }, "image/png");
    }
    byId("beetleju").append(dialog);
    dialog.showModal();
    show();
  }
  window.BJShare = { menu, open, active, snapshot };
})();
