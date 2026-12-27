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
  const base = "/assets/games/beetleju/assets/sprites/action/atlas";
  let manifest, image, pending;
  async function loadAtlas() {
    const png = new Image();
    png.src = base + ".webp?v=1";
    const [json] = await Promise.all([
      fetch(base + ".json?v=10").then((response) => {
        if (!response.ok) throw new Error("Failed to load action sprite metadata");
        return response.json();
      }),
      png.decode()
    ]);
    manifest = json;
    image = png;
  }
  function sequence(key, dir) {
    const poses = manifest?.sequences[key];
    return poses?.[dir] ?? poses?.default ?? poses?.right;
  }
  function playerSequence(state, airborne) {
    return manifest?.player[airborne ? "air" : "ground"][state] ?? null;
  }
  function actorSequence(type, state) {
    return manifest?.actors[type]?.states[state] ?? null;
  }
  function draw(ctx, key, frameIndex, cx, bottom, dir) {
    const frames = sequence(key, dir);
    if (!frames?.length) return false;
    const index = Math.max(0, Math.floor(frameIndex)) % frames.length;
    const [x, y, w, h, dx, dy] = manifest.frames[frames[index]];
    const left = Math.round(cx + dx), top = Math.round(bottom + dy);
    const view = ctx.bjViewport;
    if (view && (left + w <= 0 || top + h <= 0 || left >= view.width || top >= view.height)) return true;
    if (ctx.bjCubic) {
      const [page, u, v] = ctx.bjCubic.action[frames[index]];
      ctx.drawImage(ctx.bjCubic.pages[page], u, v, w * ctx.bjCubic.scale, h * ctx.bjCubic.scale, left, top, w, h);
    } else ctx.drawImage(image, x, y, w, h, left, top, w, h);
    return true;
  }
  function drawSequence(ctx, sheet, row, frameIndex, cx, bottom) {
    if (!row) return false;
    const index = Math.max(0, Math.floor(frameIndex)) % row.frames.length;
    return draw(ctx, sheet, row.frames[index], cx, bottom);
  }
  const stride = [4, 5, 6, 8];
  function drawStride(ctx, ju, dir, cx, bottom) {
    const sidePush = ju.state === "push" && (dir === 0 || dir === 2);
    const state = sidePush ? dir === 0 ? 10 : 11 : ju.moving ? stride[dir] : dir;
    const airborne = ju.state === "air" || ju.supported === false;
    return window.BJArt.drawPlayer(ctx, state, airborne, Math.floor(ju.poseT / ju.frameMs), cx, bottom);
  }
  window.BJArt = {
    load() {
      return pending ??= loadAtlas();
    },
    cubicSource: () => ({ image, frames: manifest.frames }),
    count(key, dir) {
      return sequence(key, dir)?.length ?? 0;
    },
    draw,
    drawStride,
    playerSequence,
    actorSequence,
    drawPlayer(ctx, state, airborne, frameIndex, cx, bottom) {
      return drawSequence(ctx, manifest?.player.sheet, playerSequence(state, airborne), frameIndex, cx, bottom);
    },
    drawActor(ctx, type, state, frameIndex, cx, bottom) {
      return drawSequence(ctx, manifest?.actors[type]?.sheet, actorSequence(type, state), frameIndex, cx, bottom);
    }
  };
})();
