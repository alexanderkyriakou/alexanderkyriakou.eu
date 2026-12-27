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
export function wireTouch(cabinet, full, close, fitTab, restoreFocus) {
  if (!matchMedia("(pointer: coarse)").matches && !(navigator.maxTouchPoints && matchMedia("(hover: none)").matches)) return false;
  const $ = (id) => document.getElementById(id);
  const launch = $("touch-launch"), turn = $("touch-turn"), game = $("game");
  const pad = $("touch-pad"), board = $("board"), controls = $("touch-controls");
  const result = $("touch-result"), name = $("touch-name"), next = $("touch-next");
  const portrait = matchMedia("(orientation: portrait)");
  const active = () => document.fullscreenElement === cabinet || cabinet.classList.contains("bj-tab-view");
  const playing = () => !game.hidden && !game.classList.contains("bj-waiting") && !window.BJGameEnd?.active();
  const send = (key, type) => board.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true, cancelable: true }));
  const tap = (key) => {
    send(key, "keydown");
    send(key, "keyup");
  };
  let pointer, held, lastStage;
  function steer(button) {
    if (held === button) return;
    if (held) {
      held.classList.remove("pressed");
      send(held.dataset.key, "keyup");
    }
    held = button;
    if (held) {
      held.classList.add("pressed");
      send(held.dataset.key, "keydown");
    }
  }
  function release() {
    steer(null);
    pointer = void 0;
  }
  function move(e) {
    if (pointer !== e.pointerId) return;
    const rect = pad.getBoundingClientRect();
    const x = e.clientX - rect.left - rect.width / 2, y = e.clientY - rect.top - rect.height / 2;
    const distance = Math.max(Math.abs(x), Math.abs(y)) / rect.width;
    if (distance < 0.11 || distance > 0.73) return steer(null);
    const dir = Math.abs(x) > Math.abs(y) ? x < 0 ? "Left" : "Right" : y < 0 ? "Up" : "Down";
    steer(pad.querySelector('[data-key="Arrow' + dir + '"]'));
  }
  pad.addEventListener("pointerdown", (e) => {
    if (pointer !== void 0 || e.button !== 0) return;
    e.preventDefault();
    pointer = e.pointerId;
    pad.setPointerCapture(pointer);
    move(e);
  });
  pad.addEventListener("pointermove", move);
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    pad.addEventListener(type, (e) => {
      if (pointer === e.pointerId) release();
    });
  }
  for (const button of pad.children) button.onclick = (e) => {
    if (!e.detail) tap(button.dataset.key);
  };
  for (const [id, key] of [["touch-fire", " "], ["touch-switch", "Enter"]]) {
    const button = $(id);
    button.onpointerdown = (e) => {
      if (e.button === 0) {
        e.preventDefault();
        tap(key);
      }
    };
    button.onclick = (e) => {
      if (!e.detail) tap(key);
    };
  }
  const pause = () => {
    release();
    if (playing()) tap("Escape");
  };
  $("touch-pause").onclick = pause;
  next.onclick = () => tap("Enter");
  $("touch-share").onclick = () => tap("s");
  name.onfocus = () => name.select();
  name.onkeydown = (e) => e.stopPropagation();
  controls.oncontextmenu = (e) => e.preventDefault();
  window.addEventListener("blur", release);
  document.addEventListener("visibilitychange", release);
  function sync() {
    const open = active(), rotate = open && portrait.matches;
    cabinet.classList.toggle("touch-open", open);
    launch.hidden = open;
    close.hidden = !open;
    full.setAttribute("aria-pressed", String(open));
    turn.hidden = !rotate;
    if (!open || rotate) pause();
    controls.hidden = !open || rotate || !playing();
    if (controls.hidden) release();
    const stage = window.BJGameEnd?.stage();
    result.hidden = !open || rotate || game.hidden || !["winpanel", "panel", "entry", "scores"].includes(stage);
    if (!result.hidden && stage !== lastStage) {
      const state = window.BJGameEnd.state;
      name.hidden = stage !== "entry";
      if (!name.hidden) name.value = state.pending.name;
      $("touch-share").hidden = stage !== "scores" || !state.result;
      next.textContent = stage === "scores" ? "menu" : stage === "entry" ? "save" : stage === "winpanel" && state.hasNext ? "next level" : "scores";
    }
    if (!result.hidden || !window.BJGameEnd?.active()) lastStage = stage;
  }
  async function enter() {
    if (active()) return;
    try {
      await cabinet.requestFullscreen({ navigationUI: "hide" });
    } catch {
      fitTab(true);
    }
    sync();
    try {
      await screen.orientation.lock("landscape");
    } catch {
    }
  }
  function leave() {
    try {
      screen.orientation.unlock();
    } catch {
    }
    sync();
    launch.focus({ preventScroll: true });
  }
  launch.onclick = enter;
  full.onclick = enter;
  close.onclick = () => {
    if (document.fullscreenElement === cabinet) document.exitFullscreen();
    else {
      fitTab(false);
      leave();
    }
  };
  document.addEventListener("fullscreenchange", () => {
    if (active()) {
      sync();
      restoreFocus();
    } else leave();
  });
  portrait.addEventListener("change", sync);
  window.addEventListener("focus", sync);
  document.addEventListener("bjpage:stage", sync);
  new MutationObserver(sync).observe(game, { attributes: true, attributeFilter: ["class", "hidden"] });
  cabinet.classList.add("bj-touch");
  sync();
  return true;
}
