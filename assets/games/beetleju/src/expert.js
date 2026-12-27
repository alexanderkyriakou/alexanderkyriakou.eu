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
export function expertMap(source) {
  const cells = atob(source.cells).replace(/[\x08-\x0b\x3e-\x41]/g, (ch, offset) => {
    if (offset % 5 === 4) return ch;
    const id = ch.charCodeAt(0);
    return String.fromCharCode(id <= 11 ? 38 + (id - 8) % 3 : 42 + (id - 62) % 3);
  });
  const entities = [], entityCells = [];
  let pending = 0;
  source.entities.forEach(([type, param, delta, extra], i) => {
    pending += delta;
    if (type === 27 || type === 38) return;
    entities.push([type, param, pending, extra]);
    entityCells.push(source.entityCells?.[i]);
    pending = 0;
  });
  return { ...source, cells: btoa(cells), entities, entityCells, expert: true };
}
if (typeof window !== "undefined") window.BJExpert = { expertMap };
