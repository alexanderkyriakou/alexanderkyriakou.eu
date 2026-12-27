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
  var DEFAULT_BASE = "/assets/games/beetleju/assets/sprites/treasures/";
  var DEFAULT_PITCH = 80;
  var TYPE_INFO = {
    31: { seq: "gem_red", name: "red gem", value: 15 },
    32: { seq: "gem_green", name: "green gem", value: 15 },
    33: { seq: "gem_blue", name: "blue gem", value: 5 },
    34: { seq: "gem_orange", name: "orange gem", value: 5 },
    35: { seq: "coin_silver_1", name: "silver coin", value: 5 },
    36: { seq: "coin_bronze_3", name: "coin", value: 15 },
    37: { seq: "coin_gold_5", name: "coin", value: 25 },
    39: { seq: "gem_gold", name: "gold gem", value: 25 }
  };
  var KNOWN_OTHER = { 0: 1, 5: 1, 6: 1, 8: 1, 10: 1, 11: 1, 12: 1, 15: 1, 17: 1, 24: 1, 27: 1, 38: 1 };
  var state = {
    level: null,
    opts: null,
    items: [],
    effects: [],
    score: 0,
    animT: 0,
    callbacks: [],
    pickups: [],
    seenTypes: {},
    unknownTypes: {},
    manifest: null,
    images: {},
    debrisImages: {},
    loading: false,
    ready: false,
    loadError: null
  };
  function nowMs() {
    return typeof performance !== "undefined" && performance.now ? performance.now() : Date.now();
  }
  function loadImage(src) {
    return new Promise(function(res) {
      var im = new Image();
      im.onload = function() {
        res(im);
      };
      im.onerror = function() {
        console.warn("BJEntities: img fail", src);
        res(null);
      };
      im.src = src;
    });
  }
  let assets;
  async function loadAssets() {
    const base = state.opts.basePath || DEFAULT_BASE;
    if (assets?.base === base) {
      if (state.ready) state.opts.onReady?.();
      return;
    }
    const current = assets = { base };
    state.loading = true;
    state.ready = false;
    state.loadError = null;
    state.manifest = null;
    state.images = {};
    state.debrisImages = {};
    try {
      const response = await fetch(base + "manifest.json");
      if (!response.ok) throw new Error("HTTP " + response.status);
      const manifest = await response.json();
      if (assets !== current) return;
      state.manifest = manifest;
      let incomplete = false;
      async function sequence(target, name, info) {
        const frames = await Promise.all((info.frames || []).map((f) => loadImage(base + f)));
        target[name] = frames.filter(Boolean);
        if (target[name].length !== frames.length) incomplete = true;
      }
      await Promise.all([
        ...Object.entries(manifest.sequences || {}).map(([k, v]) => sequence(state.images, k, v)),
        ...Object.entries(manifest.debris || {}).map(([k, v]) => sequence(state.debrisImages, k, v))
      ]);
      if (assets !== current) return;
      state.ready = true;
      if (incomplete) assets = null;
    } catch (e) {
      if (assets !== current) return;
      assets = null;
      state.loadError = String(e && e.message || e);
      console.warn("BJEntities: treasure art unavailable, pickups still work", e);
    }
    state.loading = false;
    state.opts.onReady?.();
  }
  function init(level, opts) {
    opts = opts || {};
    state.level = level || null;
    state.opts = opts;
    state.items = [];
    state.effects = [];
    state.score = 0;
    state.animT = 0;
    state.pickups = [];
    state.seenTypes = {};
    state.unknownTypes = {};
    state.callbacks = [];
    if (typeof opts.onPickup === "function") onPickup(opts.onPickup);
    var pitch = opts.pitch || DEFAULT_PITCH;
    var values = opts.values || {};
    if (level && level.entities) {
      for (var i = 0; i < level.entities.length; i++) {
        var e = level.entities[i];
        var t = e.type;
        state.seenTypes[t] = (state.seenTypes[t] || 0) + 1;
        var info = TYPE_INFO[t];
        if (!info) {
          if (t >= 30 && t <= 45 && !KNOWN_OTHER[t]) {
            state.unknownTypes[t] = (state.unknownTypes[t] || 0) + 1;
          }
          continue;
        }
        state.items.push({
          type: t,
          x: e.x,
          y: e.y,
          value: typeof values[t] === "number" ? values[t] : info.value,
          seq: info.seq,
          name: info.name,
          alive: true,
          entity: e,
          phase: opts.syncRotation === false ? Math.floor(Math.random() * 1e3) : 0
        });
      }
    }
    var unknownList = Object.keys(state.unknownTypes);
    if (unknownList.length) {
      console.info(
        "BJEntities: unknown/unmapped entity types skipped:",
        unknownList.map(function(t2) {
          return t2 + " x" + state.unknownTypes[t2];
        }).join(", ")
      );
      if (typeof opts.onUnknown === "function") opts.onUnknown(state.unknownTypes);
    }
    loadAssets();
  }
  function juObject() {
    var o = state.opts || {};
    if (typeof o.getJu === "function") return o.getJu();
    return o.ju || null;
  }
  function juCells() {
    var ju = juObject();
    if (!ju) return [];
    var pitch = state.opts && state.opts.pitch || DEFAULT_PITCH;
    var cells = [];
    if (typeof ju.px === "number" && typeof ju.py === "number") {
      cells.push({ x: Math.round(ju.px / pitch), y: Math.round(ju.py / pitch) });
    } else if (typeof ju.gx === "number" && typeof ju.gy === "number") {
      cells.push({ x: ju.gx, y: ju.gy });
    } else if (typeof ju.x === "number" && typeof ju.y === "number") {
      cells.push({ x: ju.x, y: ju.y });
    }
    if (ju.moving && typeof ju.tx === "number" && typeof ju.ty === "number") {
      cells.push({ x: ju.tx, y: ju.ty });
    }
    return cells;
  }
  function spawnDust(cx, cy, eff) {
    var n = eff.dustCount;
    for (var i = 0; i < n; i++) {
      var ang = Math.random() * Math.PI * 2;
      var spd = eff.dustSpeedMin + Math.random() * (eff.dustSpeedMax - eff.dustSpeedMin);
      state.effects.push({
        kind: "dust",
        x: cx + (Math.random() - 0.5) * eff.dustSpreadX,
        y: cy + (Math.random() - 0.5) * eff.dustSpreadY,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * 0.6 - eff.dustUpBias,
        size: eff.dustSizeMin + Math.random() * (eff.dustSizeMax - eff.dustSizeMin),
        color: eff.dustColors[Math.random() * eff.dustColors.length | 0],
        life: eff.dustLifeMin + Math.random() * (eff.dustLifeMax - eff.dustLifeMin),
        maxLife: 0
      });
      var p = state.effects[state.effects.length - 1];
      p.maxLife = p.life;
    }
  }
  function spawnNumber(cx, cy, value, eff) {
    state.effects.push({
      kind: "number",
      x: cx,
      y: cy,
      text: String(value),
      life: eff.numberLife,
      maxLife: eff.numberLife,
      rise: eff.numberRise
    });
  }
  function spawnDebris(item, cx, cy) {
    var man = state.manifest;
    if (!man || !man.seqDebris) return;
    var dname = man.seqDebris[item.seq];
    var frames = state.debrisImages[dname];
    if (!frames || !frames.length) return;
    var info = (man.debris || {})[dname] || {};
    state.effects.push({
      kind: "debris",
      x: cx,
      y: cy,
      frames,
      frameMs: info.frameMs || 70,
      t: 0,
      life: frames.length * (info.frameMs || 70),
      maxLife: frames.length * (info.frameMs || 70),
      canvas: info.canvas || null
    });
  }
  function showPoints(item, value) {
    var pitch = state.opts.pitch || DEFAULT_PITCH;
    var eff = effectOpts();
    if (eff.number) spawnNumber((item.x + 0.5) * pitch, (item.y + eff.numberSpawnY) * pitch, value, eff);
  }
  function collect(item) {
    window.BJAudio?.sound("TreasureGet0");
    item.alive = false;
    if (item.entity) item.entity.alive = false;
    var value = state.opts.award ? state.opts.award(item.value) : item.value;
    state.score += value;
    var pitch = state.opts && state.opts.pitch || DEFAULT_PITCH;
    var cx = item.x * pitch + pitch / 2;
    var cy = item.y * pitch + pitch;
    var eff = effectOpts();
    if (eff.dust) spawnDust(cx, cy - pitch * 0.15, eff);
    showPoints(item, value);
    if (eff.debris) spawnDebris(item, cx, cy);
    var cell = { x: item.x, y: item.y };
    state.pickups.push({ type: item.type, value, x: item.x, y: item.y, t: nowMs() });
    for (var i = 0; i < state.callbacks.length; i++) {
      try {
        state.callbacks[i](item.type, value, cell);
      } catch (e) {
        console.warn("BJEntities: onPickup callback error", e);
      }
    }
  }
  function effectOpts() {
    var o = state.opts && state.opts.effects || {};
    return {
      dust: o.dust !== false,
      number: o.number !== false,
      debris: o.debris === true,
      dustCount: o.dustCount || 12,
      dustSpeedMin: o.dustSpeedMin || 25,
      dustSpeedMax: o.dustSpeedMax || 85,
      dustUpBias: o.dustUpBias != null ? o.dustUpBias : 25,
      dustSpreadX: o.dustSpreadX || 26,
      dustSpreadY: o.dustSpreadY || 10,
      dustSizeMin: o.dustSizeMin || 2,
      dustSizeMax: o.dustSizeMax || 4,
      dustColors: o.dustColors || ["#ffffff", "#f4f8ec", "#dce8cc", "#eef4e0"],
      dustLifeMin: o.dustLifeMin || 450,
      dustLifeMax: o.dustLifeMax || 900,
      numberLife: o.numberLife || 3e3,
      numberRise: o.numberRise || 50,
      numberSpawnY: o.numberSpawnY != null ? o.numberSpawnY : 0.45,
      numberFontPx: o.numberFontPx || 22,
      numberFill: o.numberFill || "#ffffff",
      numberOutline: o.numberOutline || "#6c9c30",
      numberOuter: o.numberOuter || "rgba(24,32,12,0.85)"
    };
  }
  const fallMs = 320;
  function treasureCue(item, event) {
    const prefix = item.type >= 35 && item.type <= 37 ? "TreasureCoin" : "TreasureDiamond";
    window.BJAudio?.at(prefix + event + "0", item, 0.4);
  }
  function settle(item, dt) {
    const free = state.opts.canDrop;
    if (!free || !item.alive) return;
    const falling = !!item.motion?.dy;
    if (item.motion) {
      item.motion.left -= dt;
      if (item.motion.left > 0) return;
      item.motion = null;
    }
    const { x, y } = item;
    let dx = 0, dy = state.level.gravity ?? 1;
    if (!free(x, y + dy)) {
      if (falling && TYPE_INFO[item.type]) {
        const ju = juObject();
        const leaving = ju?.moving && ju.moveT >= 160;
        if (!leaving && ju?.gx === x && ju.gy === y + dy) {
          treasureCue(item, "Fall");
          state.opts.onTreasureHit?.();
          return;
        }
      }
      if (falling && TYPE_INFO[item.type] && window.BJCombat?.crush({ x, y: y + dy })) {
        burn(x, y);
        return;
      }
      if (falling && window.BJCombat?.landPickup(item)) return;
      if (falling && TYPE_INFO[item.type]) treasureCue(item, "Fall");
      if (falling && item.type >= 1 && item.type <= 4) window.BJAudio?.at("EatFall", item, 0.4);
      dx = window.BJRocks?.slipDirection(x, y);
      if (!dx) return;
      dy = 0;
    }
    item.motion = { dx, dy, left: fallMs };
    item.x += dx;
    item.y += dy;
  }
  function update(dt) {
    if (!state.level) return;
    if (typeof dt !== "number" || dt < 0) dt = 0;
    if (dt > 250) dt = 250;
    state.animT += dt;
    var cells = juCells();
    if (cells.length) {
      for (var i = 0; i < state.items.length; i++) {
        var it = state.items[i];
        if (!it.alive) continue;
        for (var c = 0; c < cells.length; c++) {
          if (cells[c].x === it.x && cells[c].y === it.y) {
            collect(it);
            break;
          }
        }
      }
    }
    for (const item of state.items) {
      settle(item.entity, dt);
      item.x = item.entity.x;
      item.y = item.entity.y;
      item.motion = item.entity.motion;
    }
    for (const e of state.level.pickups || []) {
      if (!TYPE_INFO[e.type]) settle(e, dt);
    }
    var eff = effectOpts();
    for (var k = state.effects.length - 1; k >= 0; k--) {
      var fx = state.effects[k];
      fx.life -= dt;
      if (fx.life <= 0) {
        state.effects.splice(k, 1);
        continue;
      }
      if (fx.kind === "dust") {
        var drag = Math.exp(-3.2 * dt / 1e3);
        fx.vx *= drag;
        fx.vy *= drag;
        fx.vy -= 8 * dt / 1e3;
        fx.x += fx.vx * dt / 1e3;
        fx.y += fx.vy * dt / 1e3;
      } else if (fx.kind === "number") {
        fx.y -= fx.rise * dt / fx.maxLife;
      } else if (fx.kind === "debris") {
        fx.t += dt;
      }
    }
  }
  function renderItems(ctx, cam) {
    if (!state.level || !ctx) return;
    cam = cam || { x: 0, y: 0 };
    var o = state.opts || {};
    var pitch = o.pitch || DEFAULT_PITCH;
    var scale = o.scale || 1;
    var itemOffsetY = o.itemOffsetY != null ? o.itemOffsetY : 6;
    var cw = (ctx.bjCubic || ctx.canvas)?.width || 800;
    var ch = (ctx.bjCubic || ctx.canvas)?.height || 600;
    var sync = o.syncRotation !== false;
    for (var i = 0; i < state.items.length; i++) {
      var it = state.items[i];
      if (!it.alive) continue;
      var sx = it.x * pitch - cam.x;
      var sy = it.y * pitch - cam.y;
      if (it.motion) {
        sx -= pitch * it.motion.dx * it.motion.left / fallMs;
        sy -= pitch * it.motion.dy * it.motion.left / fallMs;
      }
      if (sx < -pitch || sy < -pitch || sx > cw + pitch || sy > ch + pitch) continue;
      var frames = state.images[it.seq];
      if (!frames || !frames.length) continue;
      var seqInfo = (state.manifest && state.manifest.sequences || {})[it.seq] || {};
      var frameMs = o.frameMs || seqInfo.frameMs || 100;
      var t = sync ? state.animT : state.animT + it.phase;
      var fi = Math.floor(t / frameMs) % frames.length;
      var im = frames[fi];
      if (!im) continue;
      var dw = im.width * scale, dh = im.height * scale;
      var dx = sx + (pitch - dw) / 2;
      var dy = sy + pitch - dh + itemOffsetY;
      ctx.drawImage(im, Math.round(dx), Math.round(dy), Math.round(dw), Math.round(dh));
    }
  }
  function renderEffects(ctx, cam) {
    if (!state.level || !ctx) return;
    cam = cam || { x: 0, y: 0 };
    const scale = state.opts.scale || 1;
    var eff = effectOpts();
    for (var k = 0; k < state.effects.length; k++) {
      var fx = state.effects[k];
      var a = Math.max(0, Math.min(1, fx.life / fx.maxLife));
      if (fx.kind === "dust") {
        ctx.globalAlpha = a;
        ctx.fillStyle = fx.color;
        ctx.fillRect(Math.round(fx.x - cam.x), Math.round(fx.y - cam.y), fx.size, fx.size);
        ctx.globalAlpha = 1;
      } else if (fx.kind === "number") {
        var na = fx.life / fx.maxLife > 0.6 ? 1 : fx.life / fx.maxLife / 0.6;
        ctx.globalAlpha = Math.max(0, Math.min(1, na));
        ctx.font = "italic 900 " + eff.numberFontPx + "px Arial, Helvetica, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        var nx = Math.round(fx.x - cam.x), ny = Math.round(fx.y - cam.y);
        ctx.lineWidth = 5;
        ctx.strokeStyle = eff.numberOuter;
        ctx.strokeText(fx.text, nx, ny);
        ctx.lineWidth = 3;
        ctx.strokeStyle = eff.numberOutline;
        ctx.strokeText(fx.text, nx, ny);
        ctx.fillStyle = eff.numberFill;
        ctx.fillText(fx.text, nx, ny);
        ctx.globalAlpha = 1;
      } else if (fx.kind === "debris") {
        var di = Math.min(fx.frames.length - 1, Math.floor(fx.t / fx.frameMs));
        var dim = fx.frames[di];
        if (dim) {
          var dw2 = dim.width * scale, dh2 = dim.height * scale;
          ctx.globalAlpha = a;
          ctx.drawImage(
            dim,
            Math.round(fx.x - cam.x - dw2 / 2),
            Math.round(fx.y - cam.y - dh2 + 6),
            Math.round(dw2),
            Math.round(dh2)
          );
          ctx.globalAlpha = 1;
        }
      }
    }
  }
  function onPickup(cb) {
    if (typeof cb !== "function") return function() {
    };
    state.callbacks.push(cb);
    return function() {
      var i = state.callbacks.indexOf(cb);
      if (i >= 0) state.callbacks.splice(i, 1);
    };
  }
  function score() {
    return state.score;
  }
  function burn(x, y) {
    for (const item of state.items) {
      const e = item.entity;
      if (!item.alive || e.x !== x || e.y !== y) continue;
      e.alive = item.alive = false;
      item.destroyed = true;
      treasureCue(item, "Break");
    }
  }
  function report() {
    var remaining = 0, collected = 0, destroyed = 0;
    for (var i = 0; i < state.items.length; i++) {
      if (state.items[i].alive) remaining++;
      else if (state.items[i].destroyed) destroyed++;
      else collected++;
    }
    return {
      score: state.score,
      remaining,
      collected,
      destroyed,
      total: state.items.length,
      pickups: state.pickups.slice(),
      unknownTypes: state.unknownTypes,
      seenTypes: state.seenTypes,
      ready: state.ready,
      loadError: state.loadError
    };
  }
  window.BJEntities = {
    burn,
    init,
    update,
    renderItems,
    renderEffects,
    render(ctx, cam) {
      renderItems(ctx, cam);
      renderEffects(ctx, cam);
    },
    onPickup,
    showPoints,
    score,
    report,
    isReady: function() {
      return state.ready;
    },
    items: function() {
      return state.items.slice();
    },
    values: TYPE_INFO,
    setValue: function(type, value) {
      if (TYPE_INFO[type]) TYPE_INFO[type].value = value;
      for (var i = 0; i < state.items.length; i++) {
        if (state.items[i].type === type) state.items[i].value = value;
      }
    },
    version: "1.0.0 (2026-12-24, treasures subagent)"
  };
})();
