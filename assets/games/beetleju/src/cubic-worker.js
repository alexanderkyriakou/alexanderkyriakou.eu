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
"use strict";
function axis(scale2) {
  return Array.from({ length: scale2 }, (_, phase) => {
    const source = (phase + 0.5) / scale2 - 0.5, delta = Math.floor(source);
    const t = source - delta, u = 1 - t;
    const inner = (x) => 1 + x * x * (1.45 * x - 2.45);
    return { delta, weights: [-0.55 * t * u * u, inner(t), inner(u), -0.55 * u * t * t] };
  });
}
let scale, phases;
function cubic(input) {
  const { width: w, height: h, data: src } = input;
  const output = new ImageData(w * scale, h * scale), dst = output.data;
  const stride = 4 * scale * w;
  const temp = new Float32Array(stride * h);
  for (let x = 0; x < w * scale; x++) {
    const { delta, weights } = phases[x % scale], u = Math.floor(x / scale) + delta;
    const offsets = [-1, 0, 1, 2].map((n) => 4 * Math.max(0, Math.min(w - 1, u + n)));
    for (let y = 0; y < h; y++) {
      const out = y * stride + 4 * x;
      for (let j = 0; j < 4; j++) {
        const p = 4 * w * y + offsets[j], alpha = src[p + 3] * weights[j];
        for (let k = 0; k < 3; k++) temp[out + k] += src[p + k] * alpha / 255;
        temp[out + 3] += alpha;
      }
    }
  }
  for (let y = 0; y < h * scale; y++) {
    const { delta, weights } = phases[y % scale], v = Math.floor(y / scale) + delta;
    const rows = [-1, 0, 1, 2].map((n) => stride * Math.max(0, Math.min(h - 1, v + n)));
    for (let x = 0; x < w * scale; x++) {
      const u = Math.floor(x / scale) + phases[x % scale].delta, out = y * stride + 4 * x;
      const l = 4 * Math.max(0, u), r = 4 * Math.min(w - 1, u + 1);
      const a = rows[1] / scale + l, b = rows[1] / scale + r, c = rows[2] / scale + l, d = rows[2] / scale + r;
      for (let k = 3; k >= 0; k--) {
        let value = 0;
        for (let j = 0; j < 4; j++) value += temp[rows[j] + 4 * x + k] * weights[j];
        const A = k === 3 ? src[a + 3] : src[a + k] * src[a + 3] / 255;
        const B = k === 3 ? src[b + 3] : src[b + k] * src[b + 3] / 255;
        const C = k === 3 ? src[c + 3] : src[c + k] * src[c + 3] / 255;
        const D = k === 3 ? src[d + 3] : src[d + k] * src[d + 3] / 255;
        value = Math.max(Math.min(A, B, C, D), Math.min(Math.max(A, B, C, D), value));
        dst[out + k] = k === 3 ? value : 255 * value / dst[out + 3];
        if (!dst[out + 3]) break;
      }
    }
  }
  return output;
}
async function pack(sheet, pages) {
  const image = sheet.image;
  const original = new OffscreenCanvas(image.width, image.height).getContext("2d", { willReadFrequently: true });
  original.drawImage(image, 0, 0);
  image.close();
  const packed = [];
  const frames = sheet.frames.map(([x, y, w, h], id) => ({ x, y, w, h, id })).sort((a, b) => b.h - a.h);
  let group = [], top = 0, next = 0, height = 0, width = 0;
  async function flush() {
    const page = new ImageData(width * scale, height * scale);
    for (const { x, y, w, h, id } of group) {
      const [, dx, dy] = packed[id];
      const scaled = cubic(original.getImageData(x, y, w, h));
      const stride = scaled.width * 4;
      for (let row = 0; row < scaled.height; row++) {
        page.data.set(scaled.data.subarray(row * stride, (row + 1) * stride), 4 * ((row + dy) * page.width + dx));
      }
    }
    pages.push(await createImageBitmap(page));
    group = [];
    top = next = height = width = 0;
  }
  for (const f of frames) {
    if (next + f.w > 1024) {
      top = height;
      next = 0;
    }
    if (top + f.h > 1024) await flush();
    packed[f.id] = [pages.length, next * scale, top * scale];
    next += f.w;
    height = Math.max(height, top + f.h);
    width = Math.max(width, next);
    group.push(f);
  }
  if (group.length) await flush();
  return packed;
}
self.onmessage = async ({ data }) => {
  try {
    scale = data.scale === 3 ? 3 : 2;
    phases = axis(scale);
    const pages = [], terrain = [];
    for (const sheet of data.terrain) terrain.push(await pack(sheet, pages));
    const action = await pack(data.action, pages);
    self.postMessage({ pages, terrain, action, scale }, pages);
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
