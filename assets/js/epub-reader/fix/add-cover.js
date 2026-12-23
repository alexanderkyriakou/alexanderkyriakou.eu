import { inspect, fitPicture, setCover } from "./cover.js";

const bookDrop = document.getElementById("book-drop");
const bookInput = document.getElementById("book");
const bookName = document.getElementById("book-name");
const pictureDrop = document.getElementById("picture-drop");
const pictureInput = document.getElementById("picture");
const pictureName = document.getElementById("picture-name");
const status = document.getElementById("status");
const preview = document.getElementById("cover-preview");
const tile = document.getElementById("tile");
const tileEmpty = document.getElementById("tile-empty");
const facts = document.getElementById("cover-facts");
const writeButton = document.getElementById("write");
const done = document.getElementById("done");

let current = null;
let picture = null;
let busy = false;
let previewUrl = "";

bindZone(bookDrop, bookInput, (file) => loadBook(file));
bindZone(pictureDrop, pictureInput, (file) => loadPicture(file), () => current !== null);

function bindZone(zone, input, take, enabled = () => true) {
  input.addEventListener("change", () => {
    const [file] = input.files ?? [];
    if (file && enabled()) take(file);
  });

  for (const type of ["dragenter", "dragover"]) {
    zone.addEventListener(type, (event) => {
      if (!enabled()) return;
      event.preventDefault();
      zone.classList.add("is-over");
    });
  }

  for (const type of ["dragleave", "dragend"]) {
    zone.addEventListener(type, () => zone.classList.remove("is-over"));
  }

  zone.addEventListener("drop", (event) => {
    if (!enabled()) return;
    event.preventDefault();
    zone.classList.remove("is-over");
    const [file] = event.dataTransfer?.files ?? [];
    if (file) take(file);
  });
}

async function loadBook(file) {
  if (busy) return;
  busy = true;
  setStatus(`Reading ${file.name}…`, "busy");
  hide();
  current = null;
  picture = null;
  facts.replaceChildren();
  done.hidden = true;
  preview.hidden = true;
  writeButton.disabled = true;
  disablePicture();

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const seen = await inspect(bytes);
    current = { file, bytes, ...seen };
    bookName.textContent = file.name;
    pictureName.textContent = "Nothing chosen yet";
    enablePicture();
    preview.hidden = false;
    renderFacts();
    present();
    setStatus("", "idle");
  } catch (error) {
    current = null;
    bookName.textContent = `${file.name}: this book cannot be read`;
    setStatus(error.message, "error");
  } finally {
    busy = false;
  }
}

async function loadPicture(file) {
  if (busy || !current) return;
  busy = true;
  setStatus(`Reading ${file.name}…`, "busy");
  done.hidden = true;

  try {
    picture = await fitPicture(file, current.frame);
    pictureName.textContent = file.name;
    show(URL.createObjectURL(new Blob([picture.bytes], { type: "image/jpeg" })));
    writeButton.disabled = false;
    renderFacts();
    setStatus("", "idle");
  } catch (error) {
    picture = null;
    writeButton.disabled = true;
    pictureName.textContent = `${file.name}: this is not an image the browser can read`;
    setStatus(error.message, "error");
    present();
  } finally {
    busy = false;
  }
}

function present() {
  if (current?.cover && current.facts.data) {
    show(URL.createObjectURL(new Blob([current.facts.data], { type: current.cover.item.mediaType })));
    return;
  }

  hide();
  tileEmpty.replaceChildren(text(currentTitle()));
}

function show(url) {
  if (previewUrl && previewUrl !== url) URL.revokeObjectURL(previewUrl);
  previewUrl = url;
  tile.src = url;
  tile.hidden = false;
  tileEmpty.hidden = true;
}

function hide() {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = "";
  tile.removeAttribute("src");
  tile.hidden = true;
  tileEmpty.hidden = false;
}

function currentTitle() {
  const title = current?.facts.title;
  if (title) return title;
  return (current?.file.name ?? "").replace(/\.epub$/i, "");
}

function renderFacts() {
  if (!current) return;
  const { facts: book, frame, cover } = current;
  const rows = [];

  rows.push(["Book", book.title || current.file.name]);
  if (book.title) rows.push(["File", current.file.name]);
  rows.push(["EPUB", `${book.version}, ${files(book.spineCount)} in the spine`]);

  if (cover) {
    const size = book.width && book.height ? `${book.width} × ${book.height}, ` : "";
    rows.push(["Cover now", `${size}${book.mediaType.replace("image/", "")}, ${size_(book.bytes)}`]);
  } else {
    rows.push(["Cover now", "none, so the shelf draws the title on a card"]);
  }

  rows.push(["Frame it fills", `${frame.width} × ${frame.height}${isWide(frame) ? "" : ", 2:3"}`]);

  if (picture) {
    const upscaled = picture.source.width <= frame.width && picture.source.height <= frame.height;
    rows.push([
      "New cover",
      `JPEG, ${frame.width} × ${frame.height}, ${size_(picture.bytes.length)}, from ${picture.source.width} × ${picture.source.height}${upscaled ? ", scaled up" : ""}`,
    ]);
    rows.push([
      "On the shelf",
      isWide(frame) ? "the whole picture, cropped to 2:3 by the shelf" : "the whole picture",
    ]);
  }

  const list = document.createDocumentFragment();
  for (const [label, value] of rows) {
    const term = document.createElement("dt");
    term.textContent = label;
    const detail = document.createElement("dd");
    detail.textContent = value;
    list.append(term, detail);
  }
  facts.replaceChildren(list);
}

writeButton.addEventListener("click", write);

async function write() {
  if (busy || !current || !picture) return;
  busy = true;
  writeButton.disabled = true;
  setStatus("Writing the book with its new cover…", "busy");

  try {
    const result = await setCover(current.bytes, picture.bytes, { name: current.file.name });
    save(result.bytes, result.name);
    renderDone(result);

    setStatus("", "idle");
  } catch (error) {
    setStatus(error.message, "error");
  } finally {
    busy = false;
    writeButton.disabled = false;
  }
}

async function handOff(result, button) {
  if (!window.OER_handoff) {
    setStatus("The handoff script did not load. Reload the page and try again.", "error");
    return;
  }
  button.disabled = true;
  const label = button.textContent;
  button.textContent = "Opening…";
  setStatus(`Handing ${result.name} to the reader…`, "busy");
  const win = window.open("about:blank", "_blank");
  try {
    await window.OER_handoff.open(result.bytes, result.name, win);
    setStatus(`Opening ${result.name} in the reader. The tab can take a few seconds; large books take longer to import.`, "done");
  } catch (error) {
    if (win) win.close();
    setStatus(error instanceof Error ? error.message : String(error), "error");
  } finally {
    setTimeout(() => {
      button.disabled = false;
      button.textContent = label;
    }, 4000);
  }
}

function renderDone(result) {
  const { summary } = result;
  const canHandOff =
    typeof window.OER_handoff?.canHandOff === "function" && window.OER_handoff.canHandOff();

  const line = document.createElement("p");
  line.className = "done-file-line";
  const what = summary.added
    ? `A new file, ${summary.coverPath.split("/").pop()}, joined the book and is declared as its cover${summary.rewrites ? `, and the ${files(summary.rewrites)} that named the old one now name this` : ""}.`
    : "The book's own cover file was replaced, and nothing else in it was touched.";
  line.textContent = `${what} The book is ${size_(summary.bytesAfter)} against ${size_(summary.bytesBefore)} before.`;

  let actions = null;
  if (canHandOff) {
    actions = document.createElement("div");
    actions.className = "action";
    const openButton = document.createElement("button");
    openButton.type = "button";
    openButton.className = "fix-button";
    openButton.textContent = "Open in the reader";
    openButton.addEventListener("click", () => handOff(result, openButton));
    actions.append(openButton);
  }

  const file = document.createElement("div");
  file.className = "done-file";

  const label = document.createElement("span");
  label.className = "done-file-label";
  label.textContent = "Downloaded";

  const name = document.createElement("h3");
  name.className = "done-file-name";
  name.textContent = result.name;

  file.append(label, name, line);
  if (actions) file.append(actions);

  done.replaceChildren(file);
  done.hidden = false;
  done.scrollIntoView({ behavior: "smooth", block: "center" });
}

function save(bytes, name) {
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/epub+zip" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function enablePicture() {
  pictureDrop.classList.remove("is-idle");
  pictureInput.disabled = false;
  pictureInput.setAttribute("aria-disabled", "false");
}

function disablePicture() {
  pictureDrop.classList.add("is-idle");
  pictureInput.disabled = true;
  pictureInput.setAttribute("aria-disabled", "true");
}

function setStatus(message, state) {
  status.textContent = message;
  status.dataset.state = state;
  status.hidden = !message;
}

function size_(bytes) {
  if (!bytes) return "0 bytes";
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function isWide(frame) {
  return Math.abs(frame.width / frame.height - 2 / 3) >= 0.01;
}

function files(count) {
  return `${count} file${count === 1 ? "" : "s"}`;
}

function text(value) {
  return document.createTextNode(value);
}
