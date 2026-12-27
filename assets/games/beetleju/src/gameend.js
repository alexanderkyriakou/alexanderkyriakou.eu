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
  var DEFAULT_ASSET = "/assets/games/beetleju/assets/";
  var STORE_KEY = "bj.gameend.highscores.v1";
  var MAX_ENTRIES = 6;
  var CLOUD_MS = 900;
  var PANEL_AT = 900;
  var PANEL_IN_MS = 500;
  var CLOUD_OUT_MS = 350;
  var S = {
    opts: {},
    manifest: null,
    images: new Map(),
    loaded: false,
    loading: null,
    error: null,
    active: false,
    kind: null,
    stage: "idle",
    t: 0,
    stageT: 0,
    pending: null,
    newEntryTs: 0,
    doneCbs: [],
    keyHandler: null,
    ditherCanvas: null
  };
  function loadImage(src) {
    return new Promise(function(res) {
      var im = new Image();
      im.onload = function() {
        res(im);
      };
      im.onerror = function() {
        console.warn("BJGameEnd: img fail", src);
        res(null);
      };
      im.src = src;
    });
  }
  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function canvasW() {
    return S.opts.canvasW || 800;
  }
  function canvasH() {
    return S.opts.canvasH || 600;
  }
  function offX() {
    return (canvasW() - 800) / 2;
  }
  function offY() {
    return (canvasH() - 600) / 2;
  }
  function loadAssets() {
    if (S.loading) return S.loading;
    var base = S.opts.assetBase || DEFAULT_ASSET;
    S.loading = fetch(base + "sprites/gameend/manifest.json").then(function(r) {
      return r.json();
    }).then(function(man) {
      S.manifest = man;
      if (man.highscores && man.highscores.storageKey) STORE_KEY = man.highscores.storageKey;
      if (man.highscores && man.highscores.maxEntries) MAX_ENTRIES = man.highscores.maxEntries;
      var jobs = [window.BJScoreArt?.load()];
      var frames = man.frames || {};
      Object.keys(frames).forEach(function(k) {
        var f = frames[k];
        jobs.push(loadImage(base + "sprites/gameend/" + f.file).then(function(im) {
          if (im) S.images.set(f.file, im);
        }));
      });
      return Promise.all(jobs);
    }).then(function() {
      S.loaded = true;
    }).catch(function(e) {
      S.error = String(e && e.message || e);
      console.warn("BJGameEnd: load failed", e);
    });
    return S.loading;
  }
  const memory = new Map();
  function scoreKey() {
    return S.opts.getScoreKey?.() || STORE_KEY;
  }
  function pack() {
    return S.opts.getPack?.() || S.manifest?.highscores?.packDefault || "Classic pack";
  }
  function hsRead(key = scoreKey()) {
    if (memory.has(key)) return memory.get(key).slice();
    try {
      var raw = localStorage.getItem(key);
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }
  function hsWrite(arr) {
    const key = scoreKey();
    try {
      localStorage.setItem(key, JSON.stringify(arr));
      memory.delete(key);
    } catch (e) {
      memory.set(key, arr);
    }
  }
  function hsInsert(score, name) {
    var arr = hsRead();
    if (S.assisted || S.opts.isAssisted?.()) return arr;
    var entry = {
      name: name || S.opts.playerName || S.manifest && S.manifest.highscores && S.manifest.highscores.nameDefault || "Ju",
      score: Math.max(0, Math.round(score || 0)),
      pack: pack(),
      ts: Date.now()
    };
    arr.unshift(entry);
    arr.sort(function(a, b) {
      return (b.score | 0) - (a.score | 0);
    });
    arr = arr.slice(0, MAX_ENTRIES);
    hsWrite(arr);
    S.newEntryTs = entry.ts;
    return arr;
  }
  function motifFlat() {
    var m = S.manifest && S.manifest.dither;
    if (!m || !m.motif) return null;
    var rows = m.motif, h = rows.length, w = rows[0].length, out = new Uint8Array(w * h);
    for (var y = 0; y < h; y++)
      for (var x = 0; x < w; x++)
        out[y * w + x] = rows[y].charCodeAt(x) === 49 ? 1 : 0;
    return { data: out, w, h };
  }
  function renderDither() {
    var W = canvasW(), H = canvasH();
    var mo = motifFlat();
    if (!mo) return null;
    if (!S.ditherCanvas || S.ditherCanvas.width !== W || S.ditherCanvas.height !== H) {
      S.ditherCanvas = document.createElement("canvas");
      S.ditherCanvas.width = W;
      S.ditherCanvas.height = H;
    } else return S.ditherCanvas;
    var ctx = S.ditherCanvas.getContext("2d");
    var img = ctx.createImageData(W, H);
    var d = img.data;
    var mw = mo.w, mh = mo.h, md = mo.data;
    for (var y = 0; y < H; y++) {
      var my = y % mh * mw;
      for (var x = 0; x < W; x++) {
        if (md[my + x % mw] === 0) {
          var o = (y * W + x) * 4;
          d[o] = 0;
          d[o + 1] = 0;
          d[o + 2] = 0;
          d[o + 3] = 255;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    return S.ditherCanvas;
  }
  function cloudAnchor() {
    if (typeof S.opts.getAnchor === "function") {
      var a = S.opts.getAnchor();
      if (a && typeof a.x === "number" && typeof a.y === "number") return a;
    }
    return { x: canvasW() / 2, y: canvasH() / 2 };
  }
  function drawCloud(ctx, alphaMul) {
    var man = S.manifest && S.manifest.cloud;
    if (!man) return;
    var a = cloudAnchor();
    var t = S.t;
    var growT = clamp(t / (CLOUD_MS * 0.45), 0, 1);
    var growSeq = ["ex_f00.png", "ex_f01.png", "ex_f02.png"];
    var gi = Math.min(growSeq.length - 1, Math.floor(growT * growSeq.length));
    var stamps = man.stamps || [];
    for (var i = 0; i < stamps.length; i++) {
      var st = stamps[i];
      var isCentral = Math.abs(st.dx) < 1;
      var file = isCentral ? growSeq[gi] : man.file || "ex_f02.png";
      var im = S.images.get(file);
      if (!im) continue;
      var alpha = isCentral ? 1 : clamp((t - CLOUD_MS * 0.15) / (CLOUD_MS * 0.35), 0, 1);
      alpha *= alphaMul;
      if (alpha <= 0.01) continue;
      ctx.globalAlpha = alpha;
      var cx = a.x + st.dx, cy = a.y + st.dy;
      ctx.drawImage(im, Math.round(cx - im.width / 2), Math.round(cy - im.height / 2));
    }
    ctx.globalAlpha = 1;
  }
  function drawPieces(ctx, pieces, alpha, slideY) {
    if (!pieces) return;
    for (var i = 0; i < pieces.length; i++) {
      var p = pieces[i];
      var im = S.images.get(p.file);
      if (!im) continue;
      ctx.globalAlpha = alpha;
      ctx.drawImage(im, Math.round(p.x + offX()), Math.round(p.y + offY() + slideY));
    }
    ctx.globalAlpha = 1;
  }
  var FINAL_BLAST_MS = 650, DOOR_FRAME = 87, JU_FRAME = 62;
  var WALK_AT = 18 * DOOR_FRAME;
  var CLOSE_AT = WALK_AT + 10 * JU_FRAME;
  var EXIT_MS = CLOSE_AT + 23 * DOOR_FRAME;
  var FINAL_PANEL_OUT = 4e3, FINAL_PANEL_END = FINAL_PANEL_OUT + 500;
  function drawDeparture(ctx, t) {
    var art = window.BJArt, a = cloudAnchor();
    var x = Math.round(a.x), bottom = Math.round(a.y) + 40;
    var i = Math.floor(t / DOOR_FRAME);
    if (t >= CLOSE_AT) {
      i = Math.floor((t - CLOSE_AT) / DOOR_FRAME);
      art.drawActor(ctx, 15, i < 10 ? 5 : 6, i < 10 ? i : i - 10, x, bottom);
    } else if (i < 13) art.drawActor(ctx, 15, 6, 12 - i, x, bottom);
    else if (i < 23) art.drawActor(ctx, 15, 1, i - 13, x, bottom);
    else art.drawActor(ctx, 15, 2, 0, x, bottom);
    var frame = Math.floor((t - WALK_AT) / JU_FRAME);
    if (frame < 0) art.drawPlayer(ctx, 39, false, Math.floor(t / JU_FRAME) % 9, x, bottom);
    else if (frame < 16) art.drawPlayer(ctx, 40, false, frame, x, bottom);
  }
  function drawWinnerScore(ctx, progress) {
    var bearing = [-2, 1, -3, -2, -3, -2, -1, 0, -2, -2];
    var advance = [20, 18, 20, 20, 20, 20, 21, 21, 20, 20];
    var text = String(S.opts.getScore()), x = offX() + 431;
    var y = Math.round(offY() + 385 + 400 * (1 - progress));
    for (var i = 0; i < text.length; i++) {
      var d = Number(text[i]);
      var im = S.images.get("ge_digit_" + d + ".png");
      if (im) ctx.drawImage(im, x + bearing[d], y);
      x += advance[d];
    }
  }
  function drawPanel(ctx, elapsed) {
    var p = clamp(elapsed / PANEL_IN_MS, 0, 1);
    var leaving = S.kind === "win" && !S.hasNext ? clamp((elapsed - FINAL_PANEL_OUT) / (FINAL_PANEL_END - FINAL_PANEL_OUT), 0, 1) : 0;
    var mask = renderDither();
    if (mask) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, canvasW(), Math.round(canvasH() * p));
      ctx.clip();
      ctx.drawImage(mask, 0, 0);
      ctx.restore();
    }
    drawPieces(ctx, S.manifest.layout[S.kind].pieces, 1, (p - 1 - leaving) * 600);
    if (S.kind === "win" && S.opts.getScore) drawWinnerScore(ctx, p - leaving);
  }
  function setStage(st) {
    S.hover = "";
    S.stage = st;
    S.stageT = 0;
    if (typeof S.opts.onStage === "function") {
      try {
        S.opts.onStage(st, S.kind);
      } catch (e) {
      }
      document.dispatchEvent?.(new Event("bjpage:stage"));
    }
  }
  function enterScores() {
    var score = Math.max(0, Math.round(S.opts.getScore?.() || 0));
    S.assisted ||= !!S.opts.isAssisted?.();
    if (score && !S.assisted) S.result = { score, pack: pack() };
    var rows = hsRead();
    var rank = rows.findIndex((row) => row.score <= score);
    if (rank < 0) rank = rows.length;
    if (!S.result || rank >= MAX_ENTRIES) {
      setStage("scores");
      return;
    }
    var last = rows.reduce((a, b) => !a || b.ts > a.ts ? b : a, null);
    S.pending = { name: (last?.name || S.opts.playerName || "Ju").slice(0, 12), ...S.result };
    rows.splice(rank, 0, S.pending);
    S.editRows = rows.slice(0, MAX_ENTRIES);
    S.editingIndex = rank;
    S.cursor = 0;
    setStage("entry");
  }
  function confirmScore() {
    if (S.opts.isAssisted?.()) {
      S.assisted = true;
      S.result = null;
    }
    hsInsert(S.pending.score, S.pending.name.trim() || "Ju");
    S.pending = S.editRows = null;
    setStage("scores");
  }
  function editName(e, k) {
    if (e.ctrlKey || e.altKey || e.metaKey) return false;
    var name = S.pending.name;
    if (k === "enter" || k === "escape") {
      if (!e.repeat) confirmScore();
    } else if (k === "arrowleft") S.cursor = Math.max(0, S.cursor - 1);
    else if (k === "arrowright") S.cursor = Math.min(name.length, S.cursor + 1);
    else if (k === "home") S.cursor = 0;
    else if (k === "end") S.cursor = name.length;
    else if (k === "backspace" || k === "delete") {
      if (k === "backspace" && S.cursor === 0) return true;
      if (k === "backspace") S.cursor--;
      S.pending.name = name.slice(0, S.cursor) + name.slice(S.cursor + 1);
    } else if (/^[ -~]$/.test(e.key)) {
      if (S.cursor < 12) {
        S.pending.name = name.slice(0, S.cursor) + e.key + name.slice(S.cursor + 1);
        S.cursor++;
      }
    } else return false;
    return true;
  }
  function scoreButton(e) {
    if (!S.active || S.stage !== "entry" && S.stage !== "scores") return "";
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) * 800 / rect.width;
    const y = (e.clientY - rect.top) * 600 / rect.height;
    if (x < 50 || x >= 306) return "";
    if (S.stage === "entry") return y >= 190 && y < 233 ? "save" : "";
    if (S.result && y >= 299 && y < 342) return "share";
    return y >= 365 && y < 408 ? "back" : "";
  }
  function onBoardClick(e) {
    const button = scoreButton(e);
    if (button === "share") window.BJShare?.open([S.result], S.shot);
    if (button === "save") confirmScore();
    if (button === "back") finish();
  }
  function finish(result) {
    if (!S.active) return;
    S.active = false;
    S.shot = S.result = null;
    S.assisted = false;
    setStage("done");
    removeKeys();
    var cbs = S.doneCbs.slice();
    S.doneCbs.length = 0;
    for (var i = 0; i < cbs.length; i++) {
      try {
        cbs[i](result || "menu");
      } catch (e) {
        console.warn("BJGameEnd onDone", e);
      }
    }
    S.kind = null;
  }
  function onKeyDown(e) {
    if (e.target?.closest?.(".bj-guide, .bj-shortcuts, .bj-header, .bj-footer")) return;
    if (!S.active || window.BJShare?.active()) return;
    if (e.target?.id === "touch-name" && e.key !== "Enter" && e.key !== "Escape") return;
    var k = (e.key || "").toLowerCase();
    var handled = false;
    if (S.stage === "panel" || S.stage === "winpanel") {
      if (k === "enter" && !e.repeat) {
        handled = true;
        if (S.stage === "winpanel" && S.hasNext) finish("next");
        else enterScores();
      }
    } else if (S.stage === "entry") {
      handled = editName(e, k);
    } else if (S.stage === "scores") {
      if (k === "s" && S.result && !e.repeat && !e.altKey && !e.ctrlKey && !e.metaKey) {
        handled = true;
        window.BJShare?.open([S.result], S.shot);
      }
      if ((k === "enter" || k === " " || k === "spacebar" || k === "escape") && !e.repeat) {
        handled = true;
        finish();
      }
    }
    if (typeof S.opts.onKey === "function") {
      try {
        S.opts.onKey(k, S.stage);
      } catch (err) {
      }
    }
    if (handled) {
      e.preventDefault();
      e.stopPropagation();
    }
  }
  function addKeys() {
    if (S.keyHandler) return;
    S.keyHandler = onKeyDown;
    document.addEventListener("keydown", S.keyHandler, true);
  }
  function removeKeys() {
    if (S.keyHandler) {
      document.removeEventListener("keydown", S.keyHandler, true);
      S.keyHandler = null;
    }
  }
  function init(opts) {
    S.opts = opts || {};
    const board = document.getElementById("board");
    document.getElementById("touch-name")?.addEventListener("input", (e) => {
      if (S.stage !== "entry") return;
      S.pending.name = e.target.value.slice(0, 12);
      S.cursor = S.pending.name.length;
    });
    board?.addEventListener("click", onBoardClick);
    board?.addEventListener("pointermove", (e) => {
      S.hover = scoreButton(e);
    });
    board?.addEventListener("pointerleave", () => {
      S.hover = "";
    });
    return loadAssets();
  }
  function trigger(kind, hasNext) {
    if (S.active) {
      console.warn("BJGameEnd: already active");
      return false;
    }
    if (kind !== "death" && kind !== "win") {
      console.warn("BJGameEnd: bad kind", kind);
      return false;
    }
    S.active = true;
    S.hasNext = !!hasNext;
    S.assisted = !!S.opts.isAssisted?.();
    S.shot = !S.hasNext && !S.assisted ? window.BJShare?.snapshot() : null;
    S.kind = kind;
    S.t = 0;
    S.pending = S.editRows = null;
    S.newEntryTs = 0;
    addKeys();
    setStage(kind === "death" ? "cloud" : "winpanel");
    if (!S.loaded) loadAssets();
    return true;
  }
  function update(dt) {
    if (!S.active || !S.loaded) return;
    S.t += dt;
    S.stageT += dt;
    if (S.stage === "cloud" && S.t >= PANEL_AT) setStage("panel");
    if (S.stage === "panel" && S.stageT >= 4e3) enterScores();
    if (S.stage === "winpanel" && !S.hasNext && S.stageT >= FINAL_BLAST_MS + EXIT_MS + FINAL_PANEL_END) enterScores();
  }
  function showingFinalBlast() {
    return S.active && S.stage === "winpanel" && S.stageT < FINAL_BLAST_MS;
  }
  function render(ctx) {
    if (!S.active || !S.loaded || !S.manifest) return;
    if (S.stage === "entry" || S.stage === "scores") {
      window.BJScoreArt.draw(
        ctx,
        S.editRows || hsRead(),
        S.pending ? S.editingIndex : -1,
        S.cursor,
        !!(S.result && window.BJShare),
        S.assisted,
        S.hover
      );
    } else if (S.stage === "cloud") {
      drawCloud(ctx, 1);
    } else if (S.stage === "panel") {
      if (S.stageT < CLOUD_OUT_MS) drawCloud(ctx, 1 - S.stageT / CLOUD_OUT_MS);
      drawPanel(ctx, S.stageT);
    } else if (S.stage === "winpanel" && !showingFinalBlast()) {
      var t = S.stageT - FINAL_BLAST_MS;
      if (t < EXIT_MS) drawDeparture(ctx, t);
      else drawPanel(ctx, t - EXIT_MS);
    }
  }
  window.BJGameEnd = {
    showingFinalBlast,
    departing: () => S.stage === "winpanel" && S.stageT < FINAL_BLAST_MS + EXIT_MS,
    init,
    trigger,
    dismiss: function() {
      finish();
    },
    update,
    render,
    active: function() {
      return S.active;
    },
    onDone: function(cb) {
      if (typeof cb === "function") S.doneCbs.push(cb);
    },
    stage: function() {
      return S.stage;
    },
    state: S,
    highscores: {
      list: hsRead,
      insert: hsInsert,
      clear: function() {
        hsWrite([]);
        S.newEntryTs = 0;
      },
      key: scoreKey
    },
    _timings: { CLOUD_MS, DEPARTURE_END: FINAL_BLAST_MS + EXIT_MS, PANEL_AT, PANEL_IN_MS }
  };
})();
