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
  let state = Math.floor(Math.random() * 4294967296);
  window.BJStageRandom = (seed, level) => {
    let current = seed + Math.imul(level, 2654435761) >>> 0;
    return () => {
      current = Math.imul(current, 1664525) + 1013904223 >>> 0;
      return (current & 32767) / 32768;
    };
  };
  window.BJRandom = () => {
    state = Math.imul(state, 1664525) + 1013904223 >>> 0;
    return (state & 32767) / 32768;
  };
})();
