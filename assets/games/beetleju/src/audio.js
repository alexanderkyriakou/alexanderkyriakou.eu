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
  const base = "/assets/games/beetleju/assets/sounds/";
  const key = "beetleju.audio.v1";
  const cabinet = document.getElementById("beetleju");
  const controls = document.getElementById("bj-sound");
  const music = document.getElementById("bj-music");
  const effects = document.getElementById("bj-effects");
  const button = document.getElementById("bj-mute");
  let muted = false, started = false, game = false, focused = document.hasFocus();
  let returnTo, context;
  function enableStereo() {
    if (!window.AudioContext || muted || !effects.valueAsNumber) return;
    try {
      context ??= new window.AudioContext();
      if (context.state === "suspended") context.resume().catch(() => {
      });
    } catch {
    }
  }
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved) {
      muted = saved.muted === true;
      if (Number.isFinite(saved.music)) music.value = saved.music;
      if (Number.isFinite(saved.effects)) effects.value = saved.effects;
    }
  } catch {
  }
  let prior;
  function silence() {
    prior = [music.valueAsNumber, effects.valueAsNumber];
    music.valueAsNumber = effects.valueAsNumber = 0;
  }
  if (muted) silence();
  const track = new Audio();
  track.loop = true;
  track.preload = "none";
  const voices = [];
  const last = new Map();
  let farewell = false;
  const audible = () => started && !muted && focused && !document.hidden && !farewell;
  const musicGain = () => (game ? 1 : 0.62) * music.valueAsNumber / 100;
  const trim = {
    PlayerFly0: 14,
    PlayerStep0: 5.5,
    Push0_0: 3,
    Push1_0: 2.5,
    Push2_0: 2.5,
    AmbBio0: 6,
    AmbElectr0: 3.5,
    ambtorch0: 7,
    ambbottle0: 3.5,
    PlayerColaAmb0: 2.5,
    BonusAntiGAmb0: 1.6,
    BonusTimeTick01: 1.6,
    BonusTimeTick02: 1.6,
    PlayerColaIn: 0.5,
    PlayerColaOut: 0.5,
    BonusAntiGIn: 0.5,
    BonusAntiGOut: 0.5,
    PlayerColaDrink: 0.6,
    LevelPassed: 0.65,
    BottleStrike: 0.55,
    BombExplode: 0.8,
    BBombExplode: 0.8,
    FBallFire: 1.3,
    PlayerBombDrop: 1.3,
    RockFall: 1.7,
    TreasureCoinFall0: 2
  };
  const buffers = new Map();
  function bufferFor(name) {
    if (!buffers.has(name)) {
      const job = fetch(base + name + ".ogg").then((response) => {
        if (!response.ok) throw new Error("HTTP " + response.status);
        return response.arrayBuffer();
      }).then((data) => context.decodeAudioData(data)).catch(() => null);
      buffers.set(name, job);
    }
    return buffers.get(name);
  }
  function stop(voice) {
    voice.pending = null;
    if (voice.source) {
      voice.source.stop();
      voice.source.disconnect();
      voice.source = null;
    }
    voice.clip?.pause();
  }
  function idle(v) {
    return !v.pending && !v.source && (!v.clip || v.clip.paused);
  }
  function setVolume(voice) {
    const volume = effects.valueAsNumber / 100;
    if (voice.clip) voice.clip.volume = Math.min(1, voice.gain) * volume;
    if (voice.output) voice.output.gain.value = voice.buffered ? voice.gain * volume : Math.max(1, voice.gain);
  }
  function playClip(voice) {
    voice.buffered = false;
    if (!voice.clip) {
      voice.clip = new Audio();
      if (voice.output) {
        try {
          context.createMediaElementSource(voice.clip).connect(voice.output);
        } catch {
        }
      }
    }
    const url = base + voice.name + ".ogg";
    if (voice.clip.getAttribute("src") !== url) voice.clip.src = url;
    else voice.clip.currentTime = 0;
    setVolume(voice);
    play(voice.clip);
  }
  function playEffect(voice, pan) {
    if (voice.pan === void 0 && context?.state === "running" && context.createStereoPanner) {
      try {
        const node = context.createStereoPanner();
        node.connect(context.destination);
        const output = context.createGain();
        output.connect(node);
        voice.output = output;
        voice.pan = node.pan;
      } catch {
        voice.pan = null;
      }
    }
    if (voice.pan) voice.pan.value = pan;
    if (!voice.output || !context.decodeAudioData || !context.createBufferSource)
      return playClip(voice);
    const request = voice.pending = {};
    bufferFor(voice.name).then((buffer) => {
      if (voice.pending !== request) return;
      voice.pending = null;
      if (!buffer) return playClip(voice);
      const source = context.createBufferSource();
      voice.buffered = true;
      voice.source = source;
      source.buffer = buffer;
      source.connect(voice.output);
      source.onended = () => {
        source.disconnect();
        if (voice.source === source) voice.source = null;
      };
      setVolume(voice);
      source.start();
    });
  }
  function play(media) {
    media.play().catch(() => {
      if (media === track && media.paused && audible()) started = false;
    });
  }
  function sync() {
    button.setAttribute("aria-pressed", String(muted));
    button.textContent = muted ? "unmute (M)" : "mute (M)";
    track.volume = musicGain();
    for (const voice of voices) {
      setVolume(voice);
      if (!audible() || !effects.valueAsNumber) stop(voice);
    }
    if (!audible() || !track.volume) {
      track.pause();
      return;
    }
    const src = base + (game ? "GameTrack" : "MenuTrack") + ".ogg";
    if (track.getAttribute("src") !== src) track.src = src;
    if (track.paused) play(track);
  }
  let seed = 4789040;
  function draw(n) {
    seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
    return Math.floor(seed / 4294967296 * n);
  }
  const variants = {
    PlayerStep0: 4,
    PlayerFly0: 4,
    PlayerTowlet0: 4,
    Push0_0: 3,
    Push1_0: 3,
    Push2_0: 3,
    BombExplode: 3,
    Monster1Death: 3,
    Monster2Death: 3,
    TreasureGet0: 3,
    TreasureCoinFall0: 3,
    TreasureDiamondFall0: 3,
    TreasureCoinBreak0: 3,
    TreasureDiamondBreak0: 3,
    AmbFan0: 3,
    AmbElectr0: 3,
    ambtorch0: 3,
    ambbottle0: 3,
    Monster1Amb: 4,
    Monster2Amb0: 4,
    AmbBio0: 4,
    PlayerColaAmb0: 4,
    BonusAntiGAmb0: 4
  };
  const ambience = [
    ["AmbFan0", 2, 500, 750],
    ["AmbElectr0", 2, 500, 5e3],
    ["ambtorch0", 2, 750, 900],
    ["ambbottle0", 2, 400, 480],
    ["Monster1Amb", 3, 750, 3e3],
    ["Monster2Amb0", 3, 1e3, 5e3],
    ["AmbBio0", 2, 500, 750]
  ];
  const fixtures = { 45: 0, 46: 0, 66: 0, 82: 0, 61: 1, 75: 1, 56: 2, 69: 2 };
  const actors = { 5: 3, 10: 4, 11: 5, 8: 6 };
  let level, listener, camera, sources, scanAt, stepAt, previous, idleId, restAt;
  const bonuses = [
    ["protectionMs", "PlayerColaAmb0", 100, 200, "PlayerColaOut"],
    ["antigravityMs", "BonusAntiGAmb0", 300, 400, "BonusAntiGOut"],
    ["freezeMs", null, 1e3, 1e3, "BonusTimeOut"]
  ];
  let timers;
  function reset(map) {
    level = map;
    sources = [];
    timers = bonuses.map(() => ({ next: null, tick: 0 }));
    scanAt = stepAt = restAt = idleId = 0;
    previous = listener = camera = null;
  }
  function at(name, source, gain = 0.65, interval = 80) {
    if (!source || !camera) return sound(name, gain, interval);
    const x = source.x * 80 + 40 - camera.x - 400;
    const y = source.y * 80 + 40 - camera.y - 300;
    const distance = Math.max(Math.abs(x), Math.abs(y));
    const volume = 1 - 0.75 * Math.min(1, distance / 2400);
    sound(name, gain * volume, interval, Math.max(-1, Math.min(1, x / 400)));
  }
  function scan(now, cam) {
    const found = ambience.map(() => []);
    function add(kind, source) {
      if (kind == null) return;
      const dx = source.x * 80 + 40 - cam.x, dy = source.y * 80 + 40 - cam.y;
      if (dx >= 0 && dx < 800 && dy >= 0 && dy < 600) found[kind].push(source);
    }
    const x0 = Math.max(0, Math.floor(cam.x / 80)), y0 = Math.max(0, Math.floor(cam.y / 80));
    for (let y = y0; y < Math.min(level.H, y0 + 9); y++) {
      for (let x = x0; x < Math.min(level.W, x0 + 11); x++) {
        const c = level.cells[y * level.W + x];
        const kind = fixtures[c.b3] ?? (c.dug ? fixtures[c.b1] ?? fixtures[c.b0] : fixtures[c.b2]);
        if (kind != null) add(kind, { x, y });
      }
    }
    for (const e of level.entities) if (e.alive && e.type !== 8) add(actors[e.type], e);
    for (const e of level.bio.values()) add(6, e);
    const next = [];
    found.forEach((list, k) => {
      const [name, limit, low, high] = ambience[k];
      const distance = (e) => (e.x - listener.gx) ** 2 + (e.y - listener.gy) ** 2;
      list.sort((a, b) => distance(a) - distance(b));
      for (const source of list.slice(0, limit)) {
        const prior2 = sources.find((s) => s.kind === k && (k < 3 ? s.source.x === source.x && s.source.y === source.y : s.source === source));
        next.push(prior2 || { source, kind: k, name, low, high, next: now + low + draw(high - low) });
      }
    });
    sources = next;
    scanAt = now + 100;
  }
  function update(state) {
    if (!game || !audible() || !effects.valueAsNumber) return;
    if (level !== state.level) reset(state.level);
    const { animT: now, ju } = state;
    listener = ju;
    camera = state.cam;
    if (now >= scanAt) scan(now, state.cam);
    for (const s of sources) {
      if (now < s.next || s.source.alive === false) continue;
      at(s.name, s.source, 0.18, 75);
      s.next = now + s.low + draw(s.high - s.low);
    }
    for (let i = 0; i < timers.length; i++) {
      const timer = timers[i], [key2, name, low, high, out] = bonuses[i];
      if (!state[key2]) {
        if (timer.next !== null) sound(out);
        timer.next = null;
        timer.tick = 0;
      } else if (timer.next === null) {
        if (!i) sound("PlayerColaIn");
        timer.next = now + low + draw(high - low);
      } else if (now >= timer.next) {
        sound(name || "BonusTimeTick0" + (1 + timer.tick++ % 2), name ? 0.12 : 0.35);
        timer.next = now + low + draw(high - low);
      }
    }
    const entering = level.arrival && level.arrival.elapsed < level.arrival.ready;
    const action = entering ? "entering" : ju.state;
    const push = action === "push";
    const flight = action === "air";
    if ((push || flight || action === "walk") && !ju.turn && (action !== previous || now >= stepAt)) {
      if (push) {
        const group = ju.pushedBomb ? 1 : ju.pushStep ? 0 : 2;
        sound("Push" + group + "_0", 0.32);
      }
      if (!push || ju.moving) sound(flight ? "PlayerFly0" : "PlayerStep0", flight ? 0.22 : 0.3);
      stepAt = now + (flight ? 5 : 10) * ju.frameMs;
    }
    if (action === "rest" && ju.rest?.id === 21) {
      if (previous !== "rest" || !restAt) restAt = now + 2e3 + draw(3e3);
      if (now >= restAt) {
        sound("PlayerTowlet0", 0.45);
        restAt = now + 2e3 + draw(3e3);
      }
    } else restAt = 0;
    if (ju.idle?.id && idleId !== ju.idle.id) {
      const suffix = ["11", "01", "02", "21", "21"][ju.idle.id - 42];
      if (suffix) sound("playeramb" + suffix, 0.45);
    }
    idleId = ju.idle?.id;
    previous = action;
  }
  function sound(name, gain = 0.7, interval = 80, pan = 0) {
    if (!audible() || !effects.valueAsNumber) return;
    const now = performance.now();
    if (now - (last.get(name) ?? -Infinity) < interval) return;
    last.set(name, now);
    const scale = trim[name] ?? 1;
    if (variants[name]) name += 1 + draw(variants[name]);
    let voice = voices.find((v) => v.name === name && idle(v));
    if (!voice) {
      for (const v of voices) {
        if (idle(v) && (!voice || v.played < voice.played)) voice = v;
      }
    }
    if (voices.length < 16 && (!voice || !voice.buffered && voice.name !== name)) {
      voice = {};
      voices.push(voice);
    }
    if (!voice) {
      voice = voices.reduce((a, b) => a.priority < b.priority ? a : b);
      if (voice.priority >= gain) return;
      stop(voice);
    }
    voice.name = name;
    voice.played = now;
    voice.priority = gain;
    voice.gain = gain * scale;
    playEffect(voice, pan);
  }
  function save() {
    if (started) enableStereo();
    sync();
    try {
      localStorage.setItem(key, JSON.stringify({
        muted,
        music: muted ? prior[0] : music.valueAsNumber,
        effects: muted ? prior[1] : effects.valueAsNumber
      }));
    } catch {
    }
  }
  function toggle() {
    if (muted) [music.valueAsNumber, effects.valueAsNumber] = prior;
    else silence();
    muted = !muted;
    save();
  }
  function adjust() {
    muted = false;
    save();
  }
  button.addEventListener("click", toggle);
  controls.addEventListener("input", (e) => {
    if (e?.target?.id !== "bj-speed") adjust();
  });
  for (const slider of [music, effects]) {
    slider.addEventListener("wheel", (e) => {
      if (e.ctrlKey || e.metaKey || !e.deltaY) return;
      e.preventDefault();
      const step = e.deltaMode ? 5 : Math.min(5, Math.max(1, Math.round(Math.abs(e.deltaY) / 20)));
      const before = slider.valueAsNumber;
      slider.valueAsNumber = Math.max(0, Math.min(100, before - Math.sign(e.deltaY) * step));
      if (before === slider.valueAsNumber) return;
      adjust();
      if (slider === effects) sound("btnokin", 0.5, 150);
    }, { passive: false });
  }
  controls.addEventListener("focusin", (e) => {
    if (cabinet.contains(e.relatedTarget)) returnTo = e.relatedTarget;
  });
  effects.addEventListener("change", () => sound("btnokin"));
  function unlock(e) {
    if (!e.isTrusted || !cabinet.contains(e.target) && !controls.contains(e.target) && e.target !== document.body) return;
    enableStereo();
    if (started) return;
    started = true;
    sync();
  }
  document.addEventListener("pointerdown", unlock, true);
  window.addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
    unlock(e);
    if (e.key.toLowerCase() === "m" && !window.BJTypingCode?.() && window.BJGameEnd?.stage() !== "entry" && (cabinet.contains(e.target) || controls.contains(e.target) || e.target === document.body)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) toggle();
    } else if (controls.contains(e.target)) {
      if (e.target.id === "bj-speed" && e.key === "0") return;
      e.stopImmediatePropagation();
      if (e.key === "Escape") {
        const target = returnTo?.getClientRects().length ? returnTo : cabinet.querySelector(".bj-intermission:not([hidden]) button") || (game ? document.getElementById("board") : document.getElementById("btn-start"));
        target?.focus();
      }
    }
  }, true);
  cabinet.addEventListener("click", (e) => {
    if (e.target.closest("button")) sound("btnokin", 0.5);
  }, true);
  cabinet.addEventListener("focusin", (e) => {
    if (e.target.closest("button")) sound("btnchng", 0.38);
  });
  cabinet.addEventListener("pointerover", (e) => {
    const target = e.target.closest("button");
    if (target && !target.contains(e.relatedTarget)) sound("btnchng", 0.38);
  });
  window.addEventListener("blur", () => {
    focused = false;
    sync();
  });
  window.addEventListener("focus", () => {
    focused = true;
    sync();
  });
  document.addEventListener("visibilitychange", sync);
  window.BJAudio = {
    sound,
    at,
    update,
    farewell(active) {
      farewell = active;
      sync();
    },
    gameplay(active) {
      if (game === active) return;
      game = active;
      reset(null);
      last.clear();
      for (const voice of voices) stop(voice);
      sync();
    }
  };
  sync();
})();
