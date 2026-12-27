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
const base = "/assets/images/thoughts/beetle-ju/" + (document.body.classList.contains("bj-notes") ? "dev/" : "");
const sheet = new Image();
function stamp(ctx2, image, index, x, y) {
  ctx2.drawImage(image, index % 8 * 108, Math.floor(index / 8) * 108, 108, 108, Math.round(x - 54), Math.round(y - 75), 108, 108);
}
const canvas = document.getElementById("bj-walk");
const ctx = canvas.getContext("2d");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
let visible = false, ready = false, loading = false;
let width = 0, time = 0, last = 0, request = 0;
function patrol(ms, w) {
  const inset = 46, radius = 48, left = inset + radius, right = w - left;
  const straight = Math.max(1, right - left), turn = Math.PI * radius;
  const half = straight + turn;
  const d = (3.32 * half - ms * 0.118 % (2 * half)) % (2 * half);
  const ceiling = d >= half, leg = d % half;
  if (leg < straight) return ceiling ? [right - leg, inset, -Math.PI] : [left + leg, 188 - inset, 0];
  const a = (leg - straight) / radius;
  const dx = radius * Math.sin(a), dy = radius * Math.cos(a);
  return ceiling ? [left - dx, 94 - dy, -Math.PI - a] : [right + dx, 94 + dy, -a];
}
function draw() {
  ctx.clearRect(0, 0, width, 188);
  for (const edge of [8, width - 64]) {
    ctx.save();
    ctx.translate(edge, 132);
    ctx.scale(0.7, 0.7);
    stamp(ctx, sheet, 30, 34, 60);
    ctx.restore();
  }
  const [x, y, angle] = patrol(time, width);
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.rotate(angle);
  stamp(ctx, sheet, Math.floor(time / 65) % 10, 0, 25);
  ctx.restore();
  const lane = Math.max(1, width - 82);
  const t = (1.31 + time * 0.083 / lane) % 2;
  const foot = 41 + lane * Math.min(t, 2 - t);
  ctx.beginPath();
  ctx.ellipse(foot, 185, 30, 3, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0,0,0,.48)";
  ctx.fill();
  stamp(ctx, sheet, (t < 1 ? 20 : 10) + Math.floor(time / 72) % 10, foot, 164);
}
function resize() {
  width = canvas.clientWidth;
  canvas.width = width;
  if (ready) draw();
}
function frame(now) {
  if (now - last >= 1e3 / 32) {
    if (last) time += Math.min(now - last, 80);
    last = now;
    draw();
  }
  request = requestAnimationFrame(frame);
}
function sync() {
  cancelAnimationFrame(request);
  last = 0;
  if (!visible || document.hidden) return;
  if (!ready) {
    if (!loading) {
      loading = true;
      sheet.src = base + "patrol.webp";
      sheet.decode().then(() => {
        ready = true;
        resize();
        sync();
      }).catch(() => {
        canvas.hidden = true;
      });
    }
    return;
  }
  if (!motion.matches) request = requestAnimationFrame(frame);
}
motion.addEventListener("change", sync);
document.addEventListener("visibilitychange", sync);
new ResizeObserver(resize).observe(canvas);
new IntersectionObserver((entries) => {
  visible = entries.at(-1).isIntersecting;
  sync();
}).observe(canvas);
const blob = document.getElementById("bj-blob");
if (blob) {
  let paintBlob2 = function() {
    pen.clearRect(0, 0, 108, 108);
    stamp(pen, biomass, sequence[index++ % sequence.length], 54, 75);
  }, syncBlob2 = function() {
    clearInterval(timer);
    if (!onScreen || document.hidden) return;
    paintBlob2();
    if (!motion.matches) timer = setInterval(paintBlob2, 115);
  };
  var paintBlob = paintBlob2, syncBlob = syncBlob2;
  const biomass = new Image();
  biomass.src = base + "biomass.webp";
  const pen = blob.getContext("2d"), sequence = [0, 1, 2, 3, 3, 2];
  pen.scale(3, 3);
  let onScreen = false, timer, index = 0;
  biomass.decode().then(() => {
    new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      syncBlob2();
    }).observe(blob);
    motion.addEventListener("change", syncBlob2);
    document.addEventListener("visibilitychange", syncBlob2);
  }).catch(() => {
    blob.hidden = true;
  });
}
