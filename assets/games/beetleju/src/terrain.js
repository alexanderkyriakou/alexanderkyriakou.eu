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
(() => {
  "use strict";
  const base = "/assets/games/beetleju/assets/sprites/terrain/";
  const pitch = 80;
  const layers = ["b0", "b1", "b2", "b3"];
  let tiles, sources, scaledCave;
  async function load() {
    const res = await fetch(base + "index.json?v=1");
    if (!res.ok) throw new Error("Terrain index failed to load (" + res.status + ")");
    const atlas = await res.json();
    sources = [];
    const sheets = await Promise.all(atlas.sheets.map(async (sheet, sheetId) => {
      const image = new Image();
      image.src = base + sheet.file.replace(/\.png$/, ".webp");
      sources[sheetId] = { image, frames: sheet.frames };
      await image.decode();
      return sheet.frames.map(([x, y, w, h, hx, hy], id) => ({ image, sheetId, id, x, y, w, h, hx, hy }));
    }));
    tiles = atlas.tiles.map((t) => t && {
      frames: t.indices.map((i) => sheets[t.sheet][i]),
      ms: Math.max(60, t.ms)
    });
  }
  function drawTorchLight(ctx, x, y) {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, 155);
    glow.addColorStop(0, "rgba(255,35,0,0.10)");
    glow.addColorStop(0.4, "rgba(255,35,0,0.085)");
    glow.addColorStop(1, "rgba(255,35,0,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(x - 155, y - 155, 310, 310);
  }
  function render(ctx, state) {
    const { level, cam, animT } = state;
    const { width, height } = state.viewport || ctx.bjCubic || ctx.canvas;
    const cx = Math.round(cam.x), cy = Math.round(cam.y);
    const bg = state.images.get("spr:cave");
    const farX = Math.round(cam.x * 0.35) - 1, farY = Math.round(cam.y * 0.35) - 1;
    if (bg?.width && bg.height) {
      const scale = ctx.bjCubic?.scale || 1;
      if (scale === 1) scaledCave = null;
      else if (scaledCave?.width !== bg.width * scale) {
        scaledCave = document.createElement("canvas");
        scaledCave.width = bg.width * scale;
        scaledCave.height = bg.height * scale;
        scaledCave.getContext("2d").drawImage(bg, 0, 0, scaledCave.width, scaledCave.height);
      }
      const startX = -(farX % bg.width + bg.width) % bg.width;
      const startY = -(farY % bg.height + bg.height) % bg.height;
      for (let y = startY; y < height; y += bg.height) {
        for (let x = startX; x < width; x += bg.width) {
          if (scaledCave) ctx.drawImage(scaledCave, x, y, bg.width, bg.height);
          else ctx.drawImage(bg, x, y);
        }
      }
    } else {
      ctx.save();
      ctx.translate(-farX, -farY);
      ctx.fillStyle = "#17171b";
      ctx.fillRect(farX, farY, width, height);
      ctx.restore();
    }
    ctx.save();
    ctx.translate(-cx, -cy);
    const left = Math.max(0, Math.floor(cx / pitch) - 2);
    const right = Math.min(level.W, Math.ceil((cx + width) / pitch) + 2);
    const top = Math.max(0, Math.floor(cy / pitch) - 2);
    const bottom = Math.min(level.H, Math.ceil((cy + height) / pitch) + 2);
    const lights = [];
    for (let layer = 0; layer < layers.length; ++layer) {
      const key = layers[layer];
      const back = layer < 2;
      for (let y = bottom - 1; y >= top; --y) {
        for (let x = left; x < right; ++x) {
          const c = level.cells[y * level.W + x];
          if (layer === 2 && (c.dug || c === state.digCell)) continue;
          const value = c[key];
          if (value === 255) continue;
          const tile = tiles[value];
          if (!tile) continue;
          const z = c.b4 === 255 ? -1 : 0;
          const px = x * pitch + (back ? 20 : 0) + z * 4;
          const py = y * pitch + (back ? 10 : 20) + z * 2;
          const frames = tile.frames;
          const f = frames.length === 1 ? frames[0] : frames[(Math.floor(animT / tile.ms) + x + y) % frames.length];
          if (value === 56 || value === 69) lights.push([px + 39, py + 16]);
          const leftEdge = px - f.hx, topEdge = py - f.hy;
          if (leftEdge >= cx + width || leftEdge + f.w <= cx || topEdge >= cy + height || topEdge + f.h <= cy) continue;
          if (ctx.bjCubic) {
            const [page, u, v] = ctx.bjCubic.terrain[f.sheetId][f.id];
            ctx.drawImage(ctx.bjCubic.pages[page], u, v, ctx.bjCubic.scale * f.w, ctx.bjCubic.scale * f.h, leftEdge, topEdge, f.w, f.h);
          } else ctx.drawImage(f.image, f.x, f.y, f.w, f.h, leftEdge, topEdge, f.w, f.h);
        }
      }
    }
    ctx.globalCompositeOperation = "lighter";
    for (const [x, y] of lights) drawTorchLight(ctx, x, y);
    ctx.restore();
  }
  function drawBrick(ctx) {
    const { image, x, y, w, h } = tiles[1].frames[0];
    ctx.drawImage(image, x, y, w, h, 2, 4, 84, 82);
  }
  window.BJTerrain = { load, render, drawBrick, cubicSources: () => sources };
})();
