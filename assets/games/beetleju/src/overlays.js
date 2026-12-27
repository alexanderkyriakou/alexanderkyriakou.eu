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
  var PITCH_X = 80, PITCH_Y = 80;
  var B3_TORCH = 56, B3_BRACKET = 57, B3_DOOR = 61;
  var DEFAULT_ASSET_BASE = "/assets/games/beetleju/assets/";
  var DEFAULT_DRAW_OFFSET = { x: -3, y: 20 };
  var BRACKET_FRAME = "SpriteCellObj1_f7";
  var TORCH_FALLBACK_FRAME = "SpriteCellObj1_f18";
  var S = {
    manifest: null,
    images: new Map(),
    overlays: [],
    level: null,
    animT: 0,
    drawOffset: DEFAULT_DRAW_OFFSET,
    assetBase: DEFAULT_ASSET_BASE,
    torchSeq: [],
    torchFrameMs: 100,
    doorFrame: "SpriteCellObj2_f18",
    loaded: false,
    loading: null,
    error: null
  };
  function loadImage(src) {
    return new Promise(function(res) {
      var im = new Image();
      im.onload = function() {
        res(im);
      };
      im.onerror = function() {
        console.warn("BJOverlays: img fail", src);
        res(null);
      };
      im.src = src;
    });
  }
  function loadAssets() {
    if (S.loading) return S.loading;
    S.loading = fetch(S.assetBase + "sprites/overlays/manifest.json").then(function(r) {
      return r.json();
    }).then(function(man) {
      S.manifest = man;
      if (man.torchFrameMs) S.torchFrameMs = man.torchFrameMs;
      if (man.torchAnim && man.torchAnim.length) S.torchSeq = man.torchAnim;
      if (man.doorDefault) S.doorFrame = man.doorDefault;
      var jobs = Object.keys(man.frames || {}).map(function(name) {
        var f = man.frames[name];
        return loadImage(S.assetBase + "sprites/overlays/" + f.file).then(function(im) {
          if (im) S.images.set(name, im);
        });
      });
      return Promise.all(jobs);
    }).then(function() {
      S.loaded = true;
    }).catch(function(e) {
      S.error = String(e && e.message || e);
      console.warn("BJOverlays: load failed", e);
    });
    return S.loading;
  }
  function init(level, opts) {
    opts = opts || {};
    if (opts.assetBase) S.assetBase = opts.assetBase;
    if (opts.drawOffset) S.drawOffset = opts.drawOffset;
    else if (window.__bj && window.__bj.drawOffset) S.drawOffset = window.__bj.drawOffset;
    S.level = level || null;
    S.animT = 0;
    S.overlays = [];
    if (level && level.cells && level.W) {
      for (var i = 0; i < level.cells.length; i++) {
        var c = level.cells[i];
        if (!c) continue;
        var b3 = c.b3;
        if (b3 === B3_TORCH || b3 === B3_BRACKET || b3 === B3_DOOR) {
          S.overlays.push({ x: i % level.W, y: Math.floor(i / level.W), b3 });
        }
      }
      S.overlays.sort(function(a, b) {
        return b.y - a.y || a.x - b.x;
      });
    }
    return loadAssets();
  }
  function update(dt) {
    S.animT += dt;
  }
  function frameFor(o) {
    if (o.b3 === B3_DOOR) return S.doorFrame;
    if (o.b3 === B3_BRACKET) return BRACKET_FRAME;
    var seq = S.torchSeq;
    if (!seq.length) return TORCH_FALLBACK_FRAME;
    var fi = Math.floor(S.animT / S.torchFrameMs) % seq.length;
    return seq[fi];
  }
  function drawAt(ctx, b3, bx, by) {
    if (!S.loaded || !S.manifest) return false;
    var name = frameFor({ b3 });
    var im = S.images.get(name);
    var meta = S.manifest.frames && S.manifest.frames[name];
    if (!im || !meta) return false;
    var px = Math.round(bx - meta.hotspot[0]);
    var py = Math.round(by - meta.hotspot[1]);
    var W = ctx.canvas.width, H = ctx.canvas.height;
    if (px >= W || py >= H || px + im.width <= 0 || py + im.height <= 0) return false;
    ctx.drawImage(im, px, py);
    return true;
  }
  function render(ctx, cam) {
    if (!S.loaded || !S.level || !cam) return;
    for (var i = 0; i < S.overlays.length; i++) {
      var o = S.overlays[i];
      var bx = o.x * PITCH_X - cam.x + S.drawOffset.x;
      var by = o.y * PITCH_Y - cam.y + S.drawOffset.y;
      drawAt(ctx, o.b3, bx, by);
    }
  }
  function drawCell(ctx, cell, bx, by) {
    if (!cell) return false;
    var b3 = cell.b3;
    if (b3 !== B3_TORCH && b3 !== B3_BRACKET && b3 !== B3_DOOR) return false;
    return drawAt(ctx, b3, bx, by);
  }
  window.BJOverlays = {
    init,
    update,
    render,
    drawCell,
    state: S,
    B3: { TORCH: B3_TORCH, BRACKET: B3_BRACKET, DOOR: B3_DOOR },
    overlayCount: function() {
      return S.overlays.length;
    },
    overlayList: function() {
      return S.overlays.map(function(o) {
        return [o.x, o.y, o.b3];
      });
    }
  };
})();
