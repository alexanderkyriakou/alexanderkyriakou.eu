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
import { wireTouch } from "./touch.js?v=46";
(function() {
  "use strict";
  var ASSET = "/assets/games/beetleju/assets/";
  var ENC = ASSET + "encyclopedia/";
  var ENTRIES = [
    { title: "Player", icons: ["player.png", "player-2.png"], html: "<p>Beetle Ju is a small beetle whose dungeon is flooded with evil and treacherous monsters that appeared out of nowhere. Help Ju to clear his home from the aliens.</p>" },
    { title: "Blue Monster", icons: ["blue-purple-monster.png", "blue-purple-monster-2.png"], html: "<p>Ju's primary and, perhaps, the most dangerous enemy. Blue monsters always move along the walls and always try to turn left when there is an obstacle in their way. Blue monsters attack all objects they come across, be it an acid can, a grenade or the main character himself.</p>" },
    { title: "Cactusus", icons: ["cactus.png", "cactus-2.png"], html: "<p>This kind of monster is more cunning and treacherous than the first one and is not so easy to trap. Cactusus is smarter than the blue monster, it only attacks Ju and ignores all other objects. When it comes across an obstacle, it may take a left or a right turn, or go back.</p>" },
    { title: "Monsters", icons: ["monsters-goal.png", "monsters-goal-2.png"], html: "<p>To move to the next level Ju must destroy all monsters on the current level. A counter in the upper right-hand corner of the screen displays the numbers of remaining monsters.</p>" },
    { title: "", icons: ["cheat-codes.png", "cheat-codes-2.png"], html: "<p>These codes work in the original Windows game only. Using one resets the score:</p><ul><li>BJHEALTH - recover health</li><li>BJAMMO - extra Grenades</li><li>BJROCKET - extra Spray Missiles</li><li>BJBBOMB - an extra Big Bomb</li><li>BJCOLA - a bonus Drink</li><li>BJTIME - Freezer bonus</li><li>BJANTIG -Antigravitation bonus</li></ul>" },
    { title: "Plain Cell", icons: ["plain-cell.png", "plain-cell-2.png"], html: "<p>Monsters cannot move through these cells, but Ju can make his way through them.</p>" },
    { title: "Brick Block", icons: ["brick-block.png"], html: "<p>Ju cannot gnaw through this block, but he can destroy it with any explosive.</p>" },
    { title: "Steel Block", icons: ["steel-block.png", "steel-block-2.png"], html: "<p>This is the most durable object in the dungeon. The block is made of very hard steel, inherited from ancient civilizations, and there is no way to destroy it.</p>" },
    { title: "Food", icons: ["food.png", "food-2.png", "food-3.png"], html: "<p>When Ju fights monsters or just wanders along the corridors, he loses his vital energy. He can recuperate by eating berries, watermelons and other delicious things he comes across.</p><p>A green bar with a heart displays the current level of Ju's vital energy.</p>" },
    { title: "Ancient Treasures", icons: ["ancient-treasures.png", "ancient-treasures-2.png", "ancient-treasures-3.png"], html: "<p>These treasures were hidden in the ground long time ago. Ju can pick them up and add to his collection to score additional points.</p>" },
    { title: "Grenade", icons: ["grenade.png", "grenade-2.png"], html: "<p>The most basic and effective weapon Ju can use to fight monsters. It's an ordinary spray can that explodes, when hit or pressed, and destroys everything around. If you want to use a grenade, just throw it from a safe distance at monsters or an obstacle. You can also simply put the can on the ground and it will explode when a monster tries to push it.</p>" },
    { title: "Spray Missiles", icons: ["spray-missles.png", "spray-missles-2.png", "spray-missles-3.png"], html: "<p>One more object that Ju adapted for fighting the invaders. A skilful player can turn them into an effective weapon for destroying monsters in narrow passages.</p>" },
    { title: "Big Bomb", icons: ["big-bomb.png", "big-bomb-2.png"], html: "<p>The most powerful weapon invented by ancient civilizations. To use the bomb, just place it close to the group of monsters and run away!</p>" },
    { title: "Weapon", icons: ["weapon.png", "weapon-2.png", "weapon-3.png"], html: "<p>Your weapons are limited, but you can replenish your stock of ammo by picking up bonuses, found in the most inaccessible parts of the dungeon.</p><p>You can see the number of remaining ammo in the bottom left-hand corner of the screen.</p>" },
    { title: "Rock", icons: ["rock.png"], html: "<p>Rocks can also be used as a weapon. Ju can destroy monsters by dropping rocks on their heads or explosives beside them. Be careful with the rocks! When you dig the ground beside the rock, it may slip down and hurt Ju.</p>" },
    { title: "Bottle", icons: ["bottle.png"], html: "<p>Bottles with acid can be a powerful weapon in the hands of a skillful player, but you must be careful using them. The acid detonates when the bottle falls down or when a grenade explodes beside it.</p>" },
    { title: "Mine", icons: ["mine.png", "mine-2.png"], html: "<p>A treacherous device, made by monsters for destroying all living beings. When inactive, looks like a harmless balloon. But if you touch it, it immediately transforms into a huge time bomb. When monsters invented this technology, they didn't expect that it can be turned against them, but Ju learned how to operate the mine and now it's one of his best weapons.</p>" },
    { title: "Weights", icons: ["weights.png"], html: "<p>Artefacts of an ancient civilization that disappeared long time ago. You can use these objects to block a passage or trap a monster and drop a bomb on his head.</p>" },
    { title: "Biomass", icons: ["biomass.png"], html: "<p>Hazardous bacteria brought to Ju's world by aliens. Biomass is not dangerous when it is isolated from the outer space, but when its cell opens, it starts growing rapidly and destroys everything in its way. You'd better stay away from this mysterious extraterrestrial substance.</p>" },
    { title: "Drink", icons: ["drink.png"], html: "<p>Ju inherited the recipe for this beverage from his ancient ancestors. After drinking it, he becomes invulnerable to monster's attacks for some time. While the effect of the beverage lasts, you can see a practically invisible aura around Ju. When the aura disappears, it means that the effect of the beverage is over.</p>" },
    { title: "Freezer", icons: ["freezer.png"], html: "<p>This is a top-secret weapon invented by Ju's civilization. When this device is activated, it freezes all enemies, so that Ju could have some rest and install a few traps for monsters.</p>" },
    { title: "Antigravitation", icons: ["antigravitation.png"], html: "<p>The most obscure and mysterious phenomenon of the underground world. When this device is activated, gravitation around it disappears, and all objects start flying.</p>" },
    { title: "Teleport", icons: ["teleport.png"], html: "<p>Press the button on this device to instantly move from one part of the dungeon to another.</p>" }
  ];
  function $(id) {
    return document.getElementById(id);
  }
  var screens = { menu: $("menu"), game: $("game"), encyclopedia: $("encyclopedia") };
  var current = "menu";
  var encPage = 0;
  var listeners = [];
  function emit() {
    for (var i = 0; i < listeners.length; i++) {
      try {
        listeners[i](current);
      } catch (e) {
      }
    }
    document.dispatchEvent(new CustomEvent("bjpage:change", { detail: { screen: current } }));
  }
  function renderEnc() {
    var e = ENTRIES[encPage];
    if (!e) return;
    var title = $("ency-title");
    if (title) {
      title.textContent = e.title || "";
      title.style.display = e.title ? "" : "none";
    }
    var content = $("ency-content");
    if (content) content.innerHTML = e.html;
    $("ency-content").closest(".bj-ency-body").scrollTop = 0;
    var icons = $("ency-icons");
    if (icons) {
      icons.innerHTML = "";
      e.icons.forEach(function(src) {
        var im = new Image();
        im.src = ENC + src;
        im.alt = "";
        im.className = "bj-ency-icon";
        icons.appendChild(im);
      });
    }
    var n = ENTRIES.length;
    var frac = n > 1 ? encPage / (n - 1) : 0;
    var thumb = $("ency-thumb");
    if (thumb) thumb.style.left = "calc((100% - 26px) * " + frac + ")";
    const paused = intermission === $("pause-menu");
    $("ency-back").firstElementChild.textContent = paused ? "game menu" : "back to main";
    var card = document.querySelector(".bj-ency-card");
    if (card) card.setAttribute("aria-label", (e.title || "Cheat codes") + " — page " + (encPage + 1) + " of " + n);
  }
  function encGo(i) {
    var n = ENTRIES.length;
    encPage = (i % n + n) % n;
    renderEnc();
  }
  function syncFromDom() {
    var menuVis = screens.menu && !screens.menu.hidden;
    var gameVis = screens.game && !screens.game.hidden;
    var encVis = screens.encyclopedia && !screens.encyclopedia.hidden;
    var name = current;
    if (gameVis) name = "game";
    else if (menuVis) name = "menu";
    else if (encVis) name = "encyclopedia";
    if ((menuVis || gameVis) && encVis && screens.encyclopedia) screens.encyclopedia.hidden = true;
    var cab = document.querySelector(".bj-cabinet");
    if (cab) {
      cab.classList.toggle("bj-playing", name === "game");
      cab.classList.toggle("bj-at-menu", name === "menu");
    }
    if (name === "encyclopedia") renderEnc();
    if (name !== current) {
      current = name;
      emit();
    }
  }
  function show(name) {
    if (!screens[name]) return;
    if (screens.menu) screens.menu.hidden = name !== "menu";
    if (screens.game) screens.game.hidden = name !== "game";
    if (screens.encyclopedia) screens.encyclopedia.hidden = name !== "encyclopedia";
    syncFromDom();
    if (name === "encyclopedia" && screens.encyclopedia) {
      screens.encyclopedia.setAttribute("tabindex", "-1");
      try {
        screens.encyclopedia.focus({ preventScroll: true });
      } catch (e) {
        screens.encyclopedia.focus();
      }
    }
    if (name === "menu") $("btn-encyclopedia").focus();
  }
  if (window.MutationObserver) {
    var mo = new MutationObserver(function() {
      syncFromDom();
    });
    ["menu", "game"].forEach(function(k) {
      if (screens[k]) mo.observe(screens[k], { attributes: true, attributeFilter: ["hidden"] });
    });
  }
  function moveFocus(controls, delta) {
    const active = controls.indexOf(document.activeElement);
    const index = active < 0 ? delta < 0 ? controls.length - 1 : 0 : (active + delta + controls.length) % controls.length;
    controls[index]?.focus();
  }
  function wireEnc() {
    function closeBook() {
      if (intermission !== $("pause-menu")) return show("menu");
      show("game");
      $("pause-encyclopedia").focus({ preventScroll: true });
    }
    var prev = $("ency-prev"), next = $("ency-next"), back = $("ency-back"), scroll = $("ency-scroll");
    if (prev) prev.addEventListener("click", function() {
      encGo(encPage - 1);
    });
    if (next) next.addEventListener("click", function() {
      encGo(encPage + 1);
    });
    if (back) back.addEventListener("click", closeBook);
    if (scroll) scroll.addEventListener("click", function(ev) {
      var r = scroll.getBoundingClientRect();
      var frac = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width));
      encGo(Math.round(frac * (ENTRIES.length - 1)));
    });
    window.addEventListener("keydown", function(e) {
      if (current !== "encyclopedia" || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
      if (!screens.encyclopedia.contains(e.target) && e.target !== document.body) return;
      var k = e.key.toLowerCase();
      if (k === "arrowright") encGo(encPage + 1);
      else if (k === "arrowleft") encGo(encPage - 1);
      else if (k === "arrowup" || k === "arrowdown") moveFocus([prev, next, back], k === "arrowup" ? -1 : 1);
      else if (k === "home") encGo(0);
      else if (k === "end") encGo(ENTRIES.length - 1);
      else if (k === "escape") closeBook();
      else if (k === "enter" || k === " ") {
        if (!e.repeat) (e.target.closest("button") || next).click();
      } else return;
      e.preventDefault();
      e.stopPropagation();
    }, true);
  }
  function wireMenu() {
    var encBtn = $("btn-encyclopedia");
    if (encBtn) encBtn.addEventListener("click", function() {
      encPage = 0;
      show("encyclopedia");
    });
    const select = $("level-select"), grid = $("levels-grid");
    const browser = $("level-browser"), picker = $("level-picker");
    const slider = $("level-slider"), scores = $("menu-scores");
    const farewell = $("farewell");
    const body = document.querySelector(".bj-cabinet-body");
    let returnButton;
    function openFarewell() {
      returnButton = document.activeElement.closest?.("#main-options button") || $("btn-start");
      body.inert = true;
      farewell.hidden = false;
      window.BJAudio?.farewell(true);
      farewell.focus({ preventScroll: true });
    }
    $("btn-exit").addEventListener("click", openFarewell);
    farewell.addEventListener("click", () => {
      farewell.hidden = true;
      body.inert = false;
      window.BJAudio?.farewell(false);
      returnButton.focus({ preventScroll: true });
    });
    farewell.addEventListener("keydown", (e) => {
      if (["Escape", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        if (!e.repeat) farewell.click();
      }
    });
    const hints = {
      "btn-exit": "see Ju off (Esc)",
      "btn-start": "start the game (F2)",
      "btn-levels": "choose a level to play",
      "btn-how": "controls and game rules",
      "btn-scores": "view high scores on this device",
      "btn-encyclopedia": "browse the encyclopedia",
      "play-selected": "start selected level (F2)",
      "level-preview": "start selected level (F2)",
      "show-grid": "view all levels",
      "level-prev": "previous level (left)",
      "level-next": "next level (right)",
      "level-slider": "select a level (left or right)",
      "hide-grid": "back to level select (Esc)"
    };
    function hint(el) {
      if (el?.getAttribute("aria-disabled") === "true") {
        $("menu-hint").textContent = "locked · pass an unfinished level";
        return;
      }
      $("menu-hint").textContent = hints[el?.id] || (el?.dataset.back ? "back to main menu (Esc)" : "arrow keys + enter · esc goes back");
    }
    for (const button of screens.menu.querySelectorAll("button, input")) {
      button.addEventListener("mouseenter", () => hint(button));
      button.addEventListener("focus", () => hint(button));
      button.addEventListener("mouseleave", () => hint(document.activeElement));
    }
    function choose(number2) {
      const count = grid.childElementCount;
      if (!count) return;
      slider.max = count;
      slider.value = 1 + (number2 - 1 + count) % count;
      const level = grid.children[slider.valueAsNumber - 1];
      const preview = $("level-preview");
      preview.parentElement.dataset.status = level.dataset.status;
      preview.style.backgroundImage = level.firstElementChild.style.backgroundImage;
      $("selected-number").textContent = level.title;
      slider.setAttribute("aria-valuetext", level.title);
      for (const control of [preview, $("play-selected")]) {
        control.setAttribute("aria-disabled", level.getAttribute("aria-disabled"));
      }
      hint($("play-selected"));
    }
    function playSelected() {
      grid.children[slider.valueAsNumber - 1]?.click();
    }
    $("btn-levels").addEventListener("click", () => {
      browser.hidden = true;
      picker.hidden = false;
    }, true);
    $("btn-levels").addEventListener("click", () => {
      choose(slider.valueAsNumber);
      $("play-selected").focus();
    });
    $("play-selected").addEventListener("click", playSelected);
    $("level-preview").addEventListener("click", playSelected);
    $("level-prev").addEventListener("click", () => choose(slider.valueAsNumber - 1));
    $("level-next").addEventListener("click", () => choose(slider.valueAsNumber + 1));
    slider.addEventListener("input", () => choose(slider.valueAsNumber));
    function toggleGrid(open) {
      if (!open) grid.dispatchEvent(new Event("bj:close-grid"));
      picker.hidden = open;
      browser.hidden = !open;
      (open ? grid.children[slider.valueAsNumber - 1] : $("show-grid"))?.focus();
    }
    $("show-grid").addEventListener("click", () => toggleGrid(true));
    $("hide-grid").addEventListener("click", () => toggleGrid(false));
    grid.addEventListener("focusin", (e) => {
      const index = [...grid.children].indexOf(e.target);
      if (index < 0) return;
      if (browser.classList.contains("expert-grid") === document.getElementById("beetleju").classList.contains("bj-expert")) choose(index + 1);
      if (e.target.dataset.status === "locked" && browser.classList.contains("expert-grid")) $("menu-hint").textContent = "finish all 40 classic levels";
      if (e.target.dataset.status !== "locked") $("menu-hint").textContent = "start level " + (index + 1) + " (Enter)";
    });
    $("btn-how").addEventListener("click", () => {
      $("how-to").scrollTop = 0;
    });
    function listScores() {
      const list = $("score-list");
      const entries = window.BJGameEnd?.highscores.list() ?? [];
      list.replaceChildren();
      if (!entries.length) {
        const empty = document.createElement("li");
        empty.textContent = "No scores yet";
        empty.className = "bj-empty";
        list.append(empty);
      }
      for (const entry of entries.slice(0, 6)) {
        const row = document.createElement("li");
        const value = document.createElement("b");
        value.textContent = entry.score;
        row.append(entry.name, value);
        list.append(row);
      }
      window.BJShare?.menu(entries);
    }
    $("btn-scores").addEventListener("click", () => {
      listScores();
      scores.hidden = false;
      scores.querySelector("button").focus();
      scores.scrollTop = 0;
    });
    function goBack(id) {
      select.hidden = scores.hidden = $("how-to").hidden = true;
      $(id).focus();
    }
    for (const back of screens.menu.querySelectorAll("[data-back]")) {
      back.addEventListener("click", () => goBack(back.dataset.back));
    }
    function moveGrid(key) {
      const tab = browser.querySelector('[aria-selected="true"]');
      if (document.activeElement.matches('[role="tab"]')) {
        if (key === "ArrowDown") grid.firstElementChild.focus();
        else if (key === "ArrowUp") $("hide-grid").focus();
        else $(key === "Home" ? "tab-classic" : key === "End" ? "tab-expert" : document.activeElement.id === "tab-classic" ? "tab-expert" : "tab-classic").focus();
        return;
      }
      const count = grid.childElementCount;
      const columns = getComputedStyle(grid).gridTemplateColumns.split(" ").length;
      const i = [...grid.children].indexOf(document.activeElement);
      let next;
      if (key === "Home") next = 0;
      else if (key === "End") next = count - 1;
      else if (i < 0) next = key === "ArrowUp" || key === "ArrowLeft" ? count - 1 : 0;
      else if (key === "ArrowRight") next = i + 1;
      else if (key === "ArrowLeft") next = i - 1;
      else next = i + (key === "ArrowDown" ? columns : -columns);
      (grid.children[next] || (next < 0 ? tab : $("hide-grid"))).focus();
    }
    document.addEventListener("keydown", (e) => {
      if (screens.menu.hidden || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
      if (!screens.menu.contains(e.target) && e.target !== document.body) return;
      const key = e.key;
      if (key === "Escape") {
        if (!select.hidden && !browser.hidden) toggleGrid(false);
        else if (!select.hidden) goBack("btn-levels");
        else if (!scores.hidden) goBack("btn-scores");
        else if (!$("how-to").hidden) goBack("btn-how");
        else if (!e.repeat && farewell.hidden) openFarewell();
      } else if (key === "F2" && scores.hidden && $("how-to").hidden) {
        e.preventDefault();
        if (e.repeat) return;
        if (select.hidden) $("btn-start").click();
        else playSelected();
      } else if (!select.hidden && !browser.hidden && (key.startsWith("Arrow") || key === "Home" || key === "End")) {
        moveGrid(key);
      } else if (!select.hidden && !picker.hidden && (key === "ArrowLeft" || key === "ArrowRight")) {
        choose(slider.valueAsNumber + (key === "ArrowRight" ? 1 : -1));
      } else if (!select.hidden && !picker.hidden && (key === "ArrowUp" || key === "ArrowDown")) {
        moveFocus([...picker.querySelectorAll("button, input")], key === "ArrowUp" ? -1 : 1);
      } else if ((!scores.hidden || !$("how-to").hidden) && ["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End"].includes(key)) {
        const panel = scores.hidden ? $("how-to") : scores;
        if (key === "Home") panel.scrollTop = 0;
        else if (key === "End") panel.scrollTop = panel.scrollHeight;
        else panel.scrollTop += (key.endsWith("Up") ? -1 : 1) * (key.startsWith("Page") ? panel.clientHeight * 0.85 : 48);
      } else if (e.target === slider && (key === "Enter" || key === " ")) {
        playSelected();
      } else return;
      e.preventDefault();
    });
  }
  var msgTimer = null;
  const hintSheet = new Image();
  hintSheet.src = "/assets/games/beetleju/assets/ui/hints.png";
  let hintMetrics;
  Promise.all([hintSheet.decode(), fetch("/assets/games/beetleju/assets/ui/hints.fnt").then((r) => r.arrayBuffer())]).then(([, data]) => {
    if (data.byteLength < 16 || new Uint8Array(data)[4] !== 5) return;
    hintMetrics = new DataView(data);
    const el = $("bj-message-bar");
    if (!el.hidden) paintHint(el);
  }).catch(() => {
  });
  function paintHint(el) {
    const font = hintMetrics;
    el.classList.remove("bj-bitmap");
    if (!font) return;
    const lines = el.textContent.split("\n");
    const image = document.createElement("canvas");
    image.width = 800;
    image.height = 8 + 25 * lines.length;
    image.setAttribute("aria-hidden", "true");
    const ctx = image.getContext("2d");
    for (const [row, line] of lines.entries()) {
      const glyphs = [];
      let width = 0;
      for (const ch of line) {
        if (ch === " ") {
          width += font.getUint8(11);
          continue;
        }
        const p = 16 + 14 * (ch.charCodeAt(0) - font.getUint8(8));
        if (p < 16 || p + 14 > font.byteLength) return;
        const w = font.getUint8(p), h = font.getUint8(p + 1);
        glyphs.push([
          font.getUint16(p + 10, true),
          font.getUint16(p + 12, true),
          w,
          h,
          width + font.getInt8(p + 3),
          26 + row * 25 + font.getInt8(p + 5) - h
        ]);
        width += font.getUint8(p + 7);
      }
      if (width > 792) return;
      for (const [sx, sy, w, h, x, y] of glyphs) {
        ctx.drawImage(hintSheet, sx, sy, w, h, Math.round((800 - width) / 2) + x, y, w, h);
      }
    }
    el.append(image);
    el.classList.add("bj-bitmap");
  }
  function showMessage(text, durationMs) {
    var el = $("bj-message-bar");
    if (!el) return;
    el.textContent = text == null ? "" : String(text);
    paintHint(el);
    el.hidden = false;
    if (msgTimer) {
      clearTimeout(msgTimer);
      msgTimer = null;
    }
    var d = typeof durationMs === "number" ? durationMs : 6e3;
    if (d > 0) msgTimer = setTimeout(hideMessage, d);
  }
  function hideMessage() {
    var el = $("bj-message-bar");
    if (el) el.hidden = true;
    if (msgTimer) {
      clearTimeout(msgTimer);
      msgTimer = null;
    }
  }
  let intermission = null, exitLevel, restartLevel;
  const blocked = () => intermission !== null;
  function dismiss() {
    if (!intermission) return;
    intermission.hidden = true;
    intermission = exitLevel = restartLevel = null;
    $("board").inert = false;
    screens.game.classList.remove("bj-waiting");
  }
  function present(id, focus, exit, restart) {
    dismiss();
    hideMessage();
    exitLevel = exit;
    restartLevel = restart;
    intermission = $(id);
    screens.game.classList.add("bj-waiting");
    $("board").inert = true;
    intermission.hidden = false;
    $(focus).focus({ preventScroll: true });
    screens.game.scrollIntoView({ block: "nearest", behavior: "instant" });
  }
  function resume() {
    dismiss();
    $("board").focus({ preventScroll: true });
    screens.game.scrollIntoView({ block: "nearest", behavior: "instant" });
  }
  function number(id, value) {
    const container = $(id);
    container.replaceChildren(container.firstElementChild);
    for (const digit of String(value)) {
      const el = document.createElement("i");
      el.textContent = digit;
      el.style.backgroundPositionY = Number(digit) * 100 / 9 + "%";
      container.append(el);
    }
  }
  function intro(index, exit, entities, story) {
    number("intro-title", index + 1);
    for (const [type, id] of [[11, "intro-purple"], [10, "intro-cactus"]]) {
      const count = entities.filter((e) => e.type === type && e.alive !== false).length;
      number(id, count);
    }
    if (index === 0 && story) {
      $("story-text").textContent = story;
      window.BJScoreArt.story($("story-art").getContext("2d"), story);
      present("story", "story", exit);
    } else present("level-intro", "level-intro", exit);
  }
  function pause(exit, restart) {
    present("pause-menu", "pause-resume", exit, restart);
  }
  function wireIntermissions() {
    $("story").tabIndex = -1;
    $("story-start").addEventListener("click", () => present("level-intro", "level-intro", exitLevel));
    $("intro-start").addEventListener("click", resume);
    $("pause-resume").addEventListener("click", resume);
    $("pause-exit").addEventListener("click", () => exitLevel());
    $("pause-restart").addEventListener("click", () => restartLevel());
    $("pause-encyclopedia").addEventListener("click", () => {
      encPage = 0;
      show("encyclopedia");
    });
    const buttons = [...$("pause-menu").querySelectorAll("button")];
    const hints = ["restart the current level", "browse the encyclopedia", "exit to the main menu", "continue level (escape)"];
    function hint(el) {
      const i = buttons.indexOf(el);
      $("pause-hint").textContent = hints[i] || hints[3];
    }
    for (const button of buttons) {
      button.addEventListener("focus", () => hint(button));
      button.addEventListener("mouseenter", () => hint(button));
      button.addEventListener("mouseleave", () => hint(document.activeElement));
    }
    document.addEventListener("keydown", (e) => {
      if (!intermission || screens.game.hidden || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
      if (!intermission.contains(e.target) && e.target !== document.body) return;
      const key = e.key;
      const i = buttons.indexOf(document.activeElement);
      if (key === "Tab" || key.startsWith("Arrow")) {
        if (intermission === $("pause-menu")) {
          const back = key === "Tab" ? e.shiftKey : key === "ArrowUp" || key === "ArrowLeft";
          moveFocus(buttons, back ? -1 : 1);
        } else intermission.querySelector("button").focus();
      } else if (intermission === $("story") && ["Enter", " ", "Escape"].includes(key)) {
        if (!e.repeat) $("story-start").click();
      } else if (key === "Escape") {
        if (!e.repeat) intermission === $("level-intro") ? exitLevel() : resume();
      } else if (key === "Enter" || key === " ") {
        if (!e.repeat) i < 0 ? resume() : buttons[i].click();
      } else return;
      e.preventDefault();
      e.stopPropagation();
    }, true);
  }
  window.BJPage = {
    intro,
    pause,
    blocked,
    dismiss,
    show,
    current: function() {
      return current;
    },
    onChange: function(cb) {
      if (typeof cb === "function") listeners.push(cb);
    },
    showMessage,
    hideMessage,
    encyclopedia: {
      open: function(i) {
        encPage = 0;
        if (typeof i === "number") encGo(i);
        show("encyclopedia");
      },
      next: function() {
        encGo(encPage + 1);
      },
      prev: function() {
        encGo(encPage - 1);
      },
      goTo: encGo,
      count: function() {
        return ENTRIES.length;
      },
      page: function() {
        return encPage;
      }
    }
  };
  function wireView() {
    const cabinet = document.querySelector(".bj-cabinet");
    const choices = $("bj-view").querySelectorAll("[data-size]");
    const full = $("bj-fullscreen");
    function restoreFocus() {
      const current2 = !$("farewell").hidden ? $("farewell") : !screens.encyclopedia.hidden ? $("ency-back") : intermission === $("pause-menu") ? $("pause-resume") : intermission?.querySelector("button") || (!screens.game.hidden ? $("board") : [...screens.menu.querySelectorAll("button")].find((el) => el.getClientRects().length));
      current2?.focus({ preventScroll: true });
      if (!document.fullscreenElement) cabinet.scrollIntoView({ block: "nearest", behavior: "instant" });
    }
    const graphics = $("bj-graphics");
    const preference = "beetleju.crisp.v1", cubicKey = "beetleju.cubic.v1";
    function setFilter(value, save) {
      graphics.value = value;
      cabinet.classList.toggle("bj-crisp", value === "pixel");
      if (save) try {
        localStorage.setItem(preference, String(value === "pixel"));
        localStorage.setItem(cubicKey, value === "3" ? "3" : String(value === "2"));
      } catch {
      }
      document.dispatchEvent(new Event("bjpage:filter"));
    }
    try {
      const scale = localStorage.getItem(cubicKey);
      setFilter(scale === "3" ? "3" : scale === "true" ? "2" : localStorage.getItem(preference) === "true" ? "pixel" : "1", false);
    } catch {
    }
    graphics.addEventListener("change", () => setFilter(graphics.value, true));
    graphics.addEventListener("unavailable", () => setFilter("1", true));
    graphics.addEventListener("keydown", (e) => {
      if (e.key === "Escape") restoreFocus();
    });
    function select(size) {
      cabinet.dataset.size = size;
      for (const choice of choices) choice.setAttribute("aria-pressed", String(choice.dataset.size === size));
    }
    for (const choice of choices) choice.addEventListener("click", () => {
      select(choice.dataset.size);
      restoreFocus();
    });
    const close = $("bj-exit-view");
    function fitTab(active) {
      cabinet.classList.toggle("bj-tab-view", active);
      close.hidden = !active;
      full.setAttribute("aria-pressed", String(active));
      restoreFocus();
    }
    if (wireTouch(cabinet, full, close, fitTab, restoreFocus)) return;
    close.addEventListener("click", () => fitTab(false));
    window.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || close.hidden) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      fitTab(false);
    }, true);
    full.addEventListener("click", async () => {
      try {
        await cabinet.requestFullscreen();
      } catch {
        fitTab(true);
      }
    });
    document.addEventListener("fullscreenchange", () => {
      full.setAttribute("aria-pressed", String(document.fullscreenElement === cabinet));
      restoreFocus();
    });
  }
  function wireMobileGallery() {
    const track = $("mobile-slides");
    if (!track) return;
    const controls = track.nextElementSibling;
    const [prev, next] = controls.children;
    const slides = [...track.children];
    const dots = slides.map((slide, i) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.setAttribute("aria-label", slide.querySelector("strong").textContent);
      dot.onclick = () => showSlide(i);
      controls.insertBefore(dot, next);
      return dot;
    });
    let current2 = -1;
    function select(i) {
      if (current2 === i) return;
      current2 = i;
      dots.forEach((dot, j) => {
        if (j === i) dot.setAttribute("aria-current", "true");
        else dot.removeAttribute("aria-current");
        slides[j].querySelector("a").tabIndex = i === j ? 0 : -1;
      });
    }
    function showSlide(index) {
      const i = (index + slides.length) % slides.length;
      const follow = track.contains(document.activeElement);
      select(i);
      if (follow) slides[i].querySelector("a").focus({ preventScroll: true });
      track.scrollTo({ left: i * track.clientWidth, behavior: "instant" });
    }
    prev.onclick = () => showSlide(current2 - 1);
    next.onclick = () => showSlide(current2 + 1);
    track.parentElement.addEventListener("keydown", (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      showSlide(current2 + (e.key === "ArrowLeft" ? -1 : 1));
    });
    function syncSlide() {
      if (track.clientWidth) select(Math.round(track.scrollLeft / track.clientWidth));
    }
    select(0);
    track.addEventListener("scroll", syncSlide);
    controls.hidden = false;
  }
  wireMobileGallery();
  wireView();
  wireEnc();
  wireMenu();
  wireIntermissions();
  syncFromDom();
  var params = new URLSearchParams(location.search);
  var want = params.get("screen");
  if (want && !params.has("play") && screens[want]) {
    var tries = 0;
    (function waitBoot() {
      if ($("levels-grid").childElementCount) {
        requestAnimationFrame(function() {
          if (want === "encyclopedia") {
            encPage = 0;
            show("encyclopedia");
          } else show(want);
        });
      } else if (tries++ < 600) {
        setTimeout(waitBoot, 50);
      }
    })();
  }
})();
