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
  var ROCK_ENTITY_TYPE = 6;
  const WEIGHT = 17;
  var PITCH = 80;
  var DEFAULTS = {
    fallMsPerCell: 320,
    rockDamage: 37.5,
    weightDamage: 50,
    pushPoseMs: 250,
    pushMs: 0,
    slipMs: 320,
    monsterSupportsRest: true,
    spriteUrl: "/assets/games/beetleju/assets/sprites/boulder.png",
    spriteImage: null,
    impact: true,
    impactCount: 14,
    impactSpeedMin: 25,
    impactSpeedMax: 85,
    impactUpBias: 25,
    impactSpreadX: 30,
    impactSpreadY: 8,
    impactSizeMin: 2,
    impactSizeMax: 4,
    impactColors: ["#ffffff", "#f4f8ec", "#dce8cc", "#eef4e0"],
    impactLifeMin: 450,
    impactLifeMax: 900,
    onImpact: null
  };
  var S = null;
  function normCell(c) {
    if (!c) return null;
    if (typeof c.x === "number" && typeof c.y === "number") return { x: c.x, y: c.y };
    if (typeof c.gx === "number" && typeof c.gy === "number") return { x: c.gx, y: c.gy };
    if (typeof c.c === "number" && typeof c.r === "number") return { x: c.c, y: c.r };
    if (c.cell) return normCell(c.cell);
    return null;
  }
  function normDir(dir) {
    if (!dir) return null;
    var d = String(dir).toLowerCase();
    if (d === "left" || d === "l" || d === "arrowleft" || d === "-1,0") return { dx: -1, dy: 0, name: "left" };
    if (d === "right" || d === "r" || d === "arrowright" || d === "1,0") return { dx: 1, dy: 0, name: "right" };
    if (d === "up" || d === "u" || d === "arrowup" || d === "0,-1") return { dx: 0, dy: -1, name: "up" };
    if (d === "down" || d === "d" || d === "arrowdown" || d === "0,1") return { dx: 0, dy: 1, name: "down" };
    return null;
  }
  function cellAt(x, y) {
    if (!S || x < 0 || y < 0 || x >= S.W || y >= S.H) return null;
    return S.cells[y * S.W + x] || null;
  }
  function rockAt(cell) {
    if (!S || !cell || cell.x < 0 || cell.x >= S.W) return null;
    return S.grid[cell.y * S.W + cell.x] || null;
  }
  function reserve(rock) {
    S.grid[rock.y * S.W + rock.x] = rock;
    if (rock.state === "slip") S.grid[rock.y * S.W + rock.slide.fromX] = rock;
  }
  function release(rock) {
    S.grid[rock.y * S.W + rock.x] = null;
    if (rock.state === "slip") S.grid[rock.y * S.W + rock.slide.fromX] = null;
  }
  function fallOneCell(rock) {
    release(rock);
    rock.dy = fallDirection();
    rock.y += rock.dy;
    reserve(rock);
  }
  function occupancy(cell) {
    if (!S || !S.opts.occupancy) return null;
    try {
      return S.opts.occupancy({ x: cell.x, y: cell.y }) || null;
    } catch (e) {
      return null;
    }
  }
  function isJuCell(cell) {
    if (!cell) return false;
    if (S.juCell && S.juCell.x === cell.x && S.juCell.y === cell.y) return true;
    var occ = occupancy(cell);
    return !!(occ && occ.kind === "ju");
  }
  function reservedByJu(cell) {
    return S.juTarget && S.juTarget.x === cell.x && S.juTarget.y === cell.y;
  }
  function decodeCells(b64, W, H) {
    var bin = atob(b64);
    var raw = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) raw[i] = bin.charCodeAt(i);
    var cells = new Array(W * H);
    for (var j = 0; j < W * H; j++) {
      var o = j * 5;
      var b2 = raw[o + 2];
      cells[j] = { val: b2, b0: raw[o], b2, b3: raw[o + 3], dug: b2 === 255 };
    }
    return cells;
  }
  function fallDuration(rock) {
    return Math.max(16, S.opts.fallMsPerCell / (rock.type === WEIGHT ? 2 : 1));
  }
  function soil(c) {
    if (c.brick) return false;
    if (c.cat != null) return c.cat === "dig";
    const id = c.b2 ?? c.val;
    return id >= 2 && id <= 7 || id >= 12 && id <= 14 || id >= 23 && id <= 31 || id >= 84 && id <= 93;
  }
  const fallDirection = () => S.opts.gravity?.() ?? 1;
  function isSupported(rock) {
    var below = { x: rock.x, y: rock.y + fallDirection() };
    if (below.y < 0 || below.y >= S.H) return true;
    var c = cellAt(below.x, below.y);
    if (c && !c.dug) return true;
    if (rockAt(below)) return true;
    if (reservedByJu(below) || isJuCell(below)) return true;
    var occ = occupancy(below);
    if (occ) {
      if (occ.kind === "monster") return !!S.opts.monsterSupportsRest;
      return occ.supports !== false;
    }
    return false;
  }
  function tryStepDown(rock) {
    var below = { x: rock.x, y: rock.y + fallDirection() };
    if (below.y < 0 || below.y >= S.H) return "land";
    var c = cellAt(below.x, below.y);
    if (!c || !c.dug && !(rock.type === WEIGHT && rock.state === "fall" && soil(c))) return "land";
    if (rockAt(below)) return "land";
    if (reservedByJu(below)) return "land";
    if (isJuCell(below)) {
      fireJuHit(rock, below);
      return "hit";
    }
    var occ = occupancy(below);
    if (occ) {
      if (occ.kind === "monster") {
        if (rock.state !== "fall") return "land";
        crushAt(rock, below.y, occ);
        return "crush";
      }
      if (occ.supports !== false) return "land";
    }
    if (!c.dug) c.dug = true;
    return "continue";
  }
  function crushAt(rock, y, occ) {
    var cell = { x: rock.x, y };
    occ = occ || occupancy(cell);
    if (occ?.kind !== "monster") return false;
    BJRocks.shatter(rock);
    fireCrush(rock, cell, occ);
    return true;
  }
  function startFall(rock) {
    var res = tryStepDown(rock);
    if (res === "continue") {
      fallOneCell(rock);
      rock.state = "fall";
      rock.fallT = 0;
    } else if (res === "hit") {
      rock.state = "rest";
      rock.fallT = 0;
    } else {
      rock.state = "rest";
      rock.fallT = 0;
    }
  }
  function startSlide(rock, toX, state, ms) {
    release(rock);
    rock.slide = { fromX: rock.x, duration: ms, remaining: ms };
    rock.state = state;
    rock.x = toX;
    reserve(rock);
  }
  function finishSlide(rock) {
    release(rock);
    if (rock.type === WEIGHT && rock.state === "push") cellAt(rock.x, rock.y).dug = true;
    rock.slide = null;
    rock.state = "rest";
    reserve(rock);
    if (!isSupported(rock)) startFall(rock);
  }
  function rollsOffTile(id) {
    return id === 0 || id === 1 || id >= 15 && id <= 22 || id >= 45 && id <= 61 || id >= 66 && id <= 82 || id >= 94 && id <= 96;
  }
  function rollsOffSupport(x, y) {
    const floor = cellAt(x, y);
    if (!floor) return false;
    if (!floor.dug) return rollsOffTile(floor.b2 ?? floor.val);
    const rock = rockAt({ x, y });
    if (rock) return rock.state === "rest";
    const obj = occupancy({ x, y });
    if (obj?.kind === "treasure") {
      return S.pickups.some((e) => e.alive && e.x === x && e.y === y && !e.motion);
    }
    if (obj?.kind === "other") return [12, 21, 22, 23, 25, 26].includes(obj.id);
    return !!obj?.rolls;
  }
  function slipDirection(x, y) {
    const nextY = y + fallDirection();
    if (!rollsOffSupport(x, nextY)) return 0;
    const ju = S.opts.getJu?.();
    function clear(sx, sy) {
      const cell = { x: sx, y: sy };
      if (!cellAt(sx, sy)?.dug || rockAt(cell)) return false;
      if (ju?.moving && ju.tx === sx && ju.ty === sy) return false;
      if (!ju && reservedByJu(cell)) return false;
      const player = normCell(ju) || S.juCell;
      if (player?.x === sx && player.y === sy) return false;
      const obj = occupancy(cell);
      return !obj || obj.blocksPush === false && obj.supports === false;
    }
    const left = clear(x - 1, y) && clear(x - 1, nextY);
    const right = clear(x + 1, y) && clear(x + 1, nextY);
    if (left && right) return Math.floor((window.BJRandom || Math.random)() * 32768) > 16384 ? -1 : 1;
    return left ? -1 : right ? 1 : 0;
  }
  function fireCrush(rock, cell, occ) {
    var cbs = S.cb.crush.concat(S.opts.onCrush ? [S.opts.onCrush] : []);
    for (var i = 0; i < cbs.length; i++) {
      try {
        cbs[i]({ x: cell.x, y: cell.y }, rock.id, occ);
      } catch (e) {
      }
    }
  }
  function fireJuHit(rock, juCell) {
    var info = { type: rock.type, rockId: rock.id, rockCell: { x: rock.x, y: rock.y }, juCell: { x: juCell.x, y: juCell.y } };
    const damage = rock.type === WEIGHT ? S.opts.weightDamage : S.opts.rockDamage;
    var cbs = S.cb.juHit.concat(S.opts.onJuHit ? [S.opts.onJuHit] : []);
    for (var i = 0; i < cbs.length; i++) {
      try {
        cbs[i](damage, info);
      } catch (e) {
      }
    }
  }
  function firePush(rock, dirName, from, to) {
    var info = { rockId: rock.id, dir: dirName, from, to, vacatedCell: { x: from.x, y: from.y } };
    var cbs = S.cb.push.concat(S.opts.onPush ? [S.opts.onPush] : []);
    for (var i = 0; i < cbs.length; i++) {
      try {
        cbs[i](info);
      } catch (e) {
      }
    }
  }
  function spawnImpactDust(rock) {
    var o = S.opts;
    if (!o.impact) return;
    var cx = rock.x * PITCH + PITCH / 2;
    var cy = rock.y * PITCH + PITCH;
    for (var i = 0; i < o.impactCount; i++) {
      var ang = Math.random() * Math.PI * 2;
      var spd = o.impactSpeedMin + Math.random() * (o.impactSpeedMax - o.impactSpeedMin);
      var life = o.impactLifeMin + Math.random() * (o.impactLifeMax - o.impactLifeMin);
      S.effects.push({
        kind: "dust",
        x: cx + (Math.random() - 0.5) * o.impactSpreadX,
        y: cy + (Math.random() - 0.5) * o.impactSpreadY,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * 0.6 - o.impactUpBias,
        size: o.impactSizeMin + Math.random() * (o.impactSizeMax - o.impactSizeMin),
        color: o.impactColors[Math.random() * o.impactColors.length | 0],
        life,
        maxLife: life
      });
    }
  }
  function fireImpact(rock) {
    window.BJAudio?.at(rock.type === WEIGHT ? "WeightFall" : "RockFall", rock, 0.4, 150);
    spawnImpactDust(rock);
    var cell = { x: rock.x, y: rock.y };
    var cbs = S.cb.impact.concat(S.opts.onImpact ? [S.opts.onImpact] : []);
    for (var i = 0; i < cbs.length; i++) {
      try {
        cbs[i]({ x: cell.x, y: cell.y }, rock.id);
      } catch (e) {
      }
    }
  }
  function setPushPose(dirName) {
    if (!(S.opts.pushPoseMs > 0)) return;
    S.pushPoseT = S.opts.pushPoseMs;
    if (window.BJJu && typeof window.BJJu.setPush === "function") {
      try {
        window.BJJu.setPush(true, dirName);
        S.pushViaBJJu = true;
      } catch (e) {
      }
      return;
    }
    if (!S.opts.getJu) return;
    var ju = null;
    try {
      ju = S.opts.getJu();
    } catch (e) {
    }
    if (ju) {
      ju.pushing = true;
      S.pushJu = ju;
    }
  }
  function clearPushPose() {
    if (S.pushViaBJJu && window.BJJu && typeof window.BJJu.setPush === "function") {
      try {
        window.BJJu.setPush(false);
      } catch (e) {
      }
      S.pushViaBJJu = false;
    }
    if (S.pushJu) {
      S.pushJu.pushing = false;
      S.pushJu = null;
    }
  }
  let rockSprite;
  function loadSprite() {
    const level = S;
    function ready(image) {
      level.image = image;
      level.spriteReady = true;
      for (const resolve of level.readyResolvers.splice(0)) resolve(true);
    }
    const { spriteImage, spriteUrl } = level.opts;
    if (spriteImage) return ready(spriteImage);
    if (rockSprite?.url !== spriteUrl) {
      const im = new Image();
      const pending = new Promise((resolve) => {
        im.onload = () => resolve(im);
        im.onerror = () => {
          if (rockSprite?.pending === pending) rockSprite = null;
          resolve(null);
        };
      });
      rockSprite = { url: spriteUrl, pending };
      im.src = spriteUrl;
    }
    rockSprite.pending.then(ready);
  }
  function drawFallbackDome(ctx, sx, sy) {
    var cx = sx + PITCH / 2, base = sy + PITCH, r = PITCH * 0.36;
    var g = ctx.createRadialGradient(cx - r * 0.3, base - r * 1.2, r * 0.2, cx, base - r * 0.6, r * 1.3);
    g.addColorStop(0, "#b8bcc2");
    g.addColorStop(0.5, "#7a7f87");
    g.addColorStop(1, "#3a3d42");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, base - r * 0.55, r, r * 0.95, 0, Math.PI, 0);
    ctx.fill();
  }
  var BJRocks = {
    init: function(level, opts) {
      opts = opts || {};
      var o = {};
      for (var k in DEFAULTS) o[k] = DEFAULTS[k];
      for (var k2 in opts) o[k2] = opts[k2];
      if (o.pushMs > 0 && opts.pushPoseMs == null) o.pushPoseMs = o.pushMs;
      var W = level.W, H = level.H;
      var cells = level.cells;
      if (typeof cells === "string") cells = decodeCells(cells, W, H);
      var rocks = [];
      let nRock = 0, nWeight = 0;
      function addBody(type, x, y) {
        if (type !== ROCK_ENTITY_TYPE && type !== WEIGHT) return;
        const id = type === WEIGHT ? "w" + nWeight++ : "r" + nRock++;
        rocks.push({ id, type, x, y, state: "rest", fallT: 0 });
      }
      var ents = level.entities || [];
      if (ents.length && Array.isArray(ents[0])) {
        var acc = 0;
        for (var i = 0; i < ents.length; i++) {
          acc += ents[i][2];
          addBody(ents[i][0], acc % W, Math.floor(acc / W));
        }
      } else {
        for (var j = 0; j < ents.length; j++) {
          var e = ents[j];
          if (e && e.alive !== false && !(e.type === WEIGHT && level.scenery?.includes(e)) && typeof e.x === "number" && typeof e.y === "number") {
            addBody(e.type, e.x, e.y);
          }
        }
      }
      S = {
        grid: new Array(W * H),
        W,
        H,
        cells,
        rocks,
        pickups: level.pickups || [],
        opts: o,
        juCell: null,
        juTarget: null,
        cb: { crush: [], juHit: [], push: [], impact: [] },
        effects: [],
        image: null,
        spriteReady: false,
        readyResolvers: [],
        pushJu: null,
        pushPoseT: 0,
        pushViaBJJu: false
      };
      for (const rock of rocks) reserve(rock);
      if (o.getJu) {
        try {
          S.juCell = normCell(o.getJu());
        } catch (e2) {
        }
      }
      loadSprite();
      return BJRocks.rocks();
    },
    update: function(dtMs, juState) {
      if (!S) return;
      var dt = Math.max(0, Math.min(250, Number(dtMs) || 0));
      var ju = juState;
      if (S.opts.getJu) {
        try {
          ju = S.opts.getJu() || ju;
        } catch (e2) {
        }
      }
      var jc = normCell(juState) || normCell(ju);
      S.juTarget = ju && ju.moving ? { x: ju.tx, y: ju.ty } : null;
      if (jc) S.juCell = jc;
      if (S.pushPoseT > 0) {
        S.pushPoseT -= dt;
        if (S.pushPoseT <= 0) clearPushPose();
      }
      for (var e = S.effects.length - 1; e >= 0; e--) {
        var fx = S.effects[e];
        fx.life -= dt;
        if (fx.life <= 0) {
          S.effects.splice(e, 1);
          continue;
        }
        var drag = Math.exp(-3.2 * dt / 1e3);
        fx.vx *= drag;
        fx.vy *= drag;
        fx.vy -= 8 * dt / 1e3;
        fx.x += fx.vx * dt / 1e3;
        fx.y += fx.vy * dt / 1e3;
      }
      for (var rock of S.rocks.slice()) {
        if (rock.destroyed) continue;
        var elapsed = dt;
        if (rock.slide) {
          rock.slide.remaining -= elapsed;
          if (rock.slide.remaining > 0) continue;
          elapsed = -rock.slide.remaining;
          finishSlide(rock);
        }
        if (rock.state === "fall") {
          const fallMs = fallDuration(rock);
          rock.fallT += elapsed;
          while (rock.state === "fall" && rock.fallT >= fallMs) {
            rock.fallT -= fallMs;
            if (crushAt(rock, rock.y)) break;
            var res = tryStepDown(rock);
            if (res === "crush") break;
            if (res === "continue") {
              fallOneCell(rock);
            } else {
              rock.state = "rest";
              rock.fallT = 0;
              fireImpact(rock);
              break;
            }
          }
        } else if (!isSupported(rock)) {
          startFall(rock);
        }
      }
      for (const rock2 of S.rocks) {
        if (rock2.state !== "rest") continue;
        const dx = slipDirection(rock2.x, rock2.y);
        if (dx) startSlide(rock2, rock2.x + dx, "slip", Math.max(16, S.opts.slipMs));
      }
    },
    render: function(ctx, cam) {
      if (!S || !ctx) return;
      cam = cam || { x: 0, y: 0 };
      var cw = (ctx.bjCubic || ctx.canvas)?.width || 800;
      var ch = (ctx.bjCubic || ctx.canvas)?.height || 600;
      for (var i = 0; i < S.rocks.length; i++) {
        var r = S.rocks[i];
        const fallMs = fallDuration(r);
        var visualY = r.state === "fall" ? r.y - r.dy * (1 - Math.min(1, r.fallT / fallMs)) : r.y;
        var visualX = r.slide ? r.x + (r.slide.fromX - r.x) * r.slide.remaining / r.slide.duration : r.x;
        var sx = visualX * PITCH - cam.x;
        var sy = visualY * PITCH - cam.y;
        if (sx < -PITCH || sy < -PITCH * 2 || sx > cw + PITCH || sy > ch + PITCH) continue;
        if (window.BJArt?.draw(ctx, r.type === WEIGHT ? "weight" : "rock", 0, sx + PITCH / 2, sy + PITCH)) continue;
        if (S.image) {
          var w = PITCH * 0.82, h = w * (S.image.height / S.image.width);
          ctx.drawImage(S.image, sx + (PITCH - w) / 2, sy + PITCH - h, w, h);
        } else {
          drawFallbackDome(ctx, sx, sy);
        }
      }
      for (var k = 0; k < S.effects.length; k++) {
        var fx = S.effects[k];
        var a = Math.max(0, Math.min(1, fx.life / fx.maxLife));
        var px = Math.round(fx.x - cam.x), py = Math.round(fx.y - cam.y);
        if (px < -8 || py < -8 || px > cw + 8 || py > ch + 8) continue;
        ctx.globalAlpha = a;
        ctx.fillStyle = fx.color;
        ctx.fillRect(px, py, fx.size, fx.size);
        ctx.globalAlpha = 1;
      }
    },
    cancelPush: function(id) {
      var r = S.rocks.find(function(rock) {
        return rock.id === id;
      });
      if (!r || r.state !== "push" || !r.slide) return false;
      var slide = r.slide;
      var to = r.x;
      r.x = slide.fromX;
      slide.fromX = to;
      slide.remaining = slide.duration - slide.remaining;
      r.state = "slip";
      reserve(r);
      if (slide.remaining <= 0) finishSlide(r);
      return true;
    },
    tryPush: function(dir, juCell) {
      if (!S) return { pushed: false, blocked: true, reason: "not-initialized" };
      var d = normDir(dir);
      var jc = normCell(juCell) || S.juCell;
      if (!d || !jc) return { pushed: false, blocked: true, reason: "bad-args" };
      if (d.dy !== 0) return { pushed: false, blocked: true, reason: "vertical", dir: d.name };
      var adj = { x: jc.x + d.dx, y: jc.y };
      var rock = rockAt(adj);
      if (!rock) return { pushed: false, blocked: true, reason: "no-rock", dir: d.name };
      if (rock.state === "push" && rock.slide.fromX === jc.x) finishSlide(rock);
      if (rock.state !== "rest") {
        return { pushed: false, blocked: true, reason: "moving", dir: d.name, rockId: rock.id };
      }
      var tgt = { x: adj.x + d.dx, y: adj.y };
      if (tgt.x < 0 || tgt.x >= S.W || tgt.y < 0 || tgt.y >= S.H) {
        return { pushed: false, blocked: true, reason: "edge", dir: d.name, rockId: rock.id };
      }
      var tc = cellAt(tgt.x, tgt.y);
      if (tc && !tc.dug && !(rock.type === WEIGHT && soil(tc))) {
        var reason = tc.b2 === 0 ? "steel" : tc.b2 >= 2 && tc.b2 <= 7 ? "dirt" : "terrain";
        return { pushed: false, blocked: true, reason, dir: d.name, rockId: rock.id };
      }
      if (rockAt(tgt)) return { pushed: false, blocked: true, reason: "rock", dir: d.name, rockId: rock.id };
      var occ = occupancy(tgt);
      if (occ && occ.blocksPush !== false) {
        return { pushed: false, blocked: true, reason: occ.kind || "occupied", dir: d.name, rockId: rock.id };
      }
      var from = { x: rock.x, y: rock.y };
      if (S.opts.pushMs > 0) startSlide(rock, tgt.x, "push", S.opts.pushMs);
      else {
        release(rock);
        rock.x = tgt.x;
        reserve(rock);
        if (rock.type === WEIGHT) tc.dug = true;
      }
      firePush(rock, d.name, from, { x: tgt.x, y: tgt.y });
      setPushPose(d.name);
      if (rock.state === "rest" && !isSupported(rock)) startFall(rock);
      return {
        pushed: true,
        rockId: rock.id,
        dir: d.name,
        from,
        to: { x: tgt.x, y: tgt.y },
        vacatedCell: { x: from.x, y: from.y }
      };
    },
    shatter: function(cell) {
      var r = rockAt(cell);
      if (r && r.state !== "push") {
        r.destroyed = true;
        release(r);
        S.rocks.splice(S.rocks.indexOf(r), 1);
      }
    },
    slipDirection,
    isSolid: function(cell) {
      return !!rockAt(normCell(cell));
    },
    onCrush: function(cb) {
      if (S && typeof cb === "function") S.cb.crush.push(cb);
    },
    onJuHit: function(cb) {
      if (S && typeof cb === "function") S.cb.juHit.push(cb);
    },
    onPush: function(cb) {
      if (S && typeof cb === "function") S.cb.push.push(cb);
    },
    onImpact: function(cb) {
      if (S && typeof cb === "function") S.cb.impact.push(cb);
    },
    effects: function() {
      return S ? S.effects.length : 0;
    },
    weights: function() {
      return BJRocks.rocks(WEIGHT);
    },
    rocks: function(type = ROCK_ENTITY_TYPE) {
      if (!S) return [];
      return S.rocks.filter((r) => r.type === type).map(function(r) {
        return {
          id: r.id,
          x: r.x,
          y: r.y,
          state: r.state,
          falling: r.state === "fall"
        };
      });
    },
    notifyDig: function(cell) {
      if (!S) return;
      for (var i = 0; i < S.rocks.length; i++) {
        var r = S.rocks[i];
        if (r.state === "rest" && !isSupported(r)) startFall(r);
      }
    },
    setOccupancy: function(fn) {
      if (S) S.opts.occupancy = fn;
    },
    ready: function() {
      return new Promise(function(res) {
        if (!S || S.spriteReady) res(!!(S && S.spriteReady));
        else S.readyResolvers.push(res);
      });
    }
  };
  window.BJRocks = BJRocks;
})();
