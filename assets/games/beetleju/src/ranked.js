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
const $ = (id) => document.getElementById(id);
const board = $("rank-board"), nickname = $("rank-name"), status = $("rank-status");
const start = $("rank-start"), originalRandom = window.BJRandom;
const keys = ["", "arrowup", "arrowright", "arrowdown", "arrowleft", "w", "d", "s", "a", " ", "enter", "1", "2", "3"];
let game, run, attempt, widget, challenge = "", generation = 0;
const note = (...parts) => status.replaceChildren(...parts);
function playerLabel(name, counts) {
  const nickname2 = name.replace(/ \d{4}$/, "");
  const label = document.createElement("bdi");
  label.textContent = nickname2;
  if (!counts) return label;
  const occurrence = (counts.get(nickname2) ?? 0) + 1;
  counts.set(nickname2, occurrence);
  if (occurrence > 1) {
    const id = document.createElement("small");
    id.className = "rank-id";
    id.dir = "ltr";
    id.textContent = "(#" + occurrence + ")";
    label.append(" ", id);
  }
  return label;
}
async function request(path, data) {
  const res = await fetch("/api/beetle-ju/" + path, {
    ...data ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) } : {},
    cache: "no-store",
    signal: AbortSignal.timeout(35e3)
  });
  const result = await res.json();
  if (!res.ok) throw Error(result.error || "Scores unavailable.");
  return result;
}
async function turnstile(sitekey) {
  if (widget !== void 0) return;
  if (!window.turnstile) await new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  });
  widget = window.turnstile.render("#rank-check", {
    sitekey,
    action: "ranked",
    size: "flexible",
    callback: (value) => {
      challenge = value;
    },
    "expired-callback": () => {
      challenge = "";
    },
    "error-callback": () => {
      challenge = "";
      note("Please retry the human check.");
    }
  });
}
let pendingCheck;
function prepareCheck(sitekey) {
  if (widget !== void 0 || pendingCheck) return;
  pendingCheck = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    pendingCheck.disconnect();
    turnstile(sitekey).catch(() => note("Human check unavailable. Refresh scores to retry.")).finally(() => {
      pendingCheck = void 0;
    });
  }, { rootMargin: "180px" });
  pendingCheck.observe($("rank-check"));
}
async function load() {
  const rev = ++generation, n = Number(board.value);
  $("rank-body").hidden = true;
  note("Loading scores…");
  try {
    const data = await request("scores?board=" + n);
    if (rev !== generation) return;
    if (data.version !== 41) throw Error();
    $("rank-caption").textContent = (data.local ? "Local test · " : "") + board.selectedOptions[0].textContent + " · Top 20";
    const rows = $("rank-rows");
    rows.replaceChildren();
    if (!data.scores.length) {
      const cell = rows.insertRow().insertCell();
      cell.colSpan = 3;
      cell.textContent = "No verified scores yet.";
    }
    const counts = new Map();
    data.scores.forEach((entry, i) => {
      const row = rows.insertRow();
      row.insertCell().textContent = i + 1;
      const name = document.createElement("th");
      name.scope = "row";
      name.append(playerLabel(entry.name, counts));
      if (entry.you) name.append(" (you)");
      row.append(name);
      row.insertCell().textContent = entry.score.toLocaleString("en-US");
    });
    nickname.closest("label").hidden = Boolean(n) !== game.expert;
    const refreshed = $("rank-refreshed"), now = new Date();
    refreshed.dateTime = now.toISOString();
    refreshed.textContent = now.toLocaleString(void 0, {
      timeZone: "Europe/Athens",
      dateStyle: "medium",
      timeStyle: "medium",
      hourCycle: "h23"
    }) + " (Greece)";
    $("rank-body").hidden = false;
    start.disabled = !!n && !game.unlocked();
    start.textContent = Boolean(n) !== game.expert ? "Switch pack" : "Play ranked";
    note(start.disabled ? "Finish all 40 Classic levels to rank Expert scores." : "");
    const check = !!data.siteKey && !start.disabled && Boolean(n) === game.expert;
    $("rank-check").hidden = !check;
    if (check) prepareCheck(data.siteKey);
  } catch {
    if (rev === generation) note("Leaderboard unavailable. You can still play and save locally.");
  }
}
function end() {
  run = attempt = null;
  window.BJRandom = originalRandom;
}
function init(options) {
  game = options;
  if (game.expert) board.value = "1";
  board.onchange = load;
  $("rank-load").onclick = load;
  nickname.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.isComposing) {
      e.preventDefault();
      start.click();
    }
  });
  start.onclick = async () => {
    if (!game.menu()) {
      note("Return to the main menu before starting ranked play.");
      return;
    }
    const n = Number(board.value);
    if (n && !game.unlocked()) {
      note("Finish all 40 Classic levels first.");
      return;
    }
    if (Boolean(n) !== game.expert) {
      location.href = n ? "?pack=expert&rank=" + n + "#rankings" : "beetle-ju.html#rankings";
      return;
    }
    if (!nickname.reportValidity()) return;
    start.disabled = true;
    board.disabled = true;
    try {
      const data = await request("start", { board: n, nickname: nickname.value, token: challenge, version: 41 });
      if (!game.menu()) return;
      run = { seed: data.seed, name: data.name, next: Promise.resolve(data.ticket) };
      note("Ranked as ", playerLabel(data.name), ". Each completed level is checked automatically.");
      game.play(0);
      $("beetleju").scrollIntoView({ block: "center" });
    } catch (error) {
      note(error.message || "Could not start ranked play.");
    } finally {
      start.disabled = board.disabled = false;
      if (widget !== void 0) {
        challenge = "";
        window.turnstile.reset(widget);
      }
    }
  };
  load();
}
function begin(level, door) {
  if (!run) return;
  window.BJRandom = window.BJStageRandom(run.seed, level);
  attempt = { level, door, events: [] };
}
function input(tick, key, release = false, held = false) {
  if (!attempt) return;
  const code = keys.indexOf(key);
  if (code < 0) return;
  if (attempt.events.length >= 6e3 || tick >= 18e4) {
    end();
    note("Replay limit reached. This attempt continues locally.");
    return;
  }
  attempt.events.push([tick, release ? -(code + (held ? 100 : 0)) : code]);
}
function finish(result, ticks, score) {
  if (!run || !attempt) return;
  const session = run;
  const play = { ...attempt, result, ticks, score };
  attempt = null;
  note("Checking " + score + " points…");
  session.next = session.next.then(async (ticket) => {
    if (!ticket) return null;
    const saved = await request("finish", { ticket, play });
    if (!run || run === session) {
      await load();
      note(saved.score + " points verified for ", playerLabel(session.name), ". Only your best score counts.");
    }
    return saved.ticket;
  }).catch((error) => {
    if (!run || run === session) {
      end();
      note("Ranking stopped. " + error.message + " Local play still works.");
    }
    return null;
  });
}
window.BJRank = {
  init,
  begin,
  input,
  finish,
  end,
  active: () => !!attempt,
  disqualify() {
    if (run) {
      end();
      note("Practice mode. No further scores will be submitted.");
    }
  }
};
