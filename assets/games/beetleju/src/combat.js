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
  const CACTUS = 10, PURPLE = 11, BOTTLE = 5, MINE = 13, GRENADE = 40;
  const MISSILE_L = 19, MISSILE_R = 20, BIG_BOMB = 26, WAVE = 28;
  const dirs = ["left", "up", "right", "down"];
  const dx = [-1, 0, 1, 0], dy = [0, -1, 0, 1];
  const STRIDE = 320, HIT = 25;
  const mineFrames = [20, 49, 10, 10, 10, 10];
  const purpleLeft = [4, 7, 6, 5], purpleAttack = [13, 14, 15, 12];
  const PITCH = 80, POINTS_MS = 3e3;
  let level, opts, monsters, bombs, effects, clock, supply, selected, remainder;
  let missiles, waves, exhaust, splashes, strikes;
  let wallSeed, indicatorsAt;
  function sequence(e, state, start = clock) {
    const draw = Math.floor((window.BJRandom || Math.random)() * 32768);
    if (e.type === GRENADE) e.frameMs = 37 + (draw * 13 >> 15);
    else if (e.type === BIG_BOMB) e.frameMs = 35 + (draw * 15 >> 15);
    else {
      const fast = e.type === CACTUS || e.type === PURPLE || e.type === WAVE;
      e.frameMs = (fast ? 50 : 75) + (draw * 25 >> 15);
    }
    e.state = state;
    e.started = start;
    if (e.type === CACTUS && state >= 8 && state <= 11) window.BJAudio?.at("Monster1Strike", e);
    if (e.type === PURPLE && state >= 12 && state <= 15) window.BJAudio?.at("Monster2Strike", e);
    if (e.type === MINE && state) window.BJAudio?.at(state === 1 ? "MineRot" : "MineTick", e);
    if (e.type === BIG_BOMB) window.BJAudio?.at(state === 0 ? "BBombTick1" : "BBombTick2", e);
  }
  function init(map, options) {
    level = map;
    opts = options;
    clock = remainder = 0;
    wallSeed = map.W * map.H;
    level.freezeRamp = level.freezeCarry = 0;
    supply = Array.isArray(opts.ammo) ? [0, 1, 2].map((i) => opts.ammo[i] ?? 0) : [opts.ammo ?? 8, 0, 0];
    selected = 0;
    if (!supply[0]) cycle();
    missiles = [];
    waves = [];
    exhaust = [];
    splashes = [];
    strikes = [];
    effects = [];
    monsters = map.entities.filter((e) => e.type === CACTUS || e.type === PURPLE);
    indicatorsAt = monsters.filter((m) => m.alive !== false).length <= 6 ? 0 : null;
    bombs = map.entities.filter((e) => e.type === BOTTLE || e.type === MINE);
    for (const m of monsters) {
      m.alive ??= true;
      m.heading = (m.param ?? 1) & 3;
      m.next = 0;
      m.hitJu = false;
      m.reserved = null;
      m.tween = null;
      sequence(m, m.heading);
    }
    for (const b of bombs) {
      b.alive ??= true;
      b.tween = null;
      b.push = null;
      b.armedAt = null;
      b.falling = b.slipping = b.struck = false;
      sequence(b, 0);
    }
  }
  function tile(x, y) {
    return x >= 0 && x < level.W && y >= 0 && y < level.H ? level.cells[y * level.W + x] : null;
  }
  const at = (e, x, y) => e.alive && e.x === x && e.y === y;
  const monsterAt = (x, y) => monsters.find((m) => at(m, x, y));
  const crate = (p) => p.type === 14 || p.type === 23 || p.type === 25;
  const explosivePickup = (p) => p.type === 9 || crate(p);
  const explosiveAt = (x, y) => level.pickups?.find((p) => explosivePickup(p) && at(p, x, y));
  const bombAt = (x, y) => bombs.find((b) => at(b, x, y) || b.alive && (b.push && b.push.x === x && b.push.y === y || b.slipping && b.tween.x === x && b.tween.y === y));
  const rockAt = (x, y) => window.BJRocks?.isSolid({ x, y });
  const free = (x, y) => tile(x, y)?.dug && !rockAt(x, y) && !opts.blocked?.(x, y);
  const open = (x, y) => free(x, y) && !bombAt(x, y) && !monsterAt(x, y);
  const leaving = (e, x, y) => e.alive && e.tween?.x === x && e.tween.y === y && clock - e.tween.start < STRIDE / 2;
  const monsterSpace = (x, y) => open(x, y) && !bombs.some((b) => leaving(b, x, y));
  const purpleLeaving = (x, y) => monsters.some((m) => m.type === PURPLE && leaving(m, x, y));
  const bombSpace = (x, y) => open(x, y) && !purpleLeaving(x, y);
  function occupancy({ x, y }) {
    const b = bombAt(x, y);
    if (b) return {
      kind: "grenade",
      blocksPush: true,
      supports: true,
      rolls: !b.push && !b.slipping && !b.falling && !b.surface
    };
    const m = monsterAt(x, y);
    return m ? { kind: "monster", id: m.type, blocksPush: true, supports: true } : null;
  }
  function move(e, x, y, start = clock) {
    e.tween = { x: e.x, y: e.y, start, duration: STRIDE };
    e.x = x;
    e.y = y;
  }
  function reclaimable(b) {
    return b?.type === GRENADE && !b.slipping && !b.falling;
  }
  function push(x, y, sx, sy) {
    const b = bombAt(x, y);
    if (!b || b.push || b.falling || b.slipping) return null;
    if (b.type === MINE) {
      if (b.armedAt == null) {
        b.armedAt = clock;
        sequence(b, 1);
      }
    } else if (b.type !== BOTTLE || sy) return null;
    const tx = x + sx, ty = y + sy;
    if (steel(tx, ty) || rockAt(tx, ty) || opts.blocked?.(tx, ty) || bombAt(tx, ty) || monsterAt(tx, ty) || purpleLeaving(tx, ty)) return null;
    if (!tile(tx, ty).dug && (b.type === BOTTLE || tile(tx, ty).brick)) return null;
    b.push = { x: tx, y: ty };
    return b;
  }
  function finishPush(b, commit) {
    const to = b.push;
    b.push = null;
    if (!to || !commit || !b.alive) return;
    b.x = to.x;
    b.y = to.y;
    tile(b.x, b.y).dug = true;
    if (b.type === BOTTLE) gravity(b, opts.getJu());
  }
  function reclaim(x, y) {
    const b = bombAt(x, y);
    if (!reclaimable(b)) return false;
    b.alive = false;
    replenish(1);
    return true;
  }
  function target(m, d, ju) {
    const x = m.x + dx[d], y = m.y + dy[d];
    if (ju.gx === x && ju.gy === y) return ju;
    if (m.type === PURPLE && tile(x, y)?.dug) {
      return level.bio?.get(y * level.W + x) || bombAt(x, y) || level.pickups?.find((p) => (explosivePickup(p) || p.type === 12 || p.type === 21 || p.type === 22) && at(p, x, y));
    }
  }
  function punch(victim) {
    if (victim.type !== 25 && victim.type !== BIG_BOMB) return explode(victim);
    if (strikes.some((p) => p.victim === victim)) return;
    const delay = victim.type === 25 ? 75 + Math.floor((window.BJRandom || Math.random)() * 25) : 35 + Math.floor((window.BJRandom || Math.random)() * 15);
    strikes.push({ victim, due: clock + delay });
  }
  function timed(m, state, frames) {
    sequence(m, state, m.next);
    m.next += m.frameMs * frames;
  }
  function advance(m, ju) {
    if (clock < m.next) return;
    m.tween = null;
    m.reserved = null;
    const purple = m.type === PURPLE;
    let d = m.heading;
    const windingUp = purple ? m.state >= 12 && m.state < 16 : m.state >= 8;
    if (windingUp) {
      const victim = target(m, d, ju);
      m.hitJu = purple && victim === ju;
      if (victim === ju) opts.damage(HIT);
      else if (victim) punch(victim);
      if (m.alive) timed(m, purple ? 16 + d : 4 + d, purple ? 2 : 3);
      return;
    }
    if (m.state >= 16) {
      timed(m, purpleLeft[d], 3);
      return;
    }
    const turned = m.state >= 4;
    if (turned) {
      d = (d + (purple && m.state < 8 ? 3 : 1)) % 4;
      m.heading = d;
    }
    const x = m.x + dx[d], y = m.y + dy[d];
    const blockedRetreat = m.hitJu && monsterAt(x, y);
    m.hitJu = false;
    const left = (d + 3) % 4;
    if (target(m, d, ju)) {
      timed(m, purple ? purpleAttack[d] : 8 + d, purple ? 8 : 10);
      return;
    }
    if (purple) {
      const lx = m.x + dx[left], ly = m.y + dy[left];
      const attack = target(m, left, ju);
      if (attack || (!turned || blockedRetreat) && monsterSpace(lx, ly)) {
        if (!attack) m.reserved = ly * level.W + lx;
        timed(m, purpleLeft[d], 3);
        return;
      }
    }
    if (!(purple ? monsterSpace(x, y) : open(x, y)) || ju.moving && ju.tx === x && ju.ty === y) {
      timed(m, (purple ? 8 : 4) + d, 3);
      return;
    }
    if (turned) sequence(m, d, m.next);
    move(m, x, y, m.next);
    m.next += STRIDE;
  }
  function select(slot) {
    if (!Number.isInteger(slot) || !supply[slot]) return false;
    if (selected !== slot) window.BJAudio?.sound("PlayerWeapChng");
    selected = slot;
    return true;
  }
  function cycle() {
    for (let i = 1; i < supply.length; i++) {
      if (select((selected + i) % supply.length)) break;
    }
    return selected;
  }
  function replenish(amount, slot = 0) {
    supply[slot] += amount;
    if (!supply[selected]) select(slot);
  }
  function fire(dir, slot = selected) {
    const d = dirs.indexOf(dir);
    if (d < 0 || !supply[slot]) return false;
    const ok = slot === 1 ? launch(d < 2 ? -1 : 1) : slot === 2 ? plant() : grenade(d);
    if (!ok) return false;
    window.BJAudio?.sound(slot === 1 ? "FBallFire" : "PlayerBombDrop");
    supply[slot]--;
    if (!supply[selected]) cycle();
    return true;
  }
  function grenade(d) {
    const ju = opts.getJu(), { gx, gy } = ju;
    const x = gx + dx[d], y = gy + dy[d];
    if (steel(x, y) || !tile(x, y).dug && tile(x, y).brick || bombAt(x, y) || purpleLeaving(x, y)) return false;
    const m = monsterAt(x, y);
    const surface = !tile(x, y).dug || rockAt(x, y);
    if (surface && !dx[d] || opts.blocked?.(x, y)) return false;
    const b = { x, y, type: GRENADE, alive: true, surface };
    sequence(b, 0);
    bombs.push(b);
    if (m?.type === PURPLE) explode(b);
    else {
      if (m && open(x, y + 1) && !(gx === x && gy === y + 1)) {
        m.heading = 3;
        sequence(m, 3);
        move(m, x, y + 1);
        m.next = clock + STRIDE;
      }
      gravity(b, ju);
    }
    return true;
  }
  function launch(sx) {
    const { gx, gy } = opts.getJu();
    const x = gx + sx;
    if (steel(x, gy)) return false;
    const m = { x, y: gy, type: sx < 0 ? MISSILE_L : MISSILE_R, sx, alive: true };
    sequence(m, 0);
    m.puff = clock + 6 + Math.floor(Math.random() * 4);
    missiles.push(m);
    advanceMissile(m);
    return true;
  }
  function advanceMissile(m) {
    const { x, y, sx } = m;
    while (m.puff <= clock) {
      const progress = (m.puff - m.tween.start) / m.tween.duration;
      const sample = Math.random(), variant = Math.floor(sample * 6);
      const depth = (sample * 6 - variant + 0.5) % 1 - 0.5;
      exhaust.push({
        start: m.puff,
        id: 3 + variant,
        depth,
        x: (m.tween.x + sx * progress) * PITCH + 40 + (sx < 0 ? 55 : -50),
        y: y * PITCH + 20 + (sx < 0 ? 30 : 33),
        vx: -sx * (0.05 + Math.random() * 0.05),
        vy: (Math.random() - 0.5) * 0.02,
        rate: 1 / 15 - Math.random() * (1 / 15 - 1 / 25)
      });
      m.puff += 6 + Math.floor(Math.random() * 4);
    }
    if (!open(x, y)) return explode(m);
    if (m.tween && clock < m.tween.start + m.tween.duration) return;
    if (!open(x + sx, y)) return explode(m, monsterAt(x + sx, y));
    move(m, x + sx, y);
    m.tween.duration = STRIDE / 2;
  }
  function plant() {
    const ju = opts.getJu();
    if (bombAt(ju.gx, ju.gy) || monsterAt(ju.gx, ju.gy)) return false;
    const b = { x: ju.gx, y: ju.gy, type: BIG_BOMB, alive: true, armedAt: clock };
    sequence(b, 0);
    bombs.push(b);
    gravity(b, ju);
    return true;
  }
  function gravity(b, ju) {
    if (b.type === BIG_BOMB) {
      if (clock - b.armedAt >= 1e4) return explode(b);
      const end = b.started + 10 * b.frameMs;
      if (clock >= end) sequence(b, b.state ^ 1, end);
    }
    if (b.struck) return explode(b);
    if (b.type === MINE) {
      if (b.armedAt == null) return;
      const end = b.started + mineFrames[b.state] * b.frameMs;
      if (clock >= end) {
        if (b.state === 5) explode(b);
        else sequence(b, b.state + 1, end);
      }
      return;
    }
    if (b.push || b.tween && clock < b.tween.start + STRIDE) return;
    b.tween = null;
    b.slipping = false;
    const { x, y } = b;
    if (b.surface && (!tile(x, y).dug || rockAt(x, y))) return;
    b.surface = false;
    const nextY = y + (level.gravity ?? 1);
    const aboveJu = ju.gx === x && ju.gy === nextY || ju.moving && ju.tx === x && ju.ty === nextY;
    if (!aboveJu && bombSpace(x, nextY)) {
      if (!b.falling) sequence(b, b.type === BIG_BOMB ? 2 : 1);
      b.falling = true;
      move(b, x, nextY);
    } else if (b.falling) explode(b, monsterAt(x, nextY));
    else {
      const side = window.BJRocks.slipDirection(x, y);
      if (side && bombSpace(x + side, y)) {
        b.slipping = true;
        move(b, x + side, y);
      }
    }
  }
  function spread(wave, x, y, strength, start) {
    const id = y * level.W + x;
    if (steel(x, y) || strength <= (wave.seen.get(id) ?? 0)) return;
    wave.seen.set(id, strength);
    const cell = tile(x, y), victim = bombAt(x, y) || monsterAt(x, y) || explosiveAt(x, y);
    const ju = opts.getJu(), hitJu = ju.gx === x && ju.gy === y;
    const obstacle = victim || hitJu || rockAt(x, y);
    const loss = obstacle ? 7 : cell.dug ? 0 : cell.brick ? 10 : 7;
    blastTerrain(cell);
    opts.burn?.(x, y);
    window.BJRocks?.shatter({ x, y });
    if (victim) blastHit(victim);
    if (hitJu && !wave.hit) {
      opts.damage(HIT, true);
      wave.hit = true;
    }
    const blast = { type: WAVE, x, y, start };
    sequence(blast, 0, start);
    effects.push(blast);
    const remaining = strength - loss - 1;
    if (remaining > 0) wave.front.push({ x, y, remaining, next: start + 4 * blast.frameMs });
  }
  function advanceWaves() {
    for (const wave of waves) {
      for (let i = wave.front.length - 1; i >= 0; i--) {
        const { x, y, remaining, next } = wave.front[i];
        if (clock < next) continue;
        wave.front.splice(i, 1);
        for (let d = 0; d < 4; d++) spread(wave, x + dx[d], y + dy[d], remaining, next);
      }
    }
    waves = waves.filter((w) => w.front.length);
  }
  function steel(x, y) {
    const c = tile(x, y);
    if (!c) return true;
    const front = c.b2 ?? c.val;
    return front == null ? !c.dug && c.cat === "solid" : front === 0 || front === 68;
  }
  const replacement = new Map([
    [46, 47],
    [66, 67],
    [67, 66],
    [69, 70],
    [72, 73],
    [76, 77],
    [79, 78],
    [80, 78],
    [81, 78],
    [84, 85],
    [86, 87],
    [88, 89],
    [90, 91],
    [92, 93]
  ]);
  function damageLayer(id) {
    if (id == null || id >= 97 || id === 68) return id;
    if (id >= 56 && id <= 61) return 255;
    if (replacement.has(id)) return replacement.get(id);
    const soft = id >= 2 && id <= 7 || id >= 12 && id <= 14 || id >= 23 && id <= 37 || id >= 70 && id <= 78 || id >= 85;
    wallSeed = Math.imul(wallSeed, 1664525) + 1013904223 >>> 0;
    return (wallSeed & 32767) >> 3 <= (soft ? 512 : 256) ? 255 : id;
  }
  function blastTerrain(cell) {
    cell.dug = true;
    cell.b3 = 255;
    cell.b0 = damageLayer(cell.b0);
    cell.b1 = cell.b0 === 255 ? 255 : damageLayer(cell.b1);
  }
  function kill(m) {
    window.BJAudio?.at(m.type === CACTUS ? "Monster1Death" : "Monster2Death", m);
    m.alive = false;
    if (indicatorsAt == null && monsters.filter((e) => e.alive).length <= 6) indicatorsAt = clock;
    const points = opts.kill(m) ?? 10;
    effects.push(killEffect(m, points));
  }
  function blastHit(victim) {
    if (victim.type === CACTUS || victim.type === PURPLE) kill(victim);
    else if (!crate(victim) && (victim.falling || victim.motion?.dy)) victim.alive = false;
    else explode(victim);
  }
  function hitCell(x, y, source, center) {
    if (steel(x, y)) return;
    blastTerrain(tile(x, y));
    opts.burn?.(x, y);
    if (!source.crush) window.BJRocks?.shatter({ x, y });
    const next = bombAt(x, y) || explosiveAt(x, y);
    if (next && at(next, x, y)) blastHit(next);
    const victim = monsterAt(x, y);
    if (victim) kill(victim);
    const ju = opts.getJu();
    if (!source.hit && ju.gx === x && ju.gy === y) {
      source.hit = true;
      opts.damage(HIT, true);
    }
    const frameMs = 50 + Math.floor((window.BJRandom || Math.random)() * 25);
    effects.push({ x, y, start: clock, frameMs });
    if (center) {
      source.next = clock + frameMs * 4;
      splashes.push(source);
    }
  }
  function insideBlast(m, origin) {
    const left = remainingStride(m);
    const x = m.x + (left ? left * (m.tween.x - m.x) : 0);
    const y = m.y + (left ? left * (m.tween.y - m.y) : 0);
    return m.alive && Math.abs(x - origin.x) <= 1.5 && Math.abs(y - origin.y) <= 1.5;
  }
  function explode(b, contact) {
    if (!b?.alive) return false;
    const crush = b.type === CACTUS || b.type === PURPLE;
    const clip = b.type === BOTTLE ? "BottleStrike" : b.type === MINE ? "MineStrike" : b.type === BIG_BOMB ? "BBombExplode" : b.type === 25 ? "BBombBonusExplode" : b.type === 14 ? "BombsExplode" : "BombExplode";
    window.BJAudio?.at(clip, b, 0.65, 110);
    if (crush) kill(b);
    else b.alive = false;
    if (b.type === BIG_BOMB) {
      const wave = { seen: new Map(), front: [], hit: false };
      waves.push(wave);
      spread(wave, b.x, b.y, 10, clock);
    } else {
      if (contact?.alive && b.type !== GRENADE) kill(contact);
      hitCell(b.x, b.y, {
        x: b.x,
        y: b.y,
        crush,
        impact: b.struck || b.type === MINE,
        mine: b.type === MINE,
        targets: b.type === MINE || b.type === GRENADE ? monsters.filter((m) => (b.type === MINE || m.type === PURPLE) && insideBlast(m, b)) : null,
        vialImpact: b.type === BOTTLE && b.falling,
        hit: false,
        contact: b.type === GRENADE ? contact : null
      }, true);
    }
    return true;
  }
  function advanceSplashes() {
    const due = splashes.filter((s) => s.next <= clock);
    if (!due.length) return;
    splashes = splashes.filter((s) => s.next > clock);
    for (const s of due) {
      if (s.impact) window.BJRocks?.shatter(s);
      const occupant = (s.mine || s.vialImpact) && monsterAt(s.x, s.y);
      if (occupant) kill(occupant);
      for (let y = s.y - 1; y <= s.y + 1; y++) {
        for (let x = s.x - 1; x <= s.x + 1; x++) {
          if (x !== s.x || y !== s.y) hitCell(x, y, s, false);
        }
      }
      for (const m of monsters) {
        if (!m.alive || !s.mine && m.type !== PURPLE) continue;
        if (s.targets?.includes(m) || insideBlast(m, s)) kill(m);
      }
      if (s.contact?.alive) kill(s.contact);
    }
  }
  function monsterStep() {
    const step = level.expert ? 15 : 10;
    if (!level.frozen && !level.freezeRamp) return step;
    level.freezeRamp = level.frozen ? Math.min(2048, level.freezeRamp + 10) : Math.max(0, level.freezeRamp - 10);
    const scaled = level.freezeCarry + step * (1024 - (level.freezeRamp >> 1));
    level.freezeCarry = scaled & 1023;
    return scaled >> 10;
  }
  function tick() {
    const ju = opts.getJu();
    if (splashes.length) advanceSplashes();
    if (strikes.length) {
      for (const p of strikes) if (clock >= p.due && p.victim.alive) explode(p.victim);
      strikes = strikes.filter((p) => p.victim.alive);
    }
    const elapsed = monsterStep();
    for (const m of monsters) {
      if (!m.alive) continue;
      if (elapsed !== 10) {
        const delay = 10 - elapsed;
        m.next += delay;
        m.started += delay;
        if (m.tween) m.tween.start += delay;
      }
      if (elapsed) advance(m, ju);
    }
    for (const m of missiles) if (m.alive) advanceMissile(m);
    if (missiles.length) missiles = missiles.filter((m) => m.alive);
    if (waves.length) advanceWaves();
    bombs.sort((a, b) => (level.gravity ?? 1) * (b.y - a.y));
    for (const b of bombs) if (b.alive) gravity(b, ju);
    bombs = bombs.filter((b) => b.alive);
    pruneEffects();
  }
  function pruneEffects() {
    if (exhaust.length) exhaust = exhaust.filter((p) => (clock - p.start) * p.rate < 12);
    effects = effects.filter((e) => clock - e.start < (e.points ? POINTS_MS : 4 * e.frameMs));
  }
  function updateEffects(ms) {
    clock += ms;
    pruneEffects();
  }
  function update(ms) {
    remainder += ms;
    while (remainder >= 10) {
      clock += 10;
      tick();
      remainder -= 10;
    }
  }
  function remainingStride(e) {
    const tr = e.tween;
    return tr ? Math.max(0, 1 - (clock - tr.start) / tr.duration) : 0;
  }
  function render(ctx, cam) {
    const art = window.BJArt;
    function sprite(e) {
      if (!e.alive) return;
      let x = e.x * PITCH + 40 - cam.x, y = e.y * PITCH + PITCH - cam.y;
      if (e.push) {
        const ju = opts.getJu();
        x += ju.px - ju.gx * PITCH;
        y += ju.py - ju.gy * PITCH;
      }
      const left = remainingStride(e);
      if (left) {
        x += (e.tween.x - e.x) * PITCH * left;
        y += (e.tween.y - e.y) * PITCH * left;
      }
      if (e.surface) y -= 42;
      if (x < -80 || x > 880 || y < -80 || y > 760) return;
      const frame = Math.floor((clock - e.started) / e.frameMs);
      const frozen = (e.type === PURPLE || e.type === CACTUS) && level.freezeMs;
      if (frozen) window.BJParticles?.freeze(ctx, x, y, clock, e.type, level.freezeMs, true);
      art.drawActor(ctx, e.type, e.state, frame, Math.round(x), Math.round(y));
      if (frozen) window.BJParticles?.freeze(ctx, x, y, clock, e.type, level.freezeMs);
    }
    for (const p of exhaust) {
      const t = clock - p.start;
      art.draw(
        ctx,
        "exhaust",
        Math.floor(t * p.rate),
        p.x + p.vx * t - 20 * p.depth - cam.x,
        p.y + p.vy * t + (level.gravity ?? 1) * 14715e-9 * t * t + 10 * p.depth - cam.y,
        p.id
      );
    }
    for (const m of monsters) sprite(m);
    for (const b of bombs) sprite(b);
    for (const m of missiles) sprite(m);
  }
  const orbs = [
    [52, 49, 17, 9, 9],
    [92, 76, 13, 7, 7],
    [224, 98, 10, 5, 6],
    [13, 115, 6, 3, 4],
    [133, 47, 17, 9, 9],
    [119, 75, 13, 7, 7],
    [100, 99, 10, 5, 6],
    [7, 115, 6, 3, 4]
  ];
  const orbOrder = [0, 1, 0, 2, 1, 3, 2, 3];
  const digits = [
    [34, 0, 16, -2, 13],
    [114, 0, 13, 0, 12],
    [0, 0, 17, -3, 13],
    [50, 0, 16, -2, 13],
    [17, 0, 17, -3, 13],
    [66, 0, 16, -2, 13],
    [82, 0, 16, -2, 13],
    [98, 0, 16, -1, 14],
    [0, 22, 16, -2, 13],
    [16, 22, 16, -2, 13]
  ];
  function effectSheet(name) {
    if (typeof Image === "undefined") return null;
    const sheet = new Image();
    sheet.src = "/assets/games/beetleju/assets/sprites/" + name + ".png";
    return sheet;
  }
  const bubbles = effectSheet("SpriteParts"), numbers = effectSheet("GameScrFontSmall");
  const indicators = effectSheet("SpriteGameScr");
  const arrows = [
    [235, 22, 10, 11, 1, 0],
    [241, 53, 8, 13, 1, 5],
    [225, 0, 10, 11, 1, 9],
    [237, 35, 12, 9, 6, 0],
    null,
    [237, 44, 12, 9, 6, 7],
    [245, 11, 10, 11, 10, 0],
    [233, 53, 8, 13, 8, 5],
    [225, 22, 10, 11, 10, 9],
    [225, 11, 10, 11, 1, 0],
    [245, 22, 8, 13, 1, 5],
    [235, 11, 10, 11, 1, 9],
    [225, 42, 12, 9, 6, 0],
    null,
    [225, 33, 12, 9, 6, 7],
    [235, 0, 10, 11, 10, 0],
    [225, 51, 8, 13, 8, 5],
    [245, 0, 10, 11, 10, 9]
  ];
  function drawIndicators(ctx, cam) {
    if (indicatorsAt == null || !indicators?.naturalWidth) return;
    const gap = Math.max(0, Math.round(20 - (clock - indicatorsAt) * 0.04));
    for (const m of monsters) {
      if (!m.alive) continue;
      const tr = m.tween, left = remainingStride(m);
      const x = Math.round((m.x + (left ? left * (tr.x - m.x) : 0)) * PITCH + 40 - cam.x);
      const y = Math.round((m.y + (left ? left * (tr.y - m.y) : 0)) * PITCH + 40 - cam.y);
      const col = x < 0 ? 0 : x >= 800 ? 2 : 1;
      const row = y < 0 ? 0 : y >= 600 ? 2 : 1;
      if (col === 1 && row === 1) continue;
      const [u, v, w, h, ox, oy] = arrows[(m.type === CACTUS ? 9 : 0) + col * 3 + row];
      const px = (col === 1 ? x : col ? 800 + gap : -gap) - ox;
      const py = (row === 1 ? y : row ? 600 + gap : -gap) - oy;
      if (px + w > 0 && py + h > 0 && px < 800 && py < 600)
        ctx.drawImage(indicators, u, v, w, h, px, py, w, h);
    }
  }
  let mask;
  function killEffect(m, points) {
    const tr = m.tween, left = remainingStride(m);
    const x = m.x + (left ? left * (tr.x - m.x) : 0);
    const y = m.y + (left ? left * (tr.y - m.y) : 0);
    let seed = m.y * level.W + m.x + clock * 31;
    function sample() {
      seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
      return (seed >>> 17) / 32768;
    }
    const cloud = [];
    const e = {
      x,
      y,
      start: clock,
      points,
      type: m.type,
      cloud,
      vx: sample() * 50 - 25,
      vy: sample() * 50 - 25
    };
    if (!window.BJArt?.drawActor) return e;
    if (!mask) {
      const surface = typeof OffscreenCanvas === "undefined" ? window.document?.createElement?.("canvas") : new OffscreenCanvas(128, 128);
      if (!surface) return e;
      surface.width = surface.height = 128;
      mask = surface.getContext("2d", { willReadFrequently: true });
      if (!mask) return e;
    }
    mask.clearRect(0, 0, 128, 128);
    const frame = Math.floor((clock - m.started) / m.frameMs);
    window.BJArt.drawActor(mask, m.type, m.state, frame, 64, 104);
    const pixels = mask.getImageData(0, 0, 128, 128).data;
    for (let dy2 = -63; dy2 <= 63; dy2 += 7) {
      for (let dx2 = -63; dx2 <= 63; dx2 += 7) {
        if (!pixels[((dy2 + 64) * 128 + dx2 + 64) * 4 + 3]) continue;
        const speed = 1 + 4 * sample(), angle = 6.28 * sample();
        const rate = 1 / 150 - sample() / 600, depth = sample() - 0.5;
        cloud.push({
          x: dx2 - 20 * depth,
          y: dy2 + 10 * depth,
          rate,
          vx: speed * Math.cos(angle),
          vy: -speed * Math.sin(angle)
        });
      }
    }
    return e;
  }
  function drawKill(ctx, e, cam) {
    const x = e.x * PITCH + 40 - cam.x, y = e.y * PITCH + 40 - cam.y;
    if (x < -100 || x > 900 || y < -60 || y > 760) return;
    const ms = clock - e.start, t = ms / 1e3, gravity2 = level.gravity ?? 1;
    if (bubbles?.naturalWidth && ms < 1600) {
      for (const p of e.cloud) {
        const frame = orbOrder[Math.floor(ms * p.rate)];
        if (frame === void 0) continue;
        const [u, v, size, ox, oy] = orbs[(e.type === CACTUS ? 0 : 4) + frame];
        const dx2 = p.x + p.vx * t;
        const dy2 = p.y + p.vy * t - gravity2 * 14.715 * t * t;
        ctx.drawImage(
          bubbles,
          u,
          v,
          size,
          size,
          Math.round(x + dx2) - ox,
          Math.round(y + dy2) - oy,
          size,
          size
        );
      }
    }
    const text = String(e.points);
    const cx = x + e.vx * t, cy = y + e.vy * t - gravity2 * 9.81 * t * t;
    if (numbers?.naturalWidth) {
      let width = 0;
      for (const digit of text) width += digits[digit][4];
      let left = Math.round(cx - width / 2);
      for (const digit of text) {
        const [u, v, w, offset, advance2] = digits[digit];
        ctx.drawImage(numbers, u, v, w, 22, left + offset, Math.round(cy) - 11, w, 22);
        left += advance2;
      }
    } else {
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "italic 900 24px Arial, sans-serif";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#6c9c30";
      ctx.fillStyle = "#fff";
      ctx.strokeText(text, cx, cy);
      ctx.fillText(text, cx, cy);
      ctx.restore();
    }
  }
  function renderEffects(ctx, cam) {
    const art = window.BJArt;
    for (const e of effects) {
      if (e.type === WAVE) {
        const frame = Math.floor((clock - e.start) / e.frameMs);
        if (frame < 4) art.drawActor(
          ctx,
          WAVE,
          0,
          frame,
          e.x * PITCH + 40 - cam.x,
          e.y * PITCH + PITCH - cam.y
        );
        continue;
      }
      if (e.points) continue;
      art.draw(
        ctx,
        "blast",
        Math.floor((clock - e.start) / e.frameMs),
        e.x * PITCH + 40 - cam.x,
        e.y * PITCH + PITCH - cam.y
      );
    }
    for (const e of effects) if (e.points) drawKill(ctx, e, cam);
  }
  window.BJCombat = {
    landPickup: (item) => explosivePickup(item) && explode(item),
    rockLanded({ x, y }) {
      const below = y + (level.gravity ?? 1);
      const b = bombAt(x, below);
      if (b) b.struck = true;
      const pack = explosiveAt(x, below);
      if (pack) {
        pack.struck = true;
        if (pack.type === 25) punch(pack);
        else strikes.push({ victim: pack, due: clock });
      }
    },
    init,
    update,
    render,
    drawIndicators,
    fire,
    occupancy,
    reclaim,
    renderEffects,
    updateEffects,
    push,
    finishPush,
    canEnter(x, y) {
      if (monsterAt(x, y) || monsters.some((m) => m.alive && m.reserved === y * level.W + x)) return false;
      if (explosiveAt(x, y)?.motion) return false;
      const b = bombAt(x, y);
      return !b || reclaimable(b) || b.slipping && b.tween.x === x && b.tween.y === y;
    },
    isSolid: (x, y) => bombs.some((b) => at(b, x, y) && !b.surface),
    crush: ({ x, y }) => explode(monsterAt(x, y)),
    ammo: (slot = 0) => supply[slot],
    selected: () => selected,
    select,
    cycle,
    replenish,
    count(type) {
      let alive = 0;
      for (const m of monsters) if (m.alive && (type == null || m.type === type)) alive++;
      return alive;
    }
  };
})();
