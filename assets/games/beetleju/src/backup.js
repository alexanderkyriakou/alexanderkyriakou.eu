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
const keys = ["beetleju.classic.passed.v1", "beetleju.expert.passed.v2"];
const utf8 = new TextEncoder();
const encode = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const decode = (value) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
const format = "beetle-ju-progress-v1";
async function derive(password, salt) {
  const key = await crypto.subtle.importKey("raw", utf8.encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, hash: "SHA-256", iterations: 6e5 },
    key,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}
export async function seal(progress, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: utf8.encode(format) },
    await derive(password, salt),
    utf8.encode(JSON.stringify(progress))
  );
  return JSON.stringify({ format, salt: encode(salt), iv: encode(iv), data: encode(data) });
}
export async function openBackup(text, password) {
  if (text.length > 16384) throw Error();
  const file = JSON.parse(text);
  if (file.format !== format) throw Error();
  const iv = decode(file.iv), salt = decode(file.salt);
  if (iv.length !== 12 || salt.length !== 16) throw Error();
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv, additionalData: utf8.encode(format) },
    await derive(password, salt),
    decode(file.data)
  );
  return JSON.parse(new TextDecoder().decode(plain));
}
export function normalize(data, maps) {
  if (!Array.isArray(data) || data.length !== 2) throw Error();
  const result = data.map((list, i) => {
    if (i && Array.isArray(list) && list.every((id) => typeof id === "string" && /^expert(?:0[1-9]|10)$/.test(id)) && !maps[1].includes("expert01")) return [];
    if (!Array.isArray(list) || list.some((id) => !maps[i].includes(id))) throw Error();
    const sorted = maps[i].filter((id) => list.includes(id));
    if (!i && sorted.some((id, j) => maps[0].indexOf(id) > j + 4)) throw Error();
    return sorted;
  });
  if (result[1].length && result[0].length !== 40) throw Error();
  return result;
}
if (typeof window !== "undefined") window.BJBackup = wireBackup;
export function wireBackup(maps, refresh, canImport) {
  const el = (id) => document.getElementById(id);
  const pass = el("save-pass"), status = el("save-status"), input = el("save-file");
  const buttons = [el("save-export"), el("save-import")];
  const drop = el("save-drop"), name = el("save-name"), hint = name.textContent;
  function showFile(files) {
    const file = files?.[0];
    const valid = files?.length === 1 && /\.json$/i.test(file.name) && file.size > 0 && file.size <= 16384;
    if (!valid) input.value = "";
    else if (files !== input.files) input.files = files;
    name.textContent = valid ? file.name : hint;
    if (valid) input.removeAttribute("aria-invalid");
    else input.setAttribute("aria-invalid", "true");
    status.textContent = valid ? "" : "Choose one non-empty JSON backup up to 16 KB.";
    return valid;
  }
  input.addEventListener("change", () => showFile(input.files));
  drop.addEventListener("dragover", (event) => {
    event.preventDefault();
    if (input.disabled) return;
    event.dataTransfer.dropEffect = "copy";
    drop.classList.add("dragging");
  });
  drop.addEventListener("dragleave", (event) => {
    if (!drop.contains(event.relatedTarget)) drop.classList.remove("dragging");
  });
  drop.addEventListener("drop", (event) => {
    event.preventDefault();
    drop.classList.remove("dragging");
    if (!input.disabled) showFile(event.dataTransfer.files);
  });
  const read = () => normalize(keys.map((k) => JSON.parse(localStorage.getItem(k) || "[]")), maps);
  function counts() {
    try {
      const [a, b] = read();
      el("save-count").textContent = a.length + " / 40 Classic · " + b.length + " / 40 Expert";
    } catch {
      el("save-count").textContent = "Saved levels unavailable. Check your browser’s site data settings.";
    }
  }
  counts();
  window.addEventListener("storage", counts);
  document.addEventListener("bj:progress", counts);
  for (const button of buttons) button.onclick = async () => {
    const importing = button === buttons[1];
    if (!globalThis.crypto?.subtle) {
      status.textContent = "Backups require HTTPS or localhost.";
      return;
    }
    if (pass.value.length < 8) {
      status.textContent = "Use at least eight characters.";
      pass.focus();
      return;
    }
    if (importing && !showFile(input.files)) {
      input.focus();
      return;
    }
    if (importing && !canImport()) {
      status.textContent = "Return to the main menu before importing.";
      return;
    }
    buttons.forEach((b) => b.disabled = true);
    input.disabled = true;
    status.textContent = importing ? "Checking file…" : "Encrypting…";
    try {
      if (!importing) {
        const text = await seal(read(), pass.value);
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
        a.download = "beetle-ju-" + (new Date()).toISOString().slice(0, 10) + ".json";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
        status.textContent = "Backup created. Keep the password somewhere safe.";
      } else {
        const incoming = normalize(await openBackup(await input.files[0].text(), pass.value), maps);
        if (!canImport()) throw Error();
        const current = read();
        const merged = normalize(current.map((list, i) => list.concat(incoming[i])), maps);
        const old = keys.map((k) => localStorage.getItem(k));
        try {
          keys.forEach((k, i) => localStorage.setItem(k, JSON.stringify(merged[i])));
        } catch (error) {
          keys.forEach((k, i) => old[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, old[i]));
          throw error;
        }
        input.value = "";
        name.textContent = hint;
        counts();
        refresh();
        status.textContent = "Levels restored. Your previous clears are still here.";
      }
    } catch {
      status.textContent = importing ? "Couldn’t restore. Check the password, file and browser storage." : "Couldn’t export. Check browser storage.";
    } finally {
      pass.value = "";
      input.disabled = false;
      buttons.forEach((b) => b.disabled = false);
    }
  };
}
