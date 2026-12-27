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
  const pitch = 80;
  const particles = [];
  const orbit = [];
  let shieldTime;
  const ringFrames = [
    [107, 116, 3, 3, 1, 0],
    [250, 115, 5, 5, 2, 1],
    [118, 110, 7, 7, 3, 2],
    [194, 101, 9, 9, 4, 3],
    [99, 48, 19, 16, 9, 6],
    [99, 28, 23, 20, 11, 7]
  ];
  const ringOrder = [0, 1, 2, 1, 3, 2, 4, 3, 4, 5];
  const parts = typeof Image === "undefined" ? null : new Image();
  if (parts) parts.src = "/assets/games/beetleju/assets/sprites/SpriteParts.png";
  let seed;
  function reset() {
    particles.length = 0;
    orbit.length = 0;
    shieldTime = -10;
    seed = 4301680;
  }
  reset();
  function draw() {
    seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
    return (seed >>> 17) / 32768;
  }
  function absorb(px, py) {
    const count = 20 + Math.floor(10 * draw());
    for (let i = 0; i < count; i++) {
      const speed = 2e-3 + 5e-3 * draw();
      const angle = 6.282 * draw();
      const rate = 1 / 150 - draw() / 600;
      const y = py + 15 + Math.floor(50 * draw());
      const x = px + 25 + Math.floor(30 * draw());
      particles.push({
        x,
        y,
        age: 0,
        rate,
        shield: true,
        vx: speed * Math.cos(angle),
        vy: -speed * Math.sin(angle)
      });
    }
  }
  function emit(kind, px, py, fatal = false) {
    if (kind === "shield") return absorb(px, py);
    const hurt = kind === "hurt";
    const count = hurt && fatal ? 30 + Math.floor(20 * draw()) : 15 + Math.floor((hurt ? 5 : 15) * draw());
    for (let i = 0; i < count; i++) {
      const speed = hurt ? 0.1 + 0.05 * draw() : 0.02 + 0.02 * draw();
      const angle = 6.28 * draw();
      const rate = hurt ? 1e-3 - draw() / 3e3 : 0.02 - 0.01 * draw();
      const depth = draw() - 0.5;
      const y = py + 40 + (hurt ? 0 : Math.floor(60 * draw()) - 30);
      const x = px + 40 + (hurt ? 0 : Math.floor(40 * draw()) - 20);
      particles.push({
        x,
        y,
        depth,
        rate,
        age: 0,
        hurt,
        vx: speed * Math.cos(angle),
        vy: -speed * Math.sin(angle),
        frame: hurt ? Math.floor(6 * draw()) : 0
      });
    }
  }
  function blocked(level, x, y, hurt) {
    if (x < 0 || y < 0 || x >= level.W || y >= level.H) return true;
    const index = y * level.W + x;
    if (!level.cells[index].dug) return true;
    if (!hurt) return false;
    return level.bio?.has(index) || window.BJRocks?.isSolid({ x, y }) || window.BJCombat?.occupancy({ x, y }) || level.pickups?.some((p) => p.alive && p.x === x && p.y === y);
  }
  function move(p, dt, level) {
    const x = Math.floor(p.x / pitch), y = Math.floor(p.y / pitch);
    const nx = p.x + dt * p.vx;
    const tx = Math.floor(nx / pitch);
    if (tx !== x && blocked(level, tx, y, p.hurt)) {
      p.vx *= -0.25;
      p.vy *= 1 - Math.exp(-0.6 * dt);
    } else p.x = nx;
    const gravity = (level.gravity ?? 1) * (p.hurt ? 4905e-7 : -2943e-8);
    const ny = p.y + dt * (p.vy + 0.5 * gravity);
    p.vy += dt * gravity;
    const ty = Math.floor(ny / pitch);
    if (ty !== y && blocked(level, Math.floor(p.x / pitch), ty, p.hurt)) {
      p.vy *= -0.25;
      p.vx *= 1 - Math.exp(-0.6 * dt);
    } else p.y = ny;
  }
  function update(dt, level) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += dt;
      if (p.age * p.rate >= (p.hurt ? 1 : p.shield ? ringOrder.length : 20)) {
        particles.splice(i, 1);
        continue;
      }
      for (let left = dt; left > 0; left -= 10) move(p, Math.min(10, left), level);
    }
  }
  function render(ctx, cam) {
    for (const p of particles) {
      if (p.shield) {
        if (parts?.naturalWidth) {
          const [u, v, w, h, ox, oy] = ringFrames[ringOrder[Math.floor(p.age * p.rate)]];
          ctx.drawImage(parts, u, v, w, h, Math.round(p.x - cam.x) - ox, Math.round(p.y - cam.y) - oy, w, h);
        }
        continue;
      }
      window.BJArt.draw(
        ctx,
        p.hurt ? "hurtHeart" : "pickupSpark",
        p.hurt ? p.frame : Math.floor(p.age * p.rate),
        p.x - cam.x - 20 * p.depth,
        p.y - cam.y + 20 + 10 * p.depth
      );
    }
  }
  const orbitParts = [
    [240, 114, 2, 2, 1, 2],
    [150, 116, 3, 3, 1, 2],
    [50, 111, 4, 4, 2, 3],
    [251, 105, 5, 5, 2, 3],
    [214, 71, 14, 14, 7, 7],
    [210, 85, 11, 12, 5, 6],
    [89, 89, 11, 11, 5, 5],
    [105, 88, 11, 11, 5, 5],
    [221, 85, 11, 12, 5, 6],
    [228, 71, 14, 14, 7, 7]
  ];
  const halo = [0, 0, 1, 0, 2, 1, 3, 2, 3, 2, 2, 1, 1, 0, 0];
  const lights = [0, 1, 2, 2, 1, 0];
  function orbitDot(ctx, cx, bottom, x, y, z, frame) {
    const [u, v, w, h, ox, oy] = orbitParts[frame];
    ctx.drawImage(
      parts,
      u,
      v,
      w,
      h,
      Math.round(cx + 40 * x - 10 * z) - ox,
      Math.round(bottom - 40 + 40 * y + 5 * z) - oy,
      w,
      h
    );
  }
  function orbitFrame(time, i, frames) {
    const rate = 0.02 - (i * 137 + 71) % 257 / (257 * 150);
    return frames[Math.floor(time * rate) % frames.length];
  }
  const sine = Math.sin(0.01), cosine = Math.cos(0.01), decay = Math.exp(-0.04);
  function follow(axis, goal) {
    const delta = axis.p - goal, v = axis.v;
    axis.p = goal + delta * cosine + v * 1e3 * sine;
    axis.v = ((-4 * v - 1e-3 * delta) * sine + (v - 4e-3 * delta) * cosine) * decay;
  }
  function protection(ctx, cx, bottom, time, behind = false, remaining = 3e4) {
    if (!parts?.naturalWidth) return;
    const count = Math.min(96, Math.floor(32 * remaining / 3e4));
    if (shieldTime > time || time - shieldTime > 1e3) {
      orbit.length = 0;
      shieldTime = time - 10;
    }
    for (; shieldTime < time; shieldTime += 10) {
      const t = shieldTime + 10;
      orbit.length = Math.min(orbit.length, count);
      for (let i = 0; i < count; i++) {
        const a = 628e-5 * t + (i >> 2) * 0.41866669;
        const x = 0.6 * Math.cos(a) * (i & 2 ? -1 : 1);
        const y = 0.75 * Math.sin(0.0018841885 * t + (i >> 2) * 0.08486487) * (i & 1 ? -1 : 1);
        const z = 0.6 * Math.sin(a);
        const dot = orbit[i] ??= [{ p: x, v: 0 }, { p: y, v: 0 }, { p: z, v: 0 }];
        follow(dot[0], x);
        follow(dot[1], y);
        follow(dot[2], z);
      }
    }
    for (let i = 0; i < orbit.length; i++) {
      const [x, y, z] = orbit[i];
      if (z.p > 0 !== behind) continue;
      orbitDot(ctx, cx, bottom, x.p, y.p, z.p, orbitFrame(time, i, halo));
    }
  }
  function freeze(ctx, cx, bottom, time, type, remaining, behind = false) {
    if (!parts?.naturalWidth) return;
    const count = Math.min(32, Math.floor(32 * remaining / 3e4));
    const gap = 0.75 * Math.sin(314e-5 * time);
    const rotation = 9.42 * Math.cos(157e-5 * time);
    for (let i = 0; i < count; i++) {
      const angle = rotation + (i >> 1) * 0.3925;
      const z = 0.6 * Math.cos(angle);
      if (z > 0 !== behind) continue;
      const side = i & 1 ? -1 : 1;
      const frame = (type === 10 ? 4 : 7) + orbitFrame(time, i, lights);
      orbitDot(ctx, cx, bottom, side * 0.6 * Math.sin(angle), side * gap, z, frame);
    }
  }
  function glints(ctx, cx, bottom, time, index, small, food = false) {
    ctx.save();
    ctx.fillStyle = food ? "#fff7b5" : "#d9e3ff";
    const width = small ? 46 : 74;
    const height = food ? 44 : small ? 56 : 74;
    for (let i = 0; i < 13; i++) {
      const t = time + index * 79 + i * 137;
      const phase = t % 580 / 580;
      const cycle = Math.floor(t / 580);
      const x = cx + (index * 13 + i * 31 + cycle * 17) % width - width / 2;
      const y = bottom - 4 - (i * 19 + cycle * 23) % height;
      const light = Math.sin(Math.PI * phase);
      ctx.globalAlpha = 0.85 * light;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(i + cycle + phase);
      const size = 6 * light;
      ctx.beginPath();
      ctx.moveTo(-size, 0);
      ctx.lineTo(-0.7, -0.7);
      ctx.lineTo(0, -size);
      ctx.lineTo(0.7, -0.7);
      ctx.lineTo(size, 0);
      ctx.lineTo(0.7, 0.7);
      ctx.lineTo(0, size);
      ctx.lineTo(-0.7, 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
  window.BJParticles = { reset, emit, update, render, glints, protection, freeze };
})();
