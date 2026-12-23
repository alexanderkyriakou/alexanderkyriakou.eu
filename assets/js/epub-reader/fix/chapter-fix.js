import { diagnose } from "./diagnose.js";
import { planChanges, rebuild } from "./cut.js";

const drop = document.getElementById("drop");
const input = document.getElementById("file");
const status = document.getElementById("status");
const report = document.getElementById("report");

let current = null;
let busy = false;

input.addEventListener("change", () => {
  const [file] = input.files ?? [];
  if (file) inspect(file);
});

for (const type of ["dragenter", "dragover"]) {
  drop.addEventListener(type, (event) => {
    event.preventDefault();
    drop.classList.add("is-over");
  });
}

for (const type of ["dragleave", "dragend"]) {
  drop.addEventListener(type, () => drop.classList.remove("is-over"));
}

drop.addEventListener("drop", (event) => {
  event.preventDefault();
  drop.classList.remove("is-over");
  const [file] = event.dataTransfer?.files ?? [];
  if (file) inspect(file);
});

async function inspect(file) {
  if (busy) return;
  busy = true;
  setStatus(`Reading ${file.name}…`, "busy");
  report.replaceChildren();
  report.hidden = true;

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = await diagnose(bytes, file.name);

    let plan = null;
    if (result.verdict.kind === "cut") {
      setStatus("Working out the cut…", "busy");
      plan = await planChanges(bytes);
    }

    current = { file, bytes, report: result, plan };
    render(result, plan);
    setStatus("", "idle");
  } catch (error) {
    current = null;
    setStatus(error.message, "error");
  } finally {
    busy = false;
  }
}

async function fix() {
  if (busy || !current) return;
  busy = true;
  setStatus("Cutting the chapters apart…", "busy");

  try {
    const result = await rebuild(current.bytes, current.file.name);
    save(result.bytes, result.name);
    renderDone(result);
    setStatus(`Downloaded: ${result.name}`, "done");
  } catch (error) {
    setStatus(error.message, "error");
  } finally {
    busy = false;
  }
}

function setStatus(message, state) {
  status.textContent = message;
  status.dataset.state = state;
  status.hidden = !message;
}

function save(bytes, name) {
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/epub+zip" }));
  const link = element("a", { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function render(result, plan) {
  const fragment = document.createDocumentFragment();

  fragment.append(
    element("h2", { id: "report-title", class: "report-title" }, "What changes"),
    element("p", { class: "verdict", "data-kind": result.verdict.kind }, result.verdict.line),
    overview(result, plan),
  );

  if (plan) fragment.append(planTable(plan), whatStays(plan, result));
  else if (result.verdict.kind !== "cut") fragment.append(noChange(result));

  const controls = action(result, plan);
  if (controls) fragment.append(controls);

  report.replaceChildren(fragment);
  report.hidden = false;
  report.scrollIntoView({ behavior: "smooth", block: "start" });
}

function overview(result, plan) {
  const list = element("dl", { class: "facts" });
  const entries = `${result.tocCount} contents entr${result.tocCount === 1 ? "y" : "ies"}`;
  const source = sourceName(result.tocSource);
  const characters = plan?.characters ?? 0;

  const rows = [
    ["EPUB version", String(result.version)],
    ["Spine files", String(result.spineCount)],
    ["Contents entries", source ? `${entries}, from the ${source}` : entries],
    [
      "Files with more than one entry",
      result.chunked === 0 ? "none" : `${result.chunked} of ${result.spineCount}`,
    ],
  ];
  if (result.chunked > 0 && characters > 0) {

    rows.push(["Reading text", `${characters.toLocaleString("en")} characters, carried over unchanged`]);
  }

  for (const [label, value] of rows) {
    list.append(element("dt", {}, label), element("dd", {}, value));
  }
  return list;
}

function planTable(plan) {
  const table = element("table");
  const head = element("thead");
  const headRow = element("tr");
  headRow.append(element("th", { scope: "col" }, "Now"), element("th", { scope: "col" }, "Becomes"));
  head.append(headRow);
  table.append(head);

  const body = element("tbody");
  for (const change of plan.changes) {
    const row = element("tr");
    const from = element("th", { scope: "row" }, change.from);
    const to = element("td");

    change.pages.forEach((page, index) => {
      const line = element("div", { class: "page-line" });
      line.append(element("code", {}, page.path));
      if (page.label) line.append(element("span", { class: "page-label" }, page.label));
      else if (index === 0) line.append(element("span", { class: "page-label" }, "what comes before the first entry"));
      to.append(line);
    });

    row.append(from, to);
    body.append(row);
  }
  table.append(body);

  const caption = element(
    "caption",
    {},
    `${files(plan.pagesBefore)} ${plan.pagesBefore === 1 ? "becomes" : "become"} ${files(plan.pagesAfter)}`,
  );
  table.prepend(caption);

  const wrapper = element("div", { class: "tbl plan-table" });
  wrapper.append(table);
  return wrapper;
}

function whatStays(plan, result) {
  const kept = [];
  if (plan.unchanged) {
    kept.push(`${files(plan.unchanged)} ${plan.unchanged === 1 ? "is" : "are"} copied as ${plan.unchanged === 1 ? "it is" : "they are"}`);
  }
  if (result.pageListCount) kept.push("the page list is left alone");

  const promise = "the text is compared before anything is written";
  const line = kept.length ? `${kept.join(", ")} and ${promise}` : promise;
  return element("p", { class: "stays" }, `${capitalise(line)}.`);
}

function noChange(result) {
  const line =
    result.verdict.kind === "clean"
      ? "No file is cut, and nothing is rewritten: the book already opens one page per chapter."
      : result.verdict.kind === "refuse"
        ? "Nothing is rewritten: the file cannot be read, so it cannot be rebuilt."
        : "Nothing is rewritten here: this book wants a contents list built from its own headings, which is the rename mode and is not built.";
  return element("p", { class: "stays" }, line);
}

function action(result, plan) {
  if (!(result.verdict.kind === "cut" && plan)) return null;

  const wrapper = element("div", { class: "action" });
  const fixButton = element("button", { type: "button", class: "fix-button" }, "Fix and download");
  fixButton.addEventListener("click", fix);
  wrapper.append(fixButton);
  return wrapper;
}

function renderDone(result) {
  const done = element("div", { class: "done" });
  const canHandOff =
    typeof window.OER_handoff?.canHandOff === "function" && window.OER_handoff.canHandOff();

  const file = element("div", { class: "done-file" });
  const parts = [
    element("span", { class: "done-file-label" }, "Downloaded"),
    element("h3", { class: "done-file-name" }, result.name),
    element(
      "p",
      { class: "done-file-line" },
      `${files(result.summary.pagesBefore)} became ${files(result.summary.pagesAfter)}. ${result.summary.textCharacters.toLocaleString("en")} characters came through unchanged.`,
    ),
  ];
  if (canHandOff) {
    const actions = element("div", { class: "action" });
    const openButton = element("button", { type: "button", class: "fix-button" }, "Open in the reader");
    openButton.addEventListener("click", () => handOff(result, openButton));
    actions.append(openButton);
    parts.push(actions);
  }
  file.append(...parts);

  done.append(file);
  report.append(done);
  done.scrollIntoView({ behavior: "smooth", block: "center" });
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

function sourceName(source) {
  if (source === "nav") return "nav document";
  if (source === "ncx") return "NCX";
  return "no contents list at all";
}

function files(count) {
  return `${count} file${count === 1 ? "" : "s"}`;
}

function capitalise(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function element(tag, attributes = {}, text) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  if (text !== undefined) node.textContent = text;
  return node;
}
