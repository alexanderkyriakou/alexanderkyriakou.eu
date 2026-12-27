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
  const base = "/assets/games/beetleju/assets/";
  let art, loading;
  async function image(path) {
    const img = new Image();
    img.src = base + path;
    await img.decode();
    return img;
  }
  async function font(normal, selected = normal) {
    const [sheet, highlight, response] = await Promise.all([
      image("ui/" + normal + ".png"),
      image("ui/" + selected + ".png"),
      fetch(base + "ui/" + normal + ".fnt")
    ]);
    if (!response.ok) throw new Error("Missing score font " + normal);
    const data = new DataView(await response.arrayBuffer());
    const glyphs = new Map([[" ", { advance: data.getUint8(11) }]]);
    for (let c = data.getUint8(8), p = 16; c <= data.getUint8(9); c++, p += 14) {
      glyphs.set(String.fromCharCode(c), {
        w: data.getUint8(p),
        h: data.getUint8(p + 1),
        dx: data.getInt8(p + 3),
        dy: data.getInt8(p + 5),
        advance: data.getUint8(p + 7),
        sx: data.getUint16(p + 10, true),
        sy: data.getUint16(p + 12, true)
      });
    }
    return { sheet, highlight, glyphs };
  }
  async function prepare() {
    const [bg, logo, panel, hint, button, large, small, history] = await Promise.all([
      image("cave-bg.jpg"),
      image("ui/menu/logo.webp"),
      image("ui/menu/panel.webp"),
      image("ui/menu/hint.webp"),
      image("ui/menu/back-to-main.png"),
      font("MenuFontNrm", "MenuFontSel"),
      font("MenuFontText", "MenuFontTextSel"),
      font("GameScrFontHist").catch(() => null)
    ]);
    art = { bg, logo, panel, hint, button, large, small, history: history || large };
  }
  function load() {
    return loading || (loading = prepare());
  }
  function label(ctx, face, text, x, baseline, selected = true, right = false, max = Infinity, cursor = -1) {
    const sheet = selected ? face.highlight : face.sheet;
    const glyphs = Array.from(String(text), (ch) => face.glyphs.get(ch) || face.glyphs.get("?"));
    const width = glyphs.reduce((n, g) => n + g.advance, 0);
    const scale = width > max ? max / width : 1;
    if (right) x -= Math.min(max, width);
    ctx.save();
    ctx.translate(x, baseline);
    ctx.scale(scale, 1);
    let pen = 0;
    for (const g of glyphs) {
      if (cursor-- === 0) ctx.fillRect(pen, 2, 9, 2);
      if (g.w && g.h) ctx.drawImage(
        sheet,
        g.sx,
        g.sy,
        g.w,
        g.h,
        pen + g.dx,
        g.dy - g.h,
        g.w,
        g.h
      );
      pen += g.advance;
    }
    if (cursor === 0) ctx.fillRect(pen, 2, 9, 2);
    ctx.restore();
    return x + Math.min(max, width);
  }
  function draw(ctx, rows, editingIndex = -1, cursor = 0, shareable = false, assisted = false, hover = "") {
    if (!art) return false;
    const editing = editingIndex >= 0;
    const { bg, logo, panel, hint, button, large, small } = art;
    const now = performance.now();
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const x = (-138 - Math.floor(now / 50)) % bg.width;
    const y = (68 + Math.floor(now / 100)) % bg.height - bg.height;
    for (let i = x; i < 800; i += bg.width) {
      for (let j = y; j < 600; j += bg.height) ctx.drawImage(bg, i, j);
    }
    ctx.drawImage(logo, 31, 26);
    ctx.drawImage(panel, 144, 0, 197, 50, 426, 113, 197, 50);
    label(ctx, large, "high scores", 446, 150);
    ctx.fillStyle = "#d6c578";
    ctx.beginPath();
    ctx.roundRect(336, 163, 405, 284, 27);
    ctx.fill();
    ctx.fillStyle = "#cc0000";
    ctx.beginPath();
    ctx.roundRect(339, 166, 399, 278, 24);
    ctx.fill();
    rows.slice(0, 6).forEach((row, i) => {
      const selected = !editing || i === editingIndex;
      const baseline = 207 + 40 * i;
      ctx.fillStyle = "#ffffb3";
      const blink = i === editingIndex && Math.floor(now / 500) % 2 === 0;
      label(ctx, large, row.name || "", 360, baseline, selected, false, 220, blink ? cursor : -1);
      label(ctx, large, row.score, 717, baseline - 3, selected, true, 128);
      label(ctx, small, row.pack || "Classic pack", 717, baseline + 11, selected, true, 128);
    });
    const hot = hover === (editing ? "save" : "back");
    ctx.drawImage(button, 0, hot ? 43 : 0, 256, 43, 50, editing ? 190 : 365, 256, 43);
    if (editing) {
      ctx.fillStyle = hot ? "#cc0000" : "#840000";
      ctx.fillRect(73, 197, 173, 23);
      label(ctx, large, "save score", 80, 216, hot);
    } else if (shareable) {
      ctx.drawImage(button, 0, hover === "share" ? 43 : 0, 256, 43, 50, 299, 256, 43);
      ctx.fillStyle = hover === "share" ? "#cc0000" : "#840000";
      ctx.fillRect(73, 306, 179, 23);
      label(ctx, large, "share score", 80, 325, hover === "share");
    }
    ctx.drawImage(hint, 167, 554);
    const tip = editing ? "save your score (enter)" : assisted ? "unranked - score not saved" : shareable ? "share (S)   back (Esc)" : "back to main menu (escape)";
    label(ctx, large, tip, 190, 588, true, false, 413);
    label(ctx, small, "unofficial browser port", 794, 15, true, true);
    label(ctx, small, "v1.7", 794, 595, true, true);
    ctx.restore();
    return true;
  }
  function story(ctx, text) {
    const { history, small } = art;
    ctx.clearRect(0, 0, 800, 600);
    const { manifest, images } = window.BJGameEnd.state;
    for (let i = 7; i <= 15; i++) {
      const part = manifest.frames["ge_f" + String(i).padStart(2, "0")];
      const image2 = images.get(part.file);
      if (image2) ctx.drawImage(image2, part.drawX, part.drawY);
    }
    text.split("\n").forEach((line, i) => {
      let width = 0;
      for (const ch of line) width += history.glyphs.get(ch)?.advance ?? 0;
      label(ctx, history, line, 575 - Math.floor(Math.min(436, width) / 2), 89 + i * 28, true, false, 436);
    });
    label(ctx, small, "unofficial browser port", 794, 15, true, true);
    label(ctx, small, "v1.7", 794, 595, true, true);
  }
  function share(canvas, shot, pack, score, site) {
    const { bg, logo } = art;
    canvas.width = shot ? 1200 : 800;
    canvas.height = shot ? 600 : 420;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = ctx.createPattern(bg, "repeat");
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (shot) ctx.drawImage(shot, 0, 0, 800, 600);
    ctx.translate(shot ? 1e3 : 400, canvas.height / 2);
    ctx.drawImage(logo, -170, -188, 340, 340 * logo.height / logo.width);
    ctx.strokeStyle = "#d6c578";
    ctx.lineWidth = 4;
    ctx.fillStyle = "#b00";
    ctx.beginPath();
    ctx.roundRect(-174, -32, 348, 148, 25);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#ffffb3";
    ctx.textAlign = "center";
    ctx.shadowColor = "#490800";
    ctx.shadowOffsetY = 3;
    ctx.font = '24px "Beetle Menu", sans-serif';
    ctx.fillText(pack, 0, 9);
    ctx.font = '52px "Beetle Menu", sans-serif';
    ctx.fillText(score, 0, 80, 305);
    ctx.font = "bold 18px system-ui, sans-serif";
    ctx.fillText(site, 0, 163, 365);
  }
  window.BJScoreArt = { load, draw, story, share };
})();
